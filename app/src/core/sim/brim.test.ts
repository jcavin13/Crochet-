// A hat's brim in the filled-out view (brim.ts; physics.md §7.5).
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { brimRound, hatStyle, planHat, randomHat, type HatDesign, type HatPlan } from '../hat';
import { simConfig, stitchParam } from '../params';
import { axisOf } from './closedSurface';
import { npMean } from './detmath';
import { formOf } from './formStart';
import { buildNetwork, countsAsStitch, roundNodeIds, type Network } from './network';
import { closedParts, setupStuffing } from './stuff';
import { Brim } from './brim';

const TAU = 2 * Math.PI;
const hat = (style: 'bucket' | 'sun' | 'beanie' | 'baby', more: Partial<HatDesign> = {}) => {
  const plan = planHat({ ...hatStyle(style).design, size: 'preemie', ...more });
  return { plan, net: buildNetwork(compilePattern(plan.text).pattern!, plan.params, simConfig), brim: brimRound(plan) };
};
const solve = (h: { net: Network; brim?: number }, brim = h.brim) => { const j = setupStuffing(h.net, simConfig, { stretch: 0.03, sewn: true, brim }); j.run(Infinity); return { j, X: j.positions(), r: j.report() }; };
/** every round from the band on: how far out from the band's middle, and how far on along `up` */
function rounds(net: Network, X: ArrayLike<number>, up: number[], from: number) {
  const st = (r: number) => roundNodeIds(net.graph, r).filter((i) => countsAsStitch(net.graph.nodes[i])), o = [0, 1, 2].map((d) => npMean(st(from - 1).map((i) => X[3 * i + d])));
  return net.graph.rounds.slice(from - 1).map((_, k) => {
    const q = st(from - 1 + k).map((i) => { const v = [0, 1, 2].map((d) => X[3 * i + d] - o[d]), z = v[0] * up[0] + v[1] * up[1] + v[2] * up[2]; return { z, r: Math.sqrt(Math.max(0, v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - z * z)) }; });
    return { r: npMean(q.map((v) => v.r)), z: npMean(q.map((v) => v.z)), tilt: Math.max(...q.map((v) => v.z)) - Math.min(...q.map((v) => v.z)) };
  });
}
/** the edge by its counts (mm from the middle), and the drop of an even cone out to it */
const byCounts = (p: HatPlan) => {
  const w = stitchParam(p.params, p.design.stitch).width, b = p.rounds.filter((r) => r.part === 'brim'), edge = (b[b.length - 1].count * w) / TAU, long = b.reduce((s, r) => s + r.height, 0);
  return { edge, drop: Math.sqrt(long ** 2 - (edge - (p.stitches * w) / TAU) ** 2) };
};

