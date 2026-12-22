/**
 * A mitred frame worked lengthwise (core/edging/frame.ts): a strip whose rows turn three corners
 * — "(dc, ch 1, dc) in next st" on Row 2, "(2 dc, ch 1, 2 dc) in next ch-1 sp" on every row after,
 * in the same column — and begins and ends at the fourth, split ("3 dc in next st" at both ends of
 * every row; the ends are sewn into the fourth mitre). Laid out as rows it is a straight strip with
 * a wedge of crowded increases at each corner.
 *
 * It is drawn turned: the strip's inner edge (the row the corners start on) runs round a
 * rectangle — up the left side, along the top, down the right, back along the bottom — each row
 * standing out from it, and at a corner the row turns on the rectangle's offset by its height,
 * the corner rounded a little (radius Q·h), the corner chains on the diagonal.
 * A point of the strip (x along it, h above the inner edge) maps to
 *   on a side:    V + (x − xs)·t + h·n                      (V the side's first vertex, t its direction, n outward)
 *   at a corner:  the zone |x − c| < Z — Z = κ × the frame's height, no more than half the shorter
 *                 side beside it — laid evenly along the turned row's 2·Z + (2(1 − Q) + Qπ/2)·h,
 *                 the diagonal at x = c; on the inner edge (h = 0) the zone is the sides' own
 *                 length, so the cloth's corner stays square;
 *   at the ends:  half a corner each, the two ends meeting on the fourth corner's diagonal.
 * The map is continuous, so legs, chain arcs and the symbols' directions follow. Before it, each
 * row's corner stitches are set over what they are worked into at their own width (fanCorners):
 * in the strip they were squeezed into a few stitches' width, and drawn so the corners crowded
 * (round 7: up to 38 overlapping symbols a frame) or left the sides' last stitches standing apart.
 */
import type { Graph } from '../graph';
import { anchorKey, anchorNodes } from './anchors';
import type { Bounds, ChartLayout, Pt } from './types';

export interface MitreFrame {
  /** strip x of the three corner columns, and of the strip's two ends */
  c: number[];
  xa: number;
  xb: number;
  /** strip y of the inner edge (the base of the row the corners start on) */
  baseY: number;
  /** half-width the strip gave a corner's stitches at height h: (h, r) knots, h increasing (the
   *  detection's record: a frame turns its corners on two rows or more) */
  knots: { h: number; r: number }[];
  /** the same for the split corner's halves at the ends */
  endKnots: { h: number; r: number }[];
  /**
   * Row by row, each corner's stitches (and its chain) and each end's, in working order, with the
   * strip x they centre on and the row's height: the corners' groups, set at their own width
   */
  segs: { k: number; at: number; h: number; ids: number[] }[];
}

/** The ch-1 corners of round k: chain-space id → the anchor key both its neighbours are worked into. */
function cornersOf(graph: Graph, k: number): Map<number, string> {
  const nodes = graph.nodes;
  const m = new Map<number, string>();
  for (const sp of graph.spaces) {
    if (sp.round !== k || sp.kind !== 'chsp' || sp.chains.length !== 1) continue;
    const c = sp.chains[0], a = nodes[c - 1], b = nodes[c + 1];
    if (!a || !b || a.round !== k || b.round !== k || a.into.length !== 1 || b.into.length !== 1) continue;
    if (a.type === 'ch' || b.type === 'ch') continue;
    const ka = anchorKey(a.into[0]), kb = anchorKey(b.into[0]);
    if (ka === kb) m.set(sp.id, ka);
  }
  return m;
}

/**
 * The corner stacks of a mitred frame, from the graph alone (the rows layout reads it before it lays
 * the rows out): each stack the ch-1 corners of one column, top row first, and the row they start
 * on. Null for anything else.
 */
export function mitreStacks(graph: Graph): { stacks: number[][]; r0: number } | null {
  const R = graph.rounds;
  if (graph.pieces || R.length < 3 || R.some((r) => r.kind !== 'row' && r.kind !== 'foundation')) return null;
  const last = R.length - 1;
  // stacks from the top row down
  let stacks: number[][] = [...cornersOf(graph, last).keys()].map((s) => [s]);
  for (let k = last - 1; k >= 1 && stacks.length; k--) {
    const below = cornersOf(graph, k);
    if (!below.size) break;
    const next: number[][] = [];
    let grew = false;
    for (const st of stacks) {
      const key = cornersOf(graph, k + 1).get(st[st.length - 1]);
      const s = key?.startsWith('s') ? +key.slice(1) : -1;
      if (s >= 0 && below.has(s)) { next.push([...st, s]); grew = true; } else next.push(st);
    }
    if (!grew) break;
    stacks = next;
  }
  if (stacks.length !== 3) return null;
  const r0s = stacks.map((st) => graph.spaces[st[st.length - 1]].round);
  if (r0s.some((r) => r !== r0s[0]) || r0s[0] >= last || stacks.some((st) => st.length !== last - r0s[0] + 1)) return null;
  return { stacks, r0: r0s[0] };
}

