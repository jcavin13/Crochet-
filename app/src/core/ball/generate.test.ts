import { describe, expect, it } from 'vitest';
import { drawBall, randomOf } from './generate';
import { BALL_GENERATOR_VERSION, ballFaults, BALL_STYLES, IDEAS, planBall, randomBall, randomPlan, sketchBall, WAYS, type BallKeep, type BallPlan } from './index';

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
  // Until the page is released, new ideas may change what a seed draws: record these once more then, with
  //   npx vitest run src/core/ball/generate.test.ts -u
  // After that a change here means that other balls are drawn: undo it, or give the generator its next number.
  it('version 1: same seed, same text, for ever: golden hashes', () => {
    expect(BALL_GENERATOR_VERSION).toBe(1);
    expect(seeds.map((s) => `${s} ${fnv1a(plans.get(s)!.text)}`)).toMatchInlineSnapshot(`
      [
        "1 50e23ceb",
        "2 848581db",
        "3 f3895020",
        "4 56a22caa",
        "5 3643ff5d",
        "6 1ddf8265",
        "7 8f640e51",
        "8 745d9ce3",
        "9 e7e140b2",
        "10 b76dc604",
      ]
    `);
  });
  it('version 1, with choices kept: golden hashes', () => {
    const kept: BallKeep[] = [{ construction: 'spiral', diameterCm: 8 }, { construction: 'one-piece', order: 8, diameterCm: 7 }, { idea: 'scales', threadId: 'fingering-1_2.75mm', diameterCm: 10 }];
    expect(kept.map((k) => [21, 22].map((s) => fnv1a(randomPlan(s, k).text)))).toMatchInlineSnapshot(`
      [
        [
          "81298c7f",
          "320d032c",
        ],
        [
          "b7db44af",
          "b9edc68c",
        ],
        [
          "96d824c4",
          "05932775",
        ],
      ]
    `);
  });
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
  });
});
