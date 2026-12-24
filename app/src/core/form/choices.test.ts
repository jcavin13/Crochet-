// What the page offers for each shape, and what goes with what.
import { describe, expect, it } from 'vitest';
import { cardSheets } from './sheets';
import { cannot, certainForm, edgesFor, FORM_IDEAS, FORM_STYLES, formLiesWell, formsNearBy, formsOf, formThreads, ideasFor, leastIn, MEASURES, nearestForm, onTriedForm, ordersFor, planForm, SHAPES, sizeFor, sketchForm, takesSecond, tooLarge, VARIANTS, withForm, type FormDesign } from './index';

const design = (id: string): FormDesign => FORM_STYLES.find((s) => s.id === id)!.design, first = (shape: string) => FORM_STYLES.find((s) => s.design.shape === shape)!.design;

describe('what is offered', () => {
  it('every shape has ideas, repeats and edges; the designs are made of what is offered', () => {
    for (const shape of SHAPES) { expect(ideasFor(shape).length, shape).toBeGreaterThanOrEqual(5); expect(new Set(ideasFor(shape)).size).toBe(ideasFor(shape).length); for (const i of ideasFor(shape)) { expect(FORM_IDEAS).toContain(i); expect(ordersFor(shape, i).length).toBeGreaterThan(0); } }
    for (const { id, design: d } of FORM_STYLES) { expect(ideasFor(d.shape), id).toContain(d.idea); expect(ordersFor(d.shape, d.idea, d), id).toContain(d.order); expect(edgesFor(d), id).toContain(d.edge); expect(withForm(d, {}), id).toEqual(d); if (d.second) expect(takesSecond(d), id).toBe(true); }
  });
  for (const shape of SHAPES) it(`${shape}: every idea can be sketched, in its usual size`, { timeout: 60000 }, () => {
    for (const idea of ideasFor(shape)) { const orders = ordersFor(shape, idea), d = withForm(shape === 'icicle' ? design('twisted-icicle') : first(shape), { idea, order: orders[Math.floor(orders.length / 2)] }), p = sketchForm(d); expect(p.pieces.length, idea).toBe(formsOf(d).length); expect(p.stitches, idea).toBeGreaterThan(400); expect(p.warnings, idea).toEqual([]); }
  });
  it('sizes the way a maker has them: the ball for a bell, the length of an egg, round the jar', () => {
    expect(MEASURES.bell.map((m) => m.key)).toEqual(['ball']); expect(MEASURES.egg.map((m) => m.key)).toEqual(['high']); expect(MEASURES.lantern.map((m) => m.key)).toEqual(['around', 'high']);
    expect(sizeFor('bell', { ball: 50 })).toEqual({ ball: 50, wide: 82, high: 78 }); expect(sizeFor('egg', { high: 80 })).toEqual({ high: 80, wide: 60 }); expect(sizeFor('angel', { high: 120 })).toEqual({ ball: 24, wide: 77, high: 120 });
    // the smallest and the largest of all are forms that can be, and cones whose card can be printed
    for (const shape of SHAPES) for (const end of ['least', 'most'] as const) { const size = sizeFor(shape, Object.fromEntries(MEASURES[shape].map((m) => [m.key, m[end]]))), [f] = formsOf({ ...first(shape), size }); if (shape !== 'lantern' && shape !== 'egg') expect(cardSheets(f)?.length, `${shape} ${end}`).toBeGreaterThan(0); }
    // thicker thread needs more room
    for (const t of formThreads()) for (const shape of SHAPES) for (const m of MEASURES[shape]) { expect(leastIn(m, t.id)).toBeGreaterThanOrEqual(m.least); expect(leastIn(m, t.id)).toBeLessThanOrEqual(m.most); } expect(leastIn(MEASURES.tree[0], 'fingering-1_2.75mm')).toBeGreaterThan(MEASURES.tree[0].least);
  });
});

