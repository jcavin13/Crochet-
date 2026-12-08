// Saved Shape-tab state: a design saved before the loop options loads unchanged and generates the
// same pattern; the new fields are optional and only passed on when set.
import { describe, expect, it } from 'vitest';
import { paramSetById } from '@/core/params';
import { presetProfile, revolve, startCountFor } from '@/core/amigurumi';
import { INITIAL, fromPreset, remapAnchors, revolveOptionsOf, type ShapeState } from './shapeState';
import type { LoopMark } from '@/core/amigurumi';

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

describe('loop rounds on control points when points are added or removed', () => {
  const pts = fromPreset('cylinder').points; // (0,0) (30,0 corner) (30,80)
  const marks: LoopMark[] = [
    { at: { point: 1 }, loop: 'blo', use: 'fold' },
    { at: { point: 2 }, loop: 'blo', use: 'ridge' },
    { at: { t: 0.5 }, loop: 'flo', use: 'texture' },
    { from: 9, loop: 'blo', use: 'fold' },
  ];
  it('a point inserted before them moves their indices up; after them, nothing changes', () => {
    const ins = [pts[0], { r: 15, z: 0 }, pts[1], pts[2]];
    expect(remapAnchors(marks, pts, ins, false)!.map((m) => m.at)).toEqual([{ point: 2 }, { point: 3 }, { t: 0.5 }, undefined]);
    const after = [...pts, { r: 20, z: 90 }];
    expect(remapAnchors(marks, pts, after, false)!.map((m) => m.at)).toEqual([{ point: 1 }, { point: 2 }, { t: 0.5 }, undefined]);
  });
  it('the removed point keeps its place as a fraction of the old outline', () => {
    const del = [pts[0], pts[2]];
    const out = remapAnchors(marks, pts, del, false)!;
    expect(out[0].at).toEqual({ t: 30 / 110 });
    expect(out[1].at).toEqual({ point: 1 });
    expect(out[3]).toBe(marks[3]);
  });
  it('dragging a point, or marks by round number only, change nothing', () => {
    expect(remapAnchors(marks, pts, pts.map((p, i) => (i === 1 ? { ...p, r: 35 } : p)), false)).toBe(marks);
    const legacy: LoopMark[] = [{ from: 9, loop: 'blo', use: 'fold' }];
    expect(remapAnchors(legacy, pts, [pts[0], pts[2]], false)).toBe(legacy);
    expect(remapAnchors(undefined, pts, [pts[0], pts[2]], false)).toBeUndefined();
  });
  it('a saved state with anchored loop rounds and a skirt generates the skirt', () => {
    const st: ShapeState = { ...OLD_SAVED, loops: [{ at: { t: 0.6 }, loop: 'blo', use: 'ridge', for: 'skirt', part: { kind: 'skirt', lengthMm: 30, flareDeg: 30, down: true, edge: 'plain' } }] };
    const r = revolve(revolveOptionsOf(st, worsted, 'T'));
    expect(r.parts).toHaveLength(1);
    expect(r.text).toMatch(/^piece Skirt:$/m);
  });
});