describe("a hat's brim, filled out", () => {
  it('the plan says where a set-on brim begins; an edge that goes straight on has none', () => {
    const { plan, brim } = hat('sun');
    expect(plan.rounds[brim!].part).toBe('brim'); expect(plan.rounds[brim! - 1].part).toBe('sides');
    expect(hat('beanie').brim).toBeUndefined(); expect(hat('baby').brim).toBeUndefined();
  });
  it.each([['bucket', 'sc'], ['bucket', 'hdc'], ['bucket', 'dc'], ['sun', 'sc'], ['sun', 'hdc'], ['sun', 'dc']] as const)('%s %s: as wide as its stitches make it, and down like an even cone', (style, stitch) => {
    const h = hat(style, { stitch }), { j, X, r } = solve(h), q = rounds(h.net, X, axisOf(j.surfaces[0], X), h.brim!), edge = q[q.length - 1], want = byCounts(h.plan);
    expect(j.converged()).toBe(true); expect(r.crossings).toBe(0);
    // (with the filling pushing on it, it came out 4 to 10 % too narrow)
    expect(Math.abs(edge.r / want.edge - 1)).toBeLessThan(0.02);
    expect(Math.abs(edge.z - want.drop)).toBeLessThan(6);
    // the band is flat, and so is every round of the brim
    expect(q[0].tilt).toBeLessThan(0.5);
    for (const v of q.slice(1)) expect(v.tilt).toBeLessThan(0.5);
    // it goes on away from the crown and stays outside it: each round further out or further down
    q.slice(1).forEach((v, k) => { expect(v.r).toBeGreaterThan(q[k].r - 0.5); expect(v.z).toBeGreaterThan(q[k].z - 1); });
  });
  it('the filling ends at the band, and the hat above it is the one without a brim', () => {
    const h = hat('sun', { stitch: 'hdc' }), { j, X } = solve(h), c = closedParts(h.net, true, simConfig, h.brim), n = h.net.graph.nodes.findIndex((v) => v.round >= h.brim!);
    if (!c.ok) throw new Error(c.reason);
    expect(Math.max(...j.surfaces[0].rounds.flat())).toBeLessThan(n);
    expect(c.surfaces[0].surface.rounds).toHaveLength(h.brim!);
    // the same hat, ended at the band
    const text = h.plan.text.split('\n').filter((l) => !/^Rnds? /.test(l) || Number(/^Rnds? (\d+)/.exec(l)![1]) <= h.brim!).join('\n'), bare = buildNetwork(compilePattern(text).pattern!, h.plan.params, simConfig);
    expect(bare.nNodes).toBe(n);
    const Y = solve({ net: bare }).X, ids = Array.from({ length: n }, (_, i) => i).filter((i) => i % 9 === 0), dist = (P: ArrayLike<number>, a: number, b: number) => Math.hypot(P[3 * a] - P[3 * b], P[3 * a + 1] - P[3 * b + 1], P[3 * a + 2] - P[3 * b + 2]);
    let worst = 0;
    for (const a of ids) for (const b of ids) worst = Math.max(worst, Math.abs(dist(X, a, b) - dist(Y, a, b)));
    // (its own edge is not quite flat; with the brim filled as well, the band came out 10 mm wider)
    expect(worst).toBeLessThan(1.5);
  });
  it('one brim from different starts; turned up it stays up, at the same width', () => {
    const h = hat('sun'), { j, X } = solve(h), F = formOf(h.net, simConfig)!, s = j.surfaces[0], up = axisOf(s, X), band = s.rounds[s.rounds.length - 1], b = h.brim!, n = F.R.length - b;
    const from = (at: (k: number) => [number, number]) => { const Y = Float64Array.from(X), B = new Brim(h.net, Y, F, b, band, up, Array.from({ length: n }, (_, k) => at(k)).flat()); expect(B.run()).toBe('done'); expect(B.converged).toBe(true); return rounds(h.net, Y, up, b).at(-1)!; };
    const own = rounds(h.net, X, up, b).at(-1)!, flat = from((k) => [F.R[b + k], 0.01 * k]), shaken = from((k) => [F.R[b + k] + 3 * Math.sin(3.1 * k), 5 * (k + 1) + 3 * Math.sin(7.3 * k)]), turned = from((k) => [F.R[b + k], -4 * (k + 1)]);
    for (const v of [flat, shaken]) { expect(Math.abs(v.z - own.z)).toBeLessThan(1.5); expect(Math.abs(v.r - own.r)).toBeLessThan(0.5); }
    expect(turned.z).toBeLessThan(0); expect(Math.abs(turned.r - own.r)).toBeLessThan(0.5);
  });
  it('no step of the brim turns up: started as the staircase its counts are, this one came to rest half as deep', () => {
    const plan = planHat(randomHat(13)), h = { plan, net: buildNetwork(compilePattern(plan.text).pattern!, plan.params, simConfig), brim: brimRound(plan) };
    expect(plan.design).toMatchObject({ brim: 'bucket', size: 'adult-xl' });
    const { j, X } = solve(h), q = rounds(h.net, X, axisOf(j.surfaces[0], X), h.brim!);
    expect(Math.abs(q[q.length - 1].z - byCounts(plan).drop)).toBeLessThan(6);
    q.slice(1).forEach((v, k) => expect(v.z).toBeGreaterThan(q[k].z));
  });
  it('can stop and go on, and leaves the network as it was', () => {
    const h = hat('bucket', { stitch: 'dc' }), L = Float64Array.from(h.net.L), k = Float64Array.from(h.net.k), whole = solve(h).X, j = setupStuffing(h.net, simConfig, { stretch: 0.03, brim: h.brim });
    let n = 0;
    while (j.run(performance.now() + 2) === 'running') { n++; for (let i = 0; i < h.net.nNodes; i++) if (h.net.graph.nodes[i].round < h.brim!) expect(Number.isFinite(j.positions()[3 * i])).toBe(true); }
    expect(n).toBeGreaterThan(3); expect(j.positions()).toEqual(whole);
    expect(h.net.L).toEqual(L); expect(h.net.k).toEqual(k);
  });
});
