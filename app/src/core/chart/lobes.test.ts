/**
 * Lobes (lobes.ts, issue C-vine-leaf): a piece whose first round throws long chain loops out from the
 * centre ring and whose next round covers each loop on both sides, the rounds left open, is drawn as
 * a fan of lobes — each loop its own curve, the covering round's stitches standing on it — not spread
 * round a circle. The class is read from the stitch graph alone.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import type { Pattern } from '../graph';
import { chartToSvg, chartVerdict, layoutChart } from './index';
import { planLobes } from './lobes';
import type { ChartLayout, Pt } from './types';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const file = (rel: string): Pattern => {
  const r = compilePattern(readFileSync(ROOT + rel, 'utf8'));
  expect(r.pattern, rel).toBeTruthy();
  return r.pattern!;
};
const text = (src: string): Pattern => {
  const r = compilePattern(src);
  expect(r.pattern, src).toBeTruthy();
  return r.pattern!;
};
const lay = (p: Pattern) => layoutChart(p.graph, paramsFor(p));

const LEAF = 'data/corpus/vintage-riego-vine-leaf-3.cro';

// two lobes on a ring, turned rounds (as the vine leaf), a covered tip each, an edge round after
const TWO = [
  'title: Two lobes',
  'notation: 2',
  'Rnd 1: ch 6, sl st in first ch to form ring, turn, ch 8 (loop), sc in ring, ch 8, sc in ring, turn. (2 sc, 2 ch-8 sps)',
  'Rnd 2: (2 sc, 4 hdc, 4 dc, ch 3, 4 dc, 4 hdc, 2 sc) in next ch-8 sp, (2 sc, 4 hdc, 4 dc, ch 3, 4 dc, 4 hdc, 2 sc) in next ch-8 sp, sc in ring. (41, 2 ch-3 sps)',
  'Rnd 3: sc in next 10 sts, 3 sc in next ch-3 sp, sc in next 20 sts, 3 sc in next ch-3 sp, sc in next 10 sts, sk next st, fasten off. (46)',
].join('\n');

// four lobes, worked without a turn
const FOUR = [
  'title: Four lobes',
  'notation: 2',
  'Rnd 1: ch 8, sl st in first ch to form ring, ch 7 (loop), sc in ring, ch 7, sc in ring, ch 7, sc in ring, ch 7, sc in ring. (4 sc, 4 ch-7 sps)',
  'Rnd 2: (2 sc, 3 hdc, 3 dc, ch 2, 3 dc, 3 hdc, 2 sc) in each of next 4 ch-7 sps, sk next st, fasten off. (64, 4 ch-2 sps)',
].join('\n');

// the four lobes with the covering round joined round the centre: a ring of petals, not a leaf
const JOINED = [
  'title: Joined petals',
  'notation: 2',
  'Rnd 1: ch 8, sl st in first ch to form ring, ch 7 (loop), sc in ring, ch 7, sc in ring, ch 7, sc in ring, ch 7, sc in ring. (4 sc, 4 ch-7 sps)',
  'Rnd 2: (2 sc, 3 hdc, 3 dc, ch 2, 3 dc, 3 hdc, 2 sc) in each of next 4 ch-7 sps, sl st in first sc. (64, 4 ch-2 sps)',
].join('\n');

// short arches (ch 3) round the ring: a round of arches, not lobes
const ARCHES = [
  'title: Arches',
  'notation: 2',
  'Rnd 1: ch 6, sl st in first ch to form ring, ch 3 (loop), sc in ring, ch 3, sc in ring, ch 3, sc in ring, turn. (3 sc, 3 ch-3 sps)',
  'Rnd 2: (sc, hdc, dc, hdc, sc) in each of next 3 ch-3 sps. (15)',
].join('\n');

// long loops covered on one side only (fewer stitches than the loop holds): not lobes
const THIN = [
  'title: Thin loops',
  'notation: 2',
  'Rnd 1: ch 6, sl st in first ch to form ring, ch 8 (loop), sc in ring, ch 8, sc in ring, turn. (2 sc, 2 ch-8 sps)',
  'Rnd 2: 8 sc in each of next 2 ch-8 sps, sc in ring. (17)',
].join('\n');

const seg = (a: Pt, b: Pt, c: Pt, d: Pt) => {
  const o = (p: Pt, q: Pt, r: Pt) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
};
/** The polyline of a loop: its foot stitches' tops, then its chains in order. */
const loopLine = (L: ChartLayout, before: number, chains: number[], after: number): Pt[] =>
  [L.nodes[before], ...chains.map((c) => L.nodes[c]), L.nodes[after]].map((n) => ({ x: n.cx, y: n.cy }));

