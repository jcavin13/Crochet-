/**
 * Designers round 3 (docs/issues.md G6, G7, G9, G10): the engine-4 recipes offered under new ids,
 * doily "surprise me" version 6 and mandala version 4 (judged by the real flatness check, declaring the
 * symmetry the stitches have: engine 6), the oval start, and round catalogue #4, #5, #6, #9 as layers.
 */
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../notation';
import { compile, stripSrc } from '../graph';
import { detectStadium } from '../flatness/corners';
import { paramSetById, paramsFile } from '../params';
import { analyzeSymmetry, declaredSymmetry } from '../symmetry';
import { CATALOGUE3_LAYERS, MOTIFS, generateDoily, randomSpec, type DoilySpec, type GenerateResult, type MotifId, type RoundSpec } from '.';
import { generateMandala, randomMandala } from './mandala';
import { DOILY_RECIPES, MANDALA_RECIPES } from './mandala/recipes';
import { DOILY_RECIPES_4, MANDALA_RECIPES_4, OFFERED_DOILY_RECIPES, OFFERED_MANDALA_RECIPES, OFFERED_RECIPE_IDS, offeredId } from './mandala/recipes4';
import { OVAL_PRESETS, generateOval } from './oval';

const T = paramSetById('thread-10_1.5mm')!;
const W = paramSetById('worsted-4_5.0mm')!;
const P = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];

/** Zero diagnostics and the text survives parse → print → parse → compile (US and UK) to the same graph. */
function valid(r: GenerateResult, where: string) {
  expect(r.diagnostics, `${where}\n${r.text}`).toEqual([]);
  const res = compilePattern(r.text);
  expect(res.diagnostics.filter((d) => d.severity !== 'info').map((d) => `${d.code} ${d.message}`), `${where}\n${r.text}`).toEqual([]);
  const base = stripSrc(res.pattern!).graph;
  const ast = parse(r.text).ast;
  for (const terms of ['US', 'UK'] as const) {
    const again = parse(print(ast, { terms }));
    expect(again.diagnostics.filter((d) => d.severity === 'error'), `${where} ${terms}`).toEqual([]);
    expect(stripSrc(compile(again.ast).pattern!).graph, `${where} ${terms}`).toEqual(base);
  }
}
const unflat = (r: GenerateResult) => r.rounds.filter((x) => x.class !== 'flat').map((x) => `${x.number} ${x.motif} ${x.class}: ${x.message}`);
const groups = (r: GenerateResult) => {
  const declared = declaredSymmetry(r.pattern!.meta);
  return { declared, got: analyzeSymmetry(r.pattern!.graph, { intended: declared }).group };
};
const R = (motif: MotifId, params?: RoundSpec['params'], extra: Partial<RoundSpec> = {}): RoundSpec => ({ motif, ...(params ? { params } : {}), ...extra });

describe('the engine-4 recipes offered under new ids (G10)', () => {
  it('new ids and labels; the live recipe presets keep theirs', () => {
    const live = new Set([...MANDALA_RECIPES, ...DOILY_RECIPES].map((p) => p.id));
    const offered = [...OFFERED_MANDALA_RECIPES, ...OFFERED_DOILY_RECIPES];
    expect(offered.length).toBe(OFFERED_RECIPE_IDS.length);
    expect(offered.length).toBeGreaterThan(0);
    for (const p of offered) {
      expect(live.has(p.id), p.id).toBe(false);
      expect(p.id).toBe(offeredId(p.id.replace(/-checked$/, '')));
      expect(p.spec.engine).toBe(4);
      expect(p.label).toMatch(/\(symmetry checked\)$/);
    }
    // the engine-4 lists the tests read keep the old ids
    for (const p of [...MANDALA_RECIPES_4, ...DOILY_RECIPES_4]) expect(live.has(p.id), p.id).toBe(true);
  });
  for (const p of OFFERED_MANDALA_RECIPES) {
    it(`mandala ${p.id}: flat, declares the group the stitches have`, () => {
      const r = generateMandala(p.spec, paramSetById(p.paramsId) ?? W);
      valid(r, p.id);
      expect(unflat(r)).toEqual([]);
      const { declared, got } = groups(r);
      expect(got, p.id).toBe(declared);
    }, 300_000);
  }
  for (const p of OFFERED_DOILY_RECIPES) {
    it(`doily ${p.id}: flat, declares the group the stitches have`, () => {
      const r = generateDoily(p.spec, T);
      valid(r, p.id);
      expect(unflat(r)).toEqual([]);
      const { declared, got } = groups(r);
      expect(got, p.id).toBe(declared);
    }, 300_000);
  }
});

describe('the duplicates are not offered', () => {
  it('double lotus and triple whorl make the text of their live presets on engine 4, so they stay out', () => {
    for (const id of ['double-lotus', 'triple-whorl']) {
      expect(OFFERED_RECIPE_IDS.includes(id)).toBe(false);
      const m4 = MANDALA_RECIPES_4.find((x) => x.id === id)!, m2 = MANDALA_RECIPES.find((x) => x.id === id)!;
      expect(generateMandala(m4.spec, W).text).toBe(generateMandala(m2.spec, W).text);
    }
  }, 120_000);
});

const SURPRISE_DOILY = [0, 1, 12, 32, 49];
const SURPRISE_MANDALA = [0, 2, 13, 16, 32, 38];
describe('doily "surprise me" version 6 (G6, G7)', () => {
  for (const seed of SURPRISE_DOILY) {
    it(`seed ${seed}: flat by the real check, engine 6, declares the group the stitches have`, () => {
      const spec = randomSpec(seed, { version: 6, params: P });
      expect(spec.engine).toBe(6);
      const r = generateDoily(spec, P);
      valid(r, `doily v6 seed ${seed}`);
      expect(unflat(r)).toEqual([]);
      const { declared, got } = groups(r);
      expect(got, `seed ${seed}`).toBe(declared);
      expect(randomSpec(seed, { version: 6, params: P })).toEqual(spec);
    }, 120_000);
  }
  it('version 5 is untouched: its draws stay on engine 5', () => {
    expect(randomSpec(12, { version: 5, params: P }).engine).toBe(5);
  }, 120_000);
});

describe('mandala "surprise me" version 4 (G6, G7)', () => {
  for (const seed of SURPRISE_MANDALA) {
    it(`seed ${seed}: flat by the real check, engine 6, declares the group the stitches have`, () => {
      const spec = randomMandala(seed, { version: 4, params: W });
      expect(spec.engine).toBe(6);
      const r = generateMandala(spec, W);
      valid(r, `mandala v4 seed ${seed}`);
      expect(unflat(r)).toEqual([]);
      const { declared, got } = groups(r);
      expect(got, `seed ${seed}`).toBe(declared);
      expect(randomMandala(seed, { version: 4, params: W })).toEqual(spec);
    }, 120_000);
  }
});

describe('the oval start (G9, round catalogue #10)', () => {
  for (const p of OVAL_PRESETS) {
    it(`${p.id}: valid, every round flat by the oval rule, a stadium`, () => {
      const r = generateOval({ oval: p.oval, title: p.title }, T);
      valid(r, p.id);
      expect(unflat(r)).toEqual([]);
      expect(r.rounds.length).toBe(p.oval.rounds.length + 1);
      expect(r.text).toMatch(/working along the other side of the chain/);
      expect(detectStadium(r.pattern!.graph)).toBe(true);
      expect(r.flatness!.rounds.slice(1).every((x) => x.class === 'flat')).toBe(true);
      expect(generateOval({ oval: p.oval, title: p.title }, T).text).toBe(r.text);
    }, 120_000);
  }
});
