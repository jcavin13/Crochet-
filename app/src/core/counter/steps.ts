/**
 * Step lists: the counter's view of a pattern. A step is a contiguous range of nodes (the graph's
 * node array is the working order), so the counter is a pointer `nodeIndex` = nodes completed.
 *
 * Granularity:
 *  - 'stitch': one step per node;
 *  - 'group' : one step per notation item occurrence ("ch 3 (counts as dc)", "3 dc in next ch-2 sp",
 *              "(dc, ch 2, dc) in next ch-4 sp", one "inc"); falls back to node.group / chain runs /
 *              node.src when the pattern has no notation;
 *  - 'round' : one step per round.
 *
 * Pure and deterministic; no DOM.
 */
import { anchorsOf, colorOf, describeNode, roundSummary, stitchCounting } from '../graph/queries';
import { isJoin, joinTargets } from '../project/pieces';
import { pieceHeader, sameAsOf } from '../project/describe';
import type { Graph, Node, Pattern, SrcSpan, Terms } from '../graph/types';
import type { Item, PatternAst, RoundAst, Span, Target } from '../notation/ast';
import { parse } from '../notation/parser';
import { nameOf } from '../notation/vocab';
import { roundRepeats, type RepeatPos } from './repeats';
import { anchorKey, graphStepText, nodeText, printItem, printRound } from './text';

export type Granularity = 'stitch' | 'group' | 'round';
export const GRANULARITIES: readonly Granularity[] = ['stitch', 'group', 'round'];

export interface Step {
  index: number;
  /** first node id (inclusive) */
  first: number;
  /** last node id (inclusive) */
  last: number;
  round: number;
  /** Instruction, e.g. "3 dc in next ch-2 sp", "ch 3 (counts as dc)", "sl st to join". */
  text: string;
  /** What the first worked node goes into, e.g. "ch-2 sp of Rnd 4", "ring". */
  into?: string;
  /** Stitch-counting nodes of the round before this step. */
  countBefore: number;
  /** Stitch-counting nodes in this step. */
  counts: number;
  /** round.stitchCount */
  roundCount: number;
  /** Position in the round's repeat, when the round is periodic. */
  repeat?: RepeatPos;
  /** Source span of the item (or targeted group) the step comes from, to highlight the notation. */
  src?: SrcSpan;
  /** Span of the enclosing repeat / repeated group, if any. */
  repeatSrc?: SrcSpan;
  /** Last step of its round. */
  endsRound: boolean;
  /** Working colour (palette key) of the step's first node, when the pattern records colours (notation.md 3.10). */
  color?: string;
  /** Projects (spec/project.md 5): index into graph.pieces. */
  piece?: number;
  /** Projects: the step is a join — the pieces it joins into ("Motif 1"). */
  join?: string[];
  /**
   * The yarn changes in this step: "change to B (Sage)" — at its first node (or, for a round
   * step, somewhere inside it: `at` is the node). Absent where the colour carries on.
   */
  colorChange?: { key: string; name: string; hex?: string; at: number; text: string };
}

export interface RoundInfo {
  index: number;
  label: string;
  /** step index range [firstStep, lastStep] (inclusive); -1 when the round has no nodes */
  firstStep: number;
  lastStep: number;
  /** The round's notation line in the requested terms (from the AST) when available. */
  line?: string;
  /** Period info for repeats in this round. */
  repeats?: { period: number; total: number };
  /**
   * A note to show before the round starts: for a round of reverse sc (notation.md 3.14), "Reverse sc
   * (crab stitch): do not turn — work backwards, from left to right, along Rnd 1."
   */
  banner?: string;
}

export interface StepList {
  granularity: Granularity;
  terms: Terms;
  steps: Step[];
  rounds: RoundInfo[];
  /** stepOfNode[i] = index of the step containing node i */
  stepOfNode: Int32Array;
  /** countPrefix[i] = stitch-counting nodes among nodes[0..i) (length nodes+1) */
  countPrefix: Int32Array;
  nodeCount: number;
  /** true when step texts came from the notation AST */
  fromNotation: boolean;
  /** Projects (spec/project.md 5): one entry per piece, in working order. */
  pieces?: PieceSteps[];
}

/** A piece of a project, as the counter shows it. */
export interface PieceSteps {
  id: number;
  name: string;
  role: string;
  /** "Motif 5 of 12 — Square, joined on sides 1 and 4 (to …)" */
  header: string;
  /** step index range (inclusive); -1 when the piece has no nodes */
  firstStep: number;
  lastStep: number;
  /** an earlier identical copy (same definition and colourway): "same as Motif 1, but joined on side 4 to Motif 1" */
  sameAs?: number;
  sameAsText?: string;
  /** step indices of its join stitches */
  joinSteps: number[];
}

