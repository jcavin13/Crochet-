import { describe, expect, it } from 'vitest';
import { HAT_STYLES, HEAD_SIZES, planHat } from '@/core/hat';
import { compilePattern } from '@/core/notation';
import {
  addColor, addStripe, cleanHatsState, designOf, edit, flapsWith, gaugeKey, initialHatsState, keepOf, length, letGo, refusal, removeColor, styleShown, surprise, withStyle, type HatsState,
} from './state';

const ok = (s: HatsState) => { const c = compilePattern(planHat(designOf(s)).text); return c.diagnostics.filter((d) => d.severity !== 'info'); };

describe('the hat designer\'s state', () => {
  it('opens on a hat, and a stored one comes back as it was', () => {
    const s = initialHatsState();
    expect(ok(s)).toEqual([]);
    let full = edit(withStyle(s, 'winter'), { headCm: 57.2, easePct: 8, brimDepth: 1.2, brimColor: 'B' });
    full = { ...full, units: 'in', long: 1.1, gauges: { [gaugeKey(full.design)]: { stitches: 14.5, rows: 11, hookMm: 5.5 } }, mine: { size: true, yarn: true }, seed: 12 };
    expect(cleanHatsState(structuredClone(full))).toEqual(full);
    for (const st of HAT_STYLES) { const x = withStyle(s, st.id); expect(cleanHatsState(structuredClone(x)), st.id).toEqual(JSON.parse(JSON.stringify(x))); }
  });
  it('anything else that is stored still opens, on a hat that can be made', () => {
    const s = initialHatsState(), d = s.design;
    const odd: unknown[] = [
      null, 7, 'x', [], {}, { v: 2 }, { v: 1 }, { v: 1, design: 3 }, { v: 1, design: {} }, { v: 1, design: { colors: [{ key: 'A' }] } },
      { ...s, design: { ...d, size: 'giant', fit: 4, yarnId: 'thin air', stitch: 'tr', crown: null, brim: 'fez', headCm: 1e9, easePct: -500, brimDepth: 99 } },
      { ...s, design: { ...d, headCm: NaN, stripes: [{ color: 'Z' }, null, { color: 'B', at: 'low', rounds: 1e6 }], textures: [{ kind: 'lace' }, { kind: 'puffs', rows: 900, at: -3 }, { kind: 'basket' }, { kind: 'lines' }] } },
      { ...s, design: { ...d, repeat: { colors: ['A', 'Q'], rounds: [1] }, brimColor: 'Q', title: 'a\nshape: ball\n# b', colors: [{ key: 'A', name: 'x; B y #000000\nRnd 1:', hex: '#ABCDEF' }, { key: 'A', name: 'again', hex: '#000000' }, { key: 'B', name: '', hex: 'red' }] } },
      { ...s, long: 'long', units: 'ell', gauges: { 'worsted-4_5.0mm hdc': { stitches: -4, rows: 'x' }, 'nothing dc': { stitches: 3 }, x: 1 }, mine: 'all', seed: -1 },
    ];
    for (const [k, raw] of odd.entries()) {
      const c = cleanHatsState(raw);
      expect(ok(c), String(k)).toEqual([]);
      expect(cleanHatsState(structuredClone(c)), String(k)).toEqual(c);
    }
    expect(cleanHatsState(odd[12]).design.title).not.toMatch(/\n/);
  });
  it('a gauge counts once both numbers are there, for its own yarn and stitch', () => {
    const s = initialHatsState(), k = gaugeKey(s.design);
    expect(designOf({ ...s, gauges: { [k]: { stitches: 12 } } }).gauge).toBeUndefined();
    const own = { ...s, gauges: { [k]: { stitches: 12, rows: 9 } } };
    expect(planHat(designOf(own)).measured).toBe(true);
    expect(designOf(edit(own, { stitch: 'sc' })).gauge).toBeUndefined();
    expect(designOf(edit(edit(own, { stitch: 'sc' }), { stitch: 'hdc' })).gauge).toEqual({ stitches: 12, rows: 9 });
  });
  it('another size keeps the look and the share of the length', () => {
    const s = { ...edit(withStyle(initialHatsState(), 'winter'), {}), long: 1.1 }, a = designOf(s), b = designOf(edit(s, { size: 'child' }));
    expect(b.textures).toEqual(a.textures); expect(b.colors).toEqual(a.colors);
    expect(b.lengthCm! / a.lengthCm!).toBeCloseTo(20 / 22.5, 2);
  });
  it('the design that is shown is known again: with the own size and yarn, under another name, after another visit; not once something else was changed', () => {
    const s = initialHatsState(), mine: HatsState = { ...edit(s, { size: 'adult-xl', yarnId: 'dk-3_4.0mm' }), mine: { size: true, yarn: true } };
    for (const st of HAT_STYLES) for (const from of [s, mine]) { const x = withStyle(from, st.id); expect(styleShown(x), st.id).toBe(st.id); expect(styleShown(cleanHatsState(structuredClone(x))), st.id).toBe(st.id); expect(styleShown(edit(x, { title: 'Mine' })), st.id).toBe(st.id); }
    expect(styleShown(edit(s, { crown: 'star' }))).toBeUndefined(); expect(styleShown({ ...s, long: 1.1 })).toBeUndefined(); expect(styleShown(surprise(s, 3))).toBeUndefined();
  });
  it('what was chosen can be let go again: nothing else changes, and it is stored as if it had never been chosen', () => {
    const s: HatsState = { ...edit(initialHatsState(), { size: 'adult-xl' }), mine: { size: true, yarn: true } };
    expect(letGo(s, 'size')).toEqual({ ...s, mine: { yarn: true } }); expect(keepOf(letGo(letGo(s, 'size'), 'yarn'))).toEqual({}); expect(cleanHatsState(structuredClone(letGo(s, 'yarn')))).toEqual(letGo(s, 'yarn'));
  });
  it('a style and "Surprise me" leave the size and yarn that the person chose, and only those', () => {
    const s = initialHatsState(), mine: HatsState = { ...edit(s, { size: 'adult-xl', yarnId: 'dk-3_4.0mm' }), mine: { size: true, yarn: true } };
    expect(withStyle(mine, 'bucket').design).toMatchObject({ size: 'adult-xl', yarnId: 'dk-3_4.0mm', brim: 'bucket' });
    expect(withStyle(s, 'slouchy').design).toMatchObject({ size: 'adult-m', yarnId: 'dk-3_4.0mm' });
    expect(withStyle(mine, 'baby').design.size).toBe('baby');
    expect(withStyle({ ...mine, design: { ...mine.design, size: 'newborn' } }, 'baby').design.size).toBe('newborn');
    expect(keepOf(s)).toEqual({}); expect(keepOf(mine)).toEqual({ size: 'adult-xl', yarnId: 'dk-3_4.0mm' });
    for (const seed of [3, 4, 5]) {
      expect(surprise(mine, seed).design).toMatchObject({ size: 'adult-xl', yarnId: 'dk-3_4.0mm' });
      expect(surprise(s, seed)).toEqual(surprise(s, seed));
    }
    const gauged = { ...mine, gauges: { [gaugeKey(mine.design)]: { stitches: 19, rows: 14, hookMm: 4.5 } } }, lucky = surprise(gauged, 9);
    expect(designOf(lucky)).toMatchObject({ gauge: { stitches: 19, rows: 14 }, hookMm: 4.5, stitch: mine.design.stitch });
    expect(edit(lucky, { rib: 2 }).seed).toBeUndefined();
  });
  it('colours and stripes: adding and removing leaves nothing pointing at a colour that is gone', () => {
    let s = initialHatsState();
    for (let k = 0; k < 3; k++) s = edit(s, addColor(s.design));
    s = edit(s, addStripe(s.design));
    s = edit(s, { brimColor: 'D', repeat: { colors: ['A', 'D', 'B'], rounds: [2, 1, 1], from: 'sides' }, textures: [{ kind: 'lines', at: 0.5, rows: 4, color: 'D' }] });
    expect(new Set(s.design.colors.map((c) => c.key)).size).toBe(5);
    const t = edit(s, removeColor(s.design, 'D'));
    expect(JSON.stringify({ ...t.design, colors: [] })).not.toMatch(/"D"/);
    expect(t.design.repeat).toEqual({ colors: ['A', 'B'], rounds: [2, 1], from: 'sides' });
    expect(ok(t)).toEqual([]);
    let u = t;
    while (u.design.colors.length > 1) u = edit(u, removeColor(u.design, u.design.colors[0].key));
    expect(ok(u)).toEqual([]); expect(u.design.repeat).toBeUndefined();
  });
  it('says why a choice does not fit, in words, and lengths in both units', () => {
    const baby = withStyle(initialHatsState(), 'baby').design;
    expect(refusal({ ...baby, size: 'preemie', stitch: 'dc', brim: 'folded' }, { textures: [{ kind: 'basket', at: 0.5, rows: 2 }] })).toMatch(/^There is no room/);
    expect(refusal(initialHatsState().design, { brim: 'sun' })).toBeNull();
    expect(length(52, 'cm')).toBe('52 cm'); expect(length(52, 'in')).toBe('20.5 in');
  });
  it('flaps: read with care, and never with ties on a small head, whatever was stored', () => {
    const S = initialHatsState(), raw = (more: object, flaps: unknown) => cleanHatsState(JSON.parse(JSON.stringify({ ...S, design: { ...S.design, ...more, flaps } }))).design;
    expect(raw({}, { width: 9, depth: 'x', color: 'Z', ties: 'yes' }).flaps).toEqual({ width: 1.25 });
    expect(raw({}, { depth: 1.2, color: 'B', ties: true }).flaps).toEqual({ depth: 1.2, color: 'B', ties: true });
    expect(raw({}, 'on').flaps).toBeUndefined(); expect('flaps' in raw({}, undefined)).toBe(false);
    for (const z of HEAD_SIZES) {
      const d = raw({ size: z.id }, { ties: true }), grown = z.headCm >= 54;
      expect(d.flaps, z.id).toEqual(grown ? { ties: true } : {}); expect(/ tie:/.test(planHat(d).text), z.id).toBe(grown);
      // a head measured smaller than that, under any name
      for (const headCm of [z.headCm - 10, 53.9]) expect(raw({ size: 'adult-xl', headCm: Math.min(headCm, 53.9) }, { ties: true }).flaps, z.id).toEqual({});
    }
  });
  it('flaps: a smaller head drops the ties, and they do not come back with a larger one', () => {
    let s = edit(initialHatsState(), { flaps: flapsWith({}, { ties: true, width: 1.1 }) });
    expect(s.design.flaps).toEqual({ width: 1.1, ties: true });
    s = edit(s, { size: 'child' }); expect(s.design.flaps).toEqual({ width: 1.1 });
    s = edit(s, { size: 'adult-m' }); expect(s.design.flaps).toEqual({ width: 1.1 });
    s = edit(edit(s, { flaps: { ties: true } }), { headCm: 50 }); expect(s.design.flaps).toEqual({});
    // the length follows: shorter with flaps, as a share of the usual one
    const long = { ...edit(initialHatsState(), { flaps: {} }), long: 1.1 };
    expect(designOf(long).lengthCm).toBeCloseTo(22.5 * 0.85 * 1.1, 1);
    expect(removeColor({ ...s.design, colors: initialHatsState().design.colors, flaps: { color: 'B', depth: 1.2 } }, 'B').flaps).toEqual({ depth: 1.2 });
  });
});
