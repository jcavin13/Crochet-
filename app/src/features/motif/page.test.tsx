// Granny squares as a reader gets them: one square, and squares laid out. Their order, their names, what may be crocheted, that nothing
// of a pattern is lost when it is set to be read, and that the pictures on the cards show the designs as they are.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AllDesigns } from '@/app/DesignerShell';
import { readText, shortWords } from '@/app/PatternToRead';
import { designMotif, MOTIF_PALETTES, MOTIF_PRESETS, presetById, randomMotif, type MotifSpec } from '@/core/motif';
import { applyTemplate, checkProject, DEFAULT_SPEC, initialPlanner, newProject, planLayout, PROJECT_TEMPLATES, sampleMotifs, type LayoutSpec } from '@/core/motif/layout';
import { designInTerms } from '@/core/notation';
import { PROJECT_MAX_NODES } from '@/core/sim';
import { paramSetById } from '@/core/params';
import { useSettings, type Terms } from '@/store';
import { layoutMark, squareMark } from './cards';
import { DesignTab } from './design/DesignTab';
import { colouredNow } from './design/live';
import { ChartPaper, PrintSheet, words, type MotifTab } from './design/Results';
import { FILTERS } from './design/Start';
import { initialState, setLayerColor, type MotifUiState } from './design/state';
import { lying } from './design/words';
import { LAYOUT_DEMO_BY_ID } from './layout/demos';
import { LayoutPage, type LayoutTabName } from './layout/LayoutTab';
import { checkInputKey, runCheck, type CheckState } from './layout/projectCheck';
import { readMotifs, SIM_MAX, troubleOf } from './layout/ProjectResults';
import { Sheet } from './layout/Results';
import { FILTERS as LAYOUT_FILTERS } from './layout/Start';
import { inItsColours } from './layout/steps';
import type { Planner } from './layout/usePlanner';
import { plainly } from './layout/words';
import { pictured, pictureOf } from './pictures';

