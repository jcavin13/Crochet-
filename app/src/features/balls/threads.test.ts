// Everything on the page that has to do with colours goes by one list (threads.ts): the first thread, and the second for the ideas that can have one.
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { BALL_STYLES, ballStyle, dressText, IDEAS, sketchBall, TWO_COLOURS, type BallColor, type BallDesign } from '@/core/ball';
import { Controls } from './Controls';
import { keyOf } from './key';
import { change, cleanBallsState, designOf, initialBallsState, keepOf, surprised, withStyle, type BallsState } from './state';
import { inksOf, takes, THREADS } from './threads';
import { BALLOONS, balloonFor, balloonOf, secondFor, THREAD_COLORS, unlike } from './words';

const named = (n: string): BallColor => THREAD_COLORS.find((c) => c.name === n)!, RED = named('Holly red'), WHITE = named('White'), PLUM = named('Plum'), PINE = named('Pine');
const S0 = initialBallsState(), of = (id: string) => withStyle(S0, ballStyle(id)!);
const show = (s: BallsState) => renderToStaticMarkup(createElement(Controls, { state: s, commit: () => {}, barred: () => false, onTitle: () => {} })).replace(/<[^>]*>/g, ' ');

describe('the threads of a ball', () => {
  it('every ball has the first, the ideas for two colours may have the second; a hue makes no other ball, another colour does', () => {
    const d = BALL_STYLES[0].design; expect(THREADS.map((t) => t.key)).toEqual(['color', 'second']); expect(inksOf(d)).toEqual([{ mark: 'A', color: d.color }]); expect(keyOf({ ...d, color: RED })).toBe(keyOf(d));
    expect(IDEAS.filter((i) => takes(THREADS[1], i)).sort()).toEqual([...TWO_COLOURS].sort());
    const cone: BallDesign = { ...ballStyle('fir-cone')!.design, second: RED }; expect(inksOf(cone).map((i) => i.color.name)).toEqual(['Ecru', 'Holly red']); expect(keyOf(cone)).not.toBe(keyOf(ballStyle('fir-cone')!.design)); expect(keyOf({ ...cone, second: PLUM })).toBe(keyOf(cone));
    expect(dressText('title: a\ncolors: A x #000000; B y #111111\n', cone)).toBe(`title: Fir cone\ncolors: A Ecru ${cone.color.hex}; B Holly red #a83232\n`);
  });
  it('the second is added, changed, kept, stored and taken away', () => {
    const s0 = of('fir-cone'), s = change(s0, { second: RED }); expect(s.design.second).toEqual(RED); expect(keepOf(s)).toEqual({ second: RED }); expect(cleanBallsState(JSON.parse(JSON.stringify(s)))).toEqual(s);
    expect(show(s0)).toContain('Add a second colour'); expect(show(s)).toContain('One colour only'); expect(show(S0)).not.toMatch(/second colour/i);
    expect(designOf(change(s, { second: { name: ' ', hex: '#7b4a68' } })).second?.name).toBe('Colour B');
    const gone = change(s, { second: undefined }); expect('second' in gone.design).toBe(false); expect(gone.mine).toEqual({}); expect(keyOf(gone.design)).toBe(keyOf(s0.design));
  });
  it('an idea that has no use for it does without, and it is there again for the next that has', () => {
    const s = change(of('red-roofs'), { idea: 'leaves' }); expect(designOf(s).second).toBeUndefined(); expect(show(s)).not.toMatch(/second colour/i); expect(designOf(change(s, { idea: 'scales' })).second).toEqual(RED);
    // stripes are there for two colours
    expect(change(S0, { idea: 'stripes' }).design.second).toEqual(RED); expect(change(change(S0, { color: PLUM }), { idea: 'stripes' }).design.second).toEqual(WHITE);
  });
  it('the two can always be told apart, unless the person has chosen both', () => {
    // the first made red: the red stripes turn white
    const a = change(of('candy-cane'), { color: RED }); expect(a.design).toMatchObject({ color: RED, second: WHITE });
    const b = withStyle(change(S0, { color: RED }), ballStyle('candy-cane')!); expect(b.design).toMatchObject({ color: RED, second: WHITE }); expect(b.mine).toEqual({ color: true });
    const c = withStyle(change(of('candy-cane'), { second: WHITE }), ballStyle('ric-rac')!); expect(c.design.second).toEqual(WHITE); expect(unlike(c.design.color.hex, WHITE.hex)).toBe(true);
    const d = change(change(of('candy-cane'), { color: RED }), { second: RED }); expect(d.design).toMatchObject({ color: RED, second: RED });
    // a design in one colour stays so
    expect(withStyle(change(of('candy-cane'), { second: PINE }), ballStyle('cobweb')!)).toMatchObject({ design: ballStyle('cobweb')!.design, mine: {} });
    for (const x of THREAD_COLORS) expect(unlike(x.hex, secondFor(x.hex).hex), x.name).toBe(true);
  });
  it('neither thread is lost on the balloon', () => {
    for (const s of BALL_STYLES) if (s.design.second) { expect(unlike(balloonOf(s), s.design.second.hex), s.id).toBe(true); expect(unlike(s.design.color.hex, s.design.second.hex), s.id).toBe(true); }
    for (const x of THREAD_COLORS) for (const y of THREAD_COLORS) for (const k of [0, 1, 5]) expect(unlike(balloonFor(x.hex, k, y.hex), y.hex), `${x.name}, ${y.name}`).toBe(true);
    const red = BALLOONS[0].hex, s = change({ ...of('fir-cone'), balloon: red }, { second: RED }); expect(s.balloon).not.toBe(red);
    expect(change({ ...of('fir-cone'), balloon: red }, { second: PINE }).balloon).toBe(red);
  });
  it('"Surprise me" with a second colour settled: it stays the person\'s even while a ball has no use for it', () => {
    const s = change(of('fir-cone'), { second: PLUM }), x = surprised(s, 4, { ...ballStyle('first-frost')!.design, seed: 4 }); expect(designOf(x).second).toBeUndefined(); expect(keepOf(x)).toEqual({ second: PLUM });
    // (one that nobody has chosen goes with its ball)
    expect(surprised(of('candy-cane'), 4, { ...ballStyle('first-frost')!.design, seed: 4 }).design.second).toBeUndefined();
  });
  it('a ball in two colours says how much of each thread it takes', () => {
    const p = sketchBall(ballStyle('candy-cane')!.design); expect(p.secondM).toBeGreaterThan(0.3 * p.threadM); expect(p.secondM).toBeLessThan(0.7 * p.threadM); expect(sketchBall(ballStyle('first-frost')!.design).secondM).toBeUndefined();
  });
});
