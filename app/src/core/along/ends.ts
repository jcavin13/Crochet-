/**
 * The end of a round: how many stitches there must be, and what to do before the next one: turn,
 * change colour, go on without joining, fasten off, begin the next piece, sew two pieces together.
 */
import { colorOf } from '../graph/queries';
import type { Graph, Pattern, Terms } from '../graph/types';
import { roundExpectation } from '../counter/steps';
import { nameOf } from '../notation/vocab';
import { pieceHeader, sameAsOf } from '../project/describe';
import { reaches, roundName } from './say';
import { fullName } from './words';

export type TodoKind = 'turn' | 'spiral' | 'colour' | 'fasten' | 'piece' | 'sew' | 'back' | 'done';
export interface Todo { kind: TodoKind; text: string; /** the yarn, for a change of colour */ hex?: string }

export interface RoundEnd {
  round: number;
  /** stitches of the round */
  total: number;
  /** "32 dc", "16 ch-2 spaces" */
  parts: string[];
  /** the turning chain: counted or not */
  tch?: string;
  todo: Todo[];
  /** the round that comes next */
  next?: number;
}

/** The starting chain of a round: how many chains, and what they count as (undefined: not a stitch). */
export function startingChain(graph: Graph, r: number): { nodes: number[]; as?: string } | undefined {
  const R = graph.rounds[r];
  if (!R || R.first < 0) return undefined;
  let i = R.first;
  // (a ring of chains, and slip stitches to the corner, come before it)
  while (i <= R.last && (graph.nodes[i].type === 'slst' || (graph.nodes[i].type === 'ch' && graph.nodes[i].role !== 'tch'))) i++;
  const nodes: number[] = [];
  for (; i <= R.last && graph.nodes[i].type === 'ch' && graph.nodes[i].role === 'tch'; i++) {
    nodes.push(i);
    if (graph.nodes[i].countsAs) return { nodes, as: graph.nodes[i].countsAs };
  }
  return nodes.length ? { nodes } : undefined;
}

export function startingChainSaid(graph: Graph, r: number, terms: Terms): string | undefined {
  const c = startingChain(graph, r);
  if (!c) return undefined;
  const k = c.nodes.length;
  return c.as ? `The chain ${k} at the start counts as one of them (a ${fullName(nameOf(c.as as never, terms), terms)}).` : `The chain ${k} at the start does not count.`;
}

const lineSays = (line: string | undefined, what: RegExp) => !!line && what.test(line);

/** `line`: the round as the pattern writes it (counter's `RoundInfo.line`). */
export function roundEnd(pattern: Pick<Pattern, 'graph' | 'meta'>, r: number, terms: Terms, line?: string): RoundEnd {
  const graph = pattern.graph, R = graph.rounds[r];
  const e = roundExpectation(graph, r, terms);
  const out: RoundEnd = { round: r, total: e.total, parts: e.parts, todo: [] };
  const tch = startingChainSaid(graph, r, terms);
  if (tch && e.total > 0) out.tch = tch;
  let n = r + 1;
  while (n < graph.rounds.length && graph.rounds[n].first < 0) n++;
  const N = graph.rounds[n];
  const pieces = graph.pieces;
  const here = R.piece ?? 0, there = N?.piece ?? 0;
  const fasten = lineSays(line, /\bfasten off\b/i);
  if (!N) {
    const P = pieces?.[here];
    out.todo.push({ kind: 'fasten', text: P?.role === 'seam' ? 'Fasten off the seam and weave in the end.' : 'Cut the yarn, pull it through the last loop and weave in the ends.' });
    out.todo.push({ kind: 'done', text: 'That was the last round.' });
    return out;
  }
  out.next = n;
  if (pieces && here !== there) {
    const P = pieces[here], Q = pieces[there];
    out.todo.push({ kind: 'fasten', text: `${P.name} is finished: cut the yarn and pull it through the last loop.` });
    const same = sameAsOf(graph, there);
    if (Q.role === 'seam') out.todo.push({ kind: 'sew', text: `Now join two pieces: ${pieceHeader(graph, there)}.` });
    else if (Q.role === 'border') out.todo.push({ kind: 'piece', text: 'Now the border, all the way round.' });
    else out.todo.push({ kind: 'piece', text: `${same !== undefined ? 'Now make the next one' : 'Now begin'}: ${pieceHeader(graph, there)}.${same !== undefined ? ` It is worked like ${pieces[same].name}${Q.joins?.length ? ', and joined to its neighbours on the last round' : ''}.` : ''}` });
    // worked onto an earlier piece: from its first round, or joined to it later on
    const w = Q.worksInto?.[0];
    if (w) {
      const at = graph.nodes.slice(Q.firstNode, Q.lastNode + 1).find((n) => reaches(graph, { first: n.id, last: n.id }).length > 0);
      if (at && at.round === Q.firstRound) out.todo.push({ kind: 'piece', text: `It begins in ${roundName(graph, w.round).replace(/^R/, 'r')}.` });
      else if (at) out.todo.push({ kind: 'piece', text: `In its ${graph.rounds[at.round].label.replace(/^Rnd/, 'round').replace(/^Row/, 'row')} it is joined to ${pieces[w.piece].name}.` });
    }
  } else {
    // rows that all run the same way: each begins at the far edge, with the yarn joined there
    const same = N.kind === 'row' && R.kind === 'row' && !N.turned && !N.reversed;
    if (fasten || same) out.todo.push({ kind: 'fasten', text: 'Fasten off: cut the yarn and pull it through the last loop.' });
    if (N.turned) out.todo.push({ kind: 'turn', text: fasten ? 'Turn the work and join the yarn at the edge.' : 'Turn your work. The picture turns with it.' });
    else if (N.reversed) out.todo.push({ kind: 'back', text: 'Do not turn: the next round is worked backwards.' });
    else if (same) out.todo.push({ kind: 'back', text: 'Do not turn: go back to where this row began and join the yarn there.' });
    else if (N.kind === 'round' && R.kind === 'round' && !R.joined && R.stitchCount > 0) out.todo.push({ kind: 'spiral', text: 'Do not join. Move your stitch marker up to the first stitch of the next round.' });
  }
  const from = colorOf(graph, R.last), to = colorOf(graph, N.first);
  if (to !== undefined && to !== from) {
    const p = pattern.meta.palette?.find((c) => c.key === to);
    out.todo.push({ kind: 'colour', text: `Take yarn ${p && p.name && p.name !== to ? `${p.name} (${to})` : to}.`, ...(p?.hex ? { hex: p.hex } : {}) });
  }
  return out;
}
