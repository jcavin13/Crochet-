/**
 * Round-grid planner for pixel crochet.
 *
 * Computes concentric ring schedules (sectors, filled interior counts, open chain counts, radii)
 * from `spec/stitch_params.json` and `spec/sim_config.json`, validating starting parameters so
 * impossible settings are rejected with a plain-language reason rather than silently producing
 * cupping or ruffling rounds under `spec/flatness.md` (v0.4.4).
 */
import { simConfig, stitchParam, type ParamSet } from '../params';
import {
  defaultCell,
  defaultPalette,
  normalizeSeamSpoke,
  type BaseStitch,
  type CellMode,
  type CellValue,
  type LeanRemedy,
  type PaletteColor,
  type RoundGrid,
  type RoundRingPlan,
  type YarnHandling,
} from './types';

const TAU = 2 * Math.PI;

/** Tolerance within which `planRoundSolid` prefers clean multiples of `startSectors` (heuristic inside v0.4.4 tol = 0.10). */
export const SOLID_MULTIPLE_TOL = 0.08;
/** Lookahead error limits for radial filet spoke doubling (heuristics inside v0.4.4 tol = 0.10 / block_tol = 0.20). */
export const FILET_SPLIT_NOW_TOL = 0.08;
export const FILET_SPLIT_NEXT_TOL_EARLY = 0.08;
export const FILET_SPLIT_NEXT_TOL = 0.14;
/** Minimum held-sector interior stitch count before a mid-piece 2x split (assumed heuristic; floor 3). */
export const FILET_HOLD_BEFORE_SPLIT = 5;
/** Maximum starting spaces supported for hdc radial filet (derived: above 14, one chain step jumps over ±10% on Round 2). */
export const FILET_HDC_MAX_START_SECTORS = 14;

const STITCH_NAME: Record<BaseStitch, string> = {
  sc: 'Single crochet',
  hdc: 'Half double crochet',
  dc: 'Double crochet',
};

/**
 * Minimum starting stitches in a magic ring so Round 1 does not cup under flatness v0.4.4.
 * Derived directly from `spec/flatness.md` R2: `n1 * w / (2π * h) >= 1 - tol`.
 */
export function minSolidStartSectors(stitch: BaseStitch, params: ParamSet): number {
  const sp = stitchParam(params, stitch);
  const tol = simConfig.flatness.tol;
  return Math.max(4, Math.ceil(((1 - tol) * TAU * sp.height) / sp.width));
}

/** Natural flat starting stitch count `round(2π h / w)` (6 sc, 8 hdc, 12 dc). */
export function defaultSolidStartSectors(stitch: BaseStitch, params: ParamSet): number {
  const sp = stitchParam(params, stitch);
  return Math.max(4, Math.round((TAU * sp.height) / sp.width));
}

export type RoundPlanValidation = { ok: true } | { ok: false; reason: string };

/**
 * Validate whether a requested round-grid setting can produce a flat plan under v0.4.4.
 * Returns `{ ok: true }` or `{ ok: false, reason }` with a plain-language explanation for the UI.
 */
export function validateRoundPlanOptions(opts: {
  mode: CellMode;
  rings: number;
  params: ParamSet;
  baseStitch?: BaseStitch;
  startSectors?: number;
}): RoundPlanValidation {
  const rings = Math.floor(opts.rings);
  if (!Number.isFinite(rings) || rings < 1 || rings > 24) {
    return { ok: false, reason: 'Round grids must have between 1 and 24 rounds.' };
  }
  const st: BaseStitch =
    opts.baseStitch ?? (opts.mode === 'filet' ? 'dc' : opts.mode === 'stitch' ? 'dc' : 'sc');
  if (opts.mode === 'filet') {
    if (st !== 'dc' && st !== 'hdc') {
      return { ok: false, reason: 'Radial filet uses double crochet or half double crochet posts.' };
    }
    const maxS0 = st === 'hdc' ? FILET_HDC_MAX_START_SECTORS : 16;
    const s0 = Math.floor(opts.startSectors ?? 6);
    if (!Number.isFinite(s0) || s0 < 6 || s0 > maxS0) {
      return {
        ok: false,
        reason:
          st === 'hdc'
            ? `Half double crochet radial filet supports 6 to ${maxS0} starting spaces so open and filled rounds can both lie flat without taut or sagging chains.`
            : 'Radial filet needs between 6 and 16 starting spaces so open and filled rounds can stay flat.',
      };
    }
    return { ok: true };
  }
  const minS = minSolidStartSectors(st, opts.params);
  const s0 = Math.floor(opts.startSectors ?? defaultSolidStartSectors(st, opts.params));
  if (!Number.isFinite(s0) || s0 < minS) {
    return {
      ok: false,
      reason: `${STITCH_NAME[st]} in the round needs at least ${minS} starting stitches so Round 1 lies flat instead of cupping.`,
    };
  }
  if (s0 > 48) {
    return { ok: false, reason: 'Starting stitch count cannot exceed 48 stitches in the centre ring.' };
  }
  return { ok: true };
}

