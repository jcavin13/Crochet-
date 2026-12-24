import { describe, expect, it } from 'vitest';
import { BALL_STYLES, inksAt, sketchBall, type BallRound } from '@/core/ball';
import { drawBall } from './drawing';

const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
describe('the quick drawing', () => {
  it('every design: lines on the ball and nowhere else, top and bottom, and never a wrong number', () => {
    for (const s of BALL_STYLES) {
      const D = drawBall(sketchBall(s.design)), all = D.threads.map(({ lines: l }) => l.near + l.rim + l.thick + l.thickRim).join(''), xy = numbers(all);
      expect(all, s.id).not.toMatch(/NaN|Infinity|undefined/); expect(xy.length, s.id).toBeGreaterThan(1000);
      const ends = [...all.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
      for (const [x, y] of ends) expect(Math.hypot(x, y), s.id).toBeLessThan(51.5);
      for (const side of [ends.map(([, y]) => -y), ends.map(([, y]) => y), ends.map(([x]) => x), ends.map(([x]) => -x)]) expect(Math.max(...side), s.id).toBeGreaterThan(44);
      expect(D.w).toBeGreaterThan(0.3); expect(D.w).toBeLessThan(1.5);
    }
  });
  it('puffs are drawn thick, and other designs have none', () => {
    const of = (id: string) => drawBall(sketchBall(BALL_STYLES.find((s) => s.id === id)!.design));
    expect(of('mistletoe').threads[0].lines.thick.length).toBeGreaterThan(200); expect(of('one-thread').threads[0].lines.thick).toBe('');
  });
  it('stripes within a round: both colours, side by side in every round, as many lines as in one', () => {
    for (const id of ['candy-cane', 'ric-rac']) {
      const p = sketchBall(BALL_STYLES.find((s) => s.id === id)!.design), D = drawBall(p), [a, b] = D.threads.map((t) => Object.values(t.lines).join('').split('M').length - 1);
      expect(D.threads.map((t) => t.mark), id).toEqual(['A', 'B']); expect(Math.min(a, b) / Math.max(a, b), id).toBeGreaterThan(0.7);
      // each stitch is drawn in the colour the written round works it in
      for (const r of p.rounds.slice(0, -1)) {
        const ink = inksAt(r), sts = r.tier.spots.map((x, k) => (x.e.kind === 'st' ? ink[k] : '')).join(''); expect(sts, `${id} ${r.n}`).toMatch(/^(A+B+A*|B+A+B*)$/);
        expect(r.text.includes('change to B') && r.text.includes('change to A'), `${id} ${r.n}`).toBe(true);
      }
    }
    // whole rounds by turns
    const p = sketchBall(BALL_STYLES.find((s) => s.id === 'red-roofs')!.design); expect(new Set(p.rounds.map((r) => new Set(inksAt(r)).size))).toEqual(new Set([1])); expect(drawBall(p).threads).toHaveLength(2);
  });
  it('chains written one after another are one loop, in the colour of the stitch before them', () => {
    const dc = (ink: 'A' | 'B') => ({ k: 'into', place: { to: 'st' }, items: [{ k: 'st', s: { t: 'dc' }, n: 1 }], ink }), round = { ops: [dc('B'), { k: 'ch', n: 2, ink: 'B' }, { k: 'ch', n: 1, ink: 'B' }, dc('A')], tier: { spots: ['st', 'sp', 'st'].map((kind) => ({ e: { kind } })) } } as unknown as BallRound;
    expect(inksAt(round)).toEqual(['B', 'B', 'A']); expect(inksAt({ ...round, ops: round.ops.map(({ ...o }) => { delete (o as { ink?: string }).ink; return o; }), ink: 'B' })).toEqual(['B', 'B', 'B']);
  });
  it('a round worked with a second thread is drawn with it; a ball of one colour has one', () => {
    const p = sketchBall(BALL_STYLES[0].design), one = drawBall(p), two = drawBall({ ...p, rounds: p.rounds.map((r, k) => (k % 2 ? Object.assign({}, r, { ink: 'B' as const }) : r)) }), size = (d: typeof one) => d.threads.reduce((n, t) => n + Object.values(t.lines).join('').length, 0);
    expect(one.threads.map((t) => t.mark)).toEqual(['A']); expect(two.threads.map((t) => t.mark)).toEqual(['A', 'B']); expect(size(two)).toBe(size(one)); expect(two.threads[1].lines.near.length).toBeGreaterThan(500);
  });
});
