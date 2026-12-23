/**
 * Stamps of the pixel editor: small pictures and borders to drop on the grid, all drawn for this
 * app as plain grids (pure: no React, no DOM).
 *
 * Pictures are written top row first: `.` nothing, `1` the chosen colour (or a filled square, or the
 * chosen stitch), `2` a detail in the next colour (an open square, a plain stitch), `3` a second
 * detail in the colour after that (filled, the chosen stitch). A design with too few colours shows
 * `2` in the background colour and `3` in the chosen one.
 */
import {
  cellEqual,
  cloneGrid,
  createRectGrid,
  defaultCell,
  rectCellAspect,
  type CellValue,
  type PixelGrid,
  type RoundGrid,
} from '@/core/pixel';
import type { ParamSet } from '@/core/params';
import { asMosaic, settle } from './mosaicEdit';
import { partSquare, type GridPoint, type Part, type PartRegion } from './parts';
import {
  brushValue,
  clampRoundSymOrder,
  initialPixelState,
  rectSymmetryCoords,
  roundSymmetrySectors,
  type PixelEditorState,
} from './state';

export type StampGroup = 'hearts' | 'stars' | 'flowers' | 'cats' | 'borders';

export interface PictureStamp {
  id: string;
  group: Exclude<StampGroup, 'borders'>;
  name: string;
  rows: readonly string[];
}

const picture = (id: string, group: PictureStamp['group'], name: string, art: string): PictureStamp => ({
  id, group, name, rows: art.trim().split(/\s+/),
});

export const PICTURE_STAMPS: readonly PictureStamp[] = [
  picture('heart-5', 'hearts', 'Small heart', `
    .1.1.
    11111
    11111
    .111.
    ..1..`),
  picture('heart-7', 'hearts', 'Heart', `
    .11.11.
    1111111
    1111111
    .11111.
    ..111..
    ...1...`),
  picture('heart-9', 'hearts', 'Large heart', `
    .11...11.
    1111.1111
    111111111
    111111111
    .1111111.
    ..11111..
    ...111...
    ....1....`),
  picture('heart-edged', 'hearts', 'Heart with an edge', `
    .111...111.
    12221.12221
    12222122221
    12222222221
    12222222221
    .122222221.
    ..1222221..
    ...12221...
    ....121....
    .....1.....`),
  picture('star-7', 'stars', 'Small star', `
    ...1...
    ...1...
    1111111
    .11111.
    ..111..
    .11.11.
    .1...1.`),
  picture('star-sparkle', 'stars', 'Sparkle', `
    ...1...
    ...1...
    ..111..
    1111111
    ..111..
    ...1...
    ...1...`),
  picture('star-9', 'stars', 'Star', `
    ....1....
    ....1....
    ...111...
    111111111
    .1111111.
    ..11111..
    ..11111..
    .111.111.
    .1.....1.`),
  picture('star-edged', 'stars', 'Star with an edge', `
    .....1.....
    .....1.....
    ....121....
    ....121....
    11112221111
    .122222221.
    ..1222221..
    ...12221...
    ..1221221..
    ..121.121..
    .11.....11.`),
  picture('flower-5', 'flowers', 'Small flower', `
    .111.
    11211
    .111.
    ..3..
    3.3..
    .33.3
    ..33.
    ..3..`),
  picture('flower-7', 'flowers', 'Four petals', `
    ..111..
    ..111..
    11.1.11
    1112111
    11.1.11
    ..111..
    ..111..`),
  picture('flower-9', 'flowers', 'Daisy', `
    ..11.11..
    .1111111.
    111111111
    111121111
    .1122211.
    111121111
    111111111
    .1111111.
    ..11.11..`),
  picture('flower-stem', 'flowers', 'Flower on a stem', `
    ..111..
    ..111..
    11.1.11
    1112111
    11.1.11
    ..111..
    ..111..
    ...3...
    33.3.33
    .33333.
    ...3...
    ...3...`),
  picture('tulip', 'flowers', 'Tulip', `
    1..1..1
    11.1.11
    1111111
    1111111
    .11111.
    ...3...
    3..3..3
    33.3.33
    .33333.
    ...3...`),
  picture('cat-face', 'cats', 'Cat face', `
    1.......1
    11.....11
    111111111
    112111211
    111111111
    111121111
    .1111111.
    ..11111..`),
  picture('cat-sitting', 'cats', 'Sitting cat', `
    1....1....
    11..11....
    111111....
    121121....
    111111....
    .1111....1
    .11111...1
    .111111..1
    .1111111.1
    .1111111.1
    .111111111
    .11.1111..`),
  picture('cat-walking', 'cats', 'Walking cat', `
    1....1......11
    11..11.......1
    111111.......1
    121121.......1
    11111111111111
    .1111111111111
    ..11111111111.
    ..11111111111.
    ..1.1.....1.1.
    ..1.1.....1.1.`),
  picture('cat-paw', 'cats', 'Paw print', `
    ..1.1..
    ..1.1..
    1.....1
    1.111.1
    .11111.
    .11111.
    ..1.1..`),
];

