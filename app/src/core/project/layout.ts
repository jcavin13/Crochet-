/**
 * Placing the pieces of a project from their joins (spec/project.md 3, 5): ONE solver, used by the
 * assembled chart (core/chart/assembly.ts, with each piece's charted outline), the symmetry of the
 * arrangement (core/symmetry/assembly.ts, regular polygons) and the compiler's join-loop check
 * (compile.ts, regular polygons and circles at their blocked size, `W_JOIN_LOOP`). Pure.
 *
 * Each piece brings its local geometry (`PieceGeo`: its sides as segments corner k → corner k + 1,
 * touch points for circles, its centre), in a local frame with y DOWN the page; a placement
 * `{ x, y, rot }` turns it clockwise on the page by `rot` (radians) and moves its origin to (x, y).
 *
 *  - Breadth-first from the first piece over the joins: side a of X meets side b of Y facing (the
 *    moving piece's side reversed onto the fixed one, or — when the moving piece numbers its sides
 *    the other way round — as it is; whichever puts the moving piece beyond the fixed side), `gap`
 *    apart (a separate seam's width); a touch point onto a touch point — for a picot / loop join
 *    between circles, the picots' exact positions (`PlaceEdge.point.xAt / yAt`, `joinPoint`).
 *  - The first piece is turned by the side convention (side 1 faces down at rot 0) plus its
 *    `place.rot`; a piece with several faces (a piece in rows, seen from either side) is tried in
 *    each and placed in the one that agrees best with its other joins.
 *  - A piece no join reaches: at its `place` (scaled by the ratio of placed distances to `place`
 *    distances), else set aside to the right.
 *  - A piece joined only at picots (exact positions) to two or more placed pieces, from which no
 *    other piece was placed (a filler), is set where its picots best meet its partners' (least squares).
 *  - Then the joins not used for placing are checked (`loops`: a join loop that does not close),
 *    and each piece placed by its joins against its `place` (`turned`, `offDirection`).
 */
import type { PieceJoin } from '../graph/types';
export interface Pt { x: number; y: number }

/** Room between two pieces joined by a separate seam (the seam's stitches sit in it), in sc widths. */
export const SEAM_GAP: Record<string, number> = { 'as you go': 0, 'sc seam': 0.9, 'sl st seam': 0.7, 'whip stitch': 0.55, mattress: 0.55 };

/** A placement: local point p → page point (rotate clockwise on the page by rot radians, then translate). */
export interface Placement { x: number; y: number; rot: number }

export interface PieceGeo {
  /** sides in the local frame (page coordinates, y down): segment a → b from corner k to corner k + 1 */
  sides: { index: number; a: Pt; b: Pt }[];
  /** circles: the touch points (index k − 1 = point k) */
  points?: Pt[];
  /** the piece's centre (local) */
  centre: Pt;
  /** overall size (local units), for the loop tolerance */
  size: number;
  /** a polygon whose side 1 sets its conventional rotation (side 1 down at rot 0) */
  polygon: boolean;
}

export interface PlaceEdge {
  /** the piece made earlier / named second in the join (`to`), and the one that joins it */
  x: number; sx: number;
  y: number; sy: number;
  /** room between the two sides (a separate seam's width), local units */
  gap: number;
  /** touch points (circles): point of x, point of y; `xAt` / `yAt` (picot and loop joins, optional):
   * the exact positions in point steps (1-based, fractional), used instead of the whole points */
  point?: { x: number; y: number; xAt?: number; yAt?: number };
}

export interface PlaceInput {
  /** pieces in working order */
  order: number[];
  /** each piece's faces; [0] the default, more: alternatives tried when it is placed by a join */
  faces: Map<number, PieceGeo[]>;
  edges: PlaceEdge[];
  /** the pieces' layout hints (mm, y down, rot degrees clockwise) */
  place?: (id: number) => { x: number; y: number; rot: number } | undefined;
  /** local units per mm when no ratio of placed to `place` distances can be measured */
  unitsPerMm?: number;
  /** loop tolerance: offset ≤ abs + rel · size (local units) and turn ≤ deg */
  tol?: { abs: number; rel: number; deg: number };
}

