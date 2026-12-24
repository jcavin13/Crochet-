import { describe, expect, it } from 'vitest';
import { drawBall, randomOf } from './generate';
import { BALL_GENERATOR_VERSION, ballFaults, BALL_STYLES, ballStyle, CONSTRUCTIONS, IDEAS, leastOf, mostOf, planBall, randomBall, randomPlan, sketchBall, TWO_COLOURS, WAYS, type BallKeep, type BallPlan } from './index';

/** FNV-1a (32 bit), as in the hat generator's tests. */
function fnv1a(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); }
  return (h >>> 0).toString(16).padStart(8, '0');
}

describe('Surprise me', () => {
  const seeds = Array.from({ length: 10 }, (_, k) => k + 1), plans = new Map(seeds.map((s) => [s, randomPlan(s)]));
  it('the same seed gives the same ball, another seed another', () => {
    expect(randomPlan(3).text).toBe(plans.get(3)!.text);
    expect(planBall(plans.get(3)!.design).text).toBe(plans.get(3)!.text);
    expect(new Set([...plans.values()].map((p) => p.text)).size).toBe(seeds.length);
  });
  // Released 2026-12-24. A change here means that other balls are drawn: undo it, or give the generator its next number.
  it('version 1: same seed, same text, for ever: golden hashes', () => {
    expect(BALL_GENERATOR_VERSION).toBe(1);
    expect(seeds.map((s) => `${s} ${fnv1a(plans.get(s)!.text)}`)).toMatchInlineSnapshot(`
      [
        "1 236dbe02",
        "2 3f24c50a",
        "3 a66a389e",
        "4 c8253ccb",
        "5 e3dffdf4",
        "6 faec1ffc",
        "7 3bf69be1",
        "8 3551df22",
        "9 b6ace4e5",
        "10 71946867",
      ]
    `);
  });
  it('version 1, with choices kept: golden hashes', () => {
    const kept: BallKeep[] = [{ construction: 'spiral', diameterCm: 8 }, { construction: 'one-piece', order: 8, diameterCm: 7 }, { idea: 'scales', threadId: 'fingering-1_2.75mm', diameterCm: 10 }, { second: { name: 'Plum', hex: '#7b4a68' } }];
    expect(kept.map((k) => [21, 22].map((s) => fnv1a(randomPlan(s, k).text)))).toMatchInlineSnapshot(`
      [
        [
          "0ef0a6b5",
          "dc5d7b96",
        ],
        [
          "aa3601c7",
          "50bae6a4",
        ],
        [
          "5a9f900e",
          "be60b1af",
        ],
        [
          "2c9896d2",
          "7734dd5e",
        ],
      ]
    `);
  }, 300_000); // eight balls, some after many draws: a minute on a loaded machine
  it('the same ball in every browser: sines and logarithms that differ in the last digit change nothing, not even the size', () => {
    // (as between Node 22 and Chromium 158, which once drew two balls for seed 12 and for Ric-rac)
    const names = ['sin', 'cos', 'tan', 'asin', 'acos', 'atan2', 'exp', 'log', 'cbrt', 'hypot'] as const, real = Object.fromEntries(names.map((n) => [n, Math[n]])) as Record<string, (...x: number[]) => number>;
    const work = () => [planBall(ballStyle('ric-rac')!.design), planBall(ballStyle('first-frost')!.design), randomPlan(12)].map((p) => [p.text, p.finishedCm, p.balloon!.worst, ...p.balloon!.stretch]);
    const here = work(); let k = 0, changed = 0;
    try {
      for (const n of names) (Math as unknown as Record<string, unknown>)[n] = (...x: number[]) => { const v = real[n](...x); if (++k % 3) return v; changed++; return v * (1 + (k % 2 ? 1 : -1) * 2 ** -52); };
      expect(work()).toEqual(here);
    } finally { for (const n of names) (Math as unknown as Record<string, unknown>)[n] = real[n]; }
    expect(changed).toBeGreaterThan(1000);
  }, 300_000);
  it('every draw may be shown', () => {
    const drawn = seeds.map((s) => plans.get(s)!.design);
    drawn.forEach((d, k) => expect(ballFaults(plans.get(seeds[k])!), `seed ${seeds[k]}: ${d.idea} ${d.construction} ${d.order}`).toEqual([]));
    expect(new Set(drawn.map((d) => d.idea)).size).toBeGreaterThanOrEqual(5);
  });
  it('draws every construction and every idea, each only the way it can be made', () => {
    const drawn = Array.from({ length: 200 }, (_, k) => drawBall(randomOf(k + 1), k + 1)), share = (c: string) => drawn.filter((d) => d.construction === c).length / drawn.length;
    for (const c of ['halves', 'one-piece', 'spiral']) expect(share(c), c).toBeGreaterThan(0.1);
    expect(new Set(drawn.map((d) => d.idea))).toEqual(new Set(IDEAS));
    for (const d of drawn) expect(WAYS[d.idea], `${d.idea} ${d.construction}`).toContain(d.construction);
  });
  it('a size that is drawn is one there is room for, whatever idea and thread are settled; and at a settled size only ideas that have room are drawn', () => {
    const many = Array.from({ length: 60 }, (_, k) => k + 1), FINE = 'fingering-1_2.75mm', T10 = 'thread-10_1.5mm';
    const sizes = new Set<number>();
    for (const idea of [undefined, ...IDEAS]) for (const threadId of [undefined, FINE]) for (const s of many) {
      const d = drawBall(randomOf(s), s, { ...(idea ? { idea } : {}), ...(threadId ? { threadId } : {}) }), name = `${idea} ${threadId} ${s}`; sizes.add(d.diameterCm);
      expect(d.diameterCm, name).toBeGreaterThanOrEqual(leastOf(d.idea, threadId ?? T10)); expect(d.diameterCm, name).toBeLessThanOrEqual(mostOf(d.idea, threadId ?? T10));
    }
    expect(sizes.size).toBeGreaterThan(8);
    for (const diameterCm of [5, 6, 8, 12]) for (const s of many) { const d = drawBall(randomOf(s), s, { diameterCm }); expect(d.diameterCm).toBe(diameterCm); expect(diameterCm, `${d.idea} ${s}`).toBeGreaterThanOrEqual(leastOf(d.idea, T10)); expect(diameterCm, `${d.idea} ${s}`).toBeLessThanOrEqual(mostOf(d.idea, T10)); }
  });
  it('a second colour that is settled is seen in every ball that can have one; without it some have two and some one', () => {
    const second = { name: 'Plum', hex: '#7b4a68' }, many = Array.from({ length: 80 }, (_, k) => k + 1);
    for (const construction of [undefined, ...CONSTRUCTIONS]) for (const s of many) {
      const d = drawBall(randomOf(s), s, { second, ...(construction ? { construction } : {}) });
      if (construction === 'spiral') expect(d.second).toBeUndefined(); else { expect(d.second, `${construction} ${s}`).toEqual(second); expect(TWO_COLOURS).toContain(d.idea); }
    }
    const free = many.map((s) => drawBall(randomOf(s), s)), can = free.filter((d) => TWO_COLOURS.includes(d.idea)); expect(can.some((d) => d.second) && can.some((d) => !d.second)).toBe(true);
    for (const d of free) { if (d.second) expect(TWO_COLOURS).toContain(d.idea); if (d.idea === 'stripes') expect(d.second).toBeDefined(); }
  });
  it('keeps what the person has settled', () => {
    for (const s of [2]) {
      expect(randomBall(s, { construction: 'spiral', diameterCm: 7 })).toMatchObject({ construction: 'spiral', diameterCm: 7 });
      expect(randomBall(s, { construction: 'one-piece', order: 8, color: { name: 'Sky', hex: '#88bbee' } })).toMatchObject({ construction: 'one-piece', order: 8, color: { name: 'Sky' } });
      expect(randomBall(s, { idea: 'wheel' }).idea).toBe('wheel');
    }
  });
});

