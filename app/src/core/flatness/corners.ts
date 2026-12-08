/**
 * Corner structure of a piece, from the graph alone (pure):
 *
 *  - `cornerGroups(graph, k)`: the corner groups of round k — the stitches worked into one place
 *    that make a corner: a group with a chain space inside it ("(3 dc, ch 2, 3 dc) in next ch-2 sp",
 *    "(cl, ch 3, cl) in sp") or, when the round has none, the largest groups of three or more
 *    stitches in one place ("3 sc in next st", "5 dc in sp") when every other group is smaller.
 *    Two stitches in one place (an increase) never make a corner.
 *  - `detectPolygon(graph)`: a piece worked from the centre is drawn as a polygon when its corners
 *    are unambiguous: n corner groups (3 ≤ n ≤ 8), evenly spaced, in at least two rounds, with
 *    sides between them, in the last round and in most rounds from the first cornered one on.
 *    Circles (increases spread or staggered, two per place), doilies (no sides between the groups),
 *    snowflakes (the last round is arms) and rosettes of loops (groups round, or worked into, a
 *    chain loop of `LOOP_CHAINS` or more: "(dc, ch 11, dc)" petals) stay circles.
 *  - `detectStadium(graph)`: a piece worked round both sides of a foundation chain.
 *  - Guided mode (`graph.shape`, the `shape:` header, notation.md 3.11): told n, the detector finds
 *    the n corners of every round as the best n-fold placement of the round's increase mass
 *    (`guidedPolygon`); `shape: circle` turns detection off. Without a declaration the rules above
 *    apply unchanged.
 */
import type { Anchor, Graph, Node } from '../graph';
import { anchorId, borderListsCached, nodeCounts } from '../graph/targets';

export interface PolygonInfo {
  n: number;
  /** First round drawn as a polygon. */
  from: number;
  /** Corner groups (node ids, working order) per round, for the rounds that have n of them. */
  groups: Map<number, number[][]>;
  /** a rectangle worked round a foundation chain (`detectStadiumRectangle`), not a regular n-gon */
  stadium?: boolean;
  /** found in guided mode, from the pattern's `shape:` declaration */
  declared?: boolean;
  /**
   * Guided mode: rounds whose corners do not stand out by increase mass (they continue the round
   * below's corners but grow no more than the sides) — plain rounds of an alternate-round scheme.
   */
  plain?: number[];
}

/** One anchor shared by every leg of a node (a cluster in one place counts), or null. */
function soleAnchor(n: Node): Anchor | null {
  if (!n.into.length) return null;
  const k = anchorId(n.into[0]);
  for (const a of n.into) if (anchorId(a) !== k) return null;
  return n.into[0];
}

/**
 * The stretches of working order a group of round k covers (rule v0.4.4, audit 2026-12-08 §4.1 c):
 * one [first, last] node id — or, for a group split at the round's start / join seam (begun at the
 * start of the round, "ch 3, 2 dc in same sp", and finished at its end, "3 dc in first sp, ch 2,
 * join"), two: from its second part to the round's last node, and from the round's first node to the
 * end of its first part. A group is split at the seam when it is two runs of the round's counting
 * stitches with only other stitches between them and none before its first or after its last.
 * Without `seam` (rules up to v0.4.3) always [[first, last]] — which, for a split group, is the
 * whole round.
 */
export type Span = [number, number];
export function groupSpans(g: Graph, ids: number[], seam = false): Span[] {
  const lo = ids[0], hi = ids[ids.length - 1];
  if (!seam || ids.length < 2) return [[lo, hi]];
  const R = g.rounds[g.nodes[lo]?.round ?? -1];
  if (!R || R.first < 0) return [[lo, hi]];
  const inG = new Set(ids);
  const other = (a: number, b: number) => {
    for (let id = a; id <= b; id++) { const n = g.nodes[id]; if (!inG.has(id) && nodeCounts(n) && n.type !== 'slst' && n.type !== 'ch') return true; }
    return false;
  };
  if (other(R.first, lo - 1) || other(hi + 1, R.last)) return [[lo, hi]];
  const s = [...ids].sort((a, b) => a - b);
  let cut = -1;
  for (let i = 0; i + 1 < s.length; i++) if (other(s[i] + 1, s[i + 1] - 1)) { if (cut >= 0) return [[lo, hi]]; cut = i; }
  return cut < 0 ? [[lo, hi]] : [[s[cut + 1], R.last], [R.first, s[cut]]];
}
/**
 * A chain space [first, last chain] lies inside the spans: strictly between the group's own first
 * and last node — for a group split at the seam, between its second part's first node and the
 * round's end, or between the round's start and its first part's last node (the chains round the
 * join; audit 2 §7: the bounds are strict at the group's members, inclusive only at the seam).
 */
