/**
 * Compiler: AST → stitch graph (notation.md section 3).
 *
 * Model (read this before changing anything):
 *
 *  - Nodes are appended in working order. `pushNode` is the only way to add one.
 *  - Consecutive `ch` nodes form a *chain run*. A run is classified when it closes (a non-ch node
 *    is appended, or the round ends):
 *      ring      — closed by "join to form ring" → ring space whose chains are the run (3.4);
 *      tch       — the run started before any stitch other than sl st in this round → every chain
 *                  gets role "tch", no space;
 *      plain     — foundation round chains, or chains addressed one by one ("2nd ch from hook");
 *                  for a foundation chain (opening the piece's first round, or made in the round
 *                  before) addressed from the hook, the skipped chains at the hook end are the
 *                  turning chain; a petal / point worked from the hook stays plain, tip included;
 *      chsp      — anything else → a chain space.
 *    A counts-as chain (`ch 3 (counts as dc)`) closes its turning part immediately; any extra
 *    chains (`ch 5 (counts as dc, ch 2)`) start a new run.
 *  - Each round sees the previous round's target list (targets.ts), reversed if this round is
 *    turned, and a cursor that starts before the first entry. `take(unit)` moves the cursor
 *    forward to the next entry matching the unit (passing over others) and consumes it.
 *    `lastUsed` is the anchor most recently used (for `same st` and counts-as bases).
 *  - Individual chains (`ch` unit) are addressed through a separate chain cursor, set by
 *    `Nth ch from hook` (runs away from the hook) or by entering the next chain space.
 *  - Target errors (no stitch left, wrong space…) abort the rest of the round; the next round is
 *    then "suppressed": its target/count diagnostics are dropped because they would be cascades.
 */
import type {
  AlongItem, BaseType, ChainItem, CountAnn, Extent, GroupItem, Item, JoinItem, LeaveItem, PatternAst, Place, RepeatItem,
  CordItem, RoundAst, RoundRef, SkipItem, SkippedNote, Span, StitchItem, StitchSpec, Stop, Target, Unit,
} from '../notation/ast';
import { compileProject } from '../project/compile';
import { KNOWN_HEADERS } from '../notation/parser';
import { parseShape, parseShapeFrom } from '../notation/headers';
import { nameOf, skipWord, tchHeight } from '../notation/vocab';
import {
  anchorId, buildTargetsWithSlsts, cornerTargets, entryAnchor, entryMatches, nodeCounts, perimeterTargets, sideRowEnds, unitNoun,
  type Entry as ListEntry, type TargetEntry as Entry,
} from './targets';
import type {
  Anchor, Diagnostic, DiagnosticCode, GroupKind, LoopMod, Meta, Node, Pattern, Round, RoundKind,
  Severity, Space, StitchType,
} from './types';

/** A count part that names something made (a stitch type, clusters, shells…), not `sts` or spaces. */
const countNamesStitches = (u: CountAnn['parts'][number]['unit']): boolean =>
  (u.kind === 'type' && u.type !== 'ch' && u.type !== 'slst') || u.kind === 'cl' || u.kind === 'group' || u.kind === 'tagged';
/** A count annotation as written, "(2 sc, 2 dc)". */
const countText = (count: CountAnn): string => `(${count.parts.map((p) => (p.text ? `${p.n} ${p.text}` : `${p.n}`)).join(', ')})`;

export interface CompileOptions {
  /** Source text, stored as pattern.notation. */
  notation?: string;
  /**
   * Notation-1 files only (the converter `toNotation2`, notation/convert.ts): filled with how each
   * round worked onto a joined round first uses the join stitch, so the converter knows what to
   * rewrite for notation 2.
   */
  hookProbe?: HookEvent[];
}

/**
 * How a round worked onto a joined round (notation 1) first meets the join stitch J (the stitch the
 * hook sits on, notation.md 3.3): `same` — `same st` before any target; `tch` — the base of a
 * counting chain; `take` — the first target taken off the list (`consumedJ`: it was J; `passedJ`:
 * J was passed over to reach it). `path`: the items being compiled, outermost first.
 */
export interface HookEvent {
  round: RoundAst;
  kind: 'same' | 'tch' | 'take';
  path: Item[];
  /** the round walks the round below backwards (turned, reverse sc): J is the last entry */
  turned: boolean;
  /** J is the first entry of the list (the usual case for an unturned round) */
  jFirst: boolean;
  consumedJ?: boolean;
  passedJ?: boolean;
  asJoin?: boolean;
  /** the place is in a leg list: that leg's index */
  leg?: number;
  /** an `each … across/around` place that took the join stitch: how many targets it took */
  slots?: number;
}

export interface CompileResult {
  /** Present only when there are no errors. */
  pattern?: Pattern;
  diagnostics: Diagnostic[];
}

/** Codes whose diagnostics depend on the previous round's targets (suppressed after a broken round). */
const TARGET_FAMILY = new Set<DiagnosticCode>([
  'E_NO_TARGET', 'E_NO_SPACE', 'E_SPACE_LENGTH', 'E_NO_CHAIN', 'E_REPEAT_UNEVEN', 'E_COUNT_MISMATCH', 'W_UNWORKED', 'I_UNWORKED_TCH',
]);

/**
 * Sanity cap on the size of a compiled pattern (R15). The largest crochet object on record — the
 * Lorenz manifold — has about 25 500 stitches; anything beyond this is almost certainly a typo
 * ("ch 200000") and would freeze the chart and the 3D view.
 */
export const MAX_NODES = 50000;

export class TargetError extends Error {
  constructor(public code: DiagnosticCode, public msg: string, public span: Span) {
    super(msg);
  }
}

/**
 * A piece named in a place or a join does not compile, which has been reported already: nothing more to say. The round
 * compiler takes it as any place that is not there, and keeps quiet about an error without words.
 */
export class Silent extends TargetError { constructor() { super('E_UNKNOWN_PIECE', '', { line: 0, col: 0, endLine: 0, endCol: 0 }); } }

interface ChainRun {
  nodes: number[];
  round: number;
  tchCandidate: boolean;
  closed: boolean;
  /** "Nth ch from hook" addressed this run: N-1 chains at the hook end are skipped. */
  hookSkip?: number;
  /** the skipped hook-end chains carry a note (`(skipped ch …)`, 3.4/3.14) that set their roles */
  skipNote?: boolean;
  /** some chain of this run was used as an anchor */
  addressed: boolean;
  fate?: 'tch' | 'plain' | 'chsp' | 'ring';
}

/** A chain cursor: chains addressed one by one (`part: 'base'`: walking the unused loops of a chain). */
interface ChainCursor {
  chains: number[]; pos: number; part?: 'base';
  /** the foundation chain (a plain chain made in the round before): W_UNWORKED counts what is left of it */
  foundation?: boolean;
  /** the chains of a space of the round below: left behind once the round goes on past that space (3.3) */
  space?: boolean;
  /** a chain of this round the round has gone on from (3.2): only `next ch` / `each ch` still walk it */
  left?: boolean;
  /** opened by a slip stitch from the hook (a written-out picot), nothing worked along it yet */
  picot?: boolean;
}

/** A cursor into an earlier round's target list (`… of Rnd 2`, notation.md 3.13). */
interface EarlierCursor {
  /** the round's index */
  index: number;
  label: string;
  targets: Entry[];
  cursor: number;
  used: number[];
  workedSpaceLens: Set<number>;
  lastUsed?: Anchor;
  chainCursor?: ChainCursor;
  /** the list runs against that round's working order (an odd number of turns since) */
  turned: boolean;
  /** `corresponding …` (3.13): a stitch has been worked into that round, so a skip passes places for good */
  begun?: boolean;
}

/** What a repeat body consumes: a unit, in the round just finished or (ref) in an earlier one. */
interface Req { u: Unit; ref?: RoundRef; other?: boolean; /** `corresponding …` (3.13) */ back?: boolean }

/** The other side of an earlier round's plain chains (`other side of next 10 ch of Rnd 4`, 3.13). */
interface OtherSide {
  index: number;
  label: string;
  /** chain ids, in this round's direction (runs in working order, each from base to tip) */
  list: number[];
  /** the chain run each entry belongs to */
  runOf: number[];
  pos: number;
  /** the other side of this round's own chain, the one just worked back from the hook (3.13) */
  own?: boolean;
}

interface RoundState {
  index: number;
  label: string;
  kind: RoundKind;
  ast: RoundAst;
  prevLabel?: string;
  targets: Entry[];
  cursor: number;
  /** target-list indices this round consumed or skipped, in order (for the closing-arc rule) */
  used: number[];
  /** chain lengths of the previous round's spaces this round worked into */
  workedSpaceLens: Set<number>;
  lastUsed?: Anchor;
  /** id of the first node of this round */
  start: number;
  firstStitch?: number;
  /**
   * The round opens with a chain loop (`ch 5 (loop)` before any stitch, slip stitches aside): the
   * loop's base, where the yarn stood when the round began. A plain `join` closes the round there
   * (notation.md 3.5).
   */
  loopBase?: Anchor;
  /** a node other than ch / sl st has been made in this round */
  madeStitch: boolean;
  /**
   * (E4, 2026-12-10) A `turn` written in a row after its first stitch: where it was written and how
   * many nodes there were then. It is noted (I_REDUNDANT_TURN) at the end of the row only when
   * stitches other than chains follow it; a turn at the end of a row is the usual way to write one.
   */
  rowTurn?: { span: Span; at: number };
  /**
   * The round is made only of slip stitches and chains, in two or more chain runs: every chain run
   * is a chain loop of the round, none a turning chain (notation.md 3.4).
   */
  slipLoops?: boolean;
  ringThisRound?: number;
  openRun?: ChainRun;
  /** `part: 'base'`: walking the unused loops (other side) of a chain */
  chainCursor?: ChainCursor;
  /**
   * Chain cursors left unfinished when a branch was started from the hook (`ch 5, sc in 2nd ch
   * from hook, …`): when the branch's chains are used up, `next ch` goes on down the spine
   * (notation.md 3.13). Cleared when the round goes back to the target list.
   */
  chainStack?: ChainCursor[];
  /** the last item the round is worked with (not a turn, colour change or fastening off) */
  lastItem?: Item;
  /**
   * The round below is a bare foundation chain (a plain chain run, no stitch or space targets): it
   * stays reachable as `next ch` after this round starts chains of its own (`Foundation: ch 30.`,
   * `Row 1: *ch 5, sk next 2 ch, sl st in next ch* x10`; notation.md 3.4).
   */
  foundation?: ChainRun;
  /** the round works into picots: its target lists include them (notation.md 3.13) */
  picots?: boolean;
  /** some picot was worked into (W_UNWORKED then counts the picots left) */
  workedPicot?: boolean;
  /** the round works into slip stitches: its target lists include them (notation.md 3.13) */
  slsts?: boolean;
  /** some slip stitch was worked into (W_UNWORKED then counts the slip stitches left) */
  workedSlst?: boolean;
  /** the round works into rings made by closing a chain (`next ring of Rnd 2`): its lists include them (N1) */
  rings?: boolean;
  /** some ring entry was worked into (W_UNWORKED then counts the rings left) */
  workedRing?: boolean;
  /**
   * A padding cord or a ring held along this round only, from its label (`Rnd 5 (over cord):`,
   * notation.md 3.17), unless `drop cord` puts it down; the stitches made meanwhile are marked `over`.
   * (`working over cord` holds one across rounds: Compiler.cordHeld.)
   */
  cord?: { what: 'cord' | 'ring'; word: string };
  /** the round works into knot stitches: its target lists include them (notation.md 3.15) */
  knots?: boolean;
  /** some knot entry was worked into (W_UNWORKED then counts the knots left) */
  workedKnot?: boolean;
  /** `leave rem sts unworked` (3.15): a short row; what it leaves is held for a later row */
  leave?: LeaveItem;
  /** a row worked along the row ends of one side of the rows below (3.15) */
  sideRow?: boolean;
  /** `ch 4 (counts as leg)` (N8): the chain's base, the first leg of the decrease or cluster made next */
  pendingLeg?: { base: Anchor; span: Span };
  /**
   * Notation 2: the round opened with a chain loop rising from the join slip stitch of the round
   * below, whose stitch J the hook sat on: the loop stands on J, so J left at the end is not unworked
   * (notation.md 3.3.1, N7).
   */
  loopOnJoin?: boolean;
  /** cursors into earlier rounds (`… of Rnd 2`, notation.md 3.13), by round index */
  earlier?: Map<number, EarlierCursor>;
  /** cursors into rounds of another piece met backwards (`corresponding … of Rnd 11 of First half`, 3.13) */
  corresponding?: Map<number, EarlierCursor>;
  /** some target of an earlier round was worked into */
  usedEarlier?: boolean;
  /** cursors along the other side of earlier rounds' chains, by round index (3.13) */
  otherSide?: Map<number, OtherSide>;
  /**
   * The chain run of this round most recently worked back from the hook (its chains base to tip):
   * `other side of …` without `of Rnd N` is its other side once there is one (3.13)
   */
  hookRun?: number[];
  /** the cursor along the other side of `hookRun` */
  ownSide?: OtherSide;
  /** the round's items address a chain from the hook (`… ch from hook`): see reqRemaining */
  usesHook?: boolean;
  /** the list index a counting turning chain took as its base (3.4) */
  tchBase?: number;
  /** the round opened by skipping a stitch of an earlier round (`sk next st of Rnd 2`, 3.13) */
  earlierSkip?: Anchor;
  /**
   * Notation 2 (3.3): the round below was joined and the hook sits on its join stitch, which is the
   * LAST entry of the list until something uses it as the hook's stitch (`same st`, a counting
   * chain's base) before any other target — then it moves to the front and is used.
   */
  hookJoin?: boolean;
  /** notation 2: the join stitch is still the last entry of the list (not moved to the front by a hook use) */
  joinLast?: boolean;
  /** hookJoin came from N7 (an unjoined round below that opened with a loop), not from a join */
  hookN7?: boolean;
  /**
   * A counting chain opened the round and took its base from the list: the state before it did, so
   * that a `turn` right after it (`ch 3 (counts as dc), turn`) turns this round (3.1)
   */
  tchUndo?: { node: number; targets: Entry[]; cursor: number; used: number[]; hookJoin?: boolean; joinLast?: boolean; probeJ?: number; probeLen?: number; usedAfter: number; cursorAfter: number };
  /** hookProbe (notation 1): the list index of the join stitch while its first use is unrecorded */
  probeJ?: number;
  /** > 0 while resolving a place in an earlier round (the fields above are that round's) */
  inEarlier?: number;
  /** that round's index */
  earlierIndex?: number;
  /** chains addressed one by one in this round, in order (for "working along the other side") */
  chainsWorked: number[];
  turned: boolean;
  /**
   * A round of reverse sc (notation.md 3.14): the list is walked as a turned round would walk it
   * (`turned` is true here, for the cursor logic), but the work is not turned (`Round.turned` false).
   */
  reversed?: boolean;
  /** worked around rows: the target list is the perimeter (notation.md 3.9) */
  perimeter: boolean;
  /** the target list has corners (a border round) */
  hasCorners: boolean;
  /** the target list has foundation-chain (base) entries */
  hasBase: boolean;
  /** border rounds: entries (not spaces) passed over without being worked or skipped */
  passedOver: Entry[];
  /** typed `next <stitch>` places that passed over 5 or more stitches (open question 5), by round, stitch and number */
  typedPasses?: Map<string, { of: string; what: string; n: number; times: number; span: Span }>;
  /** drop target-family diagnostics (cascade guard) */
  suppress: boolean;
  /** an error (reported or suppressed) happened in this round */
  unreliable: boolean;
  fastenReported: boolean;
  /** a join plan changed this round (its chain spaces differ from the definition's: not re-checked) */
  planned?: boolean;
}

interface Slot {
  anchor: Anchor;
  /** the loop named on the group's place (`(sc, ch 2, dc) in flo of next st`, 3.6): the stitches
   * worked into this slot go into that loop unless they name their own */
  loop?: LoopMod;
}

/**
 * How one piece of a project is compiled (spec/project.md; set by core/project/compile.ts). The
 * compiler keeps one node / space / round array for the whole project (global ids); a piece
 * starts a new yarn: its first round sees no round before it (or `startTargets`, for a border).
 */
export interface PieceContext {
  /** index into graph.pieces */
  index: number;
  /** "Motif 3, " — put before round labels in messages */
  prefix: string;
  /** a border's first round: the assembly's perimeter (entries with corners, inner corners and joins) */
  startTargets?: Entry[];
  /** what the first round is worked into, for messages ("the assembly's edge") */
  startLabel?: string;
  /** colourway of this copy: definition key → palette key */
  colorMap?: Record<string, string>;
  /** high-level join-as-you-go: what to do with the definition's nodes (by node id in the definition's own compile) */
  plan?: JoinPlan;
  /** `along side N of P`: the facing list of that side, or a TargetError */
  sideOf?: (piece: string, side: number, point: boolean, span: Span) => ExtSide;
  /**
   * `… of Rnd 11 of Body` (notation.md 3.13): the global index of round `label` (else `alt`, the
   * same number as a row / round) of a piece made earlier, or a TargetError
   */
  roundOfPiece?: (piece: string, label: string, alt: string, span: Span) => number;
  /** the pieces whose rounds this piece worked into, with those rounds (filled while compiling) */
  worksInto?: { piece: string; round: number }[];
  /** the anchors (anchorId) this piece took in those rounds: its stitches there are not joins */
  crossAnchors?: Set<string>;
}

/** A side of an earlier piece chosen by `along` (entries in facing order, global ids). */
export interface ExtSide { piece: number; name: string; side: number; point?: boolean; list: Entry[] }

/**
 * Join-as-you-go of a copy's last round (core/project/joins.ts builds it). Keys are node ids of the
 * definition compiled on its own (0-based), which the copy reproduces node for node:
 *  - chains: a chain of a joined chain space is replaced by `items` (the join slip stitches, as
 *    explicit `along … / sl st in … of it` items) or dropped (`items` empty);
 *  - after: items worked right after that node (a stitch of a solid side, a corner stitch).
 */
export interface JoinPlan {
  chains: Map<number, Item[]>;
  after: Map<number, Item[]>;
  /** chains: how many chains of the space the items replace (their first slip stitches take those places; any more were added) */
  used?: Map<number, number>;
  /** picots joined `at picots`: made one chain shorter, the join slip stitch (in `after`) takes the place of their middle chain */
  picots?: Set<number>;
}

/** Is this item a decrease worked over an inner corner (`sc3tog over inner corner`)? */
function isInnerDecrease(it: Item | undefined): boolean {
  if (!it) return false;
  if (it.kind === 'group' || it.kind === 'repeat') return isInnerDecrease(it.items[0]);
  if (it.kind !== 'stitch' || it.spec.kind !== 'tog' || it.spec.n < 2) return false;
  const p = it.target?.place;
  return !!p && p.kind === 'next' && (p.n ?? 1) === 1 && p.unit.kind === 'innerCorner';
}

/** The last round number a label covers ("Rnds 2-10 (even)" → 10). */
function lastOfLabel(L: RoundAst['label']): number {
  const to = Math.max(L.from, L.to);
  return L.parity ? to - ((to - L.from) % 2) : to;
}

/** The round of `rs` before the i-th that gives row `n` its instructions (notation.md 3.18), looked for backwards: numbers may restart. */
function sourceOf(rs: RoundAst[], i: number, n: number): RoundAst | undefined {
  for (let k = i - 1; k >= 0; k--) {
    const L = rs[k].label;
    if (L.kind === rs[i].label.kind && n >= L.from && n <= lastOfLabel(L) && (!L.parity || (n - L.from) % 2 === 0)) return rs[k];
  }
  return undefined;
}
/** Row `n` of a label that repeats earlier rows: the earlier row's instructions under this label. Its count belongs to the row it was written for. */
function likeRound(rs: RoundAst[], i: number, n: number): RoundAst {
  const r = rs[i], l = r.like!, from = l.from + ((n - r.label.from) % Math.max(1, l.to - l.from + 1)), src = sourceOf(rs, i, from);
  if (r.broken || !src) return { ...r, like: undefined, items: [], broken: true };
  const at = src.like ? likeRound(rs, rs.indexOf(src), from) : src;
  const label = { ...r.label };
  const color = r.label.color ?? at.label.color;
  if (color) label.color = color; else delete label.color;
  if (at.label.over) label.over = at.label.over;
  const out: RoundAst = { label, items: at.items, span: at.span };
  if (at.broken) out.broken = true;
  if (r.count && n === lastOfLabel(r.label)) out.count = r.count;
  if (r.fastenAfter) out.fastenAfter = r.fastenAfter;
  return out;
}

const canonLabel = (kind: RoundKind, n: number) => (kind === 'foundation' ? 'Foundation' : `${kind === 'row' ? 'Row' : 'Rnd'} ${n}`);

class Compiler {
  nodes: Node[] = [];
  spaces: Space[] = [];
  rounds: Round[] = [];
  diags: Diagnostic[] = [];
  groupSeq = 0;
  /** groups already warned about by W_GROUP_NO_PLACE (a repeat compiles its body many times) */
  warnedGroups = new Set<string>();
  /** decreases begun by a counting leg and tagged `cluster` by 9-C (a stitch name may still count them) */
  begunClusters = new Set<number>();
  /** decreases written as a cluster over as many stitches as it has legs (`cl over next 3 sts`) */
  overClusters = new Set<number>();
  lastRing?: number;
  lastChainRun?: ChainRun;
  fastened = false;
  fastenSpan?: Span;
  fastenRoundReported = false;
  turnNext = false;
  /** a trailing `do not turn` (3.14): the next round must not be turned */
  noTurnNext?: Span;
  prevUnreliable = false;
  /** working colour (palette key) of the last node made, and a change waiting for the next node (3.10) */
  color?: string;
  pendingColor?: string;
  tooBig = false;
  /** round index → anchors of the corners of the list that round was worked into */
  cornerInput = new Map<number, Anchor[]>();
  /** round index → anchor ids of the inner corners among them (assembly borders) */
  cornerInner = new Map<number, Set<string>>();
  /** round index → the list with corners that round was worked into */
  cornerList = new Map<number, ListEntry[]>();
  /** round indices of rounds that opened with a chain loop (`ch 7 (loop), …`, 3.5): N7 */
  loopOpened = new Set<number>();
  /**
   * Short rows (notation.md 3.15): row index → the entries that row left after its cursor (`leave
   * rem sts unworked`), in its own direction; the row two later goes on into them at its end.
   */
  held = new Map<number, Entry[]>();
  cur!: RoundState;
  /** projects: the piece being compiled (undefined: a single-piece pattern) */
  ctx?: PieceContext;
  /** first round index of the current piece */
  pieceStart = 0;
  /** nodes the definition would have made so far in this piece (join plan bookkeeping) */
  defPos = 0;
  /** > 0 while compiling injected join items */
  injecting = 0;
  /** the side chosen by `along` (explicit joins) */
  ext?: ExtSide & { cursor: number; last?: Entry };
  /** the item worked after the one being compiled (lookahead for `sc3tog over inner corner`) */
  peekNext?: Item;
  /** the item that follows the list being compiled (repeats: the next repetition's first item) */
  outerNext?: Item;

  /** N8: the node being pushed takes the pending leg chain as its first leg */
  legTaken = false;
  /** hookProbe (CompileOptions): events recorded here */
  probe?: HookEvent[];
  /** the items being compiled, outermost first (for hookProbe) */
  itemPath: Item[] = [];
  /** the leg of a leg list being resolved (for hookProbe) */
  legAt?: number;

  constructor(public ast: PatternAst) {}

  /** hookProbe: record the first use of the join stitch in this round (notation 1). */
  hookEvent(kind: HookEvent['kind'], extra: Partial<HookEvent> = {}): void {
    const c = this.cur;
    if (c.probeJ === undefined || c.inEarlier || !this.probe) return;
    const e: HookEvent = { round: c.ast, kind, path: this.itemPath.slice(), turned: c.turned, jFirst: c.probeJ === 0, ...extra };
    if (this.legAt !== undefined) e.leg = this.legAt;
    this.probe.push(e);
    c.probeJ = undefined;
  }

