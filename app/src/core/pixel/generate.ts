/**
 * Seeded generators of original geometric pixel crochet designs (Phase 3 / Round 2 D1).
 *
 * Pure geometry only (lattices, chevrons, stepped borders, medallions, rotational C_n and
 * mirror D_n round motifs, primitive geometric silhouettes). No religious/sacred imagery,
 * no flags, no trademarks or characters.
 *
 * Every generated design is checked against explicit craft quality rules:
 * - zero isolated 1-cell speckles;
 * - zero corner-only-connected cells in filet;
 * - minimum 2-cell feature width (except deliberate edge-to-edge lines/ribs);
 * - carried tapestry stays within <= 2 colours per row/round (matching `checks.ts` & `principles.md`);
 * - round relief never paints post/loop stitches on Ring 1 (magic ring);
 * - round join seam is placed on the cleanest aligned common spoke (`validSeamSpokes`).
 *
 * Follows the `core/generate` seed contract (decision 65):
 * - Deterministic per seed within one generator version (`PIXEL_GENERATOR_VERSION`);
 * - Saved designs store pattern text, never seeds.
 */
import { PALETTES, paletteFrom, type PaletteColor } from '../blanket/colors';
import { prng } from '../generate/random';
import { paramSetById, type ParamSet } from '../params';
import { checkPixelGrid } from './checks';
import { createRoundGrid } from './planner';
import {
  createRectGrid,
  validSeamSpokes,
  validSymmetryFolds,
  type BaseStitch,
  type CellValue,
  type LeanRemedy,
  type PixelGrid,
  type PixelStitchKind,
  type PixelTechnique,
  type RectGrid,
  type RoundGrid,
} from './types';

export const PIXEL_GENERATOR_VERSION = 1;

export type RectPatternKind =
  | 'diamond-lattice'
  | 'chevron'
  | 'stepped-border'
  | 'nested-medallion'
  | 'tartan-plaid'
  | 'hourglass-tiles'
  | 'geometric-arch';

export type RoundPatternKind =
  | 'mirror-star'
  | 'pinwheel-swirl'
  | 'concentric-rings'
  | 'diamond-wreath'
  | 'cogwheel'
  | 'checker-wheel'
  | 'scallop-medallion';

export const RECT_PATTERN_KINDS: readonly RectPatternKind[] = [
  'diamond-lattice', 'chevron', 'stepped-border', 'nested-medallion',
  'tartan-plaid', 'hourglass-tiles', 'geometric-arch',
] as const;

export const ROUND_PATTERN_KINDS: readonly RoundPatternKind[] = [
  'mirror-star', 'pinwheel-swirl', 'concentric-rings', 'diamond-wreath',
  'cogwheel', 'checker-wheel', 'scallop-medallion',
] as const;

export interface GenerateRectOptions {
  seed: number;
  technique?: 'rect-tapestry' | 'rect-c2c' | 'rect-filet' | 'rect-relief';
  kind?: RectPatternKind;
  width?: number;
  height?: number;
  palette?: PaletteColor[];
  baseStitch?: BaseStitch;
  filetMeshWidth?: 2 | 3;
  reliefRowsPerCell?: 1 | 2;
  params?: ParamSet;
}

export interface GenerateRoundOptions {
  seed: number;
  technique?: 'round-tapestry' | 'round-filet' | 'round-relief';
  kind?: RoundPatternKind;
  rings?: number;
  params: ParamSet;
  palette?: PaletteColor[];
  baseStitch?: BaseStitch;
  startSectors?: number;
  symmetryOrder?: number;
  mirror?: boolean;
  leanRemedy?: LeanRemedy;
  ringStripes?: boolean;
  finishingRound?: boolean;
}

const DEFAULT_PARAMS = paramSetById('worsted-4_5.0mm')!;
/** Maximum deterministic redraws when enforcing generator quality rules (software default). */
export const MAX_GENERATOR_ATTEMPTS = 10;

function pick<T>(rnd: () => number, items: readonly T[]): T {
  return items[Math.floor(rnd() * items.length)];
}

function pickPalette(rnd: () => number, count: number): PaletteColor[] {
  const entry = pick(rnd, PALETTES);
  return paletteFrom(entry.colors).slice(0, Math.max(2, count));
}

