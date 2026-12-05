import { describe, expect, it } from 'vitest';
import { DEFAULT_SPEC, crabStitchRound, designBlanket, plainCount } from '.';
import { NOT_EXPRESSIBLE } from './stitches';

describe('written-only techniques (B1)', () => {
  it('C2C and crab stitch carry written instructions and the reason', () => {
    for (const id of ['c2c', 'crab'] as const) {
      const x = NOT_EXPRESSIBLE.find((t) => t.id === id)!;
      expect(x.how.length).toBeGreaterThan(1);
      expect(x.why.length).toBeGreaterThan(20);
    }
  });
  it('a crab-stitch round follows the last border round, with its count', () => {
    const d = designBlanket({ ...DEFAULT_SPEC, size: { widthCm: 60, heightCm: 60 } });
    const last = [...d.lines].reverse().find((l) => l.section === 'border' || l.section === 'edge')!;
    const text = crabStitchRound(last);
    expect(text).toMatch(/^Rnd \d+ \(crab stitch, written only\): do not turn/);
    const n = plainCount(last.count);
    if (n) expect(text).toContain(`(${n} reverse sc`);
    expect(crabStitchRound(undefined)).toMatch(/^Last round/);
    expect(plainCount('(112)')).toBe(112);
    expect(plainCount('(112 sts)')).toBe(112);
    expect(plainCount('(3 sc, 2 cl)')).toBeUndefined();
  });
});
