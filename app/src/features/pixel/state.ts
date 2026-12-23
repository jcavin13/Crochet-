/**
 * Pure state management, painting, stroke interpolation, symmetry, flood-fill, palette editing,
 * technique conversion, saved-state persistence, and undo/redo history for the Pixel Grid Editor
 * (`app/src/features/pixel/`).
 *
 * Pure TypeScript (no React, no DOM) so every editing operation is directly unit-testable.
 */
import { paramSetById, paramsFile, type ParamSet } from '@/core/params';
import {
  PIXEL_EXAMPLES,
  cellEqual,
  cloneGrid,
  createRectGrid,
  createRoundGrid,
  defaultCell,
  generatePixelDesign,
  gridTechnique,
  minSolidStartSectors,
  mosaicGround,
  mosaicHeight,
  nearestMosaic,
  normalizeSeamSpoke,
  resizeRectGrid,
  resizeRoundGrid,
  sameAngleSector,
  twoColours,
  validSymmetryFolds,
  type BaseStitch,
  type CellValue,
  type LeanRemedy,
  type PaletteColor,
  type PixelGrid,
  type PixelStitchKind,
  type PixelTechnique,
  type RectGrid,
  type RoundGrid,
  type YarnHandling,
} from '@/core/pixel';
import type { PatternRecord, SavedDesign } from '@/store/types';
import { cleanShapeMemory, type EarlierPictures, type ShapePair } from './shapeSwitch';

export type PaintTool = 'paint' | 'erase' | 'fill' | 'select' | 'stamp' | 'pan';
const TOOLS: readonly unknown[] = ['paint', 'erase', 'fill', 'select', 'stamp', 'pan'] satisfies PaintTool[];
export type RectSymmetry = 'none' | 'mirror-x' | 'mirror-y' | 'mirror-xy';
export type RoundSymmetry = 'none' | 'mirror' | 'rot' | 'rot-mirror';
export type GridSourceKind = 'example' | 'seed' | 'custom';

export interface PixelEditorState {
  version: 2;
  grid: PixelGrid;
  paramsId: string;
  terms: 'US' | 'UK';
  tool: PaintTool;
  activeColorKey: string;
  activeStitch: PixelStitchKind;
  rectSymmetry: RectSymmetry;
  roundSymmetry: RoundSymmetry;
  roundSymOrder: number;
  trueAspect: boolean;
  seed: number;
  /** Tracks whether the current picture is an unmodified example, a seeded variation, or custom/edited (W1/W5). */
  sourceKind: GridSourceKind;
  /** The flat picture and its round partner, so the Flat / Round switch can bring either back (shapeSwitch.ts). */
  shapePair?: ShapePair;
  /** Pictures of the user's own that a switch replaced, offered back in the editor. */
  earlierPictures?: EarlierPictures;
}

export interface HistoryStack<T> {
  past: T[];
  present: T;
  future: T[];
  /** Active grouping window for rapid continuous edits (typing a name, colour picker, sliders — W4). */
  lastGroup?: { key: string; at: number };
}

const MAX_HISTORY = 60;
/** Time window (ms) within which rapid edits with the same group key coalesce into one undo step (W4). */
export const UNDO_GROUP_WINDOW_MS = 1500;
const EXTRA_PALETTE_DEFAULTS: readonly { name: string; hex: string }[] = [
  { name: 'Terracotta', hex: '#c85a3a' },
  { name: 'Sage', hex: '#7a9a7e' },
  { name: 'Slate', hex: '#4a607a' },
  { name: 'Mustard', hex: '#d4a23c' },
  { name: 'Plum', hex: '#7c4a6b' },
  { name: 'Teal', hex: '#347d7a' },
  { name: 'Coral', hex: '#df7861' },
  { name: 'Pine', hex: '#2f5a47' },
  { name: 'Indigo', hex: '#334572' },
  { name: 'Clay', hex: '#a66b4f' },
  { name: 'Sand', hex: '#d9c5a0' },
  { name: 'Charcoal', hex: '#373a40' },
];
const PALETTE_KEYS = ['A', 'B', 'C', 'D', 'E', 'F', 'G', 'H', 'I', 'J', 'K', 'L'] as const;

export function createHistory<T>(initial: T): HistoryStack<T> {
  return { past: [], present: initial, future: [] };
}

export function pushHistory<T>(h: HistoryStack<T>, next: T): HistoryStack<T> {
  return {
    past: [...h.past.slice(-(MAX_HISTORY - 1)), h.present],
    present: next,
    future: [],
    lastGroup: undefined,
  };
}

/**
 * Push an edit onto the undo stack, coalescing consecutive rapid changes sharing `groupKey`
 * (e.g. typing a colour name, dragging a colour picker, or sliding a size control) into one step (W4).
 */
export function pushGroupedHistory<T>(
  h: HistoryStack<T>,
  next: T,
  groupKey: string,
  now = Date.now(),
): HistoryStack<T> {
  if (h.lastGroup && h.lastGroup.key === groupKey && now - h.lastGroup.at <= UNDO_GROUP_WINDOW_MS) {
    return {
      past: h.past,
      present: next,
      future: [],
      lastGroup: { key: groupKey, at: now },
    };
  }
  return {
    past: [...h.past.slice(-(MAX_HISTORY - 1)), h.present],
    present: next,
    future: [],
    lastGroup: { key: groupKey, at: now },
  };
}

export function undoHistory<T>(h: HistoryStack<T>): HistoryStack<T> {
  if (!h.past.length) return h;
  const previous = h.past[h.past.length - 1];
  return {
    past: h.past.slice(0, -1),
    present: previous,
    future: [h.present, ...h.future.slice(0, MAX_HISTORY - 1)],
    lastGroup: undefined,
  };
}

export function redoHistory<T>(h: HistoryStack<T>): HistoryStack<T> {
  if (!h.future.length) return h;
  const next = h.future[0];
  return {
    past: [...h.past, h.present],
    present: next,
    future: h.future.slice(1),
    lastGroup: undefined,
  };
}

