// The page of the edging designer as a reader gets it: everything it offers, the premade designs, one line for every row, the few repeats of the picture, and what it says when something is wrong.
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import { AllDesigns } from '@/app/DesignerShell';
import { frozenEntry } from '@/app/frozen/frozen';
import edgingTexts from '@/app/frozen/texts/edging';
import { shortWords } from '@/app/PatternToRead';
import { layoutChart, DEFAULT_COLORS } from '@/core/chart';
import { BODY_ORDER, EDGE_ORDER, EDGING_PRESET_GALLERY, generateEdging, LAYERS, randomEdging, type EdgingSpec } from '@/core/edging';
import { designInTerms } from '@/core/notation';
import { EdgingDesigner, type EdgingTab } from './EdgingDesigner';
import { FILTERS, inShort } from './EdgingDesigns';
import { stripChart } from './EdgingPicture';
import { BeforeYouStart, PatternSheet, rowsText, words as ownWords } from './EdgingResults';
import { initialState, migrateState, paramsOf, surprise, type EdgingUiState } from './state';
import { isWhole, lying, rowsByLayer, swatchOf } from './swatch';

// (the generator catches what it can: one design that it cannot make at all)
vi.mock('@/core/edging', async (original) => { const m = await original<typeof import('@/core/edging')>(); return { ...m, generateEdging: ((spec, ...rest) => { if (spec.title === 'Impossible') throw new Error('no such edging'); return m.generateEdging(spec, ...rest); }) as typeof m.generateEdging }; });

const P = paramsOf(initialState.paramsId), make = (spec: EdgingSpec) => generateEdging(spec, P, { yarnPerRepeat: false });
const render = (s: EdgingUiState, tab?: EdgingTab) => renderToStaticMarkup(<MemoryRouter><EdgingDesigner state={s} setState={() => {}} tab={tab} /></MemoryRouter>);
const words = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const button = (html: string, name: string) => { const all = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].filter((m) => words(m[2]).trim() === name || m[1].includes(`aria-label="${name}"`)); expect(all.length, name).toBeGreaterThan(0); return all[0][1]; };
const taken = (id: string): EdgingUiState => { const p = EDGING_PRESET_GALLERY.find((x) => x.id === id)!; return { ...initialState, presetId: id, spec: p.spec }; };
const own = (spec: Partial<EdgingSpec>): EdgingUiState => ({ ...initialState, mode: 'build', presetId: undefined, spec: { v: 1, kind: 'edging', heading: 'sc', body: [], length: { mode: 'repeats', repeats: 6 }, gen: 3, ...spec } });