describe('lobes: the class, from the stitch graph', () => {
  it('the vine leaf is a piece of three lobes covered in its second round', () => {
    const plan = planLobes(file(LEAF).graph)!;
    expect(plan).toBeTruthy();
    expect(plan.loops.length).toBe(3);
    expect(plan.loops.map((l) => l.chains.length)).toEqual([11, 11, 11]);
    expect(plan.loops.map((l) => l.cover.length)).toEqual([20, 20, 20]);
    expect(plan.loops.map((l) => l.tip.length)).toEqual([4, 4, 4]);
    expect(plan.outer).toEqual([2]);
  });

  it('two lobes in turned rounds and four lobes in plain rounds are in the class', () => {
    expect(planLobes(text(TWO).graph)?.loops.length).toBe(2);
    expect(planLobes(text(FOUR).graph)?.loops.length).toBe(4);
  });

  it('a joined flower of petal loops, short arches, loops covered on one side and plain rounds are not', () => {
    for (const src of [JOINED, ARCHES, THIN]) expect(planLobes(text(src).graph), src.split('\n')[0]).toBeNull();
    for (const rel of ['spec/fixtures/flat_dc_circle.cro', 'spec/fixtures/extra/earlier/pointed_leaves.cro',
      'spec/fixtures/extra/earlier/layered_flower.cro', 'spec/fixtures/extra/earlier/picot_gather.cro',
      'data/corpus/vintage-kerzman-leaf-rosette-8.cro', 'spec/fixtures/extra/blocking/oval_mat.cro']) {
      expect(planLobes(file(rel).graph), rel).toBeNull();
    }
  });
});