export interface PlaceResult {
  place: Map<number, Placement>;
  /** the face each piece was placed in (index into its faces) */
  face: Map<number, number>;
  placedBy: Map<number, 'origin' | 'join' | 'place' | 'aside'>;
  /** the edges that placed a piece */
  used: Set<PlaceEdge>;
  /** local units per mm of `place` */
  placeScale: number;
  /** joins that do not close: the moving piece's centre `off` (local units) and `turn` (degrees) from where the join wants it */
  loops: { edge: PlaceEdge; off: number; turn: number }[];
  /** polygons placed by their joins turned `deg` from their `place.rot` */
  turned: { id: number; deg: number }[];
  /** joined pieces lying `deg` off the direction their places give */
  offDirection: { edge: PlaceEdge; deg: number }[];
  /** pieces no join reaches and without a place: set aside */
  aside: number[];
}

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const add = (a: Pt, b: Pt, k = 1): Pt => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const len = (a: Pt) => Math.hypot(a.x, a.y);
const unit = (a: Pt): Pt => { const l = len(a) || 1; return { x: a.x / l, y: a.y / l }; };
const ang = (a: Pt) => Math.atan2(a.y, a.x);

/** Page point of local point p under placement P. */
export function placePoint(P: Placement, p: Pt): Pt {
  const c = Math.cos(P.rot), s = Math.sin(P.rot);
  return { x: P.x + p.x * c - p.y * s, y: P.y + p.x * s + p.y * c };
}

/** Outward normal of the segment a→b of a piece with centre c. */
function outwardNormal(a: Pt, b: Pt, c: Pt): Pt {
  const d = unit(sub(b, a));
  let nrm = { x: -d.y, y: d.x };
  if ((mid(a, b).x - c.x) * nrm.x + (mid(a, b).y - c.y) * nrm.y < 0) nrm = { x: -nrm.x, y: -nrm.y };
  return nrm;
}

/**
 * Placement of a moving piece whose side (local b0→b1) meets the fixed side (page a0→a1), facing,
 * `gap` apart: b0 on a1 and b1 on a0 when both pieces number their sides the same way round, b0 on
 * a0 when the other way round (or seen from its other face) — whichever puts the moving piece
 * beyond the fixed side.
 */
export function placeOnSide(a0: Pt, a1: Pt, fixedC: Pt, b0: Pt, b1: Pt, gap: number, movingC: Pt): Placement {
  const nOut = outwardNormal(a0, a1, fixedC);
  const target = add(mid(a0, a1), nOut, gap);
  let best: Placement | undefined, bestD = -Infinity;
  for (const rot of [ang(sub(a0, a1)) - ang(sub(b1, b0)), ang(sub(a1, a0)) - ang(sub(b1, b0))]) {
    const mb = placePoint({ x: 0, y: 0, rot }, mid(b0, b1));
    const pl = { x: target.x - mb.x, y: target.y - mb.y, rot: wrap(rot) };
    const c = placePoint(pl, movingC);
    const d = (c.x - target.x) * nOut.x + (c.y - target.y) * nOut.y;
    if (d > bestD + 1e-9) { bestD = d; best = pl; }
  }
  return best!;
}

/**
 * The local point at a fractional touch position `at` (1-based point steps: 3.25 lies a quarter of
 * the way from point 3 to point 4), on the arc through the two neighbouring touch points about the
 * centre; a whole `at` is that touch point.
 */
export function pointAtStep(g: PieceGeo, at: number): Pt | undefined {
  const pts = g.points;
  if (!pts?.length) return undefined;
  const k = pts.length;
  const t = (((at - 1) % k) + k) % k;
  const i = Math.floor(t), f = t - i;
  const a = sub(pts[i], g.centre);
  if (f < 1e-12) return pts[i];
  const b = sub(pts[(i + 1) % k], g.centre);
  let da = ang(b) - ang(a);
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da <= -Math.PI) da += 2 * Math.PI;
  const th = ang(a) + f * da, r = len(a) * (1 - f) + len(b) * f;
  return { x: g.centre.x + r * Math.cos(th), y: g.centre.y + r * Math.sin(th) };
}

/** Placement of a circle touching the fixed piece at page point pa (fixed centre fc) with its local point qb (local centre at the origin). */
export function placeOnPoint(pa: Pt, fc: Pt, qb: Pt): Placement {
  const u = unit(sub(pa, fc));
  const rot = ang({ x: -u.x, y: -u.y }) - ang(qb);
  const c = add(pa, u, len(qb));
  return { x: c.x, y: c.y, rot: wrap(rot) };
}

/**
 * The `PlaceEdge.point` of a compiled join at touch points: the whole points, and for a picot / loop
 * join between circles the exact positions too (`pointAt` / `toPointAt`). x is `to`, y is `piece`.
 */
