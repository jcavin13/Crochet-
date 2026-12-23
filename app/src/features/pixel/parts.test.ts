/** Parts of a picture (Select tool, stamps): lifting, moving, flipping and pasting on flat and round grids. */
import { describe, expect, it } from 'vitest';
import { compilePattern } from '@/core/notation';
import { paramSetById } from '@/core/params';
import { PIXEL_EXAMPLES, PIXEL_TECHNIQUES, cellEqual, checkPixelGrid, createRectGrid, createRoundGrid, defaultCell, writePixelPattern, type CellValue, type PixelGrid, type RectGrid, type RoundGrid } from '@/core/pixel';
import {
  besideRegion,
  clearRegion,
  copySelection,
  deleteSelection,
  flipPart,
  flipSelection,
  keepInReach,
  liftPart,
  moveRegion,
  moveSelection,
  nudgeRegion,
  partSquare,
  pasteOnto,
  pasteRegion,
  placePart,
  regionBetween,
  regionSquares,
  wholeGrid,
  type PartRegion,
  type Selection,
} from './parts';
import { initialPixelState, migratePixelState, switchTechnique } from './state';

const W = paramSetById('worsted-4_5.0mm')!;
const on = (grid: PixelGrid): CellValue =>
  grid.mode === 'color' ? { kind: 'color', key: 'B' } : grid.mode === 'filet' ? { kind: 'filet', filled: true } : { kind: 'stitch', stitch: 'bobble' };
/** An L on its own: tells left from right and up from down. */
const L = [[0, 0], [0, 1], [0, 2], [1, 0], [2, 0]] as const;
function withL(grid: PixelGrid, region: PartRegion): PixelGrid {
  for (const [j, i] of L) {
    const [r, c] = partSquare(grid, region, j, i)!;
    grid.cells[r][c] = on(grid);
  }
  return grid;
}
const filled = (grid: PixelGrid) => grid.cells.flat().filter((c) => !cellEqual(c, defaultCell(grid.mode, grid.palette))).length;
const rect = (mode: RectGrid['mode'] = 'color') => createRectGrid({ width: 12, height: 10, mode });
const round = (mode: RoundGrid['mode'] = 'color') => createRoundGrid({ rings: 8, mode, params: W });
const flatAt = (row: number, col: number, w = 3, h = 3): PartRegion => ({ pos: { shape: 'rect', row, col }, w, h });
const roundAt = (ring: number, turn: number, w = 3, h = 3): PartRegion => ({ pos: { shape: 'round', ring, turn }, w, h });

describe('choosing a part', () => {
  it('takes the box between two corners on a flat grid, whichever way it was dragged', () => {
    expect(regionBetween(rect(), [5, 7], [2, 3])).toEqual(flatAt(2, 3, 5, 4));
    expect(regionBetween(rect(), [2, 3], [2, 3])).toEqual(flatAt(2, 3, 1, 1));
  });

  it('on a round grid covers both corners, with the same number of stitches in every round', () => {
    const g = round();
    for (const [a, b, sweep] of [[[3, 2], [6, 9], 0.1], [[6, 9], [3, 2], -0.1], [[5, 35], [7, 3], 0.1], [[4, 0], [4, 20], 0.66], [[4, 0], [4, 0], 0]] as const) {
      const region = regionBetween(g, [...a], [...b], sweep);
      const squares = regionSquares(g, region).map(String);
      expect(squares).toContain(String(a));
      expect(squares).toContain(String(b));
      expect(new Set(squares).size).toBe(squares.length);
      for (let r = Math.min(a[0], b[0]); r <= Math.max(a[0], b[0]); r++) {
        expect(squares.filter((s) => s.startsWith(`${r},`)).length).toBe(Math.min(region.w, g.cells[r].length));
      }
    }
    // the long way round is the long way round
    expect(regionBetween(g, [4, 0], [4, 20], 0.66).w).toBe(21);
    expect(regionBetween(g, [4, 0], [4, 20], -0.34).w).toBe(11);
  });

  it('chooses everything', () => {
    for (const g of [rect(), round(), round('filet'), createRoundGrid({ rings: 5, mode: 'stitch', params: W, startSectors: 12 })]) {
      const all = regionSquares(g, wholeGrid(g));
      expect(new Set(all.map(String)).size).toBe(g.cells.flat().length);
    }
  });
});