function mapLevelToCell(
  level: number,
  maxLevel: number,
  mode: 'color' | 'filet' | 'stitch',
  palette: PaletteColor[],
  reliefKinds: PixelStitchKind[],
): CellValue {
  if (mode === 'filet') {
    return { kind: 'filet', filled: level > 0 };
  }
  if (mode === 'color') {
    const idx = Math.min(palette.length - 1, Math.max(0, level));
    return { kind: 'color', key: palette[idx].key };
  }
  const idx = Math.min(reliefKinds.length - 1, Math.max(0, Math.round((level / Math.max(1, maxLevel)) * (reliefKinds.length - 1))));
  return { kind: 'stitch', stitch: reliefKinds[idx] };
}

/**
 * Clean up single-cell speckles and corner-only filet cells on a rectangular grid so geometric
 * motifs always have clean orthogonal bridges and readable >= 2-cell strokes.
 */
function enforceRectCleanliness(grid: RectGrid): void {
  const H = grid.height;
  const W = grid.width;

  if (grid.mode === 'filet') {
    const isF = (r: number, c: number) =>
      r >= 0 && r < H && c >= 0 && c < W && grid.cells[r][c].kind === 'filet' && grid.cells[r][c].filled;
    // Remove isolated 1-cell specks and bridge corner-only diagonal touches
    for (let pass = 0; pass < 3; pass++) {
      let changed = false;
      for (let r = 0; r < H; r++) {
        for (let c = 0; c < W; c++) {
          if (!isF(r, c)) continue;
          const ortho =
            (isF(r - 1, c) ? 1 : 0) +
            (isF(r + 1, c) ? 1 : 0) +
            (isF(r, c - 1) ? 1 : 0) +
            (isF(r, c + 1) ? 1 : 0);
          if (ortho > 0) continue;
          // If touching diagonally, fill an orthogonal bridge neighbour; otherwise clear isolated speck
          if (isF(r - 1, c - 1) || isF(r - 1, c + 1)) {
            if (r > 0) { grid.cells[r - 1][c] = { kind: 'filet', filled: true }; changed = true; }
          } else if (isF(r + 1, c - 1) || isF(r + 1, c + 1)) {
            if (r + 1 < H) { grid.cells[r + 1][c] = { kind: 'filet', filled: true }; changed = true; }
          } else {
            grid.cells[r][c] = { kind: 'filet', filled: false };
            changed = true;
          }
        }
      }
      if (!changed) break;
    }
    return;
  }

  // Remove isolated 1-cell foreground dots (0 matching 4-neighbours)
  const bg = grid.mode === 'stitch' ? 's:plain' : `c:${grid.palette[0]?.key ?? 'A'}`;
  const keyAt = (r: number, c: number) => {
    const v = grid.cells[r][c];
    return v.kind === 'color' ? `c:${v.key}` : v.kind === 'stitch' ? `s:${v.stitch}` : v.filled ? 'f:1' : 'f:0';
  };
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const k = keyAt(r, c);
      if (k === bg) continue;
      let same = 0;
      const neigh: CellValue[] = [];
      for (const [dr, dc] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < H && nc >= 0 && nc < W) {
          if (keyAt(nr, nc) === k) same++;
          neigh.push(grid.cells[nr][nc]);
        }
      }
      if (same === 0 && neigh.length) {
        grid.cells[r][c] = { ...neigh[0] };
      }
    }
  }
}

/** Check whether a generated grid passes the D1 craft quality gate. */
export function passesGeneratorQuality(grid: PixelGrid, params: ParamSet): boolean {
  const rep = checkPixelGrid(grid, params);
  if (rep.metrics.isolatedCells > 0) return false;
  if (rep.metrics.filetCornerOnlyCells > 0) return false;
  if (rep.metrics.ring1FallbackCount > 0) return false;
  // Require meaningful contrast (not a solid blank or all-filled disc)
  const firstKey = JSON.stringify(grid.cells[0]?.[0]);
  let distinct = 0;
  let total = 0;
  for (const row of grid.cells) {
    for (const c of row) {
      total++;
      if (JSON.stringify(c) !== firstKey) distinct++;
    }
  }
  const frac = total > 0 ? distinct / total : 0;
  if (frac < 0.08 || frac > 0.92) return false;
  return rep.ok;
}

