// Shared helpers of the earflap audit. Run any script here with: cd app && npx tsx ../docs/audit/2026-12-23-hat-flaps/<script>.ts
import { readdirSync, readFileSync } from 'node:fs';
import { compilePattern } from '../../../app/src/core/notation';
import { hatStyle, planHat, type HatDesign, type HatPlan } from '../../../app/src/core/hat';
import { paramsFor, simConfig, stitchParam } from '../../../app/src/core/params';
import { buildNetwork, type Network } from '../../../app/src/core/sim';
export { simConfig, stitchParam };
export const f = (v: number, d = 1) => v.toFixed(d);
export const mean = (v: ArrayLike<number>) => { let s = 0; for (let i = 0; i < v.length; i++) s += v[i]; return s / v.length; };
export interface FlapHat { name: string; text: string; plan: HatPlan; net: Network; /** stitches of every row, both flaps alike */ rows: number[] }
/** A hat of the designer with two flaps in turned rows, written by hand for this audit: straight rows, then narrowing by one at each side to a tip. */
export function flapHat(name: string, d: HatDesign, o: { wide: number; straight: number; tip: number; /** share of the round free at the back */ back?: number }): FlapHat {
  const plan = planHat(d), body = plan.text.split('\n'), at = body.findIndex((l) => /^(#|Rnds? )/.test(l)), N = plan.rounds.length, n = plan.rounds[N - 1].count, st = d.stitch, ch = st === 'sc' ? 'ch 1' : st === 'hdc' ? 'ch 2' : 'ch 3', dec = `${st}2tog`;
  const back = Math.round((o.back ?? 0.2) * n), rows = [o.wide];
  for (let k = 1; k < o.straight; k++) rows.push(o.wide);
  while (rows[rows.length - 1] > o.tip) rows.push(Math.max(o.tip, rows[rows.length - 1] - 2));
  const flap = (label: string, from: number) => [`piece ${label}:`, ...rows.map((c, k) => (k === 0 ? `Row 1: ${from ? `sk next ${from} sts of Rnd ${N} of Hat, ` : ''}${st} in next ${c} sts of Rnd ${N} of Hat, turn. (${c})`
    : `Row ${k + 1}: ${ch}, ${c === rows[k - 1] ? `${st} in each st across` : `${dec}, ${st} in next ${c - 2} sts, ${dec}`}${k === rows.length - 1 ? ', fasten off' : ', turn'}. (${c})`))].join('\n');
  // the round begins at the back; the flaps stand either side of the back gap
  const a = Math.round(back / 2), b = n - a - o.wide;
  const text = [...body.slice(0, at), 'piece Hat:', ...body.slice(at).filter((l) => l), '', flap('Left flap', a), '', flap('Right flap', b), '', 'make Hat: Hat.', 'make Left flap: Left flap.', 'make Right flap: Right flap.', ''].join('\n');
  const c = compilePattern(text), bad = c.diagnostics.filter((q) => q.severity === 'error');
  if (!c.pattern || bad.length) throw new Error(`${name}: ${bad.map((q) => `${q.code} ${q.message}`).join('; ')}\n${text}`);
  return { name, text, plan, net: buildNetwork(c.pattern, plan.params, simConfig), rows };
}
const bare = (d: HatDesign): HatDesign => ({ ...d, brim: 'plain' });
export const HATS = (): FlapHat[] => [
  flapHat('baby', bare({ ...hatStyle('baby').design, size: 'baby' }), { wide: 12, straight: 2, tip: 4 }),
  flapHat('child', bare({ ...hatStyle('beanie').design, size: 'child' }), { wide: 13, straight: 3, tip: 3 }),
  flapHat('adult', bare({ ...hatStyle('beanie').design, size: 'adult-m' }), { wide: 16, straight: 3, tip: 4 }),
  flapHat('adult sc', bare({ ...hatStyle('beanie').design, size: 'adult-m', stitch: 'sc' }), { wide: 16, straight: 5, tip: 4 }),
];

import { axisOf } from '../../../app/src/core/sim/closedSurface';
import { flapPart, type FlapPart } from '../../../app/src/core/sim/flap';
import { setupStuffing } from '../../../app/src/core/sim/stuff';
export function filled(net: Network) { const t0 = performance.now(), j = setupStuffing(net, simConfig, { stretch: 0.03, sewn: true }); j.run(Infinity); return { j, X: j.positions(), r: j.report(), ms: performance.now() - t0 }; }
/** the edge a flap hangs on: its middle, radius, and a frame (u, w across; up away from round 1) */
export function edgeOf(j: ReturnType<typeof setupStuffing>, X: ArrayLike<number>) {
  const s = j.surfaces[0], band = s.rounds[s.rounds.length - 1], up = axisOf(s, X), o = [0, 1, 2].map((d) => mean(band.map((i) => X[3 * i + d]))), dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const e = Math.abs(up[0]) < 0.9 ? [1, 0, 0] : [0, 1, 0], k = dot(e, up), u0 = e.map((v, d) => v - k * up[d]), l = Math.hypot(...u0), u = u0.map((v) => v / l), w = [up[1] * u[2] - up[2] * u[1], up[2] * u[0] - up[0] * u[2], up[0] * u[1] - up[1] * u[0]];
  const polar = (Y: ArrayLike<number>, i: number) => { const v = [0, 1, 2].map((d) => Y[3 * i + d] - o[d]); return { a: Math.atan2(dot(v, w), dot(v, u)), r: Math.hypot(dot(v, u), dot(v, w)), z: dot(v, up) }; };
  return { band, up, R: mean(band.map((i) => polar(X, i).r)), polar };
}
/** what a flap is against its counts and against the wall carried on */
export function flapLie(net: Network, part: FlapPart, E: ReturnType<typeof edgeOf>, Y: ArrayLike<number>) {
  const d = (a: number, b: number) => Math.hypot(Y[3 * a] - Y[3 * b], Y[3 * a + 1] - Y[3 * b + 1], Y[3 * a + 2] - Y[3 * b + 2]), long = (st: number[]) => st.slice(1).reduce((s, i, k) => s + d(i, st[k]), 0), want = (st: number[]) => st.slice(1).reduce((s, i, k) => s + (net.width[i] + net.width[st[k]]) / 2, 0);
  const all = part.rows.flat().map((i) => E.polar(Y, i)), tip = part.rows[part.rows.length - 1];
  return {
    wide: long(part.rows[0]), wideWant: want(part.rows[0]), rowOff: Math.max(...part.rows.filter((st) => st.length > 1).map((st) => Math.abs(long(st) / want(st) - 1))),
    long: mean(tip.map((i) => E.polar(Y, i).z)), longWant: part.rows.reduce((s, st) => s + mean(st.map((i) => net.height[i])), 0),
    out: Math.max(...all.map((p) => p.r - E.R)), in: Math.max(...all.map((p) => E.R - p.r)), side: mean(tip.map((i) => E.polar(Y, i).a)) - mean(part.rows[0].map((i) => E.polar(Y, i).a)),
  };
}
/** the hat designer's own flap hats (`flapExamples()` of the earflaps branch, 4142e1e), as pattern files */
export const EXAMPLES = () => readdirSync(`${__dirname}/patterns`).sort().map((n) => { const p = compilePattern(readFileSync(`${__dirname}/patterns/${n}`, 'utf8')).pattern!; return { name: n.replace('.cro', '').replace(/-/g, ' '), net: buildNetwork(p, paramsFor(p), simConfig) }; });
export const flapsOf = (net: Network) => net.graph.pieces!.map((p) => flapPart(net, p.id)).filter((p): p is FlapPart => !!p);
