// The mandala page as a reader gets it: its order, its names, its colours, what it says of how it lies, and what may be crocheted.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AllDesigns } from '@/app/DesignerShell';
import { yarnColorsOf } from '@/core/chart';
import { recolourPlan } from '@/core/generate/mandala';
import { useSettings } from '@/store';
import { makeMandala, ringThumb, ringsOf } from '../make';
import { MANDALA_DESIGNS, designById, markOf, nameForDraw, nameForOwn } from './designs';
import { byRound, colouredNow, roundsIn, runsOf } from './live';
import MandalaDesigner from './MandalaDesigner';
import { pictured, pictureOf } from './pictures';
import { ChartPaper, PrintSheet, type MandalaTab } from './Results';
import { FILTERS } from './Start';
import { initialMandala, mandalaParams, mandalaPresetPick, migrateMandala, type MandalaState } from './state';
import { careWords, inShort, liesHow, notesOf } from './words';

const S0 = initialMandala, of = (id: string): MandalaState => ({ ...S0, ...mandalaPresetPick(designById(id)!.preset) }), draw = (seed: number, p: Partial<MandalaState> = {}): MandalaState => ({ ...S0, mode: 'random', seed, title: '', ...p });
const page = (s: MandalaState, tab?: MandalaTab) => renderToStaticMarkup(<MemoryRouter><MandalaDesigner state={s} setState={() => {}} kindSwitch={<nav>KINDS</nav>} tab={tab} /></MemoryRouter>);
const text = (html: string) => html.replace(/<(style|defs)[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const button = (html: string, name: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].filter((m) => text(m[2]).trim() === name || m[1].includes(`aria-label="${name}"`));
const pattern = (html: string) => html.slice(html.indexOf('class="ptr"'));

describe('the mandala page', () => {
  it('stands in the order of the shared page: kinds, the piece, the designs, the settings with the colours first', () => {
    const html = page(S0), at = (x: string) => { const i = html.indexOf(x); expect(i, x).toBeGreaterThan(-1); return i; };
    const order = ['>Mandalas<', 'KINDS', 'aria-label="The mandala"', 'its rounds in their colours', '>Rings<', '>Surprise me<', 'class="ds-line__name"', 'Start from a design', '>Change it<', '<h3>Colours</h3>', '<h3>Repeats around</h3>', '<h3>Rounds</h3>', '<h3>Size</h3>', '<h3>Flat or bowl</h3>', '<h3>Yarn and hook</h3>', '<h3>Name</h3>', '<h3>Surprise me</h3>', 'class="ptr"'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    // how it lies is said once, with size and rounds
    const line = html.slice(html.indexOf('class="ds-line"'), html.indexOf('class="ds-under"')); expect(text(line)).toMatch(/Lies flat, 21\.6 cm ?, 13 rounds/);
    expect(text(html)).not.toMatch(/undefined|NaN|\bnull\b|\bseed\b|-fold symmetry/);
  });
  it('every control has a name, and no id stands twice', () => {
    for (const s of [S0, draw(3)]) {
      const html = page(s), ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]), labelled = new Set([...html.matchAll(/for="([^"]+)"/g)].map((m) => m[1]));
      expect(new Set(ids).size).toBe(ids.length);
      for (const m of html.matchAll(/<(?:input|select)\b[^>]*>/g)) {
        const tag = m[0], id = / id="([^"]+)"/.exec(tag)?.[1], before = html.slice(0, m.index);
        expect(/aria-label="[^"]+"/.test(tag) || (!!id && labelled.has(id)) || before.lastIndexOf('<label') > before.lastIndexOf('</label>'), tag).toBe(true);
      }
      for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) expect(/aria-label="[^"]+"/.test(m[1]) || text(m[2]).trim().length > 0, m[0].slice(0, 160)).toBe(true);
    }
  });
  it('a stored page opens with the same pattern, whichever way of working it was left in', () => {
    const own = of('petal-wheel'), text0 = pattern(page({ ...own, mode: 'guided' })); expect(text0).toContain('Rnd 11');
    // (the list of designs was a page of its own once)
    expect(pattern(page(migrateMandala({ ...own, mode: 'presets' })))).toBe(text0);
    const lucky = page(migrateMandala(JSON.parse(JSON.stringify(draw(12))))); expect(text(lucky)).toContain('variation 12'); expect(text(lucky)).toContain('Edit round by round'); expect(text(lucky)).toContain('Back to my own rounds');
    for (const l of makeMandala(draw(12)).result.text.split('\n').filter((x) => /^Rnd/.test(x))) expect(text(pattern(lucky))).toContain(l.replace(/^Rnd \d+( \([A-Z]\))?: /, '').replace(/ \([^()]*\)$/, '').replace(/\s+/g, ' '));
  });
  it('what is crocheted, printed and saved is the design of the settings: with one that cannot be made there is nothing to press', () => {
    for (const b of ['Crochet it', 'Print', 'Save', 'Copy']) { expect(button(page(S0), b), b).toHaveLength(1); expect(button(page(S0), b)[0][1], b).not.toContain('disabled=""'); }
    const src = readFileSync(fileURLToPath(new URL('MandalaDesigner.tsx', import.meta.url)), 'utf8');
    expect(src).toMatch(/shows = !made\.standIn && !made\.stopped && !made\.error;/); expect(src).toMatch(/ready = shows && late === state && !made\.pending && !!pattern && !problems/);
  });
  it('the words follow the terms of the page', () => {
    const initial = useSettings.getInitialState(), before = initial.terms; initial.terms = 'UK';
    let html = ''; try { html = page(S0); } finally { initial.terms = before; }
    expect(text(pattern(html))).toMatch(/\bhtr\b/); expect(text(pattern(html))).not.toMatch(/\bhdc\b/); expect(html).not.toContain('data-terms-note');
  });
  it('the other tabs: the chart built up, the yarn of each colour with its rounds, how every round lies', () => {
    const chart = page(S0, 'chart'); expect(text(chart)).toContain('round 13 of 13'); expect(text(chart)).toContain('Rounds 1-2 Sand (A), 3-4 Terracotta (B)');
    const yarn = page(S0, 'yarn'); expect(text(yarn)).toMatch(/A · Sand rounds 1-2, 13 [\d.]+ m/);
    const flat = page(of('eight-sixteen'), 'flat'); expect(text(flat)).toContain('Rnd 15 lies flat after blocking'); expect(text(flat)).toContain('Off flat');
  });
});

