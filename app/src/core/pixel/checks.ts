/**
 * Design and physical craft checks for pixel crochet grids.
 *
 * Returns plain, serialisable metrics (including per-colour yardage estimates) and plain-language
 * warnings suitable for UI display (written in US stitch terms so the UI can pass copy through `useCopy()`).
 */
import type { FlatnessReport } from '../flatness';
import type { Pattern } from '../graph';
import { stitchParam, type ParamSet } from '../params';
import { estimateYarn, estimateYarnFromCounts, metersToYards, type YarnSpec } from '../yarn';
import {
  cellKey,
  effectiveYarnHandling,
  normalizeSeamSpoke,
  validSeamSpokes,
  type PixelGrid,
  type RectGrid,
  type RoundGrid,
  type RoundRingPlan,
  type YarnHandling,
} from './types';
import { MOSAIC_TAIL_MM, isDropStitch, mosaicEnds, mosaicProblems, mosaicRowKey } from './mosaic';

export type CheckSeverity = 'warning' | 'info';

export interface PixelCheckWarning {
  code:
    | 'CARRIED_COLORS'
    | 'LONG_FLOAT'
    | 'MANY_ENDS'
    | 'ISOLATED_CELLS'
    | 'MOSAIC_RULE'
    | 'FILET_CORNER_ONLY'
    | 'NARROW_FEATURE'
    | 'SEAM_CUTS_MOTIF'
    | 'SEAM_OFF_SPOKE'
    | 'WIDE_RELIEF'
    | 'RING1_RELIEF_FALLBACK'
    | 'ROUND_NOT_FLAT'
    | 'ROUND_TAUT_CHAINS'
    | 'ROUND_LOOSE_LOOPS'
    | 'SOLVER_NOT_CONVERGED'
    | 'ROUND_BOBBINS_IMPRACTICAL';
  severity: CheckSeverity;
  /** Plain-language message suitable for showing on screen (written in US terms). */
  message: string;
  /** Optional 1-based row or round numbers affected. */
  rows?: number[];
}

export interface ColorYarnUsage {
  key: string;
  name: string;
  hex: string;
  meters: number;
  yards: number;
  grams?: number;
}

export interface PixelCheckMetrics {
  /** Active yarn-handling method used to evaluate ends, floats, and bulk. */
  yarnHandling: YarnHandling;
  /** Maximum distinct colours appearing in a single row/round (colour grids). */
  maxColorsPerRow: number;
  /** Longest float gap in stitches (non-zero only when `yarnHandling === 'floated'`). */
  longestFloat: number;
  /** Estimated yarn ends to weave in (depends on `yarnHandling` and colour-by-ring structure). */
  estimatedEnds: number;
  /** Number of isolated 1-cell islands (no matching orthogonal/radial-angular neighbour). */
  isolatedCells: number;
  /** Filet grids: filled cells connected to other filled cells ONLY at diagonal corners. */
  filetCornerOnlyCells: number;
  /** Count of thin 1-cell foreground runs below minimum feature width (excluding full edge-to-edge lines). */
  narrowFeatures: number;
  /** For round grids: true if the effective join seam passes through non-background cells. */
  seamCutsMotif: boolean;
  /** For round grids: number of rings where the effective seam touches a foreground cell. */
  seamMotifRings: number;
  /** For round grids: recommended aligned outer-ring spoke index with fewest motif crossings. */
  suggestedSeamSpoke: number;
  /** For relief grids: count of adjacent wide texture stitches (popcorn/puff). */
  adjacentWideStitches: number;
  /** For relief grids: worst relative excess width in a single row/round (fraction, e.g. 0.14 = +14%). */
  maxReliefWidthExcess: number;
  /** For round relief grids: count of Ring 1 post/loop cells that fall back to plain stitches. */
  ring1FallbackCount: number;
  /** Count of rounds passing v0.4.4 flatness only with chains pulled taut (`slackOnly && e < 0`). */
  tautChainRounds: number;
  /** Count of rounds passing v0.4.4 flatness only with loose sagging loops (`slackOnly && e > 0`). */
  looseLoopRounds: number;
  /** Count of rounds needing firm blocking (`afterBlocking`). */
  blockingRounds: number;
  /** Estimated yarn requirement per colour (metres, yards, grams — nominal ±20% until swatch-calibrated). */
  yarnByColor: ColorYarnUsage[];
  /** Estimated total yarn metres (including allowance). */
  totalYarnMeters: number;
  /** Estimated total yarn yards (including allowance). */
  totalYarnYards: number;
  /** Whether the amounts already hold the yarn allowance (designs without colour changes), or are net. */
  yarnIncludesAllowance: boolean;
}

export interface PixelCheckReport {
  /** True only when there are zero warnings (every real craft/flatness problem blocks `ok`). */
  ok: boolean;
  metrics: PixelCheckMetrics;
  warnings: PixelCheckWarning[];
}

export interface CheckThresholds {
  /** Warn when carried/floated colours in a single row/round exceed this (default 2 -> warns at 3+; unverified). */
  maxCarriedColors?: number;
  /** Warn when a loose float spans more than this many stitches (default 7; unverified, floated mode only). */
  maxFloatLength?: number;
  /** Warn when estimated yarn ends exceed this (default 30; unverified). */
  maxEnds?: number;
  /** Minimum contiguous feature width before warning (default 2 cells). */
  minFeatureWidth?: number;
}

export const DEFAULT_CHECK_THRESHOLDS: Required<CheckThresholds> = {
  maxCarriedColors: 2,
  maxFloatLength: 7,
  maxEnds: 30,
  minFeatureWidth: 2,
};

