// The page of the doily designer as a reader gets it: everything it offers, the premade designs, what may be crocheted, and its words.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AllDesigns } from '@/app/DesignerShell';
import { frozenEntry, frozenManifest } from '@/app/frozen/frozen';
import doilyTexts from '@/app/frozen/texts/doily';
import { readText, shortWords } from '@/app/PatternToRead';
import { PRESETS } from '@/core/generate';
import { designInTerms } from '@/core/notation';
import { DoilyDesigner, waitWords } from './DoilyDesigner';
import { filtersOf, ownTitle, premade, textOf } from './DoilyDesigns';
import { ChartTab, graveOf, lying } from './DoilyResults';
import { makeDoily } from './make';
import { doilyCall, initialState, madeOwn, migrateState, type DesignerState } from './state';

type Tab = Parameters<typeof DoilyDesigner>[0]['tab'];
const render = (s: DesignerState, tab?: Tab) => renderToStaticMarkup(<MemoryRouter><DoilyDesigner state={s} setState={() => {}} kindSwitch={<b>KINDS</b>} tab={tab} /></MemoryRouter>);
const words = (html: string) => html.replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\s+/g, ' ');
const button = (html: string, name: string) => { const all = [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].filter((m) => words(m[2]).trim() === name || m[1].includes(`aria-label="${name}"`)); expect(all.length, name).toBeGreaterThan(0); return all[0][1]; };
const drawn = (seed: number, random: Partial<DesignerState['random']> = {}): DesignerState => ({ ...initialState, mode: 'random', random: { ...initialState.random, seed, roundsMin: 6, roundsMax: 9, ...random } });
const taken = (id: string): DesignerState => ({ ...initialState, ...premade(null).find((p) => p.id === id)!.take(initialState), mode: 'guided' });
const body = (t: string) => t.split('\n').filter((l) => l.startsWith('Rnd')).join('\n');

describe('the doily page', () => {
  it('has everything the settings had, as groups that show their answer, and one line for each round', () => {
    const html = render(initialState), t = words(html), at = (x: string) => { const i = html.indexOf(x); expect(i, x).toBeGreaterThan(-1); return i; };
    const order = ['Doilies', 'Crochet it<', 'KINDS', 'aria-label="The doily"', '>Surprise me<', 'aria-label="Undo"', 'Twelve-point shell doily</p>', 'Lies flat', 'Start from a design', '>Change it<', '>Pattern<', '>Chart<', '>Yarn<', '>Blocking<', 'Fewer repeats', 'Mirror symmetry', '<h3>Rounds', '<h3>Size and yarn', '<h3>Shape', '<h3>Stitches', '<h3>Name', '<h3>Surprise me'].map(at);
    expect(order).toEqual([...order].sort((a, b) => a - b));
    expect(t).toContain('Lies flat · 9 rounds · about 8.4 cm'); expect(t.match(/Lies flat/g)).toHaveLength(1);
    for (const x of ['Usual:', 'unusual:', 'Keeps the design’s character', 'double the repeats', 'Add a round', 'Work out the unlocked rounds again', 'Size wanted', 'Yarn and hook', 'Ruffled edge', 'Bowl', 'Texture', 'Stitch heights', 'Name of the doily', 'Variation chooses', 'Vintage growth', 'Fewest rounds', 'Most rounds', 'Let it choose the number of repeats too', 'Vintage style']) expect(t, x).toContain(x);
    // one line: the round and its width; the stitches come when it is opened
    expect(html.match(/class="dz-round"/g)).toHaveLength(9); expect(t).toContain('1 Centre 0.9 cm 2 Spokes'); expect(t).not.toContain('chosen to lie flat');
    expect(html).toContain('aria-label="Round 4: Chain-loop mesh, 4.0 cm across"');
  });
  it('a variation says its number and its code, and its rounds are there to be changed', () => {
    const t = words(render(drawn(5)));
    expect(t).toContain('Number of this variation'); expect(t).toMatch(/Design code, for this version of the app only: seed 5 \(v9\) · 12-fold/); expect(t).toContain('Change one, and this variation becomes your own doily.'); expect(t).toContain('Variation 5');
    expect(words(render(drawn(5, { anySymmetry: true })))).toContain('Chosen by the variation');
    const s = drawn(5), a = makeDoily(s), b = makeDoily(migrateState({ ...s, ...madeOwn(a.spec, a.spec.rounds) }));
    expect(body(b.result.text)).toBe(body(a.result.text)); expect(b.state.mode).toBe('guided');
  }, 120_000);
  it('with a size wanted, the size decides how many rounds a variation has', () => {
    const t = words(render({ ...initialState, targetCm: 20 })); expect(t).toContain('the size wanted (20 cm) decides how many'); expect(t).not.toContain('Fewest rounds');
    expect(words(render({ ...initialState, random: { ...initialState.random, like: 'vintage-beeton-doyley-gap-wheel-28', vintageVersion: 4 } }))).toContain('follows the vintage piece’s own rounds');
  });
  it('an oval has its own group in the place of the rounds; a page stored while the designs were open is the same doily', () => {
    const oval = taken('oval-beaded'), t = words(render(oval));
    for (const x of ['Oval', 'Straight side', 'Round 1', '+ beading', '+ picot edge', 'Back to a round design', 'Beaded oval doily']) expect(t, x).toContain(x);
    expect(t).not.toContain('Mirror symmetry');
    for (const s of [oval, taken('spiderweb')]) { const was = migrateState({ ...s, mode: 'presets' }); expect(makeDoily(was).result.text).toBe(makeDoily(s).result.text); expect(words(render(was, 'pattern'))).toBe(words(render(s, 'pattern'))); }
  });
  it('the pattern to read, the chart with its table, the yarn and the template to pin it on', () => {
    const pattern = words(render(taken('popcorn-mandala'), 'pattern'));
    for (const x of ['US terms', 'Copy', 'Checked: every round counts out', 'What it takes', 'estimated, not measured', 'Yarn needed', 'Short words', 'popcorn: 5 dc in the same place', 'Rnd 1']) expect(pattern, x).toContain(x);
    const chart = words(render(initialState, 'chart'));
    for (const x of ['Build it up', 'round 9 of 9', 'How each round lies', 'Off flat', 'Repeats and mirror lines', '12-fold, mirrored']) expect(chart, x).toContain(x);
    expect(words(render(initialState, 'yarn'))).toMatch(/≈ 9\.\d m/);
    const block = render(initialState, 'blocking'); expect(block).toContain('Download SVG'); expect(block).toContain('the bar must measure 5 cm'); expect(block).toContain('dz-template__svg');
  });
  it('a rebuilt vintage piece says so and has a tab that compares it; others do not', () => {
    const id = premade(null).find((p) => p.group === 'after')!.id, t = words(render(taken(id)));
    expect(t).toContain('Rebuilt from the app\'s own rounds, not the original'); expect(t).toContain('Compare it with the original'); expect(t).toContain('Blocking Original'); expect(words(render(initialState))).not.toContain('Blocking Original');
  });
  it('every control has a name, and no name of an element stands twice', () => {
    for (const html of [render(initialState), render(drawn(5)), render(taken('oval-beaded'))]) {
      const ids = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]), labelled = new Set([...html.matchAll(/for="([^"]+)"/g)].map((m) => m[1])); expect(new Set(ids).size).toBe(ids.length);
      for (const m of html.matchAll(/<(?:input|select)\b[^>]*>/g)) { const id = / id="([^"]+)"/.exec(m[0])?.[1], before = html.slice(0, m.index); expect(/aria-label="[^"]+"/.test(m[0]) || (id && labelled.has(id)) || before.lastIndexOf('<label') > before.lastIndexOf('</label>'), m[0]).toBeTruthy(); }
      for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) expect(/aria-label="[^"]+"/.test(m[1]) || words(m[2]).trim().length > 0, m[0].slice(0, 160)).toBe(true);
    }
  });
});

