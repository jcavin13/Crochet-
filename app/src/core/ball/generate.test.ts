import { describe, expect, it } from 'vitest';
import { ballFaults, BALL_STYLES, planBall, randomBall, type BallPlan } from './index';

describe('Surprise me', () => {
  const seeds = Array.from({ length: 24 }, (_, k) => k + 1);
  it('the same seed gives the same ball, another seed another', () => {
    const text = (s: number) => planBall(randomBall(s)).text;
    expect(text(3)).toBe(text(3));
    expect(new Set([2, 3, 6, 8, 12, 13, 17, 19].map(text)).size).toBe(8);
  });
  it('every draw may be shown', () => {
    const drawn = seeds.map((s) => randomBall(s));
    drawn.forEach((d, k) => expect(ballFaults(planBall(d)), `seed ${seeds[k]}: ${d.idea} ${d.construction} ${d.order}`).toEqual([]));
    expect(new Set(drawn.map((d) => d.idea)).size).toBeGreaterThanOrEqual(6);
    expect(new Set(drawn.map((d) => d.construction)).size).toBe(3);
  });
  it('keeps what the person has settled', () => {
    for (const s of [1, 2, 3, 4]) {
      expect(randomBall(s, { diameterCm: 7 }).diameterCm).toBe(7);
      expect(randomBall(s, { construction: 'spiral' }).construction).toBe('spiral');
      expect(randomBall(s, { construction: 'one-piece', order: 8 })).toMatchObject({ construction: 'one-piece', order: 8 });
      expect(randomBall(s, { idea: 'wheel' }).idea).toBe('wheel');
      expect(randomBall(s, { color: { name: 'Sky', hex: '#88bbee' } }).color.name).toBe('Sky');
    }
  });
});

describe('what is turned down', () => {
  const good = planBall(BALL_STYLES[0].design);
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
  it('a round pulled tight', () => expect(but((p) => { p.warnings = ['Round 4 will be pulled tight on the balloon.']; })).toEqual(['tight']));
});
