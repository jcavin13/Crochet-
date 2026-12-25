/**
 * "Surprise me" for lace on a form: a design from a seed, within one shape. A draft with a fault is thrown away and drawn again.
 *
 * NOT FIXED YET. The same seed and the same choices kept give the same design within one build of the app only. Before the release the version
 * becomes 1, golden hashes are recorded for it (as in core/ball/generate.test.ts), and from then on a change that draws other designs needs the
 * next number. Until then saved patterns are kept as text, whatever is drawn later.
 */
import { BallError, type BallColor } from '../ball/types';
import { prng } from '../generate/random';
import { edgesFor, leastIn, MEASURES, ordersFor, sizeFor, takesSecond, VARIANTS, withForm } from './choices';
import { planForm, planIfGood, sketchForm } from './plan';
import { suitedTo } from './suited';
import { FormError, type Edge, type FormDesign, type FormIdea, type FormPlan, type Shape } from './types';

/** Released 2026-12-25: the same number, with the same things settled, gives the same piece for good (seed contract, decision 65; golden hashes in generate.test.ts). */
export const FORM_GENERATOR_VERSION = 1;

/** What the person has settled; the rest is drawn. The shape always is. */
export type FormKeep = Pick<FormDesign, 'shape'> & Partial<Pick<FormDesign, 'size' | 'threadId' | 'hookMm' | 'idea' | 'order' | 'edge' | 'color' | 'second'>>;

const COLORS: readonly BallColor[] = [
  { name: 'White', hex: '#f6f3ec' }, { name: 'White', hex: '#f6f3ec' }, { name: 'Ecru', hex: '#eadfc6' }, { name: 'Holly red', hex: '#a83232' }, { name: 'Old gold', hex: '#cfa445' },
  { name: 'Ice blue', hex: '#a9c3d6' }, { name: 'Pine', hex: '#3f6a55' }, { name: 'Silver grey', hex: '#c3c5c8' }, { name: 'Plum', hex: '#7b4a68' },
], named = (...ns: string[]) => ns.map((n) => COLORS.find((c) => c.name === n)!);
/** Colours that suit a shape, white more often. */
const HUES: Readonly<Record<Shape, readonly BallColor[]>> = {
  tree: named('Pine', 'Pine', 'White', 'White', 'Ecru', 'Old gold'), bell: named('White', 'Old gold', 'Ecru', 'Ice blue', 'Holly red', 'Silver grey'), icicle: named('White', 'White', 'Ice blue', 'Silver grey'),
  egg: [...named('White', 'Ecru'), { name: 'Primrose', hex: '#ecd98a' }, { name: 'Lilac', hex: '#c3b1d8' }, { name: 'Blush', hex: '#e8b9b4' }, { name: 'Mint', hex: '#b5d3c0' }], angel: named('White', 'White', 'Ecru', 'Ice blue'), lantern: named('White', 'White', 'Ecru', 'Old gold'),
};
/**
 * The name of a drawn one: a word from its number, then what it looks like ("Harbour petal bell"). Numbers that differ by less than there are
 * words have different words, so whoever hands out the numbers can see to it that no two in a row are called the same (features/ornaments).
 */
const WORDS = ['Market', 'Harbour', 'Attic', 'Starlit', 'Meadow', 'Station', 'Quiet', 'Orchard', 'Midnight', 'Cottage', 'River', 'Morning', 'Forest', 'Bakery', 'Northern', 'Garden', 'Twilight', 'Village', 'Mountain', 'Kitchen', 'Moonlit', 'Bridge', 'Valley', 'Window',
  'Island', 'Evening', 'Hearth', 'Lakeside', 'Barn', 'Sunday', 'Hill', 'School'] as const;
export const nameWord = (seed: number): string => WORDS[(seed >>> 0) % WORDS.length];
const LOOKS: Readonly<Record<FormIdea, string>> = {
  star: 'star', leaves: 'ribbon', fans: 'shell', scales: 'scale', puffs: 'puff', wheel: 'basket', pineapple: 'pineapple', swirl: 'swirl', berries: 'berry', boughs: 'fan', petals: 'petal', web: 'web', diamonds: 'diamond', chequers: 'chequer',
  belt: 'picture', arches: 'arch', twist: 'spiral', ropes: 'bead', ribs: 'pleat', tiers: 'flounce', garland: 'garland',
};
type Rand = () => number;
const pick = <T,>(r: Rand, xs: readonly T[]): T => xs[Math.min(xs.length - 1, Math.floor(r() * xs.length))];
const light = (c: BallColor) => { const [r, g, b] = [1, 3, 5].map((k) => parseInt(c.hex.slice(k, k + 2), 16)); return 0.3 * r + 0.6 * g + 0.1 * b; };
const second = (r: Rand, first: BallColor): BallColor => pick(r, COLORS.filter((c, k) => Math.abs(light(c) - light(first)) > 60 && COLORS.findIndex((x) => x.name === c.name) === k));

/** An icicle stays the colour of ice. */
const icy = (first: BallColor): BallColor => named(first.name === 'White' ? 'Ice blue' : 'White')[0];

