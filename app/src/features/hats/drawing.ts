/**
 * The side drawing of a hat, seen from a little above: every round at its own height, in its own colour, with its
 * stripes, puffs, bobbles, raised lines and ribs where they are worked. It shows what the 3D view cannot: a rib
 * folded up, an edge rolled up. The outline is a drawing (a dome, or a flat top), not a simulation; the band is
 * as wide as the stitches make it before it stretches. Pure; millimetres in, SVG paths out.
 */
import { isSetOn, type HatPlan, type HatRound } from '@/core/hat';
import { stitchParam } from '@/core/params';

export interface Shape { d: string; color?: string }
export interface Dot { x: number; y: number; rx: number; ry: number; color?: string }
/** Ridges and hollows are cut off at the outline of their part, dots may stand out over it. */
export interface HatDrawing {
  /** x, y, width, height of everything drawn */
  box: [number, number, number, number];
  /** Filled areas from the back to the front. */
  areas: Shape[];
  /** Outlines of the parts, for shade and edge: from the back to the front. */
  parts: string[];
  /** One thin line where a round ends. */
  rounds: string;
  /** Raised stitches and the hollows between them. */
  ridges: string;
  hollows: string;
  /** Lines of increases on the crown. */
  lines: string;
  dots: Dot[];
  /** Order: brim behind, body, then what is folded or rolled over it. `parts[k]` belongs to `layers[k]`. */
  layers: { areas: Shape[]; part: string; rounds: string; ridges: string; hollows: string; lines: string; dots: Dot[] }[];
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

interface Row { round: HatRound; from: Ring; to: Ring }

/** Marks of one round between its two rings: columns of posts, puffs and bobbles, at the stitches where they are. */
function marks(row: Row, tallMm: number, wide: number, layer: HatDrawing['layers'][number]) {
  const { text, count, color } = row.round, codes = stitchesOf(text, count);
  const seen = (a: number) => Math.cos(a) > 0.04;
  for (const t of row.round.lines ?? []) {
    const a = 2 * Math.PI * t;
    if (seen(a) || row.to.z > -row.to.r * 0.2) layer.lines += `M${at(row.from, a).map(f).join(' ')}L${at(row.to, a).map(f).join(' ')}`;
  }
  if (!codes) return;
  const angle = (j: number) => (2 * Math.PI * (j + 0.5)) / count - Math.PI / 2 - 0.4;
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

export function drawHat(p: HatPlan): HatDrawing {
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

  const layers: HatDrawing['layers'] = [];
  const layer = (rs: HatRound[], gs: Ring[], whole: boolean, tall: (r: HatRound) => number) => {
    const L: HatDrawing['layers'][number] = { areas: [], part: '', rounds: '', ridges: '', hollows: '', lines: '', dots: [] };
    // the furthest edge first, each nearer part over it
    const upTo: Pt[][] = [hull(circle(gs[0]))];
    for (let k = 1; k < gs.length; k++) upTo.push(hull([...upTo[k - 1], ...circle(gs[k])]));
    for (let k = rs.length - 1; k >= 0; k--) if (k === rs.length - 1 || rs[k].color !== rs[k + 1].color) L.areas.push({ d: poly(upTo[k + 1]), color: rs[k].color });
    L.part = poly(upTo[upTo.length - 1]);
    rs.forEach((r, k) => {
      if (whole || k < rs.length - 1) L.rounds += front(gs[k + 1]);
      marks({ round: r, from: gs[k], to: gs[k + 1] }, tall(r), wideOf, L);
    });
    return L;
  };
  const tall = (r: HatRound) => r.height;

  if (d.brim === 'bucket' || d.brim === 'sun') {
    // each round as wide as its stitches make it, the rest of its height downwards
    for (const r of brim) { const g = out[out.length - 1], wide = Math.min((r.count * wideOf) / TAU, g.r + r.height * 0.985); out.push({ r: wide, z: g.z - Math.sqrt(Math.max(0, r.height ** 2 - (wide - g.r) ** 2)), x: 0 }); }
    layers.push(layer(brim, out, true, tall), layer(body, rings, true, tall));
  } else if (d.brim === 'rolled') {
    // a roll as thick as it is deep, standing on the edge
    const deep = p.finished.brimCm * 10, bodyDown = [...rings, { ...brimFrom, z: brimFrom.z - deep * 0.6 }];
    layers.push(layer([...body, body[body.length - 1]], bodyDown, false, tall));
    const roll: Ring[] = Array.from({ length: 9 }, (_, k) => { const a = (Math.PI * k) / 8; return { r: R + 0.32 * deep * Math.sin(a), z: brimFrom.z - (deep * (1 - Math.cos(a))) / 2, x: 0 }; });
    const color = brim[brim.length - 1].color, L: HatDrawing['layers'][number] = { areas: [], part: '', rounds: front(roll[2]) + front(roll[5]), ridges: '', hollows: '', lines: '', dots: [] };
    L.part = strip(roll); L.areas.push({ d: L.part, color }); layers.push(L);
  } else if (d.brim === 'folded') {
    const deep = p.finished.brimCm * 10, bottom = brimFrom.z - extra * (brim[0]?.height ?? 0) - deep;
    layers.push(layer([...body, body[body.length - 1]], [...rings, { ...brimFrom, z: bottom }], false, tall));
    // the outer half: its last round is the upper edge
    const seen = Math.ceil(own.length / 2), each = deep / seen, R2 = R + 3;
    const cuff: Ring[] = Array.from({ length: seen + 1 }, (_, k) => ({ r: k ? R2 : R + 0.5, z: bottom + deep - k * each, x: 0 }));
    const L: HatDrawing['layers'][number] = { areas: [], part: strip(cuff), rounds: '', ridges: '', hollows: '', lines: '', dots: [] };
    L.areas.push({ d: L.part, color: own[own.length - 1].color });
    for (let k = 0; k < seen; k++) marks({ round: own[own.length - 1], from: cuff[k], to: cuff[k + 1] }, each, wideOf, L);
    L.rounds = front(cuff[0]);
    layers.push(L);
  } else if (brim.length) {
    for (const r of brim) { const g = out[out.length - 1]; out.push({ r: R, z: g.z - r.height, x: 0 }); }
    if (slouch) layers.push(layer(brim, out, true, tall), layer(body, rings, true, tall));
    else layers.push(layer([...body, ...brim], [...rings, ...out.slice(1)], true, tall));
  } else layers.push(layer(body, rings, true, tall));

  // a slouchy hat leans: everything above its band moves over, the top the most
  const lean = slouch ? wideR * 0.42 : 0;
  if (lean) {
    const lower = -brimFrom.z * COS, upper = -rings[0].z * COS;
    const move = (x: number, y: number): Pt => { const t = Math.max(0, Math.min(1.2, (lower - y) / (lower - upper))); return [x + lean * t ** 1.7, y + wideR * 0.16 * t ** 2.4]; };
    for (const L of layers) lean2(L, move);
  }
  const xs: number[] = [], ys: number[] = [];
  for (const L of layers) for (const [, x, y] of L.part.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)) { xs.push(+x); ys.push(+y); }
  const x0 = Math.min(...xs) - 4, y0 = Math.min(...ys) - 4, all = <K extends 'rounds' | 'ridges' | 'hollows' | 'lines'>(k: K) => layers.map((l) => l[k]).join('');
  return {
    box: [x0, y0, Math.max(...xs) + 4 - x0, Math.max(...ys) + 4 - y0], layers,
    areas: layers.flatMap((l) => l.areas), parts: layers.map((l) => l.part), rounds: all('rounds'), ridges: all('ridges'), hollows: all('hollows'), lines: all('lines'), dots: layers.flatMap((l) => l.dots),
  };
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
function lean2(L: HatDrawing['layers'][number], move: (x: number, y: number) => Pt) {
  const arcs = (d: string) => d.replace(/M(-?[\d.]+) (-?[\d.]+)A([\d.]+) ([\d.]+) 0 0 0 (-?[\d.]+) (-?[\d.]+)/g, (_, x, y, rx, ry, x2) => {
    const c = (+x + +x2) / 2;
    return `M${Array.from({ length: 25 }, (_v, k) => { const a = -Math.PI / 2 + (Math.PI * k) / 24; return `${f(c + rx * Math.sin(a))} ${f(+y + ry * Math.cos(a))}`; }).join('L')}`;
  });
  const go = (d: string) => arcs(d).replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => move(+x, +y).map(f).join(' '));
  L.part = go(L.part); L.areas = L.areas.map((a) => ({ ...a, d: go(a.d) }));
  L.rounds = go(L.rounds); L.ridges = go(L.ridges); L.hollows = go(L.hollows); L.lines = go(L.lines);
  L.dots = L.dots.map((o) => { const [x, y] = move(o.x, o.y); return { ...o, x, y }; });
}
