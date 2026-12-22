/**
 * A row worked round a fan (a crosswise edging's two-row fan: "7 dc in next ch-5 sp" and then, on
 * the way back, "(dc, ch 1) in each st across" over the fan's stitches). Laid out like the other
 * rows its stitches stood in a straight line beside the fan, long legs reaching down to the fan's
 * tops: a detached arc. A stitch worked into a fan's stitch stands out from that stitch's top, in
 * line with it, so the row wraps the fan, its chains along the arc between; what the next row works
 * into those stitches (the sl sts back along them) follows.
 */
import type { Graph, Node } from '../graph';
import { anchorKey, anchorNodes } from './anchors';
import { fanAngles } from './fan';
import type { ChartLayout, ChartNode, Pt } from './types';

interface Wrap { k: number; sts: number[]; c: Pt }

/** fans of one row: five or more stitches with one anchor, their legs gathered (not a ripple's
 *  "3 sc in next st") */
function fansOf(graph: Graph, out: ChartLayout, k: number): Map<number, Pt> {
  const R = graph.rounds[k], grp = new Map<string, number[]>();
  const res = new Map<number, Pt>();
  if (!R || R.first < 0) return res;
  for (let id = R.first; id <= R.last; id++) {
    const nd = graph.nodes[id], a = nd.into[0];
    if (nd.into.length !== 1 || !a || nd.type === 'slst' || nd.type === 'ch' || !out.nodes[id]?.legs.length) continue;
    const key = 'space' in a ? 's' + a.space : 'part' in a && a.part ? '' : anchorKey(a);
    if (!key) continue;
    if (!grp.has(key)) grp.set(key, []);
    grp.get(key)!.push(id);
  }
  for (const ids of grp.values()) {
    if (ids.length < 5) continue;
    const ls = ids.map((id) => out.nodes[id].legs[0]);
    const cx = ls.reduce((a, p) => a + p.x, 0) / ls.length, cy = ls.reduce((a, p) => a + p.y, 0) / ls.length;
    if (ls.some((p) => Math.hypot(p.x - cx, p.y - cy) > 0.6)) continue;
    // (spread at the top: a fan, not a cluster or a stack)
    const tops = ids.map((id) => Math.atan2(out.nodes[id].y - cy, out.nodes[id].x - cx));
    if (Math.max(...tops) - Math.min(...tops) < 0.6) continue;
    for (const id of ids) res.set(id, { x: cx, y: cy });
  }
  return res;
}

/** The mean of points. */
const meanPt = (ps: Pt[]): Pt => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length });

export function wrapRowsOf(graph: Graph, out: ChartLayout): Wrap[] {
  const res: Wrap[] = [];
  graph.rounds.forEach((R, k) => {
    if (R.kind !== 'row' || k === 0 || R.first < 0) return;
    const fans = fansOf(graph, out, k - 1);
    if (!fans.size) return;
    let run: number[] = [], c: Pt | null = null;
    const flush = () => { if (run.length >= 4 && c) res.push({ k, sts: run, c }); run = []; c = null; };
    for (let id = R.first; id <= R.last; id++) {
      const nd = graph.nodes[id];
      if (nd.type === 'ch' && !nd.into.length) continue;
      const a = nd.into[0];
      let f = nd.into.length === 1 && a && 'node' in a && !('part' in a && a.part) && nd.type !== 'slst' ? fans.get(a.node) : undefined;
      // (between two stitches: both of one fan)
      if (f && a && 'node' in a && a.between !== undefined) { const f2 = fans.get(a.between); if (!f2 || Math.hypot(f2.x - f.x, f2.y - f.y) > 1e-6) f = undefined; }
      if (!f || (c && Math.hypot(c.x - f.x, c.y - f.y) > 1e-6)) { flush(); if (!f) continue; }
      c = f; run.push(id);
    }
    flush();
  });
  return res;
}

