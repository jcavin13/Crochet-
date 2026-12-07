// Old designs stay byte-identical: saved "surprise me" seeds of doily v4 and mandala v2, and the
// zone-grammar recipe presets, make exactly the text they make on main. The hashes below were taken
// from a read-only extract of origin/main (SHA-256 of the generated text, first 16 hex digits), not
// from this branch: mirror tracking (engine 4) lives only in doily v5, mandala v3 and the engine-4
// recipes in recipes4.ts, never behind a version main already has.
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { paramSetById, paramsFile } from '../params';
import { PRESETS, generateDoily, randomSpec } from '.';
import { MANDALA_PRESETS, generateMandala, randomMandala } from './mandala';
import { DOILY_RECIPES, MANDALA_RECIPES } from './mandala/recipes';
import { SNOWFLAKE_PRESETS, generateSnowflake, randomSnowflake } from './snowflake';

const h = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const P = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
const THREAD = paramSetById('thread-10_1.5mm')!;
const WORSTED = paramSetById('worsted-4_5.0mm')!;

describe('main identity: doily v4', () => {
  // the UI's defaults (no constraints)
  const MAIN: Record<number, string> = { 0: 'e5a6a87f0dbb6f00', 1: '6686e045ec6e3680', 2: '993f6b14bcbdcfec', 3: '2554341e367f70e9' };
  for (const [s, hash] of Object.entries(MAIN)) {
    it(`seed ${s}`, () => {
      const spec = randomSpec(Number(s), { version: 4, params: P });
      expect(spec.engine).toBe(2);
      expect(h(generateDoily(spec, P).text)).toBe(hash);
    });
  }
  // the designer's settings with mirror on (classic symmetry, 7–10 rounds, lace 0.6, thread)
  const MIRROR: Record<number, string> = { 0: '4ab35d059fee90dd', 1: '29653b74bf471551' };
  for (const [s, hash] of Object.entries(MIRROR)) {
    it(`seed ${s}, mirror on`, () => {
      const spec = randomSpec(Number(s), {
        symmetry: PRESETS[0].spec.symmetry, rounds: [7, 10], lacy: 0.6, heights: ['sc', 'hdc', 'dc', 'tr'], target: { shape: 'flat' }, terms: 'US',
        params: THREAD, version: 4, mirror: true,
      });
      expect(h(generateDoily(spec, THREAD).text)).toBe(hash);
    });
  }
});

describe('main identity: mandala v2', () => {
  const MAIN: Record<number, string> = { 0: '92eba1c1efc97e4e', 1: '81e74c299ec648d1', 2: '16c165af012604e1', 3: '35195effb61ee0ff' };
  for (const [s, hash] of Object.entries(MAIN)) {
    it(`seed ${s}`, () => {
      const spec = randomMandala(Number(s), { params: WORSTED, version: 2 });
      expect(spec.engine).toBe(2);
      expect(h(generateMandala(spec, WORSTED).text)).toBe(hash);
    });
  }
  // the designer's settings with mirror off (first preset's symmetry, size and colours)
  const MIRROR_OFF: Record<number, string> = { 0: '2e79a46686571eb9', 1: '47d9c13c1c17478b' };
  for (const [s, hash] of Object.entries(MIRROR_OFF)) {
    it(`seed ${s}, mirror off`, () => {
      const first = MANDALA_PRESETS.find((p) => p.id === 'ripple-rings') ?? MANDALA_PRESETS[0];
      const params = paramSetById(first.paramsId) ?? WORSTED;
      const spec = randomMandala(Number(s), {
        symmetry: first.spec.symmetry, sizeCm: first.sizeCm || 30, params, target: { shape: 'flat' }, terms: 'US', colorPlan: first.spec.colorPlan,
        version: 2, mirror: false,
      });
      expect(h(generateMandala(spec, params).text)).toBe(hash);
    });
  }
});

describe('main identity: snowflake random v1', () => {
  // the seeds the 2026-12 network rules moved (the body pull sizes the valley bridges from the
  // spring network; v1 keeps main's rules, core/sim/network.ts `version: 1`)
  const DEFAULT: Record<number, string> = { 25: '1f736e35dc876b73', 37: 'e478cb8b5975741c', 45: '8babdc2b0d50351d' };
  for (const [s, hash] of Object.entries(DEFAULT)) {
    it(`seed ${s}`, () => expect(h(generateSnowflake(randomSnowflake(Number(s)), THREAD).text)).toBe(hash));
  }
  // the designer's settings on main (bold 0.4, spiky 0.6, ornate 0.5, about 8 cm, the first preset's points)
  const UI: Record<number, string> = { 3: '22a8f3c875c8b852', 6: '33f6fbf705fabf72', 43: '42b2eff81f263fcc' };
  for (const [s, hash] of Object.entries(UI)) {
    it(`seed ${s}, designer settings`, () => {
      const spec = randomSnowflake(Number(s), { bold: 0.4, spiky: 0.6, ornate: 0.5, sizeCm: [7, 9], points: SNOWFLAKE_PRESETS[1].spec.points, params: THREAD });
      expect(h(generateSnowflake(spec, THREAD).text)).toBe(hash);
    });
  }
});

