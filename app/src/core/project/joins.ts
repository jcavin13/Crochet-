/**
 * Join rules (spec/project.md 4) as pure functions from two sides to join points / nodes.
 *
 * Join-as-you-go (slip stitch), on the LAST round of the piece being made, along its side a, into
 * side b of an earlier piece P. The two sides face each other: index i of a meets index i of b's
 * facing list (`facing`: b reversed when both pieces number their sides the same way round, as two
 * motifs worked in rounds do). Join points:
 *   - both corners, always (corner ↔ corner);
 *   - a side with chain spaces between its corners ("spaced", a granny side): each of those spaces,
 *     the j-th of side a ↔ the j-th of side b (in facing order);
 *   - a side without (a solid side): each stitch between the corners, j-th ↔ j-th.
 *   The two sides must offer the same number of join points (else E_JOIN_MISMATCH), unless the
 *   join says `easing` and they differ by at most 10 %: then point i of the side with more points
 *   meets point round(i·(n_short − 1)/(n_long − 1)) of the other.
 * What is made at a join point of the new piece:
 *   - a chain space of k chains with j joins (j = 2 at a corner between two joined sides, one into
 *     each neighbour, the side that ends there first): the j slip stitches take the place of
 *     min(j, k) chains; of the c = k − min(j, k) chains left, ⌈c/2⌉ are worked before the slip
 *     stitches and ⌊c/2⌋ after. ch-1 → `sl st`; ch-2 → `ch 1, sl st`; ch-3 → `ch 1, sl st, ch 1`;
 *     ch-5 → `ch 2, sl st, ch 2`; a ch-2 corner between two joined sides → `sl st, sl st`; ch-3 →
 *     `ch 1, sl st, sl st`.
 *   - a stitch (solid side, or a corner that is a stitch): a slip stitch right after it.
 *   Each slip stitch works into the neighbour's matching target: the space (whole, or the part
 *   before an earlier join slip stitch), or the stitch top; one anchor, in the neighbour.
 * Number of join slip stitches per joined side: 2 + (spaced ? interior spaces : interior stitches)
 * (`jaygCount`). The new piece's last round keeps its stitch count; its chains drop by
 * Σ over its joined spaces of min(j, k).
 *
 * Seams (a separate piece, worked after both pieces): one node per matched pair, two anchors (one
 * in each piece): one into each corner (a corner is one join point, whether it is a chain space or
 * a stitch), then every stitch and every chain between the corners (`seamPoints`):
 * `sc seam` → sc, `sl st seam` → slst, `whip stitch` / `mattress` → slst tagged `sewn`; `blo`
 * through the back loops. Count per seam: the number of points of a side (`seamCount`).
 */
import type { AlongItem, Item, Span, StitchItem, Target, Unit } from '../notation/ast';
import { entryMatches, type Entry } from '../graph/targets';
import type { Anchor, Graph, JoinMethod } from '../graph/types';
import { facing, facingWithPicots, seamPoints, type Side } from './sides';

/** Join points of side `x` (new piece) against side `nb` (neighbour): pairs of entry indices. */
export interface JaygMatch {
  /** index into x.entries, and into facing(nb) */
  pairs: { x: number; f: number; corner: boolean }[];
  /** what was matched: chain spaces (spaced sides) or stitches; loops / picots (`at loops` / `at picots`) */
  unit: 'chain spaces' | 'stitches' | 'loops' | 'picots';
  countX: number;
  countNb: number;
  eased: boolean;
}

export interface JoinMismatch {
  countX: number;
  countNb: number;
  unit: string;
  /** "has chain spaces between its corners … has none" */
  reason?: string;
}

/** Points of the interior of a side: indices of chain spaces (spaced) or of stitch-like targets. */
function interior(entries: Entry[], spaced: boolean): number[] {
  const out: number[] = [];
  for (let i = 1; i < entries.length - 1; i++) {
    const isSp = entries[i].kind === 'space' || entries[i].kind === 'join';
    if (spaced ? isSp : !isSp) out.push(i);
  }
  return out;
}