describe('only the doily that is shown is crocheted, printed or saved', () => {
  afterEach(() => vi.unstubAllGlobals());
  it('while a large one is made there is nothing to crochet yet; what is going on, and Stop, stand under the picture', () => {
    // (a browser: the work is in the worker, and has not come back)
    vi.stubGlobal('Worker', class { postMessage() {} terminate() {} });
    const html = render(drawn(5), 'pattern'); for (const b of ['Crochet it', 'Print', 'Save']) expect(button(html, b), b).toContain('disabled=""');
    expect(words(html)).toContain('Making your doily…'); expect(html).toContain('aria-label="Stop making the doily"'); expect(words(html)).not.toContain('Rnd 1'); expect(html).not.toContain('dl-stage__round');
    // small ones are made on the page at once
    const quick = render(initialState); for (const b of ['Crochet it', 'Print', 'Save']) expect(button(quick, b), b).not.toContain('disabled=""');
    expect(waitWords(0)).toBe('Making your doily…'); expect(waitWords(12)).toBe('Making it… 12 s. It can take a minute or more.');
  });
});

describe('the premade doilies', () => {
  const all = premade(null);
  it('all of them, in seven groups with what the group is; each has its text and opens from it', () => {
    const ids = frozenManifest.presets.filter((e) => e.designer === 'doily').map((e) => e.id); expect(all.map((p) => p.id).sort()).toEqual([...ids].sort());
    const [first, ...groups] = filtersOf(all); expect(first.label).toBe('All'); expect(groups).toHaveLength(7); for (const p of all) expect(groups.filter((g) => g.has(p.id)), p.id).toHaveLength(1);
    for (const g of groups) expect(g.say.length, g.label).toBeGreaterThan(20);
    for (const p of all) {
      const s = { ...initialState, ...p.take(initialState), mode: 'guided' as const };
      expect(frozenEntry(doilyCall(s))?.id, p.id).toBe(p.id); expect(textOf(p.id), p.id).toContain('Rnd'); expect(p.sub, p.id).toMatch(/^(\d+ repeats|oval), \d+ rounds$/); expect(p.blurb.length, p.id).toBeGreaterThan(20);
    }
    expect(all.find((p) => p.id === 'classic-12')!.sub).toBe('12 repeats, 9 rounds'); expect(PRESETS.every((p) => all.some((x) => x.id === p.id))).toBe(true);
    expect(words(renderToStaticMarkup(<AllDesigns designs={all.map((p) => ({ ...p, picture: null }))} filters={filtersOf(all)} onPick={() => {}} />))).toContain('Ovals 3');
  });
  it('a name that came with a design does not go on to the next one; the person\'s own does', () => {
    expect(ownTitle({ title: 'Shell fan doily' })).toBe(''); expect(ownTitle({ title: 'Beaded oval doily' })).toBe(''); expect(ownTitle({ title: 'For the hall table' })).toBe('For the hall table');
  });
  it('no line of any of them is lost when it is set to be read, and every short word is explained, in both terms', () => {
    const open = new Set<string>();
    for (const [f, us] of Object.entries(doilyTexts)) for (const t of [us, designInTerms(us, 'UK')]) {
      const lines = t.slice(t.indexOf('\n\n')).split('\n').filter((l) => l.trim()), r = readText(t);
      const back = [...r.before.map((n) => `# ${n}`), ...r.parts.flatMap((p) => [...p.lead.map((n) => `# ${n}`), ...p.steps.map((s) => (s.kind === 'round' ? `${s.label}${s.thread ? ` (${s.thread})` : ''}: ${s.text}${s.count ? ` ${s.count}` : ''}` : s.kind === 'note' ? `# ${s.text}` : s.text))]), ...r.after.map((s) => `# ${s.text}`)];
      expect(back, f).toEqual(lines);
      const known = new Set([...shortWords(t).flatMap(([w]) => w.split(/[\s,]+/)), 'pc', 'cl', 'rsc', 'rdc']);
      for (const s of r.parts.flatMap((p) => p.steps)) if (s.kind !== 'note') for (const w of s.text.match(/\b[a-z][a-z0-9]*\b/g) ?? []) if (!known.has(w) && !/^x\d+$/.test(w)) open.add(w);
    }
    // what is left are words of plain English (and "chs", "rnds": more than one of them)
    expect([...open].filter((w) => !'around from hook side not does count legs do working along the chain between below and in next same each of ring loop loops as counts first last fasten off to other behind at a over turn sps back begin chs rnds qtr form'.split(' ').includes(w))).toEqual([]);
  });
});

