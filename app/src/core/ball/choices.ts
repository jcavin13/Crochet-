/** What goes with what: the choices that can be offered, and the nearest ones that lie well. Read from the data of the ideas. */
import { paramsFile, type ParamSet } from '../params';
import { planBall, SIZES } from './plan';
import { LOOPS_IN_TURN, RIBBON_TURNS } from './spiral';
import { BallError, FORMS, IDEAS, LEAST_CM, PICOTS, WAYS, type BallDesign, type BallPlan, type Construction, type Idea } from './types';
import { range } from './weave';

export const CONSTRUCTIONS: readonly Construction[] = ['halves', 'one-piece', 'spiral'];
/** Sizes are chosen in steps of a quarter of a centimetre. */
export const SIZE_STEP = 0.25;

/** Repeats round the ball, or loops in a turn of a spiral, that an idea can have. */
export const ordersOf = (idea: Idea, way: Construction): readonly number[] => (way !== 'spiral' ? range(6, 12) : idea === 'ribbon' ? RIBBON_TURNS : range(LOOPS_IN_TURN.least, LOOPS_IN_TURN.most));
/** The smallest ball of an idea. */
export const leastOf = (idea: Idea): number => LEAST_CM[idea] ?? SIZES.least;
export const ideasOf = (way: Construction): readonly Idea[] => IDEAS.filter((i) => WAYS[i].includes(way));
export const formsOf = (idea: Idea): readonly string[] => FORMS[idea] ?? [];
/** Threads thin enough for a lace ball, of those the app has stitch sizes for. */
export const ballThreads = (): readonly ParamSet[] => paramsFile.sets.filter((s) => /thread|superfine/.test(s.yarn_weight));

const closest = (xs: readonly number[], x: number) => xs.reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
/** The design with something changed. What no longer goes with the change is put right: an idea made another way, repeats, a variant. */
export function withChoice(d: BallDesign, patch: Partial<BallDesign>): BallDesign {
  const n: BallDesign = { ...d, ...patch }, was = d.construction;
  if (!WAYS[n.idea].includes(n.construction)) { if (patch.construction && !patch.idea) n.idea = ideasOf(n.construction)[0]; else n.construction = WAYS[n.idea][0]; }
  if (n.idea !== d.idea && patch.form === undefined) delete n.form;
  if (n.form !== undefined && (n.form < 1 || n.form >= formsOf(n.idea).length)) delete n.form;
  if (n.picots === undefined || !n.picots || !PICOTS.includes(n.idea)) delete n.picots;
  const orders = ordersOf(n.idea, n.construction);
  // (a turn of a spiral is counted in loops, a joined round in repeats: from one to the other there is no nearest)
  if (!orders.includes(n.order)) n.order = (was === 'spiral') !== (n.construction === 'spiral') ? orders[Math.floor(orders.length / 2)] : closest(orders, n.order);
  n.diameterCm = Math.round(Math.min(SIZES.most, Math.max(leastOf(n.idea), n.diameterCm)) / SIZE_STEP) * SIZE_STEP;
  return n;
}

/** No round too narrow or too full, and the size asked for to within 4 %. */
export const liesWell = (p: BallPlan): boolean => !!p.balloon && !p.balloon.narrow.length && !p.balloon.full.length && Math.abs(p.offPct) <= 4;

/** Designs like this one, the nearest first: another size by a little, one repeat more or fewer, another variant. */
export function nearBy(d: BallDesign): BallDesign[] {
  const out: { d: BallDesign; far: number }[] = [], orders = ordersOf(d.idea, d.construction), at = orders.indexOf(d.order);
  const add = (patch: Partial<BallDesign>, far: number) => out.push({ d: withChoice(d, patch), far });
  for (const k of range(1, 6)) for (const by of [k, -k]) { const cm = d.diameterCm + by * SIZE_STEP; if (cm >= leastOf(d.idea) && cm <= SIZES.most) add({ diameterCm: cm }, k + (by < 0 ? 0.1 : 0)); }
  for (const k of [1, 2]) for (const by of [k, -k]) if (orders[at + by] !== undefined) add({ order: orders[at + by] }, 2.5 * k + (by < 0 ? 0.1 : 0));
  formsOf(d.idea).forEach((_, form) => { if (form !== (d.form ?? 0)) add({ form }, 3.5); });
  return out.sort((a, b) => a.far - b.far).map((x) => x.d);
}
/** The nearest design that lies well, or null when none of those near by does. */
export function nearestGood(d: BallDesign): BallPlan | null {
  for (const x of nearBy(d)) { try { const p = planBall(x, 4); if (liesWell(p)) return p; } catch (e) { if (!(e instanceof BallError)) throw e; } }
  return null;
}