/** Map n points onto m (easing): index i of n → round(i·(m−1)/(n−1)). */
export function easeMap(n: number, m: number): number[] {
  if (n === m) return Array.from({ length: n }, (_, i) => i);
  if (n <= 1) return Array.from({ length: n }, () => 0);
  return Array.from({ length: n }, (_, i) => Math.round((i * (m - 1)) / (n - 1)));
}

/** May a join ease this difference? At most 10 % of the larger count. */
export const easingAllowed = (a: number, b: number) => Math.abs(a - b) <= 0.1 * Math.max(a, b);

/**
 * `joining … at loops` / `at picots` (spec/project.md 4): the join points are only the side's chain
 * loops (every chain space, the corner spaces included; a corner that is a stitch is not joined), or
 * only its picots (`Side.picots`), j-th ↔ j-th in facing order. For picots, `x` indexes
 * `x.picots` and `f` the neighbour's `facingWithPicots` list.
 */
function atMatch(x: Side, nb: Side, at: 'loops' | 'picots', easing?: boolean): JaygMatch | JoinMismatch {
  const F = at === 'picots' ? facingWithPicots(nb, x.orientation) : facing(nb, x.orientation);
  const want = at === 'picots' ? 'picot' : 'space';
  const ix = at === 'picots' ? (x.picots ?? []).map((_, k) => k) : x.entries.flatMap((e, i) => (e.kind === 'space' ? [i] : []));
  const inb = F.flatMap((e, i) => (e.kind === want ? [i] : []));
  if (!ix.length || !inb.length) {
    return { countX: ix.length, countNb: inb.length, unit: at, reason: `${ix.length ? 'has' : 'has no'} ${at} to join at, the other side ${inb.length ? `has ${inb.length}` : 'has none'}` };
  }
  let map: number[];
  let eased = false;
  if (ix.length === inb.length) map = ix.map((_, k) => k);
  else if (easing && easingAllowed(ix.length, inb.length)) { map = easeMap(ix.length, inb.length); eased = true; }
  else return { countX: ix.length, countNb: inb.length, unit: at };
  const pairs = ix.map((xi, k) => ({ x: xi, f: inb[map[k]], corner: at === 'loops' && !!x.entries[xi].corner }));
  return { pairs, unit: at, countX: ix.length, countNb: inb.length, eased };
}

/** Match the join points of two sides for join-as-you-go (see the module comment). */
export function jaygMatch(x: Side, nb: Side, opts: { easing?: boolean; at?: 'loops' | 'picots' } = {}): JaygMatch | JoinMismatch {
  if (opts.at) return atMatch(x, nb, opts.at, opts.easing);
  const F = facing(nb, x.orientation);
  const spaced = x.spaced;
  const ix = interior(x.entries, spaced);
  const inb = interior(F, spaced);
  if (spaced && !nb.spaced) {
    return { countX: ix.length, countNb: 0, unit: 'chain spaces', reason: 'has chain spaces between its corners to join into, the other side has none' };
  }
  let map: number[];
  let eased = false;
  if (ix.length === inb.length) map = ix.map((_, k) => k);
  else if (opts.easing && easingAllowed(ix.length, inb.length) && inb.length > 0) { map = easeMap(ix.length, inb.length); eased = true; }
  else return { countX: ix.length, countNb: inb.length, unit: spaced ? 'chain spaces' : 'stitches' };
  const pairs = [{ x: 0, f: 0, corner: true }];
  ix.forEach((xi, k) => pairs.push({ x: xi, f: inb[map[k]], corner: false }));
  pairs.push({ x: x.entries.length - 1, f: F.length - 1, corner: true });
  return { pairs, unit: spaced ? 'chain spaces' : 'stitches', countX: ix.length, countNb: inb.length, eased };
}

/** Join slip stitches one join-as-you-go side makes (closed form): 2 corners + interior join points. */
export function jaygCount(x: Side): number {
  return 2 + (x.spaced ? x.interiorSpaces : x.interiorPoints);
}

/**
 * Seam stitches along a side (closed form, spec/project.md 4): one per corner (a corner is one join
 * point, whatever it is made of) + every stitch-like target and every chain between the corners.
 */
