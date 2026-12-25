import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { simConfig } from '../params';
import { buildNetwork } from '../sim';
import { knotOf, KNOTS, ropeLine } from './curves';
import { fabricOf, topologyOf } from './fabric';
import { circleStitches, discArea, lnOf, radiusOf, rimStitches } from './laws';
import { alexanderAt, jones, jonesWords, linking, type P3 } from './measure';
import { mathDesign, mostOf, planMaths, readSource, settled } from './plan';
import { shapeOf } from './shape';
import { PIECES, type PieceId } from './types';
import { NAMES } from './about';
import { factsOf } from './facts';

const topo = (text: string) => { const c = compilePattern(text); expect(c.diagnostics.filter((d) => d.severity !== 'info').map((d) => d.message)).toEqual([]); const p = c.pattern!, net = buildNetwork(p.graph, planMaths(mathDesign('torus')).params, simConfig); return topologyOf(fabricOf(net)); };
const text = (body: string) => `title: t\nnotation: 2\n\n${body}\n`;

describe('the surface read from the stitches', () => {
  it('knows a disc, a ball, a tube and a ring', () => {
    expect(topo(text('Rnd 1: mr, 6 sc in ring.\nRnd 2: inc x6. (12)\nRnd 3: *sc, inc* x6. (18)'))).toMatchObject({ euler: 1, twoSided: true, faults: 0, genus: 0, pieces: 1 });
    expect(topo(text('Rnd 1: mr, 6 sc in ring.\nRnd 2: inc x6. (12)\nRnd 3: sc in each st around. (12)\nRnd 4: dec x6. (6)'))).toMatchObject({ euler: 2, twoSided: true, rims: [], genus: 0 });
    const tube = topo(text('Rnd 1: ch 9, join to form ring, sc in each ch of ring. (9)\nRnds 2-5: sc in each st around. (9)')); expect(tube).toMatchObject({ euler: 0, twoSided: true, faults: 0 }); expect(tube.rims).toHaveLength(2);
    expect(topo(text('Rnd 1: ch 9, join to form ring, sc in each ch of ring. (9)\nRnds 2-9: sc in each st around. (9)\nRnd 10: *sc2tog (in next st, in other side of next ch of Rnd 1)* x9. (9)'))).toMatchObject({ euler: 0, twoSided: true, rims: [], genus: 1, faults: 0 });
  });
  it('both sides of a ring of chains, one after the other, make a Möbius band; one side alone a plain band', () => {
    const m = topo(text('Foundation: ch 20, join to form ring.\nRnd 1: sc in each ch of ring, sc in other side of each ch across. (40)\nRnd 2: sc in each st around. (40)'));
    expect(m).toMatchObject({ euler: 0, twoSided: false, genus: 1, faults: 0 }); expect(m.rims).toHaveLength(1);
    expect(topo(text('Foundation: ch 20, join to form ring.\nRnd 1: sc in each ch of ring. (20)\nRnd 2: sc in each st around. (20)'))).toMatchObject({ euler: 0, twoSided: true });
  });
  it('one word tells a Klein bottle from a torus: "corresponding" or "next"', () => {
    const klein = planMaths(mathDesign('klein', { size: 1 })).text, k = topo(klein), t = topo(klein.replace('in corresponding st', 'in next st'));
    expect(k).toMatchObject({ euler: -1, twoSided: false, faults: 0, pieces: 1, genus: 2 }); expect(k.rims).toHaveLength(1);
    expect(t).toMatchObject({ euler: -1, twoSided: true, genus: 1 });
  });
});

