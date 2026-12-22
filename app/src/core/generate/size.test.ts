// The size budget (size.ts): of all the places a design can be cut, the one that finishes closest to
// the size asked is taken (audit 2026-12-22 F4, break E1: measuring only the first guess was not noticed).
import { describe, expect, it } from 'vitest';
import { paramSetById } from '../params';
import { cutToSize } from './size';
import type { MotifId, RoundSpec } from './types';

const THREAD = paramSetById('thread-10_1.5mm')!;
const base = { symmetry: 12, target: { shape: 'flat' as const }, engine: 8 as const };
const rounds = (...ids: MotifId[]): RoundSpec[] => ids.map((motif) => ({ motif }));
const BLOCKS = [rounds('centre'), rounds('mesh'), rounds('solid'), rounds('shells', 'solid'), rounds('mesh', 'mesh'), rounds('solid'), rounds('shells'), rounds('mesh'), rounds('solid')];
const EDGE = rounds('arches');

/** The finished radius when the design may only be cut after its first `k` blocks. */
const cutAfter = (k: number, target: number) => {
  const kept = BLOCKS.slice(0, k);
  return cutToSize(base, kept, EDGE, target, THREAD, kept.flat().length).r;
};

describe('cutToSize', () => {
  it('takes the cut whose finished piece, edge included, is closest to the size asked', () => {
    // (sizes where the first guess, the edge's height added to the cut nearest the size, is not the best cut)
    for (const target of [48, 50, 56]) {
      const got = cutToSize(base, BLOCKS, EDGE, target, THREAD);
      const misses = [3, 4, 5, 6, 7, 8, 9].map((k) => Math.abs(cutAfter(k, target) - target));
      expect(Math.abs(got.r - target), `${target} mm: made ${got.r.toFixed(1)}`).toBeCloseTo(Math.min(...misses), 6);
    }
  });
});
