/**
 * Parts of a picture for the pixel editor (pure: no React, no DOM): pick a block of squares, lift it
 * out, put it somewhere else, flip it. Used by the Select tool and by the stamps.
 *
 * A part is a small rectangle of squares, rows from the bottom up. On a flat grid it lies where its
 * bottom-left corner is. On a round grid its rows are rounds (bottom = nearest the centre) and it is
 * centred on a line out from the centre: EVERY round holds the same number of stitches, side by side.
 * Stitches are the same size in every round, so a part keeps its real shape wherever it is put; a
 * wedge (the same angle in every round) would gain or lose stitches as it moves in or out. The price:
 * rounds have different counts, so stitches of neighbouring rounds do not line up exactly, and a row
 * of a part can sit up to half a stitch to one side of where it sat in another place.
 */
import { cellEqual, cloneGrid, defaultCell, type CellMode, type CellValue, type PaletteColor, type PixelGrid, type RoundGrid } from '@/core/pixel';
import { settle } from './mosaicEdit';
import { translateCellValue } from './state';

export interface Part {
  mode: CellMode;
  palette: PaletteColor[];
  /** rows[0] = bottom row, or the round nearest the centre. `null`: nothing here, keep what is underneath. */
  rows: (CellValue | null)[][];
}

/** Bottom-left corner on a flat grid; innermost round and centre line (in turns, 0 to 1) on a round one. */
export type PartPos = { shape: 'rect'; row: number; col: number } | { shape: 'round'; ring: number; turn: number };

export interface PartRegion {
  pos: PartPos;
  w: number;
  h: number;
}

/** A point on the grid in squares: fractional, and on a flat grid it may lie outside. */
export type GridPoint = { shape: 'rect'; row: number; col: number } | { shape: 'round'; ring: number; turn: number };

const mod = (a: number, n: number) => ((a % n) + n) % n;
const clamp = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
const wrapTurn = (t: number) => mod(t, 1);
/** Shortest way round from `a` to `b`, in turns (-0.5 to 0.5). */
export const turnDelta = (a: number, b: number) => mod(b - a + 0.5, 1) - 0.5;

/** First stitch and number of stitches that a row of `w` takes on a round of `sectors`, and what is cut at each side. */
function roundRow(sectors: number, w: number, turn: number): { start: number; n: number; skip: number } {
  const n = Math.min(w, sectors);
  return { start: Math.floor(turn * sectors - n / 2 + 0.5 + 1e-7), n, skip: Math.floor((w - n) / 2) };
}

/** The square of the grid under square (`i` across, `j` up) of a part, or null when it falls off the grid. */
export function partSquare(grid: PixelGrid, region: PartRegion, j: number, i: number): [number, number] | null {
  const { pos, w } = region;
  if (grid.shape === 'rect' && pos.shape === 'rect') {
    const r = pos.row + j;
    const c = pos.col + i;
    return r >= 0 && r < grid.height && c >= 0 && c < grid.width ? [r, c] : null;
  }
  if (grid.shape === 'round' && pos.shape === 'round') {
    const r = pos.ring + j;
    if (r < 0 || r >= grid.rings) return null;
    const S = grid.cells[r].length;
    const { start, n, skip } = roundRow(S, w, pos.turn);
    return i >= skip && i < skip + n ? [r, mod(start + i - skip, S)] : null;
  }
  return null;
}

/** Every square a region covers. */
export function regionSquares(grid: PixelGrid, region: PartRegion): [number, number][] {
  const out: [number, number][] = [];
  for (let j = 0; j < region.h; j++) {
    for (let i = 0; i < region.w; i++) {
      const at = partSquare(grid, region, j, i);
      if (at) out.push(at);
    }
  }
  return out;
}