export function spansHold(sp: Span[], first: number, last: number): boolean {
  if (sp.length === 1) return first > sp[0][0] && last < sp[0][1];
  const [[s2, end], [start, s1]] = sp;
  return (first > s2 && last <= end) || (first >= start && last < s1);
}
/** Node ids of the spans, in working order (a split group: its second part, the join, then its first part). */
export function spanIds(sp: Span[]): number[] {
  const out: number[] = [];
  for (const [a, b] of sp) for (let id = a; id <= b; id++) out.push(id);
  return out;
}
/** Position of a group in a round of `total` counting stitches (`at`: id -> index): the middle of its span, round the seam for a split group. */
function spanMid(sp: Span[], ids: number[], at: Map<number, number>, total: number): number {
  if (sp.length === 1) return ((at.get(ids[0]) ?? 0) + (at.get(ids[ids.length - 1]) ?? 0)) / 2;
  // (the second part starts, and the first part ends, on members of the group: counting stitches)
  const p2 = sp[0][0], p1 = sp[1][1];
  return (((at.get(p2) ?? 0) + (at.get(p1) ?? 0) + total) / 2) % total;
}

/** Groups of stitch-counting nodes of round k worked into one place (working order), with the round's chain spaces. */
function groupsOf(g: Graph, k: number, seam = false): { key: string; ids: number[]; chainInside: boolean }[] {
  const R = g.rounds[k];
  if (!R || R.first < 0) return [];
  const by = new Map<string, number[]>();
  const order: string[] = [];
  for (let id = R.first; id <= R.last; id++) {
    const n = g.nodes[id];
    if (!nodeCounts(n) || n.type === 'slst' || n.type === 'ch') continue;
    const a = soleAnchor(n);
    if (!a) continue;
    if ('space' in a) { if (g.spaces[a.space]?.kind === 'ring') continue; }
    else if (g.nodes[a.node]?.round === k) continue;
    const key = anchorId(a);
    let l = by.get(key);
    if (!l) { l = []; by.set(key, l); order.push(key); }
    l.push(id);
  }
  const spaces = g.spaces.filter((s) => s.round === k && s.kind === 'chsp' && s.chains.length);
  return order.map((key) => {
    const ids = by.get(key)!;
    const sp = groupSpans(g, ids, seam);
    const chainInside = ids.length >= 2 && spaces.some((s) => spansHold(sp, s.chains[0], s.chains[s.chains.length - 1]));
    return { key, ids, chainInside };
  });
}

/** Corner groups of round k (see the module comment); [] when the round has none. */
export function cornerGroups(g: Graph, k: number, seam = false): number[][] {
  const gs = groupsOf(g, k, seam);
  const A = gs.filter((x) => x.chainInside);
  if (A.length) return A.map((x) => x.ids);
  let max = 0;
  for (const x of gs) max = Math.max(max, x.ids.length);
  if (max < 3) return [];
  const top = gs.filter((x) => x.ids.length === max);
  return top.map((x) => x.ids);
}

/** Corner groups evenly spaced round the round (by stitch count), and stitches between them. */
function evenWithSides(g: Graph, k: number, groups: number[][], seam = false): boolean {
  const n = groups.length;
  const R = g.rounds[k];
  const counting: number[] = [];
  for (let id = R.first; id <= R.last; id++) { const m = g.nodes[id]; if (nodeCounts(m) && m.type !== 'slst' && m.type !== 'ch') counting.push(id); }
  const total = counting.length;
  if (!total) return false;
  const inGroup = new Set(groups.flat());
  if (total - inGroup.size < n) return false; // no sides
  const at = new Map(counting.map((id, i) => [id, i] as [number, number]));
  const mid = groups.map((ids) => spanMid(groupSpans(g, ids, seam), ids, at, total)).sort((a, b) => a - b);
  const want = total / n;
  for (let j = 0; j < n; j++) {
    const gap = j + 1 < n ? mid[j + 1] - mid[j] : mid[0] + total - mid[n - 1];
    if (Math.abs(gap - want) > Math.max(1.5, 0.3 * want)) return false;
  }
  return true;
}

/** A piece worked round both sides of a foundation chain (an oval / a rectangle in the round). */
export function detectStadium(g: Graph): boolean {
  const R0 = g.rounds[0], R1 = g.rounds[1];
  if (!R0 || !R1 || R0.first < 0 || R1.first < 0) return false;
  if (g.rounds.some((r) => r.kind === 'row')) return false;
  for (let id = R0.first; id <= R0.last; id++) if (g.nodes[id].type !== 'ch') return false;
  if (g.spaces.some((s) => s.kind === 'ring')) return false;
  for (let id = R1.first; id <= R1.last; id++) for (const a of g.nodes[id].into) if ('node' in a && a.part === 'base' && g.nodes[a.node]?.round === 0) return true;
  return false;
}

/**
 * A chain space this long inside a corner group, or under it, makes the group a loop (a rosette's
 * petal), not a corner: real corners hold at most ch 5 across the corpus and the generators.
 */
export const LOOP_CHAINS = 7;

