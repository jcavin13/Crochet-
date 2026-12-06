/**
 * Chart round 4: solid rounds over shells evened out (triple whorl), wedge columns standing over
 * their anchors (leaning wings), stitches not stretched far beyond the round (a star's
 * straightening round), clusters at their own height, graduated points rising from the edge, the
 * chain between joined rings dipping under the join, the one-repeat view of a layered piece, and
 * the side view of a stuffed piece that closes and widens again.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import type { Pattern } from '../graph';
import { analyzeSymmetry } from '../symmetry';
import { EDGING_PRESETS, generateEdging } from '../edging';
import { paramSetById } from '../params';
import { chartToSvg, layoutChart, symmetryWedge } from './index';
import type { ChartLayout, Pt } from './types';

const CORPUS = fileURLToPath(new URL('../../../../data/corpus/', import.meta.url));
const EARLIER = fileURLToPath(new URL('../../../../spec/fixtures/extra/earlier/', import.meta.url));
const parse = (text: string): Pattern => {
  const r = compilePattern(text);
  expect(r.pattern, text.slice(0, 80)).toBeTruthy();
  return r.pattern!;
};
const load = (path: string) => parse(readFileSync(path, 'utf8'));
const lay = (p: Pattern) => layoutChart(p.graph, paramsFor(p));
const rad = (p: Pt) => Math.hypot(p.x, p.y);
const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const ang = (p: Pt) => Math.atan2(-p.y, p.x);
const dAng = (a: number, b: number) => Math.atan2(Math.sin(a - b), Math.cos(a - b));
const sd = (xs: number[]) => { const m = xs.reduce((a, b) => a + b, 0) / xs.length; return Math.sqrt(xs.reduce((a, b) => a + (b - m) ** 2, 0) / xs.length); };
/** Radii of the tops of round k's stitches (not chains, sl sts or picots). */
const tops = (p: Pattern, L: ChartLayout, k: number) => {
  const R = p.graph.rounds[k], out: number[] = [];
  for (let id = R.first; id <= R.last; id++) { const t = p.graph.nodes[id].type; if (t !== 'ch' && t !== 'slst' && t !== 'picot') out.push(rad(L.nodes[id])); }
  return out;
};

