/**
 * Overlay mosaic crochet: what can be crocheted, and the nearest picture that can.
 *
 * Every row is one yarn, A and B in turn, worked with the right side facing and in the same
 * direction. The plain stitch is a sc in the back loop. A drop-down dc goes into the front loop of
 * the stitch two rows below and lies over the row between, so a square shows
 *   - its own row's yarn, or
 *   - the yarn of the row above, when that row has a drop-down dc in this column ("covered").
 *
 * A picture can be crocheted when
 *   1. the first and the last row show their own yarn (nothing lies two rows below Row 2 but the
 *      foundation chain, and no row comes after the last to cover it);
 *   2. the first and the last stitch of a row are plain (a sc through both loops, so the edge has no
 *      free front loop);
 *   3. no two covered squares stand one above the other: the second dc would need the front loop
 *      that the first one hides.
 * The same thing said of the picture: in every column each block of one colour starts on a row of its
 * own yarn, so it is an odd number of rows tall.
 *
 * The grid is an ordinary colour grid (`mode: 'color'`, `mosaic: true`): its cells hold the colours
 * that show, and the stitches follow from them.
 */
import { hexToRgb, luminance } from './image';
import type { CellValue, PaletteColor, RectGrid } from './types';

/** Why a square cannot show the other colour. */
export type MosaicReason = 'first-row' | 'last-row' | 'edge' | 'above' | 'below';

/** Yarn of a row (0 = Row 1): the first two colours of the palette in turn. */
export function mosaicRowKey(palette: readonly PaletteColor[], r: number): string {
  return palette[r % 2]?.key ?? (r % 2 === 0 ? 'A' : 'B');
}

const keyOf = (c: CellValue | undefined) => (c?.kind === 'color' ? c.key : undefined);

/** The square shows the yarn of the row above it, which drops a dc over it. */
export function isCovered(grid: RectGrid, r: number, c: number): boolean {
  const k = keyOf(grid.cells[r]?.[c]);
  return k !== undefined && k !== mosaicRowKey(grid.palette, r);
}

/** The stitch worked in row `r` (0 = Row 1), column `c`, is a drop-down dc. */
export function isDropStitch(grid: RectGrid, r: number, c: number): boolean {
  return r >= 2 && isCovered(grid, r - 1, c);
}

/** Why the square cannot be covered in this picture, or null when it can (or is already). */
export function mosaicReason(grid: RectGrid, r: number, c: number): MosaicReason | null {
  if (r <= 0) return 'first-row';
  if (r >= grid.height - 1) return 'last-row';
  if (c <= 0 || c >= grid.width - 1) return 'edge';
  if (isCovered(grid, r + 1, c)) return 'above';
  if (isCovered(grid, r - 1, c)) return 'below';
  return null;
}

/** A few words for a refused square, in terms of the colours on the grid. */
export function mosaicReasonText(grid: RectGrid, r: number, reason: MosaicReason): string {
  const other = mosaicRowKey(grid.palette, r + 1);
  const name = grid.palette.find((p) => p.key === other)?.name || other;
  switch (reason) {
    case 'first-row': return 'The first row always shows its own yarn.';
    case 'last-row': return 'The last row always shows its own yarn.';
    case 'edge': return 'The first and last square of a row always show its own yarn.';
    case 'above': return `Paint the square above in ${name} first: ${name} only fits between two ${name} squares here.`;
    case 'below': return `Paint the square below in ${name} first: ${name} only fits between two ${name} squares here.`;
  }
}

/** Every covered square that cannot be crocheted. Empty: the picture is valid. */
export function mosaicProblems(grid: RectGrid): { row: number; col: number; reason: MosaicReason }[] {
  const out: { row: number; col: number; reason: MosaicReason }[] = [];
  for (let r = 0; r < grid.height; r++) {
    for (let c = 0; c < grid.width; c++) {
      if (!isCovered(grid, r, c)) continue;
      const reason = mosaicReason(grid, r, c);
      if (reason) out.push({ row: r, col: c, reason });
    }
  }
  return out;
}

export const isValidMosaic = (grid: RectGrid): boolean => mosaicProblems(grid).length === 0;

/**
 * The valid picture that differs from this one in the fewest squares. Columns do not depend on each
 * other, so each is solved exactly. Where two answers are equally near, the rarer colour (the
 * drawing) keeps its squares, so a shape changes alike at its top and its bottom.
 * `changed` counts every changed square, `edge` the ones among them in the first and last row and the
 * first and last column, which always show their own yarn.
 */