/** Some corner group of round k has a chain space of ≥ LOOP_CHAINS chains inside it or is worked into one. */
function loopGroups(g: Graph, k: number, cg: number[][], seam = false): boolean {
  const long = g.spaces.filter((s) => s.kind === 'chsp' && s.chains.length >= LOOP_CHAINS);
  if (!long.length) return false;
  const longIds = new Set(long.map((s) => s.id));
  const longChain = new Set(long.flatMap((s) => s.chains));
  for (const ids of cg) {
    const sp = groupSpans(g, ids, seam);
    if (long.some((s) => s.round === k && spansHold(sp, s.chains[0], s.chains[s.chains.length - 1]))) return true;
    for (const id of ids) {
      const a = soleAnchor(g.nodes[id]);
      if (a && ('space' in a ? longIds.has(a.space) : longChain.has(a.node))) return true;
    }
  }
  return false;
}

/**
 * Options of the detectors: the declared-shape threshold (`CornerShare`, default a third); `seam`
 * (rule v0.4.4): a corner group split at the round's start / join seam is read as one corner there
 * (`groupSpans`); `stars` (`shapeVerdict` only): an undeclared star is reported as the circle the
 * flatness rule judges it as (v0.4.2 on; audit 2026-12-08 §4.1 d).
 */
export interface DetectOptions { corners?: CornerShare; seam?: boolean; stars?: boolean }

/** Polygon worked from the centre, or null (see the module comment). */
export function detectPolygon(g: Graph, opts: DetectOptions = {}): PolygonInfo | null {
  if (g.shape) {
    if (g.shape.n < 3 || g.shape.rect || detectStadium(g)) return null;
    const v = guidedPolygon(g, g.shape.n, { from: g.shape.from, corners: opts.corners, seam: opts.seam });
    return v.info ?? detectPolygonUnguided(g, opts.seam);
  }
  return detectPolygonUnguided(g, opts.seam);
}

/** The detector without a declaration (the rules of the module comment). */
export function detectPolygonUnguided(g: Graph, seam = false): PolygonInfo | null {
  const rounds = g.rounds;
  if (rounds.length < 3 || rounds.some((r) => r.kind === 'row')) return null;
  if (detectStadium(g)) return null;
  const per: (number[][] | null)[] = rounds.map((R, k) => {
    if (k === 0 || R.first < 0 || R.kind !== 'round') return null;
    const cg = cornerGroups(g, k, seam);
    if (cg.length < 3 || cg.length > 8 || loopGroups(g, k, cg, seam)) return null;
    return evenWithSides(g, k, cg, seam) ? cg : null;
  });
  const last = rounds.length - 1;
  const nLast = per[last]?.length ?? 0;
  if (!nLast) return null;
  const n = nLast;
  const ks = per.map((c, k) => (c && c.length === n ? k : -1)).filter((k) => k >= 0);
  if (ks.length < 2) return null;
  let from = ks[0];
  // most rounds from the first cornered one on have the n corners, no two missing in a row
  const span = last - from + 1;
  if (ks.length < 0.6 * span) return null;
  for (let k = from; k + 1 <= last; k++) if (!ks.includes(k) && !ks.includes(k + 1)) return null;
  // earlier rounds that are all corners (a granny square's round 2: corner groups only) start the polygon
  const allCorners = (k: number) => {
    if (k < 1 || rounds[k].kind !== 'round') return false;
    const cg = cornerGroups(g, k, seam);
    return cg.length === n;
  };
  while (from - 1 >= 1 && allCorners(from - 1)) { from--; ks.unshift(from); }
  const groups = new Map<number, number[][]>();
  for (const k of ks) groups.set(k, per[k] ?? cornerGroups(g, k, seam));
  return { n, from, groups };
}

/**
 * A detected polygon that is a star (issue F5, flatness only): some round from its first cornered
 * one on joins its corner groups only by chains that dip to a slip stitch in the round below
 * ("ch 5, (3 tr, ch 3, 3 tr) in next sp, ch 5, ss in next sp"): its edge runs from point to valley
 * to point, not along straight sides, so the flatness check judges it by the circle rule (its points
 * scallop the edge, R4). The detector itself (chart, sim) still calls it a polygon.
 */
export function starPolygon(g: Graph, info: PolygonInfo, seam = false): boolean {
  if (info.declared || info.stadium) return false;
  for (let k = info.from; k < g.rounds.length; k++) if (pointedRound(g, k, info.n, seam)) return true;
  return false;
}

/**
 * Round k is a pointed round (a star's): it has n corner groups, and every gap between two of them
 * (the last one wrapping round to the first) holds chains and exactly one slip stitch worked into an
 * earlier round — the valley the chains dip to — and no other stitch.
 */
