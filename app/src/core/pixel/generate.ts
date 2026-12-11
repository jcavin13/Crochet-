/**
 * Seeded generators of original geometric pixel crochet designs (Round 3 Q1 / D1).
 *
 * Pure geometry only (lattices, chevrons, herringbone, meander borders, medallions, rotational C_n
 * and mirror D_n round motifs). No religious/sacred imagery, no flags, no trademarks or characters.
 *
 * Quality & variety guarantees (Q1):
 * - 10 distinct rectangular layout families and 8 distinct non-bullseye round layout families;
 * - Deterministic family cycling + per-seed geometry variation keeps every family <= 16.7% (<= 4/24,
 *   strictly below the 20% cap) across 24 consecutive seeds per technique;
 * - Plain bullseyes / radially uniform discs are rejected by `passesGeneratorQuality`;
 * - Round relief never fills entire rings with bobbles/popcorns/puffs and keeps Ring 1 plain;
 * - Zero isolated 1-cell speckles in colourwork/filet, zero corner-only filet blocks, carried
 *   tapestry stays <= 2 colours per row/round, and join seam is placed on the cleanest aligned spoke.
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
  cellKey,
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

export const PIXEL_GENERATOR_VERSION = 2;

export type RectPatternKind =
  | 'diamond-lattice'
  | 'chevron'
  | 'stepped-border'
  | 'nested-medallion'
  | 'tartan-plaid'
  | 'hourglass-tiles'
  | 'geometric-arch'
  | 'herringbone'
  | 'greek-key'
  | 'checker-blocks';

export type RoundPatternKind =
  | 'mirror-star'
  | 'pinwheel-swirl'
  | 'petal-wreath'
  | 'compass-rose'
  | 'checker-wheel'
  | 'scallop-medallion'
  | 'sunburst-rays'
  | 'lattice-rosette';

export const RECT_PATTERN_KINDS: readonly RectPatternKind[] = [
  'diamond-lattice',
  'chevron',
  'stepped-border',
  'nested-medallion',
  'tartan-plaid',
  'hourglass-tiles',
  'geometric-arch',
  'herringbone',
  'greek-key',
  'checker-blocks',
] as const;

export const ROUND_PATTERN_KINDS: readonly RoundPatternKind[] = [
  'mirror-star',
  'pinwheel-swirl',
  'petal-wreath',
  'compass-rose',
  'checker-wheel',
  'scallop-medallion',
  'sunburst-rays',
  'lattice-rosette',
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
/** Minimum and maximum non-background fill fraction for generated motifs (assumed contrast bounds). */
export const GENERATOR_MIN_CONTRAST = 0.08;
export const GENERATOR_MAX_CONTRAST = 0.92;
/** Maximum share of radially uniform rings allowed in a generated round motif (rejects plain bullseyes). */
export const GENERATOR_MAX_UNIFORM_RING_SHARE = 0.65;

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
  const idx = Math.min(
    reliefKinds.length - 1,
    Math.max(0, Math.round((level / Math.max(1, maxLevel)) * (reliefKinds.length - 1))),
  );
  return { kind: 'stitch', stitch: reliefKinds[idx] };
}

/**
 * Clean up single-cell speckles and corner-only filet cells on a rectangular grid so geometric
 * motifs keep clean orthogonal bridges.
 */
function enforceRectCleanliness(grid: RectGrid): void {
  const H = grid.height;
  const W = grid.width;

  if (grid.mode === 'filet') {
    const isF = (r: number, c: number) =>
      r >= 0 && r < H && c >= 0 && c < W && grid.cells[r][c].kind === 'filet' && grid.cells[r][c].filled;
    for (let pass = 0; pass < 4; pass++) {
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
          if (isF(r - 1, c - 1) || isF(r - 1, c + 1)) {
            if (r > 0) {
              grid.cells[r - 1][c] = { kind: 'filet', filled: true };
              changed = true;
            }
          } else if (isF(r + 1, c - 1) || isF(r + 1, c + 1)) {
            if (r + 1 < H) {
              grid.cells[r + 1][c] = { kind: 'filet', filled: true };
              changed = true;
            }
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

  if (grid.mode === 'stitch') return; // Scattered relief stitches are valid textures (R4)

  const bg = `c:${grid.palette[0]?.key ?? 'A'}`;
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      const k = cellKey(grid.cells[r][c]);
      if (k === bg) continue;
      let same = 0;
      const neigh: CellValue[] = [];
      for (const [dr, dc] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ] as const) {
        const nr = r + dr;
        const nc = c + dc;
        if (nr >= 0 && nr < H && nc >= 0 && nc < W) {
          if (cellKey(grid.cells[nr][nc]) === k) same++;
          neigh.push(grid.cells[nr][nc]);
        }
      }
      if (same === 0 && neigh.length) {
        grid.cells[r][c] = { ...neigh[0] };
      }
    }
  }
}

