/** The page's state: what is stored comes back clean, and what a finger draws becomes an outline. */
import { describe, expect, it } from 'vitest';
import { planDrawing, readBack } from '@/core/anything';
import { cleanState, drawn, initialState, makingOf, mirrored, picked, tidyLine, tipped, tried, turnedOnce } from './state';
import { verdict } from './words';
import { bench, keyOf, make, type Reply } from './work';

describe('the state of the page', () => {
  it('starts with a shape that works, and comes back from storage as it was', () => {
    const s = initialState(); expect(cleanState(JSON.parse(JSON.stringify(s)))).toEqual(s); expect(planDrawing(s.line, makingOf(s)).plan.makes).toHaveLength(5);
    const m = tried(picked(s, 'star'), 'cat'); expect(cleanState(JSON.parse(JSON.stringify(m)))).toEqual(m);
  });
  it('the gingerbread man is of one colour with icing, the others have two; colours one has chosen stay', () => {
    const s = initialState(), text = planDrawing(s.line, makingOf(s)).plan.text; expect(s.colours).toHaveLength(1); expect(text).toMatch(/^colors: A Gingerbread #a9683a; B White icing #faf7ef$/m);
    // one round of icing on arm and leg, none on the body
    expect(text.match(/\(B\):/g)).toHaveLength(2); expect(text.slice(text.indexOf('piece Body'), text.indexOf('piece Leg') > text.indexOf('piece Body') ? text.search(/piece (Leg|Arm)/) : undefined)).not.toMatch(/\(B\)/); expect(readBack(text).problems).toEqual([]);
    const star = picked(s, 'star'); expect(star.colours).toHaveLength(2); expect(star.icing).toBeUndefined(); expect(picked(star, 'gingerbread')).toEqual(s);
    const own = { ...s, colours: [{ name: 'Moss', hex: '#667744' }] }; expect(picked(own, 'star').colours).toEqual(own.colours);
  });
  it('survives what is broken', () => {
    for (const bad of [null, 3, [], { v: 2 }, { v: 1, line: 'x', colours: [{ hex: 'red' }], sizeCm: 1e9, stood: 7, gauges: { nope: 1 } }]) { const s = cleanState(bad); expect(s.sizeCm).toBeGreaterThan(5); expect(s.sizeCm).toBeLessThan(50); expect(s.colours.length).toBeGreaterThan(0); }
  });
  it('one half drawn gives both, exactly alike', () => {
    const half = Array.from({ length: 30 }, (_, k): [number, number] => [50 + 30 * Math.sin((k / 29) * Math.PI), 90 - (80 * k) / 29]), l = mirrored(half); expect(l).toHaveLength(60);
    l.slice(30).forEach((p, k) => { expect(p[0]).toBeCloseTo(100 - half[29 - k][0], 1); expect(p[1]).toBe(half[29 - k][1]); });
    const t = tidyLine(l); expect(t.length).toBeGreaterThan(50); expect(t.length).toBeLessThanOrEqual(160); expect(drawn(initialState(), t).shape).toBeUndefined();
  });
  it('a model comes back to where it was after six sides and four turns', () => { let s = initialState().stood; for (let k = 0; k < 6; k++) s = tipped(s); expect(s).toEqual(initialState().stood); for (let k = 0; k < 4; k++) s = turnedOnce(s); expect(s.turn).toBe(0); });
  it('says plainly when it is not like it', () => { const l = { most: 0.05, size: 1 }; expect(verdict({ ...l, mean: 0.01, worst: 0.05 }).short).toBe('Very like it'); expect(verdict({ ...l, mean: 0.03, worst: 0.3 }).tone).toBe('info'); expect(verdict({ ...l, mean: 0.12, worst: 0.4 }).tone).toBe('warning'); });
});

describe('the work', () => {
  it('tells the pattern first, then the shape with the numbers; all of it can be sent to the page', async () => {
    const s = initialState(), got: Reply[] = []; await make({ id: 7, wish: { from: 'drawing', line: s.line, build: 'auto' }, making: makingOf(s) }, (r) => got.push(structuredClone(r)), async () => true);
    expect(got).toHaveLength(2); const [a, b] = got as unknown as { made: { shape: unknown; key: string; likeness: { mean: number } }; done: boolean }[]; expect(a.done).toBe(false); expect(a.made.shape).toBeNull(); expect(b.done).toBe(true); expect(b.made.likeness.mean).toBeLessThan(0.025);
    expect(b.made.key).toBe(keyOf({ wish: { from: 'drawing', line: s.line, build: 'auto' }, making: { ...makingOf(s), title: 'Another name' } }));
  }, 30000);
  it('one piece can be sent too, drawn or from a model', async () => {
    const s = initialState();
    for (const wish of [{ from: 'drawing' as const, line: picked(s, 'tree').line, build: 'auto' as const }, { from: 'model' as const, model: 'bend', stood: s.stood }]) {
      const got: Reply[] = []; await make({ id: 1, wish, making: { ...makingOf(s), sizeCm: 11 } }, (r) => got.push(structuredClone(r)), async () => true);
      const last = got[got.length - 1]; expect('error' in last ? last.error : '').toBe(''); expect('made' in last && last.done && last.made.shape !== null).toBe(true);
    }
  }, 60000);
  it('a drawing that cannot be made gives a sentence, and only the latest wish is answered', async () => {
    const s = initialState(), got: Reply[] = [], take = bench((r) => got.push(r)); const wish = { from: 'drawing' as const, line: s.line, build: 'auto' as const };
    take({ id: 1, wish, making: makingOf(s) }); take({ id: 2, wish: { ...wish, line: [[0, 0], [1, 1], [2, 2]] }, making: makingOf(s) }); await new Promise((r) => setTimeout(r, 400));
    expect(got.map((r) => r.id)).toEqual([2]); expect('error' in got[0] && got[0].error).toMatch(/no inside/);
  });
});
