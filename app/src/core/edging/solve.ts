/**
 * The repeat solver: every layer is worked in blocks of its own period (in stitches of the row
 * below); the strip's repeat width is the least common multiple of all the periods (and 3 for a
 * mesh heading), so every row's stitch count divides evenly. Where a layer's parameters are left
 * to the solver it picks, among the layer's options, the combination with the smallest repeat
 * (ties: closest to each layer's default). The number of repeats comes from the length asked for.
 */
import { LAYERS } from './layers';
import type { HeadingKind, Layer, LayerParams, LengthSpec } from './types';

export const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : Math.abs(a));
export const lcm = (a: number, b: number): number => (a && b ? (a / gcd(a, b)) * b : Math.max(a, b));
export const lcmAll = (xs: number[]) => xs.reduce((m, x) => lcm(m, x), 1);

/** Repeats are kept to this many (charts and the counter stay usable). */
export const MAX_REPEATS = 60;
export const MAX_COLUMNS = 480;
/** The narrowest repeat: plain layers (period 1, 2, 3) are counted in repeats of at least this many stitches. */
export const MIN_WIDTH = 4;

export interface Solved {
  /** per layer (same order as given): chosen parameters and period */
  layers: { params: LayerParams; period: number }[];
  /** the strip's repeat width (stitches of Row 1 per repeat) */
  width: number;
  /** adjacent rows whose blocks do not nest */
  clashes: number;
  /** the heading's period (an arch heading: its arch + 1) */
  headPeriod: number;
}

export function headingPeriod(h: HeadingKind): number {
  return h === 'mesh' ? 3 : h === 'arches' ? 4 : 1;
}

/**
 * The periods a heading can take, its default first. An arch heading (sc, ch L, sk L) is ch-3 by
 * default; when that does not nest with the row above it the solver may take the nearest arch that
 * does — ch-4 (period 5) or ch-2 (period 3) — rather than leave the clash.
 */
export function headingPeriods(h: HeadingKind): number[] {
  return h === 'arches' ? [4, 5, 3] : [headingPeriod(h)];
}

/**
 * Choose every layer's parameters so the repeat width is as small as it can be. Fixed parameters
 * (set by the user) are kept; the search is exhaustive over the options (a handful per layer).
 * Order of preference: fewest clashes, then the default heading, then the narrowest repeat, then
 * the layers' defaults. `closing`: the last layer is the insertion's closing row, which matches the
 * heading (an arch heading's closing arches take the heading's arch).
 */
export function solveRepeat(heading: HeadingKind, layers: Layer[], order?: number[], closing = false, fixedHeading = false): Solved {
  const opts = layers.map((l) => {
    const def = LAYERS[l.kind];
    const o = def.options(l.params ?? {});
    return o.map((p, i) => ({ params: p, period: def.period(p), cost: i }));
  });
  const tie = closing && heading === 'arches' && layers.length > 0 && layers[layers.length - 1].kind === 'arches';
  let best: { pick: number[]; width: number; cost: number; clash: number; head: number; hp: number } | null = null;
  const seq = order ?? layers.map((_, i) => i);
  const pick: number[] = new Array(layers.length).fill(0);
  (fixedHeading ? [headingPeriod(heading)] : headingPeriods(heading)).forEach((hp, head) => {
    if (tie) opts[opts.length - 1] = [{ params: { size: hp - 1 }, period: hp, cost: 0 }];
    const total = opts.reduce((n, o) => n * Math.max(1, o.length), 1);
    for (let it = 0; it < Math.min(total, 20000); it++) {
      let x = it;
      for (let i = 0; i < opts.length; i++) { pick[i] = x % opts[i].length; x = Math.floor(x / opts[i].length); }
      const width = lcmAll([hp, ...pick.map((k, i) => opts[i][k].period)]);
      const cost = pick.reduce((s, k, i) => s + opts[i][k].cost, 0);
      // rows worked over each other in blocks that do not nest put their stitches into spaces at
      // shifting places: avoid (period 1 rows fit anything)
      const ps = [hp, ...seq.map((i) => opts[i][pick[i]].period)];
      let clash = 0;
      for (let j = 1; j < ps.length; j++) if (!nests(ps[j - 1], ps[j])) clash++;
      if (!best || clash < best.clash || (clash === best.clash && (head < best.head || (head === best.head && (width < best.width || (width === best.width && cost < best.cost)))))) {
        best = { pick: pick.slice(), width, cost, clash, head, hp };
      }
    }
  });
  const hp0 = headingPeriods(heading)[0];
  const b = best ?? { pick: [], width: hp0, cost: 0, clash: 0, head: 0, hp: hp0 };
  if (tie) opts[opts.length - 1] = [{ params: { size: b.hp - 1 }, period: b.hp, cost: 0 }];
  // a repeat of at least MIN_WIDTH stitches (a plain strip counts its length in repeats too)
  const width = b.width * Math.ceil(MIN_WIDTH / b.width);
  return { layers: b.pick.map((k, i) => ({ params: opts[i][k].params, period: opts[i][k].period })), width, clashes: b.clash, headPeriod: b.hp };
}

/** Two periods nest when one divides the other (or either is 1). */
export const nests = (a: number, b: number) => a === 1 || b === 1 || a % b === 0 || b % a === 0;

/** Repeats for a length: whole repeats, at least 1, at most MAX_REPEATS (and MAX_COLUMNS stitches). */
export function repeatsFor(length: LengthSpec, width: number, stitchMm: number): { repeats: number; perSide?: number; capped: boolean } {
  const repeatMm = width * stitchMm;
  const cap = Math.max(1, Math.min(MAX_REPEATS, Math.floor((MAX_COLUMNS - 1) / width)));
  let k: number, perSide: number | undefined;
  if (length.mode === 'repeats') k = Math.round(length.repeats);
  else if (length.mode === 'cm') k = Math.round((length.cm * 10) / repeatMm);
  else if (length.mode === 'frame') {
    const f = framePlan(length, width, stitchMm);
    return { repeats: f.repeats, capped: f.capped };
  } else {
    perSide = Math.max(1, Math.round((length.sideCm * 10) / repeatMm));
    k = 4 * perSide + 4;
  }
  k = Math.max(1, k);
  const capped = k > cap;
  return { repeats: Math.min(k, cap), ...(perSide !== undefined ? { perSide } : {}), capped };
}

/** Stitches of Row 1 for k repeats of the given width: one more than k·width, so the row ends on a stitch. */
export const columnsFor = (width: number, repeats: number) => width * repeats + 1;

/**
 * Mitred frame: whole repeats along the width (kW) and the height (kH) of the inner edge, so every
 * side starts and ends on a block boundary — the corner stitch. Row 1 runs round all four sides:
 * 2·kW + 2·kH repeats, + 1 stitch. Kept within MAX_COLUMNS (the four sides scaled down together).
 */
export function framePlan(length: { widthCm: number; heightCm: number }, width: number, stitchMm: number): { sides: [number, number]; repeats: number; capped: boolean } {
  const repeatMm = width * stitchMm;
  let kW = Math.max(1, Math.round((length.widthCm * 10) / repeatMm));
  let kH = Math.max(1, Math.round((length.heightCm * 10) / repeatMm));
  const cap = Math.max(4, Math.floor((MAX_COLUMNS - 1) / width));
  const capped = 2 * (kW + kH) > cap;
  if (capped) {
    const f = cap / (2 * (kW + kH));
    kW = Math.max(1, Math.floor(kW * f)); kH = Math.max(1, Math.floor(kH * f));
  }
  return { sides: [kW, kH], repeats: 2 * (kW + kH), capped };
}
