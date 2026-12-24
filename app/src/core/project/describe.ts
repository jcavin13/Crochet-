/**
 * Words for pieces and joins (counter, editor, describeNode): "sl st in corner space of Motif 4",
 * "sc seam: Motif 1 side 2 + Motif 2 side 4", "Motif 5 of 12 — Square, joined on sides 1 and 4".
 */
import { nodeCounts } from '../graph/targets';
import type { Graph, Terms } from '../graph/types';
import { nameOf } from '../notation/vocab';
import { pieceOfAnchor, pieceOfNode, piecesOf } from './pieces';
import { sidesOf } from './sides';

const METHOD_WORD: Record<string, string> = { 'sc seam': 'sc seam', 'sl st seam': 'sl st seam', 'whip stitch': 'whip stitch', mattress: 'mattress stitch', 'as you go': 'join as you go' };

/** Text for a join node, or undefined when the node is not a join. */
export function describeJoin(graph: Graph, id: number, terms: Terms = 'US'): string | undefined {
  const pieces = graph.pieces;
  const n = graph.nodes[id];
  if (!pieces || !n || !n.into.length) return undefined;
  const own = pieceOfNode(graph, id);
  const P = pieces[own];
  const st = n.tag === 'sewn' ? '' : nameOf(n.type, terms);
  if (P?.role === 'seam') {
    const j = P.joins?.[0];
    const method = j ? METHOD_WORD[j.method] ?? j.method : 'seam';
    const k = id - P.firstNode + 1, of = P.lastNode - P.firstNode + 1;
    const loops = n.loop === 'blo' ? ', back loops' : '';
    const what = j ? `${pieces[j.piece].name} side ${j.side} + ${pieces[j.to].name} side ${j.toSide}` : 'two pieces';
    return `${n.tag === 'sewn' ? method : `${st} (${method})`}: ${what} (${k} of ${of}${loops})`;
  }
  const outside = n.into.filter((a) => pieceOfAnchor(graph, a) !== own);
  if (!outside.length) return undefined;
  const parts = outside.map((a) => {
    const to = pieceOfAnchor(graph, a);
    const T = pieces[to];
    let what: string;
    if ('space' in a) {
      const sp = graph.spaces[a.space];
      const corner = sidesOf(graph, to).sides.some((s) => [s.entries[0], s.entries[s.entries.length - 1]].some((e) => e.kind === 'space' && e.space === a.space));
      what = corner ? 'corner space' : `ch-${sp.chains.length} sp`;
    } else {
      const t = graph.nodes[a.node];
      const corner = sidesOf(graph, to).sides.some((s) => [s.entries[0], s.entries[s.entries.length - 1]].some((e) => e.kind !== 'space' && e.node === a.node));
      what = t.type === 'slst' ? 'the join' : corner ? `corner ${nameOf(t.countsAs ?? t.type, terms)}` : nodeCounts(t) ? nameOf(t.countsAs ?? t.type, terms) : 'ch';
      if (a.part === 'side') what = 'row end';
    }
    return `${what} of ${T?.name ?? `piece ${to + 1}`}`;
  });
  return `${st} in ${parts.join(' and ')}`;
}

export interface PieceSummary {
  id: number;
  name: string;
  role: string;
  def?: string;
  stitches: number;
  nodes: number;
  rounds: number;
  /** "joined on sides 1 and 4 (to Motif 1, Motif 4)" */
  joins: string;
  /** the first earlier copy of the same definition with the same colourway */
  sameAs?: number;
  joinNodes: number;
}

/** The first earlier piece made from the same definition with the same colourway, if any. */
export function sameAsOf(graph: Graph, id: number): number | undefined {
  const ps = piecesOf(graph);
  const P = ps[id];
  if (!P?.def) return undefined;
  const key = JSON.stringify(P.colors ?? {});
  for (let k = 0; k < id; k++) if (ps[k].def === P.def && JSON.stringify(ps[k].colors ?? {}) === key) return k;
  return undefined;
}

