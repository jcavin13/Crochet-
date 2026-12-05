/**
 * A foundation chain written at the start of Row 1 ("Row 1: ch 42, dc in 5th ch from hook, dc in
 * each ch across"), as vintage books write it: the chain is laid out as its own foundation line
 * under the row (the stitches stand on the chains they are worked into), as if the pattern had a
 * separate "Foundation: ch 42." line, and the two are merged back into Row 1 afterwards.
 */
import type { Graph } from '../graph';
import type { Bounds, ChartLayout } from './types';

/** Shortest run of chains taken as a foundation (not the 3 base chains of a C2C tile). */
const MIN_FOUNDATION = 4;

/** Row 1 split into a foundation chain and the row worked into it (rounds after it shifted by one), or null. */
export function splitInlineFoundation(g: Graph): { graph: Graph; split: number } | null {
  if (g.pieces?.length) return null;
  const R0 = g.rounds[0];
  if (!R0 || R0.kind !== 'row' || R0.first < 0) return null;
  let id = R0.first;
  while (id <= R0.last && g.nodes[id].type === 'ch' && !g.nodes[id].role) id++;
  // (the chains skipped at the start, "dc in 5th ch from hook (skipped ch count as dc)", lie on
  // the foundation too, up to the one that counts as the row's first stitch)
  const plain = id;
  // the last chain the row works into: plain chains skipped beyond it ("skipped ch form a ch-4
  // sp", a loop at the hook end, notation.md 3.5) stay in the row, a loop of it
  let lastInto = -1;
  for (let q = plain; q <= R0.last; q++) for (const a of g.nodes[q].into) if ('node' in a && a.node >= R0.first && a.node < plain) lastInto = Math.max(lastInto, a.node);
  if (lastInto >= 0 && lastInto + 1 < plain) id = lastInto + 1;
  else {
    while (id <= R0.last && g.nodes[id].type === 'ch' && g.nodes[id].role === 'tch' && !g.nodes[id].countsAs) id++;
    // (a counting chain that names the chain it stands on — "dc in 9th ch from hook (skipped ch count
    // as dc, ch 2)": plain base chains, then the turning chain standing on the last of them —
    // stays whole in the row: a column on that chain)
    const top = id <= R0.last ? g.nodes[id] : undefined;
    if (top?.countsAs && top.into.some((a) => 'node' in a && a.node >= R0.first && a.node < plain)) id = plain;
    if (id > R0.last || g.nodes[id].type !== 'ch' || !g.nodes[id].countsAs) id = plain;
  }
  const split = id;
  if (Math.min(plain, split) - R0.first < MIN_FOUNDATION || split > R0.last) return null;
  // the rest of the row is worked into those chains
  let into = false;
  for (let q = split; q <= R0.last && !into; q++) for (const a of g.nodes[q].into) if ('node' in a && a.node >= R0.first && a.node < split) { into = true; break; }
  if (!into) return null;
  // (the skipped chains moved onto the foundation are plain chains of it there, not a turning chain)
  const nodes = g.nodes.map((n) => {
    if (n.id >= split) return { ...n, round: n.round + 1 };
    if (n.role) { const { role: _r, ...rest } = n; return rest; }
    return n;
  });
  const roundOf = (c: number) => nodes[c]?.round ?? 0;
  // (a space whose chains run from the foundation into the row, "skipped ch count as dc, sp", is the row's)
  const spaces = g.spaces.map((s) => ({ ...s, round: s.chains.length ? Math.max(...s.chains.map(roundOf)) : s.round + 1 }));
  const rounds = [
    { ...R0, index: 0, label: 'Foundation', kind: 'foundation' as const, first: R0.first, last: split - 1, stitchCount: 0, declaredCount: undefined, turned: false },
    { ...R0, index: 1, first: split },
    ...g.rounds.slice(1).map((r) => ({ ...r, index: r.index + 1 })),
  ];
  const shape = g.shape && 'from' in g.shape && typeof g.shape.from === 'number' ? { ...g.shape, from: g.shape.from + 1 } : g.shape;
  return { graph: { ...g, nodes, spaces, rounds, ...(shape ? { shape } : {}) }, split };
}

/** The layout of the split graph with its foundation merged back into Row 1 (round indices as in `g`). */
export function mergeInlineFoundation(L: ChartLayout, g: Graph): ChartLayout {
  const [F, R1, ...rest] = L.rounds;
  const b: Bounds = { minX: Math.min(F.bounds.minX, R1.bounds.minX), minY: Math.min(F.bounds.minY, R1.bounds.minY), maxX: Math.max(F.bounds.maxX, R1.bounds.maxX), maxY: Math.max(F.bounds.maxY, R1.bounds.maxY) };
  const row1 = { ...R1, index: 0, first: F.first, r0: F.r0, bounds: b, foundation: F.last };
  for (const n of L.nodes) n.round = g.nodes[n.id].round;
  for (const s of L.spaces) s.round = g.spaces[s.id]?.round ?? Math.max(0, s.round - 1);
  const shape = L.shape && 'from' in L.shape ? { ...L.shape, from: Math.max(0, L.shape.from - 1) } : L.shape;
  return { ...L, rounds: [row1, ...rest.map((r) => ({ ...r, index: r.index - 1 }))], ...(shape ? { shape } : {}) };
}
