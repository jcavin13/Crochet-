/**
 * Core data model for pixel crochet grids (rectangular and in-the-round).
 *
 * Pure TypeScript, no React, no DOM. All grid structures are plain JSON-serialisable objects.
 *
 * Cell values use a discriminated union (`color` | `filet` | `stitch`) so additional readings
 * (such as combined colour + relief) can be added as new union variants without breaking existing
 * grids. Overlay mosaic is a colour grid with `mosaic: true` (see mosaic.ts).
 */
import { PALETTES, paletteFrom, type PaletteColor } from '../blanket/colors';
import { c2cCell } from '../blanket/c2c';
import { stitchParam, type ParamSet } from '../params';

export type { PaletteColor };

/** Stitch kinds for the third column ("cross-section" / surface relief). */
export type PixelStitchKind =
  | 'plain'    // ground stitch (dc or sc)
  | 'fp'       // front post (fpdc on RS; flips to bpdc on WS when rightSideAware)
  | 'bp'       // back post (bpdc on RS; flips to fpdc on WS when rightSideAware)
  | 'blo'      // back loop only
  | 'flo'      // front loop only
  | 'bobble'   // 5-dc cluster
  | 'popcorn'  // 5-dc popcorn (pc)
  | 'puff'     // puff stitch
  | 'short'    // shorter contrast stitch (sc on dc ground)
  | 'tall';    // taller contrast stitch (tr on dc ground, dc on sc ground)

export const PIXEL_STITCH_KINDS: readonly PixelStitchKind[] = [
  'plain', 'fp', 'bp', 'blo', 'flo', 'bobble', 'popcorn', 'puff', 'short', 'tall',
] as const;

export type CellValue =
  | { kind: 'color'; key: string }
  | { kind: 'filet'; filled: boolean }
  | { kind: 'stitch'; stitch: PixelStitchKind };

export type CellMode = CellValue['kind'];
export type GridShape = 'rect' | 'round';
export type BaseStitch = 'sc' | 'hdc' | 'dc';
export type LeanRemedy = 'turn' | 'blo' | 'preshift' | 'none';
/** How unused yarn colours are managed in colourwork (affects ends, floats, and bulk checks). */
export type YarnHandling = 'carried' | 'bobbins' | 'floated';

/**
 * Assumed horizontal lean in stitches per unturned round for the `'preshift'` remedy.
 * Unverified assumption (no swatch measurement in repository); callers may override per grid.
 */
export const DEFAULT_LEAN_PER_ROUND_STITCHES = 0.35;

/**
 * Shared rectangular filet cell width as a multiple of nominal `dc` height (`h_dc = 1.90u`).
 * Both values are **unverified blocking assumptions** (not swatch-measured and not the unblocked
 * nominal midpoint): from `stitch_params.json` (`w_dc = 1.00u`, `w_ch = 0.70u`, `ch_nom = 0.85`),
 * unblocked 3-col meshes span `2.19u` open (`1.15h`) to `3.00u` filled (`1.58h`), and unblocked
 * 2-col meshes span `1.595u` open (`0.84h`) to `2.00u` filled (`1.05h`, midpoint `0.946h`).
 * Blocked filet stretches vertically so classic 3-col charts are conventionally assumed square
 * (`1.00 * h_dc`) and compact 2-col meshes narrower than square (`0.85 * h_dc`).
 */
export const FILET_3COL_PITCH_RATIO = 1.0;
export const FILET_2COL_PITCH_RATIO = 0.85;

export type PixelTechnique =
  | 'rect-tapestry'
  | 'rect-c2c'
  | 'rect-mosaic'
  | 'rect-filet'
  | 'rect-relief'
  | 'round-tapestry'
  | 'round-filet'
  | 'round-relief';

export const PIXEL_TECHNIQUES: readonly PixelTechnique[] = [
  'rect-tapestry', 'rect-c2c', 'rect-filet', 'rect-relief',
  'round-tapestry', 'round-filet', 'round-relief',
  'rect-mosaic',
] as const;

