import { describe, expect, it } from 'vitest';
import { compilePattern } from '@/core/notation';
import { paramSetById } from '@/core/params';
import {
  buildRowByRowGuide,
  checkPixelGrid,
  createRectGrid,
  deserializeGrid,
  gridTechnique,
  isDropStitch,
  isValidMosaic,
  mosaicProblems,
  mosaicReason,
  nearestMosaic,
  pixelChartToSvg,
  serializeGrid,
  twoColours,
  writePixelPattern,
  type RectGrid,
} from '.';
import { MOSAIC_KINDS, mosaicCandidate, mosaicFault, mosaicQuality } from './mosaicDesigns';
import { mosaicHeight } from './mosaic';
import { verifyPixelGraph } from './verify';

const params = paramSetById('worsted-4_5.0mm')!;
const palette = [{ key: 'A', name: 'Cream', hex: '#F3E7D3' }, { key: 'B', name: 'Navy', hex: '#2B3A55' }];
const rng = (s: number) => () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) / 16777216; };

/** Top row first, as it looks. */
function picture(rows: string[]): RectGrid {
  const g = createRectGrid({ width: rows[0].length, height: rows.length, mode: 'color', mosaic: true, palette });
  g.cells = [...rows].reverse().map((r) => [...r].map((key) => ({ kind: 'color' as const, key })));
  return g;
}

describe('overlay mosaic rules', () => {
  it('starts empty: the first yarn everywhere, the second only where it has to show', () => {
    const g = createRectGrid({ width: 5, height: 5, mode: 'color', mosaic: true, palette });
    expect(gridTechnique(g)).toBe('rect-mosaic');
    expect(g.cells.map((r) => r.map((c) => (c.kind === 'color' ? c.key : '?')).join(''))).toEqual(['AAAAA', 'BAAAB', 'AAAAA', 'BAAAB', 'AAAAA']);
    expect(isValidMosaic(g)).toBe(true);
    expect(gridTechnique(deserializeGrid(serializeGrid(g)))).toBe('rect-mosaic');
  });

  it('says why a square is refused', () => {
    const g = picture(['AAAAA', 'BBABB', 'AAAAA', 'BBBBB', 'AAAAA']);
    expect(isValidMosaic(g)).toBe(true);
    expect(isDropStitch(g, 4, 2)).toBe(true);
    expect(mosaicReason(g, 0, 2)).toBe('first-row');
    expect(mosaicReason(g, 4, 2)).toBe('last-row');
    expect(mosaicReason(g, 1, 0)).toBe('edge');
    expect(mosaicReason(g, 2, 2)).toBe('above');
    expect(mosaicReason(g, 2, 1)).toBe(null);
    expect(mosaicProblems(picture(['AAAAA', 'BBABB', 'AABAA', 'BBBBB', 'AAAAA'])).map((p) => p.reason).sort()).toEqual(['above', 'below']);
  });

  it('finds the nearest picture that can be crocheted: exact, and never further than any other', () => {
    const rnd = rng(7);
    for (let n = 0; n < 40; n++) {
      const H = 7;
      const g = createRectGrid({ width: 3, height: H, mode: 'color', mosaic: true, palette });
      g.cells = g.cells.map((r) => r.map(() => ({ kind: 'color' as const, key: rnd() < 0.5 ? 'A' : 'B' })));
      const near = nearestMosaic(g);
      expect(isValidMosaic(near.grid)).toBe(true);
      const differs = (a: RectGrid, c: number) => a.cells.filter((row, r) => JSON.stringify(row[c]) !== JSON.stringify(g.cells[r][c])).length;
      expect(near.changed).toBe(differs(near.grid, 0) + differs(near.grid, 1) + differs(near.grid, 2));
      // every valid middle column, by brute force
      let best = Infinity;
      for (let bits = 0; bits < 1 << H; bits++) {
        const t = { ...near.grid, cells: near.grid.cells.map((row, r) => row.map((c, i) => (i === 1 ? { kind: 'color' as const, key: (bits >> r) & 1 ? 'A' : 'B' } : c))) };
        if (isValidMosaic(t)) best = Math.min(best, differs(t, 1));
      }
      expect(differs(near.grid, 1)).toBe(best);
    }
    const valid = picture(['AAAAA', 'BBABB', 'AAAAA', 'BBBBB', 'AAAAA']);
    expect(nearestMosaic(valid)).toEqual({ grid: valid, changed: 0, edge: 0 });
  });

  it('turns many colours into two', () => {
    const cells = [['A', 'C', 'C', 'B']].map((r) => r.map((key) => ({ kind: 'color' as const, key })));
    const two = twoColours(cells, [...palette, { key: 'C', name: 'Red', hex: '#aa0000' }]);
    expect(two.cells[0].map((c) => (c.kind === 'color' ? c.key : '?')).join('')).toBe('ABBB');
    expect(two.palette.map((p) => `${p.key} ${p.name}`)).toEqual(['A Cream', 'B Red']);
  });
});