export interface SolidRoundPlanOptions {
  /** Base stitch for every cell (default 'sc'). */
  stitch?: BaseStitch;
  /** Optional starting stitch count (defaults to round(2*pi*h/w): 6 sc, 8 hdc, 12 dc). */
  startSectors?: number;
}

/**
 * Plan a flat solid round grid (for round tapestry colour work or round relief stitches).
 *
 * Refuses starting counts below `minSolidStartSectors(stitch, params)` because Round 1 would cup
 * under v0.4.4 and the 2-stitches-per-target cap prevents recovery on later rounds.
 */
export function planRoundSolid(
  rings: number,
  params: ParamSet,
  opts: SolidRoundPlanOptions = {},
): RoundRingPlan[] {
  const R = Math.floor(rings);
  const st = opts.stitch ?? 'sc';
  const naturalStep = defaultSolidStartSectors(st, params);
  const n1 = Math.floor(opts.startSectors ?? naturalStep);
  const check = validateRoundPlanOptions({ mode: 'color', rings: R, params, baseStitch: st, startSectors: n1 });
  if (!check.ok) throw new Error(check.reason);

  const sp = stitchParam(params, st);
  const w = sp.width;
  const h = sp.height;

  const plan: RoundRingPlan[] = [];
  let prevRho = 0;
  let prevN = 0;

  for (let k = 1; k <= R; k++) {
    let n: number;
    let rho: number;
    if (k === 1) {
      n = n1;
      // R2: magic ring opens to max(h, C_1 / 2pi)
      rho = Math.max(h, (n * w) / TAU);
    } else {
      rho = prevRho + h;
      const ideal = (TAU * rho) / w;
      // Preserve clean multiples of n1 when within ±8%, otherwise round to nearest flat count
      const mult = Math.max(prevN, Math.min(2 * prevN, Math.round(ideal / n1) * n1));
      const eMult = (mult * w) / (TAU * rho) - 1;
      if (Math.abs(eMult) <= SOLID_MULTIPLE_TOL && mult >= prevN && mult <= 2 * prevN) {
        n = mult;
      } else {
        n = Math.max(prevN, Math.min(2 * prevN, Math.round(ideal)));
      }
    }
    const need = TAU * rho;
    const eFilled = (n * w) / need - 1;
    plan.push({
      ring: k,
      sectors: n,
      splitFromPrev: false,
      filledInterior: 0,
      openChains: 0,
      cellWidthMm: w,
      cellHeightMm: h,
      radiusMm: rho,
      innerRadiusMm: prevRho,
      expectedEFilled: eFilled,
    });
    prevRho = rho;
    prevN = n;
  }

  return plan;
}

export interface FiletRoundPlanOptions {
  /** Base post stitch (default 'dc'). */
  stitch?: 'dc' | 'hdc';
  /** Starting spokes on Ring 1 (6..16; default 6, which doubles cleanly 6 -> 12 -> 24 -> 48). */
  startSectors?: number;
  /** Minimum held interior stitch count before considering a 2x spoke split (default 5). */
  maxFilledBeforeSplit?: number;
}

/**
 * Plan a radial filet ring schedule using Held-Spoke + Power-of-Two Doubling with 1-ring lookahead.
 *
 * The lookahead ensures spokes never double into an impossible next-ring gap (such as `hdc` with
 * 6 starting spaces splitting at Round 2 and cupping at Round 3). When writing `.cro` text for a
 * specific painted grid, `writeRoundFilet` refines per-ring `(filledInterior, openChains)` against
 * `analyzeFlatness(..., { rule: 'v0.4.4' })` without changing sector counts or cell fills.
 */