/** Maximum absent rows before carried yarn is assumed cut and rejoined (+2 ends; unverified assumption). */
export const CARRIED_BAND_GAP_ROWS = 2;
/** Maximum absent rows before floated yarn is assumed cut and rejoined (+2 ends; unverified assumption). */
export const FLOATED_BAND_GAP_ROWS = 1;
/** Assumed extra yarn length factor per stitch width carried horizontally inside stitches (unverified). */
export const CARRIED_STRAND_WIDTH_FACTOR = 1.0;
/** Assumed extra yarn length factor per stitch width floated loosely across the back (unverified ease). */
export const FLOATED_STRAND_WIDTH_FACTOR = 1.08;
/** Relative relief row width expansion limit (+10%) before warning (unverified heuristic). */
export const MAX_RELIEF_WIDTH_EXCESS = 0.1;

/** Determine the most frequent cell key (used as the background value for motif/seam checks). */
export function backgroundKeyOf(grid: PixelGrid): string {
  if (grid.mode === 'filet') return 'f:0';
  if (grid.mode === 'stitch') return 's:plain';
  const counts = new Map<string, number>();
  for (const row of grid.cells) {
    for (const c of row) {
      const k = cellKey(c);
      counts.set(k, (counts.get(k) ?? 0) + 1);
    }
  }
  let best = grid.palette[0] ? `c:${grid.palette[0].key}` : 'c:A';
  let bestN = -1;
  for (const [k, n] of counts) {
    if (n > bestN) {
      bestN = n;
      best = k;
    }
  }
  return best;
}

/** Count 4-connected colour regions (for bobbin/intarsia end counting). */
function rectColorIslands(grid: RectGrid): number {
  const H = grid.height;
  const W = grid.width;
  const visited = Array.from({ length: H }, () => new Uint8Array(W));
  let regions = 0;
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ];
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      if (visited[r][c]) continue;
      const target = cellKey(grid.cells[r][c]);
      regions++;
      const queue: [number, number][] = [[r, c]];
      visited[r][c] = 1;
      while (queue.length) {
        const [cr, cc] = queue.pop()!;
        for (const [dr, dc] of dirs) {
          const nr = cr + dr;
          const nc = cc + dc;
          if (nr < 0 || nr >= H || nc < 0 || nc >= W || visited[nr][nc]) continue;
          if (cellKey(grid.cells[nr][nc]) === target) {
            visited[nr][nc] = 1;
            queue.push([nr, nc]);
          }
        }
      }
    }
  }
  return regions;
}

/** Count connected colour regions on a round grid (for bobbin end counting). */
function roundColorIslands(grid: RoundGrid): number {
  const R = grid.rings;
  const visited = grid.cells.map((row) => new Uint8Array(row.length));
  let regions = 0;
  for (let r = 0; r < R; r++) {
    const S = grid.cells[r].length;
    for (let s = 0; s < S; s++) {
      if (visited[r][s]) continue;
      const target = cellKey(grid.cells[r][s]);
      regions++;
      const queue: [number, number][] = [[r, s]];
      visited[r][s] = 1;
      while (queue.length) {
        const [cr, cs] = queue.pop()!;
        const cS = grid.cells[cr].length;
        const neigh: [number, number][] = [
          [cr, (cs + 1) % cS],
          [cr, (cs - 1 + cS) % cS],
        ];
        if (cr > 0) {
          const pS = grid.cells[cr - 1].length;
          neigh.push([cr - 1, Math.floor(((cs + 0.5) / cS) * pS) % pS]);
        }
        if (cr + 1 < R) {
          const nS = grid.cells[cr + 1].length;
          const a0 = cs / cS;
          const a1 = (cs + 1) / cS;
          const i0 = Math.floor(a0 * nS);
          const i1 = Math.max(i0, Math.ceil(a1 * nS) - 1);
          for (let ns = i0; ns <= i1; ns++) neigh.push([cr + 1, ns % nS]);
        }
        for (const [nr, ns] of neigh) {
          if (visited[nr][ns]) continue;
          if (cellKey(grid.cells[nr][ns]) === target) {
            visited[nr][ns] = 1;
            queue.push([nr, ns]);
          }
        }
      }
    }
  }
  return regions;
}

/**
 * Count ends for carried or floated colourwork: 2 ends per contiguous vertical row/round band of
 * each colour. A gap larger than `CARRIED_BAND_GAP_ROWS` (2) for carried yarn or
 * `FLOATED_BAND_GAP_ROWS` (1) for floated yarn starts a new band (+2 ends; unverified assumptions).
 */
function carriedOrFloatedEnds(grid: PixelGrid, handling: YarnHandling): number {
  const maxGap = handling === 'floated' ? FLOATED_BAND_GAP_ROWS : CARRIED_BAND_GAP_ROWS;
  const rowsByColor = new Map<string, number[]>();
  const R = grid.shape === 'rect' ? grid.height : grid.rings;
  for (let r = 0; r < R; r++) {
    const present = new Set<string>();
    for (const c of grid.cells[r]) {
      if (c.kind === 'color') present.add(c.key);
    }
    for (const k of present) {
      const list = rowsByColor.get(k);
      if (list) list.push(r);
      else rowsByColor.set(k, [r]);
    }
  }
  let ends = 0;
  for (const rows of rowsByColor.values()) {
    let bands = 1;
    for (let i = 1; i < rows.length; i++) {
      const absentRows = rows[i] - rows[i - 1] - 1;
      if (absentRows > maxGap) bands++;
    }
    ends += 2 * bands;
  }
  return ends;
}

