/**
 * A blanket of squares or hexagons in the size asked for: how many motifs across and down come
 * nearest, joins included, and which number of rounds per motif would come nearer still.
 *
 * Squares: across and down are independent. Hexagons stand on a point in offset rows: "across" is
 * the hexagons in a row, and the shifted rows add half a hexagon to the width; "down" is the rows,
 * each ¾ of a hexagon's height further on. The sizes are those of the design (motifs.ts motifGridMm).
 */
import type { ParamSet } from '../params';
import { motifParams, type BlanketSpec } from './design';
import { buildMotif, joinWidthMm, motifGridMm, type MotifShape, type MotifSpec } from './motifs';

/** Most motifs across or down (the layout planner's own limit, core/motif/layout plan.ts). */
export const MAX_MOTIFS = 60;
/** "Near" a size: neither side more than this share off. */
export const NEAR = 0.05;

export interface MotifMeasure {
  shape: MotifShape;
  rounds: number;
  cols: number;
  rows: number;
  /** one motif, flat side to flat side */
  acrossCm: number;
  /** the blanket with its joins, as the pattern says it (one decimal) */
  widthCm: number;
  heightCm: number;
}
export interface MotifFit extends MotifMeasure {
  /** share by which the worse side misses the size asked for */
  off: number;
}

const cm = (mm: number) => +(mm / 10).toFixed(1);
const shapeOf = (style: MotifSpec['style']): MotifShape => (style === 'hexagon' ? 'hexagon' : 'square');

/** Whole count from 1 to MAX_MOTIFS whose length comes closest (the smaller on a tie). */
function nearest(length: (n: number) => number, target: number): number {
  let best = 1;
  for (let n = 2; n <= MAX_MOTIFS; n++) if (Math.abs(length(n) - target) < Math.abs(length(best) - target) - 1e-9) best = n;
  return best;
}

function measure(m: MotifSpec, P: ParamSet, acrossMm: number, cols: number, rows: number): MotifMeasure {
  const shape = shapeOf(m.style);
  const g = motifGridMm(shape, cols, rows, acrossMm, joinWidthMm(m.join, P));
  return { shape, rounds: m.rounds, cols, rows, acrossCm: cm(acrossMm), widthCm: cm(g.widthMm), heightCm: cm(g.heightMm) };
}

function fit(m: MotifSpec, P: ParamSet, widthCm: number, heightCm: number): MotifFit {
  const acrossMm = buildMotif(m.style, m.rounds, P).widthMm;
  const shape = shapeOf(m.style), joinW = joinWidthMm(m.join, P);
  const rows = nearest((n) => motifGridMm(shape, 1, n, acrossMm, joinW).heightMm, heightCm * 10);
  const cols = nearest((n) => motifGridMm(shape, n, rows, acrossMm, joinW).widthMm, widthCm * 10);
  const s = measure(m, P, acrossMm, cols, rows);
  return { ...s, off: Math.max(Math.abs(s.widthCm - widthCm) / widthCm, Math.abs(s.heightCm - heightCm) / heightCm) };
}

/** The motif blanket as it is now. */
export function measureMotifs(spec: BlanketSpec): MotifMeasure {
  const P = motifParams(spec), m = spec.motif;
  return measure(m, P, buildMotif(m.style, m.rounds, P).widthMm, m.cols, m.rows);
}

/** The motifs across and down that come nearest to a finished size (default: the size asked for). */
export function fitMotifs(spec: BlanketSpec, size: { widthCm: number; heightCm: number } = spec.size): MotifFit {
  return fit(spec.motif, motifParams(spec), size.widthCm, size.heightCm);
}

/**
 * When the motifs are too large (or too small) to come near: another number of rounds that helps.
 * One round more or fewer first; further away only when that does not come near. Undefined when the
 * size is near already or nothing makes a real difference.
 */
export function betterRounds(spec: BlanketSpec, size: { widthCm: number; heightCm: number } = spec.size, range = { min: 2, max: 12 }): MotifFit | undefined {
  const P = motifParams(spec);
  const at = (rounds: number) => fit({ ...spec.motif, rounds }, P, size.widthCm, size.heightCm);
  const now = at(spec.motif.rounds);
  if (now.off <= NEAR) return undefined;
  // a round further away has to earn its place: two hundredths nearer for each
  const cost = (f: MotifFit) => f.off + 0.02 * Math.abs(f.rounds - now.rounds);
  let best = now;
  for (let d = 1; d <= range.max - range.min && best.off > NEAR; d++) {
    const pair = [now.rounds - d, now.rounds + d].filter((r) => r >= range.min && r <= range.max).map(at);
    for (const f of pair) if (f.off < now.off - 0.01 && (f.off <= NEAR ? best.off > NEAR || f.off < best.off : best.off > NEAR && cost(f) < cost(best))) best = f;
  }
  return best === now ? undefined : best;
}
