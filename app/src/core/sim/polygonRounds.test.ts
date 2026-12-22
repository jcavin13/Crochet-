// physics.md E1p and section 7.2 "Polygons and ovals" (SPEC_NOTES N36, N37): a polygon is laid out through its rounds of
// unlike heights, every corner is pinned, and the pins between two corners stand evenly.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { buildNetwork } from './network';
import { referenceEmbedding, selectPins } from './embedding';
import { blockFlat } from './blockflat';
import { evenHeights } from './outline';

const ROOT = new URL('../../../../', import.meta.url);
function make(text: string) {
  const res = compilePattern(text);
  if (!res.pattern) throw new Error(res.diagnostics.map((d) => d.message).join('; '));
  const net = buildNetwork(res.pattern, paramsFor(res.pattern)), emb = referenceEmbedding(net);
  return { net, emb, pins: selectPins(net, emb) };
}
const file = (rel: string) => make(readFileSync(new URL(rel, ROOT), 'utf8'));
/** the last polygon round's corners with no pin within `d` of them */
function bareCorners({ net, emb, pins }: ReturnType<typeof make>, d: number): number {
  const c = net.outline!.courses.get(net.graph.rounds.length - 1)!;
  return c.poly.V.filter(([x, y]) => !pins.nodes.some((i) => Math.hypot(emb.P[2 * i] - x, emb.P[2 * i + 1] - y) < d)).length;
}
const TRIANGLE = `title: Triangle with a bobble round
params: thread-10_1.5mm
shape: triangle
notation: 2

Rnd 1: mr, ch 3 (counts as dc), 11 dc in ring, join. (12)
Rnd 2: *(2 sc, ch 2, 2 sc) in next st, sc in next 3 sts* x3. (21 sts, 3 ch-2 sps)
Rnd 3: *sc in next 2 sts, (2 sc, ch 2, 2 sc) in next ch-2 sp, sc in next 5 sts* x3. (33 sts, 3 ch-2 sps)
Rnd 4: *sc in next 2 sts, 5-dc cl in next st, sc in next st, (2 sc, ch 2, 2 sc) in next ch-2 sp, sc in next st, 5-dc cl in next st, sc in next 5 sts* x3. (45 sts, 3 ch-2 sps)
Rnd 5: *sc in next 6 sts, (2 sc, ch 2, 2 sc) in next ch-2 sp, sc in next 9 sts* x3. (57 sts, 3 ch-2 sps)
`;

describe('a polygon through rounds of unlike heights (N36)', () => {
  it('a bobble round is laid outside the round below it, and so is the round after it', () => {
    const m = make(TRIANGLE), { net, emb } = m, last = net.graph.rounds.length - 1;
    expect(evenHeights(net.graph, last - 1, net.height)).toBe(false);
    expect([...net.outline!.courses.keys()].at(-1)).toBe(last);
    // the distance from the centre to the side, round by round (before: the last two on the third's)
    const apothem = (r: number) => net.outline!.courses.get(r)!.poly.V.map((v, q, V) => { const w = V[(q + 1) % V.length]; return Math.hypot(v[0] + w[0], v[1] + w[1]) / 2; })[0];
    for (let r = last - 1; r <= last; r++) expect(apothem(r) - apothem(r - 1)).toBeGreaterThan(0.9 * net.params.stitches.sc.height);
    expect(emb.centre).toEqual([0, 0]);
    expect(bareCorners(m, net.params.stitches.sc.width)).toBe(0);
    expect(blockFlat(net).verdict).toBe('blocks flat');
  });
  it('a declared octagon with one even round before its shells is an octagon, not a disc', () => {
    const { net, emb, pins } = file('spec/fixtures/extra/blocking/motif_octagon_clusters.cro');
    expect(emb.kind).toBe('outline');
    expect([...net.outline!.courses.keys()]).toEqual([2, 3, 4]);
    expect(pins.repeats).toBe(8);
  });
  it('an undeclared star is not drawn as a polygon', () => {
    expect(file('data/corpus/vintage-lady-star-5.cro').emb.kind).toBe('circle');
  });
});

describe('pins of polygons and ovals (N37)', () => {
  it.each(['data/presets/motif/granny-hexagon.cro', 'data/presets/motif/granny-octagon.cro', 'spec/fixtures/extra/blocking/motif_octagon_clusters.cro', 'spec/fixtures/extra/blocking/motif_leaf_square.cro'])('%s: every corner is pinned and counted', (f) => {
    const m = file(f), n = m.net.outline!.courses.get(m.net.graph.rounds.length - 1)!.poly.V.length;
    expect(m.pins.repeats).toBe(n);
    expect(bareCorners(m, 1.5 * m.net.params.stitches.sc.width)).toBe(0);
  });
  it.each(['data/presets/doily/oval-mat-sc.cro', 'spec/fixtures/extra/blocking/oval_mat.cro'])('%s: the pins of an oval mirror each other', (f) => {
    const { net, emb, pins } = file(f), P = emb.P, near = 2 * net.params.stitches.sc.width;
    for (const [sx, sy] of [[-1, 1], [1, -1]]) for (const i of pins.nodes)
      expect(Math.min(...pins.nodes.map((k) => Math.hypot(P[2 * k] - sx * P[2 * i], P[2 * k + 1] - sy * P[2 * i + 1]))), `pin ${i}`).toBeLessThan(near);
  });
  it.each([['data/corpus/hexagon-motif-6.cro', 1, 'picot'], ['data/presets/motif/granny-octagon.cro', 2, 'ch']])('%s: a corner of two equal stitches is held in its middle', (f, held, type) => {
    // before: by the first of the two at every corner, so the piece twisted
    const { net, emb, pins } = file(f as string), P = emb.P, V = net.outline!.courses.get(net.graph.rounds.length - 1)!.poly.V;
    for (const v of V) {
      const at = pins.nodes.filter((i) => Math.hypot(P[2 * i] - v[0], P[2 * i + 1] - v[1]) < 1.5 * net.params.stitches.sc.width);
      expect(at.length).toBe(held);
      expect(at.every((i) => net.graph.nodes[i].type === type)).toBe(true);
      const x = at.reduce((s, i) => s + P[2 * i], 0) / at.length, y = at.reduce((s, i) => s + P[2 * i + 1], 0) / at.length;
      expect(Math.abs(x * v[1] - y * v[0]) / Math.hypot(v[0], v[1])).toBeLessThan(1e-6);   // on the line from the centre to the corner
    }
  });
});
