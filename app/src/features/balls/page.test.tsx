// The lace ball page rendered as a reader gets it, in every state it can be in.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AllDesigns } from '@/app/DesignerShell';
import { BALL_STYLES, BALLOON_WARNING, ballStyle, inTerms, planBall, sketchBall, withChoice, type BallDesign, type BallPlan } from '@/core/ball';
import { compilePattern } from '@/core/notation';
import { BallPage, callOf, whatChanges, type BallPageProps } from './BallDesigner';
import { pictured, pictureOf } from './pictures';
import { ChartPaper, PrintSheet } from './Results';
import { FILTERS, looking } from './Start';
import { difference, laidOf, markOf } from './Stage';
import { change, designOf, initialBallsState, surprised, withStyle, type BallsState } from './state';
import { dressed } from './useBall';

const plans = new Map<string, BallPlan>(), plan = (id: string) => plans.get(id) ?? (plans.set(id, planBall(ballStyle(id)!.design)), plans.get(id)!);
const S0 = initialBallsState(), first = BALL_STYLES[0].id;
const page = (state: BallsState, ball: Partial<BallPageProps['ball']> = {}, more: Partial<BallPageProps> = {}) =>
  renderToStaticMarkup(<MemoryRouter><BallPage state={state} commit={() => {}} ball={{ plan: null, stage: 'tried', busy: false, near: undefined, ...ball }} barred={() => false} idle={false} lucky={{ onNext: () => {}, busy: false }} {...more} /></MemoryRouter>);