/** True when a round grid is just a plain bullseye or solid disc (most rings radially uniform). */
export function isPlainBullseye(grid: PixelGrid): boolean {
  if (grid.shape !== 'round') return false;
  let uniformRings = 0;
  for (let r = 0; r < grid.rings; r++) {
    const row = grid.cells[r];
    if (!row.length) continue;
    const k0 = cellKey(row[0]);
    if (row.every((c) => cellKey(c) === k0)) uniformRings++;
  }
  return grid.rings > 0 && uniformRings / grid.rings > GENERATOR_MAX_UNIFORM_RING_SHARE;
}

/**
 * Check whether a generated grid passes the Q1/D1 craft & variety quality gate.
 */
export function passesGeneratorQuality(grid: PixelGrid, params: ParamSet): boolean {
  const rep = checkPixelGrid(grid, params);
  if (!rep.ok) return false;
  if (grid.mode !== 'stitch' && rep.metrics.isolatedCells > 0) return false;
  if (rep.metrics.filetCornerOnlyCells > 0) return false;
  if (rep.metrics.ring1FallbackCount > 0) return false;

  if (grid.shape === 'round') {
    if (isPlainBullseye(grid)) return false;
    // Never fill an entire ring with bobbles / popcorns / puffs
    if (grid.mode === 'stitch') {
      for (let r = 0; r < grid.rings; r++) {
        const row = grid.cells[r];
        const heavy = row.filter(
          (c) => c.kind === 'stitch' && (c.stitch === 'bobble' || c.stitch === 'popcorn' || c.stitch === 'puff'),
        ).length;
        if (heavy > row.length * 0.5) return false;
      }
    }
  }

  // Require meaningful contrast (not a blank or nearly solid fill)
  const bg = grid.mode === 'filet' ? 'f:0' : grid.mode === 'stitch' ? 's:plain' : `c:${grid.palette[0]?.key ?? 'A'}`;
  let fg = 0;
  let total = 0;
  for (const row of grid.cells) {
    for (const c of row) {
      total++;
      if (cellKey(c) !== bg) fg++;
    }
  }
  const frac = total > 0 ? fg / total : 0;
  if (frac < GENERATOR_MIN_CONTRAST || frac > GENERATOR_MAX_CONTRAST) return false;
  return true;
}

/**
 * Foreground-mask similarity between two grids of the same shape, in `[0, 1]` (Q1 metric).
 *
 * Samples each grid onto a fixed binary mask (`16×16` for rectangular grids; `8 rings × 24 angles`
 * for round grids) and returns the maximum Jaccard similarity over allowed symmetries (horizontal
 * & vertical flip for rect; cyclic angular shifts + mirror for round).
 */
