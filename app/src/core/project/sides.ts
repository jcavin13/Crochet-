/**
 * Sides and corners of a piece (spec/project.md 2), from the graph alone.
 *
 *  - A polygon worked in the round (declared `shape:` or detected, spec/flatness.md) has sides
 *    1..n on its last round: side k runs from corner k to corner k+1 in working order; corner 1 is
 *    the first corner group at or after the start of the last round. A corner target is the chain
 *    space inside the corner group (the middle one if several), else its middle stitch (the later
 *    of the two middle ones) — the rule of border corners (notation.md 3.9). A corner that is a
 *    bare chain arc between two sides (guided detection, spec/flatness.md) has the arc's chain
 *    space as its target; the stitches either side of it are side targets.
 *  - A circle has one side: the whole last round. It also has 12 touch points (every 30°): point k
 *    is the target at index round((k − 1)·m / 12) of its last round (m targets), for joins at points.
 *  - A piece worked in rows has the perimeter of notation.md 3.9: last row (turned), row ends,
 *    foundation, row ends; its corners are the ends of the top and of the bottom, so a rectangle
 *    has 4 sides. A half / quarter motif (`shape: half hexagon`) also has the corner groups of its
 *    last row as corners; its cut edge (the row ends, the ring in the middle) is a side like any
 *    other (a quarter square's cut edge turns 90° at the ring: two sides).
 *
 * Each side lists its targets in working (perimeter) order, corners included at both ends and
 * flagged `corner`, with global ids.
 *
 * Orientation (which way round the sides are numbered, seen from the piece's right side): a piece
 * worked in rounds numbers its sides in the working order of its last round — counter-clockwise
 * (+1) when that round is worked with the right side facing, as every round is unless turned. A
 * piece worked in rows numbers them along its perimeter, which runs across the top AGAINST the last
 * row (the way the next row would go): clockwise (−1) when the last row is a right-side row (Row 1,
 * 3, 5 … of a piece whose rows are all turned), counter-clockwise when it is a wrong-side row. Rows
 * and rounds are right-side from the first one on; every turned round / row flips the side facing.
 * Two joined sides face each other with both pieces right side up: when the two pieces number their
 * sides the same way round, target i of one meets target m − 1 − i of the other; when they number
 * them opposite ways round, target i meets target i (`facing`).
 */
import { detectPolygon, cornerGroups } from '../flatness/corners';
import { buildTargets, entryAnchor, nodeCounts, perimeterTargets, type Entry } from '../graph/targets';
import type { Anchor, Graph } from '../graph/types';
import { piecesOf, pieceView, viewAnchorToGlobal, type PieceView } from './pieces';

export type SideTargetKind = Entry['kind'];

export interface Side {
  /** 1-based */
  index: number;
  /** targets in working order, both corners included (flagged `corner`); global ids */
  entries: Entry[];
  /** 'side' (polygon), 'round' (circle), 'top' / 'rowEnds' / 'foundation' (rows), 'cut' (a half motif's cut edge) */
  kind: 'side' | 'round' | 'top' | 'rowEnds' | 'foundation' | 'cut' | 'full';
  /** stitch-like targets (stitches, row ends, foundation chains) between the corners */
  interiorPoints: number;
  /** chain spaces between the corners */
  interiorSpaces: number;
  /** chains of those spaces, and of the corner spaces */
  chains: number;
  /** has chain spaces between its corners (a granny-style side) */
  spaced: boolean;
  /**
   * For each entry that is a chain space: the global node ids of its chains as the piece was
   * worked — a corner split by a join-as-you-go slip stitch lists its chains and that slip stitch
   * (which took the place of a chain). Seams work into the chains of the spaces between the corners.
   */
  chainNodes: (number[] | undefined)[];
  /** +1: the piece numbers its sides counter-clockwise seen from its right side; −1 clockwise (see the module comment) */
  orientation: 1 | -1;
  /** the entries run against the working order of the round they are on (the top of a piece in rows) */
  against?: boolean;
  /**
   * The picots of the side's round that lie on this side (pieces worked in rounds), in working
   * order: each with the index into `entries` it follows (a picot sits on the stitch before it).
   * Join points of `joining … at picots` (spec/project.md 4). Global ids, as `entries`.
   */
  picots?: { entry: Entry; after: number }[];
}

