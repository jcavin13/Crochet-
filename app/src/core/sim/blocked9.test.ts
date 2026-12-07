// Blocked view, round 9 (2026-12-10): lab/app spring parity on the drop-loop petals, and the round-9 fixes.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { paramsFor, simConfig } from '../params';
import { buildNetwork } from './network';

const N8 = new URL('../../../../spec/fixtures/extra/n8/', import.meta.url).pathname;

// the same fingerprint lab/tests/test_n315.py takes of the lab network: the two must agree spring for spring
// (round 9: the lab had neither the covered-loop rule nor the 3.15 course rules of flatness)
export function fingerprint(I: ArrayLike<number>, J: ArrayLike<number>, L: ArrayLike<number>, kind: ArrayLike<number>, slack: ArrayLike<number>): [number, number, number, number] {
  let s = 0, w = 0, k = 0;
  for (let q = 0; q < I.length; q++) { s += L[q]; k += slack[q] ? 1 : 0; w += (I[q] + 1) * (J[q] + 1) * (kind[q] + 1) * L[q] * (slack[q] ? 2 : 1); }
  return [I.length, s, k, w];
}

describe('drop_petals: the lab and app networks agree spring for spring', () => {
  it('count, total rest length, slack springs and an index-weighted sum match the lab', () => {
    const p = JSON.parse(readFileSync(`${N8}drop_petals.graph.json`, 'utf8'));
    const n = buildNetwork(p, paramsFor(p), simConfig);
    const [m, s, k, w] = fingerprint(n.I, n.J, n.L, n.kind, n.slack);
    expect(m).toBe(388);
    expect(s).toBeCloseTo(3318.158945, 5);
    expect(k).toBe(69);
    expect(w / 39486689.51515531).toBeCloseTo(1, 10);
  });
});