const TRIPLE_WHORL = [
  "title: Triple whorl",
  "terms: US",
  "hook: 5mm",
  "params: worsted-4_5.0mm",
  "notation: 2",
  "",
  "Rnd 1: ch 17, join to form ring, ch 3 (counts as dc), 23 dc in ring, join. (24)",
  "Rnd 2: ch 1, sc in same st, hdc in next st, 2 dc in next st, 2 tr in next st, *sc in next st, hdc in next st, 2 dc in next st, 2 tr in next st* x5, join. (36 sts)",
  "Rnd 3: ch 1, sc in same st, hdc in next 2 sts, dc in next st, 2 dc in next st, 2 tr in next st, *sc in next st, hdc in next 2 sts, dc in next st, 2 dc in next st, 2 tr in next st* x5, join. (48 sts)",
  "Rnd 4: ch 1, (sc, hdc, 3 dc, hdc, sc) in same st, ch 1, sk 3 sts, sc in next st, ch 1, sk 3 sts, *(sc, hdc, 3 dc, hdc, sc) in next st, ch 1, sk 3 sts, sc in next st, ch 1, sk 3 sts* x5, join. (48 sts, 12 ch-1 sps)",
  "Rnd 5: ch 2, hdc in same st, hdc in next 6 sts, hdc in next ch-1 sp, hdc in next st, 2 hdc in next ch-1 sp, *hdc in next 7 sts, hdc in next ch-1 sp, hdc in next st, 2 hdc in next ch-1 sp* x5, join. (66)",
  "Rnd 6: ch 1, sc blo in same st, sc blo in next 4 sts, 2 sc blo in next st, sc blo in next 5 sts, *sc blo in next 5 sts, 2 sc blo in next st, sc blo in next 5 sts* x5, join. (72)",
  "Rnd 7: ch 3 (counts as dc), dc in next 4 sts, 2 dc in next st, *dc in next 5 sts, 2 dc in next st* x11, join. (84)",
  "Rnd 8: ch 2, (hdc, dc, tr, picot, tr, dc, hdc) in same st, ch 1, sk 3 sts, sc in next st, ch 1, sk 2 sts, *(hdc, dc, tr, picot, tr, dc, hdc) in next st, ch 1, sk 3 sts, sc in next st, ch 1, sk 2 sts* x11, join. (84 sts, 12 picot, 24 ch-1 sps)",
  "Rnd 9: ch 2, hdc in same st, hdc in next 5 sts, hdc in next ch-1 sp, hdc in next st, hdc in next ch-1 sp, *hdc in next 6 sts, hdc in next ch-1 sp, hdc in next st, hdc in next ch-1 sp* x11, join. (108)",
  "Rnd 10: ch 1, sc blo in same st, sc blo in next 8 sts, *sc blo in next 9 sts* x11, join. (108)",
  "Rnd 11: ch 3 (counts as dc), dc in next 4 sts, 2 dc in next st, *dc in next 5 sts, 2 dc in next st* x17, join. (126)",
  "Rnd 12: ch 1, (sc, hdc, 3 dc, hdc, sc) in same st, sk 3 sts, sc in next st, sk 2 sts, *(sc, hdc, 3 dc, hdc, sc) in next st, sk 3 sts, sc in next st, sk 2 sts* x17, join. (144 sts)",
  "Rnd 13: ch 2, hdc in same st, hdc in next 7 sts, *hdc in next 8 sts* x17, join. (144)",
  "Rnd 14: ch 1, sc blo in same st, sc blo in next 7 sts, *sc blo in next 8 sts* x17, join. (144)",
  "Rnd 15: ch 2, hdc in same st, hdc in next 7 sts, *hdc in next 8 sts* x17, join. (144)",
  "Rnd 16: ch 1, (sc, hdc, 4 dc, hdc, sc) in same st, sk 3 sts, sc in next st, sk 3 sts, *(sc, hdc, 4 dc, hdc, sc) in next st, sk 3 sts, sc in next st, sk 3 sts* x17, join, fasten off. (162 sts)",
].join('\n');
const LEANING_WINGS = [
  "title: Leaning wings",
  "terms: US",
  "hook: 1.5mm",
  "params: thread-10_1.5mm",
  "notation: 2",
  "",
  "Rnd 1: mr, ch 1, 6 sc in ring, join. (6)",
  "Rnd 2: ch 1, 2 sc in same st, 2 sc in each st around, join. (12)",
  "Rnd 3: ch 3 (counts as dc), dc in same st, 2 dc in each st around, join. (24)",
  "Rnd 4: ch 3 (counts as dc), dc in same st, dc in next st, *2 dc in next st, dc in next st* x11, join. (36)",
  "Rnd 5: ch 3 (counts as dc), dc in next st, 2 dc in next st, *dc in next 2 sts, 2 dc in next st* x11, join. (48)",
  "Rnd 6: ch 3 (counts as dc), dc in next 6 sts, ch 5, sk 1 st, *dc in next 7 sts, ch 5, sk 1 st* x5, join. (42 dc, 6 ch-5 sps)",
  "Rnd 7: ch 3 (does not count as st), dc3tog (in same st, 2 legs in next 2 sts), dc in next 4 sts, ch 6, sc in next ch-5 sp, ch 6, *dc3tog, dc in next 4 sts, ch 6, sc in next ch-5 sp, ch 6* x5, join. (36 sts, 12 ch-6 sps)",
  "Rnd 8: ch 3 (does not count as st), dc3tog (in same st, 2 legs in next 2 sts), dc in next 2 sts, ch 6, sc in next ch-6 sp, ch 6, sk 1 st, sc in next ch-6 sp, ch 6, *dc3tog, dc in next 2 sts, ch 6, sc in next ch-6 sp, ch 6, sk 1 st, sc in next ch-6 sp, ch 6* x5, join. (30 sts, 18 ch-6 sps)",
  "Rnd 9: ch 3 (does not count as st), dc3tog (in same st, 2 legs in next 2 sts), ch 6, sc in next ch-6 sp, ch 6, sk 1 st, sc in next ch-6 sp, ch 6, sk 1 st, sc in next ch-6 sp, ch 6, *dc3tog, ch 6, sc in next ch-6 sp, ch 6, sk 1 st, sc in next ch-6 sp, ch 6, sk 1 st, sc in next ch-6 sp, ch 6* x5, join. (24 sts, 24 ch-6 sps)",
].join('\n');
const TIERED_STAR = [
  "title: Tiered star",
  "terms: US",
  "hook: 1.5mm",
  "params: thread-10_1.5mm",
  "notation: 2",
  "",
  "Rnd 1: mr, ch 4 (counts as dc, ch 1), *dc in ring, ch 1* x9, join. (10 dc, 10 ch-1 sps)",
  "Rnd 2: sl st in next ch-1 sp, ch 1, sc in same sp, ch 6, sk next ch-1 sp, *sc in next ch-1 sp, ch 6, sk next ch-1 sp* x4, join. (5 sc, 5 ch-6 sps)",
  "Rnd 3: sl st in next ch-6 sp, ch 1, (sc, 3 tr) in same sp, ch 2, (3 tr, sc) in same sp, *(sc, 3 tr, ch 2, 3 tr, sc) in next ch-6 sp* x4, join. (40 sts, 5 ch-2 sps)",
  "Rnd 4: ch 3 (loop), (4 tr, ch 2, 4 tr) in next ch-2 sp, ch 3, sk 3 sts, sl st in next st, *ch 3, (4 tr, ch 2, 4 tr) in next ch-2 sp, ch 3, sk 3 sts, sl st in next st* x4, join. (40 tr, 5 ch-2 sps, 10 ch-3 sps)",
  "Rnd 5: sl st in next ch-3 sp, ch 1, sc in same sp, ch 4, (4 tr, ch 2, 4 tr) in next ch-2 sp, ch 4, sc in next ch-3 sp, ch 1, *sc in next ch-3 sp, ch 4, (4 tr, ch 2, 4 tr) in next ch-2 sp, ch 4, sc in next ch-3 sp, ch 1* x4, join. (50 sts, 5 ch-1 sps, 5 ch-2 sps, 10 ch-4 sps)",
  "Rnd 6: ch 8 (loop), (4 tr, ch 2, 4 tr) in next ch-2 sp, ch 8, sk 4 sts, sl st in next st, *ch 8, (4 tr, ch 2, 4 tr) in next ch-2 sp, ch 8, sk 4 sts, sl st in next st* x4, join. (40 tr, 5 ch-2 sps, 10 ch-8 sps)",
  "Rnd 7: sl st in next ch-8 sp, ch 1, 6 sc in same sp, sc in next 4 sts, 2 sc in next ch-2 sp, sc in next 4 sts, 6 sc in next ch-8 sp, *6 sc in next ch-8 sp, sc in next 4 sts, 2 sc in next ch-2 sp, sc in next 4 sts, 6 sc in next ch-8 sp* x4, join, fasten off. (110)",
].join('\n');
const GRADED_RINGS = [
  "title: Graded rings",
  "terms: US",
  "hook: 1.5mm",
  "params: thread-10_1.5mm",
  "notation: 2",
  "",
  "Rnd 1: mr, ch 3 (counts as dc), 15 dc in ring, join. (16)",
  "Rnd 2: ch 3 (counts as dc), 2 dc in same st, ch 1, sk 1 st, *3 dc in next st, ch 1, sk 1 st* x7, join. (24 dc, 8 ch-1 sps)",
  "Rnd 3: ch 3 (counts as dc), dc in next 2 sts, 2 dc in next ch-1 sp, *dc in next 3 sts, 2 dc in next ch-1 sp* x7, join. (40)",
  "Rnd 4: ch 8 (counts as dc, ch 5), sk 2 sts, dc in next st, ch 5, sk 1 st, *dc in next st, ch 5, sk 2 sts, dc in next st, ch 5, sk 1 st* x7, join. (16 dc, 16 ch-5 sps)",
  "Rnd 5: ch 8 (counts as dc, ch 5), sk next ch-5 sp, *dc in next st, ch 5, sk next ch-5 sp* x15, join. (16 dc, 16 ch-5 sps)",
  "Rnd 6: ch 8 (counts as dc, ch 5), sk next ch-5 sp, *dc in next st, ch 5, sk next ch-5 sp* x15, join. (16 dc, 16 ch-5 sps)",
  "Rnd 7: ch 3 (counts as dc), 5 dc in next ch-5 sp, *dc in next st, 5 dc in next ch-5 sp* x15, join. (96)",
  "Rnd 8: ch 1, sc in same st, ch 2, sk 1 st, *sc in next st, ch 2, sk 1 st* x47, join. (48 sc, 48 ch-2 sps)",
  "Rnd 9: sl st in next ch-2 sp, ch 1, sc in same sp, ch 2, *sc in next ch-2 sp, ch 2* x47, join. (48 sc, 48 ch-2 sps)",
  "Rnd 10: ch 3 (counts as dc), 2 dc in next ch-2 sp, dc in next st, dc in next ch-2 sp, *dc in next st, 2 dc in next ch-2 sp, dc in next st, dc in next ch-2 sp* x23, join. (120)",
  "Rnd 11: ch 1, sc in same st, ch 5, sk 3 sts, sc in next st, ch 5, sk 3 sts, sc in next st, ch 5, sk 3 sts, sc in next st, ch 5, sk 2 sts, *sc in next st, ch 5, sk 3 sts, sc in next st, ch 5, sk 3 sts, sc in next st, ch 5, sk 3 sts, sc in next st, ch 5, sk 2 sts* x7, join. (32 sc, 32 ch-5 sps)",
  "Rnd 12: sl st in next ch-5 sp, ch 1, sc in same sp, ch 6, *sc in next ch-5 sp, ch 6* x31, join. (32 sc, 32 ch-6 sps)",
  "Rnd 13: ch 2, hdc in same st, 4 hdc in next ch-6 sp, hdc in next st, 3 hdc in next ch-6 sp, *hdc in next st, 4 hdc in next ch-6 sp, hdc in next st, 3 hdc in next ch-6 sp* x15, join. (144)",
  "Rnd 14: ch 1, sc in same st, ch 4, sk 2 sts, *sc in next st, ch 4, sk 2 sts* x47, join. (48 sc, 48 ch-4 sps)",
  "Rnd 15: sl st in next ch-4 sp, ch 1, sc in same sp, ch 5, *sc in next ch-4 sp, ch 5* x47, join. (48 sc, 48 ch-5 sps)",
  "Rnd 16: *sl st in 3rd ch of next ch-5 sp, ch 6, sc in 2nd ch from hook, dc in next 2 ch, tr in next 2 ch* x48, fasten off. (240 sts)",
].join('\n');