/** Planned geometry for a single concentric ring of a round pixel grid. */
export interface RoundRingPlan {
  /** 1-based ring number (Rnd 1 = innermost). */
  ring: number;
  /** Number of addressable pixel cells in this ring. */
  sectors: number;
  /** True when sectors doubled from the previous ring (radial filet power-of-two split). */
  splitFromPrev: boolean;
  /** Radial filet: interior stitches per filled cell (0 for solid grids). */
  filledInterior: number;
  /** Radial filet: interior chains per open cell (0 for solid grids). */
  openChains: number;
  /** Nominal physical arc width of one cell in mm (from stitch_params.json). */
  cellWidthMm: number;
  /** Nominal physical radial height of this ring in mm. */
  cellHeightMm: number;
  /** Nominal outer stitch-top radius of this ring in mm. */
  radiusMm: number;
  /** Nominal inner radius of this ring in mm (0 for Ring 1). */
  innerRadiusMm: number;
  /** Predicted course error e for an all-filled ring (0 for solid flat ideal). */
  expectedEFilled: number;
  /** Predicted nominal course error e for an all-open ring (radial filet only). */
  expectedEOpen?: number;
}

export interface RectGrid {
  version: 1;
  shape: 'rect';
  mode: CellMode;
  width: number;
  height: number;
  /** cells[row][col], where row 0 is the bottom (Row 1) and col 0 is the left. */
  cells: CellValue[][];
  palette: PaletteColor[];
  baseStitch: BaseStitch;
  /** True for Corner-to-Corner diagonal tile construction (mode === 'color'). */
  c2c?: boolean;
  /** True for overlay mosaic (mode === 'color', sc): the first two palette colours row by row; cells hold the colours that show (mosaic.ts). */
  mosaic?: boolean;
  /** Overlay mosaic: the yarn ends stay on as a fringe at both sides (default: woven in). */
  fringe?: boolean;
  /** Filet mesh step in columns: 3 = classic (dc, ch 2 / 3 dc), 2 = compact (dc, ch 1 / 2 dc). */
  filetMeshWidth?: 2 | 3;
  /** Relief rows per visual cell: 1 (dc relief) or 2 (sc bobble + plain sc return row). */
  reliefRowsPerCell?: 1 | 2;
  /** Flip fp/bp and blo/flo on even (WS) rows so surface relief stays on the right side (default true). */
  rightSideAware?: boolean;
  /** How unused yarn colours are managed in colourwork (default 'bobbins' for C2C, 'carried' for tapestry). */
  yarnHandling?: YarnHandling;
  /** Optional title stored with the grid. */
  title?: string;
}

export interface RoundGrid {
  version: 1;
  shape: 'round';
  mode: CellMode;
  rings: number;
  plan: RoundRingPlan[];
  /** cells[ringIdx][sectorIdx], ringIdx 0 = Ring 1 (innermost). */
  cells: CellValue[][];
  palette: PaletteColor[];
  /** Optional colour key per ring (e.g., ring-striped radial filet or round stripes). */
  ringColors?: string[];
  baseStitch: BaseStitch;
  /** Remedy for stitch lean in unturned round tapestry (default 'turn'). */
  leanRemedy?: LeanRemedy;
  /** Assumed stitches of lean per round when `leanRemedy === 'preshift'` (default 0.35, unverified). */
  leanPerRoundStitches?: number;
  /** How unused yarn colours are managed in colourwork (default 'carried'). */
  yarnHandling?: YarnHandling;
  /** Sector index on the outermost ring where the round join sits; snapped to a spoke shared by all rings (default 0). */
  seamSpoke?: number;
  /** Add a solid sc finishing round around the rim of a radial filet piece. */
  finishingRound?: boolean;
  /** Include a comment noting approximate hoop diameter for mounting. */
  hoopNote?: boolean;
  /** Optional declared rotational symmetry order (e.g. 6, 8, 12) for chart repeat markers. */
  symmetryOrder?: number;
  /** Optional title stored with the grid. */
  title?: string;
}

export type PixelGrid = RectGrid | RoundGrid;

export function defaultPalette(): PaletteColor[] {
  return paletteFrom(PALETTES[0].colors);
}