export function seamCount(graph: Graph, side: Side): number {
  return seamPoints(graph, side).length;
}

/**
 * The same count from a side's make-up alone (no graph): 2 corners + interior stitches + the
 * chains of the interior spaces. The layout planner's compatibility check uses this (via
 * `edgeJoinCount`) so that it and the compiler can never disagree.
 */
export function seamCountOf(interiorStitches: number, interiorChains: number): number {
  return 2 + interiorStitches + interiorChains;
}

/** Pairs of a seam: point i of side a ↔ point i of side b's facing list (easing: the longer side sets the count). */
export function seamPairs(graph: Graph, a: Side, b: Side, opts: { easing?: boolean } = {}): { pairs: [Anchor, Anchor][]; eased: boolean } | JoinMismatch {
  const pa = seamPoints(graph, a);
  const pb = seamPoints(graph, b);
  if (a.orientation === b.orientation) pb.reverse();
  if (pa.length === pb.length) return { pairs: pa.map((x, i) => [x, pb[i]]), eased: false };
  if (!opts.easing || !easingAllowed(pa.length, pb.length)) return { countX: pa.length, countNb: pb.length, unit: 'stitches and chains' };
  if (pa.length >= pb.length) { const m = easeMap(pa.length, pb.length); return { pairs: pa.map((x, i) => [x, pb[m[i]]]), eased: true }; }
  const m = easeMap(pb.length, pa.length);
  return { pairs: pb.map((y, i) => [pa[m[i]], y]), eased: true };
}

export const isMismatch = (x: unknown): x is JoinMismatch => !!x && typeof x === 'object' && !('pairs' in x);

/* ------------------------------------------------------------------ explicit items */

/** `along side b of P` + `sl st in <place> of it` for one join point (the items an explicit join writes). */
export function joinItems(piece: string, side: number, F: Entry[], f: number, span: Span, point = false): Item[] {
  const along: AlongItem = { kind: 'along', piece, side, pieceSpan: span, sideSpan: span, span };
  if (point) along.point = true;
  const e = F[f];
  let place: Target;
  const nothing = [] as never[];
  const unitOf = (x: Entry): Unit => (x.kind === 'space' ? { kind: 'space', word: 'sp' } : x.kind === 'rowEnd' ? { kind: 'rowEnd' } : x.kind === 'join' ? { kind: 'join' } : x.kind === 'picot' ? { kind: 'picot' } : { kind: 'st' });
  if (!point && e.corner && f === 0) place = { prep: 'in', place: { kind: 'first', unit: { kind: 'corner' } }, of: { kind: 'it' }, span };
  else if (!point && e.corner && f === F.length - 1) place = { prep: 'in', place: { kind: 'last', unit: { kind: 'corner' } }, of: { kind: 'it' }, span };
  else {
    const u = unitOf(e);
    let n = 0;
    for (let k = 0; k <= f; k++) if (entryMatches(F[k], u, nothing, nothing)) n++;
    place = { prep: 'in', place: { kind: 'nth', n, unit: u }, of: { kind: 'it' }, span };
  }
  const st: StitchItem = { kind: 'stitch', spec: { kind: 'basic', type: 'slst' }, name: 'sl st', target: place, span };
  return [along, st];
}

/** A join of the new piece's last round, resolved: its side, the neighbour's facing list and the matched points. */
export interface PlannedJoin {
  side: Side;
  piece: string;
  toSide: number;
  F: Entry[];
  pairs: { x: number; f: number }[];
  span: Span;
  point?: boolean;
  /** `at picots`: pairs[].x indexes side.picots (the picot is shortened by one chain, the join follows it) */
  at?: 'loops' | 'picots';
}

/**
 * The join plan of a copy's last round (graph/compile.ts JoinPlan) from its definition compiled on
 * its own (`def`, local ids) and its planned joins (sides in the definition's ids).
 */