describe('overlay mosaic pattern', () => {
  it('writes the rows a maker works', () => {
    const g = picture(['AAAAAA', 'BABBBB', 'AAAABA', 'BBBBBB', 'AAAAAA']);
    const { text } = writePixelPattern(g, { params });
    expect(text).toContain('Foundation (A): ch 7.\nRow 1: sc in 2nd ch from hook, sc in next 5 ch. (6)');
    expect(text).toContain('Row 2 (B): do not turn, sc in next st, sc in blo of next 4 sts, sc in next st. (6)');
    expect(text).toContain('Row 4 (B): do not turn, sc in next st, dc in flo of next st 2 rows below, sc in blo of next 3 sts, sc in next st. (6)');
    expect(text).toContain('Row 5 (A): do not turn, sc in next st, sc in blo of next 3 sts, dc in flo of next st 2 rows below, sc in next st. (6)');
    expect(() => writePixelPattern(picture(['AAA', 'BBB', 'AAA', 'ABB', 'AAA']), { params })).toThrow(/cannot be crocheted/);
  });

  it('folds plain stripes into ranges that end on the last row', () => {
    const plain = createRectGrid({ width: 6, height: 10, mode: 'color', mosaic: true, palette });
    const { text } = writePixelPattern(plain, { params });
    expect(text).toContain('Rows 2-8 (even) (B): ');
    expect(text).toContain('Rows 3-9 (odd) (A): ');
    expect(text.trim().split('\n').slice(-2)[0]).toMatch(/^Row 10 \(B\)/);
    expect(verifyPixelGraph(compilePattern(text).pattern!.graph, plain, params).wrongCells).toBe(0);
  });

  it('every kind of design is valid and its pattern gives the picture back, in US and UK terms', () => {
    for (const kind of MOSAIC_KINDS) {
      for (const [seed, width, height] of [[1, 24, 25], [2, 19, 30], [3, 31, 17]]) {
        const g = mosaicCandidate(kind, rng(seed * 977), { width, height, palette });
        expect(isValidMosaic(g), kind).toBe(true);
        for (const terms of ['US', 'UK'] as const) {
          const res = compilePattern(writePixelPattern(g, { params, terms }).text);
          expect(res.diagnostics, kind).toEqual([]);
          expect(verifyPixelGraph(res.pattern!.graph, g, params).wrongCells, `${kind} ${terms}`).toBe(0);
        }
      }
    }
  });

  it('designs meet the rules for a good one: balanced, clear, no stray squares, the same from left and right', () => {
    let off = 0;
    for (const kind of MOSAIC_KINDS) {
      for (let seed = 1; seed <= 8; seed++) {
        const g = mosaicCandidate(kind, rng(seed * 977), { width: 42, height: 41, palette });
        const q = mosaicQuality(g);
        if (mosaicFault(q)) off++;
        expect(q.balance, `${kind} ${seed}`).toBeGreaterThan(0.33);
        expect(q.balance, `${kind} ${seed}`).toBeLessThan(0.67);
        expect(q.stray, `${kind} ${seed}`).toBe(0);
        const rows = g.cells.map((r) => r.map((c) => (c.kind === 'color' ? c.key : '?')).join(''));
        expect(rows, `${kind} ${seed}`).toEqual(rows.map((r) => [...r].reverse().join('')));
      }
    }
    expect(off).toBeLessThanOrEqual(4);
  });

  it('designs fit any size, however small', () => {
    for (const [width, height] of [[4, 5], [5, 60], [60, 5], [12, 13], [60, 61]]) {
      for (const kind of MOSAIC_KINDS) {
        const g = mosaicCandidate(kind, rng(3), { width, height, palette });
        expect([g.width, g.height, isValidMosaic(g)], kind).toEqual([width, mosaicHeight(height), true]);
      }
    }
  });

  it('the check notices a stitch in the wrong place', () => {
    const g = picture(['AAAAAA', 'BABBBB', 'AAAAAA', 'BBBBBB', 'AAAAAA']);
    const { text } = writePixelPattern(g, { params });
    const wrong = (t: string) => verifyPixelGraph(compilePattern(t).pattern!.graph, g, params).wrongCells;
    expect(wrong(text)).toBe(0);
    expect(wrong(text.replace('flo of next st 2 rows below', 'flo of next st 3 rows below'))).toBeGreaterThan(0);
    expect(wrong(text.replace('sc in blo of next 3 sts, dc in flo of next st 2 rows below', 'sc in blo of next 2 sts, dc in flo of next st 2 rows below, sc in blo of next st'))).toBeGreaterThan(0);
    expect(wrong(text.replace('Row 5 (A): do not turn', 'Row 5 (A): ch 1, turn'))).toBeGreaterThan(0);
  });

  it('counts the ends and tails, and warns of nothing else', () => {
    const g = mosaicCandidate('zigzag', rng(5), { width: 24, height: 25, palette });
    const { pattern } = compilePattern(writePixelPattern(g, { params }).text);
    const report = checkPixelGrid(g, params, { pattern: pattern! });
    expect(report.ok).toBe(true);
    expect(report.metrics.estimatedEnds).toBe(50);
    const bare = checkPixelGrid({ ...g, mosaic: undefined, yarnHandling: 'bobbins' }, params, { pattern: pattern! });
    expect(report.metrics.totalYarnMeters - bare.metrics.totalYarnMeters).toBeCloseTo(25 * 0.3, 6);
  });

  it('chart: a mark on each long stitch, every number on the right, one direction', () => {
    const g = picture(['AAAAAA', 'BABBBB', 'AAAABA', 'BBBBBB', 'AAAAAA']);
    const svg = pixelChartToSvg(g, { params });
    expect(svg.match(/class="px-drop"/g)).toHaveLength(2);
    expect(svg).toContain('Every row is a right-side row');
    expect(svg).toContain('Drop-down dc');
    expect(pixelChartToSvg(g, { params, terms: 'UK' })).toContain('Drop-down tr');
    const nums = svg.slice(svg.indexOf('px-nums'), svg.indexOf('px-direction'));
    expect(nums).not.toContain('text-anchor="end"');
    // stitch 1 is at the right edge, where every row starts
    const x = (n: number) => Number(new RegExp(`<text x="([\\d.]+)"[^>]*text-anchor="middle">${n}</text>`).exec(nums)![1]);
    expect(x(1)).toBeGreaterThan(x(2));
    expect(x(5)).toBeGreaterThan(x(6));
    const guide = buildRowByRowGuide(g);
    expect(guide.map((e) => e.direction)).toEqual(Array(5).fill('← (RS)'));
    expect(guide[3].runs).toBe('Navy (B): 1 sc, 1 drop-down dc, 4 sc');
  });
});