describe('the edging page', () => {
  it('has everything in the order of the shared page, the settings as groups that show their answer, and one line for each row', () => {
    const html = render(initialState), t = words(html), at = (x: string) => { const i = html.indexOf(x); expect(i, x).toBeGreaterThan(-1); return i; };
    const order = ['Edgings', 'Crochet it<', '>Print<', '>Save<', '>Edging<', '>Insertion<', 'aria-label="The edging"', '3 of 8 repeats', '>Surprise me<', 'aria-label="Undo"', 'Simple scallops</p>', 'Lies flat', 'Start from a design', '>Change it<', '>Pattern<', '>Chart<', '>3D view<', '>Length<', '>Rows<', '>Worked<', '>Yarn and hook<', '>Name<'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(t).toContain('Lies flat · 3 rows · 11.8 × 1.1 cm'); expect(t.match(/Lies flat/g)).toHaveLength(1);
    for (const x of ['Repeats', 'Length in cm', 'Frame with corners', 'Eased round a square', '8 × 6 sts · 11.8 cm', 'Add a row', 'Lengthwise', 'Crosswise', 'Name of the edging', 'Every row keeps the length of the strip']) expect(t, x).toContain(x);
    expect(html.match(/class="eg-row__line"/g)).toHaveLength(3); expect(t).toContain('Row 1 sc heading sewn on Row 2 dc row Row 3 7-dc scallops finish'); expect(t).not.toContain('A plain row');
    for (const b of ['Crochet it', 'Print', 'Save']) expect(button(html, b), b).not.toContain('disabled=""');
    expect(button(html, 'Edging')).toContain('aria-pressed="true"');
  });
  it('an insertion says which rows come again; a row that was added says why', () => {
    const t = words(render(taken('v-insertion'))); expect(t).toContain('Row 4 The same rows again, in reverse Row 5 dc row to end as it began'); expect(t).toContain('Work the rows again in reverse, so that both sides are alike'); expect(t).toContain('Name of the insertion');
    expect(words(render(own({ heading: 'mesh', body: [{ kind: 'popcorn' }], edge: { kind: 'crab' } })))).toContain('Row 2 sc row added: the next row needs stitches to stand on Row 3 Popcorn every 6');
    expect(words(render(taken('filet-diamond')))).toContain('Row 2 to 6 Filet diamond 5');
  });
  it('a crosswise edging has its band and shapes in the place of the rows', () => {
    const t = words(render(taken('crosswise-fan'))); for (const x of ['Band and shapes', 'Open mesh', 'Graduated point', 'Two-row fan', 'Fan (dc)', 'Loop (chains)', 'Picots in the fans', '4 of 10 shapes', '10 · 22 rows · 9.6 cm']) expect(t, x).toContain(x);
    expect(t).not.toContain('Add a row'); expect(t).not.toContain('Eased round a square');
    const i = words(render(taken('crosswise-insertion'))); expect(i).not.toContain('Picots in the fans'); expect(i).not.toContain('Frame with corners');
  });
  it('a variation says its number, and its rows are there to be changed', () => {
    const t = words(render(surprise(initialState, 7))); expect(t).toContain('Number of this variation'); expect(t).toContain('this version of the app. Save the pattern to keep it.'); expect(t).toContain('this variation becomes your own edging'); expect(t).toContain('variation 7');
    expect(words(render(initialState))).not.toContain('Number of this variation');
  });
  it('the pattern to read, with what it takes and every row in words; the chart with the check of every row; the 3D view only while it is open', () => {
    const pattern = words(render(initialState, 'pattern')); for (const x of ['US terms', 'Copy', 'Checked: every row counts out', 'What it takes', '6 stitches, 1.4 cm; 8 repeats', 'on a chain of 50', 'Yarn needed', 'for a repeat', 'Short words', 'The rows', 'Row 1 ch 50', 'Row by row', 'Length +33 %: the extra goes into the scallops']) expect(pattern, x).toContain(x);
    expect(pattern).not.toContain('The rounds'); expect(render(taken('crosswise-fan'), 'pattern')).toContain('<b>Rows 3-21 (odd)</b>');
    const chart = words(render(initialState, 'chart')); for (const x of ['A few repeats', 'The whole length', 'Chart of 3 repeats (19 sts); the pattern works 8.', 'Whether every row keeps the length', 'They all do', 'Within ±10 %', '+33 %', 'base']) expect(chart, x).toContain(x);
    const frame = words(render(taken('frame-scallop-2'), 'chart')); expect(frame).toContain('The whole frame'); expect(frame).toContain('Chart of a small frame (3 × 2 repeats a side'); expect(words(render(taken('frame-scallop-2'), 'pattern'))).toContain('sew them together edge to edge');
    expect(words(render(taken('crosswise-fan'), 'chart'))).toContain('Show all 22 rows');
    expect(words(render(initialState, 'sim'))).toContain('Loading the 3D view'); expect(words(render(initialState))).not.toContain('3D view…');
  });
  it('a page stored in any of the old ways of working is the same pattern', () => {
    for (const s of [initialState, taken('frame-crab-2'), surprise(initialState, 12)]) for (const mode of ['build', 'presets', 'random'] as const) expect(words(render(migrateState(JSON.parse(JSON.stringify({ ...s, mode }))), 'pattern')).split('Short words')[1]).toBe(words(render(s, 'pattern')).split('Short words')[1]);
    // a premade frame that a better one took the place of still opens, and is not one of the row
    const old = render(migrateState({ ...initialState, presetId: 'frame-scallop', spec: { ...EDGING_PRESET_GALLERY.find((p) => p.id === 'frame-scallop-2')!.spec, gen: undefined } })); expect(words(old)).toContain('Mitred scallop frame'); expect(old).not.toMatch(/class="ds-card"[^>]*aria-pressed="true"/);
  });
  it('every control has a name, and no name of an element stands twice', () => {
    for (const html of [render(initialState), render(surprise(initialState, 5)), render(taken('crosswise-picot-mesh')), render(taken('popcorn-band'))]) {
      const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]), labelled = new Set([...html.matchAll(/for="([^"]+)"/g)].map((m) => m[1])); expect(new Set(ids).size).toBe(ids.length);
      for (const m of html.matchAll(/<(?:input|select)\b[^>]*>/g)) { const id = / id="([^"]+)"/.exec(m[0])?.[1], before = html.slice(0, m.index); expect(/aria-label="[^"]+"/.test(m[0]) || (id && labelled.has(id)) || before.lastIndexOf('<label') > before.lastIndexOf('</label'), m[0]).toBe(true); }
      for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) expect(/aria-label="[^"]+"/.test(m[1]) || words(m[2]).trim().length > 0, m[0].slice(0, 160)).toBe(true);
    }
  });
});

