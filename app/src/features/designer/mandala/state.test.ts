import { describe, expect, it } from 'vitest';
import { MANDALA_PRESETS } from '@/core/generate/mandala';
import { initialState, migrateState, migrateSnow, initialSnow, resolveUnlocked } from '../state';
import { computeMandala, initialMandala, layersSpec, madeOwn, mandalaParams, mandalaPresetPick, migrateMandala, surpriseSpec, toMandalaLayers, variationHolds, variationSeeds, type MandalaState } from './state';

describe('mandala state', () => {
  it('migrates safely', () => {
    expect(migrateMandala(undefined)).toEqual(initialMandala);
    expect(migrateMandala({ v: 9 })).toEqual(initialMandala);
    expect(migrateMandala(initialMandala)).toEqual(initialMandala);
    const bad = migrateMandala({ v: 1, palette: [{ key: 'A', name: 'x', hex: 'red' }], rounds: 'no', symmetry: 99, paramsId: 'gone', targetCm: 200, target: { shape: 'ruffle' }, mode: 'random', seed: 12 });
    expect(bad.palette).toEqual(initialMandala.palette);
    expect(bad.rounds).toEqual(initialMandala.rounds);
    expect(bad.symmetry).toBe(24);
    expect(bad.paramsId).toBe(initialMandala.paramsId);
    expect(bad.targetCm).toBe(60);
    expect(bad.target).toEqual(initialMandala.target);
    expect(bad.mode).toBe('random');
    expect(bad.seed).toBe(12);
  });
  it('existing doily and snowflake saves still load, and the kind may be mandala', () => {
    const doily = { ...initialState, kind: 'doily', symmetry: 10, title: 'Mine' };
    expect(migrateState(doily)).toEqual(doily);
    expect(migrateState({ ...initialState, kind: 'mandala' }).kind).toBe('mandala');
    expect(migrateState({ ...initialState, kind: 'weird' }).kind).toBe('doily');
    expect(migrateSnow(initialSnow)).toEqual(initialSnow);
  });
  it('layers keep their hand-tapped colours through "re-solve"', () => {
    const layers = toMandalaLayers(MANDALA_PRESETS[1].spec).map((l, i) => (i === 2 ? { ...l, color: 'C' } : l));
    const re = resolveUnlocked(layers) as typeof layers;
    expect(re[2].color).toBe('C');
    expect(re[2].params).toBeUndefined();
    const spec = layersSpec({ ...initialMandala, rounds: layers.map((l) => ({ ...l, locked: true })) });
    expect(spec.rounds[2]).not.toHaveProperty('locked');
    expect(spec.rounds[2].color).toBe('C');
  });
});

describe('variations row', () => {
  it('stays the same row when one of its six variations is picked', () => {
    const base = 271058;
    const row = variationSeeds(base);
    expect(row).toEqual([271059, 271060, 271061, 271062, 271063, 271064]);
    for (const seed of row) expect(variationHolds(base, seed)).toBe(true);
    expect(variationHolds(base, base)).toBe(true);
  });
  it('starts a new row for a seed from anywhere else', () => {
    expect(variationHolds(271058, 271065)).toBe(false);
    expect(variationHolds(271058, 271057)).toBe(false);
    expect(variationHolds(271058, 5)).toBe(false);
  });
});

describe('a draw taken over to be changed round by round', () => {
  // (the heights a draw prefers were lost: 30 of 48 draws came out with other stitches, decision 166)
  const drawn = (seed: number, growth?: 'vintage' | 'double'): MandalaState => ({ ...initialMandala, mode: 'random', seed, growth, targetCm: 24 });
  it.each([[1, 'vintage'], [2, undefined], [3, 'double'], [5, 'vintage'], [8, undefined], [11, 'vintage']] as const)('variation %i, growth %s, keeps every stitch, also once it has been stored', (seed, growth) => {
    const s = drawn(seed, growth), p = mandalaParams(s), spec = surpriseSpec(s), own = migrateMandala(JSON.parse(JSON.stringify({ ...s, ...madeOwn(spec) })));
    expect(own.mode).toBe('guided');
    // (all but the line that says where it comes from: a variation before, the person's own now)
    const text = (x: typeof spec) => computeMandala(x, p).result.text.replace(/^source: .*$/m, '');
    expect(text(layersSpec(own))).toBe(text(spec)); expect(text(spec)).toMatch(/^Rnd 5/m);
  });
  it('another design has none of it, and nothing odd is read from storage', () => {
    const own = { ...drawn(1, 'vintage'), ...madeOwn(surpriseSpec(drawn(1, 'vintage'))) } as MandalaState; expect(own.drawHeights).toEqual(['sc', 'hdc', 'dc']);
    expect(layersSpec({ ...own, ...mandalaPresetPick(MANDALA_PRESETS[0]) }).style).toEqual({ lacy: 0.15 });
    for (const x of [[], ['dc', 'moon'], 'dc', null]) expect(migrateMandala({ ...own, drawHeights: x }).drawHeights).toBeUndefined();
  });
});
