// B9: which join springs? Springs are removed by what they are, the pins and size kept. Then chain-lace written without start chains.
import { readFileSync } from 'node:fs';
import { sources } from './cache'; import { ROOT, blockFlat, buildNetwork, load, paramsFor } from './lib'; import { countsAsStitch } from '../../../../app/src/core/sim/index'; import { findTurns } from '../../../../app/src/core/sim/evenrepeats'; import { uneven } from './even';
const f = (u: any) => `${u.med.toFixed(2)}/${u.p90.toFixed(2)}/${u.max.toFixed(1)}`;
function test(name: string, pat: any) {
  const net = buildNetwork(pat, paramsFor(pat)), b = blockFlat(net), H = (globalThis as any).__p2, T = findTurns(net, H.emb, b.repeats); if (!T) return console.log(name, 'no turn'); const g = net.graph, S = H.springs, S0 = { ...S }, s = b.shownS;
  const start = new Set<number>(), join = new Set<number>(); g.rounds.forEach((R: any) => { for (let i = Math.max(0, R.first); i <= R.last; i++) { if (g.nodes[i].type === 'slst' || g.nodes[i].type === 'ch') start.add(i); else break; } if (g.nodes[R.last].type === 'slst') join.add(R.last); });
  const cut = (drop: (a: number, c: number) => boolean) => { const v: number[] = []; for (let q = 0; q < S0.m; q++) if (!drop(S0.I[q], S0.J[q])) v.push(q); const pick = (A: any) => A.constructor.from(v, (q: number) => A[q]); Object.assign(S, { m: v.length, I: pick(S0.I), J: pick(S0.J), L: pick(S0.L), kL: pick(S0.kL), slack: pick(S0.slack) }); const r = H.solve(null, 1e-6, s, 20000, 1); Object.assign(S, S0); return `${f(uneven(net, T, r.Y, H.c))} (${S0.m - v.length} springs)`; };
  const rd = (i: number) => (i < net.nNodes ? g.nodes[i].round : -9);
  console.log(`${name} n=${T.n} ${b.verdict}: as it is ${cut(() => false)}\n   without the yarn's step up to the next round  ${cut((a, c) => rd(a) !== rd(c) && Math.abs(a - c) <= 2 && rd(a) >= 0 && rd(c) >= 0)}\n   without the closing slip stitch               ${cut((a, c) => join.has(a) || join.has(c))}\n   without start chains and slip stitches        ${cut((a, c) => start.has(a) || start.has(c))}\n   without any of them                           ${cut((a, c) => start.has(a) || start.has(c) || join.has(a) || join.has(c) || (rd(a) !== rd(c) && Math.abs(a - c) <= 2 && rd(a) >= 0 && rd(c) >= 0))}`);
}
const names = process.argv.slice(2); for (const s of sources()) if (names.includes(s.name)) test(s.name, s.load());
const t = readFileSync(ROOT + 'data/presets/doily/chain-lace.cro', 'utf8'), u = t.replace(/sl st in next (ch-\d) sp, ch 1, sc in same sp/g, 'sc in next $1 sp').replace('Rnd 6: ch 1, sc in same st', 'Rnd 6: sc in same st');
if (u === t) throw new Error('nothing replaced'); test('chain-lace, no start chains', load(u));
