/** What goes with what: the choices that can be offered, and the nearest ones that lie well. Read from the data of the ideas. */
import { paramSetById, paramsFile, type ParamSet } from '../params';
import { suited } from './generate';
import { planBall, SIZES } from './plan';
import { LOOPS_IN_TURN, RIBBON_TURNS } from './spiral';
import { BallError, FORMS, IDEAS, LEAST_CM, MOST_CM, PICOTS, WAYS, type BallDesign, type BallPlan, type Construction, type Idea } from './types';
import { range } from './weave';

/** Sizes are chosen in steps of a quarter of a centimetre. */
export const SIZE_STEP = 0.25;

/** Repeats round the ball, or loops in a turn of a spiral, that an idea can have. */
export const ordersOf = (idea: Idea, way: Construction): readonly number[] => (way !== 'spiral' ? range(6, 12) : idea === 'ribbon' ? RIBBON_TURNS : range(LOOPS_IN_TURN.least, LOOPS_IN_TURN.most));
/** How much wider the stitches of a thread are than those of cotton no. 10, which the sizes of the ideas are written down for. */
const stouter = (threadId: string): number => { const w = (id: string) => paramSetById(id)?.stitches.sc.width, a = w(threadId), b = w('thread-10_1.5mm'); return a && b ? a / b : 1; };
const step = (cm: number, round: (x: number) => number) => Math.min(SIZES.most, Math.max(SIZES.least, round(cm / SIZE_STEP - 1e-6) * SIZE_STEP));
/** The smallest and the largest ball of an idea in a thread. */
export const leastOf = (idea: Idea, threadId: string): number => step((LEAST_CM[idea] ?? SIZES.least) * stouter(threadId), Math.ceil);
export const mostOf = (idea: Idea, threadId: string): number => step((MOST_CM[idea] ?? SIZES.most) * stouter(threadId), (x) => Math.floor(x + 2e-6));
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
  n.diameterCm = Math.round(Math.min(mostOf(n.idea, n.threadId), Math.max(leastOf(n.idea, n.threadId), n.diameterCm)) / SIZE_STEP) * SIZE_STEP;
  return n;
}

/** No round too narrow or too full, and the size asked for to within 4 %. */
export const liesWell = (p: BallPlan): boolean => !!p.balloon && !p.balloon.narrow.length && !p.balloon.full.length && Math.abs(p.offPct) <= 4;

/**
 * Designs like this one, the nearest first. A little larger or smaller comes first; but often it is the repeats that do not suit, whatever
 * the size, so those that suit the idea (`suited`, what "Surprise me" draws from) come early, the closest first; then both, and another variant.
 */
export function nearBy(d: BallDesign): BallDesign[] {
  const out: BallDesign[] = [], seen = new Set<string>([JSON.stringify(withChoice(d, {}))]);
  const add = (patch: Partial<BallDesign>) => { const n = withChoice(d, patch), k = JSON.stringify(n); if (!seen.has(k)) { seen.add(k); out.push(n); } };
  const size = (k: number) => d.diameterCm + k * SIZE_STEP, good = suited(d.idea, d.diameterCm).map(([n]) => n).filter((n) => n !== d.order).sort((a, b) => Math.abs(a - d.order) - Math.abs(b - d.order));
  for (const k of [1, -1]) add({ diameterCm: size(k) });
  for (const order of good.slice(0, 2)) add({ order });
  for (const k of [2, -2]) add({ diameterCm: size(k) });
  for (const order of good.slice(0, 2)) for (const k of [1, -1, 2, -2]) add({ order, diameterCm: size(k) });
  for (const order of good.slice(2)) add({ order });
  formsOf(d.idea).forEach((_, form) => add({ form }));
  for (const k of [3, -3, 4, -4]) add({ diameterCm: size(k) });
  return out;
}
/** The nearest design that lies well, or null when none of those near by does; `within` seconds, then it gives up. */
export function nearestGood(d: BallDesign, within = 45, now: () => number = () => performance.now() / 1000): BallPlan | null {
  const end = now() + within;
  for (const x of nearBy(d)) { if (now() > end) return null; try { const p = planBall(x, 3); if (liesWell(p)) return p; } catch (e) { if (!(e instanceof BallError)) throw e; } }
  return null;
}
