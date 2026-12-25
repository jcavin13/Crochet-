/** The state of the lace shawl designer: choices, what they settle, what is stored and read again. */
import { describe, expect, it } from 'vitest';
import { FORMS, IDEAS, MOST_COLORS, SHAPES, STYLES } from '@/core/shawl';
import { change, cleanDesign, cleanShawls, designOf, GENERATOR, initialShawls, keepOf, keyOf, kindOf, savedState, settle, styleOf, styleShown, surprised, withStyle, type ShawlsState } from './state';
import { another, COLORS, colorRoles, variants } from './words';

const S = (id = 'bramble'): ShawlsState => withStyle(initialShawls(), styleOf(id)!);

describe('choices', () => {
  it('a choice is settled and kept by "Surprise me"; letting it go frees it again', () => {
    const s = change(S(), { border: 'open fans' }); expect(s.design.border).toBe('open fans'); expect(keepOf(s)).toEqual({ border: 'open fans' }); expect(keepOf(settle(s, 'border', false))).toEqual({});
    const w = change(s, { cm: 131.4 }); expect(keepOf(w)).toMatchObject({ size: 'medium', cm: 131.4 }); const z = change(w, { size: 'large' }); expect(z.design).not.toHaveProperty('cm'); expect(keepOf(z)).toEqual({ border: 'open fans', size: 'large' });
  });
  it('a filling the new shape does not have gives way to one it has, and is not settled any longer; whatever can stay stays', () => {
    const s = change(change(S(), { idea: 'leaves', form: 0 }), { shape: 'crescent' }); expect(FORMS[s.design.idea].crescent).toBeGreaterThan(0); expect(s.mine).toEqual({ shape: true }); expect(s.design.border).toBe('shells');
    const t = change(change(S(), { idea: 'bands', form: 1 }), { shape: 'half circle' }); expect(t.design).toMatchObject({ idea: 'bands', form: 1 }); expect(t.mine).toEqual({ idea: true, shape: true });
    for (const a of STYLES) for (const shape of SHAPES) for (const idea of IDEAS) { const x = change(S(a.id), { shape }), y = FORMS[idea][shape] ? change(x, { idea }) : x; expect(FORMS[y.design.idea][shape]).toBeGreaterThan(y.design.form); }
  });
  it('colours the filling has no use for are kept, but not worked with', () => { const s = change(S('market-day'), { idea: 'diamonds', form: 0 }); expect(s.design.colors).toHaveLength(3); expect(designOf(s).colors).toHaveLength(MOST_COLORS.diamonds); expect(designOf(change(s, { idea: 'clusters' })).colors).toHaveLength(3); });
  it('a design brings its own shape, filling and border; size, yarn and colours that are settled stay', () => {
    const s = withStyle(change(change(change(S(), { yarn: 'lace' }), { cm: 99 }), { border: 'open fans' }), styleOf('thin-moon')!); expect(s.design).toMatchObject({ shape: 'crescent', idea: 'net', border: 'picot loops', yarn: 'lace', cm: 99, title: 'Thin moon' }); expect(s.mine).toEqual({ yarn: true, size: true }); expect(styleShown(s.design)).toBe('thin-moon'); expect(styleShown(change(s, { border: 'shells' }).design)).toBeUndefined();
  });
  it('any change ends the surprise; a surprise keeps its number, and settled colours whole', () => { const s = surprised(change(S('market-day'), { colors: styleOf('market-day')!.colors }), 77, { ...styleOf('twigs')!, colors: styleOf('market-day')!.colors.slice(0, 2), title: 'Ferry twig triangle' }); expect(s.seed).toBe(77); expect(s.design.colors).toHaveLength(3); expect(designOf(s)).toMatchObject({ seed: 77, title: 'Ferry twig triangle' }); expect(change(s, { yarn: 'dk' })).not.toHaveProperty('seed'); });
});

describe('what decides the stitches', () => {
  it('not the name, the number or which colours; everything else does', () => {
    const d = S('low-tide').design, k = keyOf(d); expect(keyOf({ ...d, title: 'x', seed: 5, colors: [COLORS[0], COLORS[1]] })).toBe(k);
    for (const p of [{ colors: [COLORS[0]] }, { cm: 91 }, { size: 'large' }, { yarn: 'dk' }, { border: 'shells' }, { form: 0 }, { idea: 'clusters' }, { shape: 'crescent' }] as const) expect(keyOf({ ...d, ...p } as typeof d), JSON.stringify(p)).not.toBe(k);
    expect(kindOf({ ...d, cm: 91 })).toBe(kindOf(d)); expect(kindOf({ ...d, size: 'large' })).toBe(kindOf(d)); expect(kindOf({ ...d, yarn: 'dk' })).not.toBe(kindOf(d));
  });
});

describe('what is stored', () => {
  it('comes back as it was, and what is broken is put right or left out', () => {
    const s = change(change(S('night-train'), { cm: 140 }), { yarn: 'dk' }); expect(cleanShawls(JSON.parse(JSON.stringify(s)))).toEqual(s);
    for (const bad of [null, 5, {}, { v: 2 }, { v: 1, design: {} }, { v: 1, design: { ...s.design, colors: [] } }, { v: 1, design: { ...s.design, shape: 'square' } }]) expect(cleanShawls(bad)).toEqual(initialShawls());
    const d = cleanDesign({ ...s.design, form: 9, cm: 5000, title: ' a\n# b ', colors: [{ name: '<b>x', hex: '#ABCDEF' }, { hex: 'red' }] })!; expect(d.form).toBe(FORMS.clusters.crescent! - 1); expect(d.cm).toBe(200); expect(d.title).not.toMatch(/[\n#]/); expect(d.colors).toEqual([{ name: 'bx', hex: '#abcdef' }]);
    expect(cleanDesign({ ...s.design, idea: 'pineapples' })!.idea).not.toBe('pineapples');
  });
  it('a saved pattern opens on the page as it was, with its number; one of another page does not', () => { const d = designOf(surprised(S(), 42, styleOf('lantern-row')!)), s = savedState({ generator: GENERATOR, input: { design: d, terms: 'UK', version: 1 } }, S('twigs'))!; expect(s.terms).toBe('UK'); expect(s.seed).toBe(42); expect(keyOf(s.design)).toBe(keyOf(d)); expect(s.mine).toEqual({}); expect(savedState({ generator: 'ball', input: { design: d } }, S())).toBeNull(); expect(savedState(undefined, S())).toBeNull(); });
});

describe('words', () => {
  it('a name for every variant and a role for every colour', () => { for (const idea of IDEAS) for (const shape of SHAPES) { const n = FORMS[idea][shape]; if (!n) continue; const v = variants({ idea, shape }); expect(v.length, `${idea} ${shape}`).toBe(n > 1 ? n : 0); for (let k = 1; k <= MOST_COLORS[idea]; k++) expect(new Set(colorRoles({ idea, colors: COLORS.slice(0, k) })).size).toBe(k); } });
  it('another colour is one that is easily told apart', () => { for (const c of COLORS) { const x = another([c]); expect(x.hex).not.toBe(c.hex); } expect(new Set(COLORS.map((c) => c.hex)).size).toBe(COLORS.length); });
});
