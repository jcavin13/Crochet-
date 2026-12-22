// Designs that must stay byte-identical: the zone-grammar recipe presets and the snowflake's
// "surprise me" seeds (the snowflake sampler was not changed by generators v7). The hashes below were
// taken from a read-only extract of origin/main (SHA-256 of the generated text, first 16 hex digits).
//
// Generators v7 removed the pins of doily random v4/v5 and mandala random v2/v3 seeds together with
// those samplers: under the seed contract (decision 65) a seed is the same design only within one
// version of the app. What a saved design keeps is its text, checked by app/frozen (presets) and
// app/saved.test.ts (saved designs reopen from their text).
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { paramSetById, paramsFile } from '../params';
import { generateDoily } from '.';
import { generateMandala } from './mandala';
import { DOILY_RECIPES, MANDALA_RECIPES } from './mandala/recipes';
import { SNOWFLAKE_PRESETS, generateSnowflake, randomSnowflake } from './snowflake';

const h = (s: string) => createHash('sha256').update(s).digest('hex').slice(0, 16);
const P = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
const THREAD = paramSetById('thread-10_1.5mm')!;
const WORSTED = paramSetById('worsted-4_5.0mm')!;

describe('main identity: snowflake random v1', () => {
  // the seeds the 2026-12 network rules moved (the body pull sizes the valley bridges from the
  // spring network; v1 keeps main's rules, core/sim/network.ts `version: 1`)
  const DEFAULT: Record<number, string> = { 25: '1f736e35dc876b73', 37: 'e478cb8b5975741c', 45: '8babdc2b0d50351d' };
  for (const [s, hash] of Object.entries(DEFAULT)) {
    it(`seed ${s}`, () => expect(h(generateSnowflake(randomSnowflake(Number(s)), THREAD).text)).toBe(hash));
  }
  // the designer's settings on main (bold 0.4, spiky 0.6, ornate 0.5, about 8 cm, the first preset's points)
  // (seed 3 moved on 2026-12-22, one ch of a valley bridge: main sized every arm length tried from the
  // pull of the first one tried, because the kept pull did not record its arm length; each is now
  // sized from its own, which is what makes a seed independent of the designs made before it)
  const UI: Record<number, string> = { 3: '4daadb4788e97471', 6: '33f6fbf705fabf72', 43: '42b2eff81f263fcc' };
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

// Snowflake random v2 is live: its seeds are pinned. Hashes taken before designers round 3 changed
// anything (`scripts/designer-hashes.ts --live` lists seeds 0–49 at the defaults and the pages' settings).
// Seed 0 taken again on 2026-12-22: the body pull reads the current spring network, whose step from a join
// into the next round changed (physics.md §3); its printed blocking size moved by 1 mm, its rounds did not.
// Seeds 0 and 1 taken once more the same day, when that step into a loop was let hang free (SPEC_NOTES N34).
describe('live identity: snowflake v2', () => {
  const SNOW: Record<number, string> = { 0: '8aba111d280798df', 1: 'd60aa445bb3b099d' };
  for (const [s, hash] of Object.entries(SNOW)) {
    it(`snowflake v2 seed ${s}`, () => expect(h(generateSnowflake(randomSnowflake(Number(s), { version: 2 }), P).text)).toBe(hash));
  }
  const SNOW_UI: Record<number, string> = { 0: 'edf87d6e8943d338', 1: 'b036b1ce10d09c5a' };
  for (const [s, hash] of Object.entries(SNOW_UI)) {
    it(`snowflake v2 seed ${s}, designer settings`, () => {
      const spec = randomSnowflake(Number(s), { bold: 0.4, spiky: 0.6, ornate: 0.5, sizeCm: [7, 9], points: SNOWFLAKE_PRESETS[1].spec.points, params: THREAD, version: 2 });
      expect(h(generateSnowflake(spec, THREAD).text)).toBe(hash);
    });
  }
});