  /**
   * `working over cord` (notation.md 3.17): a padding cord or ring held from that item on, across
   * rounds, until `drop cord` or the end of the piece. `since`: the round it was taken up in.
   */
  cordHeld?: { what: 'cord' | 'ring'; word: string; since: string };

  /** Start a new piece (projects): a new yarn, no round before it. */
  beginPiece(ctx: PieceContext): void {
    this.ctx = ctx;
    this.cordHeld = undefined;
    this.pieceStart = this.rounds.length;
    this.defPos = 0;
    this.lastRing = undefined;
    this.lastChainRun = undefined;
    this.fastened = false;
    this.fastenSpan = undefined;
    this.fastenRoundReported = false;
    this.turnNext = false;
    this.noTurnNext = undefined;
    this.prevUnreliable = false;
    this.color = undefined;
    this.pendingColor = undefined;
    this.ext = undefined;
  }

  /** Compile a piece's rounds (numbering checked per piece). */
  compileRounds(rounds: RoundAst[]): void {
    this.checkNumbering(rounds);
    for (const block of this.blocks(rounds)) {
      for (const { r, n } of block) {
        if (this.tooBig) break;
        this.compileRound(r, n);
        // "Rnds 2-3: …" + "Fasten off." on its own line: fastened off after the label's last round
        if (r.fastenAfter && n === lastOfLabel(r.label) && !this.fastened) {
          this.fastened = true;
          this.fastenSpan = r.fastenAfter;
        }
      }
    }
    this.ext = undefined;
  }

  /**
   * A round made of given nodes (a seam, spec/project.md 4): no target list, no notation items.
   * `color`: the yarn the round is worked in.
   */
  syntheticRound(label: string, kind: RoundKind, span: Span, nodes: Omit<Node, 'id' | 'round'>[], color?: string): void {
    const index = this.rounds.length;
    const shown = (this.ctx?.prefix ?? '') + label;
    const ast: RoundAst = { label: { kind: kind === 'foundation' ? 'foundation' : kind, word: label, from: 1, to: 1, range: false, span }, items: [], span };
    this.cur = {
      index, label: shown, kind, ast, targets: [], cursor: 0, used: [], workedSpaceLens: new Set(), start: this.nodes.length,
      madeStitch: false, turned: false, suppress: false, unreliable: false, fastenReported: false, chainsWorked: [],
      perimeter: false, hasCorners: false, hasBase: false, passedOver: [],
    };
    const R: Round = { index, label, kind, joined: false, turned: false, first: -1, last: -1, stitchCount: 0 };
    this.rounds.push(R);
    if (color !== undefined) this.pendingColor = color;
    try {
      for (const n of nodes) this.pushNode(n, span);
    } catch (e) {
      if (!(e instanceof TargetError)) throw e;
      this.err(e.code, e.msg, e.span);
    }
    const first = this.cur.start, last = this.nodes.length - 1;
    if (last >= first) { R.first = first; R.last = last; }
    let count = 0;
    for (let id = first; id <= last; id++) if (nodeCounts(this.nodes[id])) count++;
    R.stitchCount = count;
    R.src = { line: span.line, endLine: span.endLine };
    if (this.ctx) R.piece = this.ctx.index;
  }

  /** Finish nodes for output (schema key order). */
  outNodes(): Node[] { return this.nodes.map(canonicalNode); }

  // ----- diagnostics ---------------------------------------------------------------------------

  diag(severity: Severity, code: DiagnosticCode, message: string, span: Span, round?: number): void {
    const c = this.cur;
    if (c && round === c.index) {
      if (severity === 'error') c.unreliable = true;
      if (c.suppress && TARGET_FAMILY.has(code)) return;
    }
    const d: Diagnostic = { severity, code, message, ...span };
    if (round !== undefined) d.round = round;
    this.diags.push(d);
  }
  err(code: DiagnosticCode, message: string, span: Span): void {
    this.diag('error', code, `${this.cur.label}: ${message}`, span, this.cur.index);
  }
  name(t: StitchType | string): string {
    return nameOf(t as StitchType, this.ast.terms);
  }

  // ----- top level -----------------------------------------------------------------------------

  run(opts: CompileOptions): CompileResult {
    this.compileRounds(this.ast.rounds);
    const diagnostics = this.diags;
    if (diagnostics.some((d) => d.severity === 'error')) return { diagnostics };
    const graph: Pattern['graph'] = { nodes: this.nodes.map(canonicalNode), spaces: this.spaces, rounds: this.rounds };
    const shape = this.shape();
    if (shape) graph.shape = shape;
    const pattern: Pattern = opts.notation !== undefined
      ? { format: 'crochet-pattern', version: '0.1', meta: this.meta(), notation: opts.notation, graph }
      : { format: 'crochet-pattern', version: '0.1', meta: this.meta(), graph };
    return { pattern, diagnostics };
  }

  meta(): Meta {
    const m: Meta = { title: 'Untitled', terms: this.ast.terms };
    const extra: Record<string, string> = {};
    for (const h of this.ast.headers) {
      if (h.key === 'terms') continue;
      if (KNOWN_HEADERS.has(h.key)) (m as unknown as Record<string, string>)[h.key] = h.value;
      else extra[h.key] = h.value;
    }
    const out: Meta = { title: m.title, terms: m.terms };
    for (const k of ['yarn', 'hook', 'params', 'source', 'license', 'author', 'year', 'notes', 'colors'] as const) {
      if (m[k] !== undefined) out[k] = m[k];
    }
    if (this.ast.palette) out.palette = this.ast.palette.map((e) => ({ ...e }));
    const raw = m as unknown as Record<string, string>;
    if (raw.shape !== undefined) out.shape = raw.shape;
    if (raw['shape-from'] !== undefined) out.shapeFrom = raw['shape-from'];
    if (Object.keys(extra).length) out.extra = extra;
    return out;
  }

  /** graph.shape from the `shape:` / `shape-from:` headers (notation.md 3.11); W_SHAPE when shape-from names no round. */
  shape(): Pattern['graph']['shape'] {
    const h = this.ast.headers.find((x) => x.key === 'shape');
    const decl = h ? parseShape(h.value) : undefined;
    if (!decl) return undefined;
    const out: NonNullable<Pattern['graph']['shape']> = { n: decl.n };
    if (decl.rect) out.rect = true;
    const f = this.ast.headers.find((x) => x.key === 'shape-from');
    const num = f ? parseShapeFrom(f.value) : undefined;
    if (f && num !== undefined) {
      const idx = this.rounds.findIndex((r) => r.kind === 'round' && r.label === `Rnd ${num}`);
      if (idx < 0) {
        this.diags.push({ severity: 'warning', code: 'W_SHAPE', message: `shape-from: the pattern has no round "Rnd ${num}" worked in the round — the start of the polygon is found from the stitches instead.`, ...f.span });
      } else if (decl.n >= 3) out.from = idx;
    }
    return out;
  }

  /**
   * The rounds in working order: one block per label, except that consecutive parity labels
   * ("Rows 2-120 (even):", "Rows 3-121 (odd):") form one block whose rows are interleaved by number.
   */
  blocks(rs: RoundAst[] = this.ast.rounds): { r: RoundAst; n: number }[][] {
    const out: { r: RoundAst; n: number }[][] = [];
    for (let i = 0; i < rs.length; i++) {
      const L = rs[i].label;
      if (!L.parity) {
        const b: { r: RoundAst; n: number }[] = [];
        for (let n = L.from; n <= Math.max(L.from, L.to); n++) b.push({ r: rs[i].like ? likeRound(rs, i, n) : rs[i], n });
        out.push(b);
        continue;
      }
      const b: { r: RoundAst; n: number }[] = [];
      let j = i;
      for (; j < rs.length && rs[j].label.parity && rs[j].label.kind === L.kind; j++) {
        for (let n = rs[j].label.from; n <= Math.max(rs[j].label.from, rs[j].label.to); n += 2) b.push({ r: rs[j], n });
      }
      b.sort((x, y) => x.n - y.n);
      out.push(b);
      i = j - 1;
    }
    return out;
  }

  /** E_ROUND_NUMBER: numbers increase by one; Foundation only first; a Row↔Rnd switch may restart at 1. */
  checkNumbering(rs: RoundAst[] = this.ast.rounds): void {
    let prev: { kind: RoundKind; to: number } | undefined;
    const P = this.ctx?.prefix ?? '';
    rs.forEach((r, i) => {
      const l = r.like;
      if (!l) return;
      const L = r.label, n = L.to - L.from + 1, per = l.to - l.from + 1, total = l.times ? l.times.n * per : n;
      const what = `${P}"${L.word} ${L.from}${L.range ? `-${L.to}` : ''}: repeat ${l.word} ${l.from}${l.to > l.from ? `-${l.to}` : ''}"`;
      const msg = l.to < l.from ? 'the rows to repeat run backwards.'
        : l.to >= L.from ? `only ${L.kind === 'row' ? 'rows' : 'rounds'} worked before can be repeated.`
          : !sourceOf(rs, i, l.from) || !sourceOf(rs, i, l.to) ? `there is no ${canonLabel(L.kind, sourceOf(rs, i, l.from) ? l.to : l.from)} before it.`
            : total !== n ? `${l.times!.n} times ${per} ${per === 1 ? (L.kind === 'row' ? 'row' : 'round') : L.kind === 'row' ? 'rows' : 'rounds'} makes ${total}, but the label covers ${n}.` : undefined;
      if (msg) { this.diags.push({ severity: 'error', code: 'E_ROUND_NUMBER', message: `${what}: ${msg}`, ...l.span }); r.broken = true; }
    });
    for (let i = 0; i < rs.length; i++) {
      const L0 = rs[i].label;
      if (!L0.parity) continue;
      // a block of parity labels: each label's ends have its parity; together they cover a run
      let j = i;
      const nums: number[] = [];
      for (; j < rs.length && rs[j].label.parity && rs[j].label.kind === L0.kind; j++) {
        const L = rs[j].label;
        const want = L.parity === 'even' ? 0 : 1;
        if (L.from % 2 !== want || L.to % 2 !== want) {
          this.diags.push({ severity: 'error', code: 'E_ROUND_NUMBER', ...L.span,
            message: `${P}"${L.word} ${L.from}-${L.to} (${L.parity})" — both ends of an ${L.parity} range must be ${L.parity} numbers.` });
        }
        for (let n = L.from; n <= L.to; n += 2) nums.push(n);
      }
      nums.sort((a, b) => a - b);
      const gap = nums.findIndex((n, k) => k > 0 && n !== nums[k - 1] + 1);
      if (gap > 0) {
        const L = rs[i].label;
        this.diags.push({ severity: 'error', code: 'E_ROUND_NUMBER', ...L.span,
          message: `${P}the odd and even ranges starting here must together cover every ${L.kind === 'row' ? 'row' : 'round'} from ${nums[0]} to ${nums[nums.length - 1]} once, but ${nums[gap - 1] === nums[gap] ? `${nums[gap]} appears twice` : `${nums[gap - 1] + 1} is missing`}.` });
      }
      i = j - 1;
    }
    rs.forEach((r, i) => {
      const L = r.label;
      const add = (msg: string) =>
        this.diags.push({ severity: 'error', code: 'E_ROUND_NUMBER', message: P + msg, ...L.span });
      if (L.parity) {
        // inside a parity block: only the block's first label is checked against the round before
        const first = i === 0 || !rs[i - 1].label.parity || rs[i - 1].label.kind !== L.kind;
        if (!first) return;
        let lo = L.from, hi = L.to;
        for (let j = i; j < rs.length && rs[j].label.parity && rs[j].label.kind === L.kind; j++) {
          lo = Math.min(lo, rs[j].label.from);
          hi = Math.max(hi, rs[j].label.to);
        }
        const expected = !prev || prev.kind === 'foundation' ? 1 : prev.to + 1;
        const restartOk = prev && prev.kind !== 'foundation' && prev.kind !== L.kind && lo === 1;
        if (lo !== expected && !restartOk) add(`expected ${canonLabel(L.kind, expected)} here but the odd/even ranges start at ${lo} — round numbers must increase by one.`);
        prev = { kind: L.kind, to: hi };
        return;
      }
      if (L.kind === 'foundation') {
        if (i !== 0) add(`"${L.word}" (round 0) may only be the first round, but it comes after ${prev ? canonLabel(prev.kind, prev.to) : 'another round'}.`);
        prev = { kind: 'foundation', to: 0 };
        return;
      }
      if (L.to < L.from) add(`range "${L.word} ${L.from}-${L.to}" runs backwards — expected the second number to be larger.`);
      const expected = !prev || prev.kind === 'foundation' ? 1 : prev.to + 1;
      const restartOk = prev && prev.kind !== 'foundation' && prev.kind !== L.kind && L.from === 1;
      if (L.from !== expected && !restartOk) {
        const what = L.from === (prev?.to ?? -1) ? 'a duplicate' : L.from < expected ? 'out of order' : 'a gap';
        add(`expected ${canonLabel(L.kind, expected)} here but found ${L.word} ${L.from} (${what}) — round numbers must increase by one.`);
      }
      prev = { kind: L.kind, to: Math.max(L.from, L.to) };
    });
  }

  // ----- rounds --------------------------------------------------------------------------------

  compileRound(ast: RoundAst, n: number): void {
    const index = this.rounds.length;
    const kind = ast.label.kind;
    const canon = canonLabel(kind, n);
    const P = this.ctx?.prefix ?? '';
    const label = P + canon;
    const prev = index > this.pieceStart ? this.rounds[index - 1] : undefined;
    const autoTurn = !!prev && prev.kind === 'row' && kind === 'row';
    // a round after rows goes round the piece, starting across the top of the last row (3.9)
    const perimeter = !!prev && prev.kind === 'row' && kind === 'round';
    let turned = autoTurn || perimeter || this.turnNext;
    const turnedBefore = this.turnNext;
    this.turnNext = false;
    // an explicit "turn" as the first item of a Rnd turns this round (in a Row it is redundant)
    if (ast.items[0]?.kind === 'turn' && kind !== 'row') turned = true;
    // a round of reverse sc (crab stitch, notation.md 3.14): walked backwards — in the order a
    // turned round walks the round below — but not turned
    const rev = ast.broken ? undefined : scanReverse(ast.items);
    const reversed = !!rev?.rsc;
    const noTurnBefore = this.noTurnNext;
    this.noTurnNext = undefined;
    // `do not turn` at the start of a row, or at the end of the row before (3.14, M7): the row is
    // worked from the same side as the row below, from its first stitch (the yarn rejoined there,
    // as "leave off at the end of every row" works); a round keeps the reverse-sc rule
    if (autoTurn && !reversed && !turnedBefore && (rev?.leadingNoTurn || noTurnBefore)) turned = false;

    // a round that works into picots (slip stitches) sees them in its target lists (notation.md 3.13)
    const picots = itemsUsePicots(ast.items);
    const slsts = itemsUseSlsts(ast.items);
    const rings = itemsUseRings(ast.items);
    const knots = itemsUseKnots(ast.items);
    // a row after rows that names row ends works along the row ends of one side (3.15)
    const sideRow = kind === 'row' && prev?.kind === 'row' && !reversed && itemsUseUnit(ast.items, (u) => u?.kind === 'rowEnd');
    if (reversed) turned = true;
    let targets: Entry[];
    if (!prev) {
      targets = this.ctx?.startTargets ? this.ctx.startTargets.slice() : [];
      if (reversed) targets.reverse();
    } else if (perimeter) targets = perimeterTargets(this.nodes, this.spaces, this.rounds, index - 1);
    else if (sideRow) targets = sideRowEnds(this.nodes, this.rounds, index - 1, this.pieceStart);
    else {
      const corners = this.cornerInput.get(index - 1);
      targets = corners
        ? cornerTargets(this.nodes, this.spaces, index - 1, prev, corners, this.cornerInner.get(index - 1), this.cornerList.get(index - 1))
        : buildTargetsWithSlsts(this.nodes, this.spaces, index - 1, prev.first, prev.last, picots, slsts, rings, knots, prev.kind);
      if (turned) targets = targets.slice().reverse();
      // short rows (3.15): a row that arrives at the end where the row two before stopped goes on
      // into the stitches that row left
      const held = this.held.get(index - 2);
      if (held && kind === 'row' && prev.kind === 'row' && turned && prev.turned && index - 2 >= this.pieceStart) targets = targets.concat(held);
    }
    // notation 2 (3.3): after a join the hook sits on the join stitch — the list runs from the
    // stitch after it round to the join stitch itself, last
    const hookAt = this.ast.version === 2 && prev && !perimeter ? this.joinEntry(targets, prev) : -1;
    if (hookAt >= 0) targets = targets.slice(hookAt + 1).concat(targets.slice(0, hookAt + 1));
    const hasCorners = targets.some((e) => e.corner);
    if (hasCorners) {
      // (a list with corners is a perimeter or border list: never one with slip-stitch entries)
      this.cornerList.set(index, targets as ListEntry[]);
      this.cornerInput.set(index, targets.filter((e) => e.corner).map(entryAnchor));
      if (targets.some((e) => e.inner)) this.cornerInner.set(index, new Set(targets.filter((e) => e.inner).map((e) => anchorId(entryAnchor(e)))));
    }

    if (ast.label.color) this.pendingColor = ast.label.color.key;
    this.legAt = undefined;
    this.cur = {
      index, label, kind, ast, prevLabel: prev ? P + prev.label : (this.ctx?.startTargets ? this.ctx.startLabel : undefined), targets, cursor: 0, used: [], workedSpaceLens: new Set(), start: this.nodes.length,
      madeStitch: false, turned, suppress: !!ast.broken || this.prevUnreliable,
      unreliable: !!ast.broken, fastenReported: false, chainsWorked: [],
      perimeter, hasCorners, hasBase: targets.some((e) => e.kind === 'base'), passedOver: [],
    };
    if (hookAt >= 0) { this.cur.hookJoin = true; this.cur.joinLast = true; }
    // notation 2 (3.3.1, N7): the round below opened with a chain loop and was not joined — the hook
    // sits on its last stitch, the last entry of the list (the opening loop comes first), and a hook
    // use (a counting chain, `same st`) takes that stitch first
    else if (this.ast.version === 2 && prev && !perimeter && !turned && !prev.joined && this.loopOpened.has(index - 1) &&
      targets.length > 1 && targets[targets.length - 1].kind === 'stitch' && !hasCorners) {
      this.cur.hookJoin = true;
      this.cur.joinLast = true;
      this.cur.hookN7 = true;
    }
    {
      const f = this.foundationRun();
      if (f && targets.length === 0) this.cur.foundation = f;
    }
    if (rings) this.cur.rings = true;
    if (ast.label.over) {
      const held = this.cordHeld;
      if (held) {
        this.diag('error', 'E_SYNTAX', `${label}: "(over ${ast.label.over.word})" — the stitches are already worked over ${held.word} (since "working over ${held.word}" in ${held.since}); write "drop ${held.word}" at the end of the round before, or leave the label note out (notation.md 3.17).`, ast.label.over.span, index);
      } else this.cur.cord = { what: ast.label.over.what, word: ast.label.over.word };
    }
    if (knots) this.cur.knots = true;
    if (sideRow) this.cur.sideRow = true;
    if (this.probe && this.ast.version !== 2 && prev && !perimeter) {
      const j = this.joinEntry(targets, prev);
      if (j >= 0) this.cur.probeJ = j;
    }
    if (picots) this.cur.picots = true;
    if (slsts) this.cur.slsts = true;
    if (itemsUseFromHook(ast.items)) this.cur.usesHook = true;
    if (kind !== 'foundation' && slipChainRuns(ast.items) >= 2) this.cur.slipLoops = true;
    if (reversed) this.cur.reversed = true;
    const R: Round = reversed
      ? { index, label: canon, kind, joined: false, turned: false, reversed: true, first: -1, last: -1, stitchCount: 0 }
      : { index, label: canon, kind, joined: false, turned, first: -1, last: -1, stitchCount: 0 };
    this.rounds.push(R);
    this.checkReverse(ast, rev, prev, turnedBefore, noTurnBefore);

    if (this.fastened) {
      this.cur.fastenReported = true;
      this.cur.unreliable = true;
      if (!this.fastenRoundReported) this.diag('error', 'E_AFTER_FASTEN_OFF',
        `${label}: the pattern was fastened off earlier, so nothing may follow — found another round.`, ast.label.span, index);
      this.fastenRoundReported = true;
    } else if (ast.items.length === 0 && !ast.broken) {
      // a bracket at the end of a round is a count (notation.md 2), even when it is all there is
      // (open question 3-A): say so, and how to write it as stitches
      const named = ast.count?.parts.some((p) => countNamesStitches(p.unit));
      this.diag('error', 'E_SYNTAX',
        `${label}: the round has no instructions — expected stitches after "${ast.label.word} ${ast.label.from}:".` +
        (named ? ` A bracket at the end of a round, as "${countText(ast.count!)}" here, is the count of the stitches the round makes, not stitches to make; if you meant a group, give it its place: "${countText(ast.count!)} in next st".` : ''),
        ast.label.span, index);
      this.cur.suppress = true;
    } else {
      try {
        this.cur.lastItem = ast.items.findLast((x) => x.kind !== 'color' && x.kind !== 'fasten' && x.kind !== 'turn' && x.kind !== 'noTurn');
        this.compileItems(ast.items, undefined, true);
      } catch (e) {
        if (!(e instanceof TargetError)) throw e;
        if (e.msg) this.err(e.code, e.msg, e.span); // (no words: a piece whose own error is reported, spec/project.md 3)
        this.cur.suppress = true; // the count / unworked checks of this round would be cascades
      }
    }
    this.closeRun();
    // (E4) a turn written in the middle of a row, with stitches after it: rows turn by themselves
    const rt = this.cur.rowTurn;
    if (rt && this.nodes.slice(rt.at).some((n) => n.type !== 'ch')) {
      this.diag('info', 'I_REDUNDANT_TURN', `${this.cur.label}: "turn" is not needed — rows are turned automatically.`, rt.span, index);
    }
    if (this.cur.pendingLeg && !this.cur.unreliable) {
      this.err('E_SYNTAX', '"(counts as leg)" — the chain is the first leg of a decrease or cluster, but none follows it; write the cluster right after the chain, as in "ch 4 (counts as leg), tr5tog".', this.cur.pendingLeg.span);
    }
    if (this.cur.loopBase) this.loopOpened.add(index);
    if (this.cur.leave) this.finishShortRow(this.cur.leave, R);


    // finalize the round record
    const first = this.cur.start;
    const last = this.nodes.length - 1;
    if (last >= first) {
      R.first = first;
      R.last = last;
    }
    let count = 0;
    for (let id = first; id <= last; id++) if (nodeCounts(this.nodes[id])) count++;
    R.stitchCount = count;
    const lastNode = last >= first ? this.nodes[last] : undefined;
    // (a row is never joined; nor is a round that ends with a written-out picot, `ch 3, sl st in
    // top of last dc` (3.13): its slip stitch closes the picot on the stitch before its chains)
    if (lastNode && lastNode.type === 'slst' && lastNode.into.length === 1 && kind !== 'row') {
      const a = lastNode.into[0];
      if ('node' in a && a.node >= first && nodeCounts(this.nodes[a.node]) && !this.closesPicot(last, a.node, first)) R.joined = true;
      // a round that opened with a chain loop, closed at the loop's base (3.5)
      const b = this.cur.loopBase;
      if (b && 'node' in a && 'node' in b && a.node === b.node) R.joined = true;
    }
    // after "fasten off" the round was never worked: a count check would only be a cascade
    if (ast.count && !this.cur.fastenReported) this.checkCount(ast.count, R);
    this.checkUnworked();
    R.src = { line: ast.span.line, endLine: ast.span.endLine };
    if (this.ctx) R.piece = this.ctx.index;
    this.prevUnreliable = this.cur.unreliable;
  }

  /**
   * The slip stitch `id` into stitch `at` closes a written-out picot: plain chains only lie between
   * them, and `at` is not the round's first stitch (a join after a closing chain goes there).
   */
  closesPicot(id: number, at: number, first: number): boolean {
    if (at >= id - 1) return false;
    for (let k = at + 1; k < id; k++) { const n = this.nodes[k]; if (n.type !== 'ch' || n.role || n.countsAs) return false; }
    for (let k = first; k < at; k++) if (nodeCounts(this.nodes[k])) return true;
    return false;
  }