describe('solid rounds over shells (triple whorl)', () => {
  const p = parse(TRIPLE_WHORL), L = lay(p);
  it('a solid round over a round of shells evens its top out by half, round after round', () => {
    // Rnd 9 hdc over Rnd 8's shells, Rnd 10 sc over it, Rnd 11 dc: the unevenness falls each round
    const s8 = sd(tops(p, L, 7)), s9 = sd(tops(p, L, 8)), s10 = sd(tops(p, L, 9)), s11 = sd(tops(p, L, 10));
    expect(s9).toBeLessThan(0.75 * s8);
    expect(s10).toBeLessThan(0.75 * s9);
    expect(s11).toBeLessThan(s10 + 0.05);
    // the outer bands (Rnds 13–15 over Rnd 12's shells) nearly level: the fans of Rnd 16 in a ring
    for (const k of [13, 14]) expect(sd(tops(p, L, k)), `Rnd ${k + 1}`).toBeLessThan(0.35);
    // the shells of Rnd 16 stand on a level course: their bases (the leg of each shell) within a band
    const R = p.graph.rounds[15], bases: number[] = [];
    for (let id = R.first; id <= R.last; id++) { const m = L.nodes[id]; if (p.graph.nodes[id].type === 'dc' && m.legs.length) bases.push(rad(m.legs[0])); }
    expect(Math.max(...bases) - Math.min(...bases)).toBeLessThan(1.2);
  });
  it('a wave of the round\'s own stitch heights is kept: the shells are fans, tall in the middle', () => {
    const R = p.graph.rounds[11];
    const h = (t: string) => { const xs: number[] = []; for (let id = R.first; id <= R.last; id++) if (p.graph.nodes[id].type === t) { const m = L.nodes[id]; xs.push(rad(m) - rad(m.legs[0])); } return xs.reduce((a, b) => a + b, 0) / xs.length; };
    expect(h('dc')).toBeGreaterThan(h('sc') + 0.4);
  });
});

