// Q3: the room measures on every cached state (P2_CACHE, see cache.ts): how high do they go on pieces that were made?
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { buildNetwork, paramsFor, HERE } from './lib';
import { CACHE, sources } from './cache';
import { room } from './room';
const out: any[] = [];
for (const s of sources()) { const f = `${CACHE}/${s.name}.json`; if (!existsSync(f)) continue; const d = JSON.parse(readFileSync(f, 'utf8')); if (d.error || !d.X) continue; const pat = s.load(), net = buildNetwork(pat, paramsFor(pat)); const m = room(net, d.X); out.push({ name: s.name, set: s.set, shown: d.shown, kind: d.kind, last: pat.graph.rounds.length - 1, m: m.map((r) => ({ r: r.round, n: r.n, ring: r.ring && +r.ring.toFixed(3), area: r.area && +r.area.toFixed(3), both: r.both && +r.both.toFixed(3), rest: +r.rest.toFixed(3), rr: r.ringRound, t: r.tier })) }); }
writeFileSync(CACHE + '.room.json', JSON.stringify(out));
for (const k of ['both', 'ring', 'area', 'rest'] as const) { const v = out.map((p) => { const w = p.m.filter((r: any) => !r.rr && !r.t && r.n >= 3 && r[k]).sort((a: any, b: any) => b[k] - a[k])[0]; return { p, x: w?.[k] ?? 0, r: w?.r }; }).filter((x) => /FLAT|FIRM|can/.test(x.p.shown) && x.p.set !== 'case').sort((a, b) => b.x - a.x); console.log(`\n${k}: ${v.length} pieces shown as blocking (or can't judge); highest:`); for (const x of v.slice(0, k === 'both' ? 40 : 6)) console.log(`  ${x.x.toFixed(2)} round ${x.r + 1}/${x.p.last + 1} ${x.p.set} ${x.p.name} [${x.p.shown}]`); }
