// "Surprise me" for the shapes: from a seed, keeping what is settled. Not fixed yet: golden hashes come with version 1, at the release.
import { describe, expect, it } from 'vitest';
import { cannot, drawForm, drawnFrom, edgesFor, FORM_GENERATOR_VERSION, formFaults, ideasFor, MEASURES, nameWord, ordersFor, randomForm, SHAPES, sketchForm, takesSecond, withForm, type FormDesign, type FormKeep, type Shape } from './index';

const draws = (shape: Shape, n: number, keep: Partial<FormKeep> = {}) => Array.from({ length: n }, (_, seed) => drawForm(drawnFrom(seed, shape), seed, { shape, ...keep }));

describe('a draw', () => {
  it('is the same for the same seed, another for another; version 0 until the release', () => {
    expect(FORM_GENERATOR_VERSION).toBe(0);
    for (const shape of SHAPES) { expect(draws(shape, 20)).toEqual(draws(shape, 20)); expect(new Set(draws(shape, 20).map((d) => JSON.stringify([d.idea, d.order, d.edge, d.size, d.form, d.color.hex]))).size, shape).toBeGreaterThan(14); }
  });
  it('is made of what is offered, and every idea comes up', () => {
    for (const shape of SHAPES) {
      const all = draws(shape, 300); expect(new Set(all.map((d) => d.idea)).size, shape).toBe(ideasFor(shape).length);
      for (const d of all) { expect(withForm(d, {})).toEqual(d); expect(ordersFor(shape, d.idea, d)).toContain(d.order); expect(edgesFor(d)).toContain(d.edge); if (d.second) expect(takesSecond(d)).toBe(true); expect(d.title.length).toBeGreaterThan(3); expect(MEASURES[shape].every((m) => d.size[m.key]! >= m.least && d.size[m.key]! <= m.most)).toBe(true); }
    }
  });
  it('is called after its look, and numbers close to each other have other names', () => {
    for (const shape of SHAPES) for (const [k, d] of draws(shape, 64).entries()) { expect(d.title).toMatch(new RegExp(`^${nameWord(k)} [a-z]+ ${shape}$`)); if (k) expect(nameWord(k)).not.toBe(nameWord(k - 1)); }
    expect(new Set(Array.from({ length: 200 }, (_, k) => nameWord(k))).size).toBe(32);
  });
  it('keeps what is settled', () => {
    const color = { name: 'Mine', hex: '#123456' }, second = { name: 'Other', hex: '#eeeeee' };
    for (const d of draws('lantern', 60, { size: { around: 251, high: 95 }, color })) { expect(d.size).toEqual({ around: 251, high: 95 }); expect(d.color).toEqual(color); }
    for (const d of draws('tree', 60, { second })) { expect(d.second).toEqual(second); expect(takesSecond(d)).toBe(true); } for (const d of draws('bell', 60, { idea: 'petals', edge: 'points' })) expect([d.idea, d.edge]).toEqual(['petals', 'points']);
    for (const d of draws('egg', 60, { order: 9 })) expect(d.order).toBe(9); for (const d of draws('angel', 40, { threadId: 'fingering-1_2.75mm' })) expect(d.threadId).toBe('fingering-1_2.75mm');
  });
});

describe('a surprise', () => {
  it('is worked out and lies well; the same number gives it again', { timeout: 60000 }, () => {
    const p = randomForm(3, { shape: 'egg', idea: 'diamonds' }), q = randomForm(3, { shape: 'egg', idea: 'diamonds' }); expect(q.text).toBe(p.text); expect(formFaults(p)).toEqual([]); expect(p.design.idea).toBe('diamonds'); expect(p.design.seed).toBe(3);
  });
  it('faults are seen: nothing but loops is dull, very long loops hang', () => {
    const d: FormDesign = { title: 't', shape: 'tree', size: { wide: 80, high: 125 }, idea: 'web', order: 4, edge: 'loops', threadId: 'thread-10_1.5mm', color: { name: 'White', hex: '#ffffff' } }, p = sketchForm(d), bare = { ...p, pieces: p.pieces.map((x) => ({ ...x, rounds: x.rounds.map((r) => ({ ...r, tier: { ...r.tier!, spots: r.tier!.spots.map((s) => ({ ...s, e: { kind: 'sp' as const, len: 15 } })) } })) })) };
    expect(formFaults(bare)).toEqual(expect.arrayContaining(['dull', 'long loops'])); expect(formFaults({ ...p, warnings: ['x'] })).toContain('lies badly');
  });
  it('says so when nothing can be made', () => { let e: unknown; try { randomForm(1, { shape: 'lantern', idea: 'belt', size: { around: 230, high: 50 } }); } catch (x) { e = x; } expect(cannot(e)).toBe(true); });
});
