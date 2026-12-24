/**
 * Structural validation of a stitch graph from any source (compiler, generators, lab, files).
 *
 * This checks the invariants the JSON Schema cannot express. It does not need the notation.
 * Errors mean other tools may misbehave on the graph; warnings are legal but unusual
 * (e.g. an anchor two rounds back — spike stitches are out of scope for the notation, not for
 * the format).
 */
import { nodeCounts } from './targets';
import { STITCH_TYPES, type Graph, type Node, type Pattern, type Round } from './types';

export type GraphIssueCode =
  | 'G_FORMAT'
  | 'G_ID'
  | 'G_ROUND_INDEX'
  | 'G_ROUND_RANGE'
  | 'G_NODE_ROUND'
  | 'G_STITCH_COUNT'
  | 'G_DECLARED_COUNT'
  | 'G_TYPE'
  | 'G_TAG'
  | 'G_ANCHOR_RANGE'
  | 'G_ANCHOR_FORWARD'
  | 'G_ANCHOR_ROUND'
  | 'G_ANCHOR_COUNT'
  | 'G_ANCHOR_PART'
  | 'G_CLUSTER'
  | 'G_SPACE'
  | 'G_COUNTS_AS'
  | 'G_GROUP'
  | 'G_COLOR'
  | 'G_SHAPE'
  /** spec/project.md 1: piece ranges, roles, round.piece */
  | 'G_PIECE'
  /** spec/project.md 1: a join or seam node whose anchors are not where its piece needs them */
  | 'G_JOIN';

export interface GraphIssue {
  severity: 'error' | 'warning';
  code: GraphIssueCode;
  message: string;
  node?: number;
  space?: number;
  round?: number;
}

export interface ValidateOptions {
  /** Max issues to collect (default 200). */
  limit?: number;
}

/** Validate a whole pattern object (format/version + graph). */
export function validatePattern(p: Pattern, opts: ValidateOptions = {}): GraphIssue[] {
  const out: GraphIssue[] = [];
  if (!p || typeof p !== 'object') return [{ severity: 'error', code: 'G_FORMAT', message: 'not an object' }];
  if (p.format !== 'crochet-pattern') out.push({ severity: 'error', code: 'G_FORMAT', message: `format must be "crochet-pattern" but is ${JSON.stringify(p.format)}` });
  if (p.version !== '0.1') out.push({ severity: 'error', code: 'G_FORMAT', message: `version must be "0.1" but is ${JSON.stringify(p.version)}` });
  if (!p.meta || typeof p.meta.title !== 'string') out.push({ severity: 'error', code: 'G_FORMAT', message: 'meta.title is missing' });
  if (!p.graph) {
    out.push({ severity: 'error', code: 'G_FORMAT', message: 'graph is missing' });
    return out;
  }
  // colour keys of the nodes must be palette keys (notation.md 3.10)
  const keys = new Set((p.meta?.palette ?? []).map((e) => e.key));
  if (Array.isArray(p.graph.nodes)) {
    for (const n of p.graph.nodes) {
      if (n.color !== undefined && !keys.has(n.color)) {
        out.push({ severity: 'error', code: 'G_COLOR', message: `node ${n.id} changes to colour ${JSON.stringify(n.color)}, which meta.palette does not list`, node: n.id });
        break;
      }
    }
  }
  return out.concat(validateGraph(p.graph, opts));
}

