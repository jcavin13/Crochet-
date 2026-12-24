/**
 * The side drawing of a hat, seen from a little above: every round at its own height, in its own colour, with its
 * stripes, puffs, bobbles, raised lines and ribs where they are worked. It shows what the 3D view cannot: a rib
 * folded up, an edge rolled up. The outline is a drawing (a dome, or a flat top), not a simulation; the band is
 * as wide as the stitches make it before it stretches. Earflaps hang straight down from the edge, at the stitches where
 * they are worked. Pure; millimetres in, SVG paths out.
 */
import { isSetOn, type FlapPlan, type HatPlan, type HatRound } from '@/core/hat';
import { stitchParam } from '@/core/params';

export interface Shape { d: string; color?: string }
export interface Dot { x: number; y: number; rx: number; ry: number; color?: string }
export interface Layer {
  /** Filled areas from the back to the front. */
  areas: Shape[];
  /** Outline, for shade and edge. Lines are cut off at it; dots may stand out over it. */
  part: string;
  /** One thin line where a round ends. */
  rounds: string;
  /** Raised stitches and the hollows between them. */
  ridges: string;
  hollows: string;
  /** Lines of increases on the crown. */
  lines: string;
  dots: Dot[];
  /** Ties. */
  cords?: { d: string; color?: string };
  /** One even shade over all of it (0 to 1) in place of the round one. */
  shade?: number;
}
export interface HatDrawing {
  /** x, y, width, height of everything drawn */
  box: [number, number, number, number];
  /** From the back to the front: a brim behind, the body, then what is folded or rolled over it. */
  layers: Layer[];
}

/** How far above the edge the eye is (radians). */
const EYE = 0.27;
const SIN = Math.sin(EYE), COS = Math.cos(EYE);

interface Ring { r: number; z: number; x: number }
type Pt = [number, number];

const f = (n: number) => String(Math.round(n * 10) / 10);
const at = (g: Ring, a: number): Pt => [g.x + g.r * Math.sin(a), -g.z * COS + g.r * SIN * Math.cos(a)];
const poly = (ps: Pt[]) => `M${ps.map((p) => `${f(p[0])} ${f(p[1])}`).join('L')}Z`;

function hull(points: Pt[]): Pt[] {
  const p = [...points].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const half = (list: Pt[]) => { const h: Pt[] = []; for (const q of list) { while (h.length > 1 && cross(h[h.length - 2], h[h.length - 1], q) <= 0) h.pop(); h.push(q); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())];
}
const circle = (g: Ring, n = 40): Pt[] => Array.from({ length: n }, (_, k) => at(g, (2 * Math.PI * k) / n));
/** The near half of a ring, from left to right. */
const front = (g: Ring) => `M${f(g.x - g.r)} ${f(-g.z * COS)}A${f(g.r)} ${f(g.r * SIN)} 0 0 0 ${f(g.x + g.r)} ${f(-g.z * COS)}`;

/** A curve given by many points, read at a length along it. */
function along(points: [number, number][]) {
  const at = [0];
  for (let k = 1; k < points.length; k++) at.push(at[k - 1] + Math.hypot(points[k][0] - points[k - 1][0], points[k][1] - points[k - 1][1]));
  return (s: number): [number, number] => {
    const last = points.length - 1;
    if (s >= at[last]) return [points[last][0], points[last][1] - (s - at[last])];
    const k = Math.max(1, at.findIndex((v) => v >= s)), t = (s - at[k - 1]) / (at[k] - at[k - 1] || 1), a = points[k - 1], b = points[k];
    return [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])];
  };
}
/** The top of the hat from the middle out: a dome, or a flat top with a rounded edge; then straight down. */
function topCurve(R: number, flat: boolean, rise: number) {
  const pts: [number, number][] = [];
  if (flat) {
    const c = Math.min(12, R / 3);
    pts.push([0, 0], [R - c, -c * 0.12]);
    for (let k = 1; k <= 12; k++) { const a = (k / 12) * (Math.PI / 2); pts.push([R - c + c * Math.sin(a), -c * 0.12 - c * 0.88 * (1 - Math.cos(a))]); }
  } else for (let k = 0; k <= 60; k++) { const a = (k / 60) * (Math.PI / 2); pts.push([R * Math.sin(a), -rise * R * (1 - Math.cos(a))]); }
  return along(pts);
}

