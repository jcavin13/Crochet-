/**
 * Piece queries over a (possibly multi-piece) stitch graph (spec/project.md 1). Pure; every
 * function also works on a single-piece graph, which is one implicit piece (id 0, "Piece").
 */
import { nodeCounts } from '../graph/targets';
import type { Anchor, Graph, Node, Piece, Round, Space } from '../graph/types';

const IMPLICIT = new WeakMap<Graph, Piece[]>();

/** The pieces of a graph; a single-piece graph is one implicit piece covering everything. */
export function piecesOf(graph: Graph): Piece[] {
  if (graph.pieces && graph.pieces.length) return graph.pieces;
  let p = IMPLICIT.get(graph);
  if (!p) {
    const n = graph.nodes.length;
    p = [{ id: 0, name: 'Piece', role: 'piece', firstRound: 0, lastRound: graph.rounds.length - 1, firstNode: n ? 0 : -1, lastNode: n - 1 }];
    IMPLICIT.set(graph, p);
  }
  return p;
}

/** Is this a multi-piece graph (graph.pieces present)? */
export const isProject = (graph: Graph): boolean => !!graph.pieces && graph.pieces.length > 0;

/** Index of the piece round r belongs to (0 for a single-piece graph). */
export function pieceOfRound(graph: Graph, r: number): number {
  return graph.rounds[r]?.piece ?? 0;
}

/** Index of the piece node `id` belongs to. */
export function pieceOfNode(graph: Graph, id: number): number {
  const n = graph.nodes[id];
  return n ? pieceOfRound(graph, n.round) : 0;
}

/** Piece of the thing an anchor points at (a node, or a space's round). */
export function pieceOfAnchor(graph: Graph, a: Anchor): number {
  if ('node' in a) return pieceOfNode(graph, a.node);
  const s = graph.spaces[a.space];
  return s ? pieceOfRound(graph, s.round) : 0;
}

/**
 * Previous node along the yarn, or undefined at the start of a piece (every piece starts a new
 * yarn). Consumers must use this instead of `id − 1` (spec/project.md 1).
 */
export function yarnPrev(graph: Graph, id: number): number | undefined {
  if (id <= 0 || id >= graph.nodes.length) return undefined;
  if (!graph.pieces) return id - 1;
  return pieceOfNode(graph, id) === pieceOfNode(graph, id - 1) ? id - 1 : undefined;
}

/** Next node along the yarn, or undefined at the end of a piece. */
export function yarnNext(graph: Graph, id: number): number | undefined {
  if (id < 0 || id + 1 >= graph.nodes.length) return undefined;
  if (!graph.pieces) return id + 1;
  return pieceOfNode(graph, id) === pieceOfNode(graph, id + 1) ? id + 1 : undefined;
}

/** A node is a join when at least one of its anchors lies in another piece (spec/project.md 1). */
export function isJoin(graph: Graph, id: number): boolean {
  if (!graph.pieces) return false;
  const n = graph.nodes[id];
  if (!n) return false;
  const p = pieceOfNode(graph, id);
  return n.into.some((a) => pieceOfAnchor(graph, a) !== p);
}

/** Pieces the anchors of a join node lie in (other than its own piece, unless it is a seam). */
export function joinTargets(graph: Graph, id: number): number[] {
  const n = graph.nodes[id];
  if (!n) return [];
  const own = pieceOfNode(graph, id);
  const out: number[] = [];
  for (const a of n.into) {
    const p = pieceOfAnchor(graph, a);
    if (p !== own && !out.includes(p)) out.push(p);
  }
  return out;
}

/** Two pieces joined, with the join nodes between them (in working order). */
export interface JoinGroup {
  /** the two joined pieces (a < b) */
  a: number;
  b: number;
  /** join nodes: join-as-you-go slip stitches of the later piece, or seam stitches */
  nodes: number[];
  /** the seam piece that made them, when it is a separate-yarn seam */
  seam?: number;
}

const JOINS = new WeakMap<Graph, JoinGroup[]>();

