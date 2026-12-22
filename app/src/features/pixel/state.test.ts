/**
 * Unit tests for Pixel Grid Editor state, symmetry painting, stroke interpolation, palette editing,
 * technique picture conversion, Surprise-me size preservation, saved-state reopening, flood fill,
 * undo/redo, and resizing (covering E1–E6).
 * Each test documents the specific bug it would catch.
 */
import { describe, expect, it } from 'vitest';
import { paramSetById } from '@/core/params';
import { createRectGrid, createRoundGrid, type RectGrid, type RoundGrid } from '@/core/pixel';
import type { PatternRecord } from '@/store/types';
import {
  UNDO_GROUP_WINDOW_MS,
  addPaletteColor,
  applySurprise,
  availableRoundFolds,
  clampRoundSymOrder,
  clearGrid,
  createHistory,
  markEdited,
  startNewDesign,
  floodFillRect,
  floodFillRound,
  initialPixelState,
  interpolateRectLine,
  interpolateRoundLine,
  paintRectCell,
  paintRectStroke,
  paintRoundCell,
  pixelSavedDesign,
  pushGroupedHistory,
  pushHistory,
  rectSymmetryCoords,
  redoHistory,
  removePaletteColor,
  restoreSavedPixelState,
  roundSymmetrySectors,
  switchTechnique,
  switchTechniqueWithNotice,
  undoHistory,
  updateGridOptions,
  updateGridTitle,
  updatePaletteColor,
} from './state';

const WORSTED = paramSetById('worsted-4_5.0mm')!;