const text = (html: string) => html.replace(/<(style|defs)[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');
const button = (html: string, name: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].filter((m) => text(m[2]).trim() === name || m[1].includes(`aria-label="${name}"`));

describe('the lace ball page', () => {
  it('every design: size in both units, the balloon with its range, thread, the estimate, the pattern', () => {
    for (const s of BALL_STYLES) {
      const p = plan(s.id), t = text(page(withStyle(S0, s), { plan: p }));
      expect(t, s.id).toMatch(/\d+(\.\d)? cm \(\d(\.\d)? in\) across/); expect(t, s.id).toMatch(/The lace is taut from \d+(\.\d)? cm; do not go beyond \d+(\.\d)? cm\./);
      expect(t, s.id).toContain(`${p.stitches} stitches`); expect(t, s.id).toMatch(/About \d+ m \(\d+ yd\) of thread/); expect(t, s.id).toContain('Estimated.'); expect(t, s.id).toContain('how far your thread stretches is not measured');
      expect(t, s.id).toContain('Checked: every round counts out'); expect(t, s.id).toContain(p.design.second && p.text.includes('Rnd 1 (A)') ? `Rnd 1 (A) ${p.design.color.name} mr` : 'Rnd 1 mr'); expect(t, s.id).toContain('When the crochet is done'); expect(t, s.id).toContain('Wet the lace with fabric stiffener');
      expect(t, s.id).toContain(BALLOON_WARNING); expect(t, s.id).not.toMatch(/undefined|NaN|\bnull\b/);
    }
  });
  it('what has to be known before the first round is in sight, not folded away with the header', () => {
    const open = (id: string, terms: 'US' | 'UK' = 'US') => { const html = page({ ...withStyle(S0, ballStyle(id)!), terms }, { plan: plan(id) }); return text(html.replace(/<details[\s\S]*?<\/details>/g, '')); };
    for (const [id, words] of [['candy-cane', 'Two colours in every round: both threads are in work all the time'], ['red-roofs', 'Two colours: (A) or (B) after the number of a round is the thread it is worked with'], ['winding-ribbon', 'Work round and round without joining'], ['mistletoe', 'Right side facing you all the time; do not turn.']] as const) for (const terms of ['US', 'UK'] as const) {
      const t = open(id, terms); expect(t, id).toContain(`Before you start`); expect(t.indexOf(words), id).toBeGreaterThan(t.indexOf('Before you start')); expect(t.indexOf(words), id).toBeLessThan(t.search(/Rnd 1 (\(A\) \w+ )?mr/));
    }
  });
  it('the balloon warning stands in a box of its own above the pattern, whatever the ball, its state and the terms', () => {
    const start = (html: string) => html.indexOf('<b>Rnd 1</b>'), box = (html: string) => { const at = html.indexOf('class="lb-warning"'), end = html.indexOf('</p>', at); return { at, words: at < 0 ? '' : text(html.slice(at, end)) }; };
    for (const html of [page(S0, { plan: plan(first) }), page({ ...S0, terms: 'UK' }, { plan: plan(first) }), page(S0, { plan: sketchBall(S0.design), stage: 'sketch', busy: true }), page(S0, { plan: plan(first), stage: 'last', error: 'No.' })]) {
      const b = box(html); expect(b.words).toContain(BALLOON_WARNING); expect(b.at).toBeLessThan(start(html));
      // and in one line right below the picture, before anything else, with the whole of it on request
      const line = html.indexOf('class="ds-safety"'); expect(line).toBeGreaterThan(html.indexOf('class="ds-line"')); expect(line).toBeLessThan(html.indexOf('class="ds-designs"')); expect(text(html.slice(line, line + 700))).toMatch(/Balloons: not for children under 8\. More/);
    }
  });
  it('"Surprise me", Undo and Redo stand on the picture, once; what it keeps is among the settings, each with a way to let it go', () => {
    const none = page(S0, { plan: plan(first) }), on = none.slice(none.indexOf('class="ds-pic"'), none.indexOf('class="ds-line"')); for (const b of ['Surprise me', 'Undo', 'Redo']) { expect(button(none, b), b).toHaveLength(1); expect(button(on, b), b).toHaveLength(1); }
    expect(button(none, 'Undo')[0][1]).toContain('disabled=""'); expect(button(page(S0, { plan: plan(first) }, { undo: () => {} }), 'Undo')[0][1]).not.toContain('disabled=""'); expect(text(none)).toContain('Undo goes back to the one before');
    const s = change(change(S0, { diameterCm: 8 }), { construction: 'halves' }), html = page(s, { plan: plan(first) });
    expect(text(html)).toContain('Surprise me keeps 8 cm, Two halves'); expect(text(html)).toContain('everything but what you have chosen yourself'); expect(html).toContain('8\u00a0cm: kept. Let Surprise me change it'); expect(html).toContain('Two halves: kept.');
    expect(text(page(surprised(S0, 12, S0.design), { plan: plan(first) }))).toContain('Variation 12'); expect(text(none)).not.toContain('Variation');
    // while one is looked for: how far it is, and a way to stop, under the picture
    const wait = page(S0, { plan: plan(first) }, { lucky: { onNext: () => {}, busy: true, tried: 7, onStop: () => {} } }), line = wait.slice(wait.indexOf('class="ds-line"'), wait.indexOf('class="ds-under"')); expect(text(line)).toContain('Looking for a ball that lies well: 7 drafts tried on a balloon so far…');
    expect(button(line, 'Stop looking and keep this ball')).toHaveLength(1); expect(looking(1)).toContain('1 draft tried'); expect(looking()).not.toMatch(/\d/);
  });
  it('the cards are read from the designs: one for each; the filters are where all of them are shown; the one shown is marked', () => {
    const html = page(S0, { plan: plan(first) }); expect([...html.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1])).toEqual(BALL_STYLES.map((s) => s.id));
    expect(html).toMatch(new RegExp(`data-id="${first}" aria-pressed="true"`)); expect((html.match(/data-id="[^"]+" aria-pressed="true"/g) ?? []).length).toBe(1);
    expect(button(html, `All ${BALL_STYLES.length}`)).toHaveLength(1);
    const all = renderToStaticMarkup(<AllDesigns designs={BALL_STYLES.map((s) => ({ id: s.id, label: s.label, picture: null }))} filters={FILTERS} onPick={() => {}} />); expect(text(all)).toContain(`All ${BALL_STYLES.length}`); expect(text(all)).toMatch(/One spiral \d+ Two colours 5/);
    expect((page(surprised(S0, 5, S0.design), { plan: plan(first) }).match(/data-id="[^"]+" aria-pressed="true"/g) ?? []).length).toBe(0);
  });
  it('while a ball is being worked out: the sketch with its size as a guess, and nothing to save or print yet', () => {
    const p = sketchBall(S0.design), html = page(S0, { plan: p, stage: 'sketch', busy: true }), t = text(html);
    expect(t).toMatch(/About \d+(\.\d)? cm/); expect(t).toContain('Being tried on its balloon'); expect(t).toContain('the stitches may still change'); 
    for (const b of ['Crochet it', 'Print', 'Save', 'Copy']) { expect(button(html, b), b).toHaveLength(1); expect(button(html, b)[0][1], b).toContain('disabled=""'); }
    const done = page(S0, { plan: plan(first) }); for (const b of ['Crochet it', 'Print', 'Save', 'Copy']) expect(button(done, b)[0][1]).not.toContain('disabled=""');
    // nothing yet at all
    expect(text(page(S0, { plan: null, stage: 'last', busy: true }))).toContain('Working it out…');
  });
  it('a ball that lies badly may be made, but says so, with one button to the nearest that lies well', () => {
    const d = withChoice(S0.design, { order: 12 }), bad = planBall(d, 2), s = change(S0, { order: 12 }); expect(bad.warnings.length).toBeGreaterThan(0);
    const looking = page(s, { plan: bad, near: 'looking' }); expect(looking).toContain('role="alert"'); expect(text(looking)).toContain(bad.warnings[0]); expect(text(looking)).toContain('Looking for the nearest ball that lies well');
    const near = page(s, { plan: bad, near: plan(first) }); expect(button(near, 'Change to 6 repeats')).toHaveLength(1); expect(button(near, 'Print')[0][1]).not.toContain('disabled=""');
    expect(text(page(s, { plan: bad, near: null }))).toContain('No ball that lies well was found near this one');
    // unusual, but nothing wrong: a note, not an alarm
    const seven = { ...plan(first), warnings: ['7 repeats are unusual: count the first rounds with care.'] }; expect(text(page(S0, { plan: seven }))).toContain('7 repeats are unusual'); expect(page(S0, { plan: seven })).not.toContain('lb-notes--bad');
  });
  it('taking the nearest ball changes what is different and settles nothing else', () => {
    const from = change(S0, { order: 12 }), to = withChoice(from.design, { order: 8 }); expect(whatChanges(from.design, to)).toEqual({ order: 8 });
    const s = change(from, whatChanges(from.design, to)); expect(s.design).toMatchObject({ order: 8, diameterCm: S0.design.diameterCm }); expect(s.mine).toEqual({ order: true });
    expect(whatChanges({ ...to, form: 1 }, { ...to, diameterCm: 8 })).toEqual({ diameterCm: 8, form: 0 });
  });
  it('a ball that cannot be made: why, the way back, and the last ball still there', () => {
    const html = page(S0, { plan: plan(first), stage: 'last', error: 'This ball cannot be worked out in this size.', near: 'looking' }, { undo: () => {} }), t = text(html);
    expect(t).toContain('This ball cannot be made.'); expect(button(html, 'Undo the last change')).toHaveLength(1); expect(t).toContain('Rnd 1 mr'); expect(t).toContain('cannot be made'); expect(button(html, 'Print')[0][1]).toContain('disabled=""');
  });
  it('what cannot be made is not offered: greyed out, with the reason, and never the choice that is set', () => {
    const only = (d: BallDesign) => d.order === 9 || d.order === 6, html = page(S0, { plan: plan(first) }, { barred: only });
    expect(html).toMatch(/aria-label="9" title="Not in this size\."[^>]*disabled=""/); expect(html).toMatch(/aria-checked="true" aria-label="6"/); expect(html).not.toMatch(/aria-label="6"[^>]*disabled=""/); expect(text(html)).toContain('9: not in this size.');
    expect(text(page(change(S0, { idea: 'pineapple' }), { plan: plan('pineapple-glass') }))).toContain('Pineapples: at least 8 cm');
  });
  it('UK terms: the stitches change their names, the steps and the balloon warning stay; the same ball', () => {
    for (const s of BALL_STYLES) {
      const p = plan(s.id), uk = inTerms(p.text, 'UK'), notes = (x: string) => x.split('\n').filter((l) => l.startsWith('#')).length, bare = (x: string) => compilePattern(x).pattern!.graph.nodes.map(({ src: _, ...n }) => n);
      expect(uk, s.id).toContain('terms: UK'); expect(uk, s.id).toContain(BALLOON_WARNING); expect(uk, s.id).toContain('Stiffening: 1. Wet the lace'); expect(notes(uk), s.id).toBe(notes(p.text)); expect(bare(uk), s.id).toEqual(bare(p.text));
      expect(uk, s.id).not.toMatch(/\bsc\b|\bhdc\b/);
    }
    expect(text(page({ ...S0, terms: 'UK' }, { plan: plan(first) }))).toMatch(/11 tr in ring/);
  });
  it('on paper: the warning first, every round, the steps as a list, the estimate; no signs of the notation', () => {
    for (const [id, terms] of [[first, 'US'], ['winding-ribbon', 'UK'], ['open-fans', 'US'], ['candy-cane', 'US'], ['red-roofs', 'UK']] as const) {
      const p = plan(id), html = renderToStaticMarkup(<PrintSheet plan={p} text={inTerms(p.text, terms)} units="cm" balloon="#a32626" terms={terms} />), t = text(html);
      expect(t.indexOf(BALLOON_WARNING), id).toBeGreaterThan(0); expect(t.indexOf(BALLOON_WARNING), id).toBeLessThan(t.search(/Rnd 1( \(A\))?:/)); expect(t, id).toContain('Estimated.'); expect(t, id).toContain(`Written in ${terms} terms`);
      expect((html.match(/<strong>Rnd \d+( \([AB]\))?:<\/strong>/g) ?? []).length, id).toBe(p.rounds.length * (p.design.construction === 'halves' ? 2 : 1)); expect(t, id).toContain('Stiffening it on the balloon'); expect(t, id).not.toMatch(/#|params:|make First|piece (First|Second)/);
    }
    // two threads: which is which, how much of the second, and the letter wherever the pattern has one; with one thread there is nothing to tell apart
    const p = plan('red-roofs'), two = text(renderToStaticMarkup(<PrintSheet plan={p} text={p.text} units="cm" balloon="#1c3557" terms="US" />)); expect(two).toContain('(A) White and (B) Holly red.'); expect(two).toMatch(/of thread, \d+ m \(\d+ yd\) of it Holly red, some to spare/); expect(two).toContain('Two colours: (A) or (B)');
    expect((two.match(/Rnd \d+ \([AB]\):/g) ?? []).length).toBe((p.text.match(/^Rnd \d+ \([AB]\):/gm) ?? []).length); expect((two.match(/Rnd \d+ \([AB]\):/g) ?? []).length).toBeGreaterThan(5);
    expect(text(renderToStaticMarkup(<PrintSheet plan={plan(first)} text={plan(first).text} units="cm" balloon="#a32626" terms="US" />))).not.toMatch(/\(A\)|\(B\)/);
    const src = readFileSync(fileURLToPath(new URL('Results.tsx', import.meta.url)), 'utf8'); expect(src).toContain('createPortal(children, document.body)');
    // the chart is a sheet of its own, in black, or in its two colours
    const chart = (id: string) => renderToStaticMarkup(<ChartPaper plan={plan(id)} terms="US" />); expect(chart(first)).toContain('<svg'); expect(text(chart(first))).toContain('One half, seen from its middle'); expect(chart('red-roofs').toLowerCase()).toContain('#a83232');
  });
  it('a saved ball keeps its design, its number and the version of the designer', () => {
    const call = callOf(surprised(S0, 31, ballStyle('fir-cone')!.design)); expect(call.generator).toBe('ball'); expect(call.input).toMatchObject({ version: 1, terms: 'US', design: { idea: 'scales', seed: 31, title: 'Fir cone' } }); expect(designOf(S0).seed).toBeUndefined();
  });
  it('the picture is of the ball that is saved, in any colour; the chart shows one half', () => {
    const p = plan(first), red = dressed(p, { ...p.design, title: 'X', color: { name: 'Red', hex: '#aa2222' } }), a = laidOf(p)!, b = laidOf(red)!; expect(b.key).toBe(a.key); expect(b.pattern.graph.nodes.length).toBe(p.stitches);
  });
  it('every control has a name, groups of choices have one tab stop, and no name is given twice', () => {
    for (const s of [S0, change(S0, { idea: 'scales' }), change(S0, { construction: 'spiral' })]) {
      const html = page(s, { plan: plan(first) }), ids = new Set([...html.matchAll(/<label[^>]*for="([^"]+)"/g)].map((m) => m[1]));
      for (const m of html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)) { const id = /\bid="([^"]+)"/.exec(m[2])?.[1], before = html.slice(0, m.index), wrapped = before.lastIndexOf('<label') > before.lastIndexOf('</label>'); expect(/aria-label="[^"]+"/.test(m[2]) || (id && ids.has(id)) || wrapped, m[0]).toBeTruthy(); }
      for (const m of html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)) expect(/aria-label="[^"]+"/.test(m[1]) || text(m[2]).trim().length > 0, m[0].slice(0, 160)).toBe(true);
      for (const g of html.split('role="radiogroup"').slice(1)) { const own = g.slice(0, g.indexOf('</div>')); expect((own.match(/role="radio"[^>]*tabindex="0"/gi) ?? []).length, own.slice(0, 120)).toBe(1); }
      const all = [...html.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]); expect(new Set(all).size).toBe(all.length);
    }
  });
  it('touch targets, and a stage whose height does not depend on what is on it', () => {
    const css = readFileSync(fileURLToPath(new URL('balls.css', import.meta.url)), 'utf8'), coarse = css.slice(css.indexOf('@media (pointer: coarse)'));
    expect(coarse).toMatch(/\.lb-chip, \.lb-more, \.lb-page \.ui-btn, \.lb-page \.ui-seg__opt \{ min-height: var\(--tap\)/); expect(coarse).toMatch(/\.lb-reset \{ width: var\(--tap\); height: var\(--tap\)/); expect(css).toMatch(/\.lb-stage \{ position: relative; height: /); expect(css).toContain('.ds-pic .lb-stage { height: 100%; }');
  });
  it('plain words: no promise about stretch, and no jargon', () => {
    const src = ['BallDesigner.tsx', 'Controls.tsx', 'Results.tsx', 'Stage.tsx', 'Start.tsx', 'words.ts'].map((f) => readFileSync(fileURLToPath(new URL(f, import.meta.url)), 'utf8')).join('\n'), seen = BALL_STYLES.map((s) => text(page(withStyle(S0, s), { plan: plan(s.id) }))).join(' ');
    expect(src).not.toMatch(/guarantee|perfect|\u2014/i); expect(seen).not.toMatch(/latitude|equator|graph|network|solver|\bpoles?\b/i);
  });
  it('how one ball differs from another, for the button', () => {
    const d = S0.design; expect(difference(d, { ...d, diameterCm: 8.5 }, 'cm').replace('\u00a0', ' ')).toBe('8.5 cm'); expect(difference(d, { ...d, order: 7, diameterCm: 8 }, 'cm').replace('\u00a0', ' ')).toBe('8 cm, 7 repeats'); expect(difference(d, { ...d, form: 1 }, 'in')).toBe('the other variant'); expect(difference(ballStyle('sampler')!.design, { ...ballStyle('sampler')!.design, form: 1 }, 'in')).toBe('another variant');
    // a quarter of a centimetre is no difference in inches with one decimal: then centimetres
    expect(difference({ ...d, diameterCm: 9 }, { ...d, diameterCm: 9.01 }, 'in')).toBe('9.01 cm');
  });
  it('the pictures on the cards show the designs as they are now (after a change: npm run build && node scripts/ball-cards.mjs)', () => {
    const shown = JSON.parse(readFileSync(fileURLToPath(new URL('pictures/shown.json', import.meta.url)), 'utf8')) as Record<string, string>;
    for (const id of pictured()) { expect(ballStyle(id), `${id}: a picture without a design`).toBeDefined(); expect(shown[id], id).toBe(markOf(plan(id))); }
    // one without a picture gets its quick drawing
    expect(pictureOf('no-such-design')).toBeUndefined();
  });
});