/**
 * The corner columns of a mitred frame: three stacks of ch-1 corners, one per row from the row they
 * start on to the last, each worked between stitches into the corner below. Null for anything else
 * (a V-stitch row's ch-1 spaces are not worked the same way on the row after; a swatch of exactly
 * three shells would be, but its ends do not increase and its sides are not two pairs).
 */
export function mitreFrameOf(graph: Graph, out: ChartLayout): MitreFrame | null {
  if (out.mode !== 'rows' || out.project || out.shape || out.wave || graph.pieces) return null;
  const R = graph.rounds;
  const nodes = graph.nodes;
  const ms = mitreStacks(graph);
  if (!ms) return null;
  const { stacks, r0 } = ms;
  const last = R.length - 1;
  // the corner's first stitch below: the node both stitches round the first ch-1 are worked into
  const c: number[] = [];
  for (const st of stacks) {
    const key = cornersOf(graph, r0).get(st[st.length - 1]);
    if (!key?.startsWith('n')) return null;
    const n = out.nodes[+key.slice(1)];
    if (!n) return null;
    c.push(n.x);
  }
  c.sort((a, b) => a - b);
  // the inner edge: the row before the corners start
  const B = R[r0 - 1];
  const sts: number[] = [];
  // (a turning chain that counts as a stitch is the row's end stitch: "dc in 4th ch from hook")
  for (let id = B.first; id <= B.last; id++) if ((nodes[id].type !== 'ch' || (nodes[id].countsAs && nodes[id].role === 'tch' && nodes[id].into.length)) && out.nodes[id]?.legs.length) sts.push(id);
  if (sts.length < 8) return null;
  const xs = sts.map((id) => out.nodes[id].x);
  const xa = Math.min(...xs), xb = Math.max(...xs);
  const legY = sts.map((id) => out.nodes[id].legs.reduce((a, p) => a + p.y, 0) / out.nodes[id].legs.length);
  const baseY = legY.reduce((a, y) => a + y, 0) / legY.length;
  const s = [c[0] - xa, c[1] - c[0], c[2] - c[1], xb - c[2]];
  if (s.some((v) => v < 1.5)) return null;
  // two pairs of sides
  if (Math.abs(s[0] - s[2]) > 1.6 || Math.abs(s[1] - s[3]) > 1.6) return null;
  // and the ends increase on every row the corners do
  for (let k = r0; k <= last; k++) {
    const ids: number[] = [];
    for (let id = R[k].first; id <= R[k].last; id++) if (nodes[id].type !== 'ch' && nodes[id].type !== 'slst' && nodes[id].into.length === 1) ids.push(id);
    if (ids.length < 4) return null;
    const head = anchorKey(nodes[ids[0]].into[0]), tail = anchorKey(nodes[ids[ids.length - 1]].into[0]);
    if (anchorKey(nodes[ids[1]].into[0]) !== head || anchorKey(nodes[ids[ids.length - 2]].into[0]) !== tail) return null;
  }
  // the wedges' half-widths, row by row: the corner's stitches — those worked into its first stitch,
  // its chain, and every stitch standing on the corner's stitches below — and the same for the ends
  const top = (k: number) => {
    let y = 0, n = 0;
    for (let id = R[k].first; id <= R[k].last; id++) if (nodes[id].type !== 'ch' && out.nodes[id]?.legs.length) { y += out.nodes[id].y; n++; }
    return n ? baseY - y / n : NaN;
  };
  const stOf = (k: number) => {
    const ids: number[] = [];
    for (let id = R[k].first; id <= R[k].last; id++) if (nodes[id].type !== 'ch' && nodes[id].type !== 'slst' && nodes[id].into.length >= 1) ids.push(id);
    return ids;
  };
  const b0 = sts;
  // per corner (and the two ends): the keys its stitches below are known by
  const segKeys: Set<string>[] = stacks.map((st) => new Set([cornersOf(graph, r0).get(st[st.length - 1])!]));
  segKeys.push(new Set([`n${b0[0]}`]), new Set([`n${b0[b0.length - 1]}`]));
  const centre = [...stacks.map((st) => out.nodes[graph.spaces[st[st.length - 1]].chains[0]].x), out.nodes[b0[0]].x, out.nodes[b0[b0.length - 1]].x];
  const knots: { h: number; r: number }[] = [{ h: 0, r: 0.05 }];
  const endKnots: { h: number; r: number }[] = [{ h: 0, r: 0.05 }];
  const segs: MitreFrame['segs'] = [];
  const hB = top(r0 - 1);
  if (Number.isFinite(hB)) { knots.push({ h: hB, r: 0.5 }); endKnots.push({ h: hB, r: 0.5 }); }
  for (let k = r0; k <= last; k++) {
    const h = top(k);
    const ids = stOf(k);
    const w = segKeys.map(() => 0.5);
    const nextKeys = segKeys.map(() => new Set<string>());
    const segIds: number[][] = segKeys.map(() => []);
    for (const id of ids) {
      const keys = nodes[id].into.map(anchorKey);
      segKeys.forEach((S, q) => {
        if (!keys.some((kk) => S.has(kk))) return;
        nextKeys[q].add(`n${id}`);
        segIds[q].push(id);
        w[q] = Math.max(w[q], Math.abs(out.nodes[id].x - centre[q]) + 0.5);
      });
    }
    // (the corner's next chain: the stack's space of this row)
    stacks.forEach((st, q) => { nextKeys[q].add(`s${st[last - k]}`); segIds[q].push(...graph.spaces[st[last - k]].chains); });
    if (Number.isFinite(h)) segIds.forEach((ids2, q) => { if (ids2.length) segs.push({ k, at: centre[q], h, ids: [...new Set(ids2)].sort((a, b) => a - b) }); });
    nextKeys.forEach((S, q) => { segKeys[q] = S; });
    if (!Number.isFinite(h) || h <= knots[knots.length - 1].h + 0.05) continue;
    knots.push({ h, r: Math.max(knots[knots.length - 1].r, (w[0] + w[1] + w[2]) / 3) });
    endKnots.push({ h, r: Math.max(endKnots[endKnots.length - 1].r, (w[3] + w[4]) / 2) });
  }
  if (knots.length < 3) return null;
  return { c, xa, xb, baseY, knots, endKnots, segs };
}