function joinWords(graph: Graph, id: number): string {
  const ps = piecesOf(graph);
  const P = ps[id];
  if (P.role === 'seam') {
    const j = P.joins?.[0];
    return j ? `${METHOD_WORD[j.method] ?? j.method}: side ${j.side} of ${ps[j.piece].name} to side ${j.toSide} of ${ps[j.to].name}` : '';
  }
  const js = P.joins ?? [];
  const sewn = graph.sewing?.parts.find((s) => s.piece === id);
  if (sewn) return `sewn to ${ps[sewn.to].name}`;
  if (!js.length) return graph.sewing?.parts.some((s) => s.to === id) ? 'the other parts are sewn to it' : '';
  const pts = js.filter((j) => j.point !== undefined);
  if (pts.length) return `joined at point${pts.length > 1 ? 's' : ''} ${pts.map((j) => j.point).join(', ')} (to ${pts.map((j) => ps[j.to].name).join(', ')})`;
  const sides = js.map((j) => j.side);
  const list = sides.length === 1 ? `side ${sides[0]}` : `sides ${sides.slice(0, -1).join(', ')} and ${sides[sides.length - 1]}`;
  return `joined on ${list} (to ${js.map((j) => `${ps[j.to].name} side ${j.toSide}`).join(', ')})`;
}

/** "Motif 5 of 12 — Square, joined on sides 1 and 4" */
export function pieceHeader(graph: Graph, id: number): string {
  const ps = piecesOf(graph);
  const P = ps[id];
  if (!P) return '';
  const same = ps.filter((p) => p.role === P.role);
  const k = same.indexOf(P) + 1;
  const of = P.role === 'piece' ? ` (${k} of ${same.length})` : '';
  const def = P.def && P.def !== P.name ? ` — ${P.def}` : '';
  const j = joinWords(graph, id);
  return `${P.name}${of}${def}${j ? `, ${j}` : ''}`;
}

/** Per-piece summary for the Pieces panel. */
export function pieceSummary(graph: Graph): PieceSummary[] {
  return piecesOf(graph).map((P) => {
    let stitches = 0, joinNodes = 0;
    if (P.firstNode >= 0) for (let i = P.firstNode; i <= P.lastNode; i++) {
      const n = graph.nodes[i];
      if (nodeCounts(n)) stitches++;
      if (n.into.some((a) => pieceOfAnchor(graph, a) !== P.id)) joinNodes++;
    }
    const s: PieceSummary = {
      id: P.id, name: P.name, role: P.role, stitches, nodes: P.firstNode >= 0 ? P.lastNode - P.firstNode + 1 : 0,
      rounds: P.lastRound - P.firstRound + 1, joins: joinWords(graph, P.id), joinNodes,
    };
    if (P.def) s.def = P.def;
    const same = sameAsOf(graph, P.id);
    if (same !== undefined) s.sameAs = same;
    return s;
  });
}

/**
 * Piece-aware progress through the rounds of a pattern, for viewers: "Motif 3 of 9 · Rnd 2 of 5"
 * ("Seam 2 of 4 · Seam", "Border · Rnd 1 of 3"; a piece not numbered like the others: "Filler (3 of
 * 3) · Row 2 of 3"); a single-piece pattern "Rnd 2 of 47".
 */
export function roundProgressLabel(graph: Graph, r: number): string {
  const R = graph.rounds[Math.max(0, Math.min(graph.rounds.length - 1, r))];
  if (!R) return '';
  const P = graph.pieces?.[R.piece ?? 0];
  if (!P) return `${R.label} of ${graph.rounds.length}`;
  const same = graph.pieces!.filter((p) => p.role === P.role);
  const stem = (name: string) => name.replace(/\s*\d+$/, '');
  const numbered = /\s\d+$/.test(P.name) && same.every((p) => /\s\d+$/.test(p.name) && stem(p.name) === stem(P.name));
  const head = same.length < 2 ? P.name : numbered ? `${P.name} of ${same.length}` : `${P.name} (${same.indexOf(P) + 1} of ${same.length})`;
  const nRounds = P.lastRound - P.firstRound + 1;
  return nRounds > 1 ? `${head} · ${R.label} of ${nRounds}` : `${head} · ${R.label}`;
}
