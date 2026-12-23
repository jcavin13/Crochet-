/**
 * Flat / Round switch of the pixel editor (pure: no React, no DOM).
 *
 * The flat picture and the round picture made from it are remembered as a pair, so going to Round
 * and back brings the flat picture back exactly (and the reverse). The rules, in the order they
 * are tried when the user switches:
 *
 * 1. The picture on screen is one half of the pair, cell for cell: the other half comes back as it
 *    was. The name and the yarn colours (names and shades) belong to the design, so they come along.
 * 2. It was changed since: a new picture in the other shape is made from the changed one. A picture
 *    of the user's own that this replaces is kept as `earlier`, and the editor offers it back.
 *
 * The pair is matched by its cells, not by a "changed" flag, so it keeps working after undo and redo.
 */
import { cellEqual, gridTechnique, resizeRoundGrid, type GridShape, type PixelGrid, type PixelTechnique, type RectGrid, type RoundGrid } from '@/core/pixel';
import type { ParamSet } from '@/core/params';
import { resolveParams, switchTechniqueWithNotice, type PixelEditorState } from './state';

export interface ShapePair {
  rect: RectGrid;
  round: RoundGrid;
  /** The half that the app made from the other and the user has not touched. */
  made?: GridShape;
  /** Yarn & hook the round half was planned for (its rounds are planned again for another yarn). */
  paramsId: string;
}

export type EarlierPictures = { rect?: RectGrid; round?: RoundGrid };

/** Same technique and the same picture, whatever the name, shades, seam or yarn options. */
export function samePicture(a: PixelGrid, b: PixelGrid): boolean {
  if (a === b) return true;
  if (gridTechnique(a) !== gridTechnique(b) || a.cells.length !== b.cells.length) return false;
  return a.cells.every((row, r) => row.length === b.cells[r].length && row.every((c, i) => cellEqual(c, b.cells[r][i])));
}

const otherShape = (shape: GridShape): GridShape => (shape === 'rect' ? 'round' : 'rect');

function convertedTechnique(current: PixelGrid, before: PixelGrid | undefined): PixelTechnique {
  if (current.shape === 'rect') {
    return current.mode === 'color' ? 'round-tapestry' : current.mode === 'filet' ? 'round-filet' : 'round-relief';
  }
  if (current.mode === 'color') return before && gridTechnique(before) === 'rect-c2c' ? 'rect-c2c' : 'rect-tapestry';
  return current.mode === 'filet' ? 'rect-filet' : 'rect-relief';
}

/** Give a remembered picture the current name and yarn colours (when it can use that palette). */
function withDesignOf<T extends PixelGrid>(kept: T, current: PixelGrid): T {
  const keys = new Set(current.palette.map((p) => p.key));
  const fits =
    kept.cells.every((row) => row.every((c) => c.kind !== 'color' || keys.has(c.key))) &&
    (kept.shape === 'rect' || !kept.ringColors || kept.ringColors.every((k) => keys.has(k)));
  const next = { ...kept, palette: fits ? current.palette.map((p) => ({ ...p })) : kept.palette };
  if (current.title) next.title = current.title;
  else delete next.title;
  return next;
}

function planFor(grid: RoundGrid, plannedFor: string, paramsId: string): RoundGrid {
  if (plannedFor === paramsId) return grid;
  const next = resizeRoundGrid(grid, grid.rings, resolveParams(paramsId));
  // same counts: keep every cell where it is
  next.cells = next.cells.map((row, r) => (row.length === grid.cells[r].length ? grid.cells[r].map((c) => ({ ...c })) : row));
  return next;
}

type SwitchPatch = { grid: PixelGrid; shapePair: ShapePair; earlierPictures?: EarlierPictures };

function makePair(a: PixelGrid, b: PixelGrid, made: GridShape | undefined, paramsId: string): ShapePair {
  const [rect, round] = a.shape === 'rect' ? [a, b as RoundGrid] : [b as RectGrid, a];
  return { rect, round, made, paramsId };
}

/** Switch the picture to the other shape. `restored` says the earlier picture came back exactly. */
export function switchShape(
  state: PixelEditorState,
  shape: GridShape,
  params: ParamSet,
): SwitchPatch & { restored: boolean; note?: string } {
  const { grid: current, shapePair: pair, earlierPictures } = state;
  const from = otherShape(shape);

  if (pair && samePicture(current, pair[from])) {
    const kept = shape === 'round' ? planFor(pair.round, pair.paramsId, state.paramsId) : pair.rect;
    const grid = withDesignOf(kept, current);
    return { grid, shapePair: makePair(current, grid, pair.made, state.paramsId), earlierPictures, restored: true };
  }

  const before = pair?.[shape];
  const { grid, note } = switchTechniqueWithNotice(current, convertedTechnique(current, before), params);
  const ownBefore = before && pair.made !== shape && !samePicture(before, grid) ? before : undefined;
  return {
    grid,
    shapePair: makePair(current, grid, shape, state.paramsId),
    earlierPictures: ownBefore ? { ...earlierPictures, [shape]: ownBefore } : earlierPictures,
    restored: false,
    note,
  };
}

/** The earlier picture of the shape on screen, when switching made a new one in its place. */
export function earlierPicture(state: PixelEditorState): PixelGrid | undefined {
  const kept = state.earlierPictures?.[state.grid.shape];
  return kept && !samePicture(kept, state.grid) ? kept : undefined;
}

export function dropEarlierPicture(state: PixelEditorState): EarlierPictures {
  const next = { ...state.earlierPictures };
  delete next[state.grid.shape];
  return next;
}

/** Bring the earlier picture back; the picture of the other shape stays as it is. */
export function restoreEarlierPicture(state: PixelEditorState): SwitchPatch | null {
  const kept = earlierPicture(state);
  if (!kept || !state.shapePair) return null;
  const grid = kept.shape === 'round' ? planFor(kept, state.shapePair.paramsId, state.paramsId) : kept;
  const other = state.shapePair[otherShape(grid.shape)];
  return { grid, shapePair: makePair(grid, other, undefined, state.paramsId), earlierPictures: dropEarlierPicture(state) };
}

/** Keep the remembered pictures of a stored state only when they are usable (old records have none). */
export function cleanShapeMemory(state: PixelEditorState): Pick<PixelEditorState, 'shapePair' | 'earlierPictures'> {
  const ok = (g: unknown, shape: GridShape) => {
    const x = g as PixelGrid | undefined;
    return !!x && x.shape === shape && Array.isArray(x.cells) && Array.isArray(x.palette) && (x.shape === 'rect' || Array.isArray(x.plan));
  };
  const pair = state.shapePair;
  if (!pair || !ok(pair.rect, 'rect') || !ok(pair.round, 'round') || typeof pair.paramsId !== 'string') return {};
  const e = state.earlierPictures;
  const earlier: EarlierPictures = {
    ...(ok(e?.rect, 'rect') ? { rect: e!.rect } : {}),
    ...(ok(e?.round, 'round') ? { round: e!.round } : {}),
  };
  return { shapePair: pair, ...(Object.keys(earlier).length ? { earlierPictures: earlier } : {}) };
}
