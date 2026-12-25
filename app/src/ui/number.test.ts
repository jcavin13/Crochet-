import { describe, expect, it } from 'vitest';
import { readNumber, settleNumber } from './number';

describe('typed numbers', () => {
  it('reads commas and a stray unit', () => {
    expect(['120', ' 12,5', '120 cm', '.5', '-3', '12.'].map(readNumber)).toEqual([120, 12.5, 120, 0.5, -3, 12]);
    expect(['', 'abc', '.', '-'].map(readNumber)).toEqual([undefined, undefined, undefined, undefined]);
  });
  it('on leaving: empty keeps the old value, nonsense and extremes say so', () => {
    const r = { min: 10, max: 400, unit: 'cm' };
    expect(settleNumber('', '127', r)).toEqual({});
    expect(settleNumber('120', '127', r)).toEqual({ value: 120 });
    expect(settleNumber('wide', '127', r)).toEqual({ note: 'That is not a number, so 127 cm stays.' });
    expect(settleNumber('0', '127', r)).toEqual({ value: 10, note: '10 cm is the least here.' });
    expect(settleNumber('99999', '127', r)).toEqual({ value: 400, note: '400 cm is the most here.' });
    expect(settleNumber('4.6', '', { integer: true })).toEqual({ value: 5 });
  });
});
