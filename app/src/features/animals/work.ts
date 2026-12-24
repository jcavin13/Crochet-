/**
 * The page's heavy work: an animal planned, checked and put together in 3D. Done in a Web Worker (animal.worker.ts), one after the
 * other; where there are no workers, on the page itself in small steps. Every part is shaped by itself, and its shape is remembered:
 * other ears on the same bear mean shaping two ears, not a bear.
 */
import { AnimalError, planAnimal, type AnimalDesign, type AnimalPlan } from '@/core/animal';
import type { Pattern } from '@/core/graph';
import { compilePattern } from '@/core/notation';
import { simConfig } from '@/core/params';
import { buildNetwork, closedParts, setupStuffing, setupToy, type ClosedSurface, type Network, type StuffReport } from '@/core/sim';

/** Firmly stuffed, as the app's Stuffed view opens. */
const STUFF = { stretch: 0.08, sewn: true } as const;

/** What is drawn: the finished animal. */
export interface Shape { network: Network; surfaces: ClosedSurface[]; positions: Float32Array; report: StuffReport }
export interface Made {
  /** see `keyOf` */
  key: string;
  plan: AnimalPlan;
  pattern: Pattern;
  /** what the check of the written pattern says; nothing when all is well */
  problems: string[];
  /** put together in 3D; null while that is still being done, and for one with more stitches than can be drawn (`TOO_MANY`) */
  shape: Shape | null;
  /** milliseconds it took so far, and how many parts were shaped anew */
  ms: number; shaped: number;
}
/** Beyond this many stitches there is a pattern, but no picture: it would take minutes to work out, and much memory to draw. */
export const TOO_MANY = 12000;
export type Answer = { ok: true; made: Made } | { ok: false; message: string };

/** What decides an animal's stitches: not its name, nor its colours. */
export const keyOf = (d: AnimalDesign): string => {
  const { title: _t, colours: _c, extras, proportions, gauge, ...rest } = d;
  return JSON.stringify([Object.entries(rest).filter(([, v]) => v !== undefined && v !== false).sort(([a], [b]) => (a < b ? -1 : 1)), [...extras].sort(), Object.entries(proportions).sort(([a], [b]) => (a < b ? -1 : 1)), gauge ?? null]);
};

interface Formed { X: Float64Array; ok: boolean; report: StuffReport; filling: ReturnType<typeof setupStuffing>['filling']; surfaces: ClosedSurface[] }
const formed = new Map<string, Formed>(), FORMED = 160;

/**
 * Works an animal out: its pattern first, which is told `early`, then its shape, a step of `step` ms at a time; `pause` lets other things happen between, and says whether to go on (null when not).
 */
export async function make(design: AnimalDesign, pause: () => Promise<boolean>, early: (m: Made) => void = () => {}, step = 40): Promise<Answer | null> {
  const t0 = performance.now();
  try {
    const plan = planAnimal(design), c = compilePattern(plan.text), problems = c.diagnostics.filter((d) => d.severity !== 'info').map((d) => d.message);
    if (!c.pattern) return { ok: false, message: `The pattern does not come out: ${problems[0] ?? 'unknown reason'}` };
    const made: Made = { key: keyOf(design), plan, pattern: c.pattern, problems, shape: null, ms: performance.now() - t0, shaped: 0 };
    if (plan.stitches > TOO_MANY) return { ok: true, made };
    early(made);
    if (!(await pause())) return null;
    const network = buildNetwork(c.pattern.graph, plan.params, simConfig), s = STUFF_KEY(plan), pieceOf = new Map(network.project!.nets.flatMap((n, k) => (n ? [[n.net, plan.makes[k]?.def] as const] : [])));
    let shaped = 0;
    const job = setupToy(network, simConfig, STUFF, (net, cfg, o) => {
      const def = plan.defs.find((d) => d.name === pieceOf.get(net)), key = `${s}|${def?.rounds.map((r) => r.text).join('/')}`, known = def && formed.get(key);
      if (known) { formed.delete(key); formed.set(key, known); return { run: () => 'done', positions: () => known.X, converged: () => known.ok, report: () => known.report, filling: known.filling, surfaces: known.surfaces, gathered: new Set() }; }
      const j = setupStuffing(net, cfg, o); shaped++;
      return { ...j, run: (until) => { const r = j.run(until); if (r === 'done' && def) { formed.set(key, { X: j.positions(), ok: j.converged(), report: j.report(), filling: j.filling, surfaces: j.surfaces }); while (formed.size > FORMED) formed.delete(formed.keys().next().value!); } return r; } };
    });
    while (job.run(performance.now() + step) === 'running') if (!(await pause())) return null;
    const parts = closedParts(network, true, simConfig);
    // (the parts' own networks have done their work; with them it could not be sent from the worker to the page)
    const drawn = { ...network, project: { ...network.project!, nets: [] } } as Network;
    return { ok: true, made: { ...made, shape: { network: drawn, surfaces: parts.ok ? parts.surfaces.map((x) => x.surface) : [], positions: Float32Array.from(job.positions()), report: job.report() }, ms: performance.now() - t0, shaped } };
  } catch (e) { return { ok: false, message: e instanceof AnimalError ? e.message : `Something went wrong: ${e instanceof Error ? e.message : String(e)}` }; }
}
/** The same rounds come out in another shape with other yarn or at another gauge. */
const STUFF_KEY = (p: AnimalPlan) => `${p.design.yarnId} ${p.design.hookMm ?? ''} ${p.design.gauge ? `${p.design.gauge.stitches}x${p.design.gauge.rows}` : ''}`;

/* ------------------------------------------------------------------ one after the other */

export interface Ask { id: number; design: AnimalDesign; /** worked out ahead, when nothing else is to do */ ahead?: boolean }
export interface Reply { id: number; answer: Answer; /** the pattern is there, the shape will follow */ early?: true }

/**
 * Takes what is asked: the latest animal first, whatever was begun before it is dropped without an answer; those asked for ahead when
 * there is nothing else, and begun again when they were interrupted.
 */
export function bench(reply: (r: Reply) => void, rest: () => Promise<void> = () => new Promise((r) => setTimeout(r, 0))) {
  let front: Ask | null = null, later: Ask[] = [], at = false;
  const work = async () => {
    if (at) return;
    at = true;
    for (let ask = front ?? later[0]; ask; ask = front ?? later[0]) {
      const one = ask, answer = await make(one.design, async () => { await rest(); return one.ahead ? !front && later.includes(one) : front === one; }, (made) => { if (!one.ahead) reply({ id: one.id, answer: { ok: true, made }, early: true }); });
      if (!answer) continue;
      if (front === one) front = null;
      later = later.filter((a) => a !== one);
      reply({ id: one.id, answer });
    }
    at = false;
  };
  return {
    ask(a: Ask) { if (a.ahead) later.push(a); else front = a; void work(); },
    /** forgets what was asked for ahead */
    forget() { later = []; },
  };
}
export type Bench = ReturnType<typeof bench>;
