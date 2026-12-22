// Q2/Q3: every single piece of the corpus and the extra fixtures up to a size limit, as the Free and
// "On a table" views solve them: class, residual at the stop, converged flag, worst strain, table height,
// and whether the same piece in thread gauge (an exact 0.369 scaling of every length) gives the same shape.
// Fast tolerances (the app's own for pieces over 600 stitches), to keep the run short.
//   survey.ts <part> <of> [maxNodes]
import { file, list, paramsFor, buildNetwork, createSim, networkMetric, residual, f, simConfig, root } from './lib';
import paramsJson from '../../../../spec/stitch_params.json';
import { appendFileSync, readdirSync, statSync } from 'node:fs';
const [part, of, maxN = '700'] = process.argv.slice(2);
const walk = (d: string): string[] => readdirSync(root + d).flatMap((x) => statSync(root + d + x).isDirectory() ? walk(d + x + '/') : x.endsWith('.cro') ? [d + x] : []);
void list;
const all = [...walk('data/corpus/').filter((p) => !p.includes('/projects/') && !p.includes('/sources/')), ...walk('spec/fixtures/')];
const thread = (paramsJson as any).sets.find((s: any) => s.id.startsWith('thread'));
const t00 = Date.now();
all.forEach((p, k) => {
  if (k % +of !== +part || Date.now() - t00 > 540000) return;
  try {
    const pat = file(p); const par = paramsFor(pat); const net = buildNetwork(pat, par);
    if (net.nNodes > +maxN || net.graph.pieces?.length) return;
    const go = (opts: any, pr = par, nw = net) => { const h = createSim(pat, pr, { network: nw, ...opts }); const t0 = Date.now(); let g = 0; while (!h.step(200).done && g++ < 1000); return { h, X: Float64Array.from(h.positions), ms: Date.now() - t0, conv: h.converged(), m: h.metric()! }; };
    const a = go({ accuracy: 'fast' }), ra = residual(net, a.X);
    const st = a.h.strain(); let sc = 0, sw = 0; for (let s = 0; s < net.m; s++) { const e = net.slack[s] && st[s] < 0 ? 0 : Math.abs(st[s]); if (net.kind[s] === 0) sc = Math.max(sc, e); if (net.kind[s] === 1) sw = Math.max(sw, e); }
    const t = go({ table: true }); let zmax = 0, zmin = 1e9, nan = 0; for (let i = 0; i < net.nNodes; i++) { const z = t.X[3 * i + 2]; if (Number.isNaN(z)) nan++; else { zmax = Math.max(zmax, z); zmin = Math.min(zmin, z); } }
    const wb = net.width.reduce((x, y) => x + y, 0) / net.width.length;
    const nt = buildNetwork(pat, thread); const base = buildNetwork(pat, (paramsJson as any).sets[0]);
    const small = net.nNodes <= 250, b0 = small ? go({ accuracy: 'fast' }, (paramsJson as any).sets[0], base) : null, b = small ? go({ accuracy: 'fast' }, thread, nt) : null;
    const row = { p: p.replace('data/corpus/', '').replace('spec/fixtures/', 'fx/').replace('.cro', ''), n: net.nNodes, kind: net.graph.rounds.some((r) => r.kind === 'row') ? 'rows' : net.stadium ? 'oval' : net.outline ? 'outline' : 'round', cls: a.m.class, A: +f(a.m.A), W: +f(a.m.W), conv: a.conv, g: ra.gmax, E: +f(ra.E, 4), courseStrain: +f(sc), waleStrain: +f(sw), ms: a.ms,
      tcls: t.m.class, tz: +f(zmax, 1), tzmin: +f(zmin, 3), tzw: +f(zmax / wb, 1), tconv: t.conv, tms: t.ms, nan, scale: b0 && b ? [b0.m.class, b.m.class, +f(b0.m.A), +f(b.m.A), +f(b0.m.W), +f(b.m.W)] : null };
    void simConfig;
    appendFileSync(root + 'docs/audit/2026-12-22-physics/P1/survey.jsonl', JSON.stringify(row) + '\n'); console.log(row.p, row.kind, row.n, row.cls, a.ms, t.ms);
  } catch (e) { console.log(p, 'ERROR', String(e).slice(0, 200)); }
});
