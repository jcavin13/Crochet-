/** Litters: the same six for the same parents and number, both parents to be seen in each, every animal sound and on its feet, every doily flat. */
import { describe, expect, it, vi } from 'vitest';
import { animal, LOW, planAnimal, SPECIES, type AnimalDesign, type Species } from '../animal';
import { crowded, onFace } from '../animal/onFace';
import { compilePattern } from '../notation';
import { paramSetById, simConfig, stitchParam } from '../params';
import { buildNetwork } from '../sim/network';
import { setupStuffing } from '../sim/stuff';
import { setupToy } from '../sim/toy';
import { analyzeSymmetry } from '../symmetry';
import { animalLitter, birthOf, BREED_VERSION, childId, doilyLitter, DOILY_THREAD, FIRST_DOILIES, firstAnimal, firstDoily, generation, kindName, PET_NAMES, treeOf, type AnimalBaby, type AnimalKin } from './index';
import { DOILY_WORDS, LACE_END, LACE_FRONT } from './names';
import { standOf } from './stand';

function fnv1a(s: string): string { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); }
const litter = (a: Species | AnimalKin, b: Species | AnimalKin, n: number): AnimalBaby[] => [...animalLitter(typeof a === 'string' ? firstAnimal(a) : a, typeof b === 'string' ? firstAnimal(b) : b, n)];

describe('who comes from whom', () => {
  it('an id says it all, there and back, and the order of the parents makes no difference', () => {
    const one = childId('dragon', 'bunny', 12, 3), two = childId(one, 'octopus', 5, 1);
    expect(one).toBe('bunny.dragon.12-3'); expect(childId('bunny', 'dragon', 12, 3)).toBe(one);
    expect(birthOf(two)).toEqual({ a: one, b: 'octopus', litter: 5, which: 1 }); expect(birthOf('dragon')).toBeNull();
    expect(generation(two)).toBe(2); expect(treeOf(two).parents![0].parents!.map((t) => t.id)).toEqual(['bunny', 'dragon']);
  });
  it('a word that is no id is none', () => { for (const x of ['', 'bear.bunny', 'bear.1-1', 'bear.bunny.0-1', 'bear.bunny.1-7', 'bear..1-1', '<b>', 'bear bunny', `${'bear.'.repeat(12)}bear${'.1-1'.repeat(12)}`]) expect(birthOf(x), x).toBeUndefined(); });
});