describe('a change', () => {
  it('puts right what no longer goes with it, and nothing else', () => {
    const d = design('garland-tree'), t = withForm(d, { idea: 'tiers' }); expect(t).toMatchObject({ idea: 'tiers', edge: 'flounce', order: 6, size: d.size, color: d.color }); expect(withForm(t, { idea: 'web' }).edge).toBe('scallops');
    expect(withForm({ ...d, idea: 'web', form: 1 }, { idea: 'petals' }).form).toBeUndefined(); expect(withForm(d, { order: 12 }).order).toBe(6); expect(withForm(d, { form: 7 }).form).toBeUndefined();
    expect(withForm(design('chapel-bell'), { edge: 'plain' }).flare).toBeUndefined(); expect(withForm(design('chapel-bell'), { edge: 'points' }).flare).toBe(1);
    // the size follows its measures, and is kept as it is while none of them changes
    const b = design('chapel-bell'); expect(withForm(b, { size: { ball: 60 } }).size).toEqual({ ball: 60, wide: 98, high: 94 }); expect(withForm(design('feather-angel'), { order: 5 }).size).toEqual(design('feather-angel').size); expect(withForm(b, { size: { ball: 999 } }).size.ball).toBe(70);
    expect(withForm(design('garland-tree'), { threadId: 'fingering-1_2.75mm', size: { high: 70, wide: 50 } }).size.high).toBeGreaterThan(70);
  });
  it('rows of fans round a jar take as many repeats as go round it', () => {
    const s = design('shell-lantern'), at = (around: number) => withForm(s, { size: { around, high: 85 } }).order; expect([at(180), at(205), at(230), at(256), at(360)]).toEqual([7, 8, 9, 10, 14]);
    expect(withForm(design('little-town'), { idea: 'boughs' })).toMatchObject({ order: 9, edge: 'loops' }); expect(ordersFor('lantern', 'boughs', s)).toEqual([9]); expect(ordersFor('lantern', 'web', s)).toEqual(ordersFor('lantern', 'web'));
  });
  it('variants have names, and every one can be chosen', () => { for (const [i, names] of Object.entries(VARIANTS)) { expect(names.length, i).toBeGreaterThan(1); expect(new Set(names).size).toBe(names.length); } expect(withForm(first('lantern'), { idea: 'belt', form: 2 }).form).toBe(2); });
});

describe('the nearest that lies well', () => {
  it('sizes first where the size is one\'s own, repeats first where a jar, a ball or an egg is given; each once', () => {
    const tree = formsNearBy(design('garland-tree')), jar = formsNearBy(design('diamond-panes')); expect(tree[0].size.high).not.toBe(design('garland-tree').size.high); expect(jar[0].size).toEqual(design('diamond-panes').size); expect(jar[0].order).not.toBe(design('diamond-panes').order);
    for (const xs of [tree, jar]) { expect(xs.length).toBeGreaterThan(6); expect(new Set(xs.map((x) => JSON.stringify(x))).size).toBe(xs.length); for (const x of xs) expect(withForm(x, {})).toEqual(x); }
  });
  it('is found, and lies well; it gives up in time', { timeout: 60000 }, () => {
    const d = withForm(first('egg'), { idea: 'star', order: 7, size: { high: 60 } }), n = nearestForm(d, 1, () => 0); expect(n).not.toBeNull(); expect(formLiesWell(n!)).toBe(true); expect(planForm(n!.design).text).toBe(n!.text); let t = 0; expect(nearestForm(d, 1, () => (t += 2))).toBeNull();
  });
  it('a star is for the crown of a small bell: said at once, and the nearest is the largest that goes', { timeout: 60000 }, () => {
    const d = withForm(first('bell'), { idea: 'star' }); expect(d.size.ball).toBe(50); expect(tooLarge(d)).toBe(true); expect(tooLarge(design('star-bell'))).toBe(false); expect(formsNearBy(d)[0].size.ball).toBe(45); expect(nearestForm(d, 1, () => 0)!.design.size.ball).toBe(45);
  });
  it('for every idea there is one that is known to lie well, to offer when none is found in time', () => {
    for (const shape of SHAPES) for (const idea of ideasFor(shape)) {
      const d = withForm(first(shape), { idea }), c = certainForm({ ...d, order: 99, title: 'Mine', color: { name: 'X', hex: '#123456' } })!; expect(c, `${shape} ${idea}`).toMatchObject({ shape, idea, title: 'Mine', color: { name: 'X' } }); expect(certainForm(c)).toBeNull();
      expect(ordersFor(shape, idea, c), `${shape} ${idea}`).toContain(c.order); expect(edgesFor(c)).toContain(c.edge); expect(withForm(c, {})).toEqual(c); expect(formsNearBy({ ...d, order: ordersFor(shape, idea, d)[0] }).length).toBeGreaterThan(1);
    }
    expect(certainForm({ ...first('tree'), order: 5, threadId: 'fingering-1_2.75mm' })).toBeNull();
  });
  if (process.env.FORMS === 'all') for (const shape of SHAPES) for (const idea of ideasFor(shape)) it(`${shape} ${idea}: the one that is known to lie well does`, { timeout: 180000 }, () => { expect(planForm(certainForm({ ...withForm(first(shape), { idea }), order: 99 })!).warnings).toEqual([]); });
  it('stops in the middle of a design when the time is up', () => {
    // (every look at the clock takes a second: the first draft of the first design is the last)
    let t = 0, n = 0; onTriedForm(() => n++); expect(nearestForm(withForm(first('egg'), { idea: 'star', order: 7, size: { high: 60 } }), 0.5, () => (t += 0.4))).toBeNull(); onTriedForm(() => {}); expect(n).toBeLessThan(3);
  });
  it('what cannot be made is told from a fault of the program', () => { let e: unknown; try { sketchForm({ ...first('tree'), idea: 'star' }); } catch (x) { e = x; } expect(cannot(e)).toBe(true); expect(cannot(new TypeError('x'))).toBe(false); });
});
