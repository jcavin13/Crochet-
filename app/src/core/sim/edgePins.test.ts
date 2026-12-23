// Pins of pieces with an outline and of projects stand on the edge (physics.md §7.2; audit P2 2026-12-22,
// B5): no boundary pin with fabric all round it, and the long sides still pinned at a sensible spacing.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { buildNetwork } from './network';
import { ringsUnder } from './layers';
import { blockFlat } from './blockflat';
import { blockingConfig, boundaryNodes, referenceEmbedding, seenFromOutside, selectPins } from './embedding';

const ROOT = new URL('../../../../', import.meta.url);
const read = (rel: string) => readFileSync(new URL(rel, ROOT), 'utf8');
function pinned(rel: string) {
  const res = compilePattern(read(rel));
  if (!res.pattern) throw new Error(rel);
  const net = buildNetwork(res.pattern, paramsFor(res.pattern)), emb = referenceEmbedding(net), pins = selectPins(net, emb);
  const P = emb.P, pt = (i: number) => [P[2 * i], P[2 * i + 1]] as const;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (let i = 0; i < net.nNodes; i++) if (!Number.isNaN(P[2 * i])) { x0 = Math.min(x0, P[2 * i]); x1 = Math.max(x1, P[2 * i]); y0 = Math.min(y0, P[2 * i + 1]); y1 = Math.max(y1, P[2 * i + 1]); }
  const [cx, cy] = emb.centre, ang = (i: number) => Math.atan2(P[2 * i + 1] - cy, P[2 * i] - cx);
  const ord = [...pins.nodes].sort((a, b) => ang(a) - ang(b));
  const gaps = ord.map((i, k) => { const [a, b] = pt(i), [c, d] = pt(ord[(k + 1) % ord.length]); return Math.hypot(a - c, b - d); });
  return { net, emb, pins, pt, box: [x0, x1, y0, y1] as const, widest: Math.max(...gaps) };
}
const SPACING = blockingConfig(simConfig).pin_spacing;

describe('pins stand on the edge', () => {
  it.each([['data/corpus/vintage-corticelli-1919-oval-cover.cro', 20], ['spec/fixtures/extra/blocking/oval_mat.cro', 12], ['data/presets/doily/oval-mat-sc.cro', 8]] as const)('%s: an oval is pinned round its last round only', (f, least) => {
    const { net, pins, widest } = pinned(f), last = net.graph.rounds.length - 1;
    expect(pins.nodes.filter((i) => net.graph.nodes[i].round !== last)).toEqual([]);
    expect(pins.nodes.length).toBeGreaterThanOrEqual(least);
    expect(widest).toBeLessThan(2 * SPACING);
  });
  it.each([['data/presets/edging/v-insertion.cro', 6], ['data/corpus/projects/solid-squares-whipstitched.cro', 24]] as const)('%s: a strip and a joined blanket are pinned on their four sides', (f, least) => {
    const { net, pins, pt, box: [x0, x1, y0, y1], widest } = pinned(f), h = net.params.stitches.dc.width;
    for (const i of pins.nodes) { const [x, y] = pt(i); expect(Math.min(x - x0, x1 - x, y - y0, y1 - y), `pin ${i} at ${x.toFixed(1)}, ${y.toFixed(1)}`).toBeLessThan(h); }
    expect(pins.nodes.length).toBeGreaterThanOrEqual(least);
    expect(widest).toBeLessThan(2 * SPACING + 2);
  });
  it('the rings of an edging keep the pins on their picots', () => {
    const { net, emb, pins } = pinned('data/presets/edging/ring-trim.cro');
    const edge = new Set(boundaryNodes(net, emb)), onRings = pins.nodes.filter((i) => !edge.has(i));
    expect(onRings.length).toBeGreaterThan(0);
    for (const i of onRings) expect(net.graph.rounds[net.graph.nodes[i].round].label).toBe(net.graph.rounds.at(-1)!.label);
  });
  it('seenFromOutside: a corner and a side stitch are, the middle of the fabric is not', () => {
    const { net, emb } = pinned('data/corpus/projects/solid-squares-whipstitched.cro');
    const [cx, cy] = emb.centre; let mid = -1, d = Infinity;
    for (let i = 0; i < net.nNodes; i++) { const r = Math.hypot(emb.P[2 * i] - cx, emb.P[2 * i + 1] - cy); if (r < d) { d = r; mid = i; } }
    const B = boundaryNodes(net, emb);
    expect(seenFromOutside(net, emb.P, [mid, ...B])).toEqual(B);
  });
});