/** The region between two corner squares; `sweep` is the way round that was dragged, in turns. */
export function regionBetween(grid: PixelGrid, a: [number, number], b: [number, number], sweep = 0): PartRegion {
  const h = Math.abs(a[0] - b[0]) + 1;
  if (grid.shape === 'rect') {
    return { pos: { shape: 'rect', row: Math.min(a[0], b[0]), col: Math.min(a[1], b[1]) }, w: Math.abs(a[1] - b[1]) + 1, h };
  }
  const ring = Math.min(a[0], b[0]);
  const Sa = grid.cells[a[0]].length;
  const Sb = grid.cells[b[0]].length;
  const centre = (r: number, s: number) => (s + 0.5) / grid.cells[r].length;
  const from = centre(a[0], a[1]);
  // the whole turns the hand made, corrected so that it ends exactly on the square it stopped at
  const span = clamp(sweep + turnDelta(from + sweep, centre(b[0], b[1])), -1, 1);
  const wanted = Math.round(Math.abs(span) * Math.max(Sa, Sb)) + 1;
  return { pos: { shape: 'round', ring, turn: wrapTurn(from + span / 2) }, w: evenIfCut(grid, ring, h, wanted), h };
}

/** No wider than the widest round covered; even when a round is too short for it, so it is cut the same at both sides. */
function evenIfCut(grid: RoundGrid, ring: number, h: number, w: number): number {
  const counts = grid.cells.slice(ring, ring + h).map((row) => row.length);
  const wide = Math.min(w, Math.max(...counts));
  return wide > Math.min(...counts) && wide % 2 ? wide + 1 : wide;
}

export function wholeGrid(grid: PixelGrid): PartRegion {
  return grid.shape === 'rect'
    ? { pos: { shape: 'rect', row: 0, col: 0 }, w: grid.width, h: grid.height }
    : { pos: { shape: 'round', ring: 0, turn: 0 }, w: evenIfCut(grid, 0, grid.rings, Infinity), h: grid.rings };
}

export function liftPart(grid: PixelGrid, region: PartRegion): Part {
  return {
    mode: grid.mode,
    palette: grid.palette.map((p) => ({ ...p })),
    rows: Array.from({ length: region.h }, (_, j) =>
      Array.from({ length: region.w }, (_, i) => {
        const at = partSquare(grid, region, j, i);
        return at ? { ...grid.cells[at[0]][at[1]] } : null;
      }),
    ),
  };
}

/** The grid with a region emptied to the background. */
export function clearRegion(grid: PixelGrid, region: PartRegion): PixelGrid {
  const next = cloneGrid(grid);
  for (const [r, c] of regionSquares(grid, region)) next.cells[r][c] = defaultCell(grid.mode, grid.palette);
  return next;
}

/** `x`: left and right change places. `y`: top and bottom (on a round grid: inside and outside). */
export function flipPart(part: Part, axis: 'x' | 'y'): Part {
  return { ...part, rows: axis === 'x' ? part.rows.map((row) => [...row].reverse()) : [...part.rows].reverse() };
}

/** The part as this grid can hold it: another technique or palette takes the nearest reading. */
export function partFor(part: Part, grid: PixelGrid): Part {
  const known = new Set(grid.palette.map((p) => p.key));
  return {
    mode: grid.mode,
    palette: grid.palette,
    rows: part.rows.map((row) =>
      row.map((c) => {
        if (!c) return null;
        if (c.kind === grid.mode && (c.kind !== 'color' || known.has(c.key))) return c;
        return translateCellValue(c, part.palette, grid, 1);
      }),
    ),
  };
}

/** Put a part on the grid. `seeThrough` leaves what is under its background squares. */
export function placePart(grid: PixelGrid, part: Part, pos: PartPos, opts: { seeThrough?: boolean } = {}): PixelGrid {
  const fitted = partFor(part, grid);
  const ground = defaultCell(grid.mode, grid.palette);
  const region: PartRegion = { pos, w: fitted.rows[0]?.length ?? 0, h: fitted.rows.length };
  let next: PixelGrid | null = null;
  fitted.rows.forEach((row, j) =>
    row.forEach((cell, i) => {
      if (!cell || (opts.seeThrough && cellEqual(cell, ground))) return;
      const at = partSquare(grid, region, j, i);
      if (!at || cellEqual((next ?? grid).cells[at[0]][at[1]], cell)) return;
      next ??= cloneGrid(grid);
      next.cells[at[0]][at[1]] = { ...cell };
    }),
  );
  return next ?? grid;
}