export function nearestMosaic(grid: RectGrid): { grid: RectGrid; changed: number; edge: number } {
  const { width: W, height: H, palette } = grid;
  const own = (r: number) => mosaicRowKey(palette, r);
  const count = new Map<string, number>();
  for (const row of grid.cells) for (const c of row) { const k = keyOf(c); if (k) count.set(k, (count.get(k) ?? 0) + 1); }
  const [a, b] = [own(0), own(1)];
  const rare = (count.get(a) ?? 0) <= (count.get(b) ?? 0) ? a : b;
  const cells = [...grid.cells];
  let changed = 0;
  let edge = 0;
  const set = (r: number, c: number, key: string) => {
    if (cells[r] === grid.cells[r]) cells[r] = [...cells[r]]; // rows without a change are shared
    cells[r][c] = { kind: 'color', key };
    changed++;
    if (r === 0 || r === H - 1 || c === 0 || c === W - 1) edge++;
  };
  for (let c = 0; c < W; c++) {
    const inner = c > 0 && c < W - 1;
    // cost of showing key k at row r: 0 as drawn, else 1, a shade more when it takes a square from the drawing
    const cost = (r: number, k: string) => { const was = keyOf(grid.cells[r][c]); return was === k ? 0 : was === rare ? 1.0001 : 1; };
    const best: [number, number][] = []; // [plain, covered]
    for (let r = 0; r < H; r++) {
      const other = own(r + 1);
      const [p, q] = r ? best[r - 1] : [0, Infinity];
      const mayCover = inner && r > 0 && r < H - 1;
      best.push([Math.min(p, q) + cost(r, own(r)), mayCover ? p + cost(r, other) : Infinity]);
    }
    let covered = H > 0 && best[H - 1][1] < best[H - 1][0];
    for (let r = H - 1; r >= 0; r--) {
      const key = covered ? own(r + 1) : own(r);
      if (keyOf(grid.cells[r][c]) !== key) set(r, c, key);
      if (r) covered = covered ? false : best[r - 1][1] < best[r - 1][0];
    }
  }
  return { grid: changed ? { ...grid, cells } : grid, changed, edge };
}

/**
 * A picture of any colours as a two-colour one: the first colour stays, every other becomes the
 * second, which takes the shade used most among them. Keys become A and B.
 */
export function twoColours(cells: readonly (readonly CellValue[])[], palette: readonly PaletteColor[]): { cells: CellValue[][]; palette: PaletteColor[] } {
  const ground = palette[0]?.key ?? 'A';
  const n = new Map<string, number>();
  for (const row of cells) for (const c of row) { const k = keyOf(c); if (k && k !== ground) n.set(k, (n.get(k) ?? 0) + 1); }
  const second = palette.slice(1).sort((p, q) => (n.get(q.key) ?? 0) - (n.get(p.key) ?? 0))[0];
  return {
    cells: cells.map((row) => row.map((c) => ({ kind: 'color' as const, key: keyOf(c) === ground ? 'A' : 'B' }))),
    palette: [
      { ...(palette[0] ?? { hex: '#F3E7D3' }), key: 'A' },
      { ...(second ?? { hex: '#4B4B52' }), key: 'B' },
    ],
  };
}

/** The two colours of a palette that stand apart most: the picture is only light against dark. */
export function strongestPair<T extends { hex: string }>(colors: readonly T[]): T[] {
  const light = colors.map((c) => luminance(hexToRgb(c.hex)));
  let best: [number, number] = [0, Math.min(1, colors.length - 1)];
  for (let i = 0; i < colors.length; i++) {
    for (let j = i + 1; j < colors.length; j++) if (Math.abs(light[i] - light[j]) > Math.abs(light[best[0]] - light[best[1]])) best = [i, j];
  }
  return best.map((i) => colors[i]);
}

/** Rows a mosaic picture may have: odd, so that it starts and ends in the same yarn and can be mirrored top to bottom. */
export const mosaicHeight = (h: number): number => Math.max(3, Math.floor(h / 2) * 2 + 1);

/** Length left at each end of a row, mm (15 cm): enough to weave in, or for a fringe. A common rule of thumb, not measured. */
export const MOSAIC_TAIL_MM = 150;
/** Yarn ends of a mosaic piece: every row starts with a new yarn and is cut at its end. */
export const mosaicEnds = (height: number): number => 2 * height;
