/**
 * M14: circles joined at picots, with small picot fillers in the gaps (square packing: four
 * circles round a gap; hex packing: three in a triangle). Opt-in through `options.fillerJoins:
 * 'picots'` on a circle-family tiling with join as you go; without it the text is what it was.
 */
import { describe, expect, it } from 'vitest';
import { blanketParams } from '../../blanket';
import { designMotif } from '../design';
import { MOTIF_PRESETS, presetById } from '../presets';
import type { MotifDesign } from '../types';
import { DEFAULT_SPEC, checkProject, planLayout, type LayoutSpec } from '.';

const W = blanketParams('worsted-4_5.0mm');
type Named = MotifDesign & { id: string };
const mk = (id: string): Named => ({ ...designMotif(presetById(id)!.spec, W), id });
const c8 = mk('picot-circle-8'), f4 = mk('picot-filler-4'), c24 = mk('picot-circle-24'), f3 = mk('picot-filler-3');

const specOf = (tiling: 'circle-square' | 'circle-hex', main: Named, fill: Named, picots: boolean): LayoutSpec => ({
  ...DEFAULT_SPEC, name: 'x', tiling, region: { kind: 'rect', cols: 3, rows: 3 },
  options: { fillers: true, ...(picots ? { fillerJoins: 'picots' as const } : {}) },
  kinds: { C: { designs: [{ id: main.id, weight: 1, colorways: [] }], blocks: 'checkerboard' }, F: { designs: [{ id: fill.id, weight: 1, colorways: [] }], blocks: 'checkerboard' } },
  join: { method: 'jayg', color: 'E' }, border: { enabled: false, rounds: [] },
});

describe('picot presets (generator 3)', () => {
  it('are new ids, flat, and the fillers fit their gaps', () => {
    for (const id of ['picot-circle-8', 'picot-filler-4', 'picot-circle-24', 'picot-filler-3']) {
      expect(MOTIF_PRESETS.filter((p) => p.id === id)).toHaveLength(1);
      expect(presetById(id)!.spec.gen).toBe(3);
    }
    for (const d of [c8, f4, c24, f3]) expect(d.flat).toBe(true);
    const dia = (d: MotifDesign) => 2 * d.edge.circumradiusMm;
    // four circles round a square gap: the gap is (√2 − 1)·D; three in a triangle: (2/√3 − 1)·D
    expect(dia(f4) / ((Math.SQRT2 - 1) * dia(c8))).toBeGreaterThan(0.8);
    expect(dia(f4) / ((Math.SQRT2 - 1) * dia(c8))).toBeLessThan(1.05);
    expect(dia(f3) / ((2 / Math.sqrt(3) - 1) * dia(c24))).toBeGreaterThan(0.9);
    expect(dia(f3) / ((2 / Math.sqrt(3) - 1) * dia(c24))).toBeLessThan(1.05);
  });
});

describe('circles and fillers joined at picots', () => {
  it('square packing: 9 circles + 4 fillers compile, every join at a picot, nothing in words', () => {
    const plan = planLayout(specOf('circle-square', c8, f4, true), [c8, f4], W);
    expect(plan.slots).toHaveLength(13);
    const c = checkProject(plan, { params: W, noFlatness: true });
    expect(c.status).toBe('ok');
    expect(c.emit.fallbacks).toEqual([]);
    expect(c.diagnostics.filter((d) => d.severity === 'error' || d.code === 'W_JOIN_LOOP')).toEqual([]);
    expect(c.text).toMatch(/picot \d+ to picot \d+/);
  });

  it('hex packing: circles + triangle fillers compile, nothing in words', () => {
    const plan = planLayout(specOf('circle-hex', c24, f3, true), [c24, f3], W);
    expect(plan.slots.length).toBeGreaterThan(9);
    const c = checkProject(plan, { params: W, noFlatness: true });
    expect(c.status).toBe('ok');
    expect(c.emit.fallbacks).toEqual([]);
    expect(c.diagnostics.filter((d) => d.severity === 'error' || d.code === 'W_JOIN_LOOP')).toEqual([]);
    expect(c.text).toMatch(/picot \d+ to picot \d+/);
  });

  it('without the option: no hex fillers, no picot joins (saved layouts keep their text)', () => {
    expect(planLayout(specOf('circle-hex', c24, f3, false), [c24, f3], W).slots).toHaveLength(9);
    const sq = checkProject(planLayout(specOf('circle-square', c8, f4, false), [c8, f4], W), { params: W, noFlatness: true });
    expect(sq.text).not.toMatch(/picot \d+ to picot/);
  });

});
