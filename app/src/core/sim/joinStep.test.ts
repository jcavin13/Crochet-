// physics.md §3 "The step up into a round" (SPEC_NOTES N31): the yarn from a round's joining slip stitch, or from
// its last chain, to the next round's first stitch reaches that stitch's foot and then up its height. It used to be
// one stitch's width, tied to the top, which pulled every join the same way and the middles of doilies off centre.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Pattern } from '../graph';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { blockFlat } from './blockflat';
import { buildNetwork, BEND_COURSE, COURSE, type Network } from './network';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const text = (t: string): Pattern => {
  const r = compilePattern(t);
  if (!r.pattern) throw new Error(JSON.stringify(r.diagnostics.slice(0, 2)));
  return r.pattern;
};
const file = (p: string) => text(readFileSync(root + p, 'utf8'));
const net = (body: string) => { const p = text(`title: t\nterms: US\nyarn: worsted-4\nhook: 5.0mm\nnotation: 2\n\n${body}\n`); return buildNetwork(p, paramsFor(p)); };
/** Rest length of the course (or course bend) spring from the first node of round r back over `d` nodes. */
function step(n: Network, r: number, d = 1, kind = COURSE): { L: number; h: number; w: number; from: string } {
  const i = n.graph.nodes.findIndex((x) => x.round === r);
  for (let q = 0; q < n.m; q++) if (n.kind[q] === kind && Math.max(n.I[q], n.J[q]) === i && Math.min(n.I[q], n.J[q]) === i - d) {
    return { L: n.L[q], h: n.height[i], w: n.width[i], from: n.graph.nodes[i - 1].type };
  }
  throw new Error('no such spring');
}

describe('the step from a round to the next', () => {
  const base = 'Rnd 1: mr, 12 dc in ring, join. (12)\n';
  it('into the same stitch: the stitch stands its height above the join', () => {
    const s = step(net(`${base}Rnd 2: 2 dc in same st, 2 dc in each of next 11 sts, join. (24)`), 1);
    expect(s.from).toBe('slst');
    expect(s.L).toBeCloseTo(s.h, 6);
  });
  it('into a later stitch: its height and at most one ordinary step along, however many are skipped', () => {
    const near = step(net(`${base}Rnd 2: sk next st, dc in next st, ch 1, *dc in next st, ch 1* x10, join.`), 1);
    const far = step(net(`${base}Rnd 2: sk next 5 sts, dc in next st, ch 1, *dc in next st, ch 1* x6, join.`), 1);
    for (const s of [near, far]) {
      expect(s.L).toBeGreaterThan(s.h);
      expect(s.L).toBeLessThanOrEqual(Math.hypot(s.h, s.w) + 1e-9);
    }
  });
  it('into a chain loop: its height and the way along the loop to its foot; the bend across the join too', () => {
    const loops = `${base}Rnd 2: ch 1, sc in same st, ch 7, sk next st, *sc in next st, ch 7, sk next st* x5, join. (6 sc, 6 ch-7 sps)\n`;
    const n = net(`${loops}Rnd 3: dc in next ch-7 sp, ch 7, *dc in next ch-7 sp, ch 7* x5, join.`);
    const s = step(n, 2);
    expect(s.L).toBeGreaterThan(Math.hypot(s.h, 1.3 * s.w));
    expect(step(n, 2, 2, BEND_COURSE).L).toBeGreaterThan(Math.hypot(s.h, 1.3 * s.w));
  });
  const loops7 = `${base}Rnd 2: ch 1, sc in same st, ch 7, sk next st, *sc in next st, ch 7, sk next st* x5, join. (6 sc, 6 ch-7 sps)\n`;
  /** the springs between two consecutive (or next but one) nodes of the yarn */
  const spring = (n: Network, a: number, b: number) => {
    for (let q = 0; q < n.m; q++) if ((n.kind[q] === COURSE || n.kind[q] === BEND_COURSE) && Math.min(n.I[q], n.J[q]) === a && Math.max(n.I[q], n.J[q]) === b) return { L: n.L[q], slack: n.slack[q] === 1 };
    throw new Error('no such spring');
  };
  it('a loop hangs free of the join: the yarn into it only pulls, at the length of the way there and up', () => {
    const n = net(`${loops7}Rnd 3: dc in next ch-7 sp, ch 7, *dc in next ch-7 sp, ch 7* x5, join.`);
    const i = n.graph.rounds[2].first, sp = n.graph.spaces.find((s) => s.kind === 'chsp' && s.chains.includes(n.anchors[i][0]))!;
    const c = n.width[sp.chains[0]], at = sp.chains.indexOf(n.anchors[i][0]);
    const s = spring(n, i - 1, i);
    expect(s.slack).toBe(true);
    // from the sc the join is in to the loop's first chain, along to the dc's foot, and up the dc
    expect(s.L).toBeCloseTo((n.width[n.anchors[i - 1][0]] + c) / 2 + at * c + n.height[i], 6);
    // the bend over the dc to the next chain is no shorter than the two steps it spans
    expect(spring(n, i - 1, i + 1).L).toBeCloseTo(s.L + spring(n, i, i + 1).L, 6);
  });
  it('a slip stitch into a loop sits where the round\'s first stitch is worked, and takes none of the loop', () => {
    const n = net(`${loops7}Rnd 3: sl st in next ch-7 sp, ch 1, sc in same sp, ch 7, *sc in next ch-7 sp, ch 7* x5, join.`);
    const f = n.graph.rounds[2].first, sc = n.graph.nodes.filter((d) => d.round === 2 && d.type === 'sc').map((d) => d.id);
    const place = (i: number) => n.graph.spaces.find((s) => s.kind === 'chsp' && s.chains.includes(n.anchors[i][0]))!.chains.indexOf(n.anchors[i][0]);
    expect(n.graph.nodes[f].type).toBe('slst');
    expect(n.anchors[f]).toEqual(n.anchors[sc[0]]);
    expect(new Set(sc.map(place)).size).toBe(1);
    // a starting chain that counts stands on its slip stitch, which keeps a stitch's share
    const m = net(`${loops7}Rnd 3: sl st in next ch-7 sp, ch 3 (counts as dc), 2 dc in same sp, ch 5, *3 dc in next ch-7 sp, ch 5* x5, join.`);
    const g = m.graph.rounds[2].first;
    expect(m.anchors[g]).not.toEqual(m.anchors[g + 4]);
  });
  it('slip stitches travelling to the first stitch step from stitch to stitch, not their own width', () => {
    const n = net(`${base}Rnd 2: sl st in next 2 sts, sc in next st, ch 3, *sc in next st, ch 3* x9, join.`), i = n.graph.rounds[1].first;
    const apart = (a: number, b: number) => (n.width[n.anchors[a][0]] + n.width[n.anchors[b][0]]) / 2;
    expect(spring(n, i, i + 1).L).toBeGreaterThan((n.width[i] + n.width[i + 1]) / 2);
    expect(spring(n, i + 1, i + 2).L).toBeGreaterThan(n.height[i + 2]);
    for (const q of [i, i + 1]) expect(spring(n, q, q + 1).L).toBeLessThanOrEqual(Math.hypot(n.height[q + 1], apart(q, q + 1)) + 1e-9);
    // a round of slip stitches only is not a way to anywhere
    const e = net(`${base}Rnd 2: sl st in each st around.`), k = e.graph.rounds[1].first;
    expect(spring(e, k + 2, k + 3).L).toBeCloseTo(e.width[k], 6);
  });
  it('a spiral that ends on a chain loop steps up as well; one that ends on a stitch keeps its own rule', () => {
    const lace = step(net('Rnd 1: mr, 12 dc in ring. (12)\nRnd 2: *dc in next st, ch 1* x12.\nRnd 3: *dc in next dc, ch 1* x12.'), 2);
    expect(lace.from).toBe('ch');
    expect(lace.L).toBeGreaterThanOrEqual(lace.h);
    const solid = step(net('Rnd 1: mr, 12 sc in ring. (12)\nRnd 2: 2 sc in each st around. (24)\nRnd 3: *sc in next st, inc* x12. (36)'), 2);
    expect(solid.from).toBe('sc');
    expect(solid.L).toBeGreaterThanOrEqual(solid.h);
  });
  it('a starting chain still climbs chain by chain', () => {
    const s = step(net(`${base}Rnd 2: ch 3 (counts as dc), dc in same st, 2 dc in each of next 11 sts, join. (24)`), 1);
    expect(s.L).toBeLessThan(s.w + 1e-9);
  });
});