describe('leaning wings: wedge columns decreased on one side', () => {
  const p = parse(LEANING_WINGS), L = lay(p), g = p.graph;
  it('each column stands over its anchor; the decrease moves one way round after round', () => {
    const tog: number[][] = [];
    for (const k of [6, 7, 8]) {
      const R = g.rounds[k], at: number[] = [];
      for (let id = R.first; id <= R.last; id++) {
        const n = g.nodes[id], m = L.nodes[id];
        if (n.type !== 'dc') continue;
        const legA = Math.atan2(m.legs.reduce((a, q) => a - q.y, 0), m.legs.reduce((a, q) => a + q.x, 0));
        expect(Math.abs(dAng(ang(m), legA)) * 180 / Math.PI, `Rnd ${k + 1} st ${id}`).toBeLessThan(3);
        if (n.into.length === 3) at.push(ang(m));
      }
      tog.push(at);
    }
    // the dc3tog of each wing, Rnds 7 → 8 → 9: turning the same way by several degrees each round
    for (let w = 0; w < 6; w++) {
      const a = dAng(tog[1][w], tog[0][w]), b = dAng(tog[2][w], tog[1][w]);
      expect(Math.sign(a), `wing ${w}`).toBe(Math.sign(b));
      expect(Math.abs(a) * 180 / Math.PI).toBeGreaterThan(5);
      expect(Math.abs(b) * 180 / Math.PI).toBeGreaterThan(5);
    }
  });
});

