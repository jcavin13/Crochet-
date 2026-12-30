/**
 * The yarn view: every technique is laid out from the design's own cells and stitch sizes, in true
 * proportions, with the drift of solid rounds shown. The painting itself is checked in a browser.
 */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { compilePattern } from '@/core/notation';
import { paramSetById, stitchParam } from '@/core/params';
import { createRectGrid, createRoundGrid, PIXEL_EXAMPLES, writePixelPattern, type PixelGrid } from '@/core/pixel';
import { flatStretch, roundDrift, settleRounds, yarnLayout } from './layout';
import { PREVIEW_IS_A_DRAWING, previewLimits, previewPoints } from './notes';
import { shadeTubes, stitchTubes, tint, VARIANTS } from './stitchArt';
import { readOpenViews, YarnPicture, YarnWords } from './YarnPreview';

const P = paramSetById('worsted-4_5.0mm')!;
const PAL = [{ key: 'A', name: 'Cream', hex: '#f2e6cf' }, { key: 'B', name: 'Teal', hex: '#1f7a78' }];

function lay(grid: PixelGrid, params = P) {
  const w = writePixelPattern(grid, { params });
  const pattern = compilePattern(w.text).pattern!;
  return { layout: yarnLayout({ grid, params, pattern, effectivePlan: w.effectivePlan, plain: '#777777' }), pattern, plan: w.effectivePlan };
}
const count = (xs: string[]) => xs.reduce<Record<string, number>>((m, x) => ({ ...m, [x]: (m[x] ?? 0) + 1 }), {});

describe('yarn view layout', () => {
  it.each(PIXEL_EXAMPLES.map((e) => [e.id, e] as const))('lays out %s with every stitch inside the drawing', (_id, ex) => {
    const params = paramSetById(ex.paramsId) ?? P;
    const { layout } = lay(ex.build(), params);
    expect(layout.stitches.length).toBeGreaterThan(20);
    for (const s of layout.stitches) {
      expect([s.x, s.y, s.turn, s.foot, s.stretch].every(Number.isFinite)).toBe(true);
      expect(s.x).toBeGreaterThanOrEqual(layout.x0);
      expect(s.x).toBeLessThanOrEqual(layout.x1);
      expect(s.y).toBeGreaterThanOrEqual(layout.y0);
      expect(s.y).toBeLessThanOrEqual(layout.y1 + 1e-9);
    }
  });

  it('draws flat dc 1.9 times as tall as wide, each cell in its own colour and place', () => {
    const grid = createRectGrid({ width: 10, height: 10, mode: 'color', baseStitch: 'dc', palette: PAL });
    grid.cells[2][3] = { kind: 'color', key: 'B' };
    const st = stitchParam(P, 'dc');
    expect(flatStretch(grid, P)).toBeCloseTo(st.height / st.width, 6);
    expect(flatStretch(grid, P)).toBeCloseTo(1.9, 2);
    const teal = lay(grid).layout.stitches.filter((s) => s.color === PAL[1].hex);
    expect(teal).toHaveLength(1);
    expect(teal[0].x).toBeCloseTo(3.5 * st.width, 6);
    expect(teal[0].y).toBeCloseTo(3 * st.height, 6);
    expect(previewPoints(grid, P, 0).join(' ')).toContain('1.9 times as tall');
  });

  it('gives solid rounds the colours of the written pattern, stitch for stitch', () => {
    const grid = createRoundGrid({ rings: 7, mode: 'color', baseStitch: 'sc', palette: PAL, params: P });
    grid.cells = grid.cells.map((row) => row.map((_, i) => ({ kind: 'color' as const, key: i < row.length / 3 ? 'B' : 'A' })));
    const { layout } = lay(grid);
    const cells = grid.cells.flat().map((c) => (c.kind === 'color' && c.key === 'B' ? PAL[1].hex : PAL[0].hex));
    expect(count(layout.stitches.map((s) => s.color))).toEqual(count(cells));
  });

  it('shows the drift of solid rounds instead of hiding it, and says so', () => {
    const grid = createRoundGrid({ rings: 7, mode: 'color', baseStitch: 'sc', palette: PAL, params: P, leanRemedy: 'none' });
    const { layout, pattern } = lay(grid);
    const drift = roundDrift(settleRounds(pattern.graph, 7), grid).map(Math.abs);
    expect(drift[0]).toBeLessThan(1e-9);
    // docs/issues.md: about 0.9 cell by round 7
    expect(drift[6]).toBeGreaterThan(0.7);
    expect(drift[6]).toBeLessThan(1);
    expect(Math.abs(layout.driftCells)).toBeCloseTo(Math.max(...drift), 9);
    expect(previewPoints(grid, P, layout.driftCells).join(' ')).toContain('turns a little against the grid');
  });

  it('stands the spokes of round filet over each other: no drift', () => {
    const grid = createRoundGrid({ rings: 6, mode: 'filet', baseStitch: 'dc', palette: PAL, params: P });
    expect(lay(grid).layout.driftCells).toBe(0);
  });

  it('draws the chains of open filet squares and none for filled ones', () => {
    const grid = createRectGrid({ width: 5, height: 5, mode: 'filet', palette: PAL });
    const chains = (g: PixelGrid) => { const l = lay(g).layout; return l.stitches.filter((s) => l.arts[s.art].kind === 'chain').length; };
    const open = { ...grid, cells: grid.cells.map((r) => r.map(() => ({ kind: 'filet' as const, filled: false }))) };
    const one = { ...open, cells: open.cells.map((r, i) => r.map((c, j) => (i === 2 && j === 2 ? { kind: 'filet' as const, filled: true } : c))) };
    expect(chains(open) - chains(one)).toBe((grid.filetMeshWidth ?? 3) - 1);
  });
});

