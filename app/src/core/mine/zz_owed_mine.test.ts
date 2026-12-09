import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { generateDoily } from '../generate';
import { paramSetById } from '../params';
import { mineCorpus, type CorpusFile } from './corpus';
import { compareReconstruction, reconstruct } from './reconstruct';
const ps = paramSetById('thread-10_1.5mm')!;
it('probe', () => {
  const root = '/home/user/Crochet-/';
  const files: CorpusFile[] = readdirSync(root + 'data/corpus/').filter((f) => f.endsWith('.cro')).sort().map((f) => ({ path: 'data/corpus/' + f, text: readFileSync(root + 'data/corpus/' + f, 'utf8') }));
  const m = mineCorpus(files);
  const out: string[] = [];
  for (const slug of (process.env.SLUGS ?? '').split(',')) {
    const p = m.patterns.find((x) => x.slug === slug)!;
    for (const r of p.pieces[0].rounds) out.push(`${r.label}\t${r.key}\t${r.repeats}\t${JSON.stringify(r.numbers)}\t${r.words}`);
    const rec = reconstruct(p)!;
    out.push(JSON.stringify(rec.layers.map((l) => [l.from, l.to, l.how, l.spec])));
    const r = generateDoily(rec.spec, ps);
    out.push('diag ' + JSON.stringify(r.diagnostics) + ' warn ' + JSON.stringify(r.warnings));
    const cmp = compareReconstruction(rec, p.pieces[0], ps, r);
    out.push(`exact ${cmp.exact} technique ${cmp.technique} total ${cmp.total}`);
    for (const x of cmp.rounds) out.push(`  ${x.label}\t${x.match}\t${x.made}`);
    out.push(r.text ?? '');
  }
  writeFileSync(process.env.OWED_OUT!, out.join('\n') + '\n');
});
