// Yarn carried behind the work, and changing the stitch count of a round grid: numbers worked out
// by hand (audit 2026-12-22 F4, breaks P1, P2 and P5: no test noticed them).
import { describe, expect, it } from 'vitest';
import { paramSetById, stitchParam } from '../params';
import { checkPixelGrid, FLOATED_STRAND_WIDTH_FACTOR } from './checks';
import { createRoundGrid, resizeRoundGrid } from './planner';
import { createRectGrid, type RoundGrid } from './types';

const P = paramSetById('worsted-4_5.0mm')!;
const palette = [{ key: 'A', name: 'White', hex: '#ffffff' }, { key: 'B', name: 'Black', hex: '#000000' }];
const color = (key: string) => ({ kind: 'color' as const, key });

describe('floats', () => {
  it('a float that runs on over the join of a round is measured across the join', () => {
    const g = createRoundGrid({ rings: 6, mode: 'color', params: P, palette, baseStitch: 'sc', yarnHandling: 'floated' });
    const row = g.cells[5];
    expect(row).toHaveLength(36);
    for (let i = 0; i < 36; i++) row[i] = color(i === 2 || i === 4 ? 'B' : 'A');
    // B is worked in stitches 3 and 5: 31 stitches after it to the end of the round, 2 more before it
    const c = checkPixelGrid(g, P);
    expect(c.metrics.longestFloat).toBe(33);
    expect(c.warnings.filter((w) => w.code === 'LONG_FLOAT').map((w) => w.message).join()).toMatch(/33/);
    // in rows there is no join to cross: only the one stitch between the two
    const flat = createRectGrid({ width: 36, height: 1, mode: 'color', palette, baseStitch: 'sc', yarnHandling: 'floated' });
    flat.cells[0] = row.map((x) => ({ ...x }));
    expect(checkPixelGrid(flat, P).metrics.longestFloat).toBe(1);
  });

  it('floated yarn is counted over the other colour\'s stitches only, not over its own', () => {
    const yarn = (yarnHandling: 'floated' | 'bobbins') => {
      const g = createRectGrid({ width: 8, height: 1, mode: 'color', palette, baseStitch: 'sc', yarnHandling });
      g.cells[0] = [...'AABBBAAA'].map(color);
      return new Map(checkPixelGrid(g, P).metrics.yarnByColor.map((y) => [y.key, y.meters]));
    };
    const floated = yarn('floated'), cut = yarn('bobbins');
    // A passes behind the three B stitches; B is one block and floats nowhere
    expect(floated.get('A')! - cut.get('A')!).toBeCloseTo((3 * stitchParam(P, 'sc').width * FLOATED_STRAND_WIDTH_FACTOR) / 1000, 9);
    expect(floated.get('B')! - cut.get('B')!).toBeCloseTo(0, 9);
  });
});

describe('changing how many stitches a round has', () => {
  it('the picture keeps its place around the circle: a half-and-half piece stays half and half', () => {
    const rounds = (baseStitch: 'sc' | 'dc') => createRoundGrid({ rings: 6, mode: 'color', params: P, palette, baseStitch });
    const dc = rounds('dc'), sc: RoundGrid = rounds('sc');
    for (const r of sc.cells) for (let i = 0; i < r.length; i++) r[i] = color(i < r.length / 2 ? 'A' : 'B');
    // the same six rounds in dc: twice as many stitches in each
    const n = resizeRoundGrid({ ...sc, baseStitch: 'dc', plan: dc.plan }, 6, P);
    expect(n.cells.map((r) => r.length)).toEqual(sc.cells.map((r) => 2 * r.length));
    for (const [k, r] of n.cells.entries()) {
      expect(r.map((c) => (c.kind === 'color' ? c.key : '?')).join(''), `round ${k + 1}`).toBe('A'.repeat(r.length / 2) + 'B'.repeat(r.length / 2));
    }
  });
});