describe('main identity: recipe presets', () => {
  const MAIN: Record<string, string> = { fives: 'ecc91d239037d1b3', 'star-outline': '394ce3aa078a1ecb', annulus: 'aade6d2dd7e0b5eb', 'graded-rings': '5a3c328b0e71b529' };
  for (const r of MANDALA_RECIPES.filter((p) => p.id in MAIN)) {
    it(`mandala ${r.id}`, () => expect(h(generateMandala(r.spec, paramSetById(r.paramsId) ?? WORSTED).text)).toBe(MAIN[r.id]));
  }
  for (const r of DOILY_RECIPES.filter((p) => p.id in MAIN)) {
    it(`doily ${r.id}`, () => expect(h(generateDoily(r.spec, THREAD).text)).toBe(MAIN[r.id]));
  }
  it('every pinned recipe exists', () => expect([...MANDALA_RECIPES, ...DOILY_RECIPES].filter((p) => p.id in MAIN).length).toBe(4));
});

// Doily random v5, mandala random v3 and snowflake random v2 are live after the merge of 2026-12-12:
// their seeds are pinned too. Hashes taken before designers round 3 changed anything (the tree as
// merged; `scripts/designer-hashes.ts --live` lists seeds 0–49 at the defaults and the pages' settings).
describe('live identity: doily v5, mandala v3, snowflake v2', () => {
  const UI = { symmetry: PRESETS[0].spec.symmetry, rounds: [7, 10] as [number, number], lacy: 0.6, heights: ['sc', 'hdc', 'dc', 'tr'] as ('sc' | 'hdc' | 'dc' | 'tr')[], target: { shape: 'flat' as const }, terms: 'US' as const, params: THREAD, version: 5 as const };
  const DOILY: Record<number, string> = { 0: '323439072d8b3d73', 1: 'dd8452b549f2c23b' };
  for (const [s, hash] of Object.entries(DOILY)) {
    it(`doily v5 seed ${s}`, () => {
      const spec = randomSpec(Number(s), { version: 5, params: P });
      expect(spec.engine).toBe(5);
      expect(h(generateDoily(spec, P).text)).toBe(hash);
    }, 120_000);
  }
  const DOILY_UI: Record<number, string> = { 0: 'bd7ba20a31e3dbd4', 1: '87837d3b7c372751' };
  for (const [s, hash] of Object.entries(DOILY_UI)) {
    it(`doily v5 seed ${s}, designer settings`, () => expect(h(generateDoily(randomSpec(Number(s), UI), THREAD).text)).toBe(hash), 120_000);
  }
  it('doily v5 seed 0, designer settings, rotation only', () => expect(h(generateDoily(randomSpec(0, { ...UI, mirror: false }), THREAD).text)).toBe('1e6aa82f59a7fb91'), 120_000);
  it('mandala v3 seed 0', () => {
    const spec = randomMandala(0, { params: WORSTED, version: 3 });
    expect(spec.engine).toBe(5);
    expect(h(generateMandala(spec, WORSTED).text)).toBe('bcf6e11cdc36af4d');
  }, 120_000);
  it('mandala v3 seed 0, designer settings', () => {
    const first = MANDALA_PRESETS.find((p) => p.id === 'ripple-rings') ?? MANDALA_PRESETS[0];
    const params = paramSetById(first.paramsId) ?? WORSTED;
    const spec = randomMandala(0, { symmetry: first.spec.symmetry, sizeCm: first.sizeCm || 30, params, target: { shape: 'flat' }, terms: 'US', colorPlan: first.spec.colorPlan, version: 3 });
    expect(h(generateMandala(spec, params).text)).toBe('b27f6843eeaf9934');
  }, 120_000);
  const SNOW: Record<number, string> = { 0: '8aba111d280798df', 1: '4747bb362035d08e' };
  for (const [s, hash] of Object.entries(SNOW)) {
    it(`snowflake v2 seed ${s}`, () => expect(h(generateSnowflake(randomSnowflake(Number(s), { version: 2 }), P).text)).toBe(hash));
  }
  const SNOW_UI: Record<number, string> = { 0: 'edf87d6e8943d338', 1: '38caf9ae57210e5a' };
  for (const [s, hash] of Object.entries(SNOW_UI)) {
    it(`snowflake v2 seed ${s}, designer settings`, () => {
      const spec = randomSnowflake(Number(s), { bold: 0.4, spiky: 0.6, ornate: 0.5, sizeCm: [7, 9], points: SNOWFLAKE_PRESETS[1].spec.points, params: THREAD, version: 2 });
      expect(h(generateSnowflake(spec, THREAD).text)).toBe(hash);
    });
  }
});