describe('what is wrong is said', () => {
  const short = own({ crosswise: { band: 'solid', size: 5, fan: 5, loop: 5 } }), deep = own({ edge: { kind: 'scallops' } });
  it('a row that does not keep the length: beside the size, in two notes and the rest on request, marked in the check, and before the first row', () => {
    const t = words(render(short)); expect(t).not.toContain('Lies flat'); expect(t).toContain('pulls in'); expect(t).toContain('Row 3 (5-dc fan) is too short: it will pull in (-16 %).'); expect(t).toContain('4 more notes on this pattern'); expect(t).toContain('See every row and its length');
    const first = words(renderToStaticMarkup(<BeforeYouStart result={make(short.spec)} params={P} copy={(x) => x} />)); expect(first).toContain('It does not lie flat: it pulls in.'); expect(first).toContain('Row 13 (5-dc fan)');
    expect(lying(make({ ...short.spec, crosswise: { ...short.spec.crosswise!, fan: 11 } }))).toEqual({ words: 'waves', bad: true });
  });
  it('an edge too deep for its rows is not called flat', () => { const t = words(render(deep)); expect(t).toContain('flops over'); expect(t).not.toContain('Lies flat'); expect(t).toContain('Add a body row or use a smaller edge.'); });
  it('a band that cannot turn its corners says it once under the picture', () => { const t = words(render({ ...short, spec: { ...short.spec, crosswise: { ...short.spec.crosswise!, fan: 7 }, length: { mode: 'frame', widthCm: 12, heightCm: 9 } } })); expect(t.match(/A band of 5 stitches cannot turn a right angle/g)).toHaveLength(1); });
  it('what the check of the notation remarks does not stand in the way of crocheting it', () => {
    const html = render(taken('crosswise-frame-2')); expect(words(html)).toContain('8 notes on this pattern'); expect(button(html, 'Crochet it')).not.toContain('disabled=""'); expect(words(render(taken('crosswise-frame-2'), 'pattern'))).toContain('Checked, with 8 notes');
  });
  it('a design that cannot be written, or not be made at all: nothing is crocheted, printed or saved from it by mistake, and there are ways out', () => {
    const none = render(own({ edge: { kind: 'scallops' }, length: { mode: 'cm', cm: NaN } })); expect(words(none)).toContain('This combination could not be written'); expect(words(none)).toContain('cannot be written'); for (const b of ['Crochet it', 'Print', 'Save']) expect(button(none, b), b).toContain('disabled=""');
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {});
    const bad = render({ ...surprise(initialState, 3), spec: { ...short.spec, title: 'Impossible' } }); quiet.mockRestore();
    for (const x of ['This design could not be made', 'no such edging', 'Simple scallops', 'Another variation', 'Start over', 'cannot be made', 'The edging before']) expect(words(bad), x).toContain(x);
    for (const b of ['Crochet it', 'Print', 'Save']) expect(button(bad, b), b).toContain('disabled=""');
  });
});

describe('the premade edgings', () => {
  it('each is one of the groups, opens from its published text, and says what it is', () => {
    for (const p of EDGING_PRESET_GALLERY) {
      expect(frozenEntry({ generator: 'edging', input: { spec: p.spec, params: P } })?.id, p.id).toBe(p.id); expect(FILTERS.slice(1, 4).filter((f) => f.has(p.id)), p.id).toHaveLength(1);
      expect(inShort(p)).toMatch(/^(Edging|Insertion)(, frame)?, (\d layers|crosswise)$/); expect(words(render(taken(p.id)))).toContain(p.blurb);
    }
    const all = words(renderToStaticMarkup(<AllDesigns designs={EDGING_PRESET_GALLERY.map((p) => ({ id: p.id, label: p.label, picture: null }))} filters={FILTERS} onPick={() => {}} />)); expect(all).toContain(`All ${EDGING_PRESET_GALLERY.length}`); expect(all).toContain('Frames 5'); expect(all).toContain('Crosswise 4');
  }, 60_000);
  it('no line of any of them is lost when it is set to be read or printed, and every short word is explained, in both terms', () => {
    const open = new Set<string>(), sheets = Object.values(edgingTexts); expect(sheets.length).toBeGreaterThan(30);
    for (const us of [...sheets, ...Array.from({ length: 60 }, (_, i) => make(randomEdging(i + 1)).text)]) for (const terms of ['US', 'UK'] as const) {
      const t = designInTerms(us, terms), lines = t.slice(t.indexOf('\n\n')).split('\n').filter((l) => l.trim()), r = rowsText(t);
      const step = (s: { kind: string; label?: string; thread?: string; text: string; count?: string }) => (s.kind === 'round' ? `${s.label}: ${s.text}${s.count ? ` ${s.count}` : ''}` : s.kind === 'note' ? `# ${s.text}` : s.text);
      expect([...r.before.map((n) => `# ${n}`), ...r.parts.flatMap((p) => [...p.lead.map((n) => `# ${n}`), ...p.steps.map(step)]), ...r.after.map(step)]).toEqual(lines);
      const known = new Set([...shortWords(t), ...ownWords(terms)].flatMap(([w]) => w.split(/[\s,]+/)));
      for (const s of r.parts.flatMap((p) => p.steps)) if (s.kind === 'round') for (const w of s.text.match(/\b[a-z][a-z0-9]*\b/g) ?? []) if (!known.has(w) && !/^x\d+$/.test(w)) open.add(w);
    }
    const plain = 'in next same each of ring loop loops as counts first last turn fasten off work to form from hook on across all around at along the into back leave rem unworked center corner row end ends sp sps chs around rolls skipped count third with top turning side other over its and stem wraps wrap pull mm long drawn out behind 2nd do not'.split(' ');
    expect([...open].filter((w) => !plain.includes(w)).sort()).toEqual([]);
    const s = taken('scallop'), sheet = words(renderToStaticMarkup(<PatternSheet picture="" part="3 of 8 repeats" result={make(s.spec)} params={P} text={make(s.spec).text} terms="US" yarn={{ units: 'metric', value: '≈ 5 m', hint: '', perRound: [] }} copy={(x) => x} />)); for (const x of ['Simple scallops', 'Row 3: ch 1', 'Written in US terms', 'It lies flat']) expect(sheet, x).toContain(x);
  }, 60_000);
});

