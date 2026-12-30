/**
 * The page and its painting room: where everything stands; that a stroke is on the piece and in the pattern at once, however the room is
 * left; that Undo works across its door and brings back all that went with a picture; that an old stored page gives the same pattern.
 * Opening and leaving by button, Escape, back and reload need a browser: `room.check.mjs` does it in one.
 */
import { readFileSync } from 'node:fs';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { paramSetById } from '@/core/params';
import { PIXEL_EXAMPLES, PIXEL_TECHNIQUES, writePixelPattern, type PixelGrid } from '@/core/pixel';
import { PixelEditor, type PixelTab } from './PixelEditor';
import { readPixel } from './read';
import { samePicture, switchShape } from './shapeSwitch';
import { applySurprise, initialPixelState, migratePixelState, resolveParams, switchTechnique, type PixelEditorState } from './state';
import { broughtBack, useEditing } from './useEditing';

const W = paramSetById('worsted-4_5.0mm')!;
const page = (state: PixelEditorState, tab: PixelTab = 'change', painting = false) => renderToStaticMarkup(<MemoryRouter><PixelEditor state={state} setState={() => {}} tab={tab} painting={painting} /></MemoryRouter>);
const text = (html: string) => html.replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const room = (html: string) => html.slice(html.indexOf('<dialog class="px-room"'));
const start = (id = PIXEL_EXAMPLES[0].id): PixelEditorState => { const ex = PIXEL_EXAMPLES.find((e) => e.id === id)!; return { ...initialPixelState(), grid: ex.build(), paramsId: ex.paramsId }; };
const patternOf = (s: PixelEditorState) => writePixelPattern(s.grid, { params: resolveParams(s.paramsId), terms: s.terms }).text;

/** The page's own hand on the picture, held the way the page and the room hold it. */
function hands(first: PixelEditorState) {
  const at = { state: first, all: null as unknown as ReturnType<typeof useEditing> };
  const Probe = () => { at.all = useEditing({ state: first, setState: (s) => { at.state = s; }, params: resolveParams(first.paramsId) }); return null; };
  renderToStaticMarkup(<Probe />);
  return at;
}
const row = (r: number, from: number, to: number) => Array.from({ length: to - from + 1 }, (_, i): [number, number] => [r, from + i]);

