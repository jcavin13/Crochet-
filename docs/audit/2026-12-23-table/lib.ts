// Shared helpers: rest a piece on the table from a chosen start. Run from app/: npx tsx ../docs/audit/2026-12-23-table/<script>.ts
import { readFileSync } from 'node:fs';
import { file, compile, paramsFor, simConfig as cfg, buildNetwork, networkMetric, springEnergy, createSim, gather, subProblem, root, type Network } from '../2026-12-22-physics/P1/lib';
import { formOf } from '../../../app/src/core/sim/formStart';
import { Lbfgs } from '../../../app/src/core/sim/lbfgs';
import { addTableEnergy, TABLE_GRAVITY } from '../../../app/src/core/sim/table';
export { file, compile, paramsFor, cfg, buildNetwork, networkMetric, createSim, root, readFileSync, TABLE_GRAVITY };
export type { Network };

export const counts = (n: number[], st = 'sc') => n.map((c, r) => { if (!r) return `Rnd 1: mr, ${c} ${st} in ring. (${c})`; const p = n[r - 1], k = c - p; if (!k) return `Rnd ${r + 1}: ${st} in each st around. (${c})`;
  const s: string[] = []; for (let i = 0; i < p; i++) s.push(Math.floor(((i + 1) * k) / p) > Math.floor((i * k) / p) ? (st === 'sc' ? 'inc' : `2 ${st} in next st`) : `${st} in next st`); return `Rnd ${r + 1}: ${s.join(', ')}. (${c})`; }).join('\n') + '\n';

/** the free state the app shows */
export function freeState(p: any) { const s = createSim(p, paramsFor(p), { start: 'form' }); while (!s.step(1000).done); return { net: s.network, X: Float64Array.from(s.positions), m: s.metric()! }; }
/** turned so that the last round is above (1) or below (-1) the first */
export function stand(net: Network, X: Float64Array, axis: number[], up: 1 | -1) {
  const [a, b, c] = axis, t = Math.abs(c) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  let e = [t[1] * c - t[2] * b, t[2] * a - t[0] * c, t[0] * b - t[1] * a]; const q = Math.hypot(...e); e = e.map((v) => v / q);
  const g = [b * e[2] - c * e[1], c * e[0] - a * e[2], a * e[1] - b * e[0]], Y = new Float64Array(X.length), n = X.length / 3;
  for (let p = 0; p < n; p++) for (const [d, v] of [[0, e], [1, g], [2, axis]] as [number, number[]][]) Y[3 * p + d] = X[3 * p] * v[0] + X[3 * p + 1] * v[1] + X[3 * p + 2] * v[2];
  const mean = (r: number) => { let s = 0, k = 0; for (let i = 0; i < net.nNodes; i++) if (net.particleRound[i] === r) { s += Y[3 * i + 2]; k++; } return s / k; }, last = net.graph.rounds.length - 1;
  if ((mean(last) - mean(0)) * up < 0) for (let p = 0; p < n; p++) { Y[3 * p + 1] *= -1; Y[3 * p + 2] *= -1; }
  return Y;
}
export const form = (net: Network) => formOf(net, cfg)?.X ?? null;
/** rest X on the table at `w` times the app's weight. E = springs + weight, heights above the table plane. */
export function rest(net: Network, X0: Float64Array, w = 1, o: { gtol?: number; maxIter?: number } = {}) {
  const X = Float64Array.from(X0), N = net.nParticles; let lo = Infinity; for (let p = 0; p < N; p++) lo = Math.min(lo, X[3 * p + 2]); for (let p = 0; p < N; p++) X[3 * p + 2] -= lo;
  const s = subProblem(net, new Uint8Array(N).fill(1)), t0 = performance.now();
  const opt = new Lbfgs((x, g) => addTableEnergy(x, g, springEnergy(s.springs, x, g), { gravity: w * TABLE_GRAVITY, z0: -1e-3 }), gather(X, s.idx), { gtol: o.gtol ?? 1e-5, maxIter: o.maxIter ?? 20000 }); opt.run();
  const Y = new Float64Array(3 * N); s.idx.forEach((p: number, q: number) => { for (let d = 0; d < 3; d++) Y[3 * p + d] = opt.x[3 * q + d]; });
  const spring = springEnergy(s.springs, opt.x, new Float64Array(opt.x.length)); let hi = 0; for (let i = 0; i < net.nNodes; i++) hi = Math.max(hi, Y[3 * i + 2]);
  const m = networkMetric(net, Y, cfg, [0, 0, 1]); return { X: Y, E: opt.f, spring, weight: opt.f - spring, h: hi, m, it: opt.iter, ok: opt.status, g: opt.gnorm, ms: performance.now() - t0 };
}
export const PIECES: [string, string][] = [['doily bowl', 'data/presets/doily/bowl.cro'], ['amigurumi bowl', 'data/presets/amigurumi/bowl.cro'], ['basket', 'data/corpus/teaching-cup-basket.cro'], ['sc cup 5x10', counts(Array.from({ length: 10 }, (_, r) => 5 * (r + 1)))], ['mushroom', 'data/presets/amigurumi/mushroom.cro'], ['cone', 'data/presets/amigurumi/cone.cro'], ['ball', 'data/presets/amigurumi/sphere.cro']];
export const load = (q: string) => (q.endsWith('.cro') ? file(q) : compile(q));
