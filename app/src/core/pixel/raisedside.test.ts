// A bobble stands out on the side away from the maker; the pattern has to say which rows need pushing
// through (audit D6, 2026-12-22).
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramSetById } from '../params';
import { createRectGrid, createRoundGrid, writePixelPattern } from '.';
import type { PixelStitchKind, RectGrid } from './types';

const P = paramSetById('worsted-4_5.0mm')!;
const relief = (baseStitch: 'sc' | 'dc', rows: number[], kind: PixelStitchKind = 'bobble'): RectGrid => {
  const g = createRectGrid({ width: 7, height: 6, mode: 'stitch', baseStitch });
  for (const r of rows) g.cells[r][3] = { kind: 'stitch', stitch: kind };
  return g;
};
const notes = (t: string) => t.split('\n').find((l) => l.startsWith('notes:'))!;
const written = (g: Parameters<typeof writePixelPattern>[0], terms: 'US' | 'UK' = 'US') => {
  const t = writePixelPattern(g, { params: P, terms }).text;
  expect(compilePattern(t).diagnostics.filter((d) => d.severity === 'error'), t).toEqual([]);
  return t;
};

describe('relief patterns say which side the raised stitches show on', () => {
  it('names the right-side rows whose bobbles are pushed through', () => {
    const t = written(relief('dc', [1, 2, 4]));
    expect(notes(t)).toContain('The bobbles should stand out on the right side.');
    const asked = /in (?:Row|Rows) ([\d, and]+), worked with the right side facing you/.exec(notes(t))![1].match(/\d+/g)!.map(Number);
    const right = t.split('\n').flatMap((l) => {
      const m = /^Rows? (\d+)(?:-(\d+))?:.*bobble/.exec(l);
      return m ? Array.from({ length: Number(m[2] ?? m[1]) - Number(m[1]) + 1 }, (_, i) => Number(m[1]) + i) : [];
    }).filter((n) => n % 2 === 1);
    expect(asked).toEqual(right);
    expect(right.length).toBeGreaterThan(0);
  });
  it('says so when every bobble falls on a wrong-side row', () => {
    const t = written(relief('sc', [1, 2, 4]));
    expect(notes(t)).toContain('They do so by themselves here, as they are all worked with the wrong side facing you.');
    expect(notes(t)).not.toContain('push each');
  });
  it('has the popcorns of the other rows pushed through', () => {
    expect(notes(written(relief('sc', [1, 2], 'popcorn')))).toContain('A popcorn pops out on the side facing you, so all the rows with popcorns here are worked with the wrong side facing you: push each one through');
  });
  it('has every bobble of a round piece pushed through, in both terms', () => {
    const g = createRoundGrid({ rings: 5, mode: 'stitch', params: P });
    g.cells[2][1] = { kind: 'stitch', stitch: 'bobble' };
    for (const terms of ['US', 'UK'] as const) expect(notes(written(g, terms))).toContain('so push each one through to the front as you make it.');
  });
  it('says nothing about sides without raised stitches', () => {
    expect(notes(written(relief('dc', [1], 'fp')))).not.toContain('stand out');
  });
});