/** A border: `at(along, depth)` with `along` counted from the nearest corner and `depth` from the edge inwards. */
export interface BorderStamp {
  id: string;
  group: 'borders';
  name: string;
  depth: number;
  at: (along: number, depth: number) => '.' | '1' | '2';
  /** Squares after which it repeats. */
  every: number;
}

export const BORDER_STAMPS: readonly BorderStamp[] = [
  { id: 'border-line', group: 'borders', name: 'Line', depth: 1, every: 1, at: () => '1' },
  { id: 'border-double', group: 'borders', name: 'Double line', depth: 3, every: 1, at: (_, d) => (d === 1 ? '.' : '1') },
  { id: 'border-dots', group: 'borders', name: 'Dots', depth: 1, every: 2, at: (a) => (a % 2 ? '.' : '1') },
  { id: 'border-dashes', group: 'borders', name: 'Dashes', depth: 1, every: 4, at: (a) => (a % 4 < 2 ? '1' : '.') },
  { id: 'border-checks', group: 'borders', name: 'Checks', depth: 2, every: 2, at: (a, d) => ((a + d) % 2 ? '.' : '1') },
  { id: 'border-zigzag', group: 'borders', name: 'Zigzag', depth: 3, every: 4, at: (a, d) => ([0, 1, 2, 1][a % 4] === d ? '1' : '.') },
  { id: 'border-points', group: 'borders', name: 'Points', depth: 3, every: 4, at: (a, d) => (d === 0 || (d === 1 && a % 4 !== 0) || (d === 2 && a % 4 === 2) ? '1' : '.') },
  { id: 'border-blossoms', group: 'borders', name: 'Blossoms', depth: 3, every: 4, at: (a, d) => (a % 4 === 1 && d === 1 ? '2' : a % 4 === 1 || (d === 1 && a % 4 !== 3) ? '1' : '.') },
];

export type Stamp = PictureStamp | BorderStamp;
export const STAMPS: readonly Stamp[] = [...PICTURE_STAMPS, ...BORDER_STAMPS];

/* ------------------------------------------------------------------ from drawing to squares */

function stampCells(state: PixelEditorState): (mark: string) => CellValue | null {
  const { grid } = state;
  const main = brushValue({ ...state, tool: 'paint' });
  const ground = defaultCell(grid.mode, grid.palette);
  let detail: CellValue = ground;
  let second: CellValue = main;
  if (main.kind === 'color') {
    const others = grid.palette.slice(1).filter((p) => p.key !== main.key);
    if (others[0]) detail = { kind: 'color', key: others[0].key };
    if (others[0]) second = { kind: 'color', key: (others[1] ?? others[0]).key };
  }
  return (mark) => (mark === '1' ? main : mark === '2' ? detail : mark === '3' ? second : null);
}

