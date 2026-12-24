// Earflaps in the filled-out view (flap.ts; physics.md §7.5).
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { axisOf } from './closedSurface';
import { npMean } from './detmath';
import { Flap, flapPart } from './flap';
import { buildNetwork, type Network } from './network';
import { closedParts, setupStuffing } from './stuff';

const HEAD = 'yarn: medium-4\nhook: 5.0mm\nnotation: 2\n\n';
/** a small cap of 36 stitches, its edge open, in joined rounds */
const CAP = `Rnd 1: mr, 6 sc in ring, join. (6)
Rnd 2: ch 1, 2 sc in each st around, join. (12)
Rnd 3: ch 1, *sc in next st, 2 sc in next st* x6, join. (18)
Rnd 4: ch 1, *sc in next 2 sts, 2 sc in next st* x6, join. (24)
Rnd 5: ch 1, *sc in next 3 sts, 2 sc in next st* x6, join. (30)
Rnd 6: ch 1, *sc in next 4 sts, 2 sc in next st* x6, join. (36)
Rnds 7-12: ch 1, sc in each st around, join. (36)
`;
const FLAP = (skip: number) => `Row 1: ${skip ? `sk next ${skip} sts of Rnd 12 of Hat, ` : ''}sc in next 9 sts of Rnd 12 of Hat, turn. (9)
Row 2: ch 1, sc in each st across, turn. (9)
Row 3: ch 1, sc2tog, sc in next 5 sts, sc2tog, turn. (7)
Row 4: ch 1, sc2tog, sc in next 3 sts, sc2tog, turn. (5)
Row 5: ch 1, sc in each st across, fasten off. (5)
`;
const netOf = (text: string): Network => { const c = compilePattern(text); if (!c.pattern) throw new Error(c.diagnostics.map((d) => d.message).join('; ')); return buildNetwork(c.pattern, paramsFor(c.pattern), simConfig); };
const hat = (...flaps: string[]) => netOf(`${HEAD}piece Hat:\n${CAP}\n${flaps.map((f, k) => `piece Flap ${'AB'[k]}:\n${f}\n`).join('')}make Hat: Hat.\n${flaps.map((_, k) => `make Flap ${'AB'[k]}: Flap ${'AB'[k]}.\n`).join('')}`);
const solve = (net: Network) => { const j = setupStuffing(net, simConfig, { stretch: 0.03, sewn: true }); j.run(Infinity); return { j, X: j.positions(), r: j.report() }; };
/** the hat's edge, and any point against it: angle, how far from the axis, how far past the edge */
function edge(j: ReturnType<typeof setupStuffing>, X: ArrayLike<number>) {
  const s = j.surfaces[0], band = s.rounds[s.rounds.length - 1], up = axisOf(s, X), o = [0, 1, 2].map((d) => npMean(band.map((i) => X[3 * i + d])));
  const at = (Y: ArrayLike<number>, i: number) => { const v = [0, 1, 2].map((d) => Y[3 * i + d] - o[d]), z = v[0] * up[0] + v[1] * up[1] + v[2] * up[2]; return { z, r: Math.sqrt(v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - z * z) }; };
  return { band, up, R: npMean(band.map((i) => at(X, i).r)), at };
}
const dist = (X: ArrayLike<number>, a: number, b: number) => Math.hypot(X[3 * a] - X[3 * b], X[3 * a + 1] - X[3 * b + 1], X[3 * a + 2] - X[3 * b + 2]);
const long = (X: ArrayLike<number>, st: number[]) => st.slice(1).reduce((s, i, k) => s + dist(X, i, st[k]), 0);

