// The amigurumi page as a reader gets it: its order and its names, that a shape stored before opens with the same pattern, what is said
// when an outline cannot be worked, and that a finger takes hold of the point it means.
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { chooseText } from '@/app/frozen/frozen';
import amigurumiTexts from '@/app/frozen/texts/amigurumi';
import { readText } from '@/app/PatternToRead';
import { PRESETS, presetProfile, revolve, type LoopMark } from '@/core/amigurumi';
import { designInTerms } from '@/core/notation';
import { paramSetById, paramsFile } from '@/core/params';
import { useSettings } from '@/store';
import AmigurumiPage, { shell, type AmiTab } from '.';
import { latheItems } from './LathePreview';
import { pointAt, snapped } from './ProfileEditor';
import { ShapeDesigner } from './ShapeTab';
import { PrintSheet } from './Sheets';
import { FILTERS, SAY } from './Starts';
import { INITIAL, fromPreset, revolveOptionsOf, shapeCall, shapeGauge, shapeTitle, type ShapeState } from './shapeState';

// (an outline of one point stands for whatever the generator refuses: nothing that can be drawn is known to make it refuse)
vi.mock('@/core/amigurumi', async (original) => { const core = await original<typeof import('@/core/amigurumi')>(); return { ...core, revolve: (o: Parameters<typeof core.revolve>[0]) => { if (o.profile.points.length === 1) throw new Error('no'); return core.revolve(o); } }; });

