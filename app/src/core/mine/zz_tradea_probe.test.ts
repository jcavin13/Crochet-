import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { generateDoily } from '../generate';
import { paramSetById } from '../params';
import { mineCorpus, type CorpusFile } from './corpus';
import { compareReconstruction, reconstruct } from './reconstruct';
const ps = paramSetById('thread-10_1.5mm')!;
it('probe', () => {
  const D = '/home/user/Crochet-/data/corpus/';
  const only = (process.env.ZZF ?? '');
  const files: CorpusFile[] = readdirSync(D).filter((f) => f.endsWith('.cro')).sort().map((f) => ({ path: 'data/corpus/' + f, text: f === only && process.env.ZZT ? readFileSync(process.env.ZZT, 'utf8') : readFileSync(D + f, 'utf8') }));
  const m = mineCorpus(files);
  const out: string[] = [];
  for (const p of m.patterns.filter((x) => x.slug === only.replace('.cro', ''))) {
    const rec = reconstruct(p)!;
    const r = generateDoily(rec.spec, ps);
    const cmp = compareReconstruction(rec, p.pieces[0], ps, r);
    out.push(JSON.stringify({ total: cmp.total, exact: cmp.exact, technique: cmp.technique }));
    out.push(JSON.stringify(p.pieces[0].rounds.map((x: any) => [x.label, x.key, x.repeats ?? x.order])));
    out.push(JSON.stringify(rec.layers.map((l: any) => [l.from, l.to, l.spec.motif])));
    out.push(...rec.notes);
    for (const x of cmp.rounds) out.push(JSON.stringify(x).slice(0, 400));
  }
  writeFileSync('/tmp/claude-0/-home-user-Crochet-/415fd54c-32d7-5681-9fe8-235d84244e1c/scratchpad/trade-a/int/mine.txt', out.join('\n'));
});
