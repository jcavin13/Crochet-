// Shared helpers of the hat brim audit. Run any script here with: cd app && npx tsx ../docs/audit/2026-12-23-hat-brims/<script>.ts
import { compilePattern } from '../../../app/src/core/notation';
import { hatStyle, planHat, randomHat, type HatDesign, type HatPlan } from '../../../app/src/core/hat';
import { simConfig, stitchParam } from '../../../app/src/core/params';
import { buildNetwork, type Network } from '../../../app/src/core/sim';
import { countsAsStitch, roundNodeIds } from '../../../app/src/core/sim/network';
import { setupStuffing } from '../../../app/src/core/sim/stuff';
export { simConfig };
export const f = (v: number, d = 1) => v.toFixed(d);
export const mean = (v: ArrayLike<number>) => { let s = 0; for (let i = 0; i < v.length; i++) s += v[i]; return s / v.length; };
export interface Hat { name: string; plan: HatPlan; net: Network; /** index of the first brim round, or undefined */ brim?: number }
export function hatOf(name: string, d: HatDesign): Hat {
  const plan = planHat(d), c = compilePattern(plan.text);
  if (!c.pattern) throw new Error(name);
  const k = plan.rounds.findIndex((r) => r.part === 'brim');
  return { name, plan, net: buildNetwork(c.pattern, plan.params, simConfig), brim: (d.brim === 'bucket' || d.brim === 'sun') && k > 0 ? k : undefined };
}
export const STITCHES = ['sc', 'hdc', 'dc'] as const, SIZES = ['preemie', 'toddler', 'adult-m', 'adult-xl'] as const;
export const grid = (styles: ('bucket' | 'sun')[] = ['bucket', 'sun'], stitches: readonly string[] = STITCHES, sizes: readonly string[] = SIZES): [string, HatDesign][] =>
  styles.flatMap((s) => stitches.flatMap((st) => sizes.map((z): [string, HatDesign] => [`${s} ${st} ${z}`, { ...hatStyle(s).design, stitch: st as never, size: z as never }])));
/** the first ten "Surprise me" seeds with a brim */
export function surprises(n = 10): [string, HatDesign][] {
  const out: [string, HatDesign][] = [];
  for (let seed = 1; out.length < n && seed < 500; seed++) { const d = randomHat(seed); if (d.brim === 'bucket' || d.brim === 'sun') out.push([`surprise ${seed} (${d.brim} ${d.stitch} ${d.size})`, d]); }
  return out;
}
/** what the counts ask for: radius and height of the band and every brim round, as the page's drawing has them (z down from the band) */
export function asked(p: HatPlan): { r: number; z: number }[] {
  const w = stitchParam(p.params, p.design.stitch).width, out = [{ r: (p.finished.circumferenceCm * 10) / (2 * Math.PI), z: 0 }];
  for (const r of p.rounds.filter((q) => q.part === 'brim')) { const g = out[out.length - 1], wide = Math.min((r.count * w) / (2 * Math.PI), g.r + 0.985 * r.height); out.push({ r: wide, z: g.z - Math.sqrt(Math.max(0, r.height ** 2 - (wide - g.r) ** 2)) }); }
  return out;
}
/** how far an even cone from the band to the same edge would drop, its rounds as long as they are tall (mm) */
export const coneDrop = (p: HatPlan) => { const a = asked(p), w = stitchParam(p.params, p.design.stitch).width, b = p.rounds.filter((r) => r.part === 'brim'), long = b.reduce((s, r) => s + r.height, 0), out = (b[b.length - 1].count * w) / (2 * Math.PI) - a[0].r; return Math.sqrt(Math.max(0, long * long - out * out)); };
export const stitches = (net: Network, r: number) => roundNodeIds(net.graph, r).filter((i) => countsAsStitch(net.graph.nodes[i]));
/** per round from the band on: mean radius and height, the length round, and how far the round waves (rms of height about its own mean, mm) */
export function brimOf(h: Hat, X: ArrayLike<number>, ax: number[]) {
  const from = h.brim! - 1, n = h.net.graph.rounds.length, P = (i: number) => [X[3 * i], X[3 * i + 1], X[3 * i + 2]], dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const c = [0, 1, 2].map((d) => mean(stitches(h.net, from).map((i) => X[3 * i + d])));
  return Array.from({ length: n - from }, (_, k) => {
    const ids = stitches(h.net, from + k), q = ids.map((i) => { const v = P(i).map((x, d) => x - c[d]), z = dot(v, ax); return { r: Math.sqrt(Math.max(0, dot(v, v) - z * z)), z }; });
    const r = mean(q.map((v) => v.r)), z = mean(q.map((v) => v.z)), round = ids.reduce((s, i, j) => { const a = P(i), b = P(ids[(j + 1) % ids.length]); return s + Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); }, 0);
    return { r, z, round, wave: Math.sqrt(mean(q.map((v) => (v.z - z) ** 2))), rWave: Math.sqrt(mean(q.map((v) => (v.r - r) ** 2))) };
  });
}
export function filled(h: Hat, extra: object = {}) {
  const t0 = performance.now(), j = setupStuffing(h.net, simConfig, { stretch: 0.03, sewn: true, ...extra }); j.run(Infinity);
  return { j, X: j.positions(), r: j.report(), ms: performance.now() - t0 };
}
