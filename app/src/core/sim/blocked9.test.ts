// Blocked view, round 9 (2026-12-10): lab/app spring parity on the drop-loop petals, and the round-9 fixes.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { buildNetwork, COURSE } from './network';
import { referenceEmbedding, repeatStructure, selectPins } from './embedding';

const N8 = new URL('../../../../spec/fixtures/extra/n8/', import.meta.url).pathname;
const CORPUS = new URL('../../../../data/corpus/', import.meta.url).pathname;
const net = (text: string) => { const p = compilePattern(text).pattern!; return buildNetwork(p, paramsFor(p), simConfig); };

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

// graduated points (Beeton No. 280): the last round opens with its repeat's own slip stitch and is
// fastened off without a join, so that slip stitch is travel and the round was one stitch short of 11 repeats
const POINTS = 'params: thread-10_1.5mm\nnotation: 2\n\nRnd 1: ch 7, join to form ring, ch 1, 11 sc in ring, join. (11)\nRnd 2: ch 3 (counts as dc), dc in same st, 2 dc in each st around, join. (22)\nRnd 3: ch 1, sc in same st, ch 3, sk 1 st, *sc in next st, ch 3, sk 1 st* x10, join. (11 sc, 11 ch-3 sps)\nRnd 4: *sl st in 2nd ch of next ch-3 sp, ch 5, sc in 2nd ch from hook, dc in next 2 ch, tr in next ch* x11, fasten off. (44 sts)\n';

describe('a round opening with its repeat\'s slip stitch keeps its repeats (round 9)', () => {
  it('graduated points: 11 repeats, one pin at each point\'s tip', () => {
    const n = net(POINTS), emb = referenceEmbedding(n);
    const { seq, n: reps } = repeatStructure(n, emb);
    expect(reps).toBe(11);
    expect(seq.length).toBe(110);
    const pins = selectPins(n, emb);
    expect(pins.nodes.length).toBe(11);
  });
});

describe('a loop filled along its chain packs onto it (N28, round 9)', () => {
  it('star-16 Rnd 9: 15 sc in each ch-15 sp take the chain\'s spacing', () => {
    const n = net(readFileSync(`${CORPUS}vintage-beeton-doyley-star-16.cro`, 'utf8'));
    const g = n.graph, R = g.rounds[8];
    const sc = n.params.stitches.sc.width, ch = n.params.stitches.ch.width;
    // (the course is a chord of the round's circle, a little under the packed arc)
    let k = 0;
    for (let q = 0; q < n.m; q++) {
      if (n.kind[q] !== COURSE || n.I[q] < R.first || n.J[q] > R.last) continue;
      const a = g.nodes[n.I[q]], b = g.nodes[n.J[q]];
      const sa = a.into[0], sb = b.into[0];
      if (sa && sb && 'space' in sa && 'space' in sb && sa.space === sb.space) { expect(n.L[q]).toBeCloseTo(sc * (15 * ch) / (15 * sc), 2); k++; }
    }
    expect(k).toBe(6 * 14);
  });
});
