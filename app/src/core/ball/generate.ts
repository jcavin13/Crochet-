/**
 * "Surprise me": a lace ball from a seed. The same seed and the same choices kept give the same ball within one version of
 * the app; it is not frozen yet, so the next version may draw another. A draft with a fault is thrown away and drawn again.
 */
import { prng } from '../generate/random';
import { findBall, sketchBall } from './plan';
import { leastOf, mostOf } from './reach';
import { LOOPS_IN_TURN, RIBBON_TURNS } from './spiral';
import { BallError, FORMS, PICOTS, TWO_COLOURS, WAYS, type BallColor, type BallDesign, type BallPlan, type Construction, type Idea } from './types';

/**
 * The version of "Surprise me". Within a version the same seed and the same choices kept give the same ball and the same text; a change
 * that draws other balls needs the next number.
 */
export const BALL_GENERATOR_VERSION = 1;

/** What the person has settled; everything else is drawn. */
export type BallKeep = Partial<Pick<BallDesign, 'threadId' | 'hookMm' | 'diameterCm' | 'order' | 'construction' | 'idea' | 'color' | 'second'>>;

const COLORS: readonly BallColor[] = [
  { name: 'White', hex: '#f6f3ec' }, { name: 'White', hex: '#f6f3ec' }, { name: 'Ecru', hex: '#eadfc6' }, { name: 'Holly red', hex: '#a83232' }, { name: 'Old gold', hex: '#cfa445' },
  { name: 'Ice blue', hex: '#a9c3d6' }, { name: 'Pine', hex: '#3f6a55' }, { name: 'Silver grey', hex: '#c3c5c8' }, { name: 'Plum', hex: '#7b4a68' },
];
/** How light a colour is, 0 to 255. */
const light = (c: BallColor) => { const [r, g, b] = [1, 3, 5].map((k) => parseInt(c.hex.slice(k, k + 2), 16)); return 0.3 * r + 0.6 * g + 0.1 * b; };
/** A second colour that can be told from the first across a room. */
const second = (r: Rand, first: BallColor): BallColor => pick(r, COLORS.filter((c, k) => Math.abs(light(c) - light(first)) > 60 && COLORS.findIndex((x) => x.name === c.name) === k));
const NAMES: Readonly<Record<Idea, readonly string[]>> = {
  star: ['Pole star', 'Frost flower', 'Clear night', 'Snow light'], leaves: ['Lantern', 'Orange peel', 'Hot-air balloon', 'Melon'], pineapple: ['Pineapple glass', 'Hothouse', 'Sugar pine'],
  swirl: ['Eddy', 'Weathervane', 'Slow wind', 'Whirl'], fans: ['Feather', 'Fern', 'Shell walk', 'Plume'], puffs: ['Mistletoe', 'Snowberry', 'Hoar frost', 'Bead net'],
  wheel: ['Merry-go-round', 'Mill wheel', 'Spinning top', 'Clockwork'], scales: ['Fir cone', 'Roof tiles', 'Owl', 'Artichoke'], net: ['One thread', 'Fishing float', 'Long way round'], ribbon: ['Ribbon', 'Barber pole', 'Winding path', 'Streamer'],
  web: ['Cobweb', 'Morning dew', 'Attic window'], lotus: ['Water lilies', 'Clasped hands', 'Magnolia'], argyle: ['Harlequin', 'Kite tails', 'Card house'], chequers: ['Chessboard', 'Kitchen floor', 'Patchwork'],
  belt: ['Sampler', 'Gingerbread', 'Keepsake'], firs: ['Winter wood', 'Christmas Eve', 'Edge of the forest'], drops: ['Raindrops', 'Umbrella', 'April shower'], stripes: ['Candy cane', 'Sweet shop', 'Peppermint'],
  berries: ['Snowball', 'Bramble', 'Hailstones'], ropes: ['String of pearls', 'Necklace', 'Beaded curtain'],
};
type Rand = () => number;
const pick = <T,>(r: Rand, xs: readonly T[]): T => xs[Math.min(xs.length - 1, Math.floor(r() * xs.length))];
function weighted<T>(r: Rand, xs: readonly (readonly [T, number])[]): T {
  let x = r() * xs.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of xs) { x -= w; if (x < 0) return v; }
  return xs[xs.length - 1][0];
}
const LIKED: Readonly<Record<Idea, number>> = { star: 3, leaves: 2, pineapple: 1.5, swirl: 2.5, fans: 2, puffs: 2.5, wheel: 2.5, scales: 3, net: 1.5, ribbon: 2,
  web: 2.5, lotus: 2.5, argyle: 2.5, chequers: 1.5, belt: 2.5, firs: 3, drops: 0.5, stripes: 3.5, berries: 2, ropes: 2.5 };