export function defaultCell(mode: CellMode, palette: PaletteColor[]): CellValue {
  if (mode === 'color') return { kind: 'color', key: palette[0]?.key ?? 'A' };
  if (mode === 'filet') return { kind: 'filet', filled: false };
  return { kind: 'stitch', stitch: 'plain' };
}

export function cellEqual(a: CellValue, b: CellValue): boolean {
  if (a.kind !== b.kind) return false;
  if (a.kind === 'color' && b.kind === 'color') return a.key === b.key;
  if (a.kind === 'filet' && b.kind === 'filet') return a.filled === b.filled;
  if (a.kind === 'stitch' && b.kind === 'stitch') return a.stitch === b.stitch;
  return false;
}

/** Compact string key representing a cell value (for counts, runs, and comparisons). */
export function cellKey(c: CellValue): string {
  if (c.kind === 'color') return `c:${c.key}`;
  if (c.kind === 'filet') return c.filled ? 'f:1' : 'f:0';
  return `s:${c.stitch}`;
}

/** Determine the high-level technique identifier of a grid. */
export function gridTechnique(grid: PixelGrid): PixelTechnique {
  if (grid.shape === 'rect') {
    if (grid.mode === 'color') return grid.mosaic ? 'rect-mosaic' : grid.c2c ? 'rect-c2c' : 'rect-tapestry';
    if (grid.mode === 'filet') return 'rect-filet';
    return 'rect-relief';
  }
  if (grid.mode === 'color') return 'round-tapestry';
  if (grid.mode === 'filet') return 'round-filet';
  return 'round-relief';
}

/**
 * An empty mosaic picture: all the first colour, where that can be crocheted. The rows of the second
 * yarn are covered; it only shows at both edges (and in a last row of its own).
 */
export function mosaicGround(palette: readonly PaletteColor[], width: number, height: number): CellValue[][] {
  const keys = [palette[0]?.key ?? 'A', palette[1]?.key ?? 'B'];
  return Array.from({ length: height }, (_, r) =>
    Array.from({ length: width }, (_, c) => ({ kind: 'color' as const, key: keys[r === height - 1 || c === 0 || c === width - 1 ? r % 2 : 0] })),
  );
}

export function createRectGrid(opts: {
  width: number;
  height: number;
  mode: CellMode;
  palette?: PaletteColor[];
  baseStitch?: BaseStitch;
  c2c?: boolean;
  mosaic?: boolean;
  filetMeshWidth?: 2 | 3;
  reliefRowsPerCell?: 1 | 2;
  rightSideAware?: boolean;
  yarnHandling?: YarnHandling;
  fill?: CellValue;
  title?: string;
}): RectGrid {
  const width = Math.max(1, Math.floor(opts.width));
  const height = Math.max(1, Math.floor(opts.height));
  const palette = (opts.palette?.length ? opts.palette : defaultPalette()).map((c) => ({ ...c }));
  const fill = opts.fill ?? defaultCell(opts.mode, palette);
  const cells: CellValue[][] = opts.mosaic && !opts.fill
    ? mosaicGround(palette, width, height)
    : Array.from({ length: height }, () => Array.from({ length: width }, () => ({ ...fill })));
  const baseStitch: BaseStitch =
    opts.baseStitch ?? (opts.mode === 'filet' || opts.c2c ? 'dc' : opts.mode === 'stitch' ? 'dc' : 'sc');
  return {
    version: 1,
    shape: 'rect',
    mode: opts.mode,
    width,
    height,
    cells,
    palette,
    baseStitch,
    ...(opts.c2c ? { c2c: true } : {}),
    ...(opts.mosaic ? { mosaic: true } : {}),
    ...(opts.mode === 'filet' ? { filetMeshWidth: opts.filetMeshWidth ?? 3 } : {}),
    ...(opts.mode === 'stitch'
      ? { reliefRowsPerCell: opts.reliefRowsPerCell ?? (baseStitch === 'sc' ? 2 : 1), rightSideAware: opts.rightSideAware ?? true }
      : {}),
    ...(opts.yarnHandling ? { yarnHandling: opts.yarnHandling } : {}),
    ...(opts.title ? { title: opts.title } : {}),
  };
}