describe('edgings laid along and across (SPEC_NOTES N40-N42, N44)', () => {
  const REF = 'spec/fixtures/extra/blocking/';
  it('N40: the rings of a frame stand straight on their side', () => {
    const { net } = pinned(REF + 'edging_frame_rings.cro'), o = net.outline!;
    expect(o.rings!.length).toBe(20);
    for (const { cover } of o.rings!) {
      // the sides run along x and y: a ring standing straight is alike to both sides of its middle, so its tops' x and y
      // do not go together; one leaned over by 45 degrees has them rise together
      const m = (q: Float64Array) => cover.reduce((t, i) => t + q[i], 0) / cover.length, mx = m(o.qx), my = m(o.qy);
      let xy = 0, xx = 0, yy = 0;
      for (const i of cover) { const x = o.qx[i] - mx, y = o.qy[i] - my; xy += x * y; xx += x * x; yy += y * y; }
      expect(Math.abs(xy) / Math.sqrt(xx * yy)).toBeLessThan(0.02);
    }
  });
  it('N41: a frame is pinned at its three corners and two ends, and nowhere inside the edge', () => {
    const { net, emb, pins } = pinned(REF + 'edging_frame_rings.cro'), o = net.outline!, R = net.graph.rounds.at(-1)!;
    const chains = o.mitre!.filter((i) => net.graph.nodes[i].type === 'ch');
    expect(chains.length).toBe(3);
    for (const i of o.mitre!) expect(pins.nodes).toContain(i);
    expect(pins.nodes).toContain(R.last);
    const edge = new Set(boundaryNodes(net, emb));
    expect(pins.nodes.filter((i) => !edge.has(i) && !o.mitre!.includes(i) && i !== R.last && net.graph.nodes[i].round !== R.last && net.graph.nodes[i].round !== net.graph.nodes[R.last].round)).toEqual([]);
  });
  it('N42: a row of puffs and chains is as long as the row it is worked into', () => {
    const { net } = pinned(REF + 'edging_puff_mesh.cro'), o = net.outline!;
    const span = (r: number) => { const x = net.graph.nodes.map((nd, i) => (nd.round === r && o.has[i] ? o.qx[i] : NaN)).filter((v) => !Number.isNaN(v)); return Math.max(...x) - Math.min(...x); };
    const label = (l: string) => net.graph.rounds.findIndex((q) => q.label === l);
    const rows = ['Row 1', 'Row 2', 'Row 3'].map(label), body = rows[0] >= 0 ? rows : [0, 1, 2];
    expect(span(body[1]) / span(body[0])).toBeLessThan(1.05); // 1.2 before
    expect(span(body[2]) / span(body[1])).toBeCloseTo(1, 1);
  });
  it('N43: a row narrower than the row it is worked into is spread over it, its stitches upright', () => {
    const { pattern } = compilePattern(['title: spread', 'params: worsted-4_5.0mm', 'Row 1: ch 50, sc in 2nd ch from hook, sc in each ch across. (49)', 'Row 2: ch 1, sc in next st, *sk next st, 2 dc in next st, sk next st, sc in next st* x12. (37)', 'Fasten off.'].join('\n'));
    const net = buildNetwork(pattern!, paramsFor(pattern!)), o = net.outline!, nodes = net.graph.nodes, last = net.graph.rounds.length - 1;
    const row = nodes.map((_, i) => i).filter((i) => nodes[i].round === last && nodes[i].type !== 'ch'), w = net.params.stitches.dc.width;
    expect(row.length).toBe(37);
    for (const i of row) expect(Math.abs(o.qx[i] - o.qx[(nodes[i].into[0] as { node: number }).node])).toBeLessThan(w); // 6 widths before
  });
  it('N46: a row runs straight over the corner groups and arch fillings below it', () => {
    const { net } = pinned(REF + 'edging_frame_corner_fans.cro'), o = net.outline!, nodes = net.graph.nodes;
    let n = 0;
    for (let q = 0; q < net.m; q++) {
      const i = net.I[q], j = net.J[q];
      if (net.kind[q] !== 0 || i >= net.nNodes || j >= net.nNodes || nodes[i].round !== nodes[j].round || nodes[i].round < 1 || !o.has[i] || !o.has[j]) continue;
      expect(Math.hypot(o.qx[i] - o.qx[j], o.qy[i] - o.qy[j])).toBeLessThan(4 * net.params.stitches.dc.width);   // 9.6 before, 2.4 now
      n++;
    }
    expect(n).toBeGreaterThan(400);
  });
  it('N47: no pin on the chain of a ring that stitches are worked into', () => {
    const { net, pins } = pinned(REF + 'edging_ring_trim.cro');
    const ring = new Set(net.graph.spaces.filter((s) => s.kind === 'ring' && s.mid).flatMap((s) => s.chains));
    expect(ring.size).toBeGreaterThan(0);
    expect(pins.nodes.filter((i) => ring.has(i))).toEqual([]);
  });
  it('N48: a row of V stitches is as long as the row it is worked into', () => {
    const { net } = pinned(REF + 'edging_v_shell.cro'), o = net.outline!, nodes = net.graph.nodes;
    const span = (r: number) => { const x = nodes.map((nd, i) => (nd.round === r && o.has[i] && nd.type !== 'ch' ? o.qx[i] : NaN)).filter((v) => !Number.isNaN(v)); return Math.max(...x) - Math.min(...x); };
    const [r1, r2] = ['Row 1', 'Row 2'].map((l) => net.graph.rounds.findIndex((q) => q.label === l));
    expect(span(r2) / span(r1)).toBeGreaterThan(0.95);   // 0.75 before
    expect(span(r2) / span(r1)).toBeLessThan(1.05);
  });
  it('N44: the band of a crosswise edging goes straight up beside its end shells', () => {
    const { net } = pinned(REF + 'edging_crosswise_end_shell.cro'), o = net.outline!, nodes = net.graph.nodes;
    const last = net.graph.rounds.length - 1;
    // the rows without a shell, one above the other: they stepped sideways, a repeat at a time
    const w = net.params.stitches.dc.width, mid: number[] = [];
    for (let r = 1; r < last; r += 2) { const x = nodes.map((nd, i) => (nd.round === r && nd.type !== 'ch' && o.has[i] ? o.qx[i] : NaN)).filter((v) => !Number.isNaN(v)); mid.push((Math.min(...x) + Math.max(...x)) / 2); }
    expect(mid.length).toBeGreaterThan(3);
    expect(Math.max(...mid.slice(1)) - Math.min(...mid.slice(1))).toBeLessThan(0.1 * w);
  });
});