/** Squares much taller than wide (double crochet): a stamp takes two stitches for each of its squares across. */
export function stampStretch(grid: PixelGrid, params: ParamSet): 1 | 2 {
  if (grid.shape === 'rect') return rectCellAspect(grid, params) < 0.7 ? 2 : 1;
  const p = grid.plan[grid.rings - 1];
  return p && grid.mode !== 'filet' && p.cellWidthMm / p.cellHeightMm < 0.7 ? 2 : 1;
}

export function stampPart(stamp: PictureStamp, state: PixelEditorState, params: ParamSet, flip: { x: boolean; y: boolean }): Part {
  const cell = stampCells(state);
  const across = stampStretch(state.grid, params);
  let rows = [...stamp.rows].reverse().map((row) => [...row].flatMap((mark) => Array.from({ length: across }, () => cell(mark))));
  if (flip.x) rows = rows.map((row) => row.reverse());
  if (flip.y) rows = rows.reverse();
  return { mode: state.grid.mode, palette: state.grid.palette, rows };
}

/** Paint squares with the symmetry that is on, as the brush does. */
function putSquares(state: PixelEditorState, squares: { at: [number, number]; cell: CellValue }[]): PixelGrid {
  const { grid } = state;
  let next: PixelGrid | null = null;
  const order = grid.shape === 'round' ? clampRoundSymOrder(grid, state.roundSymOrder) : 1;
  for (const { at: [r, c], cell } of squares) {
    const copies: [number, number][] =
      grid.shape === 'rect'
        ? rectSymmetryCoords(r, c, grid.height, grid.width, state.rectSymmetry)
        : roundSymmetrySectors(c, grid.cells[r].length, state.roundSymmetry, order).map((s) => [r, s]);
    for (const [y, x] of copies) {
      if (cellEqual((next ?? grid).cells[y][x], cell)) continue;
      next ??= cloneGrid(grid);
      next.cells[y][x] = { ...cell };
    }
  }
  return next ?? grid;
}

export function placeStamp(state: PixelEditorState, part: Part, regions: readonly PartRegion[]): PixelGrid {
  const squares: { at: [number, number]; cell: CellValue }[] = [];
  for (const region of regions) {
    part.rows.forEach((row, j) => row.forEach((cell, i) => {
      const at = cell && partSquare(state.grid, region, j, i);
      if (cell && at) squares.push({ at, cell });
    }));
  }
  return putSquares(state, squares);
}

/* ------------------------------------------------------------------ where stamps go */

const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));

/** `n` stamps of `w` stitches fit in rounds `ring` to `ring + h - 1`, all alike and clear of each other. */
function fitsAround(grid: RoundGrid, ring: number, w: number, h: number, n: number): boolean {
  if (ring < 0 || ring + h > grid.rings) return false;
  return grid.cells.slice(ring, ring + h).every((row) => (n === 1 ? w <= row.length : row.length % n === 0 && n * (w + 1) <= row.length));
}

/** How many of a stamp can go evenly round the piece (2 and more), wherever its rounds allow it. */
export function countsAround(grid: RoundGrid, w: number, h: number): number[] {
  const out: number[] = [];
  const most = Math.max(...grid.cells.map((row) => row.length));
  for (let n = 2; n <= most; n++) {
    if (grid.cells.some((_, ring) => fitsAround(grid, ring, w, h, n))) out.push(n);
  }
  return out;
}

export type StampLayout = { kind: 'one' } | { kind: 'across'; gap: number } | { kind: 'around'; count: number };

/**
 * Where the stamps land for a pointer at `at` (null: the middle of a flat grid, the top of a round
 * one). A stamp is kept whole on the grid; on a round grid it moves out to the first rounds it fits.
 * Empty when it does not fit anywhere.
 */