export interface PieceSides {
  piece: number;
  /** how the sides were found */
  shape: 'polygon' | 'circle' | 'rows' | 'none';
  /** polygon corners (n-gon), 0 for a circle */
  n: number;
  sides: Side[];
  /** interior angle (degrees) at corner k (index k − 1); corner k is where side k starts */
  angles: number[];
  /** global index of the round the sides are on */
  round: number;
  /** circles: entry index (into sides[0].entries) of each of the 12 touch points */
  points?: number[];
  /** declared or detected outline in words ("square", "half hexagon", "rectangle", "circle") */
  name: string;
  /** +1: sides numbered counter-clockwise seen from the right side, −1 clockwise (see the module comment) */
  orientation: 1 | -1;
}

export const CIRCLE_POINTS = 12;

const CACHE = new WeakMap<Graph, Map<number, PieceSides>>();

const WORDS: Record<number, string> = { 3: 'triangle', 4: 'square', 5: 'pentagon', 6: 'hexagon', 7: 'heptagon', 8: 'octagon' };
const shapeName = (n: number) => WORDS[n] ?? `${n}-gon`;

/** Sides of piece `pieceId` (0 for a single-piece graph). Cached per graph object. */
export function sidesOf(graph: Graph, pieceId: number): PieceSides {
  let m = CACHE.get(graph);
  if (!m) { m = new Map(); CACHE.set(graph, m); }
  const hit = m.get(pieceId);
  if (hit) return hit;
  const s = computeSides(graph, pieceId);
  m.set(pieceId, s);
  return s;
}

/** Interior angle of a regular n-gon, degrees. */
export const polygonAngle = (n: number) => (180 * (n - 2)) / n;

function toGlobal(v: PieceView, e: Entry): Entry {
  const a = viewAnchorToGlobal(v, entryAnchor(e));
  const extra: { corner?: boolean; side?: number } = {};
  if (e.corner) extra.corner = true;
  if ('space' in a) return { kind: 'space', space: a.space, ...extra };
  switch (e.kind) {
    case 'picot': return { kind: 'picot', node: a.node };
    case 'rowEnd': return { kind: 'rowEnd', node: a.node, row: v.rounds[e.row], ...extra };
    case 'base': return { kind: 'base', node: a.node, ...extra };
    case 'space': return { kind: 'join', node: a.node, ...extra };
    default: return { kind: 'stitch', node: a.node, ...extra };
  }
}

/** The corner target of a corner group of round k: its chain space (middle one), else its middle stitch. */
function cornerTarget(g: Graph, k: number, ids: number[], list: Entry[]): number {
  const lo = ids[0], hi = ids[ids.length - 1];
  // an arc corner (a bare chain arc between two sides, corners.ts `guidedArcs`): the arc itself
  const arc = g.spaces.find((s) => s.round === k && s.kind === 'chsp' && s.chains.length === ids.length && s.chains[0] === lo && s.chains[s.chains.length - 1] === hi);
  if (arc) return list.findIndex((e) => e.kind === 'space' && e.space === arc.id);
  const inside = g.spaces.filter((s) => s.round === k && s.kind === 'chsp' && s.chains.length > 0 && s.chains[0] > lo && s.chains[s.chains.length - 1] < hi);
  if (inside.length) {
    const sp = inside[Math.floor((inside.length - 1) / 2)].id;
    return list.findIndex((e) => e.kind === 'space' && e.space === sp);
  }
  const counting = ids.filter((id) => list.some((e) => e.kind === 'stitch' && e.node === id));
  const mid = counting[Math.floor(counting.length / 2)] ?? ids[Math.floor(ids.length / 2)];
  return list.findIndex((e) => e.kind === 'stitch' && e.node === mid);
}

