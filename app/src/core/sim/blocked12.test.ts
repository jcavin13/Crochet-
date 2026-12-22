// Blocked view, round 12 (2026-12-22, lace audit cycle 1, docs/audit/lace-cycles).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { midRingCovers } from '../flatness';
import { BEND_COURSE, COURSE, buildNetwork } from './network';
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