export function stampRegions(grid: PixelGrid, part: Part, at: GridPoint | null, layout: StampLayout): PartRegion[] {
  const w = part.rows[0].length;
  const h = part.rows.length;
  if (grid.shape === 'rect') {
    if (w > grid.width || h > grid.height) return [];
    const p = at?.shape === 'rect' ? at : { row: grid.height / 2, col: grid.width / 2 };
    const row = clamp(Math.round(p.row - h / 2), 0, grid.height - h);
    const col = clamp(Math.round(p.col - w / 2), 0, grid.width - w);
    if (layout.kind !== 'across') return [{ pos: { shape: 'rect', row, col }, w, h }];
    const out: PartRegion[] = [];
    // mosaic: an even step, so that every copy starts on a row of the same yarn and comes out alike
    const up = h + layout.gap + (grid.mosaic ? (h + layout.gap) % 2 : 0);
    for (let r = row % up; r + h <= grid.height; r += up) {
      for (let c = col % (w + layout.gap); c + w <= grid.width; c += w + layout.gap) out.push({ pos: { shape: 'rect', row: r, col: c }, w, h });
    }
    return out;
  }
  const n = layout.kind === 'around' ? layout.count : 1;
  const p = at?.shape === 'round' ? at : { ring: grid.rings, turn: 0.25 };
  const wanted = clamp(Math.round(p.ring - h / 2), 0, Math.max(0, grid.rings - h));
  const rings = grid.cells.map((_, r) => r).filter((r) => fitsAround(grid, r, w, h, n));
  if (!rings.length) return [];
  const ring = rings.reduce((best, r) => (Math.abs(r - wanted) < Math.abs(best - wanted) ? r : best));
  const S = grid.cells[ring + h - 1].length;
  const turn = (Math.round(p.turn * S - w / 2) + w / 2) / S;
  return Array.from({ length: n }, (_, k) => ({ pos: { shape: 'round' as const, ring, turn: (((turn + k / n) % 1) + 1) % 1 }, w, h }));
}

/**
 * The picture with the stamps on it, and where they landed. In mosaic a stamp may sit one row higher
 * or lower than the pointer when it keeps its shape better there; `changed` counts the squares that
 * still had to differ.
 */
export function stampAt(state: PixelEditorState, part: Part, at: GridPoint | null, layout: StampLayout): { grid: PixelGrid; regions: PartRegion[]; changed: number } {
  const regions = stampRegions(state.grid, part, at, layout);
  if (!asMosaic(state.grid) || !regions.length) return { grid: placeStamp(state, part, regions), regions, changed: 0 };
  const tries = [0, 1, -1].flatMap((up) => {
    const moved = regions.map((r) => ({ ...r, pos: r.pos.shape === 'rect' ? { ...r.pos, row: r.pos.row + up } : r.pos }));
    if (moved.some((r) => r.pos.shape === 'rect' && (r.pos.row < 0 || r.pos.row + r.h > state.grid.cells.length))) return [];
    return [{ ...settle(placeStamp(state, part, moved)), regions: moved }];
  });
  return tries.reduce((best, t) => (t.changed < best.changed ? t : best));
}

/* ------------------------------------------------------------------ borders */

/** The repeat runs evenly from one corner to the other along a side of `length` squares. */
export function borderRunsEvenly(border: BorderStamp, length: number): boolean {
  for (let x = border.depth; x < length - border.depth; x++) {
    for (let d = 0; d < border.depth; d++) if (border.at(x, d) !== border.at(length - 1 - x, d)) return false;
  }
  return true;
}

const evenLengths = (border: BorderStamp, length: number): number[] => {
  const out: number[] = [];
  for (let d = 1; d <= border.every && !out.length; d++) {
    for (const l of [length - d, length + d]) if (l > 2 * border.depth && borderRunsEvenly(border, l)) out.push(l);
  }
  return out;
};

/** A border goes on a round grid when at most one of its rounds has a repeat, and that round's count takes it. */
function borderOnRound(grid: RoundGrid, border: BorderStamp): boolean {
  if (border.depth >= grid.rings) return false;
  let patterned = 0;
  for (let d = 0; d < border.depth; d++) {
    const marks = Array.from({ length: border.every }, (_, a) => border.at(a + border.every * border.depth, d));
    if (marks.every((m) => m === marks[0])) continue;
    patterned++;
    if (grid.cells[grid.rings - 1 - d].length % border.every) return false;
  }
  return patterned <= 1;
}