export function joinPoint(j: Pick<PieceJoin, 'point' | 'toPoint' | 'pointAt' | 'toPointAt'>): NonNullable<PlaceEdge['point']> {
  return { x: j.toPoint ?? 1, y: j.point ?? 1, ...(j.pointAt !== undefined && j.toPointAt !== undefined ? { xAt: j.toPointAt, yAt: j.pointAt } : {}) };
}

/** Place the pieces (see the module comment). */
export function solvePlacements(input: PlaceInput): PlaceResult {
  const { order, faces, edges } = input;
  const tol = input.tol ?? { abs: 0.6, rel: 0.05, deg: 5 };
  const geo = new Map<number, PieceGeo>();
  const face = new Map<number, number>();
  for (const id of order) { const f = faces.get(id); if (f?.length) { geo.set(id, f[0]); face.set(id, 0); } }
  const place = new Map<number, Placement>();
  const placedBy = new Map<number, PlaceResult['placedBy'] extends Map<number, infer V> ? V : never>();
  const centreOf = (id: number) => placePoint(place.get(id)!, geo.get(id)!.centre);
  const sideOf = (id: number, k: number) => geo.get(id)?.sides.find((s) => s.index === k);
  const placeOf = (id: number) => input.place?.(id);
  const convRot = (id: number): number => {
    const rot = ((placeOf(id)?.rot ?? 0) * Math.PI) / 180;
    const g = geo.get(id)!;
    if (!g.polygon) return rot;
    const s1 = sideOf(id, 1);
    if (!s1) return rot;
    // side 1 faces down the page at rot 0 (core/project convention)
    return wrap(Math.PI / 2 + rot - ang(sub(mid(s1.a, s1.b), g.centre)));
  };
  /** Where the edge puts its other piece, given that `from` is placed. */
  const solve = (e: PlaceEdge, from: number): Placement | undefined => {
    const fixed = from, moving = from === e.x ? e.y : e.x;
    const fs = from === e.x ? e.sx : e.sy, ms = from === e.x ? e.sy : e.sx;
    const PF = place.get(fixed)!;
    const gf = geo.get(fixed), gm = geo.get(moving);
    if (!gf || !gm) return undefined;
    if (e.point) {
      const exact = e.point.xAt !== undefined && e.point.yAt !== undefined;
      const fp = from === e.x ? e.point.x : e.point.y, mp = from === e.x ? e.point.y : e.point.x;
      const pa = exact ? pointAtStep(gf, from === e.x ? e.point.xAt! : e.point.yAt!) : gf.points?.[fp - 1];
      const qb = exact ? pointAtStep(gm, from === e.x ? e.point.yAt! : e.point.xAt!) : gm.points?.[mp - 1];
      if (!pa || !qb) return undefined;
      const pl = placeOnPoint(placePoint(PF, pa), centreOf(fixed), sub(qb, gm.centre));
      // placeOnPoint puts the moving centre at the origin of its frame: shift by its local centre
      const off = placePoint({ x: 0, y: 0, rot: pl.rot }, gm.centre);
      return { x: pl.x - off.x, y: pl.y - off.y, rot: pl.rot };
    }
    const a = sideOf(fixed, fs), b = sideOf(moving, ms);
    if (!a || !b) return undefined;
    return placeOnSide(placePoint(PF, a.a), placePoint(PF, a.b), centreOf(fixed), b.a, b.b, e.gap, gm.centre);
  };
  /** How far a join is from holding with the current placements (units + a penalty per radian). */
  const residual = (e: PlaceEdge): number => {
    const want = solve(e, e.x);
    const have = place.get(e.y);
    if (!want || !have) return 0;
    const lc = geo.get(e.y)!.centre;
    return len(sub(placePoint(want, lc), placePoint(have, lc))) + Math.abs(wrap(want.rot - have.rot)) * 3;
  };
  const queue: number[] = [];
  const placed = order.filter((id) => geo.has(id));
  if (placed.length) {
    const p0 = placed[0];
    place.set(p0, { x: 0, y: 0, rot: convRot(p0) });
    placedBy.set(p0, 'origin');
    queue.push(p0);
  }
  const used = new Set<PlaceEdge>();
  /** pieces some other piece was placed from */
  const parents = new Set<number>();
  const bfs = () => {
    while (queue.length) {
      const id = queue.shift()!;
      for (const e of edges) {
        if (e.x !== id && e.y !== id) continue;
        const other = e.x === id ? e.y : e.x;
        if (place.has(other) || !geo.has(other)) continue;
        let pl = solve(e, id);
        if (!pl) continue;
        const fs = faces.get(other)!;
        if (fs.length > 1) {
          // the face that agrees best with the other joins to pieces already placed
          let best = Infinity, bestF = 0, bestP = pl;
          fs.forEach((f, k) => {
            geo.set(other, f);
            const q = solve(e, id);
            if (!q) return;
            place.set(other, q);
            let r = 0;
            for (const e2 of edges) if (e2 !== e && (e2.x === other || e2.y === other) && place.has(e2.x) && place.has(e2.y)) r += residual(e2);
            place.delete(other);
            if (r < best - 1e-6) { best = r; bestF = k; bestP = q; }
          });
          geo.set(other, fs[bestF]); face.set(other, bestF);
          pl = bestP;
        }
        place.set(other, pl); placedBy.set(other, 'join'); used.add(e); parents.add(id);
        queue.push(other);
      }
    }
  };
  bfs();
  // scale between `place` (mm) and the local units, from joined pieces that have both
  const ratios: number[] = [];
  for (const e of used) {
    const A = placeOf(e.x), B = placeOf(e.y);
    if (!A || !B) continue;
    const dp = Math.hypot(A.x - B.x, A.y - B.y);
    if (dp > 1e-6) ratios.push(len(sub(centreOf(e.x), centreOf(e.y))) / dp);
  }
  ratios.sort((a, b) => a - b);
  const placeScale = ratios.length ? ratios[Math.floor(ratios.length / 2)] : input.unitsPerMm ?? 1;
  // pieces no join reaches: by `place`, else set aside to the right
  const aside: number[] = [];
  const pageBox = (id: number, P: Placement) => {
    const g = geo.get(id)!;
    const pts = g.sides.length ? g.sides.flatMap((s) => [s.a, s.b]) : (g.points?.length ? g.points : [g.centre]);
    const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const p of pts) { const q = placePoint(P, p); b.minX = Math.min(b.minX, q.x); b.minY = Math.min(b.minY, q.y); b.maxX = Math.max(b.maxX, q.x); b.maxY = Math.max(b.maxY, q.y); }
    return b;
  };
  for (const id of placed) {
    if (place.has(id)) continue;
    const pl = placeOf(id);
    const ref = placed.find((q) => place.has(q) && placeOf(q));
    const rot = convRot(id);
    const lc = geo.get(id)!.centre;
    if (pl && ref !== undefined) {
      const rp = placeOf(ref)!, rc = centreOf(ref);
      const c = { x: rc.x + (pl.x - rp.x) * placeScale, y: rc.y + (pl.y - rp.y) * placeScale };
      const off = placePoint({ x: 0, y: 0, rot }, lc);
      place.set(id, { x: c.x - off.x, y: c.y - off.y, rot });
      placedBy.set(id, 'place');
    } else {
      let maxX = -Infinity, minY = Infinity;
      for (const q of placed) if (place.has(q)) { const b = pageBox(q, place.get(q)!); maxX = Math.max(maxX, b.maxX); minY = Math.min(minY, b.minY); }
      const lb = pageBox(id, { x: 0, y: 0, rot });
      const x0 = Number.isFinite(maxX) ? maxX + 1.5 - lb.minX : 0;
      const y0 = Number.isFinite(minY) ? minY - lb.minY : 0;
      place.set(id, { x: x0, y: y0, rot });
      placedBy.set(id, 'aside');
      if (placed.length > 1) aside.push(id);
    }
    queue.push(id);
    bfs();
  }
  // pieces joined only at picots (exact touch positions) to two or more placed pieces, from which no
  // other piece was placed (a filler in a gap): set where their picots best meet all their partners'
  // (least squares over position and rotation) rather than where the first join alone puts them
  const exactAt = (e: PlaceEdge, id: number): number | undefined => (e.point?.xAt === undefined || e.point.yAt === undefined ? undefined : id === e.x ? e.point.xAt : e.point.yAt);
  for (const id of placed) {
    if (placedBy.get(id) !== 'join') continue;
    const mine = edges.filter((e) => (e.x === id || e.y === id) && e.x !== e.y);
    if (mine.length < 2 || mine.some((e) => exactAt(e, id) === undefined || !place.has(e.x) || !place.has(e.y))) continue;
    if (parents.has(id)) continue;
    const q: Pt[] = [], t: Pt[] = [];
    for (const e of mine) {
      const other = e.x === id ? e.y : e.x;
      const lq = pointAtStep(geo.get(id)!, exactAt(e, id)!), lp = pointAtStep(geo.get(other)!, exactAt(e, other)!);
      if (!lq || !lp) continue;
      q.push(lq); t.push(placePoint(place.get(other)!, lp));
    }
    if (q.length < 2) continue;
    const mq = { x: q.reduce((a, p) => a + p.x, 0) / q.length, y: q.reduce((a, p) => a + p.y, 0) / q.length };
    const mt = { x: t.reduce((a, p) => a + p.x, 0) / t.length, y: t.reduce((a, p) => a + p.y, 0) / t.length };
    let sc = 0, ss = 0;
    q.forEach((p, i) => { const a = sub(p, mq), b = sub(t[i], mt); sc += a.x * b.x + a.y * b.y; ss += a.x * b.y - a.y * b.x; });
    const rot = Math.atan2(ss, sc);
    const r0 = placePoint({ x: 0, y: 0, rot }, mq);
    place.set(id, { x: mt.x - r0.x, y: mt.y - r0.y, rot: wrap(rot) });
  }
  // loops: joins not used for placing must agree with the placement
  const loops: PlaceResult['loops'] = [];
  for (const e of edges) {
    if (used.has(e) || !place.has(e.x) || !place.has(e.y)) continue;
    const want = solve(e, e.x);
    if (!want) continue;
    const have = place.get(e.y)!;
    const lc = geo.get(e.y)!.centre;
    const off = len(sub(placePoint(want, lc), placePoint(have, lc)));
    const turn = (Math.abs(wrap(want.rot - have.rot)) * 180) / Math.PI;
    // a circle can sit at any rotation: only where its centre lies counts
    const rotMatters = !e.point && geo.get(e.y)!.polygon;
    if (off > tol.abs + tol.rel * geo.get(e.y)!.size || (rotMatters && turn > tol.deg)) loops.push({ edge: e, off, turn });
  }
  // the side convention against `place`: orientation, and the direction to each joined neighbour
  const turned: PlaceResult['turned'] = [];
  for (const id of placed) {
    const pl = placeOf(id);
    if (!pl || placedBy.get(id) !== 'join' || !geo.get(id)!.polygon) continue;
    const d = Math.abs(wrap(place.get(id)!.rot - convRot(id)));
    if (d > (4 * Math.PI) / 180) turned.push({ id, deg: Math.round((d * 180) / Math.PI) });
  }
  const offDirection: PlaceResult['offDirection'] = [];
  for (const e of used) {
    const A = placeOf(e.x), B = placeOf(e.y);
    if (!A || !B) continue;
    const dp = { x: B.x - A.x, y: B.y - A.y };
    if (len(dp) < 1e-6) continue;
    const dc = sub(centreOf(e.y), centreOf(e.x));
    const d = Math.abs(wrap(ang(dc) - ang(dp)));
    if (d > (8 * Math.PI) / 180) offDirection.push({ edge: e, deg: Math.round((d * 180) / Math.PI) });
  }
  return { place, face, placedBy, used, placeScale, loops, turned, offDirection, aside };
}