function makeSide(index: number, entries: Entry[], kind: Side['kind'], g: Graph | undefined, chainNodes: (number[] | undefined)[], orientation: 1 | -1 = 1, against = false): Side {
  let interiorPoints = 0, interiorSpaces = 0, chains = 0;
  entries.forEach((e, i) => {
    const inner = i > 0 && i < entries.length - 1;
    if (e.kind === 'space') {
      if (inner) interiorSpaces++;
      chains += g?.spaces[e.space]?.chains.length ?? 0;
    } else if (inner) interiorPoints++;
  });
  const out: Side = { index, entries, kind, interiorPoints, interiorSpaces, chains, spaced: interiorSpaces > 0, chainNodes, orientation };
  if (against) out.against = true;
  return out;
}

/**
 * Direction of round k's working order seen from the piece's right side: +1 counter-clockwise.
 * The first round / row is right-side (+1); every turned round or row flips it (a round worked
 * round rows is turned: it starts across the top the way the next row would go). A round of
 * reverse sc (`reversed`, notation.md 3.14) travels the way a turned round would, without turning:
 * it flips the direction too (nothing is worked onto it, so it is always the last).
 */
export function roundDirection(g: Graph, k: number): 1 | -1 {
  let dir: 1 | -1 = 1;
  let started = false;
  for (let r = 0; r <= k && r < g.rounds.length; r++) {
    const R = g.rounds[r];
    if (R.kind === 'foundation') continue;
    if (started && (R.turned || R.reversed)) dir = (-dir) as 1 | -1;
    started = true;
  }
  return dir;
}

/** Split a cyclic list at corner positions into sides (corner k at `at[k]`, both ends included). */
function splitCyclic(list: Entry[], at: number[]): Entry[][] {
  const sorted = [...new Set(at)].filter((i) => i >= 0).sort((a, b) => a - b);
  const out: Entry[][] = [];
  const L = list.length;
  for (let k = 0; k < sorted.length; k++) {
    const a = sorted[k], b = sorted[(k + 1) % sorted.length];
    const seg: Entry[] = [];
    let i = a;
    for (let guard = 0; guard <= L; guard++) {
      seg.push(list[i]);
      if (i === b && seg.length > 1) break;
      i = (i + 1) % L;
      if (sorted.length === 1 && i === a) { seg.push(list[a]); break; }
    }
    out.push(seg);
  }
  return out;
}

