/** Stamps and borders: well-formed drawings, whole on the grid, even repeats, matching corners, clean patterns. */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { compilePattern } from '@/core/notation';
import { paramSetById } from '@/core/params';
import { PIXEL_TECHNIQUES, cellEqual, createRectGrid, createRoundGrid, defaultCell, writePixelPattern, type PixelGrid, type RoundGrid } from '@/core/pixel';
import { PixelEditor } from './PixelEditor';
import { regionSquares } from './parts';
import {
  BORDER_STAMPS,
  PICTURE_STAMPS,
  STAMPS,
  borderRunsEvenly,
  bordersFor,
  countsAround,
  placeBorder,
  placeStamp,
  stampAt,
  stampPart,
  stampRegions,
  stampStretch,
  type StampLayout,
} from './stamps';
import { initialPixelState, migratePixelState, switchTechnique, type PixelEditorState } from './state';

const W = paramSetById('worsted-4_5.0mm')!;
const NO_FLIP = { x: false, y: false };
const with_ = (grid: PixelGrid, patch: Partial<PixelEditorState> = {}): PixelEditorState => ({ ...initialPixelState(), grid, ...patch });
const flat = (width = 24, height = 20, mode: PixelGrid['mode'] = 'color') => createRectGrid({ width, height, mode });
const round = (rings = 12, mode: PixelGrid['mode'] = 'color') => createRoundGrid({ rings, mode, params: W });
const stamp = (id: string) => PICTURE_STAMPS.find((s) => s.id === id)!;
const isGround = (g: PixelGrid, r: number, c: number) => cellEqual(g.cells[r][c], defaultCell(g.mode, g.palette));
/** Drawn picture, top row first: '#' where it is not background. */
const draw = (g: PixelGrid) => [...g.cells].reverse().map((row, i) => row.map((_, c) => (isGround(g, g.cells.length - 1 - i, c) ? '.' : '#')).join(''));

describe('the drawings', () => {
  it('are proper grids with unique names, trimmed to the picture', () => {
    expect(new Set(STAMPS.map((s) => s.id)).size).toBe(STAMPS.length);
    expect(new Set(STAMPS.map((s) => s.name)).size).toBe(STAMPS.length);
    for (const s of PICTURE_STAMPS) {
      const w = s.rows[0].length;
      expect(s.rows.every((r) => r.length === w && /^[.123]+$/.test(r)), s.id).toBe(true);
      expect(s.rows[0], s.id).toMatch(/[123]/);
      expect(s.rows[s.rows.length - 1], s.id).toMatch(/[123]/);
      expect(s.rows.some((r) => r[0] !== '.') && s.rows.some((r) => r[w - 1] !== '.'), s.id).toBe(true);
    }
    for (const g of ['hearts', 'stars', 'flowers', 'cats'] as const) expect(PICTURE_STAMPS.filter((s) => s.group === g).length).toBeGreaterThan(2);
  });
});

