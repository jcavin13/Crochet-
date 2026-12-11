/**
 * Read-only helpers over a stitch graph, for the chart, counter, flatness and sim features.
 * All functions are pure and work on any schema-valid graph (not only compiler output).
 */
import { nameOf } from '../notation/vocab';
import { describeJoin } from '../project/describe';
import { anchorId, borderListsCached, nodeCounts, targetsOfGraphRound, type Entry } from './targets';
import type { AnchorPart, Graph, Node, Space, Terms } from './types';

export type { Entry } from './targets';

/** Does the node count as a stitch (and is a target for the next round)? (notation.md 3.3) */
export function stitchCounting(node: Node): boolean {
  return nodeCounts(node);
}

/** Nodes of round r, in working order. */
export function roundNodes(graph: Graph, r: number): Node[] {
  const R = graph.rounds[r];
  if (!R || R.first < 0) return [];
  return graph.nodes.slice(R.first, R.last + 1);
}

/** Target list round r exposes to the next round, in round r's working order. */
export function targetsOfRound(graph: Graph, r: number): Entry[] {
  return targetsOfGraphRound(graph, r);
}

/** Nodes that have at least one leg in space `spaceId`. */
export function spaceNodesInto(graph: Graph, spaceId: number): Node[] {
  return graph.nodes.filter((n) => n.into.some((a) => 'space' in a && a.space === spaceId));
}

/**
 * `part` is set for a row end ('side') or the unused loops of a chain ('base'), notation.md 3.9;
 * `between` for the gap between `node` and the stitch after it (notation.md 3.13).
 */
export type ResolvedAnchor = { kind: 'node'; node: Node; part?: AnchorPart; between?: Node } | { kind: 'space'; space: Space };

/** The anchors of node `id`, resolved to the node / space objects (one entry per leg). */
export function anchorsOf(graph: Graph, id: number): ResolvedAnchor[] {
  const n = graph.nodes[id];
  if (!n) return [];
  const out: ResolvedAnchor[] = [];
  for (const a of n.into) {
    if ('node' in a) {
      const t = graph.nodes[a.node];
      const b = a.between !== undefined ? graph.nodes[a.between] : undefined;
      if (t) out.push(a.part ? { kind: 'node', node: t, part: a.part } : b ? { kind: 'node', node: t, between: b } : { kind: 'node', node: t });
    } else {
      const s = graph.spaces[a.space];
      if (s) out.push({ kind: 'space', space: s });
    }
  }
  return out;
}

export interface Children {
  /** nodes[i] = ids of nodes with a leg in node i (each id once) */
  nodes: number[][];
  /** spaces[s] = ids of nodes with a leg in space s (each id once) */
  spaces: number[][];
}

/** Reverse index of anchors. */
export function childrenOf(graph: Graph): Children {
  const nodes: number[][] = graph.nodes.map(() => []);
  const spaces: number[][] = graph.spaces.map(() => []);
  for (const n of graph.nodes) {
    const seenN = new Set<number>();
    const seenS = new Set<number>();
    for (const a of n.into) {
      if ('node' in a) {
        if (!seenN.has(a.node) && nodes[a.node]) { nodes[a.node].push(n.id); seenN.add(a.node); }
      } else if (!seenS.has(a.space) && spaces[a.space]) { spaces[a.space].push(n.id); seenS.add(a.space); }
    }
  }
  return { nodes, spaces };
}

export interface QueryOptions {
  terms?: Terms;
}

/**
 * Short stitch key for summaries: "sc", "dc", "sc2tog", "cl", "fpdc", "sl st", "ch", "picot"…
 * A counting turning chain reports the stitch it counts as. Returns undefined for the chains of a
 * turning chain (they are not part of the round's course).
 */
export function stitchKey(n: Node, opts: QueryOptions = {}): string | undefined {
  const t = opts.terms ?? 'US';
  if (n.type === 'ch') {
    if (n.countsAs) return nameOf(n.countsAs, t);
    if (n.role === 'tch') return undefined;
    // a knot stitch (notation.md 3.15)
    if (n.tag === 'knot') return 'knot st';
    // a Clones knot (notation.md 3.17)
    if (n.tag === 'clones') return 'clones knot';
    return 'ch';
  }
  if (n.tag === 'roll') return 'roll st';
  if (n.type === 'picot' || n.type === 'puff') return n.type;
  if (n.type === 'popcorn') return 'pc';
  if (n.tag === 'cluster') return 'cl';
  const base = nameOf(n.type, t);
  const post = n.loop === 'fp' || n.loop === 'bp' ? n.loop : '';
  if (n.into.length >= 2) return `${post}${base}${n.into.length}tog`;
  return `${post}${base}`;
}