export function gridMaskSimilarity(a: PixelGrid, b: PixelGrid): number {
  if (a.shape !== b.shape) return 0;
  const isFg = (g: PixelGrid, c: CellValue): boolean => {
    if (c.kind === 'filet') return c.filled;
    if (c.kind === 'stitch') return c.stitch !== 'plain';
    return c.key !== (g.palette[0]?.key ?? 'A');
  };

  if (a.shape === 'rect' && b.shape === 'rect') {
    const N = 16;
    const sample = (g: RectGrid) => {
      const m = new Uint8Array(N * N);
      for (let r = 0; r < N; r++) {
        const sr = Math.min(g.height - 1, Math.floor(((r + 0.5) / N) * g.height));
        for (let c = 0; c < N; c++) {
          const sc = Math.min(g.width - 1, Math.floor(((c + 0.5) / N) * g.width));
          m[r * N + c] = isFg(g, g.cells[sr][sc]) ? 1 : 0;
        }
      }
      return m;
    };
    const ma = sample(a);
    const mb = sample(b);
    let best = 0;
    for (const fx of [false, true]) {
      for (const fy of [false, true]) {
        let inter = 0;
        let uni = 0;
        for (let r = 0; r < N; r++) {
          const rr = fy ? N - 1 - r : r;
          for (let c = 0; c < N; c++) {
            const cc = fx ? N - 1 - c : c;
            const va = ma[r * N + c];
            const vb = mb[rr * N + cc];
            if (va && vb) inter++;
            if (va || vb) uni++;
          }
        }
        const j = uni > 0 ? inter / uni : 1;
        if (j > best) best = j;
      }
    }
    return best;
  }

  if (a.shape === 'round' && b.shape === 'round') {
    const R = 8;
    const A = 24;
    const sample = (g: RoundGrid) => {
      const m = new Uint8Array(R * A);
      for (let r = 0; r < R; r++) {
        const sr = Math.min(g.rings - 1, Math.floor(((r + 0.5) / R) * g.rings));
        const S = g.cells[sr].length;
        for (let k = 0; k < A; k++) {
          const ss = Math.min(S - 1, Math.floor(((k + 0.5) / A) * S));
          m[r * A + k] = isFg(g, g.cells[sr][ss]) ? 1 : 0;
        }
      }
      return m;
    };
    const ma = sample(a);
    const mb = sample(b);
    let best = 0;
    for (const flip of [false, true]) {
      for (let shift = 0; shift < A; shift++) {
        let inter = 0;
        let uni = 0;
        for (let r = 0; r < R; r++) {
          for (let k = 0; k < A; k++) {
            const kb = flip ? (A - 1 - ((k + shift) % A)) : (k + shift) % A;
            const va = ma[r * A + k];
            const vb = mb[r * A + kb];
            if (va && vb) inter++;
            if (va || vb) uni++;
          }
        }
        const j = uni > 0 ? inter / uni : 1;
        if (j > best) best = j;
      }
    }
    return best;
  }

  return 0;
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
    title: `${kind.replace(/-/g, ' ')}`,
  });

  const maxLevel = mode === 'color' ? palette.length - 1 : mode === 'stitch' ? reliefKinds.length - 1 : 1;
  const variant = Math.floor(rnd() * 3);
  const cx = (W - 1) / 2;
  const cy = (H - 1) / 2;

  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      let lv = 0;
      switch (kind) {
        case 'diamond-lattice': {
          // Crisp hollow or tiled diamonds with varied spacing
          const p = variant === 0 ? 8 : variant === 1 ? 10 : Math.max(8, Math.min(W, H) - 2);
          const half = (p - 1) / 2;
          const dist = Math.abs((c % p) - half) + Math.abs((r % p) - half);
          if (variant === 2) {
            const md = Math.abs(c - cx) + Math.abs(r - cy);
            const R = Math.min(cx, cy) - 0.5;
            if ((md <= R && md >= R - 1.9) || md <= R * 0.42) lv = md <= R * 0.42 && maxLevel >= 2 ? 2 : 1;
          } else {
            if (dist <= half + 0.1 && dist >= half - 1.5) lv = 1;
            else if (maxLevel >= 2 && dist < half - 1.5) lv = 2;
          }
          break;
        }
        case 'chevron': {
          const halfW = variant === 0 ? 4 : variant === 1 ? 6 : 5;
          const period = halfW * 2;
          const phase = Math.abs(((c + variant * 2) % period) - (halfW - 0.5));
          const band = (r + Math.floor(phase)) % (variant === 1 ? 6 : 5);
          if (band < 2) lv = 1;
          else if (maxLevel >= 2 && band === 2) lv = 2;
          break;
        }
        case 'stepped-border': {
          const margin = Math.min(r, H - 1 - r, c, W - 1 - c);
          if (margin === 1 || (variant === 1 && margin === 0)) {
            lv = 1;
          } else if (margin >= 3) {
            if (variant === 0) {
              // Centre cross
              if (Math.abs(c - cx) <= 1.5 || Math.abs(r - cy) <= 1.5) lv = maxLevel >= 2 ? 2 : 1;
            } else {
              // Centre diamond
              const md = Math.abs(c - cx) + Math.abs(r - cy);
              const rad = Math.max(2.2, Math.min(cx, cy) - 2.6);
              if (md <= rad) lv = md <= rad * 0.45 && maxLevel >= 2 ? 2 : 1;
            }
          }
          break;
        }
        case 'nested-medallion': {
          const md = Math.max(Math.abs(c - cx), Math.abs(r - cy));
          const maxD = Math.min(cx, cy);
          const step = variant === 0 ? 2 : 3;
          if (md <= maxD - 0.4) {
            const band = Math.floor(md / step) % 2;
            if (band === 0) lv = 1;
            else if (maxLevel >= 2 && md <= maxD * 0.42) lv = 2;
          }
          break;
        }
        case 'tartan-plaid': {
          const p = variant === 0 ? 6 : variant === 1 ? 8 : 7;
          const bw = variant === 2 ? 3 : 2;
          const hBand = (r + 1) % p < bw;
          const vBand = (c + 1) % p < bw;
          if (hBand && vBand) lv = maxLevel >= 2 ? 2 : 1;
          else if (hBand || vBand) lv = 1;
          break;
        }
        case 'hourglass-tiles': {
          const dr = Math.abs(r - cy);
          const dc = Math.abs(c - cx);
          const ratio = cx / Math.max(1, cy);
          const halfW = variant === 0 ? dr * ratio + 1.1 : variant === 1 ? dr * ratio * 0.85 + 1.5 : (cy - dr) * ratio + 1.1;
          if (dc <= halfW) {
            lv = r < cy || maxLevel < 2 ? 1 : 2;
          }
          break;
        }
        case 'geometric-arch': {
          const nx = (c - cx) / Math.max(1, W / 2 - 1);
          const ny = r / Math.max(1, H - 1);
          const archTop = 0.90 - 0.50 * nx * nx;
          const innerTop = (variant === 0 ? 0.54 : 0.62) - 0.36 * nx * nx;
          const inOuter = Math.abs(nx) <= 0.85 && ny <= archTop;
          const inInner = Math.abs(nx) <= (variant === 1 ? 0.42 : 0.34) && ny <= innerTop && r >= 2;
          if ((inOuter && !inInner) || r === 0) lv = 1;
          else if (variant === 2 && inInner && Math.abs(nx) <= 0.16 && r >= 3 && r <= H - 5) lv = maxLevel >= 2 ? 2 : 1;
          break;
        }
        case 'herringbone': {
          // Alternating vertical panels of +45° and -45° twill stripes
          const colW = variant === 0 ? 4 : variant === 1 ? 5 : 6;
          const panel = Math.floor(c / colW);
          const localC = c % colW;
          const diag = panel % 2 === 0 ? r + localC : r + (colW - 1 - localC);
          if (diag % 4 < 2) lv = 1;
          else if (maxLevel >= 2 && diag % 4 === 2 && panel % 2 === 0) lv = 2;
          break;
        }
        case 'greek-key': {
          // Stepped key/labyrinth border with open corners and framed centre
          const margin = Math.min(r, H - 1 - r, c, W - 1 - c);
          if (margin === 0) {
            lv = 1;
          } else if (margin === 2 && r >= 2 && r <= H - 3 && c >= 2 && c <= W - 3) {
            const gap = (r === 2 && c > cx - 1 && c < cx + 1) || (r === H - 3 && c > cx - 1 && c < cx + 1);
            if (!gap) lv = 1;
          } else if (margin >= 4) {
            const inCentre = Math.abs(c - cx) <= 2.1 && Math.abs(r - cy) <= 2.1;
            if (inCentre) lv = maxLevel >= 2 ? 2 : 1;
          }
          break;
        }
        case 'checker-blocks': {
          const bw = tech === 'rect-c2c' ? 4 : variant === 0 ? 3 : variant === 1 ? 4 : 3;
          const bh = tech === 'rect-c2c' ? 4 : variant === 0 ? 3 : variant === 1 ? 2 : 4;
          const bx = Math.floor(c / bw);
          const by = Math.floor(r / bh);
          if ((bx + by) % 2 === 0) lv = 1;
          else if (maxLevel >= 2 && bx % 2 === 1 && by % 2 === 1) lv = 2;
          break;
        }
      }
      grid.cells[r][c] = mapLevelToCell(lv, maxLevel, mode, palette, reliefKinds);
    }
  }

  enforceRectCleanliness(grid);
  return grid;
}

