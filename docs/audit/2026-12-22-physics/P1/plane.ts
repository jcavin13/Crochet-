// Q3: pieces that begin with a foundation chain worked round (ovals, rectangles in the round) never leave the plane
// y = 0: chain along x, nudge (P6) along z only, so y stays exactly 0 and the two halves lie in each other.
// Is that a minimum? Nudge the result and relax; or add the P6 nudge in y as well while growing.
import { file, paramsFor, buildNetwork, simulate, residual, networkMetric, f, simConfig } from './lib';
import { Grower } from '../../../../app/src/core/sim/index';
import { relaxFrom } from './lift';
for (const p of ['spec/fixtures/extra/blocking/oval_mat.cro', 'spec/fixtures/extra/flatness/rectangle_in_the_round.cro', 'spec/fixtures/extra/n10/foundation_loops.cro', 'data/corpus/vintage-corticelli-1919-oval-cover.cro']) {
  const pat = file(p), net = buildNetwork(pat, paramsFor(pat)); const T = net.nNodes <= 600 ? {} : { gtolRound: 1e-4, gtolFinal: 1e-5 }; const r = simulate(pat, paramsFor(pat), { network: net, ...T }); let y = 0; for (let i = 0; i < net.nNodes; i++) y = Math.max(y, Math.abs(r.positions[3 * i + 1]));
  const X = Float64Array.from(r.positions).map((v, i) => v + 0.05 * Math.sin(7.3 * i)); const b = relaxFrom(net, X, { gtol: 1e-6 });
  const g = new Grower(net, simConfig, { gtolRound: 1e-4, gtolFinal: 1e-5 }); const pl = g.placer.placeRound.bind(g.placer); g.placer.placeRound = (k: number) => { const ids = pl(k); for (const i of ids) g.placer.X[3 * i + 1] += 0.05 * net.width[i] * Math.cos(2.399963 * (i + 1)); return ids; }; g.advance(); const m = networkMetric(net, g.X), m0 = networkMetric(net, r.positions);
  console.log(`${p.split('/').pop()} (${net.nNodes} sts): largest |y| ${y.toExponential(1)} mm, E ${f(residual(net, r.positions).E, 2)} ${m0.class} | nudged and relaxed: E ${f(b.E, 2)} | grown with a nudge in y too: E ${f(residual(net, g.X).E, 2)} ${m.class} A ${f(m.A)} W ${f(m.W)}`); }