describe('the premade mandalas', () => {
  it('all of them are in the row, the one shown is marked, and every filter shows its own', () => {
    const html = page(S0); expect([...html.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1])).toEqual(MANDALA_DESIGNS.map((d) => d.preset.id));
    expect([...html.matchAll(/data-id="([^"]+)" aria-pressed="true"/g)].map((m) => m[1])).toEqual(['ripple-rings']); expect([...page(draw(3)).matchAll(/data-id="[^"]+" aria-pressed="true"/g)]).toHaveLength(0);
    expect(button(html, `All ${MANDALA_DESIGNS.length}`)).toHaveLength(1); expect(new Set(MANDALA_DESIGNS.map((d) => d.label)).size).toBe(MANDALA_DESIGNS.length);
    const all = text(renderToStaticMarkup(<AllDesigns designs={MANDALA_DESIGNS.map((d) => ({ id: d.preset.id, label: d.label, sub: d.facts, picture: null }))} filters={FILTERS} onPick={() => {}} />)); expect(all).toMatch(/All 22 Dense 10 After old ornament 7 Symmetry checked 5/); expect(all).toContain('12 repeats, 11 rounds, about 28 cm, worsted');
  });
  it('the pictures on the cards show the designs as they are now (after a change: npx tsx scripts/mandala-cards.ts)', () => {
    const shown = JSON.parse(readFileSync(fileURLToPath(new URL('pictures/shown.json', import.meta.url)), 'utf8')) as Record<string, string>; expect(pictured().sort()).toEqual(MANDALA_DESIGNS.map((d) => d.preset.id).sort());
    for (const { preset: p } of MANDALA_DESIGNS) expect(shown[p.id], p.id).toBe(markOf(ringThumb(p.id, p.spec, mandalaParams(p)).rings));
    expect(pictureOf('no-such-design')).toBeUndefined();
  });
  it('a draw does not take over the name of a premade design, and its rounds get it back; a name of one\'s own stays', () => {
    expect(nameForDraw('Petal wheel mandala')).toBe(''); expect(nameForDraw('For the hall')).toBe('For the hall'); expect(nameForOwn('', 'petal-wheel')).toBe('Petal wheel mandala'); expect(nameForOwn('For the hall', 'petal-wheel')).toBe('For the hall'); expect(nameForOwn('', undefined)).toBe('');
  });
});