/** Every pair of joined pieces and its join nodes (derived from the anchors). Cached per graph. */
export function joinsOf(graph: Graph): JoinGroup[] {
  if (!graph.pieces) return [];
  const hit = JOINS.get(graph);
  if (hit) return hit;
  const by = new Map<string, JoinGroup>();
  for (const n of graph.nodes) {
    if (!n.into.length) continue;
    const own = pieceOfRound(graph, n.round);
    const ps = new Set<number>();
    for (const a of n.into) ps.add(pieceOfAnchor(graph, a));
    const role = graph.pieces[own]?.role;
    let pair: [number, number] | undefined;
    if (role === 'seam' && ps.size >= 2) { const [x, y] = [...ps].sort((p, q) => p - q); pair = [x, y]; }
    else if (role !== 'seam') { ps.delete(own); if (ps.size) pair = [Math.min(own, ...ps), Math.max(own, ...ps)]; }
    if (!pair) continue;
    const key = `${pair[0]}|${pair[1]}`;
    let g = by.get(key);
    if (!g) { g = { a: pair[0], b: pair[1], nodes: [] }; if (role === 'seam') g.seam = own; by.set(key, g); }
    g.nodes.push(n.id);
  }
  const out = [...by.values()].sort((x, y) => x.nodes[0] - y.nodes[0]);
  JOINS.set(graph, out);
  return out;
}

/** The rounds of a piece. */
export function pieceRounds(graph: Graph, pieceId: number): Round[] {
  const p = piecesOf(graph)[pieceId];
  if (!p) return [];
  return graph.rounds.slice(p.firstRound, p.lastRound + 1);
}

/** One piece cut out of a project as a standalone single-piece graph, with the id maps. */
export interface PieceView {
  graph: Graph;
  /** local node id → global node id (join slip stitches turned into chains included) */
  nodes: number[];
  /** local space id → global anchor it stands for (a space, or a join slip stitch for a space made of it alone) */
  spaces: Anchor[];
  /** local round index → global round index */
  rounds: number[];
  /** global node id → local id */
  local: Map<number, number>;
}

const VIEWS = new WeakMap<Graph, Map<number, PieceView>>();

/**
 * Extract one piece as a standalone single-piece graph with local ids (spec/project.md 1), so
 * single-piece tools (flatness, chart, 3D, symmetry, counts) can run on it. Cross-piece anchors
 * are dropped; a node worked only into other pieces (a join-as-you-go slip stitch) becomes a plain
 * chain again when it took the place of a chain (`node.joinAt === 'chain'`, recorded by the
 * compiler), so the last round reads as the definition did, and is dropped when it was added after
 * a stitch (`'stitch'`); the last round's chain spaces are rebuilt as the maximal chain runs. Seam and border pieces work only into other pieces; their view is their nodes with
 * the anchors in other pieces dropped (seam stitches become chains). Cached per graph.
 */
export function pieceView(graph: Graph, pieceId: number): PieceView {
  let m = VIEWS.get(graph);
  if (!m) { m = new Map(); VIEWS.set(graph, m); }
  const hit = m.get(pieceId);
  if (hit) return hit;
  const v = buildView(graph, pieceId);
  m.set(pieceId, v);
  return v;
}

/** `pieceView(graph, pieceId).graph` — the piece as a standalone graph. */
export function pieceGraph(graph: Graph, pieceId: number): Graph {
  return pieceView(graph, pieceId).graph;
}

