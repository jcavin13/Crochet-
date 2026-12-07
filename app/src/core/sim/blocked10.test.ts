// Blocked view, round 10 (2026-12-11): edging presets in the blocked view (docs/feedback/2026-12-11-edging-round3.jpg).
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig, paramSetById, paramsFile } from '../params';
import { buildNetwork } from './network';
import { blockFlat } from './blockflat';
import { EDGING_PRESETS, generateEdging } from '../edging';

const net = (text: string) => { const p = compilePattern(text).pattern!; return buildNetwork(p, paramsFor(p), simConfig); };
const edging = (id: string) => {
  const P = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
  const pr = EDGING_PRESETS.find((p) => p.id === id);
  return pr ? net(generateEdging(pr.spec, P).text) : null;
};

describe('edging presets in the blocked view (round 10)', () => {
  it('knot stitches stand as loops between their stitches, not along the row at their drawn-out length', () => {
    const n = edging('knot-shell-v');
    if (!n) return;
    const g = n.graph, o = n.outline!;
    let pairs = 0;
    for (const R of g.rounds) {
      for (let i = R.first; i >= 0 && i + 3 <= R.last; i++) {
        const k1 = g.nodes[i + 1], k2 = g.nodes[i + 2];
        if (k1.tag !== 'knot' || k2.tag !== 'knot' || g.nodes[i].tag === 'knot' || g.nodes[i + 3].tag === 'knot') continue;
        if (!o.has[i] || !o.has[i + 3]) continue;
        const d = Math.hypot(o.qx[i + 3] - o.qx[i], o.qy[i + 3] - o.qy[i]);
        // the two stitches keep what lies between them in the row below, not two knots' length
        expect(d).toBeLessThan(n.width[i + 1] + n.width[i + 2]);
        // the knots are off the line between them (a loop)
        const ux = (o.qx[i + 3] - o.qx[i]) / d, uy = (o.qy[i + 3] - o.qy[i]) / d;
        const off = Math.abs((o.qx[i + 1] - o.qx[i]) * uy - (o.qy[i + 1] - o.qy[i]) * ux);
        expect(off).toBeGreaterThan(2);
        pairs++;
      }
    }
    expect(pairs).toBeGreaterThan(10);
  });

  it('crosswise insertion, side fans and clover rings block flat (no mitre on V stitches, fans on a side edge)', () => {
    for (const id of ['crosswise-insertion', 'crosswise-fan', 'crosswise-picot-mesh', 'clover-rings']) {
      const n = edging(id);
      if (!n) continue;
      const b = blockFlat(n);
      expect(b.verdict, id).toBe('blocks flat');
      expect(b.needed, id).toBeLessThan(0.05);
    }
  }, 120000);
});
