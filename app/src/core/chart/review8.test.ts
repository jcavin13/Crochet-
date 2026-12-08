/**
 * Chart review 2026-12-08: a stem standing on a single crochet starts at the top of the sc's
 * cross. The sc's top (where the next round's legs are anchored) lies 0.42 chart units above the
 * cross's centre, so a stem drawn from that point stood in empty space over the ×: Beeton's gap
 * wheel (round 3's tr on round 2's dc, UK terms) and the hyperbolic plane's increases (V apexes
 * hanging over round 5's crosses) showed it most.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { paramSetById, paramsFor } from '../params';
import { PRESETS, generateDoily } from '../generate';
import { compilePattern } from '../notation';
import { glyph, layoutChart, scFeet } from './index';
import type { ChartLayout, ChartNode, Pt } from './types';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const chartOf = (rel: string): ChartLayout => {
  const p = compilePattern(readFileSync(ROOT + rel, 'utf8')).pattern!;
  return layoutChart(p.graph, paramsFor(p));
};
/** The points of a glyph's stroke path, in order. */
const pts = (d: string): Pt[] => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => ({ x: +m[1], y: +m[2] }));
/** First point of a stroke (where the first stem starts). */
const start = (d: string): Pt => pts(d)[0];
/** Distance from p to the bounding box of a set of points (0 inside). */
const toBox = (p: Pt, q: Pt[]) => {
  const x0 = Math.min(...q.map((u) => u.x)), x1 = Math.max(...q.map((u) => u.x));
  const y0 = Math.min(...q.map((u) => u.y)), y1 = Math.max(...q.map((u) => u.y));
  return Math.hypot(Math.max(x0 - p.x, 0, p.x - x1), Math.max(y0 - p.y, 0, p.y - y1));
};
const isSc = (n: ChartNode) => n.kind === 'stitch' && n.symbol.base === 'sc' && n.symbol.legs === 1 && !n.symbol.spike;
/** The sc whose top is at p. */
const scAt = (L: ChartLayout, p: Pt) => L.nodes.find((n) => isSc(n) && Math.hypot(n.x - p.x, n.y - p.y) < 1e-6);
/** The cross of an sc: its glyph's stroke without the stalk (the last two segments). */
const crossOf = (n: ChartNode) => pts(glyph(n).stroke).slice(-4);

describe('a stem standing on a single crochet starts at its cross', () => {
  it("Beeton's gap wheel: round 3's long stitches (US dc) reach round 2's crosses", () => {
    const L = chartOf('data/corpus/vintage-beeton-doyley-gap-wheel-28.cro');
    const feet = scFeet(L.nodes);
    const trs = L.nodes.filter((n) => n.round === 2 && n.kind === 'stitch' && n.symbol.base === 'dc');
    expect(trs.length).toBe(28);
    for (const n of trs) {
      const sc = scAt(L, n.legs[0]);
      expect(sc).toBeDefined();
      const X = crossOf(sc!);
      // the stem's foot: a stitch's usual gap (0.1) from the cross, no more
      expect(toBox(start(glyph(n, { feet }).stroke), X)).toBeLessThan(0.12);
      // (drawn from the sc's top it stood over a third of a unit above it)
      expect(toBox(start(glyph(n).stroke), X)).toBeGreaterThan(0.25);
    }
  });

  it("the hyperbolic plane: an increase's V reaches the cross it is worked into", () => {
    const L = chartOf('spec/fixtures/hyperbolic_plane.cro');
    const feet = scFeet(L.nodes);
    let n = 0;
    for (const v of L.nodes) {
      if (!isSc(v) || !v.fan || v.round < 1) continue;
      const sc = scAt(L, v.legs[0]);
      if (!sc) continue;
      const d = glyph(v, { feet }).stroke;
      // only the fans drawn with a stalk (a long V): the plain ones are two crosses side by side
      if (pts(d).length <= 4) continue;
      n++;
      expect(toBox(start(d), crossOf(sc))).toBeLessThan(0.12);
    }
    expect(n).toBeGreaterThan(20);
  });

  it('the scale of the marks moves the feet with the crosses', () => {
    const L = chartOf('data/corpus/vintage-beeton-doyley-gap-wheel-28.cro');
    const o = { scale: 1.6 };
    const feet = scFeet(L.nodes, o);
    for (const n of L.nodes.filter((v) => v.round === 2 && v.kind === 'stitch' && v.symbol.base === 'dc')) {
      const sc = scAt(L, n.legs[0])!;
      const X = pts(glyph(sc, o).stroke).slice(-4);
      expect(toBox(start(glyph(n, { ...o, feet }).stroke), X)).toBeLessThan(0.12);
    }
  });

  it('an sc on an sc drawn as a plain cross (with its loop mark) is unchanged', () => {
    // (the cup basket's sc in back loops: the BLO arc stays under the sc's own anchor, clear of the cross below)
    const L = chartOf('data/corpus/teaching-cup-basket.cro');
    const feet = scFeet(L.nodes);
    let n = 0, marked = 0;
    for (const v of L.nodes) {
      if (!isSc(v) || !feet(v.legs[0] ?? { x: NaN, y: NaN })) continue;
      const d = glyph(v).stroke;
      if (pts(d).length > 4 + (v.symbol.loop ? 3 : 0)) continue;
      n++; if (v.symbol.loop) marked++;
      expect(glyph(v, { feet }).stroke).toBe(d);
    }
    expect(n).toBeGreaterThan(50);
    expect(marked).toBeGreaterThan(10);
  });

  it('anchors that are not an sc top are left alone', () => {
    const L = chartOf('data/corpus/vintage-beeton-doyley-gap-wheel-28.cro');
    const feet = scFeet(L.nodes);
    // round 2's dc stand between round 1's dtr: no sc there
    for (const n of L.nodes.filter((v) => v.round === 1 && v.kind === 'stitch')) expect(feet(n.legs[0])).toBeUndefined();
    // round 4's tr stand in chain spaces
    for (const n of L.nodes.filter((v) => v.round === 3 && v.kind === 'stitch')) expect(feet(n.legs[0])).toBeUndefined();
  });
});