export function buildPlan(def: Graph, joins: PlannedJoin[]): { chains: Map<number, Item[]>; after: Map<number, Item[]>; used: Map<number, number>; picots: Set<number> } {
  // per target of the new piece: the joins into it, the side ending there first
  const bySpace = new Map<number, { order: number; items: Item[] }[]>();
  const byNode = new Map<number, { order: number; items: Item[] }[]>();
  const picots = new Set<number>();
  for (const j of joins) {
    if (j.at === 'picots') {
      // a joined picot: one chain fewer, the join slip stitch into the neighbour's picot right after
      // it ("ch 1, sl st in its picot, ch 1, close" for a ch-3 picot; spec/project.md 4)
      for (const p of j.pairs) {
        const node = (j.side.picots![p.x].entry as { node: number }).node;
        if (picots.has(node)) continue;
        picots.add(node);
        byNode.set(node, [{ order: 0, items: joinItems(j.piece, j.toSide, j.F, p.f, j.span) }]);
      }
      continue;
    }
    for (const p of j.pairs) {
      const e = j.side.entries[p.x];
      // the side that ends at a shared corner in WORKING order joins first (a side running against
      // its round's working order — the top of a piece in rows — ends there at its first entry)
      const endsHere = j.side.against ? p.x === 0 : p.x === j.side.entries.length - 1;
      const order = endsHere ? 0 : 1;
      const items = joinItems(j.piece, j.toSide, j.F, p.f, j.span, j.point);
      if (e.kind === 'space') (bySpace.get(e.space) ?? bySpace.set(e.space, []).get(e.space)!).push({ order, items });
      else if (e.kind === 'stitch' || e.kind === 'join') (byNode.get(e.node) ?? byNode.set(e.node, []).get(e.node)!).push({ order, items });
    }
  }
  const chains = new Map<number, Item[]>();
  const after = new Map<number, Item[]>();
  const usedBy = new Map<number, number>();
  for (const [sp, js] of bySpace) {
    js.sort((a, b) => a.order - b.order);
    const ch = def.spaces[sp].chains;
    const k = ch.length, jn = js.length;
    const used = Math.min(jn, k);
    const c = k - used;
    const before = Math.ceil(c / 2);
    chains.set(ch[before], js.flatMap((x) => x.items));
    usedBy.set(ch[before], used);
    for (let t = before + 1; t < before + used; t++) chains.set(ch[t], []);
  }
  for (const [id, js] of byNode) { js.sort((a, b) => a.order - b.order); after.set(id, js.flatMap((x) => x.items)); }
  return { chains, after, used: usedBy, picots };
}

/** Node type / tag / loop of a seam stitch. */
export function seamStitch(method: JoinMethod, blo?: boolean): { type: 'sc' | 'slst'; tag?: 'sewn'; loop?: 'blo' } {
  const out: { type: 'sc' | 'slst'; tag?: 'sewn'; loop?: 'blo' } = { type: method === 'sc seam' ? 'sc' : 'slst' };
  if (method === 'whip stitch' || method === 'mattress') out.tag = 'sewn';
  if (blo) out.loop = 'blo';
  return out;
}

/** "side 2 of Motif 4 has 15 stitches, side 4 of Motif 3 has 17" + a fix. */
export function mismatchMessage(mm: JoinMismatch, xName: string, nbName: string, hintDef?: string): string {
  if (mm.reason) return `${xName} ${mm.reason} (${nbName}) — join these sides with a seam instead (e.g. "seam: … with sc seam"), or change one motif's last round.`;
  const fix = hintDef ? `re-solve ${hintDef} to ${mm.countNb} ${mm.unit} per side` : 'make the two sides match';
  const ease = easingAllowed(mm.countX, mm.countNb) ? `, or add ", easing" to ease the difference in` : '';
  const unit = (n: number) => (n === 1 ? mm.unit.replace(/^stitches and chains$/, 'stitch or chain').replace(/spaces$/, 'space').replace(/^stitches$/, 'stitch') : mm.unit);
  return `${xName} has ${mm.countX} ${unit(mm.countX)}, ${nbName} has ${mm.countNb} — the sides must offer the same number of join points; ${fix}${ease}.`;
}