export function resolveParams(paramsId: string): ParamSet {
  return paramSetById(paramsId) ?? paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
}

/** Return rotational symmetry folds (>= 2) that divide EVERY ring of `grid` evenly (E2). */
export function availableRoundFolds(grid: RoundGrid): number[] {
  return validSymmetryFolds(grid.plan).filter((f) => f >= 2);
}

/** Clamp a requested rotational fold to an exact divisor of every ring in `grid`. */
export function clampRoundSymOrder(grid: RoundGrid, requested: number): number {
  const folds = availableRoundFolds(grid);
  if (!folds.length) return 1;
  if (folds.includes(requested)) return requested;
  let best = folds[0];
  let bestDiff = Math.abs(best - requested);
  for (const f of folds) {
    const d = Math.abs(f - requested);
    if (d < bestDiff || (d === bestDiff && f > best)) {
      best = f;
      bestDiff = d;
    }
  }
  return best;
}

/** Default initial editor state: symmetry starts Off so first strokes behave as expected (E2). */
export function initialPixelState(): PixelEditorState {
  const firstSpec = PIXEL_EXAMPLES[0];
  const firstGrid = firstSpec.build();
  return {
    version: 2,
    grid: firstGrid,
    paramsId: firstSpec.paramsId,
    terms: 'US',
    tool: 'paint',
    activeColorKey: firstGrid.palette[1]?.key ?? firstGrid.palette[0]?.key ?? 'B',
    activeStitch: 'fp',
    rectSymmetry: 'none',
    roundSymmetry: 'none',
    roundSymOrder: 6,
    trueAspect: true,
    seed: 1,
    sourceKind: 'example',
  };
}

export function migratePixelState(raw: unknown): PixelEditorState {
  const fallback = initialPixelState();
  if (!raw || typeof raw !== 'object') return fallback;
  const s = raw as Partial<PixelEditorState>;
  if (!s.grid || (s.grid.shape !== 'rect' && s.grid.shape !== 'round') || !Array.isArray(s.grid.cells)) {
    return fallback;
  }
  const sourceKind: GridSourceKind =
    s.sourceKind === 'example' || s.sourceKind === 'seed' || s.sourceKind === 'custom'
      ? s.sourceKind
      : 'custom';
  const merged: PixelEditorState = {
    ...fallback,
    ...s,
    terms: s.terms === 'UK' ? 'UK' : 'US',
    tool: TOOLS.includes(s.tool) ? s.tool! : 'paint',
    sourceKind,
    version: 2,
  };
  // a mosaic picture that cannot be crocheted (a damaged record) opens as the nearest one that can
  if (merged.grid.shape === 'rect' && merged.grid.mosaic) merged.grid = nearestMosaic(merged.grid).grid;
  const memory = cleanShapeMemory(merged);
  delete merged.shapePair;
  delete merged.earlierPictures;
  Object.assign(merged, memory);
  if (merged.grid.shape === 'round') {
    const folds = availableRoundFolds(merged.grid);
    if (!folds.length && (merged.roundSymmetry === 'rot' || merged.roundSymmetry === 'rot-mirror')) {
      merged.roundSymmetry = 'none';
    } else if (folds.length) {
      merged.roundSymOrder = clampRoundSymOrder(merged.grid, merged.roundSymOrder);
    }
  }
  return merged;
}

/** Build the `SavedDesign` metadata attached to a saved pattern record (E5). */
export function pixelSavedDesign(state: PixelEditorState): SavedDesign {
  const tech = gridTechnique(state.grid);
  // the saved design is the picture on screen; its partner in the other shape stays in the editor
  const { shapePair: _pair, earlierPictures: _earlier, ...design } = state;
  return {
    generator: 'pixel',
    input: {
      technique: tech,
      paramsId: state.paramsId,
      terms: state.terms,
      title: state.grid.title ?? '',
    },
    madeAt: Date.now(),
    settings: {
      designer: 'pixel',
      state: structuredClone(design),
    },
  };
}

/** Restore a `PixelEditorState` from a saved library record if it holds pixel settings (E5). */
export function restoreSavedPixelState(record: PatternRecord | undefined): PixelEditorState | null {
  if (!record?.design?.settings || record.design.settings.designer !== 'pixel') return null;
  const raw = record.design.settings.state;
  if (!raw || typeof raw !== 'object') return null;
  return migratePixelState(structuredClone(raw));
}

/** Active brush cell value given the grid's mode and current editor tool. */
export function brushValue(state: PixelEditorState): CellValue {
  const { grid, tool } = state;
  if (tool === 'erase') return defaultCell(grid.mode, grid.palette);
  if (grid.mode === 'color') {
    const key = grid.palette.some((p) => p.key === state.activeColorKey)
      ? state.activeColorKey
      : (grid.palette[1]?.key ?? grid.palette[0]?.key ?? 'A');
    return { kind: 'color', key };
  }
  if (grid.mode === 'filet') return { kind: 'filet', filled: true };
  return { kind: 'stitch', stitch: state.activeStitch };
}

/** Compute all symmetric coordinates on a rectangular grid for `(row, col)`. */
export function rectSymmetryCoords(
  row: number,
  col: number,
  height: number,
  width: number,
  sym: RectSymmetry,
): [number, number][] {
  const out: [number, number][] = [[row, col]];
  const mx = width - 1 - col;
  const my = height - 1 - row;
  if (sym === 'mirror-x' || sym === 'mirror-xy') out.push([row, mx]);
  if (sym === 'mirror-y' || sym === 'mirror-xy') out.push([my, col]);
  if (sym === 'mirror-xy') out.push([my, mx]);
  const seen = new Set<string>();
  return out.filter(([r, c]) => {
    if (r < 0 || r >= height || c < 0 || c >= width) return false;
    const k = `${r},${c}`;
    if (seen.has(k)) return false;
    seen.add(k);
    return true;
  });
}

