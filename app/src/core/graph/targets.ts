/**
 * The target list of a finished round and the helpers that match units against it
 * (notation.md 3.3).
 *
 * A round exposes, in working order, every node that counts as a stitch (stitch target) and every
 * chain space it created (space target). Rings are not in the list (they are addressed with
 * `in ring`). The next round walks the list with a cursor; when that round is turned the list is
 * reversed first.
 */
import type { Unit } from '../notation/ast';
import { typeCounts } from '../notation/vocab';
import type { Anchor, Graph, Node, Round, RoundKind, Space } from './types';

/**
 * One entry of a target list. `corner` marks a corner of a border round's list (notation.md 3.9);
 * `side` is the side of the piece it lies on (perimeter lists: 0 top, 1 first side, 2 bottom,
 * 3 second side).
 */
export type Entry = (
  | { kind: 'stitch'; node: number }
  | { kind: 'space'; space: number }
  /** a row end: `node` is the edge stitch of the row on that side */
  | { kind: 'rowEnd'; node: number; row: number }
  /** an unused loop of the foundation chain */
  | { kind: 'base'; node: number }
  /**
   * the join between two pieces on an assembly's outline (spec/project.md 3): `node` is the join
   * stitch (a join-as-you-go slip stitch or a seam's end stitch)
   */
  | { kind: 'join'; node: number }
  /** a picot, worked into as a target (notation.md 3.13); only in lists built `withPicots` */
  | { kind: 'picot'; node: number }
) & EntryMarks;

interface EntryMarks {
  corner?: boolean;
  side?: number;
  /** an inward corner of an assembly's outline (also `corner`) */
  inner?: boolean;
}

/**
 * A slip stitch worked into something below its own round (not a join), as a target (`sc in next sl
 * st of Rnd 3`, notation.md 3.13). Only the compiler's lists of a round that names slip stitches
 * have such entries (`buildTargetsWithSlsts`); `Entry` (every other list) never does.
 */
export type SlstEntry = { kind: 'slst'; node: number } & EntryMarks;
/**
 * A ring made by closing a chain on itself (`ch 8, join to form ring` / `sl st in 8th ch from hook to
 * form ring`), as a target of a later round that names rings (`sc in next ring of Rnd 2`, notation.md
 * 3.13, N1). Only the compiler's lists of such a round have these entries; `Entry` never does.
 */
export type RingEntry = { kind: 'ring'; space: number } & EntryMarks;
/**
 * A knot stitch (`tag: 'knot'`, notation.md 3.15) as a target of a later round that names knots
 * (`sc in next knot`). Only the compiler's lists of such a round have these entries.
 */
export type KnotEntry = { kind: 'knot'; node: number } & EntryMarks;
/** An entry of any target list the compiler walks. */
export type TargetEntry = Entry | SlstEntry | RingEntry | KnotEntry;

/** Does this node count as a stitch (and so is a target for the next round)? (3.3 / 3.8) */
export function nodeCounts(n: Node): boolean {
  if (n.type === 'ch') return n.countsAs !== undefined;
  return typeCounts(n.type);
}

/**
 * Is slip stitch `n` of round `r` a target when a later round names slip stitches (`next sl st of
 * Rnd 3`, notation.md 3.13)? Those worked into something below their own round are (a slip stitch
 * into a point chain, travel slip stitches into the round below); joins and ring joins (anchored in
 * their own round), join-as-you-go and sewn stitches are not.
 */
export function slstIsTarget(nodes: readonly Node[], spaces: readonly Space[], n: Node, r: number): boolean {
  if (n.type !== 'slst' || n.joinAt !== undefined || n.tag === 'sewn' || !n.into.length) return false;
  return n.into.every((a) => ('node' in a ? nodes[a.node] !== undefined && nodes[a.node].round !== r : spaces[a.space] !== undefined && spaces[a.space].round !== r));
}

