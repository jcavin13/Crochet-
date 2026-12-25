// The size of a blanket of squares: choosing a size sets the numbers across and down, setting the
// numbers by hand sets the size. Pure edits of the spec, so that Undo covers every one of them.
import { BLANKET_SIZES, NEAR, fitMotifs, measureMotifs, type BlanketSpec, type MotifFit, type MotifMeasure } from '@/core/blanket';
import { inUnits, missShare, sizeBy, type Units } from '@/features/shared/sizeWords';

type Size = { preset?: string; widthCm: number; heightCm: number };

export interface MotifSizeView {
  /** the blanket as it is */
  now: MotifMeasure;
  /** the size asked for, when the numbers follow one (undefined: they were set by hand) */
  wish?: Size;
  /** how far the blanket is from the wish, as a share of the worse side */
  off: number;
  /** the size button that is true: the one chosen, or by hand one that the blanket comes near */
  preset?: string;
}

/** Do the numbers follow a size asked for, or were they set by hand? No flag is kept: by hand, the size is the blanket's own. */
export function motifSizeView(spec: BlanketSpec): MotifSizeView {
  const now = measureMotifs(spec);
  const own = now.widthCm === spec.size.widthCm && now.heightCm === spec.size.heightCm;
  const f: MotifFit = fitMotifs(spec);
  if (!own && f.cols === spec.motif.cols && f.rows === spec.motif.rows) {
    const p = BLANKET_SIZES.find((s) => s.widthCm === spec.size.widthCm && s.heightCm === spec.size.heightCm);
    return { now, wish: spec.size, off: f.off, preset: p?.id };
  }
  const near = BLANKET_SIZES.map((s) => ({ id: s.id, off: missShare(now, s) })).filter((x) => x.off <= NEAR).sort((a, b) => a.off - b.off)[0];
  return { now, off: 0, preset: near?.id };
}

/** A size that is neither followed nor the blanket's own (designs from before the numbers followed the size). */
const untold = (spec: BlanketSpec) => { const v = motifSizeView(spec); return !v.wish && (v.now.widthCm !== spec.size.widthCm || v.now.heightCm !== spec.size.heightCm); };

/** Ask for a size: the numbers of motifs that come nearest. */
export function askSize(spec: BlanketSpec, size: Size): BlanketSpec {
  const f = fitMotifs(spec, size);
  return { ...spec, size, motif: { ...spec.motif, cols: f.cols, rows: f.rows } };
}

/** The size told truly: the blanket's own, under no size's name. */
export function ownSize(spec: BlanketSpec): BlanketSpec {
  const m = measureMotifs(spec);
  return { ...spec, size: { widthCm: m.widthCm, heightCm: m.heightCm } };
}

/**
 * Any other change to a motif blanket. Numbers across or down moved by hand: the size follows them.
 * Everything else that changes the size of a motif (rounds, shape, join, yarn, gauge): a size asked
 * for is kept and the numbers follow; numbers set by hand are kept and the size follows.
 */
export function changeMotifs(spec: BlanketSpec, change: Partial<BlanketSpec>): BlanketSpec {
  const next = { ...spec, ...change };
  if (next.construction !== 'motif' || change.size) return next;
  if (spec.construction !== 'motif') return askSize(next, next.size);
  const a = measureMotifs(spec), b = measureMotifs(next);
  if (a.cols !== b.cols || a.rows !== b.rows) return ownSize(next);
  if (a.acrossCm === b.acrossCm && a.widthCm === b.widthCm && a.heightCm === b.heightCm && a.shape === b.shape) return change.motif && untold(spec) ? ownSize(next) : next;
  return motifSizeView(spec).wish ? askSize(next, next.size) : ownSize(next);
}

/* ------------------------------------------------------------------ in words */

/** "10 × 12 squares of 12.5 cm make 128 × 153 cm" */
export function motifsMake(m: MotifMeasure, u: Units): string {
  const one = m.cols * m.rows === 1, noun = m.shape === 'hexagon' ? 'hexagon' : 'square';
  return `${one ? `One ${noun}` : `${m.cols} × ${m.rows} ${noun}s`} of ${inUnits(m.acrossCm, u, 1)} ${u} ${one ? 'makes' : 'make'} ${sizeBy(m, u)} ${u}`;
}

/** What the blanket is now, and the size it is nearest to when one was asked for. */
export const sizeSentence = (v: MotifSizeView, u: Units): string => `${motifsMake(v.now, u)}${v.wish ? `, the nearest to ${sizeBy(v.wish, u)} ${u}` : ''}.`;
