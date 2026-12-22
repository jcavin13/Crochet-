// Pins of pieces with an outline and of projects stand on the edge (physics.md §7.2; audit P2 2026-12-22,
// B5): no boundary pin with fabric all round it, and the long sides still pinned at a sensible spacing.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { buildNetwork } from './network';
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