describe('a litter of animals', () => {
  it('version 1: golden hashes (a change means that other babies are born: undo it, or give the generator its next number)', () => {
    expect(BREED_VERSION).toBe(1);
    expect([['dragon', 'bunny', 3], ['octopus', 'bear', 1], ['whale', 'sheep', 2], ['turtle', 'elephant', 1]].map(([a, b, n]) => litter(a as Species, b as Species, n as number).map((x) => `${x.design.title} ${fnv1a(planAnimal(x.design).text)}`))).toMatchInlineSnapshot(`
      [
        [
          "Whistle the Drabbit c29a711e",
          "Crouton the Bungon d30422a7",
          "Puddle the Bundragon a3996ab8",
          "Snowdrop the Bungon 50c736d5",
          "Pickle the Drabbit e5e39e31",
          "Biscuit the Drabunny 59d0c40c",
        ],
        [
          "Trinket the Bearopus 21b6cfd8",
          "Chutney the Bearopus e1fb2fcd",
          "Puddle the Octobear 08a9d5a9",
          "Crumpet the Octocub ac54c1e3",
          "Pebble the Bearopus 7d2bbcf7",
          "Tassel the Octocub fb1dcffa",
        ],
        [
          "Conker the Sheewhale 992bdd93",
          "Nutmeg the Sheefin bf4cf44f",
          "Tumble the Whaleep 2beaf6f3",
          "Pretzel the Whalamb 52ca13f4",
          "Ribbon the Whaleep 35b69b05",
          "Thimble the Sheefin a1b48517",
        ],
        [
          "Nutmeg the Turphant a45099ba",
          "Pompom the Turlephant a2ed726a",
          "Porridge the Eleturtle 149d8975",
          "Pickle the Turlephant 3996ecce",
          "Acorn the Eleturtle 57a0afcb",
          "Mitten the Eletle ecffc44f",
        ],
      ]
    `);
  });
  it('six, with six names, the same whichever parent is named first, and other ones in the next litter', () => {
    const a = litter('dragon', 'bunny', 4), b = litter('bunny', 'dragon', 4), c = litter('dragon', 'bunny', 5);
    expect(a).toHaveLength(6); expect(b).toEqual(a); expect(new Set(a.map((x) => x.pet)).size).toBe(6); expect(new Set([...a, ...c].map((x) => planAnimal(x.design).text)).size).toBe(12);
    a.forEach((x, k) => { expect(x.id).toBe(`bunny.dragon.4-${k + 1}`); expect(x.design.title).toBe(`${x.pet} the ${x.kind}`); });
  });
  it('both parents gave something that is said, and what is said of ears, tails and extras is there', () => {
    for (const [a, b] of [['dragon', 'bunny'], ['octopus', 'bear'], ['whale', 'sheep'], ['turtle', 'duck'], ['cat', 'fox'], ['penguin', 'elephant']] as [Species, Species][]) for (const x of litter(a, b, 9)) {
      for (const by of ['a', 'b']) expect(x.gifts.filter((g) => g.by === by).length, `${x.id} ${by}`).toBeGreaterThan(0);
      const names = planAnimal(x.design).defs.map((d) => d.name), said = x.gifts.map((g) => g.what).join(', ');
      for (const [word, part] of [['horns', 'Horn'], ['tail fin', 'Fluke'], ['water spout', 'Spout'], ['wings', /wing/i], ['cheeks', 'Cheek'], ['trunk', 'Trunk'], ['ears', 'Ear']] as [string, string | RegExp][]) if (new RegExp(`\\b${word}\\b`).test(said) && !/wings yarn/.test(said)) expect(names.some((n) => (typeof part === 'string' ? n === part : part.test(n))), `${x.id} ${word}: ${names.join()}`).toBe(true);
      expect(x.gifts.length).toBeGreaterThan(3);
    }
  });
  it('crosses what one kind has alone: ears on an octopus, eight arms under a bear, wool on a whale, a shell on a back', () => {
    const all = [litter('octopus', 'bear', 1), litter('whale', 'sheep', 2), litter('turtle', 'dog', 1), litter('turtle', 'dog', 2)].flat().map((x) => x.design), has = (f: (d: AnimalDesign) => boolean) => expect(all.some(f)).toBe(true);
    has((d) => d.species === 'octopus' && d.ears === 'round'); has((d) => d.species === 'bear' && d.legs === 'eight'); has((d) => d.species === 'whale' && d.extras.includes('wool')); has((d) => d.extras.includes('shell')); has((d) => d.tail === 'fluke' && !LOW.includes(d.species));
  });
  /** As the Stuffed view puts it together. */
  const check = (x: AnimalBaby) => {
    const d = x.design, p = planAnimal(d), c = compilePattern(p.text), what = `${x.id} ${d.title}`;
    expect(c.diagnostics.map((q) => q.message), what).toEqual([]); expect(Math.abs(p.heightCm / d.sizeCm - 1), what).toBeLessThan(0.061);
    const g = c.pattern!.graph, net = buildNetwork(g, p.params, simConfig), job = setupToy(net, simConfig, { stretch: 0.08 }, setupStuffing); job.run(Infinity);
    const X = job.positions(), r = job.report();
    expect(r.leftOut, what).toEqual([]); expect(r.crossings, what).toBe(0);
    expect(r.toy!.buried.filter((b) => b.mm > 1.5).map((b) => `${b.name} in ${b.into} ${b.mm.toFixed(1)}`), what).toEqual([]);
    expect(crowded(onFace(g, X, r.toy!.details, stitchParam(p.params, 'sc').width)).filter((n) => n.free < -0.6).map((n) => `${n.a} and ${n.b}: ${n.free.toFixed(1)}`), what).toEqual([]);
    // (the least steady of the sixteen themselves, the cat, falls at 3.6 degrees)
    expect(standOf(g, X).tips, `${what}: does it stay up`).toBeGreaterThan(1.5);
  };
  for (const [a, b, n] of [['dragon', 'bunny', 3], ['octopus', 'bear', 1], ['whale', 'sheep', 2], ['turtle', 'dragon', 1], ['elephant', 'whale', 1], ['frog', 'octopus', 2]] as [Species, Species, number][])
    it(`${a} with ${b}, litter ${n}: clean, as tall as asked, nothing in anything else, on its feet`, () => { litter(a, b, n).forEach(check); });
  it('grandchildren of four kinds too', () => { const p = litter('dragon', 'bunny', 3)[0], q = litter('octopus', 'bear', 1)[0], kids = litter(p, q, 1); kids.forEach(check); expect(kids.map((x) => x.pet)).not.toContain(p.pet); expect(new Set(Object.values(kids[0].design.cross!.parts)).size).toBeGreaterThan(1); });
  it('the wish of the person changes no draw', () => {
    const own = [...animalLitter(firstAnimal('cat'), firstAnimal('duck'), 2)], soft = [...animalLitter(firstAnimal('cat'), firstAnimal('duck'), 2, { eyes: 'stitched' })];
    expect(soft.map((x) => ({ ...x.design, eyes: 'safety' }))).toEqual(own.map((x) => x.design)); expect(soft.every((x) => x.design.eyes === 'stitched')).toBe(true);
  });
  it('an animal of one kind is planned as before: what a baby may have it may not', () => {
    expect(planAnimal(animal('octopus', { ears: 'round' })).defs.map((d) => d.name)).not.toContain('Ear'); expect(planAnimal(animal('bear', { extras: ['shell'] })).defs.map((d) => d.name)).not.toContain('Shell');
  });
  it('the same litter in every browser: sines and powers that differ in the last digit change nothing', async () => {
    const names = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan2', 'exp', 'log', 'cbrt', 'hypot', 'pow'] as const, real = Object.fromEntries(names.map((n) => [n, Math[n]])) as Record<string, (...x: number[]) => number>;
    const work = async () => { vi.resetModules(); const B = await import('./index'), A = await import('../animal'); return ([['octopus', 'bunny', 2], ['whale', 'dragon', 1]] as [Species, Species, number][]).flatMap(([a, b, n]) => [...B.animalLitter(B.firstAnimal(a), B.firstAnimal(b), n)].map((x) => A.planAnimal(x.design).text)); };
    const here = await work(); let k = 0;
    try { for (const n of names) (Math as unknown as Record<string, unknown>)[n] = (...x: number[]) => { const v = real[n](...x); return v * (1 + (++k % 2 ? 1 : -1) * 2 ** -52); }; expect(await work()).toEqual(here); } finally { for (const n of names) (Math as unknown as Record<string, unknown>)[n] = real[n]; vi.resetModules(); }
    expect(k).toBeGreaterThan(1000);
  });
});