export function planRoundFilet(
  rings: number,
  params: ParamSet,
  opts: FiletRoundPlanOptions = {},
): RoundRingPlan[] {
  const R = Math.floor(rings);
  const st = opts.stitch ?? 'dc';
  const startSectors = Math.floor(opts.startSectors ?? 6);
  const check = validateRoundPlanOptions({ mode: 'filet', rings: R, params, baseStitch: st, startSectors });
  if (!check.ok) throw new Error(check.reason);

  const sp = stitchParam(params, st);
  const w = sp.width;
  const h = sp.height;
  const wch = stitchParam(params, 'ch').width;
  const chNom = simConfig.flatness.chain_nominal; // 0.85
  const holdThreshold = Math.max(3, Math.floor(opts.maxFilledBeforeSplit ?? FILET_HOLD_BEFORE_SPLIT));

  const plan: RoundRingPlan[] = [];
  let rho = 0;
  let S = startSectors;

  for (let k = 1; k <= R; k++) {
    if (k === 1) {
      const f1 = Math.max(1, Math.round((TAU * h) / (S * w) - 1));
      const cFilled = S * (1 + f1) * w;
      rho = Math.max(h, cFilled / TAU);
      const target1 = (TAU * rho) / S;
      const c1 = Math.max(1, Math.round((target1 - w) / (chNom * wch)));
      const cOpenNom = S * (w + c1 * chNom * wch);
      plan.push({
        ring: 1,
        sectors: S,
        splitFromPrev: false,
        filledInterior: f1,
        openChains: c1,
        cellWidthMm: target1,
        cellHeightMm: h,
        radiusMm: rho,
        innerRadiusMm: 0,
        expectedEFilled: cFilled / (TAU * rho) - 1,
        expectedEOpen: cOpenNom / (TAU * rho) - 1,
      });
      continue;
    }

    const prevRho = rho;
    rho = prevRho + h;
    const need = TAU * rho;
    const needNext = TAU * (rho + h);
    const prevF = plan[plan.length - 1].filledInterior;

    // Evaluate 2x spoke doubling with 1-ring lookahead so ring k and ring k+1 both have flat f_k
    // f2 is clamped to >= 1, so a ring too small for two cells per parent shows up as a large positive
    // e2 and the tolerances below reject it; no separate f2 guard is needed. (Round 3 had "f2 >= 1",
    // always true; requiring f2 >= 2 would forbid the 6 -> 12 split on Round 2, whose cells hold 1.)
    const S2 = S * 2;
    const f2 = Math.max(1, Math.round(need / (S2 * w) - 1));
    const e2 = (S2 * (1 + f2) * w) / need - 1;
    const f2Next = Math.max(1, Math.round(needNext / (S2 * w) - 1));
    const e2Next = (S2 * (1 + f2Next) * w) / needNext - 1;
    const fHold = Math.max(1, Math.round(need / (S * w) - 1));

    const canSplitEarly =
      k === 2 &&
      S <= 6 &&
      Math.abs(e2) <= FILET_SPLIT_NOW_TOL &&
      Math.abs(e2Next) <= FILET_SPLIT_NEXT_TOL_EARLY;
    const canSplitLater =
      prevF >= 3 &&
      fHold >= holdThreshold &&
      Math.abs(e2) <= FILET_SPLIT_NOW_TOL &&
      Math.abs(e2Next) <= FILET_SPLIT_NEXT_TOL;

    let split = false;
    if (canSplitEarly || canSplitLater) {
      S = S2;
      split = true;
    }

    const f = Math.max(1, Math.round(need / (S * w) - 1));
    const c = Math.max(1, Math.round((need / S - w) / (chNom * wch)));
    const cFilled = S * (1 + f) * w;
    const cOpenNom = S * (w + c * chNom * wch);

    plan.push({
      ring: k,
      sectors: S,
      splitFromPrev: split,
      filledInterior: f,
      openChains: c,
      cellWidthMm: need / S,
      cellHeightMm: h,
      radiusMm: rho,
      innerRadiusMm: prevRho,
      expectedEFilled: cFilled / need - 1,
      expectedEOpen: cOpenNom / need - 1,
    });
  }

  return plan;
}