/**
 * How the corners open out. A row at height h above the inner edge runs round the corner on the
 * inner rectangle's offset by h, its corner rounded with radius Q·h (Q = 1: the true offset, a
 * quarter circle round the inner corner; Q = 0: the square mitre). The strip's |u| < Z either side
 * of a corner column (u = x − c; Z = κ × the frame's height, at most half the shorter side) is laid
 * evenly along that path, the corner column (the ch-1s) on the diagonal. Z is the same at every
 * height, so a stitch upright in the strip stays upright at the zone's edge and leans in towards
 * the diagonal through it — the side's last stitches fan round the mitre with the corner's own —
 * no longer than √2·(1 − Q) + Q times its height on the diagonal.
 */
const KAPPA = 0.6;
const Q = 0.6;
/** Tops of an increase's stitches at a corner stand at least this far apart on the page: side by side for a sc's crosses, stems told apart. */
const INC_GAP = { cross: 0.5, stem: 0.3 };

/** The turned rectangle: its vertices (V[0] the strip's start, V[4] its end, the same corner), each
 *  side's direction and outward normal; `at(j, v, along, h)` a point beside side j. */
function geometry(M: MitreFrame) {
  const { c, xa, xb } = M;
  const len = [c[0] - xa, c[1] - c[0], c[2] - c[1], xb - c[2]];
  // up the left side, along the top, down the right, back along the bottom (clockwise on the page,
  // outward to the left of the way the strip runs)
  const T: Pt[] = [{ x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }, { x: -1, y: 0 }];
  const Nn: Pt[] = [{ x: -1, y: 0 }, { x: 0, y: -1 }, { x: 1, y: 0 }, { x: 0, y: 1 }];
  const V: Pt[] = [{ x: 0, y: 0 }];
  for (let j = 0; j < 4; j++) V.push({ x: V[j].x + T[j].x * len[j], y: V[j].y + T[j].y * len[j] });
  const at = (j: number, v: Pt, along: number, h: number): Pt => ({ x: v.x + T[j].x * along + Nn[j].x * h, y: v.y + T[j].y * along + Nn[j].y * h });
  // each corner's strip half-width at height h: κ·h, no more than half the shorter side beside it
  // (corners 0–2, then the split corner at the strip's ends; a short side is all corner)
  const cap = [Math.min(len[0], len[1]) / 2, Math.min(len[1], len[2]) / 2, Math.min(len[2], len[3]) / 2, Math.min(len[0], len[3]) / 2];
  const H = Math.max(0, ...M.segs.map((g) => g.h));
  const zone = (q: number, h: number) => (h > 0 ? Math.min(KAPPA * H, cap[q]) : 0);
  /** a point of corner q's zone: u ∈ [−Z, Z] from side `jin`'s end round to side `jout`'s start */
  const corner = (jin: number, jout: number, v: Pt, u: number, h: number, Z: number): Pt => {
    const a = (1 - Q) * h, la = Z + a, larc = (Q * h * Math.PI) / 2;
    let s = ((u + Z) / (2 * Z)) * (2 * la + larc);
    if (s <= la) return at(jin, v, s - Z, h);
    s -= la;
    if (s >= larc) return at(jout, v, s - larc - a, h);
    // (the arc's centre: (1 − Q)·h out from the corner along both normals; the side in turns to
    // the side out clockwise, so the way in is the normal out)
    const th = s / (Q * h), C = at(jin, v, a, a), nI = Nn[jin], nO = Nn[jout];
    return { x: C.x + Q * h * (Math.cos(th) * nI.x + Math.sin(th) * nO.x), y: C.y + Q * h * (Math.cos(th) * nI.y + Math.sin(th) * nO.y) };
  };
  /** a corner zone's length along its row on the page */
  const pathLength = (Z: number, h: number) => 2 * Z + 2 * (1 - Q) * Math.max(h, 0) + (Q * Math.max(h, 0) * Math.PI) / 2;
  return { V, T, Nn, at, zone, corner, len, pathLength };
}

