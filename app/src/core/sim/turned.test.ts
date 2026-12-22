// physics.md §3 "Anchor → particle": a round worked in the opposite direction to a chain loop's own round
// meets the loop at its last chain, so its stitches hang on the chains from the last back to the first
// (docs/audit/2026-12-22-physics/P1_engine.md E3: they used to cross over each other).
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Pattern } from '../graph';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { buildNetwork, countsAsStitch, WALE } from './network';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const text = (t: string): Pattern => {
  const r = compilePattern(t);
  if (!r.pattern) throw new Error(JSON.stringify(r.diagnostics.slice(0, 2)));
  return r.pattern;
};
const file = (p: string) => text(readFileSync(root + p, 'utf8'));

/** For round r: the chains its stitches hang on in each loop of an earlier round, in working order. */
function hung(pat: Pattern, r: number): number[][] {
  const g = pat.graph, net = buildNetwork(pat, paramsFor(pat));
  return g.spaces.filter((s) => s.kind === 'chsp' && s.round < r).map((s) => g.nodes
    .filter((n) => n.round === r && countsAsStitch(n) && n.into.some((a) => 'space' in a && a.space === s.id))
    .map((n) => net.anchors[n.id].find((a) => s.chains.includes(a))!)).filter((v) => new Set(v).size > 1);
}
const up = (v: number[]) => v.every((a, k) => !k || a >= v[k - 1]) && v[v.length - 1] > v[0];
const down = (v: number[]) => up([...v].reverse());

describe('stitches in a chain loop follow the way their round is worked', () => {
  const RING = 'Rnd 1: ch 6, join to form ring, ch 1, 12 sc in ring, join. (12)\nRnd 2: ch 1, sc in same st, ch 5, sk 2 sts, *sc in next st, ch 5, sk 2 sts* x3, join. (4 sc, 4 ch-5 sps)\n';

  it('a round worked the same way: first chain to last', () => {
    const v = hung(text(RING + 'Rnd 3: sl st in next ch-5 sp, ch 1, 5 sc in same sp, *5 sc in next ch-5 sp* x3, join. (20)\n'), 2);
    expect(v.length).toBe(4);
    expect(v.every(up)).toBe(true);
  });

  it('a turned row, and a turned half motif in a project: last chain to first', () => {
    const rows = file('spec/fixtures/extra/n10/foundation_loops.cro');
    const v = rows.graph.rounds.flatMap((R, r) => (R.turned ? hung(rows, r) : []));
    expect(v.length).toBeGreaterThan(1);
    expect(v.every(down)).toBe(true);
    const halves = file('spec/fixtures/extra/projects/project_hex_halves.cro');
    let n = 0;
    halves.graph.rounds.forEach((R, r) => {
      if (!R.turned || halves.graph.rounds[r - 1]?.piece !== R.piece) return;
      for (const q of hung(halves, r)) { n++; expect(down(q), `round ${r}`).toBe(true); }
    });
    expect(n).toBeGreaterThan(3);
  });

  it('crab stitch runs back for its own round only', () => {
    const pat = file('data/presets/doily/trtr-wheel.cro');
    const r = pat.graph.rounds.findIndex((R) => R.reversed);
    const v = hung(pat, r);
    expect(v.length).toBeGreaterThan(5);
    expect(v.every(down)).toBe(true);
  });

  it('foundation_loops: no stitch is given a post many times its height', () => {
    const pat = file('spec/fixtures/extra/n10/foundation_loops.cro'), net = buildNetwork(pat, paramsFor(pat));
    let worst = 0;
    for (let s = 0; s < net.m; s++) if (net.kind[s] === WALE) worst = Math.max(worst, net.L[s] / net.height[Math.max(net.I[s], net.J[s])]);
    expect(worst).toBeLessThan(6);   // 32.9 before
  });
});
