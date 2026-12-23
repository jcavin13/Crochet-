/** Yarn needed per colour: adds up to the checks' total, whole balls per colour, cost only from typed prices. */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { compilePattern } from '@/core/notation';
import { paramSetById } from '@/core/params';
import { checkPixelGrid, PIXEL_EXAMPLES, writePixelPattern, type PixelGrid } from '@/core/pixel';
import { estimateYarn, resolveYarn, type YarnSpec } from '@/core/yarn';
import { useYarnFor } from '@/features/yarn/useYarn';
import { YarnAmounts } from './YarnAmounts';
import { ballOf, countedNotes, NO_BUY, readBuy, setBall, yarnNeeded } from './yarnNeeded';

const P = paramSetById('worsted-4_5.0mm')!;
const check = (grid: PixelGrid, params = P, yarn?: YarnSpec) => {
  const w = writePixelPattern(grid, { params });
  const pattern = compilePattern(w.text).pattern!;
  return { pattern, metrics: checkPixelGrid(grid, params, { pattern, effectivePlan: w.effectivePlan, yarn }).metrics };
};
const handled = (g: PixelGrid, h: 'carried' | 'floated' | 'bobbins') => (g.mode === 'color' ? { ...g, yarnHandling: h } : g);

describe('yarn needed per colour', () => {
  it.each(PIXEL_EXAMPLES.map((e) => [e.id, e] as const))('%s: colours add up to the existing total', (_id, ex) => {
    const params = paramSetById(ex.paramsId) ?? P;
    for (const h of ['carried', 'floated', 'bobbins'] as const) {
      const grid = handled(ex.build(), h);
      const { metrics, pattern } = check(grid, params);
      const need = yarnNeeded(metrics.yarnByColor, metrics.yarnIncludesAllowance, resolveYarn(params), NO_BUY);
      expect(need.total.meters).toBeCloseTo(metrics.totalYarnMeters, 9);
      expect(need.total.grams).toBeCloseTo(metrics.yarnByColor.reduce((s, y) => s + y.grams!, 0), 6);
      // the stitches alone are the app's own estimate of the pattern; carried yarn and strands come on top
      const est = estimateYarn(pattern, params);
      const stitches = metrics.yarnIncludesAllowance ? est.total.meters : est.net.meters;
      if (grid.mode !== 'color' || !metrics.yarnByColor[1]) expect(need.total.meters).toBeCloseTo(stitches, 9);
      else expect(need.total.meters).toBeGreaterThanOrEqual(stitches - 1e-9);
    }
  });

  it('follows the yarn in use, and is unchanged without one', () => {
    const grid = PIXEL_EXAMPLES[0].build();
    const plain = check(grid).metrics;
    expect(check(grid, P, {}).metrics).toEqual(plain);
    expect(check(grid, P, { calibration: 1.2 }).metrics.totalYarnMeters).toBeGreaterThan(plain.totalYarnMeters);
  });

  const usage = [
    { key: 'A', name: 'Cream', hex: '#F2E6CF', meters: 100, yards: 109, grams: 50 },
    { key: 'B', name: 'Teal', hex: '#1f7a78', meters: 10, yards: 11, grams: 5 },
  ];
  const yarn = resolveYarn(P, { metersPer100g: 200, ballGrams: 50 });

  it('rounds balls up for each colour, with the spare once', () => {
    // 100 m is exactly one ball: the 10 % spare makes it two
    expect(yarnNeeded(usage, false, yarn, NO_BUY).rows.map((r) => r.balls)).toEqual([2, 1]);
    expect(yarnNeeded(usage, true, yarn, NO_BUY).rows.map((r) => r.balls)).toEqual([1, 1]);
  });

  it('uses the typed ball size for weight and balls', () => {
    const buy = setBall(NO_BUY, null, { meters: 40, grams: 25 });
    const need = yarnNeeded(usage, false, yarn, buy);
    expect(need.rows.map((r) => r.grams)).toEqual([62.5, 6.25]);
    expect(need.rows.map((r) => r.balls)).toEqual([3, 1]);
  });

  it('shows no cost until a price is typed, and no total until every colour has one', () => {
    expect(yarnNeeded(usage, false, yarn, NO_BUY).rows.every((r) => r.cost === undefined)).toBe(true);
    const one = setBall({ ...NO_BUY, same: false }, '#1F7A78', { price: 3 });
    const partly = yarnNeeded(usage, false, yarn, one);
    expect(partly.rows.map((r) => r.cost)).toEqual([undefined, 3]);
    expect(partly.total.cost).toBeUndefined();
    expect(yarnNeeded(usage, false, yarn, setBall(NO_BUY, null, { price: 2.5 })).total.cost).toBe(7.5);
  });

  it('starts a colour of its own from the shared ball', () => {
    const s = setBall({ ...setBall(NO_BUY, null, { price: 4, grams: 50 }), same: false }, '#1f7a78', { price: 6 });
    expect(ballOf(s, '#1f7a78')).toEqual({ price: 6, grams: 50 });
    expect(ballOf(s, '#f2e6cf')).toEqual({ price: 4, grams: 50 });
  });

  it('loads missing, older or damaged stored settings', () => {
    for (const odd of [undefined, null, 4, 'x', [], {}]) expect(readBuy(odd)).toEqual(NO_BUY);
    expect(readBuy({ same: false, all: { price: -1, meters: 0, grams: '50' }, byColor: { '#111111': null, '#222222': { price: 2, later: 1 } } }))
      .toEqual({ same: false, all: {}, byColor: { '#111111': {}, '#222222': { price: 2 } } });
  });

  it('says what is and is not counted for each way of handling the yarn', () => {
    const grid = PIXEL_EXAMPLES.map((e) => e.build()).find((g) => g.mode === 'color' && g.shape === 'rect')!;
    const say = (h: 'carried' | 'floated' | 'bobbins') => countedNotes(handled(grid, h), usage, false, 0.1).join(' ');
    expect(say('carried')).toContain('carried inside the stitches is counted');
    expect(say('floated')).toContain('strands across the back are counted');
    expect(say('bobbins')).toContain('carry no yarn along');
    expect(say('carried')).toContain('Balls include 10\u00a0% spare');
  });

  it('says truly whether the lengths hold the spare: with one yarn they do, with several they do not', () => {
    const seen = new Set<boolean>();
    for (const ex of PIXEL_EXAMPLES) {
      const grid = handled(ex.build(), 'bobbins'); // no carried yarn on top of the stitches
      const params = paramSetById(ex.paramsId) ?? P;
      const { metrics, pattern } = check(grid, params);
      const est = estimateYarn(pattern, params);
      const yarn = resolveYarn(params);
      const holds = Math.abs(metrics.totalYarnMeters - est.net.meters * (1 + yarn.allowance)) < 1e-6;
      const note = countedNotes(grid, metrics.yarnByColor, metrics.yarnIncludesAllowance, yarn.allowance)[0];
      expect(note.startsWith(holds ? 'Lengths and weights include 10\u00a0% spare' : 'Lengths and weights hold no spare. Balls include 10\u00a0% spare'), ex.id).toBe(true);
      expect(holds, ex.id).toBe(metrics.yarnByColor.length < 2);
      seen.add(holds);
    }
    expect(seen.size).toBe(2);
  });

  it('shows amounts but no cost column before a price is typed', () => {
    const grid = PIXEL_EXAMPLES[0].build();
    const { metrics } = check(grid);
    const Card = () => <YarnAmounts grid={grid} params={P} metrics={metrics} yarn={useYarnFor(P)} />;
    const html = renderToStaticMarkup(<Card />);
    expect(html).toContain('Yarn needed');
    expect(html).toContain('These are estimates');
    expect(html).not.toContain('>Cost<');
  });
});