function pointedRound(g: Graph, k: number, n: number, seam = false): boolean {
  const R = g.rounds[k];
  if (!R || R.first < 0 || R.kind !== 'round') return false;
  const cg = cornerGroups(g, k, seam);
  if (cg.length !== n) return false;
  const ids: number[] = [];
  for (let id = R.first; id <= R.last; id++) ids.push(id);
  const pos = new Map(ids.map((id, i) => [id, i] as [number, number]));
  // (v0.4.4 a group split at the seam: from its second part, round the join, to the end of its first)
  const spans = cg.map((gr) => { const sp = groupSpans(g, gr, seam); return sp.length === 1 ? [pos.get(gr[0])!, pos.get(gr[gr.length - 1])!] as [number, number] : [pos.get(sp[0][0])!, pos.get(sp[1][1])! + ids.length] as [number, number]; }).sort((a, b) => a[0] - b[0]);
  for (let j = 0; j < spans.length; j++) {
    const from = spans[j][1] + 1, to = j + 1 < spans.length ? spans[j + 1][0] : spans[0][0] + ids.length;
    let chains = 0, valleys = 0;
    for (let q = from; q < to; q++) {
      const m = g.nodes[ids[q % ids.length]];
      if (m.type === 'ch') { chains++; continue; }
      const a = m.into[0];
      const earlier = !!a && ('space' in a ? (g.spaces[a.space]?.round ?? k) < k : (g.nodes[a.node]?.round ?? k) < k);
      if (m.type === 'slst' && earlier && m.into.length === 1) { valleys++; continue; }
      if (m.type === 'slst' && !earlier) continue; // a join
      return false;
    }
    if (valleys !== 1 || chains < 2) return false;
  }
  return true;
}

/**
 * Border rounds of a piece worked in rows (notation.md 3.9): for each round worked into a list with
 * corners, the node ids worked into each corner (working order).
 */
export function borderCornerGroups(g: Graph): Map<number, number[][]> {
  const out = new Map<number, number[][]>();
  for (const [r, list] of borderListsCached(g)) {
    const keys = new Set<string>();
    for (const e of list) {
      if (!e.corner) continue;
      keys.add(e.kind === 'space' ? `s${e.space}` : e.kind === 'rowEnd' ? `n${e.node}:side` : e.kind === 'base' ? `n${e.node}:base` : `n${e.node}`);
    }
    const R = g.rounds[r];
    const by = new Map<string, number[]>();
    for (let id = R.first; id >= 0 && id <= R.last; id++) {
      const n = g.nodes[id];
      if (n.type === 'slst' || !n.into.length) continue;
      const k = anchorId(n.into[0]);
      if (!keys.has(k)) continue;
      let l = by.get(k);
      if (!l) { l = []; by.set(k, l); }
      l.push(id);
    }
    out.set(r, [...by.values()]);
  }
  return out;
}

/**
 * A rectangle worked in the round both sides of a foundation chain (a stadium, `detectStadium`)
 * whose rounds have four corner groups with sides between them — in the last round and in most
 * rounds from the first cornered one on. Its corners need not be evenly spaced (the long sides are
 * longer). An oval (increases spread round the ends) is not one. Used by the flatness check only:
 * the chart draws stadiums from the chain.
 */
export function detectStadiumRectangle(g: Graph, opts: DetectOptions = {}): PolygonInfo | null {
  if (g.shape) {
    if (g.shape.n === 0 || !(g.shape.rect || (g.shape.n === 4 && detectStadium(g)))) return null;
    const v = guidedPolygon(g, 4, { from: g.shape.from, even: false, corners: opts.corners, seam: opts.seam });
    if (v.info) return { ...v.info, stadium: detectStadium(g) || undefined };
    return detectStadiumRectangleUnguided(g, opts.seam);
  }
  return detectStadiumRectangleUnguided(g, opts.seam);
}

function detectStadiumRectangleUnguided(g: Graph, seam = false): PolygonInfo | null {
  if (!detectStadium(g)) return null;
  const rounds = g.rounds;
  const four = (k: number): number[][] | null => {
    const R = rounds[k];
    if (k < 1 || !R || R.first < 0 || R.kind !== 'round') return null;
    const cg = cornerGroups(g, k, seam);
    if (cg.length !== 4) return null;
    let total = 0;
    for (let id = R.first; id <= R.last; id++) { const m = g.nodes[id]; if (nodeCounts(m) && m.type !== 'slst' && m.type !== 'ch') total++; }
    return total - new Set(cg.flat()).size >= 4 ? cg : null;
  };
  const per = rounds.map((_R, k) => four(k));
  const last = rounds.length - 1;
  if (!per[last]) return null;
  const ks = per.map((c, k) => (c ? k : -1)).filter((k) => k >= 0);
  if (ks.length < 2 || ks.length < 0.6 * (last - ks[0] + 1)) return null;
  const groups = new Map<number, number[][]>();
  for (const k of ks) groups.set(k, per[k]!);
  return { n: 4, from: ks[0], groups, stadium: true };
}


