// The page of the lace shapes rendered as a reader gets it, in every state it can be in.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { activePage, NAV } from '@/app/nav';
import { designerStateKeys } from '@/app/designerReset';
import { resolveRoute } from '@/app/routes';
import { inTerms } from '@/core/ball';
import { certainForm, FORM_STYLES, ideasFor, LED_ONLY, NOT_A_TOY, planForm, SHAPES, sketchForm, type FormPlan, type Shape } from '@/core/form';
import { recorded } from '@/core/form/recorded';
import { compilePattern } from '@/core/notation';
import { callOf, FormPage, takeNear, whatChanges, type FormPageProps } from './FormDesigner';
import { pictured } from './pictures';
import { FormPaper, PrintSheet, sheetWords } from './Results';
import { pathOf } from './ShapeBar';
import { difference, laidOf, markOf, trying } from './Stage';
import { change, keyOf, ORNAMENTS_KEY, styleState, surprised, type ShapeState } from './state';
import { ORNAMENTS, PAINTS } from './words';

const style = (id: string) => FORM_STYLES.find((s) => s.id === id)!, S = (id: string) => styleState(style(id)), plans = new Map<string, FormPlan>(), plan = (id: string) => plans.get(id) ?? plans.set(id, planForm(style(id).design)).get(id)!;
/** One design of each shape that is worked out in a second or two. */
const ONE: Readonly<Record<Shape, string>> = { tree: 'garland-tree', bell: 'chapel-bell', egg: 'petal-egg', icicle: 'needle-icicle', angel: 'pleated-angel', lantern: 'church-windows' };
const page = (state: ShapeState, it: Partial<FormPageProps['it']> = {}, more: Partial<FormPageProps> = {}) =>
  renderToStaticMarkup(<MemoryRouter><FormPage state={state} commit={() => {}} it={{ plan: null, stage: 'tried', busy: false, tried: 0, near: undefined, ...it }} barred={() => false} idle={false} lucky={{ onNext: () => {}, busy: false }} units="cm" onUnits={() => {}} terms="US" onTerms={() => {}} top={<b>TOP</b>} {...more} /></MemoryRouter>);