/** The point map of a mitred frame: strip (x, y) → page. */
export function mitreMap(M: MitreFrame): (x: number, y: number) => Pt {
  const { c, xa, xb } = M;
  const { V, at, zone, corner } = geometry(M);
  return (x: number, y: number): Pt => {
    const h = M.baseY - y;
    // the split corner: the strip's two ends meet on its diagonal
    const Ze = zone(3, h);
    if (Ze > 1e-6) {
      // (beyond the strip's end — a row's label — no further than the corner's other side)
      if (x - xa < Ze) return corner(3, 0, V[0], Math.max(x - xa, -Ze), h, Ze);
      if (xb - x < Ze) return corner(3, 0, V[4], Math.min(x - xb, Ze), h, Ze);
    }
    for (let k = 0; k < 3; k++) {
      const Z = zone(k, h);
      if (Z > 1e-6 && Math.abs(x - c[k]) < Z) return corner(k, k + 1, V[k + 1], x - c[k], h, Z);
    }
    const j = x < c[0] ? 0 : x < c[1] ? 1 : x < c[2] ? 2 : 3;
    const xs = j === 0 ? xa : c[j - 1];
    return at(j, V[j], x - xs, h);
  };
}

/** Turn a rows layout of a mitred frame round its rectangle. */
export function applyMitre(out: ChartLayout, M: MitreFrame, graph: Graph): void {
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const eps = 0.04;
  undrift(out, M, graph);
  fanCorners(out, M, graph);
  const P = mitreMap(M);
  for (const n of out.nodes) {
    const q = P(n.x, n.y);
    const d = P(n.x + eps * Math.cos(n.rot), n.y + eps * Math.sin(n.rot));
    n.rot = Math.atan2(d.y - q.y, d.x - q.x);
    n.legs = n.legs.map((p) => P(p.x, p.y));
    n.x = q.x; n.y = q.y;
    // (a stitch: its centre halfway up its stem, which the map may have bent)
    if (n.legs.length && n.kind !== 'chain') {
      const m = { x: n.legs.reduce((a, p) => a + p.x, 0) / n.legs.length, y: n.legs.reduce((a, p) => a + p.y, 0) / n.legs.length };
      n.rot = Math.atan2(n.y - m.y, n.x - m.x);
      n.cx = (n.x + m.x) / 2; n.cy = (n.y + m.y) / 2;
    } else { const cq = P(n.cx, n.cy); n.cx = cq.x; n.cy = cq.y; }
  }
  for (const sp of out.spaces) {
    if (/[aA]/.test(sp.d)) {
      // (a circle drawn with arcs: moved with its first point)
      const m = /(-?[\d.]+(?:e-?\d+)?)[ ,](-?[\d.]+(?:e-?\d+)?)/.exec(sp.d);
      if (!m) continue;
      const q = P(+m[1], +m[2]), dx = q.x - +m[1], dy = q.y - +m[2];
      let first = true;
      sp.d = sp.d.replace(/([MLCQ])\s*(-?[\d.]+(?:e-?\d+)?)[ ,](-?[\d.]+(?:e-?\d+)?)/g, (_s, c0: string, a: string, b: string) => {
        if (!first && c0 !== 'M') return `${c0}${a} ${b}`;
        first = false;
        return `${c0}${r3(+a + dx)} ${r3(+b + dy)}`;
      });
      continue;
    }
    sp.d = sp.d.replace(/(-?[\d.]+(?:e-?\d+)?)[ ,](-?[\d.]+(?:e-?\d+)?)/g, (_m, a: string, b: string) => { const q = P(+a, +b); return `${r3(q.x)} ${r3(q.y)}`; });
  }
  const empty = (): Bounds => ({ minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity });
  const grow = (b: Bounds, x: number, y: number, p: number) => { b.minX = Math.min(b.minX, x - p); b.maxX = Math.max(b.maxX, x + p); b.minY = Math.min(b.minY, y - p); b.maxY = Math.max(b.maxY, y + p); };
  const all = empty();
  for (const r of out.rounds) {
    r.labelAt = P(r.labelAt.x, r.labelAt.y);
    if (r.first < 0) continue;
    const b = empty();
    for (let id = r.first; id <= r.last; id++) {
      const n = out.nodes[id];
      if (!n) continue;
      grow(b, n.x, n.y, 0.5);
      for (const p of n.legs) grow(b, p.x, p.y, 0.2);
    }
    if (Number.isFinite(b.minX)) r.bounds = b;
  }
  for (const n of out.nodes) { grow(all, n.x, n.y, 0.6); for (const p of n.legs) grow(all, p.x, p.y, 0.3); }
  for (const r of out.rounds) grow(all, r.labelAt.x, r.labelAt.y, 0.6);
  if (Number.isFinite(all.minX)) out.bounds = all;
  out.mitre = { corners: 4 };
}