/** What theory says of every piece: V − E + F, sides, edges, genus (crosscaps when one-sided), pieces. */
const THEORY: Record<Exclude<PieceId, 'reef'>, [number, 1 | 2, number, number, number]> = {
  mobius: [0, 1, 1, 1, 1], half: [0, 2, 2, 0, 1], third: [0, 1, 3, 1, 2], chain: [0, 1, 5, 5, 5], klein: [-1, 1, 1, 2, 1], kleinhat: [-1, 1, 1, 2, 1], torus: [0, 2, 0, 1, 1], double: [-2, 2, 0, 2, 1], triple: [-4, 2, 0, 3, 1], mug: [0, 2, 0, 1, 1],
  unknot: [0, 2, 0, 1, 1], trefoil: [0, 2, 0, 1, 1], trefoilleft: [0, 2, 0, 1, 1], eight: [0, 2, 0, 1, 1], hopf: [0, 2, 0, 2, 2], solomon: [0, 2, 0, 2, 2], borromean: [0, 2, 0, 3, 3], hopfband: [0, 2, 2, 0, 1], trefoilband: [0, 1, 1, 1, 1], seifert: [-1, 2, 1, 1, 1], trousers: [-1, 2, 3, 0, 1],
  hyperbolic: [1, 2, 1, 0, 1], trumpet: [1, 2, 1, 0, 1], coral: [1, 2, 1, 0, 1],
};
describe('every piece in every size', () => {
  it.each(PIECES.filter((p) => p !== 'reef'))('%s compiles without a warning and is what it says', (piece) => {
    const [euler, sides, edges, genus, pieces] = THEORY[piece as keyof typeof THEORY];
    for (let size = 1; size <= mostOf(piece); size++) {
      const d = mathDesign(piece, { size }), t = topo(planMaths(d).text);
      expect({ size, euler: t.euler, sides: t.twoSided ? 2 : 1, edges: t.rims.length, genus: t.genus, pieces: t.pieces, faults: t.faults }).toEqual({ size, euler, sides, edges, genus, pieces, faults: 0 });
    }
  });
  it('a reef: its rock is closed, every coral is a disc', () => {
    for (const [size, curl, seed] of [[1, 1, 3], [2, 2, 1], [3, 3, 77], [2, 1, 9999]]) { const p = planMaths(mathDesign('reef', { size, curl, seed })), t = topo(p.text); expect(t.faults).toBe(0); expect(t.twoSided).toBe(true); expect(t.euler).toBe(2 + (t.pieces - 1)); expect(t.rims).toHaveLength(t.pieces - 1); }
  });
  it('says in its text what it was made from, and a number gives the same reef', () => {
    for (const p of PIECES) { const d = mathDesign(p, { seed: 12 }), plan = planMaths(d), meta = compilePattern(plan.text).pattern!.meta; expect(readSource(meta.source, meta.params)).toEqual(plan.design); expect(planMaths(d).text).toBe(plan.text); expect(NAMES[p].say.length).toBeGreaterThan(60); }
    expect(planMaths(mathDesign('reef', { seed: 5 })).text).not.toBe(planMaths(mathDesign('reef', { seed: 6 })).text);
    expect(settled({ ...mathDesign('trefoil'), size: 99, every: NaN, seed: -4, yarnId: 'none' })).toMatchObject({ size: 3, every: 1, yarnId: mathDesign('trefoil').yarnId });
    expect(readSource('generated (hat designer)')).toBeNull();
  });
});

describe('knots and links, told apart by their invariants', () => {
  const drawn = (id: Parameters<typeof knotOf>[0], n = 160): P3[][] => Array.from({ length: knotOf(id).rings }, (_, k) => Array.from({ length: n }, (_, i) => knotOf(id).line(k, i / n)));
  it('Alexander’s polynomial at −1 and 2 for every line', () => { for (const k of KNOTS) expect([k.id, alexanderAt(drawn(k.id), -1), alexanderAt(drawn(k.id), 2)]).toEqual([k.id, ...k.marks]); });
  it('Jones polynomials as in the tables: the trefoils mirror each other, the figure of eight itself', () => {
    const J = (id: Parameters<typeof knotOf>[0]) => jones(drawn(id))!, words = (id: Parameters<typeof knotOf>[0]) => jonesWords(J(id)), mirror = (m: Map<number, number>) => Object.fromEntries([...m].map(([e, c]) => [-e, c]));
    expect(words('ring')).toBe('1'); expect(words('unknot')).toBe('1'); expect(words('trefoil')).toBe('t + t³ − t⁴'); expect(words('trefoilleft')).toBe('−t⁻⁴ + t⁻³ + t⁻¹'); expect(words('eight')).toBe('t⁻² − t⁻¹ + 1 − t + t²');
    expect(mirror(J('trefoil'))).toEqual(Object.fromEntries(J('trefoilleft'))); expect(mirror(J('eight'))).toEqual(Object.fromEntries(J('eight'))); expect(words('borromean')).toBe('−t⁻³ + 3t⁻² − 2t⁻¹ + 4 − 2t + 3t² − t³');
  });
  it('no two Borromean rings are linked, yet the three are not free', () => {
    const [a, b, c] = drawn('borromean'), far = (l: P3[], x: number): P3[] => l.map(([p, q, r]) => [p + x, q, r]);
    for (const [p, q] of [[a, b], [b, c], [a, c]]) expect(linking(p, q)).toBeCloseTo(0, 9);
    expect(alexanderAt([a, b, c], -1)).toBe(16); expect(alexanderAt([a, far(b, 9), far(c, 18)], -1)).toBe(0);
    expect(Math.abs(linking(drawn('hopf')[0], drawn('hopf')[1]))).toBeCloseTo(1, 9); expect(Math.abs(linking(drawn('solomon')[0], drawn('solomon')[1]))).toBeCloseTo(2, 9);
  });
  it('a rope drawn tight keeps its knot and cannot be shorter than the shortest known', async () => {
    const k = knotOf('trefoil'), [l] = (await ropeLine('trefoil', 90, 1.2 * k.rope * 10, 10))!; expect(alexanderAt([l], -1)).toBe(3);
    let L = 0, near = Infinity; l.forEach((p, i) => { const q = l[(i + 1) % 90]; L += Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); for (let j = i + 1; j < 90; j++) { const e = Math.min(j - i, 90 - j + i); if (e * 2.2 > 25) near = Math.min(near, Math.hypot(p[0] - l[j][0], p[1] - l[j][1], p[2] - l[j][2])); } });
    expect(near).toBeGreaterThan(9.3); expect(L / near).toBeGreaterThan(k.rope);
  });
});