describe('what is turned down', () => {
  const good = sketchBall(BALL_STYLES[0].design);
  const but = (f: (p: BallPlan) => void): string[] => { const p: BallPlan = { ...good, rounds: good.rounds.map((r) => ({ ...r, tier: { ...r.tier, spots: r.tier.spots.map((x) => ({ ...x })) } })), warnings: [] }; f(p); return ballFaults(p); };
  const net = (p: BallPlan, from: number, to: number) => { for (const r of p.rounds.slice(from, to)) r.tier.spots = r.tier.spots.map((x) => (x.e.kind === 'st' ? { ...x, e: { kind: 'st', type: 'sc' } } : x)); };
  it('a good ball has no faults', () => expect(but(() => {})).toEqual([]));
  it('a ball of another size', () => expect(but((p) => { p.offPct = 6; })).toEqual(['size']));
  it('a round too wide or too crowded', () => {
    expect(but((p) => { p.rounds[5].tier.width = 2 * p.rounds[5].tier.arc; })).toEqual(['ruffled']);
    expect(but((p) => { p.rounds[5].tier.crowd = 0.5; })).toEqual(['crowded']);
  });
  it('nothing but net, or a wide belt of it', () => {
    expect(but((p) => net(p, 6, 11))).toEqual(['empty']);
    expect(but((p) => net(p, 0, 99))).toEqual(['empty', 'dull']);
  });
  it('hardly a hole', () => expect(but((p) => { for (const r of p.rounds) r.tier.spots = r.tier.spots.map((x) => ({ ...x, e: { kind: 'st', type: 'dc' } })); })).toEqual(['heavy']));
  it('loops that hang off', () => expect(but((p) => { const x = p.rounds[8].tier.spots.find((s) => s.e.kind === 'sp')!; x.e = { kind: 'sp', len: 11 }; })).toEqual(['long loops']));
  it('a round that does not lie well on the balloon', () => {
    expect(but((p) => { p.warnings = ['Round 4 will be pulled tight on the balloon.']; })).toEqual(['tight']);
    expect(but((p) => { p.warnings = ['Rounds 4, 5 will lie a little full on the balloon.']; })).toEqual(['full']);
    expect(but((p) => { p.warnings = ['In round 12 one place will be pulled much harder than the rest.']; })).toEqual(['strained']);
  });
});
