import { describe, expect, it } from 'vitest';
import { compilePattern, copyIn } from '@/core/notation';
import { buildPixelExample, checkPixelGrid, createRectGrid, isValidMosaic, serializeGrid, strongestPair, writePixelPattern, type PixelGrid, type RectGrid } from '@/core/pixel';
import { MOSAIC_GUIDE, asMosaic, changedNote, changedOnly, otherColour, paintMosaic, settle } from './mosaicEdit';
import { flipSelection, moveRegion, moveSelection, deleteSelection, nudgeRegion, pasteRegion, type PartRegion } from './parts';
import { bordersFor, PICTURE_STAMPS, picturesFor, placeBorder, stampAt, stampPart } from './stamps';
import {
  applySurprise, brushValue, clearGrid, floodFillRect, initialPixelState, migratePixelState, resolveParams, startNewDesign,
  switchTechniqueWithNotice, updateGridOptions, type PixelEditorState, type RectSymmetry,
} from './state';

const rng = (s: number) => () => { s = (Math.imul(s, 1103515245) + 12345) >>> 0; return (s >>> 8) / 16777216; };
const W = resolveParams('worsted-4_5.0mm');
const blank = (width = 11, height = 11) => createRectGrid({ width, height, mode: 'color', mosaic: true });
const draw = (g: PixelGrid) => g.cells.map((r) => r.map((c) => (c.kind === 'color' ? c.key : '?')).join(''));
const valid = (g: PixelGrid) => isValidMosaic(asMosaic(g)!);
const at = (row: number, col: number, w: number, h: number): PartRegion => ({ pos: { shape: 'rect', row, col }, w, h });

describe('painting mosaic', () => {
  it('takes the squares a long stitch can show and says why it leaves one', () => {
    const g = blank();
    const row = draw(g);
    // Row 4 (index 3) is a row of the second yarn: it can always show it
    const own = paintMosaic(g, [[3, 4]], 'B', 'none');
    expect(draw(own.grid)[3]).toBe('BAAABAAAAAB');
    // Row 5 is a row of the first yarn: only between two squares of the second
    const no = paintMosaic(own.grid, [[4, 4]], 'B', 'none');
    expect(no.grid).toBe(own.grid);
    expect(no.refused).toEqual([[4, 4]]);
    expect(no.why).toMatchObject({ at: [4, 4] });
    expect(no.why!.text).toMatch(/^Paint the square above in .+ first/);
    const above = paintMosaic(own.grid, [[5, 4]], 'B', 'none').grid;
    expect(draw(paintMosaic(above, [[4, 4]], 'B', 'none').grid)[4]).toBe('AAAABAAAAAA');
    expect(paintMosaic(g, [[4, 0]], 'B', 'none').why!.text).toMatch(/first and last square of a row/);
    expect(paintMosaic(g, [[0, 4]], 'B', 'none').why!.text).toMatch(/first row/);
    expect(paintMosaic(g, [[10, 4]], 'B', 'none').why!.text).toMatch(/last row/);
    expect(draw(g)).toEqual(row); // never edits in place
  });

  it('draws a line up in one stroke, whatever row it starts on', () => {
    for (const from of [2, 3]) {
      let g = blank();
      let waiting: [number, number][] = [];
      for (let r = from; r <= 7; r++) {
        const s = paintMosaic(g, [...waiting, [r, 4]], 'B', 'none');
        g = s.grid;
        waiting = s.refused;
      }
      expect(draw(g).map((r) => r[4]).join('')).toBe('AAABBBBBAAA');
      expect(waiting).toEqual(from === 2 ? [[2, 4]] : []);
    }
  });

  it('erases to the first yarn, with the long stitches that are in the way', () => {
    let g = blank();
    for (const c of [[3, 4], [5, 4], [4, 4]] as const) g = paintMosaic(g, [[...c]], 'B', 'none').grid;
    expect(draw(paintMosaic(g, [[3, 4]], 'A', 'none').grid)).toEqual(draw(g)); // the brush does not
    const e = paintMosaic(g, [[3, 4]], 'A', 'none', true);
    expect(e.refused).toEqual([]);
    expect(draw(e.grid).map((r) => r[4]).join('')).toBe('AAAAABAAAAA');
    expect(otherColour(g, 'B')).toBe('A');
  });

  it('stays a picture that can be crocheted under any strokes, fills and mirrors', () => {
    const rnd = rng(11);
    const pick = (n: number) => Math.floor(rnd() * n);
    for (const sym of ['none', 'mirror-x', 'mirror-y', 'mirror-xy'] as RectSymmetry[]) {
      let g: RectGrid = blank(12, 13);
      for (let n = 0; n < 150; n++) {
        const key = pick(2) ? 'B' : 'A';
        const cells = Array.from({ length: 1 + pick(6) }, () => [pick(13), pick(12)] as [number, number]);
        g = pick(6)
          ? paintMosaic(g, cells, key, sym, key === 'A' && !!pick(2)).grid
          : settle(floodFillRect(g, ...cells[0], { kind: 'color', key }, sym) as RectGrid).grid;
        expect(valid(g)).toBe(true);
        if (sym !== 'none' && sym !== 'mirror-y') expect(draw(g).every((r) => r === [...r].reverse().join(''))).toBe(true);
      }
    }
  });
});