function computeSides(graph: Graph, pieceId: number): PieceSides {
  const P = piecesOf(graph)[pieceId];
  const empty: PieceSides = { piece: pieceId, shape: 'none', n: 0, sides: [], angles: [], round: -1, name: 'none', orientation: 1 };
  if (!P || P.role !== 'piece' || P.firstNode < 0) return empty;
  const v = pieceView(graph, pieceId);
  const g = v.graph;
  const last = g.rounds.length - 1;
  if (last < 0) return empty;
  const R = g.rounds[last];
  const round = v.rounds[last];
  const glob = (e: Entry) => toGlobal(v, e);
  const chainsOf = (seg: Entry[]) => seg.map((e) => (e.kind === 'space' ? g.spaces[e.space].chains.map((l) => v.nodes[l]) : undefined));
  const flag = (e: Entry, corner: boolean): Entry => {
    const o = { ...e };
    if (corner) o.corner = true; else delete o.corner;
    return o;
  };

  if (R.kind === 'row') {
    const list = perimeterTargets(g.nodes, g.spaces, g.rounds, last);
    const corners: number[] = [];
    list.forEach((e, i) => { if (e.corner) corners.push(i); });
    const part = P.shape?.part;
    const n = P.shape?.n ?? 4;
    const orientation = (-roundDirection(g, last)) as 1 | -1;
    if (part) {
      // the vertices along the top: a half n-gon has n/2 full sides (n/2 − 1 corners between them),
      // a quarter square one (none); they are the last row's corner groups, else carried up from the
      // nearest row below that has them (a plain sc edge row)
      const top = list.filter((e) => e.side === 0);
      const want = part === 'half' ? Math.max(0, Math.round(n / 2) - 1) : 0;
      for (const k of partCorners(g, last, want, top)) corners.push(list.indexOf(top[k]));
      if (part === 'quarter') {
        // the cut edge turns at the ring: the row end of row 1 on the first side is a corner
        let k = -1;
        list.forEach((e, i) => { if (e.side === 1) k = i; });
        if (k >= 0) corners.push(k);
      }
    }
    const cs = [...new Set(corners)].sort((a, b) => a - b);
    if (cs.length < 2) return empty;
    const segs = splitCyclic(list, cs);
    const sides = segs.map((seg, i) => {
      const kinds = new Set(seg.slice(1, -1).map((e) => e.side));
      const kind: Side['kind'] = part
        ? (seg.slice(1, -1).every((e) => e.side === 0) ? 'full' : 'cut')
        : kinds.has(0) ? 'top' : kinds.has(2) ? 'foundation' : 'rowEnds';
      const entries = seg.map((e, j) => flag(glob(e), j === 0 || j === seg.length - 1));
      return makeSide(i + 1, entries, kind, graph, chainsOf(seg), orientation, true);
    });
    // angles: a rectangle's corners are 90°; a half n-gon: the vertices along the top have the
    // n-gon's angle, the cut ends half of it; a quarter square: 45° at the ends, 90° at the ring
    const angles = cs.map((idx) => {
      if (!part) return 90;
      const e = list[idx];
      const interior = polygonAngle(n);
      const topIdx = list.filter((x) => x.side === 0);
      if (e.side === 0 && e !== topIdx[0] && e !== topIdx[topIdx.length - 1]) return interior;
      if (e.side === 0) return interior / 2;
      return 90; // the quarter's centre
    });
    return { piece: pieceId, shape: 'rows', n: cs.length, sides, angles, round, name: part ? `${part} ${shapeName(n)}` : 'rectangle', orientation };
  }

  const list = buildTargets(g.nodes, g.spaces, last, R.first, R.last, false, R.kind);
  if (!list.length) return empty;
  const orientation = roundDirection(g, last);
  const declaredCircle = P.shape && P.shape.n === 0;
  const info = declaredCircle ? null : detectPolygon(g);
  let groups = info?.groups.get(last);
  if (info && !groups) groups = carriedCorners(g, info.groups, info.n, last) ?? undefined;
  if (info && groups && groups.length === info.n) {
    const at = groups.map((ids) => cornerTarget(g, last, ids, list)).filter((k) => k >= 0).sort((a, b) => a - b);
    if (at.length === info.n) {
      const segs = splitCyclic(list, at);
      const sides = segs.map((seg, i) => makeSide(i + 1, seg.map((e, j) => flag(glob(e), j === 0 || j === seg.length - 1)), 'side', graph, chainsOf(seg), orientation));
      attachPicots(g, last, list, at, sides, glob);
      return { piece: pieceId, shape: 'polygon', n: info.n, sides, angles: at.map(() => polygonAngle(info.n)), round, name: shapeName(info.n), orientation };
    }
  }
  // a circle: one side, the whole round; 12 touch points
  const entries = list.map((e) => flag(glob(e), false));
  const m = entries.length;
  const points = Array.from({ length: CIRCLE_POINTS }, (_, k) => Math.round((k * m) / CIRCLE_POINTS) % m);
  const circle = makeSide(1, entries, 'round', graph, chainsOf(list), orientation);
  attachPicots(g, last, list, null, [circle], glob);
  return { piece: pieceId, shape: 'circle', n: 0, sides: [circle], angles: [], round, points, name: 'circle', orientation };
}

