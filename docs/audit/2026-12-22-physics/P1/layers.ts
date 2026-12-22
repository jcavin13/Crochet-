// Q2/Q4: layered pieces - is a tier worked behind really behind? For every stitch of a later tier, the
// nearest front-tier stitch seen along the axis (within 0.7 stitch): on which side is it, and how far apart?
// Plus: how much a straight tube twists (stitch slant), free growth and own form.
import { compile, counts, file, simulate, createSim, paramsFor, networkMetric, list, f, buildNetwork } from './lib';
import { lifted, relaxFrom } from './lift';
import { roundLayers, shapeMetric, countsAsStitch } from '../../../../app/src/core/sim/index';
import { simConfig } from './lib';
const files = [...list('data/corpus/'), ...list('spec/fixtures/extra/earlier/')];
for (const p of files) { let pat; try { pat = file(p); } catch { continue; } if (pat.graph.nodes.length > 1100) continue; const L = roundLayers(pat.graph); if (L.count < 2) continue;
  const net = buildNetwork(pat, paramsFor(pat));
  const side = (X: ArrayLike<number>, ax: number[]) => { let up = 0, dn = 0, thin = 0; const w = net.width.reduce((a, b) => a + b, 0) / net.nNodes; for (let i = 0; i < net.nNodes; i++) { if (L.layer[net.particleRound[i]] === 0 || !countsAsStitch(net.graph.nodes[i])) continue; let bd = 0.7 * w, bz = NaN; for (let j = 0; j < net.nNodes; j++) { if (L.layer[net.particleRound[j]] >= L.layer[net.particleRound[i]]) continue; const d = [0, 1, 2].map((q) => X[3 * i + q] - X[3 * j + q]); const z = d[0] * ax[0] + d[1] * ax[1] + d[2] * ax[2]; const h = Math.sqrt(Math.max(0, d[0] ** 2 + d[1] ** 2 + d[2] ** 2 - z * z)); if (h < bd) { bd = h; bz = z; } } if (Number.isNaN(bz)) continue; if (bz > 0) up++; else dn++; if (Math.abs(bz) < 0.35 * w) thin++; } return `${up + dn} overlapping: ${up} on one side, ${dn} on the other, ${thin} within a yarn thickness`; };
  const r = simulate(pat, paramsFor(pat), { network: net, gtolRound: 1e-4, gtolFinal: 1e-5 }); const pca = shapeMetric(r.positions.subarray(0, 3 * net.nNodes), net.particleRound.subarray(0, net.nNodes), simConfig, { pca: true });
  const h = createSim(pat, paramsFor(pat), { table: true, network: net }); while (!h.step(500).done);
  console.log(`${p.split('/').pop()} (${L.count} tiers, ${net.nNodes} sts)\n   free:  ${side(r.positions, pca.axis)}\n   table: ${side(h.positions, [0, 0, 1])}`); }
const pat = compile(counts([6, 12, 18, 24, ...Array(16).fill(24)])), net = buildNetwork(pat, paramsFor(pat)); const X = relaxFrom(net, lifted(net).X).X; const m = networkMetric(net, X);
let tw = 0; const pr: number[] = []; for (let i = net.nNodes - 1, k = 0; k < 12; k++) { const a = net.anchors[i][0]; const e = [0, 1, 2].map((d) => X[3 * i + d] - X[3 * a + d]); const c = [0, 1, 2].map((d) => X[3 * i + d] - X[3 * (i - 1) + d]); const z = e[0] * m.axis[0] + e[1] * m.axis[1] + e[2] * m.axis[2]; void z; tw = (e[0] * c[0] + e[1] * c[1] + e[2] * c[2]) / Math.hypot(...c) / 6.5; pr.push(tw); i = a; }
console.log('tube of 24, sideways step of a stitch from the one it is worked into (stitch widths), going down 12 rounds:', pr.map((v) => f(v)).join(' '));