/**
 * A brim that stands out: one even slope from the band to the edge, as long as its rounds are high together and as wide at
 * the edge as its last round's stitches make it. Read round by round the counts are a staircase (six more, six more, none),
 * and drawn that way a brim comes out too flat; the 3D view (core/sim/brim.ts) lays it within 1 cm of this slope.
 */
export function brimSlope(rounds: Pick<HatRound, 'count' | 'height'>[], from: { r: number; z: number }, stitchWidth: number): { r: number; z: number }[] {
  const long = rounds.reduce((t, r) => t + r.height, 0), out = (rounds[rounds.length - 1].count * stitchWidth) / (2 * Math.PI) - from.r;
  const wide = Math.min(out, long * 0.985), drop = Math.sqrt(long * long - wide * wide);
  let s = 0;
  return rounds.map((r) => { s += r.height / long; return { r: from.r + s * wide, z: from.z - s * drop }; });
}

/** From where the hat is seen, as worn. Without one: turned a little, so that stripes, texture and one flap show. */
export type HatView = 'front' | 'side' | 'back';
/** The part of the hat that faces the eye, in turns from the centre back (the round goes on from there to the right side of the head). */
const FACING: Readonly<Record<HatView, number>> = { front: 0.5, side: 0.25, back: 0 };
/** Ties are far longer than the hat is high, so they are drawn at this share of their length (the page says so). */
export const TIE_DRAWN = 0.4;
const PLAIN = 0.25 + 0.2 / Math.PI, TURNED = 0.36;

interface Row { round: HatRound; from: Ring; to: Ring; /** see FACING */ facing: number }

/** Marks of one round between its two rings: columns of posts, puffs and bobbles, at the stitches where they are. */
function marks(row: Row, tallMm: number, wide: number, layer: Layer) {
  const { text, count, color } = row.round, codes = stitchesOf(text, count);
  const seen = (a: number) => Math.cos(a) > 0.04;
  for (const t of row.round.lines ?? []) {
    const a = 2 * Math.PI * (t - (row.facing === PLAIN ? 0 : row.facing));
    if (seen(a) || row.to.z > -row.to.r * 0.2) layer.lines += `M${at(row.from, a).map(f).join(' ')}L${at(row.to, a).map(f).join(' ')}`;
  }
  if (!codes) return;
  const angle = (j: number) => 2 * Math.PI * ((j + 0.5) / count - row.facing);
  let runStart = -1;
  codes.forEach((c, j) => {
    const a = angle(j);
    if (c === 'f') {
      if (seen(a)) { const [x1, y1] = at(row.from, a), [x2, y2] = at(row.to, a); layer.ridges += `M${f(x1)} ${f(y1)}L${f(x2)} ${f(y2)}`; }
    } else if (c === 'o' || c === 'u') {
      if (!seen(a)) return;
      const mid: Ring = { r: (row.from.r + row.to.r) / 2 + 1.5, z: (row.from.z + row.to.z) / 2, x: (row.from.x + row.to.x) / 2 }, [x, y] = at(mid, a), w = Math.min(wide * (c === 'o' ? 0.86 : 0.62), tallMm * 0.68);
      layer.dots.push({ x, y, rx: Math.max(w * 0.45, w * Math.cos(a)), ry: w * (c === 'o' ? 1 : 1.2), color });
    }
    // posts at the back: a short line across, over the whole run
    if (c === 'b' && codes[j - 1] !== 'b') runStart = j;
    if (c === 'b' && codes[j + 1] !== 'b' && runStart >= 0) {
      const a1 = angle(runStart - 0.4), a2 = angle(j + 0.4), mid: Ring = { r: (row.from.r + row.to.r) / 2, z: (row.from.z + row.to.z) / 2, x: (row.from.x + row.to.x) / 2 };
      if (seen(a1) && seen(a2)) layer.hollows += `M${at(mid, a1).map(f).join(' ')}L${at(mid, a2).map(f).join(' ')}`;
      runStart = -1;
    }
  });
}

