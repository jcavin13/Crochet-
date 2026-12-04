/**
 * Assembled chart of a multi-piece pattern (spec/project.md 5, "Chart"). Pure; no DOM.
 *
 *  1. Every piece (role 'piece') is laid out on its own by the single-piece layout, on its
 *     `pieceGraph` (local ids, local frame: polygon, circle, rows). Identical copies share one
 *     layout. A half / quarter motif worked in rows from a ring is redrawn as a fan: each row's
 *     course runs along the half (quarter) polygon at its height, its corner groups on the
 *     polygon's vertices and its row ends on the cut edge (`fanLayout`).
 *  2. Each piece gets an outline a little outside its last round (sharp polygon, circle, fan,
 *     rectangle) and its sides (core/project `sidesOf`): side k from the vertex nearest corner k to
 *     the vertex nearest corner k + 1, in working order — counter-clockwise on the page, which is
 *     core/project's convention (side 1 faces down the page at rot 0).
 *  3. Placement: breadth-first from the first piece over the joins (join-as-you-go sides, seams,
 *     touch points): side a of X meets side b of Y facing (Y's first corner on X's second), so Y's
 *     rigid placement makes the two sides coincide — or, for a separate seam, lie parallel a
 *     seam's width apart. The first piece is turned by the convention (+ its `place.rot`); a piece
 *     no join reaches is put where its `place` says (scaled by the solved placement), else set
 *     aside. Joins that close a loop are checked (an inconsistent loop is reported), and every
 *     solved piece is checked against its `place` (orientation and direction to its neighbours),
 *     so the side convention of core/project is verified on every project.
 *  4. Global nodes (ids = graph ids): the pieces' nodes placed; join-as-you-go slip stitches moved
 *     onto the seam line (between the chain they replace and the target in the neighbour, a tie to
 *     the target; several meeting at a corner are fanned out towards their targets); seam stitches
 *     on the seam line between their two anchors (a leg into each piece); border rounds round the
 *     assembly's outline (`assemblyPerimeter`): straight runs along the free sides, fans round
 *     outward corners, gathered at inward corners, each later round stacked outward.
 */
import type { Anchor, Graph, Piece, PieceJoin } from '../graph';
import { anchorId, entryAnchor, type Entry } from '../graph/targets';
import { cornerGroups } from '../flatness/corners';
import { heightOf, stitchParam, type ParamSet } from '../params';
import { piecesOf, pieceView, isJoin, yarnPrev, pieceOfAnchor, type PieceView } from '../project/pieces';
import { sidesOf, type PieceSides } from '../project/sides';
import { assemblyPerimeter } from '../project/perimeter';
import { framePath } from './frames';
import { layoutChart } from './layout';
import { solveOrdered } from './solve';
import { symbolOf } from './symbols';
import type {
  Bounds, ChartAssembly, ChartJoinMark, ChartLayout, ChartNode, ChartPiece, ChartPieceSide, ChartRound, ChartSeamLine, LayoutOptions, PiecePlacement, Pt, SymbolSpec,
} from './types';

const TAU = Math.PI * 2;
/** The outline of a piece lies this far outside its last round's stitch tops (chart units). */
export const EDGE_PAD = 0.3;
/** Room between two pieces joined by a separate seam (the seam's stitches sit in it). */
export const SEAM_GAP: Record<string, number> = { 'as you go': 0, 'sc seam': 0.9, 'sl st seam': 0.7, 'whip stitch': 0.55, mattress: 0.55 };
const gapOf = (method: string) => SEAM_GAP[method] ?? 0.7;

const wrap = (a: number) => Math.atan2(Math.sin(a), Math.cos(a));
const add = (a: Pt, b: Pt, k = 1): Pt => ({ x: a.x + b.x * k, y: a.y + b.y * k });
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const mid = (a: Pt, b: Pt): Pt => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const len = (a: Pt) => Math.hypot(a.x, a.y);
const unit = (a: Pt): Pt => { const l = len(a) || 1; return { x: a.x / l, y: a.y / l }; };
const ang = (a: Pt) => Math.atan2(a.y, a.x);
const r3 = (v: number) => String(Math.round(v * 1000) / 1000);

/** Page point of local point p under placement P (rotate clockwise on the page by P.rot, then translate). */
export function placePt(P: PiecePlacement, p: Pt): Pt {
  const c = Math.cos(P.rot), s = Math.sin(P.rot);
  return { x: P.x + p.x * c - p.y * s, y: P.y + p.x * s + p.y * c };
}
/** Local point of page point p (inverse of `placePt`). */
export function unplacePt(P: PiecePlacement, p: Pt): Pt {
  const c = Math.cos(P.rot), s = Math.sin(P.rot);
  const x = p.x - P.x, y = p.y - P.y;
  return { x: x * c + y * s, y: -x * s + y * c };
}
/** SVG transform attribute of a placement. */
export function placeTransform(P: PiecePlacement): string {
  return `translate(${r3(P.x)} ${r3(P.y)}) rotate(${r3((P.rot * 180) / Math.PI)})`;
}

function emptyB(): Bounds { return { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }; }
function grow(b: Bounds, p: Pt, pad = 0) {
  if (!Number.isFinite(p.x) || !Number.isFinite(p.y)) return;
  b.minX = Math.min(b.minX, p.x - pad); b.minY = Math.min(b.minY, p.y - pad);
  b.maxX = Math.max(b.maxX, p.x + pad); b.maxY = Math.max(b.maxY, p.y + pad);
}
function unionB(b: Bounds, o: Bounds) {
  if (!Number.isFinite(o.minX)) return;
  b.minX = Math.min(b.minX, o.minX); b.minY = Math.min(b.minY, o.minY);
  b.maxX = Math.max(b.maxX, o.maxX); b.maxY = Math.max(b.maxY, o.maxY);
}

/* ------------------------------------------------------------------ one piece in its own frame */

interface LocalPiece {
  layout: ChartLayout;
  shape: ChartPiece['shape'];
  n: number;
  /** local outline (counter-clockwise on the page) */
  outline: Pt[];
  /** local sides */
  sides: { index: number; a: Pt; b: Pt }[];
  points?: Pt[];
  /** local outline paths per local round */
  edges: string[];
}

/** Structural key of a piece graph: identical copies (same stitches, same anchors) share one layout. */
function signature(g: Graph, extra: string): string {
  const strip = (k: string, v: unknown) => (k === 'src' || k === 'color' ? undefined : v);
  return `${extra}§${JSON.stringify(g.nodes, strip)}§${JSON.stringify(g.spaces)}§${JSON.stringify(g.rounds, strip)}§${JSON.stringify(g.shape ?? null)}`;
}

/** Position (local) of a global anchor inside a piece. */
function localPos(view: PieceView, L: ChartLayout, g: Graph, a: Anchor): Pt | undefined {
  if ('node' in a) {
    const l = view.local.get(a.node);
    const n = l === undefined ? undefined : L.nodes[l];
    return n ? { x: n.x, y: n.y } : undefined;
  }
  const sp = g.spaces[a.space];
  if (!sp) return undefined;
  let x = 0, y = 0, k = 0;
  for (const c of sp.chains) {
    const l = view.local.get(c);
    const n = l === undefined ? undefined : L.nodes[l];
    if (n) { x += n.x; y += n.y; k++; }
  }
  return k ? { x: x / k, y: y / k } : undefined;
}

/**
 * A half / quarter motif worked in rows from a ring, redrawn as a fan (part of a regular n-gon cut
 * through its centre): each row's course runs along the part-polygon at the row's height, from
 * one cut end to the other, its corner groups on the polygon's vertices (piecewise linear in the
 * rows layout's x between them). The ring stays at the origin, on the cut edge.
 */
