// Blocked view, round 11 (2026-12-12): edging frames and crosswise corners (docs/feedback/2026-12-12-blocked-round11.jpg).
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig, paramSetById, paramsFile } from '../params';
import { buildNetwork, type Network } from './network';
import { blockFlat } from './blockflat';
import { findWedges } from './outline';
import { EDGING_PRESETS, generateEdging } from '../edging';
import type { EdgingSpec } from '../edging';

const P = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
const net = (text: string, version?: 1) => { const p = compilePattern(text).pattern!; return buildNetwork(p, paramsFor(p), simConfig, version ? { version } : {}); };
const spec = (id: string): EdgingSpec => JSON.parse(JSON.stringify(EDGING_PRESETS.find((p) => p.id === id)!.spec));
/** the designer's blocked view: a small frame (3 × 2 repeats a side) */
const swatch = (id: string) => {
  const s = spec(id);
  const mm = generateEdging(s, P).stats.repeatMm!;
  return generateEdging({ ...s, length: { mode: 'frame', widthCm: (3 * mm) / 10, heightCm: (2 * mm) / 10 } }, P, { yarnPerRepeat: false }).text;
};
/** over the corner chains of a mitred strip (`(a sts, ch 1, a sts)` in the ch-1 space of the group
 * stacked in the corner below: a V stitch's chain is not one), the largest distance from the chain to the stitch either side of it in the layout, in that stitch's
 * width + height */
const cornerGap = (n: Network): number => {
  const g = n.graph, o = n.outline!;
  const at = (i: number) => { const a = g.nodes[i]?.into[0]; return !a ? '' : 'space' in a ? `s${a.space}` : `n${a.node}`; };
  let worst = 0;
  for (const sp of g.spaces) {
    if (sp.kind !== 'chsp' || sp.chains.length !== 1 || sp.round < 2) continue;
    const c = sp.chains[0], p = c - 1, q = c + 1;
    if (!g.nodes[q] || g.nodes[p].type === 'ch' || g.nodes[q].type === 'ch' || !at(p).startsWith('s') || at(p) !== at(q) || g.nodes[p].round !== sp.round) continue;
    for (const s of [p, q]) worst = Math.max(worst, Math.hypot(o.qx[s] - o.qx[c], o.qy[s] - o.qy[c]) / (n.width[s] + n.height[s]));
  }
  return worst;
};

describe('edging frames and crosswise corners (round 11)', () => {
  it('a mitred frame runs mitre to mitre: its rows end at the mitres', () => {
    for (const id of ['frame-scallop', 'frame-fan-arches', 'frame-filet', 'frame-crab']) {
      const t = swatch(id);
      // its corner stitches lie either side of the corner chain on the mitre; round 9/10 (kept for
      // version 1, decision 55) laid each side at its straight spacing from the corner before, so each
      // row ended 2d off the next mitre, its corner stitches torn from the chain or piled past it
      expect(cornerGap(net(t)), id).toBeLessThan(1.5);
      expect(cornerGap(net(t, 1)), id).toBeGreaterThan(1.5);
      const b = blockFlat(net(t));
      expect(b.verdict, id).toBe('blocks flat');
      expect(b.s, id).toBeGreaterThan(0.88);
    }
  }, 120000);

  it('a crosswise frame turns at its short-row wedges and blocks flat (it read 110 %, folded on itself)', () => {
    const n = net(generateEdging(spec('crosswise-frame'), P).text);
    const g = n.graph;
    const rowIds = (r: number) => { const out: number[] = []; for (let i = g.rounds[r].first; i <= g.rounds[r].last; i++) out.push(i); return out; };
    const w = findWedges(g, 1, g.rounds.length - 1, rowIds);
    // four corners (the generator turns the fourth too; the ends are sewn there), one pair of short rows each
    expect(w.length).toBe(4);
    for (const x of w) expect(x.p - x.a).toBe(2);
    const b = blockFlat(n);
    expect(b.verdict).toBe('blocks flat');
    expect(b.needed).toBeLessThan(0.06);
  }, 120000);

  it('a crosswise two-row fan (generator 2): the row round the fan stands round it, and the edging blocks flat', () => {
    const s = spec('crosswise-fan');
    s.crosswise!.shape = 'fan2';
    s.gen = 2;
    // (round 12) the fan, `7 dc in next ch-5 sp of Row 2`, is worked into a loop two rows down that Row 3
    // skipped: it still radiates from that loop
    const n = net(generateEdging(s, P).text);
    const g = n.graph, o = n.outline!;
    // Row 5: (dc, ch 1) in each fan dc — each dc stands out from its fan stitch, away from the loop
    let out = 0;
    const r4 = g.rounds.findIndex((R) => R.label === 'Row 5');
    for (let i = g.rounds[r4].first; i <= g.rounds[r4].last; i++) {
      const nd = g.nodes[i], a = nd.into[0];
      if (nd.type !== 'dc' || !a || !('node' in a) || g.nodes[a.node].round !== r4 - 1 || g.nodes[a.node].into.every((x) => 'node' in x)) continue;
      expect(Math.hypot(o.qx[i] - o.qx[a.node], o.qy[i] - o.qy[a.node])).toBeCloseTo(n.height[i], 6);
      out++;
    }
    expect(out).toBe(7);
    const b = blockFlat(n);
    expect(b.verdict).toBe('blocks flat');
    expect(b.needed).toBeLessThan(0.1);
  }, 120000);

  it('the generator-1 two-row fan (frozen) does not block flat: its 8-sl-st travel row cannot span the fan', () => {
    const s = spec('crosswise-fan');
    s.crosswise!.shape = 'fan2';
    const b = blockFlat(net(generateEdging(s, P).text));
    expect(b.verdict).not.toBe('blocks flat');
    expect(b.needed).toBeGreaterThan(0.1);
  }, 120000);
});
