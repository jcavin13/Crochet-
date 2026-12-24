/** What goes with what on a form: the choices that can be offered for each shape, sizes the way a maker has them, and the nearest design that lies well. */
import { BallError } from '../ball/types';
import { paramSetById, paramsFile, type ParamSet } from '../params';
import { planIfGood } from './plan';
import { knownToLie, suitedTo } from './suited';
import { FormError, type Edge, type FormDesign, type FormIdea, type FormPlan, type Shape } from './types';

/** A measure that is asked for; the others follow from it. In mm. */
export interface Measure { key: 'high' | 'wide' | 'ball' | 'around'; label: string; hint?: string; least: number; most: number; step: number }
export const MEASURES: Readonly<Record<Shape, readonly Measure[]>> = {
  tree: [{ key: 'high', label: 'Height', least: 70, most: 200, step: 5 }, { key: 'wide', label: 'Width at the foot', least: 50, most: 120, step: 5 }],
  bell: [{ key: 'ball', label: 'The ball you have', hint: 'Measure across it. The bell is made to go round it.', least: 30, most: 70, step: 1 }],
  egg: [{ key: 'high', label: 'Length of the egg', hint: 'From end to end. It is taken to be three quarters as wide, as most are.', least: 45, most: 110, step: 1 }],
  icicle: [{ key: 'high', label: 'Length', least: 80, most: 180, step: 5 }, { key: 'wide', label: 'Width at the top', least: 12, most: 36, step: 1 }],
  lantern: [{ key: 'around', label: 'Round the jar', hint: 'Lay a tape round it where it is straight.', least: 160, most: 360, step: 1 }, { key: 'high', label: 'Height to cover', hint: 'Of the straight part.', least: 50, most: 140, step: 5 }],
  angel: [{ key: 'high', label: 'Height', least: 90, most: 170, step: 5 }],
};
type Size = FormDesign['size'];
/** The whole form for the measures asked for: a bell goes with its ball, an egg is three quarters as wide as long, an angel a fifth head. */
export function sizeFor(shape: Shape, z: Size): Size {
  switch (shape) {
    case 'bell': { const b = z.ball!; return { ball: b, wide: Math.round(1.64 * b), high: Math.round(1.56 * b) }; }
    case 'egg': return { high: z.high, wide: Math.round(0.75 * z.high!) };
    case 'angel': { const h = z.high!; return { ball: Math.round(h / 5), wide: Math.round(0.645 * h), high: h }; }
    case 'tree': case 'icicle': return { wide: z.wide, high: z.high };
    default: return { around: z.around, high: z.high };
  }
}

/** Threads thin enough for lace that is stiffened, of those the app has stitch sizes for. */
export const formThreads = (): readonly ParamSet[] => paramsFile.sets.filter((s) => /thread|superfine/.test(s.yarn_weight));
const stouter = (id: string): number => { const w = (x: string) => paramSetById(x)?.stitches.sc.width, a = w(id), b = w('thread-10_1.5mm'); return a && b ? a / b : 1; };
/** The least a measure can be in a thread: with thicker stitches there is room for fewer. */
export const leastIn = (m: Measure, threadId: string): number => Math.min(m.most, Math.ceil((m.least * Math.max(1, 0.85 * stouter(threadId))) / m.step) * m.step);