const P = paramSetById('worsted-4_5.0mm')!, samples = sampleMotifs(P.id), none = () => {};
const text = (html: string) => html.replace(/<(style|defs)[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const button = (html: string, name: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].filter((m) => text(m[2]).trim() === name || m[1].includes(`aria-label="${name}"`));
const at = (html: string) => (x: string) => { const i = html.indexOf(x); expect(i, x).toBeGreaterThan(-1); return i; };
const inOrder = (html: string, xs: string[]) => { const order = xs.map(at(html)); expect(order).toEqual([...order].sort((a, b) => a - b)); };
const wrapped = (el: React.ReactElement) => renderToStaticMarkup(<MemoryRouter>{el}</MemoryRouter>);

const square = (s: MotifUiState, o: { tab?: MotifTab; terms?: Terms; stale?: boolean; failed?: string } = {}) => {
  const design = designMotif(s.spec, P), terms = o.terms ?? 'US';
  return wrapped(<DesignTab kinds={<nav>KINDS</nav>} how="" state={s} setState={none} design={design} text={designInTerms(design.text, terms)} terms={terms} stale={!!o.stale} failed={o.failed} params={P} onUseInLayout={none} onBackToLayout={none} tab={o.tab} />);
};
const of = (id: string): MotifUiState => ({ ...initialState, spec: presetById(id)!.spec, presetId: id });

const checkOf = (spec: LayoutSpec): CheckState => { const plan = planLayout(spec, samples, P); return { check: runCheck(plan, P), pending: false, input: checkInputKey(spec, samples, P) }; };
const laidOut = (spec: LayoutSpec, tab?: LayoutTabName, check: CheckState = checkOf(spec)) => {
  const project = { ...newProject(spec, 'x') }, planner = { hydrated: true, project, spec, step: 0, setStep: none, commit: none, edit: none, undo: none, redo: none, canUndo: false, canRedo: false, ticks: {}, setTick: none, resetTicks: none, kept: {}, keepDesigns: none, freezeText: none, isFresh: false,
    projects: { list: [project, ...initialPlanner.projects], select: none, create: none, duplicate: none, remove: none, rename: none, load: none } } as unknown as Planner;
  return wrapped(<LayoutPage kinds={<nav>KINDS</nav>} how="" planner={planner} tab={tab} check={check} />);
};
const demo = (id: string) => LAYOUT_DEMO_BY_ID[id].spec();

describe('one square', () => {
  it('stands in the order of the shared page, colours early, how it lies said once', () => {
    const html = square(initialState);
    inOrder(html, ['>Granny squares<', 'KINDS', 'aria-label="The square"', 'drawn from its rounds', '>Surprise me<', 'class="ds-line__name"', 'Start from a design', '>Change it<', '<h3>Shape</h3>', '<h3>Colours</h3>', '<h3>Rounds</h3>', '<h3>Size</h3>', '<h3>Edge</h3>', '<h3>Yarn and hook</h3>', '<h3>Surprise me</h3>']);
    expect(text(html.slice(html.indexOf('class="ds-line"'), html.indexOf('class="ds-under"')))).toMatch(/Classic granny square Lies flat, 12\.9 cm across , 5 rounds, 15 dc a side/);
    expect(text(html)).not.toMatch(/undefined|NaN|\bnull\b|\bseed\b|Solve|compil/);
  });
  it('every control has a name, and no id stands twice', () => {
    for (const html of [square(initialState), square({ ...initialState, view: 'chart' }), laidOut(demo('granny-3x3')), laidOut(demo('bunting'))]) {
      const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]), labelled = new Set([...html.matchAll(/for="([^"]+)"/g)].map((m) => m[1]));
      expect(ids.filter((x, i) => ids.indexOf(x) !== i)).toEqual([]);
      for (const m of html.matchAll(/<(?:input|select)\b[^>]*>/g)) {
        const tag = m[0], id = / id="([^"]+)"/.exec(tag)?.[1], before = html.slice(0, m.index);
        expect(/aria-label="[^"]+"/.test(tag) || (!!id && labelled.has(id)) || before.lastIndexOf('<label') > before.lastIndexOf('</label>'), tag).toBe(true);
      }
      for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) expect(/aria-label="[^"]+"/.test(m[1]) || text(m[2]).trim().length > 0, m[0].slice(0, 160)).toBe(true);
    }
  });
  it('the pattern to read is the pattern, in the terms of the page', () => {
    for (const id of ['classic-granny', 'rose-square', 'popcorn-row-square']) for (const terms of ['US', 'UK'] as const) {
      const body = designInTerms(designMotif(presetById(id)!.spec, P).text, terms), t = text(square(of(id), { tab: 'pattern', terms }));
      for (const l of body.split('\n').filter((x) => /^Rnd/.test(x))) expect(t, id).toContain(l.replace(/^Rnds? [\d-]+( \([A-Z]\))?: /, '').replace(/ \([^()]*\)$/, '').replace(/\s+/g, ' '));
    }
  });
  it('every short word of every premade one is explained', () => {
    const plain = 'in next same each of ring loop as counts count do does not chs begin round first last turn fasten off work to form change through back other only behind both corner corners the a st sts sp sps loops from hook hold with around and over between post tr dc sc hdc ch sl join next front into then place space side sides leave half top row below rows free'.split(' '), open = new Set<string>();
    for (const p of MOTIF_PRESETS) for (const terms of ['US', 'UK'] as const) {
      const x = designInTerms(designMotif(p.spec, P).text, terms), known = new Set([...shortWords(x), ...words(terms)].flatMap(([w]) => w.split(/[\s,]+/)).concat(plain));
      for (const s of readText(x).parts.flatMap((q) => q.steps).filter((q) => q.kind === 'round')) for (const w of s.text.match(/\b[a-z][a-z0-9]*\b/g) ?? []) if (!known.has(w) && !/^x\d+$/.test(w)) open.add(`${terms}: ${w}`);
    }
    expect([...open].sort()).toEqual([]);
  }, 60_000);
  it('only the design of the settings is crocheted, printed and saved', () => {
    for (const b of ['Crochet it', 'Print', 'Save']) { expect(button(square(initialState), b)[0][1], b).not.toContain('disabled=""'); expect(button(square(initialState, { stale: true }), b)[0][1], b).toContain('disabled=""'); expect(button(square(initialState, { failed: 'no' }), b)[0][1], b).toContain('disabled=""'); }
    expect(text(square(initialState, { failed: 'no' }))).toContain('This design could not be made.');
  });
  it('a colour shows on the rounds that are there exactly as the pattern will have it', () => {
    for (const s of [initialState.spec, presetById('circle-in-square')!.spec, randomMotif(12, { shape: 'hexagon', version: 6, params: P })]) {
      const made = designMotif(s, P), nexts: MotifSpec[] = [{ ...s, palette: MOTIF_PALETTES[1].colors.slice(0, 3) }, ...(['single', 'each', 'centre-rings-edge', 'gradient'] as const).map((kind): MotifSpec => ({ ...s, colorPlan: { kind }, layers: s.layers.map((l) => ({ ...l, color: undefined })) })), { ...s, colorPlan: { kind: 'random', seed: 7 } }, { ...s, layers: setLayerColor(s.layers, 1, 'C') }];
      for (const n of nexts) { const then = designMotif(n, P), now = colouredNow(n, made); expect(now.bands.map((b) => b.colorKey)).toEqual(then.bands.map((b) => b.colorKey)); expect(now.bands.map((b) => b.rOuter)).toEqual(then.bands.map((b) => b.rOuter)); }
      // while other stitches are asked for, what is shown keeps the colours it was made with
      expect(colouredNow({ ...s, layers: s.layers.slice(0, 2), palette: MOTIF_PALETTES[2].colors.slice(0, 2) }, made).bands).toBe(made.bands);
    }
  }, 30_000);
  it('changed for a layout: the way back is under the picture, and why it was worked out again', () => {
    const t = text(square({ ...initialState, returnTo: { tab: 'layout', project: 'Sofa throw' }, targetNote: 'Worked out again with 19 stitches' }));
    expect(t).toContain('You are changing it for the layout “Sofa throw”'); expect(t).toContain('Worked out again with 19 stitches'); expect(button(square({ ...initialState, returnTo: { tab: 'layout', project: 'x' } }), 'Back to the layout')).toHaveLength(1);
    expect(text(square(initialState, { tab: 'join' }))).toContain('Use in a layout');
  });
  it('what does not lie flat is named, and the line leads there', () => {
    const s = { ...initialState, spec: { ...initialState.spec, layers: [...initialState.spec.layers.slice(0, 3), { kind: 'solid' as const, params: { st: 'tr', corner: 0 } }, { kind: 'solid' as const }] } }, d = designMotif(s.spec, P);
    if (lying(d).bad) expect(text(square(s))).toMatch(/does not lie flat/); else expect(lying(d).words).toMatch(/flat/);
    expect(lying({ flat: false, rounds: [{ class: 'ruffle' }] as never })).toEqual({ words: 'Ruffles', bad: true });
  });
  it('on paper: every round, its colour, and the chart', () => {
    const d = designMotif(initialState.spec, P), yarn = { units: 'metric' as const, value: '≈ 18 m · 10 g', hint: 'estimated', perRound: [] }, t = text(renderToStaticMarkup(<PrintSheet design={d} text={d.text} terms="US" params={P} yarn={yarn} palette={d.colors} />));
    for (const l of d.text.split('\n').filter((x) => /^Rnd/.test(x))) expect(t).toContain(l.replace(/^Rnd \d+( \([A-Z]\))?: /, '').slice(0, 60)); expect(t).toContain('Rnd 2 (B):'); expect(t).toContain('Written in US terms');
    expect(text(renderToStaticMarkup(<ChartPaper design={d} params={P} terms="US" title="T" />))).toContain('Butter (A)');
  });
});