export function fanLayout(L: ChartLayout, g: Graph, part: 'half' | 'quarter', n: number): ChartLayout {
  const Phi = part === 'half' ? Math.PI : Math.PI / 2;
  const m = Math.max(1, Math.round((n * Phi) / TAU));
  const phi0 = Math.PI / 2 - Phi / 2;
  const knots: { xs: number[]; ts: number[] }[] = L.rounds.map((R, k) => {
    if (R.first < 0) return { xs: [0, 1], ts: [0, 1] };
    let lo = Infinity, hi = -Infinity;
    for (let id = R.first; id <= R.last; id++) { const nd = L.nodes[id]; lo = Math.min(lo, nd.x); hi = Math.max(hi, nd.x); }
    if (!(hi > lo)) hi = lo + 1;
    const cs = cornerGroups(g, k)
      .map((ids) => ids.reduce((a, id) => a + L.nodes[id].x, 0) / ids.length)
      .filter((x) => x > lo + 1e-6 && x < hi - 1e-6)
      .sort((a, b) => a - b);
    if (cs.length === m - 1) return { xs: [lo, ...cs, hi], ts: Array.from({ length: m + 1 }, (_, i) => i / m) };
    return { xs: [lo, hi], ts: [0, 1] };
  });
  const tOf = (x: number, k: number) => {
    const K = knots[Math.max(0, Math.min(knots.length - 1, k))];
    const { xs, ts } = K;
    if (x <= xs[0]) return ts[0];
    for (let i = 0; i + 1 < xs.length; i++) if (x <= xs[i + 1]) return ts[i] + ((x - xs[i]) / (xs[i + 1] - xs[i])) * (ts[i + 1] - ts[i]);
    return ts[ts.length - 1];
  };
  const V = (t: number, h: number): Pt => {
    const rho = Math.max(0, h) / Math.cos(Math.PI / n);
    const u = Math.max(0, Math.min(1, t)) * m;
    const i = Math.min(m - 1, Math.floor(u)), f = u - i;
    const a0 = phi0 + Phi - (i * TAU) / n, a1 = phi0 + Phi - ((i + 1) * TAU) / n;
    const x = (1 - f) * Math.cos(a0) + f * Math.cos(a1), y = (1 - f) * Math.sin(a0) + f * Math.sin(a1);
    return { x: rho * x, y: -rho * y };
  };
  const map = (p: Pt, k: number): Pt => V(tOf(p.x, k), -p.y);
  const dirMap = (p: Pt, rot: number, k: number): number => {
    const e = 0.15;
    const a = map(p, k), b = map({ x: p.x + Math.cos(rot) * e, y: p.y + Math.sin(rot) * e }, k);
    const d = sub(b, a);
    return len(d) > 1e-9 ? ang(d) : rot;
  };
  const nodes: ChartNode[] = L.nodes.map((nd) => {
    const k = nd.round;
    const top = map(nd, k);
    const legs = nd.legs.map((p) => map(p, Math.max(0, k - 1)));
    const c = map({ x: nd.cx, y: nd.cy }, k);
    let rot = dirMap(nd, nd.rot, k);
    if (legs.length && nd.kind === 'stitch') {
      const mx = legs.reduce((a, p) => a + p.x, 0) / legs.length, my = legs.reduce((a, p) => a + p.y, 0) / legs.length;
      if (Math.hypot(top.x - mx, top.y - my) > 1e-6) rot = Math.atan2(top.y - my, top.x - mx);
    }
    return { ...nd, x: top.x, y: top.y, cx: c.x, cy: c.y, legs, rot };
  });
  const rounds: ChartRound[] = L.rounds.map((R, k) => {
    const b = emptyB();
    if (R.first >= 0) for (let id = R.first; id <= R.last; id++) { grow(b, nodes[id], 0.5); for (const p of nodes[id].legs) grow(b, p, 0.3); }
    const lab = map(R.labelAt, k);
    grow(b, lab, 0.4);
    return { ...R, labelAt: lab, bounds: b };
  });
  const bounds = emptyB();
  for (const R of rounds) if (R.first >= 0) unionB(bounds, R.bounds);
  if (L.ring) grow(bounds, { x: 0, y: 0 }, L.ring.r + 0.3);
  return { ...L, nodes, rounds, bounds, shape: undefined };
}

function fanOutline(n: number, part: 'half' | 'quarter', h: number): Pt[] {
  const Phi = part === 'half' ? Math.PI : Math.PI / 2;
  const m = Math.max(1, Math.round((n * Phi) / TAU));
  const phi0 = Math.PI / 2 - Phi / 2;
  const rho = h / Math.cos(Math.PI / n);
  const out: Pt[] = [];
  // counter-clockwise on the page: from the right cut end over the top to the left one
  for (let i = m; i >= 0; i--) { const a = phi0 + Phi - (i * TAU) / n; out.push({ x: rho * Math.cos(a), y: -rho * Math.sin(a) }); }
  out.push({ x: 0, y: 0 });
  return out;
}

function nearestVertex(V: Pt[], p: Pt, skip?: number): number {
  let bj = 0, bd = Infinity;
  V.forEach((v, j) => { if (j === skip) return; const d = Math.hypot(v.x - p.x, v.y - p.y); if (d < bd) { bd = d; bj = j; } });
  return bj;
}

function circlePath(r: number): string {
  return `M${r3(-r)} 0a${r3(r)} ${r3(r)} 0 1 0 ${r3(2 * r)} 0a${r3(r)} ${r3(r)} 0 1 0 ${r3(-2 * r)} 0Z`;
}

/** Lay out one piece in its own frame, with its outline and sides (local coordinates). */
/** The layout seen from the other face (mirrored left to right): a piece in rows can be joined either way up. */
export function mirrorLayout(L: ChartLayout): ChartLayout {
  const m = (p: Pt): Pt => ({ x: -p.x, y: p.y });
  const nodes = L.nodes.map((nd) => ({ ...nd, x: -nd.x, cx: -nd.cx, legs: nd.legs.map(m), rot: Math.PI - nd.rot }));
  const rounds = L.rounds.map((R) => ({ ...R, labelAt: m(R.labelAt), bounds: { minX: -R.bounds.maxX, maxX: -R.bounds.minX, minY: R.bounds.minY, maxY: R.bounds.maxY }, dir: (-R.dir) as 1 | -1 }));
  return { ...L, nodes, rounds, bounds: { minX: -L.bounds.maxX, maxX: -L.bounds.minX, minY: L.bounds.minY, maxY: L.bounds.maxY } };
}

