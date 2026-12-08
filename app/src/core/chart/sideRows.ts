/**
 * A row worked along one side of the block of rows before it (notation.md 3.15, "2 sc in each row
 * end across"): every stitch's anchor is a row end ({node, part: "side"}). Laid out like the other
 * rows it stood on top of the block, its legs reaching sideways and down across the side, a tangle.
 * It is drawn turned 90°: a column beside the side it is worked along, each stitch standing out from
 * the side at the row ends it is worked into, in working order from the last row down to the first.
 */
import type { Graph, Node } from '../graph';
import type { Bounds, ChartLayout } from './types';

/** Rows whose stitches all work into row ends: the side rows. */
export function sideRowsOf(graph: Graph): number[] {
  const out: number[] = [];
  graph.rounds.forEach((R, k) => {
    if (R.kind !== 'row' || k === 0 || R.first < 0) return;
    let n = 0;
    for (let id = R.first; id <= R.last; id++) {
      const nd = graph.nodes[id];
      if (!nd.into.length) continue;
      if (!nd.into.every((a) => 'node' in a && a.part === 'side')) return;
      n++;
    }
    if (n >= 2) out.push(k);
  });
  return out;
}

export function applySideRows(out: ChartLayout, graph: Graph, rows: number[], hOf: (n: Node) => number): void {
  for (const k of rows) {
    const R = graph.rounds[k], CR = out.rounds[k];
    if (!CR || CR.first < 0) continue;
    // the block the row works along: everything before it
    const blk: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (const n of out.nodes) if (n.round < k && n.round >= 0) { blk.minX = Math.min(blk.minX, n.x); blk.maxX = Math.max(blk.maxX, n.x); blk.minY = Math.min(blk.minY, n.y); blk.maxY = Math.max(blk.maxY, n.y); }
    if (!Number.isFinite(blk.minX)) continue;
    const sts: number[] = [];
    for (let id = R.first; id <= R.last; id++) if (graph.nodes[id].into.length && out.nodes[id].legs.length) sts.push(id);
    if (sts.length < 2) continue;
    const legY = (id: number) => out.nodes[id].legs.reduce((a, p) => a + p.y, 0) / out.nodes[id].legs.length;
    const legX = (id: number) => out.nodes[id].legs.reduce((a, p) => a + p.x, 0) / out.nodes[id].legs.length;
    const ex = sts.reduce((a, id) => a + legX(id), 0) / sts.length;
    // (which side: the one the legs are on)
    const o = ex >= (blk.minX + blk.maxX) / 2 ? 1 : -1;
    // (clear of the rows' turning chains and their numbers on that side)
    let edge = o > 0 ? Math.max(blk.maxX, ...sts.map(legX)) : Math.min(blk.minX, ...sts.map(legX));
    for (let j = 0; j < k; j++) { const L = out.rounds[j]; if (L.first >= 0 && (L.labelAt.x - edge) * o > 0) edge = L.labelAt.x + o * 0.2; }
    const ys = sts.map(legY);
    const y0 = ys[0], y1 = ys[ys.length - 1];
    // the rows' pitch: the row ends' spacing (half a row beyond the first and last)
    const ends = [...new Set(ys.map((y) => Math.round(y * 1000) / 1000))].sort((a, b) => a - b);
    const pitch = ends.length >= 2 ? (ends[ends.length - 1] - ends[0]) / (ends.length - 1) : 1;
    const dy = y1 >= y0 ? 1 : -1;
    // (a stitch per 0.62 at least: "2 sc in each row end" stands closer than the rows, the column
    // reaches a little beyond the side's ends, centred on it)
    const want = Math.max(Math.abs(y1 - y0) + pitch, 0.62 * sts.length), mid = (y0 + y1) / 2;
    const a0 = mid - (dy * want) / 2, a1 = mid + (dy * want) / 2;
    const rot = o > 0 ? 0 : Math.PI;
    const B: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    const grow = (x: number, y: number, p = 0.4) => { B.minX = Math.min(B.minX, x - p); B.maxX = Math.max(B.maxX, x + p); B.minY = Math.min(B.minY, y - p); B.maxY = Math.max(B.maxY, y + p); };
    sts.forEach((id, i) => {
      const n = out.nodes[id], h = hOf(graph.nodes[id]);
      const y = a0 + (a1 - a0) * ((i + 0.5) / sts.length);
      const x = edge + o * (0.25 + h);
      n.x = x; n.y = y; n.rot = rot;
      // (the legs stay in the row ends they are worked into, on the side; each stitch drawn with
      // its leg, so which row end it is worked into reads)
      n.fan = true;
      const back = Math.min(0.4, h / 2);
      n.cx = x - o * back; n.cy = y;
      n.s = y; n.r = Math.abs(x - edge);
      grow(x, y);
      for (const p of n.legs) grow(p.x, p.y, 0.2);
    });
    // what else the row makes (its turning chain, a sl st): in line with the column, before its first stitch / after its last
    let before = 0, after = 0;
    const firstSt = sts[0], lastSt = sts[sts.length - 1];
    for (let id = R.first; id <= R.last; id++) {
      if (sts.includes(id)) continue;
      const n = out.nodes[id];
      const pre = id < firstSt;
      const j = pre ? ++before : ++after;
      const y = pre ? a0 - dy * 0.55 * j : a1 + dy * 0.55 * j;
      n.x = edge + o * 0.7; n.y = y; n.cx = n.x; n.cy = y; n.rot = Math.PI / 2; n.s = y; n.r = 0.7;
      if (n.legs.length) n.legs = n.legs.map(() => ({ x: n.x, y: y + dy * 0.3 }));
      grow(n.x, y);
    }
    void lastSt;
    CR.bounds = B;
    CR.labelAt = { x: edge + o * 0.9, y: a1 + dy * (0.55 * after + 0.9) };
    CR.side = true;
  }
  if (!rows.some((k) => out.rounds[k]?.side)) return;
  const b = out.bounds;
  const pre = { ...b };
  b.minX = b.minY = Infinity; b.maxX = b.maxY = -Infinity;
  for (const r of out.rounds) if (r.first >= 0 && Number.isFinite(r.bounds.minX)) {
    b.minX = Math.min(b.minX, r.bounds.minX); b.maxX = Math.max(b.maxX, r.bounds.maxX);
    b.minY = Math.min(b.minY, r.bounds.minY); b.maxY = Math.max(b.maxY, r.bounds.maxY);
  }
  if (!Number.isFinite(b.minX)) Object.assign(b, pre);
}
