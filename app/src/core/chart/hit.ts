/** Pointer hit testing on a chart layout (uniform grid over glyph centres). Pure. */
import { frameHeight } from './frames';
import { outlineRadius, waveZ } from './layout';
import type { ChartLayout } from './types';
import { unplacePt } from './assembly';
import { insidePolygon } from './assemblyView';

/** Assembled chart: the round of the piece under the point (in the piece's own frame). */
function assemblyRoundAt(layout: ChartLayout, x: number, y: number, upto?: number): number {
  for (const P of layout.project!.pieces) {
    if (!P.local || P.outline.length < 3 || !insidePolygon({ x, y }, P.outline)) continue;
    const q = unplacePt(P.place, { x, y });
    const k = roundAt(P.local, q.x, q.y);
    const g = k < 0 ? -1 : P.firstRound + k;
    return upto !== undefined && g > upto ? -1 : g;
  }
  return -1;
}

export interface HitIndex {
  layout: ChartLayout;
  cell: number;
  minX: number;
  minY: number;
  cols: number;
  rows: number;
  buckets: Map<number, number[]>;
}

export function buildHitIndex(layout: ChartLayout, cell = 1): HitIndex {
  const { minX, minY, maxX, maxY } = layout.bounds;
  const cols = Math.max(1, Math.ceil((maxX - minX) / cell) + 1);
  const rows = Math.max(1, Math.ceil((maxY - minY) / cell) + 1);
  const buckets = new Map<number, number[]>();
  for (const n of layout.nodes) {
    const cx = Math.floor((n.cx - minX) / cell), cy = Math.floor((n.cy - minY) / cell);
    const key = cy * cols + cx;
    const b = buckets.get(key);
    if (b) b.push(n.id); else buckets.set(key, [n.id]);
  }
  return { layout, cell, minX, minY, cols, rows, buckets };
}

/** Nearest node within `maxDist` chart units of (x, y), considering rounds ≤ upto; −1 if none. */
export function hitTest(ix: HitIndex, x: number, y: number, maxDist = 0.55, upto?: number): number {
  const { cell, minX, minY, cols, rows, buckets, layout } = ix;
  const gx = Math.floor((x - minX) / cell), gy = Math.floor((y - minY) / cell);
  const reach = Math.ceil(maxDist / cell);
  let best = -1, bestD = maxDist * maxDist;
  for (let j = gy - reach; j <= gy + reach; j++) {
    if (j < 0 || j >= rows) continue;
    for (let i = gx - reach; i <= gx + reach; i++) {
      if (i < 0 || i >= cols) continue;
      const b = buckets.get(j * cols + i);
      if (!b) continue;
      for (const id of b) {
        const n = layout.nodes[id];
        if (upto !== undefined && n.round > upto) continue;
        const d = (n.cx - x) ** 2 + (n.cy - y) ** 2;
        if (d < bestD) { bestD = d; best = id; }
      }
    }
  }
  return best;
}

/** Round whose band contains the point (radial: by radius; rows: by height); −1 if outside. */
export function roundAt(layout: ChartLayout, x: number, y: number, upto?: number): number {
  if (layout.project) return assemblyRoundAt(layout, x, y, upto);
  // a mitred frame (turned round its rectangle) or rows turned beside the block (a crosswise
  // edging's heading row): the rows' heights are the strip's, not the page's — the row is the one
  // of the stitch (or chain) under the point
  // (lobes, lobes.ts: no round is a ring about the centre — the round of the nearest symbol)
  if (layout.mitre || layout.rounds.some((r) => r.side || r.lobed)) return nearestRound(layout, x, y, upto);
  const h0 = layout.mode === 'radial' ? Math.hypot(x, y) : -(layout.wave ? y + waveZ(layout.wave, x) : y);
  // a body in rows with a border round it: rows only over the body, border rounds round it
  const body = layout.shape?.kind === 'border' ? layout.shape.rect : null;
  const inBody = !body || (x >= Math.min(...body.map((p) => p.x)) && x <= Math.max(...body.map((p) => p.x)));
  let found = -1;
  for (const r of layout.rounds) {
    if (r.first < 0 || (upto !== undefined && r.index > upto)) continue;
    if (body && !r.frame && !inBody) continue;
    const h = r.center ? Math.hypot(x - r.center.x, y - r.center.y) : r.frame ? frameHeight(r.frame, x, y) : h0;
    // (the closing disc of a closed 3-D piece: each round inside the one before)
    if (r.center) { if (h <= r.r0 + 1e-9 && h >= r.r - 1e-9) { found = r.index; break; } continue; }
    // a pointed round reaches out to its arms' outline
    const top = r.pointed ? Math.max(r.r, outlineRadius(r, Math.atan2(-y, x))) : r.r;
    if (h >= r.r0 - 1e-9 && h <= top + 1e-9) { found = r.index; break; }
  }
  return found;
}

function nearestRound(layout: ChartLayout, x: number, y: number, upto?: number): number {
  let best = -1, bestD = 1.2;
  for (const n of layout.nodes) {
    if (!n || n.round < 0 || (upto !== undefined && n.round > upto)) continue;
    const d = Math.min(Math.hypot(n.cx - x, n.cy - y), Math.hypot(n.x - x, n.y - y));
    if (d < bestD) { bestD = d; best = n.round; }
  }
  return best;
}