const sameSpot = (a: PartPos, b: PartPos) =>
  a.shape === 'rect'
    ? b.shape === 'rect' && a.row === b.row && a.col === b.col
    : b.shape === 'round' && a.ring === b.ring && Math.abs(turnDelta(a.turn, b.turn)) < 1e-9;

/** Keep a part in reach: at least one square on a flat grid, all its rounds on a round one. */
export function keepInReach(grid: PixelGrid, region: PartRegion): PartRegion {
  const { pos, w, h } = region;
  if (grid.shape === 'rect' && pos.shape === 'rect') {
    return { w, h, pos: { shape: 'rect', row: clamp(pos.row, 1 - h, grid.height - 1), col: clamp(pos.col, 1 - w, grid.width - 1) } };
  }
  if (grid.shape === 'round' && pos.shape === 'round') {
    return { w, h, pos: { shape: 'round', ring: clamp(pos.ring, 0, Math.max(0, grid.rings - h)), turn: wrapTurn(pos.turn) } };
  }
  return region;
}

/** Stitches in the outermost round a part covers: the steps it turns by. */
const stepsAround = (grid: RoundGrid, ring: number, h: number) => grid.cells[clamp(ring + h - 1, 0, grid.rings - 1)].length;

/**
 * Move a region by whole squares: `up` rows (or rounds outward) and `across` columns to the right
 * (on a round grid: turns, counter-clockwise, rounded to whole stitches of its outermost round).
 */
export function moveRegion(grid: PixelGrid, region: PartRegion, up: number, across: number): PartRegion {
  const { pos, w, h } = region;
  if (grid.shape === 'rect' && pos.shape === 'rect') {
    return keepInReach(grid, { w, h, pos: { shape: 'rect', row: pos.row + up, col: pos.col + across } });
  }
  if (grid.shape === 'round' && pos.shape === 'round') {
    const ring = clamp(pos.ring + up, 0, Math.max(0, grid.rings - h));
    const S = stepsAround(grid, ring, h);
    return { w, h, pos: { shape: 'round', ring, turn: wrapTurn(pos.turn + Math.round(across * S) / S) } };
  }
  return region;
}

/** Mosaic: a part keeps its shape when it moves by two rows, onto rows of the same yarn. */
export const rowStep = (grid: PixelGrid): number => (grid.shape === 'rect' && grid.mosaic ? 2 : 1);

/** One step with an arrow key. On a round grid left is counter-clockwise, as seen at the top of the circle. */
export function nudgeRegion(grid: PixelGrid, region: PartRegion, key: 'ArrowUp' | 'ArrowDown' | 'ArrowLeft' | 'ArrowRight'): PartRegion {
  const up = key === 'ArrowUp' ? 1 : key === 'ArrowDown' ? -1 : 0;
  const right = key === 'ArrowRight' ? 1 : key === 'ArrowLeft' ? -1 : 0;
  if (grid.shape === 'rect' || region.pos.shape === 'rect') return moveRegion(grid, region, up * rowStep(grid), right);
  return moveRegion(grid, region, up, -right / stepsAround(grid, region.pos.ring, region.h));
}

