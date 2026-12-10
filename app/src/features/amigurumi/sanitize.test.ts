// A damaged saved state must not crash the amigurumi designer (issue A6, app pass D11): it is
// checked on load and falls back to defaults, with a notice.
import { describe, expect, it } from 'vitest';
import { INITIAL, fromPreset, revolveOptionsOf, sanitizeShapeState, type ShapeState } from './shapeState';
import { GAUGE_TAB_INITIAL, gaugeTabResults, sanitizeGaugeState } from './GaugeTab';
import { paramsFile } from '@/core/params';
import { revolve } from '@/core/amigurumi';
import type { ParamSet } from '@/core/params';

const params = paramsFile.sets[0] as unknown as ParamSet;
const runs = (st: ShapeState) => revolve(revolveOptionsOf(st, params, 't'));

describe('amigurumi saved state', () => {
  it('the corrupted state from the app pass ({ points: 7 }) falls back to the default shape', () => {
    const r = sanitizeShapeState({ points: 7 });
    expect(r.repaired).toBe(true);
    expect(r.state).toBe(INITIAL);
    expect(() => runs(r.state)).not.toThrow();
  });
  it('junk of every kind is caught', () => {
    for (const junk of [null, 'x', 42, [], { points: [] }, { points: [{ r: 'a', z: 1 }, { r: 1, z: 2 }] }, { points: [{ r: -1, z: 0 }, { r: 1, z: 1 }] }]) {
      const r = sanitizeShapeState(junk);
      expect(() => runs(r.state)).not.toThrow();
      if (junk !== null) expect(r.repaired).toBe(true);
    }
  });
  it('a good outline with bad fields keeps the outline and resets the fields', () => {
    const good = { ...INITIAL, ...fromPreset('sphere') };
    const r = sanitizeShapeState({ ...good, stitch: 'zz', loops: 'many', gauge: { mode: 'sample' }, loopHeight: 'tall', smooth: 3 });
    expect(r.repaired).toBe(true);
    expect(r.state.points).toEqual(good.points);
    expect(r.state.stitch).toBe('sc');
    expect(r.state.loops).toBeUndefined();
    expect(r.state.gauge).toBeUndefined();
    expect(r.state.loopHeight).toBeUndefined();
    expect(() => runs(r.state)).not.toThrow();
  });
  it('a valid state comes back untouched (same object, same pattern)', () => {
    const st: ShapeState = { ...INITIAL, loops: [{ from: 3, loop: 'blo', use: 'fold' } as never], cornerDeg: 30, decrease: 'invdec' };
    const r = sanitizeShapeState(st);
    expect(r.repaired).toBe(false);
    expect(r.state).toBe(st);
    expect(sanitizeShapeState(INITIAL).state).toBe(INITIAL);
  });
  it('the gauge tab: damaged parts take their defaults; a valid state is untouched', () => {
    const r = sanitizeGaugeState({ stitch: 'sc', rect: 5, gauge: { stitches: 'x', rows: 2 } });
    expect(r.repaired).toBe(true);
    expect(r.state.rect).toEqual(GAUGE_TAB_INITIAL.rect);
    expect(r.state.gauge).toEqual(GAUGE_TAB_INITIAL.gauge);
    expect(() => gaugeTabResults(r.state, params)).not.toThrow();
    expect(sanitizeGaugeState({ points: 7 }).state.hat).toEqual(GAUGE_TAB_INITIAL.hat);
    const ok = sanitizeGaugeState(GAUGE_TAB_INITIAL);
    expect(ok.repaired).toBe(false);
    expect(ok.state).toBe(GAUGE_TAB_INITIAL);
  });
});
