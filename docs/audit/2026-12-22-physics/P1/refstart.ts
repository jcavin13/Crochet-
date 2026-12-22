// Q3: which minimum? The free view grows the piece; the same spring energy started from the app's own flat
// reference embedding (lifted 0.05 stitch widths) - which ends lower, and with what class? Also the axis of the
// shape measure: pieces whose round-centroid axis lies within 45 degrees of the fabric (least-variance normal).
//   refstart.ts <part> <of> [maxNodes]
import { file, paramsFor, buildNetwork, simulate, networkMetric, residual, f, simConfig, root } from './lib';
import { relaxFrom } from './lift';
import { referenceEmbedding, shapeMetric } from '../../../../app/src/core/sim/index';
import { appendFileSync, readdirSync, statSync } from 'node:fs';
const [part, of, maxN = '700'] = process.argv.slice(2);
const walk = (d: string): string[] => readdirSync(root + d).flatMap((x) => statSync(root + d + x).isDirectory() ? walk(d + x + '/') : x.endsWith('.cro') ? [d + x] : []);
const all = [...walk('data/corpus/').filter((p) => !p.includes('/projects/') && !p.includes('/sources/')), ...walk('spec/fixtures/')]; const t0 = Date.now();
all.forEach((p, k) => { if (k % +of !== +part || Date.now() - t0 > 400000) return; let net; try { const pat = file(p); net = buildNetwork(pat, paramsFor(pat)); if (net.nNodes > +maxN || net.graph.pieces?.length) return;
  const T = { gtolRound: 1e-4, gtolFinal: 1e-5 }; const r = simulate(pat, paramsFor(pat), { network: net, ...T }); const a = networkMetric(net, r.positions);
  const pca = shapeMetric(r.positions.subarray(0, 3 * net.nNodes), net.particleRound.subarray(0, net.nNodes), simConfig, { pca: true }); const cos = Math.abs(a.axis[0] * pca.axis[0] + a.axis[1] * pca.axis[1] + a.axis[2] * pca.axis[2]);
  const emb = referenceEmbedding(net, net.graph.rounds.length - 1, simConfig); const X = new Float64Array(3 * net.nParticles); let bad = 0; const wb = net.width.reduce((x, y) => x + y, 0) / net.nNodes;
  for (let q = 0; q < net.nParticles; q++) { if (Number.isNaN(emb.P[2 * q])) bad++; X[3 * q] = emb.P[2 * q]; X[3 * q + 1] = emb.P[2 * q + 1]; X[3 * q + 2] = 0.05 * wb * Math.sin(2.399963 * (q + 1)); }
  if (bad) { console.log(p, 'no layout for', bad); return; }
  const b = relaxFrom(net, X, { gtol: 1e-5, maxIter: 50000 }); const m = networkMetric(net, b.X);
  const row = { p: p.replace('data/corpus/', '').replace('spec/fixtures/', 'fx/').replace('.cro', ''), n: net.nNodes, E: residual(net, r.positions).E, cls: a.class, A: +f(a.A), W: +f(a.W), ms: Math.round(r.ms), Eref: b.E, rcls: m.class, rA: +f(m.A), rW: +f(m.W), rms: b.ms, rst: b.status, axis: a.axisKind, cos: +f(cos), pcls: pca.class, pA: +f(pca.A), pW: +f(pca.W) };
  appendFileSync(root + 'docs/audit/2026-12-22-physics/P1/refstart.jsonl', JSON.stringify(row) + '\n'); } catch (e) { console.log(p, 'ERROR', String(e).slice(0, 150)); } });
