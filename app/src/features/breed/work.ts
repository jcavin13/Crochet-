/**
 * What the page of the litters has worked out in the background (breed.worker.ts): who somebody is by his id, a litter one after the other, and one portrait
 * at a time for parents and ancestors. The pictures of animals are the finished animal as the Stuffed view puts it together, but from the outline each
 * part begins with instead of its solved shape: a few millimetres off, and there in a third of the time.
 */
import { animalLitter, birthOf, doilyLitter, DOILY_THREAD, firstAnimal, firstDoily, type AnimalKin, type DoilyKin, type Gift, type Giver } from '@/core/breed';
import { needsOf, planAnimal, SPECIES, type AnimalDesign, type Species } from '@/core/animal';
import { generateDoily, type DoilySpec, type GenerateResult } from '@/core/generate';
import type { Pattern } from '@/core/graph';
import { compilePattern } from '@/core/notation';
import { paramSetById, simConfig } from '@/core/params';
import { buildNetwork, closedParts, setupStuffing, setupToy } from '@/core/sim';
import { keyOf, type Made, type Shape } from '@/features/animals/work';
import { laceSvg } from './lace';

export type Kin = 'animals' | 'doilies';
/** Animals and doilies of the person's own that have been made parents, by their id (`own-…`). */
export type Owned = Record<string, { of: 'animals'; design: AnimalDesign } | { of: 'doilies'; spec: DoilySpec; words: [string, string] }>;
export type LitterAsk = { job: number; kind: 'litter'; of: Kin; a: string; b: string; n: number; own: Owned; thread?: string };
export type PortraitAsk = { job: number; kind: 'portrait'; of: Kin; id: string; own: Owned; thread?: string };
export type Ask = LitterAsk | PortraitAsk;

interface Shared { id: string; title: string; gifts: Gift[]; /** one line on size and work */ facts: string }
export interface AnimalSeen extends Shared { of: 'animals'; design: AnimalDesign; kind?: string; made: Made }
export interface DoilySeen extends Shared { of: 'doilies'; spec: DoilySpec; text: string; svg: string }
export type Seen = AnimalSeen | DoilySeen;
export type Reply = { job: number; seen: Seen; at?: number } | { job: number; done: true } | { job: number; error: string };

/* ------------------------------------------------------------------ who is who */

const known = new Map<string, AnimalKin | DoilyKin>();
const titles = new Map<string, { title: string; gifts: Gift[]; givers?: Giver[]; result?: GenerateResult; kind?: string }>();
const isAnimal = (k: AnimalKin | DoilyKin): k is AnimalKin => 'design' in k;
/** Somebody by his id, with all his ancestors worked out again from the first ones. */
export function kinOf(of: Kin, id: string, own: Owned, thread = DOILY_THREAD): AnimalKin | DoilyKin {
  const key = `${of} ${of === 'doilies' ? thread : ''} ${id}`, had = known.get(key);
  if (had) return had;
  const birth = birthOf(id); let out: AnimalKin | DoilyKin | null = null;
  if (birth) {
    const a = kinOf(of, birth.a, own, thread), b = kinOf(of, birth.b, own, thread); let k = 0;
    for (const baby of isAnimal(a) && isAnimal(b) ? animalLitter(a, b, birth.litter) : doilyLitter(a as DoilyKin, b as DoilyKin, birth.litter, { paramsId: thread })) {
      const it = `${of} ${of === 'doilies' ? thread : ''} ${baby.id}`; known.set(it, baby);
      titles.set(it, 'design' in baby ? { title: baby.design.title, gifts: baby.gifts, kind: baby.kind } : { title: baby.title, gifts: baby.gifts, givers: baby.givers, result: baby.result });
      if (++k === birth.which) { out = baby; break; }
    }
  } else if (id.startsWith('own-')) { const o = own[id]; out = o?.of !== of ? null : o.of === 'animals' ? { id, design: o.design } : { id, spec: o.spec, words: o.words }; }
  else out = of === 'animals' ? (SPECIES.includes(id as Species) ? firstAnimal(id as Species) : null) : firstDoily(id, thread);
  if (!out) throw new Error(id.includes('own-') ? 'One of this family was somebody’s own design, which the link does not carry.' : 'There is nobody of that name here.');
  if (known.size > 600) { known.clear(); titles.clear(); }
  known.set(key, out);
  return out;
}

/* ------------------------------------------------------------------ pictures */