/** The variants of an idea, in the words of the page. */
export const VARIANTS: Readonly<Partial<Record<FormIdea, readonly string[]>>> = {
  petals: ['One row of petals', 'Two rows, one between the other'], web: ['A plain web', 'Puffs on the web'], belt: ['A house and a fir', 'Stars', 'Tulips'],
  ribs: ['Plain', 'Drops between them'], ropes: ['Two puffs wide', 'One puff wide'], diamonds: ['Diamonds', 'Diamonds in a net'],
  leaves: ['Even bands', 'Bands that swell'], swirl: ['Narrow bands', 'Broad bands'], fans: ['Close shells', 'Open shells'], wheel: ['Straight spokes', 'Spokes in pairs', 'Spokes in threes'], scales: ['Close fans', 'Airy fans'], berries: ['Puffs', 'Clusters'], puffs: ['Puffs', 'Clusters'],
};
/** Edges a shape can have. An egg's halves end in the loops that the ribbon goes through. */
export const EDGES_OF: Readonly<Record<Shape, readonly Edge[]>> = {
  tree: ['plain', 'loops', 'scallops', 'points', 'picots', 'fans'], bell: ['scallops', 'points', 'picots', 'fans', 'plain'], egg: ['loops'], icicle: ['points', 'plain', 'scallops', 'picots'], lantern: ['scallops', 'points', 'picots', 'fans', 'loops', 'plain'], angel: ['points', 'scallops', 'picots', 'fans', 'loops', 'plain'],
};
/** Ideas with something to work in a second colour. An angel's second colour is its halo's. */
const TWO: readonly FormIdea[] = ['boughs', 'web', 'garland', 'tiers', 'twist', 'scales', 'berries'];
export const takesSecond = (d: Pick<FormDesign, 'shape' | 'idea' | 'form'>): boolean => d.shape === 'angel' || (TWO.includes(d.idea) && (d.idea !== 'web' || d.form === 1));
export const ideasFor = (shape: Shape): readonly FormIdea[] => suitedTo(shape).map(([i]) => i);
const closest = (xs: readonly number[], x: number) => xs.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
/** Round a jar every round is as long as the first, and a repeat of fans side by side is as wide as it is: 25.6 mm in cotton no. 10. */
const FANS = 25.6;
/** The repeats an idea can have; with a size and a thread, those that go round it. */
export function ordersFor(shape: Shape, idea: FormIdea, d?: Pick<FormDesign, 'size' | 'threadId'>): readonly number[] {
  const all = suitedTo(shape).find(([i]) => i === idea)?.[1] ?? [];
  if (shape !== 'lantern' || idea !== 'boughs' || !d?.size.around) return all;
  const n = d.size.around / (FANS * stouter(d.threadId)), near = all.filter((k) => Math.abs(n / k - 1) < 0.06); return near.length ? near : [closest(all, n)];
}
/** (Under fans side by side round a jar the other edges pull at the last round.) */
export const edgesFor = (d: Pick<FormDesign, 'shape' | 'idea'>): readonly Edge[] => (d.idea === 'tiers' ? ['flounce'] : d.shape === 'lantern' && d.idea === 'boughs' ? ['loops', 'fans', 'plain'] : EDGES_OF[d.shape]);

const within = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));
/** The design with something changed; what no longer goes with the change is put right. */
export function withForm(d: FormDesign, patch: Partial<FormDesign>): FormDesign {
  const n: FormDesign = { ...d, ...patch, size: { ...d.size, ...patch.size } }, ideas = ideasFor(n.shape);
  if (!ideas.includes(n.idea)) n.idea = ideas[0];
  if (n.idea !== d.idea && patch.form === undefined) delete n.form;
  if (n.form !== undefined && (!Number.isInteger(n.form) || n.form < 1 || n.form >= (VARIANTS[n.idea]?.length ?? 1))) delete n.form;
  const edges = edgesFor(n); if (!edges.includes(n.edge)) n.edge = edges.includes('scallops') ? 'scallops' : edges[0];
  if (n.shape !== 'bell' || !n.flare || n.edge === 'plain' || n.edge === 'fans') delete n.flare; else n.flare = 1;
  // (a design's own size stays as it was drawn, in steps of its own, until one of its measures is changed, or does not go with the thread)
  const ms = MEASURES[n.shape], z = { ...n.size };
  for (const m of ms) { const v = z[m.key] ?? m.least; z[m.key] = within(v === d.size[m.key] ? v : Math.round(v / m.step) * m.step, leastIn(m, n.threadId), m.most); }
  if (ms.some((m) => z[m.key] !== d.size[m.key])) n.size = sizeFor(n.shape, z);
  const orders = ordersFor(n.shape, n.idea, n); if (!orders.includes(n.order)) n.order = closest(orders, n.order);
  return n;
}

/** The star of the balls has rounds for a crown up to a size: on a larger ball its last round comes too high or too low. */
const LARGEST: Readonly<Partial<Record<Shape, Partial<Record<FormIdea, number>>>>> = { bell: { star: 45 } };
export const tooLarge = (d: FormDesign): boolean => d.size[MEASURES[d.shape][0].key]! > (LARGEST[d.shape]?.[d.idea] ?? Infinity);

/** No warning at all: the size asked for to within 3 %, no round too narrow or too full, no place pulled much harder than the rest. */
export const formLiesWell = (p: FormPlan): boolean => !p.warnings.length;