  /**
   * The rules of reverse sc rounds and `do not turn` (notation.md 3.14), at the start of a round:
   * nothing is worked onto a round of reverse sc; reverse sc is not mixed with forward stitches;
   * a round of reverse sc is not turned; a trailing `do not turn` is followed by an unturned round.
   */
  checkReverse(ast: RoundAst, rev: ReverseScan | undefined, prev: Round | undefined, turnedBefore: boolean, noTurnBefore: Span | undefined): void {
    const c = this.cur;
    const kw = c.kind === 'row' ? 'row' : 'round';
    if (prev?.reversed) {
      this.diag('error', 'E_SYNTAX',
        `${c.label} is worked onto ${c.prevLabel}, a ${prev.kind === 'row' ? 'row' : 'round'} of reverse sc (crab stitch) — crab stitch is a finishing edge, nothing is worked onto it; make it the last ${prev.kind === 'row' ? 'row' : 'round'} (notation.md 3.14).`,
        ast.label.span, c.index);
      c.suppress = true;
    }
    if (!rev) return;
    if (rev.rsc && rev.forward) {
      this.diag('error', 'E_SYNTAX',
        `${c.label}: "${rev.forward.name}" in a ${kw} of reverse sc — reverse sc (crab stitch) is worked backwards and cannot be mixed with forward stitches in one ${kw}; work them in a ${kw} of their own (notation.md 3.14).`,
        rev.forward.span, c.index);
      c.suppress = true;
    }
    if (rev.rsc && rev.turn) {
      this.diag('error', 'E_SYNTAX',
        `${c.label}: "turn" in a ${kw} of reverse sc — crab stitch is worked without turning, along the round below from left to right (notation.md 3.14); remove "turn".`,
        rev.turn, c.index);
      c.suppress = true;
    } else if (rev.rsc && turnedBefore) {
      this.diag('error', 'E_SYNTAX',
        `${c.label}: a ${kw} of reverse sc is worked without turning, but ${c.prevLabel} ends with "turn" — remove that "turn" (notation.md 3.14).`,
        ast.label.span, c.index);
      c.suppress = true;
    }
    // `do not turn` at the start of a round that is turned (a row, a round round rows, after "turn")
    const lead = rev.leadingNoTurn;
    if (lead && c.turned && !c.reversed) {
      this.diag('error', 'E_SYNTAX', c.kind === 'row'
        ? `${c.label}: "do not turn", but rows are turned automatically — only a row of reverse sc (crab stitch) is worked without turning (notation.md 3.14).`
        : `${c.label}: "do not turn", but this round is turned (${c.perimeter ? `a round worked round rows starts across the top of ${c.prevLabel}, turned` : `${c.prevLabel} ends with "turn"`}) — only a round of reverse sc (crab stitch) is worked without turning there (notation.md 3.14).`,
        lead, c.index);
    }
    if (noTurnBefore && c.turned && !c.reversed) {
      this.diag('error', 'E_SYNTAX',
        `${c.prevLabel ?? 'the round before'} ends with "do not turn", but ${c.label} is turned — ${c.kind === 'row' ? 'rows are turned automatically; ' : ''}only a ${kw} of reverse sc (crab stitch) is worked without turning (notation.md 3.14).`,
        noTurnBefore, c.index);
    }
  }

  /** `do not turn` (3.14): checked at the round start (leading) or by the next round (trailing). */
  compileNoTurn(span: Span): void {
    const c = this.cur;
    if (!c.madeStitch) return; // leading (chains aside): checked by checkReverse
    if (!c.reversed) this.noTurnNext = span;
  }

  /**
   * W_UNWORKED (3.3, 4a): targets after the cursor were never consumed or passed over. Stitch
   * targets always count; a space target counts when this round worked into spaces of the same
   * chain length (so a round that skips most of the previous round's ch-3 loops is caught, while
   * ch-1 spaces a round of "sc in next st" passes over everywhere stay silent at the end too).
   *
   * A chain arc as the last thing before the join (or the end) may span the trailing targets, but
   * only as many as one arc plausibly covers: the stretch from the last target used, round the end
   * of the list, to the first target used must be no longer than the widest step between two
   * consecutive targets used inside this round (at least 3, i.e. two unworked entries under the
   * arc — the old leniency for the usual "…ch 4, join" finish).
   */
  /**
   * A short row (notation.md 3.15): `leave rem sts unworked` / `leave 5 sts unworked`. The entries
   * after the cursor are held for the row that next arrives at this end; a stated number must be
   * the number of stitches left.
   */
  finishShortRow(it: LeaveItem, R: Round): void {
    const c = this.cur;
    if (c.unreliable || c.suppress) return;
    const rest = c.targets.slice(c.cursor);
    const nSt = rest.filter((e) => e.kind === 'stitch').length;
    if (nSt === 0) {
      this.err('E_NO_TARGET', `"${it.form} ${it.n ?? 'rem'} sts unworked" but no stitch of ${c.prevLabel} is left after the last one worked — the row is not short; remove it.`, it.span);
      return;
    }
    if (it.n !== undefined && it.n !== nSt) {
      this.err('E_COUNT_MISMATCH', `count mismatch — "${it.form} ${it.n} sts unworked" but ${nSt} stitch${nSt === 1 ? '' : 'es'} of ${c.prevLabel} ${nSt === 1 ? 'is' : 'are'} left after the last one worked.`, it.span);
      return;
    }
    this.held.set(c.index, rest);
    R.short = true;
  }

  /** `leave rem sts unworked` (3.15): only in a row, once, as the row's last instruction. */
  compileLeave(it: LeaveItem): void {
    const c = this.cur;
    if (c.kind !== 'row') {
      throw new TargetError('E_SYNTAX', `"${it.form} … unworked" makes a short row, but ${c.label} is worked in the round — short rows are rows (notation.md 3.15); a round that stops early is warned about the stitches it leaves.`, it.span);
    }
    if (c.inEarlier || this.injecting) throw new TargetError('E_SYNTAX', `"${it.form} … unworked" cannot stand here.`, it.span);
    if (c.leave) throw new TargetError('E_SYNTAX', `"${it.form} … unworked" a second time in ${c.label}.`, it.span);
    c.leave = it;
  }

  checkUnworked(): void {
    const c = this.cur;
    if (c.suppress || c.unreliable) return;
    const sk = skipWord(this.ast.terms);
    // a typed `next dc` that went past 5 or more other stitches (open question 5; passes of 1 to 4 are
    // the printed "1 sc in next sc" idiom and stay silent)
    for (const p of c.typedPasses?.values() ?? []) {
      this.diag('warning', 'W_UNWORKED',
        `${c.label}: "next ${p.what}" passes over ${p.n} stitches of ${p.of} without working them${p.times > 1 ? ` (${p.times} times in this round)` : ''} — if they are meant to be left, write "${sk} next ${p.n} sts" before it; otherwise check the place.`,
        p.span, c.index);
    }
    // a short row (3.15) holds what it leaves for a later row
    if (c.leave) return;
    // chains of the foundation chain left at the end of the row (open question 10a)
    let fnd = 0;
    for (const k of [c.chainCursor, ...(c.chainStack ?? [])]) if (k?.foundation && !k.part) fnd += k.chains.length - k.pos;
    if (fnd > 0) {
      this.diag('warning', 'W_UNWORKED',
        `${c.label}: ${fnd} chain${fnd === 1 ? '' : 's'} of the foundation chain ${fnd === 1 ? 'is' : 'are'} left unworked at the end of the ${c.kind === 'row' ? 'row' : 'round'} — expected every chain to be worked into or skipped with "${sk}"; check the number of chains in the foundation.`,
        c.ast.label.span, c.index);
    }
    // a round worked only into an earlier round (behind the petals, 3.13) leaves the last one alone
    // (a counting turning chain may stand on its first stitch: "ch 3 (counts as dc), sk next st of Rnd 1, …")
    // — but only when it goes all the way round that earlier round (or along the other side of its
    // chain): what is left of it is at most 2 stitches or spaces (open question 10c)
    const onlyBase = c.tchBase !== undefined && c.used.length === 1 && c.used[0] === c.tchBase && c.cursor === c.tchBase + 1;
    if (c.usedEarlier && ((c.used.length === 0 && c.cursor === 0) || onlyBase)) {
      const lists = [...(c.earlier?.values() ?? []), ...(c.corresponding?.values() ?? [])];
      const around = lists.some((k) => k.targets.length > 0 && k.targets.slice(k.cursor).filter((e) => e.kind === 'stitch' || e.kind === 'space').length <= 2) ||
        [...(c.otherSide?.values() ?? [])].some((o) => o.list.length > 0 && o.list.length - o.pos <= 2);
      if (around) return;
      const rest = c.targets.slice(c.cursor).filter((e) => e.kind === 'stitch' || e.kind === 'space');
      if (rest.length === 0) return;
      const earlier = lists.map((k) => k.label);
      this.diag('warning', 'W_UNWORKED',
        `${c.label}: ${this.entriesText(rest)} of ${c.prevLabel} ${rest.length === 1 ? 'is' : 'are'} left unworked — the round works into ${earlier.length ? earlier.join(' and ') : 'an earlier round'} but not all the way round it, so it does not cover ${c.prevLabel}. Work into ${c.prevLabel} too, or skip its stitches with "${sk}".`,
        c.ast.label.span, c.index);
      return;
    }
    if (c.passedOver.length) {
      this.diag('warning', 'W_UNWORKED',
        `${c.label}: ${this.entriesText(c.passedOver)} of ${c.prevLabel} ${c.passedOver.length === 1 ? 'is' : 'are'} passed over without being worked${this.sidesText(c.passedOver)} — expected each to be worked into or skipped with "${skipWord(this.ast.terms)}".`,
        c.ast.label.span, c.index);
    }
    const rest = c.targets.slice(c.cursor).filter((e) =>
      e.kind === 'picot' ? !!c.workedPicot : e.kind === 'slst' ? !!c.workedSlst : e.kind === 'ring' ? !!c.workedRing : e.kind === 'knot' ? !!c.workedKnot : e.kind !== 'space' || c.workedSpaceLens.has(this.spaces[e.space].chains.length));
    if (rest.length === 0) return;
    // notation 2 (N7): a round that opened with a loop rising from the join stands that loop on the
    // join stitch J, last in the list — J is not unworked
    if (c.loopOnJoin && c.joinLast && rest.length === 1 && c.cursor === c.targets.length - 1) return;
    // notation 2 (3.3): the join stitch, last in the list, is passed over (like any stitch on the
    // way to a space) when the round worked into the space just before it and ends there
    if (c.joinLast && !c.hasCorners && rest.length === 1 && c.cursor === c.targets.length - 1) {
      const k = c.targets.length - 2;
      if (k >= 0 && c.targets[k].kind === 'space' && c.used.includes(k)) return;
    }
    if (c.hasCorners) {
      this.diag('warning', 'W_UNWORKED',
        `${c.label}: ${this.entriesText(rest)} of ${c.prevLabel} ${rest.length === 1 ? 'is' : 'are'} left unworked at the end of the round${this.sidesText(rest)} — expected every stitch${rest.some((e) => e.kind === 'rowEnd') ? ', row end' : ''} and space to be worked into or skipped with "${skipWord(this.ast.terms)}".`,
        c.ast.label.span, c.index);
      return;
    }
    let k = this.nodes.length - 1;
    while (k >= c.start && this.nodes[k].type === 'slst') k--;
    const endsWithArc = k >= c.start && this.nodes[k].type === 'ch' && this.nodes[k].role !== 'tch' && this.nodes[k].tag !== 'knot';
    // the closing arc spans at most its own chains + 2 of what is left (open question 10b)
    let arcLen = 0;
    for (let j = k; j >= c.start && this.nodes[j].type === 'ch' && this.nodes[j].role !== 'tch' && this.nodes[j].tag !== 'knot'; j--) arcLen++;
    if (endsWithArc && this.arcCoversTrailing() && rest.length <= arcLen + 2) return;
    const span = c.ast.label.span;
    if (c.kind === 'row' && rest.every((e) => e.kind === 'stitch' && this.nodes[e.node].countsAs !== undefined)) {
      this.diag('info', 'I_UNWORKED_TCH',
        `${c.label}: the turning chain at the end of ${c.prevLabel} is not worked into (normal in rows, but check the stitch count).`,
        span, c.index);
      return;
    }
    const nSt = rest.filter((e) => e.kind === 'stitch').length;
    const nPi = rest.filter((e) => e.kind === 'picot').length;
    const nSl = rest.filter((e) => e.kind === 'slst').length;
    const nRi = rest.filter((e) => e.kind === 'ring').length;
    const nKn = rest.filter((e) => e.kind === 'knot').length;
    const nRe = rest.filter((e) => e.kind === 'rowEnd').length;
    const nSp = rest.length - nSt - nPi - nSl - nRi - nKn - nRe;
    const parts: string[] = [];
    if (nSt) parts.push(`${nSt} stitch${nSt === 1 ? '' : 'es'}`);
    if (nSp) parts.push(`${nSp} chain space${nSp === 1 ? '' : 's'}`);
    if (nPi) parts.push(`${nPi} picot${nPi === 1 ? '' : 's'}`);
    if (nSl) parts.push(`${nSl} slip stitch${nSl === 1 ? '' : 'es'}`);
    if (nRi) parts.push(`${nRi} ring${nRi === 1 ? '' : 's'}`);
    if (nKn) parts.push(`${nKn} knot${nKn === 1 ? '' : 's'}`);
    if (nRe) parts.push(`${nRe} row end${nRe === 1 ? '' : 's'}`);
    const what = parts.join(' and ');
    const verb = rest.length === 1 ? 'is' : 'are';
    const arcNote = endsWithArc ? ' — more than the closing chain arc can span' : '';
    const expectWord = nSp || nPi ? `every stitch${nSp ? ' and space' : ''}${nPi ? `${nSp ? ',' : ' and'} picot` : ''}` : 'every stitch';
    this.diag('warning', 'W_UNWORKED',
      `${c.label}: ${what} of ${c.prevLabel} ${verb} left unworked at the end of the round${arcNote} — expected ${expectWord} to be worked into or skipped with "${skipWord(this.ast.terms)}".`,
      span, c.index);
  }

  /** "2 stitches and 3 row ends" */
  entriesText(es: Entry[]): string {
    const n = (k: Entry['kind']) => es.filter((e) => e.kind === k).length;
    const parts: string[] = [];
    const add = (k: number, one: string, many: string) => { if (k) parts.push(`${k} ${k === 1 ? one : many}`); };
    add(n('stitch'), 'stitch', 'stitches');
    add(n('rowEnd'), 'row end', 'row ends');
    add(n('base'), 'foundation chain', 'foundation chains');
    add(n('space'), 'chain space', 'chain spaces');
    add(n('join'), 'join', 'joins');
    add(n('picot'), 'picot', 'picots');
    add(n('slst'), 'slip stitch', 'slip stitches');
    add(n('ring'), 'ring', 'rings');
    add(n('knot'), 'knot', 'knots');
    return parts.join(' and ');
  }

  /** " on the top edge and the bottom" for perimeter entries; "" otherwise. */
  sidesText(es: Entry[]): string {
    if (!this.cur.perimeter) return '';
    const names = [...new Set(es.map((e) => this.sideName(e)))];
    return names.length ? ` (on ${names.join(' and ')})` : '';
  }

  sideName(e: Entry | undefined): string {
    const c = this.cur;
    if (!e || !c.perimeter) return 'this side';
    switch (e.side) {
      case 0: return 'the top edge';
      case 1: return 'the first side (row ends)';
      case 2: return 'the bottom (foundation chain)';
      case 3: return 'the second side (row ends)';
      default: return 'this side';
    }
  }

  /** Closing-arc rule (see checkUnworked). */
  arcCoversTrailing(): boolean {
    const c = this.cur;
    const n = c.targets.length;
    const used = c.used;
    if (used.length === 0) return n <= 2;
    let maxGap = 0;
    for (let i = 1; i < used.length; i++) maxGap = Math.max(maxGap, used[i] - used[i - 1]);
    const wrapGap = n - used[used.length - 1] + used[0];
    return wrapGap <= Math.max(maxGap, 3);
  }

  // ----- count annotations (3.8) ---------------------------------------------------------------

  checkCount(count: CountAnn, R: Round): void {
    const c = this.cur;
    const nodes = R.first >= 0 ? this.nodes.slice(R.first, R.last + 1) : [];
    const spacesHere = this.spaces.filter((s) => s.round === c.index && s.kind === 'chsp');
    let declared: number | undefined;
    let typedSum = 0;
    let typedOnly = true;
    let anyTyped = false;
    let partMismatch = false;
    for (const p of count.parts) {
      let actual: number | undefined;
      let alsoMade = '';
      let noun = p.text;
      const u = p.unit;
      switch (u.kind) {
        case 'st':
          actual = R.stitchCount;
          declared = p.n;
          noun = p.n === 1 ? 'stitch' : 'stitches';
          break;
        case 'type':
          if (u.type === 'ch' || u.type === 'slst') break;
          if (u.type === 'picot') actual = nodes.filter((x) => x.type === 'picot' && (u.chains === undefined || (x.chains ?? 3) === u.chains)).length;
          else if (u.type === 'puff' || u.type === 'popcorn') actual = nodes.filter((x) => x.type === u.type).length;
          // `3 sc2tog` / `6 fpdc` (3.8): decreases of that many legs / post stitches of that type
          else if (u.tog !== undefined) {
            actual = nodes.filter((x) => x.type === u.type && x.tag !== 'cluster' && x.into.length === u.tog).length;
            // (a beginning cluster tagged by 9-C was counted as a decrease before: either reading passes)
            const begun = nodes.filter((x) => x.type === u.type && this.begunClusters.has(x.id) && x.into.length === u.tog).length;
            if (begun && actual !== p.n && actual + begun === p.n) actual += begun;
          }
          else if (u.post !== undefined) actual = nodes.filter((x) => x.type === u.type && x.loop === u.post).length;
          else {
            // a plain `6 sc` leaves out what the same count names on its own (`6 sc, 3 sc2tog`, `6 dc,
            // 6 fpdc`); a roll stitch is never an hdc (3.15: it is counted as `roll sts`)
            const own = count.parts.filter((q) => q.unit.kind === 'type' && q.unit.type === u.type);
            const tog = own.some((q) => q.unit.kind === 'type' && q.unit.tog !== undefined);
            const post = own.some((q) => q.unit.kind === 'type' && q.unit.post !== undefined);
            const mine = nodes.filter((x) => nodeCounts(x) && x.tag !== 'roll' && (x.countsAs === u.type || (x.type === u.type && x.tag !== 'cluster' &&
              !(tog && x.into.length >= 2) && !(post && (x.loop === 'fp' || x.loop === 'bp')))));
            actual = mine.length;
            // a beginning cluster tagged by 9-C was counted by its stitch name before: either reading passes
            const begun = nodes.filter((x) => x.type === u.type && this.begunClusters.has(x.id) && !tog && !(post && (x.loop === 'fp' || x.loop === 'bp'))).length;
            if (begun && actual !== p.n && actual + begun === p.n) actual += begun;
            // beside a group kind of the same count (`4 dc, 2 v-sts`), the name may count every dc or
            // only the dc outside those groups: either reading passes (open question 8)
            const kinds = new Set(count.parts.flatMap((q) => (q.unit.kind === 'group' ? [q.unit.group as string] : [])));
            if (kinds.size) {
              const outside = mine.filter((x) => !(x.group && kinds.has(x.group.kind))).length;
              if (outside !== actual) {
                if (outside === p.n) actual = outside;
                else alsoMade = ` (${outside} outside the ${count.parts.filter((q) => q.unit.kind === 'group').map((q) => q.text).join(' and ')})`;
              }
            }
          }
          if (u.type !== 'picot') { typedSum += p.n; anyTyped = true; }
          break;
        case 'cl': {
          actual = nodes.filter((x) => x.tag === 'cluster').length;
          // (a beginning cluster tagged by 9-C was not a `cl` before: either reading passes)
          const begun = nodes.filter((x) => this.begunClusters.has(x.id)).length;
          if (begun && actual !== p.n && actual - begun === p.n) actual -= begun;
          // (`cl over next 3 sts` is a decrease, written as a cluster: either reading passes)
          const over = nodes.filter((x) => this.overClusters.has(x.id)).length;
          if (over && actual !== p.n && actual + over === p.n) actual += over;
          typedSum += p.n;
          anyTyped = true;
          break;
        }
        case 'tagged':
          // `12 knots`, `18 roll sts` (3.15); a roll stitch counts as a stitch, a knot does not
          actual = nodes.filter((x) => x.tag === u.tag).length;
          if (u.tag === 'roll') { typedSum += p.n; anyTyped = true; }
          break;
        case 'spaces':
          // join as you go turned some chains into join slip stitches; the definition was checked on its own
          if (c.planned) continue;
          actual = spacesHere.filter((s) => u.chains === undefined || s.chains.length === u.chains).length;
          break;
        case 'group': {
          const ids = new Set(nodes.filter((x) => x.group?.kind === u.group).map((x) => x.group!.id));
          actual = ids.size;
          typedOnly = false;
          break;
        }
        case 'unknown':
          break;
      }
      if (actual === undefined) {
        typedOnly = false;
        this.diag('info', 'I_COUNT_UNVERIFIED',
          `${c.label}: cannot check "${p.n} ${p.text}" — the compiler does not count that unit.`, p.span, c.index);
        continue;
      }
      if (actual !== p.n) {
        const said = u.kind === 'st' && p.text === '' ? (count.parts.length === 1 ? `(${p.n})` : `${p.n} stitches`) : `${p.n} ${p.text}`;
        const made = u.kind === 'st' ? `${actual} ${actual === 1 ? 'stitch' : 'stitches'}` : `${actual} ${p.text || noun}${alsoMade}`;
        // a stitch the round never makes: maybe the bracket was meant as a group (open question 3-A)
        const group = actual === 0 && countNamesStitches(u) && u.kind !== 'group' && (u.kind !== 'type' || u.type !== 'picot')
          ? ` A bracket at the end of a round is the count of the stitches the round makes; if "${countText(count)}" is meant as stitches to make, give the group its place: "${countText(count)} in next st".` : '';
        this.diag('error', 'E_COUNT_MISMATCH',
          `${c.label}: count mismatch — pattern says ${said} but the round makes ${made}.${group}`,
          count.parts.length === 1 ? count.span : p.span, c.index);
        partMismatch = true;
      }
    }
    if (declared === undefined && anyTyped && typedOnly && typedSum === R.stitchCount) declared = typedSum;
    // every part names a stitch type: together they should be all the round's stitches (open
    // question 6-B) — a warning, since such counts were accepted before (decision 65)
    else if (declared === undefined && anyTyped && typedOnly && !partMismatch) {
      this.diag('warning', 'W_COUNT_INCOMPLETE',
        `${c.label}: the count names ${typedSum} stitch${typedSum === 1 ? '' : 'es'} but the round makes ${R.stitchCount} — every stitch of the round should be in the count: name the other stitches too, or give the total, "(${R.stitchCount})".`,
        count.span, c.index);
    }
    if (declared !== undefined) R.declaredCount = declared;
  }

  // ----- nodes and chain runs ------------------------------------------------------------------

