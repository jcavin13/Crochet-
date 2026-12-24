import { describe, expect, it } from 'vitest';
import { BALL_STYLES, ballStyle, IDEAS } from '@/core/ball';
import { STATE_KEY, change, cleanBallsState, cleanDesign, designOf, initialBallsState, keepOf, openDesign, savedBall, seen, settle, styleShown, surprised, withStyle } from './state';
import { across, BALLOONS, balloonFor, balloonOf, contrast, filters, ideaWord, oneUnit, passes, THREAD_COLORS } from './words';

const S0 = initialBallsState();
describe('the state of the lace ball page', () => {
  it('starts with the first design; a design keeps what the person has settled', () => {
    expect(STATE_KEY).toBe('balls:state'); expect(S0.design).toEqual(BALL_STYLES[0].design); expect(styleShown(S0.design)).toBe(BALL_STYLES[0].id);
    for (const s of BALL_STYLES) { const x = withStyle(S0, s); expect(x.design).toEqual(s.design); expect(x.balloon).toBe(balloonOf(s)); expect(styleShown(x.design)).toBe(s.id); }
    const mine = change(change(S0, { diameterCm: 7 }), { color: THREAD_COLORS[5] }), x = withStyle(mine, ballStyle('slow-eddy')!);
    expect(x.design).toMatchObject({ idea: 'swirl', diameterCm: 7, color: THREAD_COLORS[5] }); expect(x.mine).toEqual({ diameterCm: true, color: true });
  });
  it('a design opened from Home comes as it is, whatever was settled before; units and terms are the person\'s', () => {
    const before = { ...change(change(S0, { diameterCm: 7 }), { color: THREAD_COLORS[5] }), units: 'in' as const, terms: 'UK' as const, seed: 3 };
    for (const s of BALL_STYLES) { const x = openDesign(s.id, before)!; expect(x.design).toEqual(s.design); expect(x).toMatchObject({ balloon: balloonOf(s), mine: {}, units: 'in', terms: 'UK' }); expect(x.seed).toBeUndefined(); }
    expect(openDesign('nonsense', before)).toBeNull();
  });
  it('"Surprise me" keeps exactly what was chosen, until it is let go', () => {
    expect(keepOf(S0)).toEqual({});
    let s = change(S0, { construction: 'spiral' }); expect(s.mine).toEqual({ construction: true }); expect(keepOf(s)).toEqual({ construction: 'spiral' });
    s = change(s, { diameterCm: 8 }); s = change(s, { idea: 'ribbon' }); s = change(s, { order: 16 });
    expect(keepOf(s)).toEqual({ construction: 'spiral', diameterCm: 8, idea: 'ribbon', order: 16 });
    // another idea: the repeats that gave way are no longer the person's
    expect(keepOf(change(change(S0, { order: 9 }), { construction: 'spiral' }))).toEqual({ construction: 'spiral' });
    s = settle(s, 'idea', false); expect(keepOf(s)).toEqual({ construction: 'spiral', diameterCm: 8, order: 16 });
    expect(keepOf(settle(settle(s, 'construction', false), 'diameterCm', false))).toEqual({}); // (repeats alone mean nothing without a way)
  });
  it('a variation has its number until something is changed', () => {
    const d = { ...ballStyle('fir-cone')!.design, seed: 12 }, s = surprised(S0, 12, d);
    expect(s.seed).toBe(12); expect(s.design.seed).toBeUndefined(); expect(designOf(s).seed).toBe(12); expect(contrast(s.balloon, d.color.hex)).toBeGreaterThan(3.9);
    expect(change(s, { diameterCm: 8.5 }).seed).toBeUndefined(); expect(designOf(change(s, { diameterCm: 8.5 })).seed).toBeUndefined();
  });
  it('another thread: the balloon changes only when the thread could not be seen on it', () => {
    const red = { ...S0, balloon: BALLOONS[0].hex };
    expect(change(red, { color: THREAD_COLORS[1] }).balloon).toBe(red.balloon);
    const on = change(red, { color: THREAD_COLORS[5] }).balloon; expect(on).not.toBe(red.balloon); expect(seen(on, THREAD_COLORS[5].hex)).toBe(true);
    for (const c of THREAD_COLORS) for (const k of [0, 1, 2, 7]) expect(contrast(balloonFor(c.hex, k), c.hex), c.name).toBeGreaterThan(3);
    for (const s of BALL_STYLES) expect(contrast(balloonOf(s), s.design.color.hex), s.id).toBeGreaterThan(3);
  });
  it('names: letters, digits and spaces; an empty one is filled in', () => {
    expect(designOf({ ...S0, design: { ...S0.design, title: '  ', color: { name: '', hex: '#ffffff' } } })).toMatchObject({ title: 'Lace ball', color: { name: 'Colour A' } });
  });
});

