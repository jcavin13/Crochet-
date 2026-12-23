// Blocked view, round 10 (2026-12-11): edging presets in the blocked view (docs/feedback/2026-12-11-edging-round3.jpg).
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig, paramSetById, paramsFile } from '../params';
import { buildNetwork } from './network';
import { blockFlat } from './blockflat';
import { EDGING_PRESETS, generateEdging } from '../edging';

const WAVES = new URL('../../../../spec/fixtures/extra/waves/', import.meta.url).pathname;
const CORPUS = new URL('../../../../data/corpus/', import.meta.url).pathname;
const net = (text: string) => { const p = compilePattern(text).pattern!; return buildNetwork(p, paramsFor(p), simConfig); };
const edging = (id: string) => {
  const P = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
  const pr = EDGING_PRESETS.find((p) => p.id === id);
  if (!pr) throw new Error(`no edging preset "${id}": this test would check nothing`);
  return net(generateEdging(pr.spec, P).text);
};

describe('edging presets in the blocked view (round 10)', () => {
  it('knot stitches stand as loops between their stitches, not along the row at their drawn-out length', () => {
    const n = edging('knot-shell-v');
    const g = n.graph, o = n.outline!;
    let pairs = 0;
    for (const R of g.rounds) {
      for (let i = R.first; i >= 0 && i + 3 <= R.last; i++) {
        const k1 = g.nodes[i + 1], k2 = g.nodes[i + 2];
        if (k1.tag !== 'knot' || k2.tag !== 'knot' || g.nodes[i].tag === 'knot' || g.nodes[i + 3].tag === 'knot') continue;
        if (!o.has[i] || !o.has[i + 3]) continue;
        expect(o.has[i + 1] && o.has[i + 2]).toBeTruthy();
        const d = Math.hypot(o.qx[i + 3] - o.qx[i], o.qy[i + 3] - o.qy[i]);
        // the two stitches keep what lies between their legs in the row below, never two knots' length
        const room = d - 0.5 * (o.c[i] + o.c[i + 3]);
        const L = n.width[i + 1] + n.width[i + 2];
        expect(room).toBeLessThanOrEqual(L + 1e-9);
        if (room > 0.95 * L) continue;   // the knots fit along the row there
        // where they do not fit, the knots stand off the line between the stitches (a loop)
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
      const b = blockFlat(n);
      expect(b.verdict, id).toBe('blocks flat');
      // 5.5 % (5.0 until 2026-12-23; approved by the owner): N43 spreads a narrow row over the row below, so its own tightness
      // now shows; the crosswise insertion needs 5.1 %, where its end stitches leaned out unseen before
      expect(b.needed, id).toBeLessThan(0.055);
    }
  }, 120000);
});

describe('in-plane waves (N29)', () => {
  it('a square whose sides gain more stitches than a flat square needs waves in the plane: firm pinning', () => {
    const b = blockFlat(net(readFileSync(`${WAVES}tidy_square.cro`, 'utf8')));
    // round 9 read "blocks flat 3.3 %": the excess stitches waved in the plane, each spring at rest
    expect(b.wave).toBeGreaterThan(0.1);
    expect(b.verdict).toBe('firm pinning');
    expect(b.reason).toBe('full');
    expect(b.needed).toBeCloseTo(b.wave, 12);
    expect(b.message).toMatch(/waves in the plane/);
  }, 120000);

  it('a square that gains what a flat square needs keeps its verdict', () => {
    const b = blockFlat(net(readFileSync(`${CORPUS}vintage-kerzman-ridged-square-4.cro`, 'utf8')));
    expect(b.verdict).toBe('blocks flat');
    expect(b.naturalWave).toBeLessThan(0.05);
  }, 120000);
});
