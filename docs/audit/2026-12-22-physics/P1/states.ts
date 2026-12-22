// What the app shows for every preset, corpus piece, fixture and project, for comparing two versions of the engine:
// run this in a checkout of each and compare the outputs with states_diff.py.
//   states.ts net <out>                       hash of every piece's network
//   states.ts solve <out> <posdir> <part>/<of> [names file]   Free (the view's start), simulate(), table, Blocked; positions kept in posdir
import { file, paramsFor, buildNetwork, createSim, root } from './lib';
import { referenceUsable } from '../../../../app/src/core/sim/index';
import { appendFileSync, readFileSync, readdirSync, statSync, writeFileSync, existsSync, mkdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
const [mode, out, posdir, part = '0/1', names] = process.argv.slice(2);
const walk = (d: string): string[] => readdirSync(root + d).sort().flatMap((x) => statSync(root + d + x).isDirectory() ? walk(d + x + '/') : x.endsWith('.cro') ? [d + x] : []);
let all = [...walk('data/corpus/').filter((p) => !p.includes('/sources/')), ...walk('data/presets/'), ...walk('spec/fixtures/')];
if (names) { const only = new Set(readFileSync(names, 'utf8').split('\n')); all = all.filter((p) => only.has(p)); }
const sha = (...as: ArrayBufferView[]) => { const h = createHash('sha256'); for (const a of as) h.update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)); return h.digest('hex').slice(0, 12); };
if (mode === 'net') { const o: Record<string, string> = {}; for (const p of all) { try { const pat = file(p), n = buildNetwork(pat, paramsFor(pat)); o[p] = `${n.nNodes} ${sha(n.I, n.J, n.L, n.k, n.kind)}`; } catch (e) { o[p] = 'ERR ' + String(e).slice(0, 80); } } writeFileSync(out, JSON.stringify(o, null, 0)); console.log(Object.keys(o).length); }
else { mkdirSync(posdir, { recursive: true }); const [k, of] = part.split('/').map(Number); const done = new Set(existsSync(out) ? readFileSync(out, 'utf8').split('\n').filter(Boolean).map((l) => JSON.parse(l).p) : []); const t00 = Date.now();
  all.forEach((p, q) => { if (q % of !== k || done.has(p) || Date.now() - t00 > (+(process.env.MS ?? 540000))) return; let pat; try { pat = file(p); } catch { return; } const par = paramsFor(pat), net = buildNetwork(pat, par); if (net.nNodes > +(process.env.MAX ?? 1e9)) return; const row: any = { p, n: net.nNodes }; const t0 = Date.now();
    const run = (o: any) => { const s = createSim(pat, par, { network: net, ...o }); while (!s.step(500).done); return s; };
    const words = (s: any) => { const m = s.metric(); const g = s.regions(), pr = s.project(); return { class: m?.class, A: m && +m.A.toFixed(3), W: m && +m.W.toFixed(3), regions: g ? g.overall : undefined, project: pr ? { overall: pr.overall, pieces: pr.pieces.map((x: any) => x.metric.class).join(), joins: pr.joins.map((x: any) => x.verdict).join() } : undefined }; };
    const keep = (s: any, w: string) => writeFileSync(`${posdir}/${p.replace(/\//g, '__')}.${w}.bin`, Buffer.from(Float32Array.from(s.positions).buffer));
    for (const [w, o] of [['free', { start: 'form' }], ['grown', {}], ['table', { table: true }], ['blocked', { blocked: true }]] as const) { if ((w === 'grown' && net.nNodes > 2500) || (process.env.SKIP ?? '').split(',').includes(w)) continue; try { const s = run(o); keep(s, w); if (w === 'blocked') { const b = s.block()!; row.blocked = { verdict: b.flat?.verdict ?? b.verdict, message: (b.flat as any)?.message ?? b.message, needed: b.flat ? +(b.flat as any).needed?.toFixed(4) : undefined }; } else row[w] = words(s); } catch (e) { row[w] = { err: String(e).slice(0, 100) }; } }
    row.ms = Date.now() - t0; appendFileSync(out, JSON.stringify(row) + '\n'); console.log(q, p, row.ms); }); void referenceUsable; console.log('left', all.filter((p, q) => q % of === k).length); }