export interface StepOptions {
  granularity?: Granularity;
  terms?: Terms;
  /** Parsed AST of pattern.notation (pass to avoid re-parsing); null = ignore the notation. */
  ast?: PatternAst | null;
}

/* ------------------------------------------------------------------- AST unit index */

interface Unit {
  /** key of the unit (span of the item or targeted group) */
  key: string;
  item: Item;
  span: Span;
  /** order of each leaf inside the unit (for splitting repeated occurrences of a group) */
  leafOrder: Map<string, number>;
  /** for a unit that is the only item of a repeat body: nodes per occurrence (to split runs) */
  perOcc?: number;
  /** nodes one step of this unit makes, when that is a fixed number (what its text says) */
  one?: number;
  /** a group with a repeat inside it: an occurrence ends after `one` nodes, not where its first stitch comes again */
  nested?: boolean;
  /** steps one occurrence of the item is cut into: "6 inc" 6, "(dc, ch 1) in each of next 7 sts" 7; undefined: until the next item */
  parts?: number;
  /** the unit makes compound groups (inc/shell/V) one per step */
  splitGroups: boolean;
  /** "2 dc in each st around": one step per target */
  each: boolean;
  repeatSpan?: Span;
  prefix: string[];
  suffix: string[];
}

const spanKey = (s: { line: number; col: number; endLine?: number; endCol?: number }) => `${s.line}:${s.col}-${s.endLine ?? s.line}:${s.endCol ?? s.col}`;

const NO_NODES = new Set<Item['kind']>(['skip', 'turn', 'noTurn', 'ring', 'fasten', 'otherSide', 'cord', 'leave', 'along', 'color']);

/** Step text of reverse sc (notation.md 3.14): which way to work. */
export function reverseNote(terms: Terms): string {
  return `${terms === 'US' ? 'reverse sc' : 'reverse dc'} — work left to right`;
}

/** Banner of a round of reverse sc (notation.md 3.14), or undefined. */
export function reverseBanner(graph: Graph, r: number, terms: Terms): string | undefined {
  const R = graph.rounds[r];
  if (!R?.reversed) return undefined;
  const below = r > 0 ? graph.rounds[r - 1]?.label : undefined;
  const kw = R.kind === 'row' ? 'row' : 'round';
  return `${terms === 'US' ? 'Reverse sc' : 'Reverse dc'} (crab stitch): do not turn — work this ${kw} backwards, from left to right${below ? `, along ${below}` : ''} (right-handed; left-handed: right to left).`;
}

/** In how many places in a row a target puts its item: "in next 7 sts" 7; undefined: not a fixed number. */
function placesOf(t: Target | undefined): number | undefined {
  // "each ch of next ch-3 sp": as many as the space has chains
  if (t?.chain === 'each') return undefined;
  const p = t?.place;
  if (p?.kind === 'each') return p.n;
  return p?.kind === 'next' ? p.n ?? 1 : 1;
}

/** Nodes one occurrence of an item makes, when it is a fixed number. */
function nodesPerOccurrence(it: Item): number | undefined {
  switch (it.kind) {
    case 'chain': return it.n;
    case 'join': case 'ringJoin': return 1;
    case 'stitch': {
      if (it.target?.place.kind === 'each') return undefined;
      const per = it.spec.kind === 'inc' || it.spec.kind === 'clones' ? 2 : it.spec.kind === 'shell' ? it.spec.n : it.spec.kind === 'v' ? 3 : 1;
      // one stitch over several places ("dc3tog in next 3 sts", "cl over next 3 sts"), else one in each
      const places = it.legs || it.spec.kind === 'tog' || it.target?.prep === 'over' ? 1 : placesOf(it.target);
      return places === undefined ? undefined : per * (it.count ?? 1) * (it.times ?? 1) * places;
    }
    case 'group': {
      if (it.times && it.times.kind !== 'n') return undefined;
      const inside = nodesInside(it.items), places = placesOf(it.target);
      return inside === undefined || places === undefined ? undefined : inside * places * (it.times?.kind === 'n' ? it.times.n : 1);
    }
    case 'repeat': {
      const inside = nodesInside(it.items);
      return inside === undefined || it.times.kind !== 'n' ? undefined : inside * it.times.n;
    }
    default: return undefined;
  }
}

