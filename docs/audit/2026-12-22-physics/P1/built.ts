// E1/E2 as built (createSim start: 'form'): every piece that uses the option, before and after, with the app's own
// tolerances: energy, class, A, W, time, and whether an earlier round of the slider changed.
//   built.ts <part> <of> [maxNodes] [name filter]
import { file, compile, paramsFor, buildNetwork, createSim, networkMetric, residual, simConfig, root, f } from './lib';
import { startFor, formOf } from '../../../../app/src/core/sim/index';
import { analyzeFlatness } from '../../../../app/src/core/flatness/index';
import { pieceKind, flatIntended } from '../../../../app/src/features/sim/explain';
import { revolve, presetProfile, PRESETS } from '../../../../app/src/core/amigurumi/index';
import { counts } from './lib';
import { appendFileSync, readdirSync, statSync } from 'node:fs';
const [part, of, maxN = '700', only = ''] = process.argv.slice(2);
const walk = (d: string): string[] => readdirSync(root + d).flatMap((x) => statSync(root + d + x).isDirectory() ? walk(d + x + '/') : x.endsWith('.cro') ? [d + x] : []);
const P = paramsFor(compile('Rnd 1: mr, 6 sc in ring. (6)\n'));
const all: [string, () => any][] = [...[...walk('data/corpus/').filter((p) => !p.includes('/sources/')), ...walk('spec/fixtures/'), ...walk('data/presets/')].map((p) => [p, () => file(p)] as [string, () => any]),
  ...PRESETS.flatMap((p) => ['sc', 'dc'].map((st) => [`revolve/${p.id}-${st}`, () => compile(revolve({ profile: presetProfile(p.id), params: P, stitch: st as any }).text)] as [string, () => any])),
  ...([['cup-5', Array.from({ length: 10 }, (_, r) => 5 * (r + 1))], ['basket-42', [6, 12, 18, 24, 30, 36, 42, ...Array(14).fill(42)]], ['hat-brim', [6, 12, 18, 24, 30, 36, ...Array(10).fill(36), 48, 60, 72]], ['skirted-cone', [4, 6, 8, 10, 12, 14, 16, 18, 24, 36, 54]], ['ruffle-8', Array.from({ length: 7 }, (_, r) => 8 * (r + 1))], ['disc-6', Array.from({ length: 8 }, (_, r) => 6 * (r + 1))]] as [string, number[]][]).map(([n, c]) => [`counts/${n}`, () => compile(counts(c))] as [string, () => any])];
let seen = 0, big = 0; const t00 = Date.now();
all.forEach(([p, mk], k) => { if (k % +of !== +part || (only && !p.includes(only))) return; if (Date.now() - t00 > 500000) { console.log('out of time at', p); return; } try {
  const pat = mk(), par = paramsFor(pat), net = buildNetwork(pat, par); seen++; const s = startFor(net, simConfig); const F = formOf(net, simConfig); const rise = F ? (Math.max(...F.Z) - Math.min(...F.Z)) / Math.max(...F.R) : null; if (!s) { if (rise && rise > 0.15) console.log(`   (not used: ${p} rise ${f(rise)})`); return; } if (net.nNodes > +maxN) { big++; console.log(`   (too big here: ${p} ${net.nNodes})`); return; }
  const go = (start: any) => { const h = createSim(pat, par, { network: net, start }); const t0 = Date.now(); while (!h.step(100).done); const X = Float64Array.from(h.positions); return { h, X, ms: Date.now() - t0, m: networkMetric(net, X), E: residual(net, X).E }; };
  const a = go('grown'), b = go('form'); let ch = 0, up = 0; for (let r = 0; r < net.graph.rounds.length - 1; r++) { a.h.setUptoRound(r); b.h.setUptoRound(r); while (!a.h.step(100).done); while (!b.h.step(100).done); const ea = residual(net, Float64Array.from(a.h.positions)).E, eb = residual(net, Float64Array.from(b.h.positions)).E; if (a.h.metric()!.class !== b.h.metric()!.class) ch++; if (eb > ea + 1e-6 * net.nNodes) up++; }
  const fl = analyzeFlatness(pat.graph, par, { rule: 'v0.4.4' }); let d = 0; for (let i = 0; i < a.X.length; i++) d = Math.max(d, Math.abs(a.X[i] - b.X[i])); const conv = (b.h.setUptoRound(1e9), b.h.converged());
  const row = { p, n: net.nNodes, kind: s.kind, rise: rise && +f(rise), lace: pieceKind(pat.graph, fl, par.id).lace, opens: flatIntended(pat.graph, fl, par.id) ? 'blocked' : 'free', E0: +f(a.E, 4), E1: +f(b.E, 4), c0: a.m.class, c1: b.m.class, A0: +f(a.m.A), A1: +f(b.m.A), W0: +f(a.m.W), W1: +f(b.m.W), ms0: a.ms, ms1: b.ms, changed: d > 1e-3, roundClassChanges: ch, roundsHigher: up, conv };
  appendFileSync(root + 'docs/audit/2026-12-22-physics/P1/built.jsonl', JSON.stringify(row) + '\n'); console.log(`${p} ${row.n} ${row.kind} rise ${row.rise} ${row.opens} E ${row.E0} -> ${row.E1} ${row.c0} -> ${row.c1} A ${row.A0} ${row.A1} W ${row.W0} ${row.W1} ms ${a.ms} ${b.ms} rounds changed class ${ch} higher ${up}${row.changed ? '' : ' SAME'}`);
} catch (e) { console.log(p, 'ERROR', String(e).slice(0, 140)); } }); console.log(seen, 'looked at,', big, 'too big');