export interface RoundSummary {
  index: number;
  label: string;
  kind: string;
  stitchCount: number;
  declaredCount?: number;
  joined: boolean;
  turned: boolean;
  /** a round of reverse sc, worked backwards without turning (notation.md 3.14); absent = false */
  reversed?: boolean;
  nodes: number;
  /** count by stitchKey (turning chains omitted; a counting tch is listed as its stitch) */
  byType: Record<string, number>;
  /** chain spaces made in this round: chain length → number of spaces */
  spaces: Record<number, number>;
  rings: number;
}

export function roundSummary(graph: Graph, r: number, opts: QueryOptions = {}): RoundSummary {
  const R = graph.rounds[r];
  const byType: Record<string, number> = {};
  for (const n of roundNodes(graph, r)) {
    const k = stitchKey(n, opts);
    if (k) byType[k] = (byType[k] ?? 0) + 1;
  }
  const spaces: Record<number, number> = {};
  let rings = 0;
  for (const s of graph.spaces) {
    if (s.round !== r) continue;
    if (s.kind === 'ring') rings++;
    else spaces[s.chains.length] = (spaces[s.chains.length] ?? 0) + 1;
  }
  const out: RoundSummary = {
    index: r, label: R?.label ?? `#${r}`, kind: R?.kind ?? 'round', stitchCount: R?.stitchCount ?? 0,
    joined: !!R?.joined, turned: !!R?.turned, nodes: roundNodes(graph, r).length, byType, spaces, rings,
  };
  if (R?.declaredCount !== undefined) out.declaredCount = R.declaredCount;
  if (R?.reversed) out.reversed = true;
  return out;
}

/** Is node n worked into a corner of a border round? Position within that corner group. */
export function cornerOf(graph: Graph, n: Node): { pos: number; of: number } | undefined {
  if (!n.into.length || n.type === 'slst') return undefined;
  const list = borderListsCached(graph).get(n.round);
  if (!list) return undefined;
  const key = anchorId(n.into[0]);
  if (!list.some((e) => e.corner && anchorId(entryAnchorOf(e)) === key)) return undefined;
  const R = graph.rounds[n.round];
  const group: number[] = [];
  for (let id = R.first; id >= 0 && id <= R.last; id++) {
    const m = graph.nodes[id];
    if (m.type !== 'slst' && m.into.length && anchorId(m.into[0]) === key && (nodeCounts(m) || m.type === 'picot')) group.push(id);
  }
  return { pos: group.indexOf(n.id) + 1, of: group.length };
}

function entryAnchorOf(e: Entry) {
  switch (e.kind) {
    case 'stitch': return { node: e.node };
    case 'space': return { space: e.space };
    case 'rowEnd': return { node: e.node, part: 'side' as const };
    case 'base': return { node: e.node, part: 'base' as const };
    case 'join': return { node: e.node };
    case 'picot': return { node: e.node };
  }
}

function describeSpace(s: Space): string {
  if (s.kind === 'ring') return s.padding ? 'padding ring' : 'ring';
  return `ch-${s.chains.length} sp`;
}

function describeTargetNode(graph: Graph, self: Node, t: Node, terms: Terms): string {
  if (t.type === 'ch') {
    if (t.countsAs) return t.round === self.round ? 'top of beg ch' : 'top of tch';
    return t.tag === 'knot' ? 'knot st' : t.tag === 'clones' ? 'clones knot' : 'ch';
  }

  if (t.round === self.round) {
    const R = graph.rounds[self.round];
    if (R) {
      for (let id = R.first; id >= 0 && id <= R.last; id++) {
        if (nodeCounts(graph.nodes[id])) {
          if (id === t.id) return 'first st';
          break;
        }
      }
    }
  }
  return stitchKey(t, { terms }) ?? nameOf(t.type, terms);
}