function nodesInside(items: Item[]): number | undefined {
  let sum = 0;
  for (const c of items) {
    if (NO_NODES.has(c.kind)) continue;
    const k = nodesPerOccurrence(c);
    if (k === undefined) return undefined;
    sum += k;
  }
  return sum;
}

function leafSpans(it: Item, out: Span[]): void {
  if (it.kind === 'group' || it.kind === 'repeat') for (const c of it.items) leafSpans(c, out);
  else out.push(it.span);
}

/** A group whose parts have places of their own: more than a handful of stitches into one place. */
function isArm(g: Extract<Item, { kind: 'group' }>): boolean {
  const n = placesOf(g.target);
  return !g.times && n === 1 && g.items.length >= 5 && g.items.some((c) => c.kind === 'stitch' && !!c.target) && !g.items.some((c) => c.kind === 'group' || c.kind === 'repeat');
}

/** An item without stitches between two repeats ("*…* x6, sk 2 sts, *…* x6"): it belongs to the step between `after` and `before`. */
interface Between { after?: Unit; before?: Unit; text: string }

function indexUnits(ast: PatternAst, terms: Terms): { units: Map<string, Unit>; between: Between[] } {
  const units = new Map<string, Unit>();
  const between: Between[] = [];
  /** first and last unit of each item of a list (a repeat: of what is in it) */
  type Ends = { first?: Unit; last?: Unit; own?: Unit };
  const visit = (items: Item[], repeatSpan: Span | undefined, single: boolean): Ends => {
    const made: (Ends | undefined)[] = [];
    for (const it of items) {
      if (it.kind === 'repeat' || (it.kind === 'group' && !it.target)) {
        const rs = it.kind === 'repeat' || it.times ? it.span : repeatSpan;
        made.push(visit(it.items, rs, it.items.filter((c) => !NO_NODES.has(c.kind)).length === 1 && (it.kind === 'repeat' || !!it.times)));
        continue;
      }
      if (NO_NODES.has(it.kind)) { made.push(undefined); continue; }
      // a whole arm in one place ("(sc, ch 16, sl st in 4th ch from hook, …, sc) in next ch-2 sp"):
      // its parts have places of their own, and nobody remembers forty stitches at once
      if (it.kind === 'group' && it.target && isArm(it)) {
        const at = it.target;
        let first = true;
        const parts = it.items.map((c): Item => {
          if (c.kind !== 'stitch' || c.target || c.spec.kind === 'picot') return c;
          const here: Target = first ? at : { ...at, place: at.place.kind === 'ring' ? at.place : { kind: 'same', unit: at.place.kind === 'next' || at.place.kind === 'same' || at.place.kind === 'first' || at.place.kind === 'last' ? at.place.unit : { kind: 'st' } } };
          first = false;
          return { ...c, target: here };
        });
        made.push(visit(parts, repeatSpan, false));
        continue;
      }
      const spans: Span[] = [];
      leafSpans(it, spans);
      const u: Unit = {
        key: spanKey(it.span), item: it, span: it.span, leafOrder: new Map(spans.map((s, i) => [spanKey(s), i])),
        perOcc: single ? nodesPerOccurrence(it) : undefined,
        splitGroups: it.kind === 'stitch', each: false, repeatSpan, prefix: [], suffix: [], parts: 1,
      };
      if (it.kind === 'stitch' && it.target?.place.kind === 'each') {
        u.each = true;
        u.perOcc = nodesPerOccurrence({ ...it, target: undefined, count: it.count ?? 1 });
        u.one = u.perOcc;
        u.parts = it.target.chain ? undefined : it.target.place.n;
      } else if (it.kind === 'group') {
        u.one = nodesInside(it.items);
        u.nested = it.items.some((c) => c.kind === 'repeat' || (c.kind === 'group' && !!c.times));
        const places = placesOf(it.target);
        u.parts = places === undefined || (it.times && it.times.kind !== 'n') ? undefined : places * (it.times?.kind === 'n' ? it.times.n : 1);
        if (single) u.perOcc = u.one;
      } else {
        u.one = nodesPerOccurrence(it);
      }
      for (const s of spans) units.set(spanKey(s), u);
      made.push({ first: u, last: u, own: u });
    }
    const real = made.filter((m): m is Ends => !!m && !!m.first);
    // attach node-less items (sk, turn, mr, fasten off) to a neighbour
    items.forEach((it, i) => {
      // (a change of colour is a step of its own, `colorChange`)
      if (!NO_NODES.has(it.kind) || it.kind === 'color') return;
      const txt = printItem(it, terms);
      let a = i - 1, b = i + 1, recoloured = false;
      while (a >= 0 && !made[a]) { if (items[a].kind === 'color') recoloured = true; a--; }
      while (b < items.length && !made[b]) b++;
      const prev = made[a], next = made[b];
      // a ring, or taking up a cord (notation.md 3.17), goes with the stitches after it
      const forward = it.kind === 'ring' || it.kind === 'along' || (it.kind === 'cord' && it.action === 'start');
      if (prev?.own && !forward && !(recoloured && next)) prev.own.suffix.push(txt);
      else if (next?.own) next.own.prefix.push(txt);
      else if (prev?.own) prev.own.suffix.push(txt);
      // next to a repeat: once, where the work passes from the one to the other
      else if (prev?.last || next?.first) between.push({ after: prev?.last, before: next?.first, text: txt });
    });
    return { first: real[0]?.first, last: real[real.length - 1]?.last };
  };
  for (const r of astRounds(ast)) visit(r.items, undefined, false);
  return { units, between };
}

