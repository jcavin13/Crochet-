// Blocks every preset, corpus piece, corpus project, fixture and blocking reference once and keeps the state
// (positions, verdict) in P2_CACHE, so that candidate rules can be measured without solving again.
//   P2_CACHE=<dir> npx tsx .../cache.ts <shard>/<n>
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from 'node:fs';
import { ROOT, load, run, displayed } from './lib';
export const CACHE = process.env.P2_CACHE!;
export function sources(): { name: string; set: string; load: () => any }[] {
  const out: any[] = []; const seen = new Set<string>();
  const add = (name: string, set: string, f: string) => { if (seen.has(name)) return; seen.add(name); out.push({ name, set, load: () => f.endsWith('.cro') ? load(readFileSync(f, 'utf8')) : JSON.parse(readFileSync(f, 'utf8')) }); };
  const dir = (d: string, set: string, pre: string, ext: string) => { for (const f of readdirSync(ROOT + d).sort()) if (f.endsWith(ext)) add(pre + f.slice(0, -ext.length), set, ROOT + d + f); };
  for (const g of readdirSync(ROOT + 'data/presets')) if (!g.includes('.')) dir(`data/presets/${g}/`, 'preset', `${g}~`, '.cro');
  dir('data/corpus/', 'corpus', '', '.cro'); dir('data/corpus/projects/', 'project', 'project~', '.cro');
  dir('spec/fixtures/', 'fixture', '', '.graph.json'); dir('spec/fixtures/extra/', 'fixture', '', '.graph.json');
  dir('spec/fixtures/extra/blocking/', 'fixture', '', '.graph.json'); dir('spec/fixtures/extra/projects/', 'project', '', '.cro');
  return out;
}
if (process.argv[1]?.endsWith('cache.ts')) {
  const [k, n] = process.argv[2].split('/').map(Number); mkdirSync(CACHE, { recursive: true });
  for (const [q, s] of sources().entries()) {
    if (q % n !== k - 1) continue; const f = `${CACHE}/${s.name}.json`; if (existsSync(f)) continue;
    const t = Date.now(); let rec: any = { name: s.name, set: s.set };
    try {
      const pat = s.load(); if (pat.graph.nodes.length > 9000) throw new Error('skipped: ' + pat.graph.nodes.length + ' stitches');
      const { net, b, usable } = run(pat);
      rec = { ...rec, nodes: net.nNodes, usable, shown: displayed(b), kind: b.embedding.kind, verdict: b.verdict, reason: b.reason, message: b.message, needed: b.needed, s: b.s, shownS: b.shownS, natural: b.natural, naturalBound: b.naturalBound, wave: b.wave, waveRound: b.waveRound, notJudged: b.notJudged, disagrees: b.disagrees, rounds: b.rounds, converged: b.converged, repeats: b.repeats, pins: b.pins, cross: [...b.crossings], X: Array.from(b.positions, (x) => Number.isNaN(x) ? null : +x.toFixed(4)) };
    } catch (e: any) { rec.error = e.message; }
    writeFileSync(f, JSON.stringify(rec)); console.log(q, s.name, rec.shown ?? rec.error, `${((Date.now() - t) / 1000).toFixed(1)}s`);
  }
}