/** The seed's own row of random numbers. */
export const drawnFrom = (seed: number, shape: Shape): Rand => prng((Math.imul(seed >>> 0, 0x9e3779b1) ^ (0xf0 + shape.length * 257 + shape.charCodeAt(0))) >>> 0);
/** Sizes that are drawn: usual ones, some larger, some smaller. */
const USUAL: Readonly<Record<Shape, readonly FormDesign['size'][]>> = {
  tree: [{ high: 100, wide: 65 }, { high: 125, wide: 80 }, { high: 140, wide: 85 }], bell: [{ ball: 40 }, { ball: 45 }, { ball: 50 }], egg: [{ high: 70 }, { high: 80 }, { high: 90 }], icicle: [{ high: 120, wide: 16 }, { high: 125, wide: 26 }, { high: 140, wide: 20 }],
  lantern: [{ around: 220, high: 85 }, { around: 230, high: 85 }, { around: 240, high: 90 }], angel: [{ high: 115 }, { high: 125 }, { high: 130 }],
};
/** One draw, not looked at yet. */
export function drawForm(r: Rand, seed: number, keep: FormKeep): FormDesign {
  const { shape } = keep, threadId = keep.threadId ?? 'thread-10_1.5mm', all = suitedTo(shape).filter(([i, orders]) => (!keep.order || (keep.size ? ordersFor(shape, i, { size: keep.size, threadId }) : orders).includes(keep.order)) && (!keep.second || takesSecond({ shape, idea: i, form: i === 'web' ? 1 : 0 }))), from = all.length ? all : suitedTo(shape);
  // (every idea as often as any other: there are few enough of them for each shape)
  const idea: FormIdea = keep.idea ?? pick(r, from)[0], orders = from.find(([i]) => i === idea)?.[1] ?? [6], order = keep.order ?? pick(r, orders), forms = VARIANTS[idea]?.length ?? 1, form = keep.second && idea === 'web' ? 1 : Math.floor(r() * forms);
  const wish = pick(r, USUAL[shape]), size = keep.size ?? sizeFor(shape, Object.fromEntries(MEASURES[shape].map((m) => [m.key, Math.max(leastIn(m, threadId), wish[m.key]!)])));
  const edges = edgesFor({ shape, idea }), edge: Edge = keep.edge && edges.includes(keep.edge) ? keep.edge : pick(r, edges), color = keep.color ?? pick(r, HUES[shape]), lip = r() < 0.6;
  const two = keep.second ?? (takesSecond({ shape, idea, form }) && (idea === 'garland' || idea === 'twist' || r() < 0.6) ? (shape === 'angel' ? pick(r, named('Old gold', 'Old gold', 'Silver grey')) : shape === 'icicle' ? icy(color) : second(r, color)) : undefined);
  return { ...withForm({ title: `${nameWord(seed)} ${LOOKS[idea]} ${shape}`, shape, size, idea, ...(form ? { form } : {}), order, edge, ...(shape === 'bell' && lip ? { flare: 1 } : {}), threadId, ...(keep.hookMm ? { hookMm: keep.hookMm } : {}), color, ...(two ? { second: two } : {}) }, {}), seed };
}

/** Share of a round that is close stitches, not loops. */
const solid = (p: FormPlan): number[] => p.pieces.flatMap((x) => x.rounds.slice(1, x.spec.to).flatMap((r) => (r.tier ? [r.tier.spots.reduce((n, q) => n + (q.e.kind === 'st' && q.e.type !== 'sc' ? q.w : 0), 0) / r.tier.arc] : [])));
/** What is wrong with a drawn design, in words for tests; empty: it may be shown. */
export function formFaults(p: FormPlan): string[] {
  const out: string[] = [], s = solid(p), mean = s.reduce((a, b) => a + b, 0) / Math.max(1, s.length), body = p.pieces.flatMap((x) => x.rounds.slice(0, x.spec.to));
  if (p.warnings.length) out.push('lies badly');
  if (mean < 0.07) out.push('dull');
  if (mean > 0.97) out.push('heavy');
  // (loops so long that they hang down or catch; a belt of pictures needs them between its figures)
  if (body.some((r) => r.tier?.spots.some((x) => x.e.kind === 'sp' && x.e.len > (p.design.idea === 'belt' ? 20 : 13)))) out.push('long loops');
  if (body.some((r) => (r.tier?.crowd ?? 0) > 0.35)) out.push('crowded');
  return out;
}
/** A design from a seed, worked out and tried on its form already. */
export function randomForm(seed: number, keep: FormKeep): FormPlan {
  const r = drawnFrom(seed, keep.shape); let least: { plan: FormPlan; faults: number } | undefined;
  for (let tries = 0; tries < 16; tries++) {
    const d = drawForm(r, seed, keep);
    // (kept repeats that do not go with the size that was drawn)
    if (keep.order && d.order !== keep.order && tries < 13) continue;
    try {
      if (formFaults(sketchForm(d)).length && tries < 13) continue;
      const plan = tries < 12 ? planIfGood(d, 5) : planForm(d), faults = formFaults(plan).length;
      if (!faults) return plan;
      if (!least || faults < least.faults) least = { plan, faults };
    } catch (e) { if (!(e instanceof FormError || e instanceof BallError)) throw e; }
  }
  if (!least) throw new FormError('Nothing could be made with these choices. Let one of them go.');
  return least.plan;
}
