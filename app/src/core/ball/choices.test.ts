import { describe, expect, it } from 'vitest';
import { BALL_STYLES, ballStyle, ballThreads, CONSTRUCTIONS, formsOf, IDEAS, ideasOf, leastOf, liesWell, mostOf, nearBy, nearestGood, ordersOf, planBall, SIZES, SIZE_STEP, sketchBall, STRAINED, WAYS, withChoice, type BallDesign } from './index';

const base = BALL_STYLES[0].design, T10 = 'thread-10_1.5mm', FINE = 'fingering-1_2.75mm';
describe('what goes with what', () => {
  it('every idea has a way, repeats and names for its variants, and everything offered is accepted by the designer', () => {
    for (const idea of IDEAS) for (const way of WAYS[idea]) {
      expect(ideasOf(way)).toContain(idea); expect(ordersOf(idea, way).length, idea).toBeGreaterThan(2);
      expect(new Set(formsOf(idea)).size).toBe(formsOf(idea).length); expect(formsOf(idea).length).not.toBe(1);
      const d = withChoice({ ...base, idea, construction: way }, { diameterCm: 9 });
      expect(d).toMatchObject({ idea, construction: way, diameterCm: 9 }); expect(ordersOf(idea, way)).toContain(d.order);
    }
    // the numbers at the ends are not refused as such
    for (const [idea, way] of [['star', 'halves'], ['net', 'spiral'], ['ribbon', 'spiral']] as const) for (const order of [ordersOf(idea, way)[0], ordersOf(idea, way).at(-1)!]) expect(sketchBall({ ...base, idea, construction: way, order, diameterCm: 8 }).design.order).toBe(order);
  });
  it('a change puts right what no longer goes with it, and nothing else', () => {
    const star: BallDesign = { ...base, picots: true };
    expect(withChoice(star, { construction: 'spiral' })).toMatchObject({ construction: 'spiral', idea: 'net', diameterCm: 9 });
    expect(withChoice(star, { construction: 'spiral' }).picots).toBeUndefined();
    expect(ordersOf('net', 'spiral')).toContain(withChoice(star, { construction: 'spiral' }).order);
    const net = withChoice(star, { construction: 'spiral' });
    expect(withChoice(net, { idea: 'scales' })).toMatchObject({ idea: 'scales', construction: 'halves' }); expect(withChoice(net, { idea: 'scales' }).order).toBeLessThanOrEqual(12);
    expect(withChoice({ ...star, idea: 'scales', form: 1 }, { idea: 'puffs' }).form).toBeUndefined(); expect(withChoice({ ...star, idea: 'scales' }, { form: 1 }).form).toBe(1); expect(withChoice({ ...star, idea: 'scales', form: 1 }, { form: 0 }).form).toBeUndefined();
    expect(withChoice(star, { order: 7 })).toEqual({ ...star, order: 7 });
    expect(withChoice(star, { diameterCm: 99 }).diameterCm).toBe(SIZES.most); expect(withChoice(star, { diameterCm: 7.13 }).diameterCm).toBe(7.25);
  });
  it('a pineapple needs a ball with room for it: smaller ones are not offered, and would not work', () => {
    const d = withChoice(base, { idea: 'pineapple', diameterCm: 5 });
    expect(d.diameterCm).toBe(leastOf('pineapple', T10)); expect(leastOf('pineapple', T10)).toBe(8); expect(leastOf('star', T10)).toBe(SIZES.least);
    expect(() => sketchBall({ ...d, diameterCm: 6 })).toThrow(); for (const order of [6, 9, 12]) expect(sketchBall({ ...d, order }).rounds.length).toBeGreaterThan(8);
  });
  it('where the rounds do not divide at a size, the nearest that does is taken, and the plan says what it comes out at', () => {
    for (const [idea, construction, order] of [['star', 'one-piece', 12], ['star', 'one-piece', 9]] as const) {
      const p = sketchBall({ ...base, idea, construction, order, diameterCm: 12 });
      expect(p.design.diameterCm, `${idea} ${order}`).toBe(12); expect(p.offPct, `${idea} ${order}`).toBeCloseTo(100 * (p.finishedCm / 12 - 1), 6); expect(p.offPct, `${idea} ${order}`).toBeLessThan(-0.5); expect(p.offPct, `${idea} ${order}`).toBeGreaterThan(-9);
      expect(p.warnings.some((w) => /comes out at about/.test(w)), `${idea} ${order}`).toBe(Math.abs(p.offPct) > 5);
    }
  });
  it('the largest and smallest balls: what an idea or a thread does not reach is not offered', () => {
    expect(mostOf('puffs', T10)).toBe(10); expect(withChoice(base, { idea: 'puffs', diameterCm: 12 }).diameterCm).toBe(10); expect(mostOf('star', T10)).toBe(SIZES.most);
    expect(() => sketchBall({ ...base, idea: 'puffs', order: 9, diameterCm: 12 })).toThrow(); expect(sketchBall({ ...base, idea: 'puffs', order: 9, diameterCm: 10 }).rounds.length).toBeGreaterThan(8);
    // stitches half as wide again need a ball half as large again
    expect([leastOf('star', FINE), leastOf('pineapple', FINE), mostOf('puffs', FINE)]).toEqual([7.5, 12, 12]); expect(withChoice({ ...base, diameterCm: 6 }, { threadId: FINE }).diameterCm).toBe(7.5);
    for (const order of [6, 9, 12]) { expect(() => sketchBall({ ...base, threadId: FINE, order, diameterCm: 5 }), `${order}`).toThrow(); expect(sketchBall({ ...base, threadId: FINE, order, diameterCm: 7.5 }).rounds.length, `${order}`).toBeGreaterThan(5); }
  });
  it('threads: thin ones only, those with stitch sizes', () => {
    expect(ballThreads().map((t) => t.id)).toContain('thread-10_1.5mm'); for (const t of ballThreads()) expect(t.stitches.sc.width).toBeLessThan(4);
  });
  it('near by: a little larger or smaller first, then repeats that suit the idea; each once, all of them possible choices', () => {
    const d = withChoice(base, { order: 12 }), near = nearBy(d);
    expect(near.slice(0, 2).map((x) => x.diameterCm)).toEqual([9 + SIZE_STEP, 9 - SIZE_STEP]);
    expect(near.slice(2, 4).map((x) => [x.diameterCm, x.order])).toEqual([[9, 8], [9, 7]]);
    expect(new Set(near.map((x) => JSON.stringify(x))).size).toBe(near.length); expect(near).not.toContainEqual(d);
    for (const s of BALL_STYLES) for (const x of nearBy(s.design)) { expect(withChoice(x, {})).toEqual(x); expect(CONSTRUCTIONS).toContain(x.construction); expect(x.idea).toBe(s.design.idea); }
  });
  it('a round right at a limit is not named, but the planner knows of it', () => {
    // squeezed by 2.0 to 2.1 %, from wherever the settling starts; the limit is 2 %
    const b = planBall(ballStyle('merry-go-round')!.design).balloon!; expect(b).toMatchObject({ narrow: [], full: [], atLimit: [7] }); expect(planBall(base).balloon!.atLimit).toBeUndefined();
  });
  it('one place pulled much harder than the rest: the ball does not lie well, says where, and another draft is taken where there is one', () => {
    // slanting bands in halves, where an sc at the join hangs between two long loops
    const swirl = { ...base, idea: 'swirl', construction: 'halves', form: 1 } as const, p = planBall({ ...swirl, order: 7, diameterCm: 10 });
    expect(p.balloon).toMatchObject({ narrow: [], full: [] }); expect(p.balloon!.worst).toBeGreaterThan(STRAINED); expect(p.balloon!.strained).toBe(p.rounds.length); expect(liesWell(p)).toBe(false); expect(p.warnings).toContain(`In round ${p.rounds.length} one place will be pulled much harder than the rest.`); expect(p.text).not.toMatch(/much harder/);
    const q = planBall({ ...swirl, order: 6, diameterCm: 8.5 }); expect(q.balloon!.worst).toBeLessThan(STRAINED); expect(q.balloon!.strained).toBeUndefined(); expect(liesWell(q)).toBe(true); // (72 % before)
  });
  it('the nearest that lies well: from a star with twelve repeats, too full at 9 cm and a little more or less, to one with fewer', () => {
    const d = withChoice(base, { order: 12 }), was = planBall(d);
    expect(liesWell(was)).toBe(false);
    const p = nearestGood(d)!;
    expect(liesWell(p)).toBe(true); expect(p.design).toMatchObject({ idea: 'star', construction: 'halves' }); expect(p.design.order).toBeLessThan(12);
    // out of time: nothing, rather than a wait without end
    let t = 0; expect(nearestGood(d, 5, () => (t += 10))).toBeNull();
  });
});
