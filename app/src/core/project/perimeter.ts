/**
 * The perimeter of an assembly (spec/project.md 3, "border:"): the free (unjoined) sides of the
 * pieces, walked in working order, starting with the first free side (of the first piece that has
 * one) that follows another free side of the same piece — the walk starts at an outward corner, so
 * a decrease over an inner corner always has targets on both sides — else the first free side.
 *
 * At the end of a free side the walk turns round the vertex: the next side of the same piece if
 * it is free, else across the join to the neighbour's next side (side t of Q joined to side u of
 * R: the vertex where Q's side t starts is where R's side u ends, so the walk continues with R's
 * side u + 1), and so on until a free side. The pieces' interior angles at the vertex (regular
 * n-gon 180(n−2)/n, rectangle 90, half / quarter motifs per sides.ts) add up to the outline's
 * angle there: under 180° an outward corner (`corner`), 180° a straight junction, over 180° an
 * inward corner (`inner corner`, a honeycomb edge).
 *
 * Entries: each free side's targets, a corner shared by two free sides of one piece once. Where
 * the walk crosses to another piece, the two pieces' corner targets are ordinary targets and the
 * join stitch between them (the slip stitch or seam stitch worked into one of those corners) is a
 * `join` entry between them. Outward corners flag the corner target (or, at a junction, the join);
 * inward corners flag the join (or, without one, the next piece's corner) as `inner`.
 */
import { anchorId, entryAnchor, type Entry } from '../graph/targets';
import type { Graph, PieceJoin } from '../graph/types';
import { joinsOf, piecesOf } from './pieces';
import { sidesOf } from './sides';

export interface PerimeterVertex {
  /** index into the entries of the corner / join flagged at this vertex (or of the junction) */
  at: number;
  /** sum of the interior angles of the pieces meeting there, degrees */
  angle: number;
  kind: 'corner' | 'inner' | 'straight';
  pieces: number[];
}

export interface Perimeter {
  entries: Entry[];
  vertices: PerimeterVertex[];
  /** the free sides in walk order */
  sides: { piece: number; side: number; from: number; to: number }[];
  /** problems (a piece that has no sides, a walk that does not close) */
  problems: string[];
}

/** Joined side pairs of a project, both ways: "piece:side" → the other piece and side. */
export function joinedSides(graph: Graph): Map<string, { to: number; toSide: number; join: PieceJoin }> {
  const m = new Map<string, { to: number; toSide: number; join: PieceJoin }>();
  for (const P of piecesOf(graph)) for (const j of P.joins ?? []) {
    if (j.point !== undefined) continue;
    m.set(`${j.piece}:${j.side}`, { to: j.to, toSide: j.toSide, join: j });
    m.set(`${j.to}:${j.toSide}`, { to: j.piece, toSide: j.side, join: j });
  }
  return m;
}