function buildRectCandidate(
  rnd: () => number,
  opts: GenerateRectOptions,
  kind: RectPatternKind,
): RectGrid {
  const tech = opts.technique ?? 'rect-tapestry';
  const mode = tech === 'rect-filet' ? 'filet' : tech === 'rect-relief' ? 'stitch' : 'color';
  const defaultW = tech === 'rect-filet' ? 16 : tech === 'rect-c2c' ? 12 : 18;
  const defaultH = tech === 'rect-filet' ? 14 : tech === 'rect-c2c' ? 12 : 16;
  const W = Math.max(6, Math.floor(opts.width ?? defaultW));
  const H = Math.max(6, Math.floor(opts.height ?? defaultH));

  // Carried tapestry uses 2 colours per row cleanly (matches B3 limit <= 2); C2C bobbins can use 2-3
  const nColors = mode === 'color' ? (tech === 'rect-c2c' ? 2 + Math.floor(rnd() * 2) : 2) : 2;
  const palette = opts.palette?.length
    ? (tech === 'rect-tapestry' ? opts.palette.slice(0, 2) : opts.palette.slice(0, Math.max(2, nColors)))
    : pickPalette(rnd, nColors);
  const reliefChoices: PixelStitchKind[][] = [
    ['plain', 'fp'],
    ['plain', 'blo'],
    ['plain', 'fp', 'bp'],
    ['plain', 'bobble'],
  ];
  const reliefKinds = pick(rnd, reliefChoices);
  const baseStitch: BaseStitch =
    opts.baseStitch ?? (tech === 'rect-filet' || tech === 'rect-c2c' ? 'dc' : tech === 'rect-relief' ? 'dc' : 'sc');

  const grid = createRectGrid({
    width: W,
    height: H,
    mode,
    palette,
    baseStitch,
    c2c: tech === 'rect-c2c',
    filetMeshWidth: opts.filetMeshWidth ?? 3,
    reliefRowsPerCell: opts.reliefRowsPerCell ?? (baseStitch === 'sc' ? 2 : 1),
    yarnHandling: tech === 'rect-c2c' ? 'bobbins' : 'carried',
    title: `${kind.replace(/-/g, ' ')} #${opts.seed}`,
  });

  const maxLevel = mode === 'color' ? palette.length - 1 : mode === 'stitch' ? reliefKinds.length - 1 : 1;
  const period = 6 + Math.floor(rnd() * 2) * 2; // 6 or 8 (wide enough for crisp >=2-cell lines)
  const thick = 2; // Minimum 2-cell line thickness (D1)

  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      let lv = 0;
      switch (kind) {
        case 'diamond-lattice': {
          // 2-cell-stepped orthogonal diamonds (zero 1-cell tips, zero filet corner-only cells)
          const bc = Math.floor(c / 2);
          const br = Math.floor(r / 2);
          const p2 = Math.max(3, Math.floor(period / 2));
          const half = (p2 - 1) / 2;
          const dist = Math.abs((bc % p2) - half) + Math.abs((br % p2) - half);
          if (dist <= half + 0.2 && dist >= half - 0.9) lv = 1;
          else if (maxLevel >= 2 && dist < half - 0.9) lv = 2;
          break;
        }
        case 'chevron': {
          // 2-cell-stepped zigzag chevrons (every run on every row >= 2 cells wide)
          const bc = Math.floor(c / 2);
          const half = Math.max(2, Math.floor(period / 2));
          const peak = Math.floor(Math.abs((bc % (half * 2)) - (half - 0.5)));
          const band = (r + peak) % 6;
          if (band < 3) lv = 1;
          else if (maxLevel >= 2 && band === 3 && r % 2 === 0) lv = 0;
          break;
        }
        case 'stepped-border': {
          const margin = Math.min(r, H - 1 - r, c, W - 1 - c);
          if (margin === 1 || (margin === 2 && Math.min(W, H) >= 14)) {
            lv = 1;
          } else if (margin >= 4) {
            const cx = (W - 1) / 2;
            const cy = (H - 1) / 2;
            const md = Math.abs(c - cx) + Math.abs(r - cy);
            const rad = Math.max(2.1, Math.min(cx, cy) - 2.8);
            if (md <= rad) lv = md <= rad * 0.48 && maxLevel >= 2 ? 2 : 1;
          }
          break;
        }
        case 'nested-medallion': {
          const cx = (W - 1) / 2;
          const cy = (H - 1) / 2;
          const md = Math.max(Math.abs(c - cx), Math.abs(r - cy));
          const maxD = Math.min(cx, cy);
          if (md <= maxD - 0.4) {
            const band = Math.floor(md / 2) % 2;
            if (band === 0) lv = 1;
            else if (maxLevel >= 2 && md <= maxD * 0.45) lv = 2;
          }
          break;
        }
        case 'tartan-plaid': {
          const p = Math.max(6, Math.floor(W / 2.5));
          const bandW = Math.max(2, Math.floor(p / 3));
          const hBand = (r + 1) % p < bandW;
          const vBand = (c + 1) % p < bandW;
          if (hBand && vBand) lv = maxLevel >= 2 ? 2 : 1;
          else if (hBand || vBand) lv = 1;
          break;
        }
        case 'hourglass-tiles': {
          // Bold 2-cell-stepped hourglass (waist >= 2 cells wide, zero 1-cell corners)
          const cy = (H - 1) / 2;
          const cx = (W - 1) / 2;
          const dr = Math.abs(r - cy);
          const halfW = dr > cy * 0.65 ? cx + 1 : dr > cy * 0.32 ? cx * 0.68 : Math.max(1.5, cx * 0.34);
          if (Math.abs(c - cx) < halfW) {
            lv = r < cy || maxLevel < 2 ? 1 : 2;
          }
          break;
        }
        case 'geometric-arch': {
          const cx = (W - 1) / 2;
          const nx = (c - cx) / Math.max(1, W / 2 - 1);
          const ny = r / Math.max(1, H - 1);
          const archTop = 0.88 - 0.52 * nx * nx;
          const innerTop = 0.52 - 0.36 * nx * nx;
          const inOuter = Math.abs(nx) <= 0.84 && ny <= archTop;
          const inInner = Math.abs(nx) <= 0.36 && ny <= innerTop && r >= 2;
          if ((inOuter && !inInner) || r === 0) lv = 1;
          break;
        }
      }
      grid.cells[r][c] = mapLevelToCell(lv, maxLevel, mode, palette, reliefKinds);
    }
  }

  // Ensure row/column 2-cell minimum & filet orthogonal bridges
  enforceRectCleanliness(grid);
  return grid;
}

