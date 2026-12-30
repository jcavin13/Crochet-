/** Flat / Round switch: no picture is lost by switching, by undo across a switch, or by a reload. */
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { compilePattern } from '@/core/notation';
import { paramSetById } from '@/core/params';
import { PIXEL_EXAMPLES, cloneGrid, gridTechnique, writePixelPattern, type GridShape, type PixelGrid, type RectGrid, type RoundGrid } from '@/core/pixel';
import type { PatternRecord } from '@/store/types';
import { PixelEditor } from './PixelEditor';
import { shortName, TECHNIQUES_BY_SHAPE } from './ShapeSwitch';
import { earlierPicture, restoreEarlierPicture, samePicture, switchShape } from './shapeSwitch';
import {
  createHistory,
  initialPixelState,
  migratePixelState,
  paintRectCell,
  paintRoundCell,
  pixelSavedDesign,
  pushHistory,
  restoreSavedPixelState,
  switchTechnique,
  undoHistory,
  updateGridOptions,
  updateGridTitle,
  updatePaletteColor,
  type PixelEditorState,
} from './state';

const W = paramSetById('worsted-4_5.0mm')!;
const DK = 'dk-3_4.0mm';
const go = (s: PixelEditorState, shape: GridShape, params = W): PixelEditorState => {
  const { grid, shapePair, earlierPictures } = switchShape(s, shape, params);
  return { ...s, grid, shapePair, earlierPictures };
};
const start = (id = PIXEL_EXAMPLES[0].id): PixelEditorState => {
  const ex = PIXEL_EXAMPLES.find((e) => e.id === id)!;
  return { ...initialPixelState(), grid: ex.build(), paramsId: ex.paramsId };
};
const paint = (s: PixelEditorState, r = 3, c = 2): PixelEditorState => ({
  ...s,
  grid:
    s.grid.shape === 'rect'
      ? paintRectCell(s.grid, r, c, { kind: 'color', key: 'B' }, 'none')
      : paintRoundCell(s.grid, r, c, { kind: 'color', key: 'A' }, 'none', 1),
});
const renderEditor = (state: PixelEditorState) =>
  renderToStaticMarkup(<MemoryRouter><PixelEditor state={state} setState={() => {}} /></MemoryRouter>);

