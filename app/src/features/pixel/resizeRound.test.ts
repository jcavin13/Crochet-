/** Changing the rounds or the yarn of a round grid keeps the picture of every kept round. */
import { describe, expect, it } from 'vitest';
import { paramsFile } from '@/core/params';
import { PIXEL_EXAMPLES, cloneGrid, createRoundGrid, sameAngleSector, type RoundGrid } from '@/core/pixel';
import { replanForParams, resolveParams, updateGridOptions } from './state';

const W = resolveParams('worsted-4_5.0mm');
/** A picture without any symmetry, so a shift by one stitch shows. */
function speckled(rings: number, baseStitch: 'sc' | 'hdc' | 'dc'): RoundGrid {
  const g = createRoundGrid({ rings, mode: 'color', params: W, baseStitch });
  g.cells = g.cells.map((row, r) => row.map((_, s) => ({ kind: 'color', key: (s * s + 3 * r + (s % 7)) % 5 < 2 ? 'B' : 'A' })));
  return g;
}

describe('picture of a round grid when it is planned again', () => {
  it('a round with the same count keeps every stitch, for every count up to 400', () => {
    for (let n = 1; n <= 400; n++) for (let s = 0; s < n; s++) if (sameAngleSector(s, n, n) !== s) throw new Error(`${n}: ${s}`);
  });

  it('keeps rounds of 78, 84 and 108 stitches when rounds are added or taken away', () => {
    const seen = new Set<number>();
    for (const base of ['sc', 'hdc', 'dc'] as const) {
      const g = speckled(13, base);
      for (const rings of [4, 9, 12, 14]) {
        const next = updateGridOptions(g, W, { rings }) as RoundGrid;
        for (let r = 0; r < Math.min(13, rings); r++) {
          expect(next.cells[r].length).toBe(g.cells[r].length);
          expect(next.cells[r], `${base} round ${r + 1}`).toEqual(g.cells[r]);
        }
      }
      g.cells.forEach((row) => seen.add(row.length));
      const back = updateGridOptions(updateGridOptions(g, W, { rings: 14 }), W, { rings: 13 });
      expect(back.cells).toEqual(g.cells);
    }
    for (const n of [78, 84, 108]) expect(seen).toContain(n);
  });

  it('keeps every round whose count is unchanged when the yarn changes, and every example', () => {
    const grids = [speckled(14, 'sc'), speckled(12, 'dc'), ...PIXEL_EXAMPLES.map((e) => e.build()).filter((g) => g.shape === 'round')] as RoundGrid[];
    for (const g of grids) {
      for (const set of paramsFile.sets) {
        const next = replanForParams(cloneGrid(g), resolveParams(set.id)) as RoundGrid;
        next.cells.forEach((row, r) => { if (row.length === g.cells[r].length) expect(row, `${g.title} ${set.id} round ${r + 1}`).toEqual(g.cells[r]); });
      }
    }
  });

  it('maps to another count by angle: never more than half a stitch off, no lean to one side', () => {
    for (const [to, from] of [[84, 78], [78, 84], [66, 60], [24, 12], [12, 24], [108, 72], [91, 78]]) {
      let sum = 0;
      for (let s = 0; s < to; s++) {
        const off = (sameAngleSector(s, to, from) + 0.5) / from - (s + 0.5) / to;
        expect(Math.abs(off) * from).toBeLessThanOrEqual(0.5 + 1e-9);
        // a tie (two old stitches equally near) has to go one way; the rest must balance out
        if (((2 * s + 1) * from) % (2 * to) !== 0) sum += off * from;
      }
      expect(Math.abs(sum / to), `${from} to ${to}`).toBeLessThan(1e-9);
    }
  });
});
