/** The words under the yarn preview: what the drawing shows of this design, and what it leaves out. */
import { effectiveYarnHandling, type PixelGrid } from '@/core/pixel';
import type { ParamSet } from '@/core/params';
import { flatStretch } from './layout';

export const PREVIEW_IS_A_DRAWING =
  'A drawing made from the stitch sizes of your yarn and hook, not a blocking result.';

/** What stands out in this design, worth reading without opening anything. */
export function previewPoints(grid: PixelGrid, params: ParamSet, driftCells: number): string[] {
  const out: string[] = [];
  if (grid.shape === 'rect') {
    const k = flatStretch(grid, params);
    const unit = grid.mode === 'color' && !grid.c2c ? 'stitch' : 'square';
    if (k > 1.08) out.push(`Each ${unit} is ${k.toFixed(1)} times as tall as it is wide, so the picture comes out taller than on a grid of even squares.`);
  } else {
    if (Math.abs(driftCells) >= 0.1) {
      out.push(`The picture turns a little against the grid, by up to about ${Math.abs(driftCells).toFixed(1)} stitches, because the stitches of each round spread out evenly.`);
    }
    if (grid.mode === 'color' && grid.leanRemedy === 'preshift') {
      out.push('This pattern shifts the picture to make up for leaning stitches. The lean itself is not drawn, so the picture looks twisted here.');
    }
  }
  return out;
}

/** Everything else the drawing does or does not show. */
export function previewLimits(grid: PixelGrid): string[] {
  const out: string[] = [];
  const mosaic = grid.shape === 'rect' && grid.mosaic;
  if (mosaic) out.push('The yarn ends at both sides are not drawn.');
  const turned = grid.shape === 'rect' ? !mosaic : (grid.mode === 'color' && (grid.leanRemedy ?? 'turn') === 'turn');
  if (turned) out.push(`Every second ${grid.shape === 'rect' ? 'row' : 'round'} shows the back of its stitches, because you turn the work.`);
  if (grid.mode === 'stitch') {
    const kinds = new Set(grid.cells.flat().map((c) => (c.kind === 'stitch' ? c.stitch : 'plain')));
    if (['tall', 'short', 'popcorn', 'puff'].some((k) => kinds.has(k as 'tall'))) {
      out.push('Taller, shorter and wider stitches are drawn in the space of a plain one. In yarn they push their neighbours aside.');
    }
  }
  if (grid.mode === 'filet') out.push('Filled and open squares are drawn equally wide, as after pinning out.');
  if (grid.mode === 'color') {
    const several = new Set(grid.cells.flat().map((c) => (c.kind === 'color' ? c.key : ''))).size > 1;
    if (several && effectiveYarnHandling(grid) !== 'bobbins') out.push('The unused yarn carried along is not drawn.');
  }
  if (grid.shape === 'round') out.push('The join at the end of each round is not drawn.');
  out.push('Leaning, curling, pulling in and stretching are not worked out here, so they are not shown.');
  return out;
}
