// Q2: "On a table" as physics. (a) 3D forms and cups laid out flat first; (b) weight in real units;
// (c) penetration; (d) thickness and layers; (e) yarn scaling; (f) what the weight does to a ruffle.
import { compile, counts, createSim, paramsFor, buildNetwork, networkMetric, rounds, f, file, simulate, residual } from './lib';
import { lifted, relaxFrom } from './lift';
import { addTableEnergy, TABLE_GRAVITY } from '../../../../app/src/core/sim/table';
const go = (pat: any) => { const h = createSim(pat, paramsFor(pat), { table: true }); const t0 = Date.now(); let g = 0; while (!h.step(200).done && g++ < 2000); return { h, X: Float64Array.from(h.positions), ms: Date.now() - t0 }; };
const cases: [string, any][] = [['sc cup: 5 per round x 10', compile(counts(Array.from({ length: 10 }, (_, r) => 5 * (r + 1))))], ['sc cone: 3 per round x 10', compile(counts(Array.from({ length: 10 }, (_, r) => 3 * (r + 1))))],
  ['basket 30 sts x 10 up', compile(counts([6, 12, 18, 24, 30, ...Array(10).fill(30)]))], ['sc_sphere fixture', file('spec/fixtures/sc_sphere.cro')], ['hyperbolic plane', file('spec/fixtures/hyperbolic_plane.cro')], ['flat disc 6 x 10', compile(counts(Array.from({ length: 10 }, (_, r) => 6 * (r + 1))))]];
console.log('(a) springs + table energy: the view (starts flat) against the same energy started from the form itself, standing on the table');
for (const [n, pat] of cases) {
  const t = go(pat), net = buildNetwork(pat, paramsFor(pat)); const m = networkMetric(net, t.X); let zM = 0; for (let i = 0; i < net.nNodes; i++) zM = Math.max(zM, t.X[3 * i + 2]);
  const tot = (X: Float64Array) => { const r = residual(net, X); const g = new Float64Array(X.length); return { s: r.E, t: r.E + addTableEnergy(X, g, 0, { z0: -1e-3 }) }; };
  const L = lifted(net); let Y = L.X;
  const best = [1, -1].map((sg) => { const Z = Float64Array.from(Y); let lo = Infinity; for (let i = 2; i < Z.length; i += 3) { Z[i] *= sg; lo = Math.min(lo, Z[i]); } for (let i = 2; i < Z.length; i += 3) Z[i] -= lo; const r = relaxFrom(net, Z, { extra: (x, g) => addTableEnergy(x, g, 0, { z0: -1e-3 }), gtol: 1e-5 }); let z = 0; for (let i = 0; i < net.nNodes; i++) z = Math.max(z, r.X[3 * i + 2]); return { ...tot(r.X), z, X: r.X }; }).sort((a, b) => a.t - b.t)[0];
  const e = tot(t.X); console.log(`  ${n}: view height ${f(zM, 1)} mm, class ${m.class}, spring E ${f(e.s, 3)}, total ${f(e.t, 3)}, settled ${t.h.converged()}, ${t.ms} ms | standing: height ${f(best.z, 1)} mm (own form ${f(L.Z[L.Z.length - 1], 1)}), spring E ${f(best.s, 3)}, total ${f(best.t, 3)}`);
}
// (b) real units. k_course = 1 means: 1 force unit doubles the length of one stitch. Weight per stitch of worsted sc:
// 100 g / 200 m yarn, about 2.2 cm of yarn per sc-width^... taken as 5 cm per sc (assumption) -> 0.025 g -> 0.25 mN.
console.log('(b) weight per particle', TABLE_GRAVITY, 'k_course. With 0.25 mN per worsted sc (5 cm of 200 m / 100 g yarn, assumed) that is k_course =', f(0.25 / TABLE_GRAVITY, 0), 'mN: 10 % stretch would take', f(0.025 / TABLE_GRAVITY, 1), 'mN per stitch,', f((0.025 / TABLE_GRAVITY) * 100 / 6.5 / 9.81, 0), 'g across a 10 cm wide piece');
console.log('(f) free against table height');
for (const [n, pat] of cases.slice(4, 5)) { const r = simulate(pat, paramsFor(pat)); const m = networkMetric(r.network, r.positions); const z = []; for (let i = 0; i < r.network.nNodes; i++) z.push([0, 1, 2].reduce((a, d) => a + (r.positions[3 * i + d] - m.centroid[d]) * m.axis[d], 0)); console.log(`  ${n} free height ${f(Math.max(...z) - Math.min(...z), 1)} mm, W ${f(m.W)}`); void rounds;
  for (const g of [0, 0.0002, 0.002, 0.02]) { const h = go(pat); void h; const net = buildNetwork(pat, paramsFor(pat)); const q = relaxFrom(net, Float64Array.from(go(pat).X), { extra: (x, G) => addTableEnergy(x, G, 0, { gravity: g, z0: -1e-3 }), gtol: 1e-5 }); let zz = 0; for (let i = 0; i < net.nNodes; i++) zz = Math.max(zz, q.X[3 * i + 2]); console.log(`    weight ${g}: height ${f(zz, 1)} mm`); } }
