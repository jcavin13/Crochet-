// The piece as a surface of revolution read off its own rest lengths: round r on a circle of its course
// length C_r / 2 pi, risen sqrt(h^2 - dR^2) above the round before; angles from the app's reference
// embedding. Used as an alternative START for the same spring energy (nothing in the engine changed).
import { referenceEmbedding, Lbfgs, countsAsStitch } from '../../../../app/src/core/sim/index';
import { simConfig, subProblem, gather, springEnergy, type Network } from './lib';
export function lifted(net: Network): { X: Float64Array; R: number[]; Z: number[] } {
  const emb = referenceEmbedding(net, net.graph.rounds.length - 1, simConfig);
  const nR = net.graph.rounds.length, cg = net.course!; const R: number[] = [], Z: number[] = [];
  for (let r = 0; r < nR; r++) {
    const ids = [...net.particleRound.keys()].filter((i) => i < net.nNodes && net.particleRound[i] === r && countsAsStitch(net.graph.nodes[i]));
    const h = ids.length ? ids.reduce((s, i) => s + net.height[i], 0) / ids.length : 0;
    R.push((cg.C.get(r) ?? 0) / (2 * Math.PI));
    Z.push(r === 0 ? 0 : Z[r - 1] + Math.sqrt(Math.max(0, h * h - (R[r] - R[r - 1]) ** 2)));
  }
  const X = new Float64Array(3 * net.nParticles);
  for (let p = 0; p < net.nParticles; p++) { const r = net.particleRound[p], x = emb.P[2 * p], y = emb.P[2 * p + 1], q = Math.hypot(x, y) || 1; const s = p < net.nNodes ? R[r] / q : 0; X[3 * p] = x * s; X[3 * p + 1] = y * s; X[3 * p + 2] = Z[r] + 0.01 * Math.sin(2.4 * p); }
  return { X, R, Z };
}
/** relax X with springs plus an optional gas pressure p (force per mm^2, k_course = 1) on the closed fan of quads between rounds */
export function relaxFrom(net: Network, X: Float64Array, opt: { extra?: (x: Float64Array, g: Float64Array) => number; gtol?: number; maxIter?: number } = {}) {
  const s = subProblem(net, new Uint8Array(net.nParticles).fill(1));
  const t0 = Date.now();
  const o = new Lbfgs((x, g) => { let E = springEnergy(s.springs, x, g); if (opt.extra) E += opt.extra(x, g); return E; }, gather(X, s.idx), { gtol: opt.gtol ?? 1e-6, maxIter: opt.maxIter ?? 20000 });
  o.run();
  const g = new Float64Array(o.x.length);
  return { X: Float64Array.from(o.x), E: springEnergy(s.springs, o.x, g), status: o.status, iter: o.iter, gnorm: o.gnorm, ms: Date.now() - t0 };
}
/** triangles of the fabric between consecutive rounds (each stitch, its neighbour and their anchors) */
export function triangles(net: Network): Int32Array {
  const T: number[] = []; const n = net.nNodes; const g = net.graph;
  for (let i = 1; i < n; i++) { if (!net.anchors[i].length || !net.anchors[i - 1].length) continue; const a = net.anchors[i - 1][net.anchors[i - 1].length - 1], b = net.anchors[i][0];
    // quad (i-1, i, b, a): also the stitches of the lower round passed between a and b
    T.push(i - 1, i, b); if (a !== b) T.push(i - 1, b, a);
    // decreases: the two anchors of one stitch
    for (let q = 0; q + 1 < net.anchors[i].length; q++) T.push(i, net.anchors[i][q + 1], net.anchors[i][q]);
  }
  void g; return Int32Array.from(T);
}
/** enclosed volume and its gradient. The opening at the last round (`end`: its stitches) is closed by a fan to its
 *  centroid O; taking volumes from O makes that fan contribute nothing, so V does not depend on where the piece is. */
export function volumeGrad(T: Int32Array, end: number[], x: Float64Array, g: Float64Array): number {
  g.fill(0); const O = [0, 0, 0]; for (const i of end) for (let d = 0; d < 3; d++) O[d] += x[3 * i + d] / end.length; let V = 0; const s = [0, 0, 0];
  for (let t = 0; t < T.length; t += 3) { const q = [3 * T[t], 3 * T[t + 1], 3 * T[t + 2]]; const [a, b, c] = q.map((k) => [x[k] - O[0], x[k + 1] - O[1], x[k + 2] - O[2]]);
    const cr = (u: number[], v: number[]) => [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]]; const G = [cr(b, c), cr(c, a), cr(a, b)];
    V += (a[0] * G[0][0] + a[1] * G[0][1] + a[2] * G[0][2]) / 6; for (let k = 0; k < 3; k++) for (let d = 0; d < 3; d++) { g[q[k] + d] += G[k][d] / 6; s[d] += G[k][d] / 6; } }
  for (const i of end) for (let d = 0; d < 3; d++) g[3 * i + d] -= s[d] / end.length;
  return V;
}
/** stuffing: 1/2 K V0 (V/V0 - fill)^2, V0 the volume of the form's own surface. (A constant pressure has no floor
 *  against linear springs: a trial with it ran away, which is why a filling amount is used instead.) */
export function stuffing(T: Int32Array, end: number[], V0: number, fill: number, K: number) {
  let h = new Float64Array(0);
  return (x: Float64Array, g: Float64Array) => { if (h.length !== x.length) h = new Float64Array(x.length); const V = volumeGrad(T, end, x, h), a = Math.abs(V0), sg = Math.sign(V0), q = (sg * V) / a - fill; for (let i = 0; i < x.length; i++) g[i] += K * q * sg * h[i]; return 0.5 * K * a * q * q; };
}