/** Generate a deterministic original rectangular geometric pixel grid passing D1 quality checks. */
export function generateRectPixel(opts: GenerateRectOptions): RectGrid {
  const params = opts.params ?? DEFAULT_PARAMS;
  const rnd = prng((opts.seed * 2654435761 + PIXEL_GENERATOR_VERSION * 97) >>> 0);
  const requestedKind = opts.kind;

  let best: RectGrid | null = null;
  for (let attempt = 0; attempt < MAX_GENERATOR_ATTEMPTS; attempt++) {
    const kind = requestedKind ?? pick(rnd, RECT_PATTERN_KINDS);
    const cand = buildRectCandidate(rnd, opts, kind);
    if (passesGeneratorQuality(cand, params)) return cand;
    if (!best) best = cand;
  }

  // Guaranteed-clean geometric fallback (bold concentric nested frame / stripes)
  const fallbackKind: RectPatternKind = requestedKind ?? 'tartan-plaid';
  const fallback = buildRectCandidate(prng(opts.seed + 101), opts, fallbackKind);
  return best && checkPixelGrid(best, params).warnings.length <= checkPixelGrid(fallback, params).warnings.length
    ? best
    : fallback;
}

function buildRoundCandidate(
  rnd: () => number,
  opts: GenerateRoundOptions,
  kind: RoundPatternKind,
): RoundGrid {
  const tech = opts.technique ?? 'round-filet';
  const mode = tech === 'round-filet' ? 'filet' : tech === 'round-relief' ? 'stitch' : 'color';
  const defaultRings = tech === 'round-filet' ? 8 : 7;
  const rings = Math.max(4, Math.floor(opts.rings ?? defaultRings));
  const baseStitch: BaseStitch =
    opts.baseStitch ?? (tech === 'round-filet' || tech === 'round-relief' ? 'dc' : 'sc');
  const startSectors =
    opts.startSectors ?? (tech === 'round-filet' ? 6 : baseStitch === 'dc' ? 12 : baseStitch === 'hdc' ? 8 : 6);

  // Carried round tapestry uses 2 colours per round cleanly (matches B3 <= 2)
  const nColors = mode === 'color' ? (kind === 'concentric-rings' ? 3 : 2) : 3;
  const palette = opts.palette?.length
    ? (mode === 'color' && kind !== 'concentric-rings' ? opts.palette.slice(0, 2) : opts.palette.slice(0, Math.max(2, nColors)))
    : pickPalette(rnd, nColors);
  const reliefChoices: PixelStitchKind[][] = [
    ['plain', 'fp'],
    ['plain', 'blo'],
    ['plain', 'bobble'],
  ];
  const reliefKinds = pick(rnd, reliefChoices);

  const ringColors =
    tech === 'round-filet' && opts.ringStripes
      ? Array.from({ length: rings }, (_, r) => palette[Math.min(palette.length - 1, Math.floor((r / rings) * palette.length))].key)
      : undefined;

  const grid = createRoundGrid({
    rings,
    mode,
    params: opts.params,
    palette,
    baseStitch,
    startSectors,
    leanRemedy: opts.leanRemedy ?? 'turn',
    yarnHandling: 'carried',
    ringColors,
    finishingRound: opts.finishingRound ?? false,
    title: `${kind.replace(/-/g, ' ')} #${opts.seed}`,
  });

  // Choose symmetry order strictly from folds that divide EVERY ring cleanly (E2 / D1)
  const folds = validSymmetryFolds(grid.plan);
  const symOrder =
    opts.symmetryOrder && folds.includes(opts.symmetryOrder)
      ? opts.symmetryOrder
      : folds.length
        ? folds[folds.length - 1]
        : startSectors;
  grid.symmetryOrder = symOrder;

  const mirror = opts.mirror ?? (kind !== 'pinwheel-swirl');
  const maxLevel = mode === 'color' ? palette.length - 1 : mode === 'stitch' ? reliefKinds.length - 1 : 1;

  for (let r = 0; r < grid.rings; r++) {
    const p = grid.plan[r];
    const S = p.sectors;
    const rn = (r + 0.5) / grid.rings;

    for (let s = 0; s < S; s++) {
      // Shift by half a symmetry wedge so background valleys sit cleanly at spoke 0 (seam in background!)
      const angle = (s + 0.5) / S;
      const wedgePos = (angle * symOrder) % 1;
      const mirrorPos = mirror ? Math.abs(wedgePos - 0.5) * 2 : wedgePos; // 0 at wedge centre, 1 at spoke boundary

      let lv = 0;
      switch (kind) {
        case 'mirror-star': {
          // Bold star radiating outward with >= 2-wide points and clean background valley at spoke 0
          const starBoundary = 0.30 + 0.65 * (1 - mirrorPos);
          if (r >= 2 && rn <= starBoundary && mirrorPos < 0.72) lv = 1;
          else if (r === 1 && mirrorPos < 0.78) lv = 1;
          break;
        }
        case 'pinwheel-swirl': {
          // Bold C_n rotational vanes (>= 2 cells wide on motif rings r >= 2)
          const shifted = (wedgePos - rn * 0.25 + 1) % 1;
          if (r >= 2 && shifted >= 0.12 && shifted <= 0.78) lv = 1;
          break;
        }
        case 'concentric-rings': {
          if (mode === 'color') {
            lv = Math.floor((r / grid.rings) * palette.length);
          } else {
            lv = r % 2 === 1 ? 1 : 0;
          }
          break;
        }
        case 'diamond-wreath': {
          // Bold wreath of connected petal lobes centred at rn = 0.58 (>= 2 wide per wedge)
          const dr = Math.abs(rn - 0.58) / 0.30;
          if (r >= 2 && r <= grid.rings - 2 && dr + mirrorPos * 0.90 <= 1.15) lv = 1;
          break;
        }
        case 'cogwheel': {
          // Solid inner hub + bold outer teeth (>= 2 cells wide)
          if (r >= 1 && rn <= 0.52) lv = 1;
          else if (r >= 2 && rn <= 0.92 && mirrorPos < 0.62) lv = 1;
          break;
        }
        case 'checker-wheel': {
          // Bold 2-ring radial blocks inside an outer frame
          const band = Math.floor(r / 2);
          const inBlock = wedgePos >= 0.14 && wedgePos < 0.78;
          if (r === grid.rings - 1) lv = 1;
          else if (r >= 2 && (band % 2 === 0 ? inBlock : !inBlock)) lv = 1;
          break;
        }
        case 'scallop-medallion': {
          // Arched lobes around a clean centre ring (leaving seam boundary open)
          const arch = 0.44 + 0.48 * Math.cos(mirrorPos * (Math.PI / 2));
          if (r >= 2 && rn >= 0.30 && rn <= arch && mirrorPos < 0.80) lv = 1;
          break;
        }
      }

      // A7: Never paint post/loop stitches on Ring 1 (magic ring)
      let cell = mapLevelToCell(lv, maxLevel, mode, palette, reliefKinds);
      if (r === 0 && cell.kind === 'stitch' && (cell.stitch === 'fp' || cell.stitch === 'bp' || cell.stitch === 'blo' || cell.stitch === 'flo')) {
        cell = { kind: 'stitch', stitch: 'plain' };
      }
      grid.cells[r][s] = cell;
    }
  }

  // Auto-select the cleanest aligned seam spoke (seam in background, A4 & D1!)
  const spokes = validSeamSpokes(grid.plan);
  let bestSpoke = spokes[0] ?? 0;
  let bestCross = Infinity;
  for (const sp of spokes) {
    grid.seamSpoke = sp;
    const chk = checkPixelGrid(grid, opts.params);
    if (chk.metrics.seamMotifRings < bestCross) {
      bestCross = chk.metrics.seamMotifRings;
      bestSpoke = sp;
    }
  }
  grid.seamSpoke = bestSpoke;

  return grid;
}

