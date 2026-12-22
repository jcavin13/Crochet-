// How long the network makes a stitch at rest, against its nominal height (wale springs), and what the count
// rule says about a project's border. Rows/polygons/borders take rest lengths from the drawing (N8/N9).
import { cases } from './families';
import { analyzeFlatness, buildNetwork, load, paramsFor } from './lib';
import { countsAsStitch } from '../../../../app/src/core/sim/index';
export function waleRest(net: any) { // per round: length-weighted rest / nominal height, and the largest single one
  const out = new Map<number, number[]>();
  for (let q = 0; q < net.m; q++) { if (net.kind[q] !== 1) continue; const i = net.I[q] < net.nNodes && net.J[q] < net.nNodes ? Math.max(net.I[q], net.J[q]) : Math.min(net.I[q], net.J[q]);
    if (i >= net.nNodes || !countsAsStitch(net.graph.nodes[i])) continue; const r = net.graph.nodes[i].round, a = out.get(r) ?? [0, 0, 0]; a[0] += net.L[q]; a[1] += net.height[i]; a[2] = Math.max(a[2], net.L[q] / net.height[i]); out.set(r, a); }
  return [...out].map(([r, a]) => ({ round: r, mean: a[0] / a[1], max: a[2] }));
}
if (process.argv[1]?.endsWith('restlengths.ts')) for (const c of cases) {
  try { const pat = load(c.text), net = buildNetwork(pat, paramsFor(pat)); const w = waleRest(net).sort((x, y) => y.mean - x.mean)[0]; const fl: any = analyzeFlatness(pat.graph, paramsFor(pat), { rule: 'v0.4.4' } as any);
    console.log(`${c.fam} | ${c.v} | ${net.graph.rounds[w.round].label}: stitches at rest ${w.mean.toFixed(2)} x their height on average, longest ${w.max.toFixed(2)} x` + (fl.border ? ` | project border by count rule: ${JSON.stringify(fl.border).slice(0, 330)}` : '')); } catch (e: any) { console.log(c.fam, c.v, e.message.slice(0, 80)); }
}
