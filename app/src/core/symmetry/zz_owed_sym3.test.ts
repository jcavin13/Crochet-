import { it } from 'vitest';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { compilePattern } from '../notation';
import { analyzeSymmetry } from './index';
it('all', () => {
  const out: string[] = [];
  const dirs = ['/home/user/Crochet-/data/corpus/', '/home/user/Crochet-/spec/fixtures/'];
  const orig = console.error; let cur = '';
  console.error = (...a: unknown[]) => { if (a[0] === 'DBG') out.push(`  ${cur} ${a.slice(1).join(' ')}`); };
  for (const d of dirs) { let fs: string[] = []; try { fs = readdirSync(d).filter((f) => f.endsWith('.cro')); } catch { continue; }
    for (const f of fs) { cur = f; const r = compilePattern(readFileSync(d + f, 'utf8')); if (!r.pattern) continue;
      const rep = analyzeSymmetry(r.pattern.graph);
      out.push(`${f}\t${rep.group}\t${rep.defects.length}\t${rep.defects.map((x) => x.message).join(' | ')}`); } }
  console.error = orig;
  writeFileSync(process.env.OWED_OUT!, out.join('\n') + '\n');
});
