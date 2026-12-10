/**
 * Issue C-blanket-notice (2026-12-10): blankets the chart verdict flagged. Four presets and 35 of
 * 200 blanket-designer seeds were tangled; none was assembled from pieces. Two causes, both in the
 * single-piece layout:
 *
 *  - a polygon worked from the centre (circle to square, hexagon): a corner group stands at its
 *    corner, which can fall a little behind the stitch before it (or the stitch after it a little
 *    behind the corner). The round's course was unwrapped as if every step back were a turn, so
 *    each such corner added a turn and the round swirled round the piece;
 *  - a body in rows with a border (moss stitch, granny stripe): the first border round's stitches
 *    worked into the last row's chain spaces were projected onto the body's rectangle as they stand,
 *    a little below its top edge — near a corner onto the side beside it — and the border was
 *    turned round the body once more.
 *
 * Every stitch of these charts now stands about its own height above what it is worked into.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { randomBlanket } from '../blanket';
import { designWithProject, patternText } from '../../features/blanket/withProject';
import { compilePattern } from '../notation';
import { tchHeight } from '../notation/vocab';
import { paramsFor } from '../params';
import { chartVerdict, layoutChart } from './index';
import type { ChartLayout } from './types';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const chartOfText = (t: string): ChartLayout => {
  const p = compilePattern(t).pattern!;
  return layoutChart(p.graph, paramsFor(p));
};
const chartOf = (rel: string) => chartOfText(readFileSync(ROOT + rel, 'utf8'));
/** The nominal height of a stitch in sc heights (sc 1, hdc 1.5, dc 2, tr 3, …). */
const h0 = (base: string) => { const t = tchHeight(base as never); return t <= 1 ? 1 : t === 2 ? 1.5 : t - 1; };

/** The longest stem of the chart over its stitch's nominal height (spikes aside: they reach down by design). */
function maxStretch(L: ChartLayout): { q: number; id: number } {
  let q = 0, id = -1;
  for (const n of L.nodes) {
    if (n.kind !== 'stitch' || n.spike || n.symbol.spike) continue;
    for (const a of n.legs) {
      const r = Math.hypot(n.x - a.x, n.y - a.y) / h0(n.symbol.base);
      if (r > q) { q = r; id = n.id; }
    }
  }
  return { q, id };
}

const PRESETS = ['circle-to-square', 'granny-stripe-baby', 'hexagon', 'moss-throw'];

describe('blankets the verdict flagged (C-blanket-notice)', () => {
  for (const name of PRESETS) {
    it(`preset ${name}: a faithful chart, every stem about its own stitch's height`, () => {
      const L = chartOf(`data/presets/blanket/${name}.cro`);
      const v = chartVerdict(L);
      expect(v.failing).toEqual([]);
      // (before: stems up to 24–274 times their height; after: at most 1.85, the squaring round's dtr
      // reaching out to the corners)
      const s = maxStretch(L);
      expect(s.q, `node ${s.id}`).toBeLessThan(2.5);
    });
  }

  it('a polygon in rounds: each round stands over the one before — no swirl', () => {
    for (const name of ['circle-to-square', 'hexagon']) {
      const L = chartOf(`data/presets/blanket/${name}.cro`);
      for (const R of L.rounds) {
        let sum = 0, k = 0;
        for (const n of L.nodes.slice(R.first, R.last + 1)) {
          if (n.kind !== 'stitch' || !n.legs.length) continue;
          for (const a of n.legs) { const d = Math.atan2(n.y, n.x) - Math.atan2(a.y, a.x); sum += Math.atan2(Math.sin(d), Math.cos(d)); k++; }
        }
        // (the hexagon's rounds 10–14 turned 29–77 degrees, the circle to square's outer rounds 27–90)
        if (k) expect(Math.abs(sum / k), `${name} ${R.label}`).toBeLessThan((4 * Math.PI) / 180);
      }
    }
  });

  it("a border round a body in rows: the first round's stitches stand on the edge they are worked into", () => {
    for (const name of ['granny-stripe-baby', 'moss-throw']) {
      const L = chartOf(`data/presets/blanket/${name}.cro`);
      const from = L.shape?.kind === 'border' ? L.shape.from : -1;
      expect(from, name).toBeGreaterThan(0);
      const R = L.rounds[from];
      for (const n of L.nodes.slice(R.first, R.last + 1)) {
        if (n.kind !== 'stitch') continue;
        for (const a of n.legs) expect(Math.hypot(n.x - a.x, n.y - a.y), `${name} node ${n.id}`).toBeLessThan(2);
      }
    }
  });

  it('blanket designer: none of the seeds the verdict flagged is flagged now', () => {
    // a sample of the 35 (circle to square, hexagon, moss stitch, granny stripe)
    for (const seed of [1, 5, 23, 29, 34, 101]) {
      const L = chartOfText(patternText(designWithProject(randomBlanket(seed))));
      expect(chartVerdict(L).failing, `seed ${seed}`).toEqual([]);
      expect(maxStretch(L).q, `seed ${seed}`).toBeLessThan(2.5);
    }
  });
});