describe('the rows of the settings and the repeats of the picture', () => {
  const specs = [...EDGING_PRESET_GALLERY.map((p) => p.spec), ...Array.from({ length: 80 }, (_, i) => randomEdging(i + 1)), { ...taken('popcorn-band').spec, mirror: false as const, heading: 'mesh' as const }];
  it('every row of the pattern belongs to one line, in the order in which it is worked', () => {
    for (const spec of specs) {
      const r = make(spec), at = rowsByLayer(r); if (spec.crosswise) { expect(at.heading).toBeUndefined(); continue; }
      const again = at.body.flatMap((l) => l.again), all = [at.heading!, ...at.body.flatMap((l) => [...l.added, ...l.rows]), ...again, ...at.last.added, ...at.last.rows].map((x) => x.number);
      expect([...all].sort((a, b) => a - b), JSON.stringify(spec)).toEqual(r.rows.map((x) => x.number)); expect(new Set(all).size).toBe(all.length);
      at.body.forEach((l, i) => { expect(l.rows.length).toBeGreaterThan(0); for (const x of l.rows) expect(x.layer).toBe(spec.body[i].kind); }); if (spec.edge) for (const x of at.last.rows) expect(x.layer).toBe(spec.edge.kind);
    }
  });
  it('the picture has few enough repeats to be made out, more than one where there is room, and lies along the cloth', () => {
    for (const spec of specs) {
      const r = make(spec), s = swatchOf(spec, r.stats, P); expect(s.pattern).toBeDefined(); expect(s.stats.repeats).toBeLessThanOrEqual(Math.max(r.stats.repeats, 10));
      const [, , w, h] = /viewBox="([^"]+)"/.exec(stripChart(layoutChart(s.pattern!.graph, P), DEFAULT_COLORS, 1 / 420, { across: !!spec.crosswise }))![1].split(' ').map(Number);
      expect(w / h, JSON.stringify(spec)).toBeGreaterThan(1); expect(w / h, JSON.stringify(spec)).toBeLessThan(5); if (h < 25) expect(w, JSON.stringify(spec)).toBeLessThan(40);
    }
    const two = { ...initialState.spec, length: { mode: 'repeats' as const, repeats: 2 } }, r = make(two); expect(isWhole(swatchOf(two, r.stats, P), r)).toBe(true); expect(words(render({ ...initialState, spec: two }))).not.toMatch(/\d of \d repeats/); expect(words(render({ ...initialState, spec: two }, 'chart'))).not.toContain('A few repeats');
  });
  it('the row that is being looked at is tinted where it stands', () => {
    const r = make(initialState.spec), L = layoutChart(r.pattern!.graph, P), of = (rows: number[]) => [...stripChart(L, DEFAULT_COLORS, 0, { rows }).matchAll(/<rect [^>]*y="([-\d.]+)"[^>]*height="([\d.]+)"[^>]*fill-opacity/g)].map((m) => [Number(m[1]), Number(m[1]) + Number(m[2])]);
    expect(of([])).toHaveLength(0); const [a] = of([2]), [b] = of([3]); expect(b[1]).toBeLessThan(a[1]); expect(b[0]).toBeLessThan(a[0]); expect(of([2, 3])).toHaveLength(2);
  });
  it('every kind of row can be opened from the lists', () => { expect(BODY_ORDER.every((k) => LAYERS[k].stage === 'body')).toBe(true); expect(EDGE_ORDER.every((k) => LAYERS[k].stage === 'edge')).toBe(true); });
});
