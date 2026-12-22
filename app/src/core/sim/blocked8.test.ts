// Blocked view, round 8 (2026-12-09): ring contact (N9) and the blocked pictures it touches.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { buildNetwork, COURSE, WALE } from './network';
import { embeddingIssues, referenceEmbedding } from './embedding';
import { analyzeFlatness, knotLength, rollHeight } from '../flatness';
import { blockFlat, ringEnergy, ringOverlaps, ringPairs } from './blockflat';

const HEAD = 'params: worsted-4_5.0mm\n\nRnd 1: mr, 6 sc in ring. (6)\nRnd 2: inc x6. (12)\nRnd 3: *sc, inc* x6. (18)\n';
const RING = 'ch 5, sl st in 5th ch from hook to form ring, 8 sc in ring just made';
// the same notation as lab/tests/data/ring_crowd.graph.json and ring_fit.graph.json
const CROWD = `${HEAD}Rnd 4: *sc in next st, ${RING}* x18, join. (162)\n`;
const FIT = `${HEAD}Rnd 4: *sc in next st, ${RING}, 2 sc in next st, sc in next st* x6, join. (72)\n`;
const net = (text: string) => { const p = compilePattern(text).pattern!; return buildNetwork(p, paramsFor(p), simConfig); };

describe('N9: neighbouring rings made mid-round do not pass through each other', () => {
  it('pairs neighbouring rings of a round, closed round wrapping, D = (R+2)/π cover-stitch widths', () => {
    for (const [text, n] of [[CROWD, 18], [FIT, 6]] as const) {
      const nt = net(text);
      const rp = ringPairs(nt, new Uint8Array(nt.nParticles).fill(1), 1);
      expect(rp.a.length).toBe(n);
      expect([rp.a[n - 1], rp.b[n - 1]]).toEqual([n - 1, 0]);
      expect(rp.D[0]).toBeCloseTo((7 / Math.PI) * nt.params.stitches.sc.width, 9);
      // members: 5 chains + the closing slip stitch and 8 sc of the cover
      expect(rp.start[1] - rp.start[0]).toBe(14);
    }
  });

  it('the contact energy has the gradient it reports', () => {
    const nt = net(CROWD);
    const rp = ringPairs(nt, new Uint8Array(nt.nParticles).fill(1), 3);
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647 - 0.5) * 4;
    const X = Float64Array.from({ length: 3 * nt.nParticles }, (_, i) => (i % 3 === 2 ? 0 : rnd()));
    const G = new Float64Array(X.length);
    const E = ringEnergy(rp, X, G);
    expect(E).toBeGreaterThan(0);
    const h = 1e-6;
    for (const p of [rp.members[0], rp.members[5], rp.members[20]]) {
      for (const d of [0, 1]) {
        const Xp = Float64Array.from(X), Xm = Float64Array.from(X);
        Xp[3 * p + d] += h; Xm[3 * p + d] -= h;
        const fd = (ringEnergy(rp, Xp, new Float64Array(X.length)) - ringEnergy(rp, Xm, new Float64Array(X.length))) / (2 * h);
        expect(Math.abs(fd - G[3 * p + d])).toBeLessThan(1e-5 * Math.max(1, Math.abs(fd)));
      }
    }
  });

  it('a ring on every stitch of 18 sc is crowded: no longer "blocks flat"; six rings on 18 sc still block flat', () => {
    const c = blockFlat(net(CROWD));
    expect(c.verdict).not.toBe('blocks flat');
    expect(c.reason).toBe('rings');
    expect(c.message).toMatch(/Rnd 4.s rings are crowded|Rnd 4: its rings are crowded/);
    const f = blockFlat(net(FIT));
    expect(f.verdict).toBe('blocks flat');
    // the six rings stand apart in the blocked state
    const nf = net(FIT);
    const rp = ringPairs(nf, new Uint8Array(nf.nParticles).fill(1), 1);
    expect(Math.max(...ringOverlaps(rp, f.positions, 3))).toBe(0);
  }, 120_000);
});