  pushNode(n: Omit<Node, 'id' | 'round'>, src: Span): Node {
    const c = this.cur;
    const plan = this.injecting ? undefined : this.ctx?.plan;
    // join-as-you-go (spec/project.md 4): a chain of a joined space is replaced by the join slip stitches
    if (plan && n.type === 'ch' && !n.role && !n.countsAs) {
      const items = plan.chains.get(this.defPos);
      if (items) {
        const used = plan.used?.get(this.defPos) ?? 1;
        this.defPos++;
        c.planned = true;
        const from = this.nodes.length;
        this.inject(items);
        let k = 0;
        for (let id = from; id < this.nodes.length; id++) if (this.nodes[id].type === 'slst') this.nodes[id].joinAt = k++ < used ? 'chain' : 'stitch';
        return this.nodes[this.nodes.length - 1];
      }
    }
    // the converter's probe compile (toNotation2) also reads blankets past the cap: it only
    // needs each round's first hook event, and a generated king-size blanket is legitimate text
    if (this.nodes.length >= (this.probe ? MAX_NODES * 20 : MAX_NODES)) {
      this.tooBig = true;
      throw new TargetError('E_SYNTAX', this.ctx
        ? `the project grows past ${MAX_NODES.toLocaleString('en')} stitches here — too large to chart or simulate as a whole; write a representative patch instead (e.g. the 3 × 3 corner of the assembly with its border) and scale the totals.`
        : `the pattern grows past ${MAX_NODES.toLocaleString('en')} stitches here — check for a mistyped count (e.g. "ch 200000"); the app cannot chart or simulate a piece that large.`, src);
    }
    if (c.pendingLeg && !this.legTaken) {
      const span = c.pendingLeg.span;
      c.pendingLeg = undefined;
      throw new TargetError('E_SYNTAX', '"(counts as leg)" — the chain is the first leg of the decrease or cluster made right after it, but something else follows; write the cluster next, as in "ch 4 (counts as leg), tr5tog".', span);
    }
    this.legTaken = false;
    // a picot joined at picots (spec/project.md 4): its middle chain becomes the join slip stitch
    const joinedPicot = !!plan?.picots?.has(this.defPos) && n.type === 'picot';
    if (joinedPicot) {
      const k = n.chains ?? 3;
      if (k < 2) throw new TargetError('E_SYNTAX', `a ch-${k} picot cannot be joined at its middle chain — join at picots of 2 or more chains.`, src);
      n = { ...n, chains: k - 1 };
    }
    // a knot stitch (3.15) or a Clones knot (3.17) is made in the air like a chain, but belongs to
    // no chain run
    const knot = n.tag === 'knot' || n.tag === 'clones';
    if (n.type !== 'ch' || knot) this.closeRun();
    const node = { id: this.nodes.length, round: c.index, ...n, src: toSrc(src) } as Node;
    if (this.pendingColor !== undefined) {
      const key = this.ctx?.colorMap?.[this.pendingColor] ?? this.pendingColor;
      if (key !== this.color) { node.color = key; this.color = key; }
      this.pendingColor = undefined;
    }
    // worked over a padding cord or a ring as well (notation.md 3.17): stitches, not chains or picots
    const cord = c.cord ?? this.cordHeld;
    if (cord && n.type !== 'ch' && n.type !== 'picot') node.over = cord.what;
    this.nodes.push(node);
    if (n.type === 'ch' && !knot) {
      if (!c.openRun) {
        c.openRun = {
          nodes: [], round: c.index, closed: false, addressed: false,
          tchCandidate: !c.madeStitch && c.kind !== 'foundation' && !c.slipLoops,
        };
        this.lastChainRun = c.openRun;
      }
      c.openRun.nodes.push(node.id);
    } else if (n.type !== 'slst') {
      c.madeStitch = true;
    }
    if (nodeCounts(node)) {
      c.madeStitch = true;
      if (c.firstStitch === undefined) c.firstStitch = node.id;
    }
    if (plan) {
      const after = plan.after.get(this.defPos);
      this.defPos++;
      if (after) {
        c.planned = true;
        const from = this.nodes.length;
        this.inject(after);
        for (let id = from; id < this.nodes.length; id++) if (this.nodes[id].type === 'slst') this.nodes[id].joinAt = joinedPicot ? 'chain' : 'stitch';
      }
    }
    return node;
  }

  /** Compile join items injected by a join plan (the same items an explicit join writes). */
  inject(items: Item[]): void {
    this.injecting++;
    try {
      for (const it of items) this.compileItem(it, undefined, false);
    } finally {
      this.injecting--;
    }
  }

  /** Classify and close the open chain run (see file comment). */
  closeRun(asRing = false): ChainRun | undefined {
    const c = this.cur;
    const run = c.openRun;
    if (!run) return undefined;
    c.openRun = undefined;
    run.closed = true;
    if (asRing) {
      run.fate = 'ring';
    } else if (run.addressed) {
      // A chain worked back from the hook is plain. The chains skipped at the hook end are a
      // turning chain only on a foundation chain: one that opens the first round of the piece
      // ("Row 1: ch 11, sc in 2nd ch from hook") or the round before (fromHook). A chain worked
      // from the hook in a round worked onto another (a petal, a point, a snowflake arm) is plain
      // to its tip wherever it stands in the round (4a; before, such a chain that opened the round
      // had its tip marked as a turning chain, so the first petal differed from the others).
      run.fate = 'plain';
      if (run.tchCandidate && run.hookSkip && !run.skipNote && c.prevLabel === undefined) {
        for (const id of run.nodes.slice(run.nodes.length - run.hookSkip)) this.nodes[id].role = 'tch';
      }
    } else if (run.tchCandidate) {
      run.fate = 'tch';
      for (const id of run.nodes) this.nodes[id].role = 'tch';
    } else if (c.kind === 'foundation') {
      run.fate = 'plain';
    } else {
      run.fate = 'chsp';
      this.spaces.push({ id: this.spaces.length, kind: 'chsp', round: c.index, chains: run.nodes.slice() });
    }
    return run;
  }

  newGroup(): number {
    return this.groupSeq++;
  }

  // ----- items ---------------------------------------------------------------------------------

  /**
   * Compile a sequence. `slot` is the place of an enclosing group (stitches without their own
   * target go there).
   */
  compileItems(items: Item[], slot: Slot | undefined, top = false): void {
    const outer = this.outerNext;
    try {
      for (let i = 0; i < items.length; i++) {
        const it = items[i];
        if (this.fastened) {
          if (!this.cur.fastenReported) {
            this.cur.fastenReported = true;
            this.err('E_AFTER_FASTEN_OFF', `nothing may follow "fasten off" — found more instructions here.`, it.span);
          }
          return;
        }
        // the item worked after this one (a repeat's body: the next repetition, then what follows)
        const next = i + 1 < items.length ? items[i + 1] : outer;
        this.peekNext = next;
        this.outerNext = next;
        this.compileItem(it, slot, top);
      }
    } finally {
      this.outerNext = outer;
    }
  }

  compileItem(it: Item, slot: Slot | undefined, top: boolean): void {
    if (!this.probe) return this.compileItem1(it, slot, top);
    this.itemPath.push(it);
    try {
      this.compileItem1(it, slot, top);
    } finally {
      this.itemPath.pop();
    }
  }

  compileItem1(it: Item, slot: Slot | undefined, top: boolean): void {
    switch (it.kind) {
      case 'along': return this.compileAlong(it);
      case 'stitch': return this.compileStitch(it, slot);
      case 'chain': return this.compileChain(it);
      case 'skip': return this.compileSkip(it);
      case 'join': return this.compileJoin(it);
      case 'ringJoin': return this.compileRingJoin(it.span, it.fromHook);
      case 'ring': {
        this.closeRun();
        const id = this.spaces.length;
        const sp: Space = { id, kind: 'ring', round: this.cur.index, chains: [] };
        // a padding ring (3.15): wound thread, a ring with a size of its own
        if (it.padding) {
          sp.padding = true;
          if (it.padding.wraps !== undefined) sp.wraps = it.padding.wraps;
        }
        this.spaces.push(sp);
        this.lastRing = id;
        this.cur.ringThisRound = id;
        return;
      }
      case 'turn': return this.compileTurn(it.span, top);
      case 'noTurn': return this.compileNoTurn(it.span);
      case 'otherSide': return this.compileOtherSide(it.span);
      case 'fasten':
        this.fastened = true;
        this.fastenSpan = it.span;
        return;
      case 'color':
        this.pendingColor = it.key;
        return;
      case 'leave': return this.compileLeave(it);
      case 'cord': return this.compileCord(it);
      case 'group': return this.compileGroup(it, slot);
      case 'repeat': return this.compileRepeat(it, slot);
    }
  }

  /** `along side 2 of Motif 1` (spec/project.md 3): choose the side explicit joins work into. */
  compileAlong(it: AlongItem): void {
    if (!this.ctx?.sideOf) {
      throw new TargetError('E_NO_ASSEMBLY',
        `"along ${it.point ? 'point' : 'side'} ${it.side} of ${it.piece}" joins to another piece, but this pattern has only one piece — make the pieces with "piece Name:" / "make" lines first (spec/project.md).`, it.span);
    }
    const ext = this.ctx.sideOf(it.piece, it.side, !!it.point, it.span);
    this.ext = { ...ext, cursor: 0 };
  }

  /** A place ending `of it` / `of Motif 1`: on the side chosen by `along` (explicit joins). */
  resolveExt(t: Target, into: Anchor[]): { slots: Anchor[]; single: boolean } {
    const ext = this.ext;
    const of = t.of!;
    if (!ext || (of.kind === 'piece' && norm(of.name) !== norm(ext.name))) {
      const who = of.kind === 'piece' ? of.name : 'it';
      throw new TargetError('E_UNKNOWN_SIDE',
        of.kind === 'piece' && this.ctx?.sideOf
          ? `"of ${who}" but no side of ${who} has been chosen in this round — write "along side N of ${who}" first.`
          : `"of it" but no side of another piece has been chosen — write "along side N of <piece>" first.`, t.span);
    }
    const p = t.place;
    const what = (u: Unit) => this.noun(u);
    const where = `${ext.point ? 'point' : 'side'} ${ext.side} of ${ext.name}`;
    const matches = (e: Entry, u: Unit) => entryMatches(e, u, this.nodes, this.spaces);
    const use = (e: Entry) => { ext.last = e; into.push(entryAnchor(e)); };
    const nextOf = (u: Unit) => {
      for (let k = ext.cursor; k < ext.list.length; k++) if (matches(ext.list[k], u)) { ext.cursor = k + 1; return ext.list[k]; }
      throw new TargetError('E_NO_TARGET', `needs a ${what(u)} on ${where} but none is left there (it has ${ext.list.filter((e) => matches(e, u)).length}).`, t.span);
    };
    switch (p.kind) {
      case 'next': {
        const n = p.n ?? 1;
        for (let k = 0; k < n; k++) use(nextOf(p.unit));
        return { slots: into, single: n === 1 };
      }
      case 'each': {
        const n = p.n;
        if (n !== undefined) for (let k = 0; k < n; k++) use(nextOf(p.unit));
        else {
          let any = false;
          for (let k = ext.cursor; k < ext.list.length; k++) if (matches(ext.list[k], p.unit)) { use(ext.list[k]); ext.cursor = k + 1; any = true; }
          if (!any) nextOf(p.unit);
        }
        return { slots: into, single: false };
      }
      case 'nth': case 'first': case 'last': {
        const all = ext.list.filter((e) => matches(e, p.unit));
        const k = p.kind === 'nth' ? p.n - 1 : p.kind === 'first' ? 0 : all.length - 1;
        const e = all[k];
        if (!e) {
          throw new TargetError('E_NO_TARGET', `needs the ${p.kind === 'nth' ? ordinalWord(p.n) : p.kind} ${what(p.unit)} of ${where}, but that side has ${all.length} ${what(p.unit)}${all.length === 1 ? '' : 's'}.`, t.span);
        }
        use(e);
        return { slots: into, single: true };
      }
      case 'same':
        if (!ext.last) throw new TargetError('E_NO_TARGET', `"same ${what(p.unit)} of ${ext.name}" but nothing on ${where} has been worked into yet.`, t.span);
        into.push(entryAnchor(ext.last));
        return { slots: into, single: true };
      default:
        throw new TargetError('E_SYNTAX', `"… of ${of.kind === 'it' ? 'it' : of.name}" works with next / each / first / last / Nth places, as in "sl st in next sp of it".`, t.span);
    }
  }

  /**
   * `same st as join` first in a turned joined round (3.5, M5): the round starts in the stitch the
   * round below was joined into, then goes on backwards from that round's last stitch. Without it
   * a turned round starts at the last stitch of the round below (the stitch before the join).
   * Only before anything is worked, in a round turned on a joined round of stitches (not rows,
   * borders or corner lists).
   */
  startAtJoin(): void {
    const c = this.cur;
    if (!c.turned || c.reversed || c.kind === 'row' || c.perimeter || c.hasCorners || c.inEarlier) return;
    if (c.cursor !== 0 || c.used.length || c.chainCursor || c.earlierSkip) return;
    const prev = this.rounds[c.index - 1];
    if (!prev || !prev.joined || prev.last < 0) return;
    const j = this.nodes[prev.last];
    const a = j.type === 'slst' ? j.into[0] : undefined;
    if (!a || !('node' in a)) return;
    const id = anchorId(a);
    const k = c.targets.findIndex((e) => anchorId(entryAnchor(e)) === id);
    if (k <= 0) return;
    c.targets = c.targets.slice(k).concat(c.targets.slice(0, k));
  }

  /**
   * Notation 2 (3.3): the index in `list` of the stitch the round below (`prev`) was joined into —
   * the stitch the hook sits on when the next round starts — or -1 (not joined, or joined into
   * something that is not an entry of the list: a loop base, a slip stitch).
   */
  joinEntry(list: Entry[], prev: Round): number {
    if (!prev.joined || prev.last < 0) return -1;
    const j = this.nodes[prev.last];
    const a = j.type === 'slst' ? j.into[0] : undefined;
    if (!a || !('node' in a)) return -1;
    const id = anchorId(a);
    return list.findIndex((e) => anchorId(entryAnchor(e)) === id);
  }

  /**
   * Notation 2 (3.3): the hook's stitch is used before any other target (`same st`, the base of a
   * counting chain): the join stitch moves from the end of the list to the front, so the round
   * starts there and goes on from the stitch after it — exactly the list of notation 1.
   */
  atHook(): void {
    const c = this.cur;
    if (!c.hookJoin) return;
    c.hookJoin = false;
    if (c.inEarlier || c.cursor !== 0 || c.used.length || c.lastUsed !== undefined || c.chainCursor || c.earlierSkip) return;
    const n = c.targets.length;
    c.targets = [c.targets[n - 1], ...c.targets.slice(0, n - 1)];
    c.joinLast = false;
  }

  compileTurn(span: Span, _top: boolean): void {
    const c = this.cur;
    if (c.reversed) return; // E_SYNTAX from checkReverse (3.14)
    if (c.kind === 'row') {
      // (E4) rows are turned automatically, and `ch 1, turn, …` at the start of a row or `…, turn.` at
      // its end is how rows are usually written: no note. Diagnostic only; the row is the same either way.
      if (c.madeStitch) c.rowTurn ??= { span, at: this.nodes.length };
      return;
    }
    if (this.nodes.length === c.start) return; // handled at round start
    if (c.perimeter && !c.madeStitch) {
      this.diag('info', 'I_REDUNDANT_TURN', `${c.label}: "turn" is not needed — a round worked around rows starts across the top of ${c.prevLabel}, turned.`, span, c.index);
      return;
    }
    // "ch 1, turn, sc in each st around": a turn after the starting chain (or anything else that
    // works into nothing yet) turns THIS round, exactly like a turn written first. Before this,
    // such a turn was deferred to the next round, so a border's "Rnd 2: ch 1, turn, …" was worked
    // forwards and its turn leaked into Rnd 3.
    // `ch 3 (counts as dc), turn`: the counting chain is the round's starting chain; the turn turns
    // this round and the chain stands where it stands in a turned round (as `turn, ch 3 (counts as dc)`)
    // — also with chains after it, `ch 4 (counts as dc, ch 1), turn`
    const u = c.tchUndo;
    if (u && !c.turned && c.used.length === u.usedAfter && c.cursor === u.cursorAfter && this.nodes.slice(u.node + 1).every((n) => c.openRun?.nodes.includes(n.id)) && !c.chainCursor && !c.earlier?.size) {
      c.targets = u.targets; c.cursor = u.cursor; c.used = u.used; c.lastUsed = undefined; c.hookJoin = u.hookJoin; c.joinLast = u.joinLast; c.probeJ = u.probeJ;
      c.tchBase = undefined;
      if (this.probe && u.probeLen !== undefined) this.probe.length = u.probeLen;
      this.turnHere();
      if (c.probeJ !== undefined) this.hookEvent('tch');
      this.atHook();
      const a = this.take({ kind: 'st' }, span);
      c.tchBase = c.used[c.used.length - 1];
      this.nodes[u.node].into = [a];
      c.lastUsed = a;
      c.tchUndo = undefined;
      return;
    }
    if (!c.madeStitch && c.cursor === 0 && c.used.length === 0 && !c.chainCursor && c.lastUsed === undefined) {
      if (!c.turned) {
        this.turnHere();
      }
      return;
    }
    this.turnNext = true;
  }

  /** Turn the round being worked, before anything is worked into the round below (compileTurn). */
  turnHere(): void {
    const c = this.cur;
    c.turned = true;
    // N7 is for rounds that are not turned (3.3.1): a turned round walks back from the last stitch
    if (c.hookN7) { c.hookJoin = false; c.joinLast = false; c.hookN7 = false; }
    // notation 2: the join stitch the hook sits on stays last (3.3)
    c.targets = c.hookJoin ? [...c.targets.slice(0, -1).reverse(), c.targets[c.targets.length - 1]] : c.targets.slice().reverse();
    if (c.probeJ !== undefined) c.probeJ = c.targets.length - 1 - c.probeJ;
    this.rounds[c.index].turned = true;
  }

  // ----- target resolution ---------------------------------------------------------------------

  noun(u: Unit): string {
    return unitNoun(u, (t) => this.name(t));
  }

  noTarget(u: Unit, span: Span): TargetError {
    const c = this.cur;
    // "has none left" only when the previous round had some to begin with (N2)
    const had = c.targets.some((e) => entryMatches(e, u, this.nodes, this.spaces));
    const none = had ? 'has none left' : u.kind === 'space' ? 'made none' : 'has none';
    if (u.kind === 'space') {
      const what = this.noun(u);
      return new TargetError('E_NO_SPACE',
        c.prevLabel ? `needs a ${what} to work into but ${c.prevLabel} ${none}.` : `needs a ${what} to work into but there is no previous round.`, span);
    }
    const what = u.kind === 'stname' || u.kind === 'knot' ? this.noun(u) : 'stitch';

    if (!c.prevLabel) {
      return new TargetError('E_NO_TARGET',
        `needs a ${what} to work into but there is no previous round — start with "mr", "ch N, join to form ring" or a foundation chain.`, span);
    }
    return new TargetError('E_NO_TARGET', `needs a ${what} to work into but ${c.prevLabel} ${none}.`, span);
  }

  /** Chains come from the chain cursor (not the target list) unless this is a border round's bottom. */
  chainFromCursor(): boolean {
    const c = this.cur;
    return !c.hasBase || (!!c.chainCursor && c.chainCursor.pos < c.chainCursor.chains.length);
  }

  /**
   * A typed `next dc` that passed over 5 or more stitches on its way (open question 5): kept for
   * W_UNWORKED at the end of the round. The cursor may be an earlier round's (`next sl st of Rnd
   * 5`); the record stays with this round, so the pass is seen when that cursor is put back.
   */
  notePass(u: Unit, before: number, span: Span): void {
    const c = this.cur;
    const k = c.used[c.used.length - 1];
    if (k === undefined || k < before) return;
    let n = 0;
    for (let q = before; q < k; q++) if (c.targets[q].kind === 'stitch') n++;
    if (n < 5) return;
    const key = `${c.prevLabel}|${this.noun(u)}|${n}`;
    const passes = c.typedPasses ??= new Map();
    const e = passes.get(key);
    if (e) e.times++;
    else passes.set(key, { of: c.prevLabel ?? 'the round before', what: this.noun(u), n, times: 1, span });
  }

  /** Move to the next entry matching `u` and consume it. */
  take(u: Unit, span: Span, setLast = true): Anchor {
    const c = this.cur;
    if (u.kind === 'ch' && this.chainFromCursor()) return this.takeChain(span, setLast);
    for (let k = c.cursor; k < c.targets.length; k++) {
      const e = c.targets[k];
      if (entryMatches(e, u, this.nodes, this.spaces)) {
        if (c.probeJ !== undefined) this.hookEvent('take', { consumedJ: k === c.probeJ, passedJ: k > c.probeJ && c.cursor <= c.probeJ });
        if (c.hasCorners && k > c.cursor) {
          // A corner is never passed over (see below). Going to a corner leaves the stitches before
          // it unworked (warning); a row end or foundation chain passed over is a wrong unit.
          const passed = c.targets.slice(c.cursor, k).filter((x) => x.kind !== 'space');
          // (a corner that is a chain space is reached like any space: stitches before it are passed over)
          if (u.kind === 'corner' || u.kind === 'innerCorner') { if (e.kind !== 'space') c.passedOver.push(...passed); }
          else {
            const wrong = passed.find((x) => x.kind === 'rowEnd' || x.kind === 'base');
            if (wrong) {
              const what = wrong.kind === 'rowEnd' ? 'row end' : 'foundation chain';
              const use = wrong.kind === 'rowEnd' ? 'row end' : 'ch';
              throw new TargetError('E_NO_TARGET',
                `needs a ${this.noun(u)} but the next target on ${this.sideName(wrong)} is a ${what} — write "${this.name('sc')} in next ${use}" (or "… in each ${use} across") to work along this side.`, span);
            }
          }
        }
        c.cursor = k + 1;
        c.used.push(k);
        if (e.kind === 'space') c.workedSpaceLens.add(this.spaces[e.space].chains.length);
        if (e.kind === 'picot') c.workedPicot = true;
        if (e.kind === 'slst') c.workedSlst = true;
        if (e.kind === 'ring') c.workedRing = true;
        if (e.kind === 'knot') c.workedKnot = true;
        // back on the target list: a chain spine left earlier is not continued any more (3.13)
        c.chainStack = undefined;
        // … nor are the chains left of a space the round has now gone past (3.3); a chain of this round
        // is no longer where a stitch written without a place goes (3.2)
        if (c.chainCursor?.space) c.chainCursor = undefined;
        else if (c.chainCursor) c.chainCursor = { ...c.chainCursor, left: true };
        const a: Anchor = entryAnchor(e);
        if (setLast) c.lastUsed = a;
        return a;
      }
      if (c.hasCorners && e.corner && (u.kind === 'corner' || u.kind === 'innerCorner')) {
        throw new TargetError('E_NO_TARGET', e.inner
          ? `needs a corner but the next corner of ${c.prevLabel ?? 'the previous round'} is an inner (inward) corner — work it with "… in inner corner" (a decrease, spec/project.md 3).`
          : `needs an inner corner but the next corner of ${c.prevLabel ?? 'the previous round'} is an outward corner — work it with "… in corner".`, span);
      }
      if (c.hasCorners && e.corner && u.kind !== 'corner') {
        throw new TargetError('E_NO_TARGET',
          `needs a ${this.noun(u)} to work into but ${this.sideName(c.targets[c.cursor] ?? e)} has none left before the corner — work the corner first (e.g. "3 ${this.name('sc')} in corner"), or check the number of ${this.noun(u)}${u.kind === 'st' ? 'e' : ''}s along this side.`, span);
      }
    }
    if (u.kind === 'corner') {
      const had = c.targets.some((e) => e.corner);
      throw new TargetError('E_NO_TARGET', had
        ? `needs a corner but no corner is left in ${c.prevLabel} — all ${c.targets.filter((e) => e.corner).length} corners have been worked (or passed) already.`
        : `needs a corner but ${c.prevLabel ?? 'the previous round'} has none — corners exist only in a round worked around rows (a border) and in the rounds after it.`, span);
    }
    if (u.kind === 'space' && u.chains !== undefined) {
      const next = c.targets.slice(c.cursor).find((e) => e.kind === 'space');
      if (next && next.kind === 'space') {
        const len = this.spaces[next.space].chains.length;
        throw new TargetError('E_SPACE_LENGTH',
          `"next ch-${u.chains} ${u.word}" — the next space is a ch-${len} sp (no ch-${u.chains} ${u.word} is left in ${c.prevLabel}).`, span);
      }
    }
    throw this.noTarget(u, span);
  }