function localPiece(g: Graph, P: Piece, view: PieceView, S: PieceSides, L0: ChartLayout, mirror = false): LocalPiece {
  const part = P.shape?.part;
  const L1 = part && L0.mode === 'rows' ? fanLayout(L0, view.graph, part, P.shape!.n || 6) : L0;
  const L = mirror ? mirrorLayout(L1) : L1;
  const lastK = (() => { for (let k = L.rounds.length - 1; k >= 0; k--) if (L.rounds[k].first >= 0) return k; return -1; })();
  const last = lastK >= 0 ? L.rounds[lastK] : undefined;
  const cornerPos = S.sides.map((s) => localPos(view, L, g, entryAnchor(s.entries[0])));
  let outline: Pt[] = [];
  let shape: ChartPiece['shape'] = 'none';
  let n = 0;
  let vertexOfCorner: number[] = [];
  let points: Pt[] | undefined;
  if (part && L0.mode === 'rows') {
    shape = 'fan'; n = P.shape!.n || 6;
    // (rows' chains stand above the row's top: the outline clears the highest)
    let hmax = last?.r ?? 1;
    if (last) for (let id = last.first; id <= last.last; id++) hmax = Math.max(hmax, -L0.nodes[id].y);
    outline = fanOutline(n, part, hmax + 0.15);
    vertexOfCorner = cornerPos.map((p) => (p ? nearestVertex(outline, p, outline.length - 1) : -1));
  } else if (S.shape === 'polygon' && L.mode === 'radial') {
    shape = 'polygon'; n = S.n;
    const fr = [...L.rounds].reverse().find((R) => R.frame && R.frame.core.length === S.n)?.frame;
    const h = (last?.r ?? 1) + EDGE_PAD;
    if (fr) {
      const R = h / Math.cos(Math.PI / S.n);
      outline = fr.core.map((p) => { const u = unit(p); return { x: u.x * R, y: u.y * R }; });
    } else {
      // no polygon frame in the chart: the corners' own directions
      let rmax = 0;
      for (const nd of L.nodes) rmax = Math.max(rmax, Math.hypot(nd.x, nd.y));
      outline = cornerPos.map((p) => { const u = unit(p ?? { x: 1, y: 0 }); return { x: u.x * (rmax + EDGE_PAD), y: u.y * (rmax + EDGE_PAD) }; });
    }
    vertexOfCorner = cornerPos.map((p) => (p ? nearestVertex(outline, p) : -1));
  } else if (S.shape === 'circle' || (L.mode === 'radial' && S.shape !== 'rows')) {
    shape = 'circle';
    const R = (last ? Math.max(last.r, 0.3) : 1) + EDGE_PAD;
    for (let k = 0; k < 36; k++) { const a = (TAU * k) / 36; outline.push({ x: R * Math.cos(a), y: -R * Math.sin(a) }); }
    if (S.shape === 'circle' && S.points) {
      points = S.points.map((ix) => {
        const p = localPos(view, L, g, entryAnchor(S.sides[0].entries[ix]));
        const u = unit(p ?? { x: 1, y: 0 });
        return { x: u.x * R, y: u.y * R };
      });
    }
  } else {
    shape = S.shape === 'rows' ? 'rows' : 'none';
    const b = emptyB();
    for (const nd of L.nodes) grow(b, nd, EDGE_PAD + 0.2);
    if (!Number.isFinite(b.minX)) Object.assign(b, { minX: -1, minY: -1, maxX: 1, maxY: 1 });
    outline = [{ x: b.maxX, y: b.maxY }, { x: b.maxX, y: b.minY }, { x: b.minX, y: b.minY }, { x: b.minX, y: b.maxY }];
    vertexOfCorner = cornerPos.map((p) => (p ? nearestVertex(outline, p) : -1));
    n = 4;
  }
  // sides: corner k → corner k + 1 (fall back on the outline's order when two corners share a vertex)
  const sides: LocalPiece['sides'] = [];
  if (shape !== 'circle' && S.sides.length) {
    const uniq = new Set(vertexOfCorner).size === vertexOfCorner.length && vertexOfCorner.every((v) => v >= 0);
    const vc = uniq ? vertexOfCorner : S.sides.map((_, k) => k % outline.length);
    S.sides.forEach((s, k) => {
      const a = outline[vc[k]], b = outline[vc[(k + 1) % vc.length]];
      sides.push({ index: s.index, a, b });
    });
  } else if (shape === 'circle') {
    sides.push({ index: 1, a: outline[0], b: outline[0] });
  }
  // round outlines (the low-zoom glyph)
  const edges = L.rounds.map((R, k) => {
    if (R.first < 0) return '';
    if (shape === 'fan') {
      const pts = fanOutline(n, part!, Math.max(0.2, R.r)).slice(0, -1);
      return `M${pts.map((p) => `${r3(p.x)} ${r3(p.y)}`).join('L')}`;
    }
    if (R.frame) return framePath(R.frame, R.r);
    if (L.mode === 'radial') return circlePath(Math.max(0.15, R.r));
    let lo = Infinity, hi = -Infinity, y = 0, c = 0;
    for (let id = R.first; id <= R.last; id++) { const nd = L.nodes[id]; lo = Math.min(lo, nd.x); hi = Math.max(hi, nd.x); y += nd.y; c++; }
    void k;
    return `M${r3(lo)} ${r3(y / c)}L${r3(hi)} ${r3(y / c)}`;
  });
  return { layout: L, shape, n, outline, sides, points, edges };
}

/* ------------------------------------------------------------------ placement */