/**
 * Compute all symmetric sector indices on a ring of `sectors` cells for `sectorIdx`.
 * Strictly requires `sectors % order === 0` for rotational folds so symmetry never places
 * unevenly spaced cells on non-dividing rings (E2).
 */
export function roundSymmetrySectors(
  sectorIdx: number,
  sectors: number,
  sym: RoundSymmetry,
  order: number,
): number[] {
  if (sectors <= 0) return [];
  const norm = (x: number) => ((x % sectors) + sectors) % sectors;
  const s0 = norm(sectorIdx);
  const out = new Set<number>([s0]);

  if (sym === 'mirror') {
    out.add(norm(sectors - 1 - s0));
    return Array.from(out);
  }

  if (sym === 'rot' || sym === 'rot-mirror') {
    const n = Math.floor(order);
    if (n >= 2 && sectors % n === 0) {
      const step = sectors / n;
      for (let k = 0; k < n; k++) {
        const rot = norm(s0 + k * step);
        out.add(rot);
        if (sym === 'rot-mirror') {
          const mir = norm(k * step - s0 - 1);
          out.add(mir);
        }
      }
    } else if (sym === 'rot-mirror') {
      // Fallback to simple mirror if a ring does not divide evenly
      out.add(norm(sectors - 1 - s0));
    }
  }

  return Array.from(out);
}

/** Bresenham grid-line interpolation so fast pointer drags never skip rectangular cells (E3). */
export function interpolateRectLine(
  r0: number,
  c0: number,
  r1: number,
  c1: number,
): [number, number][] {
  const pts: [number, number][] = [];
  let x0 = c0;
  let y0 = r0;
  const x1 = c1;
  const y1 = r1;
  const dx = Math.abs(x1 - x0);
  const dy = Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx - dy;

  for (let guard = 0; guard < 10_000; guard++) {
    pts.push([y0, x0]);
    if (x0 === x1 && y0 === y1) break;
    const e2 = 2 * err;
    if (e2 > -dy) {
      err -= dy;
      x0 += sx;
    }
    if (e2 < dx) {
      err += dx;
      y0 += sy;
    }
  }
  return pts;
}