  /**
   * Unit of a stitch written without a target: the next stitch — or, while working along a
   * chain ("sc in 2nd ch from hook, 9 sc") with no stitch targets left, the next chain.
   */
  defaultUnit(): Unit {
    const c = this.cur;
    if (this.chainsLeft() > 0 && this.remaining({ kind: 'st' }) === 0) return { kind: 'ch' };
    // a chain of this round worked back from the hook with chains left ("ch 5, sc in 2nd ch from
    // hook, 3 sc"): the stitches go on along it, as worked (open question 11-B, notation.md 3.3)
    if (this.ownChainOpen()) return { kind: 'ch' };
    return { kind: 'st' };
  }

  /** 11-B: the chain cursor is on a chain of this round worked back from the hook, with chains left. */
  ownChainOpen(): boolean {
    const c = this.cur;
    const cc = c.chainCursor;
    // (a chain gone on from, or a written-out picot with more chains made after it: 3.2)
    if (cc?.left || (cc?.picot && cc.pos === 0 && c.openRun && !c.openRun.nodes.includes(cc.chains[0]))) return false;
    return !!cc && !cc.part && !cc.foundation && cc.pos < cc.chains.length && cc.chains.every((id) => this.nodes[id]?.round === c.index);
  }

  /**
   * The unit of each of `n` stitches written without a place. Under 11-B only, once this round's
   * chain is used up the rest go back onto the round below (so "3 sc" never runs off the chain).
   */
  takeDefault(n: number, span: Span, out: Anchor[] = []): Anchor[] {
    const before = this.chainsLeft() > 0 && this.remaining({ kind: 'st' }) === 0;
    let u = this.defaultUnit();
    const own = !before && u.kind === 'ch';
    for (let k = 0; k < n; k++) {
      if (k > 0 && own && u.kind === 'ch' && !this.ownChainOpen()) u = { kind: 'st' };
      out.push(this.take(u, span));
    }
    return out;
  }

  /** Chains left on the chain cursor, and on the spines it branched from (3.13). */
  chainsLeft(): number {
    const c = this.cur;
    let n = c.chainCursor ? c.chainCursor.chains.length - c.chainCursor.pos : 0;
    for (const k of c.chainStack ?? []) n += k.chains.length - k.pos;
    return n;
  }

  remaining(u: Unit, limit?: number, from?: number): number {
    const c = this.cur;
    if (u.kind === 'ch' && this.chainFromCursor()) {
      if (c.chainCursor) return this.chainsLeft();
      const f = c.inEarlier ? undefined : this.foundationRun();
      return f ? f.nodes.length : 0;
    }
    let n = 0;
    const end = Math.min(limit ?? c.targets.length, c.targets.length);
    for (let k = from ?? c.cursor; k < end; k++) if (entryMatches(c.targets[k], u, this.nodes, this.spaces)) n++;
    return n;
  }

  /** remaining(u, limit) > 0, stopping at the first match. */
  hasRemaining(u: Unit, limit?: number): boolean {
    const c = this.cur;
    if (u.kind === 'ch' && this.chainFromCursor()) return this.remaining(u) > 0;
    const end = Math.min(limit ?? c.targets.length, c.targets.length);
    for (let k = c.cursor; k < end; k++) if (entryMatches(c.targets[k], u, this.nodes, this.spaces)) return true;
    return false;
  }

  /**
   * End (exclusive) of the side the cursor is on: the next corner after the cursor. A corner the
   * cursor stands on belongs to the side (it is worked as an ordinary stitch) — 3.9. Notation 2:
   * the round no longer starts on its join stitch, so a corner at the cursor is the corner the side
   * runs to (`… across to corner` right before it works none) — 3.3.
   */
  sideLimit(span: Span, what: string): number {
    const c = this.cur;
    if (!c.hasCorners) {
      throw new TargetError('E_NO_TARGET',
        `"${what}" but ${c.prevLabel ?? 'the previous round'} has no corners — corners exist only in a round worked around rows (a border) and in the rounds after it; use "across" or "around".`, span);
    }
    for (let k = c.cursor + (this.ast.version === 2 ? 0 : 1); k < c.targets.length; k++) if (c.targets[k].corner) return k;
    return c.targets.length;
  }

  /**
   * Where `to next ch-2 sp` / `to last 2 sts` ends (notation.md 3.18): the index of that place in the target list, from the
   * cursor on. A repeat or `each` with this limit works nothing at or after it (and nothing at all when it is next).
   */
  stopLimit(s: Stop, span: Span): number {
    const c = this.cur, sts = s.kind === 'last';
    if (sts) {
      let left = s.n;
      for (let k = c.targets.length - 1; k >= c.cursor; k--) if (c.targets[k].kind === 'stitch' && --left === 0) return k;
      throw new TargetError('E_NO_TARGET', `"to last ${s.n === 1 ? 'st' : `${s.n} sts`}" but ${c.prevLabel ?? 'the previous round'} has only ${s.n - left} left.`, span);
    }
    for (let k = c.cursor; k < c.targets.length; k++) if (entryMatches(c.targets[k], s.unit, this.nodes, this.spaces)) return k;
    throw new TargetError(s.unit.kind === 'space' ? 'E_NO_SPACE' : 'E_NO_TARGET', `"to next ${this.noun(s.unit)}" but ${c.prevLabel ?? 'the previous round'} has none left.`, span);
  }

  /** A plain chain run of the previous round nobody has addressed yet (a foundation chain). */
  foundationRun(): ChainRun | undefined {
    const r = this.lastChainRun;
    if (r && r.closed && r.round === this.cur.index - 1 && r.fate === 'plain' && !r.addressed) return r;
    return undefined;
  }

  takeChain(span: Span, setLast: boolean): Anchor {
    const c = this.cur;
    // a branch's chains are used up: back to the spine it was worked from (3.13)
    while ((!c.chainCursor || c.chainCursor.pos >= c.chainCursor.chains.length) && c.chainStack?.length) c.chainCursor = c.chainStack.pop();
    if (!c.chainCursor || c.chainCursor.pos >= c.chainCursor.chains.length) {
      const f = c.inEarlier ? undefined : (this.foundationRun() ?? (c.foundation && !c.foundation.addressed ? c.foundation : undefined));
      if (f) {
        f.addressed = true;
        c.chainCursor = { chains: f.nodes.slice().reverse(), pos: 0, foundation: true };
      } else {
        // enter the next chain space of the previous round
        let found = false;
        for (let k = c.cursor; k < c.targets.length; k++) {
          const e = c.targets[k];
          if (e.kind === 'space') {
            if (c.probeJ !== undefined) this.hookEvent('take', { consumedJ: false, passedJ: k > c.probeJ && c.cursor <= c.probeJ });
            c.cursor = k + 1;
            c.used.push(k);
            c.workedSpaceLens.add(this.spaces[e.space].chains.length);
            const chains = this.spaces[e.space].chains.slice();
            c.chainCursor = { chains: c.turned ? chains.reverse() : chains, pos: 0, space: true };
            found = true;
            break;
          }
        }
        if (!found) {
          throw new TargetError('E_NO_CHAIN',
            'needs a chain to work into but there is none — use "Nth ch from hook" right after a chain, or work into a chain space.', span);
        }
      }
    }
    const cc = c.chainCursor!;
    const id = cc.chains[cc.pos++];
    const a: Anchor = cc.part ? { node: id, part: cc.part } : { node: id };
    if (!cc.part) c.chainsWorked.push(id);
    if (setLast) c.lastUsed = a;
    return a;
  }

  /**
   * `same st as first sl st` (3.5): the stitch of an earlier round that this round's first slip
   * stitch went into. It is used again (a closing slip stitch shares it), not taken from the list.
   */
  firstSlstBase(span: Span): Anchor {
    const c = this.cur;
    for (let id = c.start; id < this.nodes.length; id++) {
      const n = this.nodes[id];
      if (n.round !== c.index || n.type !== 'slst' || n.into.length !== 1) continue;
      const a = n.into[0];
      if ('node' in a && this.nodes[a.node] && this.nodes[a.node].round < c.index) { c.lastUsed = { node: a.node }; return { node: a.node }; }
      if ('space' in a && this.spaces[a.space] && this.spaces[a.space].round < c.index) { c.lastUsed = { space: a.space }; return { space: a.space }; }
    }
    throw new TargetError('E_NO_TARGET', '"same st as first sl st" needs a slip stitch worked earlier in this round into the round below (as in "sl st in next 4 sts, … , sl st in same st as first sl st").', span);
  }

  /** "working along the other side of the chain" (3.9). */
  compileOtherSide(span: Span): void {
    const c = this.cur;
    if (c.hasBase) return; // a border round: the foundation chain is already part of the round
    const worked = c.chainsWorked;
    if (worked.length < 2) {
      throw new TargetError('E_NO_CHAIN',
        '"working along the other side of the chain" needs a chain worked from the hook earlier in this round, as in "sc in 2nd ch from hook, sc in each ch across, 3 sc in last ch, working along the other side of the chain, sc in each ch across".', span);
    }
    // round the end of the chain: back along the unused loops, not into the last chain again
    c.chainCursor = { chains: worked.slice(0, -1).reverse(), pos: 0, part: 'base' };
  }

  /** Resolve a place to one or more slots. `single` = all stitches go into one place. */
  resolve(t: Target, into: Anchor[] = []): { slots: Anchor[]; single: boolean } {
    if (!t.around) return this.resolvePlace(t, into);
    // `working over next ch-7 sp` (notation.md 3.17): the space anchors enclose the chain. The
    // anchors are copied, never changed in place: `same sp` after it is an ordinary stitch in the space.
    const mark = into.length;
    const r = this.resolvePlace(t, into);
    const mark1 = r.slots === into ? mark : 0;
    for (let k = mark1; k < r.slots.length; k++) {
      const a = r.slots[k];
      if ('space' in a) r.slots[k] = { ...a, around: true };
    }
    return r;
  }

  resolvePlace(t: Target, into: Anchor[] = []): { slots: Anchor[]; single: boolean } {
    if (t.other) return this.resolveOtherSide(t, into);
    if (t.round) return this.resolveRound(t, t.round, into);
    if (t.chain !== undefined) return this.resolveChainOf(t, t.chain, into);
    if (t.of) return this.resolveExt(t, into);
    const c = this.cur;
    const p: Place = t.place;
    const one = (a: Anchor) => {
      into.push(a);
      return { slots: into, single: true };
    };
    switch (p.kind) {
      case 'ring': {
        if (this.lastRing === undefined) {
          throw new TargetError('E_NO_RING', '"in ring" but no ring has been made — start with "mr" or "ch N, join to form ring".', t.span);
        }
        const a = { space: this.lastRing };
        c.lastUsed = a;
        return one(a);
      }
      case 'same': {
        if (p.asFirstSlst) return one(this.firstSlstBase(t.span));
        // "ss in next 2 ch of the loop, 5 tr in same sp": the space those chains belong to (3.13)
        if (c.lastUsed && p.unit.kind === 'space' && 'node' in c.lastUsed && !c.lastUsed.part && this.nodes[c.lastUsed.node].type === 'ch') {
          const sp = this.spaceOfChain(c.lastUsed.node);
          if (sp !== undefined && (p.unit.chains === undefined || this.spaces[sp].chains.length === p.unit.chains)) {
            c.lastUsed = { space: sp };
            return one(c.lastUsed);
          }
        }
        if (c.lastUsed) { this.checkSame(p.unit, c.lastUsed, t.span); return one(c.lastUsed); }
        if (c.probeJ !== undefined && p.unit.kind !== 'space') this.hookEvent('same', p.asJoin ? { asJoin: true } : {});
        if (this.ast.version === 2) { if (p.unit.kind !== 'space') this.atHook(); } else if (p.asJoin) this.startAtJoin();
        return one(this.take(p.unit.kind === 'space' ? p.unit : { kind: 'st' }, t.span));
      }
      case 'first':
        return one(this.first(p.unit, t.span));
      case 'topOf':
        if (c.kind === 'row') return one(this.take({ kind: 'st' }, t.span));
        return one(this.first({ kind: 'st' }, t.span));
      case 'fromHook':
        return one(this.fromHook(p.ordinal, t.span, p.skipped));
      case 'between':
        return one(this.between(p, t.span));
      case 'picotOf':
        return one(this.picotOf(p, t));
      case 'last':
        if (p.unit.kind === 'picot' || p.unit.kind === 'space' || p.unit.kind === 'st' || p.unit.kind === 'stname' || p.unit.kind === 'ring') return one(this.lastHere(p.unit, p.back ?? 1, t.span));
      // falls through
      case 'nth':
        throw new TargetError('E_SYNTAX', `"${p.kind === 'last' ? 'last' : ordinalWord(p.n)} ${this.noun(p.unit)}" names a place on another piece's side — end it with "of it" (after "along side N of <piece>").`, t.span);

      case 'next': {
        const n = p.n ?? 1;
        const slots = into;
        for (let k = 0; k < n; k++) {
          const before = c.cursor;
          slots.push(this.take(p.unit, t.span));
          if (p.unit.kind === 'stname' && !c.hasCorners) this.notePass(p.unit, before, t.span);
        }
        return { slots, single: n === 1 };
      }
      case 'each': {
        const slots = into;
        const ev0 = this.probe && c.probeJ !== undefined ? this.probe.length : undefined;
        const from0 = slots.length;
        const sided = p.extent === 'corner' || (p.extent === 'across' && c.hasCorners);
        if (p.n !== undefined) {
          for (let k = 0; k < p.n; k++) slots.push(this.take(p.unit, t.span));
        } else if (p.extent === 'stop') {
          const limit = this.stopLimit(p.stop!, t.span);
          while (this.hasRemaining(p.unit, limit)) slots.push(this.take(p.unit, t.span));
        } else if (sided) {
          // "across" / "across to corner" in a border round: to the end of this side (may be none);
          // before a decrease over an inner corner, the last target of the side is left for it
          let limit = this.sideLimit(t.span, 'across to corner');
          if (c.targets[limit]?.inner && isInnerDecrease(this.peekNext) && limit - 1 >= c.cursor) limit--;
          while (this.hasRemaining(p.unit, limit)) slots.push(this.take(p.unit, t.span));
        } else {
          // nothing counted as remaining: take() either throws the right error or (for chains)
          // enters the next chain space
          if (!this.hasRemaining(p.unit)) slots.push(this.take(p.unit, t.span));
          while (this.hasRemaining(p.unit)) slots.push(this.take(p.unit, t.span));
        }
        // hookProbe: how many targets the place took when it took the join stitch first
        if (ev0 !== undefined && this.probe!.length > ev0) this.probe![this.probe!.length - 1].slots = slots.length - from0;
        return { slots, single: false };
      }
    }
  }

  // ----- earlier rounds, chains of a space (notation.md 3.13) -----------------------------------

  /**
   * `last picot` / `2nd last ch-5 sp` (no `of it`): the picot or chain space made `back`-th most
   * recently in this round ("join to the picot of the previous petal"). A chain run still open is
   * not a space yet.
   */
  /**
   * `same sp` / `same st` / `same dc` / `same ch-3 sp` names the kind of place last worked (3.3): a
   * place of another kind is an error, never a silent re-anchoring into it.
   */
  checkSame(u: Unit, a: Anchor, span: Span): void {
    const what = (x: Anchor) => {
      if ('space' in x) { const S = this.spaces[x.space]; return S.kind === 'ring' ? 'a ring' : `a ch-${S.chains.length} sp`; }
      const n = this.nodes[x.node];
      return x.part || x.between !== undefined ? 'a stitch' : n.type === 'ch' ? (n.countsAs ? `a stitch (a chain counting as ${this.name(n.countsAs)})` : 'a chain') : `a stitch (${this.name(n.tag === 'cluster' ? 'cl' : n.type)})`;
    };
    const fail = () => { throw new TargetError('E_NO_TARGET', `"same ${this.noun(u)}" — the place last worked is ${what(a)}, not a ${this.noun(u)}; name the place ("next …", "same st", "same sp") as it is.`, span); };
    if (u.kind === 'space') {
      if ('node' in a) { const n = this.nodes[a.node]; if (n.type !== 'ch' && n.type !== 'picot') fail(); return; }
      const S = this.spaces[a.space];
      if (S.kind !== 'ring' && u.chains !== undefined && S.chains.length !== u.chains) fail();
      return;
    }
    if (u.kind === 'st' || u.kind === 'stname') {
      if ('space' in a) { if (this.spaces[a.space].kind !== 'ring') fail(); return; }
      if (u.kind === 'stname' && !a.part && a.between === undefined) {
        const n = this.nodes[a.node];
        const t = n.type === 'ch' ? n.countsAs : n.tag === 'cluster' ? 'cl' : n.type;
        if (t !== undefined && t !== u.type && !(u.type === 'cl' && n.tag === 'cluster')) fail();
      }
    }
  }

  lastHere(u: Unit, back: number, span: Span): Anchor {
    const c = this.cur;
    const found: Anchor[] = [];
    if (u.kind === 'picot') {
      for (let id = this.nodes.length - 1; id >= c.start && found.length < back; id--) {
        const n = this.nodes[id];
        if (n.type === 'picot' && (u.chains === undefined || (n.chains ?? 3) === u.chains)) found.push({ node: id });
      }
    } else if (u.kind === 'st' || u.kind === 'stname') {
      // `sc in last dc`, `sl st in top of last dc`, `2nd last st`: a stitch made earlier in this round
      for (let id = this.nodes.length - 1; id >= c.start && found.length < back; id--) {
        const n = this.nodes[id];
        const ok = u.kind === 'stname' && u.type === 'slst' ? n.type === 'slst'
          : nodeCounts(n) && (u.kind === 'st' || entryMatches({ kind: 'stitch', node: id }, u, this.nodes, this.spaces));
        if (ok) found.push({ node: id });
      }
    } else if (u.kind === 'ring') {
      // `last ring` / `2nd last ring` / `ring just made`: a ring closed in this round (N1)
      for (let k = this.spaces.length - 1; k >= 0 && found.length < back; k--) {
        const sp = this.spaces[k];
        if (sp.round !== c.index) break;
        if (sp.kind === 'ring') found.push({ space: k });
      }
    } else {
      for (let k = this.spaces.length - 1; k >= 0 && found.length < back; k--) {
        const sp = this.spaces[k];
        if (sp.round !== c.index) break;
        if (sp.kind === 'chsp' && entryMatches({ kind: 'space', space: k }, u, this.nodes, this.spaces)) found.push({ space: k });
      }
    }
    if (found.length < back) {
      const noun = this.noun(u);
      const plural = noun === 'stitch' ? 'stitches' : `${noun}s`;
      if (u.kind === 'ring') {
        throw new TargetError('E_NO_RING', `"${back > 1 ? `${ordinal(back)} ` : ''}last ring" — this round has closed ${found.length === 0 ? 'no ring' : `only ${found.length} ring${found.length === 1 ? '' : 's'}`} so far (make one with "ch 8, join to form ring" or "ch 12, sl st in 8th ch from hook to form ring").`, span);
      }
      throw new TargetError(u.kind === 'space' ? 'E_NO_SPACE' : 'E_NO_TARGET',
        `"${back > 1 ? `${ordinal(back)} ` : ''}last ${noun}" — this round has made ${found.length === 0 ? 'no' : `only ${found.length}`} ${found.length === 1 ? noun : plural} so far.`, span);
    }
    const a = found[back - 1];
    c.lastUsed = a;
    return a;
  }

  /**
   * `between next 2 sts` / `between 3rd and 4th dc` (notation.md 3.13): the gap between the n-th and
   * (n+1)-th next stitches of the unit. The first n − 1 are passed (as `sk` would), the n-th is used
   * up, the (n+1)-th stays next. The two must be next to each other in the round worked into (no
   * stitch or chain space between them); after the last stitch of a round worked in the round the
   * next one is its first stitch (the gap at the join). Anchor: `{node: a, between: b}`, a the one of
   * the two that comes first in their round's working order.
   */
  between(p: Extract<Place, { kind: 'between' }>, span: Span): Anchor {
    const c = this.cur;
    if (c.perimeter || c.hasBase || c.hasCorners) {
      throw new TargetError('E_SYNTAX', '"between …" is not available in a border round (the round worked around rows and the rounds after it) — work into a stitch or a space instead.', span);
    }
    let first: Anchor;
    if (p.form === 'same') {
      // `between same st and next st`: after the stitch just used, else the hook's stitch (3.3)
      if (c.lastUsed) {
        if (!('node' in c.lastUsed) || c.lastUsed.between !== undefined || c.lastUsed.part) throw new TargetError('E_NO_TARGET', '"between same st and next st" needs a stitch just worked into, not a space or a gap.', span);
        first = c.lastUsed;
      } else {
        this.atHook();
        first = this.take(p.unit, span, false);
      }
    } else {
      for (let k = 1; k < p.n; k++) this.take(p.unit, span, false);
      first = this.take(p.unit, span, false);
    }
    const x = (first as { node: number }).node;
    const what = this.noun(p.unit);
    const isStop = (e: Entry) => e.kind === 'stitch' || e.kind === 'space';
    let k = c.cursor;
    while (k < c.targets.length && !isStop(c.targets[k])) k++;
    let e = c.targets[k];
    // the two stitches must be neighbours in the list being worked: not a stitch of another round
    // (`same st` after an earlier-round place) nor one with a stitch passed over in between (a skip)
    const xi = c.targets.findIndex((t) => t.kind === 'stitch' && t.node === x);
    if (xi < 0) {
      throw new TargetError('E_NO_TARGET', `"between …" — the stitch just worked is not one of ${c.prevLabel ?? 'the round below'}'s; name the gap there ("between next 2 sts").`, span);
    }
    for (let j = xi + 1; j < (e ? k : c.targets.length); j++) {
      if (isStop(c.targets[j])) {
        throw new TargetError('E_NO_TARGET', `"between same st and next st" — the next ${what} is not next to the one just worked (a ${c.targets[j].kind === 'space' ? 'space' : 'stitch'} lies between them, passed over); name the gap ("between next 2 sts").`, span);
      }
    }
    const R = this.rounds[this.nodes[x].round];
    if (!e) {
      // after the last stitch: round the join to the first stitch (a round worked in the round)
      if (R.kind !== 'round' && R.kind !== 'foundation') {
        throw new TargetError('E_NO_TARGET', `"between …" needs the ${what} after this one, but it is the last of ${c.prevLabel} (a row has no stitch after its last one).`, span);
      }
      let j = 0;
      while (j < c.targets.length && !isStop(c.targets[j])) j++;
      e = c.targets[j];
    }
    if (!e || e.kind !== 'stitch' || e.node === x) {
      throw new TargetError('E_NO_TARGET', e && e.kind === 'space'
        ? `"between …" — the next ${what} is not next to this one: there is a chain space between them; work into the space ("… in next sp").`
        : `"between …" needs two ${what === 'stitch' ? 'stitches' : what} next to each other but ${c.prevLabel} has no ${what} after this one.`, span);
    }
    if (!entryMatches(e, p.unit, this.nodes, this.spaces)) {
      throw new TargetError('E_NO_TARGET', `"between …" needs two ${what} next to each other, but the stitch after this ${what} is a ${this.name(this.nodes[e.node].countsAs ?? this.nodes[e.node].type)}.`, span);
    }
    const y = e.node;
    // the one that comes first in their round's working order: ids increase along the round, except
    // round the join (the last stitch, then the first)
    const lo = Math.min(x, y), hi = Math.max(x, y);
    let inside = false;
    for (let id = lo + 1; id < hi && !inside; id++) if (nodeCounts(this.nodes[id])) inside = true;
    const a: Anchor = inside ? { node: hi, between: lo } : { node: lo, between: hi };
    c.lastUsed = a;
    return a;
  }

