import { it } from 'vitest';
import { appendFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { paramSetById, paramsFile } from '../params';
import { generateDoily, randomSpec } from '.';
import { generateMandala, randomMandala } from './mandala';
const OUT = process.env.OWED_OUT!;
const FROM = Number(process.env.OWED_FROM ?? 1), TO = Number(process.env.OWED_TO ?? 200);
const ONLY = process.env.OWED_ONLY;
const P = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
const W = paramSetById('worsted-4_5.0mm')!;
it('hash', () => {
  writeFileSync(OUT, '');
  const runs: [string, (s: number) => any][] = [
    ['doily-default', (s) => generateDoily(randomSpec(s, { version: 6, params: P }), P)],
    ['doily-12-18cm', (s) => generateDoily(randomSpec(s, { version: 6, params: P, diameterCm: [12, 18] }), P)],
    ['doily-30-40cm', (s) => generateDoily(randomSpec(s, { version: 6, params: P, diameterCm: [30, 40] }), P)],
    ['mandala-default', (s) => generateMandala(randomMandala(s, { version: 4, params: W }), W)],
    ['mandala-20cm', (s) => generateMandala(randomMandala(s, { version: 4, params: W, sizeCm: 20 }), W)],
    ['mandala-45cm', (s) => generateMandala(randomMandala(s, { version: 4, params: W, sizeCm: 45 }), W)],
  ];
  for (const [name, gen] of runs) {
    if (ONLY && !ONLY.split(',').includes(name)) continue;
    for (let s = FROM; s <= TO; s++) {
      const t0 = Date.now();
      try {
        const r = gen(s);
        const h = createHash('sha256').update(r.text).digest('hex').slice(0, 16);
        appendFileSync(OUT, `${name}\t${s}\t${h}\t${r.diagnostics.length}\t${r.rounds.every((x: any) => x.class === 'flat') ? 1 : 0}\t${Date.now() - t0}\n`);
      } catch (e) {
        appendFileSync(OUT, `${name}\t${s}\tERROR\t-\t0\t${Date.now() - t0}\t${String((e as Error)?.stack ?? e).split('\n').slice(0, 3).join(' | ').slice(0, 300)}\n`);
      }
    }
  }
}, 7_200_000);