/**
 * Short human text for one node, e.g. "dc in ch-2 sp", "sc in sc (inc 1/2)", "sc2tog over 2 sts",
 * "ch (2 of 5, ch-5 sp)", "ch 3 (counts as dc)", "sl st in first st (join)".
 */
export function describeNode(graph: Graph, id: number, opts: QueryOptions = {}): string {
  const terms = opts.terms ?? 'US';
  const n = graph.nodes[id];
  if (!n) return '';
  const groupSuffix = () => {
    if (!n.group) return '';
    const members = graph.nodes.filter((m) => m.group && m.group.id === n.group!.id && m.group.kind === n.group!.kind);
    const pos = members.findIndex((m) => m.id === n.id) + 1;
    const kind = n.group.kind === 'v' ? 'V-st' : n.group.kind;
    return ` (${kind} ${pos}/${members.length})`;
  };
  if (n.type === 'ch') {
    if (n.role === 'tch') {
      // find the run of tch chains this node belongs to
      let a = id;
      while (a > 0 && graph.nodes[a - 1].type === 'ch' && graph.nodes[a - 1].role === 'tch' && !graph.nodes[a - 1].countsAs && graph.nodes[a - 1].round === n.round) a--;
      let b = id;
      while (!graph.nodes[b].countsAs && b + 1 < graph.nodes.length && graph.nodes[b + 1].type === 'ch' && graph.nodes[b + 1].role === 'tch' && graph.nodes[b + 1].round === n.round) b++;
      const len = b - a + 1;
      // a counting turning chain that is also a chain space (`ch 3 (counts as dc, sp)`, notation.md 3.14)
      const tsp = graph.spaces.find((s) => s.kind === 'chsp' && s.chains.includes(id));
      const spNote = tsp ? `, ch-${tsp.chains.length} sp` : '';
      if (n.countsAs) return `ch ${len} (counts as ${nameOf(n.countsAs, terms)}${spNote})`;
      return `ch (turning ch, ${id - a + 1} of ${len}${spNote})`;
    }
    const sp = graph.spaces.find((s) => s.chains.includes(id));
    if (sp) {
      const k = sp.chains.indexOf(id) + 1;
      return sp.kind === 'ring'
        ? `ch (${k} of ${sp.chains.length}, ring)`
        : `ch (${k} of ${sp.chains.length}, ch-${sp.chains.length} sp)${groupSuffix()}`;
    }
    if (n.tag === 'knot') return `knot st${n.length !== undefined ? ` (${n.length} mm)` : ''}`;
    if (n.tag === 'clones') return `clones knot${n.wraps !== undefined ? ` (${n.wraps} wraps)` : ''}`;
    return `ch${groupSuffix()}`;
  }
  if (n.type === 'picot') return `picot (ch ${n.chains ?? 3})`;
  // a join (spec/project.md): "sl st in corner space of Motif 4", "sc (sc seam): Motif 1 side 2 + Motif 2 side 4 (3 of 15)"
  if (graph.pieces) {
    const j = describeJoin(graph, id, terms);
    if (j) return j;
  }
  const name = stitchKey(n, { terms }) ?? nameOf(n.type, terms);
  const loop = n.loop === 'flo' || n.loop === 'blo' ? ` ${n.loop}` : '';
  const anchors = anchorsOf(graph, id);
  const describe = (a: ResolvedAnchor) => {
    if (a.kind === 'node' && a.part === 'side') return `row end of ${graph.rounds[a.node.round]?.label ?? 'a row'}`;
    if (a.kind === 'node' && a.part === 'base') return 'unused loop of foundation ch';
    const text = a.kind === 'space' ? describeSpace(a.space)
      : a.between ? `${describeTargetNode(graph, n, a.node, terms)} and ${describeTargetNode(graph, n, a.between, terms)}`
      : describeTargetNode(graph, n, a.node, terms);
    // an earlier round (notation.md 3.13): "sc blo in sc of Rnd 1"
    const r = a.kind === 'space' ? a.space.round : a.node.round;
    const own = graph.rounds[n.round], there = graph.rounds[r];
    return r < n.round - 1 && there && (own?.piece ?? 0) === (there.piece ?? 0) ? `${text} of ${there.label}` : text;
  };
  // a corner of a border round: "sc in corner (2 of 3)"
  const corner = cornerOf(graph, n);
  if (corner) {
    const loop0 = n.loop === 'flo' || n.loop === 'blo' ? ` ${n.loop}` : '';
    return `${stitchKey(n, { terms }) ?? nameOf(n.type, terms)}${loop0} in corner${corner.of > 1 ? ` (${corner.pos} of ${corner.of})` : ''}`;
  }
  let where = '';
  if (anchors.length >= 2) {
    const all = anchors.map(describe);
    const same = anchors.every((a) => (a.kind === 'space' ? `s${a.space.id}` : `n${a.node.id}`) === (anchors[0].kind === 'space' ? `s${anchors[0].space.id}` : `n${anchors[0].node.id}`));
    where = same ? ` in ${all[0]}` : ` over ${anchors.length} sts`;
  } else if (anchors.length === 1) {
    const a = anchors[0];
    where = ` ${a.kind === 'node' && a.between ? 'between' : n.loop === 'fp' || n.loop === 'bp' ? 'around' : a.kind === 'space' && (n.into[0] as { around?: true } | undefined)?.around ? 'working over' : 'in'} ${describe(a)}`;
  }
  // notation.md 3.17: worked over a padding cord or a ring as well
  if (n.over) where += ` (over ${n.over})`;
  // notation.md 3.15: "roll st (3 wraps) in knot st", "sl st (drop loop) in ch"
  const extra = n.tag === 'roll' && n.wraps !== undefined ? ` (${n.wraps} wraps)` : n.tag === 'drop' ? ' (drop loop)' : '';
  let s = `${name}${extra}${loop}${where}${groupSuffix()}`;
  const a0 = anchors[0];
  if (n.type === 'slst' && anchors.length === 1 && a0.kind === 'node' && a0.node.round === n.round) {
    const t = a0.node;
    if (nodeCounts(t)) s += ' (join)';
    else if (t.type === 'ch') {
      const ring = graph.spaces.find((sp) => sp.kind === 'ring' && sp.chains[0] === t.id);
      if (ring) s = `${nameOf('slst', terms)} in first ch (join to form ring)`;
      // the slip stitch that catches a Clones knot down at its base (notation.md 3.17)
      else if (graph.nodes[id - 1]?.tag === 'clones') s = `${nameOf('slst', terms)} in ch (closing the Clones knot)`;
    }
  }
  return s;
}