describe('a star\'s straightening round', () => {
  const p = parse(TIERED_STAR), L = lay(p), g = p.graph;
  it('its sc over the points stand on them, not stretched far out with the valleys\' stitches', () => {
    const R = g.rounds[6];
    let n = 0;
    for (let id = R.first; id <= R.last; id++) {
      const nd = g.nodes[id], m = L.nodes[id], a = nd.into[0];
      if (nd.type !== 'sc' || !a || !('node' in a) || g.nodes[a.node].round !== 5) continue;
      expect(dist(m, L.nodes[a.node]), `sc ${id}`).toBeLessThan(2.6);
      n++;
    }
    expect(n).toBeGreaterThanOrEqual(30);
    // and the sc in the ch-8 loops follow the loops: on their loop, short
    for (let id = R.first; id <= R.last; id++) {
      const nd = g.nodes[id], m = L.nodes[id], a = nd.into[0];
      if (nd.type !== 'sc' || !a || !('space' in a) || g.spaces[a.space].chains.length < 8) continue;
      expect(dist(m, m.legs[0]), `sc ${id}`).toBeLessThan(1.2);
    }
  });
});

describe('a cluster closing a fan (cluster_fans)', () => {
  it('stands its own height above its legs, not pushed out to the round\'s tall stitches', () => {
    const p = load(EARLIER + 'cluster_fans.cro'), L = lay(p), g = p.graph, R = g.rounds[3];
    const rise = (id: number) => { const m = L.nodes[id]; return rad(m) - m.legs.reduce((a, q) => a + rad(q), 0) / m.legs.length; };
    const single: number[] = [], clusters: number[] = [];
    for (let id = R.first; id <= R.last; id++) {
      const n = g.nodes[id];
      if (n.type !== 'dc') continue;
      (n.into.length >= 3 ? clusters : single).push(rise(id));
    }
    expect(clusters.length).toBeGreaterThanOrEqual(7);
    const s = Math.min(...single);
    for (const c of clusters) expect(c).toBeLessThan(0.8 * s);
  });
});

describe('graduated points on a round of loops (graded rings)', () => {
  it('each point rises from its sl st on the loop, no gap at the edge, at its own loop', () => {
    const p = parse(GRADED_RINGS), L = lay(p), g = p.graph, R = g.rounds[15];
    let n = 0;
    for (let id = R.first; id < R.last; id++) {
      if (g.nodes[id].type !== 'slst' || g.nodes[id + 1]?.type !== 'ch') continue;
      expect(dist(L.nodes[id + 1], L.nodes[id]), `ch after sl st ${id}`).toBeLessThan(1.0);
      n++;
    }
    expect(n).toBe(48);
  });
});