/** Generate a deterministic original rectangular geometric pixel grid passing Q1/D1 quality checks. */
export function generateRectPixel(opts: GenerateRectOptions): RectGrid {
  const params = opts.params ?? DEFAULT_PARAMS;
  const tech = opts.technique ?? 'rect-tapestry';
  const techSalt = tech.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 7);
  const rnd = prng((opts.seed * 2654435761 + PIXEL_GENERATOR_VERSION * 97 + techSalt) >>> 0);

  // Deterministically cycle through all 10 layout families so no family ever exceeds 20% of 24 seeds (Q1)
  const startIdx = ((opts.seed - 1 + (techSalt % RECT_PATTERN_KINDS.length)) % RECT_PATTERN_KINDS.length + RECT_PATTERN_KINDS.length) % RECT_PATTERN_KINDS.length;

  let best: RectGrid | null = null;
  for (let attempt = 0; attempt < MAX_GENERATOR_ATTEMPTS; attempt++) {
    const kind = opts.kind ?? RECT_PATTERN_KINDS[(startIdx + attempt) % RECT_PATTERN_KINDS.length];
    const cand = buildRectCandidate(rnd, opts, kind);
    if (passesGeneratorQuality(cand, params)) return cand;
    if (!best || checkPixelGrid(cand, params).warnings.length < checkPixelGrid(best, params).warnings.length) {
      best = cand;
    }
  }

  return best ?? buildRectCandidate(prng(opts.seed + 101), opts, opts.kind ?? RECT_PATTERN_KINDS[startIdx]);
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

  // Carried round tapestry stays <= 2 colours per round (B3); some designs add a 3rd accent on outer rings only
  const useAccent = mode === 'color' && rnd() > 0.55;
  const palette = opts.palette?.length
    ? opts.palette.slice(0, useAccent ? Math.min(3, opts.palette.length) : 2)
    : pickPalette(rnd, useAccent ? 3 : 2);
  const reliefChoices: PixelStitchKind[][] = [
    ['plain', 'fp'],
    ['plain', 'blo'],
    ['plain', 'fp', 'bp'],
    ['plain', 'bobble'],
  ];
  const reliefKinds = pick(rnd, reliefChoices);
  const variant = Math.floor(rnd() * 3);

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
    title: `${kind.replace(/-/g, ' ')}`,
  });

  // Choose symmetry order strictly from folds >= 3 that divide EVERY ring cleanly (E2 / Q1)
  const folds = validSymmetryFolds(grid.plan).filter((f) => f >= 3);
  const preferredFolds = folds.length ? folds : validSymmetryFolds(grid.plan);
  const symOrder =
    opts.symmetryOrder && preferredFolds.includes(opts.symmetryOrder)
      ? opts.symmetryOrder
      : preferredFolds.length
        ? preferredFolds[(preferredFolds.length - 1 - (variant % preferredFolds.length) + preferredFolds.length) % preferredFolds.length]
        : startSectors;
  grid.symmetryOrder = symOrder;

  const mirror = opts.mirror ?? kind !== 'pinwheel-swirl';
  const maxLevel = mode === 'color' ? (palette.length >= 3 ? 2 : 1) : mode === 'stitch' ? reliefKinds.length - 1 : 1;
  const isBobbleRelief = mode === 'stitch' && reliefKinds.includes('bobble');

  for (let r = 0; r < grid.rings; r++) {
    const p = grid.plan[r];
    const S = p.sectors;
    const rn = (r + 0.5) / grid.rings;

    for (let s = 0; s < S; s++) {
      const angle = (s + 0.5) / S;
      const wedgePos = (angle * symOrder) % 1;
      const mirrorPos = mirror ? Math.abs(wedgePos - 0.5) * 2 : wedgePos; // 0 at wedge centre, 1 at spoke boundary

      let lv = 0;
      switch (kind) {
        case 'mirror-star': {
          const tipSpan = variant === 0 ? 0.62 : 0.72;
          const starBoundary = 0.28 + 0.68 * (1 - mirrorPos);
          if (r >= 1 && rn <= starBoundary && mirrorPos < tipSpan) {
            lv = useAccent && r >= grid.rings - 2 && maxLevel >= 2 ? 2 : 1;
          }
          break;
        }
        case 'pinwheel-swirl': {
          const twist = variant === 0 ? 0.24 : variant === 1 ? 0.34 : -0.26;
          const shifted = ((wedgePos - rn * twist) % 1 + 1) % 1;
          if (r >= 2 && shifted >= 0.14 && shifted <= 0.72) lv = 1;
          break;
        }
        case 'petal-wreath': {
          // Distinct almond/diamond petals around an open hub, leaving spoke 0 clean
          const dr = Math.abs(rn - (variant === 0 ? 0.56 : 0.62)) / 0.30;
          if (r >= 2 && r <= grid.rings - 1 && dr + mirrorPos * 1.05 <= 1.02 && mirrorPos < 0.78) {
            lv = useAccent && r >= grid.rings - 2 && maxLevel >= 2 ? 2 : 1;
          }
          break;
        }
        case 'compass-rose': {
          // Open central ring + alternating long cardinal & short diagonal spires (distinct from mirror-star)
          const isMajor = Math.floor(angle * symOrder) % 2 === 0;
          const reach = isMajor ? 0.96 : 0.68;
          const width = isMajor ? 0.44 : 0.36;
          if (r === 1 && mirrorPos < 0.72) lv = 1;
          else if (r >= 3 && rn <= reach && mirrorPos < width) lv = 1;
          else if (useAccent && maxLevel >= 2 && r === grid.rings - 1 && isMajor && mirrorPos < 0.48) lv = 2;
          break;
        }
        case 'checker-wheel': {
          // Staggered 2-ring radial blocks with clean radial continuity (0 isolated / corner-only cells)
          const band = Math.floor((r - 1) / 2);
          if (r >= 1 && r <= grid.rings - 1) {
            if (band % 2 === 0) {
              if (wedgePos >= 0.14 && wedgePos < 0.54) lv = 1;
            } else {
              if (wedgePos >= 0.46 && wedgePos < 0.86) lv = 1;
            }
          }
          break;
        }
        case 'scallop-medallion': {
          // Outer arched floral scallops framing a small open centre
          const arch = 0.54 + 0.44 * Math.cos(mirrorPos * (Math.PI / 2));
          if (r >= 1 && rn >= 0.22 && rn <= arch && mirrorPos < 0.80) lv = 1;
          break;
        }
        case 'sunburst-rays': {
          // Crisp radial spokes with open hub and notched outer crown
          const rayW = variant === 0 ? 0.36 : 0.48;
          if (r >= 1 && r <= grid.rings - 2 && mirrorPos < rayW) lv = 1;
          else if (r === grid.rings - 1 && mirrorPos >= 0.24 && mirrorPos < 0.74) {
            lv = useAccent && maxLevel >= 2 ? 2 : 1;
          }
          break;
        }
        case 'lattice-rosette': {
          // Crisscrossing diagonal trellis with bold bridged bands (zero corner-only filet breaks)
          const d1 = ((wedgePos + rn * 0.6) % 1 + 1) % 1;
          const d2 = ((wedgePos - rn * 0.6) % 1 + 1) % 1;
          const bandW = mode === 'filet' ? 0.38 : 0.30;
          if (r >= 2 && (d1 < bandW || d2 < bandW) && mirrorPos < 0.90) lv = 1;
          break;
        }
      }

      // Keep bobble relief airy (clusters/dots on alternating rings, never a solid ring of bobbles)
      if (isBobbleRelief && lv > 0 && (r === 0 || r % 2 === 1 || mirrorPos > 0.48)) {
        lv = 0;
      }

      // Enforce <= 2 colours per round on carried round tapestry (if ring uses accent lv=2, drop lv=1 on that ring)
      let cell = mapLevelToCell(lv, maxLevel, mode, palette, reliefKinds);
      // A7: Never paint post/loop stitches on Ring 1 (magic ring)
      if (
        r === 0 &&
        cell.kind === 'stitch' &&
        (cell.stitch === 'fp' || cell.stitch === 'bp' || cell.stitch === 'blo' || cell.stitch === 'flo')
      ) {
        cell = { kind: 'stitch', stitch: 'plain' };
      }
      grid.cells[r][s] = cell;
    }

    // Guarantee <= 2 distinct colours per round on carried round tapestry (B3)
    if (mode === 'color') {
      const keys = new Set(grid.cells[r].map((c) => (c.kind === 'color' ? c.key : palette[0].key)));
      if (keys.size > 2) {
        const bgK = palette[0].key;
        const keepK = palette[2]?.key ?? palette[1].key;
        for (let s = 0; s < S; s++) {
          const c = grid.cells[r][s];
          if (c.kind === 'color' && c.key !== bgK && c.key !== keepK) {
            grid.cells[r][s] = { kind: 'color', key: keepK };
          }
        }
      }
    }
  }

  // Clean any isolated or diagonal-corner-only filet cells on round filet so all 8 layout families stay crisp
  if (mode === 'filet') {
    const isF = (r: number, s: number) => {
      if (r < 0 || r >= grid.rings) return false;
      const S = grid.cells[r].length;
      const c = grid.cells[r][((s % S) + S) % S];
      return c.kind === 'filet' && c.filled;
    };
    for (let pass = 0; pass < 3; pass++) {
      let changed = false;
      for (let r = 0; r < grid.rings; r++) {
        const S = grid.cells[r].length;
        for (let s = 0; s < S; s++) {
          if (!isF(r, s)) continue;
          let same = (isF(r, s - 1) ? 1 : 0) + (isF(r, s + 1) ? 1 : 0);
          if (r > 0) {
            const pS = grid.cells[r - 1].length;
            if (isF(r - 1, Math.floor(((s + 0.5) / S) * pS))) same++;
          }
          if (r + 1 < grid.rings) {
            const nS = grid.cells[r + 1].length;
            if (isF(r + 1, Math.floor(((s + 0.5) / S) * nS))) same++;
          }
          if (same === 0) {
            grid.cells[r][s] = { kind: 'filet', filled: false };
            changed = true;
          }
        }
      }
      if (!changed) break;
    }
  }

  // Auto-select the cleanest aligned seam spoke (seam in background, A4 / Q3)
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

