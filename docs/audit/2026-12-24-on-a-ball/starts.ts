// Does the ball depend on where the solve starts? The app's size, from other starts: the second half turned by up to half a repeat, every stitch
// shaken, the lace pushed towards a pole, and from a balloon a third too small and too big. tsx starts.ts
import { backwards, compiled, crossings, f, netOf, simConfig, SPIRAL, TEXT, yarnThickness } from './lib';
import { MESH, SOLID } from './balls';
import { ballOf, ballStart, BallSettle, pullOf, setupBall } from '../../../app/src/core/sim/onBall';
const halves = compiled(TEXT), solid = compiled(SOLID['solid halves']);
for (const [n, c] of [['star ball', { ...halves, graph: backwards(halves.graph) }], ['mesh ball', compiled(MESH['mesh ball'])], ['one spiral', compiled(SPIRAL)], ['solid halves', { ...solid, graph: backwards(solid.graph) }]] as const) {
  const net = netOf(c.graph, c.params), b = ballOf(net); if (!b.ok) throw new Error(b.reason);
  const j = setupBall(net, simConfig, { thread: yarnThickness(c.params) }); j.run();
  const lace = j.lace, X = j.positions(), R = Math.hypot(X[0], X[1], X[2]), Y0 = ballStart(net, simConfig, b.ball), ids = Array.from({ length: net.nNodes }, (_, i) => i), P = net.project?.pieceOf;
  const turn = (y: Float64Array, a: number) => { const z = Float64Array.from(y); for (let i = 0; i < net.nParticles; i++) if (P?.[i] === 1) { z[3 * i] = Math.cos(a) * y[3 * i] - Math.sin(a) * y[3 * i + 1]; z[3 * i + 1] = Math.sin(a) * y[3 * i] + Math.cos(a) * y[3 * i + 1]; } return z; };
  const at = (r: number, y: Float64Array) => { const s = new BallSettle(lace, r, y); s.run(); return Float64Array.from(s.positions(), (v) => v / r); };
  const starts: [string, Float64Array][] = [['as the app begins', Y0], ['shaken 2 mm', Y0.map((v, i) => v + (2 / R) * Math.sin(12.9898 * i + 78.233 * Math.sin(i)))], ...(P ? [['second half turned 4 degrees', turn(Y0, 0.07)], ['second half turned 7.5 degrees', turn(Y0, 0.131)]] as [string, Float64Array][] : []), ['pushed towards the first pole', Y0.map((v, i) => (i % 3 === 2 ? v + 0.25 : v))], ['from a balloon a third smaller', at(0.67 * R, Y0)], ['from a balloon a third bigger', at(1.33 * R, Y0)]];
  console.log(`${n}: ${f(2 * R)} mm across the yarn's middle, crossing links ${crossings(net, X).join(' + ')}`);
  for (const [t, y] of starts) { const s = new BallSettle(lace, R, y, 2e-4), st = s.run(), Z = s.positions(), d = (A: ArrayLike<number>, a: number, q: number) => Math.hypot(A[3 * a] - A[3 * q], A[3 * a + 1] - A[3 * q + 1], A[3 * a + 2] - A[3 * q + 2]); let sum = 0, k = 0, most = 0; for (const a of ids) for (const q of ids) if (a < q) { const e = Math.abs(d(X, a, q) - d(Z, a, q)); sum += e * e; k++; most = Math.max(most, e); } const p = pullOf(lace, Z); console.log(`   ${t.padEnd(32)} pull ${f(100 * p.net, 2)} %, energy ${f(s.opt.f, 3)}, off the app's by ${f(Math.sqrt(sum / k), 2)} mm (most ${f(most, 1)}), crossing links ${crossings(net, Z).join(' + ')}${st === 'converged' ? '' : `, ${st}`}`); }
}