/** Repeats that suit an idea at a size, and how much each is liked: the wider ones need more of the ball for each. */
export function suited(idea: Idea, cm: number): readonly (readonly [number, number])[] {
  const all: Readonly<Record<Idea, readonly number[]>> = {
    star: cm < 7.5 ? [6] : [6, 7, 8], leaves: [6, 7, 8, 9, 10], pineapple: cm < 9.5 ? [6] : [6, 7], swirl: [6, 7, 8, 9, 10], fans: cm < 7.5 ? [6, 7, 8] : [8, 9, 10], puffs: cm < 7.5 ? [10, 11, 12] : [12, 11, 7, 8],
    wheel: [6, 7, 8, 9, 10], scales: [6, 7, 10, 11, 12], net: [15, 16, 17, 18, 19, 20], ribbon: RIBBON_TURNS,
    // the spokes 12 to 17 mm apart, and pictures as large as there is room for
    web: cm < 7.5 ? [6, 7, 8] : cm < 9 ? [8, 9, 10] : [9, 10, 11], lotus: cm < 8 ? [6] : [6, 7, 8], argyle: cm < 7.5 ? [6] : [6, 7, 8], chequers: cm < 7.5 ? [6] : [6, 7, 8], belt: cm < 9 ? [6] : [6, 7],
    firs: cm < 7.5 ? [6, 7] : [7, 8, 9], drops: cm < 7.5 ? [6, 7] : [6, 7, 8], stripes: cm < 7.5 ? [6] : [6, 7, 8], berries: [6, 7, 8, 9, 10], ropes: cm < 8 ? [6, 7, 8] : cm < 9 ? [7, 8, 9] : [8, 9, 10],
  };
  // (spokes between hoops lie well with six repeats, and only now and then with more: tried at 6.5, 8 and 9.5 cm)
  return all[idea].map((n) => [n, (idea !== 'net' && idea !== 'ribbon' && n % 2 ? 0.35 : 1) * (idea === 'wheel' && n > 6 ? 0.3 : 1)] as const);
}

/** Share of each round that is close stitches, not loops. */
export const solidity = (p: BallPlan): number[] => p.rounds.map((r) => r.tier.spots.reduce((n, x) => n + (x.e.kind === 'st' && x.e.type !== 'sc' ? x.w : 0), 0) / r.tier.arc);

/** What is wrong with a drawn ball, in words for tests; empty: it may be shown. */
export function ballFaults(p: BallPlan): string[] {
  const out: string[] = [], d = p.design, open = d.idea === 'net', body = p.rounds.slice(1, d.construction === 'halves' ? undefined : -2);
  if (Math.abs(p.offPct) > 4) out.push('size');
  if (p.warnings.some((w) => /pulled tight/.test(w))) out.push('tight');
  if (p.warnings.some((w) => /a little full/.test(w))) out.push('full');
  if (p.warnings.some((w) => /much harder/.test(w))) out.push('strained');
  // (tried on its balloon, that has the last word on what is too full)
  if (!p.balloon && body.some((r) => r.tier.width / r.tier.arc > 1.55)) out.push('ruffled');
  if (p.rounds.some((r) => r.tier.crowd > 0.3)) out.push('crowded');
  // one round after another of nothing but loops is a hole in the design
  const solid = solidity(p), has = solid.map((x) => x > 0.08); let run = 0, longest = 0;
  for (const x of has.slice(1)) { run = x ? 0 : run + 1; longest = Math.max(longest, run); }
  if (!open && longest > (d.idea === 'wheel' ? 2 : 3)) out.push('empty');
  const mean = solid.slice(1).reduce((s, x) => s + x, 0) / Math.max(1, solid.length - 1);
  if (!open && mean < 0.09) out.push('dull');
  // (where a whole ball closes there is hardly any room, and any stitch is too much for it)
  const close = d.construction === 'halves' ? mean : solid.slice(1, -2).reduce((s, x) => s + x, 0) / Math.max(1, solid.length - 3);
  if (close > 0.86) out.push('heavy');
  // loops so long that they hang from the ball or catch on the tree
  if (p.rounds.some((r) => r.tier.spots.some((x) => x.e.kind === 'sp' && x.e.len > (d.construction === 'spiral' ? 12 : 9)))) out.push('long loops');
  if (p.rounds.length < (d.construction === 'halves' ? 6 : 14)) out.push('too short');
  return out;
}