describe('how it lies', () => {
  const of = (id: string) => makeDoily(taken(id)).result;
  it('is said once, in the words of the least sure round; what was not meant is trouble, what was meant is not', () => {
    expect(lying(of('classic-12'))).toEqual({ words: 'Lies flat', bad: false, missed: false }); expect(lying(of('ruffle-rim')).words).toBe('Flat, with a ruffled edge'); expect(lying(of('bowl')).words).toBe('Stands up as a bowl');
    expect(lying(of('medallion-ring')).words).toBe('Lies flat after blocking'); expect(lying(of('wedge-star')).words).toBe('Lies flat, with loose loops');
    const r = of('after:vintage-beeton-doyley-rosette-8'); expect(lying(r)).toMatchObject({ words: 'ruffles', bad: true }); expect(graveOf(r)).toHaveLength(1); expect(graveOf(r)[0]).toContain('Rnd 3 will ruffle');
    // under the picture, without being asked for; the others on request
    const html = render(taken('after:vintage-beeton-doyley-rosette-8')); expect(words(html).indexOf('Rnd 3 will ruffle')).toBeLessThan(words(html).indexOf('3 more notes on how it lies'));
  });
  it('a ruffled edge that did not come about is said', () => {
    const r = makeDoily({ ...taken('shell-fan'), target: { shape: 'ruffle' } }).result; expect(lying(r).missed).toBe(true); expect(graveOf(r).join(' ')).toContain('was meant to ruffle but is flat');
  });
  it('the rounds of the chart are those of the design; an oval has its chain before them', () => {
    for (const p of PRESETS) { const m = makeDoily(taken(p.id)); expect(m.result.pattern!.graph.rounds.length, p.id).toBe(m.result.rounds.length); }
    const m = makeDoily(taken('oval-beaded')); expect(m.result.pattern!.graph.rounds.length).toBe(m.result.rounds.length + 1);
    expect(words(renderToStaticMarkup(<ChartTab result={m.result} params={m.params} pattern={m.result.pattern} shift={1} upto={2} onUpto={() => {}} onPick={() => {}} />))).toContain('round 3 of 6');
  }, 120_000);
});

describe('its words', () => {
  it('plain: repeats and variations, not folds and seeds; buttons that read as links can be hit with a finger', () => {
    const src = ['DoilyDesigner.tsx', 'DoilyControls.tsx', 'DoilyResults.tsx', 'DoilyDesigns.tsx', 'OvalCard.tsx'].map((f) => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8')).join('\n'), said = src.replace(/^\s*(\/\/|\/\*|\*).*$/gm, '');
    expect(said).not.toMatch(/-fold|fold symmetry|solver|zone grammar|sampler|sacred/i);
    for (const m of src.matchAll(/className="dz-link([^"]*)"/g)) expect(m[1]).toContain('tap-text');
  });
});
