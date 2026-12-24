/**
 * "Surprise me": a lace shawl from a seed. The same seed and the same choices kept give the same shawl within one version of the
 * app. A draft whose rows are too tight or too full for its shape is thrown away and the next one drawn; `randomTried` also pins
 * each one out and goes on until one lies flat.
 */
import { prng } from '../generate/random';
import { rowFit } from '../sim/shawl';
import { BORDERS, type Border } from './border';
import { planShawl, tryOut, widthOf } from './plan';
import { FORMS, IDEAS, SHAPES, ShawlError, type Idea, type Shape, type ShawlColor, type ShawlDesign, type ShawlPlan } from './types';

/** Within a version the same seed and the same choices give the same text; a change that draws other shawls needs the next number. */
export const SHAWL_GENERATOR_VERSION = 1;

/** What the person has settled; everything else is drawn. */
export type ShawlKeep = Partial<Pick<ShawlDesign, 'shape' | 'idea' | 'border' | 'yarn' | 'size' | 'cm' | 'colors'>>;

type Rand = () => number;
const pick = <T,>(r: Rand, xs: readonly T[]): T => xs[Math.min(xs.length - 1, Math.floor(r() * xs.length))];
function weighted<T>(r: Rand, xs: readonly (readonly [T, number])[]): T {
  let x = r() * xs.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of xs) { x -= w; if (x < 0) return v; }
  return xs[xs.length - 1][0];
}

const LIKED: Readonly<Record<Idea, number>> = { net: 1, clusters: 1.5, bands: 2.5, diamonds: 3, leaves: 3, steps: 2, star: 2.5, pineapples: 3 };
/** The ideas that can be told in colours; a figure is lost among stripes. */
export const STRIPED: readonly Idea[] = ['clusters', 'bands'];
const NAMES: Readonly<Record<Idea, readonly string[]>> = {
  net: ['Morning mist', 'Fishing net', 'Breath', 'Open window'], clusters: ['Garden wall', 'Sunday', 'Cobblestones', 'Allotment'], bands: ['Shoreline', 'Terraces', 'Long shadows', 'Fields from the air'],
  diamonds: ['Kite day', 'Harlequin', 'Trellis', 'Lattice window'], leaves: ['Beech hedge', 'Under the birches', 'Leaf fall', 'Orchard'], steps: ['Stairwell', 'Harbour steps', 'Tiled hall', 'Garden path'],
  star: ['First snow', 'Hoar frost', 'Winter evening', 'Clear night'], pineapples: ['Hothouse', 'Sugar loaf', 'Summer kitchen', 'Orangery'],
};
const C = (name: string, hex: string): ShawlColor => ({ name, hex });
/**
 * Every colour stands out from the page, light or dark (a contrast of 1.6 at least against the stage of the 3D view in either theme): no white, no black.
 */
const SINGLE: readonly ShawlColor[] = [C('Heather', '#9a7fa3'), C('Moss', '#7f8f5a'), C('Rust', '#b5603c'), C('Slate blue', '#5f7d99'), C('Raspberry', '#a8485f'), C('Oat', '#d1bd93'), C('Pine', '#40695a'), C('Honey', '#d2a24c'), C('Pearl grey', '#b9bcc2'), C('Aubergine', '#6d4a6a')];
const PAIRS: readonly (readonly ShawlColor[])[] = [
  [C('Oat', '#d1bd93'), C('Pine', '#40695a')], [C('Midnight', '#3f4f78'), C('Honey', '#dcae5c')], [C('Pearl grey', '#b5b9c1'), C('Raspberry', '#a8485f')], [C('Wheat', '#d6c08c'), C('Slate blue', '#5f7d99')],
  [C('Aubergine', '#6d4a6a'), C('Blush', '#dcb0a4')], [C('Moss', '#7f8f5a'), C('Wheat', '#d6c08c')], [C('Rust', '#b5603c'), C('Oat', '#d1bd93')],
];
const THREES: readonly (readonly ShawlColor[])[] = [
  [C('Pine', '#40695a'), C('Honey', '#dcae5c'), C('Wheat', '#d6c08c')], [C('Midnight', '#3f4f78'), C('Raspberry', '#a8485f'), C('Pearl grey', '#b5b9c1')], [C('Aubergine', '#6d4a6a'), C('Rust', '#c0704a'), C('Blush', '#dcb0a4')],
];

