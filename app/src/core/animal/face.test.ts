/**
 * Nothing on a face lies in anything else: eyes, eye patches and bumps, muzzle, nose, mouth, whiskers, cheeks, ears, horns, tusks. Measured by real
 * distances between the stitches, on the animal as the Stuffed view puts it together, and not with the planner's own sums.
 */
import { describe, expect, it } from 'vitest';
import { animal, choose, offersOf, planAnimal, randomAnimal, refusal, SPECIES, type AnimalDesign, type Extra, type Proportions } from '.';
import { between, crowded, faceOf } from './onFace';

/** The ends of the sliders on the page (features/animals/state.ts, PART). */
const ENDS = [0.7, 1.4] as const;
const plus = (d: AnimalDesign, xs: readonly Extra[]) => xs.reduce((e, x) => (offersOf(e).extras.includes(x) && !e.extras.includes(x) && !refusal(e, 'extras', x) ? { ...e, extras: [...e.extras, x] } : e), d);
const sized = (d: AnimalDesign, p: Partial<Proportions>) => ({ ...d, proportions: { ...d.proportions, ...p } });
const said = (d: AnimalDesign) => crowded(faceOf(d)).map((n) => `${n.a} and ${n.b}: ${n.free.toFixed(1)} mm`);

describe('things on a face keep clear of each other', () => {
  it('the measure itself: an eye pushed into a cheek is found, a nose on its muzzle is not', () => {
    const items = faceOf(plus(animal('bear'), ['cheeks'])), eye = items.find((x) => x.name === 'Left eye')!, cheek = items.find((x) => x.name === 'Left cheek')!;
    expect(items.map((x) => x.name)).toEqual(expect.arrayContaining(['Left eye', 'Right eye', 'Left cheek', 'Right cheek', 'Left ear', 'Right ear', 'Muzzle', 'nose', 'mouth']));
    expect(crowded(items)).toEqual([]);
    expect(between(eye, cheek)).toBeGreaterThan(0);
    const moved = { ...eye, at: [cheek.at[0]] };
    expect(crowded([...items.filter((x) => x !== eye), moved])).toEqual([expect.objectContaining({ a: 'Left cheek', b: 'Left eye' })]);
  });
  for (const s of SPECIES) it(`${s}: as it comes, with everything a face can have, and at the ends of the sliders`, () => {
    const own = animal(s), full = [plus(own, ['cheeks', 'whiskers']), plus(own, ['eyepatches', 'cheeks', 'horns', 'tusks'])], sizes = offersOf(own).sizes;
    expect(said(own)).toEqual([]);
    for (const [which, d] of full.entries()) {
      expect(said(d), d.extras.join(' ')).toEqual([]);
      // four corners for each of the two, and all eight of head, eyes and muzzle between them (every corner, sizes and yarns: docs/audit/2026-12-24-animals/page/crowd.mts)
      for (const head of ENDS) for (const eyes of ENDS) for (const muzzle of ENDS) {
        const odd = (head > 1 ? 1 : -1) * (eyes > 1 ? 1 : -1) * (muzzle > 1 ? 1 : -1) > 0;
        if (odd !== !which) continue;
        const ears = eyes === muzzle ? ENDS[1] : ENDS[0], p = Object.fromEntries(Object.entries({ head, eyes, muzzle, ears }).filter(([k]) => sizes.includes(k as keyof Proportions)));
        expect(said(sized(d, p)), `${d.extras.join(' ')} ${JSON.stringify(p)}`).toEqual([]);
      }
    }
  });
  for (const s of ['bear', 'sheep', 'frog', 'dragon', 'penguin'] as const) it(`${s}: other ears and other noses`, () => {
    const d = plus(animal(s), ['cheeks']), o = offersOf(d); for (const ears of o.ears) expect(said(choose(d, { ears })), ears).toEqual([]);
    for (const muzzle of o.muzzles) expect(said(choose(d, { muzzle })), muzzle).toEqual([]);
  });
  it('cheeks between a large muzzle and ears that hang down', () => {
    for (const s of ['dog', 'bear', 'sheep', 'bunny'] as const) for (const head of [0.7, 1]) for (const muzzle of [1, 1.4]) {
      const d = plus(animal(s, { ears: 'floppy' }), ['cheeks']), items = faceOf(sized(d, { head, muzzle }));
      expect(crowded(items), `${s} ${head} ${muzzle}`).toEqual([]);
      // at the usual size there is room for them
      if (head === 1 && muzzle === 1) expect(items.map((x) => x.name), s).toContain('Left cheek');
    }
  });
  for (let from = 1; from <= 200; from += 25) it(`surprises ${from} to ${from + 24}`, () => {
    for (let k = from; k < from + 25; k++) expect(said(randomAnimal(k)), `surprise ${k}`).toEqual([]);
  });
});

describe('what finds no room', () => {
  it('goes to the nearest place, is made smaller, or is left out with a reason', () => {
    const cheek = (d: AnimalDesign) => planAnimal(d).defs.find((x) => x.name === 'Cheek')?.rounds.length;
    expect(cheek(plus(animal('bear'), ['cheeks']))).toBe(2);
    // a sheep's head is small: a cheek of two rounds would lie under the eye
    expect(cheek(plus(animal('sheep'), ['cheeks']))).toBe(1);
    const p = planAnimal(sized(plus(animal('dragon'), ['whiskers', 'cheeks']), { head: 0.7, muzzle: 1.4, eyes: 1.4 }));
    expect(p.defs.some((x) => x.name === 'Cheek')).toBe(false); expect(p.text).not.toContain('Cheek');
    expect(p.notes).toContainEqual(expect.objectContaining({ by: 'extras', what: 'cheeks', why: expect.stringMatching(/^The .*muzzle.* no room for cheeks, so they are left out\.$/) }));
  });
});