/** Longest gap (in cells) between two appearances of the same colour within one row or round. */
function rowLongestFloat(row: string[], cyclic: boolean): number {
  const positions = new Map<string, number[]>();
  for (let i = 0; i < row.length; i++) {
    const k = row[i];
    const list = positions.get(k);
    if (list) list.push(i);
    else positions.set(k, [i]);
  }
  let worst = 0;
  const n = row.length;
  for (const pos of positions.values()) {
    if (pos.length < 2) continue;
    for (let i = 1; i < pos.length; i++) {
      const gap = pos[i] - pos[i - 1] - 1;
      if (gap > worst) worst = gap;
    }
    if (cyclic) {
      const wrapGap = n - pos[pos.length - 1] + pos[0] - 1;
      if (wrapGap > worst) worst = wrapGap;
    }
  }
  return worst;
}

/** Count isolated 1-cell islands (0 matching orthogonal/radial-angular neighbours). */
function countIsolatedCells(grid: PixelGrid, bg: string): number {
  let isolated = 0;
  if (grid.shape === 'rect') {
    const H = grid.height;
    const W = grid.width;
    const dirs = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ];
    const edge = grid.mosaic ? 1 : 0; // every second edge square of a mosaic stands alone, by its rules
    for (let r = 0; r < H; r++) {
      for (let c = edge; c < W - edge; c++) {
        const k = cellKey(grid.cells[r][c]);
        if (k === bg) continue;
        let same = 0;
        for (const [dr, dc] of dirs) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr < H && nc >= 0 && nc < W && cellKey(grid.cells[nr][nc]) === k) same++;
        }
        if (same === 0) isolated++;
      }
    }
    return isolated;
  }

  for (let r = 0; r < grid.rings; r++) {
    const row = grid.cells[r];
    const S = row.length;
    for (let s = 0; s < S; s++) {
      const k = cellKey(row[s]);
      if (k === bg) continue;
      let same = 0;
      if (S > 1) {
        if (cellKey(row[(s + 1) % S]) === k) same++;
        if (cellKey(row[(s - 1 + S) % S]) === k) same++;
      }
      if (r > 0) {
        const prev = grid.cells[r - 1];
        const pIdx = Math.floor(((s + 0.5) / S) * prev.length) % prev.length;
        if (cellKey(prev[pIdx]) === k) same++;
      }
      if (r + 1 < grid.rings) {
        const next = grid.cells[r + 1];
        const nIdx = Math.floor(((s + 0.5) / S) * next.length) % next.length;
        if (cellKey(next[nIdx]) === k) same++;
      }
      if (same === 0) isolated++;
    }
  }
  return isolated;
}

/**
 * Count filet filled cells that connect to other filled cells ONLY diagonally (0 orthogonal filled
 * neighbours and >= 1 diagonal filled neighbour). In filet crochet, corner-only chains break apart
 * visually and structurally (D1).
 */
function countFiletCornerOnlyCells(grid: PixelGrid): number {
  if (grid.mode !== 'filet') return 0;
  let bad = 0;
  if (grid.shape === 'rect') {
    const H = grid.height;
    const W = grid.width;
    const isFilled = (r: number, c: number) =>
      r >= 0 && r < H && c >= 0 && c < W && grid.cells[r][c].kind === 'filet' && grid.cells[r][c].filled;
    for (let r = 0; r < H; r++) {
      for (let c = 0; c < W; c++) {
        if (!isFilled(r, c)) continue;
        const ortho =
          (isFilled(r - 1, c) ? 1 : 0) +
          (isFilled(r + 1, c) ? 1 : 0) +
          (isFilled(r, c - 1) ? 1 : 0) +
          (isFilled(r, c + 1) ? 1 : 0);
        if (ortho > 0) continue;
        const diag =
          (isFilled(r - 1, c - 1) ? 1 : 0) +
          (isFilled(r - 1, c + 1) ? 1 : 0) +
          (isFilled(r + 1, c - 1) ? 1 : 0) +
          (isFilled(r + 1, c + 1) ? 1 : 0);
        if (diag > 0) bad++;
      }
    }
    return bad;
  }

  // Round filet: check if a filled cell has 0 angular/radial filled neighbours but touches diagonally
  const R = grid.rings;
  const isF = (r: number, s: number) => {
    const row = grid.cells[r];
    if (!row || !row.length) return false;
    const idx = ((s % row.length) + row.length) % row.length;
    const v = row[idx];
    return v.kind === 'filet' && v.filled;
  };
  for (let r = 0; r < R; r++) {
    const S = grid.cells[r].length;
    for (let s = 0; s < S; s++) {
      if (!isF(r, s)) continue;
      let ortho = 0;
      if (isF(r, s - 1) || isF(r, s + 1)) ortho++;
      if (r > 0) {
        const pS = grid.cells[r - 1].length;
        const ps = Math.floor(((s + 0.5) / S) * pS) % pS;
        if (isF(r - 1, ps)) ortho++;
      }
      if (r + 1 < R) {
        const nS = grid.cells[r + 1].length;
        const i0 = Math.floor((s / S) * nS);
        const i1 = Math.max(i0, Math.ceil(((s + 1) / S) * nS) - 1);
        for (let ns = i0; ns <= i1; ns++) if (isF(r + 1, ns)) ortho++;
      }
      if (ortho > 0) continue;
      // Check diagonal touches on adjacent rings
      let diag = 0;
      if (r > 0) {
        const pS = grid.cells[r - 1].length;
        const ps = Math.floor(((s + 0.5) / S) * pS) % pS;
        if (isF(r - 1, ps - 1) || isF(r - 1, ps + 1)) diag++;
      }
      if (r + 1 < R) {
        const nS = grid.cells[r + 1].length;
        const i0 = Math.floor((s / S) * nS);
        const i1 = Math.max(i0, Math.ceil(((s + 1) / S) * nS) - 1);
        if (isF(r + 1, i0 - 1) || isF(r + 1, i1 + 1)) diag++;
      }
      if (diag > 0) bad++;
    }
  }
  return bad;
}

/**
 * Count narrow foreground runs (width < minWidth) that are NOT part of a deliberate edge-to-edge
 * 1-wide vertical/radial stripe or connected lattice.
 */