describe('the colours', () => {
  const recoloured = (s: MandalaState, seed: number): MandalaState => { const { plan, rotate } = recolourPlan(seed, s.palette.length); return { ...s, colorPlan: plan, palette: s.palette.map((c, i, all) => ({ ...all[(i + rotate) % all.length], key: c.key })), rounds: s.rounds.map(({ color: _c, ...r }) => r) }; };
  it('a colour shows on the rounds that are there exactly as the pattern will have it, before that is written', () => {
    for (const s of [S0, of('double-lotus'), of('popcorn-garden'), draw(1), draw(4)]) {
      const made = makeMandala(s); expect(colouredNow(s, made).keys).toEqual(made.result.colors);
      const nexts: MandalaState[] = [recoloured(s, 3), recoloured(s, 8), { ...s, palette: s.palette.slice(0, 2) }, { ...s, palette: s.palette.map((c, i) => (i ? c : { ...c, hex: '#123456' })) }, ...(s.mode === 'random' ? [] : [{ ...s, rounds: s.rounds.map((r, i) => (i === 2 ? { ...r, color: 'B' } : r)) }])];
      for (const n of nexts) {
        const now = colouredNow(n, made), then = makeMandala(n); expect(now.keys).toEqual(then.result.colors);
        expect(ringsOf(made.result.rounds, now.hexes)).toEqual(ringsOf(then.result.rounds, then.result.colors.map((k) => n.palette.find((c) => c.key === k)!.hex)));
      }
      // while other stitches are asked for, what is shown keeps the colours it was made with
      expect(colouredNow({ ...s, symmetry: s.symmetry + 1, palette: s.palette.map((c) => ({ ...c, hex: '#000000' })) }, made).hexes).not.toContain('#000000');
    }
  });
  it('the chart gives every stitch the colour of its round, as the pattern records it', () => {
    for (const s of [S0, of('starburst'), draw(2)]) {
      const { result } = makeMandala(s), g = result.pattern!.graph, yarn = yarnColorsOf(result.pattern!)!;
      for (const n of g.nodes) expect(result.colors[n.round], `${n.id} in ${n.round}`).toBe(yarn.colorOf(n.id));
    }
  });
  it('rounds of one colour are told together', () => {
    const keys = ['A', 'A', 'B', 'C', 'A']; expect(runsOf(keys).map((r) => [r.key, r.from, r.to])).toEqual([['A', 1, 2], ['B', 3, 3], ['C', 4, 4], ['A', 5, 5]]);
    expect(roundsIn(keys, 'A')).toBe('1-2, 5'); expect(byRound(keys, [{ key: 'A', name: 'Sand', hex: '#fff' }, { key: 'B', name: 'Rust', hex: '#a00' }, { key: 'C', name: 'Teal', hex: '#0aa' }])).toBe('Rounds 1-2 Sand (A), 3 Rust (B), 4 Teal (C), 5 Sand (A)');
  });
  it('on paper they can be told apart without colour: a letter on every ring where it changes, in the list and at the rounds', () => {
    const made = makeMandala(S0), { result } = made, colours = colouredNow(S0, made), params = mandalaParams(S0), yarn = { units: 'metric' as const, value: '≈ 48 m · 27 g', hint: 'estimated', perRound: [] };
    const html = renderToStaticMarkup(<PrintSheet result={result} text={result.text} terms="US" params={params} yarn={yarn} colours={colours} rings={ringsOf(result.rounds, colours.hexes)} bowl={false} />);
    expect([...html.matchAll(/<text[^>]*>([A-Z])<\/text>/g)].map((m) => m[1]).join('')).toBe('ABCDEFA'); expect(text(html)).toMatch(/A Sand 1-2, 13 [\d.]+ m/); expect(text(html)).toMatch(/Rnd 3 \(B\): ch 1/); for (const l of result.text.split('\n').filter((x) => /^Rnd/.test(x))) expect(text(html)).toContain(l.split(': ')[1].slice(0, 40).trim());
    const chart = text(renderToStaticMarkup(<ChartPaper result={result} pattern={result.pattern!} params={params} terms="US" colours={colours} title="T" />)); expect(chart).toContain('3-4 Terracotta (B)');
  });
});

describe('how it lies', () => {
  it('flat, flat after blocking, or not as it should: in a few words, and the rounds that need care named', () => {
    const line = (s: MandalaState) => { const { result } = makeMandala(s); return inShort(result, s.target.shape === 'bowl').join(''); };
    expect(line(S0)).toBe('Lies flat, 21.6 cm, 13 rounds'); expect(line(of('eight-sixteen'))).toMatch(/^Flat after blocking, /); expect(careWords(makeMandala(of('eight-sixteen')).result)).toMatch(/^\d rounds? lies? flat after blocking, \d with loose loops$/);
    const wrong = { ...S0, rounds: S0.rounds.map((r, i) => (i === 5 ? { motif: 'solid' as const, params: { st: 'tr', inc: 0 } } : r)) }, bad = makeMandala(wrong).result;
expect(liesHow(bad, false).bad).toBe('does not lie flat'); expect(notesOf(bad, 'guided').trouble.length).toBeGreaterThan(0); expect(page(wrong)).toContain('class="dz-warn" role="status"'); expect(text(page(wrong))).toMatch(/13 rounds · does not lie flat/);
    for (const id of ['eight-sixteen', 'three-six-twelve']) { const n = notesOf(makeMandala(of(id)).result, 'guided'); expect(n.trouble).toEqual([]); expect(n.know.length).toBeGreaterThan(0); }
  });
});