describe('what was stored', () => {
  it('comes back as it was', () => {
    let s = change(change(S0, { construction: 'one-piece' }), { idea: 'scales', form: 1 }); s = { ...s, units: 'in', terms: 'UK' };
    expect(cleanBallsState(JSON.parse(JSON.stringify(s)))).toEqual(s);
    for (const st of BALL_STYLES) expect(cleanDesign(JSON.parse(JSON.stringify(st.design))), st.id).toEqual(st.design);
  });
  it('a broken file, one from another version, or an idea this version does not know opens the first design', () => {
    for (const bad of [null, 3, 'x', [], {}, { v: 2 }, { v: 1 }, { v: 1, design: { ...S0.design, idea: 'dragon' } }, { v: 1, design: { ...S0.design, color: { hex: 'red' } } }, { v: 1, design: { ...S0.design, diameterCm: 'big' } }]) expect(cleanBallsState(bad)).toEqual(S0);
  });
  it('numbers out of range and things that do not go together are brought in', () => {
    const s = cleanBallsState({ v: 1, design: { ...S0.design, diameterCm: 900, order: 77, form: 9, threadId: 'rope', title: 'a\n# b' }, balloon: 'nice', mine: { idea: true, nonsense: true }, seed: -5 });
    expect(s.design).toMatchObject({ diameterCm: 12, order: 12, threadId: 'thread-10_1.5mm' }); expect(s.design.form).toBeUndefined(); expect(s.design.title).not.toMatch(/[\n#]/); expect(s.mine).toEqual({ idea: true }); expect(s.balloon).toMatch(/^#/); expect(s.seed).toBe(0);
    expect(cleanDesign({ ...S0.design, idea: 'net', construction: 'halves' })).toMatchObject({ idea: 'net', construction: 'spiral' });
  });
  it('a ball saved from this page opens again; any other pattern does not', () => {
    const s = surprised({ ...S0, units: 'in' }, 77, ballStyle('open-fans')!.design), back = savedBall({ generator: 'ball', input: { design: designOf(s), terms: 'UK', version: 1, balloon: s.balloon } }, S0)!;
    expect(back.design).toEqual(s.design); expect(back).toMatchObject({ seed: 77, terms: 'UK', units: 'cm', balloon: s.balloon });
    expect(savedBall(undefined, S0)).toBeNull(); expect(savedBall({ generator: 'doily', input: { design: S0.design } }, S0)).toBeNull(); expect(savedBall({ generator: 'ball', input: { design: { idea: 'dragon' } } }, S0)).toBeNull();
  });
});

describe('words', () => {
  it('both units, the person\'s own first', () => {
    expect(across(9.14, 'cm')).toBe('9.1\u00a0cm (3.6\u00a0in)'); expect(across(9.14, 'in')).toBe('3.6\u00a0in (9.1\u00a0cm)'); expect(oneUnit(8, 'cm')).toBe('8\u00a0cm');
  });
  it('filters count the designs; an idea without a name of its own goes by its word', () => {
    const f = filters(BALL_STYLES), way = f.filter((x) => x.value !== 'all' && x.value !== 'two'); expect(f[0]).toMatchObject({ value: 'all', n: BALL_STYLES.length }); expect(way).toHaveLength(3); expect(way.reduce((n, x) => n + x.n, 0)).toBe(BALL_STYLES.length);
    expect(f[f.length - 1]).toEqual({ value: 'two', label: 'Two colours', n: 5 }); for (const x of f) expect(BALL_STYLES.filter((s) => passes(x.value, s))).toHaveLength(x.n);
    // every idea and every variant has a name of its own
    expect(new Set(IDEAS.map(ideaWord)).size).toBe(IDEAS.length); expect(IDEAS.filter((i) => ideaWord(i).toLowerCase() === i)).toEqual(['star', 'scales', 'chequers', 'stripes']); // (the others go by more than their own word)
    expect(filters(BALL_STYLES.filter((s) => s.design.construction === 'spiral')).map((x) => x.value)).toEqual(['all', 'spiral']);
    expect(ideaWord('star')).toBe('Star'); expect(ideaWord('snow-drift' as never)).toBe('Snow drift');
  });
});