describe('stamping', () => {
  it('uses the chosen colour, and the next palette colours for details', () => {
    const palette = ['A', 'B', 'C', 'D'].map((key, i) => ({ key, name: key, hex: `#${i}${i}${i}${i}${i}${i}` }));
    const g = createRectGrid({ width: 9, height: 12, mode: 'color', palette });
    const s = with_(g, { activeColorKey: 'C' });
    const part = stampPart(stamp('flower-stem'), s, W, NO_FLIP);
    const next = placeStamp(s, part, stampRegions(g, part, null, { kind: 'one' }));
    const keys = (r: number) => next.cells[r].map((c) => (c.kind === 'color' ? c.key : '?')).join('');
    expect(keys(8)).toBe('ACCCBCCCA'); // petals C, centre B
    expect(keys(0)).toBe('AAAADAAAA'); // stem D
    // two colours only: the centre is a hole in the background colour, the stem in the chosen one
    const two = with_(createRectGrid({ width: 9, height: 12, mode: 'color', palette: palette.slice(0, 2) }), { activeColorKey: 'B' });
    const p2 = stampPart(stamp('flower-stem'), two, W, NO_FLIP);
    const n2 = placeStamp(two, p2, stampRegions(two.grid, p2, null, { kind: 'one' }));
    expect(n2.cells[8].map((c) => (c.kind === 'color' ? c.key : '?')).join('')).toBe('ABBBABBBA');
    expect(n2.cells[0][4]).toEqual({ kind: 'color', key: 'B' });
  });

  it('works in every technique and still makes a clean pattern', () => {
    for (const t of PIXEL_TECHNIQUES) {
      const s = with_(switchTechnique(flat(24, 24), t, W), { activeStitch: 'bobble' });
      const part = stampPart(stamp('heart-7'), s, W, NO_FLIP);
      const regions = stampRegions(s.grid, part, null, { kind: 'one' });
      expect(regions.length, t).toBe(1);
      const lit = (g: PixelGrid) => g.cells.flat().filter((c) => !cellEqual(c, defaultCell(g.mode, g.palette))).length;
      // an empty mosaic shows its second yarn at both edges of every second row: 12 of its 25 rows
      const before = t === 'rect-mosaic' ? 2 * 12 : 0;
      expect(lit(s.grid), t).toBe(before);
      expect(lit(placeStamp(s, part, regions)), t).toBe(before + 27 * stampStretch(s.grid, W));
      // as the page puts it down: mosaic then changes the squares it cannot show, here 6 that it fills in
      const { grid: next, changed } = stampAt(s, part, null, { kind: 'one' });
      expect(changed, t).toBe(t === 'rect-mosaic' ? 6 : 0);
      expect(lit(next), t).toBe(before + 27 * stampStretch(s.grid, W) + changed);
      const { diagnostics } = compilePattern(writePixelPattern(next, { params: W }).text);
      expect(diagnostics.filter((d) => d.severity === 'error'), t).toEqual([]);
    }
  });

  it('takes two stitches across on tall stitches, so a heart is not stretched', () => {
    expect(stampStretch(flat(), W)).toBe(1);
    expect(stampStretch(createRectGrid({ width: 20, height: 20, mode: 'stitch', baseStitch: 'dc' }), W)).toBe(2);
    expect(stampStretch(flat(20, 20, 'filet'), W)).toBe(1);
  });

  it('stays whole on the grid wherever the pointer is, and flips', () => {
    const g = flat(10, 8);
    const s = with_(g);
    const part = stampPart(stamp('heart-5'), s, W, { x: false, y: true });
    for (const [row, col] of [[0, 0], [8, 10], [-1, 11], [4, 5]]) {
      const [region] = stampRegions(g, part, { shape: 'rect', row, col }, { kind: 'one' });
      expect(regionSquares(g, region)).toHaveLength(25);
    }
    const next = placeStamp(s, part, stampRegions(g, part, { shape: 'rect', row: 0, col: 0 }, { kind: 'one' }));
    expect(draw(next).slice(-5).map((r) => r.slice(0, 5))).toEqual(['..#..', '.###.', '#####', '#####', '.#.#.']);
    expect(stampRegions(flat(6, 6), stampPart(stamp('cat-sitting'), s, W, NO_FLIP), null, { kind: 'one' })).toEqual([]);
  });

  it('repeats across a flat grid with the chosen space between, only whole stamps', () => {
    const g = flat(20, 13);
    const part = stampPart(stamp('heart-5'), with_(g), W, NO_FLIP);
    for (const gap of [0, 1, 4]) {
      const layout: StampLayout = { kind: 'across', gap };
      const at = { shape: 'rect' as const, row: 6, col: 8 };
      const regions = stampRegions(g, part, at, layout);
      const squares = regions.flatMap((r) => regionSquares(g, r)).map(String);
      expect(squares.length).toBe(regions.length * 25);
      expect(new Set(squares).size).toBe(squares.length); // no overlap
      expect(regions).toContainEqual(stampRegions(g, part, at, { kind: 'one' })[0]);
      const cols = [...new Set(regions.map((r) => (r.pos.shape === 'rect' ? r.pos.col : -1)))].sort((a, b) => a - b);
      for (let i = 1; i < cols.length; i++) expect(cols[i] - cols[i - 1]).toBe(5 + gap);
    }
  });

  it('symmetry repeats a stamp as it does paint', () => {
    const g = flat(20, 20);
    const s = with_(g, { rectSymmetry: 'mirror-xy' });
    const part = stampPart(stamp('heart-5'), s, W, NO_FLIP);
    const next = placeStamp(s, part, stampRegions(g, part, { shape: 'rect', row: 3, col: 3 }, { kind: 'one' }));
    const d = draw(next);
    expect(d.join('').split('#').length - 1).toBe(16 * 4);
    expect(d).toEqual([...d].reverse());
  });
});

