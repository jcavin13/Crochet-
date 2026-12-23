// physics.md §3 "Two stitches of unlike height side by side" (SPEC_NOTES N45): the course spring between neighbours is as long
// as the way from top to top; a leaning shell stitch, a levelled edge and a chain are not lengthened.
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { BEND_COURSE, buildNetwork, COURSE, type Network } from './network';

const net = (body: string, o = {}) => {
  const r = compilePattern(`title: t\nterms: US\nyarn: worsted-4\nhook: 5.0mm\nnotation: 2\n\n${body}\n`);
  if (!r.pattern) throw new Error(JSON.stringify(r.diagnostics.slice(0, 2)));
  return buildNetwork(r.pattern, paramsFor(r.pattern), undefined, o);
};
const L = (n: Network, a: number, b: number, kind = COURSE) => { for (let q = 0; q < n.m; q++) if (n.kind[q] === kind && Math.min(n.I[q], n.J[q]) === a && Math.max(n.I[q], n.J[q]) === b) return n.L[q]; throw new Error(`no spring ${a}-${b}`); };
const w2 = (n: Network, a: number, b: number) => (n.width[a] + n.width[b]) / 2;
const row = (n: Network, k: number) => n.graph.nodes.map((_, i) => i).filter((i) => n.graph.nodes[i].round === k && n.graph.nodes[i].type !== 'ch');
const ROW1 = 'Row 1: ch 13, sc in 2nd ch from hook, sc in each ch across. (12)\n';

describe('the climb between neighbours (N45)', () => {
  it('sc beside dc over a level row: the way from top to top, once; dc beside dc unchanged', () => {
    const n = net(`${ROW1}Row 2: ch 1, sc in next 3 sts, dc in next 3 sts, sc in next 6 sts. (12)`), r = row(n, 1), [a, b, c] = [r[2], r[3], r[4]];
    expect(n.height[b]).toBeGreaterThan(n.height[a]);
    expect(L(n, a, b)).toBeCloseTo(Math.hypot(w2(n, a, b), n.height[b] - n.height[a]), 9);
    expect(L(n, b, c)).toBeCloseTo(w2(n, b, c), 9);
    expect(L(n, a, c, BEND_COURSE)).toBeCloseTo(Math.hypot(w2(n, a, b) + w2(n, b, c), n.height[c] - n.height[a]), 9);
  });
  it('a row that levels the one below (dc over sc, sc over dc) does not climb', () => {
    const n = net(`${ROW1}Row 2: ch 1, sc in next 3 sts, dc in next 3 sts, sc in next 6 sts. (12)\nRow 3: ch 1, dc in next 6 sts, sc in next 3 sts, dc in next 3 sts. (12)`), r = row(n, 2);
    const [a, b] = [r[5], r[6]];
    expect(n.graph.nodes[a].type).not.toBe(n.graph.nodes[b].type);
    expect(L(n, a, b)).toBeCloseTo(w2(n, a, b), 9);
  });
  it('a full shell leans down to the sc beside it: far less than an upright dc', () => {
    const n = net(`${ROW1}Row 2: ch 1, sc in next st, sk next 2 sts, 5 dc in next st, sk next 2 sts, sc in next 6 sts. (12)`), r = row(n, 1), [a, b] = [r[0], r[1]];
    const up = Math.hypot(w2(n, a, b), n.height[b] - n.height[a]);
    expect(L(n, a, b) - w2(n, a, b)).toBeLessThan(0.5 * (up - w2(n, a, b)));
  });
  it('only at an edge: under a further row the tops are laid level, and keep their mean width', () => {
    const n = net(`${ROW1}Row 2: ch 1, sc in next 3 sts, dc in next 3 sts, sc in next 6 sts. (12)\nRow 3: ch 1, sc in each st across. (12)`), r = row(n, 1);
    expect(L(n, r[2], r[3])).toBeCloseTo(w2(n, r[2], r[3]), 9);
  });
  it('chains beside a tall stitch and version 1 are as they were', () => {
    const n = net('Rnd 1: mr, 12 sc in ring, join. (12)\nRnd 2: ch 1, *sc in next st, ch 2, dc in next st, dc in next st* x4, join.');
    const nd = n.graph.nodes, i = nd.findIndex((x, q) => x.type === 'ch' && x.round === 1 && nd[q + 1]?.type === 'dc');
    expect(i).toBeGreaterThan(0);
    // the chain's own length, bent to its round (a chord): no climb
    expect(L(n, i, i + 1)).toBeLessThanOrEqual(w2(n, i, i + 1) + 1e-9);
    const v = net(`${ROW1}Row 2: ch 1, sc in next 3 sts, dc in next 3 sts, sc in next 6 sts. (12)`, { version: 1 }), r = row(v, 1);
    expect(L(v, r[2], r[3])).toBeCloseTo(w2(v, r[2], r[3]), 9);
  });
  it('only in patterns worked in rows: not in a round, nor under a border worked in rounds', () => {
    const climbs = (n: Network) => { let k = 0; for (let q = 0; q < n.m; q++) { const a = Math.min(n.I[q], n.J[q]), b = Math.max(n.I[q], n.J[q]), N = n.graph.nodes; if (n.kind[q] === COURSE && b < n.nNodes && N[a].round === N[b].round && n.height[a] !== n.height[b] && N[a].type !== 'ch' && N[b].type !== 'ch' && n.L[q] > w2(n, a, b) + 1e-9) k++; } return k; };
    const flat = `${ROW1}Row 2: ch 1, sc in next 3 sts, dc in next 3 sts, sc in next 6 sts. (12)`;
    expect(climbs(net(flat))).toBe(2);
    expect(climbs(net('Rnd 1: mr, 12 sc in ring, join. (12)\nRnd 2: ch 1, *sc in next 3 sts, dc in next 3 sts* x2, join. (12)'))).toBe(0);
    expect(climbs(net(`${flat}\nRnd 3: ch 1, 3 sc in corner, sc in next 10 sts, 3 sc in corner, sc in next 2 row ends, 3 sc in corner, sc in each ch across to corner, 3 sc in corner, sc in next 2 row ends, join.`))).toBe(0);
  });
});
