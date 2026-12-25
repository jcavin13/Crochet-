// The page of the name snowflakes as a reader gets it. The words are invented; none is anybody's name.
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { runGenerator } from '@/app/frozen/generators';
import { readBack } from '@/core/name';
import { compilePattern } from '@/core/notation';
import { NamePage } from './NamePage';
import { FamilySheet, GiftCard, PatternSheet } from './Sheets';
import { cleanNames, familyNames, GENERATOR, initialNames, savedState, withName, type NamesState } from './state';
import { answer, type Made } from './work';
import { LOOKS, paint, type Pen } from './yarn2d';

const made = (name: string, more = {}): Made => { const a = answer({ kind: 'picture', name, terms: 'US', nameless: false, ...more }); if (!a.ok) throw new Error(a.message || a.trouble); return a.made; };
const page = (state: Partial<NamesState>, it: Parameters<typeof NamePage>[0]['it'], family: string[] = []) => renderToStaticMarkup(<MemoryRouter><NamePage state={{ ...initialNames(), ...state }} setState={() => {}} it={it} family={{ members: family.map((name) => ({ name, made: made(name) })), done: family.length }} /></MemoryRouter>);
const text = (h: string) => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');

describe('the page', () => {
  it('has the field, the promise about names, the snowflake, a line for the heart, every letter and the tip, and the pattern', () => {
    const m = made('Mirelk'), h = page({ name: 'Mirelk' }, { made: m, now: true }), t = text(h);
    expect(h).toContain('value="Mirelk"'); expect(t).toContain('Names stay on this device.'); expect(h).toContain('The snowflake of Mirelk, in white yarn');
    expect((h.match(/class="nm-letter"/g) ?? []).length).toBe(6 + 2); expect(t).toContain('M A pair of twigs of five stitches with a picot at the end.'); expect(t).toContain('Checked: every round counts out');
    for (const l of m.text.split('\n').filter((x) => /^Rnd/.test(x))) expect(t).toContain(l.replace(/^Rnd (\d+): /, 'Rnd $1 ').replace(/\s+/g, ' ')); expect(t).not.toMatch(/undefined|NaN|\[object/);
  });
  it('nothing typed: an example, called one; too long: said, with the last snowflake still there', () => {
    expect(text(page({}, { made: made('Winter'), now: true }))).toContain('This is the word “Winter”.');
    const t = text(page({ name: 'ab'.repeat(13) }, { made: made('Winter'), now: false, trouble: 'long' })); expect(t).toContain('24 letters at most'); expect(t).toContain('Winter');
  });
  it('a divided name says which arms; a name read by sound says how', () => {
    const t = text(page({ name: 'Ora-Lu' }, { made: made('Ora-Lu'), now: true })); expect(t).toContain('On every second arm'); expect(t).toContain('four of them for the new word');
    expect(text(page({ name: 'Лора' }, { made: made('Лора'), now: true }))).toContain('Read by the sound of its letters as lora');
  });
  it('the family: every name with its snowflake', () => { const h = page({ name: 'Ola', family: 'Ola\nTamo' }, { made: made('Ola'), now: true }, ['Ola', 'Tamo']); expect(h).toContain('The snowflake of Tamo'); expect(text(h)).toContain('Print the sheet'); });
});

describe('on paper', () => {
  it('the leaflet, the sheet and the card carry what they should', () => {
    const m = made('Mirelk'), t = text(renderToStaticMarkup(<PatternSheet made={m} terms="US" />)); expect(t).toContain('Rnd 3:'); expect(t).toContain('not for children under 3'); expect(t).toContain('Estimates');
    const f = renderToStaticMarkup(<FamilySheet members={[{ name: 'Mirelk', made: m }, { name: 'ab'.repeat(13), trouble: 'long' }]} heading="Winter" paper="Letter" />); expect(f).toContain('size: letter'); expect((f.match(/<figure/g) ?? []).length).toBe(1);
    const c = renderToStaticMarkup(<GiftCard made={m} paper="A4" />); expect(c).toContain('width:210mm'); expect((c.match(/<li>/g) ?? []).length).toBe(6);
  });
});

describe('what is kept', () => {
  it('the names of a sheet: lines or commas, none twice, none empty', () => { expect(familyNames('Ola\n\n tamo ,Ola;OLA\nOra  Lu')).toEqual(['Ola', 'tamo', 'Ora Lu']); expect(withName('Ola', 'ola')).toBe('Ola'); expect(withName('Ola\n', 'Tamo')).toBe('Ola\nTamo'); });
  it('a broken store opens', () => { expect(cleanNames(null)).toEqual(initialNames()); expect(cleanNames({ name: 5, family: ['x'], paper: 'A3' })).toEqual(initialNames()); });
  it('a saved one opens again, and is made again the same', () => {
    const input = { name: 'Mirelk', terms: 'UK', nameless: true }; expect(savedState({ generator: GENERATOR, input }, initialNames())).toMatchObject(input); expect(savedState({ generator: 'ball', input }, initialNames())).toBeNull();
    const again = runGenerator({ generator: 'name-snowflake', input }); expect(again).toBe(made('Mirelk', { terms: 'UK', nameless: true }).text); expect(readBack(again)).toBe('mirelk'); expect(compilePattern(again).diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  });
});

describe('the picture', () => {
  it('is drawn from the pinned stitches, point up, and shows every letter on its arms', () => {
    const m = made('Ora-Lu'), p = m.picture!; let far = 0, top = 0;
    for (let i = 0; i < p.points.length; i += 2) { const r = Math.hypot(p.points[i], p.points[i + 1]); if (r > far) far = r; if (Math.abs(p.points[i]) < 2) top = Math.min(top, p.points[i + 1]); }
    expect(far).toBeLessThan(p.half); expect(far).toBeGreaterThan(0.9 * m.shape.tipR); expect(-top).toBeGreaterThan(0.7 * m.shape.tipR);
    const seen = new Set(p.part); for (const x of [0, 1, 2, 3, 4, -1, -2]) expect(seen.has(x), `part ${x}`).toBe(true); expect(Math.max(...seen)).toBe(4);
    // each letter lies further out than the one before it on its arm
    const r = (part: number) => { let s = 0, n = 0; for (let i = 0; i < p.high.length; i++) if (p.part[i] === part) for (let j = p.start[i]; j < p.start[i + 1]; j++) { s += Math.hypot(p.points[2 * j], p.points[2 * j + 1]); n++; } return s / n; };
    expect(r(0)).toBeLessThan(r(1)); expect(r(1)).toBeLessThan(r(2)); expect(r(3)).toBeLessThan(r(4)); expect(r(-1)).toBeLessThan(r(0));
    const inks = new Set<unknown>(); let n = 0; const none = () => {}, pen: Pen = { save: none, restore: none, beginPath: none, moveTo: none, lineTo: none, translate: none, scale: none, strokeStyle: '', lineWidth: 1, lineCap: 'butt', lineJoin: 'round', stroke: () => { n++; inks.add(pen.strokeStyle); } };
    paint(pen, p, LOOKS.night, 0, 0, 300, 1); expect(n).toBe(2 * p.high.length); expect([...inks].every((c) => typeof c === 'string' && !/NaN/.test(c))).toBe(true);
  });
});