/** Distinct leg anchor points of a round's stitches worked into one chain space, per space. */
const anchorsPerLoop = (L: ChartLayout, round: number): number[] => {
  const by = new Map<number, Set<string>>();
  // (consecutive stitches between two chains of the round below share a loop; group them by run)
  let run = -1, prevId = -2;
  for (const n of L.nodes) {
    if (n.round !== round || n.kind !== 'stitch' || n.legs.length !== 1) continue;
    if (n.id !== prevId + 1) run++;
    prevId = n.id;
    const k = `${n.legs[0].x.toFixed(3)},${n.legs[0].y.toFixed(3)}`;
    (by.get(run) ?? by.set(run, new Set()).get(run)!).add(k);
  }
  return [...by.values()].map((v) => v.size);
};

describe('a round worked entirely over the loops below covers them (over-full rounds, option i-b)', () => {
  it("Beeton's eight-scallop rosette: 9, 15 and 21 stitches each at its own place along their loop", () => {
    const L = chartOf('data/corpus/vintage-beeton-doyley-rosette-8.cro');
    // rounds 6, 9, 12 (indices 5, 8, 11): "*9 / 15 / 21 dc in next ch-5 / 11 / 17 sp* x8" (UK dc)
    for (const [k, m] of [[5, 9], [8, 15], [11, 21]] as const) {
      const st = L.nodes.filter((n) => n.round === k && n.kind === 'stitch');
      expect(st.length).toBe(8 * m);
      const pts = new Set(st.map((n) => `${n.legs[0].x.toFixed(3)},${n.legs[0].y.toFixed(3)}`));
      // (fanned, the round had 8 anchor points; seated, every stitch has its own)
      expect(pts.size).toBe(8 * m);
    }
  });

  it("Beeton's six-scallop rosette: round 2's 11 dc in each ch-7 sit along the loop", () => {
    const L = chartOf('data/corpus/vintage-beeton-doyley-rosette-6.cro');
    const st = L.nodes.filter((n) => n.round === 1 && n.kind === 'stitch');
    expect(st.length).toBe(66);
    expect(new Set(st.map((n) => `${n.legs[0].x.toFixed(3)},${n.legs[0].y.toFixed(3)}`)).size).toBe(66);
  });

  it("gap_flower's graduated petals, (sc, hdc, 3 dc, hdc, sc) in each loop, stay fans", () => {
    // (a petal of mixed heights is a fan by design; seated along its loop its stems stood side by
    // side with the next petal's, and the eight petals read as one comb of spokes)
    const L = chartOf('spec/fixtures/extra/earlier/gap_flower.cro');
    const st = L.nodes.filter((n) => n.round === 2 && n.kind === 'stitch');
    expect(st.length).toBe(56);
    expect(new Set(st.map((n) => `${n.legs[0].x.toFixed(3)},${n.legs[0].y.toFixed(3)}`)).size).toBe(8);
  });

  it('a round with chains of its own keeps its shells as fans (the shell-fan preset)', () => {
    const T = paramSetById('thread-10_1.5mm')!;
    const p = generateDoily(PRESETS.find((q) => q.id === 'shell-fan')!.spec, T).pattern!;
    const L = layoutChart(p.graph, T);
    let fans = 0;
    for (const R of L.rounds) for (const c of anchorsPerLoop(L, R.index)) if (c === 1) fans++;
    expect(fans).toBeGreaterThan(20);
    // and some fan of 5+ stitches drawn from one point survives
    const byPt = new Map<string, number>();
    for (const n of L.nodes) if (n.kind === 'stitch' && n.legs.length === 1) { const k = `${n.round}:${n.legs[0].x.toFixed(3)},${n.legs[0].y.toFixed(3)}`; byPt.set(k, (byPt.get(k) ?? 0) + 1); }
    expect(Math.max(...byPt.values())).toBeGreaterThanOrEqual(5);
  });
});
