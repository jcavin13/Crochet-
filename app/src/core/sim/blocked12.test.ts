// Blocked view, round 12 (2026-12-22, lace audit cycle 1, docs/audit/lace-cycles).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { TILES_NOTE, analyzeFlatness, midRingCovers } from '../flatness';
import { BEND_COURSE, COURSE, WALE, buildNetwork } from './network';
import { c2cPlan, c2cTilesSim, c2cUnlaid } from './c2c';
import { boundaryNodes, referenceEmbedding, scallopTips, selectPins, sideScallops } from './embedding';
import { blockFlat } from './blockflat';
import { RING_PACK_MIN } from './outline';

const ROOT = new URL('../../../../', import.meta.url).pathname;
const file = (f: string) => readFileSync(ROOT + f, 'utf8');
const net = (text: string) => { const p = compilePattern(text).pattern!; return buildNetwork(p, paramsFor(p)); };

/** edging designer, seeds 472934 (the fixture), 840745, 848781 and 460485: rings made mid-row, covered with 10 sc */
const RINGS: Record<string, string> = {
  arches: file('spec/fixtures/extra/blocking/edging_ring_arches.cro'),
  rolls: `title: Roll-stitch fans edging
terms: US
hook: 4mm
params: dk-3_4.0mm
notation: 2
Row 1: ch 42, sc in 2nd ch from hook, *ch 3, sk next 3 ch, sc in next ch* x10. (11, 10 ch-3 sps)
Row 2: ch 1, sc in next st, *3 sc in next ch-3 sp, ch 7, sl st in 6th ch from hook to form ring, 10 sc in ring, ch 1, sk next st, 2 sc in next ch-3 sp, sc in next st* x5. (81, 10 ch-1 sps)
Row 3: ch 1, sc in next 3 sts, *sc in next ch-1 sp, sc in next ch-1 sp, sc in next 6 sts* x4, sc in next ch-1 sp, sc in next ch-1 sp, sc in next 4 sts. (41)
Row 4: ch 1, sc in next st, *sk next st, 2 roll sts (10 wraps) in next st, sk next st, sc in next st* x10. (31)`,
  mesh: `title: Scallops edging
terms: US
hook: 5mm
params: worsted-4_5.0mm
notation: 2
Row 1: ch 125, dc in 8th ch from hook (skipped ch count as dc, ch 2), *ch 2, sk next 2 ch, dc in next ch* x39. (41, 40 ch-2 sps)
Row 2: ch 1, *sc in next st, 2 sc in next ch-2 sp* x40, sc in next st. (121)
Row 3: ch 1, sc in next st, *sc in next 3 sts, ch 7, sl st in 6th ch from hook to form ring, 10 sc in ring, ch 1, sk next 2 sts, sc in next 3 sts* x15. (241, 30 ch-1 sps)
Row 4: ch 1, sc in next st, *sk next 2 sts, sk next ch-1 sp, 9 dc in next ch-1 sp, sk next 3 sts, sc in next st* x15. (151)`,
  insertion: `title: Open mesh insertion
terms: US
hook: 1.5mm
params: thread-10_1.5mm
notation: 2
Row 1: ch 26, sc in 2nd ch from hook, sc in each ch across. (25)
Row 2: ch 4 (counts as tr), *ch 3, sk next 3 sts, tr in next st* x6. (7, 6 ch-3 sps)
Row 3: ch 1, sc in next st, *sc in next ch-3 sp, ch 7, sl st in 6th ch from hook to form ring, 10 sc in ring, ch 1, sc in next st* x6. (73, 12 ch-1 sps)
Row 4: ch 4 (counts as tr), *ch 3, sk next ch-1 sp, sk next ch-1 sp, sk next st, tr in next st* x6. (7, 6 ch-3 sps)
Row 5: ch 1, *sc in next st, 3 sc in next ch-3 sp* x6, sc in next st. (25)`,
};

