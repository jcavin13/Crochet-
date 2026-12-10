/**
 * Over-full rounds and fans in long loops (issues C-push-out and C-loop-fans, 2026-12-10).
 *
 * - An over-full round — more stitches than its course has room for side by side — was pushed out
 *   until its symbols had room: the last round of the mandala circle blanket, "(2 sc, picot, 2 sc) in
 *   each of next 240 ch-3 sps", stood at r 113 on a round at r 77.7, its sc on stems 35 times their
 *   height. It is now drawn at most one stitch height beyond its natural height, its symbols crowded.
 * - A run of one stitch type too wide to open as a fan over its own height ("20 dc in next ch-17 sp",
 *   UK dc) is seated along its loop, as a covering round's runs are; a graduated petal stays a fan.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { paramsFor } from '../params';
import { compilePattern } from '../notation';
import { layoutChart } from './index';
import type { ChartLayout, ChartNode } from './types';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const chartOf = (rel: string): ChartLayout => {
  const p = compilePattern(readFileSync(ROOT + rel, 'utf8')).pattern!;
  return layoutChart(p.graph, paramsFor(p));
};
const stem = (n: ChartNode) => Math.hypot(n.x - n.legs[0].x, n.y - n.legs[0].y);
const median = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s[Math.floor((s.length - 1) / 2)]; };
const stitchesOf = (L: ChartLayout, k: number) => L.nodes.filter((n) => n.round === k && n.kind === 'stitch' && n.legs.length > 0);

describe('an over-full round is drawn at its own height, its symbols crowded (C-push-out)', () => {
  it('the mandala circle blanket: the picot edging stays on the round it is worked into', () => {
    const L = chartOf('data/presets/blanket/mandala.cro');
    const [r51, r52] = [L.rounds[50], L.rounds[51]];
    // (pushed out, round 52 stood 35 units beyond round 51; an sc is one unit high)
    expect(r52.r - r51.r).toBeLessThan(2.5);
    const st = stitchesOf(L, 51);
    expect(st.length).toBe(960);
    expect(median(st.map(stem))).toBeLessThan(2.5);
  });

  it("Beeton's six-scallop rosette: the covering rounds stand on their loops", () => {
    const L = chartOf('data/corpus/vintage-beeton-doyley-rosette-6.cro');
    // rounds 2 and 4: "11 / 13 dc in next ch-7 / ch-9 sp" (UK dc = sc): median stems were 3.8 and 7.3
    for (const k of [1, 3]) expect(median(stitchesOf(L, k).map(stem)), `round ${k + 1}`).toBeLessThan(2.5);
  });
  // (rings made on the course keep their room: round3f.test.ts, tatting ring rounds)
});

describe('a run too wide to fan from one point is seated along its loop (C-loop-fans)', () => {
  it("Beeton's five-petal doyley: round 3's 20 dc in each ch-17 loop sit along it", () => {
    const L = chartOf('data/corpus/vintage-beeton-doyley-petal-5.cro');
    // round 3: "*20 dc in next ch-17 sp, dc in next ch-1 sp, ch 1, dc in next ch-1 sp* x5" (UK dc)
    const st = stitchesOf(L, 2);
    expect(st.length).toBe(110);
    const inLoops = st.filter((n) => st.filter((m) => m.legs[0].x === n.legs[0].x && m.legs[0].y === n.legs[0].y).length === 1);
    // (fanned, each loop's 20 had one leg point: 5 points for 100 stitches)
    expect(new Set(st.map((n) => `${n.legs[0].x.toFixed(3)},${n.legs[0].y.toFixed(3)}`)).size).toBeGreaterThanOrEqual(100);
    expect(inLoops.length).toBeGreaterThanOrEqual(100);
    // (fanned, their median stem was 4.8 sc heights)
    expect(median(st.map(stem))).toBeLessThan(2.5);
  });

  it('a turning chain that counts as a dc is of the run it starts: all three loops are seated alike', () => {
    const L = chartOf('data/presets/doily/after-vintage-beeton-doyley-trefoil-3.cro');
    // round 2: "ch 3 (counts as dc), 11 dc in same sp, … 12 dc in next ch-7 sp …": the first loop's run
    // held the counting chain, so it stayed a fan from one point while the other two were seated
    const st = stitchesOf(L, 1).filter((n) => n.type === 'dc');
    expect(st.length).toBe(35);
    const pts = new Set(st.map((n) => `${n.legs[0].x.toFixed(3)},${n.legs[0].y.toFixed(3)}`));
    expect(pts.size).toBeGreaterThanOrEqual(33);
  });
});
