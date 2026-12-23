// Trial only: what a real bending stiffness would do. The engine's bend springs join every other stitch by their distance, which
// hardly changes for a small fold (it goes with the fourth power of the angle), so they do not hold a wall up. Here each such
// triple a-m-b also gets 1/2 K (|a + b - 2m| - c0)^2, c0 from the free shape. K is given as the fabric's bending length c (Peirce: a strip pushed over a table
// edge droops to 41.5 degrees when it overhangs by 2c): K = f c^3 / h^4, f the weight per particle, h the triple's mean step.
import { PIECES, load, freeState, stand, cfg, networkMetric, TABLE_GRAVITY } from './lib';
import { Lbfgs, springEnergy } from '../../../app/src/core/sim/lbfgs';
import { addTableEnergy } from '../../../app/src/core/sim/table';
import { subProblem } from '../../../app/src/core/sim/solve';
const C = [0, 10, 15, 20, 30, 40, 60], WS = [1, 0.1];
console.log('bending length c, mm'.padEnd(40) + C.map((c) => String(c).padStart(6)).join(''));
for (const [name, src] of PIECES.filter((p) => !process.argv[2] || p[0].includes(process.argv[2]))) {
  const p = load(src), F = freeState(p), net = F.net, N = net.nParticles, adj = Array.from({ length: N }, () => new Map<number, number>());
  for (let q = 0; q < net.m; q++) if (net.kind[q] <= 1) { adj[net.I[q]].set(net.J[q], net.L[q]); adj[net.J[q]].set(net.I[q], net.L[q]); }
  for (const w of WS) for (const [k, up] of [['up', 1], ['down', -1]] as [string, 1 | -1][]) {
    const X = stand(net, F.X, F.m.axis, up), T: number[][] = [];
    for (let q = 0; q < net.m; q++) if (net.kind[q] >= 3) { const a = net.I[q], b = net.J[q], m = [...adj[a].keys()].find((v) => adj[b].has(v)); if (m === undefined) continue;
      const h = 0.5 * (adj[a].get(m)! + adj[b].get(m)!), c0 = Math.hypot(...[0, 1, 2].map((d) => X[3 * a + d] + X[3 * b + d] - 2 * X[3 * m + d])); T.push([a, b, m, h ** -4, c0]); }
    const row: string[] = [];
    for (const c of C) {
      const s = subProblem(net, new Uint8Array(N).fill(1)), f = w * TABLE_GRAVITY, x0 = Float64Array.from(X); let lo = 1e9; for (let q = 0; q < N; q++) lo = Math.min(lo, x0[3 * q + 2]); for (let q = 0; q < N; q++) x0[3 * q + 2] -= lo;
      const fg = (x: Float64Array, g: Float64Array) => { let E = springEnergy(s.springs, x, g); for (const [a, b, m, ih, c0] of T) { const v = [0, 1, 2].map((d) => x[3 * a + d] + x[3 * b + d] - 2 * x[3 * m + d]), r = Math.hypot(...v), K = f * c ** 3 * ih, e = r - c0; E += 0.5 * K * e * e; if (r > 1e-9) for (let d = 0; d < 3; d++) { const t = (K * e * v[d]) / r; g[3 * a + d] += t; g[3 * b + d] += t; g[3 * m + d] -= 2 * t; } } return addTableEnergy(x, g, E, { gravity: f, z0: -1e-3 }); };
      const o = new Lbfgs(fg, x0, { gtol: 1e-5, maxIter: 20000 }); o.run(); let hi = 0; for (let i = 0; i < net.nNodes; i++) hi = Math.max(hi, o.x[3 * i + 2]); row.push(`${hi.toFixed(0)}${o.status === 'converged' ? '' : '!'}`.padStart(6)); }
    console.log(`${name}, weight x${w}, opening ${k}`.padEnd(40) + row.join(''));
  }
}
