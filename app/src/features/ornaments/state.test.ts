// The state of the page: starting points, changes, what "Surprise me" keeps, and what is read back from storage.
import { describe, expect, it } from 'vitest';
import { drawForm, drawnFrom, FORM_STYLES, SHAPES, takesSecond, withForm, type Shape } from '@/core/form';
import { contrast } from '@/features/balls/words';
import { change, cleanDesign, cleanOrnaments, designOf, initialOrnaments, initialShape, keepOf, keyOf, savedShape, settle, shapeOf, styleShown, styleState, stylesOf, surprised, withStyle } from './state';
import { paintFor, PAINTS } from './words';

const style = (id: string) => FORM_STYLES.find((s) => s.id === id)!, S = (id: string) => styleState(style(id));

describe('starting points', () => {
  it('every shape opens on its first design; a design is known again whatever its size, thread and colours', () => {
    for (const shape of SHAPES) { const s = initialShape(shape); expect(s.design).toEqual(stylesOf(shape)[0].design); expect(shapeOf(initialOrnaments(), shape)).toEqual(s); }
    for (const x of FORM_STYLES) { const s = S(x.id); expect(styleShown(s.design), x.id).toBe(x.id); expect(styleShown(change(s, { color: { name: 'X', hex: '#aa2222' } }).design)).toBe(x.id); expect(styleShown({ ...s.design, order: 99 })).toBeUndefined(); }
  });
  it('another design keeps the size, thread and colours that were chosen, and nothing else', () => {
    const s = change(change(S('garland-tree'), { size: { high: 100, wide: 65 } }), { color: { name: 'Plum', hex: '#7b4a68' } }), t = withStyle(change(s, { order: 4 }), style('candy-tree'));
    expect(t.design).toMatchObject({ title: 'Candy tree', idea: 'twist', order: style('candy-tree').design.order, size: { high: 100, wide: 65 }, color: { name: 'Plum' } }); expect(t.mine).toEqual({ size: true, color: true }); expect(withStyle(S('garland-tree'), style('candy-tree')).design).toEqual(style('candy-tree').design);
    // a bell for the ball that is there, whatever the design's own ball
    expect(withStyle(change(S('chapel-bell'), { size: { ball: 60 } }), style('star-bell')).design.size.ball).toBe(60);
  });
});

describe('a change', () => {
  it('is settled, and only that; what had to give way is let go', () => {
    const a = change(S('garland-tree'), { order: 5 }), b = change(a, { idea: 'boughs' }); expect(a.mine).toEqual({ order: true }); expect(b.design.order).not.toBe(5); expect(b.mine).toEqual({ idea: true }); expect(settle(b, 'idea', false).mine).toEqual({});
    expect(change({ ...S('garland-tree'), seed: 7 }, { order: 5 }).seed).toBeUndefined();
  });
  it('a second colour: can be told from the first, goes when it is taken away, and brings puffs to a web', () => {
    const w = change(S('snowy-fir'), { second: { name: 'Nearly', hex: '#3f6a56' } }); expect(w.design.color.hex).not.toBe('#3f6a55'); expect(w.design.second!.hex).toBe('#3f6a56');
    const none = change(S('snowy-fir'), { second: undefined }); expect(none.design.second).toBeUndefined(); expect(none.mine.second).toBeUndefined();
    const web = change(change(S('garland-tree'), { idea: 'web' }), { second: { name: 'Red', hex: '#a83232' } }); expect(web.design.form).toBe(1); expect(takesSecond(web.design)).toBe(true);
    // one the idea has no use for waits, and is not in the pattern
    const d = change(S('snowy-fir'), { idea: 'diamonds' }); expect(d.design.second).toBeDefined(); expect(designOf(d).second).toBeUndefined();
  });
  it('the form is seen behind the thread', () => {
    for (const x of FORM_STYLES) expect(contrast(S(x.id).paint, x.design.color.hex), x.id).toBeGreaterThan(1.6);
    const dark = change(S('chapel-bell'), { color: { name: 'Red', hex: '#a32626' } }); expect(dark.paint).not.toBe('#a32626'); expect(PAINTS.some((p) => p.hex === paintFor({ shape: 'tree', color: { name: 'x', hex: '#777777' } }))).toBe(true);
  });
  it('the same stitches under another name or in other colours have the same key; one or two colours make a difference', () => {
    const d = designOf(S('garland-tree')); expect(keyOf({ ...d, title: 'x', seed: 4, color: { name: 'y', hex: '#000000' } })).toBe(keyOf(d)); expect(keyOf({ ...d, second: undefined })).not.toBe(keyOf(d)); expect(keyOf({ ...d, edge: 'points' })).not.toBe(keyOf(d)); expect(keyOf({ ...d, size: { high: 130, wide: 80 } })).not.toBe(keyOf(d)); expect(keyOf({ ...d, size: { high: d.size.high, wide: d.size.wide } })).toBe(keyOf(d));
  });
});