/** A small doily: Rnds 1–3 a disc of 18 sc, then the round given. */
const disc = (r: string) => parse([
  'title: Ring round test', 'terms: US', 'hook: 1.5mm', 'params: thread-10_1.5mm', 'notation: 2', '',
  'Rnd 1: mr, ch 1, 6 sc in ring, join. (6)',
  'Rnd 2: ch 1, 2 sc in same st, 2 sc in each st around, join. (12)',
  'Rnd 3: ch 1, sc in same st, 2 sc in next st, *sc in next st, 2 sc in next st* x5, join. (18)',
  `Rnd 4: ${r}`, '',
].join('\n'));
const R8 = 'ch 8, sl st in 8th ch from hook to form ring';
const JOINED = `ch 1, sc in same st, ${R8}, (4 sc, picot, 3 sc, picot, 3 sc) in ring just made, ch 5, sk 1 st, sc in next st, ${R8}, 4 sc in ring just made, sl st in last picot of 2nd last ring, (3 sc, picot, 3 sc) in ring just made, ch 5, *sc in next st, ${R8}, (4 sc, picot, 3 sc, picot, 3 sc) in ring just made, ch 5, sk 1 st, sc in next st, ${R8}, 4 sc in ring just made, sl st in last picot of 2nd last ring, (3 sc, picot, 3 sc) in ring just made, ch 5* x5, join.`;

describe('joined rings made on the course', () => {
  it('the chain between two joined rings dips under the join, clear of the leaning ring\'s covering', () => {
    const p = disc(JOINED), L = lay(p), g = p.graph, R = g.rounds[3];
    let worst = Infinity, runs = 0;
    for (let id = R.first; id <= R.last; id++) {
      const n = g.nodes[id];
      if (n.type !== 'ch' || n.role === 'tch') continue;
      // chains of the ch-5 runs (not of a ring)
      const inRing = g.spaces.some((sp) => sp.round === 3 && sp.chains.includes(id) && sp.chains.length === 8);
      if (inRing) continue;
      runs++;
      for (let q = R.first; q <= R.last; q++) {
        if (Math.abs(q - id) < 3 || g.nodes[q].type === 'slst') continue;
        worst = Math.min(worst, dist(L.nodes[id], L.nodes[q]));
      }
    }
    expect(runs).toBe(60);
    // (drawn straight across, the ch-5 ran 0.165 from the leaning ring's sc)
    expect(worst).toBeGreaterThan(0.2);
  });
});

