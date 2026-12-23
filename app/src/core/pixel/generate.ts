/**
 * Seeded generators of original geometric pixel crochet designs (Round 3 Q1 / D1).
 *
 * Pure geometry only (lattices, chevrons, herringbone, meander borders, medallions, rotational C_n
 * and mirror D_n round motifs). No religious/sacred imagery, no flags, no trademarks or characters.
 *
 * Quality & variety guarantees (Q1, round-3 fix 1):
 * - 10 rectangular and 8 round layout families. Each block of consecutive seeds visits every family
 *   once in a seeded shuffled order (so families stay evenly used), and every family draws its
 *   proportions (tile sizes, offsets, widths, twist, symmetry order, centre motif...) from a hash of
 *   the seed, so seeds of one family give visibly different pictures, not one fixed picture per family;
 * - Plain bullseyes / mostly plain rounds and rect plaids / checkerboards / bare frames (3 or fewer
 *   distinct row and column patterns) are rejected by `passesGeneratorQuality` and redrawn;
 * - Round relief never fills entire rings with bobbles/popcorns/puffs and keeps Ring 1 plain;
 * - Zero isolated 1-cell speckles in colourwork/filet, zero corner-only filet blocks, carried
 *   tapestry stays <= 2 colours per row/round, and join seam is placed on the cleanest aligned spoke.
 *
 * Follows the `core/generate` seed contract (decision 65):
 * - Deterministic per seed within one generator version (`PIXEL_GENERATOR_VERSION`);
 * - Saved designs store pattern text, never seeds.
 */
import { MOSAIC_GENERATOR_VERSION, MOSAIC_KINDS, mosaicCandidate } from './mosaicDesigns';
import { PALETTES, paletteFrom, type PaletteColor } from '../blanket/colors';
import { prng } from '../generate/random';
import { paramSetById, type ParamSet } from '../params';
import { checkPixelGrid } from './checks';
import { hexToRgb, luminance } from './image';
import { strongestPair } from './mosaic';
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

export const PIXEL_GENERATOR_VERSION = 3;

export type RectPatternKind =
  | 'diamond-lattice'
  | 'chevron'
  | 'stepped-border'
  | 'nested-medallion'
  | 'windowpane'
  | 'hourglass-tiles'
  | 'geometric-arch'
  | 'herringbone'
  | 'greek-key'
  | 'stepped-blocks';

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
  'windowpane',
  'hourglass-tiles',
  'geometric-arch',
  'herringbone',
  'greek-key',
  'stepped-blocks',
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

/** Plain-English names of the layout families, used in generated titles (never the internal id). */
export const PATTERN_LABELS: Readonly<Record<RectPatternKind | RoundPatternKind, string>> = {
  'diamond-lattice': 'Diamond lattice',
  chevron: 'Chevron',
  'stepped-border': 'Stepped border',
  'nested-medallion': 'Nested medallion',
  windowpane: 'Windowpane',
  'hourglass-tiles': 'Hourglass',
  'geometric-arch': 'Arches',
  herringbone: 'Herringbone',
  'greek-key': 'Greek key',
  'stepped-blocks': 'Stepped blocks',
  'mirror-star': 'Star',
  'pinwheel-swirl': 'Pinwheel',
  'petal-wreath': 'Petal wreath',
  'compass-rose': 'Compass',
  'checker-wheel': 'Checker wheel',
  'scallop-medallion': 'Scallop medallion',
  'sunburst-rays': 'Sunburst',
  'lattice-rosette': 'Lattice rosette',
};

const TECHNIQUE_NOUNS: Readonly<Record<PixelTechnique, string>> = {
  'rect-tapestry': 'tapestry panel',
  'rect-c2c': 'corner-to-corner square',
  'rect-mosaic': 'mosaic',
  'rect-filet': 'filet panel',
  'rect-relief': 'textured panel',
  'round-tapestry': 'tapestry mat',
  'round-filet': 'filet doily',
  'round-relief': 'textured mat',
};

/** A readable title for a generated design, e.g. "Chevron filet panel" (W5 / step 6: never a raw id). */
export function generatedDesignTitle(kind: RectPatternKind | RoundPatternKind, technique: PixelTechnique, square = false): string {
  let noun = TECHNIQUE_NOUNS[technique];
  if (square && (technique === 'rect-tapestry' || technique === 'rect-filet' || technique === 'rect-relief')) {
    noun = noun.replace(/panel$/, 'square');
  }
  return `${PATTERN_LABELS[kind]} ${noun}`;
}

/** 32-bit avalanche mix (murmur3 finaliser): neighbouring seeds give unrelated parameter streams. */
function mix32(x: number): number {
  let h = x >>> 0;
  h ^= h >>> 16;
  h = Math.imul(h, 0x7feb352d);
  h ^= h >>> 15;
  h = Math.imul(h, 0x846ca68b);
  h ^= h >>> 16;
  return h >>> 0;
}