interface Edge {
  /** the piece made earlier / named second in the join (`to`), and the one that joins it (`piece`) */
  x: number; sx: number;
  y: number; sy: number;
  method: string;
  point?: { x: number; y: number };
  seam?: number;
  join: PieceJoin;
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
 * `gap` apart: b0 on a1 and b1 on a0 when both pieces number their sides the same way round
 * (core/project's facing rule), b0 on a0 when the moving piece is seen from its other face —
 * whichever puts the moving piece beyond the fixed side.
 */
function placeOnSide(a0: Pt, a1: Pt, fixedC: Pt, b0: Pt, b1: Pt, gap: number, movingC: Pt): PiecePlacement {
  const nOut = outwardNormal(a0, a1, fixedC);
  const target = add(mid(a0, a1), nOut, gap);
  let best: PiecePlacement | undefined, bestD = -Infinity;
  for (const rot of [ang(sub(a0, a1)) - ang(sub(b1, b0)), ang(sub(a1, a0)) - ang(sub(b1, b0))]) {
    const mb = placePt({ x: 0, y: 0, rot }, mid(b0, b1));
    const pl = { x: target.x - mb.x, y: target.y - mb.y, rot: wrap(rot) };
    const c = placePt(pl, movingC);
    const d = (c.x - target.x) * nOut.x + (c.y - target.y) * nOut.y;
    if (d > bestD + 1e-9) { bestD = d; best = pl; }
  }
  return best!;
}

/** Placement of a circle touching the fixed piece at page point pa (fixed centre fc) with its local point qb. */
function placeOnPoint(pa: Pt, fc: Pt, qb: Pt): PiecePlacement {
  const u = unit(sub(pa, fc));
  const rot = ang({ x: -u.x, y: -u.y }) - ang(qb);
  const c = add(pa, u, len(qb));
  return { x: c.x, y: c.y, rot: wrap(rot) };
}

/* ------------------------------------------------------------------ the course round an outline (border) */

interface Course {
  L: number;
  /** page point and outward normal (page) at course coordinate s */
  at(s: number): { p: Pt; n: Pt };
  sOfSeg(j: number, t: number): number;
  sOfArc(v: number, a: number): number;
  feat(s: number): Feat;
}
type Feat = { j: number; t: number } | { v: number; a: number };

/** The outline (page coordinates, counter-clockwise on the page) as segments with signed turns (math sense: + convex). */
function outlineGeo(page: Pt[]) {
  const V = page.map((p) => ({ x: p.x, y: -p.y }));
  const m = V.length;
  const seg = V.map((p, j) => {
    const q = V[(j + 1) % m];
    const d = sub(q, p), l = len(d) || 1e-9;
    return { len: len(d), ux: d.x / l, uy: d.y / l, nx: d.y / l, ny: -d.x / l };
  });
  const turn = V.map((_, j) => {
    const a = seg[(j - 1 + m) % m], b = seg[j];
    return Math.atan2(a.ux * b.uy - a.uy * b.ux, a.ux * b.ux + a.uy * b.uy);
  });
  return { V, m, seg, turn };
}
type OutlineGeo = ReturnType<typeof outlineGeo>;

function courseAt(G: OutlineGeo, h: number): Course {
  const { V, m, seg, turn } = G;
  const trim = turn.map((t) => (t < -1e-6 ? h * Math.tan(Math.min(1.45, -t / 2)) : 0));
  const arcL = turn.map((t) => (t > 1e-6 ? h * t : 0));
  const t0: number[] = [], use: number[] = [];
  for (let j = 0; j < m; j++) {
    let a = trim[j], b = trim[(j + 1) % m];
    if (a + b > seg[j].len) { const k = seg[j].len / (a + b); a *= k; b *= k; }
    t0.push(a); use.push(Math.max(0, seg[j].len - a - b));
  }
  const Ua: number[] = [], Us: number[] = [];
  let acc = 0;
  for (let j = 0; j < m; j++) { Ua.push(acc); acc += arcL[j]; Us.push(acc); acc += use[j]; }
  const L = Math.max(acc, 1e-6);
  const toPage = (p: Pt) => ({ x: p.x, y: -p.y });
  const at = (s0: number) => {
    const s = ((s0 % L) + L) % L;
    let j = m - 1;
    for (let q = 0; q < m; q++) if (s < Us[q] + use[q]) { j = q; break; }
    if (s < Us[j]) {
      // on the arc round vertex j
      const prev = seg[(j - 1 + m) % m];
      const a0 = Math.atan2(prev.ny, prev.nx);
      const a = a0 + (arcL[j] > 0 ? ((s - Ua[j]) / arcL[j]) * turn[j] : 0);
      const nn = { x: Math.cos(a), y: Math.sin(a) };
      return { p: toPage(add(V[j], nn, h)), n: toPage(nn) };
    }
    const e = seg[j];
    const t = t0[j] + Math.min(use[j], s - Us[j]);
    const b = { x: V[j].x + e.ux * t + e.nx * h, y: V[j].y + e.uy * t + e.ny * h };
    return { p: toPage(b), n: toPage({ x: e.nx, y: e.ny }) };
  };
  return {
    L,
    at,
    sOfSeg: (j, t) => Us[j] + Math.max(0, Math.min(use[j], t - t0[j])),
    sOfArc: (v, a) => Ua[v] + a * arcL[v],
    feat: (s0) => {
      const s = ((s0 % L) + L) % L;
      for (let q = 0; q < m; q++) {
        if (s < Us[q]) return { v: q, a: arcL[q] > 0 ? (s - Ua[q]) / arcL[q] : 0.5 };
        if (s <= Us[q] + use[q] || q === m - 1) return { j: q, t: t0[q] + Math.min(use[q], s - Us[q]) };
      }
      return { j: m - 1, t: seg[m - 1].len };
    },
  };
}

/** Nearest point of the outline to a page point: segment j and distance t along it. */
function projectOnOutline(G: OutlineGeo, p: Pt): { j: number; t: number; d: number } {
  const q = { x: p.x, y: -p.y };
  let best = { j: 0, t: 0, d: Infinity };
  for (let j = 0; j < G.m; j++) {
    const e = G.seg[j], v = G.V[j];
    const t = Math.max(0, Math.min(e.len, (q.x - v.x) * e.ux + (q.y - v.y) * e.uy));
    const d = Math.hypot(v.x + e.ux * t - q.x, v.y + e.uy * t - q.y);
    if (d < best.d - 1e-9) best = { j, t, d };
  }
  return best;
}

function coursePath(C: Course, steps = 0): string {
  const N = steps || Math.max(48, Math.ceil(C.L / 0.4));
  const pts: string[] = [];
  for (let i = 0; i < N; i++) { const p = C.at((C.L * i) / N).p; pts.push(`${r3(p.x)} ${r3(p.y)}`); }
  return `M${pts.join('L')}Z`;
}

/* ------------------------------------------------------------------ the layout */

const SEAM_KEY: Record<string, SymbolSpec['seam']> = { sc: 'sc', slst: 'slst' };

/** Lay out a multi-piece pattern: every piece in its own frame, placed on the page (see the file comment). */
export function layoutProject(graph: Graph, params: ParamSet, opts: LayoutOptions = {}): ChartLayout {
  const N = graph.nodes.length;
  const all = piecesOf(graph);
  const mmPerUnit = stitchParam(params, 'sc').width || 1;
  const problems: string[] = [];
  const nodes: (ChartNode | undefined)[] = new Array(N);

  // 1. each piece in its own frame (identical copies share one layout)
  const cache = new Map<string, ChartLayout>();
  const locals = new Map<number, LocalPiece>();
  const variants = new Map<number, LocalPiece[]>();
  const views = new Map<number, PieceView>();
  const sidesBy = new Map<number, PieceSides>();
  for (const P of all) {
    if (P.role !== 'piece' || P.firstNode < 0) continue;
    const v = pieceView(graph, P.id);
    views.set(P.id, v);
    const key = signature(v.graph, `${params.id}|${JSON.stringify(opts)}`);
    let L = cache.get(key);
    if (!L) { L = layoutChart(v.graph, params, opts); cache.set(key, L); }
    const S = sidesOf(graph, P.id);
    sidesBy.set(P.id, S);
    const lp = localPiece(graph, P, v, S, L);
    locals.set(P.id, lp);
    // a piece in rows can be turned over: both faces are tried when it is placed
    if (lp.shape === 'fan' || lp.shape === 'rows') variants.set(P.id, [lp, localPiece(graph, P, v, S, L, true)]);
  }

  // 2. placement
  const edges: Edge[] = [];
  for (const P of all) for (const j of P.joins ?? []) {
    edges.push({
      x: j.to, sx: j.toSide, y: j.piece, sy: j.side, method: j.method,
      ...(j.point !== undefined ? { point: { x: j.toPoint ?? 1, y: j.point } } : {}),
      ...(P.role === 'seam' ? { seam: P.id } : {}), join: j,
    });
  }
  const place = new Map<number, PiecePlacement>();
  const placedBy = new Map<number, ChartPiece['placedBy']>();
  const centreOf = (id: number) => { const lp = locals.get(id)!; return placePt(place.get(id)!, centroid(lp.outline)); };
  const sideOf = (id: number, k: number) => locals.get(id)?.sides.find((s) => s.index === k);
  const convRot = (id: number): number => {
    const lp = locals.get(id)!;
    const rot = (((all[id].place?.rot ?? 0) * Math.PI) / 180);
    if (lp.shape !== 'polygon') return rot;
    const s1 = sideOf(id, 1);
    if (!s1) return rot;
    // side 1 faces down the page at rot 0 (core/project convention)
    return wrap(Math.PI / 2 + rot - ang(mid(s1.a, s1.b)));
  };
  /** Where the edge puts its other piece, given that `from` is placed. */
  const solve = (e: Edge, from: number): PiecePlacement | undefined => {
    const fixed = from, moving = from === e.x ? e.y : e.x;
    const fs = from === e.x ? e.sx : e.sy, ms = from === e.x ? e.sy : e.sx;
    const PF = place.get(fixed)!;
    const lf = locals.get(fixed), lm = locals.get(moving);
    if (!lf || !lm) return undefined;
    if (e.point) {
      const fp = from === e.x ? e.point.x : e.point.y, mp = from === e.x ? e.point.y : e.point.x;
      const pa = lf.points?.[fp - 1], qb = lm.points?.[mp - 1];
      if (!pa || !qb) return undefined;
      return placeOnPoint(placePt(PF, pa), centreOf(fixed), qb);
    }
    const a = sideOf(fixed, fs), b = sideOf(moving, ms);
    if (!a || !b) return undefined;
    return placeOnSide(placePt(PF, a.a), placePt(PF, a.b), centreOf(fixed), b.a, b.b, gapOf(e.method), centroid(lm.outline));
  };
  /** How far a join is from holding with the current placements (sc widths + a penalty per degree). */
  const residual = (e: Edge): number => {
    const want = solve(e, e.x);
    const have = place.get(e.y);
    if (!want || !have) return 0;
    const lc = centroid(locals.get(e.y)!.outline);
    return len(sub(placePt(want, lc), placePt(have, lc))) + Math.abs(wrap(want.rot - have.rot)) * 3;
  };
  const order = all.filter((p) => p.role === 'piece' && locals.has(p.id)).map((p) => p.id);
  const queue: number[] = [];
  if (order.length) {
    const p0 = order[0];
    place.set(p0, { x: 0, y: 0, rot: convRot(p0) });
    placedBy.set(p0, 'origin');
    queue.push(p0);
  }
  const used = new Set<Edge>();
  const bfs = () => {
    while (queue.length) {
      const id = queue.shift()!;
      for (const e of edges) {
        if (e.x !== id && e.y !== id) continue;
        const other = e.x === id ? e.y : e.x;
        if (place.has(other) || !locals.has(other)) continue;
        let pl = solve(e, id);
        if (!pl) continue;
        const vs = variants.get(other);
        if (vs) {
          // the face that agrees best with the other joins to pieces already placed
          let best = Infinity, bestV = vs[0], bestP = pl;
          for (const v of vs) {
            locals.set(other, v);
            const q = solve(e, id);
            if (!q) continue;
            place.set(other, q);
            let r = 0;
            for (const e2 of edges) if (e2 !== e && (e2.x === other || e2.y === other) && place.has(e2.x) && place.has(e2.y)) r += residual(e2);
            place.delete(other);
            if (r < best - 1e-6) { best = r; bestV = v; bestP = q; }
          }
          locals.set(other, bestV);
          pl = bestP;
        }
        place.set(other, pl); placedBy.set(other, 'join'); used.add(e);
        queue.push(other);
      }
    }
  };
  bfs();
  // scale between `place` (mm) and the chart, from joined pieces that have both
  const ratios: number[] = [];
  for (const e of used) {
    const A = all[e.x].place, B = all[e.y].place;
    if (!A || !B) continue;
    const dp = Math.hypot(A.x - B.x, A.y - B.y);
    if (dp > 1e-6) ratios.push(len(sub(centreOf(e.x), centreOf(e.y))) / dp);
  }
  ratios.sort((a, b) => a - b);
  const placeScale = ratios.length ? ratios[Math.floor(ratios.length / 2)] : 1 / mmPerUnit;
  // pieces no join reaches: by `place`, else set aside to the right
  for (const id of order) {
    if (place.has(id)) continue;
    const pl = all[id].place;
    const ref = order.find((q) => place.has(q) && all[q].place);
    if (pl && ref !== undefined) {
      const rp = all[ref].place!, rc = centreOf(ref);
      const lc = centroid(locals.get(id)!.outline);
      const rot = convRot(id);
      const c = { x: rc.x + (pl.x - rp.x) * placeScale, y: rc.y + (pl.y - rp.y) * placeScale };
      const off = placePt({ x: 0, y: 0, rot }, lc);
      place.set(id, { x: c.x - off.x, y: c.y - off.y, rot });
      placedBy.set(id, 'place');
    } else {
      const b = emptyB();
      for (const q of order) if (place.has(q)) for (const p of locals.get(q)!.outline) grow(b, placePt(place.get(q)!, p));
      const lb = emptyB();
      const rot = convRot(id);
      for (const p of locals.get(id)!.outline) grow(lb, placePt({ x: 0, y: 0, rot }, p));
      const x0 = Number.isFinite(b.maxX) ? b.maxX + 1.5 - lb.minX : 0;
      const y0 = Number.isFinite(b.minY) ? b.minY - lb.minY : 0;
      place.set(id, { x: x0, y: y0, rot });
      placedBy.set(id, 'aside');
      if (order.length > 1) problems.push(`${all[id].name} is not joined to the other pieces and has no place: drawn beside them.`);
    }
    queue.push(id);
    bfs();
  }
  // loops: joins not used for placing must agree with the placement
  for (const e of edges) {
    if (used.has(e) || !place.has(e.x) || !place.has(e.y)) continue;
    const want = solve(e, e.x);
    if (!want) continue;
    const have = place.get(e.y)!;
    const lc = centroid(locals.get(e.y)!.outline);
    const off = len(sub(placePt(want, lc), placePt(have, lc)));
    const dr = Math.abs(wrap(want.rot - have.rot));
    if (off > 0.6 + 0.05 * outlineSize(locals.get(e.y)!.outline) || dr > (5 * Math.PI) / 180) {
      problems.push(`${all[e.y].name} side ${e.sy} and ${all[e.x].name} side ${e.sx} do not meet when the pieces are placed by their other joins (${off.toFixed(1)} sc widths, ${Math.round((dr * 180) / Math.PI)}° apart): the joins form an inconsistent loop.`);
    }
  }
  // the side convention against `place`: orientation, and the direction to each joined neighbour
  for (const id of order) {
    const pl = all[id].place;
    if (!pl || placedBy.get(id) !== 'join') continue;
    if (locals.get(id)!.shape === 'polygon') {
      const d = Math.abs(wrap(place.get(id)!.rot - convRot(id)));
      if (d > (4 * Math.PI) / 180) problems.push(`${all[id].name}: placed by its joins it is turned ${Math.round((d * 180) / Math.PI)}° from its place (rot ${pl.rot}°) — the side numbering and the placement disagree.`);
    }
  }
  for (const e of used) {
    const A = all[e.x].place, B = all[e.y].place;
    if (!A || !B) continue;
    const dp = { x: B.x - A.x, y: B.y - A.y };
    if (len(dp) < 1e-6) continue;
    const dc = sub(centreOf(e.y), centreOf(e.x));
    const d = Math.abs(wrap(ang(dc) - ang(dp)));
    if (d > (8 * Math.PI) / 180) problems.push(`${all[e.y].name} lies ${Math.round((d * 180) / Math.PI)}° off the direction its place gives from ${all[e.x].name} (joined side ${e.sy} to side ${e.sx}).`);
  }

  // 3. the pieces' nodes on the page
  const xf = (nd: ChartNode, P: PiecePlacement, id: number, round: number): ChartNode => {
    const t = placePt(P, nd), c = placePt(P, { x: nd.cx, y: nd.cy });
    return { ...nd, id, round, x: t.x, y: t.y, cx: c.x, cy: c.y, rot: nd.rot + P.rot, legs: nd.legs.map((p) => placePt(P, p)) };
  };
  for (const id of order) {
    const v = views.get(id)!, lp = locals.get(id)!, P = place.get(id)!;
    lp.layout.nodes.forEach((nd, l) => { const gid = v.nodes[l]; nodes[gid] = xf(nd, P, gid, v.rounds[nd.round]); });
  }
  const gpos = (a: Anchor): Pt | undefined => {
    if ('node' in a) { const nd = nodes[a.node]; return nd ? { x: nd.x, y: nd.y } : undefined; }
    const sp = graph.spaces[a.space];
    if (!sp) return undefined;
    let x = 0, y = 0, k = 0;
    for (const c of sp.chains) { const nd = nodes[c]; if (nd) { x += nd.x; y += nd.y; k++; } }
    return k ? { x: x / k, y: y / k } : undefined;
  };

  // 4. seam lines (one per joined side pair) and the pieces' page geometry
  const seams: ChartSeamLine[] = [];
  const seamOf = new Map<string, ChartSeamLine>();
  for (const e of edges) {
    if (!place.has(e.x) || !place.has(e.y)) continue;
    let p0: Pt, p1: Pt;
    if (e.point) {
      const lx = locals.get(e.x)!, ly = locals.get(e.y)!;
      const pa = lx.points?.[e.point.x - 1], pb = ly.points?.[e.point.y - 1];
      if (!pa || !pb) continue;
      const A = placePt(place.get(e.x)!, pa), B = placePt(place.get(e.y)!, pb);
      const m0 = mid(A, B), d = unit(sub(B, A));
      p0 = add(m0, { x: -d.y, y: d.x }, 0.6); p1 = add(m0, { x: d.y, y: -d.x }, 0.6);
    } else {
      const a = sideOf(e.x, e.sx), b = sideOf(e.y, e.sy);
      if (!a || !b) continue;
      const A0 = placePt(place.get(e.x)!, a.a), A1 = placePt(place.get(e.x)!, a.b);
      const B0 = placePt(place.get(e.y)!, b.a), B1 = placePt(place.get(e.y)!, b.b);
      // the line midway between the two facing sides (A0 meets B1, A1 meets B0)
      // (or A0 meets B0 when one piece is seen from its other face)
      if (len(sub(A0, B1)) + len(sub(A1, B0)) <= len(sub(A0, B0)) + len(sub(A1, B1))) { p0 = mid(A0, B1); p1 = mid(A1, B0); }
      else { p0 = mid(A0, B0); p1 = mid(A1, B1); }
    }
    const line: ChartSeamLine = { a: e.x, sideA: e.sx, b: e.y, sideB: e.sy, p0, p1, method: e.method, nodes: [], ...(e.seam !== undefined ? { seam: e.seam } : {}) };
    seams.push(line);
    seamOf.set(`${Math.min(e.x, e.y)}|${Math.max(e.x, e.y)}${e.seam !== undefined ? `|${e.seam}` : ''}`, line);
  }
  const lineFor = (p: number, q: number, seam?: number) => seamOf.get(`${Math.min(p, q)}|${Math.max(p, q)}${seam !== undefined ? `|${seam}` : ''}`);
  const projectOn = (l: ChartSeamLine, p: Pt): Pt => {
    const d = sub(l.p1, l.p0), L2 = d.x * d.x + d.y * d.y;
    if (L2 < 1e-12) return mid(l.p0, l.p1);
    const t = Math.max(0, Math.min(1, ((p.x - l.p0.x) * d.x + (p.y - l.p0.y) * d.y) / L2));
    return { x: l.p0.x + d.x * t, y: l.p0.y + d.y * t };
  };

  // 5. join-as-you-go slip stitches: on the seam line, a tie to the target
  const joins: ChartJoinMark[] = [];
  for (const id of order) {
    const P = all[id];
    for (let gid = P.firstNode; gid >= 0 && gid <= P.lastNode; gid++) {
      if (!isJoin(graph, gid)) continue;
      const g0 = graph.nodes[gid];
      const own = nodes[gid] ? { x: nodes[gid]!.x, y: nodes[gid]!.y } : (() => {
        const pv = yarnPrev(graph, gid);
        const q = pv !== undefined ? nodes[pv] : undefined;
        return q ? { x: q.x, y: q.y } : centreOf(id);
      })();
      const ext = g0.into.filter((a) => pieceOfAnchor(graph, a) !== id);
      const to = ext.length ? pieceOfAnchor(graph, ext[0]) : id;
      const target = (ext.length ? gpos(ext[0]) : undefined) ?? own;
      const line = lineFor(id, to);
      const point = !!all[id].joins?.some((j) => j.to === to && j.point !== undefined);
      const at = line && !point ? projectOn(line, mid(own, target)) : mid(own, target);
      const rot = line ? ang(sub(line.p1, line.p0)) : ang(sub(target, own));
      nodes[gid] = {
        id: gid, round: g0.round, kind: 'slst', type: g0.type, symbol: symbolOf(g0), x: at.x, y: at.y, rot,
        legs: [], cx: at.x, cy: at.y, s: 0, course: false, r: 0, role: 'join', joinMark: true,
      };
      joins.push({ id: gid, piece: id, to, at, target, kind: point ? 'point' : 'jayg' });
      line?.nodes.push(gid);
    }
  }
  // joins meeting at one place (a corner where several motifs meet): fanned out towards their targets
  const done = new Set<number>();
  joins.forEach((J, i) => {
    if (done.has(i)) return;
    const cl = [i];
    for (let k = i + 1; k < joins.length; k++) if (!done.has(k) && len(sub(joins[k].at, J.at)) < 0.26) cl.push(k);
    if (cl.length < 2) return;
    const c = cl.reduce((a, k) => add(a, joins[k].at, 1 / cl.length), { x: 0, y: 0 });
    cl.forEach((k, q) => {
      done.add(k);
      const M = joins[k];
      let d = unit(sub(M.target, c));
      if (len(sub(M.target, c)) < 1e-6) d = { x: Math.cos((q * TAU) / cl.length), y: Math.sin((q * TAU) / cl.length) };
      // two going the same way: side by side
      const twin = cl.slice(0, q).filter((o) => len(sub(unit(sub(joins[o].target, c)), d)) < 0.3).length;
      const at = add(add(c, d, 0.22), { x: -d.y, y: d.x }, twin * 0.2);
      M.at = at;
      const nd = nodes[M.id]!;
      nd.x = at.x; nd.y = at.y; nd.cx = at.x; nd.cy = at.y;
    });
  });

  // 6. seam pieces: a stitch on the seam line with a leg into each piece
  const borderPieces: Piece[] = [];
  for (const P of all) {
    if (P.role === 'border') { borderPieces.push(P); continue; }
    if (P.role !== 'seam' || P.firstNode < 0) continue;
    const j = P.joins?.[0];
    const line = j ? lineFor(j.piece, j.to, P.id) : undefined;
    let prev: Pt | undefined;
    for (let gid = P.firstNode; gid <= P.lastNode; gid++) {
      const g0 = graph.nodes[gid];
      const pts = g0.into.map(gpos).filter((p): p is Pt => !!p);
      let at: Pt, legs: Pt[] = [], rot = 0;
      if (pts.length >= 2) {
        at = mid(pts[0], pts[1]);
        if (line) {
          // pairs that cross the seam (pieces numbered the other way round) sit over their first leg
          const qa = projectOn(line, pts[0]), qb = projectOn(line, pts[1]);
          at = len(sub(qa, qb)) > 1.5 ? qa : projectOn(line, at);
        }
        legs = [pts[0], pts[1]];
        rot = ang(sub(pts[1], pts[0]));
      } else {
        at = prev ? add(prev, line ? unit(sub(line.p1, line.p0)) : { x: 1, y: 0 }, -0.4) : line ? line.p0 : { x: 0, y: 0 };
        rot = line ? ang(sub(line.p1, line.p0)) : 0;
      }
      prev = at;
      const kind = g0.tag === 'sewn' ? 'sewn' : SEAM_KEY[g0.type];
      const base = symbolOf(g0);
      const symbol: SymbolSpec = kind && legs.length ? { key: `seam:${kind}`, base: g0.type, legs: 2, cluster: false, hatches: 0, seam: kind } : base;
      nodes[gid] = {
        id: gid, round: g0.round, kind: symbol.seam ? 'stitch' : g0.type === 'ch' ? 'chain' : g0.type === 'slst' ? 'slst' : 'stitch',
        type: g0.type, symbol, x: at.x, y: at.y, rot, legs, cx: at.x, cy: at.y, s: 0, course: true, r: 0,
      };
      line?.nodes.push(gid);
    }
  }

  // 7. the assembly's outline and the border rounds round it
  const perim = order.length > 0 ? assemblyPerimeter(graph) : undefined;
  let outline: Pt[] = [];
  if (perim && !perim.problems.length && perim.sides.length) {
    for (const s of perim.sides) {
      const sd = sideOf(s.piece, s.side);
      const P = place.get(s.piece);
      if (!sd || !P) { outline = []; break; }
      for (const p of [placePt(P, sd.a), placePt(P, sd.b)]) {
        const lastP = outline[outline.length - 1];
        if (!lastP || len(sub(lastP, p)) > 1e-6) outline.push(p);
      }
    }
    if (outline.length > 2 && len(sub(outline[0], outline[outline.length - 1])) < 1e-6) outline.pop();
    // drop straight-through vertices (where two pieces' sides continue each other)
    outline = outline.filter((p, i) => {
      const a = outline[(i - 1 + outline.length) % outline.length], b = outline[(i + 1) % outline.length];
      const d1 = unit(sub(p, a)), d2 = unit(sub(b, p));
      return Math.abs(d1.x * d2.y - d1.y * d2.x) > 1e-4 || d1.x * d2.x + d1.y * d2.y < 0;
    });
  }
  let border: ChartAssembly['border'];
  const borderRounds = new Map<number, ChartRound>();
  for (const B of borderPieces) {
    if (B.firstNode < 0) continue;
    const res = layoutBorder(graph, params, B, outline, perim?.entries ?? [], perim?.vertices ?? [], nodes, gpos, mmPerUnit);
    for (const R of res.rounds) borderRounds.set(R.index, R);
    border = { piece: B.id, rounds: res.courses };
  }

  // anything left (should not happen): at the centre of its piece
  for (let id = 0; id < N; id++) {
    if (nodes[id]) continue;
    const g0 = graph.nodes[id];
    const pi = graph.rounds[g0.round]?.piece ?? 0;
    const c = place.has(pi) ? centreOf(pi) : { x: 0, y: 0 };
    nodes[id] = { id, round: g0.round, kind: g0.type === 'ch' ? 'chain' : g0.type === 'slst' ? 'slst' : 'stitch', type: g0.type, symbol: symbolOf(g0), x: c.x, y: c.y, rot: 0, legs: [], cx: c.x, cy: c.y, s: 0, course: false, r: 0 };
  }
  const outNodes = nodes as ChartNode[];

  // 8. rounds (global index, page coordinates)
  const rounds: ChartRound[] = graph.rounds.map((R, gi) => {
    const pi = R.piece ?? 0;
    const P = all[pi];
    const lp = locals.get(pi);
    const b = emptyB();
    for (let id = R.first; id >= 0 && id <= R.last; id++) { const nd = outNodes[id]; grow(b, nd, 0.5); for (const q of nd.legs) grow(b, q, 0.2); }
    if (P?.role === 'border' && borderRounds.has(gi)) { const br = borderRounds.get(gi)!; unionB(b, br.bounds); return { ...br, bounds: b }; }
    if (lp && P.role === 'piece') {
      const lr = lp.layout.rounds[gi - P.firstRound];
      if (lr) {
        const pl = place.get(pi)!;
        const out: ChartRound = {
          ...lr, index: gi, first: R.first, last: R.last, labelAt: placePt(pl, lr.labelAt), bounds: b,
        };
        delete out.frame; delete out.outline; delete out.hull; delete out.arms;
        grow(b, out.labelAt, 0.4);
        return out;
      }
    }
    const first = R.first >= 0 ? outNodes[R.first] : undefined;
    const labelAt = first ? { x: first.x, y: first.y } : { x: 0, y: 0 };
    return {
      index: gi, label: R.label, short: '', kind: R.kind === 'row' ? 'row' : 'round', r: 0, r0: 0, rOuter: 0, dir: 1, joined: false,
      labelAt, first: R.first, last: R.last, bounds: Number.isFinite(b.minX) ? b : { minX: labelAt.x, minY: labelAt.y, maxX: labelAt.x, maxY: labelAt.y }, spiral: 0, s0: 0,
    };
  });

  // 9. pieces
  const pieces: ChartPiece[] = all.map((P) => {
    const lp = locals.get(P.id);
    const pl = place.get(P.id) ?? { x: 0, y: 0, rot: 0 };
    const b = emptyB();
    for (let gi = P.firstRound; gi <= P.lastRound; gi++) if (rounds[gi]?.first >= 0) unionB(b, rounds[gi].bounds);
    const outlineP = lp ? lp.outline.map((p) => placePt(pl, p)) : [];
    for (const p of outlineP) grow(b, p, 0.1);
    const joinedSides = new Map<number, { to: number; toSide: number; method: string }>();
    for (const e of edges) {
      if (e.x === P.id) joinedSides.set(e.sx, { to: e.y, toSide: e.sy, method: e.method });
      if (e.y === P.id) joinedSides.set(e.sy, { to: e.x, toSide: e.sx, method: e.method });
    }
    const sides: ChartPieceSide[] = (lp?.sides ?? []).map((s) => {
      const o: ChartPieceSide = { index: s.index, a: placePt(pl, s.a), b: placePt(pl, s.b) };
      const j = joinedSides.get(s.index);
      if (j) o.joined = j;
      return o;
    });
    let center: Pt;
    if (outlineP.length) center = centroid(outlineP);
    else if (Number.isFinite(b.minX)) center = { x: (b.minX + b.maxX) / 2, y: (b.minY + b.maxY) / 2 };
    else center = { x: 0, y: 0 };
    const out: ChartPiece = {
      id: P.id, name: P.name, role: P.role, order: order.indexOf(P.id) + 1, place: pl, placedBy: placedBy.get(P.id) ?? 'aside',
      outline: outlineP, sides, center, bounds: Number.isFinite(b.minX) ? b : { minX: center.x, minY: center.y, maxX: center.x, maxY: center.y },
      shape: lp?.shape ?? 'none', n: lp?.n ?? 0,
      firstRound: P.firstRound, lastRound: P.lastRound, firstNode: P.firstNode, lastNode: P.lastNode,
      edges: lp ? lp.edges.map((d, k) => ({ round: P.firstRound + k, d })).filter((e) => e.d) : [],
    };
    if (P.def) out.def = P.def;
    if (lp) out.local = lp.layout;
    if (lp?.points) out.points = lp.points.map((p) => placePt(pl, p));
    return out;
  });

  const bounds = emptyB();
  for (const R of rounds) if (R.first >= 0) unionB(bounds, R.bounds);
  for (const P of pieces) unionB(bounds, P.bounds);
  if (!Number.isFinite(bounds.minX)) Object.assign(bounds, { minX: -1, minY: -1, maxX: 1, maxY: 1 });
  const project: ChartAssembly = { pieces, joins, seams, outline, placeScale, problems };
  if (border) project.border = border;
  return { mode: 'radial', unit: mmPerUnit, nodes: outNodes, spaces: [], rounds, bounds, project };
}

function centroid(V: Pt[]): Pt {
  if (!V.length) return { x: 0, y: 0 };
  // area centroid (robust for the fan, whose origin vertex is on the cut edge)
  let A = 0, cx = 0, cy = 0;
  for (let i = 0; i < V.length; i++) {
    const p = V[i], q = V[(i + 1) % V.length];
    const c = p.x * q.y - q.x * p.y;
    A += c; cx += (p.x + q.x) * c; cy += (p.y + q.y) * c;
  }
  if (Math.abs(A) < 1e-9) return V.reduce((a, p) => add(a, p, 1 / V.length), { x: 0, y: 0 });
  return { x: cx / (3 * A), y: cy / (3 * A) };
}
function outlineSize(V: Pt[]): number {
  const b = emptyB();
  for (const p of V) grow(b, p);
  return Math.max(b.maxX - b.minX, b.maxY - b.minY);
}

/* ------------------------------------------------------------------ border rounds */

function layoutBorder(
  graph: Graph, params: ParamSet, B: Piece, outline: Pt[], entries: Entry[], vertices: { at: number; kind: string }[],
  nodes: (ChartNode | undefined)[], gpos: (a: Anchor) => Pt | undefined, mm: number,
): { rounds: ChartRound[]; courses: { round: number; h: number; d: string }[] } {
  const rounds: ChartRound[] = [];
  const courses: { round: number; h: number; d: string }[] = [];
  if (outline.length < 3) {
    // no outline (circles, an open walk): each stitch beside what it is worked into
    for (let gi = B.firstRound; gi <= B.lastRound; gi++) {
      const R = graph.rounds[gi];
      for (let id = R.first; id >= 0 && id <= R.last; id++) {
        const g0 = graph.nodes[id];
        const p = g0.into.map(gpos).find((q) => !!q) ?? { x: 0, y: 0 };
        nodes[id] = { id, round: gi, kind: g0.type === 'ch' ? 'chain' : g0.type === 'slst' ? 'slst' : 'stitch', type: g0.type, symbol: symbolOf(g0), x: p.x, y: p.y - 0.6, rot: -Math.PI / 2, legs: [p], cx: p.x, cy: p.y - 0.3, s: 0, course: true, r: 0 };
      }
    }
    return { rounds, courses };
  }
  const G = outlineGeo(outline);
  // corner targets of the perimeter: snapped to their vertex (an outward corner's group fans round it)
  const cornerVertex = new Map<string, number>();
  for (const v of vertices) {
    if (v.kind === 'straight') continue;
    const e = entries[v.at];
    if (!e) continue;
    const p = gpos(entryAnchor(e));
    if (!p) continue;
    let bj = -1, bd = Infinity;
    G.V.forEach((q, j) => { if (Math.abs(G.turn[j]) < 0.15) return; const d = Math.hypot(q.x - p.x, q.y + p.y); if (d < bd) { bd = d; bj = j; } });
    if (bj >= 0 && bd < 2.5) cornerVertex.set(anchorId(entryAnchor(e)), bj);
  }
  const feat = new Map<number, Feat>(); // border node → where it sits on the outline
  let h0 = 0;
  for (let gi = B.firstRound; gi <= B.lastRound; gi++) {
    const R = graph.rounds[gi];
    if (R.first < 0) continue;
    const ids: number[] = [];
    for (let id = R.first; id <= R.last; id++) ids.push(id);
    let H = 0;
    for (const id of ids) { const g0 = graph.nodes[id]; if (g0.type !== 'ch' && g0.type !== 'slst') H = Math.max(H, heightOf(params, g0) / mm); }
    if (!(H > 0)) H = 0.8;
    const h = h0 + H;
    const C = courseAt(G, h);
    // desired course position of each node, from what it is worked into
    const want = ids.map((id) => {
      const g0 = graph.nodes[id];
      const ss: number[] = [];
      for (const a of g0.into) {
        let f: Feat | undefined;
        if (pieceOfAnchor(graph, a) === B.id) {
          const src = 'node' in a ? a.node : graph.spaces[a.space]?.chains[0];
          f = src !== undefined ? feat.get(src) : undefined;
        } else {
          const v = cornerVertex.get(anchorId(a));
          if (v !== undefined && G.turn[v] > 0) f = { v, a: 0.5 };
          else if (v !== undefined) f = { j: v, t: 0 };
          else { const p = gpos(a); if (p) { const pr = projectOnOutline(G, p); f = { j: pr.j, t: pr.t }; } }
        }
        if (f) ss.push('v' in f ? C.sOfArc(f.v, f.a) : C.sOfSeg(f.j, f.t));
      }
      if (!ss.length) return NaN;
      // mean on the loop
      const s0 = ss[0];
      let acc = 0;
      for (const s of ss) { let d = s - s0; d -= Math.round(d / C.L) * C.L; acc += d; }
      return s0 + acc / ss.length;
    });
    // unwrap in working order, interpolate the unanchored
    const tgt = want.slice();
    let lastS = NaN;
    for (let i = 0; i < tgt.length; i++) {
      if (Number.isNaN(tgt[i])) continue;
      if (!Number.isNaN(lastS)) { while (tgt[i] < lastS - C.L / 2) tgt[i] += C.L; while (tgt[i] > lastS + C.L / 2) tgt[i] -= C.L; }
      lastS = tgt[i];
    }
    const known = tgt.map((s, i) => (Number.isNaN(s) ? -1 : i)).filter((i) => i >= 0);
    if (!known.length) known.push(-1);
    for (let i = 0; i < tgt.length; i++) {
      if (!Number.isNaN(tgt[i])) continue;
      const a = [...known].reverse().find((k) => k >= 0 && k < i), b = known.find((k) => k > i);
      if (a !== undefined && b !== undefined) tgt[i] = tgt[a] + ((tgt[b] - tgt[a]) * (i - a)) / (b - a);
      else if (a !== undefined) tgt[i] = tgt[a] + 0.5 * (i - a);
      else if (b !== undefined) tgt[i] = tgt[b] - 0.5 * (b - i);
      else tgt[i] = 0.6 * i;
    }
    const wOf = (id: number) => {
      const g0 = graph.nodes[id];
      if (g0.type === 'slst') return 0.3;
      if (g0.type === 'ch') return 0.5;
      return Math.max(0.6, stitchParam(params, g0.type).width / mm) * 0.92;
    };
    const gap: number[] = [];
    for (let i = 0; i + 1 < ids.length; i++) gap.push((wOf(ids[i]) + wOf(ids[i + 1])) / 2);
    const sol = solveOrdered({
      target: tgt, weight: want.map((s) => (Number.isNaN(s) ? 0.02 : 1)), gap,
      maxSpan: Math.max(0.5, C.L - (wOf(ids[0]) + wOf(ids[ids.length - 1])) / 2),
    });
    const rb = emptyB();
    ids.forEach((id, i) => {
      const g0 = graph.nodes[id];
      const s = sol[i];
      const kind = g0.type === 'ch' ? 'chain' : g0.type === 'slst' ? 'slst' : 'stitch';
      const hh = kind === 'stitch' ? h : kind === 'chain' ? h0 + H * 0.6 : h0 + Math.min(0.35, H * 0.4);
      const Ck = kind === 'stitch' ? C : courseAt(G, Math.max(0.05, hh));
      const at = Ck.at(kind === 'stitch' ? s : (s / C.L) * Ck.L);
      const legs = kind === 'stitch' ? g0.into.map(gpos).filter((p): p is Pt => !!p) : [];
      const top = at.p;
      let rot: number;
      if (kind === 'stitch' && legs.length) {
        const mx = legs.reduce((a, p) => a + p.x, 0) / legs.length, my = legs.reduce((a, p) => a + p.y, 0) / legs.length;
        rot = Math.atan2(top.y - my, top.x - mx);
      } else if (kind === 'stitch') rot = ang(at.n);
      else rot = ang(at.n) + Math.PI / 2;
      let cx = top.x, cy = top.y;
      if (kind === 'stitch') { cx = top.x - Math.cos(rot) * Math.min(0.4, H / 2); cy = top.y - Math.sin(rot) * Math.min(0.4, H / 2); }
      nodes[id] = {
        id, round: gi, kind, type: g0.type, symbol: symbolOf(g0), x: top.x, y: top.y, rot, legs, cx, cy, s, course: true, r: hh,
      };
      feat.set(id, C.feat(s));
      grow(rb, top, 0.5);
    });
    const first = nodes[ids[0]]!;
    const la = C.at(sol[0] - 0.9).p;
    const n0 = C.at(sol[0] - 0.9).n;
    const labelAt = add(la, n0, -H / 2);
    grow(rb, labelAt, 0.4);
    const k = gi - B.firstRound + 1;
    rounds.push({
      index: gi, label: R.label, short: `B${k}`, kind: 'round', r: h, r0: h0, rOuter: h + 0.3, dir: 1, joined: true,
      labelAt, first: R.first, last: R.last, bounds: rb, spiral: 0, s0: first.s, border: true,
    });
    courses.push({ round: gi, h, d: coursePath(C) });
    h0 = h;
  }
  return { rounds, courses };
}