/** Create a blank round grid with a validated ring plan. */
export function createRoundGrid(opts: {
  rings: number;
  mode: CellMode;
  params: ParamSet;
  palette?: PaletteColor[];
  baseStitch?: BaseStitch;
  startSectors?: number;
  leanRemedy?: LeanRemedy;
  leanPerRoundStitches?: number;
  yarnHandling?: YarnHandling;
  seamSpoke?: number;
  finishingRound?: boolean;
  hoopNote?: boolean;
  symmetryOrder?: number;
  ringColors?: string[];
  fill?: CellValue;
  title?: string;
}): RoundGrid {
  const palette = (opts.palette?.length ? opts.palette : defaultPalette()).map((c) => ({ ...c }));
  const baseStitch: BaseStitch =
    opts.baseStitch ?? (opts.mode === 'filet' ? 'dc' : opts.mode === 'stitch' ? 'dc' : 'sc');
  const plan =
    opts.mode === 'filet'
      ? planRoundFilet(opts.rings, opts.params, {
          stitch: baseStitch === 'hdc' ? 'hdc' : 'dc',
          startSectors: opts.startSectors,
        })
      : planRoundSolid(opts.rings, opts.params, {
          stitch: baseStitch,
          startSectors: opts.startSectors,
        });
  const fill = opts.fill ?? defaultCell(opts.mode, palette);
  const cells: CellValue[][] = plan.map((p) => Array.from({ length: p.sectors }, () => ({ ...fill })));
  const normSeam = opts.seamSpoke !== undefined ? normalizeSeamSpoke(plan, opts.seamSpoke) : undefined;
  return {
    version: 1,
    shape: 'round',
    mode: opts.mode,
    rings: plan.length,
    plan,
    cells,
    palette,
    baseStitch,
    ...(opts.mode === 'color' ? { leanRemedy: opts.leanRemedy ?? 'turn' } : {}),
    ...(opts.leanPerRoundStitches !== undefined ? { leanPerRoundStitches: opts.leanPerRoundStitches } : {}),
    ...(opts.yarnHandling ? { yarnHandling: opts.yarnHandling } : {}),
    ...(normSeam !== undefined ? { seamSpoke: normSeam } : {}),
    ...(opts.finishingRound !== undefined ? { finishingRound: opts.finishingRound } : {}),
    ...(opts.hoopNote !== undefined ? { hoopNote: opts.hoopNote } : {}),
    ...(opts.symmetryOrder !== undefined ? { symmetryOrder: opts.symmetryOrder } : {}),
    ...(opts.ringColors ? { ringColors: opts.ringColors.slice(0, plan.length) } : {}),
    ...(opts.title ? { title: opts.title } : {}),
  };
}

/**
 * The sector of a ring of `from` that lies under the middle of sector `s` of a ring of `to` sectors.
 * Whole numbers until the one division: `(s / to) * from` lands just under a whole number for some
 * counts (78, 84, 108), which moved a few stitches of a ring whose count had not changed.
 */
export function sameAngleSector(s: number, to: number, from: number): number {
  return Math.min(from - 1, Math.floor(((2 * s + 1) * from) / (2 * to)));
}

/** Resize a round grid to a new number of rings, preserving existing cell values by angular overlap. */
export function resizeRoundGrid(grid: RoundGrid, newRings: number, params: ParamSet): RoundGrid {
  const next = createRoundGrid({
    rings: newRings,
    mode: grid.mode,
    params,
    palette: grid.palette,
    baseStitch: grid.baseStitch,
    startSectors: grid.plan[0]?.sectors,
    leanRemedy: grid.leanRemedy,
    leanPerRoundStitches: grid.leanPerRoundStitches,
    yarnHandling: grid.yarnHandling,
    seamSpoke: grid.seamSpoke,
    finishingRound: grid.finishingRound,
    hoopNote: grid.hoopNote,
    symmetryOrder: grid.symmetryOrder,
    ringColors: grid.ringColors,
    title: grid.title,
  });
  for (let r = 0; r < Math.min(grid.rings, next.rings); r++) {
    const oldRow = grid.cells[r];
    const newRow = next.cells[r];
    for (let s = 0; s < newRow.length; s++) newRow[s] = { ...oldRow[sameAngleSector(s, newRow.length, oldRow.length)] };
  }
  if (grid.ringColors) {
    const fallback = grid.ringColors[grid.ringColors.length - 1] ?? grid.palette[0]?.key ?? 'A';
    next.ringColors = Array.from({ length: next.rings }, (_, r) => grid.ringColors![r] ?? fallback);
  }
  return next;
}