const text = (html: string) => html.replace(/<(style|defs)[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
const button = (html: string, name: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].filter((m) => text(m[2]).trim() === name || m[1].includes(`aria-label="${name}"`));

describe('where it is', () => {
  it('one entry in the menu for balls and shapes; the balls keep their address, every shape has one', () => {
    expect(NAV.filter((n) => /ornament|ball/i.test(n.label)).map((n) => n.label)).toEqual(['Lace ornaments']);
    for (const { shape } of ORNAMENTS) { expect(resolveRoute(pathOf(shape))).toMatchObject({ page: shape === 'ball' ? 'balls' : 'ornaments', redirects: 0 }); expect(activePage(pathOf(shape))?.key).toBe('balls'); } expect(pathOf('ball')).toBe('/balls'); expect(resolveRoute('/ornaments').page).toBe('ornaments'); expect(ORNAMENTS.map((o) => o.shape).sort()).toEqual(['ball', ...SHAPES].sort());
    expect(designerStateKeys('/ornaments/tree')).toEqual([ORNAMENTS_KEY]); expect(designerStateKeys('/balls')).toEqual(['balls:state']);
  });
});

describe('the page', () => {
  for (const shape of SHAPES) it(`${shape}: size in both units, the form, thread, the estimate, what it is not for, the pattern`, () => {
    const id = ONE[shape], p = plan(id), html = page(S(id), { plan: p }), t = text(html);
    expect(t).toMatch(/\d+(\.\d)? cm \(\d+(\.\d)? in\) (high|long|round)/); expect(t).toContain(`${p.stitches} stitches`); expect(t).toMatch(/About \d+ m \(\d+ yd\) of thread/); expect(t).toContain('Estimated.'); expect(t).toContain('how far your thread stretches is not measured');
    expect(t).toMatch(shape === 'lantern' ? /Dried on the jar itself\. It covers/ : /Dried on a/); expect(t).toContain('Checked: every round counts out'); expect(t).toMatch(/Rnd 1 (\(A\) [\w ]+ )?(mr|ch)/); expect(t).toContain('When the crochet is done'); expect(t).not.toMatch(/undefined|NaN|\bnull\b/); expect(html.indexOf('TOP')).toBeLessThan(html.indexOf('class="ds-piece"'));
    // what it is not for: in a box of its own above the pattern, and once more at its end
    const box = html.indexOf('class="lb-warning"'), says = shape === 'lantern' ? LED_ONLY : NOT_A_TOY; expect(text(html.slice(box, html.indexOf('</p>', box)))).toContain(says); expect(box).toBeLessThan(html.indexOf('<b>Rnd 1</b>'));
    const line = html.indexOf('class="ds-safety"'); expect(line).toBeLessThan(html.indexOf('class="ds-designs"')); expect(text(html.slice(line, line + 700))).toMatch(shape === 'lantern' ? /For an LED light only, never a flame\. More/ : /Not a toy: not for children under 3\. More/);
    const ideas = html.slice(html.indexOf('role="radiogroup" aria-label="Idea"')); expect((ideas.slice(0, ideas.indexOf('</div>')).match(/role="radio"/g) ?? []).length).toBe(ideasFor(shape).length); expect([...html.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1])).toEqual(FORM_STYLES.filter((s) => s.design.shape === shape).map((s) => s.id)); expect(html).toMatch(new RegExp(`data-id="${id}" aria-pressed="true"`));
  });
  it('sizes are asked for the way a maker has them', () => { const t = (id: string) => text(page(S(id), { plan: plan(id) })); expect(t('chapel-bell')).toMatch(/The ball you have .*The bell round it: 7\.8 cm high/); expect(t('petal-egg')).toMatch(/Length of the egg .*6 cm across/); expect(t('church-windows')).toMatch(/Round the jar .*Height to cover/); });
  it('while it is worked out: the sketch with its size as a guess, how far it is, a way to stop, and nothing to save or print yet', () => {
    const p = sketchForm(style('garland-tree').design), html = page(S('garland-tree'), { plan: p, stage: 'sketch', busy: true, tried: 3, stop: () => {} }), t = text(html);
    expect(t).toMatch(/About \d+(\.\d)? cm/); expect(t).toContain('Trying it on its cone: 3 drafts so far…'); expect(button(html, 'Stop working it out')).toHaveLength(1); expect(t).toContain('the stitches may still change'); 
    for (const b of ['Crochet it', 'Print', 'Save', 'Copy']) expect(button(html, b)[0][1], b).toContain('disabled=""'); expect(trying('lantern', 1)).toBe('Trying it on its jar: 1 draft so far…');
    const halted = page(S('garland-tree'), { plan: p, stage: 'sketch', stopped: true, resume: () => {} }); expect(text(halted)).toContain('Stopped.'); expect(button(halted, 'Go on')).toHaveLength(1); expect(button(halted, 'Print')[0][1]).toContain('disabled=""');
    expect(text(page(S('garland-tree'), { plan: null, stage: 'last', busy: true }))).toContain('Working it out…');
  });
  it('one that lies badly may be made, but says so, with one button to the nearest that lies well; one that cannot be made says why', () => {
    const bad = { ...plan('garland-tree'), warnings: ['Round 7 will be pulled tight on the form.'] }, s = change(S('garland-tree'), { order: 5 }), looking = page(s, { plan: bad, near: 'looking', tried: 2, stop: () => {} }); expect(looking).toContain('role="alert"'); expect(text(looking)).toContain('Looking for the nearest that lies well: 2 drafts tried so far'); expect(button(looking, 'Stop')).toHaveLength(1);
    const near = page(s, { plan: bad, near: plan('garland-tree') }); expect(button(near, 'Change to 6 repeats')).toHaveLength(1); expect(text(page(s, { plan: bad, near: null }))).toContain('None that lies well was found near this one');
    const sure = page(s, { plan: bad, near: { design: certainForm(s.design)!, sure: true } }); expect(text(sure)).toContain('None that lies well was found near this one in time.'); expect(button(sure, 'Change to 6 repeats')).toHaveLength(1); expect(text(sure)).toContain('This one lies well.');
    const none = page(s, { plan: plan('garland-tree'), stage: 'last', error: 'This cannot be worked out in this size.', near: 'looking' }, { undo: () => {} }); expect(text(none)).toContain('This tree cannot be made.'); expect(button(none, 'Undo the last change')).toHaveLength(1); expect(button(none, 'Print')[0][1]).toContain('disabled=""');
  });
  it('how one differs from another, for the button, and what of it is taken', () => {
    const d = S('garland-tree').design, b = S('chapel-bell').design, say = (x: string) => x.replace(/\u00a0/g, ' '); expect(say(difference(d, { ...d, size: { high: 130, wide: 85 } }, 'cm'))).toBe('13 cm high, 8.5 cm wide'); expect(say(difference(b, { ...b, size: { ball: 48, wide: 79, high: 75 }, edge: 'points' }, 'cm'))).toBe('4.8 cm across the ball, an edge of points');
    expect(whatChanges(d, { ...d, order: 5, edge: 'plain' })).toEqual({ order: 5, edge: 'plain' }); expect(whatChanges(d, d)).toEqual({});
    // what is offered is taken as it was worked out, to the millimetre
    for (const shape of SHAPES) for (const idea of ideasFor(shape)) { const s = change(styleState(FORM_STYLES.find((x) => x.design.shape === shape)!), { idea }), c = certainForm({ ...s.design, order: 99 })!; expect(keyOf(takeNear(s, c).design), `${shape} ${idea}`).toBe(keyOf(c)); }
  });
  it('UK terms: the stitches change their names; the form, the steps and the warning stay; the same pattern', () => {
    for (const id of Object.values(ONE)) { const p = plan(id), uk = inTerms(p.text, 'UK'), bare = (x: string) => compilePattern(x).pattern!.graph.nodes.map(({ src: _, ...n }) => n); expect(uk, id).toContain('terms: UK'); expect(uk).toMatch(/^form: /m); expect(uk).toContain(style(id).design.shape === 'lantern' ? LED_ONLY : NOT_A_TOY); expect(uk).toContain('Stiffening: 1. Wet the lace'); expect(uk).not.toMatch(/\bsc\b|\bhdc\b/); expect(bare(uk), id).toEqual(bare(p.text)); }
  });
  it('on paper: what it is not for first, every round, the steps as a list, the estimate; no signs of the notation', () => {
    for (const [id, terms] of [['garland-tree', 'US'], ['petal-egg', 'UK'], ['pleated-angel', 'US'], ['church-windows', 'US']] as const) {
      const p = plan(id), body = inTerms(p.text, terms), t = text(renderToStaticMarkup(<PrintSheet plan={p} text={body} units="cm" paint="#a32626" terms={terms} />)); const says = style(id).design.shape === 'lantern' ? LED_ONLY : NOT_A_TOY;
      expect(t.indexOf(says), id).toBeGreaterThan(0); expect(t.indexOf(says)).toBeLessThan(t.search(/Rnd 1( \(A\))?:/)); expect(t).toContain('Estimated.'); expect(t).toContain(`Written in ${terms} terms`); expect(t).toMatch(/Stiffening it on the (form|jar)/); expect(t).not.toMatch(/make [A-Z]|# |piece [A-Z]/);
      expect((t.match(/(Rnds?|Row) [\d-]+( \([AB]\))?:/g) ?? []).length, id).toBe((body.match(/^(Rnds?|Row) /gm) ?? []).length); if (id === 'pleated-angel') for (const w of ['Body', 'Wing', 'Halo', 'Two wings, alike']) expect(t).toContain(w);
    }
  });
  it('the form on paper: every sheet with the bars to check it by, in millimetres; none for a jar', () => {
    const of = (id: string) => renderToStaticMarkup(<FormPaper plan={plan(id)} units="cm" />); for (const [id, n] of [['garland-tree', 1], ['chapel-bell', 2], ['petal-egg', 1], ['pleated-angel', 2], ['church-windows', 0]] as const) { const html = of(id); expect((html.match(/width="186mm" height="254mm"/g) ?? []).length, id).toBe(n); expect((html.match(/data-bars/g) ?? []).length).toBe(n); }
    expect((['garland-tree', 'chapel-bell', 'petal-egg', 'church-windows'] as const).map((id) => sheetWords(plan(id)))).toEqual(['The card', 'The card and the ring', 'The ring and the outline', null]); expect(of('garland-tree')).toContain('@page { margin: 12mm; }'); expect(text(of('garland-tree'))).toMatch(/The lace ends at this line.*Glue under the other edge.*5 cm.*2 inches/); expect(of('garland-tree')).toContain('M0 22H50'); expect(of('garland-tree')).toContain('M0 31H50.8');
  });
  it('a saved one keeps its design and its number; the picture does not depend on colours or name', () => {
    const c = callOf(surprised(S('chapel-bell'), 31, style('star-bell').design), 'UK'); expect(c).toMatchObject({ generator: 'lace-form', input: { version: 1, terms: 'UK', design: { idea: 'star', seed: 31, title: 'Star bell' } } });
    const p = plan('garland-tree'), a = laidOf(p)!, b = laidOf({ ...p, design: { ...p.design, title: 'X', color: { name: 'Red', hex: '#aa2222' } } })!; expect(b.key).toBe(a.key); expect(b.pattern.graph.nodes.length).toBe(p.stitches);
  });
  it('every control has a name, groups of choices have one tab stop, and no name is given twice', () => {
    for (const id of Object.values(ONE)) {
      const html = page(S(id), { plan: plan(id) }), ids = new Set([...html.matchAll(/<label[^>]*for="([^"]+)"/g)].map((m) => m[1]));
      for (const m of html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) { const own = /\bid="([^"]+)"/.exec(m[2])?.[1], before = html.slice(0, m.index), wrapped = before.lastIndexOf('<label') > before.lastIndexOf('</label'); expect(/aria-label(ledby)?="/.test(m[2]) || wrapped || (!!own && ids.has(own)), m[0]).toBe(true); }
      for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) expect(/aria-label="[^"]+"/.test(m[1]) || text(m[2]).trim().length > 0, m[0].slice(0, 160)).toBe(true);
      for (const g of html.split('role="radiogroup"').slice(1)) { const own = g.slice(0, g.indexOf('</div>')); expect((own.match(/role="radio"[^>]*tabindex="0"/gi) ?? []).length, own.slice(0, 120)).toBe(1); }
      const all = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]); expect(new Set(all).size).toBe(all.length);
    }
  });
  it('plain words: no promises, no jargon; nothing is said of balloons', () => {
    const src = ['Controls.tsx', 'FormDesigner.tsx', 'FormSheets.tsx', 'Results.tsx', 'Stage.tsx', 'Start.tsx', 'words.ts'].map((f) => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8')).join('\n'), seen = Object.values(ONE).map((id) => text(page(S(id), { plan: plan(id) }))).join('\n');
    expect(src).not.toMatch(/guarantee|perfect|\u2014/i); expect(seen).not.toMatch(/latitude|equator|graph|network|solver|\bpoles?\b|balloon/i); expect(PAINTS.length).toBeGreaterThan(6);
  });
});

describe('the pictures on the cards', () => {
  it('show the designs as they are recorded (after a change: npm run build && node scripts/form-cards.mjs)', () => {
    const shown = JSON.parse(readFileSync(fileURLToPath(new URL('pictures/shown.json', import.meta.url)), 'utf8')) as Record<string, string>;
    expect(pictured().sort()).toEqual(FORM_STYLES.map((s) => s.id).sort()); for (const id of pictured()) expect(shown[id], id).toBe(markOf({ text: recorded(id) }));
  });
});