describe('constant curvature', () => {
  it('R = h / ln((n + 2)/(n + 1)), circles 2πR sinh(ρ/R), discs 2πR²(cosh(ρ/R) − 1)', () => {
    for (const q of [1.05, 1.2, 1.5, 2]) expect(lnOf(q)).toBeCloseTo(Math.log(q), 12);
    const h = 6.175, w = 6.5; for (const n of [1, 4, 9]) for (const r of [1, 5, 12]) { const R = h / Math.log((n + 2) / (n + 1)), x = (r * h) / R; expect(radiusOf(n, h)).toBeCloseTo(R, 9); expect(circleStitches(n, r, w, h)).toBeCloseTo((2 * Math.PI * R * Math.sinh(x)) / w, 5); expect(discArea(n, r, h)).toBeCloseTo(2 * Math.PI * R * R * (Math.cosh(x) - 1), 6); }
  });
  it('the solved shape has the curvature the rule asks for', async () => {
    for (const [every, size] of [[2, 3], [4, 4], [7, 4]]) { const c = (await shapeOf(planMaths(mathDesign('hyperbolic', { every, size }))))!.numbers.curvature!; expect(c.measured / c.theory).toBeGreaterThan(0.8); expect(c.measured / c.theory).toBeLessThan(1.1); }
  });
  it('the trumpet stops where its edge lies flat, and is round there', async () => {
    const p = planMaths(mathDesign('trumpet')), g = compilePattern(p.text).pattern!.graph, last = g.rounds[g.rounds.length - 1].stitchCount, rim = rimStitches(6, 6.5, 6.175); expect(last).toBeLessThanOrEqual(rim); expect(last * (8 / 7)).toBeGreaterThan(0.97 * rim);
    const s = (await shapeOf(p))!; expect(s.numbers.size[1] / s.numbers.size[0]).toBeGreaterThan(0.88);
  });
  it('a ring curves as much one way outside as the other way round its hole', async () => {
    const plan = planMaths(mathDesign('torus')), s = (await shapeOf(plan))!, net = buildNetwork(compilePattern(plan.text).pattern!.graph, plan.params, simConfig), f = fabricOf(net), { curvature } = await import('./measure'), x = s.positions;
    const all = Array.from({ length: f.n }, (_, i) => i).filter((i) => f.used[i]), r = all.map((i) => Math.hypot(x[3 * i], x[3 * i + 1])), mid = (Math.min(...r) + Math.max(...r)) / 2;
    const out = curvature(f, x, all.filter((_, k) => r[k] >= mid)).total, hole = curvature(f, x, all.filter((_, k) => r[k] < mid)).total;
    expect(out + hole).toBeCloseTo(0, 5); expect(out / (4 * Math.PI)).toBeGreaterThan(0.75); expect(out / (4 * Math.PI)).toBeLessThan(1.25);
  });
});

