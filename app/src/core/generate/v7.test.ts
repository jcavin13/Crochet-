// Generators v7 (seed contract phase 2, docs/generators_v7_plan.md): what the new versions promise.
// Measured over larger seed sets by scripts/generator-stats.ts; here a few seeds each, as properties.
import { describe, expect, it } from 'vitest';
import { analyzeFlatness } from '../flatness';
import { analyzeSymmetry } from '../symmetry';
import { compilePattern } from '../notation';
import { paramSetById } from '../params';
import { ALL_EDGING_PRESETS, generateEdging } from '../edging';
import { generateDoily, randomSpec } from '.';
import { generateMandala, planMandala, randomMandala } from './mandala';
import { OVAL_PRESETS, generateOval } from './oval';
import { MOTIFS } from './motifs';
import type { Iface } from './types';

const THREAD = paramSetById('thread-10_1.5mm')!;
const WORSTED = paramSetById('worsted-4_5.0mm')!;

describe('doily random v7', () => {
  for (const seed of [1, 6]) {
    it(`seed ${seed}: engine 7, flat by rule v0.4.4, declares the group its stitches have`, () => {
      const spec = randomSpec(seed, { version: 7, params: THREAD, symmetry: 12, rounds: [7, 10] });
      expect(spec.engine).toBe(7);
      const r = generateDoily(spec, THREAD);
      const g = compilePattern(r.text).pattern!.graph;
      expect(analyzeFlatness(g, THREAD, { rule: 'v0.4.4' }).rounds.filter((x) => x.class !== 'flat' && x.class !== 'n/a')).toEqual([]);
      const declared = r.text.match(/^symmetry: (\S+)/m)![1];
      expect(analyzeSymmetry(g).group).toBe(declared);
      expect(randomSpec(seed, { version: 7, params: THREAD, symmetry: 12, rounds: [7, 10] })).toEqual(spec);
    });
  }
  it('with a size asked, lands within 10 % of it', () => {
    const spec = randomSpec(3, { version: 7, params: THREAD, symmetry: 12, sizeCm: 20 });
    const cm = generateDoily(spec, THREAD).stats.diameterMm / 10;
    expect(Math.abs(cm - 20) / 20).toBeLessThan(0.1);
  });
});

describe('mandala random v5', () => {
  for (const seed of [2, 5]) {
    it(`seed ${seed}: within 10 % of 30 cm, flat by rule v0.4.4`, () => {
      const spec = randomMandala(seed, { version: 5, params: WORSTED, sizeCm: 30, symmetry: 8 });
      expect(spec.engine).toBe(7);
      const r = generateMandala(spec, WORSTED, planMandala(spec, WORSTED));
      expect(Math.abs(r.stats.diameterMm / 10 - 30) / 30).toBeLessThan(0.1);
      expect(r.rounds.filter((x) => x.class !== 'flat' && x.class !== 'n/a')).toEqual([]);
    });
  }
});

describe('engine 7: layers that place by the mirror axes', () => {
  // four stitches a repeat with an axis through stitch 0 (centre 0) and stitch 2
  const prev: Iface = { kind: 'solid', entries: [0, 1, 2, 3].map(() => ({ kind: 'st' as const })), axes: [0] } as Iface;
  const ctx = (engine: 6 | 7) => ({ prev, repeats: 8, index: 3, heights: ['sc', 'dc'] as const, lacy: 0.5, params: WORSTED, engine, mirror: true }) as never;
  it('covered arches and the deep loop net offer arrangements about the axis', () => {
    for (const id of ['covered', 'net'] as const) {
      const c6 = MOTIFS[id].candidates(ctx(6), { ch: 6, per: 2 });
      const c7 = MOTIFS[id].candidates(ctx(7), { ch: 6, per: 2 });
      expect(c7.length, id).toBeGreaterThanOrEqual(c6.length);
      expect(new Set(c7.map((c) => JSON.stringify(c.ops))).size, id).toBeGreaterThan(1);
    }
  });
  it('narrow rays on solid fabric too', () => {
    const c6 = MOTIFS.rays.candidates(ctx(6), { ch: 3, per: 2, w: 1, st: 'dc' });
    const c7 = MOTIFS.rays.candidates(ctx(7), { ch: 3, per: 2, w: 1, st: 'dc' });
    expect(new Set(c7.map((c) => JSON.stringify(c.ops))).size).toBeGreaterThan(new Set(c6.map((c) => JSON.stringify(c.ops))).size - 1);
    expect(c7.some((c) => c.ops[0].k === 'skipSt')).toBe(true);
  });
});

describe('edging generator 3: the crosswise frame heading', () => {
  it('writes `each of next N row ends`, compiles to the same stitches as generator 2, without W_COUNT_PLACE', () => {
    const p = ALL_EDGING_PRESETS.find((x) => x.id === 'crosswise-frame-2')!;
    const g2 = generateEdging(p.spec, THREAD).text, g3 = generateEdging({ ...p.spec, gen: 3 }, THREAD).text;
    expect(g3).toMatch(/2 sc in each of next \d+ row ends/);
    const a = compilePattern(g2), b = compilePattern(g3);
    const strip = (x: typeof a) => JSON.stringify(x.pattern!.graph, (k, v) => (k === 'src' ? undefined : v));
    expect(strip(b)).toBe(strip(a));
    expect(a.diagnostics.some((d) => d.code === 'W_COUNT_PLACE')).toBe(true);
    expect(b.diagnostics.some((d) => d.code === 'W_COUNT_PLACE')).toBe(false);
  });
});

describe('ovals read with the foundation as a line', () => {
  it('the beaded oval declares the half turn it has (C2)', () => {
    const p = OVAL_PRESETS.find((x) => x.id === 'oval-beaded')!;
    expect(generateOval({ oval: p.oval, title: p.title }, THREAD).text).toMatch(/^symmetry: C2$/m);
  });
});