  /** The cursor along the other side of round idx's plain chains (made on first use). */
  otherSideCursor(idx: number): OtherSide {
    const c = this.cur;
    if (idx === c.index) {
      // this round's own chain, the one most recently worked back from the hook (3.13)
      if (!c.ownSide) {
        const list = (c.hookRun ?? []).filter((id) => this.nodes[id].type === 'ch');
        c.ownSide = { index: idx, label: 'the chain just worked back from the hook', list, runOf: list.map(() => 0), pos: 0, own: true };
      }
      return c.ownSide;
    }
    c.otherSide ??= new Map();
    let k = c.otherSide.get(idx);
    if (!k) {
      const R = this.rounds[idx];
      const inSpace = new Set<number>();
      for (const sp of this.spaces) if (sp.round === idx) for (const id of sp.chains) inSpace.add(id);
      const runs: number[][] = [];
      let run: number[] | undefined;
      for (let id = R.first; id >= 0 && id <= R.last; id++) {
        const n = this.nodes[id];
        const plain = n.type === 'ch' && !n.role && n.countsAs === undefined && !inSpace.has(id) && n.tag !== 'knot' && n.tag !== 'clones';
        if (plain) {
          if (!run) runs.push((run = []));
          run.push(id);
        } else if (n.type !== 'picot') run = undefined; // a picot at the tip does not split a chain
      }
      // a round that made no plain chain, but whose starting chain was joined into a ring: the ring's own chains have a free
      // other side too, once stitches stand on them one by one (a band worked from its middle outwards, 3.13)
      if (!runs.length) for (const sp of this.spaces) if (sp.round === idx && sp.kind === 'ring' && !sp.mid && !sp.padding && sp.chains.length && this.nodes.some((n) => n.type !== 'slst' && n.into.some((a) => 'node' in a && sp.chains.includes(a.node)))) runs.push(sp.chains.slice());
      // walked in this round's direction: reversed after an odd number of turns since that round
      let flips = c.turned ? 1 : 0;
      for (let r = idx + 1; r < c.index; r++) if (this.rounds[r].turned) flips++;
      if (flips % 2 === 1) { runs.reverse(); for (const x of runs) x.reverse(); }
      const list: number[] = [], runOf: number[] = [];
      runs.forEach((x, j) => { for (const id of x) { list.push(id); runOf.push(j); } });
      k = { index: idx, label: (this.ctx?.prefix ?? '') + R.label, list, runOf, pos: 0 };
      c.otherSide.set(idx, k);
    }
    return k;
  }

  /** The next chain along the other side of round idx's chains. */
  takeOtherSide(k: OtherSide, span: Span): Anchor {
    if (k.pos >= k.list.length) {
      if (k.own) throw new TargetError('E_NO_CHAIN', `needs the other side of the chain just worked back from the hook, but all ${k.list.length} of its chains are used (its other side is worked from its base to its tip).`, span);
      throw new TargetError('E_NO_CHAIN', k.list.length
        ? `needs the other side of a chain of ${k.label} but none is left (it made ${k.list.length} plain chain${k.list.length === 1 ? '' : 's'}).`
        : `"other side of … ch" but ${k.label} made no plain chain (only chains worked from the hook, or a foundation chain, have a free other side; a chain loop is worked round, not along).`, span);
    }
    const id = k.list[k.pos++];
    return { node: id, part: 'base' };
  }

  /**
   * The round an `other side of …` place names: `of Rnd N`; else this round, once it has worked back
   * from the hook along a chain of its own (a leaf worked up both sides in one round, 3.13); else the
   * round just finished.
   */
  otherSideRound(ref: RoundRef | undefined, span: Span): number {
    const c = this.cur;
    if (ref?.kind === 'of') return this.roundOf(ref, span);
    if (c.hookRun) return c.index;
    if (c.index - 1 < this.pieceStart) {
      throw new TargetError('E_NO_CHAIN', '"other side of … ch" needs a chain made in an earlier round — use "working along the other side of the chain" for a chain of this round.', span);
    }
    return c.index - 1;
  }

  /** `sc in other side of next 10 ch of Rnd 4` / `… each ch across` (notation.md 3.13). */
  resolveOtherSide(t: Target, into: Anchor[]): { slots: Anchor[]; single: boolean } {
    const c = this.cur;
    const idx = this.otherSideRound(t.round, t.span);
    const k = this.otherSideCursor(idx);
    const p = t.place;
    const from = into.length;
    let single = false;
    if (p.kind === 'next') {
      const n = p.n ?? 1;
      for (let j = 0; j < n; j++) into.push(this.takeOtherSide(k, t.span));
      single = n === 1;
    } else if (p.kind === 'each' && p.n !== undefined) {
      for (let j = 0; j < p.n; j++) into.push(this.takeOtherSide(k, t.span));
    } else {
      // each ch (across): the rest of the chain the cursor is on (or the next one)
      const a = this.takeOtherSide(k, t.span);
      into.push(a);
      const run = k.runOf[k.pos - 1];
      while (k.pos < k.list.length && k.runOf[k.pos] === run) into.push(this.takeOtherSide(k, t.span));
    }
    if (idx < c.index - 1) c.usedEarlier = true;
    if (into.length > from) c.lastUsed = into[into.length - 1];
    return { slots: into, single };
  }

  /** `… of Rnd 2` / `… 2 rnds below`. */
  resolveRound(t: Target, ref: RoundRef, into: Anchor[]): { slots: Anchor[]; single: boolean } {
    const c = this.cur;
    const plain: Target = { ...t };
    delete plain.round;
    if (ref.kind === 'below') {
      // a spike: the next target of the round just finished, then down what it was worked into
      const from = into.length;
      const r = this.resolve(plain, into);
      for (let k = from; k < into.length; k++) into[k] = this.descend(into[k], ref, t.span);
      if (into.length > from) c.lastUsed = into[into.length - 1];
      return r;
    }
    const idx = this.roundOf(ref, t.span);
    // the round just finished: the ordinary cursor ("sc in next st of Rnd 2" in Rnd 3 = "sc in next st")
    // (`first st of Rnd 2` still means that round's first stitch, not this round's)
    const cross = ref.kind === 'of' && !!ref.piece;
    if (idx === c.index - 1 && !c.inEarlier && t.place.kind !== 'first' && !cross) return this.resolve(plain, into);
    const k = t.place.kind === 'next' && t.place.corresponding ? this.correspondingCursor(idx, ref, t.place.unit, t.span) : this.earlierCursor(idx, cross);
    if (c.corresponding?.get(idx) === k) k.begun = true;
    const from = into.length;
    const r = this.withCursor(k, () => this.resolve(plain, into));
    if (cross && this.ctx) { const set = this.ctx.crossAnchors ??= new Set(); for (let j = from; j < into.length; j++) set.add(anchorId(into[j])); }
    c.usedEarlier = true;
    if (into.length > from) c.lastUsed = into[into.length - 1];
    return r;
  }

  /** The round a `of Rnd N` names (an earlier round of this piece). */
  roundOf(ref: RoundRef, span: Span): number {
    const c = this.cur;
    const want = `${ref.row ? 'Row' : 'Rnd'} ${ref.n}`;
    const other = `${ref.row ? 'Rnd' : 'Row'} ${ref.n}`;
    if (ref.kind === 'of' && ref.piece) {
      if (!this.ctx?.roundOfPiece) {
        throw new TargetError('E_UNKNOWN_PIECE', `"of ${want} of ${ref.piece.name}" names a round of another piece — that needs a project ("piece ${ref.piece.name}:" with "make" lines, spec/project.md).`, ref.piece.span);
      }
      const idx = this.ctx.roundOfPiece(ref.piece.name, want, other, ref.piece.span);
      const w = this.ctx.worksInto ??= [];
      if (!w.some((x) => x.round === idx)) w.push({ piece: ref.piece.name, round: idx });
      return idx;
    }
    let idx = -1;
    for (let r = c.index - 1; r >= this.pieceStart && idx < 0; r--) if (this.rounds[r].label === want) idx = r;
    // ("of Rnd 2" written in Rnd 2 itself names this round, not an earlier Row 2)
    const selfWant = this.rounds[c.index]?.label === want;
    if (!selfWant) for (let r = c.index - 1; r >= this.pieceStart && idx < 0; r--) if (this.rounds[r].label === other) idx = r;
    if (idx < 0) {
      const R = this.rounds[c.index];
      const self = R && (R.label === want || R.label === other);
      throw new TargetError('E_NO_TARGET', self
        ? `"of ${want}" — that is this ${c.kind === 'row' ? 'row' : 'round'}; name an earlier one (or leave "of ${want}" out to work into ${c.prevLabel ?? 'the round before'}).`
        : `"of ${want}" but ${want} has not been worked before ${c.label} — name an earlier ${ref.row ? 'row' : 'round'}.`, span);
    }
    return idx;
  }

  /** The cursor of this round into earlier round `idx` (made on first use). */
  earlierCursor(idx: number, otherPiece = false): EarlierCursor {
    const c = this.cur;
    c.earlier ??= new Map();
    let k = c.earlier.get(idx);
    if (!k) {
      const R = this.rounds[idx];
      const list = buildTargetsWithSlsts(this.nodes, this.spaces, idx, R.first, R.last, !!c.picots, !!c.slsts, !!c.rings, !!c.knots, R.kind);
      // walked in this round's direction: reversed after an odd number of turns since that round
      // (a round of another piece: in the order it was worked, 3.13)
      let flips = c.turned && !otherPiece ? 1 : 0;
      if (!otherPiece) for (let r = idx + 1; r < c.index; r++) if (this.rounds[r].turned) flips++;
      const turned = flips % 2 === 1;
      if (turned) list.reverse();
      k = { index: idx, label: (this.ctx?.prefix ?? '') + R.label, targets: list, cursor: 0, used: [], workedSpaceLens: new Set(), turned };
      c.earlier.set(idx, k);
    }
    return k;
  }

  /**
   * The cursor of `corresponding ch-7 sp of Rnd 11 of First half` (3.13): that round met backwards, as
   * when the two pieces are held back to back. The first use takes the first such place of the round in
   * its working order; the list then runs back from there, round the join, to the place after it.
   */
  correspondingCursor(idx: number, ref: RoundRef, u: Unit, span: Span): EarlierCursor {
    const c = this.cur;
    c.corresponding ??= new Map();
    let k = c.corresponding.get(idx);
    if (!k) {
      const R = this.rounds[idx], of = ref.kind === 'of' && ref.piece ? ` of ${ref.piece.name}` : '';
      if (R.kind === 'row') throw new TargetError('E_SYNTAX', `"corresponding … of ${R.label}${of}" — only a round goes all the way round, so that the two pieces meet place by place; for a row write "next … of ${R.label}${of}".`, span);
      const list = buildTargetsWithSlsts(this.nodes, this.spaces, idx, R.first, R.last, !!c.picots, false, false, false, R.kind) as Entry[];
      const i = Math.max(0, list.findIndex((e) => entryMatches(e, u, this.nodes, this.spaces)));
      k = { index: idx, label: `${R.label}${of}`, targets: [...list.slice(0, i + 1).reverse(), ...list.slice(i + 1).reverse()], cursor: 0, used: [], workedSpaceLens: new Set(), turned: true };
      c.corresponding.set(idx, k);
    }
    return k;
  }

  /** Run fn with the round's cursor fields set to an earlier round's cursor. */
  withCursor<T>(k: EarlierCursor, fn: () => T): T {
    const c = this.cur;
    const saved = {
      targets: c.targets, cursor: c.cursor, used: c.used, workedSpaceLens: c.workedSpaceLens, lastUsed: c.lastUsed,
      chainCursor: c.chainCursor, chainStack: c.chainStack, prevLabel: c.prevLabel, hasCorners: c.hasCorners,
      hasBase: c.hasBase, perimeter: c.perimeter, passedOver: c.passedOver, turned: c.turned,
      // (the hook's join stitch and the kinds of entry worked belong to this round's own list)
      hookJoin: c.hookJoin, joinLast: c.joinLast, hookN7: c.hookN7, tchUndo: c.tchUndo,
      workedPicot: c.workedPicot, workedSlst: c.workedSlst, workedRing: c.workedRing, workedKnot: c.workedKnot,
    };
    c.hookJoin = false; c.joinLast = false; c.hookN7 = false; c.tchUndo = undefined;
    c.targets = k.targets; c.cursor = k.cursor; c.used = k.used; c.workedSpaceLens = k.workedSpaceLens; c.lastUsed = k.lastUsed;
    c.chainCursor = k.chainCursor; c.chainStack = undefined; c.prevLabel = k.label; c.hasCorners = false;
    c.hasBase = false; c.perimeter = false; c.passedOver = []; c.turned = k.turned;
    c.inEarlier = (c.inEarlier ?? 0) + 1;
    const outerIndex = c.earlierIndex;
    c.earlierIndex = k.index;
    try {
      return fn();
    } finally {
      k.cursor = c.cursor; k.lastUsed = c.lastUsed; k.chainCursor = c.chainCursor;
      Object.assign(c, saved);
      c.earlierIndex = outerIndex;
      c.inEarlier! -= 1;
      if (!c.inEarlier) delete c.inEarlier;
    }
  }

  /** A spike (`… N rnds below`): from the target found, down N − 1 rounds along what it was worked into. */
  descend(a: Anchor, ref: RoundRef, span: Span): Anchor {
    const word = ref.row ? 'row' : 'round';
    for (let k = 1; k < ref.n; k++) {
      const how = `"${ref.n} ${word}s below"`;
      if ('space' in a) {
        throw new TargetError('E_NO_TARGET', `${how} — going down from ${this.cur.prevLabel ?? 'the round before'}, the stitch below is a ${this.spaces[a.space].kind === 'ring' ? 'ring' : 'chain space'}, which has no stitch under it; use fewer ${word}s.`, span);
      }
      const n = this.nodes[a.node];
      if (a.part || !n.into.length) {
        throw new TargetError('E_NO_TARGET', `${how} — going down from ${this.cur.prevLabel ?? 'the round before'}, the ${n.type === 'ch' ? 'chain' : n.type === 'picot' ? 'picot' : 'stitch'} reached is not worked into anything below; use fewer ${word}s.`, span);
      }
      a = n.into[0];
    }
    return a;
  }

  /** The chain space (or chain ring) chain `id` belongs to. */
  spaceOfChain(id: number): number | undefined {
    for (let k = this.spaces.length - 1; k >= 0; k--) if (this.spaces[k].chains.includes(id)) return k;
    return undefined;
  }

  /** `3rd ch of next ch-5 sp`, `middle ch of next sp`, `each ch of ring`. */
  resolveChainOf(t: Target, which: number | 'middle' | 'each', into: Anchor[]): { slots: Anchor[]; single: boolean } {
    const c = this.cur;
    const p = { which, of: t.place };
    let sp: number | undefined;
    if (p.of.kind === 'same' && c.lastUsed && 'node' in c.lastUsed) {
      // "same sp" after working into one of its chains
      sp = this.spaceOfChain(c.lastUsed.node);
    }
    if (sp === undefined) {
      const inner: Target = { ...t };
      delete inner.chain;
      const a = this.resolve(inner).slots[0];
      if (!a || !('space' in a)) throw new TargetError('E_NO_SPACE', `"ch of ${p.of.kind} …" needs a chain space or ring to count the chains of.`, t.span);
      sp = a.space;
    }
    const S = this.spaces[sp];
    const what = S.kind === 'ring' ? 'ring' : `ch-${S.chains.length} sp`;
    if (!S.chains.length) {
      throw new TargetError('E_NO_CHAIN', 'a magic ring has no chains to work into — write "… in ring", or make the ring with "ch N, join to form ring".', t.span);
    }
    // counted in this round's direction (a space of an earlier round is walked back when turned)
    const chains = S.chains.slice();
    if (c.turned && S.round !== c.index) chains.reverse();
    if (p.which === 'each') {
      for (const id of chains) into.push({ node: id });
      c.chainCursor = { chains: [], pos: 0 };
      c.lastUsed = into[into.length - 1];
      return { slots: into, single: false };
    }
    const k = p.which === 'middle' ? Math.floor(chains.length / 2) : p.which - 1;
    if (k >= chains.length) {
      throw new TargetError('E_NO_CHAIN', `"${ordinalWord(k + 1)} ch of" a ${what} — it has only ${chains.length} chain${chains.length === 1 ? '' : 's'}.`, t.span);
    }
    const a: Anchor = { node: chains[k] };
    into.push(a);
    // "dc in next ch" goes on along the same space
    c.chainCursor = { chains: chains.slice(k + 1), pos: 0, ...(S.round < c.index ? { space: true } : {}) };
    c.lastUsed = a;
    return { slots: into, single: true };
  }

  /** `first st` / `first dc`: the first such node of the *current* round (3.3). */
  first(u: Unit, span: Span): Anchor {
    const c = this.cur;
    if (c.inEarlier && c.earlierIndex !== undefined) {
      // `first st of Rnd 2`: the first one of that round, in its working order
      const R = this.rounds[c.earlierIndex];
      if (u.kind === 'ch') {
        for (let id = R.first; id >= 0 && id <= R.last; id++) if (this.nodes[id].type === 'ch' && !this.nodes[id].role) return { node: id };
      } else if (u.kind === 'ring') {
        const s = this.spaces.find((x) => x.round === c.earlierIndex && x.kind === 'ring');
        if (s) return { space: s.id };
      } else {
        const list = c.turned ? c.targets.slice().reverse() : c.targets;
        const e = list.find((x) => entryMatches(x, u.kind === 'any' ? { kind: 'st' } : u, this.nodes, this.spaces));
        if (e) return entryAnchor(e);
      }
      throw new TargetError('E_NO_TARGET', `"first ${this.noun(u)} of ${c.prevLabel}" — ${c.prevLabel} has no ${this.noun(u)}.`, span);
    }
    if (u.kind === 'ch') {
      const run = c.openRun ?? this.lastChainRun;
      if (!run || run.nodes.length === 0) throw new TargetError('E_NO_CHAIN', '"first ch" but no chain has been made.', span);
      return { node: run.nodes[0] };
    }
    if (u.kind === 'picot') {
      for (let id = c.start; id < this.nodes.length; id++) if (entryMatches({ kind: 'picot', node: id }, u, this.nodes, this.spaces) && this.nodes[id].type === 'picot') return { node: id };
      throw new TargetError('E_NO_TARGET', `"first ${this.noun(u)}" — this round has made no ${this.noun(u)} yet.`, span);
    }
    if (u.kind === 'ring') {
      const s = this.spaces.find((x) => x.round === c.index && x.kind === 'ring');
      if (!s) throw new TargetError('E_NO_RING', '"first ring" but this round has closed no ring yet.', span);
      return { space: s.id };
    }
    if (u.kind === 'space') {
      const s = this.spaces.find((x) => x.round === c.index && x.kind === 'chsp');
      if (!s) throw new TargetError('E_NO_SPACE', `"first ${this.noun(u)}" but this round has made no chain space yet.`, span);
      return { space: s.id };
    }
    for (let id = c.start; id < this.nodes.length; id++) {
      const n = this.nodes[id];
      if (!nodeCounts(n)) continue;
      if (u.kind === 'stname') {
        if (!entryMatches({ kind: 'stitch', node: id }, u, this.nodes, this.spaces)) continue;
      }
      return { node: id };
    }
    throw new TargetError('E_NO_TARGET',
      `"first ${this.noun(u)}" — this round has no ${this.noun(u)} yet to join or work into.`, span);
  }

  fromHook(ord: number, span: Span, skipped?: SkippedNote): Anchor {
    const c = this.cur;
    let run = c.openRun;
    if (!run) {
      const r = this.lastChainRun;
      if (r && r.round >= c.index - 1) run = r;
    }
    if (!run) {
      throw new TargetError('E_NO_CHAIN', `"${ordinal(ord)} ch from hook" but no chain has just been made.`, span);
    }
    const len = run.nodes.length;
    if (len < ord) {
      throw new TargetError('E_NO_CHAIN',
        `"${ordinal(ord)} ch from hook" but the chain just made has only ${len} ch.`, span);
    }
    const id = run.nodes[len - ord];
    // a new chain worked from the hook: "the other side of the chain" is this chain's, not an
    // earlier one's of the same round
    if (c.chainsWorked.length && !run.nodes.includes(c.chainsWorked[0])) c.chainsWorked = [];
    c.chainsWorked.push(id);
    // a chain spine closed by a picot at its tip (`ch 9, ch-3 picot, sl st in 2nd ch from hook`) was
    // taken for a chain space; addressed from the hook it is a plain chain like any other (3.13)
    if (run.closed && run.fate === 'chsp' && run.round === c.index) {
      const last = this.spaces[this.spaces.length - 1];
      if (last && last.round === c.index && last.chains[0] === run.nodes[0]) {
        this.spaces.pop();
        run.fate = 'plain';
      }
    }
    run.addressed = true;
    run.hookSkip = ord - 1;
    // a chain of this round worked back from the hook: its other side is what `other side of …`
    // (without `of Rnd N`) works next (3.13), from its base
    if (run.round === c.index && c.hookRun?.[0] !== run.nodes[0]) {
      c.hookRun = run.nodes.slice();
      delete c.ownSide;
    }
    // A note on the chains skipped at the hook end (3.4, 3.14):
    //  `(skipped ch count as dc[, sp])` — a counting turning chain standing on the chain worked
    //    into, and with `sp` also a chain space;
    //  `(skipped ch count as dc, ch 2)` — from the hook: a 2-chain space, the turning chain (as tall
    //    as the stitch), and the chains left over as plain foundation chains it stands on;
    //  `(skipped ch form a sp)` — a chain space counting as nothing.
    if (skipped) {
      const what = skipped.type ? 'count as' : 'form a sp';
      if (run.round !== c.index) {
        throw new TargetError('E_SYNTAX', `"(skipped ch ${what} …)" — the chain was made in ${this.rounds[run.round]?.label ?? 'an earlier round'}; the note works on a chain made in this ${c.kind === 'row' ? 'row' : 'round'} (start it with "ch ${len}, ${ordinal(ord)} ch from hook …").`, span);
      }
      const sk = run.nodes.slice(len - ord + 1);
      if (run.skipNote || sk.some((k) => this.nodes[k].countsAs !== undefined || this.spaceOfChain(k) !== undefined)) {
        throw new TargetError('E_SYNTAX', `"(skipped ch ${what} …)" — those chains are already a turning chain or a space.`, span);
      }
      run.skipNote = true;
      if (!skipped.type) {
        this.spaces.push({ id: this.spaces.length, kind: 'chsp', round: c.index, chains: sk.slice() });
      } else {
        const extra = skipped.extraCh ?? 0;
        const tall = extra ? tchHeight(skipped.type) : sk.length;
        const base = sk.slice(0, sk.length - extra - tall);
        const tch = sk.slice(base.length, base.length + tall);
        const sp = sk.slice(base.length + tall);
        for (const k of tch) this.nodes[k].role = 'tch';
        const top = this.nodes[tch[tch.length - 1]];
        top.countsAs = skipped.type;
        top.into = [{ node: base.length ? base[base.length - 1] : id }];
        if (sp.length) this.spaces.push({ id: this.spaces.length, kind: 'chsp', round: c.index, chains: sp });
        else if (skipped.space) this.spaces.push({ id: this.spaces.length, kind: 'chsp', round: c.index, chains: sk.slice() });
      }
    }
    if (run.closed && !run.skipNote) {
      // previous round's foundation chain: the skipped chains at the hook end are a turning chain
      for (const k of run.nodes.slice(len - ord + 1)) if (!this.nodes[k].role && run.fate === 'plain') this.nodes[k].role = 'tch';
    }
    // a branch from a chain spine not yet walked to its end: remember the spine (3.13)
    const cc = c.chainCursor;
    if (cc && !cc.part && cc.pos < cc.chains.length && run.round === c.index && !cc.chains.some((id) => run!.nodes.includes(id))) {
      (c.chainStack ??= []).push(cc);
    }
    c.chainCursor = { chains: run.nodes.slice(0, len - ord).reverse(), pos: 0, ...(run.round < c.index ? { foundation: true } : {}) };
    const a = { node: id };
    c.lastUsed = a;
    return a;
  }

  // ----- stitches ------------------------------------------------------------------------------