/** All the colours it draws from. */
export const SHAWL_COLORS: readonly ShawlColor[] = [...SINGLE, ...PAIRS.flat(), ...THREES.flat()];

/** The seed's own row of random numbers. */
export const randomOf = (seed: number): Rand => prng((Math.imul(seed >>> 0, 0x9e3779b1) ^ 0x5a31) >>> 0);

/** One draw, not looked at yet. */
export function drawShawl(r: Rand, seed: number, keep: ShawlKeep = {}): ShawlDesign {
  // (every choice takes its number whether it is needed or not, so that keeping one does not change the others)
  const u = [r(), r(), r(), r(), r(), r(), r(), r()], at = (k: number): Rand => () => u[k];
  const shapes = SHAPES.filter((s) => !keep.idea || FORMS[keep.idea][s]), shape: Shape = keep.shape ?? weighted(at(0), shapes.map((s) => [s, s === 'triangle' ? 2 : 1.5] as const));
  const striped = (keep.colors?.length ?? 1) > 1, all = IDEAS.filter((i) => FORMS[i][shape] && (!striped || STRIPED.includes(i)));
  const idea = keep.idea ?? weighted(at(1), (all.length ? all : IDEAS.filter((i) => FORMS[i][shape])).map((i) => [i, LIKED[i]] as const));
  if (!FORMS[idea][shape]) throw new ShawlError(`There is no ${idea} ${shape}.`);
  const form = Math.floor(u[2] * FORMS[idea][shape]!), border: Border = keep.border ?? pick(at(3), BORDERS);
  const yarn = keep.yarn ?? weighted(at(4), [['worsted', 3], ['dk', 3], ['fingering', 1.5]] as const), size = keep.size ?? weighted(at(5), [['medium', 3], ['small', 1.5], ['large', 1]] as const);
  const many = !STRIPED.includes(idea) ? 1 : idea === 'clusters' && u[6] < 0.35 ? 3 : u[6] < 0.85 ? 2 : 1;
  const colors = keep.colors ?? (many === 1 ? [pick(at(7), SINGLE)] : [...pick(at(7), many === 2 ? PAIRS : THREES)]);
  return { title: NAMES[idea][Math.floor(u[7] * 1000) % NAMES[idea].length], shape, idea, form, border, yarn, size, ...(keep.cm ? { cm: keep.cm } : {}), colors: colors.map((c) => ({ ...c })), seed };
}

/** What is wrong with a draft, before it is pinned out: rows that would have to stretch a lot or would not fit in, a size far from what was asked for, or a crescent that is none. */
export function shawlFaults(p: ShawlPlan, want: number): string[] {
  const out: string[] = [], pull = rowFit(p.layout);
  if (pull.some((x) => x > 1.16)) out.push('tight');
  if (pull.some((x) => x < 0.82)) out.push('full');
  if (Math.abs(p.size.span - want) > 0.09 * want) out.push('size');
  // a crescent that is hardly bent, or nearly a ring
  if (p.design.shape === 'crescent' && Math.abs(p.size.rise / p.size.span - 0.15) > 0.07) out.push('bend');
  return out;
}

/** The drafts of a seed that pass the first look, one after another. */
export function* drafts(seed: number, keep: ShawlKeep = {}): Generator<ShawlPlan> {
  const r = randomOf(seed);
  for (let tries = 0; tries < 24; tries++) {
    const d = drawShawl(r, seed, keep);
    try { const p = planShawl(d); if (!shawlFaults(p, widthOf(d)).length) yield p; } catch (e) { if (!(e instanceof ShawlError)) throw e; }
  }
}
const NONE = 'No shawl could be made with these choices. Try another size, border or yarn.';
/** A shawl from a seed. `keep`: what the person has settled. */
export function randomShawl(seed: number, keep: ShawlKeep = {}): ShawlPlan {
  for (const p of drafts(seed, keep)) return p;
  throw new ShawlError(NONE);
}
/** The same, pinned out: the first draft that lies flat. Takes some seconds for each. */
export function randomTried(seed: number, keep: ShawlKeep = {}): ShawlPlan {
  let n = 0;
  for (const p of drafts(seed, keep)) {
    const { plan } = tryOut(p);
    if (plan.verdict!.verdict === 'blocks flat' || plan.verdict!.verdict === 'firm pinning') return plan;
    if (++n === 4) break;
  }
  throw new ShawlError(NONE);
}
