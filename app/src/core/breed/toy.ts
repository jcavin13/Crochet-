/**
 * An animal put together in a moment: every part as the outline it is planned with instead of its solved shape, which lies a few millimetres off (as `faceOf`
 * in core/animal/onFace.ts). Good enough for a small picture, and to see whether a baby stays up and has nothing lying in anything else.
 */
import { planAnimal, type AnimalDesign, type AnimalPlan } from '../animal';
import { crowded, onFace } from '../animal/onFace';
import type { Pattern } from '../graph';
import { compilePattern } from '../notation';
import { simConfig, stitchParam } from '../params';
import { buildNetwork, type Network } from '../sim/network';
import { setupStuffing, type StuffReport } from '../sim/stuff';
import { setupToy } from '../sim/toy';
import { standOf } from './stand';

export interface Toy { plan: AnimalPlan; pattern: Pattern | null; problems: string[]; network?: Network; positions?: Float64Array; report?: StuffReport }
const made = new Map<string, Toy>(), KEEP = 8;
export function quickToy(design: AnimalDesign): Toy {
  const key = JSON.stringify(design), had = made.get(key);
  if (had) return had;
  const plan = planAnimal(design), c = compilePattern(plan.text), problems = c.diagnostics.filter((d) => d.severity !== 'info').map((d) => d.message), out: Toy = { plan, pattern: c.pattern ?? null, problems };
  if (c.pattern) {
    out.network = buildNetwork(c.pattern.graph, plan.params, simConfig);
    const job = setupToy(out.network, simConfig, { stretch: 0.08, sewn: true }, (n, cfg, o) => ({ ...setupStuffing(n, cfg, o), run: () => 'done' as const }));
    job.run(Infinity); out.positions = Float64Array.from(job.positions()); out.report = job.report();
  }
  made.set(key, out); while (made.size > KEEP) made.delete(made.keys().next().value!);
  return out;
}

/** The steadiest pose there is falls at about 50 degrees, the least steady of the sixteen animals at 3.6. */
const STEADY = 3.5;
/** What is wrong with it: words of the pattern's own checks, parts in each other, or that it falls over. Nothing for a sound one. */
export function faultsOf(t: Toy): string[] {
  if (!t.pattern || !t.positions || !t.report) return t.problems.length ? t.problems : ['no pattern'];
  // (rounded, so that a last digit decides nothing)
  const r = (x: number) => Math.round(x * 1000) / 1000, g = t.pattern.graph, toy = t.report.toy!, stand = standOf(g, t.positions);
  return [
    ...t.problems, ...t.report.leftOut.map((x) => `${x} is left out`), ...(r(stand.tips) < STEADY ? [`falls over at ${stand.tips.toFixed(1)} degrees`] : []),
    ...toy.buried.filter((b) => r(b.mm) > 1.2).map((b) => `${b.name} in ${b.into}`), ...crowded(onFace(g, t.positions, toy.details, stitchParam(t.plan.params, 'sc').width)).filter((n) => r(n.free) < -0.4).map((n) => `${n.a} and ${n.b}`),
  ];
}
