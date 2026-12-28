// The hat page rendered as a reader gets it: labels, words, terms, and what it says about its own numbers.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { brimRound, HAT_STYLES, planHat, HEAD_SIZES } from '@/core/hat';
import { BRIM_3D, EDGE_3D, FLAPS_3D } from '@/features/sim/hat';
import { compilePattern } from '@/core/notation';
import { simConfig } from '@/core/params';
import { buildNetwork, closedParts, setupStuffing } from '@/core/sim';
import { useSettings } from '@/store';
import { AllDesigns } from '@/app/DesignerShell';
import { careOf } from './Care';
import { HatDesigner } from './HatDesigner';
import { whyNot } from './parts';
import { howRounds, type HatTab } from './Results';
import { PrintSheet } from './Sheets';
import { FILTERS } from './Start';
import { designOf, edit, gaugeKey, initialHatsState, surprise, withStyle, type HatsState } from './state';

const render = (s: HatsState, tab?: HatTab) => renderToStaticMarkup(<MemoryRouter><HatDesigner state={s} setState={() => {}} tab={tab} /></MemoryRouter>);
/** What is seen without opening anything: every fold that is closed shows its line alone. */
const seen = (html: string) => { let out = html, last = ''; while (out !== last) { last = out; out = out.replace(/<details(?![^>]*\bopen\b)[^>]*>(<summary>(?:(?!<\/summary>)[\s\S])*<\/summary>)(?:(?!<details|<\/details>)[\s\S])*<\/details>/g, '$1'); } return out; };
const part = (html: string, from: string, to: string) => { const a = html.indexOf(from), b = html.indexOf(to, a); expect(a, from).toBeGreaterThan(-1); expect(b, to).toBeGreaterThan(a); return html.slice(a, b); };
const button = (html: string, name: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].filter((m) => text(m[2]).trim() === name || m[1].includes(`aria-label="${name}"`));
const text = (html: string) => html.replace(/<(style|defs)[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, ' ');
const S0 = initialHatsState();

describe('the hat page', () => {
  it('every style: size, stitches, the estimate and the pattern are there', () => {
    for (const st of HAT_STYLES) {
      const t = text(render(withStyle(S0, st.id)));
      expect(t, st.id).toMatch(/\d+(\.\d)? cm around, \d+(\.\d)? cm long/);
      expect(t, st.id).toMatch(/cm long ?, for a \d+(\.\d)? cm head/); expect(t, st.id).toMatch(/\d+ stitches round the band/);
      expect(t, st.id).toContain('Estimated. Make a swatch.');
      expect(t, st.id).toContain('Rnd 1');
      expect(t, st.id).not.toMatch(/undefined|NaN|\bnull\b|could not be made/);
      expect(t, st.id).toMatch(st.id === 'baby' ? /take the hat off for sleep/ : /Hats New/);
    }
  });
  it('every control has a name, and radio groups have one tab stop', () => {
    const s = edit(withStyle(S0, 'winter'), { stripes: [{ color: 'B', at: 0.5, rounds: 1 }] }), html = render(s);
    const ids = new Set([...html.matchAll(/for="([^"]+)"/g)].map((m) => m[1]));
    for (const [tag] of html.matchAll(/<(?:input|select)\b[^>]*>/g)) {
      const id = tag.match(/ id="([^"]+)"/)?.[1];
const before = html.slice(0, html.indexOf(tag)), wrapped = before.lastIndexOf('<label') > before.lastIndexOf('</label>');
      expect(/aria-label="[^"]+"/.test(tag) || (id && ids.has(id)) || wrapped, tag).toBeTruthy();
    }
    for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) expect(/aria-label="[^"]+"/.test(m[1]) || text(m[2]).trim().length > 0, m[0].slice(0, 160)).toBe(true);
    for (const g of html.split('role="radiogroup"').slice(1)) {
      const own = g.slice(0, g.indexOf('</div>'));
      expect((own.match(/role="radio"[^>]*tabindex="0"/gi) ?? []).length, own.slice(0, 120)).toBe(1);
    }
    expect(new Set([...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1])).size).toBe([...html.matchAll(/ id="([^"]+)"/g)].length);
  });
  it('the person\'s own gauge replaces the estimate, in words and in the pattern', () => {
    const t = text(render({ ...S0, gauges: { [gaugeKey(S0.design)]: { stitches: 13, rows: 10 } } }));
    expect(t).toContain('Your gauge is used.'); expect(t).not.toContain('Estimated. Make a swatch.'); expect(t).toContain('(your own)');
    // a pattern has no header for a gauge, so the rest of the app cannot know it
    expect(t).toContain('not with your gauge'); expect(text(render(S0))).not.toContain('Opened elsewhere in the app');
    expect(text(render(edit(S0, { yarnId: 'bulky-5_6.5mm' })))).toContain('not with those of this yarn');
  });
  it('a barred choice is named with its reason, and one reason is said once', () => {
    expect(whyNot([{ name: 'Rib', why: 'There is no room.' }, { name: 'Bucket', why: 'It is too wide.' }, { name: 'Folded rib', why: 'There is no room.' }]))
      .toBe('Rib, Folded rib: there is no room. Bucket: it is too wide.');
  });
  it('a hat that cannot be made: the reason, a way out, and a hat still on the page', () => {
    const s = edit(S0, { size: 'preemie', stitch: 'dc', brim: 'rib', rib: 2 });
    const t = text(render({ ...s, gauges: { [gaugeKey(s.design)]: { stitches: 4, rows: 3 } } }));
    expect(t).toContain('This hat cannot be made.'); expect(t).toContain('Start over'); expect(t).toContain('Rnd 1');
    expect(t).toContain('The picture and the pattern are of the last hat that could.'); expect(t).toContain('New settings · cannot be made');
    // what is shown is not what was asked for: not to be crocheted, printed or saved by mistake
    const html = render({ ...s, gauges: { [gaugeKey(s.design)]: { stitches: 4, rows: 3 } } }); for (const b of ['Crochet it', 'Print', 'Save', 'Copy']) { expect(button(html, b), b).toHaveLength(1); expect(button(html, b)[0][1], b).toContain('disabled=""'); expect(button(render(S0), b)[0][1], b).not.toContain('disabled=""'); }
  });
  it('warnings beyond 4 % are on the page, the note on the variation only while it is unchanged', () => {
    const s = edit(S0, { size: 'preemie', stitch: 'dc' });
    const g = { ...s, gauges: { [gaugeKey(s.design)]: { stitches: 9, rows: 4 } } };
    const html = render(g); expect(text(html)).toMatch(/\d % (longer|shorter|bigger|smaller) than planned/);
    // in yellow right under the picture, and the line with the size leads there
    expect(text(part(html, 'class="dz-warn" role="status"', 'class="ds-designs"'))).toMatch(/so this (one|hat) comes out [\d.]+ % (longer|shorter|bigger|smaller) than planned: [\d.]+ cm instead of [\d.]+ cm\./); expect(text(part(html, 'class="ds-line"', 'class="ds-under"'))).toMatch(/\d notes?/); expect(render(S0)).not.toContain('dz-warn');
    const lucky = surprise(S0, 12);
    expect(text(render(lucky))).toContain('Variation 12');
    expect(text(render(edit(lucky, { crown: 'star' })))).not.toContain('Variation 12');
  });
  it('stitch names and the pattern follow the setting', () => {
    // server rendering reads the store's initial state, so the setting is put there and taken back after
    const initial = useSettings.getInitialState(), before = initial.terms;
    initial.terms = 'UK';
    let html = '';
    try { html = render(S0); } finally { initial.terms = before; }
    const t = text(html);
    expect(t).toContain('Your gauge in htr'); expect(html).not.toContain('data-terms-note'); expect(t).toMatch(/\bhtr in\b/); expect(t).not.toMatch(/\bhdc\b/);
    // (with US terms the switch is there, and the text as ever)
    expect(render(S0)).toContain('Pattern written in'); expect(text(render(S0))).toMatch(/\bhdc in\b/);
  });
  it('earflaps: a switch, the hat from three sides, width and depth in centimetres; ties only for grown heads', () => {
    const off = render(S0), on = (patch: object) => render(edit(S0, { flaps: {}, ...patch }));
    expect(text(off)).toContain('Add earflaps'); expect(text(off)).not.toContain('Width of a flap');
    const html = on({}), t = text(html);
    for (const v of ['front', 'side', 'back']) expect(html).toContain(`The hat with its flaps, ${v}`);
    expect(t).toMatch(/Width of a flap 9\.1 cm/); expect(t).toMatch(/Depth of a flap 9\.3 cm/); expect(t).toMatch(/13 cm apart at the back and 20\.8 cm at the front/); expect(t).toContain('Earflaps 9.1 cm by 9.3 cm'); expect(t).toContain('Flaps 9.1 cm by 9.3 cm');
    expect(t).toMatch(/Left flap Left flap, made like the right one/);
    const ties = (h: string) => /role="switch"[^>]*\/><span[^>]*><\/span><span>Ties<\/span>/.test(h);
    for (const z of HEAD_SIZES) {
      const h = on({ size: z.id }), grown = z.headCm >= 54;
      expect(ties(h), z.id).toBe(grown); expect(text(h).includes('No ties in this size: a cord at the neck can strangle a child.'), z.id).toBe(!grown);
    }
    expect(ties(on({ headCm: 53 }))).toBe(false); expect(ties(on({ size: 'child', headCm: 55 }))).toBe(true);
    // never on without being chosen
    expect(on({})).not.toMatch(/checked=""[^>]*\/><span[^>]*><\/span><span>Ties/);
  });
  it('earflaps in 3D: both hang on the filled hat, seen from where both show; ties are left out, and the page says so', () => {
    for (const flaps of [{}, { ties: true }]) {
      const p = planHat({ ...HAT_STYLES[0].design, flaps }), j = setupStuffing(buildNetwork(compilePattern(p.text).pattern!, p.params), simConfig, { stretch: 0.03, sewn: true });
      j.run(Infinity);
      expect(j.converged()).toBe(true);
      expect(j.report()).toMatchObject({ flaps: ['Right flap', 'Left flap'], leftOut: flaps.ties ? ['Right tie', 'Left tie'] : [], crossings: 0 });
    }
    const src = readFileSync(fileURLToPath(new URL('Results.tsx', import.meta.url)), 'utf8');
    expect(src).toContain('hanging straight down'); expect(src).toContain('The ties are left out.'); expect(src).not.toContain('not drawn here yet');
    expect(src).toContain('turn={flaps ? FLAPS_TURN : undefined}');
    expect(readFileSync(fileURLToPath(new URL('FilledOut.tsx', import.meta.url)), 'utf8')).toContain('turn={turn}');
  });
  it('earflaps on an edge that does not take them: greyed out, with the reason', () => {
    for (const brim of ['folded', 'rolled', 'bucket', 'sun'] as const) {
      const h = render(edit(S0, { flaps: {}, brim }));
      expect(h, brim).toMatch(/role="switch" disabled=""[^>]*\/><span[^>]*><\/span><span>Add earflaps/); expect(text(h), brim).toMatch(/A plain edge or a (single )?rib takes them\./); expect(text(h), brim).not.toContain('Width of a flap');
    }
  });
  it('plain words: no figures on stretch, and the 3D view says so', () => {
    const src = ['HatDesigner.tsx', 'Controls.tsx', 'Results.tsx', 'FilledOut.tsx', 'Care.tsx', 'Start.tsx', 'Sheets.tsx'].map((f) => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8')).join('\n');
    expect(src).toContain('Not measured: how much your fabric stretches.');
    expect(src).not.toMatch(/stretch(es)? (by|up to) (about )?\d|guarantee|perfect|sculpt|—/i);
  });
  it('every style can be shown filled out, in every stitch', () => {
    for (const s of HAT_STYLES) for (const stitch of ['sc', 'hdc', 'dc'] as const) {
      const p = planHat({ ...s.design, stitch });
      expect(closedParts(buildNetwork(compilePattern(p.text).pattern!, p.params), true, simConfig, brimRound(p)).ok, `${s.id} ${stitch}`).toBe(true);
    }
  });
  it('a brim: the 3D view is told where it begins, and says what it takes for granted', () => {
    const src = readFileSync(fileURLToPath(new URL('Results.tsx', import.meta.url)), 'utf8');
    expect(src).toMatch(/bucket: BRIM_3D, sun: BRIM_3D/); expect(src).toContain('The brim is drawn even all round'); expect(src).toContain('which are not measured'); expect(src).toContain('brim={brimRound(at.plan)}');
    // the number goes all the way to the solver
    expect(readFileSync(fileURLToPath(new URL('FilledOut.tsx', import.meta.url)), 'utf8')).toContain('brim={brim}');
    const view = readFileSync(fileURLToPath(new URL('../sim/SimView.tsx', import.meta.url)), 'utf8'); expect(view).toMatch(/const brim = props\.brim \?\? /); expect(view).toMatch(/stuffOptions\(stuff, pattern\.meta\.source\), \.\.\.\(brim \? \{ brim \}/); expect(view).toContain('closedParts(network, stuff.sewn, simConfig, brim)');
    // the 3D page says the same of a saved hat as this page does
    for (const w of [BRIM_3D, ...Object.values(EDGE_3D), FLAPS_3D]) expect(src).toContain(w);
  });
  it('what a hat is not for: under the picture, above the pattern and on paper, only where it is true of this hat, in the words of the pattern', () => {
    const flaps = (patch: object, f: object = {}) => edit(S0, { flaps: f, ...patch }), cases: [string, HatsState, RegExp | null, RegExp | null][] = [
      ['grown', S0, null, null], ['grown, flaps', flaps({}), null, null], ['child, no flaps', edit(S0, { size: 'child' }), null, null],
      ['ties', flaps({}, { ties: true }), /Ties can strangle a child: 14 and over only\./, /Ties are for people of 14 and over only: a cord at the neck can strangle a child\./],
      ['child, flaps', flaps({ size: 'child' }), /For a child: no ties\. A cord can strangle\./, /For a child: no ties or cords on the flaps\. A cord at the neck can strangle\./],
      ['baby', withStyle(S0, 'baby'), /Baby: no ties or loose parts, off for sleep\./, /For a baby: no ties, cords, buttons or pompoms that can come off, and take the hat off for sleep\./],
      ['small head', edit(S0, { headCm: 46 }), /Baby: no ties/, /take the hat off for sleep\./], ['baby, flaps', flaps({ size: 'newborn' }), /Baby: no ties/, /take the hat off for sleep\. A cord at the neck can strangle\./],
    ];
    for (const [name, s, short, whole] of cases) {
      const html = render(s), p = planHat(designOf(s)), paper = text(renderToStaticMarkup(<PrintSheet plan={p} text={p.text} units="cm" terms="US" />));
      if (!short || !whole) { expect(html, name).not.toContain('ds-safety'); expect(html, name).not.toContain('ht-care'); expect(careOf(p), name).toBeUndefined(); expect(paper, name).not.toContain('strangle'); continue; }
      const line = part(html, 'class="ds-safety"', '</details>'); expect(html.indexOf('class="ds-safety"'), name).toBeGreaterThan(html.indexOf('class="ds-line"')); expect(html.indexOf('class="ds-safety"'), name).toBeLessThan(html.indexOf('class="ds-designs"'));
      expect(text(seen(line)), name).toMatch(short); expect(text(line), name).toMatch(whole);
      const box = html.indexOf('class="ht-care"'); expect(box, name).toBeGreaterThan(-1); expect(box, name).toBeLessThan(html.indexOf('class="ptr-rnd"')); expect(text(seen(html).slice(seen(html).indexOf('class="ht-care"'), seen(html).indexOf('class="ptr-rnd"'))), name).toMatch(whole);
      expect(paper, name).toMatch(whole); expect(paper.search(whole), name).toBeLessThan(paper.indexOf('Rnd 1'));
    }
    // beside the switch: who ties are for, before they are chosen
    expect(text(render(flaps({})))).toContain('For people of 14 and over only: a cord at the neck can strangle a child.'); expect(text(render(flaps({}, { ties: true })))).toContain('The drawing shows the ties shorter than they are.');
  });
  it('in sight without opening anything: the size and how to read it, the estimate and how the rounds go', () => {
    for (const st of HAT_STYLES) {
      const html = render(withStyle(S0, st.id)), t = text(seen(html)), p = planHat(designOf(withStyle(S0, st.id)));
      expect(t, st.id).toMatch(/Measured flat, before it stretches/); expect(t, st.id).toMatch(/Planned: [\d.]+ cm around, [\d.]+ cm long\. The hat comes out .* Sizes are measured flat, before the hat stretches\./); expect(t, st.id).toContain('Estimated. Make a swatch.');
      expect(p.text, st.id).toContain(howRounds(p)); expect(t, st.id).toContain(howRounds(p)); expect(t.indexOf(howRounds(p)), st.id).toBeLessThan(t.search(/Rnd 1\b/));
      // the groups of settings say their present answer
      expect(t, st.id).toMatch(/Fit and length .+ Yarn and stitch .+, usual gauge Shape .+ crown, .+ Earflaps .+ Colours .+ Texture .+ Name .+ Surprise me changes everything/);
    }
  });
  it('the shared page: Surprise me, Undo and Redo on the picture, once; the drawing in the piece\'s place, 3D a tap away and not worked out before', () => {
    const html = render(S0), pic = part(html, 'class="ds-pic"', 'class="ds-line"'); for (const b of ['Surprise me', 'Undo', 'Redo', 'Show in 3D', 'Watch it grow']) { expect(button(html, b), b).toHaveLength(1); expect(button(pic, b), b).toHaveLength(1); }
    expect(pic).toContain('Side drawing of Two-stripe beanie'); expect(html).not.toContain('Loading the 3D view'); expect(render(S0, '3d')).toContain('Loading the 3D view');
    expect([...html.matchAll(/role="tab"[^>]*>([^<]*)</g)].map((m) => m[1])).toEqual(['Change it', 'Pattern', 'Chart', '3D', 'Yarn', 'Heads']);
    expect(text(render(S0, 'heads'))).toContain('Read from the sizes alone.'); expect(text(render(S0, 'yarn'))).toMatch(/\d+ m/); expect(text(render(S0, 'chart'))).toContain('Seen from the top, laid flat');
  });
  it('the designs: one card each, the one shown is marked, with what each is where all are shown', () => {
    const marked = (s: HatsState) => [...render(s).matchAll(/data-id="([^"]+)" aria-pressed="true"/g)].map((m) => m[1]);
    expect([...render(S0).matchAll(/data-id="([^"]+)"/g)].map((m) => m[1])).toEqual(HAT_STYLES.map((s) => s.id)); expect(marked(S0)).toEqual(['beanie']); expect(marked(edit(S0, { crown: 'star' }))).toEqual([]); expect(marked(surprise(S0, 5))).toEqual([]); expect(button(render(S0), 'All 7')).toHaveLength(1);
    const all = text(renderToStaticMarkup(<AllDesigns designs={HAT_STYLES.map((s) => ({ id: s.id, label: s.label, sub: s.blurb, picture: null }))} filters={FILTERS} onPick={() => {}} />)); expect(all).toMatch(/All 7 Pulled on 5 With a brim 2/); for (const s of HAT_STYLES) expect(all).toContain(s.blurb);
  });
  it('what "Surprise me" keeps, with a way to let it go; a gauge that was measured is taken out where it was typed', () => {
    const d = edit(S0, { size: 'adult-xl', yarnId: 'dk-3_4.0mm' }), s: HatsState = { ...d, mine: { size: true, yarn: true } }, html = render(s);
    expect(text(html)).toContain('Surprise me keeps Adult XL, the yarn'); expect(html).toContain('Adult XL: kept. Let Surprise me change it'); expect(html).toContain('the yarn: kept.');
    const own = render({ ...s, gauges: { [gaugeKey(s.design)]: { stitches: 20, rows: 15 } } }); expect(text(own)).toContain('Surprise me keeps Adult XL, your gauge'); expect(text(own)).toContain('empty it under “Yarn and stitch”'); expect(own).not.toContain('the yarn: kept.'); expect(text(own)).toContain('Your gauge: 20 stitches and 15 rounds in 10 cm (4 in) of hdc.');
  });
  it('the pattern to read: no signs of the notation, no line lost; on paper the same', () => {
    const s = edit(S0, { flaps: { ties: true } }), p = planHat(designOf(s)), html = render(s), t = text(html), paper = text(renderToStaticMarkup(<PrintSheet plan={p} text={p.text} units="in" terms="US" />));
    for (const said of [t.slice(t.indexOf('Short words')), paper]) { expect(said).not.toMatch(/shape: |piece (Hat|Right)|make (Hat|Right)/); for (const l of p.text.slice(p.text.indexOf('piece Hat')).split('\n').filter((x) => /^(# |Rnd|Row)/.test(x))) expect(said.replace(/ (\([A-Z]\)|Slate|Oat)/g, '').replace(/:/g, '')).toContain(l.replace(/^# /, '').replace(/ \([A-Z]\)/, '').replace(/:/g, '')); }
    expect(paper).toMatch(/^ Two-stripe beanie [\d.]+ in around/); expect(paper).toContain('Written in US terms.');
    // the short words of a hat are explained, in both terms (hdc inc, stitches round the post, bobbles)
    expect(text(render(withStyle(S0, 'winter')))).toMatch(/hdc inc increase: 2 hdc in the same stitch .*fphdc half double crochet round the post of the stitch below, from the front .*bobble 5 dc closed together/);
  });
  it('starts as the first style', () => {
    expect(designOf(S0).title).toBe('Two-stripe beanie');
  });
  it('touch targets', () => {
    const css = readFileSync(fileURLToPath(new URL('hats.css', import.meta.url)), 'utf8'), coarse = css.slice(css.indexOf('@media (pointer: coarse)'));
    expect(coarse).toMatch(/\.ht-swatch \{ width: var\(--tap\); height: var\(--tap\)/);
    expect(coarse).toMatch(/\.ht-stepper__box button \{ width: var\(--tap\); min-height: var\(--tap\)/);
    expect(css).toMatch(/\.hat-page \.ds-corner \.ui-btn \{ min-height: var\(--tap\)/); expect(css).toMatch(/\.ht-stage \{ height: 100%;/);
  });
});
