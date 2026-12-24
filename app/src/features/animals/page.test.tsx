// The animal page rendered as a reader gets it, in every state it can be in.
import { renderToStaticMarkup } from 'react-dom/server';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it } from 'vitest';
import { animal, animalInTerms, animalText, LOOKS, needsOf, offersOf, planAnimal, SPECIES, type AnimalDesign } from '@/core/animal';
import { compilePattern } from '@/core/notation';
import { AnimalPage } from './AnimalDesigner';
import { Controls } from './Controls';
import { readPattern, shortWords } from './ReadPattern';
import { PrintSheet } from './Results';
import { change, designOf, initialAnimalsState, pick, surprised, type AnimalsState } from './state';
import type { Shown } from './useAnimal';
import { keyOf, TOO_MANY, type Made } from './work';
import { SAFETY, STITCHED, usesOf } from './words';

const S0 = initialAnimalsState();
const madeOf = (d: AnimalDesign): Made => { const plan = planAnimal(d); return { key: keyOf(d), plan, pattern: compilePattern(plan.text).pattern!, problems: [], shape: null, ms: 0, shaped: 0 }; };
const shown = (made: Made | null, more: Partial<Shown> = {}): Shown => ({ made, drawn: null, current: !!made, drawing: false, ...more });
const page = (state: AnimalsState, s: Shown = shown(madeOf(designOf(state))), more = {}) => renderToStaticMarkup(<MemoryRouter><AnimalPage state={state} commit={() => {}} look={() => {}} shown={s} lucky={{ onNext: () => {} }} {...more} /></MemoryRouter>);
const text = (html: string) => html.replace(/<(style|defs)[\s\S]*?<\/\1>/g, '').replace(/<[^>]*>/g, ' ').replace(/&#x27;|&#39;/g, "'").replace(/&quot;/g, '"').replace(/&amp;/g, '&').replace(/\u00a0/g, ' ').replace(/\s+/g, ' ');

describe('the start', () => {
  it('sixteen animals with their pictures and names, and a surprise; the way back only when there is one', () => {
    const html = page(S0, shown(null)), t = text(html);
    expect(t).toContain('Which animal?'); expect(html.match(/class="an-card"/g)).toHaveLength(16); expect(html.match(/<img /g)).toHaveLength(16);
    for (const s of SPECIES) expect(t).toContain(LOOKS[s].title);
    expect(t).toContain('Surprise me'); expect(t).not.toContain('Back to your'); expect(html).not.toContain('aria-current');
    const again = page({ ...pick(S0, 'fox'), view: 'start' }); expect(text(again)).toContain('Back to your fox'); expect(again).toContain('data-id="fox" aria-current="true"');
  });
});

describe('the animal page', () => {
  it('every animal: what it is, its pattern to read, the warning about the eyes, what is needed', () => {
    for (const s of SPECIES) {
      const st = pick(S0, s), m = madeOf(designOf(st)), html = page(st, shown(m)), t = text(html);
      expect(t, s).toMatch(/About \d+(\.\d)? cm tall/); expect(t, s).toContain(`${m.plan.stitches.toLocaleString('en')} stitches`); expect(t, s).toMatch(/\d+ g of stuffing/);
      expect(t, s).toContain('Estimated from usual stitch sizes'); expect(t, s).toContain('Checked: rounds count out, parts fit'); expect(t, s).toContain('Sewing up');
      const box = html.indexOf('class="an-warn"'); expect(box, s).toBeGreaterThan(0); expect(text(html.slice(html.indexOf('an-results')))).toContain(SAFETY);
      expect(t, s).not.toMatch(/undefined|NaN|\bnull\b/);
    }
  });
  it('stitched eyes: another word in place of the warning, everywhere', () => { const st = change(pick(S0, 'bear'), { eyes: 'stitched' }), t = text(page(st)); expect(t).toContain(STITCHED); expect(t).not.toContain('come off and be swallowed'); });
  it('before the first one is there, and while the next is worked out: nothing to save or open', () => {
    const st = pick(S0, 'bear'), none = page(st, shown(null, { drawing: true })); expect(text(none)).toContain('Working it out'); expect(none).toMatch(/<fieldset class="an-actions" disabled/);
    const other = page(change(st, { ears: 'long' }), shown(madeOf(animal('bear')), { current: false, drawing: true })); expect(other).toMatch(/<fieldset class="an-actions" disabled/); expect(other).toMatch(/disabled=""[^>]*>(?:(?!<\/button>).)*Print/);
  });
  it('one that cannot be made: why, and a way back', () => { const t = text(page(pick(S0, 'bear'), shown(madeOf(animal('bear')), { current: false, error: 'Enter a height between 5 and 80 cm.' }), { undo: () => {} })); expect(t).toContain('This one cannot be made.'); expect(t).toContain('Enter a height between 5 and 80 cm.'); expect(t).toContain('Undo the last change'); });
  it('too many stitches for a picture: said in the picture’s place, the pattern stays', () => {
    const st = pick(S0, 'bear'), m = madeOf(designOf(st)), t = text(page(st, shown({ ...m, plan: { ...m.plan, stitches: TOO_MANY + 1 } }))); expect(t).toContain('Too many stitches to draw here. The pattern below is complete.'); expect(t).toContain('Rnd 2 : inc x6. (12)');
  });
  it('what finds no room on the face is said under the picture, and beside the extras', () => {
    const b = animal('dragon'), d = { ...b, extras: [...b.extras, 'cheeks' as const], proportions: { ...b.proportions, head: 0.7, muzzle: 1.4, eyes: 1.4 } }, st = change(pick(S0, 'dragon'), d), m = madeOf(d), why = /The [a-z, ]*leaves? no room for cheeks, so they are left out\./;
    expect(text(page(st, shown(m)))).toMatch(why);
    expect(text(page(st, shown(madeOf(b))))).not.toMatch(why);
  });
  it('a change too small for a stitch is said to be one, or the control seems not to work', () => {
    const st = change(pick(S0, 'turtle'), {}), m = madeOf(animal('turtle'));
    expect(text(page(st, shown(m, { unchanged: true })))).toContain('That change is smaller than one stitch or round, so the pattern stays the same.');
    expect(text(page(st, shown(m)))).not.toContain('smaller than one stitch');
  });
  it('a surprise shows its number and what it means; there is a way back to the one before', () => { const t = text(page(surprised(S0, 4711))); expect(t).toContain('Surprise 4711 — this version of the app'); expect(page(surprised(S0, 4711), undefined, { lucky: { onNext: () => {}, onBack: () => {} } })).toMatch(/<button(?![^>]*disabled)[^>]*aria-label="Back to the animal before"/); });
});

describe('the choices', () => {
  const open = (st: AnimalsState) => text(renderToStaticMarkup(<Controls state={st} plan={planAnimal(designOf(st))} commit={() => {}} />));
  it('the first ones to be seen are about the whole animal; what a posture leaves out stands beside it', () => {
    const t = open(change(pick(S0, 'dragon'), { posture: 'fours' })); expect(t).toContain('How it holds itself'); expect(t).toContain('On four legs the belly does not show, so its patch is left out.'); expect(t).toContain('Wings on the back are made for animals that sit or stand.');
    expect(open(pick(S0, 'turtle'))).not.toContain('How it holds itself'); expect(offersOf(animal('turtle')).postures).toEqual([]);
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