// the first seven rounds of the mandala recipe "Eight and sixteen" (fixed text: the designer may change)
const EIGHT = `title: Eight and sixteen (Rnds 1-7)
params: worsted-4_5.0mm
colors: A Navy #1f2a4d; B Cream #f2ead8
notation: 2

Rnd 1 (A): mr, ch 4 (counts as tr), 23 tr in ring, join. (24)
Rnd 2: ch 1, sc blo in same st, 2 sc blo in next st, sc blo in next st, *sc blo in next st, 2 sc blo in next st, sc blo in next st* x7, join. (32)
Rnd 3: ch 3, pc in same st, ch 2, sk 1 st, *pc in next st, ch 2, sk 1 st* x15, join. (16 pc, 16 ch-2 sps)
Rnd 4: sl st in next ch-2 sp, ch 2, (hdc, 2 dc, picot, 2 dc, hdc) in same sp, ch 1, sk next ch-2 sp, *(hdc, 2 dc, picot, 2 dc, hdc) in next ch-2 sp, ch 1, sk next ch-2 sp* x7, join. (48 sts, 8 picot, 8 ch-1 sps)
Rnd 5: sl st in same st, sl st in next 4 sts, sl st in next ch-1 sp, ch 1, (sc, 7 dc, sc) in same sp, *(sc, 7 dc, sc) in next ch-1 sp* x7, join. (72 sts)
Rnd 6: *sc in next st of Rnd 4, sk next 5 sts of Rnd 4, ch 11* x8, join. (8 sc, 8 ch-11 sps)
Rnd 7: sl st in next ch-11 sp, ch 1, (sc, 9 dc, sc) in same sp, *(sc, 9 dc, sc) in next ch-11 sp* x7, join. (88 sts)
`;

describe('N16: a back tier carries its yarn behind the petal in front', () => {
  it('Rnd 5 of "Eight and sixteen": the step from one petal to the next is tension-only and as long as the petal it passes', () => {
    const p = compilePattern(EIGHT).pattern!;
    const nt = buildNetwork(p, paramsFor(p), simConfig);
    const g = p.graph, R = g.rounds[4];
    const sc = nt.params.stitches.sc.width;
    let steps = 0;
    for (let q = 0; q < nt.m; q++) {
      const a = nt.I[q], b = nt.J[q];
      if (nt.kind[q] !== COURSE || b !== a + 1 || a < R.first || b > R.last) continue;
      if (g.nodes[a].type !== 'sc' || g.nodes[b].type !== 'sc') continue;
      steps++;
      expect(nt.slack[q]).toBe(1);
      expect(nt.L[q]).toBeGreaterThan(3 * sc);
    }
    expect(steps).toBe(7);
  });
});

// the edging designer's "Simple scallops" (app/src/core/edging presets), fixed here
const SCALLOPS = `params: worsted-4_5.0mm
notation: 2

Row 1: ch 50, sc in 2nd ch from hook, sc in each ch across. (49)
Row 2: ch 3 (counts as dc), dc in each st across. (49)
Row 3: ch 1, sc in next st, *sk next 2 sts, 7 dc in next st, sk next 2 sts, sc in next st* x8. (65)
`;

describe('N8d: an edging\'s scallops stand out from the row as fans, and a blocker pins each tip', () => {
  it('the 7-dc fans of the last row are arcs above their base stitch, each with one pin at its top', () => {
    const p = compilePattern(SCALLOPS).pattern!;
    const nt = buildNetwork(p, paramsFor(p), simConfig);
    const o = nt.outline!;
    const R = p.graph.rounds[2];
    const dc = nt.params.stitches.dc.height;
    // the fans: each 7-dc group's middle stitch stands well above the row's sc between fans
    const ids = Array.from({ length: R.last - R.first + 1 }, (_, k) => R.first + k).filter((i) => p.graph.nodes[i].type === 'dc');
    expect(ids.length).toBe(56);
    const top = (f: number) => o.qy[ids[7 * f + 3]], end = (f: number) => o.qy[ids[7 * f]];
    for (let f = 0; f < 8; f++) {
      expect(top(f) - end(f)).toBeGreaterThan(0.3 * dc);
      // the fan is symmetric about its middle stitch
      expect(Math.abs(o.qy[ids[7 * f + 1]] - o.qy[ids[7 * f + 5]])).toBeLessThan(0.05 * dc);
    }
    const b = blockFlat(nt);
    expect(b.verdict).toBe('blocks flat');
    // every fan's tip region (its middle three stitches) holds a pin
    const pinned = new Set(b.pins.map((q) => q.node));
    for (let f = 0; f < 8; f++) expect([2, 3, 4].some((q) => pinned.has(ids[7 * f + q]))).toBe(true);
  }, 120_000);
});

