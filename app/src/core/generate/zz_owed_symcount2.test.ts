import { it } from 'vitest';
import { appendFileSync, readFileSync } from 'node:fs';
import { paramSetById, paramsFile } from '../params';
import { analyzeSymmetry, declaredSymmetry } from '../symmetry';
import { generateDoily, randomSpec } from '.';
import { generateMandala, randomMandala } from './mandala';
const OUT = '/tmp/claude-0/-home-user-Crochet-/415fd54c-32d7-5681-9fe8-235d84244e1c/scratchpad/owed/sym.tsv';
const P = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
const W = paramSetById('worsted-4_5.0mm')!;
it('count', () => {
  const done = new Set(readFileSync(OUT, 'utf8').split('\n').filter(Boolean).map((l) => l.split('\t').slice(0, 2).join(' ')));
  const runs: [string, (s: number) => any][] = [
    ['doily-default', (s) => generateDoily(randomSpec(s, { version: 6, params: P }), P)],
    ['doily-12-18cm', (s) => generateDoily(randomSpec(s, { version: 6, params: P, diameterCm: [12, 18] }), P)],
    ['doily-30-40cm', (s) => generateDoily(randomSpec(s, { version: 6, params: P, diameterCm: [30, 40] }), P)],
    ['mandala-default', (s) => generateMandala(randomMandala(s, { version: 4, params: W }), W)],
    ['mandala-20cm', (s) => generateMandala(randomMandala(s, { version: 4, params: W, sizeCm: 20 }), W)],
    ['mandala-45cm', (s) => generateMandala(randomMandala(s, { version: 4, params: W, sizeCm: 45 }), W)],
  ];
  for (const [name, gen] of runs) for (let s = 1; s <= 200; s++) {
    if (done.has(`${name} ${s}`)) continue;
    const t0 = Date.now();
    try {
      const r = gen(s);
      const d = declaredSymmetry(r.pattern!.meta) ?? '-';
      const g = analyzeSymmetry(r.pattern!.graph, { intended: d === '-' ? undefined : d }).group;
      const flat = r.rounds.every((x: any) => x.class === 'flat');
      appendFileSync(OUT, `${name}\t${s}\t${d}\t${g}\t${flat ? 1 : 0}\t${(r.stats.diameterMm / 10).toFixed(1)}\t${Date.now() - t0}\n`);
    } catch (e) {
      appendFileSync(OUT, `${name}\t${s}\tERROR\tERROR\t0\t0\t${Date.now() - t0}\t${String((e as Error).message).slice(0, 80)}\n`);
    }
  }
}, 7_200_000);