const app = paramsFile.sets[0], worsted = paramSetById('worsted-4_5.0mm')!;
const page = (st: ShapeState, tab?: AmiTab) => renderToStaticMarkup(<MemoryRouter><ShapeDesigner shell={shell} state={st} setState={() => {}} tab={tab} /></MemoryRouter>);
const at = (address: string) => renderToStaticMarkup(<MemoryRouter initialEntries={[address]}><AmigurumiPage /></MemoryRouter>);
const text = (html: string) => html.replace(/<(style|defs)[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/\s+/g, ' ');
/** The pattern of a stored state as the page made it before it had the shared layout: the same steps, from the state to the text. */
const patternOf = (st: ShapeState) => { const o = revolveOptionsOf(st, shapeGauge(st, app).gauge.params, shapeTitle(st, st.points)); return chooseText(shapeCall(o), revolve(o).text, amigurumiTexts).text; };

const skirt: LoopMark = { at: { point: 2 }, loop: 'blo', use: 'ridge', for: 'skirt', part: { kind: 'skirt', lengthMm: 30, flareDeg: 30, down: true, edge: 'rsc' } };
/** What people may have stored: from before the loop options, with a gauge from before it was tracked, drawn by hand, with everything set. */
const STORED: Record<string, ShapeState> = {
  first: INITIAL,
  'before the loop options': JSON.parse(JSON.stringify({ ...fromPreset('cylinder'), stitch: 'sc', paramsId: '', stagger: true, repeat: false, crisp: true, snap: true })),
  'a gauge from before it was tracked': { ...INITIAL, ...fromPreset('egg'), gauge: { mode: 'sample', sts5: 11, rnds5: 12, flat: 0, tubeSts: 0, tubeCm: 0, band: false } },
  'drawn by hand': { ...INITIAL, custom: true, points: [{ r: 0, z: 0 }, { r: 28, z: 4, corner: true }, { r: 20, z: 40 }, { r: 31, z: 70 }, { r: 0, z: 90 }], ends: { end: 'pointed' }, snap: false },
  'everything set': { ...INITIAL, ...fromPreset('pear', 120), custom: true, stagger: false, repeat: true, decrease: 'invdec', loops: [skirt, { from: 4, loop: 'flo', use: 'fold' }], loopHeight: 1.1, cornerDeg: 60, paramsId: worsted.id },
  'in half double': { ...INITIAL, ...fromPreset('headbody'), stitch: 'hdc' },
};

describe('the amigurumi page', () => {
  it('stands in the order of the shared page: what to make, the piece, the shapes, whole animals, then the outline before the other settings', () => {
    const html = page(INITIAL), i = (x: string) => { const k = html.indexOf(x); expect(k, x).toBeGreaterThan(-1); return k; };
    const order = ['>Amigurumi', '>Crochet it<', '>Print<', '>Save<', '>A shape<', '>Gauge calculator<', 'aria-label="The piece"', 'as its stitch counts make it', 'aria-label="Show in 3D"', 'aria-label="Undo"', 'aria-label="Redo"', '>Sphere 6.2 cm<', 'Start from a design', 'Want a whole animal', 'href="/animals"', '>Change it<', '<h3>Outline</h3>', 'aria-label="The outline: drag', '<h3>Size, stitch and yarn</h3>', '<h3>Folds, skirts and texture</h3>', '<h3>Increases and decreases</h3>', '<h3>Your gauge</h3>'].map(i);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect([...html.matchAll(/role="tab"[^>]*>([^<]*)/g)].map((m) => m[1])).toEqual(['Change it', 'Pattern', 'Chart', '3D', 'Rounds', 'Yarn']);
    // the outline is open, the others show their answer
    expect([...html.matchAll(/<details class="ds-fold" open=""><summary><h3>([^<]*)/g)].map((m) => m[1])).toEqual(['Outline']);
    expect([...html.matchAll(/class="ds-fold__now">([^<]*)/g)].map((m) => m[1])).toEqual(['Sphere', `6.2 cm, sc, ${app.label}`, 'none', 'spread out', 'usual for this yarn, not measured']);
  });
  it('the gauge calculator has its address, the same title and the same choice, and no piece', () => {
    const html = at('/amigurumi?tab=gauge'); expect(html).toMatch(/<h1 class="ds-title">Amigurumi/); expect(html).toMatch(/href="\/amigurumi\?tab=gauge"[^>]*aria-current="page"|aria-current="page"[^>]*href="\/amigurumi\?tab=gauge"/); expect(html).toContain('href="/amigurumi"'); expect(html).not.toContain('ds-piece');
    for (const t of ['Your gauge', 'Rectangle or swatch', 'Flat circle', 'Tube', 'Top-down hat', 'Pattern gauge vs. my gauge', 'Use the usual gauge']) expect(text(html)).toContain(t);
    // the shape waits for what is stored, and does not show another one meanwhile
    expect(at('/amigurumi')).toContain('aria-label="Loading"');
  });
  it('everything that could be set can be set', () => {
    const html = page({ ...STORED['everything set'], gauge: { mode: 'checks', sts5: 0, rnds5: 0, flat: 6, tubeSts: 24, tubeCm: 15, band: true } });
    for (const t of ['Add point', 'Remove', 'Make corner', 'Rounded line between the points', 'Points snap to the grid', 'Where you start', 'Where you finish', 'Back to: Pear / body', 'Height', 'Stitch', 'Yarn and hook', 'To the outline', 'Rounds worked in one loop', 'Skirt length', 'Flare', 'Corded edge', 'Fold sharp corners automatically', 'By round number instead', 'Height of a one-loop round', 'Spread them out from round to round', 'The same part all round', 'Invisible decreases (invdec)', 'Typical', 'Stuffed sample', 'Two checks', 'Flat circle: + per round', 'Hook you used', 'Show both shapes, 10 % off']) expect(text(html), t).toContain(t);
    for (const st of Object.values(STORED)) for (const tab of ['change', 'pattern', 'rounds', 'yarn'] as const) {
      const h = page(st, tab), ids = [...h.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]), named = new Set([...h.matchAll(/for="([^"]+)"/g)].map((m) => m[1]));
      expect(new Set(ids).size).toBe(ids.length); expect(text(h)).not.toMatch(/undefined|NaN|\bnull\b/);
      for (const m of h.matchAll(/<(?:input|select)\b[^>]*>/g)) { const id = / id="([^"]+)"/.exec(m[0])?.[1], b = h.slice(0, m.index); expect(/aria-label="[^"]+"/.test(m[0]) || (!!id && named.has(id)) || b.lastIndexOf('<label') > b.lastIndexOf('</label>'), m[0]).toBe(true); }
      for (const m of h.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) expect(/aria-label="[^"]+"/.test(m[1]) || text(m[2]).trim().length > 0, m[0].slice(0, 160)).toBe(true);
    }
  });
  it('speaks to people who crochet: no words of ours in what is set and shown', () => {
    for (const st of Object.values(STORED)) for (const tab of ['change', 'rounds', 'yarn'] as const) expect(text(page(st, tab))).not.toMatch(/\bprofile|realis|nominal|stagger|re-entrant|oblate|fixture|compil/i);
    for (const p of PRESETS) { expect(SAY[p.id], p.id).toBeTruthy(); expect(FILTERS.filter((f) => f.has(p.id)), p.id).toHaveLength(2); }
  });
  it('the words follow the terms of the page', () => {
    const initial = useSettings.getInitialState(), before = initial.terms; initial.terms = 'UK'; const st = STORED['in half double'];
    let change = '', read = '', rounds = ''; try { change = page(st); read = page(st, 'pattern'); rounds = page(st, 'rounds'); } finally { initial.terms = before; }
    for (const h of [change, read, rounds]) { expect(text(h)).toMatch(/\bhtr\b/); expect(text(h)).not.toMatch(/\bhdc\b|\bsc\b/); }
  });
});