/* --------------------------------------------------------------------------------------------
 * Guided mode (notation.md 3.11, spec/flatness.md "Declared shape"): the pattern says how many
 * corners it has; the detector only has to find them.
 *
 * Per round, the *places* are the stitches worked into one place (a stitch or a chain space of
 * the round below; not the ring), a counting turning chain included in the place it stands on
 * (the group it starts). A place's increase mass is (stitches − 1) + the chains of the round's
 * chain spaces inside it: 2 sc in a stitch 1, 3 sc 2, a V-stitch (dc, ch 1, dc) 2, a granny corner
 * (3 dc, ch 2, 3 dc) 7. A place of mass ≥ 1 worked into the corner of the round below (into a
 * stitch of its corner group or the chain space inside it; after a round without corners, into
 * what that round worked into its corners) continues the corner and ranks above any other place.
 * The round's corners are its n highest-ranked places when they stand out (the n-th ranks above
 * the (n+1)-th; a tie means the round's increases repeat more often than n times).
 * The n corners must be evenly spaced (the gap rule of `evenWithSides`; not for a rectangle).
 * A round without such n corners has none (a plain round of an alternate-round octagon): its
 * corners are carried from the round below.
 *
 * The polygon starts at `from` (shape-from:), else at the first round whose n corners stand out on
 * their own (strictly, without continuity), else round 1. The declaration does not fit when fewer
 * than a third (or, for motif generator 3 and later, half) of the rounds from there on have their n
 * corners (`guidedAccepts`, `CornerShare`): `problem` then
 * says what the rounds do ("declared square but the rounds repeat 6 times").
 * ------------------------------------------------------------------------------------------ */

export interface GuidedPlace {
  key: string; ids: number[]; mass: number; pos: number; cont: boolean;
  /** an arc corner (below): the chain space that is the corner; `ids` are its chains */
  arc?: number;
}

/** The counting nodes of round k (not slip stitches), a counting turning chain included. */
function countingIds(g: Graph, k: number): number[] {
  const R = g.rounds[k];
  const out: number[] = [];
  if (!R || R.first < 0) return out;
  for (let id = R.first; id <= R.last; id++) { const n = g.nodes[id]; if (nodeCounts(n) && n.type !== 'slst') out.push(id); }
  return out;
}

/** Places of round k (see above), in working order; `corner` = anchor keys that continue a corner. */
export function guidedPlaces(g: Graph, k: number, corner: Set<string> | null, seam = false): { places: GuidedPlace[]; total: number } {
  const ids = countingIds(g, k);
  const at = new Map(ids.map((id, i) => [id, i] as [number, number]));
  const by = new Map<string, number[]>();
  const order: string[] = [];
  for (const id of ids) {
    const a = soleAnchor(g.nodes[id]);
    if (!a) continue;
    if ('space' in a) { if (g.spaces[a.space]?.kind === 'ring') continue; }
    else if (g.nodes[a.node]?.round === k) continue;
    const key = anchorId(a);
    let l = by.get(key);
    if (!l) { l = []; by.set(key, l); order.push(key); }
    l.push(id);
  }
  const chsp = new Set<number>();
  for (const s of g.spaces) if (s.round === k && s.kind === 'chsp') for (const c of s.chains) chsp.add(c);
  const places = order.map((key) => {
    const l = by.get(key)!;
    const sp = groupSpans(g, l, seam);
    let inside = 0;
    for (const id of spanIds(sp)) if (chsp.has(id) && spansHold(sp, id, id)) inside++;
    const mass = l.length - 1 + inside;
    return { key, ids: l, mass, pos: spanMid(sp, l, at, ids.length), cont: mass >= 1 && !!corner && corner.has(key) };
  });
  return { places, total: ids.length };
}

/** Largest deviation of the gaps between sorted positions from total/n (Infinity for fewer than n). */
function gapError(pos: number[], total: number, n: number): number {
  if (pos.length !== n) return Infinity;
  const p = [...pos].sort((a, b) => a - b);
  const want = total / n;
  let worst = 0;
  for (let j = 0; j < n; j++) {
    const gap = j + 1 < n ? p[j + 1] - p[j] : p[0] + total - p[n - 1];
    worst = Math.max(worst, Math.abs(gap - want));
  }
  return worst;
}

const evenOk = (pos: number[], total: number, n: number) => gapError(pos, total, n) <= Math.max(1.5, 0.3 * (total / n));

/**
 * Arc corners of round k (guided mode only, when the round has no corners by increase mass): a
 * vintage square often turns its corner with a bare chain arc between two side stitches ("dc in
 * next 3 sts, ch 5", "ch 8, miss one mesh") — no stitch group worked into one place. The round's
 * free arcs are its chain spaces that stand alone, not inside a place (between its first and last
 * stitch); an arc's position is between the counting stitches either side of it. The arcs are the
 * round's n corners when the n longest are strictly longer than every other free arc and than
 * every place's increase mass (`ch 5` arcs among `ch 3` arcs, `ch 8` arcs among 5-dc groups),
 * and evenly spaced (not for a rectangle). The corner target is the arc (its chain space).
 */