/** Seeded hash of a design seed with a salt (technique, purpose). */
export function pixelSeedHash(seed: number, salt: number): number {
  return mix32(mix32((Math.floor(seed) | 0) ^ 0x9e3779b9) ^ mix32(salt >>> 0));
}

/**
 * The layout family for a seed: seeds are taken in blocks as long as the family list, and each block
 * visits every family once in a seeded shuffled order. Every family still shows up equally often
 * (at most 3 times in 24 consecutive rect seeds, 4 in 24 round seeds), but the order is not a fixed
 * rotation, so seed n and seed n + 10 are not the same family-with-the-same-parameters.
 */
function familyForSeed<K>(seed: number, salt: number, kinds: readonly K[]): K {
  const n = kinds.length;
  const s = Math.floor(seed) - 1;
  const block = Math.floor(s / n);
  const pos = ((s % n) + n) % n;
  const order = kinds.map((_, i) => i);
  const rnd = prng(pixelSeedHash(block, salt ^ 0x51ed27));
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [order[i], order[j]] = [order[j], order[i]];
  }
  return kinds[order[pos]];
}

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
export const MAX_GENERATOR_ATTEMPTS = 12;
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

/** Two shades of one palette that stand well apart, either of them first. */
function mosaicPalette(rnd: () => number): PaletteColor[] {
  const light = (hex: string) => luminance(hexToRgb(hex));
  const pairs = PALETTES.map((p) => strongestPair(p.colors)).filter(([a, b]) => Math.abs(light(a.hex) - light(b.hex)) > 90);
  const pair = pick(rnd, pairs);
  return paletteFrom(rnd() < 0.5 ? pair : [...pair].reverse());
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

/** Generated round designs keep the share of plain (one-colour, one-stitch) rounds below this. */
export const GENERATOR_MAX_UNIFORM_RING_SHARE_SURPRISE = 0.5;

/** Share of a round grid's rings that are one plain colour / stitch all the way round. */
export function uniformRingShare(grid: RoundGrid): number {
  let uniform = 0;
  for (const row of grid.cells) {
    if (row.length && row.every((c) => cellKey(c) === cellKey(row[0]))) uniform++;
  }
  return grid.rings > 0 ? uniform / grid.rings : 0;
}

/**
 * True for "filler" rect pictures: plaids, checkerboards, stripes and bare frames, i.e. pictures
 * with at most 3 distinct row patterns and at most 3 distinct column patterns (foreground mask).
 */
export function isSeparableFiller(grid: RectGrid): boolean {
  const bg = grid.mode === 'filet' ? 'f:0' : grid.mode === 'stitch' ? 's:plain' : `c:${grid.palette[0]?.key ?? 'A'}`;
  const rows = new Set<string>();
  const cols = new Set<string>();
  for (let r = 0; r < grid.height; r++) rows.add(grid.cells[r].map((c) => (cellKey(c) === bg ? 0 : 1)).join(''));
  for (let c = 0; c < grid.width; c++) {
    let s = '';
    for (let r = 0; r < grid.height; r++) s += cellKey(grid.cells[r][c]) === bg ? 0 : 1;
    cols.add(s);
  }
  return rows.size <= 3 && cols.size <= 3;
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
    // Generated designs go further: at least half the rounds must carry the motif, not a plain ring
    if (uniformRingShare(grid) >= GENERATOR_MAX_UNIFORM_RING_SHARE_SURPRISE) return false;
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

  // Rect: reject bare plaids, checkerboards and frames (3 or fewer distinct row and column patterns)
  if (grid.shape === 'rect' && isSeparableFiller(grid)) return false;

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

/** Seeded parameter helpers over one random stream. */
function draws(rnd: () => number) {
  return {
    u: (a: number, b: number) => a + rnd() * (b - a),
    ri: (a: number, b: number) => a + Math.floor(rnd() * (Math.max(a, b) - a + 1)),
    chance: (p: number) => rnd() < p,
  };
}

const mod = (a: number, n: number) => ((a % n) + n) % n;

/**
 * The 5 × 6 Greek key (meander) hook: a line that runs along the base, up the far side, back across
 * the top and spirals in. Repeated with one open column between hooks and a shared base line, it
 * reads as the classic running key border.
 */
const GREEK_KEY_HOOK: readonly string[] = [
  '#####.', // top (row 0 of the band, nearest the centre)
  '....#.',
  '###.#.',
  '#...#.',
  '######', // base line, continuous along the band
];

/** Which family a "level" picture is drawn from, as a function of (row, col) on a W × H grid. */
type LevelFn = (r: number, c: number) => number;

function rectLevelFn(
  kind: RectPatternKind,
  rnd: () => number,
  W: number,
  H: number,
  maxLevel: number,
  tech: string,
): LevelFn {
  const { u, ri, chance } = draws(rnd);
  const cx = (W - 1) / 2;
  const cy = (H - 1) / 2;
  const acc = (yes: boolean) => (yes && maxLevel >= 2 ? 2 : 1);
  const minBlock = tech === 'rect-c2c' ? 2 : 1;

  switch (kind) {
    case 'diamond-lattice': {
      // Tiled diamonds: seeded tile size, offset, half-drop, outline weight and solid core
      const px = ri(5, Math.max(6, Math.min(W, 12)));
      const py = chance(0.5) ? px : ri(5, Math.max(6, Math.min(H, 12)));
      const ox = ri(0, px - 1);
      const oy = ri(0, py - 1);
      const halfDrop = chance(0.4);
      const hx = (px - 1) / 2;
      const hy = (py - 1) / 2;
      const stroke = (chance(0.6) ? 1.1 : 2.1) / Math.max(1, Math.min(hx, hy));
      const core = chance(0.55) ? u(0.15, 0.5) : 0;
      const ringOnly = chance(0.5);
      return (r, c) => {
        const cc = c + ox;
        let rr = r + oy;
        if (halfDrop && mod(Math.floor(cc / px), 2) === 1) rr += Math.floor(py / 2);
        const d = Math.abs(mod(cc, px) - hx) / Math.max(0.5, hx) + Math.abs(mod(rr, py) - hy) / Math.max(0.5, hy);
        if (d <= core) return acc(true);
        if (ringOnly ? d >= 1 - stroke && d <= 1 + 0.01 : d <= 1 + 0.01 && d >= 1 - stroke * 2.2) return 1;
        return 0;
      };
    }
    case 'chevron': {
      const halfW = ri(3, 7);
      const period = ri(4, 8);
      const thick = ri(2, Math.max(2, period - 2));
      const phase = ri(0, period - 1);
      const shift = ri(0, 2 * halfW - 1);
      const vertical = chance(0.35);
      const saw = chance(0.2);
      const accentRow = chance(0.5);
      return (r0, c0) => {
        const [r, c] = vertical ? [c0, r0] : [r0, c0];
        const x = mod(c + shift, 2 * halfW);
        const z = saw ? x : Math.floor(Math.abs(x - (halfW - 0.5)));
        const band = mod(r + z + phase, period);
        if (band < thick) return 1;
        if (accentRow && band === thick && maxLevel >= 2) return 2;
        return 0;
      };
    }
    case 'stepped-border': {
      // A stepped (cut-corner) frame round a seeded centre motif
      const m0 = ri(0, 1);
      const bt = ri(1, 2);
      const step = ri(1, 3);
      const motif = pick(rnd, ['cross', 'diamond', 'saltire', 'octagon', 'ring'] as const);
      const size = u(0.45, 0.85);
      const arm = u(0.18, 0.34);
      const ix = Math.max(1, cx - m0 - bt - 1);
      const iy = Math.max(1, cy - m0 - bt - 1);
      return (r, c) => {
        const mr = Math.min(r, H - 1 - r) - m0;
        const mc = Math.min(c, W - 1 - c) - m0;
        if (mr < 0 || mc < 0) return 0;
        const k = Math.min(mr, mc);
        const corner = mr < step + bt && mc < step + bt;
        const onFrame = corner ? mr + mc >= step && mr + mc < step + bt : k < bt;
        if (onFrame) return 1;
        const nx = (c - cx) / ix;
        const ny = (r - cy) / iy;
        const ax = Math.abs(nx);
        const ay = Math.abs(ny);
        if (Math.max(ax, ay) > 1) return 0;
        let inside = false;
        if (motif === 'cross') inside = (ax < arm || ay < arm) && Math.max(ax, ay) <= size;
        else if (motif === 'diamond') inside = ax + ay <= size;
        else if (motif === 'saltire') inside = Math.abs(ax - ay) < arm * 1.3 && Math.max(ax, ay) <= size;
        else if (motif === 'octagon') inside = Math.max(ax, ay, (ax + ay) * 0.72) <= size;
        else inside = ax + ay <= size && ax + ay >= size - arm * 1.6;
        return inside ? acc(ax + ay < size * 0.35) : 0;
      };
    }
    case 'nested-medallion': {
      // Concentric bands (square, diamond or octagon) of seeded widths: always at least two outlines
      const blend = pick(rnd, [0, 1, 0.55] as const);
      const bands: number[] = [];
      let total = 0;
      const nb = ri(4, 7);
      for (let i = 0; i < nb; i++) {
        const w = u(0.6, 1.6);
        bands.push(w);
        total += w;
      }
      const centreOn = chance(0.5);
      const reach = u(0.8, 1.0);
      const sx = Math.max(1, cx);
      const sy = Math.max(1, cy);
      return (r, c) => {
        const ax = Math.abs(c - cx) / sx;
        const ay = Math.abs(r - cy) / sy;
        const d = (1 - blend) * Math.max(ax, ay) + blend * ((ax + ay) * 0.75);
        if (d > reach) return 0;
        let acc0 = 0;
        for (let i = 0; i < bands.length; i++) {
          acc0 += (bands[i] / total) * reach;
          if (d <= acc0) return (i % 2 === 0) === centreOn ? (i === 0 ? acc(true) : 1) : 0;
        }
        return 0;
      };
    }
    case 'windowpane': {
      // Thin crossing bars with a seeded motif in every pane (not a bare plaid)
      const px = ri(6, Math.max(7, Math.min(10, W - 2)));
      const py = chance(0.5) ? px : ri(6, Math.max(7, Math.min(10, H - 2)));
      const bw = ri(1, 2);
      const ox = ri(0, px - 1);
      const oy = ri(0, py - 1);
      const motif = pick(rnd, ['diamond', 'dot', 'cross'] as const);
      const ms = u(0.45, 0.75);
      return (r, c) => {
        const xr = mod(c + ox, px);
        const yr = mod(r + oy, py);
        const hBar = yr < bw;
        const vBar = xr < bw;
        if (hBar && vBar) return acc(true);
        if (hBar || vBar) return 1;
        const hx = (px - bw - 1) / 2;
        const hy = (py - bw - 1) / 2;
        const ax = Math.abs(xr - bw - hx) / Math.max(1, hx);
        const ay = Math.abs(yr - bw - hy) / Math.max(1, hy);
        if (motif === 'diamond' && ax + ay <= ms + 0.3) return acc(true);
        if (motif === 'dot' && Math.max(ax, ay) <= ms) return acc(true);
        if (motif === 'cross' && (ax < 0.4 || ay < 0.4) && Math.max(ax, ay) <= ms + 0.3) return acc(true);
        return 0;
      };
    }
    case 'hourglass-tiles': {
      const nx = ri(1, W >= 16 ? 3 : 2);
      const ny = ri(1, H >= 14 ? 2 : 1);
      const tw = W / nx;
      const th = H / ny;
      const waist = u(0.05, 0.3);
      const flare = u(0.7, 1.05);
      const turned = chance(0.4);
      const hollow = chance(0.35);
      const accentHalf = chance(0.5);
      return (r, c) => {
        let x = ((c + 0.5) % tw) / tw - 0.5;
        let y = ((r + 0.5) % th) / th - 0.5;
        if (turned) [x, y] = [y, x];
        const half = (waist + (flare - waist) * Math.abs(y) * 2) / 2;
        const inside = Math.abs(x) <= half;
        if (!inside) return 0;
        if (hollow && Math.abs(x) <= half - 0.18 && Math.abs(y) < 0.42) return 0;
        return accentHalf && y > 0 ? acc(true) : 1;
      };
    }
    case 'geometric-arch': {
      // An arcade of 1–3 pointed or round arches with an open doorway, seeded proportions
      const n = ri(1, W >= 15 ? 3 : 2);
      const aw = W / n;
      const peak = u(0.82, 1.0);
      const curve = u(0.35, 0.75);
      const pointed = chance(0.45);
      const door = u(0.32, 0.55);
      const wall = u(0.16, 0.28);
      const base = chance(0.5);
      const flip = chance(0.3);
      return (r0, c) => {
        const r = flip ? H - 1 - r0 : r0;
        const x = (((c + 0.5) % aw) / aw - 0.5) * 2; // -1..1 inside one arch
        const y = (r + 0.5) / H; // 0 bottom .. 1 top
        const shape = (t: number) => (pointed ? 1 - Math.abs(t) : 1 - t * t);
        const outerTop = peak - curve * (1 - shape(x));
        const innerTop = outerTop - wall;
        if (base && r < 1) return 1;
        if (y > outerTop) return 0;
        if (Math.abs(x) < door && y < innerTop) return y < 0.2 && Math.abs(x) < door * 0.35 ? acc(true) : 0;
        return 1;
      };
    }
    case 'herringbone': {
      const colW = ri(3, 7);
      const period = ri(3, 6);
      const thick = ri(minBlock === 2 || tech === 'rect-filet' ? 2 : 1, Math.max(2, period - 1));
      const phase = ri(0, period - 1);
      const across = chance(0.4);
      const accentPanel = chance(0.5);
      return (r0, c0) => {
        const [r, c] = across ? [c0, r0] : [r0, c0];
        const panel = Math.floor(c / colW);
        const lc = c % colW;
        const diag = panel % 2 === 0 ? r + lc : r + (colW - 1 - lc);
        if (mod(diag + phase, period) < thick) return accentPanel && panel % 2 === 1 ? acc(true) : 1;
        return 0;
      };
    }
    case 'greek-key': {
      // Running Greek key bands top and bottom (or one band through the middle on short grids),
      // with a seeded centre motif between them
      const P = GREEK_KEY_HOOK[0].length;
      const BH = GREEK_KEY_HOOK.length;
      const phase = ri(0, P - 1);
      const mirrored = chance(0.5);
      const gap = ri(0, 1);
      const twoBands = H >= 2 * (BH + gap) + 3;
      const motif = pick(rnd, ['diamond', 'bar', 'none'] as const);
      const ms = u(0.45, 0.95);
      const keyAt = (rowInBand: number, c: number): boolean => {
        let x = mod(c + phase, P);
        if (mirrored) x = P - 1 - x;
        return GREEK_KEY_HOOK[rowInBand][x] === '#';
      };
      return (r, c) => {
        if (twoBands) {
          if (r >= gap && r < gap + BH) return keyAt(r - gap, c) ? 1 : 0; // bottom band: base outward
          const rt = H - 1 - r;
          if (rt >= gap && rt < gap + BH) return keyAt(rt - gap, c) ? 1 : 0;
          const iy = (H - 2 * (gap + BH)) / 2;
          const ny = Math.abs(r - cy) / Math.max(1, iy);
          const nx = Math.abs(c - cx) / Math.max(1, cx - 1);
          if (motif === 'diamond' && nx + ny <= ms) return acc(nx + ny < ms * 0.4);
          if (motif === 'bar' && ny <= 0.35 && nx <= ms) return acc(true);
          return 0;
        }
        const start = Math.floor((H - BH) / 2);
        if (r >= start && r < start + BH) return keyAt(r - start, c) ? 1 : 0;
        return 0;
      };
    }
    case 'stepped-blocks': {
      // Blocks that step sideways each band: a staircase check rather than a plain checkerboard
      const bw = ri(Math.max(2, minBlock), 5);
      const bh = ri(Math.max(2, minBlock), 5);
      const stepBy = ri(1, Math.max(1, bw - 1));
      const zig = chance(0.4);
      const ox = ri(0, 2 * bw - 1);
      const accentEvery = chance(0.5) ? ri(2, 3) : 0;
      return (r, c) => {
        const band = Math.floor(r / bh);
        const off = zig ? (band % 4 < 2 ? band % 4 : 4 - (band % 4)) * stepBy : band * stepBy;
        const bx = Math.floor((c + ox + off) / bw);
        if (mod(bx, 2) !== 0) return 0;
        return accentEvery && mod(bx / 2 + band, accentEvery) === 0 ? acc(true) : 1;
      };
    }
  }
}

/**
 * Whole-picture similarity of two grids in `[0, 1]`, after allowing for colour relabelling (a
 * one-to-one swap of colours / stitches / filled-open) and for the picture's own symmetries: the
 * best share of identical cells over horizontal & vertical flips (rect) or over rotations and a
 * mirror (round, each round sampled at 48 angles). Grids of different sizes or shapes score 0.
 * Two generated designs scoring >= 0.95 are near-duplicates (step 1 of the round-3 fixes).
 */
export function gridPictureSimilarity(a: PixelGrid, b: PixelGrid): number {
  const agree = (x: string[], y: string[]): number => {
    const table = new Map<string, number>();
    for (let i = 0; i < x.length; i++) {
      const k = `${x[i]}\u0000${y[i]}`;
      table.set(k, (table.get(k) ?? 0) + 1);
    }
    const pairs = [...table.entries()].sort((p, q) => q[1] - p[1]);
    const usedX = new Set<string>();
    const usedY = new Set<string>();
    let same = 0;
    for (const [k, n] of pairs) {
      const [kx, ky] = k.split('\u0000');
      if (usedX.has(kx) || usedY.has(ky)) continue;
      usedX.add(kx);
      usedY.add(ky);
      same += n;
    }
    return x.length ? same / x.length : 1;
  };
  if (a.shape === 'rect' && b.shape === 'rect') {
    if (a.width !== b.width || a.height !== b.height) return 0;
    const la = a.cells.flatMap((row) => row.map(cellKey));
    let best = 0;
    for (const fx of [false, true]) {
      for (const fy of [false, true]) {
        const lb: string[] = [];
        for (let r = 0; r < a.height; r++) {
          for (let c = 0; c < a.width; c++) {
            lb.push(cellKey(b.cells[fy ? a.height - 1 - r : r][fx ? a.width - 1 - c : c]));
          }
        }
        best = Math.max(best, agree(la, lb));
      }
    }
    return best;
  }
  if (a.shape === 'round' && b.shape === 'round') {
    if (a.rings !== b.rings) return 0;
    const A = 48;
    const sample = (g: RoundGrid) =>
      g.cells.flatMap((row) => Array.from({ length: A }, (_, k) => cellKey(row[Math.floor(((k + 0.5) / A) * row.length)])));
    const la = sample(a);
    const sb = sample(b);
    let best = 0;
    for (const flip of [false, true]) {
      for (let shift = 0; shift < A; shift++) {
        const lb: string[] = [];
        for (let r = 0; r < a.rings; r++) {
          for (let k = 0; k < A; k++) {
            const kk = flip ? A - 1 - ((k + shift) % A) : (k + shift) % A;
            lb.push(sb[r * A + kk]);
          }
        }
        best = Math.max(best, agree(la, lb));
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
    title: generatedDesignTitle(kind, tech, W === H),
  });

  const maxLevel = mode === 'color' ? palette.length - 1 : mode === 'stitch' ? reliefKinds.length - 1 : 1;
  const level = rectLevelFn(kind, rnd, W, H, maxLevel, tech);

  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      grid.cells[r][c] = mapLevelToCell(level(r, c), maxLevel, mode, palette, reliefKinds);
    }
  }

  enforceRectCleanliness(grid);
  return grid;
}

/** Generate a deterministic original rectangular geometric pixel grid passing Q1/D1 quality checks. */
export function generateRectPixel(opts: GenerateRectOptions): RectGrid {
  const params = opts.params ?? DEFAULT_PARAMS;
  const tech = opts.technique ?? 'rect-tapestry';
  const techSalt = tech.split('').reduce((a, ch) => (Math.imul(a, 31) + ch.charCodeAt(0)) >>> 0, 7);
  const rnd = prng(pixelSeedHash(opts.seed, techSalt + PIXEL_GENERATOR_VERSION * 97));
  const assigned = opts.kind ?? familyForSeed(opts.seed, techSalt, RECT_PATTERN_KINDS);
  const startIdx = RECT_PATTERN_KINDS.indexOf(assigned);

  let best: RectGrid | null = null;
  let bestWarn = Infinity;
  for (let attempt = 0; attempt < MAX_GENERATOR_ATTEMPTS; attempt++) {
    // Up to 6 fresh parameter draws of the assigned family before falling back to its neighbours
    const famStep = attempt < 6 ? 0 : attempt - 5;
    const kind = opts.kind ?? RECT_PATTERN_KINDS[(startIdx + famStep) % RECT_PATTERN_KINDS.length];
    const cand = buildRectCandidate(rnd, opts, kind);
    if (passesGeneratorQuality(cand, params)) return cand;
    const w = checkPixelGrid(cand, params).warnings.length;
    if (!best || w < bestWarn) {
      best = cand;
      bestWarn = w;
    }
  }

  return best ?? buildRectCandidate(prng(opts.seed + 101), opts, assigned);
}

/**
 * Level of one round cell from its ring position `rn` (0 centre .. 1 rim), ring index `r`, and its
 * place inside one symmetry wedge: `a` (0..1 across the wedge) and `m` (0 on the wedge's mirror line,
 * 1 at its edge). Every family draws its proportions from the seed.
 */
type RoundLevelFn = (r: number, rn: number, a: number, m: number) => number;

function roundLevelFn(
  kind: RoundPatternKind,
  rnd: () => number,
  rings: number,
  accent: boolean,
): RoundLevelFn {
  const { u, ri, chance } = draws(rnd);
  const outer = rings - 1;
  const hub = chance(0.35) ? 1 : 0; // a solid centre on some designs
  const lv = (r: number) => (accent && r >= rings - 2 ? 2 : 1);

  switch (kind) {
    case 'mirror-star': {
      const r0 = u(0.05, 0.3);
      const reach = u(0.8, 1.05);
      const w0 = u(0.5, 0.9);
      const gamma = u(0.6, 1.5);
      const hollow = chance(0.3);
      const dots = chance(0.45);
      return (r, rn, _a, m) => {
        if (r === 0) return hub;
        const t = (rn - r0) / Math.max(0.05, reach - r0);
        if (t >= 0 && t <= 1) {
          const half = w0 * Math.pow(1 - t, gamma);
          if (m <= half && !(hollow && m < half - 0.35 && t > 0.15 && t < 0.75)) return lv(r);
        }
        if (dots && r >= outer - 1 && m >= 0.7) return lv(r);
        return 0;
      };
    }
    case 'pinwheel-swirl': {
      // Curved blades: each blade leans further round the circle the further out it goes
      const twist = u(0.45, 0.9) * (chance(0.5) ? 1 : -1);
      const blade = u(0.32, 0.55);
      const start = ri(1, 2);
      const taper = chance(0.5);
      const rim = chance(0.3);
      return (r, rn, a) => {
        if (r === 0) return hub;
        if (rim && r === outer) return mod(a * 2, 1) < 0.5 ? 1 : 0;
        if (r < start) return 0;
        const shifted = mod(a - rn * twist, 1);
        const w = taper ? blade * (0.55 + 0.6 * rn) : blade;
        return shifted < w ? lv(r) : 0;
      };
    }
    case 'petal-wreath': {
      // Almond petals radiating from a ring: pointed at both ends, widest in the middle
      const rc = u(0.45, 0.62);
      const hl = u(0.3, 0.45);
      const w = u(0.4, 0.8);
      const double = chance(0.3);
      const rimDots = chance(0.45);
      return (r, rn, a, m) => {
        if (r === 0) return hub;
        const mm = double ? Math.abs(mod(a * 2, 1) - 0.5) * 2 : m;
        const t = (rn - rc) / hl;
        if (Math.abs(t) < 1 && mm <= w * Math.cos((Math.PI / 2) * Math.abs(t)) * (1 - 0.25 * Math.abs(t))) return lv(r);
        if (rimDots && r === outer && m >= 0.6) return lv(r);
        return 0;
      };
    }
    case 'compass-rose': {
      // Pointed spikes, long and short alternating, narrowing to a point at their tips
      const longReach = u(0.85, 1.05);
      const shortReach = u(0.5, 0.75);
      const wLong = u(0.75, 1.0);
      const wShort = u(0.55, 0.85);
      const r0 = u(0.05, 0.25);
      const ring = chance(0.5) ? ri(1, Math.max(1, Math.floor(rings / 3))) : -1;
      return (r, rn, a) => {
        if (r === 0) return hub;
        const major = a < 0.5;
        const m2 = Math.abs(mod(a * 2, 1) - 0.5) * 2;
        const reach = major ? longReach : shortReach;
        const w = major ? wLong : wShort;
        const t = (rn - r0) / Math.max(0.05, reach - r0);
        if (t >= 0 && t <= 1 && m2 <= w * Math.pow(1 - t, 0.6)) return lv(r);
        if (r === ring) return 1;
        return 0;
      };
    }
    case 'checker-wheel': {
      const bandH = ri(1, 2);
      const segs = rings > 6 && chance(0.4) ? 2 : 1;
      const width = u(0.35, 0.5);
      const stagger = u(0.35, 0.65);
      const from = ri(1, 2);
      const off = u(0, 1);
      return (r, _rn, a) => {
        if (r === 0) return hub;
        if (r < from) return 0;
        const band = Math.floor((r - from) / bandH);
        const x = mod(a * segs + off + (band % 2) * stagger, 1);
        return x < width ? 1 : 0;
      };
    }
    case 'scallop-medallion': {
      const hole = u(0.08, 0.2);
      const base = u(0.3, 0.5);
      const lift = u(0.35, 0.55);
      const pw = u(0.6, 2.0);
      const inner = chance(0.45);
      const double = chance(0.3);
      return (r, rn, a, m) => {
        if (r === 0) return hub;
        const mm = double ? Math.abs(mod(a * 2, 1) - 0.5) * 2 : m;
        const edge = base + lift * Math.pow(Math.cos((mm * Math.PI) / 2), pw);
        if (rn < hole || rn > edge) return 0;
        if (inner && rn < edge - 0.3 && rn > hole + 0.12 && mm < 0.5) return 0;
        return lv(r);
      };
    }
    case 'sunburst-rays': {
      const rayW = u(0.25, 0.5);
      const flare = u(-0.2, 0.35);
      const start = ri(1, 2);
      const end = u(0.78, 1.0);
      const crown = chance(0.6);
      const crownW = u(0.35, 0.7);
      const two = chance(0.3);
      return (r, rn, a, m) => {
        if (r === 0) return hub;
        const mm = two ? Math.abs(mod(a * 2, 1) - 0.5) * 2 : m;
        if (r >= start && rn <= end && mm < rayW * (1 + flare * (rn - 0.5))) return lv(r);
        if (crown && r === outer && m >= 1 - crownW) return lv(r);
        return 0;
      };
    }
    case 'lattice-rosette': {
      const slope = u(0.35, 1.0);
      const bandW = u(0.22, 0.4);
      const start = ri(1, 2);
      const phase = u(0, 1);
      const edge = u(0.75, 1.0);
      return (r, rn, a, m) => {
        if (r === 0) return hub;
        if (r < start || m > edge + 0.05) return 0;
        const d1 = mod(a + phase + rn * slope, 1);
        const d2 = mod(a + phase - rn * slope, 1);
        return d1 < bandW || d2 < bandW ? 1 : 0;
      };
    }
  }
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
    title: generatedDesignTitle(kind, tech),
  });

  // Symmetry order: a seeded choice among the folds >= 3 that divide EVERY ring cleanly (E2 / Q1)
  const folds = validSymmetryFolds(grid.plan).filter((f) => f >= 3);
  const anyFolds = folds.length ? folds : validSymmetryFolds(grid.plan);
  // Each wedge needs room to draw in: >= 4 cells per wedge on the outer round, and on the middle
  // round too for the families that split a wedge in two (long/short spikes, double scallops)
  const midSectors = grid.plan[Math.floor(grid.rings / 2)]?.sectors ?? startSectors;
  const outerSectors = grid.plan[grid.rings - 1]?.sectors ?? startSectors;
  const roomy = anyFolds.filter(
    (f) => outerSectors / f >= 4 && (kind !== 'compass-rose' && kind !== 'scallop-medallion' ? true : midSectors / f >= 4),
  );
  const preferredFolds = roomy.length ? roomy : anyFolds.slice(0, 1);
  const symOrder =
    opts.symmetryOrder && preferredFolds.includes(opts.symmetryOrder)
      ? opts.symmetryOrder
      : preferredFolds.length
        ? pick(rnd, preferredFolds)
        : startSectors;
  grid.symmetryOrder = symOrder;

  const mirror = opts.mirror ?? (kind === 'pinwheel-swirl' ? false : rnd() < 0.8);
  const skew = mirror ? 0 : (rnd() < 0.5 ? -1 : 1) * (0.1 + rnd() * 0.25);
  const maxLevel = mode === 'color' ? (palette.length >= 3 ? 2 : 1) : mode === 'stitch' ? reliefKinds.length - 1 : 1;
  const isBobbleRelief = mode === 'stitch' && reliefKinds.includes('bobble');
  const level = roundLevelFn(kind, rnd, grid.rings, useAccent && maxLevel >= 2);
  const rot = rnd(); // seeded rotation of the motif inside its wedge (seen when the wedge is not mirrored)

  for (let r = 0; r < grid.rings; r++) {
    const p = grid.plan[r];
    const S = p.sectors;
    const rn = (r + 0.5) / grid.rings;

    for (let s = 0; s < S; s++) {
      const angle = (s + 0.5) / S;
      const wedgePos = mod(angle * symOrder + (mirror ? 0 : rot + skew * rn), 1);
      const mirrorPos = Math.abs(wedgePos - 0.5) * 2; // 0 at wedge centre, 1 at spoke boundary

      let lv = level(r, rn, wedgePos, mirrorPos);

      // Keep bobble relief airy (clusters/dots on alternating rings, never a solid ring of bobbles)
      if (isBobbleRelief && lv > 0 && (r === 0 || r % 2 === 1 || mirrorPos > 0.48)) {
        lv = 0;
      }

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
  const techSalt = tech.split('').reduce((a, ch) => (Math.imul(a, 31) + ch.charCodeAt(0)) >>> 0, 13);
  const rnd = prng(pixelSeedHash(opts.seed, techSalt + PIXEL_GENERATOR_VERSION * 131));
  const assigned = opts.kind ?? familyForSeed(opts.seed, techSalt, ROUND_PATTERN_KINDS);
  const startIdx = ROUND_PATTERN_KINDS.indexOf(assigned);

  let best: RoundGrid | null = null;
  let bestWarn = Infinity;
  for (let attempt = 0; attempt < MAX_GENERATOR_ATTEMPTS; attempt++) {
    // Up to 6 fresh parameter draws of the assigned family before falling back to its neighbours
    const famStep = attempt < 6 ? 0 : attempt - 5;
    const kind = opts.kind ?? ROUND_PATTERN_KINDS[(startIdx + famStep) % ROUND_PATTERN_KINDS.length];
    const cand = buildRoundCandidate(rnd, opts, kind);
    if (passesGeneratorQuality(cand, opts.params)) return cand;
    const w = checkPixelGrid(cand, opts.params).warnings.length;
    if (!best || w < bestWarn) {
      best = cand;
      bestWarn = w;
    }
  }
  return best ?? buildRoundCandidate(prng(opts.seed + 211), opts, assigned);
}

/** Unified seeded generator across all 8 pixel crochet techniques (preserves optional size overrides for E4). */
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
  if (opts.technique === 'rect-mosaic') {
    const rnd = prng(pixelSeedHash(opts.seed, 0x305a1c + MOSAIC_GENERATOR_VERSION));
    return mosaicCandidate(familyForSeed(opts.seed, 0x305a1c, MOSAIC_KINDS), rnd, {
      // 40 squares between the edges hold whole repeats of 8, 10, 13 and 20
      width: opts.width ?? 42,
      height: opts.height ?? 41,
      palette: opts.palette && opts.palette.length > 1 ? opts.palette.slice(0, 2) : mosaicPalette(rnd),
    });
  }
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
