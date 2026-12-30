// The page of the name snowflakes as a reader gets it. The words are invented; none is anybody's name.
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { runGenerator } from '@/app/frozen/generators';
import { readBack } from '@/core/name';
import { compilePattern } from '@/core/notation';
import { NamePage } from './NamePage';
import { readNamed } from './read';
import { CardSeen, FamilySheet, GiftCard, PatternSheet } from './Sheets';
import { cleanNames, familyNames, GENERATOR, initialNames, NAMES_KEY, savedState, withName, type NamesState } from './state';
import { answer, type Made } from './work';
import { LOOKS, paint, type Pen } from './yarn2d';

const made = (name: string, more = {}): Made => { const a = answer({ kind: 'picture', name, terms: 'US', nameless: false, ...more }); if (!a.ok) throw new Error(a.message || a.trouble); return a.made; };
type Tab = 'pattern' | 'chart' | 'card' | 'family' | '3d' | 'template' | 'thread';
/** The page with one of its tabs open, as the address says; without one "Letters" is. */
const page = (state: Partial<NamesState>, it: Parameters<typeof NamePage>[0]['it'], tab?: Tab, family: string[] = []) => renderToStaticMarkup(<MemoryRouter initialEntries={[`/names${tab ? `?view=${tab}` : ''}`]}><NamePage state={{ ...initialNames(), ...state }} setState={() => {}} it={it} family={{ members: family.map((name) => ({ name, made: made(name) })), done: family.length }} /></MemoryRouter>);
const text = (h: string) => h.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ');

const PROMISE = 'Names stay on this device. None is sent anywhere, and a share link carries one only after you have seen it and said yes.';