describe('lobes: the layout', () => {
  const cases: [string, () => Pattern][] = [['vine leaf', () => file(LEAF)], ['two lobes', () => text(TWO)], ['four lobes', () => text(FOUR)]];

  for (const [label, get] of cases) {
    it(`${label}: rounds are lobed, the chart is faithful, symbols do not pile up`, () => {
      const p = get();
      const L = lay(p);
      const plan = planLobes(p.graph)!;
      for (const k of [plan.loopRound, plan.coverRound, ...plan.outer]) expect(L.rounds[k].lobed, `round ${k + 1}`).toBe(true);
      const v = chartVerdict(L);
      expect(v.failing).toEqual([]);
      expect(v.faithful).toBe(true);
      // no two symbols of a round on top of each other
      for (const R of L.rounds) {
        const ns = L.nodes.slice(R.first, R.last + 1).filter((n) => n.role !== 'travel' && n.role !== 'ringjoin');
        for (let i = 0; i < ns.length; i++) for (let j = i + 1; j < ns.length; j++) {
          expect(Math.hypot(ns[i].cx - ns[j].cx, ns[i].cy - ns[j].cy), `${R.label}: ${ns[i].id}/${ns[j].id}`).toBeGreaterThan(0.2);
        }
      }
      // every coordinate finite, the course coordinate monotone in the working direction
      for (const n of L.nodes) for (const q of [n.x, n.y, n.cx, n.cy, n.rot, n.s, n.r]) expect(Number.isFinite(q)).toBe(true);
      for (const R of L.rounds) {
        const c = L.nodes.slice(R.first, R.last + 1).filter((n) => n.course);
        for (let i = 1; i < c.length; i++) expect(R.dir * (c[i].s - c[i - 1].s)).toBeGreaterThanOrEqual(-1e-9);
      }
    });

    it(`${label}: stems are short and local — each stitch's top is its own height from its base`, () => {
      const p = get();
      const L = lay(p);
      const plan = planLobes(p.graph)!;
      const pitch = paramsFor(p);
      void pitch;
      for (const l of plan.loops) {
        for (const id of l.cover) {
          const n = L.nodes[id];
          expect(n.legs.length).toBe(1);
          const stem = Math.hypot(n.x - n.legs[0].x, n.y - n.legs[0].y);
          // a covering stitch stands on its loop: its base on the loop's line, its stem no longer than
          // a tall stitch (on the circle the vine leaf's stems were 4–10 units long)
          expect(stem, `node ${id}`).toBeLessThan(2.6);
          const line = loopLine(L, l.before, l.chains, l.after);
          const near = Math.min(...line.map((q) => Math.hypot(q.x - n.legs[0].x, q.y - n.legs[0].y)));
          expect(near, `node ${id} base off its loop`).toBeLessThan(1.2);
        }
      }
    });

    it(`${label}: the lobes are distinct — no loop crosses another, each lobe's tip apart from the others`, () => {
      const p = get();
      const L = lay(p);
      const plan = planLobes(p.graph)!;
      const lines = plan.loops.map((l) => loopLine(L, l.before, l.chains, l.after));
      for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
        const a = lines[i], b = lines[j];
        // (neighbouring loops share a foot stitch: their end segments are left out)
        for (let s = 1; s + 2 < a.length; s++) for (let t = 1; t + 2 < b.length; t++) {
          expect(seg(a[s], a[s + 1], b[t], b[t + 1]), `loops ${i + 1} and ${j + 1}`).toBe(false);
        }
      }
      // each loop's middle chain (the tip) is further from the ring than its feet and from the other tips
      const mid = plan.loops.map((l) => L.nodes[l.chains[Math.floor(l.chains.length / 2)]]);
      for (let i = 0; i < mid.length; i++) {
        expect(Math.hypot(mid[i].cx, mid[i].cy)).toBeGreaterThan(2);
        for (let j = i + 1; j < mid.length; j++) expect(Math.hypot(mid[i].cx - mid[j].cx, mid[i].cy - mid[j].cy)).toBeGreaterThan(2);
      }
    });

    it(`${label}: deterministic — the same chart every time`, () => {
      const a = lay(get()), b = lay(get());
      expect(JSON.stringify(a)).toBe(JSON.stringify(b));
      expect(chartToSvg(a)).toBe(chartToSvg(b));
    });
  }

  it('the vine leaf: three lobes fanned upwards from the ring, the middle one in the middle, the open side below', () => {
    const p = file(LEAF);
    const L = lay(p);
    const plan = planLobes(p.graph)!;
    const tips = plan.loops.map((l) => L.nodes[l.chains[5]]);
    // (screen y grows downwards) the middle tip straight above the ring, the outer ones out to the
    // sides at about the ring's height (the fan opens wide enough for their notches), none below it
    expect(tips[1].cy).toBeLessThan(-5);
    expect(Math.abs(tips[1].cx)).toBeLessThan(0.5);
    for (const t of [tips[0], tips[2]]) expect(t.cy).toBeLessThan(Math.abs(t.cx) * 0.5);
    expect(tips[1].cy).toBeLessThan(Math.min(tips[0].cy, tips[2].cy));
    // the outer lobes either side of the middle one
    expect(Math.sign(tips[0].cx - tips[1].cx)).toBe(-Math.sign(tips[2].cx - tips[1].cx));
    // the edge round (round 3) is drawn on the outline: each of its stitches near what it is worked into
    for (let id = L.rounds[2].first; id <= L.rounds[2].last; id++) {
      const n = L.nodes[id];
      if (!n.legs.length) continue;
      expect(Math.hypot(n.x - n.legs[0].x, n.y - n.legs[0].y), `node ${id}`).toBeLessThan(2);
    }
  });

  it('with the shapes off the piece is laid out as rounds, as before', () => {
    const p = file(LEAF);
    const L = layoutChart(p.graph, paramsFor(p), { shapes: false });
    expect(L.rounds.some((r) => r.lobed)).toBe(false);
  });
});