/** Designs like this one, the nearest first: a little larger or smaller, other repeats, both, another variant, another edge. */
export function formsNearBy(d: FormDesign): FormDesign[] {
  const key = (x: FormDesign) => JSON.stringify([x.size, x.idea, x.form ?? 0, x.order, x.edge, x.flare ?? 0]), base = withForm(d, {}), out: FormDesign[] = key(base) === key(d) ? [] : [base], seen = new Set([key(d), key(base)]);
  const add = (patch: Partial<FormDesign>) => { const n = withForm(d, patch), k = key(n); if (!seen.has(k)) { seen.add(k); out.push(n); } };
  // (a jar and a bought ball or egg are as large as they are: the repeats come before the size)
  const [m] = MEASURES[d.shape], given = d.shape === 'lantern' || d.shape === 'egg' || d.shape === 'bell', step = Math.max(m.step, Math.round((0.03 * d.size[m.key]!) / m.step) * m.step);
  const size = (k: number): Partial<FormDesign> => ({ size: { [m.key]: d.size[m.key]! + k * step } }), orders = [...ordersFor(d.shape, d.idea, d)].filter((n) => n !== d.order).sort((a, b) => Math.abs(a - d.order) - Math.abs(b - d.order));
  const other = d.shape === 'tree' || d.shape === 'icicle' ? MEASURES[d.shape][1] : null, wide = (k: number): Partial<FormDesign> => ({ size: { [other!.key]: d.size[other!.key]! + k * other!.step } });
  const sizes = () => { for (const k of [1, -1, 2, -2]) { add(size(k)); if (other) add(wide(k)); } };
  if (tooLarge(d)) add({ size: { [m.key]: LARGEST[d.shape]![d.idea]! } });
  // (the repeats and the edge that are known to do well with this idea, in the size asked for)
  const known = knownToLie(d.shape, d.idea), same = known && { order: known.order, edge: known.edge, form: known.form ?? 0 };
  if (!given) add(size(1));
  if (same) add(same);
  if (!given) for (const k of [1, -1]) { add(size(k)); if (other) add(wide(k)); }
  for (const order of orders.slice(0, 3)) add({ order });
  edgesFor(d).filter((e) => e !== d.edge).slice(0, 2).forEach((edge) => add({ edge }));
  sizes();
  for (const order of orders.slice(0, 2)) for (const k of [1, -1]) add({ order, ...size(k) });
  (VARIANTS[d.idea] ?? []).forEach((_, form) => add({ form }));
  for (const order of orders.slice(3)) add({ order });
  return out;
}
/** Not a fault of the program: this design cannot be made. */
export const cannot = (e: unknown): e is Error => e instanceof FormError || e instanceof BallError;
/** Long enough to look for another when a design does not lie well, in seconds: the drafts of the design itself included. */
export const LOOK_FOR = 30;
/**
 * The nearest design that lies well, or null when none of those near by does; `within` seconds, then it gives up, in the middle of a design if it
 * has to. What is found depends on how fast the computer is; it is an offer and no part of any pattern until somebody takes it.
 */
export function nearestForm(d: FormDesign, within_ = LOOK_FOR, now: () => number = () => performance.now() / 1000): FormPlan | null {
  // (the first three are worth all their drafts, those further away only a few)
  const end = now() + within_, late = () => now() > end; let k = 0;
  for (const x of formsNearBy(d)) { if (late()) return null; try { const p = planIfGood(x, k++ < 3 ? Infinity : 4, late); if (formLiesWell(p)) return p; } catch (e) { if (!cannot(e)) throw e; } }
  return null;
}
/**
 * One with the same idea that has been worked out and lies well, whatever became of the search: in the size, repeats and edge that it was tried in
 * (`knownToLie`), so perhaps not so near. Null in a thread that it was not tried in.
 */
export function certainForm(d: FormDesign): FormDesign | null {
  const k = knownToLie(d.shape, d.idea); if (!k || d.threadId !== 'thread-10_1.5mm' || d.hookMm) return null;
  // (its size as it is, not rounded to the steps of the sliders)
  const { form: _f, flare: _l, ...rest } = d, n: FormDesign = { ...rest, order: k.order, edge: k.edge, size: k.size, ...(k.form ? { form: k.form } : {}), ...(k.flare ? { flare: k.flare } : {}) };
  return JSON.stringify([n.size, n.order, n.edge, n.form ?? 0]) === JSON.stringify([d.size, d.order, d.edge, d.form ?? 0]) ? null : n;
}