/**
 * Target list of round `r` in that round's working order. `withPicots`: the round's picots are
 * targets too (a round that works into picots, notation.md 3.13); without it the list is as in v0.1.
 */
export function buildTargets(nodes: readonly Node[], spaces: readonly Space[], r: number, first: number, last: number, withPicots = false, kind?: RoundKind): Entry[] {
  return buildTargetsWithSlsts(nodes, spaces, r, first, last, withPicots, false, false, false, kind) as Entry[];
}

/**
 * A stitch that covers a ring made on its own round's course (notation.md 3.4 N1, `space.mid`):
 * every leg in that ring. Such stitches lie round the ring, off the line of the row, and in a
 * **row** a later row's `next st` / `each st across` passes them over, as a crocheter reads "sc in
 * each st across" after a row of rings (3.4, "Stitches covering a ring made mid-round"); `Nth st of
 * next ring` / `each st of next ring` work into them explicitly. In a round (`kind` not `row`) they
 * stay targets, as before batch 7: the mandala designer's tatting-ring layer travels over them with
 * `sl st in next 8 sts` (`coversPassed`).
 */
export function coversPassed(kind: RoundKind | undefined): boolean {
  return kind === 'row';
}

export function isRingCover(n: Node, spaces: readonly Space[], r: number): boolean {
  if (!n.into.length) return false;
  for (const a of n.into) {
    if (!('space' in a)) return false;
    const s = spaces[a.space];
    if (!s || s.kind !== 'ring' || !s.mid || s.round !== r) return false;
  }
  return true;
}

/**
 * `buildTargets`, and with `withSlsts` the round's slip stitches worked into the round below as
 * entries too (a round that works into a slip stitch, notation.md 3.13).
 */
export function buildTargetsWithSlsts(nodes: readonly Node[], spaces: readonly Space[], r: number, first: number, last: number, withPicots: boolean, withSlsts: boolean, withRings = false, withKnots = false, kind?: RoundKind): TargetEntry[] {
  const items: { pos: number; e: TargetEntry }[] = [];
  const pass = coversPassed(kind);
  if (first >= 0) {
    for (let id = first; id <= last; id++) {
      if (nodeCounts(nodes[id]) && !(pass && isRingCover(nodes[id], spaces, r))) items.push({ pos: id, e: { kind: 'stitch', node: id } });
      else if (withKnots && nodes[id].tag === 'knot') items.push({ pos: id, e: { kind: 'knot', node: id } });
      else if (withPicots && nodes[id].type === 'picot') items.push({ pos: id, e: { kind: 'picot', node: id } });
      else if (withSlsts && slstIsTarget(nodes, spaces, nodes[id], r)) items.push({ pos: id, e: { kind: 'slst', node: id } });
    }
  }
  for (const s of spaces) {
    if (s.round === r && s.kind === 'chsp' && s.chains.length > 0) items.push({ pos: s.chains[0], e: { kind: 'space', space: s.id } });
    else if (withRings && s.round === r && s.kind === 'ring' && s.chains.length > 0) items.push({ pos: s.chains[0], e: { kind: 'ring', space: s.id } });
  }
  items.sort((a, b) => a.pos - b.pos);
  return items.map((x) => x.e);
}

/** Target list of round r of a finished graph (working order of that round). */
export function targetsOfGraphRound(g: Graph, r: number): Entry[] {
  const R = g.rounds[r];
  if (!R) return [];
  return buildTargets(g.nodes, g.spaces, r, R.first, R.last, false, R.kind);
}

/**
 * Does entry `e` satisfy `unit`? Chain units match only the foundation-chain entries of a border
 * round (otherwise chains are addressed through the chain cursor, see compile.ts).
 */
