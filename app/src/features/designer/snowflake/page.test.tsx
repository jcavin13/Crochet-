// The page of the snowflakes: what it offers and where, what is said when something is wrong, links and saved pages from before.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BODY_LABEL, CENTRE_LABEL, generateSnowflake, MINOR_LABEL, snowflakeTemplateSvg, TIP_LABEL, type SnowflakeSpec } from '@/core/generate/snowflake';
import { paramsFile } from '@/core/params';
import type { SimStatus } from '@/features/sim/SimView';
import { useSettings } from '@/store';
import { KindPicker } from '../Header';
import { initialSnow, migrateSnow, type SnowState } from '../state';
import { DESIGNS, designShown, faceOf } from './faces';
import { snowParams } from './params';
import { finishing, simCheck, templateOf } from './Results';
import { PatternSheet } from './Sheets';
import SnowflakeDesigner from './SnowflakeDesigner';
import { FILTERS } from './Start';

// one design that the generator cannot make
vi.mock('@/core/generate/snowflake', async (orig) => {
  const real = await orig<typeof import('@/core/generate/snowflake')>();
  return { ...real, generateSnowflake: (s: SnowflakeSpec, p: Parameters<typeof real.generateSnowflake>[1]) => { if (s.title === 'cannot be') throw new Error('mock generator failure'); return real.generateSnowflake(s, p); } };
});