/**
 * A regular n-gon of inradius `apothem` centred at the origin, numbered by core/project's
 * convention: at rot 0 side k faces 90° − (k − 1)·360°/n on the page (y down) — counter-clockwise
 * on the page — or, for a piece that numbers its sides clockwise (`orientation` −1), 90° + (k − 1)·360°/n.
 */
export function regularPolygonGeo(n: number, apothem: number, orientation: 1 | -1 = 1): PieceGeo {
  const R = apothem / Math.cos(Math.PI / n);
  const sides: PieceGeo['sides'] = [];
  for (let k = 1; k <= n; k++) {
    const th = ((90 - orientation * ((k - 1) * 360) / n) * Math.PI) / 180;
    const h = Math.PI / n;
    // corner k comes before side k's normal in the numbering direction, corner k + 1 after it
    const a0 = th + orientation * h, a1 = th - orientation * h;
    sides.push({ index: k, a: { x: R * Math.cos(a0), y: R * Math.sin(a0) }, b: { x: R * Math.cos(a1), y: R * Math.sin(a1) } });
  }
  return { sides, centre: { x: 0, y: 0 }, size: 2 * R, polygon: true };
}

/** A circle of radius r with its 12 touch points (point k at 90° − (k − 1)·30° on the page at rot 0, y down). */
export function circleGeo(r: number, points = 12): PieceGeo {
  const pts: Pt[] = [];
  for (let k = 1; k <= points; k++) { const th = ((90 - ((k - 1) * 360) / points) * Math.PI) / 180; pts.push({ x: r * Math.cos(th), y: r * Math.sin(th) }); }
  return { sides: [], points: pts, centre: { x: 0, y: 0 }, size: 2 * r, polygon: false };
}