/** The item with its count dropped ("6 inc" → "inc") for a unit split into one step per group or per place. */
function singleText(u: Unit, terms: Terms): string {
  const it = u.item;
  const here = <P extends Target['place']>(place: P): Target['place'] => (place.kind === 'each' || (place.kind === 'next' && (place.n ?? 1) !== 1) ? { kind: 'next', unit: place.unit } : place);
  if (it.kind === 'group') return printItem({ ...it, times: undefined, target: it.target && { ...it.target, place: here(it.target.place) } }, terms);
  if (it.kind !== 'stitch') return printItem(it, terms);
  if (u.each && it.target?.place.kind === 'each') {
    const place = it.target.place;
    const grouped = it.spec.kind === 'inc' || it.spec.kind === 'shell' || it.spec.kind === 'v';
    return printItem({ ...it, count: grouped ? undefined : it.count, times: undefined, target: { ...it.target, place: { kind: 'next', unit: place.unit } } }, terms);
  }
  return printItem({ ...it, count: undefined, times: undefined, ...(it.target ? { target: { ...it.target, place: here(it.target.place) } } : {}) }, terms);
}

/* ------------------------------------------------------------------- helpers */

function roundOfAstLine(ast: PatternAst): Map<number, RoundAst> {
  const m = new Map<number, RoundAst>();
  for (const r of astRounds(ast)) m.set(r.label.span.line, r);
  return m;
}

/** Every round of a pattern AST: a project's piece definitions and borders included. */
export function astRounds(ast: PatternAst): RoundAst[] {
  if (!ast.project) return ast.rounds;
  const out = ast.rounds.slice();
  for (const s of ast.project.sections) if (s.kind === 'piece' || s.kind === 'border') out.push(...s.rounds);
  return out;
}

function describeInto(graph: Graph, n: Node, terms: Terms): string | undefined {
  const a = anchorsOf(graph, n.id)[0];
  if (!a) return undefined;
  const label = (r: number) => graph.rounds[r]?.label ?? `round ${r + 1}`;
  if (a.kind === 'space') {
    if (a.space.kind === 'ring') return 'the ring';
    return `ch-${a.space.chains.length} sp of ${label(a.space.round)}`;
  }
  const t = a.node;
  if (t.round === n.round) {
    if (t.type === 'ch' && !t.countsAs) return graph.spaces.some((sp) => sp.kind === 'ring' && sp.chains[0] === t.id) ? 'first ch' : 'ch of this round';
    return 'first st of this round';
  }
  const k = t.type === 'ch' ? (t.countsAs ? `top of ${graph.rounds[t.round]?.kind === 'row' ? 'turning' : 'beg'} ch` : 'ch') : (nodeKey(t, terms));
  return `${k} of ${label(t.round)}`;
}

function nodeKey(t: Node, terms: Terms): string {
  if (t.tag === 'cluster') return 'cl';
  if (t.type === 'picot' || t.type === 'puff') return t.type;
  if (t.type === 'popcorn') return 'pc';
  return nameOf(t.type, terms);
}

const toSrc = (s: Span): SrcSpan => ({ line: s.line, col: s.col, endLine: s.endLine, endCol: s.endCol });

/** Parse the pattern's notation once (or null when it has none). */
export function patternAst(pattern: Pattern): PatternAst | null {
  if (!pattern.notation) return null;
  try { return parse(pattern.notation).ast; } catch { return null; }
}

/* ------------------------------------------------------------------- build */

