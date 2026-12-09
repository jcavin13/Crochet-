import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { createHash } from 'node:crypto';
import { generateDoily } from '../generate';
import { paramSetById } from '../params';
import { mineCorpus, type CorpusFile } from './corpus';
import { compareReconstruction, reconstruct } from './reconstruct';
const ps = paramSetById('thread-10_1.5mm')!;
it('all recon', () => {
  const root = '/home/user/Crochet-/';
  const files: CorpusFile[] = [];
  for (const d of ['data/corpus/', 'data/corpus/projects/']) { let fs: string[] = []; try { fs = readdirSync(root + d); } catch { continue; } for (const f of fs.sort()) if (f.endsWith('.cro')) files.push({ path: d + f, text: readFileSync(root + d + f, 'utf8') }); }
  const m = mineCorpus(files);
  const out: string[] = [];
  for (const p of m.patterns.filter((x) => x.vintage && !x.project)) {
    const rec = reconstruct(p)!;
    const r = generateDoily(rec.spec, ps);
    const cmp = compareReconstruction(rec, p.pieces[0], ps, r);
    out.push(`${p.slug}\t${cmp.exact}/${cmp.technique}/${cmp.total}\t${createHash('sha256').update(r.text ?? '').digest('hex').slice(0, 16)}\t${rec.layers.map((l) => l.spec.motif).join(',')}`);
  }
  writeFileSync(process.env.OWED_OUT!, out.join('\n') + '\n');
}, 600_000);