export function entryMatches(e: TargetEntry, unit: Unit, nodes: readonly Node[], spaces: readonly Space[]): boolean {
  switch (unit.kind) {
    case 'st':
    case 'any':
      return e.kind === 'stitch' || e.kind === 'base';
    case 'rowEnd':
      return e.kind === 'rowEnd';
    case 'corner':
      return !!e.corner && !e.inner;
    case 'innerCorner':
      return !!e.inner;
    case 'join':
      return e.kind === 'join';
    case 'all':
      return e.kind !== 'picot' && e.kind !== 'slst' && e.kind !== 'ring' && e.kind !== 'knot';
    case 'ring':
      return e.kind === 'ring';
    case 'knot':
      return e.kind === 'knot';
    case 'picot':
      return e.kind === 'picot' && (unit.chains === undefined || (nodes[e.node].chains ?? 3) === unit.chains);
    case 'stname': {
      // slip stitches are entries of their own (only in lists built `withSlsts`)
      if (unit.type === 'slst') return e.kind === 'slst';
      if (e.kind !== 'stitch') return false;
      const n = nodes[e.node];
      if (unit.type === 'cl') return n.tag === 'cluster';
      if (n.countsAs === unit.type) return true;
      // (a roll stitch is an hdc node, but "next hdc" does not mean it, notation.md 3.15)
      return n.type === unit.type && n.tag !== 'cluster' && n.tag !== 'roll';
    }
    case 'space':
      if (e.kind !== 'space') return false;
      return unit.chains === undefined || spaces[e.space].chains.length === unit.chains;
    case 'ch':
      return e.kind === 'base';
  }
}

/** The anchor a stitch worked into entry `e` gets. */
export function entryAnchor(e: TargetEntry): Anchor {
  switch (e.kind) {
    case 'stitch': return { node: e.node };
    case 'space': return { space: e.space };
    case 'rowEnd': return { node: e.node, part: 'side' };
    case 'base': return { node: e.node, part: 'base' };
    case 'join': return { node: e.node };
    case 'picot': return { node: e.node };
    case 'slst': return { node: e.node };
    case 'ring': return { space: e.space };
    case 'knot': return { node: e.node };
  }
}

/** Identity of an anchor ("n12", "n12:side", "n12~13" for the gap between 12 and 13, "s3"). */
export function anchorId(a: Anchor): string {
  return 'space' in a ? `s${a.space}` : a.part ? `n${a.node}:${a.part}` : a.between !== undefined ? `n${a.node}~${a.between}` : `n${a.node}`;
}

/* ---------------------------------------------------------------------------------------------
 * Border rounds (notation.md 3.9)
 *
 * A `Rnd` that follows `Row`s is worked around the piece. Its target list is the perimeter, in
 * working order from where the yarn is at the end of the last row:
 *   top     — the last row's targets, turned (as the next row would see them);
 *   side 1  — one row end per row, last row down to the first row of the row block;
 *   bottom  — the unused loops of the foundation chain (the chains under the first row);
 *   side 2  — one row end per row, first row up to the last row.
 * The first and last stitch of the top and of the bottom are the four corners.
 * Later rounds see an ordinary target list, but each corner group of the round before (the
 * stitches worked into one corner) marks a corner again: its chain space if it has one inside
 * the group, else its middle stitch.
 * ------------------------------------------------------------------------------------------- */

type RoundLike = Pick<Round, 'kind' | 'first' | 'last' | 'turned'>;

function edgesOf(nodes: readonly Node[], R: RoundLike): { start: number; end: number } | undefined {
  if (R.first < 0) return undefined;
  let start = -1, end = -1;
  for (let id = R.first; id <= R.last; id++) {
    if (nodeCounts(nodes[id])) {
      if (start < 0) start = id;
      end = id;
    }
  }
  return start < 0 ? undefined : { start, end };
}