/** Resolve the effective yarn-handling strategy for a grid. */
export function effectiveYarnHandling(grid: PixelGrid): YarnHandling {
  // mosaic: one yarn per row, cut at its end, nothing carried
  if (grid.shape === 'rect' && grid.mosaic) return 'bobbins';
  if (grid.yarnHandling) return grid.yarnHandling;
  if (grid.shape === 'rect' && grid.mode === 'color' && grid.c2c) return 'bobbins';
  return 'carried';
}

function gcdInt(a: number, b: number): number {
  let x = Math.abs(Math.floor(a));
  let y = Math.abs(Math.floor(b));
  while (y !== 0) {
    const t = x % y;
    x = y;
    y = t;
  }
  return x || 1;
}

/** Greatest common divisor of sector counts across every ring of a round grid. */
export function roundGridCommonSpokes(plan: readonly RoundRingPlan[]): number {
  if (!plan.length) return 1;
  let g = plan[0].sectors;
  for (let i = 1; i < plan.length; i++) g = gcdInt(g, plan[i].sectors);
  return Math.max(1, g);
}

/**
 * Valid outer-ring spoke indices where a join seam aligns across EVERY ring with zero rounding drift.
 * Every returned index `s` satisfies `(s * plan[r].sectors) % outerSectors === 0` for all rings `r`.
 */
export function validSeamSpokes(plan: readonly RoundRingPlan[]): number[] {
  if (!plan.length) return [0];
  const outerS = plan[plan.length - 1].sectors;
  const common = roundGridCommonSpokes(plan);
  const step = Math.max(1, Math.round(outerS / common));
  const out: number[] = [];
  for (let i = 0; i < common; i++) out.push((i * step) % outerS);
  return out;
}

/**
 * Snap an arbitrary outer-ring seam spoke index to the nearest aligned common spoke so every ring
 * rotates by the exact same angle with zero inter-ring shear.
 */
export function normalizeSeamSpoke(plan: readonly RoundRingPlan[], seamSpoke: number | undefined): number {
  if (!plan.length || !seamSpoke) return 0;
  const outerS = plan[plan.length - 1].sectors;
  if (outerS <= 0) return 0;
  const wrapped = ((Math.round(seamSpoke) % outerS) + outerS) % outerS;
  const common = roundGridCommonSpokes(plan);
  const step = outerS / common;
  const idx = Math.round(wrapped / step) % common;
  return Math.round(idx * step) % outerS;
}

/** Rotational symmetry folds (≥ 2) that divide EVERY ring's sector count cleanly. */
export function validSymmetryFolds(plan: readonly RoundRingPlan[]): number[] {
  const g = roundGridCommonSpokes(plan);
  const folds: number[] = [];
  for (let m = 2; m <= g; m++) {
    if (g % m === 0) folds.push(m);
  }
  return folds;
}

export function cloneGrid<T extends PixelGrid>(grid: T): T {
  return JSON.parse(JSON.stringify(grid)) as T;
}

/** Resize a rectangular grid, preserving existing cells anchored at bottom-left (0, 0). */
export function resizeRectGrid(grid: RectGrid, newWidth: number, newHeight: number): RectGrid {
  const w = Math.max(1, Math.floor(newWidth));
  const h = Math.max(1, Math.floor(newHeight));
  const def = defaultCell(grid.mode, grid.palette);
  // mosaic: the outer rows and columns only show the yarn of their row, so the picture is what is inside them
  const rim = grid.mosaic ? 1 : 0;
  const keep = (at: number, was: number, now: number) => at < was - (now > was ? rim : 0);
  const cells: CellValue[][] = Array.from({ length: h }, (_, r) =>
    Array.from({ length: w }, (_, c) => (keep(r, grid.height, h) && keep(c, grid.width, w) ? { ...grid.cells[r][c] } : { ...def })),
  );
  if (grid.mosaic) {
    const own = mosaicGround(grid.palette, w, h);
    cells.forEach((row, r) => row.forEach((_, c) => { if (r === 0 || r === h - 1 || c === 0 || c === w - 1) row[c] = own[r][c]; }));
  }
  return { ...grid, width: w, height: h, cells, palette: grid.palette.map((p) => ({ ...p })) };
}

