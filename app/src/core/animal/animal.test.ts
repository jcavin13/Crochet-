/** The animals: every pattern compiles clean, comes out as tall as asked, and says where every part goes, the same on both sides. */
import { describe, expect, it, vi } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig, stitchParam } from '../params';
import { chartFaults, layoutChart } from '../chart';
import { analyzeSymmetry } from '../symmetry';
import { buildNetwork } from '../sim/network';
import { setupStuffing } from '../sim/stuff';
import { setupToy } from '../sim/toy';
import { ARMS, EARS, EXTRAS, LEGS, MUZZLES, SPECIES, TAILS, AnimalError, animal, planAnimal, type AnimalDesign, type Species } from '.';
import { puffed } from '../sim/puff';
import { discCounts, flatCounts, pointCounts, solidCounts, eggDown } from './shape';
import { ringsOf } from '../project/sewing';

const LOW: readonly Species[] = ['turtle', 'whale', 'octopus'];
const PLANS = new Map(SPECIES.map((s) => [s, planAnimal(animal(s))]));
const compiled = (text: string) => { const c = compilePattern(text); expect(c.diagnostics.map((d) => `${d.code} line ${d.line}: ${d.message}`)).toEqual([]); return c.pattern!; };

describe('every animal as it comes', () => {
  for (const s of SPECIES) {
    it(`${s}: compiles without a word, with the counts it was planned with`, () => {
      const p = PLANS.get(s)!, g = compiled(p.text).graph;
      expect(g.pieces!.map((x) => [x.name, x.def])).toEqual(p.makes.map((x) => [x.name, x.def]));
      for (const P of g.pieces!) expect(g.rounds.slice(P.firstRound, P.lastRound + 1).map((r) => r.stitchCount), P.name).toEqual(p.defs.find((d) => d.name === P.def)!.rounds.map((r) => r.count));
      expect(g.nodes.filter((n) => n.type !== 'ch').length).toBe(p.stitches);
    });
    it(`${s}: every piece is sewn on once, but the one that is held`, () => {
      const p = PLANS.get(s)!, w = compiled(p.text).graph.sewing!;
      expect(w.hold!.piece).toBeGreaterThanOrEqual(0);
      expect([...w.parts.map((x) => x.piece), w.hold!.piece].sort((a, b) => a - b)).toEqual(p.makes.map((_, k) => k));
      expect(w.details.some((d) => d.kind === 'eye')).toBe(true);
      expect(p.heightCm / p.design.sizeCm).toBeGreaterThan(0.95);
      expect(p.heightCm / p.design.sizeCm).toBeLessThan(1.05);
      expect(p.warnings).toEqual([]);
    });
  }

  it('can be crocheted: at most double, at least half, from round to round, and starts with 4 to 8 stitches', () => {
    for (const p of PLANS.values()) for (const d of p.defs) {
      const c = d.rounds.map((r) => r.count);
      expect(c[0], `${p.design.species} ${d.name}`).toBeGreaterThanOrEqual(4);
      expect(c[0]).toBeLessThanOrEqual(8);
      c.slice(1).forEach((n, k) => { expect(n, `${p.design.species} ${d.name} Rnd ${k + 2}`).toBeLessThanOrEqual(2 * c[k]); expect(2 * n).toBeGreaterThanOrEqual(c[k]); });
    }
  });

  it('left and right are the same number of stitches from the front', () => {
    for (const [s, p] of PLANS) {
      const g = compiled(p.text).graph, w = g.sewing!, name = (id: number) => g.pieces![id].name;
      for (const a of w.parts.filter((x) => name(x.piece).startsWith('Left '))) {
        const b = w.parts.find((x) => name(x.piece) === name(a.piece).replace('Left', 'Right'))!;
        expect(b, `${s} ${name(a.piece)}`).toBeDefined();
        expect(b.how).toBe(a.how); expect(b.ways).toEqual(a.ways); expect(b.rounds).toEqual(a.rounds); expect(b.turn?.side).toBe(a.turn?.side);
        // on the same round of the same piece, or on two pieces of one kind
        if (a.to !== b.to) { expect(name(b.to)).toBe(name(a.to).replace('Left', 'Right')); continue; }
        for (const k of ['at', 'from', 'until'] as const) if (a[k]) {
          expect(b[k]!.round).toBe(a[k]!.round);
          // their middle is the front of that round, half a round from where the rounds begin (within the drift of the spiral)
          const n = g.rounds[a[k]!.round].stitchCount, mid = (((a[k]!.st + b[k]!.st) / 2 - 1) % (n / 2)) / n;
          expect(Math.min(mid, 0.5 - mid), `${s} ${name(a.piece)} ${k}`).toBeLessThan(0.09);
        }
      }
    }
  });

  it('says what a person must know before sewing', () => {
    for (const [s, p] of PLANS) {
      expect(p.text, s).toContain('# Safety eyes are not for children under 3');
      expect(p.text).toMatch(/Gauge 20 sts x 21\.1 rounds = 10 cm in sc before stuffing \(estimated, make a swatch\)/);
      expect(p.text).toContain("Left and right are the animal's own.");
      for (const d of p.defs) expect(d.before.join(' '), `${s} ${d.name}`).toMatch(/[Ss]tuff|empty/);
      // one line of words for each kind of part; the right one of a pair needs none
      p.sewing.forEach((l) => { if (l.text.startsWith('sew ') && !/sew (Right|Left back leg|Right|Arm [2-8]|Spike [2-9])/.test(l.text)) expect(l.say?.length ?? 0, `${s}: ${l.text}`).toBeGreaterThan(0); });
      expect(p.text).not.toMatch(/undefined|NaN|Infinity/);
      expect(p.text).not.toContain('—');
    }
    const soft = planAnimal(animal('bear', { eyes: 'stitched' })).text;
    expect(soft).toContain('# Embroidered eyes: the choice for children under 3');
    expect(soft).toMatch(/eyes on Head: \d+ mm, stitched in K, between Rnds/);
    expect(soft).not.toContain('Safety eyes');
    expect(PLANS.get('sheep')!.text).toContain('# A bobble is 5 dc closed together in one stitch (UK: 5 tr).');
    expect(PLANS.get('bear')!.text).not.toContain('bobble');
  });

  it('puts safety eyes in while the piece they go through is still open', () => {
    for (const s of SPECIES) for (const over of [{}, { extras: ['eyepatches'] }, { onePiece: true }] as Partial<AnimalDesign>[]) {
      const p = planAnimal(animal(s, over));
      for (const l of p.sewing) {
        const eye = l.text.match(/^eyes? on ([^:]+): \d+ mm, (?:between Rnds (\d+) and|in the ring|at st)/);
        if (!eye) continue;
        // (patches: the piece below them)
        const patch = eye[1].includes('eye patch') ? p.sewing.find((x) => x.text.startsWith(`sew ${eye[1]} to `))!.text.match(/ to (\w+): laid flat, centred (?:on|between) sts? \d+(?: and \d+)? of Rnd (\d+)/)! : null;
        const name = patch?.[1] ?? eye[1], def = p.defs.find((d) => d.name === p.makes.find((m) => m.name === name)!.def)!, round = Number(patch?.[2] ?? eye[2] ?? 1);
        if (/bump/.test(name)) { expect(def.rounds.at(-1)!.count).toBeGreaterThan(9); continue; }
        const stop = Object.entries(def.notes ?? {}).find(([, t]) => t.some((x) => /eyes go in now/.test(x)));
        expect(stop, `${s} ${JSON.stringify(over)} ${name}`).toBeDefined();
        expect(+stop![0]).toBeGreaterThan(round);
        expect(def.rounds[+stop![0] - 2].count, `${s}: opening at Rnd ${stop![0]}`).toBeGreaterThanOrEqual(18);
      }
    }
  });
  it('counts the stitches between two parts as a person would: those left free', () => {
    let seen = 0;
    for (const [s, p] of PLANS) for (let k = 0; k < p.sewing.length; k++) {
      const said = p.sewing[k].say?.join(' ').match(/(\d+) stitches lie between/), a = p.sewing[k].text.match(/from st (\d+) of Rnd (\d+)/), b = p.sewing[k + 1]?.text.match(/from st (\d+) of Rnd (\d+)/);
      if (!said || !a || !b) continue;
      expect(b[2]).toBe(a[2]);
      const on = p.sewing[k].text.match(/ to (\w+):/)![1], n = p.defs.find((d) => d.name === on)!.rounds[+a[2] - 1].count, d = Math.abs(+a[1] - +b[1]);
      expect(+said[1], `${s}: ${p.sewing[k].text}`).toBe(Math.min(d, n - d) - 1);
      seen++;
    }
    expect(seen).toBeGreaterThan(8);
  });

  it('is the same every time', () => { for (const s of SPECIES) expect(planAnimal(animal(s)).text).toBe(PLANS.get(s)!.text); });
});

