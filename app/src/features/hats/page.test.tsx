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
import { HatDesigner } from './HatDesigner';
import { whyNot } from './parts';
import { designOf, edit, gaugeKey, initialHatsState, surprise, withStyle, type HatsState } from './state';

const render = (s: HatsState) => renderToStaticMarkup(<MemoryRouter><HatDesigner state={s} setState={() => {}} /></MemoryRouter>);
const text = (html: string) => html.replace(/<(style|defs)[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/\s+/g, ' ');
const S0 = initialHatsState();

describe('the hat page', () => {
  it('every style: size, stitches, the estimate and the pattern are there', () => {
    for (const st of HAT_STYLES) {
      const t = text(render(withStyle(S0, st.id)));
      expect(t, st.id).toMatch(/\d+(\.\d)? cm around, \d+(\.\d)? cm long/);
      expect(t, st.id).toMatch(/For a \d+(\.\d)? cm head\. \d+ stitches\./);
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
      const wrapped = /<label class="ui-field"><span class="ui-field__label">Name of the hat<\/span><input class="ui-input" value="[^"]*"\/>/.test(html) && !id && !/aria-label/.test(tag);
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
    expect(t).toContain('This design could not be made'); expect(t).toContain('Start over'); expect(t).toContain('Rnd 1');
  });
  it('warnings beyond 4 % are on the page, the note on the variation only while it is unchanged', () => {
    const s = edit(S0, { size: 'preemie', stitch: 'dc' });
    const g = { ...s, gauges: { [gaugeKey(s.design)]: { stitches: 9, rows: 4 } } };
    expect(text(render(g))).toMatch(/\d % (longer|shorter|bigger|smaller) than planned/);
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
    expect(t).toMatch(/Width of a flap 9\.1 cm/); expect(t).toMatch(/Depth of a flap 9\.3 cm/); expect(t).toMatch(/13 cm apart at the back and 20\.8 cm at the front/); expect(t).toContain('Flaps 9.1 cm by 9.3 cm.');
    expect(t).toMatch(/piece Left flap/);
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
    expect(src).toContain('turn={plan.flaps ? FLAPS_TURN : undefined}');
    expect(readFileSync(fileURLToPath(new URL('FilledOut.tsx', import.meta.url)), 'utf8')).toContain('turn={turn}');
  });
  it('earflaps on an edge that does not take them: greyed out, with the reason', () => {
    for (const brim of ['folded', 'rolled', 'bucket', 'sun'] as const) {
      const h = render(edit(S0, { flaps: {}, brim }));
      expect(h, brim).toMatch(/role="switch" disabled=""[^>]*\/><span[^>]*><\/span><span>Add earflaps/); expect(text(h), brim).toMatch(/A plain edge or a (single )?rib takes them\./); expect(text(h), brim).not.toContain('Width of a flap');
    }
  });
  it('plain words: no figures on stretch, and the 3D view says so', () => {
    const src = ['HatDesigner.tsx', 'Controls.tsx', 'Results.tsx', 'FilledOut.tsx'].map((f) => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8')).join('\n');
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
    expect(src).toMatch(/bucket: BRIM_3D, sun: BRIM_3D/); expect(src).toContain('The brim is drawn even all round'); expect(src).toContain('which are not measured'); expect(src).toContain('brim={brimRound(plan)}');
    // the number goes all the way to the solver
    expect(readFileSync(fileURLToPath(new URL('FilledOut.tsx', import.meta.url)), 'utf8')).toContain('brim={brim}');
    const view = readFileSync(fileURLToPath(new URL('../sim/SimView.tsx', import.meta.url)), 'utf8'); expect(view).toMatch(/const brim = props\.brim \?\? /); expect(view).toMatch(/stuffOptions\(stuff, pattern\.meta\.source\), \.\.\.\(brim \? \{ brim \}/); expect(view).toContain('closedParts(network, stuff.sewn, simConfig, brim)');
    // the 3D page says the same of a saved hat as this page does
    for (const w of [BRIM_3D, ...Object.values(EDGE_3D), FLAPS_3D]) expect(src).toContain(w);
  });
  it('starts as the first style', () => {
    expect(designOf(S0).title).toBe('Two-stripe beanie');
  });
  it('touch targets', () => {
    const css = readFileSync(fileURLToPath(new URL('hats.css', import.meta.url)), 'utf8'), coarse = css.slice(css.indexOf('@media (pointer: coarse)'));
    expect(coarse).toMatch(/\.ht-swatch \{ width: var\(--tap\); height: var\(--tap\)/);
    expect(coarse).toMatch(/\.ht-stepper__box button \{ width: var\(--tap\); min-height: var\(--tap\)/);
    expect(coarse).toMatch(/\.ht-check, \.ht-hat \.ui-btn \{ min-height: var\(--tap\)/);
  });
});