/** Nominal physical cell width & height in mm for a rectangular grid. */
export function rectCellSizeMm(grid: RectGrid, params: ParamSet): { widthMm: number; heightMm: number } {
  if (grid.mode === 'color' && grid.c2c) {
    const side = c2cCell(params);
    return { widthMm: side, heightMm: side };
  }
  if (grid.mode === 'filet') {
    const dc = stitchParam(params, 'dc');
    const step = grid.filetMeshWidth ?? 3;
    // Open and filled filet cells in one row share one uniform pitch (D2; unverified craft convention)
    const pitchRatio = step === 3 ? FILET_3COL_PITCH_RATIO : FILET_2COL_PITCH_RATIO;
    return { widthMm: dc.height * pitchRatio, heightMm: dc.height };
  }
  const st = stitchParam(params, grid.baseStitch);
  const rowsPerCell = grid.mode === 'stitch' ? (grid.reliefRowsPerCell ?? 1) : 1;
  return { widthMm: st.width, heightMm: st.height * rowsPerCell };
}

/** Physical aspect ratio (width / height) of one cell in a rectangular grid. */
export function rectCellAspect(grid: RectGrid, params: ParamSet): number {
  const { widthMm, heightMm } = rectCellSizeMm(grid, params);
  return heightMm > 0 ? widthMm / heightMm : 1;
}

/** Estimated finished dimensions (mm) of any pixel grid from nominal stitch parameters. */
export function gridDimensionsMm(
  grid: PixelGrid,
  params: ParamSet,
): { widthMm: number; heightMm: number; diameterMm?: number } {
  if (grid.shape === 'rect') {
    const cell = rectCellSizeMm(grid, params);
    const extraW = grid.mode === 'filet' ? stitchParam(params, 'dc').width : 0;
    return {
      widthMm: grid.width * cell.widthMm + extraW,
      heightMm: grid.height * cell.heightMm,
    };
  }
  const last = grid.plan[grid.plan.length - 1];
  const baseRadius = last ? last.radiusMm : 0;
  const rimH = grid.finishingRound ? stitchParam(params, 'sc').height : 0;
  const diam = 2 * (baseRadius + rimH);
  return { widthMm: diam, heightMm: diam, diameterMm: diam };
}

/** Serialise a pixel grid to formatted JSON. */
export function serializeGrid(grid: PixelGrid): string {
  return JSON.stringify(grid, null, 2);
}

/** Deserialise and validate a pixel grid from JSON text. Throws on invalid structure. */
export function deserializeGrid(json: string): PixelGrid {
  const raw = JSON.parse(json) as Partial<PixelGrid>;
  if (!raw || typeof raw !== 'object' || raw.version !== 1) {
    throw new Error('Invalid pixel grid JSON: expected version 1 object');
  }
  if (raw.shape !== 'rect' && raw.shape !== 'round') {
    throw new Error(`Invalid pixel grid shape: ${String(raw.shape)}`);
  }
  if (raw.mode !== 'color' && raw.mode !== 'filet' && raw.mode !== 'stitch') {
    throw new Error(`Invalid pixel grid mode: ${String(raw.mode)}`);
  }
  if (!Array.isArray(raw.cells) || !Array.isArray(raw.palette)) {
    throw new Error('Invalid pixel grid: missing cells or palette');
  }
  if (raw.shape === 'rect') {
    const rg = raw as RectGrid;
    if (rg.cells.length !== rg.height || rg.cells.some((row) => !Array.isArray(row) || row.length !== rg.width)) {
      throw new Error('Invalid rect grid: cells dimensions do not match width × height');
    }
    return rg;
  }
  const rnd = raw as RoundGrid;
  if (!Array.isArray(rnd.plan) || rnd.plan.length !== rnd.rings || rnd.cells.length !== rnd.rings) {
    throw new Error('Invalid round grid: plan/cells length does not match rings');
  }
  for (let i = 0; i < rnd.rings; i++) {
    if (!Array.isArray(rnd.cells[i]) || rnd.cells[i].length !== rnd.plan[i].sectors) {
      throw new Error(`Invalid round grid: ring ${i + 1} cell count does not match plan`);
    }
  }
  return rnd;
}