export function buildSteps(pattern: Pattern, opts: StepOptions = {}): StepList {
  const granularity = opts.granularity ?? 'group';
  const terms = opts.terms ?? 'US';
  const graph = pattern.graph;
  const N = graph.nodes.length;
  const ast = opts.ast === undefined ? patternAst(pattern) : opts.ast;
  const idx = ast ? indexUnits(ast, terms) : undefined;
  const astByLine = ast ? roundOfAstLine(ast) : undefined;

  const countPrefix = new Int32Array(N + 1);
  for (let i = 0; i < N; i++) countPrefix[i + 1] = countPrefix[i] + (stitchCounting(graph.nodes[i]) ? 1 : 0);

  const unitOf = (n: Node): Unit | undefined => (idx && n.src ? idx.units.get(spanKey(n.src)) : undefined);

  // ---- ranges per granularity
  const ranges: { first: number; last: number; unit?: Unit; split?: boolean; part?: number }[] = [];
  for (const R of graph.rounds) {
    if (R.first < 0) continue;
    if (granularity === 'round') { ranges.push({ first: R.first, last: R.last }); continue; }
    if (granularity === 'stitch') { for (let i = R.first; i <= R.last; i++) ranges.push({ first: i, last: i }); continue; }
    let i = R.first;
    while (i <= R.last) {
      const a = graph.nodes[i];
      const u = unitOf(a);
      let j = i;
      let split = false;
      if (u) {
        let occCount = 1;
        while (j + 1 <= R.last) {
          const b = graph.nodes[j + 1];
          if (unitOf(b) !== u) break;
          const prev = graph.nodes[j];
          if (u.splitGroups && (a.group || b.group) && (prev.group?.id !== b.group?.id)) { split = true; break; }
          if (u.leafOrder.size > 1 && !(u.nested && u.one)) {
            const lo = u.leafOrder.get(spanKey(b.src!)) ?? 0;
            const lp = u.leafOrder.get(spanKey(prev.src!)) ?? 0;
            if (lo < lp) break; // a new occurrence of the group starts
          }
          if (u.perOcc && occCount >= u.perOcc) break;
          if (u.nested && u.one && occCount >= u.one) break;
          occCount++;
          j++;
        }
        if ((u.splitGroups && a.group) || u.each || (u.item.kind === 'group' && u.parts !== 1)) split = true;
      } else {
        // fallback: same src (if any) + same compound group; chain runs; else single node
        while (j + 1 <= R.last) {
          const prev = graph.nodes[j];
          const b = graph.nodes[j + 1];
          if (unitOf(b)) break;
          if (a.src || b.src) {
            if (!a.src || !b.src || spanKey(a.src) !== spanKey(b.src)) break;
            if ((prev.group?.id ?? -1) !== (b.group?.id ?? -1)) break;
          } else if (a.group) {
            if (b.group?.id !== a.group.id || b.group.kind !== a.group.kind) break;
          } else if (a.type === 'ch' && !a.group) {
            if (b.type !== 'ch' || b.group || (prev.countsAs && b.role === 'tch')) break;
          } else break;
          j++;
        }
      }
      ranges.push({ first: i, last: j, unit: u, split });
      i = j + 1;
    }
  }
  // which part of its item a step is, for one cut into several ("6 inc": six)
  const partsOf = (u: Unit): number | undefined => {
    const it = u.item;
    if (u.each || it.kind !== 'stitch' || !(it.spec.kind === 'inc' || it.spec.kind === 'shell' || it.spec.kind === 'v')) return u.parts;
    const places = placesOf(it.target);
    return places === undefined ? undefined : (it.count ?? 1) * (it.times ?? 1) * places;
  };
  ranges.forEach((g, k) => {
    if (!g.unit) return;
    const p = ranges[k - 1], n = partsOf(g.unit);
    const goesOn = p?.unit === g.unit && graph.nodes[p.last].round === graph.nodes[g.first].round;
    g.part = goesOn && (n === undefined || p.part! + 1 < n) ? p.part! + 1 : 0;
  });

  // ---- repeats per round
  const repeatByRound = graph.rounds.map((_, r) => roundRepeats(graph, r, terms));

  // ---- steps
  const steps: Step[] = [];
  const stepOfNode = new Int32Array(N).fill(-1);
  let used = new Set<string>();
  let curRound = -1;
  /** the text of a step that comes from one unit of the notation: what goes before it, the item, what goes after it */
  const unitText = (k: number, ids: number[]): string => {
    const rg = ranges[k], u = rg.unit!, p = ranges[k - 1], n = ranges[k + 1];
    const round = graph.nodes[rg.first].round;
    const prevU = p && graph.nodes[p.last].round === round ? p.unit : undefined, nextU = n && graph.nodes[n.first].round === round ? n.unit : undefined;
    const starts = rg.part === 0, ends = !(n && nextU === u && n.part! > 0);
    // what the item says it makes and what this step makes are the same, or the stitches speak for
    // themselves (a corner taken apart by a join)
    const agrees = u.one === undefined || rg.split || u.one === ids.length;
    const body = !agrees ? graphStepText(graph, ids, terms, used) : rg.split ? singleText(u, terms) : printItem(u.item, terms);
    const sameItem = prevU === u && p!.last + 1 === rg.first && !agrees, restOfItem = nextU === u && !agrees;
    return [
      ...(starts ? idx!.between.filter((b) => b.before === u && (b.after ? b.after === prevU && !(u === b.after && rg.part! > 0) : !prevU)).map((b) => b.text) : []),
      ...(starts && !sameItem ? u.prefix : []), body, ...(ends && !restOfItem ? u.suffix : []),
      ...(ends ? idx!.between.filter((b) => !b.before && b.after === u && !nextU).map((b) => b.text) : []),
    ].join(', ');
  };
  for (let k = 0; k < ranges.length; k++) {
    const rg = ranges[k];
    const n0 = graph.nodes[rg.first];
    const r = n0.round;
    if (r !== curRound) { used = new Set(); curRound = r; }
    const R = graph.rounds[r];
    const ids: number[] = [];
    for (let i = rg.first; i <= rg.last; i++) ids.push(i);
    let text: string;
    let src: SrcSpan | undefined;
    let repeatSrc: SrcSpan | undefined;
    if (granularity === 'round') {
      const ra = R.src && astByLine?.get(R.src.line);
      text = ra ? printRound(ra, R.label, terms) : roundPlain(graph, r, terms);
      if (R.src) src = { line: R.src.line, col: 1, endLine: R.src.endLine ?? R.src.line };
    } else if (granularity === 'stitch') {
      text = nodeText(graph, rg.first, terms);
      const u = unitOf(n0);
      src = n0.src ? { ...n0.src } : undefined;
      if (u?.repeatSpan) repeatSrc = toSrc(u.repeatSpan);
    } else if (rg.unit) {
      text = unitText(k, ids);
      src = toSrc(rg.unit.span);
      if (rg.unit.repeatSpan) repeatSrc = toSrc(rg.unit.repeatSpan);
    } else {
      text = graphStepText(graph, ids, terms, used);
      src = n0.src ? { ...n0.src } : undefined;
    }
    // reverse sc (crab stitch, 3.14): say which way to work
    if (granularity !== 'round' && ids.some((i) => graph.nodes[i].type === 'rsc')) text += ` (${reverseNote(terms)})`;
    for (const id of ids) for (let k = 0; k < graph.nodes[id].into.length; k++) { const key = anchorKey(graph.nodes[id], k); if (key) used.add(key); }
    const worked = ids.map((i) => graph.nodes[i]).find((n) => n.into.length > 0);
    const rep = repeatByRound[r];
    let repeat: RepeatPos | undefined;
    if (rep && granularity !== 'round') {
      for (const id of ids) { const p = rep.byNode.get(id); if (p) { repeat = p; break; } }
    }
    const step: Step = {
      index: steps.length, first: rg.first, last: rg.last, round: r, text,
      countBefore: countPrefix[rg.first] - countPrefix[R.first],
      counts: countPrefix[rg.last + 1] - countPrefix[rg.first],
      roundCount: R.stitchCount,
      endsRound: rg.last === R.last,
    };
    if (worked && granularity !== 'round') { const into = describeInto(graph, worked, terms); if (into) step.into = into; }
    if (repeat) step.repeat = repeat;
    if (src) step.src = src;
    if (repeatSrc) step.repeatSrc = repeatSrc;
    for (const id of ids) stepOfNode[id] = step.index;
    steps.push(step);
  }

  const rounds: RoundInfo[] = graph.rounds.map((R, r) => {
    const info: RoundInfo = { index: r, label: R.label, firstStep: -1, lastStep: -1 };
    if (R.first >= 0) { info.firstStep = stepOfNode[R.first]; info.lastStep = stepOfNode[R.last]; }
    const ra = R.src && astByLine?.get(R.src.line);
    if (ra) info.line = printRound(ra, R.label, terms);
    const rep = repeatByRound[r];
    if (rep) info.repeats = { period: rep.period, total: rep.total };
    const banner = reverseBanner(graph, r, terms);
    if (banner) info.banner = banner;
    return info;
  });

  // colour changes (notation.md 3.10): the working colour of every step, and the step where the yarn changes
  if (graph.nodes.some((n) => n.color !== undefined)) {
    const pal = pattern.meta?.palette ?? [];
    for (const st of steps) {
      st.color = colorOf(graph, st.first);
      for (let i = st.first; i <= st.last; i++) {
        const c = graph.nodes[i].color;
        if (c === undefined) continue;
        const e = pal.find((x) => x.key === c);
        const name = e?.name && e.name !== c ? e.name : '';
        st.colorChange = { key: c, name: name || c, ...(e?.hex ? { hex: e.hex } : {}), at: i, text: `change to ${c}${name ? ` (${name})` : ''}` };
        break;
      }
    }
  }
  const out: StepList = { granularity, terms, steps, rounds, stepOfNode, countPrefix, nodeCount: N, fromNotation: !!idx };
  if (graph.pieces) out.pieces = projectSteps(graph, steps, stepOfNode, terms);
  return out;
}

