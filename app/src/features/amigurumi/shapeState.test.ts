// Saved Shape-tab state: a design saved before the loop options loads unchanged and generates the
// same pattern; the new fields are optional and only passed on when set.
import { describe, expect, it } from 'vitest';
import { paramSetById } from '@/core/params';
import { presetProfile, revolve, startCountFor } from '@/core/amigurumi';
import { INITIAL, fromPreset, revolveOptionsOf, type ShapeState } from './shapeState';

const worsted = paramSetById('worsted-4_5.0mm')!;

/** A state as saved before the loop options existed (no loops / loopHeight / cornerDeg keys). */
const OLD_SAVED = JSON.parse(JSON.stringify({
  ...fromPreset('cylinder'), stitch: 'sc', paramsId: '', stagger: true, repeat: false, crisp: true, snap: true,
  gauge: { mode: 'nominal', sts5: 0, rnds5: 0, flat: 0, tubeSts: 0, tubeCm: 0, band: false },
})) as ShapeState;

/** What ShapeTab passed to revolve() before the loop options (copied from the old component). */
const oldOptions = (st: ShapeState, title: string) => ({
  profile: { points: st.points, smooth: st.smooth, ends: st.ends }, params: worsted, stitch: st.stitch, stagger: st.stagger,
  crispCorners: st.crisp, repeat: st.repeat ? startCountFor(worsted, st.stitch) : 1, title,
});

describe('amigurumi saved state', () => {
  it('the initial state has no loop fields (the saved shape is unchanged)', () => {
    expect(Object.keys(INITIAL).sort()).toEqual(['crisp', 'custom', 'ends', 'paramsId', 'points', 'preset', 'repeat', 'smooth', 'snap', 'stagger', 'stitch'].filter((k) => k in INITIAL).sort());
    expect('loops' in INITIAL || 'loopHeight' in INITIAL || 'cornerDeg' in INITIAL).toBe(false);
  });

  it('an old saved design gives the same options and byte-identical text', () => {
    for (const st of [OLD_SAVED, INITIAL, { ...OLD_SAVED, repeat: true, stagger: false, stitch: 'hdc' as const }, { ...OLD_SAVED, crisp: false }]) {
      const o = revolveOptionsOf(st, worsted, 'T');
      expect(o).toEqual(oldOptions(st, 'T'));
      expect(revolve(o).text).toBe(revolve(oldOptions(st, 'T')).text);
    }
  });

  it('defaults written back by the controls are dropped again (1 = no height adjustment, 45° corners, no marks)', () => {
    const o = revolveOptionsOf({ ...OLD_SAVED, loops: [], loopHeight: 1, cornerDeg: 45 }, worsted, 'T');
    expect(o).toEqual(oldOptions(OLD_SAVED, 'T'));
  });

  it('marks pass through and change the text', () => {
    const st: ShapeState = { ...OLD_SAVED, loops: [{ from: 9, loop: 'blo', use: 'ridge', for: 'brim' }], loopHeight: 1.1 };
    const o = revolveOptionsOf(st, worsted, 'T');
    expect(o.loops).toEqual(st.loops);
    expect(o.loopHeight).toBe(1.1);
    expect(revolve(o).text).toMatch(/stay free for brim/);
    expect(revolve(o).text).not.toBe(revolve(oldOptions(OLD_SAVED, 'T')).text);
    expect(presetProfile('cylinder').points).toEqual(OLD_SAVED.points);
  });
});
