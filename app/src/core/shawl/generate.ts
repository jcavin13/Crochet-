/**
 * "Surprise me": a lace shawl from a seed. The same seed and the same choices kept give the same shawl within one version of the
 * app. A draft whose rows are too tight or too full for its shape is thrown away and the next one drawn; `randomTried` also pins
 * each one out and goes on until one lies flat.
 */
import { prng } from '../generate/random';
import { rowFit } from '../sim/shawl';
import { BORDERS, type Border } from './border';
import { planShawl, tryOut, widthOf } from './plan';
import { FORMS, IDEAS, LEAST_CM, MOST_CM, SHAPES, ShawlError, type Idea, type Shape, type ShawlColor, type ShawlDesign, type ShawlPlan } from './types';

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
/** The ideas that are drawn in stripes; a figure is lost among them, so the others come in one colour unless two are asked for. */
export const STRIPED: readonly Idea[] = ['clusters', 'bands'];
/** How many colours an idea has a use for: stripes, or one for the shawl and one for its border. */
export const MOST_COLORS: Readonly<Record<Idea, number>> = { net: 2, clusters: 3, bands: 2, diamonds: 2, leaves: 2, steps: 2, star: 2, pineapples: 2 };
/**
 * The name of a drawn one: a word from its number, then what it looks like ("Harbour diamond crescent"). Numbers that differ by less than
 * there are words have different words, so whoever hands them out can see to it that no two in a row are called the same (features/shawls).
 */
const WORDS = ['Harbour', 'Meadow', 'Sunday', 'Ferry', 'Attic', 'Orchard', 'Evening', 'Island', 'Garden', 'Market', 'Station', 'Morning', 'Lakeside', 'Village', 'Autumn', 'Window', 'River', 'Mountain', 'Porch', 'Library', 'Valley', 'Bridge', 'Winter', 'Bakery',
  'Forest', 'Balcony', 'April', 'Hillside', 'Theatre', 'Lantern', 'Coast', 'Cottage'] as const;
export const shawlWord = (seed: number): string => WORDS[(seed >>> 0) % WORDS.length];
const LOOKS: Readonly<Record<Idea, string>> = { net: 'mesh', clusters: 'cluster', bands: 'banded', diamonds: 'diamond', leaves: 'twig', steps: 'staircase', star: 'rosette', pineapples: 'pineapple' };
export const shawlName = (seed: number, d: Pick<ShawlDesign, 'idea' | 'shape'>): string => `${shawlWord(seed)} ${LOOKS[d.idea]} ${d.shape}`;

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
  const idea = keep.idea ?? weighted(at(1), IDEAS.filter((i) => FORMS[i][shape]).map((i) => [i, LIKED[i]] as const));
  if (!FORMS[idea][shape]) throw new ShawlError(`There is no ${idea} ${shape}.`);
  const form = Math.floor(u[2] * FORMS[idea][shape]!), border: Border = keep.border ?? pick(at(3), BORDERS);
  const yarn = keep.yarn ?? weighted(at(4), [['worsted', 3], ['dk', 3], ['fingering', 1.5]] as const), size = keep.size ?? weighted(at(5), [['medium', 3], ['small', 1.5], ['large', 1]] as const);
  const many = !STRIPED.includes(idea) ? 1 : idea === 'clusters' && u[6] < 0.35 ? 3 : u[6] < 0.85 ? 2 : 1;
  // (kept colours: stripes, or a border of its own colour; what an idea has no use for is left out)
  const colors = keep.colors?.slice(0, MOST_COLORS[idea]) ?? (many === 1 ? [pick(at(7), SINGLE)] : [...pick(at(7), many === 2 ? PAIRS : THREES)]);
  return { title: shawlName(seed, { idea, shape }), shape, idea, form, border, yarn, size, ...(keep.cm ? { cm: keep.cm } : {}), colors: colors.map((c) => ({ ...c })), seed };
}

/** What is wrong with a draft, before it is pinned out: rows that would have to stretch a lot or would not fit in, a size far from what was asked for, or a crescent that is none. */
export function shawlFaults(p: ShawlPlan, want: number): string[] {
  const out: string[] = [], pull = rowFit(p.layout);
  if (pull.some((x) => x > 1.18)) out.push('tight');
  if (pull.some((x) => x < 0.82)) out.push('full');
  if (Math.abs(p.size.span - want) > 0.09 * want) out.push('size');
  // a crescent that is hardly bent, or nearly a ring
  if (p.design.shape === 'crescent' && Math.abs(p.size.rise / p.size.span - 0.15) > 0.07) out.push('bend');
  return out;
}

/** Would it lie flat, once it has been tried out? */
export const liesFlat = (p: Pick<ShawlPlan, 'verdict'>): boolean => p.verdict?.verdict === 'blocks flat' || p.verdict?.verdict === 'firm pinning';

/** Designs beside one that will not do, the nearest first: a little wider or narrower, another border, then both; then the other variant. */
export function besides(d: ShawlDesign): ShawlDesign[] {
  const cm = widthOf(d), wide = [0, 1, -1, 2, -2, 3, -3].map((k) => cm * (1 + 0.06 * k)).filter((x) => x >= LEAST_CM && x <= MOST_CM), others = BORDERS.filter((b) => b !== d.border), n = FORMS[d.idea][d.shape] ?? 1;
  const at = (x: number, more: Partial<ShawlDesign> = {}): ShawlDesign => ({ ...d, ...more, ...(x === cm ? {} : { cm: Math.round(x) }) });
  return [...wide.slice(1).map((x) => at(x)), ...others.map((border) => at(cm, { border })), ...others.flatMap((border) => wide.slice(1, 3).map((x) => at(x, { border }))), ...Array.from({ length: n - 1 }, (_, k) => at(cm, { form: (d.form + k + 1) % n }))];
}
/** The nearest shawl that lies flat when it is pinned out, or null when none was found in time (seconds). */
export function nearestShawl(d: ShawlDesign, within = 30): ShawlPlan | null {
  const t0 = performance.now(), before = new Set<string>();
  for (const x of besides(d)) {
    if ((performance.now() - t0) / 1000 > within) return null;
    try {
      const p = planShawl(x), rows = p.written.map((r) => r.text).join();
      if (before.has(rows) || shawlFaults(p, widthOf(x)).length) continue;
      before.add(rows);
      const { plan } = tryOut(p); if (liesFlat(plan)) return plan;
    } catch (e) { if (!(e instanceof ShawlError)) throw e; }
  }
  return null;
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
    if (liesFlat(plan)) return plan;
    if (++n === 4) break;
  }
  throw new ShawlError(NONE);
}
