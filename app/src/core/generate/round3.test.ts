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
import { CATALOGUE3_PRESETS } from './vintage/catalogue3-presets';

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
      // no symmetry is declared that the stitches do not have
      const declared = declaredSymmetry(r.pattern!.meta);
      if (declared) expect(analyzeSymmetry(r.pattern!.graph, { intended: declared }).group).toBe(declared);
    }, 120_000);
  }
});

/** One design per round type, besides the presets (thread and worsted, a leaning form on rotation only). */
const LAYERS: Record<string, { layer: MotifId; spec: DoilySpec; ps?: 'W' }> = {
  'lily fans, two per repeat': { layer: 'lily', spec: { symmetry: 4, mirror: true, engine: 6, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('lily', { rounds: 3, per: 2 }), R('filler', { st: 'sc' })] } },
  'star lattice, worsted': { layer: 'starlattice', ps: 'W', spec: { symmetry: 8, mirror: true, engine: 6, mode: 'mandala', rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('starlattice', { rounds: 3, width: 8, inc: 4 }), R('filler', { st: 'sc' })] } },
  'insertion columns, a diamond from one sc': { layer: 'insertion', spec: { symmetry: 6, mirror: false, engine: 6, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('insertion', { rounds: 3, ground: 1 }), R('filler', { st: 'sc' })] } },
  'gathered spikes, leaning as the book (rotation only)': { layer: 'spikegather', spec: { symmetry: 8, mirror: false, engine: 6, rounds: [R('hub', { form: 'disc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('solid', { st: 'dc' }), R('spikegather', { upright: 0 }), R('filler', { st: 'sc' })] } },
};

describe('round catalogue #4, #5, #6, #9 as layers (G9): compile, round-trip US/UK, flat, the group declared', () => {
  const cases: [string, MotifId, DoilySpec, boolean][] = [
    ...CATALOGUE3_PRESETS.map((p): [string, MotifId, DoilySpec, boolean] => [`preset ${p.id}`, p.layer, p.spec, false]),
    ...Object.entries(LAYERS).map(([name, x]): [string, MotifId, DoilySpec, boolean] => [name, x.layer, x.spec, x.ps === 'W']),
  ];
  for (const [name, layer, spec, worsted] of cases) {
    it(name, () => {
      const r = generateDoily(spec, worsted ? W : T);
      valid(r, name);
      expect(unflat(r), name).toEqual([]);
      expect(r.rounds.some((x) => x.motif === layer), `${name}: ${r.warnings.join(' | ')}`).toBe(true);
      expect(r.warnings.filter((w) => /skipped|could not|stay/.test(w)), name).toEqual([]);
      const { declared, got } = groups(r);
      expect(got, name).toBe(declared);
      // the presets keep the mirror; a rotation-only design declares C
      expect(declared, name).toBe(`${spec.mirror === false ? 'C' : 'D'}${spec.symmetry}`);
      // the layer's card: provenance, blurb, a sentence of its numbers
      const z = r.rounds.find((x) => x.motif === layer)!;
      expect(MOTIFS[layer].credit?.year, name).toBe(1915);
      expect(MOTIFS[layer].blurb.length, name).toBeGreaterThan(40);
      expect(MOTIFS[layer].sentence!(z.params, z.repeats).length, name).toBeGreaterThan(20);
      expect(generateDoily(spec, worsted ? W : T).text).toBe(r.text);
    }, 120_000);
  }
  it('every new layer has a preset and is offered with the vintage layers', () => {
    expect([...CATALOGUE3_LAYERS].sort()).toEqual(['insertion', 'lily', 'spikegather', 'starlattice']);
    for (const id of CATALOGUE3_LAYERS) expect(CATALOGUE3_PRESETS.some((p) => p.layer === id), id).toBe(true);
    const ids = new Set(CATALOGUE3_PRESETS.map((p) => p.id));
    expect(ids.size).toBe(CATALOGUE3_PRESETS.length);
    for (const p of [...DOILY_RECIPES, ...MANDALA_RECIPES]) expect(ids.has(p.id)).toBe(false);
  });
  it('the new samplers draw them: doily v6 and mandala v4 (raw draws, seeds 0–49); the older versions never', () => {
    const seen = new Set<string>();
    for (let s = 0; s < 50; s++) {
      for (const x of randomSpec(s, { version: 6, params: P }, { raw: true }).rounds) seen.add(x.motif);
      for (const x of randomMandala(s, { version: 4, params: W }, { raw: true }).rounds) seen.add(x.motif);
    }
    for (const id of CATALOGUE3_LAYERS) expect(seen.has(id), id).toBe(true);
    const old = new Set<string>();
    for (let s = 0; s < 20; s++) {
      for (const x of randomSpec(s, { version: 5, params: P }, { raw: true }).rounds) old.add(x.motif);
      for (const x of randomMandala(s, { version: 3, params: W }, { raw: true }).rounds) old.add(x.motif);
    }
    for (const id of CATALOGUE3_LAYERS) expect(old.has(id), id).toBe(false);
  }, 300_000);
});

/**
 * Six designs of doily v6 / mandala v4 (seeds 1–200 at three sizes) threw "a round cannot start with
 * skipSp" before the fix: a round of a catalogue-3 layer read from its block (rotateOps) could open by
 * skipping a chain space and then work a stitch, which emit cannot write. No such rotation is offered now.
 */
describe('doily v6 / mandala v4: the designs that threw "a round cannot start with skipSp"', () => {
  const cases: [string, () => GenerateResult][] = [
    ['doily v6 12–18 cm seed 43', () => generateDoily(randomSpec(43, { version: 6, params: P, diameterCm: [12, 18] }), P)],
    ['doily v6 12–18 cm seed 180', () => generateDoily(randomSpec(180, { version: 6, params: P, diameterCm: [12, 18] }), P)],
    ['doily v6 30–40 cm seed 180', () => generateDoily(randomSpec(180, { version: 6, params: P, diameterCm: [30, 40] }), P)],
    ['mandala v4 default seed 172', () => generateMandala(randomMandala(172, { version: 4, params: W }), W)],
    ['mandala v4 45 cm seed 169', () => generateMandala(randomMandala(169, { version: 4, params: W, sizeCm: 45 }), W)],
    ['mandala v4 45 cm seed 172', () => generateMandala(randomMandala(172, { version: 4, params: W, sizeCm: 45 }), W)],
  ];
  for (const [name, gen] of cases) {
    it(`${name}: generates, compiles with zero diagnostics, flat, the group it declares`, () => {
      const r = gen();
      valid(r, name);
      expect(unflat(r), name).toEqual([]);
      const { declared, got } = groups(r);
      expect(got, name).toBe(declared);
    }, 120_000);
  }
});