describe('everything else that changes a mosaic picture', () => {
  const state = (grid: PixelGrid, patch: Partial<PixelEditorState> = {}): PixelEditorState => ({ ...initialPixelState(), grid, activeColorKey: 'B', ...patch });

  it('moves a part by two rows without changing it, and counts what had to change otherwise', () => {
    let drawn = blank();
    for (const c of [[3, 3], [5, 3], [4, 3], [3, 4]] as [number, number][]) drawn = paintMosaic(drawn, [c], 'B', 'none').grid;
    const region = at(3, 3, 2, 3);
    const up = nudgeRegion(drawn, region, 'ArrowUp');
    expect(up.pos).toMatchObject({ row: 5, col: 3 });
    const moved = moveSelection(drawn, { region }, up);
    expect(moved.changed).toBe(0);
    expect(draw(moved.grid).slice(5, 8).map((r) => r.slice(3, 5))).toEqual(['BB', 'BA', 'BA']);
    const odd = moveSelection(drawn, { region }, moveRegion(drawn, region, 1, 0));
    expect(odd.changed).toBeGreaterThan(0);
    expect(valid(odd.grid)).toBe(true);
    // and the part itself is not worn down by it
    expect(draw(moveSelection(odd.grid, odd.selection, up).grid)).toEqual(draw(moved.grid));
    expect(valid(flipSelection(drawn, { region }, 'y').grid)).toBe(true);
    expect(valid(deleteSelection(drawn, { region }).grid)).toBe(true);
    // pasting over a chosen square lands on a row of the same yarn
    expect(pasteRegion(drawn, 2, 3, at(6, 6, 1, 1), region.pos).pos).toMatchObject({ row: 5, col: 6 });
  });

  it('puts every stamp down as something that can be crocheted, with few changes', () => {
    const s = state(blank(21, 21));
    for (const stamp of PICTURE_STAMPS) {
      const part = stampPart(stamp, s, W, { x: false, y: false });
      const { grid, changed } = stampAt(s, part, null, { kind: 'one' });
      expect(valid(grid), stamp.id).toBe(true);
      // the ones whose thin outlines would be lost are not offered
      const share = changed / part.rows.flat().filter(Boolean).length;
      expect(share < 0.5, stamp.id).toBe(picturesFor(s.grid).includes(stamp));
    }
    const heart = stampPart(PICTURE_STAMPS.find((x) => x.id === 'heart-7')!, s, W, { x: false, y: false });
    expect(draw(stampAt(s, heart, null, { kind: 'one' }).grid).slice(7, 14).reverse().map((r) => r.slice(7, 14))).toEqual([
      'BBBBBBB', 'BBBBBBB', 'BBBBBBB', 'ABBBBBA', 'ABBBBBA', 'AAABAAA', 'AAABAAA',
    ]);
  });

  it('offers only the borders that come out as drawn', () => {
    const g = blank(19, 21);
    expect(bordersFor(g).map((b) => b.id)).toEqual(['border-line', 'border-double', 'border-dots']);
    for (const b of bordersFor(g)) expect(settle(placeBorder(state(g), b).grid).changed, b.id).toBe(0);
  });

  it('resizes to an odd number of rows, clears, starts new and surprises', () => {
    let s = state(blank());
    for (const height of [12, 20, 5, 61]) {
      const next = updateGridOptions(applySurprise(s, W).grid, W, { height, width: 4 + height }) as RectGrid;
      expect(next.height % 2).toBe(1);
      expect(next.width).toBe(4 + height);
      expect(valid(next)).toBe(true);
      s = applySurprise({ ...s, grid: next }, W);
      expect(valid(s.grid)).toBe(true);
      expect([(s.grid as RectGrid).width, (s.grid as RectGrid).height]).toEqual([next.width, next.height]);
    }
    expect(draw(clearGrid(s.grid))).toEqual(draw(blank(65, 61)));
    expect(draw(startNewDesign(s.grid))).toEqual(draw(blank(65, 61)));
  });

  it('turns another picture into mosaic and says how many squares changed', () => {
    const from = createRectGrid({ width: 10, height: 10, mode: 'color' });
    from.cells[4][4] = { kind: 'color', key: 'B' };
    from.cells[5][5] = { kind: 'color', key: 'B' };
    const { grid, note } = switchTechniqueWithNotice(from, 'rect-mosaic', W);
    expect(valid(grid)).toBe(true);
    expect((grid as RectGrid).height).toBe(11);
    expect(note).toMatch(/Made 11 rows tall/);
    expect(note).toMatch(/Changed \d+ of 110 squares so that it can be crocheted/);
    expect(changedNote(1)).toBe('Changed 1 square so that it can be crocheted.');
    expect(changedNote(0)).toBe('');
  });

  it('keeps the fringe through saving, and opens a damaged picture as one that can be crocheted', () => {
    const g = updateGridOptions(blank(), W, { fringe: true }) as RectGrid;
    const { text } = writePixelPattern(g, { params: W });
    expect(text).toMatch(/Fringe: /);
    expect(compilePattern(text).diagnostics).toEqual([]);
    const back = migratePixelState(JSON.parse(JSON.stringify(state(g)))).grid as RectGrid;
    expect(back.fringe).toBe(true);
    expect(serializeGrid(updateGridOptions(back, W, { fringe: false }))).toBe(serializeGrid(blank()));
    const bad = { ...blank(), cells: blank().cells.map((r) => r.map(() => ({ kind: 'color' as const, key: 'B' }))) };
    const opened = migratePixelState(JSON.parse(JSON.stringify(state(bad)))).grid;
    expect(valid(opened)).toBe(true);
    expect(() => writePixelPattern(opened, { params: W })).not.toThrow();
  });

  it('keeps its messages short, and counts no edge square as a lone stitch', () => {
    const { note } = switchTechniqueWithNotice(buildPixelExample('rect-tapestry-mountain-sunset-42')!, 'rect-mosaic', W);
    expect(note).toMatch(/^Made 27 rows tall/);
    expect(changedOnly(note!)).toMatch(/^Changed \d+ of 1134 squares so that it can be crocheted, \d+ of them at the edge\.$/);
    expect(changedOnly('Nothing to count.')).toBe('Nothing to count.');
    expect(copyIn(MOSAIC_GUIDE, 'UK')).toContain('Work each dc in the back loop');
    expect(copyIn(MOSAIC_GUIDE, 'UK')).toContain('each drop-down tr in the front loop');
    expect(checkPixelGrid(blank(), W).metrics.isolatedCells).toBe(0);
    expect(checkPixelGrid(buildPixelExample('rect-mosaic-linked-diamonds')!, W).metrics.isolatedCells).toBe(0);
    expect(checkPixelGrid(paintMosaic(blank(), [[3, 4]], 'B', 'none').grid, W).metrics.isolatedCells).toBe(1);
  });

  it('picks the two shades of a palette that stand apart most', () => {
    expect(strongestPair([{ hex: '#888888' }, { hex: '#ffffff' }, { hex: '#999999' }, { hex: '#101010' }]).map((c) => c.hex)).toEqual(['#ffffff', '#101010']);
    expect(brushValue(state(blank()))).toEqual({ kind: 'color', key: 'B' });
  });
});