/** Perimeter target list of the piece whose last row is round `lastRow` (see above). */
export function perimeterTargets(nodes: readonly Node[], spaces: readonly Space[], rounds: readonly RoundLike[], lastRow: number): Entry[] {
  let firstRow = lastRow;
  while (firstRow - 1 >= 0 && rounds[firstRow - 1].kind === 'row') firstRow--;
  const R = rounds[lastRow];
  // does row k run the same way as the last row? Each turned row between flips the direction; a
  // row worked without turning (`do not turn`, 3.14) does not (all rows turned: lastRow - k even)
  const same = (k: number) => {
    let flips = 0;
    for (let r = k + 1; r <= lastRow; r++) if (rounds[r].turned) flips++;
    return flips % 2 === 0;
  };
  const top: Entry[] = buildTargets(nodes, spaces, lastRow, R.first, R.last, false, R.kind).reverse().map((e) => ({ ...e, side: 0 }));
  const sideA: Entry[] = [];
  const sideB: Entry[] = [];
  for (let k = lastRow; k >= firstRow; k--) {
    const ed = edgesOf(nodes, rounds[k]);
    if (!ed) continue;
    sideA.push({ kind: 'rowEnd', node: same(k) ? ed.start : ed.end, row: k, side: 1 });
  }
  for (let k = firstRow; k <= lastRow; k++) {
    const ed = edgesOf(nodes, rounds[k]);
    if (!ed) continue;
    sideB.push({ kind: 'rowEnd', node: same(k) ? ed.end : ed.start, row: k, side: 3 });
  }
  // bottom: the stretch of foundation chain under the first row
  const bottom: Entry[] = [];
  const R1 = rounds[firstRow];
  if (R1.first >= 0) {
    const worked: number[] = [];
    for (let id = R1.first; id <= R1.last; id++) {
      const n = nodes[id];
      if (n.type === 'ch' && !n.countsAs) continue;
      for (const a of n.into) if ('node' in a && !a.part && nodes[a.node]?.type === 'ch' && !nodes[a.node].countsAs) worked.push(a.node);
    }
    if (worked.length) {
      const lo = Math.min(...worked), hi = Math.max(...worked);
      const ids: number[] = [];
      for (let id = lo; id <= hi; id++) if (nodes[id].type === 'ch') ids.push(id);
      // the first row was worked from worked[0] towards worked[last]
      const rowOrder = worked[0] > worked[worked.length - 1] ? ids.slice().reverse() : ids;
      const ed = edgesOf(nodes, R1);
      // side 1 meets the bottom at the first row's start when the first row runs as the last one
      const aHasStart = same(firstRow);
      const order = ed && aHasStart ? rowOrder : rowOrder.slice().reverse();
      for (const id of order) bottom.push({ kind: 'base', node: id, side: 2 });
    }
  }
  const markEnds = (xs: Entry[], ok: (e: Entry) => boolean) => {
    const idx = xs.map((e, i) => (ok(e) ? i : -1)).filter((i) => i >= 0);
    if (idx.length) {
      xs[idx[0]].corner = true;
      xs[idx[idx.length - 1]].corner = true;
    }
  };
  markEnds(top, (e) => e.kind === 'stitch');
  markEnds(bottom, () => true);
  return [...top, ...sideA, ...bottom, ...sideB];
}

/**
 * The row ends of one side of the block of rows ending with row `lastRow` (notation.md 3.15, "Row
 * ends of one side"): the side the yarn is on at the end of that row — 3.9's first side — from the
 * last row down to the first row of the block, as `rowEnd` entries (no `side` mark, no corners).
 */
export function sideRowEnds(nodes: readonly Node[], rounds: readonly RoundLike[], lastRow: number, from = 0): Entry[] {
  let firstRow = lastRow;
  while (firstRow - 1 >= from && rounds[firstRow - 1].kind === 'row') firstRow--;

  const out: Entry[] = [];
  let flips = 0;
  for (let k = lastRow; k >= firstRow; k--) {
    if (k < lastRow && rounds[k + 1].turned) flips++;
    const ed = edgesOf(nodes, rounds[k]);
    if (ed) out.push({ kind: 'rowEnd', node: flips % 2 === 0 ? ed.end : ed.start, row: k });
  }
  return out;
}

