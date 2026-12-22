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

// doily random v7 became version 8 (issues G10, 2026-12-11), the same draws and judge on engine 8, and
// that version 9 (2026-12-22), on engine 9: `rounds` counts finished rounds ([7, 10] layers came out as
// about [12, 18]), so the ranges asked here are the new way of asking for the same designs
describe('doily random v9', () => {
  for (const seed of [1, 6]) {
    it(`seed ${seed}: engine 9, flat by rule v0.4.4, declares the group its stitches have`, () => {
      const spec = randomSpec(seed, { version: 9, params: THREAD, symmetry: 12, rounds: [12, 18] });
      expect(spec.engine).toBe(9);
      const r = generateDoily(spec, THREAD);
      const g = compilePattern(r.text).pattern!.graph;
      expect(analyzeFlatness(g, THREAD, { rule: 'v0.4.4' }).rounds.filter((x) => x.class !== 'flat' && x.class !== 'n/a')).toEqual([]);
      const declared = r.text.match(/^symmetry: (\S+)/m)![1];
      expect(analyzeSymmetry(g).group).toBe(declared);
      expect(randomSpec(seed, { version: 9, params: THREAD, symmetry: 12, rounds: [12, 18] })).toEqual(spec);
    });
  }
  it('with a size asked, lands within 10 % of it', () => {
    const spec = randomSpec(3, { version: 9, params: THREAD, symmetry: 12, sizeCm: 20 });
    const cm = generateDoily(spec, THREAD).stats.diameterMm / 10;
    expect(Math.abs(cm - 20) / 20).toBeLessThan(0.1);
  });
});

describe('doily random v9 at a size keeps the mirror it asks for (issues G10)', () => {
  // seed 16 at 15 cm (the page's thread, 12-fold): version 7 lost the mirror on its narrow rays
  // straight off the hub ("2 dc in each st" leaves every axis between two stitches)
  it('seed 16, 15 cm: mirror-symmetric, flat, within 10 %', () => {
    const spec = randomSpec(16, { version: 9, params: THREAD, symmetry: 12, rounds: [12, 18], sizeCm: 15 });
    expect(spec.mirror).toBe(true);
    const r = generateDoily(spec, THREAD);
    const g = compilePattern(r.text).pattern!.graph;
    expect(analyzeSymmetry(g).group).toBe('D12');
    expect(r.text).toMatch(/^symmetry: D12$/m);
    expect(analyzeFlatness(g, THREAD, { rule: 'v0.4.4' }).rounds.filter((x) => x.class !== 'flat' && x.class !== 'n/a')).toEqual([]);
    expect(Math.abs(r.stats.diameterMm / 10 - 15) / 15).toBeLessThan(0.1);
  }, 300_000);
});

// mandala random v5 became version 6 (issues G10, 2026-12-11): the same draws and judge on engine 8
describe('mandala random v6', () => {
  for (const seed of [2, 5]) {
    it(`seed ${seed}: within 10 % of 30 cm, flat by rule v0.4.4`, () => {
      const spec = randomMandala(seed, { version: 6, params: WORSTED, sizeCm: 30, symmetry: 8 });
      expect(spec.engine).toBe(8);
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
  // issues G12 (2026-12-11): the increases, beads, skips and picots are placed symmetrically about
  // both axes of the oval, so every preset is mirror-symmetric and says so (before: the beaded oval
  // C2, the other two no header at all)
  for (const p of OVAL_PRESETS) {
    it(`${p.id} declares the two mirrors it has (D2)`, () => {
      const r = generateOval({ oval: p.oval, title: p.title }, THREAD);
      expect(r.text).toMatch(/^symmetry: D2$/m);
      expect(analyzeSymmetry(r.pattern!.graph).group).toBe('D2');
    });
  }
});

describe('engine 8: layers on mirror axes between two stitches (issues G10)', () => {
  const solid = (a: number, axes: number[]): Iface => ({ kind: 'solid', entries: Array.from({ length: a }, () => ({ kind: 'st' as const })), axes }) as Iface;
  const ctx = (engine: 7 | 8, prev: Iface) => ({ prev, repeats: 12, index: 3, heights: ['sc', 'dc'] as const, lacy: 0.5, params: THREAD, engine, mirror: true }) as never;
  // two stitches a repeat after `2 dc in each st`: centre 1, every axis between two stitches
  const pair = solid(2, [1]);
  const sig = (c: { ops: unknown[] }) => JSON.stringify(c.ops);
  it('narrow rays: a ray of two stitches over the pair, none skipped', () => {
    const want = JSON.stringify([{ k: 'each', s: { t: 'dc' }, count: 2 }, { k: 'ch', n: 3 }]);
    expect(MOTIFS.rays.candidates(ctx(7, pair), { ch: 3, w: 2, st: 'dc' }).map(sig)).not.toContain(want);
    expect(MOTIFS.rays.candidates(ctx(8, pair), { ch: 3, w: 2, st: 'dc' }).map(sig)).toContain(want);
    // without axes nothing changes
    const plain = { ...pair, axes: undefined } as Iface;
    expect(MOTIFS.rays.candidates(ctx(8, plain), { ch: 3, w: 2, st: 'dc' }).map(sig)).toEqual(MOTIFS.rays.candidates(ctx(7, plain), { ch: 3, w: 2, st: 'dc' }).map(sig));
  });
  it('covered arches and the deep loop net: a loop anchored by `sc in next 2 sts` on the axis', () => {
    const want = JSON.stringify([{ k: 'each', s: { t: 'sc' }, count: 2 }, { k: 'ch', n: 5 }]);
    for (const id of ['covered', 'net'] as const) {
      expect(MOTIFS[id].candidates(ctx(7, pair), { ch: 5, per: 1 }).map(sig), id).not.toContain(want);
      expect(MOTIFS[id].candidates(ctx(8, pair), { ch: 5, per: 1 }).map(sig), id).toContain(want);
    }
  });
  it('star-point and counterchange wedges, and parallel petals, centred on the axes (a leading skip)', () => {
    // six stitches, axes between stitches 2|3 and 5|0: a wedge of 4 sits on 1–4
    const six = solid(6, [5]);
    const lead = (cs: { ops: { k: string }[] }[]) => cs.some((c) => c.ops[0].k === 'skipSt');
    expect(lead(MOTIFS.wedges.candidates(ctx(7, six), { st: 'sc', width: 4, ch: 3 }))).toBe(false);
    expect(lead(MOTIFS.wedges.candidates(ctx(8, six), { st: 'sc', width: 4, ch: 3 }))).toBe(true);
    // eleven stitches, an axis through stitch 5: a wedge of 9 on 1–9
    const eleven = solid(11, [10]);
    expect(lead(MOTIFS.exchange.candidates(ctx(7, eleven), { st: 'sc', width: 9, per: 1, ch: 3 }))).toBe(false);
    expect(lead(MOTIFS.exchange.candidates(ctx(8, eleven), { st: 'sc', width: 9, per: 1, ch: 3 }))).toBe(true);
    // seven stitches, an axis between stitches 2|3: a petal's two bases on 2 and 3, sc either side
    const seven = solid(7, [5]);
    const sc = (cs: { ops: { k: string }[] }[]) => cs.some((c) => c.ops[0].k === 'each');
    expect(sc(MOTIFS.petalring.candidates(ctx(7, seven), { form: 'parallel', alt: 'none', ch: 0, per: 1 }))).toBe(false);
    expect(sc(MOTIFS.petalring.candidates(ctx(8, seven), { form: 'parallel', alt: 'none', ch: 0, per: 1 }))).toBe(true);
  });
});