for (const full of [false, true]) it(`the same animal in every browser: sines, powers and logarithms that differ in the last digit change nothing (${full ? 'smaller, with a full face' : 'as it comes'})`, async () => {
  // (as for the lace balls, core/ball/generate.test.ts; the modules anew each time, for they remember the parts they have worked out)
  const names = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan2', 'exp', 'log', 'cbrt', 'hypot', 'pow'] as const, real = Object.fromEntries(names.map((n) => [n, Math[n]])) as Record<string, (...x: number[]) => number>;
  const work = async () => {
    vi.resetModules();
    const A = await import('.'), M = await import('./maker'), { paramSetById: set } = await import('../params');
    // … as they come, or with a full face, whose parts look for their places by distances on the head
    const plans = A.SPECIES.map((s) => { const d = A.animal(s), more = full ? A.offersOf(d).extras.filter((x) => ['cheeks', 'whiskers', s === 'bear' || s === 'dog' ? 'eyepatches' : 'horns'].includes(x)) : [], p = A.planAnimal({ ...d, sizeCm: d.sizeCm * (full ? 0.7 : 1), extras: [...new Set([...d.extras, ...more])] }); return [p.text, p.heightCm]; });
    // the outline each part is planned with comes from a solver, which would make a tenth of a per cent of a last digit: to the last digit
    const m = new M.Maker(set('dk-3_4.0mm')!), outline = PLANS.get('bear')!.defs.filter((d) => !d.flat).map((d) => m.def(d.name, d.rounds.map((r) => r.count), 'main', { before: [] }).out);
    return { plans, outline };
  };
  const here = await work(); let k = 0, changed = 0;
  try {
    for (const every of [3, 1]) {
      for (const n of names) (Math as unknown as Record<string, unknown>)[n] = (...x: number[]) => { const v = real[n](...x); if (++k % every) return v; changed++; return v * (1 + (k % 2 ? 1 : -1) * 2 ** -52); };
      expect(await work()).toEqual(here);
    }
  } finally { for (const n of names) (Math as unknown as Record<string, unknown>)[n] = real[n]; vi.resetModules(); }
  expect(changed).toBeGreaterThan(1000);
});

