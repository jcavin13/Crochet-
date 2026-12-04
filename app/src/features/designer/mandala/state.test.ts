import { describe, expect, it } from 'vitest';
import { MANDALA_PRESETS } from '@/core/generate/mandala';
import { initialState, migrateState, migrateSnow, initialSnow, resolveUnlocked } from '../state';
import { initialMandala, migrateMandala, layersSpec, toMandalaLayers } from './state';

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