describe('a shape stored before opens with the same pattern', () => {
  it.each(Object.keys(STORED))('%s: every line, in its order, on the page and on paper', (name) => {
    const st = STORED[name], pattern = patternOf(st), r = readText(pattern);
    const lines = [...r.before, ...r.parts.flatMap((p) => [...p.lead, ...(p.name ? [p.name] : []), ...p.steps.map((s) => `${s.label ?? ''} ${s.text} ${s.count ?? ''}`)]), ...r.after.map((s) => s.text)].map((l) => l.replace(/\s+/g, ' ').trim());
    expect(lines.length).toBeGreaterThan(12);
    const params = shapeGauge(st, app).gauge.params, o = revolveOptionsOf(st, params, shapeTitle(st, st.points));
    const paper = renderToStaticMarkup(<PrintSheet result={revolve(o)} params={params} stitch={st.stitch} measured={false} title={o.title!} text={pattern} terms="US" />);
    // (on paper a round is "Rnd 1:", on the page "Rnd 1")
    const bare = (t: string) => t.replace(/(Rnds? [\d-]+):/g, '$1');
    for (const seen of [bare(text(page(st, 'pattern'))), bare(text(paper))]) { let from = 0; for (const l of lines) { const k = seen.indexOf(bare(l), from); expect(k, `${name}: ${l}`).toBeGreaterThan(-1); from = k; } }
    expect(text(page(st, 'pattern'))).toContain('Checked: every round counts out');
  });
  it('a premade shape is the published text; the page writes it in either terms', () => {
    for (const p of PRESETS) { const st = { ...INITIAL, ...fromPreset(p.id) }, file = amigurumiTexts[`amigurumi/${p.id}.cro`]; if (!file) continue; expect(patternOf(st), p.id).toBe(file); expect(designInTerms(file, 'UK')).toContain('terms: UK'); }
    expect(Object.keys(amigurumiTexts).length).toBeGreaterThan(5);
  });
  it('what may not come out as drawn is said under the piece, as before', () => {
    const html = page({ ...INITIAL, custom: true, points: [{ r: 0, z: 0 }, { r: 4, z: 4 }] }), said = html.slice(html.indexOf('ds-notes'), html.indexOf('ds-designs'));
    expect(text(said)).toMatch(/shorter than two rounds/); expect(text(html)).toMatch(/1 round · 1 to check/);
  });
  it('an outline that cannot be worked is said to be so: nothing to crochet, print or save', () => {
    const html = page({ ...INITIAL, custom: true, points: [{ r: 0, z: 0 }] }), bar = html.slice(html.indexOf('class="ds-bar"'), html.indexOf('aria-label="More"'));
    expect(text(html)).toContain('This outline cannot be turned into rounds. Try moving the points.'); expect(text(html)).toContain('cannot be worked'); expect(bar.match(/<button[^>]*disabled=""/g)).toHaveLength(3);
  });
});

describe('a finger on the outline', () => {
  const pts = [{ r: 0, z: 0 }, { r: 20, z: 5 }, { r: 23, z: 8 }];
  it('takes the nearest point within reach, not the one drawn last, and none that is too far', () => {
    expect(pointAt(pts, { r: 20.5, z: 5.5 }, 8)).toBe(1); expect(pointAt(pts, { r: 22.6, z: 7.6 }, 8)).toBe(2); expect(pointAt(pts, { r: 10, z: 30 }, 8)).toBeNull();
  });
  it('puts a point where it did before: on the grid with Snap, on the middle line when it is near', () => {
    expect(snapped({ r: 21.4, z: 6.1 }, true)).toEqual({ r: 22.5, z: 5 }); expect(snapped({ r: 1.2, z: 6 }, true).r).toBe(0); expect(snapped({ r: 21.44, z: 6.14 }, false)).toEqual({ r: 21.4, z: 6.1 }); expect(snapped({ r: -3, z: 0 }, false).r).toBe(0);
  });
});

describe('the piece', () => {
  it('shows as many stitches as the rounds have, on the side that is seen', () => {
    const r = revolve({ profile: presetProfile('cylinder'), params: worsted }), items = latheItems(r.realised, 'body', () => null, 1, true, r.rounds.map((x) => ({ count: x.count })));
    const drawn = items.filter((x) => x.kind === 'line').reduce((n, x) => n + x.d.split('M').length - 1, 0), sides = r.rounds.filter((x) => x.kind === 'even').reduce((n, x) => n + x.count, 0);
    // (of the straight sides nearly half is seen; the base is underneath)
    expect(drawn / sides).toBeGreaterThan(0.42); expect(drawn / sides).toBeLessThan(0.52);
  });
  it('a closed piece is drawn without its inside', () => {
    const r = revolve({ profile: presetProfile('sphere'), params: worsted }), faces = (hollow: boolean) => latheItems(r.realised, 'body', () => null, 1, hollow).filter((x) => x.kind === 'face').length;
    expect(faces(false)).toBeLessThan(0.65 * faces(true));
  });
});