describe('a design changed', () => {
  const plain = (d: AnimalDesign, what: string) => { const p = planAnimal(d), c = compilePattern(p.text); expect(c.diagnostics.map((x) => `${what}: ${x.code} ${x.message}`)).toEqual([]); expect(Math.abs(p.heightCm / d.sizeCm - 1), `${what}: ${p.heightCm} for ${d.sizeCm}`).toBeLessThan(0.055); return p; };
  it('comes out as tall as asked, in any yarn', () => {
    for (const s of ['bear', 'sheep', 'turtle', 'octopus', 'penguin'] as const) for (const yarnId of ['worsted-4_5.0mm', 'fingering-1_2.75mm']) for (const f of [0.8, 1.6]) { const d = animal(s, { yarnId }); plain({ ...d, sizeCm: +(d.sizeCm * f).toFixed(1) }, `${s} ${yarnId} x ${f}`); }
  });
  it('takes every choice', () => {
    const b = animal('bear'), go = (over: Partial<AnimalDesign>) => plain({ ...b, ...over }, JSON.stringify(over));
    for (const ears of EARS) go({ ears });
    for (const muzzle of MUZZLES) go({ muzzle });
    for (const arms of ARMS) go({ arms });
    for (const legs of LEGS) go({ legs });
    for (const tail of TAILS) go({ tail });
    for (const e of EXTRAS) go({ extras: [e] });
    for (const posture of ['sitting', 'standing', 'fours'] as const) go({ posture });
    // where parts were once in each other's way
    for (const [s, over] of [['mouse', { extras: ['horns'] }], ['elephant', { extras: ['horns', 'tusks'] }], ['dragon', { extras: ['eyebumps'] }], ['bear', { posture: 'standing', extras: ['wings'], tail: 'thin' }], ['frog', { ears: 'big', muzzle: 'beak' }]] as [Species, Partial<AnimalDesign>][]) plain(animal(s, over), `${s} ${JSON.stringify(over)}`);
  });
  it('a part taken from another animal has the size it has there', () => {
    const b = animal('bear'), rounds = (d: AnimalDesign, name: string) => planAnimal(d).defs.find((x) => x.name === name)!.rounds.length;
    expect(rounds({ ...b, ears: 'long' }, 'Ear')).toBeGreaterThan(2 * rounds(b, 'Ear'));
    expect(rounds({ ...b, tail: 'long' }, 'Tail')).toBeGreaterThan(3 * rounds(b, 'Tail'));
    expect(rounds({ ...b, muzzle: 'trunk' }, 'Trunk')).toBeGreaterThan(2 * rounds(b, 'Muzzle'));
  });
  /** Every part's box on the finished animal: middle, lowest and highest corner (mm). */
  const boxes = (d: AnimalDesign) => {
    const { graph: g } = compiled(planAnimal(d).text), net = buildNetwork(g, paramsFor({ graph: g, meta: { params: 'dk-3_4.0mm' } } as never), simConfig), job = setupToy(net, simConfig, { stretch: 0.08 }, setupStuffing);
    job.run(Infinity);
    const X = job.positions(), of = (name: string) => {
      const P = g.pieces!.find((x) => x.name === name)!, ids = g.rounds.slice(P.firstRound, P.lastRound + 1).flatMap((r) => Array.from({ length: r.last - r.first + 1 }, (_, k) => r.first + k)), on = (k: number) => ids.map((q) => X[3 * q + k]);
      return { lo: [0, 1, 2].map((k) => Math.min(...on(k))), hi: [0, 1, 2].map((k) => Math.max(...on(k))), mid: [0, 1, 2].map((k) => on(k).reduce((a, b) => a + b, 0) / ids.length) };
    };
    return { of, names: g.pieces!.map((x) => x.name) };
  };
  it('the two of a pair stand alike in 3D, large pointed ears too', () => {
    for (const d of [animal('cat', { sizeCm: 27, proportions: { ...animal('cat').proportions, ears: 1.25 } }), animal('fox', { proportions: { ...animal('fox').proportions, ears: 1.35 } }), animal('mouse')]) {
      const { of, names } = boxes(d), pairs = names.filter((x) => x.startsWith('Left ')).map((x) => x.slice(5));
      expect(pairs.length).toBeGreaterThan(2);
      for (const x of pairs) { const l = of(`Left ${x}`), r = of(`Right ${x}`); for (const [a, b] of [[l.hi[0], -r.lo[0]], [l.lo[0], -r.hi[0]], [l.lo[1], r.lo[1]], [l.hi[1], r.hi[1]], [l.lo[2], r.lo[2]], [l.hi[2], r.hi[2]]]) expect(Math.abs(a - b), `${d.species} ${x}`).toBeLessThan(8); }
    }
  });
  it('the inside of an ear lies in its middle', () => {
    const { of } = boxes(animal('mouse'));
    for (const side of ['Left', 'Right']) { const ear = of(`${side} ear`).mid, disc = of(`${side} inner ear`).mid; expect(Math.hypot(ear[0] - disc[0], ear[2] - disc[2]), side).toBeLessThan(2); expect(disc[1], 'in front').toBeLessThan(ear[1]); }
  });
  it('large eyes and a large muzzle do not lie in each other: the eyes make room', () => {
    for (const [s, muzzle, eyes] of [['dragon', 1.15, 1.3], ['dragon', 1.35, 1.35], ['dog', 1.35, 1.35], ['bear', 1.35, 1.35]] as [Species, number, number][]) {
      const b = animal(s), { graph: g } = compiled(planAnimal({ ...b, proportions: { ...b.proportions, muzzle, eyes } }).text), net = buildNetwork(g, paramsFor({ graph: g, meta: { params: 'dk-3_4.0mm' } } as never), simConfig);
      const job = setupToy(net, simConfig, { stretch: 0.08 }, setupStuffing); job.run(Infinity);
      const X = job.positions(), M = g.pieces!.find((x) => x.name === 'Muzzle')!, eye = job.report().toy!.details.filter((x) => x.kind === 'eye').flatMap((x) => x.lines.map((l) => ({ at: l[0].at, r: x.mm! / 2 })));
      expect(eye.length).toBe(2);
      for (const e of eye) for (let r = M.firstRound; r <= M.lastRound; r++) for (let i = g.rounds[r].first; i <= g.rounds[r].last; i++) expect(Math.hypot(X[3 * i] - e.at[0], X[3 * i + 1] - e.at[1], X[3 * i + 2] - e.at[2]) - e.r, `${s} ${muzzle} ${eyes}`).toBeGreaterThan(-1.5);
    }
  });
  it('the inside of an ear lies within the ear, for every ear that shows one', () => {
    for (const s of ['bear', 'bunny', 'cat', 'fox', 'mouse', 'elephant'] as Species[]) for (const ears of ['round', 'pointed', 'long', 'big', 'side'] as const) for (const size of [0.8, 1, 1.3]) {
      const b = animal(s, { ears }), p = planAnimal({ ...b, extras: [...new Set([...b.extras, 'innerears' as const])], proportions: { ...b.proportions, ears: size } });
      const of = (name: string) => p.defs.find((x) => x.name === name)!, { width: w, height: h } = stitchParam(p.params, 'sc'), ear = of('Ear').rounds, r = of('Inner ear').rounds.length * h;
      const at = p.sewing.map((l) => /^sew .*inner ear.* laid flat.*\bRnd (\d+)/i.exec(l.text)).find(Boolean)!, mid = Number(at[1]);
      // half a round to spare at the smallest, for a disc has whole rounds
      ear.forEach((q, i) => expect(Math.sqrt(((q.count * w) / 4) ** 2 + ((i + 1 - mid) * h) ** 2) + 0.5 * h, `${s} ${ears} ${size}, Rnd ${i + 1}`).toBeGreaterThan(r));
    }
  });
  it('ears that hang down are in the colour of the animal; only the dog\u2019s own and a sheep\u2019s are in the darker one', () => {
    const inks = (s: Species) => planAnimal(animal(s, { ears: 'floppy' })).defs.find((d) => d.name === 'Ear')!.rounds.map((r) => r.role);
    for (const s of ['bear', 'bunny', 'cat', 'pig'] as Species[]) expect(new Set(inks(s)), s).toEqual(new Set(['main']));
    for (const s of ['dog', 'sheep'] as Species[]) expect(new Set(inks(s)), s).toEqual(new Set(['dark']));
  });
  it('mixes without parts in each other’s way', () => {
    let s = 7;
    const rnd = () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 2 ** 32; }, one = <T>(a: readonly T[]) => a[Math.floor(rnd() * a.length)];
    for (let k = 0; k < 60; k++) {
      const b = animal(one(SPECIES)), low = b.posture === 'low' || b.posture === 'arms';
      const d = { ...b, posture: low ? b.posture : one(['sitting', 'standing', 'fours'] as const), ears: one(EARS), muzzle: one(MUZZLES), arms: one(ARMS), legs: one(LEGS), tail: one(TAILS), extras: EXTRAS.filter(() => rnd() < 0.3), onePiece: rnd() < 0.3 };
      const p = planAnimal(d), c = compilePattern(p.text);
      expect(c.diagnostics.map((x) => x.message), `${d.species} ${d.posture} ${d.ears} ${d.muzzle} ${d.arms} ${d.legs} ${d.tail} ${d.extras.join('+')}`).toEqual([]);
      expect(Math.abs(p.heightCm / d.sizeCm - 1)).toBeLessThan(0.06);
    }
  });
  it('follows its proportions', () => {
    const b = animal('bear'), most = (d: AnimalDesign, name: string) => Math.max(...planAnimal(d).defs.find((x) => x.name === name)!.rounds.map((r) => r.count));
    expect(most({ ...b, proportions: { ...b.proportions, head: 1.3 } }, 'Head')).toBeGreaterThan(most(b, 'Head'));
    expect(most({ ...b, proportions: { ...b.proportions, body: 1.3 } }, 'Body')).toBeGreaterThan(most(b, 'Body'));
    const rounds = (d: AnimalDesign, name: string) => planAnimal(d).defs.find((x) => x.name === name)!.rounds.length;
    expect(rounds({ ...b, proportions: { ...b.proportions, arms: 1.5 } }, 'Arm')).toBeGreaterThan(rounds(b, 'Arm') + 3);
  });
  it('can have head and body in one piece', () => {
    const p = plain(animal('bear', { onePiece: true }), 'one piece');
    expect(p.defs.map((d) => d.name)).not.toContain('Head');
    expect(p.text).toContain('# The head begins here.');
    expect(p.sewing.some((l) => l.text.startsWith('sew Left ear to Body: flat'))).toBe(true);
  });
  it('leaves out what cannot be together, and says so', () => {
    const p = planAnimal(animal('bear', { extras: ['tusks'] }));
    expect(p.warnings.join()).toContain('Tusks go beside a trunk');
    expect(p.text).not.toContain('Tusk');
    const names = (d: AnimalDesign) => planAnimal(d).defs.map((x) => x.name);
    expect(names(animal('frog', { extras: ['eyebumps', 'horns', 'eyepatches'] }))).not.toContain('Horn');
    expect(names(animal('octopus', { muzzle: 'beak' }))).not.toContain('Beak');
    expect(names(animal('sheep', { extras: ['wool', 'spikes'] }))).not.toContain('Spike');
    expect(names(animal('whale', { tail: 'ball' }))).toContain('Fluke');
    expect(names(animal('bear', { tail: 'fluke' }))).not.toContain('Fluke');
    expect(() => planAnimal(animal('bear', { sizeCm: 200 }))).toThrow(AnimalError);
    expect(() => planAnimal(animal('bear', { posture: 'low' }))).toThrow(/made close to the ground/);
    expect(() => planAnimal(animal('whale', { posture: 'sitting' }))).toThrow(/does not sit or stand/);
  });
  it('works from the person’s own gauge', () => {
    const p = plain(animal('bear', { gauge: { stitches: 24, rows: 26 } }), 'gauge');
    expect(p.text).toContain('Gauge 24 sts x 26 rounds = 10 cm in sc before stuffing (your own)');
    expect(p.stitches).toBeGreaterThan(PLANS.get('bear')!.stitches * 1.2);
  });
});

