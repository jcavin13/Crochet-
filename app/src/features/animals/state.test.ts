import { describe, expect, it } from 'vitest';
import { animal, animalText, planAnimal, setsOf, SPECIES } from '@/core/animal';
import { change, cleanAnimalsState, cleanDesign, designOf, gauged, heightsOf, initialAnimalsState, keeping, keepOf, pick, resize, savedAnimal, setShown, surprised, type AnimalsState } from './state';
import { callOf } from './AnimalDesigner';

const start = initialAnimalsState(), made = (s = 'bear' as const): AnimalsState => pick(start, s);

describe('the animal page’s state', () => {
  it('begins with the sixteen; picking one opens it as it comes', () => {
    expect(start).toMatchObject({ view: 'start', begun: false });
    const s = pick(start, 'fox');
    expect(s).toMatchObject({ view: 'make', begun: true }); expect(s.design).toEqual(animal('fox'));
  });
  it('another animal keeps yarn and eyes; size and colours once they have been chosen', () => {
    const s = change(change(made(), { yarnId: 'worsted-4_5.0mm' }), { eyes: 'stitched' }), t = pick(s, 'turtle');
    expect(t.design).toMatchObject({ species: 'turtle', yarnId: 'worsted-4_5.0mm', eyes: 'stitched', colours: animal('turtle').colours });
    // (a height kept is brought into what that animal can have)
    expect(pick(change(made(), { sizeCm: 40 }), 'whale').design.sizeCm).toBe(heightsOf('whale').max);
    const blue = { ...animal('bear').colours, main: { name: 'Sky', hex: '#88aadd' } };
    expect(pick(change(made(), { colours: blue }), 'cat').design.colours.main.name).toBe('Sky');
    expect(pick(keeping(change(made(), { colours: blue }), 'colours', false), 'cat').design.colours).toEqual(animal('cat').colours);
  });
  it('a change ends the surprise; what was chosen is kept by the next one', () => {
    const s = surprised(made(), 77); expect(s.seed).toBe(77); expect(s.design).toEqual(surprised(made(), 77).design);
    expect(resize(s, 'ears', 1.2).seed).toBeUndefined();
    const k = keeping(change(made(), { sizeCm: 25 }), 'animal', true); expect(keepOf(k)).toMatchObject({ species: 'bear', sizeCm: 25, yarn: { yarnId: 'dk-3_4.0mm' }, eyes: 'safety' });
    for (const seed of [1, 2, 3, 4, 5]) expect(surprised(k, seed).design).toMatchObject({ species: 'bear', sizeCm: 25 });
    for (let seed = 1; seed < 60; seed++) { const { design } = surprised(change(made(), { sizeCm: 40 }), seed), h = heightsOf(design.species); expect(design.sizeCm).toBeLessThanOrEqual(h.max); }
  });
  it('a gauge is used once both numbers are there, and holds for its yarn', () => {
    const half = gauged(made(), { stitches: 22 }); expect(designOf(half).gauge).toBeUndefined();
    const s = gauged(half, { rows: 24 }); expect(designOf(s).gauge).toEqual({ stitches: 22, rows: 24 });
    expect(designOf(change(s, { yarnId: 'worsted-4_5.0mm' })).gauge).toBeUndefined();
    expect(designOf(gauged(s, { rows: undefined })).gauge).toBeUndefined();
    expect(surprised(s, 5).design).not.toHaveProperty('gauge');
  });
  it('knows which colour set is on', () => { const d = animal('sheep'); expect(setShown(d)).toBe('own'); expect(setShown({ ...d, colours: setsOf('sheep')[2].colours })).toBe('black-face'); expect(setShown({ ...d, colours: { ...d.colours, main: { name: 'x', hex: '#123456' } } })).toBeUndefined(); });
  it('names left empty get a plain one', () => { const d = designOf({ ...made(), design: { ...animal('bear'), title: '  ', colours: { ...animal('bear').colours, main: { name: ' ', hex: '#d59a58' } } } }); expect(d.title).toBe('Bear'); expect(d.colours.main.name).toBe('My colour'); });
});

describe('what was stored', () => {
  it('comes back as it was, every animal, and surprises too', () => {
    for (const s of SPECIES) { const x = pick(start, s); expect(cleanAnimalsState(JSON.parse(JSON.stringify(x)))).toEqual(x); }
    for (let k = 1; k < 80; k++) { const x = surprised(start, k); expect(cleanAnimalsState(JSON.parse(JSON.stringify(x))), String(k)).toEqual(x); }
  });
  it('opens whatever it is', () => {
    for (const bad of [null, 3, 'x', [], {}, { v: 2 }, { v: 1 }, { v: 1, design: { species: 'unicorn' } }]) expect(cleanAnimalsState(bad)).toEqual(start);
    const d = cleanDesign({ species: 'whale', ears: 'round', posture: 'sitting', sizeCm: 1e9, extras: ['spout', 'laser'], proportions: { tail: -3 }, colours: { main: { hex: 'red' }, light: { hex: '#FFFFFF', name: 'a#b;c' } }, yarnId: 'steel' })!;
    expect(d).toMatchObject({ posture: 'low', sizeCm: heightsOf('whale').max, extras: ['spout'], yarnId: 'dk-3_4.0mm' }); expect(d.proportions.tail).toBe(0.7); expect(d.colours.light).toEqual({ name: 'abc', hex: '#ffffff' }); expect(d.colours.main).toEqual(animal('whale').colours.main);
    expect(() => planAnimal(d)).not.toThrow();
  });
  it('a pattern saved from the page opens the same animal again', () => {
    const s = gauged({ ...resize(change(made(), { ears: 'long', extras: ['belly'] }), 'legs', 1.25), terms: 'UK' }, { stitches: 21, rows: 23, hookMm: 3.5 }), call = callOf(s), back = savedAnimal(JSON.parse(JSON.stringify(call)), start)!;
    expect(call.input).toMatchObject({ version: 1, terms: 'UK' });
    expect(designOf(back)).toEqual(designOf(s)); expect(back).toMatchObject({ view: 'make', begun: true, terms: 'UK' });
    expect(animalText(planAnimal(designOf(back)))).toBe(planAnimal(designOf(s)).text);
    expect(savedAnimal({ generator: 'ball', input: call.input }, start)).toBeNull(); expect(savedAnimal(undefined, start)).toBeNull(); expect(savedAnimal({ generator: 'animal', input: { design: 4 } }, start)).toBeNull();
  });
});
