import { describe, expect, it } from 'vitest';
import type { YarnEstimate } from '@/core/yarn';
import { ballsToBuy } from './YarnPanel';

const g = (grams: number) => ({ meters: grams * 1.8, grams }) as YarnEstimate['total'];
describe('balls to buy', () => {
  it('in one colour: the whole amount, rounded up', () => {
    expect(ballsToBuy({ total: g(1044) }, 100, 0.1)).toMatchObject({ several: false, balls: 11 });
    expect(ballsToBuy({ total: g(1044), byColor: { A: g(949) } }, 100, 0.1)).toMatchObject({ several: false, balls: 11 });
  });
  it('in several: every colour rounded up by itself, as the list under it does', () => {
    // 949 g and a tenth more are 10.4 balls, so 11 of one colour; of these five colours it takes 14
    const byColor = { A: g(370), B: g(280), C: g(190), D: g(64), E: g(45) };
    expect(ballsToBuy({ total: g(1044), byColor }, 100, 0.1)).toMatchObject({ several: true, balls: 5 + 4 + 3 + 1 + 1 });
  });
});