/** Validate graph structure. Returns [] for a valid graph. */
export function validateGraph(g: Graph, opts: ValidateOptions = {}): GraphIssue[] {
  const limit = opts.limit ?? 200;
  const out: GraphIssue[] = [];
  const add = (i: GraphIssue) => {
    if (out.length < limit) out.push(i);
  };
  if (!g || !Array.isArray(g.nodes) || !Array.isArray(g.spaces) || !Array.isArray(g.rounds)) {
    return [{ severity: 'error', code: 'G_FORMAT', message: 'graph needs nodes, spaces and rounds arrays' }];
  }
  const { nodes, spaces, rounds } = g;

  // ids = indexes
  nodes.forEach((n, i) => {
    if (n.id !== i) add({ severity: 'error', code: 'G_ID', message: `nodes[${i}].id is ${n.id}, expected ${i}`, node: i });
    if (!STITCH_TYPES.includes(n.type)) add({ severity: 'error', code: 'G_TYPE', message: `node ${i} has unknown type ${JSON.stringify(n.type)}`, node: i });
  });
  spaces.forEach((s, i) => {
    if (s.id !== i) add({ severity: 'error', code: 'G_ID', message: `spaces[${i}].id is ${s.id}, expected ${i}`, space: i });
  });
  rounds.forEach((r, i) => {
    if (r.index !== i) add({ severity: 'error', code: 'G_ROUND_INDEX', message: `rounds[${i}].index is ${r.index}, expected ${i}`, round: i });
  });

  // rounds cover the nodes contiguously, in order
  let expectFirst = 0;
  rounds.forEach((r, i) => {
    if (r.first === -1 || r.last === -1) {
      if (r.first !== r.last) add({ severity: 'error', code: 'G_ROUND_RANGE', message: `${r.label}: first/last must both be -1 for an empty round`, round: i });
      if (r.stitchCount !== 0) add({ severity: 'error', code: 'G_STITCH_COUNT', message: `${r.label}: empty round with stitchCount ${r.stitchCount}`, round: i });
      return;
    }
    if (r.first !== expectFirst) add({ severity: 'error', code: 'G_ROUND_RANGE', message: `${r.label}: first is ${r.first}, expected ${expectFirst} (rounds must be contiguous)`, round: i });
    if (r.last < r.first || r.last >= nodes.length) {
      add({ severity: 'error', code: 'G_ROUND_RANGE', message: `${r.label}: last ${r.last} out of range`, round: i });
      return;
    }
    let count = 0;
    for (let id = r.first; id <= r.last; id++) {
      const n = nodes[id];
      if (n.round !== i) add({ severity: 'error', code: 'G_NODE_ROUND', message: `node ${id} says round ${n.round} but lies in ${r.label} (round ${i})`, node: id, round: i });
      if (nodeCounts(n)) count++;
    }
    if (count !== r.stitchCount) add({ severity: 'error', code: 'G_STITCH_COUNT', message: `${r.label}: stitchCount is ${r.stitchCount} but the round has ${count} stitch-counting nodes`, round: i });
    if (r.declaredCount !== undefined && r.declaredCount !== count) add({ severity: 'warning', code: 'G_DECLARED_COUNT', message: `${r.label}: declaredCount ${r.declaredCount} differs from ${count}`, round: i });
    expectFirst = r.last + 1;
  });
  if (expectFirst !== nodes.length) add({ severity: 'error', code: 'G_ROUND_RANGE', message: `rounds cover nodes 0..${expectFirst - 1} but there are ${nodes.length} nodes` });

  // spaces
  const chainOwner = new Map<number, number>();
  spaces.forEach((s, i) => {
    // a counting turning chain written `(counts as dc, sp)` is also a chain space (notation.md 3.14):
    // all its chains are tch and the last one carries countsAs
    const lastCh = nodes[s.chains[s.chains.length - 1]];
    const tchSpace = s.kind === 'chsp' && s.chains.length > 0 && lastCh?.countsAs !== undefined && s.chains.every((c) => nodes[c]?.role === 'tch');
    if (s.round < 0 || s.round >= rounds.length) add({ severity: 'error', code: 'G_SPACE', message: `space ${i} has round ${s.round} out of range`, space: i });
    if (s.kind === 'chsp' && s.chains.length === 0) add({ severity: 'error', code: 'G_SPACE', message: `chain space ${i} has no chains`, space: i });
    s.chains.forEach((c, k) => {
      const n = nodes[c];
      if (!n) { add({ severity: 'error', code: 'G_SPACE', message: `space ${i} lists chain ${c}, which does not exist`, space: i }); return; }
      if (n.type !== 'ch') add({ severity: 'error', code: 'G_SPACE', message: `space ${i} lists node ${c} (${n.type}), which is not a chain`, space: i, node: c });
      if (n.round !== s.round) add({ severity: 'error', code: 'G_SPACE', message: `space ${i} (round ${s.round}) lists chain ${c} of round ${n.round}`, space: i, node: c });
      if (n.role === 'tch' && !tchSpace) add({ severity: 'error', code: 'G_SPACE', message: `space ${i} lists turning chain ${c}`, space: i, node: c });
      if (k > 0 && c !== s.chains[k - 1] + 1) add({ severity: 'error', code: 'G_SPACE', message: `space ${i}: chains must be consecutive nodes in working order`, space: i });
      if (chainOwner.has(c)) add({ severity: 'error', code: 'G_SPACE', message: `chain ${c} belongs to spaces ${chainOwner.get(c)} and ${i}`, space: i, node: c });
      chainOwner.set(c, i);
    });
  });

  // pieces (spec/project.md 1): contiguous, ordered ranges; round.piece agrees
  const pieces = g.pieces;
  const pieceOfRound = (r: number) => (pieces ? rounds[r]?.piece ?? -1 : 0);
  if (pieces !== undefined) {
    if (!Array.isArray(pieces) || !pieces.length) add({ severity: 'error', code: 'G_PIECE', message: 'graph.pieces must be a non-empty array when present' });
    else {
      let nextRound = 0, nextNode = 0;
      pieces.forEach((P, i) => {
        if (P.id !== i) add({ severity: 'error', code: 'G_PIECE', message: `pieces[${i}].id is ${P.id}, expected ${i}` });
        if (!['piece', 'seam', 'border'].includes(P.role)) add({ severity: 'error', code: 'G_PIECE', message: `${P.name}: unknown role ${JSON.stringify(P.role)}` });
        if (P.firstRound !== nextRound || P.lastRound < P.firstRound) add({ severity: 'error', code: 'G_PIECE', message: `${P.name}: rounds ${P.firstRound}–${P.lastRound}, expected to start at ${nextRound} (pieces must be contiguous and in order)` });
        nextRound = P.lastRound + 1;
        if (P.firstNode >= 0) {
          if (P.firstNode !== nextNode || P.lastNode < P.firstNode) add({ severity: 'error', code: 'G_PIECE', message: `${P.name}: nodes ${P.firstNode}–${P.lastNode}, expected to start at ${nextNode}` });
          nextNode = P.lastNode + 1;
        }
        for (let r = P.firstRound; r <= P.lastRound && r < rounds.length; r++) {
          if (rounds[r].piece !== i) add({ severity: 'error', code: 'G_PIECE', message: `${rounds[r].label} (round ${r}) lies in ${P.name} but says piece ${rounds[r].piece}`, round: r });
        }
        for (const j of P.joins ?? []) {
          if (!(j.piece >= 0 && j.piece < pieces.length && j.to >= 0 && j.to < pieces.length)) add({ severity: 'error', code: 'G_PIECE', message: `${P.name}: a join names a piece that does not exist` });
        }
        // worksInto (notation.md 3.13): an earlier piece, and a round of that piece
        for (const w of P.worksInto ?? []) {
          const Q = pieces[w.piece];
          if (!Q || w.piece >= i) add({ severity: 'error', code: 'G_PIECE', message: `${P.name}: worksInto names piece ${w.piece}, which is not a piece made before it` });
          else if (!(w.round >= Q.firstRound && w.round <= Q.lastRound)) add({ severity: 'error', code: 'G_PIECE', message: `${P.name}: worksInto names round ${w.round}, which is not a round of ${Q.name}` });
        }
      });
      if (nextRound !== rounds.length) add({ severity: 'error', code: 'G_PIECE', message: `pieces cover rounds 0..${nextRound - 1} but there are ${rounds.length} rounds` });
      if (nextNode !== nodes.length) add({ severity: 'error', code: 'G_PIECE', message: `pieces cover nodes 0..${nextNode - 1} but there are ${nodes.length} nodes` });
    }
  } else if (rounds.some((r) => r.piece !== undefined)) add({ severity: 'error', code: 'G_PIECE', message: 'rounds name pieces but graph.pieces is missing' });

  // sewing (spec/project.md 3): places name rounds and stitches of the piece they lie on
  if (g.sewing !== undefined) {
    const w = g.sewing, on = (id: number, s: { round: number; st: number } | undefined, what: string) => {
      const P = pieces?.[id];
      if (!s) return;
      if (!P || !(s.round >= P.firstRound && s.round <= P.lastRound)) add({ severity: 'error', code: 'G_PIECE', message: `sewing: ${what} names round ${s.round}, which is not a round of ${P?.name ?? `piece ${id}`}` });
      else if (!(s.st >= 1 && s.st <= rounds[s.round].stitchCount + 0.5)) add({ severity: 'error', code: 'G_PIECE', message: `sewing: ${what} names stitch ${s.st} of ${rounds[s.round].label} of ${P.name}, which has ${rounds[s.round].stitchCount}` });
    };
    if (w.hold) { if (!pieces?.[w.hold.piece]) add({ severity: 'error', code: 'G_PIECE', message: `sewing: hold names piece ${w.hold.piece}, which does not exist` }); on(w.hold.piece, w.hold.turn?.spot, 'hold'); }
    const seen = new Set<number>();
    for (const p of w.parts) {
      const what = pieces?.[p.piece]?.name ?? `piece ${p.piece}`;
      if (!pieces?.[p.piece] || !pieces[p.to] || p.piece === p.to || seen.has(p.piece)) add({ severity: 'error', code: 'G_PIECE', message: `sewing: ${what} is sewn to nothing, to itself or twice` });
      seen.add(p.piece);
      on(p.to, p.at, what); on(p.to, p.from, what); on(p.to, p.until, what); on(p.piece, p.turn?.spot, what);
    }
    for (const d of w.details) for (const l of d.lines) for (const s of l) if (s !== 'ring') on(d.piece, s, d.what);
  }

  if (g.shape !== undefined) {
    const sh = g.shape;
    if (!sh || typeof sh.n !== 'number' || !(sh.n === 0 || (sh.n >= 3 && sh.n <= 12))) add({ severity: 'error', code: 'G_SHAPE', message: `graph.shape.n must be 0 (circle) or 3–12, not ${JSON.stringify(sh?.n)}` });
    else if (sh.from !== undefined && (!(sh.from >= 0) || sh.from >= rounds.length)) add({ severity: 'error', code: 'G_SHAPE', message: `graph.shape.from ${sh.from} is not a round index` });
  }

  // nodes: anchors and attributes
  const groups = new Map<number, { kind: string; nodes: number[] }>();
  nodes.forEach((n, id) => {
    const into = Array.isArray(n.into) ? n.into : [];
    if (n.type === 'picot' && into.length) add({ severity: 'error', code: 'G_ANCHOR_COUNT', message: `picot ${id} must have no anchors`, node: id });
    if (n.type === 'ch' && into.length && n.countsAs === undefined) add({ severity: 'error', code: 'G_ANCHOR_COUNT', message: `chain ${id} has anchors but is not a counting turning-chain top`, node: id });
    // `external` (the view of one piece, spec/project.md 3): the stitch hangs on a round of another
    // piece, outside this graph — only on an unanchored stitch, and only in a single-piece view
    const ext = n.external;
    if (ext !== undefined) {
      if (into.length || n.type === 'ch' || n.type === 'picot' || pieces !== undefined || !(Number.isInteger(ext.piece) && ext.piece >= 0 && Number.isInteger(ext.round) && ext.round >= 0)) {
        add({ severity: 'error', code: 'G_ANCHOR_COUNT', message: `${n.type} ${id}: "external" is only for a stitch with no anchors in the view of one piece (it hangs on a round of another piece)`, node: id });
      }
    } else if (n.type !== 'ch' && n.type !== 'picot' && into.length === 0) add({ severity: 'error', code: 'G_ANCHOR_COUNT', message: `${n.type} ${id} is not worked into anything`, node: id });
    if (n.countsAs !== undefined) {
      if (n.type !== 'ch' || n.role !== 'tch') add({ severity: 'error', code: 'G_COUNTS_AS', message: `node ${id}: countsAs is only allowed on a turning-chain top (type ch, role tch)`, node: id });
      if (n.countsAs === 'ch' || n.countsAs === 'picot' || n.countsAs === 'slst') add({ severity: 'error', code: 'G_COUNTS_AS', message: `node ${id}: cannot count as ${n.countsAs}`, node: id });
    }
    if (n.color !== undefined && (typeof n.color !== 'string' || !n.color)) add({ severity: 'error', code: 'G_COLOR', message: `node ${id}: color must be a palette key`, node: id });
    if (n.role === 'tch' && n.type !== 'ch') add({ severity: 'error', code: 'G_COUNTS_AS', message: `node ${id}: role tch on a ${n.type}`, node: id });
    // the tags of notation.md 3.15 belong to one node type each
    if (n.tag === 'drop' && n.type !== 'slst') add({ severity: 'error', code: 'G_TAG', message: `node ${id}: tag drop (a drop-loop join) is only allowed on a slst`, node: id });
    if (n.tag === 'knot' && (n.type !== 'ch' || n.role !== undefined || n.countsAs !== undefined)) add({ severity: 'error', code: 'G_TAG', message: `node ${id}: tag knot (a knot stitch) is only allowed on a plain ch`, node: id });
    if (n.tag === 'roll' && n.type !== 'hdc') add({ severity: 'error', code: 'G_TAG', message: `node ${id}: tag roll (a roll stitch) is only allowed on an hdc`, node: id });
    if (n.length !== undefined && (n.tag !== 'knot' || !(n.length > 0))) add({ severity: 'error', code: 'G_TAG', message: `node ${id}: length is only for a knot stitch, and must be positive`, node: id });
    if (n.wraps !== undefined && ((n.tag !== 'roll' && n.tag !== 'clones') || !Number.isInteger(n.wraps) || n.wraps < 1)) add({ severity: 'error', code: 'G_TAG', message: `node ${id}: wraps is only for a roll stitch or a Clones knot, and must be a whole number of at least 1`, node: id });
    // a Clones knot (notation.md 3.17): a plain ch wrapped over the chain before it, caught down by
    // the slip stitch right after it, into that chain
    if (n.tag === 'clones') {
      const prev = nodes[id - 1], next = nodes[id + 1];
      const caught = !!next && next.type === 'slst' && next.into.length === 1 && 'node' in next.into[0] && next.into[0].node === id - 1;
      if (n.type !== 'ch' || n.role !== undefined || n.countsAs !== undefined || into.length !== 0) add({ severity: 'error', code: 'G_TAG', message: `node ${id}: tag clones (a Clones knot) is only allowed on a plain ch with no anchor`, node: id });
      else if (!prev || prev.type !== 'ch' || prev.round !== n.round || !caught) add({ severity: 'error', code: 'G_TAG', message: `node ${id}: a Clones knot must follow a chain of its round and be caught down by the next node, a slst into that chain`, node: id });
    }
    // worked over a cord or ring (notation.md 3.17): stitches only, never chains or picots
    if (n.over !== undefined && ((n.over !== 'cord' && n.over !== 'ring') || n.type === 'ch' || n.type === 'picot')) add({ severity: 'error', code: 'G_TAG', message: `node ${id}: over is "cord" or "ring", and only on a stitch (not a ${n.type})`, node: id });
    for (const a of into) {
      const ar = (a as { around?: unknown }).around;
      if (ar !== undefined && (ar !== true || !('space' in a))) add({ severity: 'error', code: 'G_TAG', message: `node ${id}: around (worked over the chain, enclosing it) is only true, and only on a space anchor`, node: id });
    }
    if (n.tag === 'cluster') {
      if (into.length < 2) add({ severity: 'error', code: 'G_CLUSTER', message: `cluster ${id} needs at least 2 legs`, node: id });
      const k0 = JSON.stringify(into[0]);
      if (into.some((a) => JSON.stringify(a) !== k0)) add({ severity: 'warning', code: 'G_CLUSTER', message: `cluster ${id}: legs go into different places`, node: id });
    }
    const R = rounds[n.round];
    // joins (spec/project.md 1): anchors in other pieces; a seam stitch has anchors in exactly two pieces
    const own = pieceOfRound(n.round);
    const anchorPiece = (a: (typeof into)[number]) => ('node' in a ? (nodes[a.node] ? pieceOfRound(nodes[a.node].round) : -1) : spaces[a.space] ? pieceOfRound(spaces[a.space].round) : -1);
    const cross = pieces ? into.filter((a) => anchorPiece(a) !== own) : [];
    if (pieces && into.length) {
      const role = pieces[own]?.role;
      if (role === 'seam') {
        const ps = new Set(into.map(anchorPiece));
        if (ps.size !== 2 || ps.has(own)) add({ severity: 'error', code: 'G_JOIN', message: `seam stitch ${id} must have anchors in exactly two other pieces`, node: id });
      }
      for (const a of cross) {
        const p = anchorPiece(a);
        if (p > own) add({ severity: 'error', code: 'G_ANCHOR_FORWARD', message: `node ${id} is worked into piece ${p}, which is made later`, node: id });
        else if (p >= 0 && pieces[p]?.role !== 'piece') add({ severity: 'warning', code: 'G_JOIN', message: `node ${id} is worked into ${pieces[p]?.name}, a ${pieces[p]?.role} (joins work into motifs)`, node: id });
      }
    }
    for (const a of into) {
      if (cross.includes(a)) {
        // a join: no round rule (the anchor lies in another piece); it still points backwards
        if ('node' in a ? !nodes[a.node] || a.node >= id : !spaces[a.space]) add({ severity: 'error', code: 'G_ANCHOR_RANGE', message: `node ${id} has a join anchor that does not exist or points forwards`, node: id });
        continue;
      }
      if ('node' in a) {
        const t = nodes[a.node];
        if (!t) { add({ severity: 'error', code: 'G_ANCHOR_RANGE', message: `node ${id} is worked into node ${a.node}, which does not exist`, node: id }); continue; }
        if (a.node >= id) { add({ severity: 'error', code: 'G_ANCHOR_FORWARD', message: `node ${id} is worked into node ${a.node}, which is made later`, node: id }); continue; }
        if (a.part !== undefined) {
          // row ends and the other side of a foundation chain are reached from a border round,
          // however many rows back they lie (notation.md 3.9)
          if (a.part === 'side' && !nodeCounts(t)) add({ severity: 'error', code: 'G_ANCHOR_PART', message: `node ${id} is worked into the row end of node ${a.node} (${t.type}), which is not a stitch`, node: id });
          else if (a.part === 'base' && t.type !== 'ch') add({ severity: 'error', code: 'G_ANCHOR_PART', message: `node ${id} is worked into the unused loops of node ${a.node} (${t.type}), which is not a chain`, node: id });
          else if (a.part !== 'side' && a.part !== 'base') add({ severity: 'error', code: 'G_ANCHOR_PART', message: `node ${id} has an anchor with unknown part ${JSON.stringify(a.part)}`, node: id });
          if (a.between !== undefined) add({ severity: 'error', code: 'G_ANCHOR_PART', message: `node ${id} has an anchor with both part and between`, node: id });
          continue;
        }
        if (a.between !== undefined) {
          // the gap between two stitches next to each other (notation.md 3.13)
          const msg = gapProblem(nodes, rounds, a.node, a.between);
          if (msg) add({ severity: 'error', code: 'G_ANCHOR_PART', message: `node ${id} is worked between nodes ${a.node} and ${a.between}: ${msg}`, node: id });
        }
        // a short row (notation.md 3.15) left stitches of the row below it for a later row
        // — only in the row that picks them up, two rows after the short row (open question 10d: a
        // short row does not exempt every later row)
        const held = R?.kind === 'row' && n.round === t.round + 3 && rounds[t.round + 1]?.short === true;
        if (R && t.round !== n.round && t.round !== n.round - 1 && !held) {

          add({ severity: 'warning', code: 'G_ANCHOR_ROUND', message: `node ${id} (${R.label}) is worked into node ${a.node} of round ${t.round}, not the previous round`, node: id });
        }
      } else if ('space' in a) {
        const s = spaces[a.space];
        if (!s) { add({ severity: 'error', code: 'G_ANCHOR_RANGE', message: `node ${id} is worked into space ${a.space}, which does not exist`, node: id }); continue; }
        if (s.round > n.round) add({ severity: 'error', code: 'G_ANCHOR_FORWARD', message: `node ${id} is worked into space ${a.space} of a later round`, node: id });
        if (s.chains.length && s.chains[s.chains.length - 1] >= id) add({ severity: 'error', code: 'G_ANCHOR_FORWARD', message: `node ${id} is worked into space ${a.space} before its chains are made`, node: id });
        if (s.round < n.round - 1) add({ severity: 'warning', code: 'G_ANCHOR_ROUND', message: `node ${id} is worked into space ${a.space} of round ${s.round}, not the previous round`, node: id });
        // a space of its own round is legal once it is closed: a ring made earlier in the round
        // (`… to form ring`, notation 3.4), or a chain closed on a stitch before it is worked into
        // (`ch 8, sl st in same st, (3 sc, picot, 3 sc) in last ch-8 sp`, 3.13). Stitches worked
        // straight into a chain just made, with nothing closing it, are not in a space.
        if (s.round === n.round && s.kind === 'chsp' && !closedBefore(nodes, s.chains, a.space, id)) add({ severity: 'warning', code: 'G_ANCHOR_ROUND', message: `node ${id} is worked into chain space ${a.space} of its own round before anything closes it`, node: id });
      } else {
        add({ severity: 'error', code: 'G_ANCHOR_RANGE', message: `node ${id} has an anchor with neither node nor space`, node: id });
      }
    }
    if (n.group) {
      const e = groups.get(n.group.id) ?? { kind: n.group.kind, nodes: [] };
      if (e.kind !== n.group.kind) add({ severity: 'error', code: 'G_GROUP', message: `group ${n.group.id} mixes kinds ${e.kind} and ${n.group.kind}`, node: id });
      e.nodes.push(id);
      groups.set(n.group.id, e);
    }
  });
  for (const [gid, e] of groups) {
    const ids = e.nodes;
    if (ids[ids.length - 1] - ids[0] !== ids.length - 1) add({ severity: 'warning', code: 'G_GROUP', message: `group ${gid} (${e.kind}) is not a consecutive run of nodes`, node: ids[0] });
    if (e.kind === 'inc' && ids.length < 2) add({ severity: 'warning', code: 'G_GROUP', message: `inc group ${gid} has only one node`, node: ids[0] });
  }
  return out;
}