/** The seed's own row of random numbers. */
export const randomOf = (seed: number): Rand => prng((Math.imul(seed >>> 0, 0x9e3779b1) ^ 0xba11) >>> 0);
/** One draw, not looked at yet. */
export function drawBall(r: Rand, seed: number, keep: BallKeep = {}): BallDesign {
  const wish = keep.diameterCm ?? 6 + 0.5 * Math.floor(9 * r()), thread = keep.threadId ?? 'thread-10_1.5mm';
  const way: Construction = keep.construction ?? (keep.idea ? pick(r, WAYS[keep.idea]) : weighted(r, ([['halves', 3.4], ['one-piece', 4.8], ['spiral', 1.4]] as const).filter(([w]) => !keep.second || TWO_COLOURS.some((i) => WAYS[i].includes(w)))));
  const all = (Object.keys(WAYS) as Idea[]).filter((i) => WAYS[i].includes(way) && (i !== 'pineapple' || wish >= 9) && (keep.diameterCm === undefined || (wish >= leastOf(i, thread) && wish <= mostOf(i, thread)))), both = keep.second ? all.filter((i) => TWO_COLOURS.includes(i)) : [];
  // (a second colour that is settled is to be seen; a spiral has no use for it)
  const ideas = (both.length ? both : all).map((i) => [i, LIKED[i]] as const);
  // (a size that is settled stays; one that is drawn is brought to what the idea has room for in this thread)
  const idea = keep.idea ?? weighted(r, ideas), spiral = way === 'spiral', cm = keep.diameterCm ?? Math.min(mostOf(idea, thread), Math.max(leastOf(idea, thread), wish));
  const kept = keep.order !== undefined && (spiral ? keep.order >= LOOPS_IN_TURN.least : keep.order <= 12) && (idea !== 'ribbon' || RIBBON_TURNS.includes(keep.order));
  const order = kept ? keep.order! : weighted(r, suited(idea, cm)), forms = FORMS[idea]?.length ?? 1, form = Math.floor(r() * forms), picots = PICOTS.includes(idea) && r() < 0.35;
  // stripes need both colours; the others may have them
  const two = idea === 'stripes' || (TWO_COLOURS.includes(idea) && (!!keep.second || r() < 0.4)), color = keep.color ?? pick(r, COLORS);
  return {
    title: pick(r, NAMES[idea]), threadId: thread, ...(keep.hookMm ? { hookMm: keep.hookMm } : {}), diameterCm: cm, order, construction: way, idea,
    ...(form ? { form } : {}), ...(picots ? { picots } : {}), color, ...(two ? { second: keep.second ?? second(r, color) } : {}), seed,
  };
}

/** So many draws are made for one ball; from the last few on, one that the pencil finds fault with is put on its balloon all the same. */
export const DRAWS = 18;
const ANYHOW = 15;
/** One draw looked at: the ball, if there is one, and how many faults it has. The size range of its balloon is worked out by `whole` only. */
export interface Tried { faults: number; whole(): BallPlan }
export function tryDraw(design: BallDesign, draw: number): Tried | null {
  try {
    // with the pencil first; then on the balloon
    if (draw < ANYHOW && ballFaults(sketchBall(design)).some((x) => x !== 'size')) return null;
    const f = findBall(design);
    return { faults: ballFaults(f.plan).length, whole: f.whole };
  } catch (e) { if (!(e instanceof BallError)) throw e; return null; }
}
/** The balls a seed draws, one after the other: which they are does not depend on how the ones before turned out, so they can be looked at side by side. */
export function drawsOf(seed: number, keep: BallKeep = {}): BallDesign[] { const r = randomOf(seed); return Array.from({ length: DRAWS }, () => drawBall(r, seed, keep)); }

/** A design from a seed. `keep`: what the person has settled. */
export const randomBall = (seed: number, keep: BallKeep = {}): BallDesign => randomPlan(seed, keep).design;
/** The same, worked out and tried on its balloon already (`planBall` of the design gives the same again): the first draw without a fault, else the first of those with the fewest. */
export function randomPlan(seed: number, keep: BallKeep = {}): BallPlan {
  let least: Tried | undefined;
  for (const [k, design] of drawsOf(seed, keep).entries()) {
    const t = tryDraw(design, k);
    if (t && !t.faults) return t.whole();
    if (t && (!least || t.faults < least.faults)) least = t;
  }
  if (!least) throw new BallError(NOTHING);
  return least.whole();
}
export const NOTHING = 'No ball could be made with these choices. Try another size, thread or construction.';