describe('N52: rings that lie under the row worked across them', () => {
  // [free rings the next row passes over, all rings]: a chain arch over a ring may go round it, a last row has nothing over it
  it.each([['edging_ring_band', 6, 6], ['edging_ring_arches', 14, 14], ['edging_ring_trim', 0, 10], ['edging_clover_rings', 0, 5], ['edging_frame_rings', 0, 20]] as const)('%s: %i of %i', (f, under, all) => {
    const pat = compilePattern(read(`spec/fixtures/extra/blocking/${f}.cro`)).pattern!, net = buildNetwork(pat, paramsFor(pat));
    const found = ringsUnder(net);
    expect([found.length, net.graph.spaces.filter((s) => s.kind === 'ring' && s.mid).length]).toEqual([under, all]);
  });
});

describe('N54: a strip that closes into a frame is drawn with its ends sewn together', () => {
  /** sc rows with three mitred corners: 9 sc before the first and between the corners, `end` after the last. */
  const strip = (end: number) => `title: strip\nparams: worsted-4_5.0mm\nnotation: 2\nRow 1: ch ${31 + end}, sc in 2nd ch from hook, sc in each ch across. (${30 + end})\n`
    + `Row 2: ch 1, ${'sc in next 9 sts, (sc, ch 1, sc) in next st, '.repeat(3)}sc in next ${end} sts.\n`
    + `Row 3: ch 1, sc in next ${end + 1} sts, ${'(sc, ch 1, sc) in next ch-1 sp, sc in next 11 sts, '.repeat(2)}(sc, ch 1, sc) in next ch-1 sp, sc in next 10 sts.\n`;
  const net = (text: string) => { const c = compilePattern(text); if (!c.pattern) throw new Error(c.diagnostics.map((d) => d.message).join('; ')); return buildNetwork(c.pattern, paramsFor(c.pattern)); };
  it('only when the two ends come to the fourth corner', () => {
    expect(net(strip(9)).outline!.rise, 'laid round a rectangle').toBeDefined();
    expect(net(strip(9)).outline!.sewn).toHaveLength(4);        // the foundation and three rows
    // an end too short or too long for the corner, or a strip that does not turn: open
    for (const end of [3, 18]) { const o = net(strip(end)).outline!; expect(o.rise).toBeDefined(); expect(o.sewn).toBeUndefined(); }
    expect(net(read('data/presets/edging/scallop.cro')).outline!.sewn).toBeUndefined();
    expect(net(read('spec/fixtures/extra/blocking/edging_crosswise_frame.cro')).outline!.sewn, 'turns 292 degrees').toBeUndefined();
  });
  it.each(['edging_frame_scallop', 'edging_crosswise_frame_closed'])('%s: the ends touch, the pattern and its network say nothing of it, the result does', (f) => {
    const n = net(read(`spec/fixtures/extra/blocking/${f}.cro`)), sewn = n.outline!.sewn!, b = blockFlat(n), X = b.positions;
    expect(b.sewnEnds).toBe(true);
    for (const { a, b: c, gap } of sewn) expect(Math.hypot(X[3 * a] - X[3 * c], X[3 * a + 1] - X[3 * c + 1])).toBeLessThan(1.2 * gap);
    const tied = new Set<string>(); for (let q = 0; q < n.m; q++) tied.add([n.I[q], n.J[q]].sort((x, y) => x - y).join());
    for (const { a, b: c } of sewn) expect(tied.has([a, c].sort((x, y) => x - y).join())).toBe(false);
    expect(blockFlat(net(read('data/presets/edging/scallop.cro'))).sewnEnds).toBe(false);
  }, 60_000);
});