/**
 * Where the steps of `list` stand in another writing of the same pattern (in the other terms): both have the same stitches, `from` and
 * `to` with their syntax trees. Much quicker than building the steps again.
 */
export function placesIn(list: StepList, from: { pattern: Pattern; ast: PatternAst }, to: { pattern: Pattern; ast: PatternAst }): Pick<Step, 'src' | 'repeatSrc'>[] {
  const a = indexUnits(from.ast, list.terms).units, b = indexUnits(to.ast, list.terms).units, G = from.pattern.graph, H = to.pattern.graph;
  return list.steps.map((s) => {
    if (list.granularity === 'round') { const R = H.rounds[s.round].src; return R ? { src: { line: R.line, col: 1, endLine: R.endLine ?? R.line } } : {}; }
    const n = G.nodes[s.first].src, m = H.nodes[s.first].src, u = n && a.get(spanKey(n)), v = m && b.get(spanKey(m));
    const whole = list.granularity === 'group' && u && v && s.src && spanKey(toSrc(u.span)) === spanKey(s.src);
    const src = whole ? toSrc(v.span) : m && { ...m };
    return { ...(src ? { src } : {}), ...(s.repeatSrc && v?.repeatSpan ? { repeatSrc: toSrc(v.repeatSpan) } : {}) };
  });
}