/**
 * The picots of round `last` on each side (`Side.picots`): a picot belongs to the side on which
 * the target before it lies (the target after it, for a picot before the first target of a side
 * that starts the round); `at` are the sides' first targets (sorted), null for a circle.
 */
function attachPicots(g: Graph, last: number, list: Entry[], at: number[] | null, sides: Side[], glob: (e: Entry) => Entry): void {
  const R = g.rounds[last];
  const withP = buildTargets(g.nodes, g.spaces, last, R.first, R.last, true, R.kind);
  if (withP.length === list.length) return;
  const L = list.length;
  let prev = L - 1;
  for (const e of withP) {
    if (e.kind !== 'picot') { prev = (prev + 1) % L; continue; }
    let k = 0, after = prev;
    if (at) {
      // the side whose stretch [at[k], at[k+1]) holds `prev` (cyclic)
      k = at.length - 1;
      for (let s = 0; s < at.length; s++) if (prev >= at[s]) k = s;
      after = (prev - at[k] + L) % L;
    }
    (sides[k].picots ??= []).push({ entry: glob(e), after });
  }
  // a side that wraps round the start of the round met its picots after the start first
  for (const sd of sides) sd.picots?.sort((a, b) => a.after - b.after);
}

/**
 * Corners of a round without corner groups (a plain edge round "sc in each st, sc in the corner
 * sp"): carried up from the last round that has them — each corner of round k is what round k+1
 * worked into round k's corner target (its chain space or middle stitch).
 */
function carriedCorners(g: Graph, groups: Map<number, number[][]>, n: number, last: number): number[][] | null {
  let k = -1;
  for (const [r, gs] of groups) if (r < last && gs.length === n && r > k) k = r;
  if (k < 0) return null;
  return carryUp(g, groups.get(k)!, k, last);
}

/** Carry corner groups of round k up to round `last` (each corner: what the next round worked into it). */
function carryUp(g: Graph, start: number[][], k: number, last: number): number[][] | null {
  let cur = start;
  for (let r = k; r < last; r++) {
    const R = g.rounds[r];
    const list = buildTargets(g.nodes, g.spaces, r, R.first, R.last, false, R.kind);
    const keys = cur.map((ids) => {
      const t = cornerTarget(g, r, ids, list);
      return t >= 0 ? (list[t].kind === 'space' ? `s${(list[t] as { space: number }).space}` : `n${(list[t] as { node: number }).node}`) : '';
    });
    const N = g.rounds[r + 1];
    const next: number[][] = keys.map(() => []);
    for (let id = N.first; id >= 0 && id <= N.last; id++) {
      const node = g.nodes[id];
      if (node.type === 'slst' || node.type === 'ch' || !node.into.length) continue;
      const a = node.into[0];
      const key = 'space' in a ? `s${a.space}` : `n${a.node}`;
      const j = keys.indexOf(key);
      if (j >= 0) next[j].push(id);
    }
    if (next.some((x) => !x.length)) return null;
    cur = next;
  }
  return cur;
}

/**
 * Interior corners of the last row of a half / quarter motif (`want` of them, between its full
 * sides), as indices into `top` (the last row's targets in perimeter order): the row's corner groups
 * away from its two cut ends; a row without them (a plain sc edge) carries them up from the nearest
 * row below that has `want` (each corner: what the next row worked into the corner target). More
 * groups than wanted: those nearest the even split of the row.
 */