describe('nothing passes through anything', () => {
  /** knots, links and hands, read from the finished stitches: the middle of every round of a tube, the edge stitches of a band */
  const KNOT: Partial<Record<PieceId, [number, number, string | null]>> = {
    mobius: [1, 1, '1'], trefoilband: [3, 3, 't + t³ − t⁴'], seifert: [3, 3, 't + t³ − t⁴'], unknot: [1, 1, '1'], trefoil: [3, 3, 't + t³ − t⁴'], trefoilleft: [3, 3, '−t⁻⁴ + t⁻³ + t⁻¹'], eight: [5, 1, 't⁻² − t⁻¹ + 1 − t + t²'], borromean: [16, 1, '−t⁻³ + 3t⁻² − 2t⁻¹ + 4 − 2t + 3t² − t³'],
  };
  const LINKS: Partial<Record<PieceId, number[]>> = { half: [2], third: [1], hopfband: [1], hopf: [1], solomon: [2], borromean: [0, 0, 0], trousers: [0, 0, 0] };
  it.each(PIECES.filter((p) => p !== 'reef'))('%s: no face of the solved fabric cuts another, in any size, and it is still what it was', async (piece) => {
    for (let size = 1; size <= Math.min(3, mostOf(piece)); size++) {
      const n = (await shapeOf(planMaths(mathDesign(piece, { size }))))!.numbers, k = KNOT[piece];
      expect({ size, passes: n.passes }).toEqual({ size, passes: 0 });
      if (k) expect({ size, knot: [n.knot!.determinant, n.knot!.at2, n.knot!.jones] }).toEqual({ size, knot: k });
      if (LINKS[piece]) expect({ size, links: n.links.map((l) => Math.abs(l.times)) }).toEqual({ size, links: LINKS[piece] });
    }
  });
  it('corals make room for each other; only where one is sewn on may a few faces touch the rock', async () => { for (const seed of [1, 7]) expect((await shapeOf(planMaths(mathDesign('reef', { seed }))))!.numbers.passes).toBeLessThanOrEqual(8); });
});

describe('the shapes keep what was worked', () => {
  const at = async (p: PieceId, size = 1) => (await shapeOf(planMaths(mathDesign(p, { size }))))!;
  it('Möbius: the edge goes once round the middle line, and is no knot; three half twists tie it into a trefoil', async () => {
    const m = await at('mobius'), t = await at('trefoilband'); expect(m.settled).toBe(true);
    expect(m.numbers.knot).toMatchObject({ of: 'edge', determinant: 1, jones: '1' }); expect(t.numbers.knot).toMatchObject({ of: 'edge', determinant: 3, jones: 't + t³ − t⁴' });
  });
  it('cut along the middle: two edges that go twice through each other; cut at a third: two bands, linked once', async () => {
    const h = await at('half'), t = await at('third'); expect(h.numbers.linkOf).toBe('edges'); expect(h.numbers.links.map((l) => Math.abs(l.times))).toEqual([2]);
    expect(t.numbers.linkOf).toBe('bands'); expect(t.numbers.links.map((l) => Math.abs(l.times))).toEqual([1]);
  });
  it('a chain of bands is linked to its neighbours only', async () => { const c = await at('chain'); for (const l of c.numbers.links) expect(Math.abs(l.times)).toBe(l.b === l.a + 1 ? 1 : 0); });
  it('one whole twist links the two edges once', async () => { expect((await at('hopfband')).numbers.links.map((l) => Math.abs(l.times))).toEqual([1]); });
  it('the stuffed tubes are still the knots they were laid along', async () => {
    for (const [p, det, J] of [['unknot', 1, '1'], ['trefoil', 3, 't + t³ − t⁴'], ['trefoilleft', 3, '−t⁻⁴ + t⁻³ + t⁻¹'], ['eight', 5, 't⁻² − t⁻¹ + 1 − t + t²']] as const) expect((await at(p)).numbers.knot).toMatchObject({ of: 'tube', determinant: det, jones: J });
    const b = await at('borromean'); expect(b.numbers.links.map((l) => l.times)).toEqual([0, 0, 0]); expect(b.numbers.knot!.determinant).toBe(16);
    expect((await at('solomon')).numbers.links.map((l) => Math.abs(l.times))).toEqual([2]);
  });
  it('the edge of the surface on a trefoil is the right-handed trefoil; without twists three free edges', async () => {
    expect((await at('seifert')).numbers.knot).toMatchObject({ of: 'edge', determinant: 3, jones: 't + t³ − t⁴' }); expect((await at('trousers')).numbers.links.map((l) => l.times)).toEqual([0, 0, 0]);
  });
  it('can be sent from the worker to the page', async () => { for (const p of ['mobius', 'klein', 'seifert', 'mug', 'hopf'] as const) { const s = await at(p); expect(structuredClone(s).positions.length).toBe(s.positions.length); expect(s.positions.every((v) => Number.isFinite(v))).toBe(true); } });
  it('facts are sayable for every piece', async () => {
    for (const p of ['klein', 'mug', 'double', 'hyperbolic', 'third', 'borromean', 'eight'] as const) { const s = await at(p), f = factsOf(mathDesign(p, { size: 1 }), s.numbers); expect(f.length).toBeGreaterThan(1); for (const x of f) expect(`${x.label}${x.value}${x.note ?? ''}`).not.toMatch(/undefined|NaN|null/); }
  });
});