/** One letter per stitch of a round with posts, puffs or bobbles (f front, b back, o bobble, u puff, . plain), or null for any other round. */
export function stitchesOf(text: string, count: number): string[] | null {
  if (!/puff|bobble|[fb]p/.test(text)) return null;
  const read = (part: string) => part.split(', ').flatMap((s) => {
    const m = s.match(/^(\w+) (?:in|around) (same|next)(?: (\d+))? st/);
    return m ? Array<string>(m[3] ? Number(m[3]) : 1).fill(m[1] === 'bobble' ? 'o' : m[1] === 'puff' ? 'u' : m[1].startsWith('fp') ? 'f' : m[1].startsWith('bp') ? 'b' : '.') : [];
  });
  const rep = text.match(/^(.*?), \*(.*)\* x(\d+), join/);
  const out = rep ? [...read(rep[1]), ...Array(Number(rep[3])).fill(read(rep[2])).flat()] : read(text);
  return out.length === count ? out : null;
}

export function drawHat(p: HatPlan, view?: HatView): HatDrawing {
  const facing = view ? FACING[view] : p.flaps ? TURNED : PLAIN;
  const TAU = 2 * Math.PI, d = p.design, setOn = isSetOn(d.brim);
  const R = (p.finished.circumferenceCm * 10) / TAU, wideR = (p.finished.sidesCm * 10) / TAU, slouch = wideR > R * 1.05;
  const wideOf = stitchParam(p.params, d.stitch).width;
  const body = p.rounds.filter((r) => r.part !== 'brim'), brim = p.rounds.filter((r) => r.part === 'brim');
  const curve = topCurve(slouch ? wideR : R, setOn, slouch ? 0.72 : 1.05);

  /* the rings between the rounds, the middle of the crown at height 0 */
  const rings: Ring[] = [{ r: 0.5, z: 0, x: 0 }];
  let s = 0;
  for (const r of body) { s += r.height; const [x, z] = curve(s); rings.push({ r: x, z, x: 0 }); }
  // drawn in to the band over the last rounds of the sides
  if (slouch) { const n = Math.min(3, body.length - 1); for (let k = 0; k <= n; k++) { const g = rings[rings.length - 1 - (n - k)]; g.r = Math.min(g.r, wideR + (R - wideR) * (k / n) ** 1.6); } }
  const brimFrom = rings[rings.length - 1], out: Ring[] = [{ ...brimFrom }];
  const own = d.brim === 'folded' ? brim.filter((r) => /[fb]p/.test(r.text)) : brim, extra = d.brim === 'folded' ? brim.length - own.length : 0;

  const layers: Layer[] = [];
  const layer = (rs: HatRound[], gs: Ring[], whole: boolean, tall: (r: HatRound) => number) => {
    const L: Layer = { areas: [], part: '', rounds: '', ridges: '', hollows: '', lines: '', dots: [] };
    // the furthest edge first, each nearer part over it
    const upTo: Pt[][] = [hull(circle(gs[0]))];
    for (let k = 1; k < gs.length; k++) upTo.push(hull([...upTo[k - 1], ...circle(gs[k])]));
    for (let k = rs.length - 1; k >= 0; k--) if (k === rs.length - 1 || rs[k].color !== rs[k + 1].color) L.areas.push({ d: poly(upTo[k + 1]), color: rs[k].color });
    L.part = poly(upTo[upTo.length - 1]);
    rs.forEach((r, k) => {
      if (whole || k < rs.length - 1) L.rounds += front(gs[k + 1]);
      marks({ round: r, from: gs[k], to: gs[k + 1], facing }, tall(r), wideOf, L);
    });
    return L;
  };
  const tall = (r: HatRound) => r.height;

  if (d.brim === 'bucket' || d.brim === 'sun') {
    // each round as wide as its stitches make it, the rest of its height downwards
    for (const g of brimSlope(brim, brimFrom, wideOf)) out.push({ ...g, x: 0 });
    layers.push(layer(brim, out, true, tall), layer(body, rings, true, tall));
  } else if (d.brim === 'rolled') {
    // a roll as thick as it is deep, standing on the edge
    const deep = p.finished.brimCm * 10, bodyDown = [...rings, { ...brimFrom, z: brimFrom.z - deep * 0.6 }];
    layers.push(layer([...body, body[body.length - 1]], bodyDown, false, tall));
    const roll: Ring[] = Array.from({ length: 9 }, (_, k) => { const a = (Math.PI * k) / 8; return { r: R + 0.32 * deep * Math.sin(a), z: brimFrom.z - (deep * (1 - Math.cos(a))) / 2, x: 0 }; });
    const color = brim[brim.length - 1].color, L: Layer = { areas: [], part: '', rounds: front(roll[2]) + front(roll[5]), ridges: '', hollows: '', lines: '', dots: [] };
    L.part = strip(roll); L.areas.push({ d: L.part, color }); layers.push(L);
  } else if (d.brim === 'folded') {
    const deep = p.finished.brimCm * 10, bottom = brimFrom.z - extra * (brim[0]?.height ?? 0) - deep;
    layers.push(layer([...body, body[body.length - 1]], [...rings, { ...brimFrom, z: bottom }], false, tall));
    // the outer half: its last round is the upper edge
    const seen = Math.ceil(own.length / 2), each = deep / seen, R2 = R + 3;
    const cuff: Ring[] = Array.from({ length: seen + 1 }, (_, k) => ({ r: k ? R2 : R + 0.5, z: bottom + deep - k * each, x: 0 }));
    const L: Layer = { areas: [], part: strip(cuff), rounds: '', ridges: '', hollows: '', lines: '', dots: [] };
    L.areas.push({ d: L.part, color: own[own.length - 1].color });
    for (let k = 0; k < seen; k++) marks({ round: own[own.length - 1], from: cuff[k], to: cuff[k + 1], facing }, each, wideOf, L);
    L.rounds = front(cuff[0]);
    layers.push(L);
  } else if (brim.length) {
    for (const r of brim) { const g = out[out.length - 1]; out.push({ r: R, z: g.z - r.height, x: 0 }); }
    if (slouch) layers.push(layer(brim, out, true, tall), layer(body, rings, true, tall));
    else layers.push(layer([...body, ...brim], [...rings, ...out.slice(1)], true, tall));
  } else layers.push(layer(body, rings, true, tall));

  if (p.flaps) {
    const edge = out[out.length - 1], hung = p.flaps.at.map((n) => hangFlap(p.flaps!, n, p.stitches, { r: R, z: edge.z, x: 0 }, facing, stitchParam(p.params, 'ch').width));
    layers.unshift(...hung.flatMap((h) => (h.far ? [h.far] : []))); layers.push(...hung.flatMap((h) => (h.near ? [h.near] : [])));
  }

  // a slouchy hat leans: everything above its band moves over, the top the most. With flaps it is plain where the face
  // is, and the hat falls to the back: away from the face, or straight towards or away from the eye.
  const lean = wideR * 0.42 * (!p.flaps ? 1 : view === 'front' || view === 'back' ? 0 : -1);
  if (slouch) {
    const lower = -brimFrom.z * COS, upper = -rings[0].z * COS;
    const move = (x: number, y: number): Pt => { const t = Math.max(0, Math.min(1.2, (lower - y) / (lower - upper))); return [x + lean * t ** 1.7, y + wideR * 0.16 * t ** 2.4]; };
    for (const L of layers) moved(L, move);
  }
  const xs: number[] = [], ys: number[] = [];
  for (const L of layers) for (const [, x, y] of `${L.part}${L.cords?.d ?? ''}`.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)) { xs.push(+x); ys.push(+y); }
  const x0 = Math.min(...xs) - 4, y0 = Math.min(...ys) - 4;
  return { box: [x0, y0, Math.max(...xs) + 4 - x0, Math.max(...ys) + 4 - y0], layers };
}