function countNarrowFeatures(grid: PixelGrid, bg: string, minWidth: number): number {
  if (minWidth <= 1) return 0;
  let narrow = 0;
  if (grid.shape === 'rect') {
    const H = grid.height;
    const W = grid.width;
    // Detect columns that are solid edge-to-edge vertical stripes (deliberate 1-wide lines)
    const fullStripeCol = new Uint8Array(W);
    for (let c = 0; c < W; c++) {
      const k0 = cellKey(grid.cells[0][c]);
      if (k0 === bg) continue;
      let all = true;
      for (let r = 1; r < H; r++) if (cellKey(grid.cells[r][c]) !== k0) { all = false; break; }
      if (all) fullStripeCol[c] = 1;
    }
    for (let r = 0; r < H; r++) {
      let c = 0;
      while (c < W) {
        const k = cellKey(grid.cells[r][c]);
        let end = c + 1;
        while (end < W && cellKey(grid.cells[r][end]) === k) end++;
        const len = end - c;
        if (k !== bg && len < minWidth) {
          // Allow deliberate full edge-to-edge vertical stripes or 2-row-tall relief/filet ribs
          let skip = true;
          for (let cc = c; cc < end; cc++) if (!fullStripeCol[cc]) { skip = false; break; }
          if (!skip) narrow++;
        }
        c = end;
      }
    }
    return narrow;
  }

  // Round grids: allow radial spokes (connected across >= 3 consecutive rings), flag isolated 1-cell runs
  for (let r = 0; r < grid.rings; r++) {
    const row = grid.cells[r];
    const S = row.length;
    if (S < 3) continue;
    let s = 0;
    while (s < S) {
      const k = cellKey(row[s]);
      let end = s + 1;
      while (end < S && cellKey(row[end]) === k) end++;
      const len = end - s;
      if (k !== bg && len < minWidth && !(s === 0 && cellKey(row[S - 1]) === k)) {
        // Check if this cell is part of a continuous radial rib (connected both inward and outward)
        const hasIn = r > 0 && cellKey(grid.cells[r - 1][Math.floor(((s + 0.5) / S) * grid.cells[r - 1].length) % grid.cells[r - 1].length]) === k;
        const hasOut = r + 1 < grid.rings && cellKey(grid.cells[r + 1][Math.floor(((s + 0.5) / S) * grid.cells[r + 1].length) % grid.cells[r + 1].length]) === k;
        if (!(hasIn && hasOut) && !(r === 0 && hasOut) && !(r === grid.rings - 1 && hasIn)) {
          narrow++;
        }
      }
      s = end;
    }
  }
  return narrow;
}

/** Evaluate seam motif crossings for an aligned outer-ring spoke index. */
function evaluateSeamAt(grid: RoundGrid, outerSpoke: number, bg: string): number {
  const outerS = grid.plan[grid.plan.length - 1]?.sectors ?? 1;
  let crossings = 0;
  for (let r = 0; r < grid.rings; r++) {
    const row = grid.cells[r];
    const S = row.length;
    const idx = Math.round((outerSpoke * S) / outerS) % S;
    const prevIdx = (idx - 1 + S) % S;
    if (cellKey(row[idx]) !== bg || cellKey(row[prevIdx]) !== bg) {
      crossings++;
    }
  }
  return crossings;
}

/**
 * Estimate extra horizontal yarn travel (in metres) per colour for carried or floated colourwork
 * (R6): carried yarn runs inside non-K stitches on multi-colour rows/rounds; floated yarn spans
 * non-K stitches between appearances of K with `FLOATED_STRAND_WIDTH_FACTOR` ease. Bobbins = 0.
 */
function extraTravelMetersByColor(grid: PixelGrid, params: ParamSet): Map<string, number> {
  const extra = new Map<string, number>();
  if (grid.mode !== 'color') return extra;
  const handling = effectiveYarnHandling(grid);
  if (grid.shape === 'rect' && grid.mosaic) {
    // nothing is carried; every row has its own yarn, with a tail at each end
    for (let r = 0; r < grid.height; r++) {
      const k = mosaicRowKey(grid.palette, r);
      extra.set(k, (extra.get(k) ?? 0) + (2 * MOSAIC_TAIL_MM) / 1000);
    }
    return extra;
  }
  if (handling === 'bobbins') return extra;

  const stitchW = stitchParam(params, grid.baseStitch).width; // mm per stitch
  const R = grid.shape === 'rect' ? grid.height : grid.rings;
  const isRound = grid.shape === 'round';
  const fallback = grid.palette[0]?.key ?? 'A';

  for (let r = 0; r < R; r++) {
    const keys = grid.cells[r].map((c) => (c.kind === 'color' ? c.key : fallback));
    const distinct = new Set(keys);
    if (distinct.size <= 1) continue;
    const n = keys.length;

    for (const k of distinct) {
      let travelSts = 0;
      if (handling === 'carried') {
        // Carried inside every non-K stitch on this multi-colour row/round
        for (let i = 0; i < n; i++) if (keys[i] !== k) travelSts++;
      } else {
        // Floated: bridges non-K stitches between first & last appearance (or shortest cyclic span)
        let first = -1;
        let last = -1;
        let countK = 0;
        for (let i = 0; i < n; i++) {
          if (keys[i] === k) {
            if (first < 0) first = i;
            last = i;
            countK++;
          }
        }
        if (isRound) {
          // Around a joined round, float spans all non-K stitches except the single longest gap if dropped,
          // or all non-K stitches when carried continuously round to round
          travelSts = n - countK;
        } else if (last > first) {
          travelSts = last - first + 1 - countK;
        }
      }
      if (travelSts > 0) {
        const factor = handling === 'floated' ? FLOATED_STRAND_WIDTH_FACTOR : CARRIED_STRAND_WIDTH_FACTOR;
        const meters = (travelSts * stitchW * factor) / 1000;
        extra.set(k, (extra.get(k) ?? 0) + meters);
      }
    }
  }
  return extra;
}

