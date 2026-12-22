// Q4 trial (outside the engine): what stuffing does to closed forms: 1/2 K V0 (V/V0 - fill)^2 added to the
// spring energy (K = 0.02, not measured), from the form's own start and from the grown state.
import { compile, simulate, paramsFor, networkMetric, rounds, f, file, buildNetwork } from './lib';
import { lifted, relaxFrom, triangles, stuffing, volumeGrad } from './lift';
import { revolve, presetProfile } from '../../../../app/src/core/amigurumi/index';
const P = paramsFor(compile('Rnd 1: mr, 6 sc in ring. (6)\n'));
for (const [n, pat] of [['sc_sphere', file('spec/fixtures/sc_sphere.cro')], ['ami sphere', compile(revolve({ profile: presetProfile('sphere'), params: P }).text)], ['ami egg', compile(revolve({ profile: presetProfile('egg'), params: P }).text)], ['ami headbody', compile(revolve({ profile: presetProfile('headbody'), params: P }).text)]] as [string, any][]) {
  const net = buildNetwork(pat, paramsFor(pat)), T = triangles(net), L = lifted(net), g = simulate(pat, paramsFor(pat), { network: net, gtolRound: 1e-4, gtolFinal: 1e-5 });
  const end = [...Array(net.nNodes).keys()].filter((i) => net.particleRound[i] === net.graph.rounds.length - 1), volume = (_: unknown, X: Float64Array) => volumeGrad(T, end, X, new Float64Array(X.length));
  { const x = L.X.map((v, i) => v + Math.sin(i)), h = new Float64Array(x.length), t = new Float64Array(x.length), e = stuffing(T, end, volume(T, L.X), 1.1, 0.02); e(x, h); let d = 0; for (let i = 0; i < x.length; i += 17) { const y = Float64Array.from(x); y[i] += 1e-3; const a = e(y, t); y[i] -= 2e-3; d = Math.max(d, Math.abs((a - e(y, t)) / 2e-3 - h[i])); } console.log(`${n}: trial term's gradient against finite differences: ${d.toExponential(1)}`); }
  const V0 = volume(T, relaxFrom(net, L.X, { gtol: 1e-5 }).X);
  const rep = (X: Float64Array) => { const m = networkMetric(net, X), R = rounds(net, X, m.axis, m.centroid); let ro = 0; R.forEach((q, i) => { if (L.R[i] > 9) ro = Math.max(ro, (q.rmax - q.rmin) / q.r); }); const z = R.map((q) => q.z); let st = 0; for (let s = 0; s < net.m; s++) if (net.kind[s] === 0 || net.kind[s] === 1) st = Math.max(st, Math.hypot(...[0, 1, 2].map((d) => X[3 * net.I[s] + d] - X[3 * net.J[s] + d])) / net.L[s] - 1); return `widest ${f(2 * Math.max(...R.map((q) => q.r)), 0)} tall ${f(Math.max(...z) - Math.min(...z), 0)} mm, out of round ${f(100 * ro, 0)} %, volume ${f(Math.abs(volume(T, X)) / 1000, 0)} cm3, max stretch ${f(100 * st, 0)} %`; };
  console.log(`${n}: drawn ${f(2 * Math.max(...L.R), 0)} x ${f(L.Z[L.Z.length - 1], 0)} mm; as shipped: ${rep(Float64Array.from(g.positions))}`);
  for (const p of [0, 1, 1.1, 1.3]) for (const [w, X] of [['own form', L.X], ['grown   ', Float64Array.from(g.positions)]] as [string, Float64Array][]) { const r = relaxFrom(net, X, { extra: p ? stuffing(T, end, V0, p, 0.02) : () => 0, gtol: 1e-5, maxIter: 8000 }); console.log(`   ${p ? `stuffed to ${p} x own volume` : 'not stuffed'} from ${w}: ${rep(r.X)}; ${r.status} ${r.ms} ms`); }
}
