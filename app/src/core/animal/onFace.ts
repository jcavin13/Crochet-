/**
 * What lies on a face, and how near two things come to each other: measured on the finished animal (its stitches where the Stuffed view puts
 * them), not taken from the planner. For the tests and the audits; the app does not use it.
 */
import type { Graph } from '../graph/types';
import { compilePattern } from '../notation';
import { simConfig, stitchParam } from '../params';
import { buildNetwork } from '../sim/network';
import { setupStuffing } from '../sim/stuff';
import { setupToy, type ShownDetail } from '../sim/toy';
import { planAnimal } from './plan';
import { animalText } from './text';
import type { AnimalDesign } from './types';

type P3 = readonly [number, number, number];
/** Something on the face as the points it covers, each with the distance it reaches round that point (mm). */
export interface Item { name: string; at: P3[]; reach: number }
export interface Near { a: string; b: string; /** free space between them, below zero where they lie in each other (mm) */ free: number }

const FACE = /^(Left |Right )?(Muzzle|Snout|Beak|Bill|Trunk|cheek|eye patch|eye bump|ear|horn|tusk)$/;
/** `w`: width of a stitch (mm). */
export function onFace(g: Graph, X: ArrayLike<number>, details: readonly ShownDetail[], w: number): Item[] {
  const out: Item[] = [];
  for (const P of g.pieces ?? []) {
    if (!FACE.test(P.name)) continue;
    const at: P3[] = [];
    for (let r = P.firstRound; r <= P.lastRound; r++) for (let i = g.rounds[r].first; i <= g.rounds[r].last; i++) {
      if (Number.isNaN(X[3 * i])) continue;
      at.push([X[3 * i], X[3 * i + 1], X[3 * i + 2]]);
      // (and half way to the next one, or a thread could slip through between two)
      if (i < g.rounds[r].last && !Number.isNaN(X[3 * i + 3])) at.push([(X[3 * i] + X[3 * i + 3]) / 2, (X[3 * i + 1] + X[3 * i + 4]) / 2, (X[3 * i + 2] + X[3 * i + 5]) / 2]);
    }
    // a stitch reaches half its width to either side
    if (at.length) out.push({ name: P.name, at, reach: 0.5 * w });
  }
  for (const d of details) d.lines.forEach((l) => {
    // (the animal's left is at x > 0)
    if (d.kind === 'eye') out.push({ name: l[0].at[0] > 0 ? 'Left eye' : 'Right eye', at: [l[0].at as P3], reach: (d.mm ?? 8) / 2 });
    else { const name = d.what, had = out.find((q) => q.name === name), at = l.map((p) => p.at as P3); if (had) had.at.push(...at); else out.push({ name, at, reach: 0.13 * w }); }
  });
  return out;
}
export const between = (a: Item, b: Item): number => { let best = Infinity; for (const p of a.at) for (const q of b.at) { const s = (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2; if (s < best) best = s; } return Math.sqrt(best) - a.reach - b.reach; };

/** One lies on the other, or goes on from it, because it is meant to. */
const MEANT: readonly [RegExp, RegExp][] = [
  [/ eye$/, /eye (patch|bump)$/], [/^(nose|mouth|nostrils)$/, /^(Muzzle|Snout)$/], [/^nose$/, /^mouth$/],
];
export const meant = (a: string, b: string) => MEANT.some(([p, q]) => (p.test(a) && q.test(b)) || (p.test(b) && q.test(a)));
/** Every two things on the face that are nearer than `room`, the worst first. */
export function crowded(items: readonly Item[], room = 0): Near[] {
  const out: Near[] = [];
  items.forEach((a, i) => items.slice(i + 1).forEach((b) => { if (meant(a.name, b.name)) return; const free = between(a, b); if (free < room) out.push({ a: a.name, b: b.name, free }); }));
  return out.sort((a, b) => a.free - b.free);
}

/**
 * The face of a design, put together by the Stuffed view: the body, the head and what is on it, without limbs and tail. Parts are taken from the
 * outline the view begins with, which lies within a millimetre of the solved shape on a head; `solve` works them out in full.
 */
export function faceOf(d: AnimalDesign, solve = false): Item[] {
  const plan = planAnimal(d), here = (name: string) => name === 'Body' || name === 'Head' || FACE.test(name), makes = plan.makes.filter((m) => here(m.name)), used = new Set(makes.map((m) => m.def));
  const sewing = plan.sewing.filter((l) => { const m = /^(?:sew (.+?) to|hold (.+?):|[a-z]+ on (.+?):)/.exec(l.text); return !!m && here((m[1] ?? m[2] ?? m[3])!); });
  const c = compilePattern(animalText({ ...plan, makes, defs: plan.defs.filter((x) => used.has(x.name)), sewing })), g = c.pattern?.graph;
  if (!g) throw new Error(c.diagnostics.map((x) => x.message).join(' '));
  const job = setupToy(buildNetwork(g, plan.params, simConfig), simConfig, { stretch: 0.08 }, (n, cfg, o) => { const j = setupStuffing(n, cfg, o); return solve ? j : { ...j, run: () => 'done' as const }; });
  job.run(Infinity);
  return onFace(g, job.positions(), job.report().toy!.details, stitchParam(plan.params, 'sc').width);
}