/** Estimate yarn usage per colour (using `core/yarn`, plus carried/floated strand travel and effectivePlan fallback). */
function computeYarnUsage(
  grid: PixelGrid,
  params: ParamSet,
  pattern?: Pattern,
  effectivePlan?: readonly RoundRingPlan[],
  yarn?: YarnSpec,
): Pick<PixelCheckMetrics, 'yarnByColor' | 'totalYarnMeters' | 'totalYarnYards' | 'yarnIncludesAllowance'> {
  const palByKey = new Map(grid.palette.map((p) => [p.key, p]));
  const extraTravel = extraTravelMetersByColor(grid, params);

  if (pattern) {
    const est = estimateYarn(pattern, params, { yarn });
    const yarnByColor: ColorYarnUsage[] = [];
    let totalMeters = 0;
    let yarnIncludesAllowance = false;
    if (est.byColor && Object.keys(est.byColor).length > 0) {
      for (const [key, amt] of Object.entries(est.byColor)) {
        const pal = palByKey.get(key);
        const addM = extraTravel.get(key) ?? 0;
        const meters = amt.meters + addM;
        totalMeters += meters;
        yarnByColor.push({
          key,
          name: pal?.name ?? (key === 'main' ? 'Main yarn' : `Color ${key}`),
          hex: pal?.hex ?? '#888888',
          meters,
          yards: metersToYards(meters),
          grams: amt.grams !== undefined && amt.meters > 0 ? amt.grams * (meters / amt.meters) : amt.grams,
        });
      }
    } else {
      const p0 = grid.palette[0];
      totalMeters = est.total.meters;
      yarnIncludesAllowance = true;
      yarnByColor.push({
        key: p0?.key ?? 'A',
        name: p0?.name ?? 'Main yarn',
        hex: p0?.hex ?? '#888888',
        meters: est.total.meters,
        yards: metersToYards(est.total.meters),
        grams: est.total.grams,
      });
    }
    return {
      yarnByColor,
      totalYarnMeters: totalMeters,
      totalYarnYards: metersToYards(totalMeters),
      yarnIncludesAllowance,
    };
  }

  // Fallback when no compiled Pattern is passed: estimate per colour from cell stitch counts
  // (using the flatness solver's `effectivePlan` when supplied for round filet — R6)
  const countsByKey = new Map<string, Record<string, number>>();
  const addCount = (key: string, st: string, n: number) => {
    let rec = countsByKey.get(key);
    if (!rec) { rec = {}; countsByKey.set(key, rec); }
    rec[st] = (rec[st] ?? 0) + n;
  };
  const fallbackKey = grid.palette[0]?.key ?? 'A';

  if (grid.shape === 'rect') {
    for (let r = 0; r < grid.height; r++) {
      for (let c = 0; c < grid.width; c++) {
        const cell = grid.cells[r][c];
        if (grid.mosaic) {
          addCount(mosaicRowKey(grid.palette, r), isDropStitch(grid, r, c) ? 'dc' : 'sc', 1);
        } else if (grid.mode === 'color') {
          const k = cell.kind === 'color' ? cell.key : fallbackKey;
          if (grid.c2c) {
            addCount(k, 'ch', 3);
            addCount(k, 'dc', 3);
          } else {
            addCount(k, grid.baseStitch, 1);
          }
        } else if (grid.mode === 'filet') {
          const step = grid.filetMeshWidth ?? 3;
          const filled = cell.kind === 'filet' && cell.filled;
          addCount(fallbackKey, 'dc', filled ? step : 1);
          if (!filled) addCount(fallbackKey, 'ch', step - 1);
        } else {
          const k = cell.kind === 'stitch' ? cell.stitch : 'plain';
          const st = k === 'bobble' ? 'dc' : k === 'popcorn' ? 'popcorn' : k === 'puff' ? 'puff' : k === 'short' ? 'sc' : k === 'tall' ? (grid.baseStitch === 'dc' ? 'tr' : 'dc') : grid.baseStitch;
          addCount(fallbackKey, st, 1);
          if ((grid.reliefRowsPerCell ?? 1) === 2) addCount(fallbackKey, grid.baseStitch, 1);
        }
      }
    }
  } else {
    const plan = effectivePlan ?? grid.plan;
    for (let r = 0; r < grid.rings; r++) {
      const p = plan[r] ?? grid.plan[r];
      const ringKey = grid.ringColors?.[r] ?? fallbackKey;
      for (const cell of grid.cells[r]) {
        if (grid.mode === 'color') {
          const k = cell.kind === 'color' ? cell.key : fallbackKey;
          addCount(k, grid.baseStitch, 1);
        } else if (grid.mode === 'filet') {
          const filled = cell.kind === 'filet' && cell.filled;
          addCount(ringKey, grid.baseStitch, filled ? 1 + p.filledInterior : 1);
          if (!filled) addCount(ringKey, 'ch', p.openChains);
        } else {
          addCount(ringKey, grid.baseStitch, 1);
        }
      }
    }
  }

  const yarnByColor: ColorYarnUsage[] = [];
  let totalMeters = 0;
  for (const [key, counts] of countsByKey) {
    const est = estimateYarnFromCounts(counts, params, { yarn });
    const pal = palByKey.get(key);
    const addM = extraTravel.get(key) ?? 0;
    const meters = est.total.meters + addM;
    totalMeters += meters;
    yarnByColor.push({
      key,
      name: pal?.name ?? `Color ${key}`,
      hex: pal?.hex ?? '#888888',
      meters,
      yards: metersToYards(meters),
      grams: est.total.grams !== undefined && est.total.meters > 0 ? est.total.grams * (meters / est.total.meters) : est.total.grams,
    });
  }
  return {
    yarnByColor,
    totalYarnMeters: totalMeters,
    totalYarnYards: metersToYards(totalMeters),
    yarnIncludesAllowance: true,
  };
}

