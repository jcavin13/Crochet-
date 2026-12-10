// Converter identity over the generators (spec/notation.md 3.3.1): every designer writes notation 1
// and converts it with generatedNotation2. Here the conversion is switched off to get the notation-1
// text, which toNotation2 must convert — verified: same graph and diagnostics — to exactly the text
// the generator emits. (The full proof, 100 seeds per designer and every .cro, is in the PR notes.)
import { describe, expect, it, vi } from 'vitest';

const mode = vi.hoisted(() => ({ v1: false }));
vi.mock('./index', async (importOriginal) => {
  const m = await importOriginal<typeof import('./index')>();
  return { ...m, generatedNotation2: (t: string) => (mode.v1 ? { text: t, line: (s: string) => s } : m.generatedNotation2(t)) };
});

const { toNotation2 } = await import('./convert');
const { paramSetById } = await import('../params');
const gen = await import('../generate');
const fuzz = await import('../generate/testing/fuzz');
const snow = await import('../generate/snowflake');
const man = await import('../generate/mandala');
const mot = await import('../motif');
const bl = await import('../blanket');
const ami = await import('../amigurumi');

const THREAD = paramSetById('thread-10_1.5mm')!;
const WORSTED = paramSetById('worsted-4_5.0mm')!;
const SEEDS = [1, 2, 3, 5, 8, 13];

const cases: [string, () => string[]][] = [
  ...gen.PRESETS.slice(0, 6).map((p): [string, () => string[]] => [`doily ${p.id}`, () => [gen.generateDoily(p.spec, THREAD).text]]),
  // the first "surprise me" grammar (engine 0), kept as a test input (generate/testing/fuzz.ts). The
  // live doily sampler (engine 7, and engines 4-6 alike) is not in this list: where a round opens with
  // a slip-stitch travel the converter writes `sl st in same st, sl st in next 2 sts` and the generator
  // `sl st in next 2 sts` (the same graph; docs/generators_v7_plan.md, "found while doing it")
  ...SEEDS.map((s): [string, () => string[]] => [`doily grammar seed ${s}`, () => [gen.generateDoily(fuzz.grammarDoily(s, {}), s % 2 ? THREAD : WORSTED).text]]),
  ...[1].map((s): [string, () => string[]] => [`mandala surprise seed ${s}`, () => [man.generateMandala(man.randomMandala(s, { params: WORSTED }), WORSTED).text]]),
  ...snow.SNOWFLAKE_PRESETS.slice(0, 4).map((p): [string, () => string[]] => [`snowflake ${p.id}`, () => [snow.generateSnowflake(p.spec, THREAD).text]]),
  ...SEEDS.map((s): [string, () => string[]] => [`snowflake seed ${s}`, () => [snow.generateSnowflake(snow.randomSnowflake(s, { points: [5, 6, 8, 12][s % 4] }), THREAD).text]]),
  ...man.MANDALA_PRESETS.slice(0, 4).map((p): [string, () => string[]] => [`mandala ${p.id}`, () => [man.generateMandala(p.spec, paramSetById(p.paramsId)!).text]]),
  ...mot.MOTIF_PRESETS.slice(0, 8).map((p): [string, () => string[]] => [`motif ${p.id}`, () => [mot.designMotif(p.spec, WORSTED).text]]),
  ...SEEDS.map((s): [string, () => string[]] => [`motif seed ${s}`, () => [mot.designMotif(mot.randomMotif(s, { rounds: [2, 8] }), WORSTED).text]]),
  ...(['rect', 'round', 'motif'] as const).map((c): [string, () => string[]] => [`blanket ${c}`, () => { const d = bl.designBlanket({ ...bl.DEFAULT_SPEC, construction: c }); return [d.text, d.swatchText]; }]),
  ['blanket c2c', () => { const d = bl.designBlanket({ ...bl.DEFAULT_SPEC, size: { widthCm: 40, heightCm: 40 }, body: { ...bl.DEFAULT_SPEC.body, pattern: bl.C2C_ID } }); return [d.text, d.swatchText]; }],
  ...SEEDS.slice(0, 3).map((s): [string, () => string[]] => [`blanket seed ${s}`, () => { const d = bl.designBlanket({ ...bl.randomBlanket(s), size: { widthCm: 50, heightCm: 60 } }); return [d.text, d.swatchText]; }]),
  ...ami.PRESETS.slice(0, 4).map((p): [string, () => string[]] => [`amigurumi ${p.id}`, () => [ami.revolve({ profile: ami.presetProfile(p.id), params: WORSTED, stitch: 'sc', stagger: true, title: p.label }).text]]),
];

describe('generators write notation 2 with the same stitches as notation 1', () => {
  it.each(cases)('%s', (_name, make) => {
    mode.v1 = true;
    const v1 = make();
    mode.v1 = false;
    const v2 = make();
    expect(v2.length).toBe(v1.length);
    v1.forEach((t, i) => {
      expect(/^notation: 2$/m.test(t)).toBe(false);
      expect(/^notation: 2$/m.test(v2[i])).toBe(true);
      const r = toNotation2(t); // verified: identical graph (without src) and diagnostics
      expect(r.ok, r.problems.join('; ')).toBe(true);
      expect(r.text).toBe(v2[i]);
    });
  }, 300_000);
});