describe('a row of rings made mid-row (N30, N8a)', () => {
  it('a ring beside a stitch worked into a chain space takes the room the band gives it, not the row', () => {
    const n = net(RINGS.arches), g = n.graph, o = n.outline!;
    const wide = (r: number) => { let a = Infinity, b = -Infinity; g.nodes.forEach((nd, i) => { if (nd.round === r && nd.type === 'sc' && !ring.has(i)) { a = Math.min(a, o.qx[i]); b = Math.max(b, o.qx[i]); } }); return b - a; };
    const ring = new Set([...midRingCovers(g).values()].flat());
    // (it was a third wider than the row it is worked into: its end stitches 11 times their height long)
    expect(wide(1) / wide(0)).toBeGreaterThan(0.95);
    expect(wide(1) / wide(0)).toBeLessThan(1.05);
  });

  it('a ring’s cover goes round it: springs bent to the circle its tops are on, none left as in a straight row', () => {
    const n = net(RINGS.arches), g = n.graph, o = n.outline!;
    expect(RING_PACK_MIN).toBe(simConfig.flatness.pack_min);
    expect(o.rings!.length).toBe(midRingCovers(g).size);
    const at = new Map<number, number>();
    o.rings!.forEach((x, k) => x.cover.forEach((v) => at.set(v, k)));
    let seen = 0;
    for (let q = 0; q < n.m; q++) {
      const a = n.I[q], b = n.J[q];
      if ((n.kind[q] !== COURSE && n.kind[q] !== BEND_COURSE) || !at.has(a) || at.get(a) !== at.get(b)) continue;
      const d = Math.hypot(o.qx[a] - o.qx[b], o.qy[a] - o.qy[b]);
      expect(Math.abs(n.L[q] / d - 1)).toBeLessThan(0.03);
      seen++;
    }
    expect(seen).toBe(17 * o.rings!.length);
  });

  it.each(Object.entries(RINGS))('%s blocks flat, no row in a heap', (_name, text) => {
    const b = blockFlat(net(text));
    expect(b.verdict, b.message).toBe('blocks flat');
    for (const [r, [k, m]] of b.crossings) expect(k / m, `row ${r + 1}`).toBeLessThan(simConfig.blocking.fold_tol);
  }, 60_000);
});

const PRESETS = ['c2c-square', 'c2c-stripes'].map((x) => `data/presets/blanket/${x}.cro`);
const SMALL = file('spec/fixtures/extra/blocking/c2c_border_5x3.cro');
/** the 5 × 5 fixture and a border as the designer writes it: Rnd 1 with 2 or 3 sc a tile, 2 more at each corner */
const BODY = file('spec/fixtures/extra/blanket2/c2c_square_5.cro').replace('Fasten off.', '').trimEnd();
const RND1 = 'Rnd 1: ch 1, sc in corner, sk next 2 sts, 3 sc in corner, 2 sc in next ch-3 sp, sk next row end, 3 sc in next row end, 2 sc in next row end, 3 sc in next row end, 6 sc in next row end, 3 sc in next row end, 2 sc in next row end, 3 sc in next row end, sk next row end, sc in corner, sk next ch, 3 sc in corner, 2 sc in next row end, 3 sc in next row end, 2 sc in next row end, 3 sc in next row end, 6 sc in next row end, 3 sc in next row end, 2 sc in next row end, 3 sc in next row end, sk next row end, join.';
const bordered = (...rounds: string[]) => `${[BODY, ...rounds].join('\n')}\n`;