function buildView(graph: Graph, pieceId: number): PieceView {
  const pieces = piecesOf(graph);
  const P = pieces[pieceId];
  if (!graph.pieces || !P) {
    const ids = graph.nodes.map((n) => n.id);
    return { graph, nodes: ids, spaces: graph.spaces.map((s) => ({ space: s.id })), rounds: graph.rounds.map((r) => r.index), local: new Map(ids.map((i) => [i, i])) };
  }
  const r0 = P.firstRound, n0 = P.firstNode;
  const local = new Map<number, number>();
  const gnodes: number[] = [];
  if (n0 >= 0) for (let id = n0; id <= P.lastNode; id++) { local.set(id, gnodes.length); gnodes.push(id); }
  const inPiece = (a: Anchor) => pieceOfAnchor(graph, a) === pieceId;
  // spaces: the piece's own, except those of a round with join chains (rebuilt below)
  const spaceLocal = new Map<number, number>();
  const spaces: Space[] = [];
  const spaceGlobal: Anchor[] = [];
  const nodes: Node[] = [];
  // join nodes (worked only into other pieces): a join slip stitch that took the place of a chain
  // (it works into a space, or sits next to chains of its own round) becomes that chain again;
  // one worked after a stitch of a solid side (into a stitch, between stitches) is dropped
  const converted = new Set<number>();
  const dropped = new Set<number>();
  const restored = new Set<number>(); // picots joined at their middle chain
  // a stitch worked into a round of another piece (`… of Rnd 3 of Body`, Piece.worksInto) is the
  // piece's own stitch, not a join: it keeps its place (its anchors there are outside this view)
  const worked = new Set((P.worksInto ?? []).map((w) => w.round));
  const roundOfAnchor = (a: Anchor) => ('node' in a ? graph.nodes[a.node]?.round : graph.spaces[a.space]?.round);
  const isJoinNode = (gid: number) => {
    const n = graph.nodes[gid];
    if (!n.into.length || n.into.some(inPiece)) return false;
    return !!n.joinAt || !n.into.every((a) => worked.has(roundOfAnchor(a) ?? -1));
  };
  const plainCh = (gid: number) => graph.nodes[gid]?.type === 'ch' && !graph.nodes[gid].role;
  for (const gid of gnodes) {
    if (!isJoinNode(gid)) continue;
    const n = graph.nodes[gid];
    if (P.role !== 'piece') { converted.add(gid); continue; }
    // the compiler records what the join slip stitch did (node.joinAt); graphs written before it
    // are read by the old guess below
    // a picot joined at its middle chain (spec/project.md 4, `at picots`): the join slip stitch right
    // after the picot is dropped and the picot gets its chain back
    const prev = graph.nodes[gid - 1];
    if (n.joinAt !== 'stitch' && prev?.type === 'picot' && prev.round === n.round && gid - 1 >= P.firstNode) {
      dropped.add(gid); restored.add(gid - 1); continue;
    }
    if (n.joinAt) { (n.joinAt === 'chain' ? converted : dropped).add(gid); continue; }
    // the run of join nodes this one belongs to (two at a corner between two joined sides)
    let a = gid, b = gid;
    while (a - 1 >= P.firstNode && isJoinNode(a - 1) && graph.nodes[a - 1].round === n.round) a--;
    while (b + 1 <= P.lastNode && isJoinNode(b + 1) && graph.nodes[b + 1].round === n.round) b++;
    const sameRound = (x: number) => graph.nodes[x]?.round === n.round;
    const chainNext = (a - 1 >= P.firstNode && sameRound(a - 1) && plainCh(a - 1)) || (b + 1 <= P.lastNode && sameRound(b + 1) && plainCh(b + 1));
    if (n.into.some((x) => 'space' in x) || chainNext) converted.add(gid);
    else dropped.add(gid);
  }
  for (const gid of dropped) { local.delete(gid); }
  if (dropped.size) {
    gnodes.length = 0;
    if (n0 >= 0) for (let id = n0; id <= P.lastNode; id++) if (!dropped.has(id)) { local.set(id, gnodes.length); gnodes.push(id); }
  }
  const rebuilt = new Set<number>(); // global rounds whose chain spaces are rebuilt
  for (const gid of converted) rebuilt.add(graph.nodes[gid].round);
  for (const gid of dropped) rebuilt.add(graph.nodes[gid].round);
  for (const s of graph.spaces) {
    if (pieceOfRound(graph, s.round) !== pieceId || rebuilt.has(s.round)) continue;
    spaceLocal.set(s.id, spaces.length);
    spaceGlobal.push({ space: s.id });
    spaces.push({ id: spaces.length, kind: s.kind, round: s.round - r0, chains: s.chains.map((c) => local.get(c)!) });
  }
  const mapAnchor = (a: Anchor): Anchor | undefined => {
    if ('node' in a) {
      const l = local.get(a.node);
      if (l === undefined) return undefined;
      const u = a.between !== undefined ? local.get(a.between) : undefined;
      return a.part ? { node: l, part: a.part } : u !== undefined ? { node: l, between: u } : { node: l };
    }
    const l = spaceLocal.get(a.space);
    return l === undefined ? undefined : { space: l };
  };
  for (const gid of gnodes) {
    const n = graph.nodes[gid];
    const id = nodes.length;
    if (converted.has(gid)) {
      const out: Node = { id, type: 'ch', round: n.round - r0, into: [] };
      if (n.color !== undefined) out.color = n.color;
      if (n.src) out.src = n.src;
      nodes.push(out);
      continue;
    }
    const into: Anchor[] = [];
    for (const a of n.into) { const b = mapAnchor(a); if (b) into.push(b); }
    const out: Node = { ...n, id, round: n.round - r0, into };
    // a stitch worked into a round of another piece (Piece.worksInto): its anchors are outside the
    // view; it says what it hangs on instead (spec/project.md 3)
    if (!into.length && n.into.length && n.type !== 'ch' && n.type !== 'picot') {
      const r = roundOfAnchor(n.into[0]);
      if (r !== undefined && worked.has(r)) out.external = { piece: pieceOfRound(graph, r), round: r };
    }
    if (n.tag === 'sewn') delete out.tag;
    if (restored.has(gid)) out.chains = (n.chains ?? 3) + 1;
    nodes.push(out);
  }
  // rebuild the chain spaces of rounds that had join slip stitches: maximal runs of plain chains
  for (const gr of [...rebuilt].sort((a, b) => a - b)) {
    const R = graph.rounds[gr];
    if (R.first < 0) continue;
    let run: number[] = [];
    const flush = () => {
      if (!run.length) return;
      // the global target this space stands for: the space of its first real chain, else the join stitch
      const firstReal = run.map((l) => gnodes[l]).find((g) => !converted.has(g));
      let anchor: Anchor = { node: gnodes[run[0]] };
      if (firstReal !== undefined) {
        const gs = graph.spaces.find((s) => s.round === gr && s.chains.includes(firstReal));
        if (gs) anchor = { space: gs.id };
      }
      spaces.push({ id: spaces.length, kind: 'chsp', round: gr - r0, chains: run });
      spaceGlobal.push(anchor);
      run = [];
    };
    // chains closed into a ring stay as they were; turning chains are not spaces
    const ringChains = new Set(graph.spaces.filter((s) => s.round === gr && s.kind === 'ring').flatMap((s) => s.chains));
    for (let g = R.first; g <= R.last; g++) {
      const l = local.get(g);
      if (l === undefined) continue; // a dropped join
      const nd = nodes[l];
      if (nd.type === 'ch' && !nd.role && !ringChains.has(g)) run.push(l);
      else flush();
    }
    flush();
    for (const s of graph.spaces) if (s.round === gr && s.kind === 'ring') {
      spaceLocal.set(s.id, spaces.length);
      spaceGlobal.push({ space: s.id });
      spaces.push({ id: spaces.length, kind: 'ring', round: gr - r0, chains: s.chains.map((c) => local.get(c)!) });
    }
  }
  // anchors into rebuilt spaces (a later round of the same piece working into a joined round is
  // out of scope in v0.1) — map through the rebuilt list where possible
  const firstLocal = (R: Round) => { for (let g = R.first; g >= 0 && g <= R.last; g++) { const l = local.get(g); if (l !== undefined) return l; } return -1; };
  const lastLocal = (R: Round) => { for (let g = R.last; g >= 0 && g >= R.first; g--) { const l = local.get(g); if (l !== undefined) return l; } return -1; };
  const rounds: Round[] = graph.rounds.slice(r0, P.lastRound + 1).map((R) => {
    const o: Round = { ...R, index: R.index - r0, first: firstLocal(R), last: lastLocal(R) };
    delete o.piece;
    let count = 0;
    if (o.first >= 0) for (let k = o.first; k <= o.last; k++) if (nodeCounts(nodes[k])) count++;
    o.stitchCount = count;
    return o;
  });
  const g: Graph = { nodes, spaces, rounds };
  if (P.shape) {
    const sh: NonNullable<Graph['shape']> = { n: P.shape.n };
    if (P.shape.rect) sh.rect = true;
    if (P.shape.from !== undefined) sh.from = P.shape.from - r0;
    if (!P.shape.part) g.shape = sh;
  }
  return { graph: g, nodes: gnodes, spaces: spaceGlobal, rounds: rounds.map((_, i) => r0 + i), local };
}

/** Map an anchor of a piece view back to the project graph. */
export function viewAnchorToGlobal(v: PieceView, a: Anchor): Anchor {
  if ('node' in a) {
    return a.part ? { node: v.nodes[a.node], part: a.part }
      : a.between !== undefined ? { node: v.nodes[a.node], between: v.nodes[a.between] } : { node: v.nodes[a.node] };
  }
  return v.spaces[a.space];
}

/** "Motif 3" — the piece's name, or "" for a single-piece graph. */
export function pieceName(graph: Graph, pieceId: number): string {
  return graph.pieces?.[pieceId]?.name ?? '';
}
