// The animal page rendered as a reader gets it, in every state it can be in.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { AllDesigns } from '@/app/DesignerShell';
import { PatternToRead } from '@/app/PatternToRead';
import { animal, animalInTerms, animalText, LOOKS, needsOf, offersOf, planAnimal, SPECIES, type AnimalDesign } from '@/core/animal';
import { compilePattern } from '@/core/notation';
import { AnimalPage } from './AnimalDesigner';
import { Controls } from './Controls';
import { readParts, readPattern, shortWords } from './ReadPattern';
import { NeedsTab, PrintSheet } from './Results';
import { FILTERS } from './Start';
import { change, designOf, initialAnimalsState, pick, surprised, type AnimalsState } from './state';
import type { Shown } from './useAnimal';
import { keyOf, TOO_MANY, type Made } from './work';
import { limbsWord, nowOf, SAFETY, SAFETY_SHORT, STITCHED, STITCHED_SHORT, usesOf } from './words';

const S0 = initialAnimalsState();
const madeOf = (d: AnimalDesign): Made => { const plan = planAnimal(d); return { key: keyOf(d), plan, pattern: compilePattern(plan.text).pattern!, problems: [], shape: null, ms: 0, shaped: 0 }; };
const shown = (made: Made | null, more: Partial<Shown> = {}): Shown => ({ made, drawn: null, current: !!made, drawing: false, ...more });
const page = (state: AnimalsState, s: Shown = shown(madeOf(designOf(state))), more = {}) => renderToStaticMarkup(<MemoryRouter><AnimalPage state={state} commit={() => {}} shown={s} onSurprise={() => {}} {...more} /></MemoryRouter>);
const text = (html: string) => html.replace(/<(style|defs)[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');

const button = (html: string, name: string) => [...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)].filter((m) => text(m[2]).trim() === name || m[1].includes(`aria-label="${name}"`));
const off = (html: string, name: string) => { const b = button(html, name); expect(b, name).toHaveLength(1); return b[0][1].includes('disabled=""'); };
const between = (html: string, a: string, b: string) => { const i = html.indexOf(a), j = html.indexOf(b, i); expect(i, a).toBeGreaterThan(-1); expect(j, b).toBeGreaterThan(i); return html.slice(i, j); };

describe('the sixteen', () => {
  it('stand in a row under the picture, with their pictures and names, whoever opens the page; the one that is made is marked', () => {
    // the first visit, somebody who had gone back to the sixteen in the version before, and an animal half made
    for (const [st, now] of [[S0, 'bear'], [{ ...pick(S0, 'fox'), view: 'start' as const }, 'fox'], [change(pick(S0, 'whale'), { sizeCm: 12 }), 'whale']] as const) {
      const html = page(st), row = between(html, 'class="ds-designs"', 'class="ds-work"'); expect([...row.matchAll(/data-id="([^"]+)"/g)].map((m) => m[1])).toEqual([...SPECIES]); expect(row.match(/<img /g)).toHaveLength(16);
      for (const s of SPECIES) expect(text(row)).toContain(LOOKS[s].title);
      expect(text(row)).toContain('All 16'); expect(row).toContain(`data-id="${now}" aria-pressed="true"`); expect(row.match(/aria-pressed="true"/g)).toHaveLength(1);
    }
    expect(page({ ...S0, design: { ...S0.design, cross: { parts: {} as never } } })).not.toMatch(/data-id="[a-z]+" aria-pressed="true"/);
  });
  it('all of them at once, with what to do with them', () => { const t = text(renderToStaticMarkup(<AllDesigns designs={SPECIES.map((id) => ({ id, label: LOOKS[id].title, picture: null }))} filters={FILTERS} onPick={() => {}} />)); expect(t).toContain('Pick one to start with. You can then change its size, ears, tail, colours and more'); for (const s of SPECIES) expect(t).toContain(LOOKS[s].title); });
});

describe('the animal page', () => {
  it('every animal: what it is, its pattern to read, the warning about the eyes, what is needed', () => {
    for (const s of SPECIES) {
      const st = pick(S0, s), m = madeOf(designOf(st)), html = page(st, shown(m)), t = text(html), needs = text(renderToStaticMarkup(<MemoryRouter><NeedsTab made={m} units="cm" /></MemoryRouter>));
      expect(text(between(html, 'class="ds-line"', 'class="ds-under"')), s).toMatch(new RegExp(`${LOOKS[s].title} About \\d+(\\.\\d)? cm tall(, [a-z ]+)? · ${m.plan.makes.length} parts`));
      expect(t, s).toContain(`${m.plan.makes.length} parts, ${m.plan.stitches.toLocaleString('en')} stitches`); expect(t, s).toMatch(/\d+ g of stuffing/);
      expect(t, s).toContain('Estimated from usual stitch sizes'); expect(t, s).toContain('Checked: rounds count out, parts fit'); expect(t, s).toContain('Sewing up');
      for (const x of [needs, t]) { expect(x, s).toContain(SAFETY); expect(x, s).toContain('g of toy stuffing'); } expect(needs, s).toContain('Yarn, colour by colour');
      expect(t, s).not.toMatch(/undefined|NaN|\bnull\b/); expect(needs, s).not.toMatch(/undefined|NaN|\bnull\b/);
    }
  });
  it('the warning about the eyes: in one line right below the picture with the whole on request, and in a box above the pattern', () => {
    for (const eyes of ['safety', 'stitched'] as const) for (const terms of ['US', 'UK'] as const) {
      const html = page({ ...change(pick(S0, 'bear'), { eyes }), terms }), line = between(html, 'class="ds-safety"', 'class="ds-designs"'); expect(html.indexOf('class="ds-safety"')).toBeGreaterThan(html.indexOf('class="ds-line"'));
      expect(text(between(line, '<summary', '</summary'))).toContain(eyes === 'safety' ? SAFETY_SHORT : STITCHED_SHORT); expect(text(line)).toContain(eyes === 'safety' ? SAFETY : STITCHED); expect(button(line, 'Take stitched eyes')).toHaveLength(eyes === 'safety' ? 1 : 0);
      const pattern = html.slice(html.indexOf('data-panel="pattern"')), box = pattern.indexOf('class="an-warn'); expect(box).toBeGreaterThan(0); expect(box).toBeLessThan(pattern.indexOf('<b>Rnd 1</b>')); expect(text(pattern.slice(box, pattern.indexOf('</p>', box)))).toContain(eyes === 'safety' ? SAFETY : STITCHED);
    }
    expect(SAFETY_SHORT).toMatch(/not for children under 3/); expect(STITCHED_SHORT).toMatch(/under 3/);
  });
  it('stitched eyes: another word in place of the warning, everywhere; but not while the animal shown still has safety eyes', () => {
    const st = change(pick(S0, 'bear'), { eyes: 'stitched' }), t = text(page(st)); expect(t).toContain(STITCHED); expect(t).not.toContain('come off and be swallowed');
    const line = text(between(page(st, shown(madeOf(animal('bear')), { current: false, drawing: true })), 'class="ds-safety"', 'class="ds-designs"')); expect(line).toContain(SAFETY); expect(line).not.toContain(STITCHED_SHORT);
  });
  it('before the first one is there, and while the next is worked out: nothing to crochet, print, save, copy or open', () => {
    const st = pick(S0, 'bear'), none = page(st, shown(null, { drawing: true })); expect(text(none)).toContain('Working it out'); for (const b of ['Crochet it', 'Print', 'Save']) expect(off(none, b), b).toBe(true);
    const other = page(change(st, { ears: 'long' }), shown(madeOf(animal('bear')), { current: false, drawing: true })); for (const b of ['Crochet it', 'Print', 'Save', 'Copy']) expect(off(other, b), b).toBe(true); expect(text(other)).not.toContain('Checked:'); expect(text(other)).toContain('What you see here is the animal before.');
    const there = page(st); for (const b of ['Crochet it', 'Print', 'Save', 'Copy']) expect(off(there, b), b).toBe(false);
  });
  it('one that cannot be made: why, and a way back', () => { const html = page(pick(S0, 'bear'), shown(madeOf(animal('bear')), { current: false, error: 'Enter a height between 5 and 80 cm.' }), { undo: () => {} }), t = text(html); expect(t).toContain('This one cannot be made.'); expect(t).toContain('Enter a height between 5 and 80 cm.'); expect(button(html, 'Undo the last change')).toHaveLength(1); expect(text(between(html, 'class="ds-line"', 'class="ds-under"'))).toContain('cannot be made'); });
  it('too many stitches for a picture: said in the picture’s place and under it, the pattern stays', () => {
    const st = pick(S0, 'bear'), m = madeOf(designOf(st)), html = page(st, shown({ ...m, plan: { ...m.plan, stitches: TOO_MANY + 1 } })), t = text(html); expect(text(between(html, 'class="ds-pic"', 'class="ds-line"'))).toContain('Too many stitches to draw here. The pattern is complete.'); expect(text(between(html, 'class="ds-line"', 'class="ds-under"'))).toContain('too large to draw'); expect(t).toContain('Rnd 2 inc x6. (12)');
  });
  it('what finds no room on the face is said under the picture, and beside the extras', () => {
    const b = animal('dragon'), d = { ...b, extras: [...b.extras, 'cheeks' as const], proportions: { ...b.proportions, head: 0.7, muzzle: 1.4, eyes: 1.4 } }, st = change(pick(S0, 'dragon'), d), m = madeOf(d), why = /The [a-z, ]*leaves? no room for cheeks, so they are left out\./;
    const html = page(st, shown(m)); expect(text(between(html, 'class="ds-notes"', 'class="ds-designs"'))).toMatch(why); expect(text(between(html, 'data-panel="change"', 'data-panel="pattern"'))).toMatch(why); expect(text(between(html, 'class="ds-line"', 'class="ds-under"'))).toContain('something left out');
    expect(text(page(st, shown(madeOf(b))))).not.toMatch(why);
  });
  it('a change too small for a stitch is said to be one, or the control seems not to work', () => {
    const st = change(pick(S0, 'turtle'), {}), m = madeOf(animal('turtle')), line = text(between(page(st, shown(m, { unchanged: true })), 'class="ds-line"', 'class="ds-under"'));
    expect(line).toContain('Less than one stitch: nothing changes'); expect(line).toContain('That change is smaller than one stitch or round, so the pattern stays the same.');
    expect(text(page(st, shown(m)))).not.toMatch(/smaller than one stitch|Less than one stitch/);
  });
  it('"Surprise me", Undo and Redo stand on the picture, once, clear of the buttons that turn it; its number and what it keeps are among the settings', () => {
    const none = page(S0), on = between(none, 'class="ds-pic"', 'class="ds-line"'); for (const b of ['Surprise me', 'Undo', 'Redo']) { expect(button(none, b), b).toHaveLength(1); expect(button(on, b), b).toHaveLength(1); }
    expect(off(none, 'Undo')).toBe(true); expect(off(page(S0, undefined, { undo: () => {} }), 'Undo')).toBe(false); expect(off(page(S0, undefined, { redo: () => {} }), 'Redo')).toBe(false); expect(text(none)).toContain('Undo goes back to the one before');
    expect(text(page(surprised(S0, 4711)))).toContain('Surprise 4711 — this version of the app'); expect(text(none)).not.toContain('this version of the app');
    for (const k of ['the animal', 'the size', 'the colours']) expect(button(none, k)[0][1]).toContain('aria-pressed="false"'); const kept = page(change(S0, { sizeCm: 22 })); expect(button(kept, 'the size')[0][1]).toContain('aria-pressed="true"'); expect(text(kept)).toContain('Surprise me keeps the size');
    const css = readFileSync(fileURLToPath(new URL('animals.css', import.meta.url)), 'utf8'); expect(css).toMatch(/\.ds-pic \.an-turn \{ bottom: auto; top: calc\(50% - /);
  });
  it('the menu with the dots, and the four tabs', () => { const html = page(S0); expect(html).toMatch(/aria-label="More"/); for (const w of ['Change it', 'Pattern', 'Chart', 'Materials']) expect(html, w).toContain(`aria-label="${w}"`); });
});

describe('the choices', () => {
  const open = (st: AnimalsState) => text(renderToStaticMarkup(<Controls state={st} plan={planAnimal(designOf(st))} commit={() => {}} onTitle={() => {}} />));
  it('the first ones to be seen are about the whole animal; what a posture leaves out stands beside it', () => {
    const t = open(change(pick(S0, 'dragon'), { posture: 'fours' })); expect(t).toContain('How it holds itself'); expect(t).toContain('On four legs the belly does not show, so its patch is left out.'); expect(t).toContain('Wings on the back are made for animals that sit or stand.');
    expect(open(pick(S0, 'turtle'))).not.toContain('How it holds itself'); expect(offersOf(animal('turtle')).postures).toEqual([]);
  });
  it('every group says its present answer when it is closed, as it is on the finished animal', () => {
    const d = animal('dragon'); expect(nowOf(d, 'body')).toBe('Sitting'); expect(nowOf(d, 'face')).toBe('No ears, round nose, safety eyes'); expect(nowOf(d, 'limbs')).toBe('Arms, legs, thick tail'); expect(nowOf(d, 'extras')).toContain('belly patch'); expect(nowOf({ ...d, posture: 'fours' }, 'extras')).not.toContain('belly patch');
    expect(nowOf({ ...d, proportions: { ...d.proportions, tail: 1.2, head: 0.8 } }, 'limbs')).toBe('Arms, legs, thick tail, tail 20 % longer'); expect(nowOf({ ...d, proportions: { ...d.proportions, head: 0.8 } }, 'body')).toBe('Sitting, head 20 % smaller');
    expect(limbsWord(d)).toBe('Arms, legs and tail'); expect(limbsWord(animal('whale'))).toBe('Flippers and tail'); expect(limbsWord(animal('octopus'))).toBe('Arms'); expect(limbsWord(animal('turtle'))).toBe('Legs and tail');
    for (const s of SPECIES) { expect(limbsWord(animal(s)), s).not.toBe(''); for (const g of ['body', 'face', 'limbs', 'extras'] as const) expect(nowOf(animal(s), g), `${s} ${g}`).toMatch(/^[A-Z]/); }
  });
  it('every colour in use is named with what it is for, and none that is not', () => {
    const uses = (d: AnimalDesign) => Object.fromEntries(usesOf(planAnimal(d)).map((u) => [u.role, u.what]));
    expect(uses(animal('bear'))).toMatchObject({ light: 'muzzle', thread: 'nose, mouth' }); expect(uses(animal('bear'))).not.toHaveProperty('blush');
    expect(uses(animal('dragon'))).toMatchObject({ light: 'horn, belly', accent: 'back wing, spike' }); expect(uses(animal('bear', { eyes: 'stitched' })).thread).toContain('eyes');
    for (const s of SPECIES) expect(uses(animal(s)).main, s).toBeDefined();
  });
});

describe('the pattern to read', () => {
  it('leaves nothing out: every round, note and sewing line of the written text, in order', () => {
    for (const s of SPECIES) for (const terms of ['US', 'UK'] as const) {
      const t = animalInTerms(planAnimal(animal(s)).text, terms), r = readPattern(t), body = t.split('\n').slice(t.split('\n').indexOf('') + 1).filter((l) => l.trim() && !l.startsWith('make ') && !l.startsWith('piece '));
      const out = [...r.before, ...r.parts.flatMap((p) => p.steps), ...r.sewing].map((x) => (typeof x === 'string' ? `# ${x}` : x.kind === 'note' ? `# ${x.text}` : x.kind === 'round' ? `${x.label}${x.colour ? ` (${x.colour})` : ''}: ${x.text}` : x.text));
      expect(out, `${s} ${terms}`).toEqual(body); expect(r.parts.reduce((n, p) => n + p.make, 0), s).toBe(planAnimal(animal(s)).makes.length);
    }
  });
  it('on the page nothing is lost either, and a note after the last round of a part stays with that part', () => {
    for (const s of SPECIES) for (const terms of ['US', 'UK'] as const) {
      const t = animalInTerms(planAnimal(animal(s)).text, terms), own = readPattern(t), r = readParts(t); expect(r.before).toEqual(own.before); expect(r.parts.map((p) => [p.name, p.make])).toEqual(own.parts.map((p) => [p.name, p.make]));
      expect(r.parts.flatMap((p) => p.steps.map((x) => (x.kind === 'round' ? `${x.label}${x.thread ? ` (${x.thread})` : ''}: ${x.text}${x.count ? ` ${x.count}` : ''}` : x.text))), `${s} ${terms}`).toEqual(own.parts.flatMap((p) => p.steps.map((x) => (x.kind === 'round' ? `${x.label}${x.colour ? ` (${x.colour})` : ''}: ${x.text}` : x.text))));
      expect(r.parts.every((p) => p.steps.every((x) => x.kind !== 'round' || x.count)), s).toBe(true);
    }
    const body = readParts(planAnimal(animal('turtle')).text).parts[0]; expect(body.name).toBe('Body'); expect(body.steps[body.steps.length - 1].text).toMatch(/pull tight to close/);
    const sheep = planAnimal(animal('sheep')).text, html = text(renderToStaticMarkup(<PatternToRead text={animalInTerms(sheep, 'UK')} read={readParts(sheep)} />)); expect(html).toContain('bobble 5 tr closed together in one stitch');
  });
  it('explains the short words that occur, in the terms it is written in', () => {
    const bear = planAnimal(animal('bear')).text, sheep = planAnimal(animal('sheep')).text;
    expect(shortWords(bear).map(([a]) => a)).toEqual(['mr', 'sc', 'inc', 'dec', '*…* x6', '(18)']); expect(shortWords(sheep)).toContainEqual(['bobble', '5 dc closed together in one stitch']);
    const uk = Object.fromEntries(shortWords(animalInTerms(sheep, 'UK'))); expect(uk).toMatchObject({ dc: 'double crochet', inc: 'increase: 2 dc in the same stitch', bobble: '5 tr closed together in one stitch' }); expect(uk).not.toHaveProperty('sc');
  });
  it('in UK terms the notes say so too, and it is the same animal', () => {
    for (const s of ['sheep', 'bear'] as const) { const us = planAnimal(animal(s)).text, uk = animalInTerms(us, 'UK'); expect(uk).toContain('= 10 cm in dc before'); expect(uk).not.toMatch(/\bsc\b/); if (s === 'sheep') expect(uk).toContain('A bobble is 5 tr closed together in one stitch.'); expect(compilePattern(uk).pattern!.graph.sewing).toEqual(compilePattern(us).pattern!.graph.sewing); }
    expect(animalText(planAnimal(animal('bear')))).toBe(planAnimal(animal('bear')).text);
  });
});

describe('on paper', () => {
  it('the warning, what is needed, size, terms and the whole pattern', () => {
    for (const [d, terms, eyes] of [[animal('penguin'), 'US', SAFETY], [animal('dragon', { eyes: 'stitched' }), 'UK', STITCHED]] as const) {
      const m = madeOf(d), t = text(renderToStaticMarkup(<PrintSheet made={m} text={animalInTerms(m.plan.text, terms)} needs={needsOf(m.plan)} units="in" terms={terms} picture="" />));
      expect(t).toContain(eyes); expect(t).toMatch(/About \d+(\.\d)? in tall/); expect(t).toContain(`Written in ${terms} terms`); expect(t).toContain('g of toy stuffing'); expect(t).toContain('A yarn needle, pins, a stitch marker and scissors');
      for (const x of m.plan.defs) expect(t).toContain(x.name); expect(t).toContain('Sewing up'); expect(t).toContain('are estimates from usual stitch sizes');
      if (eyes === SAFETY) expect(t).toContain('2 safety eyes, 9 mm , with their washers'); else expect(t).toContain('Stitched eyes , ');
    }
  });
});