describe('a border round corner-to-corner tiles (N23)', () => {
  it('the tiles are read under the border as without it', () => {
    for (const f of PRESETS) {
      const g = compilePattern(file(f)).pattern!.graph, bare = compilePattern(file(f).split('# Border')[0]).pattern!.graph;
      expect(c2cTilesSim(bare)!.length, f).toBeGreaterThan(500);
      expect(c2cTilesSim(g), f).toEqual(c2cTilesSim(bare));
    }
  });

  it('the border is laid round the grid, a corner at each of its four, the tiles on their cells', () => {
    for (const text of [file(PRESETS[0]), SMALL]) {
      const n = net(text), g = n.graph, o = n.outline!, plan = n.c2c!;
      const r0 = g.rounds.findIndex((r) => r.kind === 'round');
      expect(c2cUnlaid(g, plan, o.roundKind)).toBe(-1);
      for (let r = r0; r < g.rounds.length; r++) {
        expect(o.roundKind[r]).toBe('border');
        expect(new Set(g.nodes.map((_, i) => i).filter((i) => g.nodes[i].round === r && o.region[i] === 3).map((i) => o.regionIndex[i])).size, g.rounds[r].label).toBe(4);
      }
      const W = plan.c * (Math.max(...plan.cell.map((c) => c[0])) + 1), H = plan.c * (Math.max(...plan.cell.map((c) => c[1])) + 1);
      expect([o.body!.V[2][0], o.body!.V[2][1]]).toEqual([W, H]);
      const emb = referenceEmbedding(n);
      plan.tiles.forEach((t, k) => t.sts.forEach((i) => {
        expect(Math.floor(emb.P[2 * i] / plan.c)).toBe(plan.cell[k][0]);
        expect(Math.floor(emb.P[2 * i + 1] / plan.c)).toBe(plan.cell[k][1]);
      }));
    }
  });

  it('a border stitch’s wale reaches the tile’s node where the layout draws it', () => {
    const n = net(SMALL), g = n.graph, P = referenceEmbedding(n).P, r0 = g.rounds.findIndex((r) => r.kind === 'round');
    let seen = 0;
    for (let q = 0; q < n.m; q++) {
      const a = Math.max(n.I[q], n.J[q]), b = Math.min(n.I[q], n.J[q]);
      if (n.kind[q] !== WALE || g.nodes[a].round !== r0 || g.nodes[a].type !== 'sc' || g.nodes[b].round >= r0) continue;
      expect(Math.abs(n.L[q] - Math.hypot(P[2 * a] - P[2 * b], P[2 * a + 1] - P[2 * b + 1]))).toBeLessThan(1e-6);
      seen++;
    }
    expect(seen).toBeGreaterThan(40);
  });

  it.each(PRESETS)('%s blocks flat, and the stitch count has no say', (f) => {
    const p = compilePattern(file(f)).pattern!, b = blockFlat(net(file(f)));
    expect(b.verdict, b.message).toBe('blocks flat');
    expect(b.needed).toBeLessThan(0.05);
    expect(b.disagrees).toEqual([]);
    const fl = analyzeFlatness(p.graph, paramsFor(p), { rule: 'v0.4.4' });
    expect(fl.applicable).toBe(false);
    expect(fl.rule.name).toBe('tiles');
    expect(fl.rounds.at(-1)!.message).toMatch(/^Rnd [23]: a border round corner-to-corner tiles — the stitch-count check does not apply\.$/);
    expect(TILES_NOTE).toMatch(/does not apply/);
  }, 120_000);

  it('small ones too: a side is as long as its tiles, not as the way between the stitches at their ends', () => {
    expect(blockFlat(net(SMALL)).verdict).toBe('blocks flat');
    const b = blockFlat(net(bordered(RND1)));
    expect(b.verdict, b.message).toBe('blocks flat');
    // … and a border half as full again is still read as too full
    const full = blockFlat(net(bordered(RND1.replace(/3 sc in next row end/g, '5 sc in next row end').replace(/2 sc in next row end/g, '4 sc in next row end'))));
    expect(full.verdict, full.message).toBe('will not block flat');
  });

  it('corners with one stitch, or none, are laid at the places nearest them; a border that fits no corners is not judged', () => {
    const one = net(bordered(RND1.replace(/6 sc in next row end/g, '2 sc in next row end').replace(/3 sc in corner/g, 'sc in corner')));
    const none = net(bordered(RND1.replace(/6 sc in next row end/g, 'sk next row end')));
    const even = net(bordered(RND1, 'Rnd 2: ch 1, sc in same st, sc in each st around, join.'));
    for (const n of [one, none, even]) expect(c2cUnlaid(n.graph, n.c2c, n.outline?.roundKind)).toBe(-1);
    const off = net(bordered('Rnd 1: ch 1, sc in corner, sk next 2 sts, sc in corner, sc in next ch-3 sp, 40 sc in next row end, join.'));
    expect(c2cUnlaid(off.graph, off.c2c, off.outline?.roundKind)).toBe(9);
    const b = blockFlat(off);
    expect(b.verdict).toBe('not judged');
    expect(b.message).toMatch(/the corners of Rnd 1 were not found/);
  });

  it('a rectangle two tiles wide goes on its grid: a tile begun on its own chains is beside the last one made', () => {
    const g = compilePattern(file('spec/fixtures/extra/blocking/c2c_rect_2x4.cro')).pattern!.graph;
    const cell = c2cPlan(g, 1, 1)!.cell;
    expect([Math.max(...cell.map((c) => c[0])), Math.max(...cell.map((c) => c[1]))].sort()).toEqual([1, 3]);
  });
});

