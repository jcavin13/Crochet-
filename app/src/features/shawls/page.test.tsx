// The page of the lace shawls rendered as a reader gets it, in every state it can be in.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { MAKES } from '@/app/makes';
import { activePage, NAV } from '@/app/nav';
import { resolveRoute } from '@/app/routes';
import { runGenerator } from '@/app/frozen/generators';
import { compilePattern } from '@/core/notation';
import { blockingPlan, inTerms, planShawl, planWords, settled, STYLES, type ShawlDesign } from '@/core/shawl';
import { pictured } from './pictures';
import { chartFits, PrintSheet, rowOf } from './Results';
import { callOf, ShawlPage, takeNear, type ShawlPageProps } from './ShawlDesigner';
import { difference, markOf } from './Stage';
import { change, designOf, initialShawls, keyOf, styleOf, surprised, withStyle, type ShawlsState } from './state';
import { remember, type Known } from './useShawl';
import { quickOf } from './work';

const S = (id: string): ShawlsState => withStyle(initialShawls(), styleOf(id)!), made = new Map<string, Known>();
const one = (d: ShawlDesign): Known => made.get(keyOf(d)) ?? made.set(keyOf(d), remember(quickOf(planShawl(d)))).get(keyOf(d))!;
/** As it is once it has been on the board. */
const tried = (k: Known, verdict: 'blocks flat' | 'firm pinning' | 'will not block flat' = 'blocks flat'): Known => ({ ...k, sheet: settled(k.sheet, { verdict, reason: verdict === 'will not block flat' ? 'ruffle' : '', needed: 0.12, neededRound: 6, shownS: 1.03 }) });
const page = (state: ShawlsState, it: Partial<ShawlPageProps['it']> = {}, more: Partial<ShawlPageProps> = {}) =>
  renderToStaticMarkup(<MemoryRouter><ShawlPage state={state} commit={() => {}} tell={() => {}} it={{ one: one(designOf(state)), now: true, stop: () => {}, again: () => {}, steps: [100, 120.4, 140.2, 153], ...it }} idle={false} lucky={{ onNext: () => {}, busy: false }} {...more} /></MemoryRouter>);
