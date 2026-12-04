/**
 * Tiers of a layered circular piece (spec/physics.md §7.1 E2L; crolab.embedding.round_layers).
 *
 * A round worked *behind* (notation.md 3.13: Irish-rose petals, "1 dc into the dc of the 1st round")
 * starts a new tier: round r (r ≥ 2) is behind when it has counting stitches worked into something,
 * and every such stitch is worked only into earlier rounds than the one just finished (a node anchor
 * of round < r − 1 that is not a `part` of it, or a chain space — not a ring — of round < r − 1).
 * The same classification as the chart's `behind` rounds (core/chart/layout.ts), from the graph alone.
 * A spike among ordinary stitches does not start a tier. Stitches worked back along a chain of the
 * round itself (a spine's return stitches, N5: the second tier of leaves of Kerzman's Rosette No. VI)
 * are left out of the test: a round of leaves standing on round r − 3 is behind.
 *
 * layer[r] = the number of behind rounds ≤ r (0: the front tier, the rounds before the first behind one).
 */
import type { Graph } from '../graph';
import { countsAsStitch } from './network';

export interface RoundLayers {
  /** per round: worked behind (starts a tier) */
  behind: boolean[];
  /** per round: its tier */
  layer: number[];
  /** number of tiers (1: not layered) */
  count: number;
}

export function roundLayers(g: Graph): RoundLayers {
  const behind: boolean[] = [], layer: number[] = [];
  let L = 0;
  g.rounds.forEach((rd, r) => {
    let any = false, all = true;
    if (r >= 2) {
      for (let i = rd.first; i >= 0 && i <= rd.last; i++) {
        const nd = g.nodes[i];
        if (!countsAsStitch(nd) || !nd.into.length) continue;
        // a return stitch on a chain of this round (a spine, N5) is not worked into anything earlier
        if (nd.into.every((a) => 'node' in a && g.nodes[a.node]?.round === r && g.nodes[a.node].type === 'ch')) continue;
        any = true;
        const deep = nd.into.every((a) => {
          if ('node' in a) { const t = g.nodes[a.node]; return !!t && !a.part && t.round >= 0 && t.round < r - 1; }
          const sp = g.spaces[a.space];
          return !!sp && sp.kind !== 'ring' && sp.round < r - 1;
        });
        if (!deep) { all = false; break; }
      }
    }
    const b = r >= 2 && any && all;
    if (b) L++;
    behind.push(b);
    layer.push(L);
  });
  return { behind, layer, count: L + 1 };
}