/**
 * The corners' stitches spread over their corner, row by row, in strip coordinates (before the
 * map): the strip squeezed each corner's increases into a few stitches' width (and its rows
 * without increases leave the corner short); here everything of the row within κ·h of the corner
 * column — the side's last stitches, the increases, the corner chain — is laid evenly across
 * that width in working order, the corner chain on the column (the diagonal), the strip's ends
 * from the split corner's diagonal. Mapped, the corner fans: no gap between the side and its
 * corner, no stitches stacked on the diagonal. What is worked into a moved stitch follows it.
 */
function fanCorners(out: ChartLayout, M: MitreFrame, graph: Graph): void {
  const { zone, pathLength } = geometry(M);
  const nodes = graph.nodes;
  const rows = [...new Set(M.segs.map((g) => g.k))].sort((a, b) => a - b);
  if (!rows.length) return;
  rows.unshift(rows[0] - 1);
  const disp = new Map<number, number>();
  const W = (id: number) => { const t = nodes[id].type; return t === 'ch' ? 0.7 : t === 'slst' ? 0.5 : t === 'picot' ? 0.6 : 1; };
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  for (const k of rows) {
    const R = graph.rounds[k];
    if (!R || R.first < 0) continue;
    // legs follow what they are worked into
    for (let id = R.first; id <= R.last; id++) {
      const n = out.nodes[id], nd = nodes[id];
      if (!n || n.legs.length !== nd.into.length) continue;
      n.legs = n.legs.map((p, l) => {
        const a = nd.into[l];
        const ds = 'node' in a ? anchorNodes(a).map((t) => disp.get(t)) : (graph.spaces[a.space]?.chains ?? []).map((ch) => disp.get(ch));
        const v = ds.filter((d): d is number => d !== undefined);
        return v.length ? { x: p.x + v.reduce((x, y) => x + y, 0) / v.length, y: p.y } : p;
      });
    }
    const ids: number[] = [];
    let hs = 0, hn = 0;
    for (let id = R.first; id <= R.last; id++) {
      const n = out.nodes[id];
      if (!n) continue;
      ids.push(id);
      if (n.kind !== 'chain' && n.legs.length) { hs += M.baseY - n.y; hn++; }
    }
    if (!hn) continue;
    const h = hs / hn;
    // (each of the row's corner groups with the corner, or the end, it is nearest)
    const cs = [...M.c, M.xa, M.xb];
    const near = (at: number) => cs.reduce((b, x, i) => (Math.abs(x - at) < Math.abs(cs[b] - at) ? i : b), 0);
    const segOf = (at: number) => new Set(M.segs.filter((g) => g.k === k && near(g.at) === near(at)).flatMap((g) => g.ids));
    // the zones: [centre, half-width, pin (the corner chain or, on the row below the corners, the
    // stitch they are worked into), whether it is an end]
    const zones: { c: number; Z: number; pin: number; end: -1 | 0 | 1; seg: Set<number> }[] = [];
    for (let q = 0; q < 3; q++) {
      const seg = segOf(M.c[q]);
      const chain = [...seg].find((id) => nodes[id].type === 'ch');
      const pin = chain ?? ids.find((id) => Math.abs(out.nodes[id].x - M.c[q]) < 1e-6) ?? -1;
      zones.push({ c: M.c[q], Z: zone(q, h), pin, end: 0, seg });
    }
    zones.push({ c: M.xa, Z: zone(3, h), pin: -1, end: 1, seg: segOf(M.xa) });
    zones.push({ c: M.xb, Z: zone(3, h), pin: -1, end: -1, seg: segOf(M.xb) });
    const moved = new Map<number, number>();
    const keyOf = (id: number) => { const a = nodes[id].into; return a.length === 1 ? anchorKey(a[0]) : ''; };
    // the row in strip order (it runs one way or the other), in units: what is worked into one
    // place — a V, a shell, a fan, the chains between its stitches — and a turning chain go as one,
    // as drawn
    if (ids.length > 1 && out.nodes[ids[ids.length - 1]].x < out.nodes[ids[0]].x) ids.reverse();
    const kind = (id: number) => out.nodes[id].kind;
    const key = ids.map((id) => (kind(id) === 'stitch' ? keyOf(id) : kind(id) === 'tch' ? 'tch' : ''));
    // (a corner's chain stands on the diagonal on its own, the stitches either side of it apart)
    const pins = new Set(zones.map((z) => z.pin));
    ids.forEach((id, i) => {
      if (kind(id) !== 'chain' || pins.has(id)) return;
      let x = i - 1, y = i + 1;
      while (x >= 0 && kind(ids[x]) === 'chain') x--;
      while (y < ids.length && kind(ids[y]) === 'chain') y++;
      if (x >= 0 && y < ids.length && key[x] && key[x] !== 'tch' && key[x] === key[y]) key[i] = key[x];
    });
    const units: number[][] = [];
    ids.forEach((id, i) => { if (i && key[i] && key[i] === key[i - 1] && !pins.has(ids[i - 1])) units[units.length - 1].push(id); else units.push([id]); });
    const xs = (u: number[]) => u.map((id) => out.nodes[id].x);
    const mean = (v: number[]) => v.reduce((s0, x) => s0 + x, 0) / v.length;
    const done = new Set<number>();
    for (const zn of zones) {
      if (zn.Z < 0.3) continue;
      const inZ = (u: number[]) => {
        const x = mean(xs(u));
        return u.some((id) => zn.seg.has(id)) || (zn.end === 1 ? x < zn.c + zn.Z : zn.end === -1 ? x > zn.c - zn.Z : Math.abs(x - zn.c) < zn.Z);
      };
      const mem = units.map((u, i) => (inZ(u) ? i : -1)).filter((i) => i >= 0);
      if (!mem.length) continue;
      // (a run of whole units, none of another corner's)
      const run: number[][] = [];
      for (let i = mem[0]; i <= mem[mem.length - 1]; i++) if (!done.has(i)) { run.push(units[i]); done.add(i); }
      if (run.length < 2) continue;
      // the zone's length on the page, and how much the map stretches it
      const Lp = pathLength(zn.Z, h), sig = Lp / (2 * zn.Z);
      /** units laid between strip a and b, `len` long on the page, each over what it is worked into
       *  at its own width on the page (less if the corner has not the room); padA / padB room kept
       *  before / after; `bound` the end that is the diagonal (none cross it) */
      const place = (part: number[][], a: number, b: number, len: number, padA: number, padB: number, bound: -1 | 1) => {
        if (!part.length) return;
        const wide = (u: number[]) => Math.max(...xs(u)) - Math.min(...xs(u));
        const wOf = (u: number[]) => (u.length === 1 || kind(u[0]) === 'tch' ? W(u[0]) : wide(u) + 1);
        const ws = part.map(wOf);
        const U = ws.reduce((s0, w) => s0 + w, 0) + padA + padB;
        // (an increase, "2 sc in next st", came squeezed together from the strip, and a corner short of
        // room squeezed it again, its stitches one on the other: each kept INC_GAP apart, the rest of
        // the corner taking the room it leaves)
        const least = part.map((u) => {
          if (u.length < 2 || !u.every((id) => kind(id) === 'stitch')) return 0;
          return (u.length - 1) * (u.every((id) => /^r?sc$/.test(nodes[id].type)) ? INC_GAP.cross : INC_GAP.stem);
        });
        const pageLen = (sc: number) => part.reduce((s0, u, i) => s0 + ws[i] * sc + (least[i] ? Math.max(0, least[i] - wide(u) * sc) : 0), (padA + padB) * sc);
        let sc = Math.min(1, len / U);
        if (pageLen(sc) > len + 1e-9) {
          let lo0 = 0, hi0 = sc;
          for (let q = 0; q < 40; q++) { const m = (lo0 + hi0) / 2; if (pageLen(m) > len) hi0 = m; else lo0 = m; }
          sc = Math.max(lo0, 0.5 * sc);
        }
        const k0 = sc / sig;
        const open = part.map((u, i) => { const w = wide(u) * sc; return least[i] && w > 1e-6 ? Math.max(1, least[i] / w) : 1; });
        const hw = part.map((u, i) => ((ws[i] + wide(u) * (open[i] - 1)) * k0) / 2);
        // over its legs (which have followed their stitches); a chain, between the units either side
        const tgt: (number | undefined)[] = part.map((u) => {
          const ls = u.flatMap((id) => out.nodes[id].legs.map((p) => p.x));
          return ls.length ? mean(ls) : undefined;
        });
        tgt.forEach((t, i) => {
          if (t !== undefined) return;
          let x = i - 1, y = i + 1;
          while (x >= 0 && tgt[x] === undefined) x--;
          while (y < tgt.length && tgt[y] === undefined) y++;
          const ta = x >= 0 ? tgt[x]! : a, tb = y < tgt.length ? tgt[y]! : b;
          for (let q = x + 1; q < y; q++) tgt[q] = ta + ((tb - ta) * (q - x)) / (y - x);
        });
        // in order, no two closer than their widths, none across the diagonal (the other way the
        // row runs on along the side)
        const lo = bound < 0 ? a + padA * k0 : -Infinity, hi = bound > 0 ? b - padB * k0 : Infinity;
        const p = tgt.map((t, i) => Math.min(Math.max(t!, lo + hw[i]), hi - hw[i]));
        for (let i = 1; i < p.length; i++) p[i] = Math.max(p[i], p[i - 1] + hw[i - 1] + hw[i]);
        for (let i = p.length - 1; i >= 0; i--) p[i] = Math.min(p[i], (i + 1 < p.length ? p[i + 1] - hw[i + 1] : hi) - hw[i]);
        for (let i = 0; i < p.length; i++) p[i] = Math.max(p[i], (i ? p[i - 1] + hw[i - 1] : lo) + hw[i]);
        part.forEach((u, i) => {
          const c0 = mean(xs(u));
          for (const id of u) moved.set(id, p[i] + (out.nodes[id].x - c0) * k0 * open[i] - out.nodes[id].x);
        });
      };
      if (zn.end === 1) place(run, zn.c, zn.c + zn.Z, Lp / 2, 0, 0, -1);
      else if (zn.end === -1) place(run, zn.c - zn.Z, zn.c, Lp / 2, 0, 0, 1);
      else {
        const i = zn.pin >= 0 ? run.findIndex((u) => u.includes(zn.pin)) : -1;
        if (i < 0 || run[i].length > 1) place(run, zn.c - zn.Z, zn.c + zn.Z, Lp, 0, 0, 1);
        else {
          const w2 = W(zn.pin) / 2;
          place(run.slice(0, i), zn.c - zn.Z, zn.c, Lp / 2, 0, w2, 1);
          moved.set(zn.pin, zn.c - out.nodes[zn.pin].x);
          place(run.slice(i + 1), zn.c, zn.c + zn.Z, Lp / 2, w2, 0, -1);
        }
      }
    }
    for (const [id, d] of moved) {
      const n = out.nodes[id];
      n.x += d; n.cx += d;
      disp.set(id, d);
    }
  }
  // the moved rows' chain arcs, drawn again through their chains
  const rowSet = new Set(rows);
  for (const sp of out.spaces) {
    const g = graph.spaces[sp.id];
    if (!g || g.kind !== 'chsp' || !rowSet.has(g.round) || !g.chains.length || !g.chains.some((ch) => disp.has(ch))) continue;
    const pts = [g.chains[0] - 1, ...g.chains, g.chains[g.chains.length - 1] + 1].map((id) => out.nodes[id]).filter((n) => n && n.round === g.round);
    if (pts.length < 2) continue;
    sp.d = 'M' + pts.map((n) => `${r3(n.x)} ${r3(n.y)}`).join('L');
  }
}

