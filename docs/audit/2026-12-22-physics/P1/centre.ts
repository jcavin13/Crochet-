// Centre offset of the blocked piece, by round (mm): how far each round's centroid is from the last round's.
//   centre.ts <out.jsonl> <names file or -> [part/of]
import { file, paramsFor, buildNetwork, simConfig, root } from './lib';
import { referenceEmbedding, blockFlat } from '../../../../app/src/core/sim/index';
import { verdictReliability } from '../../../../app/src/features/sim/explain';
import { readFileSync, readdirSync, statSync, appendFileSync, existsSync } from 'node:fs';
const [out, names, part = '0/1'] = process.argv.slice(2); const [k, of] = part.split('/').map(Number);
const walk = (d: string): string[] => readdirSync(root + d).sort().flatMap((x) => statSync(root + d + x).isDirectory() ? walk(d + x + '/') : x.endsWith('.cro') ? [d + x] : []);
const all = names !== '-' ? readFileSync(names, 'utf8').split('\n').filter(Boolean) : [...walk('data/corpus/').filter((p) => !p.includes('/sources/')), ...walk('data/presets/'), ...walk('spec/fixtures/')];
const done = new Set(existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).p) : []);
all.forEach((p, q) => { if (q % of !== k || done.has(p)) return; let pat; try { pat = file(p); } catch { return; } const net: any = buildNetwork(pat, paramsFor(pat)), g = net.graph; if (net.project || net.nNodes > +(process.env.MAX ?? 3000) || g.rounds.some((r: any) => r.kind === 'row')) return;
  if (process.env.V === 'patch') { const P = referenceEmbedding(net, g.rounds.length - 1, simConfig).P; for (let e = 0; e < net.m; e++) { const a = Math.min(net.I[e], net.J[e]), b = Math.max(net.I[e], net.J[e]); if (net.kind[e] === 0 && b < net.nNodes && g.nodes[a].round !== g.nodes[b].round) net.L[e] = Math.max(net.L[e], Math.hypot(P[2 * a] - P[2 * b], P[2 * a + 1] - P[2 * b + 1])); } }
  const t = Date.now(); const b: any = blockFlat(net), X = b.positions; const last = g.rounds.length - 1; const ctr = (r: number) => { const c = [0, 0]; let n = 0; g.nodes.forEach((d: any, i: number) => { if (d.round === r && !Number.isNaN(X[3 * i])) { c[0] += X[3 * i]; c[1] += X[3 * i + 1]; n++; } }); return c.map((v) => v / n); };
  const c0 = ctr(last); let R = 0; g.nodes.forEach((d: any, i: number) => { if (d.round === last) R = Math.max(R, Math.hypot(X[3 * i] - c0[0], X[3 * i + 1] - c0[1])); });
  const off = g.rounds.map((_: any, r: number) => { const c = ctr(r); return +Math.hypot(c[0] - c0[0], c[1] - c0[1]).toFixed(2); });
  appendFileSync(out, JSON.stringify({ p, n: net.nNodes, verdict: b.verdict, shown: (verdictReliability(b) ? "can't judge (" + verdictReliability(b)!.why + ')' : b.verdict), needed: b.needed === undefined ? undefined : +b.needed.toFixed(4), R: +R.toFixed(1), off, ms: Date.now() - t }) + '\n'); });
