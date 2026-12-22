// Q3: small, large and extreme pieces; is the stop a true minimum (nudge and re-relax); NaN handling.
import { compile, counts, simulate, createSim, paramsFor, buildNetwork, networkMetric, residual, f, file } from './lib';
import { relaxFrom } from './lift';
const P0 = paramsFor(compile('Rnd 1: mr, 6 sc in ring. (6)\n'));
const scaled = (k: number) => ({ ...P0, stitches: Object.fromEntries(Object.entries(P0.stitches).map(([t, v]: any) => [t, { ...v, width: v.width * k, height: v.height * k }])) }) as typeof P0;
console.log('--- tiny pieces');
for (const t of ['Rnd 1: mr, 1 sc in ring. (1)\n', 'Rnd 1: mr, 2 sc in ring. (2)\n', 'Rnd 1: mr, 3 sc in ring. (3)\n', 'Row 1: ch 2, sc in 2nd ch from hook. (1)\n', 'Row 1: ch 3, sc in 2nd ch from hook, sc in next ch. (2)\nRow 2: ch 1, turn, sc in each st across. (2)\n', 'Rnd 1: ch 4, sl st to form ring.\n']) {
  try { const r = simulate(compile(t), P0); let bad = 0; for (const v of r.positions) if (!Number.isFinite(v)) bad++; const m = networkMetric(r.network, r.positions); console.log(JSON.stringify(t.trim()), r.network.nNodes, 'nodes, bad coords', bad, 'conv', r.converged, m.class, f(m.A), f(m.W)); } catch (e) { console.log(JSON.stringify(t.trim()), 'ERROR', String(e).slice(0, 160)); }
}
console.log('--- the same pieces at other sizes (every length x k); shape should not depend on k');
for (const [n, pat] of [['cone 3/rnd', compile(counts([6, 9, 12, 15, 18, 21, 24]))], ['disc 8/rnd', compile(counts([8, 16, 24, 32, 40, 48]))], ['flat disc 6/rnd', compile(counts([6, 12, 18, 24, 30, 36]))], ['sc_sphere', file('spec/fixtures/sc_sphere.cro')]] as [string, any][])
  console.log(' ', n, [0.001, 0.1, 0.369, 1, 3, 1000].map((k) => { const r = simulate(pat, scaled(k)); const m = networkMetric(r.network, r.positions); return `x${k}: ${m.class} A ${f(m.A)} W ${f(m.W)} E/k ${f(r.energy / k, 4)}${r.converged ? '' : ' NOT CONV'}`; }).join(' | '));
console.log('--- is the stop a minimum? nudge every coordinate by up to 0.05 mm, relax to 1e-8');
let s = 7; const rnd = () => { s = (s * 1103515245 + 12345) % 2147483648; return s / 2147483648 - 0.5; };
for (const [n, pat] of [['sc_sphere', file('spec/fixtures/sc_sphere.cro')], ['sc_cone', file('spec/fixtures/sc_cone.cro')], ['hyperbolic', file('spec/fixtures/hyperbolic_plane.cro')], ['simple_doily', file('spec/fixtures/simple_doily.cro')], ['disc 7/rnd', compile(counts([7, 14, 21, 28, 35, 42, 49]))], ['disc 5.5', compile(counts([6, 11, 17, 22, 28, 33, 39]))]] as [string, any][]) {
  const r = simulate(pat, paramsFor(pat)); const a = residual(r.network, r.positions); const X = Float64Array.from(r.positions).map((v) => v + 0.1 * rnd()); const b = relaxFrom(r.network, X, { gtol: 1e-8 }); let d = 0; for (let i = 0; i < X.length; i++) d = Math.max(d, Math.abs(b.X[i] - r.positions[i]));
  console.log(`  ${n}: E ${a.E.toFixed(6)} |g| ${a.gmax.toExponential(1)} -> after nudge E ${b.E.toFixed(6)} ${b.status}, moved up to ${f(d)} mm`);
}
console.log('--- large');
for (const R of [20, 30, 45]) { const pat = compile(counts(Array.from({ length: R }, (_, r) => 6 * (r + 1)))); const net = buildNetwork(pat, P0); const h = createSim(pat, P0, { network: net }); const t0 = Date.now(); while (!h.step(200).done && Date.now() - t0 < 45000); const m = h.metric(); console.log(`  flat sc disc ${R} rounds, ${net.nNodes} sts: ${m ? `${m.class} A ${f(m.A)} W ${f(m.W)}` : 'not finished'} converged ${h.converged()} |g| ${residual(net, Float64Array.from(h.positions)).gmax.toExponential(1)} in ${Date.now() - t0} ms`); }