describe('a crosswise frame is laid closed and pinned at its scallops (N31)', () => {
  const FRAMES = ['spec/fixtures/extra/blocking/edging_crosswise_frame_closed.cro', 'data/presets/edging/crosswise-frame-2.cro'];
  /** the band stitches of the last short-row row, and the foundation chains they are sewn to */
  const ends = (n: ReturnType<typeof net>) => {
    const g = n.graph, last = g.rounds.length - 2;
    const at = (r: number, t: string) => g.nodes.flatMap((nd, i) => (nd.round === r && nd.type === t && nd.into.every((a) => 'node' in a) ? [i] : []));
    return { tops: at(last, 'dc'), foot: at(0, 'ch') };
  };

  it('its last row meets the foundation, no row laid over another (17 mm of the strip was)', () => {
    for (const f of FRAMES) {
      const n = net(file(f)), P = referenceEmbedding(n).P, { tops, foot } = ends(n), w = n.width[foot[0]];
      expect(tops.length, f).toBe(7);
      const y0 = P[2 * foot[0] + 1], xs = foot.map((i) => P[2 * i]);
      for (const i of tops) {
        expect(y0 - P[2 * i + 1], f).toBeGreaterThan(0);
        expect(y0 - P[2 * i + 1], f).toBeLessThan(w);
        expect(P[2 * i], f).toBeGreaterThan(Math.min(...xs) - w);
        expect(P[2 * i], f).toBeLessThan(Math.max(...xs) + w);
      }
    }
  });

  it('a strip that does not turn once round stays open (generator 1: 292 degrees)', () => {
    const n = net(file('data/presets/edging/crosswise-frame.cro')), P = referenceEmbedding(n).P, { tops, foot } = ends(n);
    expect(Math.hypot(P[2 * tops[0]] - P[2 * foot[0]], P[2 * tops[0] + 1] - P[2 * foot[0] + 1])).toBeGreaterThan(20 * n.width[foot[0]]);
  });

  it('every scallop is pinned, in a stitch, and no pin is in a chain under stitches', () => {
    for (const [f, count] of [[FRAMES[0], 25], ['spec/fixtures/extra/blocking/edging_crosswise_fan.cro', 10]] as const) {
      const n = net(file(f)), emb = referenceEmbedding(n), under = new Set(sideScallops(n).flatMap((q) => [...q.loop, ...q.turn])), tips = scallopTips(n, emb.P), pins = selectPins(n, emb);
      expect(tips.length, f).toBe(count);
      for (const i of tips) expect(pins.nodes, f).toContain(i);
      expect(under.size, f).toBeGreaterThan(5 * count - 1);
      for (const i of [...pins.nodes, ...boundaryNodes(n, emb)]) expect(under.has(i), f).toBe(false);
    }
  });

  it('neither a corner-to-corner tile nor a fan the next row goes round is a side scallop', () => {
    for (const f of ['c2c_rect_6x3', 'edging_crosswise_fan2']) expect(sideScallops(net(file(`spec/fixtures/extra/blocking/${f}.cro`))), f).toEqual([]);
  });

  it('the closed frame blocks flat', () => {
    const b = blockFlat(net(file(FRAMES[0])));
    expect(b.verdict).toBe('blocks flat');
    expect(b.needed).toBeLessThan(0.06);
  }, 60000);
});