describe('shapes', () => {
  const params = paramsFor(undefined);
  it('a pressed ear is as wide as asked: half its stitches', () => {
    const c = flatCounts(50, () => 39, params);
    expect(c).toHaveLength(8);
    expect(c.slice(-3)).toEqual([12, 12, 12]);
    expect(pointCounts(50, 39, params)[0]).toBe(4);
    const p = pointCounts(50, 39, params);
    p.slice(1).forEach((n, k) => expect(n).toBeGreaterThanOrEqual(p[k]));
    expect(discCounts(25, params)).toEqual([6, 12, 18, 24]);
  });
  it('a head ends in the neck asked for', () => { for (const end of [12, 18, 24, 30]) { const c = solidCounts(eggDown(50, 95, (end * 6.5 * 1.08) / (2 * Math.PI)), params, { end }); expect(c[c.length - 1]).toBe(end); expect(Math.min(...c.slice(8))).toBeGreaterThanOrEqual(end); } });
  it('the quick outline is the solved shape, to a few millimetres', () => {
    for (const [s, name] of [['bear', 'Head'], ['frog', 'Head'], ['whale', 'Body'], ['bear', 'Leg']] as const) {
      const p = PLANS.get(s)!, d = p.defs.find((x) => x.name === name)!, text = `notation: 2\nparams: dk-3_4.0mm\n${d.rounds.map((r, k) => `Rnd ${k + 1}: ${r.text}. (${r.count})`).join('\n')}\n`;
      const g = compilePattern(text).pattern!.graph, q = puffed(ringsOf(g, { firstRound: 0, lastRound: g.rounds.length - 1 }, p.params)), j = setupStuffing(buildNetwork(g, p.params, simConfig), simConfig, { stretch: 0.08, sewn: true, mu: 0 });
      j.run(Infinity);
      const r = j.report(), z = q.map((v) => v.z);
      expect(Math.abs(Math.max(...z) - Math.min(0, ...z) - r.height), `${s} ${name} height`).toBeLessThan(5);
      expect(Math.abs(2 * Math.max(...q.map((v) => v.r)) - r.width), `${s} ${name} width`).toBeLessThan(3);
    }
  });
});