export function guidedArcs(g: Graph, k: number, n: number, places: GuidedPlace[], total: number, even: boolean, seam = false): GuidedPlace[] | null {
  const R = g.rounds[k];
  if (!R || R.first < 0 || !total) return null;
  const spans = places.filter((p) => p.ids.length >= 2).map((p) => groupSpans(g, p.ids, seam));
  const ids = countingIds(g, k);
  const arcs: GuidedPlace[] = [];
  for (const sp of g.spaces) {
    if (sp.round !== k || sp.kind !== 'chsp' || !sp.chains.length) continue;
    const lo = sp.chains[0], hi = sp.chains[sp.chains.length - 1];
    if (spans.some((sp) => spansHold(sp, lo, hi))) continue; // inside a place: part of a group
    let before = 0;
    for (const id of ids) if (id < lo) before++;
    arcs.push({ key: `s${sp.id}`, ids: sp.chains.slice(), mass: sp.chains.length, pos: before - 0.5, cont: false, arc: sp.id });
  }
  if (arcs.length < n) return null;
  const ranked = [...arcs].sort((a, b) => b.mass - a.mass || a.pos - b.pos);
  const mN = ranked[n - 1].mass;
  const next = ranked[n] ? ranked[n].mass : -Infinity;
  const placeMax = Math.max(0, ...places.map((p) => p.mass));
  if (!(mN > next) || !(mN > placeMax)) return null;
  const chosen = ranked.slice(0, n);
  if (even && !evenOk(chosen.map((p) => p.pos), total, n)) return null;
  return [...chosen].sort((a, b) => a.ids[0] - b.ids[0]);
}

/**
 * The n corners of one round (place lists in working order), or null. `strict`: only when they
 * stand out without continuing the round below's corners (used to find where the polygon starts).
 */
export function guidedRound(g: Graph, k: number, n: number, corner: Set<string> | null, opts: { strict?: boolean; even?: boolean; seam?: boolean } = {}): GuidedPlace[] | null {
  const { places, total } = guidedPlaces(g, k, corner, opts.seam);
  const even = opts.even !== false;
  const byMass = (): GuidedPlace[] | null => {
    const cand = places.filter((p) => p.mass >= 1);
    if (cand.length < n || !total) return null;
    const score = (p: GuidedPlace) => p.mass + (p.cont ? 1000 : 0);
    const ranked = [...cand].sort((a, b) => score(b) - score(a) || a.pos - b.pos);
    const sN = score(ranked[n - 1]);
    const next = ranked[n] ? score(ranked[n]) : -Infinity;
    // the n corners must stand out: a tie at the n-th place is not a corner (a round whose increases
    // repeat more often than n times is not an n-gon's round)
    if (!(sN > next)) return null;
    const chosen = ranked.slice(0, n);
    if (opts.strict && chosen.some((p) => p.cont)) return null;
    if (even && !evenOk(chosen.map((p) => p.pos), total, n)) return null;
    return [...chosen].sort((a, b) => a.ids[0] - b.ids[0]);
  };
  // no corners by increase mass: the round may turn its corners with bare chain arcs
  return byMass() ?? guidedArcs(g, k, n, places, total, even, opts.seam);
}

/** Anchor keys that continue the corners of round k into round k+1: its groups' nodes and the chain spaces inside them. */
function cornerKeysOf(g: Graph, k: number, groups: GuidedPlace[], seam = false): Set<string> {
  const out = new Set<string>();
  for (const p of groups) {
    if (p.arc !== undefined) {
      // an arc corner: the next round continues it by working into the arc or one of its chains
      out.add(`s${p.arc}`);
      for (const id of p.ids) out.add(`n${id}`);
      continue;
    }
    const sp = groupSpans(g, p.ids, seam);
    for (const id of spanIds(sp)) out.add(`n${id}`);
    for (const s of g.spaces) if (s.round === k && s.kind === 'chsp' && s.chains.length && spansHold(sp, s.chains[0], s.chains[s.chains.length - 1])) out.add(`s${s.id}`);
  }
  return out;
}

/** Corner keys carried through a round without corners: what it worked into the corners below. */
function carryKeys(g: Graph, k: number, prev: Set<string>): Set<string> {
  const out = new Set<string>();
  const R = g.rounds[k];
  if (!R || R.first < 0) return out;
  for (let id = R.first; id <= R.last; id++) {
    const node = g.nodes[id];
    if (!nodeCounts(node) || node.type === 'slst') continue;
    if (node.into.some((a) => prev.has(anchorId(a)))) out.add(`n${id}`);
  }
  return out;
}

/**
 * The share of the polygon rounds (from the polygon's first on) that must have their n corners for
 * a declaration to fit (spec/flatness.md "Acceptance", issue M12), as the d of found · d ≥ rounds.
 * 'third' — the default: hand-written patterns, every reader that has only the text, and motif
 * generators 1–2 (an alternate-round scheme finds its corners in about half its rounds; old motif
 * seeds have them in 1 of 3, 2 of 6, 3 of 7). 'half' — motif generator 3 and later (MotifSpec.gen
 * ≥ 3), which plans its corners into at least half its polygon rounds. The share is carried by
 * the caller (the generator version), not by the text. Mirrored by `CORNER_SHARES` in
 * lab/src/crolab/outline.py.
 */
export type CornerShare = 'third' | 'half';
export const CORNER_SHARES: Record<CornerShare, number> = { third: 3, half: 2 };

/** A declaration fits when its n corners are found in at least `corners` (default a third) of the rounds. */
export const guidedAccepts = (found: number, span: number, corners: CornerShare = 'third') => found >= 1 && CORNER_SHARES[corners] * found >= span;