describe('a litter of doilies', () => {
  const P = paramSetById(DOILY_THREAD)!, young = (a: string, b: string, n: number) => [...doilyLitter(firstDoily(a)!, firstDoily(b)!, n)];
  it('version 1: golden hashes', () => { expect(([['irish-rose', 'spiderweb', 1], ['leaf-rosette', 'shell-fan', 1]] as [string, string, number][]).map(([a, b, n]) => young(a, b, n).map((x) => `${x.title} ${fnv1a(x.result.text)}`))).toMatchInlineSnapshot(`
    [
      [
        "Irish Web 11a5d55f",
        "Spider Rose e23c05d2",
        "Irish Tide d3924495",
        "Honeycomb Web a561a1dd",
        "Spider Sunburst 89241d7c",
        "Harbour Rose d1a2644a",
      ],
      [
        "Leaf Fan 39964f76",
        "Shell Rosette 2fe3150a",
        "Leaf Aster eb1c70cd",
        "Garden Fan 92562434",
        "Shell Clover 34cb2fc5",
        "Feather Rosette b365243e",
      ],
    ]
  `); });
  for (const [a, b, n] of [['irish-rose', 'spiderweb', 1], ['tiered-star', 'petal-flower', 1], ['trtr-wheel', 'victorian-fans', 2], ['coaster', 'ridged-rosette', 1]] as [string, string, number][])
    it(`${a} with ${b}: six, each flat round by round, clean, with rounds of both parents`, () => {
      const six = young(a, b, n); expect(six).toHaveLength(6); expect(new Set(six.map((x) => x.title)).size).toBe(6);
      for (const x of six) {
        const c = compilePattern(x.result.text); expect(c.diagnostics.map((d) => d.message), x.title).toEqual([]); expect(x.result.rounds.filter((r) => r.class !== 'flat').map((r) => `${x.title} Rnd ${r.number}: ${r.class}`)).toEqual([]);
        expect(x.givers, x.title).toEqual(expect.arrayContaining(['a', 'b'])); expect(x.givers).toHaveLength(x.result.rounds.length); expect(analyzeSymmetry(c.pattern!.graph).defects, x.title).toEqual([]); expect(x.result.stats.rounds).toBeLessThan(22);
      }
    });
  it('begins with the presets that lie flat, and with a surprise', () => {
    for (const p of FIRST_DOILIES) expect(DOILY_WORDS[p.id], p.id).toBeDefined();
    expect(firstDoily('bowl')).toBeNull(); expect(firstDoily('nobody')).toBeNull(); expect(firstDoily('s12')!.spec.rounds.length).toBeGreaterThan(3); expect(P.id).toBe(DOILY_THREAD);
  });
});

describe('names', () => {
  it('480 words for two kinds: one capital, letters only, none with a rude word in it', () => {
    // (read through one by one on 2026-12-25; this catches what a later change of the halves would bring in)
    const rude = /turd|poo(?!dle)|piss|puss|peni|cock|dick|tit|ass(?!el)|arse|cum|fuc|shit|slut|hoe|anus|frot|crap|butt(?!on)|bung(?!on|uin)|wank|nig|fag|pus$|mong|spas|beatle|octocat|octokit$|catdog/i;
    for (const a of SPECIES) for (const b of SPECIES) if (a !== b) for (const w of [0, 1] as const) { const n = kindName(a, b, w); expect(n).toMatch(/^[A-Z][a-z]+$/); expect(n.replace(/topus$|opus$/, ''), n).not.toMatch(rude); }
    expect(kindName('dragon', 'bunny')).toBe('Drabbit'); expect(kindName('bear', 'bear')).toBe('Bear');
  });
  it('48 pet names and the words of the doilies, each once', () => { for (const l of [PET_NAMES, LACE_FRONT, LACE_END]) { expect(new Set(l).size).toBe(l.length); for (const x of l) expect(x).toMatch(/^[A-Z][a-z]+$/); } expect(PET_NAMES).toHaveLength(48); });
});