/** Projects: piece of every step, join steps described with the neighbour, a header per piece. */
function projectSteps(graph: Graph, steps: Step[], stepOfNode: Int32Array, terms: Terms): PieceSteps[] {
  const pieces = graph.pieces!;
  for (const st of steps) {
    st.piece = graph.rounds[st.round]?.piece ?? 0;
    const ids: number[] = [];
    for (let i = st.first; i <= st.last; i++) ids.push(i);
    const joins = ids.filter((i) => isJoin(graph, i));
    if (joins.length && joins.length === ids.length) {
      st.text = joins.map((i) => describeNode(graph, i, { terms })).join(', then ');
      st.join = [...new Set(joins.flatMap((i) => joinTargets(graph, i)).map((p) => pieces[p]?.name ?? ''))];
      delete st.into;
    } else if (joins.length) {
      st.join = [...new Set(joins.flatMap((i) => joinTargets(graph, i)).map((p) => pieces[p]?.name ?? ''))];
    }
  }
  // a notation item split by a join (a corner "(3 dc, ch 2, 3 dc)" round a join slip stitch): its
  // parts say what they make, not the definition's whole item
  steps.forEach((st, k) => {
    if (st.join || !st.src) return;
    const near = [steps[k - 1], steps[k + 1]].some((o) => o?.join && o.round === st.round && o.src && graph.nodes[o.first].src && (steps[k - 1] === o ? steps[k - 2] : steps[k + 2])?.src?.line === st.src!.line && (steps[k - 1] === o ? steps[k - 2] : steps[k + 2])?.src?.col === st.src!.col);
    if (!near) return;
    const ids: number[] = [];
    for (let i = st.first; i <= st.last; i++) ids.push(i);
    // "next" or "same": the anchors already worked earlier in the round (the part after the join
    // goes on in the same space)
    const used = new Set<string>();
    const R = graph.rounds[st.round];
    for (let i = R.first; i < st.first; i++) for (let k = 0; k < graph.nodes[i].into.length; k++) { const key = anchorKey(graph.nodes[i], k); if (key) used.add(key); }
    st.text = graphStepText(graph, ids, terms, used);
  });
  return pieces.map((P) => {
    const first = P.firstNode >= 0 ? stepOfNode[P.firstNode] : -1;
    const last = P.firstNode >= 0 ? stepOfNode[P.lastNode] : -1;
    const ps: PieceSteps = { id: P.id, name: P.name, role: P.role, header: pieceHeader(graph, P.id), firstStep: first, lastStep: last, joinSteps: [] };
    if (first >= 0) for (let k = first; k <= last; k++) if (steps[k].join) ps.joinSteps.push(k);
    const same = sameAsOf(graph, P.id);
    if (same !== undefined) {
      ps.sameAs = same;
      const js = P.joins ?? [];
      const diff = js.length
        ? `, but joined as you go on its last round: ${js.map((j) => (j.point !== undefined ? `point ${j.point} to point ${j.toPoint} of ${pieces[j.to].name}` : `side ${j.side} to side ${j.toSide} of ${pieces[j.to].name}`)).join(' and ')}`
        : ' (not joined)';
      ps.sameAsText = `Same as ${pieces[same].name}${diff}.`;
    }
    return ps;
  });
}

