import { readFileSync, writeFileSync } from 'node:fs';
import { it } from 'vitest';
import { compilePattern } from '../notation';
import { analyzeSymmetry } from './index';
const C = '/home/user/Crochet-/data/corpus/';
const names = process.env.ZZN!.split(',');
const out: string[] = []; const log = (...a: unknown[]) => out.push(a.join(' '));
it('probe', () => {
  for (const n of names) {
    const r = compilePattern(readFileSync(n.startsWith('/') ? n : C + n + '.cro', 'utf8'));
    const rep = analyzeSymmetry(r.pattern!.graph);
    log('### ' + n, rep.group, 'order', rep.order, 'defects', rep.defects.length);
    log(rep.summary.join('\n'));
    for (const d of rep.rounds) log(JSON.stringify({ o: d.order, c: d.cumulative, n: (d as any).nearOrder, m: (d as any).mirror ?? (d as any).dihedral }));
    for (const d of rep.defects) log('DEF', JSON.stringify(d).slice(0, 300));
  }
  writeFileSync('/tmp/claude-0/-home-user-Crochet-/415fd54c-32d7-5681-9fe8-235d84244e1c/scratchpad/trade-a/int/probe.txt', out.join('\n'));
});