/** Drawn in lines one square thick, which the long stitches of mosaic cannot follow: more than half of it would change. */
const TOO_FINE_FOR_MOSAIC = new Set(['heart-edged', 'star-edged', 'flower-5']);

export const picturesFor = (grid: PixelGrid): readonly PictureStamp[] =>
  asMosaic(grid) ? PICTURE_STAMPS.filter((s) => !TOO_FINE_FOR_MOSAIC.has(s.id)) : PICTURE_STAMPS;

export function bordersFor(grid: PixelGrid): readonly BorderStamp[] {
  if (grid.shape === 'round') return BORDER_STAMPS.filter((b) => borderOnRound(grid, b));
  return grid.mosaic ? mosaicBorders() : BORDER_STAMPS;
}

/** Mosaic: only the borders its long stitches can show exactly as they are drawn, on any size. */
let forMosaic: BorderStamp[] | undefined;
const mosaicBorders = () => (forMosaic ??= BORDER_STAMPS.filter((b) => [0, 1, 2, 3].every((d) => {
  const free = createRectGrid({ width: 12 + b.depth * 2 + d, height: 13 + b.depth * 2 + 2 * d, mode: 'color', mosaic: true });
  return settle(placeBorder({ ...initialPixelState(), grid: free }, b).grid).changed === 0;
})));

/**
 * The picture with a border round its edge. Every side is counted from its two corners towards its
 * middle, so all four corners are alike on any size; `note` says when the repeat does not come out
 * even and one spot in the middle of a side is different.
 */
export function placeBorder(state: PixelEditorState, border: BorderStamp): { grid: PixelGrid; note?: string } {
  const { grid } = state;
  // mosaic: the outermost squares belong to the edge stitches, so the border runs inside them, in the second yarn
  const rim = asMosaic(grid) ? 1 : 0;
  const cell = stampCells(rim ? { ...state, activeColorKey: grid.palette[1].key } : state);
  const squares: { at: [number, number]; cell: CellValue }[] = [];
  const put = (r: number, c: number, mark: string) => {
    const v = cell(mark);
    if (v) squares.push({ at: [r, c], cell: v });
  };
  if (grid.shape === 'round') {
    if (!borderOnRound(grid, border)) return { grid, note: 'This border does not fit the stitch counts of these rounds.' };
    for (let d = 0; d < border.depth; d++) {
      const r = grid.rings - 1 - d;
      grid.cells[r].forEach((_, s) => put(r, s, border.at(s + border.every * border.depth, d)));
    }
  } else {
    const [W, H] = [grid.width - 2 * rim, grid.height - 2 * rim];
    if (Math.min(W, H) <= 2 * border.depth) return { grid, note: 'This grid is too small for this border.' };
    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        const x = Math.min(c, W - 1 - c);
        const y = Math.min(r, H - 1 - r);
        const d = Math.min(x, y);
        if (d < border.depth) put(r + rim, c + rim, border.at(Math.max(x, y), d));
      }
    }
  }
  // the border is the same on every side already, so symmetry adds nothing to it
  const next = putSquares({ ...state, rectSymmetry: 'none', roundSymmetry: 'none' }, squares);
  if (grid.shape === 'round') return { grid: next };
  const uneven = ([['wide', grid.width - 2 * rim], ['tall', grid.height - 2 * rim]] as const).filter(([, l]) => !borderRunsEvenly(border, l));
  if (!uneven.length) return { grid: next };
  const better = uneven.map(([word, l]) => `${evenLengths(border, l).map((n) => n + 2 * rim).join(' or ')} squares ${word}`).join(' and ');
  return { grid: next, note: `The corners match, but the repeat does not come out even here, so the middle of a side looks different. It does at ${better}.` };
}