describe('the page', () => {
  it('has the field and the promise about names above the snowflake, then a line for the heart, every letter and the tip', () => {
    const m = made('Mirelk'), h = page({ name: 'Mirelk' }, { made: m, now: true }), t = text(h);
    expect(h).toContain('value="Mirelk"'); expect(t).toContain(PROMISE); expect(h).toContain('The snowflake of Mirelk, in white yarn');
    const at = ['value="Mirelk"', 'Names stay on this device', 'The snowflake of Mirelk', 'Not for children under 3', '>Letters<', '>Pattern<', '>Chart<', '>Card<', '>Family<', '>3D<', '>Template<', '>Thread<', 'What each letter did'].map((x) => h.indexOf(x)); expect(at.every((i) => i > 0)).toBe(true); expect(at).toEqual([...at].sort((x, y) => x - y));
    expect((h.match(/class="nm-letter"/g) ?? []).length).toBe(6 + 2); expect(t).toContain('M A pair of twigs of five stitches with a picot at the end.'); expect(t).toContain('The whole alphabet'); expect((h.match(/class="nm-glyph"/g) ?? []).length).toBe(6 + 26); expect(t).not.toMatch(/undefined|NaN|\[object|Surprise me|Start from a design/);
  });
  it('the pattern: checked, every round, every step of the arm with its letter, and how to finish it', () => {
    const m = made('Ora-Lu'), t = text(page({ name: 'Ora-Lu' }, { made: m, now: true }, 'pattern'));
    expect(t).toContain('Checked: every round counts out'); expect(t).toContain(PROMISE); expect(t).toContain('Leave the name out of the pattern'); expect(t).toContain('press the wet out of it'); expect(t).toContain('not for children under 3'); expect(t).toContain('5 letters'); expect(t).toContain('US terms');
    for (const l of m.text.split('\n').filter((x) => /^Rnd/.test(x))) expect(t).toContain(l.replace(/^Rnd (\d+): /, 'Rnd $1 ').replace(/\s+/g, ' '));
    const steps = m.text.split('\n').filter((x) => /^#   /.test(x)); expect(steps).toHaveLength(5 + 2); for (const l of steps) expect(t).toContain(l.replace(/^#   ([^:]+): /, '$1 ')); expect(t).toMatch(/First arm spine and tip .* Second arm spine and tip .* Rnd 3/); expect(t).not.toMatch(/undefined|NaN|\[object/);
  });
  it('no line of the pattern is lost when it is taken apart, with the name and without', () => {
    for (const m of [made('Ora-Lu'), made('Mirelk', { nameless: true })]) {
      const said = readNamed(m.text).parts.flatMap((p) => p.steps).map((s) => (s.label?.startsWith('Rnd') ? `${s.label}: ${s.text}${s.count ? ` ${s.count}` : ''}` : s.label ? `#   ${s.label}: ${s.text}` : `# ${s.text}`));
      expect(said).toEqual(m.text.slice(m.text.indexOf('\n\n')).split('\n').filter((l) => l.trim()));
    }
  });
  it('nothing typed: an example, called one; too long or without a letter: said right under the field, with the last snowflake still there and nothing to press', () => {
    const e = text(page({}, { made: made('Winter'), now: true })); expect(e).toContain('The word “Winter”'); expect(e).toContain('An example. Type a name to see yours.');
    const h = page({ name: 'ab'.repeat(13) }, { made: made('Winter'), now: false, trouble: 'long' }), t = text(h); expect(t).toContain('24 letters at most'); expect(t).toContain('Winter'); expect(h.indexOf('24 letters at most')).toBeLessThan(h.indexOf('class="ds-pic"')); expect(h).toMatch(/aria-invalid="true"/);
    for (const b of ['Crochet it', 'Print', 'Save']) expect(h, b).toMatch(new RegExp(`disabled=""[^>]*>(?:<svg(?:(?!</svg>).)*</svg>)?${b}<`));
    const first = text(page({ name: '!!!' }, { made: null, now: false, trouble: 'empty' })); expect(first).toContain('There is no letter in it yet.'); expect(first).toContain('No snowflake yet'); expect(first).not.toContain('Making the snowflake'); expect(text(page({ name: 'Ola' }, { made: null, now: false }))).toContain('Making the snowflake');
  });
  it('a divided name says which arms; a name read by sound says how; a sign read by its number too', () => {
    const t = text(page({ name: 'Ora-Lu' }, { made: made('Ora-Lu'), now: true })); expect(t).toContain('On every second arm'); expect(t).toContain('four of them for the new word');
    expect(text(page({ name: 'Лора' }, { made: made('Лора'), now: true }))).toContain('Read by the sound of its letters as lora'); expect(text(page({ name: 'Ola 7' }, { made: made('Ola 7'), now: true }))).toContain('written with its number');
  });
  it('the card and the family have a place of their own', () => {
    const h = page({ name: 'Ola', family: 'Ola\nTamo', heading: 'Our winter' }, { made: made('Ola'), now: true }, 'family', ['Ola', 'Tamo']), t = text(h); expect(h).toContain('The snowflake of Tamo'); expect(t).toContain('Print the sheet'); expect(t).toContain('Save as a picture'); expect(h).toContain('value="Our winter"'); expect(t).toContain('Letter'); expect(t).not.toContain('Add Ola');
    expect(text(page({ name: 'Mirelk', family: 'Ola' }, { made: made('Mirelk'), now: true }, 'family', ['Ola']))).toContain('Add Mirelk');
    const c = page({ name: 'Ola', paper: 'Letter' }, { made: made('Ola'), now: true }, 'card'); expect(c).toContain('The card for Ola'); expect(text(c)).toMatch(/Print the card .*Save the picture/); expect(text(c)).toContain('108 by 140 mm');
  });
  it('the rest of its tabs: chart, 3D, template, thread', () => {
    const it2 = { made: made('Mirelk'), now: true }, of = (t: Tab) => text(page({ name: 'Mirelk' }, it2, t));
    expect(of('chart')).toContain('Rounds are read from the middle outwards. All six arms are the same.'); expect(of('3d')).toContain('Before blocking'); expect(of('3d')).toContain('marks of the pinning template'); expect(of('template')).toContain('Mirelk: pinning template'); expect(of('template')).toContain('Download SVG'); expect(of('thread')).toContain('estimated');
    expect(text(page({ name: 'abcdefghijklmnopqrstuvwx' }, { made: made('abcdefghijklmnopqrstuvwx'), now: true }, 'template'))).toContain('wider than a sheet of paper');
  });
});

describe('on paper', () => {
  it('the leaflet, the sheet and the card carry what they should', () => {
    const m = made('Mirelk'), t = text(renderToStaticMarkup(<PatternSheet made={m} terms="US" />)); expect(t).toContain('Rnd 3:'); expect(t).toContain('not for children under 3'); expect(t).toContain('Estimates');
    const f = renderToStaticMarkup(<FamilySheet members={[{ name: 'Mirelk', made: m }, { name: 'ab'.repeat(13), trouble: 'long' }]} heading="Winter" paper="Letter" />); expect(f).toContain('size: letter'); expect((f.match(/<figure/g) ?? []).length).toBe(1);
    const c = renderToStaticMarkup(<GiftCard made={m} paper="A4" />); expect(c).toContain('width:210mm'); expect((c.match(/<li>/g) ?? []).length).toBe(6); expect(text(c)).toContain('not for children under 3');
    // the one on the screen is folded: front and inside, not the back, and no style for the printer
    const seen = renderToStaticMarkup(<CardSeen made={m} paper="A4" />); expect(seen).not.toContain('@page'); expect((seen.match(/<li>/g) ?? []).length).toBe(6); expect((seen.match(/Mirelk<\//g) ?? []).length).toBe(2);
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

describe('a page from before the new layout', () => {
  const fnv = (x: string) => { let h = 0x811c9dc5; for (let i = 0; i < x.length; i++) { h ^= x.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
  it('opens as it was left, with the same pattern to the letter', () => {
    const old = { v: 1, name: 'Winter', terms: 'US', nameless: false, family: 'Ola\nTamo', heading: 'Our winter', paper: 'Letter' }, s = cleanNames(JSON.parse(JSON.stringify(old))); expect(s).toEqual(old); expect(NAMES_KEY).toBe('names:state');
    const m = made(s.name, { terms: s.terms, nameless: s.nameless }); expect(fnv(m.text), 'the released snowflake (core/name/release.test.ts)').toBe('96e1f816');
    const t = text(page(s, { made: m, now: true }, 'pattern')); for (const l of m.text.split('\n').filter((x) => /^Rnd/.test(x))) expect(t).toContain(l.replace(/^Rnd (\d+): /, 'Rnd $1 '));
    expect(page(s, { made: m, now: true }, 'family', ['Ola', 'Tamo'])).toMatch(/<textarea[^>]*>Ola\nTamo<\/textarea>/);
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