/** Run craft, readability, yarn, seam, relief, and flatness checks on a pixel grid. */
export function checkPixelGrid(
  grid: PixelGrid,
  params: ParamSet,
  opts: {
    thresholds?: CheckThresholds;
    flatness?: FlatnessReport;
    pattern?: Pattern;
    /** Effective radial filet plan from `writeRoundFilet` (used by yardage fallback — R6). */
    effectivePlan?: readonly RoundRingPlan[];
    /** Whether the radial filet flatness solver converged (from `writeRoundFilet` — R3). */
    flatnessConverged?: boolean;
    /** The yarn in use (default: typical for the param set's weight). */
    yarn?: YarnSpec;
  } = {},
): PixelCheckReport {
  const th: Required<CheckThresholds> = { ...DEFAULT_CHECK_THRESHOLDS, ...(opts.thresholds ?? {}) };
  const warnings: PixelCheckWarning[] = [];
  const bg = backgroundKeyOf(grid);
  const yarnHandling = effectiveYarnHandling(grid);

  let maxColorsPerRow = 1;
  let longestFloat = 0;
  let estimatedEnds = 2;
  let adjacentWideStitches = 0;
  let maxReliefWidthExcess = 0;
  let ring1FallbackCount = 0;

  if (grid.shape === 'rect' && grid.mosaic) {
    estimatedEnds = mosaicEnds(grid.height);
    warnings.push({
      code: 'MANY_ENDS',
      severity: 'info',
      message: `${estimatedEnds} yarn ends, two for every row: ${grid.fringe ? 'they stay on as a fringe at both sides' : 'weave them in, or leave them as a fringe at both sides'}.`,
    });
    const bad = mosaicProblems(grid);
    if (bad.length) {
      warnings.push({
        code: 'MOSAIC_RULE',
        severity: 'warning',
        rows: [...new Set(bad.map((b) => b.row + 1))],
        message: `${bad.length} ${bad.length === 1 ? 'square' : 'squares'} cannot be crocheted in mosaic.`,
      });
    }
  } else if (grid.mode === 'color') {
    const isRound = grid.shape === 'round';
    const badColorRows: number[] = [];
    const badFloatRows: number[] = [];

    const rowCount = isRound ? grid.rings : grid.height;
    for (let r = 0; r < rowCount; r++) {
      const keys = grid.cells[r].map((c) => (c.kind === 'color' ? c.key : 'A'));
      const distinct = new Set(keys).size;
      if (distinct > maxColorsPerRow) maxColorsPerRow = distinct;
      if (yarnHandling !== 'bobbins' && distinct > th.maxCarriedColors) {
        badColorRows.push(r + 1);
      }
      if (yarnHandling === 'floated') {
        const fl = rowLongestFloat(keys, isRound);
        if (fl > longestFloat) longestFloat = fl;
        if (fl > th.maxFloatLength) badFloatRows.push(r + 1);
      }
    }

    if (yarnHandling === 'bobbins') {
      if (isRound) {
        warnings.push({
          code: 'ROUND_BOBBINS_IMPRACTICAL',
          severity: 'warning',
          message: 'Separate bobbins tangle in joined rounds — carry unused yarn inside stitches or float it across the back instead.',
        });
      }
      const islands = grid.shape === 'rect' ? rectColorIslands(grid) : roundColorIslands(grid);
      estimatedEnds = Math.max(2, islands * 2);
    } else {
      estimatedEnds = Math.max(2, carriedOrFloatedEnds(grid, yarnHandling));
    }

    if (badColorRows.length > 0) {
      warnings.push({
        code: 'CARRIED_COLORS',
        severity: 'warning',
        rows: badColorRows,
        message:
          yarnHandling === 'carried'
            ? `Up to ${maxColorsPerRow} colours carried in one ${isRound ? 'round' : 'row'} (limit ${th.maxCarriedColors}) — 3 or more carried strands make fabric stiff; simplify or switch to separate bobbins.`
            : `Up to ${maxColorsPerRow} colours stranded in one ${isRound ? 'round' : 'row'} (limit ${th.maxCarriedColors}) — multiple loose strands tangle easily; consider separate bobbins.`,
      });
    }
    if (badFloatRows.length > 0) {
      warnings.push({
        code: 'LONG_FLOAT',
        severity: 'warning',
        rows: badFloatRows,
        message: `Longest float spans ${longestFloat} stitches (limit ${th.maxFloatLength}) — trap floats every few stitches, carry the yarn inside stitches, or use separate bobbins.`,
      });
    }
    if (estimatedEnds > th.maxEnds) {
      warnings.push({
        code: 'MANY_ENDS',
        severity: 'warning',
        message: `About ${estimatedEnds} yarn ends to weave in (limit ${th.maxEnds}) — reduce separate colour regions or switch to carried yarn.`,
      });
    }
  } else if (grid.shape === 'round' && grid.ringColors?.length) {
    // Colour-by-ring radial filet: 2 ends per contiguous colour band
    let bands = 1;
    for (let r = 1; r < grid.rings; r++) {
      if (grid.ringColors[r] !== grid.ringColors[r - 1]) bands++;
    }
    estimatedEnds = bands * 2;
    if (estimatedEnds > th.maxEnds) {
      warnings.push({
        code: 'MANY_ENDS',
        severity: 'warning',
        message: `About ${estimatedEnds} yarn ends from ring colour changes (limit ${th.maxEnds}).`,
      });
    }
  }

  // Relief stitch width / density & Ring 1 post/loop fallback checks
  if (grid.mode === 'stitch') {
    const baseW = stitchParam(params, grid.baseStitch).width;
    const widthOfKind = (k: string): number => {
      if (k === 'puff') return stitchParam(params, 'puff').width;
      if (k === 'popcorn') return stitchParam(params, 'popcorn').width;
      return baseW;
    };
    const isWide = (k: string) => k === 'puff' || k === 'popcorn';
    const wideRows: number[] = [];

    const rowCount = grid.shape === 'rect' ? grid.height : grid.rings;
    for (let r = 0; r < rowCount; r++) {
      const row = grid.cells[r];
      const n = row.length;
      let sumW = 0;
      let rowAdj = 0;
      for (let i = 0; i < n; i++) {
        const cHere = row[i];
        const k = cHere.kind === 'stitch' ? cHere.stitch : 'plain';
        sumW += widthOfKind(k);
        const nextIdx = i + 1 < n ? i + 1 : grid.shape === 'round' && n > 1 ? 0 : -1;
        if (nextIdx >= 0) {
          const cNext = row[nextIdx];
          const nk = cNext.kind === 'stitch' ? cNext.stitch : 'plain';
          if (isWide(k) && isWide(nk)) rowAdj++;
        }
      }
      adjacentWideStitches += rowAdj;
      const excess = (sumW - n * baseW) / (n * baseW);
      if (excess > maxReliefWidthExcess) maxReliefWidthExcess = excess;
      if (rowAdj > 0 || excess > MAX_RELIEF_WIDTH_EXCESS) wideRows.push(r + 1);
    }

    if (wideRows.length > 0) {
      warnings.push({
        code: 'WIDE_RELIEF',
        severity: 'warning',
        rows: wideRows,
        message:
          adjacentWideStitches > 0
            ? `${adjacentWideStitches} adjacent wide relief stitch pair${adjacentWideStitches === 1 ? '' : 's'} (popcorn/puff) — separate wide stitches with plain stitches so the fabric does not wave.`
            : `Wide relief stitches expand a ${grid.shape === 'round' ? 'round' : 'row'} by +${Math.round(maxReliefWidthExcess * 100)}% — space popcorns/puffs further apart.`,
      });
    }

    // A7: Ring 1 post/loop relief warning
    if (grid.shape === 'round' && grid.cells.length > 0) {
      for (const c of grid.cells[0]) {
        if (c.kind === 'stitch' && (c.stitch === 'fp' || c.stitch === 'bp' || c.stitch === 'flo' || c.stitch === 'blo')) {
          ring1FallbackCount++;
        }
      }
      if (ring1FallbackCount > 0) {
        warnings.push({
          code: 'RING1_RELIEF_FALLBACK',
          severity: 'warning',
          rows: [1],
          message: `Round 1 works into a magic ring, which has no stitch posts or top loops yet — ${ring1FallbackCount} post/loop cell${ring1FallbackCount === 1 ? '' : 's'} on Round 1 will be written as plain ${grid.baseStitch}.`,
        });
      }
    }
  }

  // Per-technique severity rules (R4, documented in docs/pixel/principles.md):
  // - FILET_CORNER_ONLY: warning (mesh structure weakens without orthogonal bridges)
  // - ISOLATED_CELLS: warning on colourwork & filet (extra ends / floating block), info on relief (scattered bobbles/texture are standard)
  // - NARROW_FEATURE: info on colourwork & filet (1-stitch lines are legible, widening is stylistic), omitted on relief
  const isolatedCells = countIsolatedCells(grid, bg);
  const filetCornerOnlyCells = countFiletCornerOnlyCells(grid);
  const narrowFeatures = countNarrowFeatures(grid, bg, th.minFeatureWidth);

  if (filetCornerOnlyCells > 0) {
    warnings.push({
      code: 'FILET_CORNER_ONLY',
      severity: 'warning',
      message: `${filetCornerOnlyCells} filled filet block${filetCornerOnlyCells === 1 ? '' : 's'} touch only at corners — add side-by-side bridges so the lace holds its shape.`,
    });
  }
  // mosaic: a single covered square is an ordinary stitch and costs no extra yarn end
  if (isolatedCells > 0 && !(grid.shape === 'rect' && grid.mosaic)) {
    if (grid.mode === 'stitch') {
      warnings.push({
        code: 'ISOLATED_CELLS',
        severity: 'info',
        message: `${isolatedCells} single textured stitch${isolatedCells === 1 ? '' : 'es'} surrounded by plain stitches (scattered relief texture).`,
      });
    } else {
      warnings.push({
        code: 'ISOLATED_CELLS',
        severity: 'warning',
        message:
          grid.mode === 'filet'
            ? `${isolatedCells} lone filled block${isolatedCells === 1 ? '' : 's'} with no neighbouring block — connect it or widen it to at least 2 blocks.`
            : `${isolatedCells} lone single-stitch dot${isolatedCells === 1 ? '' : 's'} — remove stray dots or widen them to at least 2 stitches.`,
      });
    }
  }
  if (narrowFeatures > 0 && grid.mode !== 'stitch' && !(grid.shape === 'rect' && grid.mosaic)) {
    warnings.push({
      code: 'NARROW_FEATURE',
      severity: 'info',
      message: `${narrowFeatures} single-stitch-wide line${narrowFeatures === 1 ? '' : 's'} — fine lines still show, though 2 or more stitches wide reads more boldly.`,
    });
  }

  // Round seam placement check (A4: only aligned common spokes; Q3: always surface seam crossings honestly)
  let seamCutsMotif = false;
  let seamMotifRings = 0;
  let suggestedSeamSpoke = 0;

  if (grid.shape === 'round' && grid.rings > 0) {
    const alignedSpokes = validSeamSpokes(grid.plan);
    const rawSpoke = grid.seamSpoke ?? 0;
    const effectiveSpoke = normalizeSeamSpoke(grid.plan, rawSpoke);
    const outerS = grid.plan[grid.plan.length - 1]?.sectors ?? 1;
    const wrappedRaw = ((Math.round(rawSpoke) % outerS) + outerS) % outerS;

    if (rawSpoke !== 0 && wrappedRaw !== effectiveSpoke) {
      warnings.push({
        code: 'SEAM_OFF_SPOKE',
        severity: 'warning',
        message: `Join seam position ${wrappedRaw + 1} does not line up across all rounds; snapped to shared position ${effectiveSpoke + 1}.`,
      });
    }

    seamMotifRings = evaluateSeamAt(grid, effectiveSpoke, bg);
    seamCutsMotif = seamMotifRings > 0;

    let bestSpoke = effectiveSpoke;
    let bestCross = seamMotifRings;
    for (const s of alignedSpokes) {
      const c = evaluateSeamAt(grid, s, bg);
      if (c < bestCross) {
        bestCross = c;
        bestSpoke = s;
      }
    }
    suggestedSeamSpoke = bestSpoke;

    const allRingsFull = grid.cells.every((row) => row.every((c) => cellKey(c) === cellKey(row[0])));
    if (seamCutsMotif) {
      // When every round is one colour all round, every aligned spoke crosses the same rounds, so
      // bestCross < seamMotifRings cannot hold there; allRingsFull only picks the wording below.
      if (bestCross < seamMotifRings) {
        warnings.push({
          code: 'SEAM_CUTS_MOTIF',
          severity: 'warning',
          message: `The join seam runs through the picture on ${seamMotifRings} round${seamMotifRings === 1 ? '' : 's'} — move it to position ${bestSpoke + 1} (${bestCross} crossing${bestCross === 1 ? '' : 's'}).`,
        });
      } else {
        warnings.push({
          code: 'SEAM_CUTS_MOTIF',
          severity: 'info',
          message: allRingsFull
            ? `Every round is a full ring of one colour, so the join seam runs through the colour on ${seamMotifRings} round${seamMotifRings === 1 ? '' : 's'}.`
            : `The join seam runs through the picture on ${seamMotifRings} round${seamMotifRings === 1 ? '' : 's'} (every aligned join position crosses at least as many).`,
        });
      }
    }
  }

  // Optional flatness check (A1 & R3: count taut-chain & loose-loop rounds and flag non-convergence!)
  let tautChainRounds = 0;
  let looseLoopRounds = 0;
  let blockingRounds = 0;

  if (opts.flatnessConverged === false) {
    warnings.push({
      code: 'SOLVER_NOT_CONVERGED',
      severity: 'warning',
      message: 'Could not find a flat stitch count without taut or sagging chains for every round of this radial filet grid — try fewer starting spaces or a different stitch.',
    });
  }

  if (opts.flatness && opts.flatness.applicable) {
    const badRounds = opts.flatness.rounds.filter((r) => r.class === 'cup' || r.class === 'ruffle');
    const tautRounds = opts.flatness.rounds.filter((r) => r.class === 'flat' && r.slackOnly && r.e < 0);
    const looseRounds = opts.flatness.rounds.filter((r) => r.class === 'flat' && r.slackOnly && r.e > 0);
    const blkRounds = opts.flatness.rounds.filter((r) => r.class === 'flat' && r.afterBlocking);

    tautChainRounds = tautRounds.length;
    looseLoopRounds = looseRounds.length;
    blockingRounds = blkRounds.length;

    if (badRounds.length > 0) {
      warnings.push({
        code: 'ROUND_NOT_FLAT',
        severity: 'warning',
        rows: badRounds.map((r) => r.round + 1),
        message: `${badRounds.length} round${badRounds.length === 1 ? '' : 's'} may ${badRounds[0].class === 'cup' ? 'cup' : 'ruffle'} (${badRounds.map((r) => r.label).join(', ')}).`,
      });
    }
    if (tautChainRounds > 0) {
      warnings.push({
        code: 'ROUND_TAUT_CHAINS',
        severity: 'warning',
        rows: tautRounds.map((r) => r.round + 1),
        message: `${tautChainRounds} round${tautChainRounds === 1 ? '' : 's'} lie flat only with chains pulled taut (${tautRounds.map((r) => r.label).join(', ')}).`,
      });
    }
    if (looseLoopRounds > 0) {
      warnings.push({
        code: 'ROUND_LOOSE_LOOPS',
        severity: 'warning',
        rows: looseRounds.map((r) => r.round + 1),
        message: `${looseLoopRounds} round${looseLoopRounds === 1 ? '' : 's'} lie flat only if chain loops sag (${looseRounds.map((r) => r.label).join(', ')}).`,
      });
    }
  }

  const { yarnByColor, totalYarnMeters, totalYarnYards, yarnIncludesAllowance } = computeYarnUsage(
    grid,
    params,
    opts.pattern,
    opts.effectivePlan,
    opts.yarn,
  );
  const ok = warnings.every((w) => w.severity !== 'warning');

  return {
    ok,
    metrics: {
      yarnHandling,
      maxColorsPerRow,
      longestFloat,
      estimatedEnds,
      isolatedCells,
      filetCornerOnlyCells,
      narrowFeatures,
      seamCutsMotif,
      seamMotifRings,
      suggestedSeamSpoke,
      adjacentWideStitches,
      maxReliefWidthExcess,
      ring1FallbackCount,
      tautChainRounds,
      looseLoopRounds,
      blockingRounds,
      yarnByColor,
      totalYarnMeters,
      totalYarnYards,
      yarnIncludesAllowance,
    },
    warnings,
  };
}