/** Walk the perimeter of the pieces (role 'piece') of a project. */
export function assemblyPerimeter(graph: Graph): Perimeter {
  const pieces = piecesOf(graph).filter((p) => p.role === 'piece');
  const problems: string[] = [];
  const joined = joinedSides(graph);
  const sides = new Map(pieces.map((p) => [p.id, sidesOf(graph, p.id)]));
  const out: Perimeter = { entries: [], vertices: [], sides: [], problems };
  // the walk starts with a free side that follows another free side of the same piece (so the
  // round starts and ends at an outward corner of one piece, never at a join — a decrease over an
  // inner corner needs targets on both sides of it), else with the first free side
  let start: { piece: number; side: number } | undefined;
  let fallback: { piece: number; side: number } | undefined;
  for (const p of pieces) {
    const S = sides.get(p.id)!;
    if (S.shape === 'circle' || S.shape === 'none') { problems.push(`${p.name} has no straight sides (${S.name}): a border round it needs touch-point geometry, which v0.1 does not have.`); continue; }
    const isFree = (k: number) => !joined.has(`${p.id}:${k}`);
    const free = S.sides.find((s) => isFree(s.index));
    if (free && !fallback) fallback = { piece: p.id, side: free.index };
    const after = S.sides.find((s) => isFree(s.index) && isFree(((s.index - 2 + S.sides.length) % S.sides.length) + 1));
    if (after && !start) start = { piece: p.id, side: after.index };
  }
  start = start ?? fallback;
  if (problems.length) return out;
  if (!start) { problems.push('every side of every piece is joined: there is no outline to work round.'); return out; }
  const nSides = (p: number) => sides.get(p)!.sides.length;
  const angleAt = (p: number, corner: number) => sides.get(p)!.angles[(corner - 1 + nSides(p)) % nSides(p)] ?? 90;
  const joinNodes = new Map<string, number>(); // anchor id of a corner → the first join node worked into it
  for (const g of joinsOf(graph)) for (const id of g.nodes) for (const a of graph.nodes[id].into) {
    const k = anchorId(a);
    if (!joinNodes.has(k)) joinNodes.set(k, id);
  }
  // 1. the walk: free sides and the vertex after each
  const total = pieces.reduce((a, p) => a + nSides(p.id), 0);
  const walk: { piece: number; side: number; angle: number; kind: PerimeterVertex['kind']; crossed: boolean; around: number[]; join?: number }[] = [];
  let cur = start;
  for (let guard = 0; ; guard++) {
    if (guard > total) { problems.push('the outline does not close (check the joins).'); return out; }
    const side = sides.get(cur.piece)!.sides[cur.side - 1];
    let p = cur.piece;
    let s = (cur.side % nSides(p)) + 1;
    let angle = angleAt(p, s);
    const around = [p];
    const corners = [entryAnchor(side.entries[side.entries.length - 1])];
    for (let k = 0; k <= total && joined.has(`${p}:${s}`); k++) {
      const j = joined.get(`${p}:${s}`)!;
      corners.push(entryAnchor(sides.get(p)!.sides[s - 1].entries[0]));
      const R = sides.get(j.to)!.sides[j.toSide - 1];
      corners.push(entryAnchor(R.entries[R.entries.length - 1]));
      p = j.to;
      s = (j.toSide % nSides(p)) + 1;
      angle += angleAt(p, s);
      around.push(p);
    }
    const crossed = around.length > 1;
    let join: number | undefined;
    if (crossed) for (const a of corners) { const id = joinNodes.get(anchorId(a)); if (id !== undefined && (join === undefined || id < join)) join = id; }
    walk.push({ piece: cur.piece, side: cur.side, angle, kind: angle < 179 ? 'corner' : angle > 181 ? 'inner' : 'straight', crossed, around, join });
    cur = { piece: p, side: s };
    if (cur.piece === start.piece && cur.side === start.side) break;
  }
  // 2. the entries
  const strip = (e: Entry): Entry => { const o = { ...e }; delete o.corner; delete o.inner; return o; };
  const firstOf: number[] = [];
  const flags: { step: number; at?: number; next?: number; kind: PerimeterVertex['kind'] }[] = [];
  walk.forEach((w, i) => {
    const es = sides.get(w.piece)!.sides[w.side - 1].entries.map(strip);
    const prev = walk[i - 1];
    if (prev && !prev.crossed) es.shift(); // the corner both sides share is already there
    firstOf.push(out.entries.length);
    const from = out.entries.length;
    out.entries.push(...es);
    out.sides.push({ piece: w.piece, side: w.side, from, to: out.entries.length - 1 });
    const closing = i === walk.length - 1;
    if (!w.crossed) {
      if (closing) {
        out.entries.pop(); // the first entry of the walk is this corner
        out.sides[i].to--;
        flags.push({ step: i, at: 0, kind: w.kind });
      } else flags.push({ step: i, at: out.entries.length - 1, kind: w.kind });
    } else if (w.join !== undefined) {
      out.entries.push({ kind: 'join', node: w.join });
      flags.push({ step: i, at: out.entries.length - 1, kind: w.kind });
    } else flags.push({ step: i, next: closing ? 0 : i + 1, kind: w.kind });
  });
  for (const f of flags) {
    const at = f.at ?? firstOf[f.next!];
    if (f.kind !== 'straight') out.entries[at] = { ...out.entries[at], corner: true, ...(f.kind === 'inner' ? { inner: true } : {}) };
    const w = walk[f.step];
    out.vertices.push({ at, angle: w.angle, kind: f.kind, pieces: w.around });
  }
  return out;
}