describe('the one-repeat view of a layered piece, every tier at once (C2)', () => {
  it('leaves the other repeats out instead of ghosting them', () => {
    const p = load(CORPUS + 'vintage-beeton-doyley-star-petals-8.cro'), L = lay(p);
    const W = symmetryWedge(L, analyzeSymmetry(p.graph))!;
    const svg = chartToSvg(L, { wedge: W, legend: false });
    expect(svg).not.toContain('opacity="0.12"');
    const drawn = (svg.match(/data-node="/g) ?? []).length;
    expect(drawn).toBeLessThan(0.45 * L.nodes.length);
    // a piece in one layer keeps its ghosted context
    const q = load(CORPUS + 'picot-coaster-24.cro'), M = lay(q);
    const V = symmetryWedge(M, analyzeSymmetry(q.graph));
    if (V) expect(chartToSvg(M, { wedge: V, legend: false })).toContain('opacity="0.12"');
  });
});

describe('a stuffed piece that closes and widens again (butterfly body)', () => {
  it('gets a side view beside the chart: a bar per round as wide as its stitch count', () => {
    const p = load(CORPUS + 'vintage-priscilla-tatting-butterfly-body.cro'), L = lay(p);
    const pf = L.closed!.profile!;
    expect(pf.rows.map((q) => q.count)).toEqual([8, 16, 16, 16, 8, 16, 16, 16, 12]);
    for (const q of pf.rows) expect(q.half / pf.rows[1].half).toBeCloseTo(q.count / 16, 5);
    // beside the chart, not over it
    const right = Math.max(...L.rounds.map((r) => r.bounds.maxX));
    expect(Math.min(...pf.rows.map((q) => pf.cx - q.half))).toBeGreaterThan(right);
    for (let i = 1; i < pf.rows.length; i++) expect(pf.rows[i].y).toBeGreaterThan(pf.rows[i - 1].y);
    const svg = chartToSvg(L);
    expect(svg).toContain('data-profile="1"');
    expect((svg.match(/data-profile-row=/g) ?? []).length).toBe(9);
    expect(L.closed!.note).toContain('side view');
  });
});

describe('edging strips (rows)', () => {
  const P = paramSetById('thread-10_1.5mm')!;
  const edging = (id: string) => {
    const r = generateEdging(EDGING_PRESETS.find((q) => q.id === id)!.spec, P);
    expect(r.pattern, id).toBeTruthy();
    return { p: r.pattern!, L: lay(r.pattern!) };
  };
  /** Stitches of row k with one leg, each with its top and leg. */
  const sts = (p: Pattern, L: ChartLayout, k: number) => {
    const R = p.graph.rounds[k], out: { id: number; type: string; top: Pt; leg: Pt; into: (typeof p.graph.nodes)[number]['into'] }[] = [];
    for (let id = R.first; id <= R.last; id++) {
      const n = p.graph.nodes[id], m = L.nodes[id];
      if (n.type === 'ch' || n.type === 'slst' || n.type === 'picot' || m.legs.length !== 1 || n.role === 'tch') continue;
      out.push({ id, type: n.type, top: m, leg: m.legs[0], into: n.into });
    }
    return out;
  };
  it('a row of fans keeps over the row below: each fan over its stitch, its tops on an arc', () => {
    for (const id of ['scallop', 'mesh-picot', 'cluster-scallop']) {
      const { p, L } = edging(id);
      const k = p.graph.rounds.length - 1;
      const groups = new Map<number, { top: Pt; leg: Pt }[]>();
      for (const q of sts(p, L, k)) { const a = q.into[0]; if ('node' in a) groups.set(a.node, [...(groups.get(a.node) ?? []), q]); }
      let fans = 0;
      for (const g of groups.values()) {
        if (g.length < 5) continue;
        fans++;
        const mx = g.reduce((a, q) => a + q.top.x, 0) / g.length;
        expect(Math.abs(mx - g[0].leg.x), `${id}: fan centred over its stitch`).toBeLessThan(0.6);
        // the middle stitch the tallest: the ends drawn lower, not level with it
        const ys = g.map((q) => q.top.y), mid = g[Math.floor(g.length / 2)].top.y;
        expect(Math.max(ys[0], ys[ys.length - 1]), id).toBeGreaterThan(mid + 0.2);
        for (const q of g) expect(dist(q.top, q.leg), `${id}: a dc its own length`).toBeLessThan(2.6);
      }
      expect(fans, id).toBeGreaterThanOrEqual(6);
    }
  });
  it('graduated points: each stitch over its own stitch, not leaning across its neighbours', () => {
    const { p, L } = edging('points');
    const k = p.graph.rounds.length - 1;
    const row = sts(p, L, k);
    expect(row.length).toBeGreaterThan(40);
    for (const q of row) expect(Math.abs(q.top.x - q.leg.x), `st ${q.id}`).toBeLessThan(0.9);
  });
  it('filet: stitches worked into a space stand upright across it; a V-stitch keeps its legs together', () => {
    const { p, L } = edging('filet-diamond');
    let solid = 0;
    for (let k = 2; k < p.graph.rounds.length; k++) {
      for (const q of sts(p, L, k)) {
        const a = q.into[0];
        if (!('space' in a)) continue;
        expect(Math.abs(q.top.x - q.leg.x), `Row ${k} st ${q.id}`).toBeLessThan(0.05);
        solid++;
      }
    }
    expect(solid).toBeGreaterThanOrEqual(40);
    const V = edging('v-insertion');
    const R3 = sts(V.p, V.L, 3).filter((q) => 'space' in q.into[0]);
    expect(R3.length).toBe(16);
    for (let i = 0; i + 1 < R3.length; i += 2) {
      expect(dist(R3[i].leg, R3[i + 1].leg)).toBeLessThan(0.05);
      expect(dist(R3[i].top, R3[i + 1].top)).toBeGreaterThan(0.4);
    }
  });
});
