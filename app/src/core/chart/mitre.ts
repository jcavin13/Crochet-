/**
 * A mitred frame worked lengthwise (core/edging/frame.ts): a strip whose rows turn three corners
 * — "(dc, ch 1, dc) in next st" on Row 2, "(2 dc, ch 1, 2 dc) in next ch-1 sp" on every row after,
 * in the same column — and begins and ends at the fourth, split ("3 dc in next st" at both ends of
 * every row; the ends are sewn into the fourth mitre). Laid out as rows it is a straight strip with
 * a wedge of crowded increases at each corner.
 *
 * It is drawn turned: the strip's inner edge (the row the corners start on) runs round a
 * rectangle — up the left side, along the top, down the right, back along the bottom — each row
 * standing out from it, and at a corner the row's corner stitches (the wedge) open out over the
 * mitre: from the side's end at the row's height to the mitre's diagonal and on to the next side.
 * A point of the strip (x along it, h above the inner edge) maps to
 *   on a side:    V + (x − xs)·t + h·n                      (V the side's first vertex, t its direction, n outward)
 *   at a corner:  the wedge |x − c| < r(h) — r the half-width the strip gave the corner's stitches at
 *                 that height — stretched over the 2·h + 2·r of the turned row, the diagonal at x = c;
 *   at the ends:  half a corner each, the two ends meeting on the fourth corner's diagonal.
 * The map is continuous, so legs, chain arcs and the symbols' directions follow.
 */
import type { Graph } from '../graph';
import type { Bounds, ChartLayout, Pt } from './types';

export interface MitreFrame {
  /** strip x of the three corner columns, and of the strip's two ends */
  c: number[];
  xa: number;
  xb: number;
  /** strip y of the inner edge (the base of the row the corners start on) */
  baseY: number;
  /** half-width of a corner's wedge at height h: (h, r) knots, h increasing */
  knots: { h: number; r: number }[];
  /** the same for the split corner's halves at the ends */
  endKnots: { h: number; r: number }[];
  /**
   * Row by row, each corner's stitches (and its chain) and each end's, in working order, with the
   * strip x they centre on and the row's height: re-spaced along the turned row
   */
  segs: { k: number; at: number; h: number; ids: number[] }[];
}

const anchorKey = (a: { node: number } | { space: number }) => ('node' in a ? `n${a.node}` : `s${a.space}`);

/**
 * The corner columns of a mitred frame: three stacks of ch-1 corners, one per row from the row they
 * start on to the last, each worked between stitches into the corner below. Null for anything else
 * (a V-stitch row's ch-1 spaces are not worked the same way on the row after; a swatch of exactly
 * three shells would be, but its ends do not increase and its sides are not two pairs).
 */