  compileStitch(it: StitchItem, slot: Slot | undefined): void {
    const times = it.times ?? 1;
    const spec = it.spec;
    // a stitch's own place or loop wins; a stitch worked into its group's place takes the group's loop
    let loop: LoopMod | undefined = it.target?.loop ?? it.loop ?? (!it.target && !it.legs ? slot?.loop : undefined);
    if ((spec.kind === 'basic' || spec.kind === 'tog') && spec.post) {
      // a post stitch goes around the post of the stitch, not through a loop of its top
      const named = it.target?.loop ?? it.loop ?? (it.legs?.find((l) => l.kind === 'leg' && l.target.loop) as { target: Target } | undefined)?.target.loop;
      if (named) throw new TargetError('E_SYNTAX', `"${it.name}" is worked around the post of a stitch, so it takes no loop — leave out "${named}" (or write a plain ${this.name(spec.kind === 'basic' ? spec.type : spec.base)} in ${named}).`, it.target?.span ?? it.span);
      loop = spec.post;
    } else if (it.target?.post) {
      throw new TargetError('E_SYNTAX', `"${it.name} around post of …" — a stitch worked around the post is a front or back post stitch: write "fp${it.name}" or "bp${it.name}".`, it.target.span);
    }
    if (it.legs && (spec.kind === 'tog' || spec.kind === 'cluster')) {
      for (let rep = 0; rep < times; rep++) this.compileLegs(it, spec, loop);
      return;
    }
    for (let rep = 0; rep < times; rep++) {
      if (spec.kind === 'picot') {
        for (let k = 0; k < (it.count ?? 1); k++) this.pushNode({ type: 'picot', into: [], chains: spec.chains }, it.span);
        continue;
      }
      if (spec.kind === 'knot') {
        // a knot stitch (3.15): a `ch` node tagged knot, no anchor
        for (let k = 0; k < (it.count ?? 1); k++) {
          const n: Omit<Node, 'id' | 'round'> = { type: 'ch', into: [], tag: 'knot' };
          if (spec.length !== undefined) n.length = spec.length;
          this.pushNode(n, it.span);
        }
        continue;
      }
      if (spec.kind === 'clones') {
        this.compileClones(it, spec);
        continue;
      }
      if (spec.kind === 'tog') {
        this.compileTog(it, spec, slot, loop);
        continue;
      }
      // `cl over next 3 sts`, `3-dc cl over next 3 sts`: one stitch with a leg in each, as `dc3tog over
      // next 3 sts` (3.6); any other number is still one cluster in each place
      if (spec.kind === 'cluster' && it.target?.prep === 'over' && it.target.place.kind === 'next' && spec.n > 1 && it.target.place.n === spec.n) {
        const from = this.nodes.length;
        this.compileTog(it, { kind: 'tog', base: spec.base, n: spec.n }, slot, loop);
        for (let id = from; id < this.nodes.length; id++) this.overClusters.add(id);
        continue;
      }
      // Slots are collected first, then worked; if the targets run out part-way, the stitches
      // that did find a target are still made (so the next round's diagnostics stay meaningful).
      const slots: Anchor[] = [];
      let perSlot = it.count ?? 1;
      try {
        if (it.target) {
          this.resolve(it.target, slots);
        } else if (slot) {
          slots.push(slot.anchor);
        } else {
          perSlot = 1;
          this.takeDefault(it.count ?? 1, it.span, slots);
        }
      } finally {
        if (spec.kind === 'basic' && spec.type === 'slst' && it.target?.place.kind === 'fromHook' && this.cur.chainCursor) this.cur.chainCursor.picot = true;
        this.noteJustMade(it, slots);
        for (const a of slots) for (let k = 0; k < perSlot; k++) this.emitUnit(spec, a, loop, it.span);
      }
    }
  }

  /**
   * `dc in last st` / `dc in first st` name this round's own stitches (3.3, 3.13). At the end of a row
   * most readers mean the last stitch of the row below: say so when it is the stitch just made.
   */
  noteJustMade(it: StitchItem, slots: Anchor[]): void {
    const t = it.target, a = slots[0];
    if (!t || t.round || t.chain || (t.place.kind !== 'last' && t.place.kind !== 'first') || t.place.unit.kind !== 'st') return;
    if (it.spec.kind === 'basic' && it.spec.type === 'slst') return;
    if (!a || !('node' in a) || a.node !== this.nodes.length - 1 || a.node < this.cur.start) return;
    const row = this.cur.kind === 'row' ? 'row' : 'round';
    this.diag('warning', 'W_JUST_MADE', `${this.cur.label}: "${it.name} in ${t.place.kind} st" goes into the stitch just made in this ${row}, not into the ${row} below — for the next stitch of the ${row} below write "${it.name} in next st".`, t.span, this.cur.index);
  }

  compileTog(it: StitchItem, spec: Extract<StitchSpec, { kind: 'tog' }>, slot: Slot | undefined, loop: LoopMod | undefined): void {
    for (let k = 0; k < (it.count ?? 1); k++) {
      let legs: Anchor[];
      if (it.target) {
        const p = it.target.place;
        if (p.kind === 'each') {
          this.err('E_SYNTAX', `"${it.name}" works ${spec.n} stitches together — it cannot go "in each" ${this.noun(p.unit)}; use "in next ${spec.n} sts".`, it.target.span);
          return;
        }
        if (p.kind === 'next' && (p.n ?? 1) !== 1 && p.n !== spec.n) {
          this.err('E_SYNTAX', `"${it.name}" works ${spec.n} stitches together but the target names ${p.n} — expected "in next ${spec.n} sts".`, it.target.span);
          return;
        }
        if (p.kind === 'next' && (p.n ?? 1) === 1 && p.unit.kind === 'innerCorner' && spec.n >= 2) {
          legs = this.overInnerCorner(spec.n, it.target.span);
        } else {
          const r = this.resolve(it.target);
          legs = r.single ? Array.from({ length: spec.n }, () => r.slots[0]) : r.slots;
        }
      } else if (slot) {
        legs = Array.from({ length: spec.n }, () => slot.anchor);
      } else {
        legs = this.takeDefault(spec.n, it.span);
      }
      const begun = !!this.cur.pendingLeg;
      const n: Omit<Node, 'id' | 'round'> = { type: spec.base, into: this.withLeg(legs) };
      // a decrease begun by a chain that counts as a leg, every leg in one place, is a beginning
      // cluster (open question 9-C, notation.md 3.4)
      if (begun && n.into.every((a) => anchorId(a) === anchorId(n.into[0]))) n.tag = 'cluster';
      if (loop) n.loop = loop;
      const made = this.pushNode(n, it.span);
      if (begun && n.tag === 'cluster') this.begunClusters.add(made.id);
    }
  }

  /**
   * A leg list (M6): `dc3tog (2 legs in next st, 1 leg in next st)`, `tr2tog (in next st, sk next
   * 2 sts, in next st)`. One node, one anchor per leg, in working order; a skip between legs
   * passes targets on the cursor. A cluster written with a leg list is a decrease node like
   * `dcNtog` (no `cluster` tag, which means all legs in one place — G_CLUSTER), unless every leg
   * goes into the same place.
   */
  compileLegs(it: StitchItem, spec: Extract<StitchSpec, { kind: 'tog' | 'cluster' }>, loop: LoopMod | undefined): void {
    let legLoop: LoopMod | undefined;
    for (let k = 0; k < (it.count ?? 1); k++) {
      const legs: Anchor[] = [];
      for (const [li, l] of it.legs!.entries()) {
        if (this.probe) this.legAt = li;
        if (l.kind === 'skip') { this.compileSkip(l); continue; }
        const p = l.target.place;
        if (p.kind === 'each') {
          throw new TargetError('E_SYNTAX', `a leg cannot go "in each" ${this.noun(p.unit)} — write "${l.n === 1 ? '' : `${l.n} legs `}in next ${l.n === 1 ? 'st' : `${l.n} sts`}".`, l.target.span);
        }
        const r = this.resolve(l.target);
        // a leg's loop (`(in flo of next st, in flo of next st)`): the graph keeps one loop per
        // stitch, so all legs that name one must name the same, and the stitch's own agrees
        if (l.target.loop) {
          if (legLoop !== undefined && legLoop !== l.target.loop) {
            throw new TargetError('E_SYNTAX', `the legs name different loops (${legLoop} and ${l.target.loop}) — a stitch is worked through one loop for all its legs; write the same loop on each leg.`, l.target.span);
          }
          legLoop = l.target.loop;
        }
        if (r.single || r.slots.length === 1) for (let j = 0; j < l.n; j++) legs.push(r.slots[0]);
        else if (r.slots.length === l.n) legs.push(...r.slots);
        else {
          throw new TargetError('E_SYNTAX', `${l.n} leg${l.n === 1 ? '' : 's'} but the place names ${r.slots.length} — expected one place for all of them ("${l.n} legs in next st") or one each ("${l.n} legs in next ${l.n} sts").`, l.target.span);
        }
      }
      this.legAt = undefined;
      const begun = !!this.cur.pendingLeg;
      const all = this.withLeg(legs);
      const n: Omit<Node, 'id' | 'round'> = { type: spec.base, into: all };
      // (a decrease begun by a chain that counts as a leg, all in one place: a beginning cluster, 9-C)
      if ((spec.kind === 'cluster' || begun) && all.every((a) => anchorId(a) === anchorId(all[0]))) n.tag = 'cluster';
      const tagged = spec.kind !== 'cluster' && begun && n.tag === 'cluster';
      if (loop && legLoop && loop !== legLoop) throw new TargetError('E_SYNTAX', `"${it.name}" is worked in ${loop} but its legs name ${legLoop} — write one of them.`, it.span);
      if (loop ?? legLoop) n.loop = loop ?? legLoop;
      const made = this.pushNode(n, it.span);
      if (tagged) this.begunClusters.add(made.id);
    }
  }

  /**
   * `sc2tog over inner corner` / `sc3tog …` (spec/project.md 3): a decrease across an inward corner
   * of an assembly's outline takes its legs from the targets on either side of it — the last target
   * of the side before (left unworked by the `across to corner` before it), the inner corner itself
   * (the join; 3tog), and the first target after it. More legs: more targets after it.
   */
  overInnerCorner(n: number, span: Span): Anchor[] {
    const c = this.cur;
    let k = -1;
    for (let q = c.cursor; q < c.targets.length; q++) {
      if (c.targets[q].inner) { k = q; break; }
      if (c.targets[q].corner) break;
    }
    if (k < 0) throw this.noTarget({ kind: 'innerCorner' }, span);
    if (k - 1 < c.cursor) {
      throw new TargetError('E_NO_TARGET',
        `a decrease over the inner corner needs the target just before it, but that one has been worked already — work "… across to corner" right before the decrease (it then leaves that target for the decrease), or write "sc in inner corner".`, span);
    }
    const before = k - 1, picks: number[] = [before];
    if (n >= 3) picks.push(k);
    for (let q = k + 1; picks.length < n; q++) {
      if (q >= c.targets.length || c.targets[q].corner) {
        throw new TargetError('E_NO_TARGET', `a ${n}-leg decrease over the inner corner needs ${n - (n >= 3 ? 2 : 1)} target${n - (n >= 3 ? 2 : 1) === 1 ? '' : 's'} after it on the next side, but the side ends there.`, span);
      }
      picks.push(q);
    }
    for (let q = c.cursor; q <= picks[picks.length - 1]; q++) c.used.push(q);
    c.cursor = picks[picks.length - 1] + 1;
    const legs = picks.map((q) => entryAnchor(c.targets[q]));
    for (const q of picks) { const e = c.targets[q]; if (e.kind === 'space') c.workedSpaceLens.add(this.spaces[e.space].chains.length); }
    c.lastUsed = legs[legs.length - 1];
    return legs;
  }

  /** One "unit" of a stitch spec into one anchor (inc = 2 nodes, shell = N nodes, V = 3 nodes). */
  emitUnit(spec: StitchSpec, a: Anchor, loop: LoopMod | undefined, span: Span): void {
    const base = (type: StitchType, extra: Partial<Node> = {}) => {
      const n: Omit<Node, 'id' | 'round'> = { type, into: [a], ...extra };
      if (loop && type !== 'ch') n.loop = loop;
      return this.pushNode(n, span);
    };
    const grp = (kind: GroupKind) => ({ kind, id: this.newGroup() });
    switch (spec.kind) {
      case 'basic':
        base(spec.type);
        return;
      case 'inc': {
        const g = grp('inc');
        base(spec.base, { group: g });
        base(spec.base, { group: g });
        return;
      }
      case 'cluster': {
        const legs = this.withLeg(Array.from({ length: spec.n }, () => a));
        const n: Omit<Node, 'id' | 'round'> = { type: spec.base, into: legs };
        // (a beginning cluster's first leg is the chain's base: not one place, so not tagged, 3.6)
        if (legs.every((x) => anchorId(x) === anchorId(a))) n.tag = 'cluster';
        if (loop) n.loop = loop;
        this.pushNode(n, span);
        return;
      }
      case 'puff':
        base('puff', { loops: spec.loops });
        return;
      case 'popcorn':
        base('popcorn', { legs: spec.legs });
        return;
      case 'shell': {
        const g = grp('shell');
        for (let k = 0; k < spec.n; k++) base(spec.base, { group: g });
        return;
      }
      case 'v': {
        const g = grp('v');
        base('dc', { group: g });
        this.pushNode({ type: 'ch', into: [], group: g }, span);
        base('dc', { group: g });
        return;
      }
      case 'rsc':
        base('rsc');
        return;
      case 'roll':
        // a roll / bullion stitch (3.15): an hdc node tagged roll
        base('hdc', spec.wraps !== undefined ? { tag: 'roll', wraps: spec.wraps } : { tag: 'roll' });
        return;
      case 'picot':
      case 'tog':
      case 'knot':
      case 'clones':
        return; // handled by the caller
    }
  }

  /**
   * A Clones knot (notation.md 3.17): the last chain made is drawn out long, the yarn wrapped round
   * it and drawn through all the wraps (a `ch` node tagged clones, no anchor), then caught down with
   * a slip stitch in that chain, at the base of the knot. The chain must be the last node made, in an
   * open chain run of this round (`ch 4, clones knot`); the knot ends the run, as a knot stitch does.
   */
  compileClones(it: StitchItem, spec: Extract<StitchSpec, { kind: 'clones' }>): void {
    const run = this.cur.openRun;
    const base = run?.nodes[run.nodes.length - 1];
    if (run === undefined || base === undefined || base !== this.nodes.length - 1) {
      throw new TargetError('E_SYNTAX', `a Clones knot is wrapped over the chain just made — write "ch N" right before it, as in "ch 4, clones knot (10 wraps)" (notation.md 3.17).`, it.span);
    }
    const n: Omit<Node, 'id' | 'round'> = { type: 'ch', into: [], tag: 'clones' };
    if (spec.wraps !== undefined) n.wraps = spec.wraps;
    this.pushNode(n, it.span);
    this.pushNode({ type: 'slst', into: [{ node: base }] }, it.span);
  }

  /**
   * `working over cord` / `drop cord` (notation.md 3.17): take up or put down the cord or ring held
   * along the round. One at a time; what is dropped must be what is held.
   */
  compileCord(it: CordItem): void {
    const c = this.cur;
    const held = c.cord ?? this.cordHeld;
    if (it.action === 'start') {
      if (held) {
        const since = c.cord ? `the label says the whole round is worked over ${held.word}` : `the stitches are already worked over ${held.word} (since ${this.cordHeld!.since})`;
        throw new TargetError('E_SYNTAX', `"working over ${it.word}" — ${since}; write "drop ${held.word}" first, or leave this out (notation.md 3.17).`, it.span);
      }
      this.cordHeld = { what: it.what, word: it.word, since: c.label };
      return;
    }
    if (!held) throw new TargetError('E_SYNTAX', `"drop ${it.word}" but nothing is being worked over — write "working over ${it.word}" before the stitches worked over it, or "${c.label} (over ${it.word}):" for the whole round (notation.md 3.17).`, it.span);
    if (held.what !== it.what) throw new TargetError('E_SYNTAX', `"drop ${it.word}" but the stitches are worked over ${held.word} — write "drop ${held.word}" (notation.md 3.17).`, it.span);
    if (c.cord) c.cord = undefined;
    else this.cordHeld = undefined;
  }

  // ----- chains --------------------------------------------------------------------------------

  compileChain(it: ChainItem): void {
    const c = this.cur;
    const ca = it.countsAs;
    if (!ca || ca.kind === 'notCount') {
      if ((it.loop || c.slipLoops) && !c.openRun && !c.madeStitch && c.loopBase === undefined) {
        const base = this.yarnBase(c);
        if (base) {
          c.loopBase = base;
          // notation 2 (N7): the loop rises from the join slip stitch of the round below — it stands
          // on the join stitch J the hook sits on (the last entry of the list)
          const prev = this.rounds[c.index - 1];
          if (c.joinLast && c.cursor === 0 && !c.used.length && prev?.joined && 'node' in base && base.node === prev.last) c.loopOnJoin = true;
        }
      }
      for (let k = 0; k < it.n; k++) this.pushNode({ type: 'ch', into: [] }, it.span);
      // `ch 5 (loop)`: a chain loop of the round, never a turning chain (notation.md 3.4)
      if (it.loop && c.openRun) c.openRun.tchCandidate = false;
      return;
    }
    if (ca.kind === 'leg') {
      // `ch 4 (counts as leg)` (N8): a beginning cluster — the chain stands where a counting chain
      // would and is the first leg of the decrease or cluster made next (its base is that leg's place)
      const baseA = this.chainBase(it.span);
      c.lastUsed = baseA;
      if (c.openRun && !c.openRun.tchCandidate) this.closeRun();
      for (let k = 0; k < it.n; k++) this.pushNode({ type: 'ch', into: [], role: 'tch' }, it.span);
      const run = this.cur.openRun;
      if (run) { run.tchCandidate = true; this.closeRun(); }
      c.pendingLeg = { base: baseA, span: it.span };
      return;
    }
    const extra = ca.extraCh ?? 0;
    const h = Math.max(1, it.n - extra);
    const fresh = !c.inEarlier && !c.turned && !c.madeStitch && c.cursor === 0 && c.used.length === 0 && c.lastUsed === undefined && !c.chainCursor && !c.earlierSkip && c.ringThisRound === undefined && c.targets.some((e) => e.kind === 'stitch');
    const undo = fresh ? { targets: c.targets, cursor: c.cursor, used: c.used.slice(), hookJoin: c.hookJoin, joinLast: c.joinLast, probeJ: c.probeJ, probeLen: this.probe?.length } : undefined;
    const baseA = this.chainBase(it.span);
    c.lastUsed = baseA;
    // a chain run already open in mid-round is closed first (the turning chain stands on its own)
    if (c.openRun && !c.openRun.tchCandidate) this.closeRun();
    const from = this.nodes.length;
    for (let k = 0; k < h - 1; k++) this.pushNode({ type: 'ch', into: [], role: 'tch' }, it.span);
    const top = this.pushNode({ type: 'ch', into: [baseA], role: 'tch', countsAs: ca.type }, it.span);
    if (undo && c.tchBase !== undefined && !ca.space) c.tchUndo = { ...undo, node: top.id, usedAfter: c.used.length, cursorAfter: c.cursor };
    const run = this.cur.openRun;
    if (run) {
      run.tchCandidate = true;
      this.closeRun();
    }
    // `(counts as dc, sp)`: the turning chain is also a chain space of the round (3.14)
    if (ca.space) {
      const chains: number[] = [];
      for (let id = from; id < this.nodes.length; id++) chains.push(id);
      this.spaces.push({ id: this.spaces.length, kind: 'chsp', round: c.index, chains });
    }
    for (let k = 0; k < extra; k++) this.pushNode({ type: 'ch', into: [] }, it.span);
  }

  /** Where a counting turning chain (or a chain counting as a leg) stands (3.4). */
  chainBase(span: Span): Anchor {
    const c = this.cur;
    // base: the target most recently used; else a ring made in this round; else the first stitch target
    let baseA: Anchor;
    // (a round with no targets at all — after "Foundation: ch 8, join to form ring." — stands on
    // the most recent ring)
    if (c.lastUsed) baseA = c.lastUsed;
    // "sk next st of Rnd 2, ch 3 (counts as dc), …": the chain stands over the stitch it replaces
    else if (c.earlierSkip) baseA = c.earlierSkip;
    else if (c.ringThisRound !== undefined) baseA = { space: c.ringThisRound };
    else if (this.lastRing !== undefined && c.targets.length === 0) baseA = { space: this.lastRing };
    // a foundation chain and nothing worked yet ("Foundation: ch 39." then "Row 1: ch 3 (counts as
    // dc), dc in each ch across."): the counting chain stands on the last chain made — the 1st ch
    // from the hook — and the row goes on along the rest of the foundation (3.4, M3)
    else if (!c.inEarlier && !c.chainCursor && this.foundationRun() && !c.targets.some((e) => e.kind === 'stitch' || e.kind === 'base' || e.kind === 'rowEnd')) {
      const f = this.foundationRun()!;
      f.addressed = true;
      const last = f.nodes[f.nodes.length - 1];
      c.chainsWorked.push(last);
      c.chainCursor = { chains: f.nodes.slice(0, -1).reverse(), pos: 0, foundation: true };
      baseA = { node: last };
    }
    // the round below made no stitch at all (only slip stitches and chain loops, 3.4): the chain
    // rises where the yarn stands — the join slip stitch of that round (L3)
    else if (!c.inEarlier && c.prevLabel !== undefined && !c.targets.some((e) => e.kind === 'stitch' || e.kind === 'base' || e.kind === 'rowEnd') && this.yarnBase(c)) baseA = this.yarnBase(c)!;
    else {
      if (c.probeJ !== undefined) this.hookEvent('tch');
      this.atHook(); // notation 2: the chain stands on the join stitch (3.3)
      baseA = this.take({ kind: 'st' }, span);
      if (!c.inEarlier) c.tchBase = c.used[c.used.length - 1];
    }
    return baseA;
  }

  /** N8: the legs of the decrease or cluster made after `ch 4 (counts as leg)` start with the chain's base. */
  withLeg(legs: Anchor[]): Anchor[] {
    const c = this.cur;
    if (!c.pendingLeg) return legs;
    const base = c.pendingLeg.base;
    c.pendingLeg = undefined;
    this.legTaken = true;
    return [base, ...legs];
  }

  compileSkip(it: SkipItem): void {
    const c = this.cur;
    if (it.other) {
      const idx = this.otherSideRound(it.round, it.span);
      const k = this.otherSideCursor(idx);
      for (let j = 0; j < it.n; j++) this.takeOtherSide(k, it.span);
      if (idx < c.index - 1) c.usedEarlier = true;
      return;
    }
    // `sk next st of Rnd 1`: on that round's own cursor (notation.md 3.13); the round just
    // finished is the ordinary cursor
    const idx = it.round?.kind === 'of' ? this.roundOf(it.round, it.span) : c.index - 1;
    if (it.corresponding && it.round) {
      const k = this.correspondingCursor(idx, it.round, it.unit, it.span);
      this.withCursor(k, () => { for (let j = 0; j < it.n; j++) this.take(it.unit, it.span, false); });
      // before the first stitch into that round a skip only says where to begin: what it passes comes last
      if (!k.begun) { k.targets = [...k.targets.slice(k.cursor), ...k.targets.slice(0, k.cursor)]; k.cursor = 0; k.used = []; }
      c.usedEarlier = true;
      return;
    }
    // a round of another piece has its own cursor even when it is the one just before (resolveRound)
    const cross = it.round?.kind === 'of' && !!it.round.piece;
    if ((idx === c.index - 1 && !cross) || c.inEarlier) {
      for (let k = 0; k < it.n; k++) this.take(it.unit, it.span, false);
      return;
    }
    let last: Anchor | undefined;
    this.withCursor(this.earlierCursor(idx, cross), () => {
      for (let k = 0; k < it.n; k++) last = this.take(it.unit, it.span, false);
    });
    c.usedEarlier = true;
    if (cross) return;
    // before anything is worked: a counting turning chain made next stands over it (3.4)
    if (c.lastUsed === undefined && this.nodes.length === c.start) c.earlierSkip = last;
  }

  /**
   * Where the yarn stands at the start of round c, before its first chain (only slip stitches made
   * so far in the round): the last node made — the join slip stitch of the round below, the round's
   * own last leading slip stitch, or (a spiral) the last stitch of the round below. Undefined when
   * the round has made anything else, when nothing precedes it, or when that node is a chain.
   */
  yarnBase(c: RoundState): Anchor | undefined {
    for (let id = c.start; id < this.nodes.length; id++) if (this.nodes[id].type !== 'slst') return undefined;
    const prev = this.nodes[this.nodes.length - 1];
    if (!prev || prev.type === 'ch' || prev.round < this.pieceStart) return undefined; // not another piece's yarn
    return { node: prev.id };
  }