function partCorners(g: Graph, last: number, want: number, top: Entry[]): number[] {
  if (want <= 0 || top.length < 3) return [];
  const interiorGroups = (k: number): number[][] => {
    const R = g.rounds[k];
    const counting: number[] = [];
    for (let id = R.first; id >= 0 && id <= R.last; id++) if (nodeCounts(g.nodes[id])) counting.push(id);
    if (!counting.length) return [];
    const ends = new Set([counting[0], counting[counting.length - 1]]);
    const gs = cornerGroups(g, k).filter((ids) => !ids.some((id) => ends.has(id)));
    if (gs.length <= want) return gs;
    // too many: the `want` groups nearest the even split of the row
    const pos = new Map(counting.map((id, i) => [id, i] as [number, number]));
    const at = (ids: number[]) => ((pos.get(ids[0]) ?? 0) + (pos.get(ids[ids.length - 1]) ?? 0)) / 2;
    const picked: number[][] = [];
    for (let j = 1; j <= want; j++) {
      const ideal = (j * (counting.length - 1)) / (want + 1);
      let best: number[] | undefined, bd = Infinity;
      for (const x of gs) { if (picked.includes(x)) continue; const d = Math.abs(at(x) - ideal); if (d < bd) { bd = d; best = x; } }
      if (best) picked.push(best);
    }
    return picked.sort((a, b) => a[0] - b[0]);
  };
  let groups: number[][] | null = null;
  for (let k = last; k >= 0 && !groups; k--) {
    if (g.rounds[k].kind !== 'row') break;
    const gs = interiorGroups(k);
    if (gs.length === want) groups = k === last ? gs : carryUp(g, gs, k, last);
  }
  if (!groups) return [];
  const out: number[] = [];
  for (const ids of groups) {
    const k = cornerTarget(g, last, ids, top);
    if (k > 0 && k < top.length - 1) out.push(k);
  }
  return out;
}

/**
 * The facing list of side `nb` for a side of a piece numbered `own` way round (+1 counter-clockwise,
 * −1 clockwise; module comment): facing index i meets the other side's target i. The two sides run
 * opposite ways along the shared edge when both pieces number their sides the same way round (the
 * list is `nb` reversed), the same way when they number them opposite ways round (`nb` as it is).
 */
export function facing(nb: Side, own: 1 | -1 = 1): Entry[] {
  return nb.orientation === own ? nb.entries.slice().reverse() : nb.entries.slice();
}

/**
 * A side's targets with its picots in place (each right after the target it follows), in the
 * side's own order — the list explicit joins walk (`sl st in 2nd picot of it`).
 */
export function entriesWithPicots(side: Side): Entry[] {
  if (!side.picots?.length) return side.entries.slice();
  const out: Entry[] = [];
  side.entries.forEach((e, i) => {
    out.push(e);
    for (const p of side.picots!) if (p.after === i) out.push(p.entry);
  });
  return out;
}

/** `facing` with the side's picots in place (explicit joins and `joining … at picots`). */
export function facingWithPicots(nb: Side, own: 1 | -1 = 1): Entry[] {
  const l = entriesWithPicots(nb);
  return nb.orientation === own ? l.reverse() : l;
}

/**
 * A side's seam points in its own order (spec/project.md 4): each corner is ONE point (a seam
 * stitch into the corner space, or the corner stitch — whatever the corner is made of), then every
 * stitch-like target and every chain of a chain space between the corners. A space's chains are
 * listed along the side: in working order, reversed on a side that runs against its round's
 * working order (the top of a piece in rows).
 */
export function seamPoints(graph: Graph, side: Side): Anchor[] {
  const out: Anchor[] = [];
  const last = side.entries.length - 1;
  side.entries.forEach((e, i) => {
    if (e.kind === 'space' && i > 0 && i < last) {
      const cs = (side.chainNodes[i] ?? graph.spaces[e.space]?.chains ?? []).slice();
      if (side.against) cs.reverse();
      for (const c of cs) out.push({ node: c });
    } else out.push(entryAnchor(e));
  });
  return out;
}

/** "15 stitches and 4 chain spaces" — what a side offers, for messages. */
export function sideWords(side: Side): string {
  const pts = side.entries.filter((e) => e.kind !== 'space').length;
  const sps = side.entries.length - pts;
  const parts: string[] = [];
  if (pts) parts.push(`${pts} stitch${pts === 1 ? '' : 'es'}`);
  if (sps) parts.push(`${sps} chain space${sps === 1 ? '' : 's'}`);
  return parts.join(' and ') || 'no targets';
}