/**
 * Why `{node: x, between: y}` is not a gap between two stitches next to each other (y follows x in
 * their round's working order, or y is the round's first stitch and x its last), or undefined.
 */
function gapProblem(nodes: readonly Node[], rounds: readonly Round[], x: number, y: number): string | undefined {
  const a = nodes[x], b = nodes[y];
  if (!b || !Number.isInteger(y)) return 'the second one does not exist';
  if (!nodeCounts(a) || !nodeCounts(b)) return 'both must be stitches';
  if (a.round !== b.round) return 'they lie in different rounds';
  const R = rounds[a.round];
  const ids: number[] = [];
  if (R) for (let id = R.first; id >= 0 && id <= R.last; id++) if (nodeCounts(nodes[id])) ids.push(id);
  const i = ids.indexOf(x);
  if (i >= 0 && ids[i + 1] === y) return undefined;
  if (i === ids.length - 1 && ids[0] === y && y !== x && R?.kind !== 'row') return undefined;
  return 'the second is not the stitch after the first in their round';
}

/** true if there are no error-severity issues. */
export function isValidGraph(g: Graph): boolean {
  return !validateGraph(g).some((i) => i.severity === 'error');
}

/**
 * The chain space (chains `chains`, space index `space`) is closed before node `id`: the first node
 * after its last chain is a stitch made before `id` and not itself worked into the space (a slip
 * stitch or stitch that fastens the chain, so it hangs as a loop).
 */
function closedBefore(nodes: Graph['nodes'], chains: number[], space: number, id: number): boolean {
  if (!chains.length) return false;
  const k = chains[chains.length - 1] + 1;
  const c = nodes[k];
  if (!c || k >= id || c.type === 'ch') return false;
  return !(c.into ?? []).some((x) => 'space' in x && x.space === space);
}
