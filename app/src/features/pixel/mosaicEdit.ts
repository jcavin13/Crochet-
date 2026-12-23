/**
 * Editing an overlay mosaic picture (pure: no React, no DOM). Every edit ends in a picture that can be
 * crocheted: the brush only takes squares the rules allow and says why it leaves one, and everything
 * else (fill, stamps, moved parts, an image, another technique) becomes the nearest picture that can.
 */
import { isCovered, mosaicReason, mosaicReasonText, mosaicRowKey, nearestMosaic, type PixelGrid, type RectGrid } from '@/core/pixel';
import { rectSymmetryCoords, type RectSymmetry } from './state';

export const asMosaic = (grid: PixelGrid): RectGrid | null => (grid.shape === 'rect' && grid.mosaic ? grid : null);

/** The nearest picture that can be crocheted; `changed` leaves out the edge squares, which always show their own yarn. */
export function settle<T extends PixelGrid>(grid: T): { grid: T; changed: number } {
  const g = asMosaic(grid);
  if (!g) return { grid, changed: 0 };
  const near = nearestMosaic(g);
  return { grid: near.grid as T, changed: near.changed - near.edge };
}

const squares = (n: number) => `${n} ${n === 1 ? 'square' : 'squares'}`;
export const changedNote = (n: number): string => (n ? `Changed ${squares(n)} so that it can be crocheted.` : '');

export interface MosaicPaint {
  grid: RectGrid;
  /** squares of this stroke that stay as they are, for now: a later square of the stroke may free them */
  refused: [number, number][];
  /** why the last of them stays, and which one it is */
  why?: { at: [number, number]; text: string };
}

const show = (grid: RectGrid, r: number, c: number, key: string): RectGrid => {
  const cells = [...grid.cells];
  cells[r] = [...cells[r]];
  cells[r][c] = { kind: 'color', key };
  return { ...grid, cells };
};
const shown = (grid: RectGrid, r: number, c: number) => { const v = grid.cells[r][c]; return v.kind === 'color' ? v.key : ''; };

/**
 * Paint squares in one colour. A square of its own row's yarn can always be painted back; the other
 * colour goes where a long stitch can. `take`: a long stitch above or below that is in the way goes
 * too (the eraser).
 */
export function paintMosaic(grid: RectGrid, cells: readonly [number, number][], key: string, sym: RectSymmetry, take = false): MosaicPaint {
  const all = cells.flatMap(([r, c]) => rectSymmetryCoords(r, c, grid.height, grid.width, sym));
  const own = (r: number) => mosaicRowKey(grid.palette, r);
  let next = grid;
  const others: [number, number][] = [];
  const seen = new Set<number>();
  for (const [r, c] of all) {
    if (seen.has(r * grid.width + c)) continue;
    seen.add(r * grid.width + c);
    if (key !== own(r)) others.push([r, c]);
    else if (shown(next, r, c) !== key) next = show(next, r, c, key);
  }
  const refused: [number, number][] = [];
  let why: MosaicPaint['why'];
  for (const [r, c] of others) {
    if (shown(next, r, c) === key) continue;
    let reason = mosaicReason(next, r, c);
    if (take && (reason === 'above' || reason === 'below')) {
      for (const n of [r - 1, r + 1]) if (isCovered(next, n, c)) next = show(next, n, c, own(n));
      reason = null;
    }
    if (reason) {
      refused.push([r, c]);
      why = { at: [r, c], text: mosaicReasonText(grid, r, reason) };
    } else next = show(next, r, c, key);
  }
  return { grid: next, refused, why };
}

/** The other colour for a tapped square that already shows the brush colour: a tap turns a square over and back. */
export function otherColour(grid: RectGrid, key: string): string {
  return grid.palette.find((p) => p.key !== key)?.key ?? key;
}

/** The note of a change for the message at the foot of the page: how many squares; the whole note stands over the drawing. */
export const changedOnly = (note: string): string => /Changed \d.*$/.exec(note)?.[0] ?? note;

/** For the row guide, which counts stitches only (US terms). */
export const MOSAIC_GUIDE =
  'Work each sc in the back loop, but the first and last of a row in both loops, and each drop-down dc in the front loop of the stitch 2 rows below.';

/** What the page says over the drawing while nothing needs saying. */
export function mosaicHelp(grid: RectGrid): string {
  const [a, b] = grid.palette.map((p) => p.name || p.key);
  return `Rows take turns in ${a} and ${b}. A square can take the other colour when the squares above and below it have that colour.`;
}