/* ------------------------------------------------------------------ colours (notation.md 3.10) */

/** A stretch of nodes worked in one colour (working order; `color` undefined = default yarn). */
export interface ColorRun { color?: string; first: number; last: number }

const runCache = new WeakMap<Graph, ColorRun[]>();

/**
 * The colour runs of a graph: maximal stretches of nodes in one working colour, in working order.
 * A graph without colour changes is one run with `color` undefined (the default yarn).
 */
export function colorRuns(graph: Graph): ColorRun[] {
  const hit = runCache.get(graph);
  if (hit) return hit;
  const out: ColorRun[] = [];
  const nodes = graph.nodes;
  // projects: every piece starts a new yarn, in the default yarn unless it says otherwise
  const starts = new Set((graph.pieces ?? []).map((p) => p.firstNode));
  for (let i = 0; i < nodes.length; i++) {
    const c = nodes[i].color;
    const last = out[out.length - 1];
    if (!last || (c !== undefined && c !== last.color) || (starts.has(i) && i > 0 && (c ?? undefined) !== last.color)) out.push({ ...(c !== undefined ? { color: c } : {}), first: i, last: i });
    else last.last = i;
  }
  runCache.set(graph, out);
  return out;
}

/** Working colour of node `id` (a palette key), or undefined for the default yarn. */
export function colorOf(graph: Graph, id: number): string | undefined {
  const runs = colorRuns(graph);
  let lo = 0, hi = runs.length - 1;
  while (lo <= hi) {
    const m = (lo + hi) >> 1;
    if (runs[m].last < id) lo = m + 1;
    else if (runs[m].first > id) hi = m - 1;
    else return runs[m].color;
  }
  return undefined;
}

/** Does the graph record any colour change? */
export function hasColors(graph: Graph): boolean {
  return graph.nodes.some((n) => n.color !== undefined);
}

/** Colour of every round: the colour its first node is worked in (undefined: default yarn). */
export function roundColors(graph: Graph): (string | undefined)[] {
  return graph.rounds.map((r) => (r.first >= 0 ? colorOf(graph, r.first) : undefined));
}
