// The planner's finished size in one sentence, for every tiling: what lies across and down is read
// off the pieces themselves (a row of triangles holds nearly two for each side's width, a honeycomb's
// rows are staggered), so the words are true whatever "Across" and "Down" count.
import { acrossDown, extentOf, fitCounts, pitchOf, type LayoutPlan } from '@/core/motif/layout';
import { inUnits, missShare, sizeBy, type Units } from '@/features/shared/sizeWords';

const NOUN: Record<string, string> = { square: 'square', hexagon: 'hexagon', octagon: 'octagon', triangle: 'triangle', pentagon: 'pentagon', circle: 'circle' };
const many = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** What the plan is made of: "12 rows of 9 squares", "7 rows of 9 and 8 hexagons by turns"; and what lies between and at the edges. */
export function piecesWords(plan: LayoutPlan): { main: string; more: string } {
  const noun = NOUN[plan.shape] ?? 'motif';
  const flat = plan.tiling.id === 'hex-flat';
  const on = plan.slots.filter((s) => !s.off);
  const whole = on.filter((s) => s.kind === plan.mainKind && s.part === 'full');
  const lines = new Map<number, number>();
  const at = (s: { cx: number; cy: number }) => (flat ? s.cx : s.cy);
  // the two ways a triangle points have their middles at different heights in one row: the row number tells them apart
  const keyOf = (s: (typeof on)[number]) => (plan.shape === 'triangle' ? s.row : Math.round(at(s)));
  for (const s of whole) lines.set(keyOf(s), (lines.get(keyOf(s)) ?? 0) + 1);
  const lens = [...lines.entries()].sort((a, b) => a[0] - b[0]).map((x) => x[1]);
  const [a, b] = lens;
  const line = flat ? 'column' : 'row';
  const turns = lens.length > 1 && lens.every((x, i) => x === (i % 2 ? b : a));
  const main = !lens.length ? many(0, noun)
    : turns && a !== b ? `${many(lens.length, line)} of ${a} and ${b} ${noun}s by turns`
      : turns || lens.length === 1 ? `${many(lens.length, line)} of ${many(a, noun)}`
        : `${many(whole.length, noun)} in ${many(lens.length, line)}`;
  const fill = on.filter((s) => s.kind !== plan.mainKind && s.part === 'full').length;
  const parts = on.length - whole.length - fill;
  const more = [fill ? `${many(fill, 'small piece')} between` : '', parts ? `${many(parts, 'part')} at the edges` : ''].filter(Boolean);
  return { main, more: more.length ? `, with ${more.join(' and ')},` : '' };
}

/** The size of one main motif as one would measure it: flat side to flat side, a triangle or pentagon along a side. */
const motifCm = (plan: LayoutPlan, side = plan.sideMm) => (plan.shape === 'triangle' || plan.shape === 'pentagon' ? side : pitchOf(plan.shape, side)) / 10;

export function planSize(plan: LayoutPlan): { now: { widthCm: number; heightCm: number }; wish?: { widthCm: number; heightCm: number }; off: number } {
  const now = { widthCm: plan.size.widthMm / 10, heightCm: plan.size.heightMm / 10 };
  const wish = plan.size.targetMm && { widthCm: plan.size.targetMm.w / 10, heightCm: plan.size.targetMm.h / 10 };
  return { now, wish, off: wish ? missShare(now, wish) : 0 };
}

/** "12 rows of 9 squares of 12.5 cm make 115 × 153 cm with the border, the nearest to 120 × 150 cm." */
export function planSentence(plan: LayoutPlan, u: Units): string {
  const { now, wish } = planSize(plan);
  const sided = plan.shape === 'triangle' || plan.shape === 'pentagon' ? ' a side' : '';
  const { main, more } = piecesWords(plan);
  return `${main} of ${inUnits(motifCm(plan), u, 1)} ${u}${sided}${more} make ${sizeBy(now, u)} ${u}${plan.size.borderMm ? ' with the border' : ''}${wish ? `, the nearest to ${sizeBy(wish, u)} ${u}` : ''}.`;
}

/** When the motifs are too large to come near: the motif size nearest to theirs (cm) that would. */
export function betterMotifCm(plan: LayoutPlan, near: number): { cm: number; across: number; down: number } | undefined {
  const wish = plan.size.targetMm;
  if (!wish || planSize(plan).off <= near) return undefined;
  const pitch = pitchOf(plan.shape, plan.sideMm), bw = 2 * plan.size.borderMm, W = wish.w - bw, H = wish.h - bw;
  if (W <= 0 || H <= 0) return undefined;
  for (let d = 2; d <= 60; d++) for (const k of [1 - d / 100, 1 + d / 100]) {
    const side = plan.sideMm * k, s = side * (1 + plan.size.gapMm / (pitch * k));
    const f = fitCounts(plan.tiling.id, s, plan.shape, W, H, plan.spec.options);
    const e = extentOf(plan.tiling.id, s, plan.shape, f.cols, f.rows, plan.spec.options);
    if (Math.max(Math.abs(e.w - W) / wish.w, Math.abs(e.h - H) / wish.h) <= near * 0.6) { const [across, down] = acrossDown(plan.tiling.id, f); return { cm: motifCm(plan, side), across, down }; }
  }
  return undefined;
}
