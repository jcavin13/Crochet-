// Q3: candidate rules applied on top of the present verdict. Cached states (P2_CACHE) for presets/corpus/fixtures;
// ladders and families are solved here.   npx tsx designs.ts
// A  room       : 'both' of room.ts (smaller of length and area demand); > a1 can't judge, > a2 no
// B  length only: 'ring' of room.ts; > b1 can't judge, > b2 no
// C  no silence : a positive verdict needs the last round and the fullest judged round to be fully judged (A7), and
//                 a natural-size wave > 0.5 is a no (audit A's hints)
import { existsSync, readFileSync } from 'node:fs';
import { buildNetwork, displayed, load, paramsFor, run } from './lib';
import { CACHE, sources } from './cache'; import { cases } from './families'; import { ladders } from './ladders'; import { room, type Room } from './room';
const T = { a1: +(process.env.A1 ?? 1.7), a2: +(process.env.A2 ?? 3), b1: 2.0, b2: 3.5 };
const top = (m: Room[], k: 'both' | 'ring') => Math.max(0, ...m.map((r) => (r.ringRound || r.arms ? 0 : r[k] ?? 0)));
export function apply(d: 'A' | 'B' | 'C', shown: string, m: Room[], f: any, last: number): string {
  if (!/FLAT|FIRM/.test(shown)) return shown;
  if (d === 'C') { const nj = new Set((f.notJudged ?? []).map((x: any) => x.round)); if (f.wave > 0.5) return 'NO*'; if (nj.has(last)) return 'cj*'; return shown; }
  const x = top(m, d === 'A' ? 'both' : 'ring'), [lo, hi] = d === 'A' ? [T.a1, T.a2] : [T.b1, T.b2]; return x > hi ? 'NO*' : x > lo ? 'cj*' : shown;
}
const tally: any = {}; const changed: string[] = []; const all: number[] = [];
const doneNames = new Set<string>();
for (const s of sources()) { const f = `${CACHE}/${s.name}.json`; if (!existsSync(f)) continue; const d = JSON.parse(readFileSync(f, 'utf8')); if (d.error || !d.X) continue; doneNames.add(s.name);
  const pat = s.load(), net = buildNetwork(pat, paramsFor(pat)), m = room(net, d.X), last = Math.max(...d.rounds.map((r: any) => r.round)); tally[s.set] ??= { n: 0, pos: 0, A: 0, B: 0, C: 0 }; const t = tally[s.set]; t.n++; if (/FLAT|FIRM/.test(d.shown)) { t.pos++; all.push(top(m, 'both')); }
  const r = (['A', 'B', 'C'] as const).map((k) => apply(k, d.shown, m, d, last)); r.forEach((v, k) => { if (v !== d.shown) t['ABC'[k]]++; });
  if (r[0] !== d.shown || r[1] !== d.shown) changed.push(`  ${s.set} ${s.name}: ${d.shown} -> A ${r[0]} (${top(m, 'both').toFixed(2)}), B ${r[1]} (${top(m, 'ring').toFixed(2)}), C ${r[2]}`); }
console.log(`${doneNames.size} cached pieces; verdicts changed by set (n, shown as blocking now, changed by A/B/C):`); for (const [k, v] of Object.entries(tally)) console.log(' ', k, JSON.stringify(v));
all.sort((a, b) => b - a); console.log('A: highest values among pieces shown as blocking:', all.slice(0, 15).map((x) => x.toFixed(2)).join(' ')); console.log('changed by A or B:'); changed.forEach((c) => console.log(c));
const line = (name: string, text: string) => { try { const { net, b } = run(load(text)); const m = room(net, b.positions), s = displayed(b), last = Math.max(...b.rounds.map((r) => r.round)); console.log(`  ${name.padEnd(44)} ${s.padEnd(24)} A ${apply('A', s, m, b, last).padEnd(20)} B ${apply('B', s, m, b, last).padEnd(20)} C ${apply('C', s, m, b, last).padEnd(20)} (${top(m, 'both').toFixed(2)}, ${top(m, 'ring').toFixed(2)})`); } catch (e: any) { console.log('  ' + name, e.message.slice(0, 60)); } };
for (const [k, L] of Object.entries(ladders)) { console.log('\n' + k); for (const c of L) line(c.label, c.text); }
console.log('\nfamilies'); for (const c of cases) line(`${c.fam}: ${c.v}`, c.text);