/** Where a copy goes: beside the original when it fits there, else one square down and to the right. */
export function besideRegion(grid: PixelGrid, region: PartRegion): PartRegion {
  const { pos, w, h } = region;
  if (grid.shape === 'round' && pos.shape === 'round') {
    // clear of the original in the round with the fewest stitches
    const fewest = Math.min(...grid.cells.slice(pos.ring, pos.ring + h).map((row) => row.length));
    return moveRegion(grid, region, 0, -Math.min(0.5, (w + 1) / fewest));
  }
  if (grid.shape !== 'rect' || pos.shape !== 'rect') return region;
  const step = rowStep(grid);
  const up = Math.ceil(h / step) * step;
  const free: [number, number][] = [[pos.row, pos.col + w], [pos.row, pos.col - w], [pos.row + up, pos.col], [pos.row - up, pos.col]];
  const spot = free.find(([r, c]) => r >= 0 && c >= 0 && r + h <= grid.height && c + w <= grid.width);
  const [row, col] = spot ?? [pos.row - step, pos.col + 1];
  return keepInReach(grid, { w, h, pos: { shape: 'rect', row, col } });
}

/** Where to paste: beside the chosen part when that is the copied one, in its place otherwise, else where it was copied from. */
export function pasteRegion(grid: PixelGrid, w: number, h: number, chosen: PartRegion | undefined, from: PartPos): PartRegion {
  if (chosen && chosen.w === w && chosen.h === h) return besideRegion(grid, chosen);
  const pos = chosen?.pos ?? from;
  if (pos.shape === 'rect' && from.shape === 'rect' && grid.shape === 'rect' && (pos.row - from.row) % rowStep(grid)) {
    return keepInReach(grid, { pos: { ...pos, row: pos.row - 1 }, w, h });
  }
  if (pos.shape === grid.shape) return keepInReach(grid, { pos, w, h });
  return grid.shape === 'rect'
    ? { pos: { shape: 'rect', row: Math.max(0, Math.floor((grid.height - h) / 2)), col: Math.max(0, Math.floor((grid.width - w) / 2)) }, w, h }
    : keepInReach(grid, { pos: { shape: 'round', ring: grid.rings - h, turn: 0.25 }, w, h });
}

/* ------------------------------------------------------------------ the chosen part */

/**
 * A chosen part. Once moved, pasted or flipped it stays loose: `base` is the picture underneath it,
 * so moving it again does not wipe what it was put down on.
 */
export interface Selection {
  region: PartRegion;
  loose?: { base: PixelGrid; part: Part };
}

/** `changed`: squares that differ from what was asked, because mosaic could not show them. */
export type SelectionResult = { grid: PixelGrid; selection: Selection; changed?: number };

/** `base` and `part` of a loose selection stay as they were chosen; only the picture on the grid is settled. */
export const settled = (grid: PixelGrid, selection: Selection): SelectionResult => ({ ...settle(grid), selection });

const looseOf = (grid: PixelGrid, sel: Selection) =>
  sel.loose ?? { base: clearRegion(grid, sel.region), part: liftPart(grid, sel.region) };

export function moveSelection(grid: PixelGrid, sel: Selection, to: PartRegion, seeThrough = false): SelectionResult {
  if (sameSpot(sel.region.pos, to.pos)) return { grid, selection: sel };
  const loose = looseOf(grid, sel);
  return settled(placePart(loose.base, loose.part, to.pos, { seeThrough }), { region: to, loose });
}

export function flipSelection(grid: PixelGrid, sel: Selection, axis: 'x' | 'y', seeThrough = false): SelectionResult {
  const { base, part } = looseOf(grid, sel);
  const loose = { base, part: flipPart(part, axis) };
  return settled(placePart(base, loose.part, sel.region.pos, { seeThrough }), { region: sel.region, loose });
}

/** Empty the part; one that was loose uncovers what was under it. */
export function deleteSelection(grid: PixelGrid, sel: Selection): SelectionResult {
  return settled(sel.loose?.base ?? clearRegion(grid, sel.region), { region: sel.region });
}

export function pasteOnto(grid: PixelGrid, part: Part, at: PartRegion, seeThrough = false): SelectionResult {
  return settled(placePart(grid, part, at.pos, { seeThrough }), { region: at, loose: { base: grid, part: partFor(part, grid) } });
}

export const copySelection = (grid: PixelGrid, sel: Selection): Part => sel.loose?.part ?? liftPart(grid, sel.region);