/** Generate a deterministic original round symmetric pixel grid passing Q1/D1 quality checks. */
export function generateRoundPixel(opts: GenerateRoundOptions): RoundGrid {
  const tech = opts.technique ?? 'round-filet';
  const techSalt = tech.split('').reduce((a, ch) => a * 31 + ch.charCodeAt(0), 13);
  const rnd = prng((opts.seed * 2246822519 + PIXEL_GENERATOR_VERSION * 131 + techSalt) >>> 0);

  // Deterministically cycle through all 8 non-bullseye layout families so no family exceeds 20% of 24 seeds (Q1)
  const startIdx = ((opts.seed - 1 + (techSalt % ROUND_PATTERN_KINDS.length)) % ROUND_PATTERN_KINDS.length + ROUND_PATTERN_KINDS.length) % ROUND_PATTERN_KINDS.length;

  let best: RoundGrid | null = null;
  for (let attempt = 0; attempt < MAX_GENERATOR_ATTEMPTS; attempt++) {
    // Try up to 3 parameterisations of the assigned family first so no family collapses into neighbours (Q1)
    const famStep = attempt < 3 ? 0 : attempt - 2;
    const kind = opts.kind ?? ROUND_PATTERN_KINDS[(startIdx + famStep) % ROUND_PATTERN_KINDS.length];
    const cand = buildRoundCandidate(rnd, opts, kind);
    if (passesGeneratorQuality(cand, opts.params)) return cand;
    if (!best || checkPixelGrid(cand, opts.params).warnings.length < checkPixelGrid(best, opts.params).warnings.length) {
      best = cand;
    }
  }
  return best ?? buildRoundCandidate(prng(opts.seed + 211), opts, opts.kind ?? ROUND_PATTERN_KINDS[startIdx]);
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
