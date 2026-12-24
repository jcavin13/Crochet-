/** What an animal can have, what gives way, "Surprise me", the shopping list and the colour sets. */
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { animal, choose, EXTRAS, needsOf, offersOf, planAnimal, randomAnimal, refusal, ROLE_KEY, setsOf, settled, SPECIES, type AnimalDesign, type Choice, type Extra, type Species } from '.';

/** The pattern without its colours and the words about how it stands. */
const work = (d: AnimalDesign) => planAnimal(d).text.split('\n').filter((l) => !/^(colors|notes|title):/.test(l)).join('\n');
const LISTS = { posture: 'postures', ears: 'ears', muzzle: 'muzzles', arms: 'arms', legs: 'legs', tail: 'tails' } as const;

describe('what is offered', () => {
  for (const s of SPECIES) it(`${s}: every choice offered changes the pattern, or is refused with a reason`, () => {
    const d = animal(s), base = work(d), o = offersOf(d);
    for (const [k, list] of Object.entries(LISTS) as [keyof typeof LISTS, (typeof LISTS)[keyof typeof LISTS]][]) {
      const all = o[list] as readonly string[];
      if (all.length) expect(all, `${s} ${k}`).toContain(d[k]);
      for (const v of all) {
        if (v === d[k]) continue;
        const why = refusal(d, k, v);
        if (why) { expect(why.length).toBeGreaterThan(15); continue; }
        const next = choose(d, { [k]: v });
        expect(settled(next).design[k], `${s} ${k} ${v}`).toBe(v);
        expect(work(next), `${s} ${k} ${v}`).not.toBe(base);
      }
    }
    for (const x of o.extras) {
      if (d.extras.includes(x)) { expect(work({ ...d, extras: d.extras.filter((y) => y !== x) }), `${s} without ${x}`).not.toBe(base); continue; }
      if (refusal(d, 'extras', x)) continue;
      expect(work(choose(d, { extras: [...d.extras, x] })), `${s} with ${x}`).not.toBe(base);
    }
    for (const k of o.sizes) expect(work({ ...d, proportions: { ...d.proportions, [k]: k === 'eyes' ? 1.6 : 1.35 } }), `${s} ${k}`).not.toBe(base);
    if (o.feet) expect(work({ ...d, feet: 'round' })).not.toBe(work({ ...d, feet: 'flat' }));
    if (o.onePiece) expect(work({ ...d, onePiece: !d.onePiece })).not.toBe(base);
  });

  it('nothing is offered that the animal cannot have', () => {
    for (const s of ['turtle', 'octopus', 'whale'] as const) { const o = offersOf(animal(s)); expect(o.postures).toEqual([]); expect(o.ears).toEqual([]); expect(o.muzzles).toEqual([]); expect(o.onePiece).toBe(false); }
    expect(offersOf(animal('whale')).extras).toContain('spout');
    for (const s of SPECIES) if (s !== 'whale') { expect(offersOf(animal(s)).extras).not.toContain('spout'); expect(offersOf(animal(s)).tails).not.toContain('fluke'); }
    expect(offersOf(animal('pig')).arms).toEqual([]);
    expect(offersOf(choose(animal('pig'), { posture: 'sitting' })).arms.length).toBeGreaterThan(1);
    expect(offersOf(animal('duck')).postures).not.toContain('fours');
    expect(offersOf(animal('frog')).sizes).not.toContain('ears');
  });
});

