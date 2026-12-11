/**
 * Rounds on covered loops (issue C-seated-height, 2026-12-11).
 *
 * A round worked over long chain loops lies on them in the chart, the loops drawn along the round
 * below; the flatness model stands it on the loops' raised tops instead. The chart took that rise
 * off the round worked into the loops only, so every round after it was pushed back up to the
 * model's radius: mandala seed 6, round 9 (sc all round) stood 4.2 units off round 8, on stems
 * about 4.5 times an sc's height.
 */
import { describe, expect, it } from 'vitest';
import { paramsFor } from '../params';
import { compilePattern } from '../notation';
import { layoutChart } from './index';
import type { ChartLayout, ChartNode } from './types';

// mandala designer, seed 6 (8-fold), rounds 1–10
const MANDALA6 = [
  'title: Eight-fold round mandala',
  'params: worsted-4_5.0mm',
  'notation: 2',
  'Rnd 1: mr, ch 3 (counts as dc), 15 dc in ring, join. (16)',
  'Rnd 2: ch 2, 2 hdc in same st, hdc in next st, *2 hdc in next st, hdc in next st* x7, join. (24)',
  'Rnd 3: ch 1, sc in same st, sc in next st, 2 sc in next st, *sc in next 2 sts, 2 sc in next st* x7, join. (32)',
  'Rnd 4: ch 3 (counts as dc), dc in next st, ch 5, sk 2 sts, *dc in next 2 sts, ch 5, sk 2 sts* x7, join. (16 dc, 8 ch-5 sps)',
  'Rnd 5: ch 3 (counts as dc), dc in next st, ch 9, sk next ch-5 sp, *dc in next 2 sts, ch 9, sk next ch-5 sp* x7, join. (16 dc, 8 ch-9 sps)',
  'Rnd 6: ch 1, sc in same st, sc in next st, 7 sc in next ch-9 sp, *sc in next 2 sts, 7 sc in next ch-9 sp* x7, join. (72)',
  'Rnd 7: sl st in next 5 sts, ch 1, sc in same st, ch 16, sk 8 sts, *sc in next st, ch 16, sk 8 sts* x6, sc in next st, ch 16, sk 3 sts, join. (8 sc, 8 ch-16 sps)',
  'Rnd 8: sl st in next ch-16 sp, ch 1, (sc, 11 sc, sc) in same sp, sk 1 st, *(sc, 11 sc, sc) in next ch-16 sp, sk 1 st* x6, (sc, 11 sc, sc) in next ch-16 sp, join. (104)',
  'Rnd 9: ch 1, sc in same st, sc in next 2 sts, 2 sc in next st, sc in next 5 sts, 2 sc in next st, sc in next 3 sts, *sc in next 3 sts, 2 sc in next st, sc in next 5 sts, 2 sc in next st, sc in next 3 sts* x7, join. (120)',
  'Rnd 10: ch 1, sc in same st, sc in next 14 sts, *sc in next 15 sts* x7, join. (120)',
].join('\n');

const lay = (text: string): ChartLayout => {
  const p = compilePattern(text).pattern!;
  return layoutChart(p.graph, paramsFor(p));
};
const stem = (n: ChartNode) => Math.hypot(n.x - n.legs[0].x, n.y - n.legs[0].y);
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };
const stitchesOf = (L: ChartLayout, k: number) => L.nodes.filter((n) => n.round === k && n.kind === 'stitch' && n.legs.length > 0);

describe('C-seated-height: the rounds after a round on covered loops follow it', () => {
  it('mandala seed 6: rounds 9 and 10 stand about an sc above the round before', () => {
    const L = lay(MANDALA6);
    for (const k of [8, 9]) {
      const gap = L.rounds[k].r - L.rounds[k - 1].r;
      expect(gap, `${L.rounds[k].label} off ${L.rounds[k - 1].label}`).toBeLessThan(1.6);
      expect(median(stitchesOf(L, k).map(stem)), `${L.rounds[k].label} stems`).toBeLessThan(1.6);
    }
  });
});
