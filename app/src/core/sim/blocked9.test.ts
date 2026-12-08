// Blocked view, round 9 (2026-12-10): lab/app spring parity on the drop-loop petals, and the round-9 fixes.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { buildNetwork, COURSE } from './network';
import { referenceEmbedding, repeatStructure, selectPins } from './embedding';
import { midRingCovers } from '../flatness/midring';
import { EDGING_PRESETS, generateEdging } from '../edging';
import { paramSetById, paramsFile } from '../params';

const N8 = new URL('../../../../spec/fixtures/extra/n8/', import.meta.url).pathname;
const CORPUS = new URL('../../../../data/corpus/', import.meta.url).pathname;
const net = (text: string) => { const p = compilePattern(text).pattern!; return buildNetwork(p, paramsFor(p), simConfig); };

// the same fingerprint lab/tests/test_n315.py takes of the lab network: the two must agree spring for spring
// (round 9: the lab had neither the covered-loop rule nor the 3.15 course rules of flatness)
export function fingerprint(I: ArrayLike<number>, J: ArrayLike<number>, L: ArrayLike<number>, kind: ArrayLike<number>, slack: ArrayLike<number>): [number, number, number, number] {
  let s = 0, w = 0, k = 0;
  for (let q = 0; q < I.length; q++) { s += L[q]; k += slack[q] ? 1 : 0; w += (I[q] + 1) * (J[q] + 1) * (kind[q] + 1) * L[q] * (slack[q] ? 2 : 1); }
  return [I.length, s, k, w];
}

describe('drop_petals: the lab and app networks agree spring for spring', () => {
  it('count, total rest length, slack springs and an index-weighted sum match the lab', () => {
    const p = JSON.parse(readFileSync(`${N8}drop_petals.graph.json`, 'utf8'));
    const n = buildNetwork(p, paramsFor(p), simConfig);
    const [m, s, k, w] = fingerprint(n.I, n.J, n.L, n.kind, n.slack);
    expect(m).toBe(388);
    // (audit 2026-12-08) the six drop-join wale springs keep MIN_REST·w_ch instead of 0 (lab: same numbers)
    expect(s).toBeCloseTo(3320.888945, 5);
    expect(k).toBe(69);
    expect(w / 39506218.11515531).toBeCloseTo(1, 10);
  });
});

// graduated points (Beeton No. 280): the last round opens with its repeat's own slip stitch and is
// fastened off without a join, so that slip stitch is travel and the round was one stitch short of 11 repeats
const POINTS = 'params: thread-10_1.5mm\nnotation: 2\n\nRnd 1: ch 7, join to form ring, ch 1, 11 sc in ring, join. (11)\nRnd 2: ch 3 (counts as dc), dc in same st, 2 dc in each st around, join. (22)\nRnd 3: ch 1, sc in same st, ch 3, sk 1 st, *sc in next st, ch 3, sk 1 st* x10, join. (11 sc, 11 ch-3 sps)\nRnd 4: *sl st in 2nd ch of next ch-3 sp, ch 5, sc in 2nd ch from hook, dc in next 2 ch, tr in next ch* x11, fasten off. (44 sts)\n';

describe('a round opening with its repeat\'s slip stitch keeps its repeats (round 9)', () => {
  it('graduated points: 11 repeats, one pin at each point\'s tip', () => {
    const n = net(POINTS), emb = referenceEmbedding(n);
    const { seq, n: reps } = repeatStructure(n, emb);
    expect(reps).toBe(11);
    expect(seq.length).toBe(110);
    const pins = selectPins(n, emb);
    expect(pins.nodes.length).toBe(11);
  });
});

describe('a loop filled along its chain packs onto it (N28, round 9)', () => {
  it('star-16 Rnd 9: 15 sc in each ch-15 sp take the room along the chain', () => {
    const n = net(readFileSync(`${CORPUS}vintage-beeton-doyley-star-16.cro`, 'utf8'));
    const g = n.graph, R = g.rounds[8];
    const sc = n.params.stitches.sc.width, ch = n.params.stitches.ch.width, hsc = n.params.stitches.sc.height;
    // room along the tops: the chain, widened by a stitch height on the loop round's circle (Rnd 8:
    // 6 sc and 6 ch-15 loops at rest); the course is a chord of the round's circle, a little under it
    const room = 15 * ch * (1 + (2 * Math.PI * hsc) / (6 * sc + 90 * ch));
    expect(room).toBeLessThan(15 * sc);
    let k = 0;
    for (let q = 0; q < n.m; q++) {
      if (n.kind[q] !== COURSE || n.I[q] < R.first || n.J[q] > R.last) continue;
      const a = g.nodes[n.I[q]], b = g.nodes[n.J[q]];
      const sa = a.into[0], sb = b.into[0];
      if (sa && sb && 'space' in sa && 'space' in sb && sa.space === sb.space) { expect(n.L[q]).toBeCloseTo(sc * room / (15 * sc), 2); k++; }
    }
    expect(k).toBe(6 * 14);
  });
});

// edging designer round 2 (docs/feedback/2026-12-10-edging-round2.jpg)
const edging = (id: string) => {
  const P = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
  return net(generateEdging(EDGING_PRESETS.find((p) => p.id === id)!.spec, P).text);
};

describe('edging presets in the blocked view (round 9)', () => {
  it('ring trim: a row\'s mid ring is covered round the ring, not along the row', () => {
    const n = edging('ring-trim'), g = n.graph, o = n.outline!;
    const covers = [...midRingCovers(g).values()];
    expect(covers.length).toBe(10);
    for (const cov of covers) for (const v of cov) expect(o.c[v]).toBe(0);
    // the ring row is about as long as the band it is worked on (it was 2.5 times as long)
    const span = (r: number) => { let a = Infinity, b = -Infinity; for (let i = g.rounds[r].first; i <= g.rounds[r].last; i++) if (o.has[i] && o.c[i] > 0) { a = Math.min(a, o.qx[i]); b = Math.max(b, o.qx[i]); } return b - a; };
    expect(span(2) / span(1)).toBeLessThan(1.5);
  });

  it('a mitred frame is laid as the rectangle it makes: four sides, each turned 90°', () => {
    for (const id of ['frame-scallop', 'frame-fan-arches', 'frame-filet', 'frame-crab']) {
      const n = edging(id), g = n.graph, o = n.outline!;
      // the foundation (inner edge): its chains run along four directions
      const r0 = g.rounds[0];
      const dirs = new Set<string>();
      for (let i = r0.first; i < r0.last; i++) {
        if (!o.has[i] || !o.has[i + 1]) continue;
        const dx = o.qx[i + 1] - o.qx[i], dy = o.qy[i + 1] - o.qy[i];
        if (Math.hypot(dx, dy) > 1e-9) dirs.add(Math.abs(dx) > Math.abs(dy) ? (dx > 0 ? 'E' : 'W') : (dy > 0 ? 'N' : 'S'));
      }
      expect([...dirs].sort().join(''), id).toBe('ENSW');
      let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
      for (let i = 0; i < n.nNodes; i++) if (o.has[i]) { x0 = Math.min(x0, o.qx[i]); x1 = Math.max(x1, o.qx[i]); y0 = Math.min(y0, o.qy[i]); y1 = Math.max(y1, o.qy[i]); }
      expect((y1 - y0) / (x1 - x0), id).toBeGreaterThan(0.5);
    }
  });
});