export function applyWrapRows(out: ChartLayout, graph: Graph, wraps: Wrap[], hOf: (n: Node) => number): void {
  const moved = new Map<number, Pt>();
  const grow = (k: number, x: number, y: number, p = 0.4) => {
    const B = out.rounds[k]?.bounds;
    if (!B) return;
    B.minX = Math.min(B.minX, x - p); B.maxX = Math.max(B.maxX, x + p); B.minY = Math.min(B.minY, y - p); B.maxY = Math.max(B.maxY, y + p);
  };
  for (const W of wraps) {
    const { c } = W;
    const ang: number[] = [], rad: number[] = [];
    // (stitches of the run worked into one stitch of the fan — "(tr, ch 1, tr) in next st" — open out
    // from it either side of its line, the way the run goes round: not one on the other)
    const same = new Map<string, number[]>();
    for (const id of W.sts) { const q = anchorKey(graph.nodes[id].into[0]); same.set(q, [...(same.get(q) ?? []), id]); }
    const mid = (id: number) => meanPt(anchorNodes(graph.nodes[id].into[0] as { node: number; between?: number }).map((t) => out.nodes[t]));
    let way = 0;
    for (let j = 0; j + 1 < W.sts.length; j++) { const p = mid(W.sts[j]), q = mid(W.sts[j + 1]); way += (p.x - c.x) * (q.y - c.y) - (p.y - c.y) * (q.x - c.x); }
    for (const id of W.sts) {
      const n = out.nodes[id], a = graph.nodes[id].into[0] as { node: number; between?: number };
      // (between two stitches of the fan: from the gap's middle)
      const As = anchorNodes(a).map((t) => out.nodes[t]);
      const A = meanPt(As);
      // (out along the fan's stitch: from its leg through its top)
      const B = meanPt(As.map((q) => q.legs[0] ?? c));
      let ux = A.x - B.x, uy = A.y - B.y;
      const d = Math.hypot(ux, uy) || 1;
      ux /= d; uy /= d;
      const mem = same.get(anchorKey(a))!;
      if (mem.length > 1) {
        const t = (Math.sign(way) || 1) * fanAngles(mem)[mem.indexOf(id)];
        [ux, uy] = [ux * Math.cos(t) - uy * Math.sin(t), ux * Math.sin(t) + uy * Math.cos(t)];
      }
      const h = hOf(graph.nodes[id]);
      const old = { x: n.x, y: n.y };
      n.x = A.x + ux * h; n.y = A.y + uy * h;
      n.rot = Math.atan2(uy, ux);
      n.legs = [{ x: A.x, y: A.y }];
      n.cx = A.x + ux * h / 2; n.cy = A.y + uy * h / 2;
      n.fan = true;
      moved.set(id, { x: n.x - old.x, y: n.y - old.y });
      ang.push(Math.atan2(n.y - c.y, n.x - c.x)); rad.push(Math.hypot(n.x - c.x, n.y - c.y));
      grow(W.k, n.x, n.y);
    }
    // the chains of the run (between its stitches, and one either side): along the arc
    const first = W.sts[0], last = W.sts[W.sts.length - 1];
    const R = graph.rounds[W.k];
    const at = (t: number) => {
      // t in stitch-index units (0 = first stitch), interpolated / extrapolated along the arc
      const m = ang.length;
      const i = Math.max(0, Math.min(m - 2, Math.floor(t)));
      const f = t - i;
      let a0 = ang[i], a1 = ang[i + 1];
      if (a1 - a0 > Math.PI) a1 -= 2 * Math.PI; else if (a0 - a1 > Math.PI) a1 += 2 * Math.PI;
      return { a: a0 + (a1 - a0) * f, r: rad[i] + (rad[i + 1] - rad[i]) * f };
    };
    const place = (id: number, t: number) => {
      const n = out.nodes[id];
      const { a, r } = at(t);
      const old = { x: n.x, y: n.y };
      n.x = c.x + r * Math.cos(a); n.y = c.y + r * Math.sin(a);
      n.cx = n.x; n.cy = n.y; n.rot = a + Math.PI / 2;
      moved.set(id, { x: n.x - old.x, y: n.y - old.y });
      grow(W.k, n.x, n.y);
    };
    const idx = new Map(W.sts.map((id, i) => [id, i] as [number, number]));
    for (let j = 0; j + 1 < W.sts.length; j++) {
      const ch: number[] = [];
      for (let id = W.sts[j] + 1; id < W.sts[j + 1]; id++) if (graph.nodes[id].type === 'ch' && !graph.nodes[id].into.length) ch.push(id);
      ch.forEach((id, q) => place(id, j + (q + 1) / (ch.length + 1)));
    }
    const near = (from: number, step: 1 | -1) => {
      const ch: number[] = [];
      for (let id = from + step; id >= R.first && id <= R.last && graph.nodes[id].type === 'ch' && !graph.nodes[id].into.length && !idx.has(id); id += step) ch.push(id);
      return ch;
    };
    // (a chain either side of the run: half a step beyond it, a little more each)
    near(first, -1).slice(0, 2).forEach((id, q) => place(id, -0.5 * (q + 1)));
    near(last, 1).slice(0, 2).forEach((id, q) => place(id, W.sts.length - 1 + 0.5 * (q + 1)));
  }
  if (!moved.size) return;
  // what is worked into the moved stitches: its legs follow; a sl st (no height) goes with them
  const rounds = new Set(wraps.map((w) => w.k));
  for (const nd of graph.nodes) {
    if (moved.has(nd.id)) continue;
    const n: ChartNode | undefined = out.nodes[nd.id];
    if (!n) continue;
    const ds = nd.into.map((a) => {
      if (!('node' in a)) return undefined;
      const m = anchorNodes(a).map((t) => moved.get(t));
      return m.some(Boolean) ? meanPt(m.map((q) => q ?? { x: 0, y: 0 })) : undefined;
    });
    if (!ds.some(Boolean)) continue;
    if (n.legs.length === nd.into.length) n.legs = n.legs.map((p, i) => (ds[i] ? { x: p.x + ds[i]!.x, y: p.y + ds[i]!.y } : p));
    if (nd.type === 'slst' && ds[0] && rounds.has(nd.round - 1)) {
      n.x += ds[0].x; n.y += ds[0].y; n.cx += ds[0].x; n.cy += ds[0].y;
      grow(nd.round, n.x, n.y);
    }
  }
  const b = out.bounds;
  for (const r of out.rounds) if (r.first >= 0 && Number.isFinite(r.bounds.minX)) {
    b.minX = Math.min(b.minX, r.bounds.minX); b.maxX = Math.max(b.maxX, r.bounds.maxX);
    b.minY = Math.min(b.minY, r.bounds.minY); b.maxY = Math.max(b.maxY, r.bounds.maxY);
  }
}
