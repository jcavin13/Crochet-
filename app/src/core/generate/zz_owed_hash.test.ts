import { it } from 'vitest';
import { appendFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { paramSetById, paramsFile } from '../params';
import { PRESETS, generateDoily, randomSpec } from '.';
import { MANDALA_PRESETS, generateMandala, randomMandala } from './mandala';
import { DOILY_RECIPES, MANDALA_RECIPES } from './mandala/recipes';
import { DOILY_RECIPES_4, MANDALA_RECIPES_4, OFFERED_DOILY_RECIPES, OFFERED_MANDALA_RECIPES } from './mandala/recipes4';
import { ROUND_RECIPES } from './mandala/recipes5';
import { CATALOGUE3_PRESETS } from './vintage/catalogue3-presets';
const OUT = process.env.OWED_OUT!;
const P = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
const W = paramSetById('worsted-4_5.0mm') ?? P;
const T = paramSetById('thread-10_1.5mm') ?? P;
const h = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const strip = (s: string) => s.replace(/^notes:.*\n/gm, '');
it('audit2 hashes', () => {
  writeFileSync(OUT, '');
  const rec = (group: string, id: string | number, f: () => { text: string }) => {
    try {
      const t = f().text;
      appendFileSync(OUT, `${group}\t${id}\t${h(t)}\t${h(strip(t))}\t${(t.match(/\([^()]*\b[fb]p[a-z]+[^()]*\) in /g) ?? []).length}\n`);
    } catch (e) { appendFileSync(OUT, `${group}\t${id}\tERROR\tERROR\t0\t${String((e as Error).message).slice(0, 80)}\n`); }
  };
  for (const p of PRESETS) rec('doily preset', p.id, () => generateDoily(p.spec, P));
  for (const p of MANDALA_PRESETS) rec('mandala preset', p.id, () => generateMandala(p.spec, paramSetById(p.paramsId) ?? P));
  for (const p of [...MANDALA_RECIPES, ...MANDALA_RECIPES_4, ...OFFERED_MANDALA_RECIPES]) rec('mandala recipe', p.id + '@' + p.spec.engine, () => generateMandala(p.spec, paramSetById(p.paramsId) ?? W));
  for (const p of [...DOILY_RECIPES, ...DOILY_RECIPES_4, ...OFFERED_DOILY_RECIPES]) rec('doily recipe', p.id + '@' + p.spec.engine, () => generateDoily(p.spec, T));
  for (const p of ROUND_RECIPES) rec('vintage-round recipe', p.id, () => generateDoily(p.spec, T));
  for (const p of CATALOGUE3_PRESETS) rec('catalogue3 preset', p.id, () => generateDoily(p.spec, T));
  for (const v of [1, 2, 3, 4, 5, 6] as const) for (let s = 0; s < 50; s++) rec(`doily random v${v}`, s, () => generateDoily(randomSpec(s, { version: v, params: P }), P));
  const ui = { symmetry: PRESETS[0].spec.symmetry, rounds: [7, 10] as [number, number], lacy: 0.6, heights: ['sc', 'hdc', 'dc', 'tr'] as never, target: { shape: 'flat' as const }, terms: 'US' as const, params: T, version: 5 as const };
  for (let s = 0; s < 50; s++) { rec('doily v5 ui', s, () => generateDoily(randomSpec(s, ui), T)); rec('doily v5 ui rot', s, () => generateDoily(randomSpec(s, { ...ui, mirror: false }), T)); }
  for (const v of [1, 2, 3, 4] as const) for (let s = 0; s < 50; s++) rec(`mandala random v${v}`, s, () => generateMandala(randomMandala(s, { params: W, version: v }), W));
  const first = MANDALA_PRESETS.find((p) => p.id === 'ripple-rings') ?? MANDALA_PRESETS[0];
  const FP = paramSetById(first.paramsId) ?? W;
  const mui = { symmetry: first.spec.symmetry, sizeCm: first.sizeCm || 30, params: FP, target: { shape: 'flat' as const }, terms: 'US' as const, colorPlan: first.spec.colorPlan, version: 3 as const };
  for (let s = 0; s < 50; s++) rec('mandala v3 ui', s, () => generateMandala(randomMandala(s, mui), FP));
  for (let s = 1; s <= 200; s++) {
    rec('doily-default', s, () => generateDoily(randomSpec(s, { version: 6, params: P }), P));
    rec('doily-12-18cm', s, () => generateDoily(randomSpec(s, { version: 6, params: P, diameterCm: [12, 18] }), P));
    rec('doily-30-40cm', s, () => generateDoily(randomSpec(s, { version: 6, params: P, diameterCm: [30, 40] }), P));
    rec('mandala-default', s, () => generateMandala(randomMandala(s, { version: 4, params: W }), W));
    rec('mandala-20cm', s, () => generateMandala(randomMandala(s, { version: 4, params: W, sizeCm: 20 }), W));
    rec('mandala-45cm', s, () => generateMandala(randomMandala(s, { version: 4, params: W, sizeCm: 45 }), W));
  }
}, 7_200_000);