/** How far the first round's middle is from the last round's, blocked, mm. */
function offCentre(p: Pattern): number {
  const n = buildNetwork(p, paramsFor(p)), X = blockFlat(n).positions, last = n.graph.rounds.length - 1;
  const mid = (r: number) => { let x = 0, y = 0, k = 0; n.graph.nodes.forEach((d, i) => { if (d.round === r) { x += X[3 * i]; y += X[3 * i + 1]; k++; } }); return [x / k, y / k]; };
  const a = mid(0), b = mid(last);
  return Math.hypot(a[0] - b[0], a[1] - b[1]);
}
describe('the middle of a blocked doily stays in the middle', () => {
  it('Mee column wheel (10.7 mm off before)', () => expect(offCentre(file('data/corpus/vintage-mee-doily-column-wheel-10.cro'))).toBeLessThan(2.5), 120000);
  it('pineapple ring (1.1 mm off before)', () => expect(offCentre(file('data/presets/doily/pineapple-ring.cro'))).toBeLessThan(0.6), 120000);
  it('Mee loop wheel (4.3 mm off before the loops hung free)', () => expect(offCentre(file('data/corpus/vintage-mee-doily-loop-wheel-10.cro'))).toBeLessThan(1), 120000);
  it('Clark coaster, two rounds worked behind (3.8 mm)', () => expect(offCentre(file('data/corpus/vintage-clark-coaster-doily-11.cro'))).toBeLessThan(1.5), 120000);
  it('White mat of leaves, a round that starts at a leaf\'s tip (6.5 mm)', () => expect(offCentre(file('data/corpus/vintage-white-mat-leaves-8.cro'))).toBeLessThan(2), 120000);
});