describe('the page', () => {
  it('stands in the order of the shared page, with everything that is not painting in a group that shows its answer', () => {
    const html = page(start()), at = (x: string) => { const i = html.indexOf(x); expect(i, x).toBeGreaterThan(-1); return i; };
    const order = ['Pixel pictures', '>Crochet it<', '>Print<', '>Save<', '>Flat<', '>Round<', 'class="px-piece"', '>Squares<', '>In yarn<', '>Paint<', '>Surprise me<', 'aria-label="Undo"', 'class="ds-line__name"', 'Start from a design', 'Empty grid', '>Change it<', '<h3>How it is made</h3>', '<h3>Colours</h3>', '<h3>Size</h3>', '<h3>Yarn and hook</h3>', '<h3>Name</h3>', '<h3>From a photo</h3>', '<h3>Surprise me</h3>'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect([...html.matchAll(/role="tab"[^>]*>([^<]*)/g)].map((m) => m[1])).toEqual(['Change it', 'Pattern', 'Chart', 'Rows', 'Yarn']);
    expect(html).not.toContain('px-room');
  });

  it('the room has every tool, the yarns or stitches, zoom, symmetry, Undo, Redo, Clear and Done, for every technique', () => {
    for (const t of PIXEL_TECHNIQUES) {
      const s = { ...initialPixelState(), grid: switchTechnique(initialPixelState().grid, t, W) }, html = room(page(s, 'change', true));
      for (const tool of ['Paint', 'Erase', 'Fill', 'Select', 'Stamps', 'Move']) expect(html, `${t} ${tool}`).toContain(`<span>${tool}</span></button>`);
      for (const name of ['aria-label="Undo"', 'aria-label="Redo"', '>Clear<', '>Done<', 'aria-label="Zoom in"', 'aria-label="Zoom out"', 'aria-label="Reset zoom to fit"', 'Symmetry:']) expect(html, `${t} ${name}`).toContain(name);
      expect(html, `${t}: messages of the app`).toContain('class="ui-toaster"'); // those of the page lie under the room
      expect(html.includes('aria-label="Edit colours"'), t).toBe(s.grid.mode === 'color');
      expect(html.includes('aria-label="Kind of stitch"'), t).toBe(s.grid.mode === 'stitch');
      expect(html.includes('Paint fills squares, Erase opens them.'), t).toBe(s.grid.mode === 'filet');
    }
  });

  it('a saved picture, a warning and the way back to an earlier picture are said under the piece', () => {
    const flat = start(), round = { ...flat, ...switchShape(flat, 'round', W) }, changed = { ...round, grid: { ...round.grid, cells: round.grid.cells.map((c, i) => (i === 3 ? c.map(() => ({ kind: 'color' as const, key: 'A' })) : c)) } as PixelGrid }, back = { ...changed, ...switchShape(changed, 'rect', W) };
    const html = page(back); expect(html.indexOf('Bring earlier back')).toBeGreaterThan(html.indexOf('class="px-piece"')); expect(html.indexOf('Bring earlier back')).toBeLessThan(html.indexOf('Start from a design'));
  });
});

describe('painting', () => {
  it('a stroke is on the piece and in the pattern, and is one step for Undo, in the room and after it', () => {
    const first = start(), h = hands(first);
    h.all.paint([[9, 3]], true); h.all.paint(row(9, 4, 9), false); h.all.paint(row(9, 10, 14), false);
    const during = h.state.grid; expect(samePicture(during, first.grid)).toBe(false); expect(h.state.sourceKind).toBe('custom');
    h.all.endStroke(); // the brush is lifted, or the room is left in the middle of the stroke
    expect(h.state.grid).toEqual(during); expect(patternOf(h.state)).not.toBe(patternOf(first));
    expect(page(h.state)).toContain('class="px-piece"'); expect(text(page(h.state, 'rows'))).toContain('Row 10'); expect(page(h.state, 'rows')).not.toBe(page(first, 'rows'));
    // the room is gone; the page's own Undo and Redo
    h.all.undo(); expect(h.state.grid).toEqual(first.grid); expect(patternOf(h.state)).toBe(patternOf(first));
    h.all.redo(); expect(h.state.grid).toEqual(during);
  });

  it('a stroke that begins beside the picture can be undone too; Undo waits for the end of a stroke', () => {
    const first = start(), h = hands(first);
    h.all.paint(row(5, 3, 8), false); const during = h.state.grid; h.all.undo(); expect(h.state.grid).toBe(during);
    h.all.endStroke(); h.all.undo(); expect(h.state.grid).toEqual(first.grid);
  });

  it('a second finger takes back what the first one painted, and an untouched design stays one', () => {
    const first = start(), h = hands(first);
    h.all.paint([[9, 3]], true); h.all.paint(row(9, 4, 6), false); h.all.cancelStroke();
    expect(h.state.grid).toBe(first.grid); expect(h.state.sourceKind).toBe('example');
  });

  it('mosaic: what is painted can be crocheted, across the door as well', () => {
    const h = hands(start('rect-mosaic-tide-lines')), first = h.state;
    h.all.paint([[20, 10]], true); h.all.paint(row(20, 11, 18), false); h.all.paint(row(21, 11, 18), false); h.all.endStroke();
    expect(migratePixelState(JSON.parse(JSON.stringify(h.state))).grid).toEqual(h.state.grid);
    if (h.state.grid !== first.grid) { h.all.undo(); expect(h.state.grid).toEqual(first.grid); }
  });
});

describe('Undo after something else took the place of the picture', () => {
  it('brings the yarn, and the picture kept on the other shape, back with it', () => {
    const flat = start(), both = { ...flat, ...switchShape(flat, 'round', W) } as PixelEditorState, h = hands(both), ex = PIXEL_EXAMPLES.find((e) => e.paramsId !== both.paramsId)!;
    h.all.replace({ ...both, grid: ex.build(), paramsId: ex.paramsId, sourceKind: 'example', shapePair: undefined, earlierPictures: undefined });
    expect(h.state.shapePair).toBeUndefined(); expect(patternOf(h.state)).not.toBe(patternOf(both));
    h.all.undo(); expect(h.state.grid).toBe(both.grid); expect(h.state.paramsId).toBe(both.paramsId); expect(h.state.shapePair).toBe(both.shapePair); expect(patternOf(h.state)).toBe(patternOf(both));
    h.all.redo(); expect(h.state.paramsId).toBe(ex.paramsId); expect(samePicture(h.state.grid, ex.build())).toBe(true);
  });
  it('another yarn alone is a step as well', () => {
    const h = hands(start()), was = h.state; h.all.replace({ ...was, paramsId: 'dk-3_4.0mm' }); expect(h.state.paramsId).toBe('dk-3_4.0mm'); h.all.undo(); expect(h.state.paramsId).toBe(was.paramsId);
  });
  it('an older variation is not called by the number of a newer one, and the numbers go on', () => {
    const h = hands(start()), one = applySurprise(h.state, W); h.all.replace(one); const two = applySurprise(h.state, W); h.all.replace(two);
    h.all.undo(); expect(h.state.seed).toBe(two.seed); expect(h.state.sourceKind).toBe('custom'); h.all.redo(); expect(h.state.sourceKind).toBe('seed');
    expect(broughtBack(h.state, h.state.grid, undefined)).toEqual(h.state);
  });
});

describe('what is stored, and what is read', () => {
  it('a page stored before the painting room opens with the same picture and the same pattern', () => {
    for (const ex of PIXEL_EXAMPLES) {
      // as `pixel:state` was written: every field of then, and none since
      const old = { version: 2, grid: ex.build(), paramsId: ex.paramsId, terms: 'US', tool: 'select', activeColorKey: 'B', activeStitch: 'fp', rectSymmetry: 'mirror-x', roundSymmetry: 'none', roundSymOrder: 6, trueAspect: true, seed: 4, sourceKind: 'custom' };
      const now = migratePixelState(JSON.parse(JSON.stringify(old)));
      expect(now.grid, ex.id).toEqual(old.grid); expect(now.tool).toBe('select');
      const lines = patternOf(now).split('\n\n').slice(1).join('\n').split('\n').filter((l) => /^R(ow|nd)/.test(l)), html = text(page(now, 'pattern'));
      expect(patternOf(now), ex.id).toBe(writePixelPattern(old.grid, { params: resolveParams(ex.paramsId), terms: 'US' }).text);
      expect(html, ex.id).toContain(lines[1].slice(lines[1].indexOf(': ') + 2, 60).trim());
    }
  });
  it('no line is lost when the pattern is set to be read: rows, rows that take turns, rows over several lines, notes', () => {
    for (const ex of PIXEL_EXAMPLES) for (const terms of ['US', 'UK'] as const) {
      const t = writePixelPattern(ex.build(), { params: resolveParams(ex.paramsId), terms }).text, r = readPixel(t), body = t.slice(t.indexOf('\n\n')).replace(/\n {2}(?=\S)/g, ' ').split('\n').filter((l) => l.trim()), notes = /^notes: (.*)$/m.exec(t)?.[1];
      const said = [...r.before.filter((n) => n !== notes).map((n) => `# ${n}`), ...r.parts.flatMap((p) => p.steps).map((s) => (s.kind === 'round' ? `${s.label}${s.thread ? ` (${s.thread})` : ''}: ${s.text}${s.count ? ` ${s.count}` : ''}` : s.kind === 'note' ? `# ${s.text}` : s.text)), ...r.after.map((s) => s.text)];
      expect(said, `${ex.id} ${terms}`).toEqual(body); if (notes) expect(r.before[0]).toBe(notes);
      expect(r.parts[0].name).toBe(ex.technique.startsWith('round') ? 'The rounds' : 'The rows');
    }
  });
  it('the drawing takes no touch from the page outside the room, and all of it inside', () => {
    const css = readFileSync(new URL('./pixel.css', import.meta.url), 'utf8');
    expect(css).toMatch(/\.px-canvas-svg \{[^}]*touch-action: none/); expect(css).not.toMatch(/\.px-(still|piece)[^{]*\{[^}]*touch-action: none/); expect(css).toContain('html:has(.px-room[open]) { overflow: hidden; }');
  });
});