// notation 3.15 (spec/fixtures/extra/n8): drop-loop joins, knot and roll stitches, padding rings,
// short rows, row ends of one side
const N8 = new URL('../../../../spec/fixtures/extra/n8/', import.meta.url).pathname;
const n8 = (f: string) => compilePattern(readFileSync(`${N8}${f}.cro`, 'utf8')).pattern!;

describe('notation 3.15 in the sim', () => {
  for (const f of ['drop_petals', 'knot_lattice', 'roll_wheel', 'short_row_wedge', 'side_edge']) {
    it(`${f}: a fold-free reference, no folds when blocked, its verdict`, () => {
      const p = n8(f);
      const nt = buildNetwork(p, paramsFor(p), simConfig);
      expect(embeddingIssues(nt, referenceEmbedding(nt))).toEqual([]);
      const b = blockFlat(nt);
      // (side_edge: 2 sc in each sc row end is about twice the side — too full along it, round 8b)
      if (f !== 'side_edge') expect(b.verdict, b.message).toBe('blocks flat');
      else { expect(b.verdict, b.message).toBe('will not block flat'); expect(b.reason).toBe('ruffle'); expect(b.message).toMatch(/Row 5 is \d+ % too full along the side/); }
      for (const [r, [k, m]] of b.crossings) expect(k / m, `round ${r + 1}`).toBeLessThan(simConfig.blocking.fold_tol);
    }, 120_000);
  }

  it('a drop-loop join adds no height or yarn; a knot is a slack loop of its length; a roll grows with its wraps; a padding ring keeps its bulk', () => {
    const d = n8('drop_petals'), nd = buildNetwork(d, paramsFor(d), simConfig);
    const drops = d.graph.nodes.filter((x) => x.tag === 'drop');
    expect(drops.length).toBe(6);
    for (const x of drops) { expect(nd.height[x.id]).toBe(0); expect(nd.width[x.id]).toBe(0); }
    const k = n8('knot_lattice'), nk = buildNetwork(k, paramsFor(k), simConfig);
    const knots = k.graph.nodes.filter((x) => x.tag === 'knot');
    expect(knots.length).toBe(18);
    for (const x of knots) {
      expect(nk.width[x.id]).toBe(knotLength(x));
      expect(nk.anchors[x.id].length).toBe(0);
      for (let q = 0; q < nk.m; q++) if (nk.kind[q] === COURSE && (nk.I[q] === x.id || nk.J[q] === x.id)) expect(nk.slack[q]).toBe(1);
    }
    // Rnd 3 works into the knots: its stitches anchor on them
    expect(k.graph.nodes.some((x) => x.round === 2 && x.into.some((a) => 'node' in a && k.graph.nodes[a.node].tag === 'knot'))).toBe(true);
    const r = n8('roll_wheel'), prm = paramsFor(r), nr = buildNetwork(r, prm, simConfig);
    const rolls = r.graph.nodes.filter((x) => x.tag === 'roll');
    expect(rolls.length).toBe(8);
    expect(rollHeight(prm, { wraps: 8 })).toBeCloseTo(prm.stitches.tr.height, 9);
    expect(rollHeight(prm, {})).toBeCloseTo(prm.stitches.hdc.height, 9);
    for (const x of rolls) expect(nr.height[x.id]).toBeCloseTo(rollHeight(prm, x), 9);
    // the padding ring's centre holds Rnd 1 out: each stitch stands on the bundle, half its thickness
    // out (round 8b: on the stitch's height, not its circumference), and never closer than packed
    const pr = r.graph.spaces.find((s) => s.padding)!;
    const p = nr.spaceParticle.get(pr.id)!;
    const sc = prm.stitches.sc;
    let nw = 0;
    for (let q = 0; q < nr.m; q++) {
      if (nr.kind[q] !== WALE || nr.J[q] !== p) continue;
      nw++;
      expect(nr.L[q]).toBeGreaterThanOrEqual(nr.height[nr.I[q]] + 0.5 * (sc.width / 3) * Math.sqrt(pr.wraps ?? 10) - 1e-9);
      expect(nr.L[q]).toBeGreaterThanOrEqual((16 * sc.width) / (2 * Math.PI) - 1e-9);
    }
    expect(nw).toBe(16);
    // flatness: knots are course length (Rnd 2 is no longer "closes the shape"), rolls their height
    const fk = analyzeFlatness(k.graph, paramsFor(k));
    expect(fk.rounds[1].class).toBe('flat');
  }, 120_000);

  it('stitches worked over a padding ring stand half the thickness of its bundle out from the centre', () => {
    // 30 wraps, the yarn a third of a stitch wide: a bundle about sqrt(30) yarns thick, 6.5 / 3 x 5.48 =
    // 11.87 mm. Eight sc do not fill the ring, so it is the bundle that holds them out: their own
    // height, 6.175 mm, and half of 11.87. (Worked out here, not read from the code it checks.)
    const p = compilePattern('title: t\nterms: US\nparams: worsted-4_5.0mm\nnotation: 2\nRnd 1: pr (30 wraps), 8 sc in ring, join. (8)\nRnd 2: ch 1, *2 sc in next st* x8, join. (16)\n').pattern!;
    const { width, height } = paramsFor(p).stitches.sc;
    expect([width, height]).toEqual([6.5, 6.175]);
    const nt = buildNetwork(p, paramsFor(p), simConfig);
    const centre = nt.spaceParticle.get(p.graph.spaces.find((s) => s.padding)!.id)!;
    const L = Array.from(nt.L).filter((_, q) => nt.kind[q] === WALE && nt.J[q] === centre);
    expect(L).toHaveLength(8);
    for (const x of L) expect(x).toBeCloseTo(6.175 + 11.867 / 2, 2);
  });

  it('short rows: the held stitches stay on top, so the rows step where they ended — the piece is taller in its middle', () => {
    const p = n8('short_row_wedge');
    const nt = buildNetwork(p, paramsFor(p), simConfig);
    const o = nt.outline!;
    expect(o.roundKind.every((k) => k === 'row')).toBe(true);
    // Row 4 ends on Row 1 (two rows back) and Row 5 on Row 2: each such stitch one stitch height above its anchor
    for (const r of [3, 4]) {
      const R = p.graph.rounds[r];
      for (let i = R.first; i <= R.last; i++) {
        const a = p.graph.nodes[i].into[0];
        if (p.graph.nodes[i].type !== 'sc' || !a || !('node' in a)) continue;
        expect(o.qy[i] - o.qy[a.node]).toBeCloseTo(nt.height[i], 6);
      }
    }
    // the top row: its middle four stitches stand two rows higher than its ends
    const R6 = p.graph.rounds[5];
    const ys = Array.from({ length: 12 }, (_, k) => o.qy[R6.first + 1 + k]);
    expect(ys[5] - ys[0]).toBeCloseTo(2 * nt.height[R6.first + 1], 6);
  });

  it('row ends of one side: Row 5 runs down the side of Rows 1–4, outside them', () => {
    const p = n8('side_edge');
    const nt = buildNetwork(p, paramsFor(p), simConfig);
    const o = nt.outline!;
    expect(o.roundKind[4]).toBe('row');
    const R5 = p.graph.rounds[4];
    const body: number[] = [];
    for (let i = 0; i < R5.first; i++) if (o.has[i]) body.push(o.qx[i]);
    const xmax = Math.max(...body), xmin = Math.min(...body);
    const side = Array.from({ length: R5.last - R5.first + 1 }, (_, k) => R5.first + k).filter((i) => p.graph.nodes[i].type === 'sc');
    expect(side.length).toBe(8);
    const out = side.every((i) => o.qx[i] > xmax) || side.every((i) => o.qx[i] < xmin);
    expect(out).toBe(true);
  });
});