function roundPlain(graph: Graph, r: number, terms: Terms): string {
  const e = roundExpectation(graph, r, terms);
  return `${graph.rounds[r].label}: ${e.parts.join(', ') || 'no stitches'}`;
}

/* ------------------------------------------------------------------- queries */

/** Step containing the pointer; steps.length when the piece is finished. */
export function stepAt(list: StepList, nodeIndex: number): number {
  if (nodeIndex >= list.nodeCount) return list.steps.length;
  if (nodeIndex < 0) return 0;
  return list.stepOfNode[nodeIndex];
}

export interface Position {
  round: number;
  /** stitch-counting nodes completed in the round */
  done: number;
  /** round.stitchCount */
  total: number;
  /** nodes completed in the round / nodes in the round */
  nodeFraction: number;
  /** nodes completed / all nodes */
  pieceFraction: number;
  finished: boolean;
}

export function positionOf(list: StepList, graph: Graph, nodeIndex: number): Position {
  const N = list.nodeCount;
  const finished = nodeIndex >= N;
  if (N === 0) return { round: 0, done: 0, total: 0, nodeFraction: 0, pieceFraction: 1, finished: true };
  const id = Math.min(Math.max(nodeIndex, 0), N - 1);
  const r = finished ? graph.nodes[N - 1].round : graph.nodes[id].round;
  const R = graph.rounds[r];
  const upto = finished ? N : nodeIndex;
  const done = list.countPrefix[upto] - list.countPrefix[R.first];
  const len = R.last - R.first + 1;
  return {
    round: r, done, total: R.stitchCount,
    nodeFraction: len > 0 ? (upto - R.first) / len : 1,
    pieceFraction: upto / N, finished,
  };
}

/** "stitch 14 of 32" (the first stitch the step makes), or "after stitch 13 of 32" for chains/sl sts. */
export function positionText(step: Step): string {
  if (step.roundCount === 0) return '';
  if (step.counts === 0) return step.countBefore === 0 ? `before stitch 1 of ${step.roundCount}` : `after stitch ${step.countBefore} of ${step.roundCount}`;
  if (step.counts === 1) return `stitch ${step.countBefore + 1} of ${step.roundCount}`;
  return `stitches ${step.countBefore + 1}–${step.countBefore + step.counts} of ${step.roundCount}`;
}

export interface Expectation {
  total: number;
  /** ["32 dc", "16 ch-2 spaces"] */
  parts: string[];
  /** "You should have 32 dc and 16 ch-2 spaces" */
  text: string;
}

const plural = (n: number, w: string) => (n === 1 || w === 'ch' ? w : w.endsWith('ch') ? `${w}es` : `${w}s`);

/** What to count at the end of round r. */
export function roundExpectation(graph: Graph, r: number, terms: Terms = 'US'): Expectation {
  const s = roundSummary(graph, r, { terms });
  const skip = new Set(['ch', nameOf('slst', terms)]);
  const parts: string[] = [];
  const types = Object.entries(s.byType).filter(([k]) => !skip.has(k));
  for (const [k, n] of types) parts.push(`${n} ${k === 'picot' ? plural(n, 'picot') : k}`);
  const lens = Object.keys(s.spaces).map(Number).sort((a, b) => b - a);
  for (const len of lens) { const n = s.spaces[len]; parts.push(`${n} ch-${len} ${n === 1 ? 'space' : 'spaces'}`); }
  const total = s.stitchCount;
  const list = parts.length <= 1 ? parts.join('') : `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`;
  const stitchTypes = types.filter(([k]) => k !== 'picot').length;
  let text = parts.length ? `You should have ${list}` : `You should have ${total} ${plural(total, 'stitch')}`;
  if (stitchTypes > 1 && total > 0) text += ` (${total} stitches in all)`;
  return { total, parts, text };
}