const text = (html: string) => html.replace(/<(style|defs)[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
const button = (html: string, name: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].filter((m) => text(m[2]).trim() === name || m[1].includes(`aria-label="${name}"`));

describe('where it is', () => {
  it('has an address, a place among what one wears, and a name', () => { expect(resolveRoute('/shawls')).toMatchObject({ page: 'shawls', redirects: 0 }); expect(activePage('/shawls')?.key).toBe('shawls'); expect(MAKES.find((g) => g.title === 'To wear')!.items.map((m) => m.designer)).toEqual(['hats', 'hats', 'shawls']); expect(NAV.find((n) => n.key === 'shawls')!.label).toBe('Lace shawls'); });
});

describe('the page', () => {
  for (const id of ['market-day', 'pineapple-moon', 'night-train']) it(`${id}: shape first, then surprise, designs, picture, measures in both units, the estimate, every row`, () => {
    const s = S(id), k = one(designOf(s)), html = page(s, { one: tried(k) }), t = text(html), z = tried(k).sheet.size;
    const order = ['class="sh-shapes"', 'class="lb-lucky"', 'id="sh-start"', 'class="lb-stage sh-stage"', 'id="sh-size"', 'class="ui-card ht-results"'].map((x) => html.indexOf(x)); expect(order).toEqual([...order].sort((a, b) => a - b)); expect(order[0]).toBeGreaterThan(0);
    expect(t).toContain(`${Math.round(z.span)} by ${Math.round(z.depth)} cm (${Math.round(z.span / 2.54)} by ${Math.round(z.depth / 2.54)} in) pinned out`); expect(t).toMatch(/About \d+ m \(\d+ yd\) of worsted yarn, \d+ g/); expect(t).toContain('Lies flat easily.'); expect(t).toContain('Estimated.'); expect(t).toContain('An estimate: make a swatch'); expect(t).toContain('Checked: every row counts out');
    expect(t).not.toMatch(/undefined|NaN|\bnull\b|\[object/); const rows = k.sheet.text.split('\n').filter((l) => /^Rows? /.test(l)); expect((html.slice(html.indexOf('class="sh-rows"')).match(/<p><strong>Rows? /g) ?? []).length).toBe(rows.length); expect(t).toContain('Before you begin'); expect(t).toContain('Thread a');
    expect(html).toMatch(new RegExp(`data-id="${id}" aria-pressed="true"`)); expect((html.match(/data-id="/g) ?? []).length).toBe(12);
  });
  it('what does not go with the shape says why; sizes have names and measures; the slider has the widths it can be made in', () => {
    const t = text(page(S('bramble'))), c = text(page(S('dune-grass'))); expect(t).toContain('Pineapples: only as a half circle.'); expect(c).toContain('Twigs, Staircase, Rosettes: only as a triangle.'); expect(t).toMatch(/Small, for the shoulders about 115 cm \(45 in\) Medium about 150 cm \(59 in\) Large, to wrap in about 180 cm \(71 in\)/);
    const html = page(change(S('bramble'), { cm: 121 })); expect(html).toMatch(/type="range"[^>]*min="0"[^>]*max="3"/); const w = change(S('bramble'), { cm: 121 }), wide = one(designOf(w)).sheet.size.span;
    // the width there is, once it is known; before that the one of the step
    expect(text(html)).toContain(`Or another width ${Math.round(wide)} cm (${Math.round(wide / 2.54)} in)`); expect(text(page(w, { now: false }))).toContain('Or another width 120 cm (47 in)'); expect(page(S('bramble'), { steps: [] })).toMatch(/type="range"[^>]*disabled=""/); expect(html).not.toMatch(/type="range"[^>]*disabled=""/);
  });
  it('while it is worked on: the drawing, how far it is, a way to stop; the pattern can be used at once', () => {
    const html = page(S('bramble'), { progress: 0.42 }), t = text(html); expect(t).toContain('Pinning it out… 42 %'); expect(button(html, 'Stop pinning it out')).toHaveLength(1); expect(html).toContain('drawn quickly'); expect(t).toContain('Being tried on the blocking board.'); expect(button(html, 'Print')[0][1]).not.toContain('disabled=""');
    const next = page(S('bramble'), { now: false }); expect(text(next)).toContain('Counting the rows…'); for (const b of ['Print', 'Copy', 'Crochet it with the counter', 'Open in the editor']) expect(button(next, b)[0][1], b).toContain('disabled=""'); expect(next).toMatch(/<fieldset[^>]*disabled=""[^>]*aria-label="Save and open"/); expect(text(next)).toContain('Working it out…');
    const halted = page(S('bramble'), { untried: 'stopped' }); expect(button(halted, 'Pin it out')).toHaveLength(1); expect(text(halted)).toContain('It has not been tried on the blocking board.');
    expect(text(page(S('bramble'), { one: null, now: false }))).toContain('Working it out…');
  });
  it('one that needs firm pinning, one that does not lie flat with a button to the nearest that does, one that cannot be made', () => {
    const s = S('night-train'), k = one(designOf(s)); expect(text(page(s, { one: tried(k, 'firm pinning') }))).toMatch(/Needs firm pinning\. Lies flat when it is pinned firmly to \d+ cm: Row 7 has to stretch about 12 %/);
    const bad = tried(k, 'will not block flat'), near = one({ ...designOf(s), border: 'shells', cm: 140 }), html = page(s, { one: bad, near }); expect(text(html)).toContain('Does not lie flat. Would not lie flat: Row 7 is too full and would ruffle.'); expect(button(html, `Change to ${Math.round(near.sheet.size.span)} cm wide, a border of shells`.replace(' cm', '\u00a0cm')).length + button(html, `Change to ${Math.round(near.sheet.size.span)} cm wide, a border of shells`).length).toBeGreaterThan(0);
    expect(text(page(s, { one: bad, near: 'looking' }))).toContain('Looking for the nearest that lies flat'); expect(text(page(s, { one: bad, near: null }))).toContain('None that lies flat was found');
    const none = page(s, { now: false, error: 'The rows do not make a crescent.' }, { undo: () => {} }); expect(text(none)).toContain('This shawl cannot be made. The rows do not make a crescent.'); expect(button(none, 'Undo the last change')).toHaveLength(1);
    const taken = takeNear(s, near.sheet.design); expect(keyOf(taken.design)).toBe(keyOf(near.sheet.design)); expect(taken.mine).toEqual(s.mine); expect(difference(s.design, { design: { ...s.design, form: 1 }, size: near.sheet.size }, 'cm')).toBe('the other variant');
  });
  it('the pinning plan: the drawing with its measures and the steps; a name cannot break out of it', () => { const s = change(S('bramble'), { title: 'A "b" <i>' }), k = one(designOf(s)), html = page(s, { one: { ...k, sheet: { ...k.sheet, design: designOf(s) } } }, { tab: 'plan' }), t = text(html); expect(t).toMatch(/\d+ cm from tip to tip/); expect(t).toContain('Pin the end of the spine'); expect(html).toContain('aria-label="Blocking plan for A &quot;b&quot; &lt;i>"'); });
  it('the pinning plan on a phone: the whole shawl with large numbers, the words below it as text; on a wide screen and on paper as it was', () => {
    for (const id of ['bramble', 'pineapple-moon', 'dune-grass']) {
      const s = one(designOf(S(id))).sheet, wide = blockingPlan(s), narrow = blockingPlan(s, { narrow: true }), box = (x: string) => /viewBox="([-\d. ]+)"/.exec(x)![1].split(' ').map(Number), say = planWords(s), html = page(S(id), {}, { tab: 'plan' });
      // at 290 px the smallest number is at least 11 px high, and nothing reaches out of the drawing
      const [x0, y0, w, h] = box(narrow), px = 290 / w; let texts = 0;
      for (const m of narrow.matchAll(/<text x="([-\d.]+)" y="([-\d.]+)" font-size="([\d.]+)" text-anchor="(\w+)"[^>]*>([^<]*)</g)) { const [x, y, fs] = [m[1], m[2], m[3]].map(Number), len = 0.56 * fs * m[5].length, from = m[4] === 'start' ? x : m[4] === 'end' ? x - len : x - len / 2; texts++; expect(fs * px, `${id} ${m[5]}`).toBeGreaterThan(11); expect(from, `${id} ${m[5]}`).toBeGreaterThan(x0); expect(from + len, `${id} ${m[5]}`).toBeLessThan(x0 + w); expect(y - fs).toBeGreaterThan(y0 - 0.5); expect(y).toBeLessThan(y0 + h); }
      expect(texts).toBe(id === 'dune-grass' ? 4 : 3); expect((narrow.match(/<circle/g) ?? []).length).toBe(s.points); expect(narrow).toContain(`${Math.round(s.size.span)} cm from tip to tip`);
      for (const t of Object.values(say)) { expect(wide).toContain(t); expect(narrow).not.toContain(t); }
      const list = text(html.slice(html.indexOf('class="sh-plan__key"'), html.indexOf('</ul>', html.indexOf('class="sh-plan__key"')))); for (const t of Object.values(say)) expect(list).toContain(t);
      // two drawings, each with arrowheads of its own
      const marks = [...html.matchAll(/<marker id="([^"]+)"/g)].map((m) => m[1]); expect(marks).toHaveLength(2); expect(new Set(marks).size).toBe(2); for (const k of marks) expect(html).toContain(`url(#${k})`);
    }
  });
  it('UK terms: the same stitches under their other names, the steps of blocking as they were', () => {
    for (const id of ['bramble', 'night-train']) { const k = one(designOf(S(id))), uk = inTerms(k.sheet.text, 'UK'), bare = (x: string) => compilePattern(x).pattern!.graph.nodes.map(({ src: _, ...n }) => n); expect(bare(uk)).toEqual(bare(k.sheet.text)); const t = text(page({ ...S(id), terms: 'UK' })); expect(t).toContain('Row 1'); expect(t.slice(t.indexOf('Before you begin'))).not.toMatch(/\bsc\b|\bdc3tog\b/); expect(t).toContain(id === 'bramble' ? 'dtr in top of tch' : 'trtr in top of tch'); }
  });
  it('on paper: measures, yarn, every row, the pinning plan, the steps, and the chart only where a row is high enough to be read', () => {
    for (const [d, chart] of [[{ ...designOf(S('market-day')), cm: 90 }, true], [{ ...designOf(S('bramble')), size: 'large' as const }, false]] as const) { const k = one(d); expect(chartFits(k.sheet)).toBe(chart); const html = renderToStaticMarkup(<PrintSheet one={k} text={inTerms(k.sheet.text, 'US')} units="cm" terms="US" />), t = text(html); expect((html.match(/class="lb-sheet__rnd"/g) ?? []).length).toBe(k.sheet.text.split('\n').filter((l) => /^Rows? /.test(l)).length); expect(t).toContain('Pinning plan'); expect(t).toContain('Let it dry completely'); expect(t).toContain('Estimated.'); expect(t).not.toMatch(/undefined|NaN/); expect(html.includes('class="sh-paper__chart"')).toBe(chart); if (!chart) expect(t).toMatch(/The chart has \d+ rows and could not be read on one sheet/); }
  }, 30_000);
  it('a row with one yarn does not name it; a saved one can be made again from what is kept beside it', () => {
    expect(rowOf('Row 1 (A): mr, ch 5.', 1)).toEqual({ name: 'Row 1', words: 'mr, ch 5.' }); expect(rowOf('Rows 25-48 (B): repeat Row 5.', 2)!.name).toBe('Rows 25-48 (B)'); expect(rowOf('# Border', 2)).toBeNull();
    const s = { ...surprised(S('thin-moon'), 31, styleOf('night-train')!), terms: 'UK' as const }, c = callOf(s); expect(c).toMatchObject({ generator: 'lace-shawl', input: { version: 1, terms: 'UK', design: { idea: 'clusters', seed: 31 } } }); expect(runGenerator(c)).toBe(inTerms(planShawl(designOf(s)).text, 'UK'));
  });
  it('every control has a name, groups of choices have one tab stop, and no name is given twice', () => {
    for (const id of ['market-day', 'fishing-boats']) {
      const html = page(S(id)), ids = new Set([...html.matchAll(/<label[^>]*for="([^"]+)"/g)].map((m) => m[1]));
      for (const m of html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) { const own = /\bid="([^"]+)"/.exec(m[2])?.[1], before = html.slice(0, m.index), wrapped = before.lastIndexOf('<label') > before.lastIndexOf('</label'); expect(/aria-label(ledby)?="/.test(m[2]) || wrapped || (!!own && ids.has(own)), m[0]).toBe(true); }
      for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) expect(/aria-label="[^"]+"/.test(m[1]) || text(m[2]).trim().length > 0, m[0].slice(0, 160)).toBe(true);
      for (const g of html.split('role="radiogroup"').slice(1)) { const own = g.slice(0, g.indexOf('</div>')); expect((own.match(/role="radio"[^>]*tabindex="0"/gi) ?? []).length, own.slice(0, 120)).toBe(1); }
      const all = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]); expect(new Set(all).size).toBe(all.length);
    }
  });
  it('plain words: no promises, no jargon', () => {
    const src = ['Controls.tsx', 'ShawlDesigner.tsx', 'Results.tsx', 'Stage.tsx', 'Start.tsx', 'words.ts'].map((f) => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8')).join('\n');
    expect(src).not.toMatch(/guarantee|perfect|\u2014/i); expect(text(page(S('bramble')))).not.toMatch(/graph|network|solver|lattice|\bnodes?\b/i);
  });
});

describe('the pictures on the cards', () => {
  it('show the designs as they are (after a change: npm run build && node scripts/shawl-cards.mjs)', () => {
    const shown = JSON.parse(readFileSync(fileURLToPath(new URL('pictures/shown.json', import.meta.url)), 'utf8')) as Record<string, string>;
    expect(pictured().sort()).toEqual(STYLES.map((s) => s.id!).sort()); for (const s of STYLES) expect(shown[s.id!], s.id).toBe(markOf(one(s).sheet));
  }, 60_000);
});