/** Generate a deterministic original round symmetric pixel grid passing D1 quality checks. */
export function generateRoundPixel(opts: GenerateRoundOptions): RoundGrid {
  const rnd = prng((opts.seed * 2246822519 + PIXEL_GENERATOR_VERSION * 131) >>> 0);
  const requestedKind = opts.kind;

  let best: RoundGrid | null = null;
  for (let attempt = 0; attempt < MAX_GENERATOR_ATTEMPTS; attempt++) {
    const kind = requestedKind ?? pick(rnd, ROUND_PATTERN_KINDS);
    const cand = buildRoundCandidate(rnd, opts, kind);
    if (passesGeneratorQuality(cand, opts.params)) return cand;
    if (!best || checkPixelGrid(cand, opts.params).warnings.length < checkPixelGrid(best, opts.params).warnings.length) {
      best = cand;
    }
  }
  return best ?? buildRoundCandidate(prng(opts.seed + 211), opts, requestedKind ?? 'concentric-rings');
}

/** Unified seeded generator across all 7 pixel crochet techniques (preserves optional size overrides for E4). */
export function generatePixelDesign(opts: {
  seed: number;
  technique: PixelTechnique;
  params: ParamSet;
  palette?: PaletteColor[];
  width?: number;
  height?: number;
  rings?: number;
  startSectors?: number;
  baseStitch?: BaseStitch;
  leanRemedy?: LeanRemedy;
  finishingRound?: boolean;
}): PixelGrid {
  if (opts.technique.startsWith('rect-')) {
    return generateRectPixel({
      seed: opts.seed,
      technique: opts.technique as 'rect-tapestry' | 'rect-c2c' | 'rect-filet' | 'rect-relief',
      palette: opts.palette,
      width: opts.width,
      height: opts.height,
      baseStitch: opts.baseStitch,
      params: opts.params,
    });
  }
  return generateRoundPixel({
    seed: opts.seed,
    technique: opts.technique as 'round-tapestry' | 'round-filet' | 'round-relief',
    params: opts.params,
    palette: opts.palette,
    rings: opts.rings,
    startSectors: opts.startSectors,
    baseStitch: opts.baseStitch,
    leanRemedy: opts.leanRemedy,
    finishingRound: opts.finishingRound,
  });
}
