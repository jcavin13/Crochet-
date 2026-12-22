// Q2: foundation_loops - where do 3 to 4-fold stretched springs come from? Growth round by round, and from the flat layout.
import { file, paramsFor, buildNetwork, simulate, f } from './lib';
import { springStrain, referenceEmbedding } from '../../../../app/src/core/sim/index';
import { relaxFrom } from './lift';
const pat = file('spec/fixtures/extra/n10/foundation_loops.cro'), net = buildNetwork(pat, paramsFor(pat)); const r = simulate(pat, paramsFor(pat), { network: net });
r.snapshots.forEach((X, k) => { const st = springStrain(net, X); let m = 0, s = 0; st.forEach((v, q) => { if (!Number.isNaN(v) && !(net.slack[q] && v < 0) && Math.abs(v) > m) { m = Math.abs(v); s = q; } }); console.log(`round ${k + 1} (${net.graph.rounds[k].kind}, turned ${net.graph.rounds[k].turned}): E ${f(r.roundEnergies[k], 3)}, worst strain ${f(m)} at ${net.I[s]}-${net.J[s]}, conv ${r.roundsConverged[k]}`); });
const at = (X: any, i: number, n = 3) => Array.from({ length: n }, (_, d) => f(X[n * i + d], 1)).join(','); const emb = referenceEmbedding(net, net.graph.rounds.length - 1);
for (const i of [0, 29, 30, 34, 36, 84, 88, 89, 90, 91, 92, 140]) console.log(i, net.graph.nodes[i].type, 'round', net.graph.nodes[i].round + 1, 'anchors', net.anchors[i].join('/'), 'grown', at(r.positions, i), 'layout', at(emb.P, i, 2), 'outline', net.outline ? `${f(net.outline.qx[i], 1)},${f(net.outline.qy[i], 1)} ${net.outline.has[i]}` : '-');
const X = new Float64Array(3 * net.nParticles); for (let q = 0; q < net.nParticles; q++) { X[3 * q] = emb.P[2 * q]; X[3 * q + 1] = emb.P[2 * q + 1]; X[3 * q + 2] = 0.05 * Math.sin(2.4 * q); } const b = relaxFrom(net, X); console.log('from layout E', f(b.E, 3), b.status);
console.log('wale springs of the last row (rest length against the stitch height', f(net.height[91]), 'mm):');
for (let s = 0; s < net.m; s++) if (net.kind[s] <= 1 && Math.max(net.I[s], net.J[s]) >= 90 && net.graph.nodes[Math.max(net.I[s], net.J[s])].type === 'sc') console.log(`  ${['course', 'wale'][net.kind[s]]} ${net.I[s]}-${net.J[s]} L ${f(net.L[s])} slack ${net.slack[s]}`);
