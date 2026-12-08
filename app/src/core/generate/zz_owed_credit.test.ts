import { it } from 'vitest';
import { appendFileSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { paramSetById, paramsFile } from '../params';
import { MOTIFS, PRESETS, generateDoily, randomSpec } from '.';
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
it('credit hashes', () => {
  writeFileSync(OUT, '');
  const rec = (group: string, id: string | number, f: () => { text: string }) => {
    try {
      const t = f().text;
      appendFileSync(OUT, `${group}\t${id}\t${h(t)}\t${h(strip(t))}\t${/crowned points after/.test(t) ? 1 : 0}\n`);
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
  // crownpoint designs (no sampler or preset uses the layer): the old credit swapped in, the text compared
  const OLD = { book: 'Crochet and Drawn-Work (Corticelli), 1915', year: 1915, piece: 'Centrepiece with Coronation Cord, Fig. 72', slug: '', rounds: 'Rnds 13–18' };
  const dc = { motif: 'solid' as const, params: { st: 'dc' } };
  const hub = { motif: 'hub' as const, params: { form: 'disc' } };
  const specs: [string, any, any][] = [
    ['engine5 test design', { symmetry: 8, engine: 5, rounds: [{ motif: 'solid', params: { st: 'sc' } }, { motif: 'solid', params: { st: 'dc' } }, dc, dc, { motif: 'crownpoint', params: { rounds: 4 } }] }, T],
    ['crownpoint 6-fold mirror e6', { symmetry: 6, mirror: true, engine: 6, rounds: [hub, dc, dc, dc, { motif: 'crownpoint', params: { rounds: 3 } }, { motif: 'filler', params: { st: 'sc' } }] }, T],
    ['crownpoint 8-fold e4', { symmetry: 8, mirror: true, engine: 4, rounds: [hub, dc, dc, dc, dc, { motif: 'crownpoint' }] }, T],
    ['crownpoint mandala 10-fold', { symmetry: 10, mode: 'mandala', engine: 5, rounds: [hub, dc, dc, dc, { motif: 'crownpoint', params: { rounds: 4 } }, { motif: 'filler' }] }, W],
  ];
  const NEW = MOTIFS.crownpoint.credit;
  for (const [name, spec, ps] of specs) {
    let a = '', b = '';
    try {
      a = generateDoily(spec, ps).text;
      (MOTIFS.crownpoint as any).credit = OLD;
      b = generateDoily(spec, ps).text;
    } catch (e) { appendFileSync(OUT, `swap\t${name}\tERROR\t${String(e).slice(0, 80)}\n`); continue; } finally { (MOTIFS.crownpoint as any).credit = NEW; }
    const la = a.split('\n'), lb = b.split('\n');
    const diff = la.map((l, i) => (l === lb[i] ? null : i)).filter((x) => x !== null);
    appendFileSync(OUT, `swap\t${name}\tstripped-equal=${strip(a) === strip(b)}\tlines=${la.length}/${lb.length}\tdiffering=${diff.map((i) => la[i!].slice(0, 6)).join(',')}\tusesCrown=${/crowned points after/.test(a)}\n`);
    if (name === 'engine5 test design') appendFileSync(OUT, `swapnotes\tNEW\t${la[diff[0]!]}\nswapnotes\tOLD\t${lb[diff[0]!]}\n`);
  }
}, 7_200_000);
