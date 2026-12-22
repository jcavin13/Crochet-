// Q3: one round made fuller step by step (A1 shells, A2 meshes, A3 solid ruffle, A4 disc): what the app says now
// and the measures of room.ts.
import { displayed, load, run } from './lib';
import { room } from './room';
const H = 'params: worsted-4_5.0mm\n';
const dc3 = 'Rnd 1: mr, ch 3 (does not count as st), 12 dc in ring, join.\nRnd 2: ch 3 (does not count as st), 2 dc in each st around, join.\nRnd 3: ch 3 (does not count as st), *dc in next st, 2 dc in next st* x12, join.\n';
const disc = (k: number, R: number) => { let t = `Rnd 1: mr, ch 1, ${k} sc in ring, join.\nRnd 2: ch 1, 2 sc in each st around, join.\n`; for (let r = 3; r <= R; r++) t += `Rnd ${r}: ch 1, *sc in next ${r === 3 ? 'st' : `${r - 2} sts`}, 2 sc in next st* x${k}, join.\n`; return t; };
const each = (x: number, n: number) => { const a = Math.floor(x), m = Math.round(n * (x - a)); const p = m ? n / m : 0; if (!m) return a === 1 ? 'sc in each st around' : `${a} sc in each st around`; return `*${p > 1 ? `${a} sc in each of next ${p - 1} sts, ` : ''}${a + 1} sc in next st* x${m}`.replace('1 sc in each of next 1 sts', 'sc in next st').replace(/(\d+) sc in each of next 1 sts/, '$1 sc in next st').replace(/\b1 sc in each of next (\d+) sts/, 'sc in next $1 sts'); };
export const ladders: Record<string, { x: number; label: string; text: string }[]> = {
  'A1 dc per ch-5 loop': [5, 7, 9, 12, 15, 18, 25, 35].map((n) => ({ x: n, label: `${n} dc`, text: H + dc3 + `Rnd 4: ch 1, *sc in next st, ch 5, sk 3 sts* x9, join.\nRnd 5: *${n} dc in next ch-5 sp* x9, join.\n` })),
  'A1b + a plain dc round': [7, 9, 12, 18, 35].map((n) => ({ x: n, label: `${n} dc`, text: H + dc3 + `Rnd 4: ch 1, *sc in next st, ch 5, sk 3 sts* x9, join.\nRnd 5: *${n} dc in next ch-5 sp* x9, join.\nRnd 6: ch 3 (does not count as st), dc in each st around, join.\n` })),
  'A2 mesh (dc, ch 3), last round': [1, 2, 3, 4, 6].map((n) => ({ x: n, label: `x${n}`, text: H + dc3.split('\n').slice(0, 2).join('\n') + `\nRnd 3: ch 3 (does not count as st), *${n > 1 ? `(${Array(n).fill('dc, ch 3').join(', ')}) in next st` : 'dc in next st, ch 3'}* x24, join.\n` })),
  'A3 round of sc on a flat 6-round disc': [1.1667, 1.5, 2, 3, 4].map((n) => ({ x: n, label: `x${n}`, text: H + disc(6, 6) + `Rnd 7: ch 1, ${each(n, 36)}, join.\n` })),
  'A3b the same, then 3 plain rounds': [1.1667, 1.5, 2, 3, 4].map((n) => ({ x: n, label: `x${n}`, text: H + disc(6, 6) + `Rnd 7: ch 1, ${each(n, 36)}, join.\nRnds 8-10: ch 1, sc in each st around, join.\n` })),
  'A4 sc disc, increases per round, 8 rounds': [5, 6, 7, 8, 9, 10, 12, 16].map((n) => ({ x: n, label: `${n}/rnd`, text: H + disc(n, 8) })),
};
if (process.argv[1]?.endsWith('ladders.ts')) for (const [k, L] of Object.entries(ladders)) { if (process.argv[2] && !k.includes(process.argv[2])) continue; console.log('\n' + k);
  for (const c of L) try { const { net, b } = run(load(c.text)); const m = room(net, b.positions).filter((r) => !r.ringRound); const f = (kk: 'both' | 'ring' | 'area' | 'rest') => { const w = m.filter((r) => r[kk] !== null).sort((x, y) => y[kk]! - x[kk]!)[0]; return w ? `${w[kk]!.toFixed(2)} (${net.graph.rounds[w.round].label})` : '-'; };
    console.log(`  ${c.label.padEnd(8)} ${displayed(b).padEnd(12)} both ${f('both')}  ring ${f('ring')}  area ${f('area')}  rest ${f('rest')}  | wave ${b.wave.toFixed(2)} ${b.message.slice(0, 90)}`); } catch (e: any) { console.log('  ' + c.label, e.message.slice(0, 200)); } }