  /**
   * `join with sl st in first ch` closing a round that opened with a chain: the round's first chain,
   * and the top of it when it counts as a stitch (as a bare `join`). Anywhere else — a ring closed
   * in mid-round — `first ch` is the first of the chain just made (`first`).
   */
  openingChain(it: JoinItem): Anchor | undefined {
    const c = this.cur, t = it.target!;
    if (it !== c.lastItem || c.kind === 'row' || c.inEarlier || t.round || t.chain || t.place.kind !== 'first' || t.place.unit.kind !== 'ch') return undefined;
    let id = c.start;
    while (id < this.nodes.length && this.nodes[id].type === 'slst') id++;
    if (this.nodes[id]?.type !== 'ch' || this.nodes[id].tag) return undefined;
    for (let k = id; this.nodes[k]?.type === 'ch'; k++) if (this.nodes[k].countsAs) return { node: k };
    return { node: id };
  }

  compileJoin(it: JoinItem): void {
    let a: Anchor;
    const opening = it.target ? this.openingChain(it) : undefined;
    if (opening) {
      a = opening;
    } else if (it.target) {
      const r = this.resolve(it.target);
      a = r.slots[0];
    } else if (this.cur.loopBase) {
      // a round that opens with a chain loop began at the loop's base: join closes it there (3.5)
      a = this.cur.loopBase;
    } else {
      a = this.first({ kind: 'st' }, it.span);
    }
    // a drop-loop join (3.15): the loop pulled through, tagged on the slip-stitch node
    const n: Omit<Node, 'id' | 'round'> = it.drop ? { type: 'slst', into: [a], tag: 'drop' } : { type: 'slst', into: [a] };
    // `join with sl st in blo of first st`, `drop loop through flo of last dc`: the loop named
    if (it.target?.loop) n.loop = it.target.loop;
    this.pushNode(n, it.span);
  }

  compileRingJoin(span: Span, fromHook?: number): void {
    const c = this.cur;
    let run = c.openRun;
    if (!run || run.nodes.length === 0) {
      throw new TargetError('E_NO_CHAIN', fromHook !== undefined
        ? `"sl st in ${ordinal(fromHook)} ch from hook to form ring" needs a chain made right before it, as in "ch 12, sl st in 8th ch from hook to form ring".`
        : '"join to form ring" needs a chain right before it, as in "ch 6, join to form ring".', span);
    }
    if (fromHook !== undefined) {
      // `sl st in 8th ch from hook to form ring` (N1): the last 8 chains are the ring; the chains made
      // before them (a stem) stay a chain run of the round, classified as any other
      const len = run.nodes.length;
      if (fromHook > len || fromHook < 1) {
        throw new TargetError('E_NO_CHAIN', `"${ordinal(fromHook)} ch from hook" but the chain just made has only ${len} ch.`, span);
      }
      if (fromHook < len) {
        const ringNodes = run.nodes.slice(len - fromHook);
        run.nodes = run.nodes.slice(0, len - fromHook);
        this.closeRun();
        run = { nodes: ringNodes, round: c.index, tchCandidate: false, closed: false, addressed: false };
        c.openRun = run;
        this.lastChainRun = run;
      }
    }
    this.closeRun(true);
    const id = this.spaces.length;
    const sp: Space = { id, kind: 'ring', round: c.index, chains: run.nodes.slice() };
    // a ring closed on the round's course (made after something else in this round, or from the
    // hook): it lies along the round, not at the centre (3.13, N1)
    // (closed from the hook at the very start of a row or round worked onto a round below — `Row 2:
    // ch 8, sl st in 8th ch from hook to form ring` — it is not a starting ring either: the next
    // row passes over the stitches covering it)
    if (run.nodes[0] > c.start || (fromHook !== undefined && c.targets.length > 0 && !c.inEarlier)) sp.mid = true;
    this.spaces.push(sp);
    this.lastRing = id;
    c.ringThisRound = id;
    this.pushNode({ type: 'slst', into: [{ node: run.nodes[0] }] }, span);
  }

  /**
   * `2nd picot of last ring`, `last picot of 2nd last ch-9 sp`, `first picot of next ring of Rnd 2`
   * (notation.md 3.13, N1): the picots made on the stitches worked into that ring or space — a picot
   * belongs to it when the stitch it sits on (the nearest node before it that is not a picot) is
   * worked into it — counted in the order made (from the end with `last`).
   */
  picotOf(p: Extract<Place, { kind: 'picotOf' }>, t: Target): Anchor {
    const c = this.cur;
    const inner: Target = { prep: 'in', place: p.of, span: t.span };
    if (p.ofRound) inner.round = p.ofRound;
    const a = this.resolve(inner).slots[0];
    if (!a || !('space' in a)) throw new TargetError('E_NO_SPACE', '"picot of …" needs a ring or chain space to find the picots of.', t.span);
    const S = this.spaces[a.space];
    const what = S.kind === 'ring' ? 'ring' : `ch-${S.chains.length} sp`;
    const R = this.rounds[S.round];
    const from = S.chains.length ? S.chains[S.chains.length - 1] + 1 : Math.max(0, R?.first ?? 0);
    const found: number[] = [];
    // `Nth st of next ring` (3.4): the stitches worked into that ring, in working order
    if (p.unit.kind === 'st') {
      if (S.kind !== 'ring') throw new TargetError('E_NO_SPACE', '"st of …" names the stitches covering a ring — use a ring ("3rd st of next ring").', t.span);
      for (let id = from; id < this.nodes.length; id++) if (nodeCounts(this.nodes[id]) && this.nodes[id].into.some((x) => 'space' in x && x.space === S.id)) found.push(id);
      const k = p.fromEnd ? found.length - p.n : p.n - 1;
      if (k < 0 || k >= found.length) throw new TargetError('E_NO_TARGET', `"${p.fromEnd ? 'last' : ordinal(p.n)} st of" that ring — it is covered by ${found.length} stitch${found.length === 1 ? '' : 'es'}.`, t.span);
      const res: Anchor = { node: found[k] };
      c.lastUsed = res;
      return res;
    }
    for (let id = from; id < this.nodes.length; id++) {
      const n = this.nodes[id];
      if (n.type !== 'picot') continue;
      if (p.unit.kind === 'picot' && p.unit.chains !== undefined && (n.chains ?? 3) !== p.unit.chains) continue;
      let q = id - 1;
      while (q >= 0 && this.nodes[q].type === 'picot') q--;
      if (q >= 0 && this.nodes[q].into.some((x) => 'space' in x && x.space === S.id)) found.push(id);
    }
    const k = p.fromEnd ? found.length - p.n : p.n - 1;
    if (k < 0 || k >= found.length) {
      const which = p.fromEnd ? `${p.n > 1 ? `${ordinal(p.n)} ` : ''}last` : ordinal(p.n);
      throw new TargetError('E_NO_TARGET', `"${which} ${this.noun(p.unit)} of" that ${what} — ${found.length === 0 ? 'no picot has been made on it' : `only ${found.length} picot${found.length === 1 ? ' has' : 's have'} been made on it`}.`, t.span);
    }
    const res: Anchor = { node: found[k] };
    c.lastUsed = res;
    return res;
  }

  // ----- groups and repeats --------------------------------------------------------------------

  compileGroup(it: GroupItem, slot: Slot | undefined): void {
    // `(6 dc)` in the middle of a round: only counted stitches and no place reads like a count that
    // strayed from the end of the round (open question 4-B)
    if (!it.target && !it.times && !slot && it.items.length && it.items.every((x) => x.kind === 'stitch' && x.count !== undefined && !x.target && !x.legs && !x.times &&
      !(x.spec.kind === 'basic' && x.spec.type === 'slst') && x.spec.kind !== 'picot' && x.spec.kind !== 'knot')) {
      const key = `${it.span.line}:${it.span.col}`;
      if (!this.warnedGroups.has(key)) {
        this.warnedGroups.add(key);
        const first = it.items[0] as StitchItem;
        this.diag('warning', 'W_GROUP_NO_PLACE',
          `${this.cur.label}: a bracket of counted stitches with no place, in the middle of the round — a count goes at the end of the round, and a group needs its place, as in "(${first.count} ${first.name}) in next st". As written the brackets change nothing ("${first.count} ${first.name}" is 1 in each of the next ${first.count} stitches); if that is meant, leave them out.`,
          it.span, this.cur.index);
      }
    }
    const once = () => {
      if (it.target) {
        const r = this.resolve(it.target);
        for (const a of r.slots) {
          // several places were taken at once: a counting chain or `same st` in the group belongs to
          // the place being worked now, not to the last one taken (owner's exception to decision 65)
          if (r.slots.length > 1) this.cur.lastUsed = a;
          this.compileItems(it.items, it.target.loop ? { anchor: a, loop: it.target.loop } : { anchor: a });
        }
        this.cur.lastUsed = r.slots[r.slots.length - 1];
      } else {
        this.compileItems(it.items, slot);
      }
    };
    if (!it.times || it.times.kind === 'n') {
      const n = it.times?.n ?? 1;
      for (let k = 0; k < n; k++) once();
      return;
    }
    const reqs = it.target ? this.targetRequests(it.target) : this.requests(it.items, !!slot);
    this.repeatUntilExhausted(once, reqs, it.span, 'group', it.times.kind, it.times.stop);
  }

  compileRepeat(it: RepeatItem, slot: Slot | undefined): void {
    const after = this.outerNext;
    try {
      if (it.times.kind === 'n') {
        for (let k = 0; k < it.times.n; k++) {
          this.outerNext = k + 1 < it.times.n ? it.items[0] : after;
          this.compileItems(it.items, slot);
        }
        return;
      }
      const reqs = this.requests(it.items, !!slot);
      this.repeatUntilExhausted(() => { this.outerNext = it.items[0]; this.compileItems(it.items, slot); }, reqs, it.span, 'repeat', it.times.kind, it.times.stop);
    } finally {
      this.outerNext = after;
    }
  }

  /**
   * `*…* around` (3.3): repeat while any target kind the body uses remains. A repetition that runs
   * out of targets part-way is E_REPEAT_UNEVEN.
   */
  repeatUntilExhausted(body: () => void, reqs: Req[], span: Span, what: 'repeat' | 'group', extent: Extent = 'around', stop?: Stop): void {
    const c = this.cur;
    const label = what === 'repeat' ? 'the repeat "* … *"' : 'the group';
    if (reqs.length === 0) {
      this.err('E_REPEAT_UNEVEN', `${label} is worked "around" but does not work into any stitch or space, so it would never end — give a count like "x6".`, span);
      return;
    }
    // in a border round, "across" / "to corner" ends at the next corner (3.9)
    const limit = extent === 'corner' || (extent === 'across' && c.hasCorners) ? this.sideLimit(span, 'to corner') : stop ? this.stopLimit(stop, span) : undefined;
    let reps = 0;
    for (let guard = 0; guard < 100000; guard++) {
      if (reqs.every((r) => !this.reqRemaining(r, limit))) break;
      const before = { cursor: c.cursor, chain: c.chainCursor?.pos, chains: c.chainCursor?.chains, earlier: this.earlierProgress() };
      try {
        body();
      } catch (e) {
        if (!(e instanceof TargetError) || this.tooBig) throw e;
        if (reps === 0 && e.code !== 'E_NO_TARGET' && e.code !== 'E_NO_SPACE') throw e;
        const left = this.remaining({ kind: 'st' }, limit, before.cursor);
        this.err('E_REPEAT_UNEVEN',
          `${label} does not fit evenly: after ${reps} full repeat${reps === 1 ? '' : 's'} ${left} stitch${left === 1 ? ' is' : 'es are'} left in ${c.prevLabel ?? 'the previous round'}, not enough for another repeat.`,
          span);
        // the cursor is exhausted: later target errors in this round would be cascades
        c.suppress = true;
        return;
      }
      // (3.18) a repeat that ends at a stop never works into it
      if (stop && c.cursor > limit!) {
        const left = this.remaining({ kind: 'st' }, limit, before.cursor);
        this.err('E_REPEAT_UNEVEN', `${label} does not fit evenly: after ${reps} full repeat${reps === 1 ? '' : 's'} ${left} stitch${left === 1 ? ' is' : 'es are'} left before ${stop.kind === 'last' ? `the last ${stop.n === 1 ? 'st' : `${stop.n} sts`}` : `the next ${this.noun(stop.unit)}`}, not enough for another repeat.`, span);
        c.suppress = true;
        return;
      }
      reps++;
      if (c.cursor === before.cursor && c.chainCursor?.pos === before.chain && c.chainCursor?.chains === before.chains && this.earlierProgress() === before.earlier) {
        this.err('E_REPEAT_UNEVEN', `${label} is worked "around" but one repeat uses up no stitches, so it would never end.`, span);
        return;
      }
    }
  }

  /** Is there a target left for this request (in its own round's list, 3.13)? */
  reqRemaining(r: Req, limit?: number): boolean {
    if (r.other) {
      // a round that works back from the hook makes the chain whose other side it works inside the
      // repeat: that side never decides how often `around` repeats (3.13)
      if (!r.ref && this.cur.usesHook) return false;
      const k = this.otherSideCursor(this.otherSideRound(r.ref, this.cur.ast.span));
      return k.pos < k.list.length;
    }
    if (r.ref?.kind === 'of') {
      const c = this.cur;
      const idx = this.roundOf(r.ref, c.ast.span);
      // a round of another piece always has its own cursor, even when it is the round just
      // before in the project (resolveRound)
      const cross = !!r.ref.piece;
      if (r.back) {
        // (asked before the first use too, which is what decides where the cursor starts)
        const k = c.corresponding?.get(idx), R = this.rounds[idx];
        if (k) return this.withCursor(k, () => this.hasRemaining(r.u));
        return buildTargetsWithSlsts(this.nodes, this.spaces, idx, R.first, R.last, !!c.picots, false, false, false, R.kind).some((e) => entryMatches(e, r.u, this.nodes, this.spaces));
      }
      if (idx !== c.index - 1 || cross) return this.withCursor(this.earlierCursor(idx, cross), () => this.hasRemaining(r.u));
    }
    return this.hasRemaining(r.u, limit);
  }

  /** Sum of the earlier-round cursors (repeat progress check). */
  earlierProgress(): number {
    let n = 0;
    for (const k of this.cur.corresponding?.values() ?? []) n += k.cursor + 1;
    for (const k of this.cur.earlier?.values() ?? []) n += k.cursor + 1 + (k.chainCursor?.pos ?? 0);
    for (const k of this.cur.otherSide?.values() ?? []) n += k.pos;
    if (this.cur.ownSide) n += this.cur.ownSide.pos;
    return n;
  }

  /** Units a body consumes from the target list (for `around`). */
  requests(items: Item[], inSlot: boolean): Req[] {
    const out: Req[] = [];
    for (const it of items) {
      switch (it.kind) {
        case 'stitch':
          if (it.spec.kind === 'picot') break;
          if (it.legs) out.push(...this.requests(it.legs.map((l) => (l.kind === 'leg' ? { kind: 'stitch', spec: it.spec, name: it.name, target: l.target, span: l.span } as StitchItem : l)), inSlot));
          else if (it.target) out.push(...this.targetRequests(it.target));
          else if (!inSlot) out.push({ u: { kind: 'st' } });
          break;
        case 'skip':
          out.push(it.corresponding ? { u: it.unit, ref: it.round, back: true } : it.other ? { u: it.unit, ref: it.round, other: true } : it.round ? { u: it.unit, ref: it.round } : { u: it.unit });
          break;
        case 'group':
          if (it.target) out.push(...this.targetRequests(it.target));
          else out.push(...this.requests(it.items, inSlot));
          break;
        case 'repeat':
          out.push(...this.requests(it.items, inSlot));
          break;
        default:
          break;
      }
    }
    return out;
  }

  targetRequests(t: Target): Req[] {
    if (t.other) return [{ u: { kind: 'ch' }, ref: t.round, other: true }];
    const back = t.place.kind === 'next' && t.place.corresponding;
    return this.placeRequests(t.place).map((u) => (back ? { u, ref: t.round, back } : t.round ? { u, ref: t.round } : { u }));
  }

  placeRequests(p: Place): Unit[] {
    if (p.kind === 'next' || p.kind === 'each' || p.kind === 'between') return [p.unit];
    if (p.kind === 'topOf' && this.cur.kind === 'row') return [{ kind: 'st' }];
    return [];
  }
}

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

/**
 * A round made only of slip stitches and chains (joins, skips, colour changes aside): the number of
 * its chain runs, counting a repeat's runs at least twice; 0 when the round makes any other
 * stitch, a counting chain or a ring (notation.md 3.4: such a round's chain runs are loops).
 */
/** What a round's items say about reverse sc (notation.md 3.14), for checkReverse. */
interface ReverseScan {
  /** the round makes reverse sc */
  rsc: boolean;
  /** the first stitch that is not reverse sc, a slip stitch or a picot */
  forward?: { name: string; span: Span };
  /** span of a `turn` */
  turn?: Span;
  /** span of a `do not turn` before anything is made */
  leadingNoTurn?: Span;
}

function scanReverse(items: Item[]): ReverseScan {
  const out: ReverseScan = { rsc: false };
  let made = false;
  const walk = (xs: Item[]): void => {
    for (const it of xs) {
      switch (it.kind) {
        case 'stitch':
          made = true;
          if (it.spec.kind === 'rsc') out.rsc = true;
          else if (!(it.spec.kind === 'basic' && it.spec.type === 'slst') && it.spec.kind !== 'picot') out.forward ??= { name: it.name, span: it.span };
          break;
        case 'join': case 'ringJoin': case 'ring':
          made = true;
          break;
        case 'turn':
          out.turn ??= it.span;
          break;
        case 'noTurn':
          if (!made) out.leadingNoTurn ??= it.span;
          break;
        case 'group': case 'repeat':
          walk(it.items);
          break;
        default:
          break;
      }
    }
  };
  walk(items);
  return out;
}

function slipChainRuns(items: Item[]): number {
  let runs = 0;
  let inRun = false;
  const walk = (xs: Item[], mult: number): boolean => {
    for (const it of xs) {
      switch (it.kind) {
        case 'chain':
          if (it.countsAs?.kind === 'counts') return false;
          if (!inRun) runs += mult;
          inRun = true;
          continue;
        case 'stitch':
          if (it.spec.kind !== 'basic' || it.spec.type !== 'slst') return false;
          break;
        case 'join': case 'skip': case 'color': case 'fasten': case 'turn': case 'noTurn':
          if (it.kind === 'skip' || it.kind === 'color') continue; // they do not end a chain run
          break;
        case 'group': {
          const times = it.times?.kind === 'n' ? it.times.n : it.times ? 2 : 1;
          if (!walk(it.items, mult * Math.min(times, 2))) return false;
          continue;
        }
        case 'repeat': {
          const times = it.times.kind === 'n' ? it.times.n : 2;
          inRun = false;
          if (!walk(it.items, mult * Math.min(times, 2))) return false;
          continue;
        }
        default:
          return false;
      }
      inRun = false;
    }
    return true;
  };
  return walk(items, 1) ? runs : 0;
}

/** Does any item address a chain from the hook (`sc in 2nd ch from hook`)? */
function itemsUseFromHook(items: Item[]): boolean {
  return items.some((it) => {
    switch (it.kind) {
      case 'stitch': case 'join': return it.target?.place.kind === 'fromHook';
      case 'group': return it.target?.place.kind === 'fromHook' || itemsUseFromHook(it.items);
      case 'repeat': return itemsUseFromHook(it.items);
      default: return false;
    }
  });
}

/** Does any item work into (or skip) a picot? Such a round sees picots in its target lists (3.13). */
function itemsUsePicots(items: Item[]): boolean {
  return itemsUseUnit(items, (u) => u?.kind === 'picot');
}

/** Does any item work into (or skip) a slip stitch (`sc in next sl st of Rnd 3`)? Then slip stitches are entries too (3.13). */
/** Does any item work into (or skip) a ring of a round's list (`sc in next ring of Rnd 2`, N1)? */
function itemsUseRings(items: Item[]): boolean {
  const placeUses = (p: Place): boolean => (p.kind === 'next' || p.kind === 'each') && p.unit.kind === 'ring' ||
    (p.kind === 'picotOf' && placeUses(p.of));
  const walk = (xs: Item[]): boolean => xs.some((it) => {
    switch (it.kind) {
      case 'stitch': return (!!it.target && placeUses(it.target.place)) || !!it.legs?.some((l) => (l.kind === 'leg' ? placeUses(l.target.place) : l.unit.kind === 'ring'));
      case 'join': return !!it.target && placeUses(it.target.place);
      case 'skip': return it.unit.kind === 'ring';
      case 'group': return (!!it.target && placeUses(it.target.place)) || walk(it.items);
      case 'repeat': return walk(it.items);
      default: return false;
    }
  });
  return walk(items);
}

/** Does any item work into (or skip) a knot stitch (`sc in next knot`, 3.15)? Then knots are entries too. */
function itemsUseKnots(items: Item[]): boolean {
  return itemsUseUnit(items, (u) => u?.kind === 'knot');
}

function itemsUseSlsts(items: Item[]): boolean {
  return itemsUseUnit(items, (u) => u?.kind === 'stname' && u.type === 'slst');
}

function itemsUseUnit(items: Item[], unitIs: (u: Unit | undefined) => boolean): boolean {
  // (`last picot` / `last sl st` is one of this round: the lists stay as they are)
  const placeUses = (p: Place): boolean => 'unit' in p && p.kind !== 'last' && unitIs(p.unit);
  return items.some((it) => {
    switch (it.kind) {
      case 'stitch':
        // (a leg list's legs are places too: `dc2tog (in next picot, in next picot)`)
        return (!!it.target && placeUses(it.target.place)) || !!it.legs?.some((l) => (l.kind === 'leg' ? placeUses(l.target.place) : unitIs(l.unit)));
      case 'join': return !!it.target && placeUses(it.target.place);
      case 'skip': return unitIs(it.unit);
      case 'group': return (!!it.target && placeUses(it.target.place)) || itemsUseUnit(it.items, unitIs);
      case 'repeat': return itemsUseUnit(it.items, unitIs);
      default: return false;
    }
  });
}

function ordinalWord(n: number): string { return ordinal(n); }

function ordinal(n: number): string {
  const s = n % 100 >= 11 && n % 100 <= 13 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] ?? 'th';
  return `${n}${s}`;
}

function toSrc(s: Span) {
  return { line: s.line, col: s.col, endLine: s.endLine, endCol: s.endCol };
}

/** Node with keys in schema order (stable JSON output). */
export function canonicalNode(n: Node): Node {
  const o: Node = { id: n.id, type: n.type, round: n.round, into: n.into };
  if (n.loop !== undefined) o.loop = n.loop;
  if (n.role !== undefined) o.role = n.role;
  if (n.countsAs !== undefined) o.countsAs = n.countsAs;
  if (n.tag !== undefined) o.tag = n.tag;
  if (n.joinAt !== undefined) o.joinAt = n.joinAt;
  if (n.external !== undefined) o.external = n.external;
  if (n.legs !== undefined) o.legs = n.legs;
  if (n.loops !== undefined) o.loops = n.loops;
  if (n.chains !== undefined) o.chains = n.chains;
  if (n.length !== undefined) o.length = n.length;
  if (n.wraps !== undefined) o.wraps = n.wraps;
  if (n.over !== undefined) o.over = n.over;
  if (n.group !== undefined) o.group = n.group;

  if (n.color !== undefined) o.color = n.color;
  if (n.src !== undefined) o.src = n.src;
  return o;
}


/**
 * Compile an AST to a pattern. `pattern` is present only if there are no errors. A project AST
 * (pieces, spec/project.md) is compiled by core/project/compile.ts.
 */
export function compile(ast: PatternAst, opts: CompileOptions = {}): CompileResult {
  if (ast.project) return compileProject(ast, opts);
  const c = new Compiler(ast);
  if (opts.hookProbe) c.probe = opts.hookProbe;
  return c.run(opts);
}

export { Compiler };