describe('moving, copying, flipping, deleting', () => {
  it('moves a part and puts it back exactly, in every technique', () => {
    for (const t of PIXEL_TECHNIQUES) {
      const g = switchTechnique(initialPixelState().grid, t, W);
      const region = g.shape === 'rect' ? flatAt(3, 2, 5, 4) : roundAt(2, 0.13, 5, 4);
      const before = JSON.stringify(g);
      const moved = moveSelection(g, { region }, g.shape === 'rect' ? moveRegion(g, region, 2, 3) : moveRegion(g, region, 1, 0.2));
      expect(JSON.stringify(g), t).toBe(before); // never edits in place
      expect(moved.grid.mode).toBe(g.mode);
      const back = moveSelection(moved.grid, moved.selection, region);
      expect(back.grid.cells, t).toEqual(g.cells);
    }
  });

  it('keeps its shape on a round grid: the same stitches in every round, turned or moved out', () => {
    for (const mode of ['color', 'filet', 'stitch'] as const) {
      const from = roundAt(2, 0.25);
      const g = withL(round(mode), from);
      expect(filled(g)).toBe(5);
      for (const to of [moveRegion(g, from, 0, 0.3), moveRegion(g, from, 3, 0), moveRegion(g, from, 2, -0.45)]) {
        const { grid } = moveSelection(g, { region: from }, to);
        expect(liftPart(grid, to).rows, mode).toEqual(liftPart(g, from).rows);
        expect(filled(grid)).toBe(5);
      }
    }
  });

  it('turns the whole round picture by a sixth without changing it when it repeats six times', () => {
    const g = PIXEL_EXAMPLES.find((e) => e.id === 'round-tapestry-star-mat')!.build();
    const all = wholeGrid(g);
    expect(moveSelection(g, { region: all }, moveRegion(g, all, 0, 1 / 6)).grid.cells).toEqual(g.cells);
  });

  it('moving a part again uncovers what it was put down on, also when it hung over the edge', () => {
    let g: PixelGrid = withL(rect(), flatAt(0, 0));
    g.cells[8][10] = on(g);
    const a = moveSelection(g, { region: flatAt(0, 0) }, moveRegion(g, flatAt(0, 0), 8, 10));
    expect(a.grid.cells[8][10]).toEqual(on(g));
    expect(filled(a.grid)).toBeLessThan(6); // partly over the edge
    const b = moveSelection(a.grid, a.selection, flatAt(4, 4));
    expect(filled(b.grid)).toBe(6);
    expect(b.grid.cells[8][10]).toEqual(on(g));
    // delete: only the loose part goes
    g = deleteSelection(b.grid, b.selection).grid;
    expect(filled(g)).toBe(1);
  });

  it('flips left-right and up-down in place; twice is no change', () => {
    for (const [g, region] of [[withL(rect(), flatAt(2, 2)), flatAt(2, 2)], [withL(round(), roundAt(3, 0.4)), roundAt(3, 0.4)]] as [PixelGrid, PartRegion][]) {
      const rows = (x: PixelGrid) => liftPart(x, region).rows.map((r) => r.map((c) => (cellEqual(c!, on(x)) ? '#' : '.')).join(''));
      expect(rows(g)).toEqual(['###', '#..', '#..']);
      const x = flipSelection(g, { region }, 'x');
      expect(rows(x.grid)).toEqual(['###', '..#', '..#']);
      const y = flipSelection(g, { region }, 'y');
      expect(rows(y.grid)).toEqual(['#..', '#..', '###']);
      expect(flipSelection(x.grid, x.selection, 'x').grid.cells).toEqual(g.cells);
    }
  });

  it('flips a whole round grid left-right without losing a stitch', () => {
    for (const g of [withL(round(), roundAt(0, 0.1)), withL(round('filet'), roundAt(1, 0.1))]) {
      const sel: Selection = { region: wholeGrid(g) };
      const once = flipSelection(g, sel, 'x');
      expect(filled(once.grid)).toBe(filled(g));
      expect(flipSelection(once.grid, once.selection, 'x').grid.cells).toEqual(g.cells);
    }
  });

  it('pastes over the picture, or leaves what is under its background squares', () => {
    const g = withL(rect(), flatAt(0, 0));
    const part = copySelection(g, { region: flatAt(0, 0) });
    g.cells[6][6] = on(g); // under an empty square of the pasted L
    expect(pasteOnto(g, part, flatAt(5, 5)).grid.cells[6][6]).toEqual(defaultCell(g.mode, g.palette));
    expect(pasteOnto(g, part, flatAt(5, 5), true).grid.cells[6][6]).toEqual(on(g));
  });

  it('duplicates beside the original when it fits, and always somewhere in reach', () => {
    const g = rect();
    expect(besideRegion(g, flatAt(0, 0))).toEqual(flatAt(0, 3));
    expect(besideRegion(g, flatAt(0, 9))).toEqual(flatAt(0, 6));
    expect(besideRegion(g, flatAt(0, 0, 12, 4))).toEqual(flatAt(4, 0, 12, 4));
    expect(besideRegion(g, flatAt(0, 0, 12, 10))).toEqual(flatAt(-1, 1, 12, 10));
    const r = round();
    const own = new Set(regionSquares(r, roundAt(3, 0.25)).map(String));
    expect(regionSquares(r, besideRegion(r, roundAt(3, 0.25))).some((s) => own.has(String(s)))).toBe(false);
  });

  it('pastes in place, beside the copied part, or in the middle of a grid of the other shape', () => {
    const g = rect();
    const from = flatAt(1, 1).pos;
    expect(pasteRegion(g, 3, 3, undefined, from)).toEqual(flatAt(1, 1));
    expect(pasteRegion(g, 3, 3, flatAt(1, 1), from)).toEqual(flatAt(1, 4));
    expect(pasteRegion(g, 3, 3, flatAt(6, 6, 1, 1), from)).toEqual(flatAt(6, 6));
    const r = round();
    const region = pasteRegion(r, 3, 3, undefined, from);
    expect(filled(pasteOnto(r, copySelection(withL(g, flatAt(1, 1)), { region: flatAt(1, 1) }), region).grid)).toBe(5);
  });

  it('reads a part in the technique it is pasted into, and the result still makes a clean pattern', () => {
    const source = withL(rect(), flatAt(0, 0));
    const part = copySelection(source, { region: flatAt(0, 0) });
    for (const t of PIXEL_TECHNIQUES) {
      const g = switchTechnique(createRectGrid({ width: 14, height: 14, mode: 'color' }), t, W);
      const region = pasteRegion(g, 3, 3, undefined, { shape: 'rect', row: 5, col: 5 });
      // an empty mosaic shows its second yarn at both edges of every second row: 7 of its 15 rows
      const before = t === 'rect-mosaic' ? 2 * 7 : 0;
      expect(filled(g), t).toBe(before);
      const next = pasteOnto(g, part, region).grid;
      expect(filled(next), t).toBe(before + 5);
      const written = writePixelPattern(next, { params: W });
      const compiled = compilePattern(written.text);
      expect(compiled.diagnostics.filter((d) => d.severity === 'error'), t).toEqual([]);
      expect(() => checkPixelGrid(next, W, { pattern: compiled.pattern })).not.toThrow();
    }
    // a colour this design does not have becomes its first picture colour
    const other = createRectGrid({ width: 6, height: 6, mode: 'color', palette: [{ key: 'A', name: 'x', hex: '#ffffff' }, { key: 'C', name: 'y', hex: '#000000' }] });
    expect(pasteOnto(other, part, flatAt(0, 0)).grid.cells[0][0]).toEqual({ kind: 'color', key: 'C' });
  });

  it('nudges with the arrow keys and stays in reach', () => {
    const g = rect();
    expect(nudgeRegion(g, flatAt(2, 2), 'ArrowUp')).toEqual(flatAt(3, 2));
    expect(nudgeRegion(g, flatAt(2, 2), 'ArrowRight')).toEqual(flatAt(2, 3));
    expect(keepInReach(g, flatAt(-9, 40)).pos).toEqual({ shape: 'rect', row: -2, col: 11 });
    const r = round();
    const S = r.cells[5].length;
    const left = nudgeRegion(r, roundAt(3, 0.25), 'ArrowLeft').pos;
    expect(left.shape === 'round' && left.turn).toBeCloseTo(0.25 + 1 / S, 9);
    expect(nudgeRegion(r, roundAt(5, 0.25), 'ArrowUp').pos).toMatchObject({ ring: 5 });
    expect(nudgeRegion(r, roundAt(0, 0.25), 'ArrowDown').pos).toMatchObject({ ring: 0 });
  });

  it('empties squares to the background and leaves blanks of a part alone', () => {
    const g = withL(rect('filet'), flatAt(0, 0));
    expect(filled(clearRegion(g, flatAt(0, 0)))).toBe(0);
    const part = flipPart({ mode: 'filet', palette: g.palette, rows: [[null, on(g)]] }, 'x');
    expect(part.rows).toEqual([[on(g), null]]);
    expect(placePart(g, { ...part, rows: [[null]] }, { shape: 'rect', row: 0, col: 0 })).toBe(g);
  });
});

describe('the tool in a stored design', () => {
  it('keeps Select, and opens anything unknown with Paint', () => {
    const s = initialPixelState();
    expect(migratePixelState({ ...s, tool: 'select' }).tool).toBe('select');
    expect(migratePixelState({ ...s, tool: 'laser' }).tool).toBe('paint');
    expect(migratePixelState({ ...s, tool: undefined }).tool).toBe('paint');
  });
});