describe('squares laid out', () => {
  it('stands in the order of the shared page: size and colours first', () => {
    const html = laidOut(demo('granny-3x3'));
    inOrder(html, ['>Granny squares<', 'KINDS', 'aria-label="The layout"', 'ml-preview', '>Surprise me<', 'class="ds-line__name"', 'Start from a design', '>Change it<', '<h3>Size</h3>', '<h3>Colours</h3>', '<h3>Colourways</h3>', '<h3>Where they go</h3>', '<h3>Which motifs</h3>', '<h3>How they lie</h3>', '<h3>Joining</h3>', '<h3>Border</h3>', '<h3>Leave some out</h3>', '<h3>Name</h3>', '<h3>Surprise me</h3>']);
    expect(text(html)).toMatch(/Granny 3 × 3 \(join as you go\) 40 × 40 cm , 9 squares, join as you go/); expect(text(html)).not.toMatch(/undefined|NaN|\bnull\b|\bslot\b|compil|Design tab/);
    for (const b of ['Crochet it', 'Print', 'Save']) expect(button(html, b)[0][1], b).not.toContain('disabled=""');
    // the picture is whole and still: what moves it about is under "Chart"
    expect(html).not.toContain('aria-label="Zoom in"'); expect(laidOut(demo('granny-3x3'), 'chart')).toContain('aria-label="Zoom in"');
  });
  it('before the joins are checked there is nothing to crochet, print or save; sides that do not fit are said, with the way out', () => {
    const waiting = laidOut(demo('granny-3x3'), 'pattern', { pending: true }); for (const b of ['Crochet it', 'Print', 'Save']) expect(button(waiting, b)[0][1], b).toContain('disabled=""'); expect(text(waiting)).toContain('Checking the joins…');
    const two = { ...demo('mismatch'), kinds: { A: { designs: [{ id: 'sample:granny', weight: 1, colorways: [] }, { id: 'sample:solid', weight: 1, colorways: [] }], blocks: 'checkerboard' as const } } }, state = checkOf(two); expect(state.check!.status).toBe('mismatch');
    const html = laidOut(two, 'change', state); expect(text(html)).toMatch(/joins do not fit\./); expect(button(html, 'Show what to do')).toHaveLength(1); expect(text(html)).toContain('sides do not fit'); expect(button(html, 'Save')[0][1]).toContain('disabled=""');
    expect(text(laidOut(two, 'pattern', state))).toContain('There is no pattern for the whole until');
  });
  it('the pattern: each motif with how many, every round of it, how many in which colours, the joining and the border', () => {
    for (const id of ['granny-3x3', 'octagon', 'hex-halves']) {
      const spec = demo(id), plan = planLayout(spec, samples, P), state = checkOf(spec), body = state.check!.text, r = readMotifs(body), t = text(laidOut(spec, 'pattern', state));
      const makes = body.split('\n').filter((l) => l.startsWith('make ')); expect(r.parts.reduce((n, p) => n + p.make, 0), id).toBe(makes.length);
      for (const l of body.split('\n').filter((x) => /^(Rnd|Row) \d+( \([A-Z]\))?: /.test(x) && body.indexOf(x) < body.indexOf('\nmake '))) expect(t, id).toContain(l.replace(/^(?:Rnd|Row) \d+( \([A-Z]\))?: /, '').replace(/ \([^()]*\)$/, '').replace(/\s+/g, ' '));
      for (const row of plan.totals.rows) expect(t).toContain(`${row.count} × ${plainly(row.designTitle)}`);
      for (const g of state.check!.guide.filter((x) => x.text)) expect(t).toContain(g.text.replace(/\s+/g, ' '));
      for (const l of state.check!.border.compiled ? state.check!.border.lines : []) expect(t).toContain(l.replace(/^Rnd [^:]*: /, '').replace(/\s+/g, ' '));
      expect(/Results → Pattern|Design tab|compiled project/.exec(t)?.[0], id).toBeUndefined();
      // the notation itself is there whole
      expect(t).toContain(makes[makes.length - 1]);
    }
  }, 60_000);
  it('the other tabs: what to make, yarn, the layouts on this device; and the sheet', () => {
    const make = text(laidOut(demo('granny-3x3'), 'make')); expect(make).toContain('0 of 9 made'); expect(make).toContain('My speed'); expect(make).toContain('Look at the project sheet');
    expect(text(laidOut(demo('granny-3x3'), 'yarn'))).toContain('Where it goes'); const saved = laidOut(demo('granny-3x3'), 'saved'); expect(text(saved)).toContain('My layouts'); expect(button(saved, 'Duplicate this one')).toHaveLength(1); expect(button(saved, 'Delete Granny 3 × 3 (join as you go)')).toHaveLength(1);
    const spec = demo('granny-3x3'), sheet = text(renderToStaticMarkup(<Sheet plan={planLayout(spec, samples, P)} check={checkOf(spec).check} />)); for (const w of ['Project sheet', 'Make', 'Yarn', 'Motif pattern', 'Joining: Join as you go', 'Border (checked)']) expect(sheet).toContain(w);
  });
  it('motifs in the colours they were designed in are said to be so, and take the colours of the layout on request', () => {
    const plain = applyTemplate(PROJECT_TEMPLATES[0], DEFAULT_SPEC, samples), html = laidOut(plain, 'change', { pending: true }); expect(button(html, 'Use them in the motifs too')).toHaveLength(1);
    const now = inItsColours(plain, planLayout(plain, samples, P)); expect(now.kinds.A.designs[0].colorways.length).toBeGreaterThan(1); expect(button(laidOut(now, 'change', { pending: true }), 'Use them in the motifs too')).toHaveLength(0);
  });
  it('a motif that is no longer anywhere leaves its places empty, and the page stands', () => {
    const lost = { ...demo('mismatch') }; expect(text(laidOut(lost, 'change', { pending: true }))).toContain('Which motifs');
  });
  it('knows what the 3D view takes', () => { expect(SIM_MAX).toBe(PROJECT_MAX_NODES); });
  it('only what is wrong is marked on the picture without being asked for', () => {
    expect(troubleOf(new Map([['1|2', 'fit'], ['2|3', 'words']]))).toBeUndefined(); expect([...troubleOf(new Map([['1|2', 'fit'], ['2|3', 'error']]))!.keys()]).toEqual(['2|3']);
  });
  it('the words follow the terms of the page', () => {
    const initial = useSettings.getInitialState(), before = initial.terms; initial.terms = 'UK';
    let t = ''; try { t = text(laidOut(demo('granny-throw'))); } finally { initial.terms = before; }
    expect(t).toContain('double crochet join'); expect(t).not.toMatch(/single crochet/i);
  });
});

