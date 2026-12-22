// Q1/Q2: 3D forms. Free view as shipped (grown round by round) against the SAME energy started from the
// piece's own surface of revolution. Roundness = (max - min radius) / mean over a round.
import { compile, counts, simulate, paramsFor, networkMetric, rounds, residual, f, file, buildNetwork } from './lib';
import { lifted, relaxFrom } from './lift';
import { revolve, presetProfile, PRESETS } from '../../../../app/src/core/amigurumi/index';
const params = paramsFor(compile('Rnd 1: mr, 6 sc in ring. (6)\n'));
const cases: [string, () => any][] = [
  ['fixture sc_sphere', () => file('spec/fixtures/sc_sphere.cro')],
  ['fixture sc_cone', () => file('spec/fixtures/sc_cone.cro')],
  ['basket 42 sts, 14 rounds up', () => compile(counts([6, 12, 18, 24, 30, 36, 42, ...Array(14).fill(42)]))],
  ['corpus teaching-cup-basket', () => file('data/corpus/teaching-cup-basket.cro')],
  ...PRESETS.map((p) => [`amigurumi ${p.id} ${p.height} mm`, () => compile(revolve({ profile: presetProfile(p.id), params }).text)] as [string, () => any]),
];
const want = process.argv[2];
// self-contact: pairs of stitches 3+ rounds or 4+ stitches apart, closer than half a stitch
export function close(net: any, X: Float64Array) { let c = 0; const w = net.width[Math.min(5, net.nNodes - 1)]; const adj = new Set<number>(); for (let s = 0; s < net.m; s++) adj.add(net.I[s] * net.nParticles + net.J[s]);
  for (let i = 0; i < net.nNodes; i++) for (let j = i + 4; j < net.nNodes; j++) { if (adj.has(i * net.nParticles + j)) continue; const d = Math.hypot(X[3 * i] - X[3 * j], X[3 * i + 1] - X[3 * j + 1], X[3 * i + 2] - X[3 * j + 2]); if (d < 0.5 * w) c++; } return c; }
for (const [name, mk] of cases) {
  if (want && !name.includes(want)) continue;
  const pat = mk(), net = buildNetwork(pat, paramsFor(pat)); const t0 = Date.now(); const fast = net.nNodes > 600;
  const r = simulate(pat, paramsFor(pat), { network: net, ...(fast ? { gtolRound: 1e-4, gtolFinal: 1e-5 } : {}) }); const ms = Date.now() - t0; const X = Float64Array.from(r.positions);
  const L = lifted(net); const b = relaxFrom(net, L.X, { gtol: fast ? 1e-5 : 1e-6 });
  const rep = (Y: Float64Array) => { const m = networkMetric(net, Y); const R = rounds(net, Y, m.axis, m.centroid); let e = 0, k = 0, ro = 0; R.forEach((q, i) => { if (i > 1 && L.R[i] > 9) { e = Math.max(e, Math.abs(q.r / L.R[i] - 1)); ro = Math.max(ro, (q.rmax - q.rmin) / q.r); k++; } }); const zz = R.map((q) => q.z); return `radius error max ${f(100 * e, 0)} %, out of round max ${f(100 * ro, 0)} %, height ${f(Math.max(...zz) - Math.min(...zz), 0)} mm, self-contacts ${close(net, Y)}`; };
  console.log(`${name}: ${net.nNodes} sts, drawn ${f(2 * Math.max(...L.R), 0)} mm wide, ${f(L.Z[L.Z.length - 1], 0)} tall`);
  console.log(`   grown (as shipped): E ${f(residual(net, X).E, 3)}, ${rep(X)}; converged ${r.converged}, ${ms} ms`);
  console.log(`   from its own form:  E ${f(b.E, 3)}, ${rep(b.X)}; ${b.status} ${b.iter} it, ${b.ms} ms`);
}