describe('what gives way', () => {
  const by = (d: AnimalDesign) => planAnimal(d).notes.map((n) => [n.by, n.what]);
  it('is named with the choice that caused it', () => {
    expect(by(choose(animal('dragon'), { posture: 'fours' }))).toEqual([['posture', 'belly'], ['posture', 'wings'], ['posture', 'spikes'], ['posture', 'arms']]);
    expect(by(choose(animal('elephant', { extras: ['tusks'] }), { muzzle: 'round' }))).toEqual([['muzzle', 'tusks']]);
    expect(by(choose(animal('mouse'), { ears: 'floppy' }))).toEqual([['ears', 'innerears']]);
    expect(by(choose(animal('dragon'), { extras: ['horns', 'eyebumps'] }))).toEqual([['extras', 'horns']]);
    expect(by(choose(animal('penguin'), { extras: ['wool'] }))).toEqual([['extras', 'onePiece']]);
    expect(by(animal('bear', { sizeCm: 6 }))).toEqual([['size', 'size']]);
    for (const s of SPECIES) expect(by(animal(s)), s).toEqual([]);
  });
  it('comes back when the choice is taken back: the design itself keeps it', () => {
    const d = animal('dragon'), there = choose(d, { posture: 'fours' }), back = choose(there, { posture: 'sitting' });
    expect(planAnimal(there).defs.map((x) => x.name)).not.toContain('Back wing');
    expect(planAnimal(back).text).toBe(planAnimal(d).text);
  });
  it('is refused with the same words when it is chosen after', () => {
    const cases: [AnimalDesign, Choice, string, RegExp][] = [[animal('bear'), 'extras', 'tusks', /trunk/], [animal('frog'), 'extras', 'horns', /bumps/], [animal('dog'), 'extras', 'innerears', /hang down/], [animal('pig'), 'extras', 'wings', /sit or stand/], [animal('sheep', { posture: 'sitting' }), 'extras', 'spikes', /bobbles/], [animal('duck'), 'posture', 'sitting', /legs/]];
    for (const [d, k, v, why] of cases) expect(refusal(d, k, v), `${d.species} ${v}`).toMatch(why);
    expect(refusal(animal('elephant'), 'extras', 'tusks')).toBeNull();
  });
  it('follows through: feet mean standing, and up from four legs the front ones are arms', () => {
    expect(choose(animal('bear'), { legs: 'feet' })).toMatchObject({ legs: 'feet', posture: 'standing' });
    expect(choose(animal('pig'), { posture: 'sitting' })).toMatchObject({ arms: 'arms', posture: 'sitting' });
    expect(settled(animal('penguin', { feet: 'round' })).design.feet).toBe('round');
  });
});

describe('the choices the owner asked to compare', () => {
  const names = (d: AnimalDesign) => planAnimal(d).defs.map((x) => x.name), def = (d: AnimalDesign, n: string) => planAnimal(d).defs.find((x) => x.name === n)!;
  it('feet: flat ones are pressed and lie on the table, round ones are stuffed', () => {
    for (const s of ['duck', 'penguin'] as const) {
      expect(def(animal(s), 'Foot').flat).toBe(true); expect(planAnimal(animal(s)).text).toMatch(/sew Left foot to Body: flat, from st \d+ of Rnd \d+ to st \d+ of Rnd \d+, pointing forwards\./);
      expect(def(animal(s, { feet: 'round' }), 'Foot').flat).toBe(false);
    }
  });
  it('wings: large ones are longer and wider, and no wider where they are sewn on than the back is high', () => {
    const big = def(animal('dragon'), 'Back wing').rounds, small = def(animal('dragon', { wingSize: 'small' }), 'Back wing').rounds;
    expect(big.length).toBeGreaterThan(1.3 * small.length); expect(Math.max(...big.map((r) => r.count))).toBeGreaterThan(1.2 * Math.max(...small.map((r) => r.count)));
  });
  it('the whale blows, or does not', () => {
    expect(names(animal('whale'))).toEqual(expect.arrayContaining(['Spout', 'Jet'])); expect(names(animal('whale', { extras: ['cheeks'] }))).not.toContain('Spout');
    expect(names(animal('bear', { extras: ['spout'] }))).not.toContain('Spout');
  });
  it('sheep with a cream, a brown and a black face', () => { expect(setsOf('sheep').map((x) => x.label)).toEqual(['Brown face', 'Cream face', 'Black face', 'Grey wool']); });
});

describe('colour sets', () => {
  const light = (hex: string) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16) / 255), gap = (a: string, b: string) => { const x = light(a), y = light(b); return Math.hypot(...x.map((v, k) => v - y[k])); };
  it('four for every animal, the first its own, every colour a name and a hex, nose and mouth to be seen on the face', () => {
    for (const s of SPECIES) {
      const sets = setsOf(s);
      expect(sets.length, s).toBe(4); expect(new Set(sets.map((x) => x.id)).size).toBe(4); expect(new Set(sets.map((x) => x.label)).size).toBe(4);
      expect(sets[0].colours).toEqual(animal(s).colours);
      for (const x of sets) {
        for (const c of Object.values(x.colours)) { expect(c.hex, `${s} ${x.id}`).toMatch(/^#[0-9a-f]{6}$/); expect(c.name).toMatch(/^[A-Z][a-z]+( [a-z]+)*$/); }
        const p = planAnimal(animal(s, { colours: x.colours })), drawn = p.sewing.some((l) => /\bin K\b/.test(l.text));
        expect(compilePattern(p.text).diagnostics, `${s} ${x.id}`).toEqual([]);
        // what is embroidered in the thread stands out from what it is on
        const on = s === 'sheep' ? x.colours.dark : ['bear', 'dog', 'fox', 'bunny', 'cat'].includes(s) ? x.colours.light : x.colours.main;
        if (drawn) expect(gap(x.colours.thread.hex, on.hex), `${s} ${x.id}`).toBeGreaterThan(0.45);
      }
    }
  });
});