/** Polar-grid stroke interpolation along shortest angular arc & radial delta (E3). */
export function interpolateRoundLine(
  grid: RoundGrid,
  r0: number,
  s0: number,
  r1: number,
  s1: number,
): [number, number][] {
  if (r0 < 0 || r0 >= grid.rings || r1 < 0 || r1 >= grid.rings) return [];
  const S0 = grid.plan[r0].sectors;
  const S1 = grid.plan[r1].sectors;
  const a0 = ((s0 + 0.5) / S0) * 2 * Math.PI;
  const a1 = ((s1 + 0.5) / S1) * 2 * Math.PI;
  let da = a1 - a0;
  while (da > Math.PI) da -= 2 * Math.PI;
  while (da < -Math.PI) da += 2 * Math.PI;

  const maxS = Math.max(S0, S1);
  const arcSteps = Math.ceil((Math.abs(da) / (2 * Math.PI)) * maxS * 2);
  const radSteps = Math.abs(r1 - r0) * 2;
  const steps = Math.max(1, arcSteps, radSteps);

  const out: [number, number][] = [];
  const seen = new Set<string>();
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const r = Math.max(0, Math.min(grid.rings - 1, Math.round(r0 + (r1 - r0) * t)));
    let a = a0 + da * t;
    a = ((a % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const Sr = grid.plan[r].sectors;
    const s = Math.min(Sr - 1, Math.floor((a / (2 * Math.PI)) * Sr));
    const key = `${r},${s}`;
    if (!seen.has(key)) {
      seen.add(key);
      out.push([r, s]);
    }
  }
  return out;
}

/** Paint a single rectangular cell (plus symmetry copies). Returns a new grid only if changed. */
export function paintRectCell(
  grid: RectGrid,
  row: number,
  col: number,
  value: CellValue,
  sym: RectSymmetry,
): RectGrid {
  return paintRectStroke(grid, [[row, col]], value, sym);
}

/** Paint a batch of rectangular cells (from an interpolated drag stroke) in one clone. */
export function paintRectStroke(
  grid: RectGrid,
  cells: readonly [number, number][],
  value: CellValue,
  sym: RectSymmetry,
): RectGrid {
  let next: RectGrid | null = null;
  for (const [row, col] of cells) {
    const coords = rectSymmetryCoords(row, col, grid.height, grid.width, sym);
    for (const [r, c] of coords) {
      const cur = (next ?? grid).cells[r][c];
      if (!cellEqual(cur, value)) {
        if (!next) next = cloneGrid(grid);
        next.cells[r][c] = { ...value };
      }
    }
  }
  return next ?? grid;
}

/** Paint a single round cell (plus symmetry copies). Returns a new grid only if changed. */
export function paintRoundCell(
  grid: RoundGrid,
  ringIdx: number,
  sectorIdx: number,
  value: CellValue,
  sym: RoundSymmetry,
  order: number,
): RoundGrid {
  return paintRoundStroke(grid, [[ringIdx, sectorIdx]], value, sym, order);
}

/** Paint a batch of round cells (from an interpolated drag stroke) in one clone. */
export function paintRoundStroke(
  grid: RoundGrid,
  cells: readonly [number, number][],
  value: CellValue,
  sym: RoundSymmetry,
  order: number,
): RoundGrid {
  let next: RoundGrid | null = null;
  for (const [ringIdx, sectorIdx] of cells) {
    if (ringIdx < 0 || ringIdx >= grid.rings) continue;
    const S = grid.cells[ringIdx].length;
    const targets = roundSymmetrySectors(sectorIdx, S, sym, order);
    for (const s of targets) {
      const cur = (next ?? grid).cells[ringIdx][s];
      if (!cellEqual(cur, value)) {
        if (!next) next = cloneGrid(grid);
        next.cells[ringIdx][s] = { ...value };
      }
    }
  }
  return next ?? grid;
}

/** 4-connected flood fill on a rectangular grid (respecting symmetry seeds). */
export function floodFillRect(
  grid: RectGrid,
  row: number,
  col: number,
  value: CellValue,
  sym: RectSymmetry,
): RectGrid {
  if (row < 0 || row >= grid.height || col < 0 || col >= grid.width) return grid;
  const target = grid.cells[row][col];
  if (cellEqual(target, value)) return grid;
  const next = cloneGrid(grid);
  const seeds = rectSymmetryCoords(row, col, grid.height, grid.width, sym);
  const visited = Array.from({ length: grid.height }, () => new Uint8Array(grid.width));
  const stack: [number, number][] = [];
  for (const [sr, sc] of seeds) {
    if (cellEqual(next.cells[sr][sc], target)) {
      stack.push([sr, sc]);
      visited[sr][sc] = 1;
    }
  }
  const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  while (stack.length) {
    const [r, c] = stack.pop()!;
    next.cells[r][c] = { ...value };
    for (const [dr, dc] of dirs) {
      const nr = r + dr;
      const nc = c + dc;
      if (nr < 0 || nr >= grid.height || nc < 0 || nc >= grid.width || visited[nr][nc]) continue;
      if (cellEqual(next.cells[nr][nc], target)) {
        visited[nr][nc] = 1;
        stack.push([nr, nc]);
      }
    }
  }
  return next;
}

/** Connected flood fill on a round grid (wrapping around rings and stepping across adjacent rings). */
export function floodFillRound(
  grid: RoundGrid,
  ringIdx: number,
  sectorIdx: number,
  value: CellValue,
  sym: RoundSymmetry,
  order: number,
): RoundGrid {
  if (ringIdx < 0 || ringIdx >= grid.rings) return grid;
  const S0 = grid.cells[ringIdx].length;
  if (sectorIdx < 0 || sectorIdx >= S0) return grid;
  const target = grid.cells[ringIdx][sectorIdx];
  if (cellEqual(target, value)) return grid;

  const next = cloneGrid(grid);
  const visited = next.cells.map((row) => new Uint8Array(row.length));
  const stack: [number, number][] = [];
  for (const s of roundSymmetrySectors(sectorIdx, S0, sym, order)) {
    if (cellEqual(next.cells[ringIdx][s], target)) {
      stack.push([ringIdx, s]);
      visited[ringIdx][s] = 1;
    }
  }
  while (stack.length) {
    const [r, s] = stack.pop()!;
    const S = next.cells[r].length;
    next.cells[r][s] = { ...value };
    for (const ds of [-1, 1]) {
      const ns = (s + ds + S) % S;
      if (!visited[r][ns] && cellEqual(next.cells[r][ns], target)) {
        visited[r][ns] = 1;
        stack.push([r, ns]);
      }
    }
    for (const dr of [-1, 1]) {
      const nr = r + dr;
      if (nr < 0 || nr >= next.rings) continue;
      const nS = next.cells[nr].length;
      const ns = Math.floor(((s + 0.5) / S) * nS) % nS;
      if (!visited[nr][ns] && cellEqual(next.cells[nr][ns], target)) {
        visited[nr][ns] = 1;
        stack.push([nr, ns]);
      }
    }
  }
  return next;
}

/* ------------------------------------------------------------------ E6: Palette editing */

/** Rename or recolour an existing palette entry without clearing the grid. */
export function updatePaletteColor<T extends PixelGrid>(
  grid: T,
  key: string,
  patch: { name?: string; hex?: string },
): T {
  const idx = grid.palette.findIndex((c) => c.key === key);
  if (idx < 0) return grid;
  const cur = grid.palette[idx];
  const nextName = patch.name !== undefined ? patch.name : cur.name;
  const nextHex = patch.hex !== undefined && /^#[0-9a-fA-F]{6}$/.test(patch.hex) ? patch.hex : cur.hex;
  if (nextName === cur.name && nextHex === cur.hex) return grid;
  const next = cloneGrid(grid);
  next.palette[idx] = { ...cur, name: nextName, hex: nextHex };
  return next;
}

/** Add a new yarn colour to the palette (up to 12 colours). Returns the updated grid and new key. */
export function addPaletteColor<T extends PixelGrid>(
  grid: T,
  color?: { name?: string; hex?: string },
): { grid: T; key: string | null } {
  if (grid.palette.length >= PALETTE_KEYS.length) return { grid, key: null };
  const usedKeys = new Set(grid.palette.map((c) => c.key));
  const nextKey = PALETTE_KEYS.find((k) => !usedKeys.has(k));
  if (!nextKey) return { grid, key: null };

  const usedHex = new Set(grid.palette.map((c) => c.hex.toLowerCase()));
  const preset =
    EXTRA_PALETTE_DEFAULTS.find((d) => !usedHex.has(d.hex.toLowerCase())) ??
    EXTRA_PALETTE_DEFAULTS[grid.palette.length % EXTRA_PALETTE_DEFAULTS.length];

  const entry: PaletteColor = {
    key: nextKey,
    name: color?.name?.trim() || preset.name,
    hex: color?.hex && /^#[0-9a-fA-F]{6}$/.test(color.hex) ? color.hex : preset.hex,
  };
  const next = cloneGrid(grid);
  next.palette.push(entry);
  return { grid: next, key: nextKey };
}

/** Remove a non-background colour (keeping >= 2 colours); any cells using it fall back to background. */
export function removePaletteColor<T extends PixelGrid>(grid: T, key: string): T {
  if (grid.palette.length <= 2) return grid;
  const bgKey = grid.palette[0].key;
  if (key === bgKey) return grid;
  if (!grid.palette.some((c) => c.key === key)) return grid;
  const next = cloneGrid(grid);
  next.palette = next.palette.filter((c) => c.key !== key);
  for (let r = 0; r < next.cells.length; r++) {
    for (let c = 0; c < next.cells[r].length; c++) {
      const cell = next.cells[r][c];
      if (cell.kind === 'color' && cell.key === key) {
        next.cells[r][c] = { kind: 'color', key: bgKey };
      }
    }
  }
  return next;
}

/* ------------------------------------------------------------------ E4: Technique conversion */

export function translateCellValue(
  srcCell: CellValue,
  srcPalette: readonly PaletteColor[],
  dstGrid: PixelGrid,
  dstRingIdx: number,
): CellValue {
  const srcBg = srcPalette[0]?.key ?? 'A';
  const dstBg = dstGrid.palette[0]?.key ?? 'A';
  const dstFg = dstGrid.palette[1]?.key ?? dstBg;
  const dstReliefFg: PixelStitchKind =
    dstGrid.shape === 'rect' && dstGrid.reliefRowsPerCell === 2 ? 'bobble' : 'fp';

  const isForeground =
    srcCell.kind === 'color'
      ? srcCell.key !== srcBg
      : srcCell.kind === 'filet'
        ? srcCell.filled
        : srcCell.stitch !== 'plain';

  if (dstGrid.mode === 'color') {
    if (srcCell.kind === 'color') {
      const exists = dstGrid.palette.some((p) => p.key === srcCell.key);
      return { kind: 'color', key: exists ? srcCell.key : isForeground ? dstFg : dstBg };
    }
    return { kind: 'color', key: isForeground ? dstFg : dstBg };
  }

  if (dstGrid.mode === 'filet') {
    return { kind: 'filet', filled: isForeground };
  }

  // Relief stitch mode (avoid Ring-1 post/loop fallback per A7)
  if (srcCell.kind === 'stitch') {
    const st = srcCell.stitch;
    if (dstGrid.shape === 'round' && dstRingIdx === 0 && (st === 'fp' || st === 'bp' || st === 'flo' || st === 'blo')) {
      return { kind: 'stitch', stitch: 'plain' };
    }
    return { kind: 'stitch', stitch: st };
  }
  if (!isForeground) return { kind: 'stitch', stitch: 'plain' };
  if (dstGrid.shape === 'round' && dstRingIdx === 0) return { kind: 'stitch', stitch: 'plain' };
  return { kind: 'stitch', stitch: dstReliefFg };
}

function sampleSourceCell(src: PixelGrid, uNorm: number, vNorm: number): CellValue {
  if (src.shape === 'rect') {
    const c = Math.max(0, Math.min(src.width - 1, Math.floor(uNorm * src.width)));
    const r = Math.max(0, Math.min(src.height - 1, Math.floor(vNorm * src.height)));
    return src.cells[r][c];
  }
  // Round source sampled at unit square (uNorm, vNorm) in [0, 1] x [0, 1] -> disk [-1, 1]^2
  const dx = uNorm * 2 - 1;
  const dy = vNorm * 2 - 1;
  const rad = Math.hypot(dx, dy);
  if (rad > 1) return defaultCell(src.mode, src.palette);
  const ringIdx = Math.max(0, Math.min(src.rings - 1, Math.floor(rad * src.rings)));
  let ang = Math.atan2(dy, dx);
  if (ang < 0) ang += 2 * Math.PI;
  const S = src.plan[ringIdx].sectors;
  const sec = Math.min(S - 1, Math.floor((ang / (2 * Math.PI)) * S));
  return src.cells[ringIdx][sec];
}

/** Rename the grid title without altering any cells (W5). */
export function updateGridTitle<T extends PixelGrid>(grid: T, title: string): T {
  const cleaned = title.replace(/\r?\n/g, ' ').slice(0, 80);
  if ((grid.title ?? '') === cleaned) return grid;
  const next = cloneGrid(grid);
  next.title = cleaned.trim() ? cleaned : undefined;
  return next;
}

/**
 * Mark the design as the user's own once they edit or convert the picture. The title is kept: an
 * edited example, a generated design or a named design keeps its name until the user renames it or
 * starts a new design (`startNewDesign`, Surprise me, image import).
 */
export function markEdited<T extends PixelGrid>(
  grid: T,
  _sourceKind: GridSourceKind,
): { grid: T; sourceKind: GridSourceKind } {
  return { grid, sourceKind: 'custom' };
}

/** Start a new, empty design of the same technique and size: cells cleared and the old title dropped. */
export function startNewDesign(grid: PixelGrid): PixelGrid {
  const next = clearGrid(grid);
  delete next.title;
  return next;
}

/** Majority-vote over a small batch of sampled CellValues (preserves crisp edges during geometric resampling — Q4). */
function majorityCell(samples: CellValue[]): CellValue {
  const counts = new Map<string, { n: number; cell: CellValue }>();
  for (const s of samples) {
    const k = s.kind === 'color' ? `c:${s.key}` : s.kind === 'filet' ? (s.filled ? 'f:1' : 'f:0') : `s:${s.stitch}`;
    const cur = counts.get(k);
    if (cur) cur.n++;
    else counts.set(k, { n: 1, cell: s });
  }
  let best = samples[0];
  let bestN = -1;
  for (const v of counts.values()) {
    if (v.n > bestN) {
      bestN = v.n;
      best = v.cell;
    }
  }
  return best;
}

/**
 * Switch the grid to another technique while geometrically converting the existing painted picture
 * via 3×3 area supersampling and returning an honest notice whenever shape/size/mode changes
 * cannot be represented 1-to-1 (Q4 / E4).
 */
export function switchTechniqueWithNotice(
  current: PixelGrid,
  technique: PixelTechnique,
  params: ParamSet,
): { grid: PixelGrid; note?: string } {
  if (gridTechnique(current) === technique) return { grid: current };
  const palette = current.palette.map((c) => ({ ...c }));
  const notes: string[] = [];

  const roundToRectDim = current.shape === 'round' ? Math.max(12, Math.min(24, current.rings * 2)) : 16;
  const rectToRoundRings =
    current.shape === 'rect'
      ? Math.max(6, Math.min(12, Math.round(Math.min(current.width, current.height) / 2)))
      : 7;

  let dst: PixelGrid;
  switch (technique) {
    case 'rect-tapestry':
      dst = createRectGrid({
        width: current.shape === 'rect' ? current.width : roundToRectDim,
        height: current.shape === 'rect' ? current.height : roundToRectDim,
        mode: 'color',
        palette,
        baseStitch: 'sc',
        yarnHandling: current.yarnHandling === 'bobbins' ? 'bobbins' : (current.yarnHandling ?? 'carried'),
        title: current.title,
      });
      break;
    case 'rect-c2c': {
      const targetW = current.shape === 'rect' ? Math.min(24, current.width) : Math.min(24, roundToRectDim);
      const targetH = current.shape === 'rect' ? Math.min(24, current.height) : Math.min(24, roundToRectDim);
      if (current.shape === 'rect' && (targetW < current.width || targetH < current.height)) {
        notes.push(`Resized from ${current.width}×${current.height} to ${targetW}×${targetH} tiles to fit corner-to-corner.`);
      }
      dst = createRectGrid({
        width: targetW,
        height: targetH,
        mode: 'color',
        palette,
        baseStitch: 'dc',
        c2c: true,
        yarnHandling: 'bobbins',
        title: current.title,
      });
      break;
    }
    case 'rect-mosaic': {
      const w = current.shape === 'rect' ? Math.max(4, current.width) : roundToRectDim;
      const h = mosaicHeight(current.shape === 'rect' ? current.height : roundToRectDim);
      if (current.shape === 'rect' && h !== current.height) notes.push(`Made ${h} rows tall: mosaic starts and ends with the first yarn.`);
      dst = createRectGrid({ width: w, height: h, mode: 'color', palette, baseStitch: 'sc', mosaic: true, title: current.title });
      break;
    }
    case 'rect-filet': {
      const targetW = current.shape === 'rect' ? Math.min(28, current.width) : Math.min(24, roundToRectDim);
      const targetH = current.shape === 'rect' ? Math.min(42, current.height) : Math.min(24, roundToRectDim);
      if (current.shape === 'rect' && (targetW < current.width || targetH < current.height)) {
        notes.push(`Resized from ${current.width}×${current.height} to ${targetW}×${targetH} meshes to fit flat filet.`);
      }
      dst = createRectGrid({
        width: targetW,
        height: targetH,
        mode: 'filet',
        palette,
        filetMeshWidth: 3,
        title: current.title,
      });
      break;
    }
    case 'rect-relief':
      dst = createRectGrid({
        width: current.shape === 'rect' ? Math.min(42, current.width) : roundToRectDim,
        height: current.shape === 'rect' ? Math.min(42, current.height) : roundToRectDim,
        mode: 'stitch',
        palette,
        baseStitch: 'dc',
        reliefRowsPerCell: 1,
        title: current.title,
      });
      break;
    case 'round-tapestry':
      dst = createRoundGrid({
        rings: current.shape === 'round' ? current.rings : rectToRoundRings,
        mode: 'color',
        params,
        palette,
        baseStitch: 'sc',
        leanRemedy: 'turn',
        // Bobbins are impractical in joined rounds (R6)
        yarnHandling: current.yarnHandling === 'floated' ? 'floated' : 'carried',
        symmetryOrder: 6,
        title: current.title,
      });
      break;
    case 'round-filet':
      dst = createRoundGrid({
        rings: current.shape === 'round' ? current.rings : Math.max(6, Math.min(12, rectToRoundRings)),
        mode: 'filet',
        params,
        palette,
        baseStitch: 'dc',
        startSectors: 6,
        symmetryOrder: 6,
        finishingRound: true,
        title: current.title,
      });
      break;
    case 'round-relief':
      dst = createRoundGrid({
        rings: current.shape === 'round' ? current.rings : Math.max(5, Math.min(10, rectToRoundRings)),
        mode: 'stitch',
        params,
        palette,
        baseStitch: 'dc',
        startSectors: 12,
        symmetryOrder: 12,
        title: current.title,
      });
      break;
  }

  // Convert the picture geometrically with 3×3 area supersampling
  const SUB = [0.2, 0.5, 0.8];
  if (dst.shape === 'rect' && current.shape === 'rect') {
    for (let r = 0; r < dst.height; r++) {
      for (let c = 0; c < dst.width; c++) {
        if (dst.width === current.width && dst.height === current.height) {
          dst.cells[r][c] = translateCellValue(current.cells[r][c], current.palette, dst, r);
        } else {
          const samples: CellValue[] = [];
          for (const dy of SUB) {
            const vNorm = (r + dy) / dst.height;
            for (const dx of SUB) {
              const uNorm = (c + dx) / dst.width;
              samples.push(sampleSourceCell(current, uNorm, vNorm));
            }
          }
          dst.cells[r][c] = translateCellValue(majorityCell(samples), current.palette, dst, r);
        }
      }
    }
  } else if (dst.shape === 'rect' && current.shape === 'round') {
    // Round -> Rect: geometric disk-to-square mapping using true radial proportions + 3×3 supersampling
    const maxRmm = current.plan[current.plan.length - 1]?.radiusMm || 1;
    for (let r = 0; r < dst.height; r++) {
      for (let c = 0; c < dst.width; c++) {
        const samples: CellValue[] = [];
        for (const dy of SUB) {
          const ny = ((r + dy) / dst.height) * 2 - 1;
          for (const dx of SUB) {
            const nx = ((c + dx) / dst.width) * 2 - 1;
            const rad = Math.hypot(nx, ny);
            if (rad > 1) {
              samples.push(defaultCell(current.mode, current.palette));
            } else {
              const rMm = rad * maxRmm;
              let ri = current.plan.findIndex((p) => rMm >= p.innerRadiusMm && rMm <= p.radiusMm + 1e-4);
              if (ri < 0) ri = rMm <= 0 ? 0 : current.rings - 1;
              let ang = Math.atan2(ny, nx);
              if (ang < 0) ang += 2 * Math.PI;
              const S = current.plan[ri].sectors;
              const sec = Math.min(S - 1, Math.floor((ang / (2 * Math.PI)) * S));
              samples.push(current.cells[ri][sec]);
            }
          }
        }
        dst.cells[r][c] = translateCellValue(majorityCell(samples), current.palette, dst, r);
      }
    }
    notes.push('Mapped the round picture onto a flat square — corners outside the circle are filled with background.');
  } else if (dst.shape === 'round' && current.shape === 'round') {
    // Round -> Round: geometric radial & angular 3×3 supersampling
    const srcMaxR = current.plan[current.plan.length - 1]?.radiusMm || 1;
    const dstMaxR = dst.plan[dst.plan.length - 1]?.radiusMm || 1;
    for (let r = 0; r < dst.rings; r++) {
      const dp = dst.plan[r];
      const dstRow = dst.cells[r];
      for (let s = 0; s < dstRow.length; s++) {
        const samples: CellValue[] = [];
        for (const dr of SUB) {
          const rFrac = (dp.innerRadiusMm + dr * (dp.radiusMm - dp.innerRadiusMm)) / dstMaxR;
          const rSrcMm = rFrac * srcMaxR;
          let srcR = current.plan.findIndex((p) => rSrcMm >= p.innerRadiusMm && rSrcMm <= p.radiusMm + 1e-4);
          if (srcR < 0) srcR = rSrcMm <= 0 ? 0 : current.rings - 1;
          const srcRow = current.cells[srcR];
          for (const da of SUB) {
            const angFrac = (s + da) / dstRow.length;
            const srcS = Math.min(srcRow.length - 1, Math.floor(angFrac * srcRow.length));
            samples.push(srcRow[srcS]);
          }
        }
        dstRow[s] = translateCellValue(majorityCell(samples), current.palette, dst, r);
      }
    }
  } else if (dst.shape === 'round' && current.shape === 'rect') {
    // Rect -> Round: inscribed disk using exact physical ring radii + 3×3 supersampling per annular sector
    const dstMaxR = dst.plan[dst.plan.length - 1]?.radiusMm || 1;
    for (let r = 0; r < dst.rings; r++) {
      const dp = dst.plan[r];
      const dstRow = dst.cells[r];
      for (let s = 0; s < dstRow.length; s++) {
        const samples: CellValue[] = [];
        for (const dr of SUB) {
          const rNorm = (dp.innerRadiusMm + dr * (dp.radiusMm - dp.innerRadiusMm)) / dstMaxR;
          for (const da of SUB) {
            const ang = ((s + da) / dstRow.length) * 2 * Math.PI;
            const uNorm = Math.max(0, Math.min(0.9999, 0.5 + 0.5 * rNorm * Math.cos(ang)));
            const vNorm = Math.max(0, Math.min(0.9999, 0.5 + 0.5 * rNorm * Math.sin(ang)));
            samples.push(sampleSourceCell(current, uNorm, vNorm));
          }
        }
        dstRow[s] = translateCellValue(majorityCell(samples), current.palette, dst, r);
      }
    }
    notes.push('Fitted the flat picture into a round grid — outer corners were cropped and fine lines may soften.');
  }

  if (current.mode === 'color' && dst.mode !== 'color') {
    const used = new Set<string>();
    for (const row of current.cells) for (const c of row) if (c.kind === 'color') used.add(c.key);
    if (used.size > 2) {
      notes.push(`Collapsed ${used.size} yarn colours into foreground and background.`);
    }
  }

  if (dst.shape === 'rect' && dst.mosaic) {
    const used = new Set(dst.cells.flat().map((c) => (c.kind === 'color' ? c.key : '')));
    if (used.size > 2) notes.push('Mosaic uses two colours: every colour but the first became the second.');
    const fit = nearestMosaic({ ...dst, ...twoColours(dst.cells, dst.palette) });
    dst = fit.grid;
    if (fit.changed) {
      const edge = fit.edge ? `, ${fit.edge === fit.changed ? 'all' : fit.edge} of them at the edge` : '';
      notes.push(`Changed ${fit.changed} of ${dst.width * dst.height} squares so that it can be crocheted${edge}.`);
    }
  }

  return { grid: dst, ...(notes.length ? { note: notes.join(' ') } : {}) };
}

/**
 * Switch the grid to another technique while converting the existing painted picture (E4 / Q4).
 */
export function switchTechnique(
  current: PixelGrid,
  technique: PixelTechnique,
  params: ParamSet,
): PixelGrid {
  return switchTechniqueWithNotice(current, technique, params).grid;
}

/** Generate a fresh seeded "Surprise me" design while keeping the user's current grid size (E4). */
export function applySurprise(state: PixelEditorState, params: ParamSet): PixelEditorState {
  const nextSeed = state.seed + 1;
  const tech = gridTechnique(state.grid);
  const generated =
    state.grid.shape === 'rect'
      ? generatePixelDesign({
          seed: nextSeed,
          technique: tech,
          params,
          palette: state.grid.palette,
          width: state.grid.width,
          height: state.grid.height,
        })
      : generatePixelDesign({
          seed: nextSeed,
          technique: tech,
          params,
          palette: state.grid.palette,
          rings: state.grid.rings,
          startSectors: state.grid.plan[0]?.sectors,
          baseStitch: state.grid.baseStitch,
        });
  // Preserve explicit user options where compatible
  if (generated.shape === 'rect' && state.grid.shape === 'rect') {
    generated.baseStitch = state.grid.baseStitch;
    generated.yarnHandling = state.grid.yarnHandling;
    if (state.grid.fringe) generated.fringe = true;
    if (state.grid.filetMeshWidth) generated.filetMeshWidth = state.grid.filetMeshWidth;
    if (state.grid.reliefRowsPerCell) generated.reliefRowsPerCell = state.grid.reliefRowsPerCell;
  } else if (generated.shape === 'round' && state.grid.shape === 'round') {
    generated.leanRemedy = state.grid.leanRemedy;
    generated.yarnHandling = state.grid.yarnHandling;
    generated.finishingRound = state.grid.finishingRound;
    generated.hoopNote = state.grid.hoopNote;
  }
  return {
    ...state,
    seed: nextSeed,
    grid: generated,
    sourceKind: 'seed',
    roundSymOrder:
      generated.shape === 'round' ? clampRoundSymOrder(generated, state.roundSymOrder) : state.roundSymOrder,
  };
}

/** Update stitch/gauge options on a grid, replanning rings when needed on round grids. */
export function updateGridOptions(
  grid: PixelGrid,
  params: ParamSet,
  patch: {
    width?: number;
    height?: number;
    rings?: number;
    baseStitch?: BaseStitch;
    filetMeshWidth?: 2 | 3;
    reliefRowsPerCell?: 1 | 2;
    leanRemedy?: LeanRemedy;
    yarnHandling?: YarnHandling;
    seamSpoke?: number;
    finishingRound?: boolean;
    hoopNote?: boolean;
    startSectors?: number;
    ringStripes?: boolean;
    fringe?: boolean;
  },
): PixelGrid {
  if (grid.shape === 'rect') {
    let next = grid;
    if (patch.width !== undefined || patch.height !== undefined) {
      const height = patch.height ?? next.height;
      next = resizeRectGrid(next, patch.width ?? next.width, next.mosaic ? mosaicHeight(height) : height);
      if (next.mosaic) next = nearestMosaic(next).grid;
    } else {
      next = cloneGrid(next);
    }
    if (patch.baseStitch !== undefined) next.baseStitch = patch.baseStitch;
    if (patch.filetMeshWidth !== undefined) next.filetMeshWidth = patch.filetMeshWidth;
    if (patch.reliefRowsPerCell !== undefined) next.reliefRowsPerCell = patch.reliefRowsPerCell;
    if (patch.yarnHandling !== undefined) next.yarnHandling = patch.yarnHandling;
    if (patch.fringe !== undefined) next.fringe = patch.fringe || undefined;
    return next;
  }

  // Round grid
  const nextBase = patch.baseStitch ?? grid.baseStitch;
  const needsReplan =
    patch.rings !== undefined ||
    (patch.baseStitch !== undefined && patch.baseStitch !== grid.baseStitch) ||
    (patch.startSectors !== undefined && patch.startSectors !== grid.plan[0]?.sectors);

  let next: RoundGrid;
  if (needsReplan) {
    let startSectors = patch.startSectors ?? (patch.baseStitch ? undefined : grid.plan[0]?.sectors);
    if (grid.mode !== 'filet' && startSectors !== undefined) {
      const minS = minSolidStartSectors(nextBase, params);
      if (startSectors < minS) startSectors = minS;
    }
    const base = createRoundGrid({
      rings: patch.rings ?? grid.rings,
      mode: grid.mode,
      params,
      palette: grid.palette,
      baseStitch: nextBase,
      startSectors,
      leanRemedy: patch.leanRemedy ?? grid.leanRemedy,
      yarnHandling: patch.yarnHandling ?? grid.yarnHandling,
      seamSpoke: patch.seamSpoke ?? grid.seamSpoke,
      finishingRound: patch.finishingRound ?? grid.finishingRound,
      hoopNote: patch.hoopNote ?? grid.hoopNote,
      symmetryOrder: grid.symmetryOrder,
      ringColors: grid.ringColors,
      title: grid.title,
    });
    // Preserve painted cells by angular overlap
    for (let r = 0; r < Math.min(grid.rings, base.rings); r++) {
      const oldRow = grid.cells[r];
      const newRow = base.cells[r];
      for (let s = 0; s < newRow.length; s++) {
        newRow[s] = { ...oldRow[sameAngleSector(s, newRow.length, oldRow.length)] };
      }
    }
    next = base;
  } else {
    next = cloneGrid(grid);
  }
  if (patch.leanRemedy !== undefined) next.leanRemedy = patch.leanRemedy;
  if (patch.yarnHandling !== undefined) next.yarnHandling = patch.yarnHandling;
  if (patch.seamSpoke !== undefined) next.seamSpoke = normalizeSeamSpoke(next.plan, patch.seamSpoke);
  if (patch.finishingRound !== undefined) next.finishingRound = patch.finishingRound;
  if (patch.hoopNote !== undefined) next.hoopNote = patch.hoopNote;
  if (patch.ringStripes !== undefined) {
    next.ringColors = patch.ringStripes
      ? Array.from({ length: next.rings }, (_, r) => {
          const idx = Math.min(next.palette.length - 1, Math.floor((r / next.rings) * Math.min(4, next.palette.length)));
          return next.palette[idx]?.key ?? 'A';
        })
      : undefined;
  }
  return next;
}

/** Clear every cell back to the default background value. */
export function clearGrid(grid: PixelGrid): PixelGrid {
  const next = cloneGrid(grid);
  if (next.shape === 'rect' && next.mosaic) return { ...next, cells: mosaicGround(next.palette, next.width, next.height) };
  const def = defaultCell(next.mode, next.palette);
  for (let r = 0; r < next.cells.length; r++) {
    for (let c = 0; c < next.cells[r].length; c++) next.cells[r][c] = { ...def };
  }
  return next;
}

/** Re-plan a round grid's radii when the user changes parameter set (yarn/hook). */
export function replanForParams(grid: PixelGrid, params: ParamSet): PixelGrid {
  if (grid.shape === 'rect') return grid;
  return resizeRoundGrid(grid, grid.rings, params);
}
