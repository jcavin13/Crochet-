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
import { midRingCovers } from '../flatness/midring';
import { countsAsStitch, type Network } from './network';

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

/** A ring made mid-row that lies under the next row (`ringsUnder`): its nodes, and the round that passes over it. */
export interface RingUnder { space: number; nodes: number[]; over: number }

/**
 * N52 (2026-12-23): rings that lie in a layer behind the row worked across them. `12 sc in ring` made mid-row hangs by its
 * foot alone; when nothing is ever worked into it, and the next round goes from a stitch on one side of it to a
 * stitch on the other with no chain between (`sk` over it, not an arch round it), standing lower there than the ring
 * reaches (its covered disc's diameter, as in the ring contact N9), the two cannot lie side by side: one lies on the
 * other. Which one is the maker's choice; the row is taken as the front. From the graph and the stitch table alone.
 */
export function ringsUnder(net: Network): RingUnder[] {
  const g = net.graph, out: RingUnder[] = [];
  if (g.pieces?.length || !g.spaces.some((s) => s.kind === 'ring' && s.mid)) return out;
  const covers = midRingCovers(g);
  const used = new Set<number>();          // nodes and (as -1 - id) spaces a later round is worked into
  for (const nd of g.nodes) for (const a of nd.into) {
    if ('node' in a) { if (g.nodes[a.node].round < nd.round) used.add(a.node); } else if (g.spaces[a.space].round < nd.round) used.add(-1 - a.space);
  }
  // per round, the steps of the next one: [from, to] places in this round of two stitches worked one after the other
  // with no chain between, and their mean height
  const steps = new Map<number, [number, number, number][]>();
  const stepsOver = (r: number) => {
    let s = steps.get(r);
    if (s) return s;
    steps.set(r, s = []);
    const R = g.rounds[r + 1];
    let was = -1, at = -1;
    for (let i = R?.first ?? -1; i >= 0 && i <= R.last; i++) {
      const nd = g.nodes[i], a = nd.into[0];
      const p = !a ? -1 : 'node' in a ? a.node : g.spaces[a.space].chains[0] ?? -1;
      if (!countsAsStitch(nd) || p < 0 || g.nodes[p].round !== r) { was = -1; continue; }
      if (was >= 0) s.push([at, p, 0.5 * (net.height[was] + net.height[i])]);
      was = i; at = p;
    }
    return s;
  };
  for (const sp of g.spaces) {
    if (sp.kind !== 'ring' || !sp.mid || !sp.chains.length || used.has(-1 - sp.id)) continue;
    const cov = covers.get(sp.id) ?? [], nodes = [...sp.chains, ...cov];
    if (nodes.some((i) => used.has(i))) continue;
    const ws = cov.filter((i) => countsAsStitch(g.nodes[i])).map((i) => net.width[i]);
    if (!ws.length) continue;
    const reach = ((sp.chains.length + 2) / Math.PI) * (ws.reduce((x, y) => x + y, 0) / ws.length);
    const lo = nodes[0], hi = nodes[nodes.length - 1];
    if (stepsOver(sp.round).some(([p, q, h]) => Math.min(p, q) < lo && Math.max(p, q) > hi && h < reach)) out.push({ space: sp.id, nodes, over: sp.round + 1 });
  }
  return out;
}
