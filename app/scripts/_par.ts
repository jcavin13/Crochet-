import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { buildNetwork } from '../src/core/sim/network';
import { referenceEmbedding, selectPins, embeddingIssues } from '../src/core/sim/embedding';
import { blockFlat } from '../src/core/sim/blockflat';
import { paramsFor } from '../src/core/params/index';
const dir = '../spec/fixtures/extra/blocking/';
const srcs: Record<string, string> = {};
for (const f of readdirSync('../spec/fixtures').filter((x) => x.endsWith('.graph.json'))) srcs[f.replace('.graph.json', '')] = '../spec/fixtures/' + f;
for (const f of readdirSync('../spec/fixtures/extra').filter((x) => x.endsWith('.graph.json'))) srcs[f.replace('.graph.json', '')] = '../spec/fixtures/extra/' + f;
for (const f of readdirSync(dir).filter((x) => x.endsWith('.graph.json'))) srcs[f.replace('.graph.json', '')] = dir + f;
for (const f of readdirSync(dir).filter((x) => x.endsWith('.blocking.json'))) {
  const ref = JSON.parse(readFileSync(dir + f, 'utf8'));
  const p = srcs[ref.name]; if (!p || !existsSync(p)) { console.log('no src', ref.name); continue; }
  const pat = JSON.parse(readFileSync(p, 'utf8'));
  const net = buildNetwork(pat, paramsFor(pat));
  const emb = referenceEmbedding(net);
  let dmax = 0, nanMis = 0;
  ref.positions.forEach((xy: (number | null)[], i: number) => {
    const a = emb.P[2 * i], b = emb.P[2 * i + 1];
    if ((xy[0] === null) !== Number.isNaN(a)) nanMis++;
    else if (xy[0] !== null) dmax = Math.max(dmax, Math.abs(a - xy[0]!), Math.abs(b - xy[1]!));
  });
  const pins = selectPins(net, emb);
  const samePins = JSON.stringify(pins.nodes) === JSON.stringify(ref.pins.nodes);
  const iss = embeddingIssues(net, emb);
  const t = performance.now();
  const bf = blockFlat(net);
  console.log(ref.name.padEnd(28), 'emb', dmax.toExponential(1), nanMis, 'pins', samePins, 'issues', JSON.stringify(iss) === JSON.stringify(ref.issues), bf.verdict === ref.verdict ? 'V=' : `V≠ ${bf.verdict}/${ref.verdict}`, bf.needed.toFixed(3), ref.needed, ((performance.now() - t) / 1000).toFixed(1) + 's');
}