describe('yarn view pictures and words', () => {
  it('shades every kind of stitch used by the examples into a picture with yarn in it', () => {
    const seen = new Set<string>();
    for (const ex of PIXEL_EXAMPLES) {
      for (const art of lay(ex.build(), paramSetById(ex.paramsId) ?? P).layout.arts) {
        const id = `${art.kind}${art.loop}${art.front}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const s = shadeTubes(stitchTubes(art, 0.25 * art.pitch, VARIANTS - 1), art, 0.25 * art.pitch, 3);
        const px = tint(s, '#1f7a78');
        expect(px.length, id).toBe(4 * s.w * s.h);
        expect(px.some((v, i) => i % 4 === 3 && v > 200), id).toBe(true);
      }
    }
    expect(seen.size).toBeGreaterThan(5);
  });

  it('says that it is a drawing and names what is left out', () => {
    for (const ex of PIXEL_EXAMPLES) expect(previewLimits(ex.build()).join(' ')).toContain('not worked out here');
    const grid = PIXEL_EXAMPLES[0].build();
    const { layout } = lay(grid);
    const words = renderToStaticMarkup(<YarnWords grid={grid} params={P} layout={layout} />);
    expect(words).toContain(PREVIEW_IS_A_DRAWING);
    expect(words).toContain('What it leaves out');
    for (const t of previewLimits(grid)) expect(words).toContain(t);
    expect(renderToStaticMarkup(<YarnPicture layout={layout} params={P} title="Fox" />)).toContain('aria-label="Fox, drawn as crocheted fabric"');
  });

  it('reads a missing or odd stored setting as not set', () => {
    for (const odd of [undefined, null, 7, 'x', [], { side: 'no' }]) expect(readOpenViews(odd)).toEqual({});
    expect(readOpenViews({ side: false, old: 1 })).toEqual({ side: false });
    expect(readOpenViews({ side: true, under: true, room: false })).toEqual({ side: true, under: true, room: false });
  });
});