/**
 * Target list of round `r` (a border round) with its corners marked
: one per corner the round
 * worked into (`inputCorners`, the anchors of the corners of the list round r worked).
 */
export function cornerTargets(nodes: readonly Node[], spaces: readonly Space[], r: number, R: RoundLike, inputCorners: readonly Anchor[], innerKeys?: ReadonlySet<string>, inputList?: readonly Entry[]): Entry[] {
  const list = buildTargets(nodes, spaces, r, R.first, R.last, false, R.kind);
  if (R.first < 0) return list;
  const pos = new Map<string, number>();
  list.forEach((e, i) => pos.set(e.kind === 'space' ? `s${e.space}` : `n${(e as { node: number }).node}`, i));
  const inputKeys = inputList?.map((e) => anchorId(entryAnchor(e)));
  for (const c of inputCorners) {
    const key = anchorId(c);
    const group: number[] = [];
    for (let id = R.first; id <= R.last; id++) {
      const n = nodes[id];
      if (nodeCounts(n) && n.into.some((a) => anchorId(a) === key)) group.push(id);
    }
    if (!group.length && inputKeys) {
      // a corner nothing was worked into: a decrease over it (`sc2tog over inner corner`) took
      // its legs from the targets on either side — that decrease carries the corner on
      const k = inputKeys.indexOf(key);
      const a = inputKeys[k - 1], b = inputKeys[k + 1];
      if (k > 0 && a !== undefined && b !== undefined) {
        for (let id = R.first; id <= R.last; id++) {
          const n = nodes[id];
          if (nodeCounts(n) && n.into.some((x) => anchorId(x) === a) && n.into.some((x) => anchorId(x) === b)) { group.push(id); break; }
        }
      }
    }
    if (!group.length) continue;
    // a group split at the round's start / join seam (begun at the start, finished at the end, only
    // other stitches between) is one corner round the join, not the whole round (flatness v0.4.4,
    // audit 2 §7; corners.ts `groupSpans`): its chains are those round the join, its middle there
    const split = seamSplit(nodes, R, group);
    const lo = group[0], hi = group[group.length - 1];
    const inside = spaces.filter((s) => s.round === r && s.kind === 'chsp' && s.chains.length > 0 && (split
      ? (s.chains[0] > split.s2 && s.chains[s.chains.length - 1] <= R.last) || (s.chains[0] >= R.first && s.chains[s.chains.length - 1] < split.s1)
      : s.chains[0] > lo && s.chains[s.chains.length - 1] < hi));
    if (split) inside.sort((x, y) => (x.chains[0] < split.s2 ? x.chains[0] + R.last : x.chains[0]) - (y.chains[0] < split.s2 ? y.chains[0] + R.last : y.chains[0]));
    const order = split ? [...group.filter((id) => id >= split.s2), ...group.filter((id) => id <= split.s1)] : group;
    const k = inside.length ? pos.get(`s${inside[Math.floor((inside.length - 1) / 2)].id}`) : pos.get(`n${order[Math.floor(order.length / 2)]}`);
    if (k !== undefined) list[k] = innerKeys?.has(key) ? { ...list[k], corner: true, inner: true } : { ...list[k], corner: true };
  }
  return list;
}

/**
 * A corner group of round R split at the start / join seam: two runs of R's counting stitches with
 * only other nodes (chains, slip stitches, non-counting stitches) between them and none before the
 * first or after the last. Returns the second part's first node (s2) and the first part's last (s1).
 */
