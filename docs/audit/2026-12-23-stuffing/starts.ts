// Does every start end in the same shape? The form of the piece's own stitch sizes (what the app uses), the
// drawn outline, the empty bag of the Free view, the form shaken by up to 6 mm, and the form squashed to 30 %.
// "firm first" fills to 10 % and lets the filling down; "straight" fills to the asked stretch only.
import { axisOf, buildNetwork, compile, counts, drawn, f, Filling, formOf, paramsFor, pieces, selfCrossings, simConfig, simulate, stuffed, STUFFED_STRETCH, dense, type Network, type P2 } from './lib';
import { volume, type ClosedSurface } from '../../../app/src/core/sim/closedSurface';
void counts; void axisOf;
/** worst and rms distance between two shapes laid on each other (no mirror), Horn's quaternion by power steps */
function off(A: ArrayLike<number>, B: ArrayLike<number>, n: number): [number, number] {
  const c = (X: ArrayLike<number>) => [0, 1, 2].map((d) => { let t = 0; for (let i = 0; i < n; i++) t += X[3 * i + d]; return t / n; }), ca = c(A), cb = c(B), S = [0, 0, 0, 0, 0, 0, 0, 0, 0];
  let size = 0;
  for (let i = 0; i < n; i++) for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) S[3 * p + q] += (A[3 * i + p] - ca[p]) * (B[3 * i + q] - cb[q]);
  for (const v of S) size += Math.abs(v);
  const N = [[S[0] + S[4] + S[8], S[5] - S[7], S[6] - S[2], S[1] - S[3]], [S[5] - S[7], S[0] - S[4] - S[8], S[1] + S[3], S[6] + S[2]], [S[6] - S[2], S[1] + S[3], S[4] - S[0] - S[8], S[5] + S[7]], [S[1] - S[3], S[6] + S[2], S[5] + S[7], S[8] - S[0] - S[4]]];
  let Q = [0.5, 0.5, 0.5, 0.51];
  for (let k = 0; k < 20000; k++) { const w = N.map((r, i) => r.reduce((a, v, j) => a + v * Q[j], 0) + 2 * size * Q[i]), l = Math.hypot(...w); Q = w.map((v) => v / l); }
  const [w, x, y, z] = Q, R = [1 - 2 * (y * y + z * z), 2 * (x * y - w * z), 2 * (x * z + w * y), 2 * (x * y + w * z), 1 - 2 * (x * x + z * z), 2 * (y * z - w * x), 2 * (x * z - w * y), 2 * (y * z + w * x), 1 - 2 * (x * x + y * y)];
  let m = 0, t = 0;
  for (let i = 0; i < n; i++) { let d = 0; for (let p = 0; p < 3; p++) { let v = 0; for (let q = 0; q < 3; q++) v += R[3 * p + q] * (A[3 * i + q] - ca[q]); d += (v - (B[3 * i + p] - cb[p])) ** 2; } m = Math.max(m, d); t += d; }
  return [Math.sqrt(t / n), Math.sqrt(m)];
}
function onDrawn(net: Network, s: ClosedSurface, target: P2[]): Float64Array {
  const L = dense(drawn(target)), X = new Float64Array(3 * net.nParticles);
  s.rounds.forEach((ids, r) => { const p = L[Math.min(L.length - 1, Math.round(((r + 0.5) / s.rounds.length) * (L.length - 1)))]; ids.forEach((i, k) => { const a = (2 * Math.PI * k) / ids.length; X[3 * i] = p.r * Math.cos(a) + 1e-3 * Math.sin(7 * i); X[3 * i + 1] = p.r * Math.sin(a); X[3 * i + 2] = p.z; }); });
  return X;
}
for (const p of pieces()) {
  const pat = compile(p.text), P = paramsFor(pat), net = buildNetwork(pat, P), out: string[] = [];
  for (const [firm, e] of Object.entries(STUFFED_STRETCH)) {
    const { j, X } = stuffed(net, e), s = j.surfaces[0], F = formOf(net, simConfig)!.X;
    const starts: [string, ArrayLike<number>][] = [['empty bag', simulate(pat, P, { network: net }).positions], ['shaken', F.map((v, i) => v + 6 * Math.sin(12.9898 * i + 78.233 * Math.sin(i)))], ['squashed', F.map((v, i) => (i % 3 === 2 ? 0.3 * v : v))]];
    if (p.target) starts.unshift(['drawn', onDrawn(net, s, p.target)]);
    for (const [how, first] of [['firm first', undefined], ['straight', 0]] as [string, number | undefined][]) out.push(`  ${firm.padEnd(5)} ${how.padEnd(10)} ` + starts.map(([n, x0]) => {
      const x = Float64Array.from(x0); if (volume(s, x) < 0) for (let i = 0; i < x.length; i += 3) x[i] = -x[i];
      const F1 = new Filling(j.filling.springs, j.filling.parts.map((q) => ({ ...q })), x, e, undefined, first); F1.run(performance.now() + 60000);
      const [a, b] = off(F1.x, X, net.nNodes), c = selfCrossings(s, F1.x);
      return `${n} ${f(a, 2)}/${f(b, 1)}${c ? ` (${c} crossings)` : ''}${F1.converged ? '' : ' NOT SETTLED'}`;
    }).join('  '));
  }
  console.log(`${p.name}: rms/worst distance from the app's result, mm\n${out.join('\n')}`);
}