describe('"Surprise me"', () => {
  it('is told what is settled, the shape always', () => { const s = change(change(S('chapel-bell'), { size: { ball: 45 } }), { edge: 'points' }); expect(keepOf(s)).toEqual({ shape: 'bell', size: s.design.size, edge: 'points' }); expect(keepOf(S('chapel-bell'))).toEqual({ shape: 'bell' }); });
  it('a drawn one has its number, and keeps what was settled', () => { const s = change(S('chapel-bell'), { edge: 'points' }), d = drawForm(drawnFrom(5, 'bell'), 5, keepOf(s)), t = surprised(s, 5, d); expect(t.seed).toBe(5); expect(t.mine).toEqual({ edge: true }); expect(t.design.edge).toBe('points'); expect(designOf(t).seed).toBe(5); expect(contrast(t.paint, t.design.color.hex)).toBeGreaterThan(1.6); });
});

describe('what was stored', () => {
  it('comes back as it was', () => {
    let s = initialOrnaments(); for (const shape of SHAPES) s = { ...s, of: { ...s.of, [shape]: change(S(stylesOf(shape)[1].id), { order: stylesOf(shape)[1].design.order }) } };
    expect(cleanOrnaments(JSON.parse(JSON.stringify(s)))).toEqual(JSON.parse(JSON.stringify(s)));
    for (const x of FORM_STYLES) expect(cleanDesign(JSON.parse(JSON.stringify(x.design))), x.id).toEqual(x.design); for (let k = 0; k < 40; k++) for (const shape of SHAPES) { const { seed: _s, ...d } = drawForm(drawnFrom(k, shape), k, { shape }); expect(cleanDesign(JSON.parse(JSON.stringify(d)))).toEqual(d); }
  });
  it('broken or foreign files open all the same', () => {
    const good = { v: 1, of: { tree: JSON.parse(JSON.stringify(S('garland-tree'))) } };
    for (const bad of [null, 3, 'x', [], {}, { v: 2 }, { v: 1, of: 3 }, { v: 1, of: { tree: 1, moon: {} } }]) expect(cleanOrnaments(bad)).toEqual(initialOrnaments());
    for (const patch of [{ idea: 'knots' }, { shape: 'moon' }, { size: null }, { size: { high: 'tall' } }, { color: { hex: 'red' } }, { edge: 'x' }]) expect(cleanDesign({ ...good.of.tree.design, ...patch })).toBeNull();
    const far = cleanDesign({ ...good.of.tree.design, size: { high: 99999, wide: 1 }, order: 4000, title: '# x\ny', hookMm: -4 })!; expect(far.size.high).toBe(200); expect(far.size.wide).toBe(50); expect(far.order).toBeLessThan(13); expect(far.title).not.toMatch(/[#\n]/); expect(withForm(far, {})).toEqual(far);
    // a tree that was stored under another shape's name is not taken for one
    expect(cleanOrnaments({ v: 1, of: { bell: good.of.tree } }).of.bell).toBeUndefined();
  });
  it('a pattern saved from the page opens it again; any other does not', () => {
    const s = surprised(S('chapel-bell'), 9, S('star-bell').design), saved = { generator: 'lace-form', input: JSON.parse(JSON.stringify({ design: designOf(s), terms: 'UK', paint: s.paint })) }, got = savedShape(saved, initialOrnaments())!;
    expect(got.shape).toBe('bell' satisfies Shape); expect(got.state.terms).toBe('UK'); expect(got.state.of.bell!.design).toEqual({ ...S('star-bell').design }); expect(got.state.of.bell!.seed).toBe(9); expect(got.state.of.bell!.mine).toEqual({});
    for (const x of [undefined, { generator: 'ball', input: saved.input }, { generator: 'lace-form', input: {} }]) expect(savedShape(x, initialOrnaments())).toBeNull();
  });
});