/**
 * In the strip, the rows that turn the corners are longer than the rows they stand on, and the
 * layout made room for the corners' stitches by pushing the sides' stitches along — the sides
 * drift, more each row. Turned round the rectangle the corners have their own room, so each group
 * of the sides' stitches is put back over what it is worked into (a fan keeps its spread; chains
 * and turning chains between move with the stitches either side), row by row, and what is worked
 * into them follows. In strip coordinates, before the map.
 */
function undrift(out: ChartLayout, M: MitreFrame, graph: Graph): void {
  const rows = [...new Set(M.segs.map((g) => g.k))].sort((a, b) => a - b);
  const disp = new Map<number, number>();
  const nodes = graph.nodes;
  for (const k of rows) {
    const R = graph.rounds[k];
    // legs follow what they are worked into
    for (let id = R.first; id <= R.last; id++) {
      const n = out.nodes[id], nd = nodes[id];
      if (!n || n.legs.length !== nd.into.length) continue;
      n.legs = n.legs.map((p, l) => {
        const a = nd.into[l];
        const ds = 'node' in a ? anchorNodes(a).map((t) => disp.get(t)) : (graph.spaces[a.space]?.chains ?? []).map((c) => disp.get(c));
        const v = ds.filter((d): d is number => d !== undefined);
        return v.length ? { x: p.x + v.reduce((x, y) => x + y, 0) / v.length, y: p.y } : p;
      });
    }
    // stitches side by side in a chain space ("2 dc in next ch-2 sp", a filled mesh): their feet
    // spread evenly about the space's middle again — the drift had pushed them against one end of
    // it, and put back over them the last one stood exactly on the stitch beside the space
    const inSp = new Map<number, number[]>();
    for (let id = R.first; id <= R.last; id++) {
      const a = nodes[id].into[0];
      if (nodes[id].into.length !== 1 || nodes[id].type === 'slst' || !a || !('space' in a) || out.nodes[id]?.legs.length !== 1) continue;
      if (!inSp.has(a.space)) inSp.set(a.space, []);
      inSp.get(a.space)!.push(id);
    }
    for (const [sp, ids] of inSp) {
      const xs = (graph.spaces[sp]?.chains ?? []).map((c) => out.nodes[c]?.x).filter((x): x is number => x !== undefined);
      if (ids.length < 2 || xs.length < 2 || ids.length > xs.length + 1 || ids[ids.length - 1] - ids[0] !== ids.length - 1) continue;
      const mean = (v: number[]) => v.reduce((x, y) => x + y, 0) / v.length;
      const mid = mean(xs), half = (Math.max(...xs) - Math.min(...xs)) / 2 + 0.35, top = mean(ids.map((id) => out.nodes[id].x));
      for (const id of ids) {
        const n = out.nodes[id];
        n.legs = [{ x: mid + Math.max(-half, Math.min(half, n.x - top)), y: n.legs[0].y }];
      }
    }
    // the drift of each group of stitches worked into one place
    const groups = new Map<string, number[]>();
    const stIds: number[] = [];
    for (let id = R.first; id <= R.last; id++) {
      const n = out.nodes[id], nd = nodes[id];
      if (!n || nd.type === 'ch' || nd.type === 'picot' || !n.legs.length || !nd.into.length) continue;
      const a = nd.into[0];
      const key = nd.into.length > 1 ? `m${id}` : anchorKey(a);
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(id);
      stIds.push(id);
    }
    const shift = new Map<number, number>();
    for (const ids of groups.values()) {
      let d = 0;
      for (const id of ids) { const n = out.nodes[id]; d += n.x - n.legs.reduce((a, p) => a + p.x, 0) / n.legs.length; }
      d /= ids.length;
      for (const id of ids) shift.set(id, -d);
    }
    if (!stIds.length) continue;
    // everything else in the row moves with the stitches either side of it (in working order)
    const at = (id: number): number => {
      if (shift.has(id)) return shift.get(id)!;
      let a = -1, b = -1;
      for (const s of stIds) { if (s < id) a = s; else if (b < 0) b = s; }
      if (a < 0) return shift.get(b)!;
      if (b < 0) return shift.get(a)!;
      const xa = out.nodes[a].x, xb = out.nodes[b].x, x = out.nodes[id].x;
      const f = Math.abs(xb - xa) > 1e-6 ? Math.min(1, Math.max(0, (x - xa) / (xb - xa))) : 0.5;
      return shift.get(a)! + (shift.get(b)! - shift.get(a)!) * f;
    };
    const dx = new Map<number, number>();
    for (let id = R.first; id <= R.last; id++) if (out.nodes[id]) dx.set(id, at(id));
    for (const [id, d] of dx) {
      const n = out.nodes[id];
      n.x += d; n.cx += d;
      disp.set(id, d);
    }
  }
  // the rows' chain arcs, drawn again through their chains
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const rowSet = new Set(rows);
  for (const sp of out.spaces) {
    const g = graph.spaces[sp.id];
    if (!g || g.kind !== 'chsp' || !rowSet.has(g.round) || !g.chains.length) continue;
    const pts = [g.chains[0] - 1, ...g.chains, g.chains[g.chains.length - 1] + 1].map((id) => out.nodes[id]).filter((n) => n && n.round === g.round);
    if (pts.length < 2) continue;
    sp.d = 'M' + pts.map((n) => `${r3(n.x)} ${r3(n.y)}`).join('L');
  }
}