export interface GuidedResult {
  info: PolygonInfo | null;
  /** the declaration does not fit the stitches: what they do instead */
  problem?: string;
  /** rounds (from the polygon's first on) that have their n corners / that have none */
  found: number[];
  missing: number[];
}

/** Natural repeat of round k: the number of places sharing the round's largest increase mass, if they are evenly spaced. */
function naturalFold(g: Graph, k: number, seam = false): number {
  const { places, total } = guidedPlaces(g, k, null, seam);
  let max = 0;
  for (const p of places) max = Math.max(max, p.mass);
  if (max < 1) return 0;
  const top = places.filter((p) => p.mass === max);
  return top.length >= 3 && evenOk(top.map((p) => p.pos), total, top.length) ? top.length : 0;
}

/** Guided detection for a declared n-gon (see above). */
export function guidedPolygon(g: Graph, n: number, opts: { from?: number; even?: boolean; corners?: CornerShare; seam?: boolean } = {}): GuidedResult {
  const seam = !!opts.seam;
  const rounds = g.rounds;
  const even = opts.even !== false;
  const word = n === 4 && !even ? 'rectangle' : (SHAPE_WORDS[n] ?? `${n}-gon`);
  const none = (problem?: string): GuidedResult => ({ info: null, found: [], missing: [], ...(problem ? { problem } : {}) });
  if (rounds.length < 2 || rounds.some((r) => r.kind === 'row')) return none(rounds.some((r) => r.kind === 'row') ? `declared ${word} but the piece is worked in rows` : undefined);
  const isRound = (k: number) => k >= 1 && rounds[k].kind === 'round' && rounds[k].first >= 0;
  let from = opts.from !== undefined && opts.from >= 1 ? opts.from : -1;
  if (from < 0) {
    for (let k = 1; k < rounds.length && from < 0; k++) if (isRound(k) && guidedRound(g, k, n, null, { strict: true, even, seam })) from = k;
  }
  if (from < 0) from = rounds.findIndex((_r, k) => isRound(k));
  if (from < 0) return none();
  const groups = new Map<number, number[][]>();
  const found: number[] = [], missing: number[] = [], plain: number[] = [];
  let corner: Set<string> | null = null;
  for (let k = from; k < rounds.length; k++) {
    if (!isRound(k)) { corner = null; continue; }
    const gs = guidedRound(g, k, n, corner, { even, seam });
    if (gs) {
      groups.set(k, gs.map((p) => p.ids));
      found.push(k);
      const inG = new Set(gs.map((p) => p.key));
      const sideMax = Math.max(0, ...guidedPlaces(g, k, null, seam).places.filter((p) => !inG.has(p.key)).map((p) => p.mass));
      if (Math.min(...gs.map((p) => p.mass)) <= sideMax) plain.push(k);
      corner = cornerKeysOf(g, k, gs, seam);
    } else {
      missing.push(k);
      corner = corner ? carryKeys(g, k, corner) : null;
    }
  }
  const span = found.length + missing.length;
  if (!guidedAccepts(found.length, span, opts.corners)) {
    const folds = new Map<number, number>();
    for (let k = from; k < rounds.length; k++) if (isRound(k)) { const f = naturalFold(g, k, seam); if (f) folds.set(f, (folds.get(f) ?? 0) + 1); }
    const top = [...folds].sort((a, b) => b[1] - a[1] || a[0] - b[0])[0];
    const what = top && top[0] !== n ? `the rounds repeat ${top[0]} times` : `no ${n} corners stand out in most rounds`;
    return { info: null, found, missing, problem: `declared ${word} but ${what}` };
  }
  return { info: { n, from, groups, declared: true, ...(plain.length ? { plain } : {}) }, found, missing };
}

const SHAPE_WORDS: Record<number, string> = { 3: 'triangle', 4: 'square', 5: 'pentagon', 6: 'hexagon', 7: 'heptagon', 8: 'octagon' };

/** Which rule judges the piece and why (for the flatness card and the editor's hint). */
export interface ShapeVerdict {
  /** 'polygon' (an n-gon or a rectangle) or 'circle' */
  shape: 'polygon' | 'circle';
  n: number;
  /** "square", "hexagon", "rectangle", "circle" */
  name: string;
  /** declared by the pattern (`shape:`), found by the detector, or the default circle rule */
  source: 'declared' | 'detected' | 'default';
  /** the declaration does not fit (see GuidedResult.problem) */
  problem?: string;
  /**
   * The declared shape is found, but not from the round `shape-from:` names: the first round of
   * the polygon its corner groups make (the piece is judged from there).
   */
  fromMismatch?: number;
  /** no declaration, not detected, but it looks like an n-gon: the shape to suggest */
  suggest?: { n: number; name: string };
}

/**
 * The shape the flatness rule will use, with its source; for an undeclared piece the detector
 * rejects, `suggest` names the n-gon it looks like: n corner groups (three or more stitches or a
 * chain space in one place) in some round, and guided detection with that n succeeds.
 */