const plain = (html: string) => html.replace(/<style>.*?<\/style>/g, ' ').replace(/<[^>]*>/g, ' ').replace(/&#x27;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const page = (state: SnowState = initialSnow, view = '') => renderToStaticMarkup(<MemoryRouter initialEntries={[`/designer?kind=snowflake${view && `&view=${view}`}`]}><SnowflakeDesigner state={state} setState={() => {}} kindSwitch={<KindPicker value="snowflake" onChange={() => {}} />} /></MemoryRouter>);
const withSpec = (p: Partial<SnowflakeSpec>): SnowState => ({ ...initialSnow, spec: { ...initialSnow.spec, ...p } });
/** What stands in one tab. */
const panel = (html: string, id: string) => { const a = html.indexOf(`data-panel="${id}"`), b = html.indexOf('data-panel="', a + 12); expect(a).toBeGreaterThan(-1); return html.slice(a, b < 0 ? undefined : b); };
const openTab = (html: string) => /aria-selected="true"[^>]*>([^<]*)</.exec(html)?.[1];
const params = snowParams(initialSnow.paramsId), make = (s: SnowflakeSpec) => generateSnowflake(s, params);

describe('the page of the snowflakes', () => {
  afterEach(() => vi.restoreAllMocks());

  it('has the shared layout: the piece first, then the check, the premade designs and the tabs', () => {
    const html = page(), at = (x: string) => { const i = html.indexOf(x); expect(i, x).toBeGreaterThan(-1); return i; };
    const order = ['<h1', 'Crochet it<', '>Print<', '>Save<', '>Doily<', '>Mandala<', '>Snowflake<', 'class="sf-stage"', '>Surprise me<', 'aria-label="Undo"', 'aria-label="Redo"', '>Fern snowflake<', '4 rounds, about 8.9 cm across', 'Should pin out to a crisp star.', 'Start from a design', 'All 9', '>Change it<', '>Pattern<', '>Chart<', '>Template<', '>3D<', '>Points<', '>Rounds<'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // the whole check is behind its one line
    const words = plain(html); for (const i of make(initialSnow.spec).check.items) expect(words).toContain(i.text);
    expect(words).toContain('tips 4.4 cm from the centre, valleys 1.8 cm. The red dots are the pins.'); expect(words).toContain('This is an estimate, not a measurement.');
  });

  it('offers every setting, each group with its present answer', () => {
    const chain = withSpec({ arm: { ...initialSnow.spec.arm, branchForm: 'chain' }, minor: { style: 'spike', length: 4, picot: 3 } }), html = panel(page(chain), 'change'), words = plain(html);
    for (const w of ['Arm length', 'Branch pairs', 'Side branches', 'Picots', 'Real branches', 'Branch length', 'Picot size', 'Back down the spine', 'sl st (fine)', 'sc (bold)', 'Graded branches', 'Join the tips with an outer round', 'Length of the small points', 'Deep', 'Medium', 'Shallow', 'Anchor the bridge with an sc in the valley', 'Bridge chains',
      'Thread and hook', 'Name of the snowflake', 'Delicate ↔ bold', 'Rounded ↔ spiky', 'Plain ↔ ornate', 'Size across the points', 'Variation number', 'Variation 1 — this version of the app', 'More like this one', 'Fresh ideas', 'Ideas set 1', 'Add a body round', 'Move inwards', 'Remove', 'Sides: auto', 'Chain sides', 'Shell sides', 'Solid dc sides',
      ...Object.values(CENTRE_LABEL), ...Object.values(BODY_LABEL), ...Object.values(TIP_LABEL), ...Object.values(MINOR_LABEL), ...paramsFile.sets.map((p) => p.label)]) expect(words).toContain(w);
    for (const l of ['Fewer points', 'More points', '5 points', '6 points', '8 points', '12 points', 'Remove body round 1', 'Remove body round 2']) expect(html).toContain(`aria-label="${l}"`);
    expect(words).toMatch(/Arms picot point, ch 13, 3 pairs of side branches/); expect(words).toMatch(/Valleys deep, ch \d+/); expect(words).toMatch(/Small points short spike between the arms/); expect(words).toMatch(/Surprise me keeps 6 points, about 8 cm/);
    // the ends of what can be set
    const button = (h: string, label: string) => new RegExp(`<button[^>]*aria-label="${label}"[^>]*>`).exec(h)![0];
    expect(button(page(withSpec({ points: 3 })), 'Fewer points')).toContain('disabled'); expect(button(page(withSpec({ points: 12 })), 'More points')).toContain('disabled'); expect(button(html, 'More points')).not.toContain('disabled');
  });

  it('a line for every round, from the middle outwards, with its numbers behind it', () => {
    const framed = DESIGNS.find((d) => d.id === 'framed')!.spec, html = panel(page({ ...initialSnow, spec: framed }), 'change'), words = plain(html);
    expect((html.match(/class="sf-round"/g) ?? []).length).toBe(4); expect(html).not.toMatch(/class="sf-round"[^>]* open/);
    expect(words).toMatch(/1 ×6 Centre: spoked ring 1\.5 cm .*Chosen to lie flat \(±?[+−]?\d+ %\)\..*2 ×6 Chain-loop hexagon .*3 Arms: picot point .*judged by how it pins out.*4 ×6 Tips joined .*sc in each tip picot, ch \d+ between/);
  });

  it('something wrong stands in full under the picture, and the line with the size leads there', () => {
    const s = withSpec({ valley: { depth: 'deep', anchor: false, chains: 20 } }), bad = make(s.spec).check.items.filter((i) => !i.ok), html = page(s); expect(bad.length).toBeGreaterThan(0);
    const yellow = plain(/<ul class="dz-warn" role="status">.*?<\/ul>/.exec(html)![0]); for (const i of bad) expect(yellow).toContain(i.text);
    expect(html).toMatch(/class="ds-line__bad"[^>]*>.*?needs a look/); expect(plain(html)).toContain('It may not pin out to a crisp star.'); expect(page()).not.toContain('dz-warn');
    // what the designer had to leave out is told there too
    const left = withSpec({ arm: { ...initialSnow.spec.arm, tip: 'bobble', branches: 0 }, outer: {} }), warnings = make(left.spec).warnings; expect(warnings.length).toBeGreaterThan(0); for (const w of warnings) expect(plain(page(left))).toContain(w);
  });

  it('a design that cannot be made: the settings stay, and there are three ways out', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const html = page(withSpec({ title: 'cannot be', points: 7 })), words = plain(html);
    expect(words).toContain('This snowflake cannot be made.'); expect(words).toContain('Another variation'); expect(words).toContain('Start over'); expect(words).toContain('mock generator failure'); expect(words).toContain('A star with 7 points.'); expect(html).toMatch(/class="ds-line__bad"[^>]*>.*?cannot be made/); expect(html).toContain('aria-label="Fewer points"');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>(?:<svg.*?<\/svg>)?Crochet it/);
  });

  it('the 3D view says what it finds, and it counts', () => {
    const at = (st: { spines: number; chains: number; body: number }, message = 'The arms stretch.') => ({ phase: 'ready', block: { message, pinStretch: st } }) as unknown as SimStatus;
    expect(simCheck(null, true)).toBeNull(); expect(simCheck(at({ spines: 0.09, chains: 0.08, body: 0.06 }), false)).toBeNull();
    expect(simCheck(at({ spines: 0.09, chains: 0.08, body: 0.06 }), true)).toEqual({ id: 'sim', ok: true, text: '3D check agrees: pinned to the template, nothing stretches more than 9 % (arms 9 %, chain loops 8 %, body 6 %).' });
    const no = simCheck(at({ spines: 0.3, chains: 0.08, body: 0.06 }), true)!; expect(no.ok).toBe(false); expect(no.text).toMatch(/^3D check: The arms stretch \(largest stretch: arms 30 %.*pin a little inside the marks, or lengthen the valley bridges\.$/);
  });

  it('links from before open the right tab; the 3D view is there only while its tab is open', () => {
    for (const [view, tab] of [['', 'Change it'], ['preview', 'Change it'], ['gallery', 'Change it'], ['pattern', 'Pattern'], ['chart', 'Chart'], ['template', 'Template'], ['3d', '3D'], ['nonsense', 'Change it']]) {
      const html = page(initialSnow, view); expect(openTab(html), view).toBe(tab); expect(html.includes('data-testid="sf-sim-caption"'), view).toBe(view === '3d');
    }
    // "Variations" was a view of its own
    expect(page(initialSnow, 'gallery')).toMatch(/<details class="ds-fold sf-ideas" open=""/); expect(page()).not.toMatch(/<details class="ds-fold sf-ideas" open=""/);
    const sim = plain(panel(page(initialSnow, '3d'), '3d')); for (const w of ['Pinned out', 'As it comes off the hook', 'Show the template', 'held at its 48 pin marks', 'An approximation with springs.']) expect(sim).toContain(w);
  });

  it('a page stored before opens with the same snowflake', () => {
    const mine: SnowState = { ...initialSnow, spec: { ...DESIGNS[4].spec, points: 8, title: 'Mine', terms: 'US' }, seed: 77, gallerySeed: 5, base: DESIGNS[0].spec, bold: 0.9, sizeCm: 11 }, back = migrateSnow(JSON.parse(JSON.stringify(mine)));
    const html = page(back, 'pattern'); expect(html).toContain('>Mine<'); expect(plain(html)).toContain('Variation 77'); expect(plain(html)).toContain('Small changes to the design you picked.');
    // round for round what the designer writes
    for (const l of make(mine.spec).text.split('\n').filter((x) => /^Rnd /.test(x))) expect(plain(panel(html, 'pattern'))).toContain(l.replace(/^(Rnd \d+): /, '$1 '));
  });

  it('the pattern: checked, what it takes, how it is pinned out, every round once more in a table; in the terms chosen', () => {
    expect(panel(page(initialSnow, 'pattern'), 'pattern')).toContain('aria-label="Pattern written in"');
    const words = plain(panel(page(initialSnow, 'pattern'), 'pattern')), res = make(initialSnow.spec);
    for (const w of ['Copy', 'Checked: no problems', 'What it takes', '8.9 cm from point to point, pinned out. Estimated, not measured.', `4 rounds, ${res.stats.stitches} stitches`, 'When the crochet is done', 'Stiffen and pin out over the blocking template: tips at 4.4 cm from the centre, valleys at 1.8 cm (about 8.9 cm across the points).', 'To the pinning template', 'Round by round', 'how it pins out', 'tips at 4.4 cm']) expect(words).toContain(w);
    for (const r of res.rounds) expect(words).toContain(r.name);
    const initial = useSettings.getInitialState(), before = initial.terms; initial.terms = 'UK';
    try { const uk = plain(panel(page(initialSnow, 'pattern'), 'pattern')); expect(uk).toMatch(/\btr in ring\b/); expect(uk).not.toMatch(/\bsc in\b/); } finally { initial.terms = before; }
  });

  it('every premade design has its picture, and is marked when it is the one shown', () => {
    expect(new Set(DESIGNS.map((d) => d.id)).size).toBe(9);
    for (const d of DESIGNS) { expect(designShown(d.spec)).toBe(d.id); expect(faceOf(d.spec), d.id).toEqual(make(d.spec).shape); expect(finishing(make(d.spec).text), d.id).toMatch(/^Stiffen and pin out .* across the points\)\.$/); }
    expect(designShown({ ...DESIGNS[0].spec, points: 7 })).toBeUndefined(); expect(designShown({ ...DESIGNS[0].spec, seed: undefined })).toBe(DESIGNS[0].id);
    for (const f of FILTERS) expect(DESIGNS.some((d) => f.has(d.id)), f.value).toBe(true);
    expect(page()).toMatch(/data-id="fern" aria-pressed="true"/);
  });

  it('the template: the same sheet at its true size, with the bar of 5 cm; first among what can be printed', () => {
    const res = make(initialSnow.spec), svg = templateOf(res, 'Fern snowflake'); expect(svg).toBe(snowflakeTemplateSvg({ ...res, title: 'Fern snowflake — blocking template' }));
    expect(svg).toMatch(/^<svg[^>]* width="[\d.]+mm" height="[\d.]+mm"/); expect(svg).toContain('class="scale"'); expect((svg.match(/class="pin"/g) ?? []).length).toBe(48);
    const tab = panel(page(initialSnow, 'template'), 'template'); expect(tab).toContain('>5 cm</text>'); expect(plain(tab)).toMatch(/Download SVG.*Print/);
    const src = readFileSync(fileURLToPath(new URL('SnowflakeDesigner.tsx', import.meta.url)), 'utf8'), at = ['The pinning template, true size', "label: 'The pattern'", "label: 'The chart'"].map((x) => src.indexOf(x)); expect(at.every((x) => x > 0)).toBe(true); expect(at).toEqual([...at].sort((a, b) => a - b));
  });

  it('on paper: the picture, the size, every round and how it is pinned out', () => {
    const res = make(initialSnow.spec), words = plain(renderToStaticMarkup(<PatternSheet res={res} params={params} text={res.text} terms="US" title="Fern snowflake" thread="≈ 4.4 m · 0.8 g" />));
    for (const w of ['Fern snowflake', '8.9 cm from point to point when pinned out.', '≈ 4.4 m · 0.8 g of thread', 'estimated, not measured', 'Written in US terms.', 'Stiffen and pin out over the blocking template']) expect(words).toContain(w);
    for (const l of res.text.split('\n').filter((x) => /^Rnd /.test(x))) expect(words).toContain(l.replace(/^(Rnd \d+): /, '$1: '));
  });
});