describe('an earflap', () => {
  it('is a part in rows on the open last round; nothing else is taken for one', () => {
    const net = hat(FLAP(2), FLAP(20)), a = flapPart(net, 1)!, b = flapPart(net, 2)!;
    expect(a).toMatchObject({ piece: 1, into: 0 }); expect(a.rows.map((r) => r.length)).toEqual([9, 9, 7, 5, 5]);
    expect(b.rows).toHaveLength(5); expect(flapPart(net, 0)).toBeNull();
    // worked round and round, or with chain loops, or into an earlier round (an ear)
    expect(flapPart(hat('Rnd 1: sc in each st of Rnd 12 of Hat. (36)\nRnd 2: sc in each st around. (36)\n'), 1)).toBeNull();
    expect(flapPart(hat('Row 1: sc in next 9 sts of Rnd 12 of Hat, turn. (9)\nRow 2: ch 1, sc in next st, *ch 3, sk next st, sc in next st* x4, turn. (5)\n'), 1)).toBeNull();
    const ear = hat('Row 1: sc in next 9 sts of Rnd 9 of Hat, turn. (9)\nRow 2: ch 1, sc in each st across, turn. (9)\n');
    expect(flapPart(ear, 1)).toBeNull(); expect(solve(ear).r).toMatchObject({ flaps: [], leftOut: ['Flap A'] });
  });
  // (on a cap 8 cm across a flap flattens a little towards its tip, 1 to 2 mm; on a real hat it stays within 1 mm)
  it('goes straight on down the wall, with the curve of the edge, as wide and long as its stitches', () => {
    const net = hat(FLAP(2), FLAP(20)), { j, X, r } = solve(net), E = edge(j, X);
    expect(j.converged()).toBe(true);
    expect(r).toMatchObject({ flaps: ['Flap A', 'Flap B'], leftOut: [], hung: [], sewn: true, crossings: 0 });
    for (const piece of [1, 2]) {
      const p = flapPart(net, piece)!;
      p.rows.forEach((st, k) => {
        const want = st.slice(1).reduce((s, i, q) => s + (net.width[i] + net.width[st[q]]) / 2, 0);
        expect(Math.abs(long(X, st) / want - 1)).toBeLessThan(0.02);
        for (const i of st) { const q = E.at(X, i); expect(Math.abs(q.r - E.R)).toBeLessThan(2.5); expect(Math.abs(q.z - (k + 1) * net.height[i])).toBeLessThan(1.5); }
      });
    }
    // round the edge, not across it: the outer stitches of row 1 lie nearer to each other than the row is long
    const top = flapPart(net, 1)!.rows[0];
    expect(dist(X, top[0], top[8])).toBeLessThan(0.95 * long(X, top));
  });
  it('leaves the hat as it is without flaps, and its stitches out of the filling', () => {
    const w = hat(FLAP(2), FLAP(20)), { j, X } = solve(w), bare = netOf(`${HEAD}${CAP}`), n = bare.nNodes, Y = solve(bare).X, ids = Array.from({ length: n }, (_, i) => i).filter((i) => i % 5 === 0);
    expect(w.graph.pieces![0].lastNode).toBe(n - 1); expect(Math.max(...j.surfaces[0].rounds.flat())).toBeLessThan(n);
    expect(j.filling.springs.n).toBe(bare.nParticles);
    let worst = 0;
    for (const a of ids) for (const b of ids) worst = Math.max(worst, Math.abs(dist(X, a, b) - dist(Y, a, b)));
    expect(worst).toBeLessThan(0.3);
  });
  it('taller stitches with turning chains, and a flap narrowed at one side only, which leans over to the other', () => {
    const net = hat(`Row 1: dc in next 10 sts of Rnd 12 of Hat, turn. (10)
Row 2: ch 2, dc in next 8 sts, dc2tog, turn. (9)
Row 3: ch 2, dc2tog, dc in next 7 sts, turn. (8)
Row 4: ch 2, dc in next 6 sts, dc2tog, fasten off. (7)
`), { j, X, r } = solve(net), E = edge(j, X), p = flapPart(net, 1)!;
    expect(r.flaps).toEqual(['Flap A']); expect(j.converged()).toBe(true);
    for (const i of p.rows.flat()) expect(Math.abs(E.at(X, i).r - E.R)).toBeLessThan(3);
    for (const i of p.ids) expect(Number.isFinite(X[3 * i])).toBe(true);
    // the straight side stays over its stitch of the hat, the other comes in
    const side = (st: number[], k: 0 | 1) => { const e = [st[0], st[st.length - 1]].sort((a, b) => dist(X, a, p.rows[0][0]) - dist(X, b, p.rows[0][0])); return e[k]; };
    const angle = (i: number) => Math.atan2(X[3 * i + 1], X[3 * i]), turn = (a: number, b: number) => Math.abs(((angle(a) - angle(b) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI) * E.R;
    const moved = [0, 1].map((k) => turn(side(p.rows[0], k as 0 | 1), side(p.rows[3], k as 0 | 1))).sort((a, b) => a - b);
    expect(moved[0]).toBeLessThan(6); expect(moved[1]).toBeGreaterThan(10);
  });
  it('a tie at the tip is left out, and pulls on nothing', () => {
    const net = hat(FLAP(2).replace('sc in each st across, fasten off', 'sc in each st across, ch 20, fasten off')), p = flapPart(net, 1)!, { j, X, r } = solve(net), plain = solve(hat(FLAP(2))).X;
    const tie = net.graph.nodes.map((_, i) => i).filter((i) => i > p.ids[p.ids.length - 1]);
    expect(tie).toHaveLength(20); expect(j.converged()).toBe(true); expect(r.flaps).toEqual(['Flap A']);
    for (const i of tie) expect(X[3 * i]).toBeNaN();
    for (const i of p.ids) expect(dist([X[3 * i], X[3 * i + 1], X[3 * i + 2], plain[3 * i], plain[3 * i + 1], plain[3 * i + 2]], 0, 1)).toBeLessThan(0.3);
  });
  it('comes to rest near where it starts: straight down is assumed, and a leaning start still leans', () => {
    const net = hat(FLAP(2)), { j, X } = solve(net), E = edge(j, X), p = flapPart(net, 1)!, tip = p.rows[4];
    const from = (move?: (x: number, z: number, R: number) => [number, number, number]) => { const Y = Float64Array.from(X), F = new Flap(net, Y, p, E.band, E.up, move); expect(F.run()).toBe('done'); expect(F.converged).toBe(true); return { out: npMean(tip.map((i) => E.at(Y, i).r)) - E.R, E: F.energy }; };
    const own = from(), shaken = from((x, z, R) => [(x + Math.sin(3.7 * x + z)) / R, R + Math.sin(5.1 * x + 2 * z), z + Math.sin(2.3 * x + 3 * z)]), lean = from((x, z, R) => [x / R, R + 0.34 * z, 0.94 * z]);
    expect(Math.abs(own.out)).toBeLessThan(1.5); expect(Math.abs(shaken.out - own.out)).toBeLessThan(1.8);
    expect(lean.out - own.out).toBeGreaterThan(3);
    // at rest as well: next to nothing against one stitch pulled 1 mm longer (0.08)
    for (const v of [own, shaken, lean]) expect(v.E).toBeLessThan(1e-3);
  });
  it('can stop and go on, and leaves the network as it was', () => {
    const net = hat(FLAP(2), FLAP(20)), L = Float64Array.from(net.L), k = Float64Array.from(net.k), whole = solve(net).X, j = setupStuffing(net, simConfig, { stretch: 0.03, sewn: true });
    let n = 0;
    while (j.run(performance.now() + 1) === 'running') n++;
    expect(n).toBeGreaterThan(3); expect(j.positions()).toEqual(whole); expect(net.L).toEqual(L); expect(net.k).toEqual(k);
  });
  it('a strip on a round that is drawn shut (a tail on a ball) is no flap', () => {
    const net = netOf(`${HEAD}piece Ball:\nRnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: ch 1, 2 sc in each st around, join. (12)\nRnds 3-5: ch 1, sc in each st around, join. (12)\nRnd 6: ch 1, sc2tog x6, join. (6)\npiece Tail:\nRow 1: sc in next 3 sts of Rnd 6 of Ball, turn. (3)\nRows 2-4: ch 1, sc in each st across, turn. (3)\nmake Ball: Ball.\nmake Tail: Tail.\n`);
    expect(flapPart(net, 1)).not.toBeNull(); expect(solve(net).r).toMatchObject({ flaps: [], leftOut: ['Tail'], sewn: false });
  });
  it('a hat not shown as sewn on has no flaps to show: the piece is open, as before', () => {
    expect(closedParts(hat(FLAP(2)))).toMatchObject({ ok: false, reason: 'open', stitches: 36 });
  });
});