export function shapeVerdict(g: Graph, opts: DetectOptions = {}): ShapeVerdict {
  const inRound = g.rounds.some((r) => r.kind === 'round') && !g.rounds.some((r) => r.kind === 'row');
  const decl = g.shape;
  if (decl) {
    if (decl.n === 0) return { shape: 'circle', n: 0, name: 'circle', source: 'declared' };
    const rect = !!decl.rect || (decl.n === 4 && detectStadium(g));
    const v = guidedPolygon(g, rect ? 4 : decl.n, { from: decl.from, even: !rect, corners: opts.corners, seam: opts.seam });
    const name = decl.rect ? 'rectangle' : SHAPE_WORDS[decl.n] ?? `${decl.n}-gon`;
    if (v.info) return { shape: 'polygon', n: decl.n, name, source: 'declared' };
    // (opts.stars) a star found by the fallback is judged as a circle by the rule (audit 2 §7)
    const unguided = inRound ? detectPolygonUnguided(g, opts.seam) : null;
    const fall = inRound ? (unguided && !(opts.stars && starPolygon(g, unguided, opts.seam)) ? unguided : null) ?? detectStadiumRectangleUnguided(g, opts.seam) : null;
    // the rules for an undeclared piece find the declared shape itself: the declaration is borne
    // out (detectPolygon falls back to those corners), so there is nothing to warn about — a
    // warning that says "declared square … judged as a square" would contradict itself
    const fallName = fall ? (fall.stadium ? 'rectangle' : SHAPE_WORDS[fall.n] ?? `${fall.n}-gon`) : '';
    if (fall && fallName === name) {
      // a shape-from: that names a round where the corners do not stand out: the piece is still the
      // declared shape, from the round its corner groups start at
      if (decl.from !== undefined && decl.from !== fall.from) {
        const at = (k: number) => g.rounds[k]?.label ?? `round ${k + 1}`;
        return { shape: 'polygon', n: decl.n, name, source: 'declared', fromMismatch: fall.from,
          problem: `declared ${name} from ${at(decl.from)} (shape-from:), but from there ${(v.problem ?? '').replace(/^declared .*? but /, '')}; its corner groups make it a ${name} from ${at(fall.from)}` };
      }
      return { shape: 'polygon', n: decl.n, name, source: 'declared' };
    }
    return fall
      ? { shape: 'polygon', n: fall.n, name: fallName, source: 'detected', problem: v.problem }
      : { shape: 'circle', n: 0, name: 'circle', source: 'default', problem: v.problem };
  }
  const det = inRound ? detectPolygonUnguided(g, opts.seam) : null;
  // (opts.stars) an undeclared star is judged as a circle by the flatness rule (v0.4.2 on): say so
  const p = (det && !(opts.stars && starPolygon(g, det, opts.seam)) ? det : null) ?? (inRound ? detectStadiumRectangleUnguided(g, opts.seam) : null);
  if (p) return { shape: 'polygon', n: p.n, name: p.stadium ? 'rectangle' : SHAPE_WORDS[p.n] ?? `${p.n}-gon`, source: 'detected' };
  const out: ShapeVerdict = { shape: 'circle', n: 0, name: 'circle', source: 'default' };
  if (!inRound || g.rounds.length < 2 || det) return out; // (det: a star, judged as a circle — not a shape to declare)
  // corner-like structure: some round has 3–8 corner groups (the unguided detector's groups)
  const tally = new Map<number, number>();
  for (let k = 1; k < g.rounds.length; k++) {
    if (g.rounds[k].kind !== 'round') continue;
    const c = cornerGroups(g, k, opts.seam).length;
    if (c >= 3 && c <= 8) tally.set(c, (tally.get(c) ?? 0) + 1);
  }
  const stadium = detectStadium(g);
  for (const [c] of [...tally].sort((a, b) => b[1] - a[1] || a[0] - b[0])) {
    if (stadium && c !== 4) continue;
    const v = guidedPolygon(g, c, { even: !stadium, corners: opts.corners, seam: opts.seam });
    const last = g.rounds.length - 1;
    if (v.info && v.found.includes(last)) return { ...out, suggest: { n: c, name: stadium ? 'rectangle' : SHAPE_WORDS[c] ?? `${c}-gon` } };
  }
  return out;
}

/**
 * The W_SHAPE message for a declared shape the stitches do not bear out (notation.md 3.11), or
 * undefined when it fits — the same text for a single-piece file and for a piece definition of a
 * project (spec/project.md): a declared shape is never dropped silently.
 */
export function shapeWarning(g: Graph, opts: DetectOptions = {}): string | undefined {
  if (!g.shape) return undefined;
  // (opts: the rule's detection options, `{ stars: true, seam: true }` for v0.4.4; default as before)
  const v = shapeVerdict(g, opts);
  if (!v.problem) return undefined;
  if (v.fromMismatch !== undefined) return `${v.problem}, so the flatness check, chart and 3D view judge it as a ${v.name} from ${g.rounds[v.fromMismatch]?.label ?? 'there'} — check the shape-from: header.`;
  return `${v.problem}, so the flatness check, chart and 3D view judge it as ${v.shape === 'circle' ? 'a circle' : `a ${v.name} (detected)`} — check the corners or the shape: header.`;
}