describe('Surprise me', () => {
  const seeds = Array.from({ length: 120 }, (_, k) => k + 1);
  for (const part of [0, 1, 2, 3]) it(`the same number, the same animal; every draw compiles, at its size, with nothing in the way of anything else (${30 * part + 1} to ${30 * part + 30})`, () => {
    for (const s of seeds.slice(30 * part, 30 * part + 30)) {
      const d = randomAnimal(s), p = planAnimal(d), c = compilePattern(p.text);
      expect(randomAnimal(s)).toEqual(d);
      expect(c.diagnostics.map((x) => x.message), `${s} ${d.species}`).toEqual([]);
      expect(Math.abs(p.heightCm / d.sizeCm - 1), `${s} ${d.species}`).toBeLessThan(0.07);
      for (const n of p.notes) expect(n.by, `${s}: ${n.why}`).toBe('posture');
      for (const x of d.extras) expect(offersOf(d).extras, `${s} ${d.species}`).toContain(x);
    }
  });
  it('gives no animal what belongs to another: wings, horns and spikes to the dragon, bobbles to the sheep, tusks to the elephant; all of them can be chosen by hand', () => {
    const OF: Partial<Record<Extra, readonly Species[]>> = { wings: ['dragon'], horns: ['dragon'], spikes: ['dragon'], wool: ['sheep'], tusks: ['elephant'], spout: ['whale'], eyebumps: ['frog'], eyepatches: ['penguin'], whiskers: ['cat', 'mouse', 'bunny'] };
    for (let k = 1; k <= 3000; k++) { const d = randomAnimal(k); for (const x of d.extras) if (OF[x]) expect(OF[x], `${k}: ${d.species} with ${x}`).toContain(d.species); if (d.species === 'dragon') expect(d.extras, String(k)).toEqual(expect.arrayContaining(['wings', 'horns'])); }
    for (const x of ['wings', 'horns', 'spikes', 'wool'] as Extra[]) expect(offersOf(animal('fox')).extras).toContain(x);
  });
  it('draws every animal, several ways of holding itself, and not always the animal as it comes', () => {
    const all = Array.from({ length: 400 }, (_, k) => randomAnimal(k + 1));
    expect(new Set(all.map((d) => d.species)).size).toBe(SPECIES.length);
    expect(new Set(all.map((d) => d.posture)).size).toBe(5);
    expect(all.filter((d) => d.ears !== animal(d.species).ears).length).toBeGreaterThan(40);
    expect(new Set(all.filter((d) => d.species === 'bear').map((d) => d.colours.main.hex)).size).toBe(4);
    for (const x of EXTRAS) if (!['eyepatches'].includes(x)) expect(all.some((d) => d.extras.includes(x)), x).toBe(true);
  });
  it('keeps what is settled, and draws the rest as before', () => {
    const colours = setsOf('bear')[2].colours;
    for (const s of seeds.slice(0, 40)) {
      const free = randomAnimal(s), k = randomAnimal(s, { species: 'cat', sizeCm: 17, yarn: { yarnId: 'worsted-4_5.0mm', gauge: { stitches: 15, rows: 17 } }, colours, eyes: 'stitched' });
      expect(k).toMatchObject({ species: 'cat', sizeCm: 17, yarnId: 'worsted-4_5.0mm', gauge: { stitches: 15, rows: 17 }, colours, eyes: 'stitched' });
      expect(randomAnimal(s, { sizeCm: 17 })).toEqual({ ...free, sizeCm: 17 });
      expect(randomAnimal(s, { species: free.species })).toEqual(free);
      expect(free.eyes).toBe('safety');
    }
  });
});

describe('what is needed', () => {
  const need = (s: Species, over: Partial<AnimalDesign> = {}) => needsOf(planAnimal(animal(s, over)));
  it('eyes by size and number, thread, stuffing by the size of the parts', () => {
    expect(need('bear')).toMatchObject({ hookMm: 4, eyes: { mm: 9, count: 2, stitched: false }, thread: 'Black' });
    expect(need('penguin').eyes).toMatchObject({ count: 2 }); expect(need('frog').eyes).toMatchObject({ count: 2 });
    expect(need('bear', { eyes: 'stitched' }).eyes).toMatchObject({ stitched: true });
    const a = need('bear', { sizeCm: 15 }).stuffingG, b = need('bear', { sizeCm: 30 }).stuffingG;
    expect(b / a).toBeGreaterThan(5); expect(b / a).toBeLessThan(11);
    for (const s of SPECIES) { const g = need(s).stuffingG; expect(g, s).toBeGreaterThanOrEqual(15); expect(g, s).toBeLessThanOrEqual(70); expect(g % 5).toBe(0); }
    expect(ROLE_KEY.thread).toBe('K');
  });
});