export function mitreFrameOf(graph: Graph, out: ChartLayout): MitreFrame | null {
  if (out.mode !== 'rows' || out.project || out.shape || out.wave || graph.pieces) return null;
  const R = graph.rounds;
  if (R.length < 3 || R.some((r) => r.kind !== 'row' && r.kind !== 'foundation')) return null;
  const nodes = graph.nodes;
  /** the ch-1 corners of round k: chain id → the anchor key both its neighbours are worked into */
  const cornersOf = (k: number): Map<number, string> => {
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
  };
  const last = R.length - 1;
  // stacks from the top row down
  let stacks: number[][] = [...cornersOf(last).keys()].map((s) => [s]);
  for (let k = last - 1; k >= 1 && stacks.length; k--) {
    const below = cornersOf(k);
    if (!below.size) break;
    const next: number[][] = [];
    let grew = false;
    for (const st of stacks) {
      const key = cornersOf(k + 1).get(st[st.length - 1]);
      const s = key?.startsWith('s') ? +key.slice(1) : -1;
      if (s >= 0 && below.has(s)) { next.push([...st, s]); grew = true; } else next.push(st);
    }
    if (!grew) break;
    stacks = next;
  }
  if (stacks.length !== 3) return null;
  const r0s = stacks.map((st) => graph.spaces[st[st.length - 1]].round);
  if (r0s.some((r) => r !== r0s[0]) || r0s[0] >= last || stacks.some((st) => st.length !== last - r0s[0] + 1)) return null;
  const r0 = r0s[0];
  // the corner's first stitch below: the node both stitches round the first ch-1 are worked into
  const c: number[] = [];
  for (const st of stacks) {
    const key = cornersOf(r0).get(st[st.length - 1]);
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
  const segKeys: Set<string>[] = stacks.map((st) => new Set([cornersOf(r0).get(st[st.length - 1])!]));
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

const interp = (K: { h: number; r: number }[], h: number): number => {
  if (h <= K[0].h) return K[0].r;
  for (let i = 1; i < K.length; i++) {
    if (h <= K[i].h) { const a = K[i - 1], b = K[i]; return a.r + ((b.r - a.r) * (h - a.h)) / (b.h - a.h); }
  }
  // (above the last row's tops — picots, a fan's arc: on as the last row went)
  const a = K[K.length - 2], b = K[K.length - 1];
  return b.r + Math.max(0, ((b.r - a.r) * (h - b.h)) / Math.max(b.h - a.h, 1e-6));
};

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
  return { V, T, Nn, at };
}

/** The point map of a mitred frame: strip (x, y) → page. */
export function mitreMap(M: MitreFrame): (x: number, y: number) => Pt {
  const { c, xa, xb } = M;
  const { V, at } = geometry(M);
  return (x: number, y: number): Pt => {
    const h = M.baseY - y, hp = Math.max(h, 0);
    const r = interp(M.knots, hp), re = interp(M.endKnots, hp);
    // the split corner: the strip's two ends
    const u0 = x - xa;
    if (u0 < re) return at(0, V[0], u0 >= 0 ? (u0 * (hp + re)) / re - hp : u0 - hp, h);
    const u4 = xb - x;
    if (u4 < re) return at(3, V[4], u4 >= 0 ? hp - (u4 * (hp + re)) / re : hp - u4, h);
    for (let k = 0; k < 3; k++) {
      const u = x - c[k];
      if (Math.abs(u) >= r) continue;
      // the corner's wedge: the end of side k to the diagonal, the diagonal to the start of side k+1
      if (u <= 0) return at(k, V[k + 1], (u * (hp + r)) / r + hp, h);
      return at(k + 1, V[k + 1], (u * (hp + r)) / r - hp, h);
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
  M = rewidth(out, M);
  const P = mitreMap(M);
  const sx = out.nodes.map((n) => n.x);
  for (const n of out.nodes) {
    const q = P(n.x, n.y);
    const d = P(n.x + eps * Math.cos(n.rot), n.y + eps * Math.sin(n.rot));
    n.rot = Math.atan2(d.y - q.y, d.x - q.x);
    const cq = P(n.cx, n.cy);
    n.x = q.x; n.y = q.y; n.cx = cq.x; n.cy = cq.y;
    n.legs = n.legs.map((p) => P(p.x, p.y));
  }
  respace(out, M, sx, graph);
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
 * The corners' stitches re-spaced along their turned row, row by row: the wedge the strip squeezed
 * them into opens out to the row's own length round the mitre (the side's end, the diagonal, the
 * next side's start), evenly, in the order they stand along the strip; what is worked into them on
 * the row after follows them. `sx`: the nodes' strip x.
 */
function respace(out: ChartLayout, M: MitreFrame, sx: number[], graph: Graph): void {
  const { V, at } = geometry(M);
  const graphInto = new Map<number, ({ node: number } | { chains: number[] })[]>();
  const rowSet = new Set(M.segs.map((g) => g.k));
  graph.nodes.forEach((nd, id) => {
    if (!rowSet.has(nd.round)) return;
    graphInto.set(id, nd.into.map((a) => ('node' in a ? { node: a.node } : { chains: graph.spaces[a.space]?.chains ?? [] })));
  });
  const spaceOfChain = new Map<number, number>();
  for (const sp of graph.spaces) for (const c of sp.chains) spaceOfChain.set(c, sp.id);
  const mean = (ds: (Pt | undefined)[]): Pt | undefined => {
    const v = ds.filter((d): d is Pt => !!d);
    return v.length ? { x: v.reduce((a, d) => a + d.x, 0) / v.length, y: v.reduce((a, d) => a + d.y, 0) / v.length } : undefined;
  };
  const disp = new Map<number, Pt>();
  const spaceOf = new Map<number, number>();
  out.spaces.forEach((sp, i) => spaceOf.set(sp.id, i));
  const rows = [...new Set(M.segs.map((g) => g.k))].sort((a, b) => a - b);
  const r3 = (v: number) => Math.round(v * 1000) / 1000;
  const legMean = (n: ChartLayout['nodes'][number]) => ({ x: n.legs.reduce((a, p) => a + p.x, 0) / n.legs.length, y: n.legs.reduce((a, p) => a + p.y, 0) / n.legs.length });
  // each row's stitches' own length, on the sides (by type): a corner's stitch is drawn no longer
  // than a little over it — the corner's "(dc, ch 1, dc)" fanned from the corner stitch below, not
  // stretched out to the row's line at the mitre's diagonal, √2 × its height away
  const inSeg = new Set(M.segs.flatMap((g) => g.ids));
  const nat = new Map<string, number>();
  {
    const by = new Map<string, number[]>();
    for (const n of out.nodes) {
      if (!rowSet.has(n.round) || inSeg.has(n.id) || n.kind === 'chain' || n.legs.length !== 1) continue;
      const key = `${n.round}:${n.type}`, m = legMean(n);
      if (!by.has(key)) by.set(key, []);
      by.get(key)!.push(Math.hypot(n.x - m.x, n.y - m.y));
    }
    for (const [key, a] of by) { a.sort((u, v) => u - v); nat.set(key, a[a.length >> 1]); }
  }
  for (const k of rows) {
    // what is worked into the corners' stitches of the row below follows them
    for (const n of out.nodes) {
      if (n.round !== k || !n.legs.length) continue;
      const g = graphInto.get(n.id);
      if (!g || g.length !== n.legs.length) continue;
      let moved = false;
      n.legs = n.legs.map((p, l) => {
        const a = g[l];
        const d = 'node' in a ? disp.get(a.node) : a.chains.length ? mean(a.chains.map((c) => disp.get(c))) : undefined;
        if (!d) return p;
        moved = true;
        return { x: p.x + d.x, y: p.y + d.y };
      });
      if (moved && n.kind !== 'chain') { const m = legMean(n); n.rot = Math.atan2(n.y - m.y, n.x - m.x); }
    }
    for (const g of M.segs) {
      if (g.k !== k) continue;
      const ids = [...g.ids].sort((a, b) => sx[a] - sx[b]);
      const R = Math.max(0.5, ...ids.map((id) => Math.abs(sx[id] - g.at) + 0.5));
      const h = g.h;
      let path: Pt[];
      if (Math.abs(g.at - M.xa) < 1e-6) path = [at(0, V[0], -h, h), at(0, V[0], R, h)];
      else if (Math.abs(g.at - M.xb) < 1e-6) path = [at(3, V[4], -R, h), at(3, V[4], h, h)];
      else {
        let q = 0;
        for (let j = 1; j < 3; j++) if (Math.abs(M.c[j] - g.at) < Math.abs(M.c[q] - g.at)) q = j;
        path = [at(q, V[q + 1], -R, h), at(q, V[q + 1], h, h), at(q + 1, V[q + 1], R, h)];
      }
      const seg = path.slice(1).map((p, i) => Math.hypot(p.x - path[i].x, p.y - path[i].y));
      const L = seg.reduce((a, b) => a + b, 0);
      const pointAt = (s: number): { p: Pt; t: Pt } => {
        let i = 0;
        while (i < seg.length - 1 && s > seg[i]) { s -= seg[i]; i++; }
        const a = path[i], b = path[i + 1], f = Math.min(1, Math.max(0, s / (seg[i] || 1)));
        const t = { x: (b.x - a.x) / (seg[i] || 1), y: (b.y - a.y) / (seg[i] || 1) };
        return { p: { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f }, t };
      };
      // in the order their legs stand along the row (so no two cross), stitches worked into one
      // place in working order, the corner's chain between the stitches either side of it
      const proj = (q: Pt): number => {
        let best = Infinity, at0 = 0, acc = 0;
        for (let i = 0; i < seg.length; i++) {
          const a = path[i], b = path[i + 1], l = seg[i] || 1;
          const f = Math.min(1, Math.max(0, ((q.x - a.x) * (b.x - a.x) + (q.y - a.y) * (b.y - a.y)) / (l * l)));
          const d = Math.hypot(a.x + (b.x - a.x) * f - q.x, a.y + (b.y - a.y) * f - q.y);
          if (d < best) { best = d; at0 = acc + f * l; }
          acc += l;
        }
        return at0;
      };
      const sts = ids.filter((id) => out.nodes[id] && out.nodes[id].kind !== 'chain' && out.nodes[id].legs.length);
      const key = new Map(sts.map((id) => [id, proj(legMean(out.nodes[id]))]));
      sts.sort((a, b) => (Math.abs(key.get(a)! - key.get(b)!) < 0.3 ? sx[a] - sx[b] : key.get(a)! - key.get(b)!));
      for (const id of ids) {
        if (sts.includes(id)) continue;
        const j = sts.indexOf(id - 1);
        sts.splice(j >= 0 ? j + 1 : sts.findIndex((q) => sx[q] > sx[id]) >= 0 ? sts.findIndex((q) => sx[q] > sx[id]) : sts.length, 0, id);
      }
      ids.splice(0, ids.length, ...sts);
      // (no longer than its stitches side by side: a row that adds fewer stitches than its height
      // round the corner — Row 2's "(dc, ch 1, dc)" — keeps them together over the diagonal, not
      // laid flat along the row)
      const want = ids.reduce((a, id) => a + (out.nodes[id]?.kind === 'chain' ? 0.7 : 1.05), 0);
      const mid = path.length === 3 ? seg[0] : Math.abs(g.at - M.xa) < 1e-6 ? 0 : L;
      const len = Math.min(L, want);
      const s0 = Math.min(Math.max(mid - len / 2, 0), L - len);
      ids.forEach((id, i) => {
        const n = out.nodes[id];
        if (!n) return;
        const { p, t } = pointAt(s0 + ((i + 0.5) / ids.length) * len);
        const L0 = n.kind !== 'chain' && n.legs.length ? nat.get(`${n.round}:${n.type}`) : undefined;
        if (L0) {
          const m = legMean(n), L = Math.hypot(p.x - m.x, p.y - m.y);
          if (L > 1.2 * L0) { p.x = m.x + (p.x - m.x) * 1.2 * L0 / L; p.y = m.y + (p.y - m.y) * 1.2 * L0 / L; }
        }
        const d = { x: p.x - n.x, y: p.y - n.y };
        disp.set(id, d);
        n.x = p.x; n.y = p.y; n.cx += d.x; n.cy += d.y;
        if (n.kind === 'chain') n.rot = Math.atan2(t.y, t.x);
        else if (n.legs.length) { const m = legMean(n); n.rot = Math.atan2(n.y - m.y, n.x - m.x); n.cx = (n.x + m.x) / 2; n.cy = (n.y + m.y) / 2; }
      });
      // the corner's chain: a short arc between the stitches either side of it
      ids.forEach((id, i) => {
        const n = out.nodes[id];
        if (!n || n.kind !== 'chain' || i === 0 || i === ids.length - 1) return;
        const sp = spaceOfChain.get(id);
        const si = sp === undefined ? undefined : spaceOf.get(sp);
        if (si === undefined) return;
        const a = out.nodes[ids[i - 1]], b = out.nodes[ids[i + 1]];
        out.spaces[si].d = `M${r3(a.x)} ${r3(a.y)}Q${r3(2 * n.x - (a.x + b.x) / 2)} ${r3(2 * n.y - (a.y + b.y) / 2)} ${r3(b.x)} ${r3(b.y)}`;
      });
    }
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
        const ds = 'node' in a ? [disp.get(a.node)] : (graph.spaces[a.space]?.chains ?? []).map((c) => disp.get(c));
        const v = ds.filter((d): d is number => d !== undefined);
        return v.length ? { x: p.x + v.reduce((x, y) => x + y, 0) / v.length, y: p.y } : p;
      });
    }
    // the drift of each group of stitches worked into one place
    const groups = new Map<string, number[]>();
    const stIds: number[] = [];
    for (let id = R.first; id <= R.last; id++) {
      const n = out.nodes[id], nd = nodes[id];
      if (!n || nd.type === 'ch' || nd.type === 'picot' || !n.legs.length || !nd.into.length) continue;
      const a = nd.into[0];
      const key = nd.into.length > 1 ? `m${id}` : 'node' in a ? `n${a.node}` : `s${a.space}`;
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

/** The wedges' half-widths again, from the corners' and the ends' stitches where they now stand. */
function rewidth(out: ChartLayout, M: MitreFrame): MitreFrame {
  const knots = M.knots.filter((q, i) => i < 2 || q.h < Math.min(...M.segs.map((g) => g.h)) - 1e-6);
  const endKnots = M.endKnots.filter((q, i) => i < 2 || q.h < Math.min(...M.segs.map((g) => g.h)) - 1e-6);
  const rows = [...new Set(M.segs.map((g) => g.k))].sort((a, b) => a - b);
  const isEnd = (g: MitreFrame['segs'][number]) => Math.abs(g.at - M.xa) < 1e-6 || Math.abs(g.at - M.xb) < 1e-6;
  for (const k of rows) {
    const gs = M.segs.filter((g) => g.k === k);
    const w = (g: MitreFrame['segs'][number]) => {
      const ch = g.ids.find((id) => out.nodes[id]?.kind === 'chain');
      const c = isEnd(g) ? g.at : ch !== undefined ? out.nodes[ch].x : g.at;
      return Math.max(0.5, ...g.ids.filter((id) => out.nodes[id]?.kind !== 'chain').map((id) => Math.abs(out.nodes[id].x - c) + 0.5));
    };
    const cs = gs.filter((g) => !isEnd(g)), es = gs.filter(isEnd);
    const h = gs[0].h;
    if (cs.length && h > knots[knots.length - 1].h + 0.05) knots.push({ h, r: Math.max(knots[knots.length - 1].r, cs.reduce((a, g) => a + w(g), 0) / cs.length) });
    if (es.length && h > endKnots[endKnots.length - 1].h + 0.05) endKnots.push({ h, r: Math.max(endKnots[endKnots.length - 1].r, es.reduce((a, g) => a + w(g), 0) / es.length) });
  }
  return { ...M, knots, endKnots };
}
