// Q1/Q2: rest lengths against nominal sizes over corpus + fixtures: wale longer than 1.5 x (or shorter than 0.5 x)
// the stitch's own height, course outside 0.5..1.5 x the mean of its two widths. (Spikes N24 are meant to be long.)
import { file, paramsFor, buildNetwork, root, f } from './lib';
import { countsAsStitch } from '../../../../app/src/core/sim/index';
import { readdirSync, statSync } from 'node:fs';
const walk = (d: string): string[] => readdirSync(root + d).flatMap((x) => statSync(root + d + x).isDirectory() ? walk(d + x + '/') : x.endsWith('.cro') ? [d + x] : []);
const rows: [number, string][] = []; let n = 0;
for (const p of [...walk('data/corpus/').filter((q) => !q.includes('/sources/')), ...walk('spec/fixtures/')]) { let pat; try { pat = file(p); } catch { continue; } if (pat.graph.nodes.length > 4000) continue; const net = buildNetwork(pat, paramsFor(pat)); n++; let wl = 0, wh = 0, ws = 0, mx = 1, ex = ''; for (let s = 0; s < net.m; s++) { if (net.kind[s] !== 1) continue; const i = net.anchors[net.I[s]]?.includes(net.J[s]) ? net.I[s] : net.J[s]; if (i >= net.nNodes || !countsAsStitch(net.graph.nodes[i]) || net.virtualSpace.has(net.I[s]) || net.virtualSpace.has(net.J[s])) continue; wl++; const q = net.L[s] / net.height[i]; if (q > 1.5) { wh++; if (q > mx) { mx = q; ex = `${net.graph.nodes[i].type} of ${net.graph.rounds[net.graph.nodes[i].round].kind} ${net.graph.nodes[i].round + 1}`; } } if (q < 0.5) ws++; }
  if (wh || ws) rows.push([mx, `${p.replace('spec/fixtures/', 'fx/').replace('data/corpus/', '')}: ${wh} of ${wl} wales over 1.5 x the stitch height (largest ${f(mx, 1)} x, ${ex}), ${ws} under 0.5 x`]); }
rows.sort((a, b) => b[0] - a[0]); console.log(n, 'pieces,', rows.length, 'with odd wale lengths'); for (const r of rows.slice(0, 40)) console.log('  ' + r[1]);
