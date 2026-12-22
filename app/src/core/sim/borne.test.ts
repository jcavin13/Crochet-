// physics.md section 3 "Stitches worked into a loop's chains one by one" (SPEC_NOTES N33): `dc in each ch of next ch-5 sp`
// makes solid fabric, its stitches held side by side by shears as over any other stitches. Without them the last
// round of the Mee block wheel stepped by half a stitch's height at the ends of its blocks.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Pattern } from '../graph';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { blockFlat, orderPairs } from './blockflat';
import { loopEdgePins, referenceEmbedding, selectPins } from './embedding';
import { buildNetwork, COURSE, countsAsStitch, SHEAR, type Network } from './network';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const text = (t: string): Pattern => {
  const r = compilePattern(t);
  if (!r.pattern) throw new Error(JSON.stringify(r.diagnostics.slice(0, 2)));
  return r.pattern;
};
const mesh = (last: string) => text(`title: t\nterms: US\nyarn: worsted-4\nhook: 5.0mm\nnotation: 2\n\nRnd 1: mr, 12 dc in ring, join. (12)\nRnd 2: ch 1, sc in same st, ch 5, sk next st, *sc in next st, ch 5, sk next st* x5, join. (6 sc, 6 ch-5 sps)\nRnd 3: ${last}\n`);
const each = mesh('ch 1, sc in same st, sc in each ch of next ch-5 sp, *sc in next st, sc in each ch of next ch-5 sp* x5, join. (36)');
const into = mesh('ch 1, sc in same st, 5 sc in next ch-5 sp, *sc in next st, 5 sc in next ch-5 sp* x5, join. (36)');
const shears = (n: Network, r: number) => { let k = 0; for (let q = 0; q < n.m; q++) if (n.kind[q] === SHEAR && n.graph.nodes[Math.max(n.I[q], n.J[q])].round === r) k++; return k; };

describe('stitches worked into the chains of a loop one by one', () => {
  it('shear onto the stitches and chains beside their base, as on solid fabric; the loop stays tension-only', () => {
    const n = buildNetwork(each, paramsFor(each));
    expect(shears(n, 2)).toBeGreaterThanOrEqual(2 * 36 - 4);   // two each, less at the join
    for (let q = 0; q < n.m; q++) if (n.kind[q] === COURSE && n.borne![n.I[q]] && n.borne![n.J[q]]) expect(n.slack[q]).toBe(1);
    expect(shears(buildNetwork(each, paramsFor(each), undefined, { version: 1 }), 2)).toBe(0);
  });
  it('stitches worked into the space still slide on it', () => {
    const n = buildNetwork(into, paramsFor(into));
    expect(shears(n, 2)).toBe(0);
    expect([...n.borne!].some(Boolean)).toBe(false);
  });
  it('are kept in order in the blocked solve', () => {
    const n = buildNetwork(each, paramsFor(each)), e = referenceEmbedding(n);
    const inc = Uint8Array.from({ length: n.nParticles }, (_, i) => (Number.isNaN(e.P[2 * i]) ? 0 : 1));
    expect(orderPairs(n, e, inc, 1).a.length).toBeGreaterThanOrEqual(35);
  });
  it('the block wheel: its last round runs smoothly past the ends of the blocks, and every block stands as far out', () => {
    const p = text(readFileSync(`${root}data/corpus/vintage-mee-doily-block-wheel-9.cro`, 'utf8'));
    const n = buildNetwork(p, paramsFor(p)), f = blockFlat(n), X = f.positions, g = n.graph;
    expect(f.verdict).toBe('blocks flat');
    const R = g.rounds[11], st: number[] = [];
    for (let i = R.first; i <= R.last; i++) if (countsAsStitch(g.nodes[i])) st.push(i);
    expect(st.length).toBe(153);
    const cx = st.reduce((s, i) => s + X[3 * i], 0) / 153, cy = st.reduce((s, i) => s + X[3 * i + 1], 0) / 153;
    const r = st.map((i) => Math.hypot(X[3 * i] - cx, X[3 * i + 1] - cy));
    // the step from one top to the next (was 2.0 mm at both ends of most blocks), the join apart
    for (let k = 0; k < 152; k++) expect(Math.abs(r[k + 1] - r[k])).toBeLessThan(0.8);
    // and the blocks' middles (were 53.2 to 55.0 mm out: those without a pin sank)
    const mid = Array.from({ length: 9 }, (_, b) => (r[17 * b + 2] + r[17 * b + 3]) / 2);
    expect(Math.max(...mid) - Math.min(...mid)).toBeLessThan(1);
  });
});

describe('the pins of a smooth edge over chain loops (N35)', () => {
  const file = (p: string) => { const q = text(readFileSync(root + p, 'utf8')), n = buildNetwork(q, paramsFor(q)); return { n, e: referenceEmbedding(n) }; };
  it('the loop wheel: 40 loops under the edge, 20 pins, each on the stitch between two loops', () => {
    const { n, e } = file('data/corpus/vintage-mee-doily-loop-wheel-10.cro');
    const s = selectPins(n, e);
    expect(s.nodes.length).toBe(20);
    expect(s.symmetric).toBe(true);
    const first = Math.min(...s.nodes);
    for (const i of s.nodes) {
      expect((i - first) % 10).toBe(0);
      expect(n.borne![n.anchors[i][0]]).toBe(0);
      expect(n.borne![n.anchors[i + 1][0]]).toBe(1);
    }
  });
  it('are left evenly spaced where the repeat has no like places about pin_spacing apart (block wheel: 9 for 17)', () => {
    const { n, e } = file('data/corpus/vintage-mee-doily-block-wheel-9.cro');
    expect(selectPins(n, e).nodes.length).toBe(17);
  });
  it('only on such an edge: neither over solid fabric nor over loops worked into as spaces', () => {
    const seq = (n: Network) => { const R = n.graph.rounds[2]; const v: number[] = []; for (let i = R.first; i <= R.last; i++) if (countsAsStitch(n.graph.nodes[i])) v.push(i); return v; };
    const a = buildNetwork(into, paramsFor(into));
    expect(loopEdgePins(a, seq(a), 12)).toEqual([]);
    const b = buildNetwork(each, paramsFor(each), undefined, { version: 1 });
    expect(loopEdgePins(b, seq(b), 12)).toEqual([]);
  });
});