describe('Flat / Round switch', () => {
  it('brings back every example exactly after going to the other shape and back', () => {
    for (const ex of PIXEL_EXAMPLES) {
      const s = start(ex.id);
      const other: GridShape = s.grid.shape === 'rect' ? 'round' : 'rect';
      const there = go(s, other);
      expect(there.grid.shape, ex.id).toBe(other);
      expect(there.grid.mode, ex.id).toBe(s.grid.mode);
      const back = go(there, s.grid.shape);
      expect(back.grid, ex.id).toEqual(s.grid);
      expect(earlierPicture(back), ex.id).toBeUndefined();
      // and the second visit shows the same converted picture again
      expect(go(back, other).grid, ex.id).toEqual(there.grid);
    }
  });

  it('makes a new flat picture from an edited round one, and offers the earlier flat one back', () => {
    const flat = start();
    const round = go(flat, 'round');
    const edited = paint(round);
    expect(edited.grid).not.toBe(round.grid);
    const back = go(edited, 'rect');
    expect(samePicture(back.grid, flat.grid)).toBe(false);
    expect(earlierPicture(back)).toEqual(flat.grid);
    // the edited round picture is not lost either
    expect(go(back, 'round').grid).toEqual(edited.grid);
    // bring the earlier one back: both of the user's pictures are now kept, side by side
    const restored = { ...back, ...restoreEarlierPicture(back)! };
    expect(restored.grid).toEqual(flat.grid);
    expect(earlierPicture(restored)).toBeUndefined();
    expect(go(restored, 'round').grid).toEqual(edited.grid);
    expect(go(go(restored, 'round'), 'rect').grid).toEqual(flat.grid);
  });

  it('a changed flat picture is converted again, without offering the untouched automatic round one', () => {
    const s = go(go(start(), 'round'), 'rect');
    const again = go(paint(s, 0, 0), 'round');
    expect(earlierPicture(again)).toBeUndefined();
    expect(go(again, 'rect').grid).toEqual(paint(s, 0, 0).grid);
  });

  it('undo works across a switch, and switching after an undo still finds the partner', () => {
    const flat = start();
    const round = go(flat, 'round');
    const edited = paint(round);
    let h = createHistory<PixelGrid>(flat.grid);
    h = pushHistory(pushHistory(h, round.grid), edited.grid);
    h = undoHistory(undoHistory(h));
    expect(h.present).toBe(flat.grid);
    const undone = { ...edited, grid: h.present };
    expect(go(undone, 'round').grid).toEqual(round.grid);
    expect(go(go(undone, 'round'), 'rect').grid).toEqual(flat.grid);
  });

  it('a new name, new shades and round options are not edits of the picture: they come along', () => {
    const flat = start();
    const round = go(flat, 'round');
    let g = updatePaletteColor(updateGridTitle(round.grid, 'Kitchen mat'), 'B', { name: 'Rust', hex: '#a04020' });
    g = updateGridOptions(g, W, { leanRemedy: 'blo' });
    const back = go({ ...round, grid: g }, 'rect');
    expect(back.grid.cells).toEqual(flat.grid.cells);
    expect(back.grid.title).toBe('Kitchen mat');
    expect(back.grid.palette.find((p) => p.key === 'B')).toMatchObject({ name: 'Rust', hex: '#a04020' });
    expect((go(back, 'round').grid as RoundGrid).leanRemedy).toBe('blo');
  });

  it('keeps corner-to-corner: back to Flat returns to tiles even after painting the round one', () => {
    const s = start('rect-c2c-nested-square');
    expect(gridTechnique(go(s, 'round').grid)).toBe('round-tapestry');
    expect(gridTechnique(go(paint(go(s, 'round')), 'rect').grid)).toBe('rect-c2c');
  });

  it('plans the remembered round picture again when the yarn changed meanwhile, cell for cell', () => {
    const s = start('round-tapestry-star-mat');
    const flat = go(s, 'rect');
    const back = go({ ...flat, paramsId: DK }, 'round', paramSetById(DK)!).grid as RoundGrid;
    expect(back.cells).toEqual(s.grid.cells);
    expect(back.plan[0].radiusMm).not.toBeCloseTo((s.grid as RoundGrid).plan[0].radiusMm, 3);
    expect(compilePattern(writePixelPattern(back, { params: paramSetById(DK)! }).text).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });

  it('survives a reload; old and damaged stored records still open', () => {
    const s = go(paint(go(start(), 'round')), 'rect');
    const reloaded = migratePixelState(JSON.parse(JSON.stringify(s)));
    expect(go(reloaded, 'round').grid).toEqual(go(s, 'round').grid);
    expect(earlierPicture(reloaded)).toEqual(earlierPicture(s));

    const old = initialPixelState();
    expect('shapePair' in old).toBe(false);
    expect(migratePixelState(JSON.parse(JSON.stringify(old)))).toEqual(old);
    const damaged = migratePixelState({ ...old, shapePair: { rect: null, round: 4 }, earlierPictures: 7 });
    expect(damaged).toEqual(old);
    expect(migratePixelState({ ...s, earlierPictures: { rect: 'x' } }).earlierPictures).toBeUndefined();
  });

  it('a saved design holds the picture on screen only, and opens in its own shape', () => {
    const s = go(start(), 'round');
    const design = pixelSavedDesign(s);
    expect(Object.keys((design.settings!.state as object))).not.toContain('shapePair');
    const rec = { id: 'p', title: 't', text: '', createdAt: 0, updatedAt: 0, origin: 'designer', design } as PatternRecord;
    const open = restoreSavedPixelState(rec)!;
    expect(open.grid).toEqual(s.grid);
    expect(renderEditor(open)).toMatch(/class="ds-kind" aria-pressed="true">(?:(?!<\/button>).)*Round/);
  });

  it('shows Flat / Round before the drawing and lists only the techniques of that shape, without the shape in the name', () => {
    for (const shape of ['rect', 'round'] as const) {
      const html = renderEditor(shape === 'rect' ? start() : go(start(), 'round'));
      expect(html.indexOf('Shape of the piece')).toBeGreaterThan(0);
      expect(html.indexOf('Shape of the piece')).toBeLessThan(html.indexOf('class="px-piece"'));
      for (const s of ['rect', 'round'] as const) {
        for (const t of TECHNIQUES_BY_SHAPE[s]) {
          expect(html.includes(`data-technique="${t.id}"`), `${shape} ${t.id}`).toBe(s === shape);
          expect(t.label).not.toMatch(/flat|round/i);
          expect(shortName(t.label)).not.toMatch(/[()]/);
        }
      }
    }
    expect(renderEditor(go(paint(go(start(), 'round')), 'rect'))).toContain('Bring earlier back');
    expect(renderEditor(go(go(start(), 'round'), 'rect'))).not.toContain('Bring earlier back');
  });

  it('samePicture tells techniques, sizes and cells apart', () => {
    const g = start().grid as RectGrid;
    expect(samePicture(g, cloneGrid(g))).toBe(true);
    expect(samePicture(g, paint(start(), 0, 0).grid)).toBe(false);
    expect(samePicture(g, switchTechnique(g, 'rect-c2c', W))).toBe(false);
    expect(samePicture(g, updateGridOptions(g, W, { width: g.width + 1 }))).toBe(false);
  });
});
