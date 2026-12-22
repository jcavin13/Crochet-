// Q2: two or more stitches worked into one chain space by a TURNED row. The yarn arrives at the far end of the
// loop, but physics.md 3 (and network.ts resolveAnchorParticles) hangs the j-th stitch on the loop's chains in the
// order the chains were MADE, so the legs cross. Counted in the relaxed free shape: tops one way, feet the other.
// Then: the row direction sigma (N1) is a vote over consecutive anchors; the crossed pairs vote the wrong way.
import { file, paramsFor, buildNetwork, simulate, root, f } from './lib';
import { countsAsStitch } from '../../../../app/src/core/sim/index';
import { readdirSync, statSync } from 'node:fs';
const walk = (d: string): string[] => readdirSync(root + d).flatMap((x) => statSync(root + d + x).isDirectory() ? walk(d + x + '/') : x.endsWith('.cro') ? [d + x] : []);
let tot = 0, totx = 0;
for (const p of [...walk('data/corpus/').filter((q) => !q.includes('/sources/') && !q.includes('/projects/')), ...walk('spec/fixtures/')]) { let pat; try { pat = file(p); } catch { continue; } const g = pat.graph; if (g.nodes.length > 700 || g.pieces?.length || !g.rounds.some((r) => r.turned)) continue;
  const net = buildNetwork(pat, paramsFor(pat)); const pairs: [number, number][] = [];
  for (const s of g.spaces) { if (s.kind !== 'chsp') continue; const M = g.nodes.filter((nd) => countsAsStitch(nd) && nd.into.length === 1 && 'space' in nd.into[0] && nd.into[0].space === s.id).map((nd) => nd.id); for (let q = 0; q + 1 < M.length; q++) if (g.nodes[M[q]].round === g.nodes[M[q + 1]].round && g.nodes[M[q]].round > s.round && net.anchors[M[q]][0] !== net.anchors[M[q + 1]][0] && !!g.rounds[g.nodes[M[q]].round].turned) pairs.push([M[q], M[q + 1]]); }
  if (!pairs.length) continue; const X = simulate(pat, paramsFor(pat), { network: net, gtolRound: 1e-4, gtolFinal: 1e-5 }).positions; let x = 0;
  for (const [i, j] of pairs) { const a = net.anchors[i][0], b = net.anchors[j][0]; let d = 0; for (let k = 0; k < 3; k++) d += (X[3 * j + k] - X[3 * i + k]) * (X[3 * b + k] - X[3 * a + k]); if (d < 0) x++; }
  let vote = ''; for (let r = 1; r < g.rounds.length; r++) { if (!g.rounds[r].turned) continue; let fine = 0, prev = -1; let first = -1, last = -1; for (let i = g.rounds[r].first; i <= g.rounds[r].last; i++) { if (!countsAsStitch(g.nodes[i]) || !net.anchors[i].length) continue; const a = net.anchors[i][0]; if (g.nodes[a]?.round !== r - 1) continue; if (prev >= 0 && a !== prev) fine += a > prev ? 1 : -1; prev = a; if (first < 0) first = a; last = a; } if (first >= 0 && fine >= 0 && last < first) vote += ` row ${r + 1} runs back (${first} to ${last}) but votes ${fine}: sigma = +1;`; }
  tot += pairs.length; totx += x; console.log(`${p.replace('spec/fixtures/', 'fx/').replace('data/corpus/', '')}: ${x} of ${pairs.length} neighbour pairs crossed; reference layout ${net.outline ? 'rows (N8)' : 'none'}${vote ? '; WRONG DIRECTION' + vote : ''}`); }
console.log(`total ${totx} of ${tot}`); void f;