/** One flap, hanging straight down from the edge: the part on the near side of the hat, and the part on the far side, whose inside shows. */
function hangFlap(F: FlapPlan, start: number, band: number, edge: Ring, facing: number, chain: number): { near?: Layer; far?: Layer } {
  const TAU = 2 * Math.PI, mid = (start + F.stitches / 2) / band - facing, centre = TAU * (mid - Math.round(mid));
  const widths = [F.counts[0], ...F.counts], ring = (k: number): Ring => ({ ...edge, z: edge.z - k * F.rowMm });
  const half = (k: number) => (TAU * widths[k]) / band / 2;
  // the edge as yarn lies, not as a saw: corners cut twice, from the hat's edge to the middle of the tip
  let side: Pt[] = [...widths.map((_, k): Pt => [half(k), k]), [0, widths.length - 1]];
  for (let n = 0; n < 2; n++) side = side.flatMap((q, k): Pt[] => {
    const o = side[k + 1], mix = (t: number): Pt => [q[0] + t * (o[0] - q[0]), q[1] + t * (o[1] - q[1])];
    return k === side.length - 1 ? [q] : k === 0 ? [q, mix(0.75)] : k === side.length - 2 ? [mix(0.25)] : [mix(0.25), mix(0.75)];
  });
  /** The flap between two angles, seen or not; the angle runs on past the side of the hat. */
  const piece = (lo: number, hi: number, inside: boolean): Layer | undefined => {
    const L: Layer = { areas: [], part: '', rounds: '', ridges: '', hollows: '', lines: '', dots: [], shade: inside ? 0.42 : 0.05 + 0.2 * Math.min(1, Math.abs(centre) / (Math.PI / 2)) };
    const left: Pt[] = [], right: Pt[] = [];
    const line = (k: number, h: number): Pt[] | undefined => {
      const a = Math.max(lo, centre - h), b = Math.min(hi, centre + h);
      return b - a < 1e-6 ? undefined : Array.from({ length: 9 }, (_, i) => at(ring(k), a + ((b - a) * i) / 8));
    };
    side.forEach(([h, k], n) => {
      const l = line(k, h);
      if (!l) return;
      if (n === 0) left.push(...l.slice().reverse()); else { left.push(l[0]); right.push(l[8]); }
    });
    for (let k = 1; k < widths.length; k++) { const l = line(k, half(k)); if (l) L.rounds += `M${l.map((q) => q.map(f).join(' ')).join('L')}`; }
    if (left.length < 10) return undefined;
    L.part = poly([...left, ...right.reverse()]);
    L.areas = [{ d: L.part, color: F.color }];
    if (F.ties && centre >= lo && centre < hi) {
      // a tie hangs from the middle of the tip
      const [x, y] = at(ring(widths.length - 1), centre), long = F.ties * chain * COS * TIE_DRAWN, out = Math.sign(centre || 1) * 5;
      L.cords = { d: `M${f(x)} ${f(y)}C${f(x + out)} ${f(y + long * 0.3)} ${f(x - out)} ${f(y + long * 0.65)} ${f(x + out * 0.4)} ${f(y + long)}`, color: F.color };
    }
    return L;
  };
  const H = Math.PI / 2, near = piece(-H, H, false);
  const far = [piece(-3 * H, -H, true), piece(H, 3 * H, true)].filter((x): x is Layer => !!x);
  // a flap at the very back of the view crosses the far middle: one piece on either side of it
  return { near, far: far.length > 1 ? { ...far[0], part: far[0].part + far[1].part, areas: [...far[0].areas, ...far[1].areas], rounds: far[0].rounds + far[1].rounds, cords: far[0].cords ?? far[1].cords } : far[0] };
}