describe('pixel editor state & editing operations (E1–E6)', () => {
  it('defaults new grids to symmetry Off and restricts round folds strictly to exact ring divisors (catches E2 uneven 8-fold on 42-st ring)', () => {
    const init = initialPixelState();
    expect(init.rectSymmetry).toBe('none');
    expect(init.roundSymmetry).toBe('none');
    expect(init.terms).toBe('US');

    // 6-start sc round grid has rings 6, 12, 18, 24, 30, 36, 42 -> 8 does NOT divide 42!
    const rg = createRoundGrid({ rings: 7, mode: 'color', baseStitch: 'sc', startSectors: 6, params: WORSTED });
    const folds = availableRoundFolds(rg);
    expect(folds).toEqual([2, 3, 6]);
    expect(folds).not.toContain(8);
    expect(clampRoundSymOrder(rg, 8)).toBe(6);

    // Even if called directly with non-dividing order 8 on 42 stitches, roundSymmetrySectors refuses uneven placement
    expect(roundSymmetrySectors(0, 42, 'rot', 8)).toEqual([0]);
    expect(roundSymmetrySectors(1, 12, 'rot', 6).sort((a, b) => a - b)).toEqual([1, 3, 5, 7, 9, 11]);
  });

  it('paints rectangular cells with mirror-x, mirror-y, and 4-way symmetry (catches asymmetric mirror math)', () => {
    expect(rectSymmetryCoords(1, 2, 6, 8, 'mirror-xy')).toEqual([
      [1, 2],
      [1, 5],
      [4, 2],
      [4, 5],
    ]);

    const g = createRectGrid({ width: 8, height: 6, mode: 'filet' });
    const painted = paintRectCell(g, 1, 2, { kind: 'filet', filled: true }, 'mirror-xy');
    expect(painted.cells[1][2]).toEqual({ kind: 'filet', filled: true });
    expect(painted.cells[1][5]).toEqual({ kind: 'filet', filled: true });
    expect(painted.cells[4][2]).toEqual({ kind: 'filet', filled: true });
    expect(painted.cells[4][5]).toEqual({ kind: 'filet', filled: true });
    expect(paintRectCell(painted, 1, 2, { kind: 'filet', filled: true }, 'mirror-xy')).toBe(painted);
  });

  it('interpolates fast rectangular and round drags without skipping intermediate cells (catches E3 dotted fast strokes)', () => {
    const rectPts = interpolateRectLine(0, 0, 5, 5);
    expect(rectPts).toEqual([
      [0, 0],
      [1, 1],
      [2, 2],
      [3, 3],
      [4, 4],
      [5, 5],
    ]);
    const g = createRectGrid({ width: 8, height: 8, mode: 'filet' });
    const stroked = paintRectStroke(g, rectPts, { kind: 'filet', filled: true }, 'none');
    for (let i = 0; i <= 5; i++) {
      expect(stroked.cells[i][i]).toEqual({ kind: 'filet', filled: true });
    }

    const rg = createRoundGrid({ rings: 5, mode: 'filet', params: WORSTED, startSectors: 6 });
    // Drag across 4 rings and several sectors
    const roundPts = interpolateRoundLine(rg, 0, 0, 4, 3);
    expect(roundPts[0]).toEqual([0, 0]);
    expect(roundPts[roundPts.length - 1]).toEqual([4, 3]);
    const visitedRings = new Set(roundPts.map(([r]) => r));
    expect(visitedRings.has(1) && visitedRings.has(2) && visitedRings.has(3)).toBe(true);
  });

  it('converts the existing picture when switching technique instead of clearing it, and preserves user size on Surprise me (catches E4)', () => {
    // Paint a filled centre block on a 14x10 rect tapestry grid
    let rect = createRectGrid({ width: 14, height: 10, mode: 'color', baseStitch: 'sc' });
    for (let r = 2; r < 8; r++) {
      for (let c = 3; c < 11; c++) {
        rect = paintRectCell(rect, r, c, { kind: 'color', key: rect.palette[1].key }, 'none');
      }
    }

    // Rect tapestry -> rect filet must keep foreground cells as filled blocks
    const asFilet = switchTechnique(rect, 'rect-filet', WORSTED) as RectGrid;
    const filledFilet = asFilet.cells.flat().filter((c) => c.kind === 'filet' && c.filled).length;
    expect(filledFilet).toBeGreaterThan(20);

    // Rect filet -> round relief must keep textured cells (and keep Ring 1 plain per A7)
    const asRoundRelief = switchTechnique(asFilet, 'round-relief', WORSTED) as RoundGrid;
    const reliefCount = asRoundRelief.cells.flat().filter((c) => c.kind === 'stitch' && c.stitch !== 'plain').length;
    expect(reliefCount).toBeGreaterThan(10);
    expect(asRoundRelief.cells[0].every((c) => c.kind === 'stitch' && c.stitch === 'plain')).toBe(true);

    // Round relief -> rect C2C must keep painted colour tiles
    const asC2c = switchTechnique(asRoundRelief, 'rect-c2c', WORSTED) as RectGrid;
    const fgC2c = asC2c.cells.flat().filter((c) => c.kind === 'color' && c.key !== asC2c.palette[0].key).length;
    expect(fgC2c).toBeGreaterThan(5);

    // Surprise me must keep user's chosen rect dimensions (22x14) and round rings/spokes (9 rings, 8 spokes)
    const customRectState = { ...initialPixelState(), grid: createRectGrid({ width: 22, height: 14, mode: 'color' }) };
    const surprisedRect = applySurprise(customRectState, WORSTED);
    expect((surprisedRect.grid as RectGrid).width).toBe(22);
    expect((surprisedRect.grid as RectGrid).height).toBe(14);

    const customRoundState = {
      ...initialPixelState(),
      grid: createRoundGrid({ rings: 9, mode: 'filet', startSectors: 8, params: WORSTED }),
    };
    const surprisedRound = applySurprise(customRoundState, WORSTED);
    expect((surprisedRound.grid as RoundGrid).rings).toBe(9);
    expect((surprisedRound.grid as RoundGrid).plan[0].sectors).toBe(8);
  });

  it('keeps the chosen stitch of a round grid when surprised (audit D10)', () => {
    for (const mode of ['color', 'stitch', 'filet'] as const) for (const baseStitch of ['sc', 'hdc', 'dc'] as const) {
      let st = { ...initialPixelState(), grid: createRoundGrid({ rings: 8, mode, baseStitch, params: WORSTED }) };
      const kept = st.grid.baseStitch;
      for (let k = 0; k < 4; k++) {
        st = applySurprise(st, WORSTED) as typeof st;
        expect(st.grid.baseStitch, `${mode} ${baseStitch}`).toBe(kept);
      }
    }
  });

  it('stores and restores pixel design settings beside saved pattern text without losing grid edits (catches E5)', () => {
    const base = initialPixelState();
    const edited = {
      ...base,
      terms: 'UK' as const,
      grid: paintRectCell(base.grid as RectGrid, 2, 3, { kind: 'color', key: base.grid.palette[1].key }, 'none'),
    };
    const design = pixelSavedDesign(edited);
    expect(design.generator).toBe('pixel');
    expect(design.settings?.designer).toBe('pixel');

    const fakeRecord: PatternRecord = {
      id: 'p-test',
      title: 'Test pixel grid',
      text: 'title: Test pixel grid\nterms: UK\nFoundation (A): ch 5.\nRow 1: dc in 2nd ch from hook, dc in next 3 chs. (4)\nFasten off.',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      origin: 'designer',
      design,
    };
    const restored = restoreSavedPixelState(fakeRecord);
    expect(restored).not.toBeNull();
    expect(restored!.terms).toBe('UK');
    expect((restored!.grid as RectGrid).cells[2][3]).toEqual({ kind: 'color', key: base.grid.palette[1].key });
  });

  it('edits, renames, adds, and removes palette colours cleanly (catches E6)', () => {
    let g = createRectGrid({ width: 6, height: 6, mode: 'color' });
    const startCount = g.palette.length;

    // Add a new colour
    const added = addPaletteColor(g, { name: 'Ocean', hex: '#1b6ca8' });
    expect(added.key).not.toBeNull();
    g = added.grid;
    expect(g.palette.length).toBe(startCount + 1);
    expect(g.palette.find((c) => c.key === added.key)).toEqual({ key: added.key, name: 'Ocean', hex: '#1b6ca8' });

    // Paint with it, then rename & recolour
    g = paintRectCell(g, 1, 1, { kind: 'color', key: added.key! }, 'none');
    g = updatePaletteColor(g, added.key!, { name: 'Deep Sea', hex: '#0d3b66' });
    expect(g.palette.find((c) => c.key === added.key)?.name).toBe('Deep Sea');
    expect(g.palette.find((c) => c.key === added.key)?.hex).toBe('#0d3b66');

    // Removing the colour falls painted cells back to background A
    g = removePaletteColor(g, added.key!);
    expect(g.palette.length).toBe(startCount);
    expect(g.cells[1][1]).toEqual({ kind: 'color', key: g.palette[0].key });

    // Background A cannot be deleted
    const tryDelBg = removePaletteColor(g, g.palette[0].key);
    expect(tryDelBg.palette[0].key).toBe(g.palette[0].key);
  });

  it('flood-fills connected regions on rect and round grids without leaking past boundaries (catches infinite loop or boundary leak)', () => {
    let g: RectGrid = createRectGrid({ width: 7, height: 5, mode: 'filet' });
    for (let r = 0; r < 5; r++) g = paintRectCell(g, r, 3, { kind: 'filet', filled: true }, 'none');
    const filled = floodFillRect(g, 2, 1, { kind: 'filet', filled: true }, 'none');
    expect(filled.cells[2][0]).toEqual({ kind: 'filet', filled: true });
    expect(filled.cells[2][5]).toEqual({ kind: 'filet', filled: false });

    let rg: RoundGrid = createRoundGrid({ rings: 5, mode: 'filet', params: WORSTED });
    for (let s = 0; s < rg.cells[2].length; s++) rg.cells[2][s] = { kind: 'filet', filled: true };
    const rFilled = floodFillRound(rg, 0, 0, { kind: 'filet', filled: true }, 'none', 6);
    expect(rFilled.cells[0].every((c) => c.kind === 'filet' && c.filled)).toBe(true);
    expect(rFilled.cells[1].every((c) => c.kind === 'filet' && c.filled)).toBe(true);
    expect(rFilled.cells[3].every((c) => c.kind === 'filet' && !c.filled)).toBe(true);
  });

  it('maintains undo/redo history cleanly and updates grid options including yarnHandling and clearGrid (catches history/option bugs)', () => {
    let h = createHistory(1);
    h = pushHistory(h, 2);
    h = pushHistory(h, 3);
    expect(h.present).toBe(3);
    h = undoHistory(h);
    expect(h.present).toBe(2);
    h = redoHistory(h);
    expect(h.present).toBe(3);
    h = undoHistory(h);
    h = pushHistory(h, 99);
    expect(h.present).toBe(99);
    expect(h.future).toEqual([]);

    const init = initialPixelState();
    const withBobbins = updateGridOptions(init.grid, WORSTED, { yarnHandling: 'bobbins' });
    expect(withBobbins.yarnHandling).toBe('bobbins');

    const cleared = clearGrid(init.grid) as RectGrid;
    expect(cleared.cells.every((row) => row.every((c) => c.kind === 'color' && c.key === cleared.palette[0].key))).toBe(true);
  });

  it('maps rect <-> round geometrically, keeps 24-wide C2C grids without shrinking to 20, and returns a conversion notice (catches Q4)', () => {
    // 1. 24x24 flat tapestry -> C2C must keep width 24 (not shrink to 20)
    const bigRect = createRectGrid({ width: 24, height: 24, mode: 'color', baseStitch: 'sc' });
    const c2cConv = switchTechniqueWithNotice(bigRect, 'rect-c2c', WORSTED);
    expect((c2cConv.grid as RectGrid).width).toBe(24);
    expect((c2cConv.grid as RectGrid).height).toBe(24);

    // 2. Rectangular vertical stripe -> round -> back to rect preserves geometric orientation instead of concentric rings
    let stripe = createRectGrid({ width: 16, height: 16, mode: 'color', baseStitch: 'sc' });
    const fg = stripe.palette[1].key;
    for (let r = 0; r < 16; r++) {
      for (let c = 6; c < 10; c++) stripe = paintRectCell(stripe, r, c, { kind: 'color', key: fg }, 'none');
    }
    const toRound = switchTechniqueWithNotice(stripe, 'round-tapestry', WORSTED);
    expect(toRound.note).toMatch(/round grid/i);
    const rg = toRound.grid as RoundGrid;
    // Outer ring should NOT be a uniform concentric ring (top/bottom sectors are fg, left/right sectors are bg!)
    const outer = rg.cells[rg.rings - 1];
    const outerFg = outer.filter((c) => c.kind === 'color' && c.key === fg).length;
    expect(outerFg).toBeGreaterThan(0);
    expect(outerFg).toBeLessThan(outer.length);

    const backRect = switchTechniqueWithNotice(rg, 'rect-tapestry', WORSTED);
    expect(backRect.note).toMatch(/flat square/i);
    const br = backRect.grid as RectGrid;
    // Centre of recovered grid stays foreground; left/right outer edges stay background
    expect(br.cells[Math.floor(br.height / 2)][Math.floor(br.width / 2)]).toEqual({ kind: 'color', key: fg });
    expect(br.cells[Math.floor(br.height / 2)][0]).toEqual({ kind: 'color', key: br.palette[0].key });
  });

  it('groups rapid typing/slider/colour edits into one undo step within UNDO_GROUP_WINDOW_MS (catches W4)', () => {
    expect(UNDO_GROUP_WINDOW_MS).toBe(1500);
    let h = createHistory('Sage');
    // Typing "R", "Ru", "Rus", "Rust" within 1.5s records ONE undo step
    h = pushGroupedHistory(h, 'R', 'palette-name:B', 1000);
    h = pushGroupedHistory(h, 'Ru', 'palette-name:B', 1100);
    h = pushGroupedHistory(h, 'Rus', 'palette-name:B', 1200);
    h = pushGroupedHistory(h, 'Rust', 'palette-name:B', 1300);
    expect(h.present).toBe('Rust');
    expect(h.past).toEqual(['Sage']);
    h = undoHistory(h);
    expect(h.present).toBe('Sage');

    // Different group key or expired window records a new undo step
    h = pushGroupedHistory(h, 'Rust', 'palette-name:B', 2000);
    h = pushGroupedHistory(h, 'Rusty', 'palette-name:B', 4000); // > 1500ms gap
    expect(h.past).toEqual(['Sage', 'Rust']);
    h = pushGroupedHistory(h, '#a04020', 'palette-hex:B', 4100); // different group key
    expect(h.past).toEqual(['Sage', 'Rust', 'Rusty']);
  });

  it('keeps the title through edits and conversions; a new design drops it; Surprise me names its design (round-3 fix 6)', () => {
    // Deliberate change from W5 (which cleared an example's title on the first edit): the title now
    // stays until the user renames it or starts a new design.
    const init = initialPixelState();
    expect(init.sourceKind).toBe('example');
    expect(init.grid.title).toBe('Tapestry Diamond Coaster');

    const edited = markEdited(init.grid, init.sourceKind);
    expect(edited.grid.title).toBe('Tapestry Diamond Coaster');
    expect(edited.sourceKind).toBe('custom');
    const converted = switchTechnique(edited.grid, 'round-tapestry', WORSTED);
    expect(converted.title).toBe('Tapestry Diamond Coaster');

    const named = updateGridTitle(edited.grid, 'My round mat');
    expect(markEdited(named, 'custom').grid.title).toBe('My round mat');

    // Clear starts a new design: blank cells, no title
    const fresh = startNewDesign(named);
    expect(fresh.title).toBeUndefined();

    // Surprise me gives a readable title, never an internal id
    let st = init;
    for (let i = 0; i < 12; i++) {
      st = applySurprise(st, WORSTED);
      expect(st.grid.title).toMatch(/^[A-Z][a-z]+( [a-z-]+)+$/);
      expect(st.grid.title).not.toMatch(/[_:]|\d/);
    }
    // Surprise me sets sourceKind to 'seed'
    const seeded = applySurprise(init, WORSTED);
    expect(seeded.sourceKind).toBe('seed');
  });
});
