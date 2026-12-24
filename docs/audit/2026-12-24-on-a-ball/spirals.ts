// Which library and corpus patterns have turns that run on without a join, and how far the network's step into the next turn is from one step on
// (onBall.ts spiralSteps). Nothing here is switched on: flat results stay as they are (decision 64). tsx spirals.ts
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { compilePattern } from '../../../app/src/core/notation';
import { paramsFor, simConfig } from '../../../app/src/core/params';
import { buildNetwork, COURSE } from '../../../app/src/core/sim/network';
import { spiralSteps } from '../../../app/src/core/sim/onBall';
const root = `${__dirname}/../../..`, walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = `${d}/${n}`; return statSync(p).isDirectory() ? walk(p) : p.endsWith('.cro') ? [p] : []; });
const rows: { name: string; lace: boolean; steps: number; most: number; mean: number }[] = [];
let all = 0;
for (const f of ['data/presets', 'data/corpus'].flatMap((d) => walk(`${root}/${d}`))) {
  const p = compilePattern(readFileSync(f, 'utf8')).pattern; if (!p) continue; all++;
  if (p.graph.nodes.length > 12000) { console.log('left out, very large:', f.slice(root.length + 1)); continue; }
  const net = buildNetwork(p, paramsFor(p), simConfig), parts = p.graph.pieces?.filter((q) => q.firstNode >= 0) ?? [{ firstRound: 0, lastRound: p.graph.rounds.length - 1 }];
  const off = parts.flatMap((q) => spiralSteps(net, q.firstRound, q.lastRound)).filter(([q]) => net.kind[q] === COURSE).map(([q, l]) => net.L[q] / l);
  if (off.some((v) => Math.abs(v - 1) > 0.01)) rows.push({ name: f.slice(root.length + 1), lace: p.graph.spaces.some((s) => s.kind === 'chsp'), steps: off.filter((v) => Math.abs(v - 1) > 0.01).length, most: Math.max(...off), mean: off.reduce((a, b) => a + b, 0) / off.length });
}
rows.sort((a, b) => Number(b.lace) - Number(a.lace) || b.most - a.most);
console.log(`${all} library and corpus patterns; ${rows.length} would change (${rows.filter((r) => r.lace).length} with chain loops, ${rows.filter((r) => !r.lace).length} solid)`);
for (const r of rows) console.log(`${r.lace ? 'lace ' : 'solid'} ${r.name}: ${r.steps} steps, up to ${r.most.toFixed(1)} times one step`);
