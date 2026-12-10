/**
 * npx tsx scripts/blocking-reliability.ts <out.jsonl> [--shard i/n]
 *
 * (2026-12-10, tracker A2) The blocked view's reliability rule (features/sim/explain.ts
 * verdictReliability) over every corpus piece, fixture and blocking reference — the set of
 * scripts/blocking-convergence.ts: per piece, the solver's verdict, the quantities the rule reads
 * (s, shownS, natural, naturalBound, rounds fully judged) and the displayed verdict. The rule is
 * display only: the solver's verdict is not changed, and neither is the lab. Resumable (pieces
 * already in the output are skipped).
 */
import { appendFileSync, existsSync, readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compilePattern } from '../src/core/notation/index';
import { blockFlat, buildNetwork } from '../src/core/sim/index';
import { paramsFor } from '../src/core/params/index';
import type { Pattern } from '../src/core/graph/types';
import { verdictReliability } from '../src/features/sim/explain';

const root = fileURLToPath(new URL('../../', import.meta.url));
const args = process.argv.slice(2);
const out = args[0];
const [si, sn] = (args.indexOf('--shard') >= 0 ? args[args.indexOf('--shard') + 1] : '1/1').split('/').map(Number);
const done = new Set<string>();
if (existsSync(out)) for (const l of readFileSync(out, 'utf8').split('\n')) if (l.trim()) done.add(JSON.parse(l).name);

type Src = { name: string; set: string; load: () => Pattern };
const srcs = new Map<string, Src>();
for (const f of readdirSync(root + 'data/corpus').filter((f) => f.endsWith('.cro')).sort()) {
  const name = f.replace(/\.cro$/, '');
  srcs.set(name, { name, set: 'corpus', load: () => compilePattern(readFileSync(root + 'data/corpus/' + f, 'utf8')).pattern! });
}
for (const [dir, set] of [['spec/fixtures/', 'fixture'], ['spec/fixtures/extra/', 'ref'], ['spec/fixtures/extra/blocking/', 'ref']] as const) {
  for (const f of readdirSync(root + dir).filter((f) => f.endsWith('.graph.json')).sort()) {
    const name = f.replace(/\.graph\.json$/, '');
    if (!srcs.has(name)) srcs.set(name, { name, set, load: () => JSON.parse(readFileSync(root + dir + f, 'utf8')) as Pattern });
  }
}
const WORD = { 'blocks flat': 'should block flat', 'firm pinning': 'should block flat with firm pinning', 'will not block flat': 'may not block flat', 'not judged': 'not judged' } as const;
for (const s of [...srcs.values()].filter((x, k) => !done.has(x.name) && k % sn === si - 1)) {
  const rec: Record<string, unknown> = { name: s.name, set: s.set };
  try {
    const pat = s.load();
    const b = blockFlat(buildNetwork(pat, paramsFor(pat)));
    const partly = new Set(b.notJudged.map((x) => x.round));
    const r = verdictReliability(b);
    Object.assign(rec, {
      verdict: b.verdict, s: b.s, shownS: b.shownS, natural: b.natural, naturalBound: b.naturalBound, needed: b.needed,
      fullyJudged: b.rounds.filter((x) => x.judged && !partly.has(x.round)).map((x) => x.round),
      notJudged: b.notJudged, converged: b.convergence.converged,
      shown: r ? "can't judge this piece" : WORD[b.verdict], unreliable: r?.why ?? null,
    });
  } catch (e) {
    rec.error = e instanceof Error ? e.message : String(e);
  }
  appendFileSync(out, JSON.stringify(rec) + '\n');
  console.log(s.name, rec.verdict ?? rec.error, rec.unreliable ?? '');
}
