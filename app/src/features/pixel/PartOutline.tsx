/** Outline of a part (or of stamps) over the squares of the canvas, in the canvas's own units. */
import type { PixelGrid } from '@/core/pixel';
import type { ParamSet } from '@/core/params';
import { baseCanvasSize } from './GridCanvas';
import { partSquare, type PartRegion } from './parts';

export function regionPaths(grid: PixelGrid, region: PartRegion, params: ParamSet, trueAspect: boolean): string[] {
  const { vbW, vbH } = baseCanvasSize(grid, params, trueAspect);
  const { pos, w, h } = region;
  if (grid.shape === 'rect') {
    if (pos.shape !== 'rect') return [];
    const cw = (vbW - 32) / grid.width;
    const ch = (vbH - 32) / grid.height;
    const c0 = Math.max(0, pos.col);
    const c1 = Math.min(grid.width, pos.col + w);
    const r0 = Math.max(0, pos.row);
    const r1 = Math.min(grid.height, pos.row + h);
    if (c1 <= c0 || r1 <= r0) return [];
    return [`M${16 + c0 * cw} ${vbH - 16 - r0 * ch}H${16 + c1 * cw}V${vbH - 16 - r1 * ch}H${16 + c0 * cw}Z`];
  }
  if (pos.shape !== 'round') return [];
  const c = vbW / 2;
  const scale = (c - 20) / (grid.plan[grid.rings - 1]?.radiusMm || 1);
  const out: string[] = [];
  const at = (r: number, a: number) => `${(c + r * Math.cos(a)).toFixed(2)} ${(c - r * Math.sin(a)).toFixed(2)}`;
  // one line round all the rows: out along one side, in along the other, stepping where a row starts elsewhere
  const rows: { rIn: number; rOut: number; from: number; to: number }[] = [];
  let full = 0;
  for (let j = 0; j < h; j++) {
    const S = grid.cells[pos.ring + j]?.length;
    if (!S) continue;
    const n = Math.min(w, S);
    const first = partSquare(grid, region, j, Math.floor((w - n) / 2))!;
    const p = grid.plan[first[0]];
    const [rIn, rOut] = [p.innerRadiusMm * scale, p.radiusMm * scale];
    if (n === S) {
      full = rOut;
      continue;
    }
    let from = (first[1] / S) * 2 * Math.PI;
    const before = rows[rows.length - 1];
    if (before) from += 2 * Math.PI * Math.round((before.from - from) / (2 * Math.PI));
    rows.push({ rIn, rOut, from, to: from + (n / S) * 2 * Math.PI });
  }
  if (full) out.push(`M${c - full} ${c}a${full} ${full} 0 1 0 ${2 * full} 0a${full} ${full} 0 1 0 ${-2 * full} 0`);
  if (rows.length) {
    const arc = (r: number, a: number, b: number) => `A${r} ${r} 0 ${Math.abs(b - a) > Math.PI ? 1 : 0} ${b > a ? 0 : 1} ${at(r, b)}`;
    const inner = rows[0];
    let d = `M${at(inner.rIn, inner.from)}${arc(inner.rIn, inner.from, inner.to)}`;
    rows.forEach((row, i) => { d += `L${at(row.rOut, row.to)}${arc(row.rOut, row.to, (rows[i + 1] ?? { to: row.from }).to)}`; });
    for (let i = rows.length - 1; i >= 0; i--) {
      d += `L${at(rows[i].rIn, rows[i].from)}`;
      if (i) d += arc(rows[i].rIn, rows[i].from, rows[i - 1].from);
    }
    out.push(`${d}Z`);
  }
  return out;
}

export function PartOutline({ grid, regions, params, trueAspect }: { grid: PixelGrid; regions: PartRegion[]; params: ParamSet; trueAspect: boolean }) {
  const d = regions.flatMap((r) => regionPaths(grid, r, params, trueAspect)).join(' ');
  return d ? (
    <g pointerEvents="none" className="px-outline">
      <path className="px-outline__halo" d={d} />
      <path className="px-outline__line" d={d} />
    </g>
  ) : null;
}
