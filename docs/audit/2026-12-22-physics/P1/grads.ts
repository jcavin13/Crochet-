// Q1: analytic gradients against central differences on real networks; force and torque balance;
// invariance under rotation, translation and mirror; scaling with size.
import { file, list, buildNetwork, paramsFor, simulate, gather, subProblem, springEnergy, f, root } from './lib';
import { springEnergy2 } from '../../../../app/src/core/sim/lbfgs';
import { addTableEnergy } from '../../../../app/src/core/sim/table';
const rnd = (() => { let s = 12345; return () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648 - 0.5; }; })();
const files = ['spec/fixtures/sc_sphere.cro', 'spec/fixtures/hyperbolic_plane.cro', 'spec/fixtures/simple_doily.cro', 'spec/fixtures/extra/blanket_border.cro', 'data/corpus/vintage-beeton-doyley-rosette-6.cro', 'data/corpus/petal-doily-12.cro', 'data/corpus/vintage-clark-button-5.cro'];
void list; void root;
let worst = 0;
for (const p of files) {
  const pat = file(p), net = buildNetwork(pat, paramsFor(pat));
  const r = simulate(pat, paramsFor(pat), { gtolRound: 1e-3, gtolFinal: 1e-3, network: net });
  const s = subProblem(net, new Uint8Array(net.nParticles).fill(1)), x = gather(r.positions, s.idx);
  for (let i = 0; i < x.length; i++) x[i] += rnd() * 2;   // away from equilibrium: +-1 mm
  const n = x.length, g = new Float64Array(n), t = new Float64Array(n);
  const check = (fg: (x: Float64Array, g: Float64Array) => number, x0: Float64Array, h: number) => {
    const g0 = new Float64Array(x0.length), tt = new Float64Array(x0.length); fg(x0, g0); let e = 0, gm = 0;
    for (const v of g0) gm = Math.max(gm, Math.abs(v));
    for (let c = 0; c < 60; c++) { const i = Math.floor((rnd() + 0.5) * x0.length) % x0.length; const y = Float64Array.from(x0); y[i] += h; const a = fg(y, tt); y[i] -= 2 * h; const b = fg(y, tt); e = Math.max(e, Math.abs((a - b) / (2 * h) - g0[i])); }
    return e / gm;
  };
  const e3 = check((a, b) => springEnergy(s.springs, a, b), x, 1e-4);
  const x2 = new Float64Array((2 * n) / 3); for (let q = 0; q < n / 3; q++) { x2[2 * q] = x[3 * q]; x2[2 * q + 1] = x[3 * q + 1]; }
  const e2 = check((a, b) => springEnergy2(s.springs, a, b), x2, 1e-4);
  const et = check((a, b) => addTableEnergy(a, b, springEnergy(s.springs, a, b), { z0: 0 }), x, 1e-4);
  const E = springEnergy(s.springs, x, g);
  const F = [0, 0, 0], T = [0, 0, 0]; let sum = 0;
  for (let q = 0; q < n; q += 3) { for (let d = 0; d < 3; d++) { F[d] += g[q + d]; sum += Math.abs(g[q + d]); }
    T[0] += x[q + 1] * g[q + 2] - x[q + 2] * g[q + 1]; T[1] += x[q + 2] * g[q] - x[q] * g[q + 2]; T[2] += x[q] * g[q + 1] - x[q + 1] * g[q]; }
  const c = Math.cos(0.7), si = Math.sin(0.7), c2 = Math.cos(1.1), s2 = Math.sin(1.1); const y = new Float64Array(n);
  for (let q = 0; q < n; q += 3) { const a = c * x[q] - si * x[q + 1], b = si * x[q] + c * x[q + 1], z = x[q + 2]; y[q] = a + 100; y[q + 1] = c2 * b - s2 * z - 50; y[q + 2] = -(s2 * b + c2 * z) + 7; }
  const Er = springEnergy(s.springs, y, t);
  const k = 0.369, sc = { ...s.springs, L: s.springs.L.map((v) => v * k), kL: s.springs.kL.map((v) => v / k) }; const xs = x.map((v) => v * k), gs = new Float64Array(n);
  const Es = springEnergy(sc, xs, gs); let dg = 0; for (let i = 0; i < n; i++) dg = Math.max(dg, Math.abs(gs[i] - g[i]));
  worst = Math.max(worst, e3, e2, et);
  console.log(`${p}: ${net.nNodes} nodes, ${net.m} springs | FD error / max|g|: 3D ${e3.toExponential(1)}, 2D ${e2.toExponential(1)}, 3D+table ${et.toExponential(1)} | net force ${(Math.max(...F.map(Math.abs)) / sum).toExponential(1)}, torque ${(Math.max(...T.map(Math.abs)) / sum).toExponential(1)} (share of sum|g|) | rot+mirror+shift dE/E ${(Math.abs(Er - E) / E).toExponential(1)} | x0.369: E ratio/0.369 ${f(Es / E / k, 12)}, force change ${dg.toExponential(1)}`);
}
console.log('worst FD error', worst.toExponential(2));
