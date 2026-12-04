import { readFileSync } from 'node:fs';
import { createSim, buildNetwork, referenceEmbedding, embeddingIssues, blockFlat } from '../src/core/sim/index';
import { paramsFor } from '../src/core/params/index';
import { compilePattern } from '../src/core/notation/index';
const L = (p: string) => JSON.parse(readFileSync(p, 'utf8'));
for (const ref of [true, false]) {
  const p = L('../spec/fixtures/hyperbolic_plane.graph.json');
  const sim = createSim(p, paramsFor(p), { table: true, fromReference: ref });
  for (let k = 0; k < 4000 && !sim.step(50).done; k++);
  let zmin = Infinity, zmax = -Infinity;
  for (let i = 0; i < sim.network.nNodes; i++) { zmin = Math.min(zmin, sim.positions[3 * i + 2]); zmax = Math.max(zmax, sim.positions[3 * i + 2]); }
  const m = sim.metric()!; console.log('ref', ref, m.class, m.A.toFixed(2), m.W.toFixed(2), 'z range', (zmax - zmin).toFixed(1));
}
const h = compilePattern(readFileSync('../data/corpus/hexagon-motif-6.cro', 'utf8')).pattern!;
const net = buildNetwork(h, paramsFor(h)); console.log(embeddingIssues(net, referenceEmbedding(net)));
const r8 = L('../spec/fixtures/extra/blocking/vintage_rosette_8.graph.json');
const b = blockFlat(buildNetwork(r8, paramsFor(r8))); console.log([...b.crossings].filter(([, [k]]) => k > 0));