/** An animal put together from the outlines of its parts. */
export function quickMade(design: AnimalDesign): Made {
  const t0 = performance.now(), plan = planAnimal(design), c = compilePattern(plan.text), problems = c.diagnostics.filter((d) => d.severity !== 'info').map((d) => d.message);
  if (!c.pattern) throw new Error(problems[0] ?? 'The pattern does not come out.');
  const network = buildNetwork(c.pattern.graph, plan.params, simConfig), job = setupToy(network, simConfig, { stretch: 0.08, sewn: true }, (n, cfg, o) => ({ ...setupStuffing(n, cfg, o), run: () => 'done' as const }));
  job.run(Infinity);
  const parts = closedParts(network, true, simConfig);
  const shape: Shape = { network: { ...network, project: { ...network.project!, nets: [] } } as Shape['network'], surfaces: parts.ok ? parts.surfaces.map((x) => x.surface) : [], positions: Float32Array.from(job.positions()), report: job.report() };
  return { key: keyOf(design), plan, pattern: c.pattern, problems, shape, ms: performance.now() - t0, shaped: 0 };
}
const tall = (d: AnimalDesign) => ({ sitting: 'sitting', standing: 'standing', fours: 'on four legs', low: 'tall', arms: 'tall' })[d.posture];
function animalSeen(k: AnimalKin, gifts: Gift[], kind?: string): AnimalSeen {
  const made = quickMade(k.design), p = made.plan, needs = needsOf(p);
  return { of: 'animals', id: k.id, title: k.design.title, gifts, ...(kind ? { kind } : {}), design: k.design, made, facts: `About ${Math.round(p.heightCm)} cm ${tall(k.design)}, ${p.makes.length} parts, ${p.stitches.toLocaleString('en')} stitches${needs.eyes ? `, ${needs.eyes.stitched ? 'stitched eyes' : `${needs.eyes.mm} mm eyes`}` : ''}` };
}
function doilySeen(k: DoilyKin, title: string, gifts: Gift[], result: GenerateResult, givers: readonly Giver[], thread: string): DoilySeen {
  const P = paramSetById(thread) ?? paramSetById(DOILY_THREAD)!;
  return { of: 'doilies', id: k.id, title, gifts, spec: k.spec, text: result.text, svg: laceSvg(result.pattern as Pattern, P, givers), facts: `About ${(result.stats.diameterMm / 10).toFixed(result.stats.diameterMm < 200 ? 1 : 0)} cm across, ${result.stats.rounds} rounds, ${result.stats.stitches.toLocaleString('en')} stitches` };
}

/** One portrait. */
export function portrait(q: PortraitAsk): Seen {
  const thread = q.thread ?? DOILY_THREAD, k = kinOf(q.of, q.id, q.own, thread), t = titles.get(`${q.of} ${q.of === 'doilies' ? thread : ''} ${q.id}`);
  if (isAnimal(k)) return animalSeen(k, t?.gifts ?? [], t?.kind);
  const result = t?.result ?? generateDoily(k.spec, paramSetById(thread) ?? paramSetById(DOILY_THREAD)!);
  return doilySeen(k, t?.title ?? k.words.join(' '), t?.gifts ?? [], result, t?.givers ?? result.rounds.map(() => 'both'), thread);
}
/** A litter, one at a time. */
export function* litter(q: LitterAsk): Generator<Seen> {
  const thread = q.thread ?? DOILY_THREAD, a = kinOf(q.of, q.a, q.own, thread), b = kinOf(q.of, q.b, q.own, thread);
  if (isAnimal(a) && isAnimal(b)) for (const x of animalLitter(a, b, q.n)) { const key = `animals  ${x.id}`; known.set(key, x); titles.set(key, { title: x.design.title, gifts: x.gifts, kind: x.kind }); yield animalSeen(x, x.gifts, x.kind); }
  else for (const x of doilyLitter(a as DoilyKin, b as DoilyKin, q.n, { paramsId: thread })) { const key = `doilies ${thread} ${x.id}`; known.set(key, x); titles.set(key, { title: x.title, gifts: x.gifts, givers: x.givers, result: x.result }); yield doilySeen(x, x.title, x.gifts, x.result, x.givers, thread); }
}

/* ------------------------------------------------------------------ one after the other */

/** The latest litter first, a baby at a time; portraits when no litter is waiting. A litter that is no longer asked for is left where it is. */
export function nursery(reply: (r: Reply) => void, rest: () => Promise<void> = () => new Promise((r) => setTimeout(r, 0))) {
  let now: LitterAsk | null = null, later: PortraitAsk[] = [], busy = false;
  const say = (job: number, e: unknown) => reply({ job, error: e instanceof Error ? e.message : String(e) });
  const work = async () => {
    if (busy) return; busy = true;
    // (a moment for what is asked in the same breath)
    await rest();
    while (now || later.length) {
      if (now) {
        const q: LitterAsk = now;
        try { let at = 0; for (const seen of litter(q)) { if (now !== q) break; reply({ job: q.job, seen, at: at++ }); await rest(); if (now !== q) break; } if (now === q) reply({ job: q.job, done: true }); } catch (e) { say(q.job, e); }
        if (now === q) now = null;
      } else { const q = later.shift()!; try { reply({ job: q.job, seen: portrait(q) }); } catch (e) { say(q.job, e); } await rest(); }
    }
    busy = false;
  };
  return { ask(q: Ask) { if (q.kind === 'litter') now = q; else later = [q, ...later]; void work(); } };
}
