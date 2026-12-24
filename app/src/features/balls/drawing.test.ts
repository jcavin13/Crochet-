import { describe, expect, it } from 'vitest';
import { BALL_STYLES, sketchBall } from '@/core/ball';
import { drawBall } from './drawing';

const numbers = (d: string) => (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
describe('the quick drawing', () => {
  it('every design: lines on the ball and nowhere else, top and bottom, and never a wrong number', () => {
    for (const s of BALL_STYLES) {
      const D = drawBall(sketchBall(s.design)), all = D.near + D.rim + D.thick + D.thickRim, xy = numbers(all);
      expect(all, s.id).not.toMatch(/NaN|Infinity|undefined/); expect(xy.length, s.id).toBeGreaterThan(1000);
      const ends = [...all.matchAll(/M(-?[\d.]+) (-?[\d.]+)/g)].map((m) => [Number(m[1]), Number(m[2])]);
      for (const [x, y] of ends) expect(Math.hypot(x, y), s.id).toBeLessThan(51.5);
      for (const side of [ends.map(([, y]) => -y), ends.map(([, y]) => y), ends.map(([x]) => x), ends.map(([x]) => -x)]) expect(Math.max(...side), s.id).toBeGreaterThan(44);
      expect(D.w).toBeGreaterThan(0.3); expect(D.w).toBeLessThan(1.5);
    }
  });
  it('puffs are drawn thick, and other designs have none', () => {
    const of = (id: string) => drawBall(sketchBall(BALL_STYLES.find((s) => s.id === id)!.design));
    expect(of('mistletoe').thick.length).toBeGreaterThan(200); expect(of('one-thread').thick).toBe('');
  });
});