/** The near side between the first and the last ring, with the ends as the rings between them bulge. */
function strip(gs: Ring[]): string {
  const a = gs[0], b = gs[gs.length - 1], ps: Pt[] = [], n = 40;
  for (let k = 0; k <= n; k++) ps.push(at(a, -Math.PI / 2 + (Math.PI * k) / n));
  for (const g of gs.slice(1, -1)) ps.push(at(g, Math.PI / 2));
  for (let k = n; k >= 0; k--) ps.push(at(b, -Math.PI / 2 + (Math.PI * k) / n));
  for (const g of gs.slice(1, -1).reverse()) ps.push(at(g, -Math.PI / 2));
  return poly(ps);
}

/** Moves every point of a layer; the arcs of its rounds become short lines first. */
function moved(L: Layer, move: (x: number, y: number) => Pt) {
  const arcs = (d: string) => d.replace(/M(-?[\d.]+) (-?[\d.]+)A([\d.]+) ([\d.]+) 0 0 0 (-?[\d.]+) (-?[\d.]+)/g, (_, x, y, rx, ry, x2) => {
    const c = (+x + +x2) / 2;
    return `M${Array.from({ length: 25 }, (_v, k) => { const a = -Math.PI / 2 + (Math.PI * k) / 24; return `${f(c + rx * Math.sin(a))} ${f(+y + ry * Math.cos(a))}`; }).join('L')}`;
  });
  const go = (d: string) => arcs(d).replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => move(+x, +y).map(f).join(' '));
  L.part = go(L.part); L.areas = L.areas.map((a) => ({ ...a, d: go(a.d) }));
  L.rounds = go(L.rounds); L.ridges = go(L.ridges); L.hollows = go(L.hollows); L.lines = go(L.lines);
  L.dots = L.dots.map((o) => { const [x, y] = move(o.x, o.y); return { ...o, x, y }; });
}
