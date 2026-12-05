/**
 * What kind of round a round is, for the flatness rule's calibration and its messages
 * (spec/flatness.md v0.4, "Round types"). Structural only: read from the graph, no params.
 */
import type { Graph, Node } from '../graph';
import { stitchCounting } from '../graph/queries';

export type RoundType =
  | 'ring'            // every stitch worked into a ring (round 1 into a chain or magic ring)
  | 'covered loops'   // stitches packed into the chain loops of the round below, (almost) no chains of its own
  | 'shells in loops' // groups worked into loops, with chain spaces of its own between or inside them
  | 'chain mesh'      // mostly chain: loops anchored by single stitches
  | 'fans'            // groups of 3+ stitches into one stitch of the round below
  | 'sc increase'     // solid short stitches (sc / hdc) on stitches, more stitches than the round below
  | 'tall increase'   // solid tall stitches (dc and up) on stitches, more stitches than the round below
  | 'plain'           // solid, no increase (or a decrease)
  | 'other';

// reverse sc counts as sc (notation.md 3.14)
const SHORT = new Set(['sc', 'rsc', 'hdc', 'slst']);

export interface RoundFeatures {
  type: RoundType;
  /** stitch-counting nodes of the round */
  stitches: number;
  /** chains of the round's own chain spaces */
  chains: number;
  picots: number;
  /** share of stitches with a leg in a chain space (not a ring) */
  intoSpace: number;
  /** share of stitches with a leg in a round older than the one below */
  earlier: number;
}

export function roundFeatures(graph: Graph, r: number): RoundFeatures {
  const R = graph.rounds[r];
  const nodes: Node[] = !R || R.first < 0 ? [] : graph.nodes.slice(R.first, R.last + 1);
  const st = nodes.filter(stitchCounting);
  const chsp = new Set<number>();
  for (const s of graph.spaces) if (s.kind === 'chsp' && s.round === r) for (const c of s.chains) chsp.add(c);
  const chains = nodes.filter((n) => n.type === 'ch' && chsp.has(n.id)).length;
  const picots = nodes.filter((n) => n.type === 'picot').length;
  let inSp = 0, inRing = 0, earlier = 0;
  const perPlace = new Map<string, number>();
  for (const n of st) {
    const a = n.into[0];
    if (!a) continue;
    if ('space' in a) {
      const s = graph.spaces[a.space];
      if (s?.kind === 'ring') inRing++; else inSp++;
      if (s && s.kind !== 'ring' && s.round < r - 1) earlier++;
      perPlace.set(`s${a.space}`, (perPlace.get(`s${a.space}`) ?? 0) + 1);
    } else {
      const t = graph.nodes[a.node];
      if (t && t.round < r - 1) earlier++;
      perPlace.set(`n${a.node}`, (perPlace.get(`n${a.node}`) ?? 0) + 1);
    }
  }
  const N = Math.max(1, st.length);
  const prev = r > 0 ? graph.rounds[r - 1]?.stitchCount ?? 0 : 0;
  const short = st.filter((n) => SHORT.has(n.countsAs ?? n.type)).length >= 0.5 * st.length;
  const groups = [...perPlace.entries()];
  const big = groups.filter(([k, v]) => k.startsWith('n') && v >= 3).length;
  const spGroups = groups.filter(([k]) => k.startsWith('s'));
  const meanSp = spGroups.length ? spGroups.reduce((a, [, v]) => a + v, 0) / spGroups.length : 0;
  let type: RoundType;
  if (st.length && inRing === st.length) type = 'ring';
  else if (st.length && inSp / N >= 0.6 && chains <= 0.25 * st.length && meanSp >= 3) type = 'covered loops';
  else if (st.length && inSp / N >= 0.5 && chains > 0 && meanSp >= 2) type = 'shells in loops';
  else if (chains >= st.length) type = 'chain mesh';
  else if (big >= 1 && big * 3 >= 0.3 * st.length) type = 'fans';
  else if (st.length > prev && prev > 0) type = short ? 'sc increase' : 'tall increase';
  else if (st.length) type = 'plain';
  else type = 'other';
  return { type, stitches: st.length, chains, picots, intoSpace: inSp / N, earlier: earlier / N };
}

export const roundTypeOf = (graph: Graph, r: number): RoundType => roundFeatures(graph, r).type;
