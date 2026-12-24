import { describe, expect, it } from 'vitest';
import { whereWords } from './where';

describe('where somebody stopped, in words', () => {
  it.each([
    ['Rnd 2 · 2 / 12', 'Round 2, stitch 2 of 12'], ['Rnd 2 · 0 / 12', 'Round 2, just begun'], ['Row 14 · 30 / 30', 'Row 14, done'], ['Head · Rnd 5 · 12 / 30', 'Head, round 5, stitch 12 of 30'],
    ['Finished', 'Finished'], ['Foundation · 3 / 20', 'Foundation · 3 / 20'],
  ])('%s → %s', (stored, words) => expect(whereWords(stored)).toBe(words));
});