function seamSplit(nodes: readonly Node[], R: RoundLike, group: number[]): { s1: number; s2: number } | null {
  if (group.length < 2) return null;
  const inG = new Set(group);
  const other = (a: number, b: number) => { for (let id = a; id <= b; id++) { const n = nodes[id]; if (!inG.has(id) && nodeCounts(n) && n.type !== 'slst' && n.type !== 'ch') return true; } return false; };
  if (other(R.first, group[0] - 1) || other(group[group.length - 1] + 1, R.last)) return null;
  let cut = -1;
  for (let i = 0; i + 1 < group.length; i++) if (other(group[i] + 1, group[i + 1] - 1)) { if (cut >= 0) return null; cut = i; }
  return cut < 0 ? null : { s1: group[cut], s2: group[cut + 1] };
}

/**
 * For every round that is worked into a list with corners (a border round), that list, in the
 * order the round walked it. Rounds worked into an ordinary list are absent.
 */
export function borderLists(g: Graph): Map<number, Entry[]> {
  const out = new Map<number, Entry[]>();
  for (let r = 1; r < g.rounds.length; r++) {
    const prev = g.rounds[r - 1];
    const R = g.rounds[r];
    // a new piece starts a new yarn (spec/project.md 1): its first round is not worked round the piece before
    if (R.piece !== prev.piece) continue;
    let list: Entry[] | undefined;
    if (prev.kind === 'row' && R.kind === 'round') {
      list = perimeterTargets(g.nodes, g.spaces, g.rounds, r - 1);
    } else if (out.has(r - 1)) {
      const input = out.get(r - 1)!;
      const inCorners = input.filter((e) => e.corner).map(entryAnchor);
      const inner = new Set(input.filter((e) => e.inner).map((e) => anchorId(entryAnchor(e))));
      list = cornerTargets(g.nodes, g.spaces, r - 1, prev, inCorners, inner.size ? inner : undefined, input);
      // a round of reverse sc walks its list backwards too, without turning (notation.md 3.14)
      if (R.turned || R.reversed) list = list.slice().reverse();
    }
    if (list && list.some((e) => e.corner)) out.set(r, list);
  }
  return out;
}

const BORDER_CACHE = new WeakMap<Graph, Map<number, Entry[]>>();
/** `borderLists`, cached per graph object. */
export function borderListsCached(g: Graph): Map<number, Entry[]> {
  let m = BORDER_CACHE.get(g);
  if (!m) {
    m = borderLists(g);
    BORDER_CACHE.set(g, m);
  }
  return m;
}

/** Human description of a unit for messages: "stitch", "dc", "ch-3 sp", "chain". */
export function unitNoun(unit: Unit, usName: (t: string) => string): string {
  switch (unit.kind) {
    case 'st':
    case 'any':
      return 'stitch';
    case 'stname':
      return unit.type === 'cl' ? 'cluster' : usName(unit.type);
    case 'space':
      return unit.chains !== undefined ? `ch-${unit.chains} ${unit.word}` : unit.word === 'loop' ? 'loop' : 'space';
    case 'ch':
      return 'chain';
    case 'rowEnd':
      return 'row end';
    case 'corner':
      return 'corner';
    case 'innerCorner':
      return 'inner corner';
    case 'join':
      return 'join';
    case 'all':
      return 'stitch or space';
    case 'picot':
      return unit.chains !== undefined ? `ch-${unit.chains} picot` : 'picot';
    case 'ring':
      return 'ring';
    case 'knot':
      return 'knot';
  }
}

/**
 * Does round r meet the chains of a loop made in round s from their far end? Yes when the two rounds are
 * worked in opposite directions (physics.md §3): `turned` turns the work from that round on, `reversed`
 * (crab stitch) runs back for that round alone. Within one piece only.
 */
export function turnParity(g: Graph): (s: number, r: number) => boolean {
  const n: number[] = []; let k = 0;
  for (const R of g.rounds) { if (R.turned) k++; n.push(k + (R.reversed ? 1 : 0)); }
  return (s, r) => r > s && g.rounds[r].piece === g.rounds[s].piece && Math.abs(n[r] - n[s]) % 2 === 1;
}
