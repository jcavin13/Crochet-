// (a) (b): where each piece comes to rest from the flat layout, its own form and its free shape, opening up and down.
import { PIECES, load, freeState, form, stand, rest, buildNetwork, paramsFor, cfg } from './lib';
import { referenceEmbedding } from '../../../app/src/core/sim/index';
const h = (X: Float64Array, n: number) => { let a = 1e9, b = -1e9; for (let i = 0; i < n; i++) { a = Math.min(a, X[3 * i + 2]); b = Math.max(b, X[3 * i + 2]); } return b - a; };
for (const [name, src] of PIECES.filter((p) => !process.argv[2] || p[0].includes(process.argv[2]))) {
  const p = load(src), F = freeState(p), net = F.net, n = net.nNodes, R = h(stand(net, F.X, F.m.axis, 1), n);
  console.log(`${name}: ${n} stitches, free ${F.m.class} ${R.toFixed(1)} mm`);
  const e = referenceEmbedding(net, net.graph.rounds.length - 1, cfg), flat = new Float64Array(3 * net.nParticles); for (let q = 0; q < net.nParticles; q++) { flat[3 * q] = e.P[2 * q]; flat[3 * q + 1] = e.P[2 * q + 1]; flat[3 * q + 2] = 0.01 * Math.sin(2.4 * (q + 1)); }
  const f = form(net), st: [string, Float64Array][] = [['flat', flat]];
  if (f) st.push(['form, opening up', stand(net, f, [0, 0, 1], 1)], ['form, opening down', stand(net, f, [0, 0, 1], -1)]);
  st.push(['free, opening up', stand(net, F.X, F.m.axis, 1)], ['free, opening down', stand(net, F.X, F.m.axis, -1)]);
  for (const [k, X] of st) { const r = rest(net, X); console.log(`  ${k.padEnd(20)} ${r.h.toFixed(1).padStart(5)} mm ${r.m.class.padEnd(6)} A ${r.m.A.toFixed(2)} W ${r.m.W.toFixed(2)}  E ${r.E.toFixed(3)} = springs ${r.spring.toFixed(3)} + weight ${r.weight.toFixed(3)}  ${r.ok} g ${r.g.toExponential(1)} it ${r.it} ${(r.ms / 1000).toFixed(1)} s`); }
}