describe('the premade ones', () => {
  it('all of them are in the row, and every filter shows its own', () => {
    const html = square(initialState); expect([...html.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1])).toEqual(MOTIF_PRESETS.map((p) => p.id)); expect([...html.matchAll(/data-id="([^"]+)" aria-pressed="true"/g)].map((m) => m[1])).toEqual(['classic-granny']);
    const all = text(renderToStaticMarkup(<AllDesigns designs={MOTIF_PRESETS.map((p) => ({ id: p.id, label: p.label, picture: null }))} filters={FILTERS} onPick={none} />)); const n = FILTERS.map((f) => MOTIF_PRESETS.filter((p) => f.has(p.id)).length); expect(all).toContain(`All ${n[0]} Squares ${n[1]}`); expect(n[0]).toBe(MOTIF_PRESETS.length); expect(n.slice(1).reduce((a, b) => a + b)).toBe(n[0]);
    const k = LAYOUT_FILTERS.map((f) => PROJECT_TEMPLATES.filter((p) => f.has(p.id)).length); expect(k[0]).toBe(PROJECT_TEMPLATES.length); expect(k.slice(1).reduce((a, b) => a + b)).toBe(k[0]);
  });
  it('every premade layout is written out and checked, with nothing on the page that is not so', () => {
    for (const t of PROJECT_TEMPLATES) { const spec = applyTemplate(t, DEFAULT_SPEC, samples), c = checkProject(planLayout(spec, samples, P), { params: P, mode: 'full' }); expect(c.status, t.id).toBe('ok'); }
  }, 60_000);
  it('the pictures on the cards show the designs as they are now (after a change: npx tsx scripts/motif-cards.ts)', () => {
    const shown = JSON.parse(readFileSync(fileURLToPath(new URL('pictures/shown.json', import.meta.url)), 'utf8')) as Record<string, string>;
    expect(pictured().sort()).toEqual([...MOTIF_PRESETS.map((p) => p.id), ...PROJECT_TEMPLATES.map((t) => `layout-${t.id}`)].sort());
    for (const p of MOTIF_PRESETS) expect(shown[p.id], p.id).toBe(squareMark(designMotif(p.spec, P)));
    for (const t of PROJECT_TEMPLATES) expect(shown[`layout-${t.id}`], t.id).toBe(layoutMark(t, samples));
    expect(pictureOf('no-such-design')).toBeUndefined();
  }, 60_000);
});