describe('stamps around a round grid', () => {
  it('offers only counts that every covered round divides by, and the copies are identical', () => {
    for (const g of [round(), round(8), createRoundGrid({ rings: 9, mode: 'filet', params: W }), createRoundGrid({ rings: 8, mode: 'stitch', params: W, startSectors: 12 })]) {
      const s = with_(g, { activeStitch: 'bobble' });
      for (const id of ['heart-5', 'flower-7', 'cat-walking']) {
        const part = stampPart(stamp(id), s, W, NO_FLIP);
        const [w, h] = [part.rows[0].length, part.rows.length];
        for (const n of countsAround(g, w, h)) {
          for (const ring of [0, 3, g.rings]) {
            const regions = stampRegions(g, part, { shape: 'round', ring, turn: 0.137 }, { kind: 'around', count: n });
            expect(regions).toHaveLength(n);
            const all = regions.flatMap((r) => regionSquares(g, r)).map(String);
            expect(all.length).toBe(n * w * h);
            expect(new Set(all).size, `${id} ${n}`).toBe(all.length);
            const next = placeStamp(s, part, regions) as RoundGrid;
            for (const row of next.cells) {
              if (row.some((c) => !cellEqual(c, defaultCell(g.mode, g.palette)))) {
                expect(row.length % n).toBe(0);
                const step = row.length / n;
                expect(row.every((c, i) => cellEqual(c, row[(i + step) % row.length]))).toBe(true);
              }
            }
          }
        }
      }
    }
    expect(countsAround(round(), 5, 5)).toEqual([2, 3, 6]);
    expect(countsAround(round(4), 13, 8)).toEqual([]);
  });

  it('moves out to the first rounds a stamp fits, and says no when there are none', () => {
    const g = round(12);
    const part = stampPart(stamp('heart-7'), with_(g), W, NO_FLIP);
    const [one] = stampRegions(g, part, { shape: 'round', ring: 0, turn: 0 }, { kind: 'one' });
    expect(one.pos).toMatchObject({ ring: 1 }); // round 2 has 12 stitches, round 1 only 6
    const six = stampRegions(g, part, { shape: 'round', ring: 0, turn: 0 }, { kind: 'around', count: 6 });
    expect(six).toEqual([]); // 6 × 8 stitches need round 8 and five more above it
    expect(stampRegions(round(4), part, null, { kind: 'one' })).toEqual([]);
  });
});

describe('borders', () => {
  it('turn all four corners alike on every size, and say when the repeat does not come out even', () => {
    for (const b of BORDER_STAMPS) {
      for (let w = 4; w <= 42; w += 1) {
        for (const h of [7, 8, 9, 10, 21, 42]) {
          const s = with_(flat(w, h));
          const { grid, note } = placeBorder(s, b);
          if (Math.min(w, h) <= 2 * b.depth) {
            expect(grid).toBe(s.grid);
            expect(note).toMatch(/too small/);
            continue;
          }
          const d = draw(grid);
          expect(d, b.id).toEqual([...d].reverse());
          expect(d, b.id).toEqual(d.map((r) => [...r].reverse().join('')));
          expect(!note, `${b.id} ${w}×${h}`).toBe(borderRunsEvenly(b, w) && borderRunsEvenly(b, h));
          // nothing inside the border is touched
          for (let r = b.depth; r < h - b.depth; r++) for (let c = b.depth; c < w - b.depth; c++) expect(isGround(grid, r, c)).toBe(true);
        }
      }
    }
  });

  it('runs evenly on the sizes the note names', () => {
    for (const b of BORDER_STAMPS) {
      for (let w = 12; w <= 42; w++) {
        const { note } = placeBorder(with_(flat(w, 21)), b);
        const wide = note?.match(/(\d+)(?: or (\d+))? squares wide/);
        for (const l of wide?.slice(1).filter(Boolean) ?? []) expect(borderRunsEvenly(b, Number(l)), `${b.id} ${l}`).toBe(true);
        if (note) expect(note).toMatch(/It does at \d+/);
      }
    }
    // one plain example, checked by eye: dots on 9 and on 8 squares
    const dots = BORDER_STAMPS.find((b) => b.id === 'border-dots')!;
    expect(draw(placeBorder(with_(flat(9, 9)), dots).grid)[0]).toBe('#.#.#.#.#');
    expect(draw(placeBorder(with_(flat(8, 9)), dots).grid)[0]).toBe('#.#..#.#');
  });

  it('on a round grid offers only borders the counts allow, even all the way round', () => {
    for (const rings of [5, 8, 11, 12]) {
      const g = round(rings);
      const offered = bordersFor(g);
      expect(offered.map((b) => b.id)).toContain('border-line');
      expect(offered.map((b) => b.id)).not.toContain('border-zigzag');
      for (const b of offered) {
        const row = placeBorder(with_(g), b).grid.cells[rings - 1];
        expect(row.length % b.every).toBe(0);
        expect(row.every((c, i) => cellEqual(c, row[(i + b.every) % row.length]))).toBe(true);
      }
    }
    expect(bordersFor(round(12)).some((b) => b.id === 'border-dashes')).toBe(true); // 72 stitches
    expect(bordersFor(round(11)).some((b) => b.id === 'border-dashes')).toBe(false); // 66
  });
});

it('the stamp tool shows its picker in the painting room, on flat and round grids, and survives a reload', () => {
  for (const grid of [flat(), round()]) {
    const s = migratePixelState(JSON.parse(JSON.stringify(with_(grid, { tool: 'stamp' }))));
    expect(s.tool).toBe('stamp');
    const html = renderToStaticMarkup(<MemoryRouter><PixelEditor state={s} setState={() => {}} painting /></MemoryRouter>);
    expect(html).toContain('aria-label="Heart, 7 by 6"');
    expect(html).toContain(grid.shape === 'round' ? 'Evenly around' : 'Repeat across');
  }
});