describe('in the chart', () => {
  for (const s of ['bear', 'sheep', 'penguin', 'dragon', 'octopus'] as const) it(`${s}: every part drawn true, side by side, its closing half next to it`, () => {
    const g = compiled(PLANS.get(s)!.text).graph, L = layoutChart(g, PLANS.get(s)!.params);
    expect(chartFaults(L, g)).toEqual([]);
    expect(L.project!.problems).toEqual([]);
    const box = L.project!.pieces.map((P) => { const n = L.nodes.slice(P.firstNode, P.lastNode + 1), x = n.map((q) => q.x), y = n.map((q) => q.y); return { name: P.name, x0: Math.min(...x), x1: Math.max(...x), y0: Math.min(...y), y1: Math.max(...y) }; });
    box.forEach((a, i) => box.slice(i + 1).forEach((b) => expect(a.x1 + 1 < b.x0 || b.x1 + 1 < a.x0 || a.y1 + 1 < b.y0 || b.y1 + 1 < a.y0, `${a.name} and ${b.name}`).toBe(true)));
    // an ear worked in two halves is not "almost 3-fold"
    expect(analyzeSymmetry(g)).toMatchObject({ defects: [], sewn: true });
  });
});

describe('in the Stuffed view', () => {
  for (const [s, over] of [['bear', {}], ['pig', {}], ['bunny', { sizeCm: 14 }], ['whale', {}], ['cat', { posture: 'fours', sizeCm: 16 }]] as [Species, Partial<AnimalDesign>][]) {
    it(`${s} ${over.posture ?? ''}: as tall as asked, on its feet, no part inside another, both sides alike`, () => {
      const d = animal(s, over), g = compiled(planAnimal(d).text).graph, net = buildNetwork(g, paramsFor({ meta: { title: '', params: d.yarnId } } as never), simConfig), j = setupToy(net, simConfig, { stretch: 0.08 }, setupStuffing);
      j.run(Infinity);
      const X = j.positions(), r = j.report(), P = g.pieces!, low = (q: (typeof P)[number]) => { let m = Infinity; for (let i = q.firstNode; i <= q.lastNode; i++) m = Math.min(m, X[3 * i + 2]); return m; };
      expect(r.leftOut).toEqual([]);
      expect(r.crossings).toBe(0);
      expect(r.toy!.buried).toEqual([]);
      const top = Math.max(...P.filter((q) => q.name === 'Head' || (LOW.includes(s) && q.name === 'Body')).map((q) => { let m = 0; for (let i = q.firstNode; i <= q.lastNode; i++) m = Math.max(m, X[3 * i + 2]); return m; }));
      expect(Math.abs(top / 10 / d.sizeCm - 1)).toBeLessThan(0.07);
      // sitting: seat and legs on the table; on four legs: all four feet
      const feet = P.filter((q) => /leg$/.test(q.name)).map(low);
      for (const f of feet) expect(f).toBeLessThan(4);
      if (d.posture === 'sitting') expect(low(P.find((q) => q.name === 'Body')!)).toBeLessThan(9);
      const mid = (q: (typeof P)[number]) => { const m = [0, 0, 0]; for (let i = q.firstNode; i <= q.lastNode; i++) for (let k = 0; k < 3; k++) m[k] += X[3 * i + k] / (q.lastNode - q.firstNode + 1); return m; };
      for (const q of P) if (q.name.startsWith('Left ')) {
        const a = mid(q), b = mid(P.find((x) => x.name === q.name.replace('Left', 'Right'))!);
        expect(Math.hypot(a[0] + b[0], a[1] - b[1], a[2] - b[2]), q.name).toBeLessThan(7);
        expect(a[0]).toBeGreaterThan(b[0]);
      }
      // the face looks at the viewer
      const eyes = r.toy!.details.find((x) => x.kind === 'eye')!;
      for (const l of eyes.lines) expect(l[0].out[1]).toBeLessThan(-0.45);
    });
  }
});
