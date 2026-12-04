import { describe, expect, it } from 'vitest';
import { STITCHY_LABEL, bandMarks, markElements, type Stitchy } from './texture';
import { cutEdges, partShape } from './part';

describe('motif drawing', () => {
  it('every look draws at most four elements per band, and something at hatch and full', () => {
    for (const s of Object.keys(STITCHY_LABEL) as Stitchy[]) {
      for (const n of [0, 3, 4, 6, 8]) {
        for (const lod of ['hatch', 'full'] as const) {
          const m = bandMarks({ rInner: 20, rOuter: 31, n, stitchy: s }, lod, 0.4);
          expect(markElements(m)).toBeGreaterThan(0);
          expect(markElements(m)).toBeLessThanOrEqual(4);
        }
        expect(markElements(bandMarks({ rInner: 20, rOuter: 31, n, stitchy: s }, 'flat'))).toBe(0);
      }
    }
  });
  it('granny and mesh look different (gaps vs a grid of holes)', () => {
    const g = bandMarks({ rInner: 20, rOuter: 31, n: 4, stitchy: 'granny' }, 'hatch', 0.4);
    const m = bandMarks({ rInner: 20, rOuter: 31, n: 4, stitchy: 'mesh' }, 'hatch', 0.4);
    const holes = (d: string) => d.split('M').length - 1;
    expect(holes(m.holes)).toBeGreaterThan(holes(g.holes));
  });
  it('part pieces: half hexagon = trapezoid with one cut edge, half square = triangle, quarter square = two cuts', () => {
    const hh = partShape(6, 50, 'half')!;
    expect(hh.poly.length).toBe(4);
    expect(cutEdges(hh.poly, 6, 50, (hh.rotate * Math.PI) / 180).length).toBe(1);
    // the cut edge at the bottom: both cut ends at y ≈ 0, the rest above
    expect(Math.max(...hh.poly.map((p) => p[1]))).toBeLessThan(1e-6);
    const hs = partShape(4, 50, 'half')!;
    expect(hs.poly.length).toBe(3);
    expect(cutEdges(hs.poly, 4, 50, (hs.rotate * Math.PI) / 180).length).toBe(1);
    const q = partShape(4, 50, 'quarter')!;
    expect(cutEdges(q.poly, 4, 50, (q.rotate * Math.PI) / 180).length).toBe(2);
    expect(partShape(8, 50, 'half')!.poly.length).toBe(5);
    expect(partShape(3, 50, 'half')).toBeNull();
    expect(partShape(6, 50, 'quarter')).toBeNull();
  });
});
