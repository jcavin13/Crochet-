/**
 * AST of a `.cro` notation file (spec/notation.md section 2).
 *
 * Stitch names are already translated to US terms in the AST (UK is a parse/print dialect), so the
 * compiler and the printer never look at dialect-specific spellings.
 */
import type { Facing, JoinMethod, Terms, Way } from '../graph/types';

export interface Span {
  line: number;
  col: number;
  endLine: number;
  endCol: number;
}

/** Basic stitch types that can be a base of compounds, turning chains, units. */
export type BaseType = 'sc' | 'hdc' | 'dc' | 'tr' | 'dtr' | 'trtr' | 'qtr';
export type LoopModAst = 'flo' | 'blo';

/** What a stitch name denotes (US). */
export type StitchSpec =
  | { kind: 'basic'; type: 'slst' | BaseType; post?: 'fp' | 'bp' }
  | { kind: 'inc'; base: BaseType }
  | { kind: 'tog'; base: BaseType; n: number; post?: 'fp' | 'bp'; /** written as dec/invdec */ alias?: 'dec' | 'invdec' }
  | { kind: 'cluster'; base: BaseType; n: number; /** written as bobble / bare cl */ alias?: 'bobble' | 'cl' }
  | { kind: 'puff'; loops: number; explicit: boolean }
  | { kind: 'popcorn'; legs: number; base: BaseType; explicit: boolean }
  | { kind: 'picot'; chains: number }
  | { kind: 'shell'; base: BaseType; n: number; explicit: boolean }
  | { kind: 'v' }
  /**
   * Reverse single crochet / crab stitch (notation.md 3.14). `alias`: written `crab st` / `crab
   * stitch` (printed back that way); otherwise `rsc` / `reverse sc` (UK `rdc` / `reverse dc`).
   */
  | { kind: 'rsc'; alias?: 'crab st' | 'crab stitch' | 'reverse' }
  /**
   * Knot stitch / Solomon's knot (notation.md 3.15): a loop drawn out long and locked by an sc
   * worked into its back strand, made in the air like a chain (no target). `length`: the drawn-out
   * loop in mm (`knot st (10 mm)`). `alias`: as written (printed back that way).
   */
  | { kind: 'knot'; length?: number; alias?: 'knot stitch' | 'knot' | "solomon's knot" }
  /**
   * Roll / bullion stitch (notation.md 3.15): the yarn wound `wraps` times round the hook, then
   * drawn through all the wraps at once (`15-wrap roll st`, `roll st (15 wraps)`). `alias`: written
   * `bullion st`; `form`: how the wraps were written.
   */
  | { kind: 'roll'; wraps?: number; alias?: 'bullion'; form?: 'prefix' | 'paren' }
  /**
   * Clones knot (notation.md 3.17): the chain just made drawn out long, the yarn wrapped `wraps`
   * times round it and drawn through all the wraps, then caught down with a slip stitch in the
   * chain at its base (`ch 4, clones knot (10 wraps)`). No target, no count; `ch N` must come
   * right before it.
   */
  | { kind: 'clones'; wraps?: number };

/** A unit in a place: what kind of target is meant. */
export type Unit =
  | { kind: 'st' }
  /** "same place": whatever was used last. Only meaningful with `same`. */
  | { kind: 'any' }
  /** next dc, each sc around: a stitch target of that type ('cl' = cluster-tagged node). */
  | { kind: 'stname'; type: BaseType | 'slst' | 'puff' | 'popcorn' | 'cl' }
  /** sp / ch-sp / ch-3 sp / loop; `chains` set for ch-N sp. `word` is for printing. */
  | { kind: 'space'; chains?: number; word: 'sp' | 'loop' }
  /** an individual chain */
  | { kind: 'ch' }
  /**
   * The end of a row, worked into from the side when a border round goes along the side of a
   * piece worked in rows (notation.md 3.9): `sc in each row end across`, `2 dc in next row end`.
   */
  | { kind: 'rowEnd' }
  /** A corner of a border round (notation.md 3.9): `3 sc in corner`, `(sc, ch 2, sc) in next corner`. */
  | { kind: 'corner' }
  /** An inward corner of an assembly's outline (spec/project.md 3): `sc3tog over inner corner`. */
  | { kind: 'innerCorner' }
  /** The join between two pieces on an assembly's outline (spec/project.md 3): `sc in next join`. */
  | { kind: 'join' }
  /** `st and sp` / `sp and st`: any target, stitch or space (spec/project.md 3, border rounds). */
  | { kind: 'all' }
  /**
   * A picot of the round worked into (notation.md 3.13): `sc in next picot`, `join to next ch-5
   * picot`, `sc in each picot around`. `chains` set for `ch-N picot`.
   */
  | { kind: 'picot'; chains?: number }
  /**
   * A ring made by closing a chain on itself (notation.md 3.13, "Rings made in a round", N1):
   * `in next ring of Rnd 2`, `sc in last ring`, `in 2nd last ring`, `sk next ring`. (`in ring` alone
   * is the Place `ring`: the most recent ring.)
   */
  | { kind: 'ring' }
  /** A knot stitch of the round worked into (notation.md 3.15): `sc in next knot`, `sk next knot`. */
  | { kind: 'knot' };

/** A note on the chains skipped at the hook end (see Place `fromHook`). */
export interface SkippedNote { type?: BaseType; space?: boolean; extraCh?: number }

export type Place =
  /** `in ring` — the ring made most recently; `just`: written `ring just made` (printing only) */
  | { kind: 'ring'; just?: true }
  /**
   * `same st`. `asJoin`: written `same st as join` (or `as sl st`) — at the start of a turned joined
   * round it is the stitch the round below was joined into (notation.md 3.5, M5).
   */
  | { kind: 'same'; unit: Unit; asJoin?: true; asFirstSlst?: true }
  | { kind: 'first'; unit: Unit }
  | { kind: 'topOf'; what: 'tch' | 'beg ch'; chains?: number }
  /**
   * [next] [n] unit; `n` = number of targets (default 1). `corresponding`: written `corresponding ch-7
   * sp of Rnd 11 of First half` (notation.md 3.13) — the place of a round of another piece, held back to
   * back with this one, that lies against the place being worked: that round is met backwards.
   */
  | { kind: 'next'; n?: number; unit: Unit; corresponding?: true }
  /** each [of next n] unit [around|across|to end|across to corner] */
  | { kind: 'each'; n?: number; unit: Unit; extent?: Extent; stop?: Stop }
  /**
   * Nth ch from hook. `skipped`: a note on the chains skipped at the hook end, written after it:
   *  - `(skipped ch count as dc, sp)` (notation.md 3.14): a counting turning chain (`type`), and
   *    with `space` also a chain space (a corner-to-corner tile);
   *  - `(skipped ch count as dc, ch 2)` (3.4, M3): from the hook, `extraCh` chains are a chain space
   *    (the first filet mesh), the next ones the counting turning chain, and any left over are
   *    foundation chains it stands on;
   *  - `(skipped ch form a ch-4 sp)` (3.4, M4): no `type` — the chains are a chain space and count
   *    as nothing.
   */
  | { kind: 'fromHook'; ordinal: number; skipped?: SkippedNote }
  /** `3rd sp of it` (spec/project.md 3, explicit joins): the Nth target of that unit along the side, counted in facing order. */
  | { kind: 'nth'; n: number; unit: Unit }
  /**
   * `last corner of it` (explicit joins): the last target of that unit along the side. Without
   * `of it`, `last picot` / `2nd last ch-5 sp` is the picot or chain space made most recently
   * (`back`-th most recently) in this round, and `last dc` / `2nd last st` / `last sl st` the stitch
   * (notation.md 3.13). `top`: written `top of last dc` (printing only).
   */
  | { kind: 'last'; unit: Unit; back?: number; top?: boolean }
  /**
   * `between next 2 sts` / `between 3rd and 4th dc` (prep `between`, notation.md 3.13): the gap
   * between the `n`-th and (`n`+1)-th next targets of a stitch unit; the first `n` are used up, the
   * (`n`+1)-th stays next. `form` is how it was written (printing); `same`: `between same st and
   * next st` — the gap after the stitch just used (at the start of a round, the hook's stitch).
   */
  | { kind: 'between'; n: number; unit: Unit; form: 'next' | 'ord' | 'same' }
  /**
   * `2nd picot of last ring`, `last picot of 2nd last ch-9 sp`, `first picot of next ring of Rnd 2`
   * (notation.md 3.13, N1): the `n`-th picot (from the end when `fromEnd`) made on the stitches
   * worked into the ring or space `of` names. `unit` is the picot unit (`ch-5 picot`). `ofRound`: the
   * `of Rnd N` of the inner place.
   */
  | { kind: 'picotOf'; n: number; fromEnd?: boolean; unit: Unit; of: Place; ofRound?: RoundRef };

/**
 * Working into a round other than the one just finished (notation.md 3.13):
 *  - `of`: `sc in next st of Rnd 2` — the place is found in that round's target list, with a cursor
 *    of its own (layered petals, free loops left by a FLO/BLO round);
 *  - `below`: `sc in next st 2 rnds below` — a spike: the place is found in the round just finished
 *    as usual (and consumed there), then the stitch goes down into what that target was worked
 *    into, n − 1 rounds further down.
 */
export type RoundRef =
  /** `piece`: `… of Rnd 11 of Body` — a round of another piece of the project (notation.md 3.13, spec/project.md 3) */
  | { kind: 'of'; row: boolean; n: number; span: Span; piece?: { name: string; span: Span } }
  | { kind: 'below'; row: boolean; n: number; span: Span };

/** `… of it` / `… of Motif 1` after a place (spec/project.md 3): the place is on the side chosen by `along`. */
export type PlaceOf = { kind: 'it' } | { kind: 'piece'; name: string; span: Span };

export interface Target {
  /** `through`: only after `drop loop` (notation.md 3.15) */
  prep: 'in' | 'into' | 'around' | 'on' | 'over' | 'to' | 'between' | 'through';
  loop?: LoopModAst;
  /** `around post of next dc`: written with "post of" (only a post stitch, fpdc / bpdc, may; 3.1) */
  post?: true;
  place: Place;
  /** explicit joins (spec/project.md 3): the place lies on another piece's side */
  of?: PlaceOf;
  /** the place lies in an earlier round (notation.md 3.13) */
  round?: RoundRef;
  /**
   * One chain (or every chain) of the space or chain ring the place names (notation.md 3.13):
   * `3rd ch of next ch-5 sp`, `middle ch of next ch-7 sp`, `each ch of ring`. The place is then
   * `next` / `same` / `first` with a space unit, or `ring`.
   */
  chain?: number | 'middle' | 'each';
  /**
   * `other side of next 10 ch of Rnd 4` (notation.md 3.13): the unused bottom loops of plain chains
   * of that round (default: the round just finished), walked in the order the chains were made.
   */
  other?: boolean;
  /**
   * `5 sc working over next ch-7 sp of Rnd 4 of Wheel 1` (notation.md 3.17): the stitches are worked
   * over the chain of the space, enclosing it (a join made by working round another piece's chain);
   * the anchors are marked `around: true`. `prep` is then `over`.
   */
  around?: true;
  span: Span;
}

/**
 * How far an `each` place or a `*…*` repeat runs: `around`, `across`, `to end`, or `across to
 * corner` (= `to corner`, `to next corner`; notation.md 3.9). In a round that has corners,
 * `across` also stops at the next corner.
 */
export type Extent = 'around' | 'across' | 'end' | 'corner' | 'stop';

/**
 * Where a repeat or an `each` place stops short of the end (extent `stop`, notation.md 3.18): right before the next
 * place of that kind (`to next ch-2 sp`: the spine of a triangle), or before the last n stitches (`to last st`).
 */
export type Stop = { kind: 'before'; unit: Unit } | { kind: 'last'; n: number };

export type Times =
  | { kind: 'n'; n: number }
  | { kind: Extent; stop?: Stop };

export interface StitchItem {
  kind: 'stitch';
  /** Number of stitches (prefix "5 sc", suffix "sc 5" or "inc x6"); undefined = 1. */
  count?: number;
  spec: StitchSpec;
  loop?: LoopModAst;
  target?: Target;
  /** "dc in next st x3": repeat of the whole item. */
  times?: number;
  /**
   * A leg list in place of a target, for a decrease or cluster whose legs go into different places
   * (notation.md 3.6, M6): `dc3tog (2 legs in next st, 1 leg in next st)`,
   * `tr2tog (in next st, sk next 2 sts, in next st)`. The legs add up to the stitch's N.
   */
  legs?: LegItem[];
  /** The stitch name as written (for messages). */
  name: string;
  span: Span;
}

/** One entry of a leg list: `2 legs in next st` (n = 2) / `in next st` (n = 1), or a skip. */
export type LegItem = { kind: 'leg'; n: number; target: Target; span: Span } | SkipItem;

export type CountsAs =
  /**
   * `space`: `(counts as dc, sp)` — the turning chain is also a chain space of the round, worked
   * into by the next row (corner-to-corner tiles, notation.md 3.14).
   */
  | { kind: 'counts'; type: BaseType; extraCh?: number; first?: boolean; space?: boolean }
  | { kind: 'notCount' }
  /**
   * `ch 4 (counts as leg)` (notation.md 3.4, N8): a beginning cluster — the chain is the first leg
   * of the decrease or cluster made right after it (`ch 4 (counts as leg), tr5tog` = one 6-leg node).
   */
  | { kind: 'leg' };

export interface ChainItem {
  kind: 'chain';
  n: number;
  countsAs?: CountsAs;
  /**
   * `ch 5 (loop)` / `ch 5 (ch-5 sp)`: these chains are a chain loop (a chain space of the round),
   * never a turning chain — even when they open the round (notation.md 3.4).
   */
  loop?: boolean;
  span: Span;
}

export interface SkipItem {
  kind: 'skip';
  n: number;
  unit: Unit;
  /** `sk next st of Rnd 1`: skipped on that round's own cursor (notation.md 3.13) */
  round?: RoundRef;
  /** `sk other side of next ch of Rnd 4` (notation.md 3.13) */
  other?: boolean;
  /** `sk corresponding ch-7 sp of Rnd 11 of First half` (notation.md 3.13); `round` then names a piece */
  corresponding?: true;
  span: Span;
}

export interface JoinItem {
  kind: 'join';
  /** explicit target, e.g. "join with sl st in top of beg ch" */
  target?: Target;
  /**
   * A drop-loop join (notation.md 3.15): the loop is taken off the hook and pulled through the
   * place (`drop loop through top of last dc`, `join with drop loop`); no new loop is made.
   * `form`: how it was written (printing).
   */
  drop?: 'drop' | 'join';
  span: Span;
}

/**
 * ch N, join to form ring / form ring / sl st in first ch to form ring. `fromHook`: `sl st in 8th ch
 * from hook to form ring` — the ring is the last N chains made (the chains before them stay a chain
 * of the round); a ring closed this way, or after anything else made in the round, lies on the
 * round's course (notation.md 3.13, N1).
 */
export interface RingJoinItem { kind: 'ringJoin'; fromHook?: number; span: Span }
/** mr / magic ring / magic circle */
/**
 * mr / magic ring / magic circle. `padding`: a padding ring (notation.md 3.15) — thread wound round
 * a gauge and covered with stitches (`pr`, `padding ring`, `pr (12 wraps)`); `wraps` when stated.
 */
export interface RingItem { kind: 'ring'; padding?: { wraps?: number; word: 'pr' | 'padding ring' }; span: Span }
/**
 * `leave rem sts unworked` / `leaving 5 sts unworked` (notation.md 3.15, short rows): the row stops
 * here; the targets left after the cursor are held, and the row that next arrives at that end
 * goes on into them. `n`: the number stated (checked). `form`: as written (printing).
 */
export interface LeaveItem { kind: 'leave'; n?: number; unit: Unit; form: 'leave' | 'leaving'; span: Span }
export interface TurnItem { kind: 'turn'; span: Span }
/**
 * `do not turn` / `don't turn` / `without turning` (notation.md 3.14): the round is worked
 * without turning — allowed in a round of reverse sc (and before one); a no-op in other rounds.
 */
export interface NoTurnItem { kind: 'noTurn'; form: 'do not' | "don't" | 'without'; span: Span }
/**
 * "working along the other side of the chain" (notation.md 3.9): the chain cursor turns round the
 * end of the chain just worked and runs back along its unused loops.
 */
export interface OtherSideItem { kind: 'otherSide'; span: Span }
export interface FastenItem { kind: 'fasten'; span: Span }
/**
 * A padding cord or a ring held along the round (notation.md 3.17): `working over cord` (`start`)
 * — the stitches made from here on are worked over it as well as into their places — until
 * `drop cord` (`drop`) or the end of the round. `what`: a cord (`cord`, `padding cord`) or a closed
 * ring (`ring`: a bone or metal ring, a hoop); `word` as written.
 */
export interface CordItem { kind: 'cord'; action: 'start' | 'drop'; what: 'cord' | 'ring'; word: 'cord' | 'padding cord' | 'ring'; span: Span }
/**
 * A colour change (notation.md 3.10): `change to B` (also `with B`, `join B`, `colour B` /
 * `color B`). The working colour is B from the next node made on. `key` is the palette key as the
 * `colors:` header spells it; `form` is how it was written (for printing).
 */
export interface ColorItem { kind: 'color'; key: string; form: 'change' | 'with' | 'join' | 'colour' | 'color'; span: Span }

export interface GroupItem {
  kind: 'group';
  bracket: '(' | '[';
  items: Item[];
  target?: Target;
  times?: Times;
  span: Span;
}

export interface RepeatItem {
  kind: 'repeat';
  items: Item[];
  times: Times;
  /** star: *A* xN; rep: *A, rep from * ... (rep with `more` stores the total in times.n) */
  form: 'star' | 'rep';
  span: Span;
  /** span of the opening * */
  openSpan: Span;
}

/**
 * `along side 2 of Motif 1` (spec/project.md 3): the join cursor is set on that side of an earlier
 * piece, walking it in the facing direction; later places may end in `of it` / `of Motif 1`.
 * `point`: `along point 2 of Circle 1` (circles join at touch points).
 */
export interface AlongItem { kind: 'along'; piece: string; side: number; point?: boolean; pieceSpan: Span; sideSpan: Span; span: Span }

export type Item =
  | AlongItem
  | StitchItem
  | ChainItem
  | SkipItem
  | JoinItem
  | RingJoinItem
  | RingItem
  | TurnItem
  | NoTurnItem
  | OtherSideItem
  | FastenItem
  | CordItem
  | ColorItem
  | LeaveItem
  | GroupItem
  | RepeatItem;

/** One component of a count annotation: "16 dc", "8 ch-3 sps", "12". */
export interface CountPart {
  n: number;
  unit: CountUnit;
  /** the unit as written ("" for a bare number) */
  text: string;
  span: Span;
}

export type CountUnit =
  | { kind: 'st' }
  | {
    kind: 'type'; type: BaseType | 'rsc' | 'slst' | 'puff' | 'popcorn' | 'picot' | 'ch'; /** `6 ch-5 picots` (notation.md 3.13) */ chains?: number;
    /** `3 sc2tog`: decreases of that many legs (3.8) */ tog?: number;
    /** `6 fpdc`: post stitches (3.8) */ post?: 'fp' | 'bp';
  }
  | { kind: 'cl' }
  | { kind: 'spaces'; chains?: number }
  | { kind: 'group'; group: 'shell' | 'v' }
  /** `12 knots` (knot stitches), `18 roll sts` (notation.md 3.15) */
  | { kind: 'tagged'; tag: 'knot' | 'roll' }

  | { kind: 'unknown' };

export interface CountAnn {
  parts: CountPart[];
  span: Span;
}

export interface RoundLabel {
  kind: 'round' | 'row' | 'foundation';
  /** The label word as written, e.g. "Rnd", "Rows", "Foundation". */
  word: string;
  from: number;
  to: number;
  /** true when written as a range (Rnds 6-10) */
  range: boolean;
  /**
   * "Rows 2-120 (even):" — the instruction is worked on the rows of that parity only; the rows
   * of the other parity come from a neighbouring label ("Rows 3-121 (odd):"). notation.md 1.
   */
  parity?: 'odd' | 'even';
  /** "Rnd 3 (B):" / "Rnd 3 in B:" — every round of the label starts in colour `key` (notation.md 3.10). */
  color?: { key: string; form: 'paren' | 'in'; span: Span };
  /**
   * "Rnd 5 (over cord):" / "Rnd 12 (over ring):" — every stitch of the round is worked over a padding
   * cord or a ring as well (notation.md 3.17); `word` as written ("padding cord" is a cord).
   */
  over?: { what: 'cord' | 'ring'; word: 'cord' | 'padding cord' | 'ring'; span: Span };
  span: Span;
}

export interface RoundAst {
  label: RoundLabel;
  items: Item[];
  count?: CountAnn;
  /** Lines covered by this round (label line .. last continuation line). */
  span: Span;
  /** true if the parser reported an error inside this round (compiler suppresses cascades). */
  broken?: boolean;
  /**
   * A range label ("Rnds 2-3: …") followed by "Fasten off." on a line of its own: the piece is
   * fastened off after the label's LAST round (not after each round of the range).
   */
  fastenAfter?: Span;
  /**
   * `Rows 7-30: repeat Rows 3-6.` (notation.md 3.18): the label's rows are worked as those rows were, in turn from the
   * first; `items` is empty. A count after it is the count of the label's last row. `times`: a stated number of times.
   */
  like?: { word: string; from: number; to: number; times?: { n: number; more?: true }; span: Span };
}

export interface HeaderAst {
  /** lower-cased key */
  key: string;
  value: string;
  span: Span;
}

/** One colour of the `colors:` header (notation.md 3.10): "A Oatmeal #e9dfcc". */
export interface PaletteEntry { key: string; name: string; hex?: string }

export interface PatternAst {
  headers: HeaderAst[];
  terms: Terms;
  /** Single-piece patterns: the rounds. In a project these are empty (rounds live in `project`). */
  rounds: RoundAst[];
  /** The `colors:` header read as a palette, when it has that form (notation.md 3.10). */
  palette?: PaletteEntry[];
  /** Multi-piece pattern (spec/project.md 3): present when the file has a piece / make / seam / assembly / border line. */
  project?: ProjectAst;
  /**
   * Notation version (notation.md 1, 3.3): 2 when the file has the header `notation: 2` — after a
   * join the hook sits on the join stitch and the first `next st` is the stitch after it. Absent: a
   * notation-1 file (the cursor of a joined round starts at the join stitch).
   */
  version?: 2;
}

/* ------------------------------------------------------------------ projects (spec/project.md 3) */

/** `piece Square:` and its own headers and rounds. */
export interface PieceDefAst {
  kind: 'piece';
  name: string;
  nameSpan: Span;
  /** the `piece Name:` line */
  span: Span;
  /** headers inside the definition (shape, shape-from, colors additions, points, notes…) */
  headers: HeaderAst[];
  rounds: RoundAst[];
}

/** `side 2 of Motif 1` / `point 3 of Circle 1`. */
export interface SideRefAst {
  side: number;
  piece: string;
  point?: boolean;
  sideSpan: Span;
  pieceSpan: Span;
  span: Span;
}

/** `side 4 to side 2 of Motif 1` in a make line. */
export interface JoinClauseAst {
  side: number;
  point?: boolean;
  /** `at loops` / `at picots` (spec/project.md 4): join only at the side's chain loops, or only at its picots */
  at?: 'loops' | 'picots';
  /** `picot a to picot b of P` / `loop a to loop b of P`: `side` / `to.side` are the picot (loop) numbers in the last round's working order */
  unit?: 'picot' | 'loop';
  sideSpan: Span;
  to: SideRefAst;
  span: Span;
}

/** `colours A=C B=A` */
export interface ColourMapAst { from: string; to: string; span: Span }

/** `make Motif 2: Square, colours A=C, joining side 4 to side 2 of Motif 1.` / `make 3 Corner: Triangle.` */
export interface MakeAst {
  kind: 'make';
  /** `make N name: Def` → name 1 … name N */
  count?: number;
  name: string;
  nameSpan: Span;
  def: string;
  defSpan: Span;
  colours?: ColourMapAst[];
  joins: JoinClauseAst[];
  /** `, easing`: allow a difference of up to 10 % in join points */
  easing?: boolean;
  span: Span;
}

/** `seam (B): side 3 of Motif 1 to side 1 of Motif 5, with whip stitch, blo.` */
export interface SeamAst {
  kind: 'seam';
  color?: { key: string; span: Span };
  a: SideRefAst;
  b: SideRefAst;
  method?: JoinMethod;
  methodSpan?: Span;
  blo?: boolean;
  easing?: boolean;
  span: Span;
}

/** One `Motif 2 at 80,0,90` of `assembly: place …`. */
export interface PlaceAst { piece: string; x: number; y: number; rot?: number; span: Span; pieceSpan: Span }

/**
 * `assembly:` sugar (spec/project.md 3): grid / honeycomb / strip of one definition, joined as you
 * go or with seams; or `place …` (layout hints for pieces made by make lines).
 */
export interface AssemblyAst {
  kind: 'assembly';
  form: 'grid' | 'honeycomb' | 'strip' | 'place';
  cols?: number;
  rows?: number;
  def?: string;
  defSpan?: Span;
  /** names of the motifs made (default "Motif") */
  prefix?: string;
  /** 'jayg': joined as you go; seam: a seam method; absent: the pieces are made but not joined */
  join?: { kind: 'jayg' } | { kind: 'seam'; method: JoinMethod; color?: string; blo?: boolean };
  places?: PlaceAst[];
  /** the line as written, after "assembly:" (the printer keeps it) */
  text: string;
  span: Span;
}

/** `border (C):` and the rounds worked round the assembly. */
export interface BorderAst {
  kind: 'border';
  color?: { key: string; span: Span };
  rounds: RoundAst[];
  span: Span;
}

/** A place: `st 12 of Rnd 7`, `between sts 12 and 13 of Rnd 7` (st 12.5); `wrap`: between the last stitch and st 1. */
export interface SpotAst { round: number; st: number; wrap?: true; span: Span }
export interface PieceNameAst { name: string; span: Span }
export interface TurnAst { spot: SpotAst; side: Facing }

/** `sew Left ear to Head: flat, from st 9 of Rnd 4 to st 15 of Rnd 9, cupped, pointing up.` */
export interface SewAst {
  kind: 'sew';
  piece: PieceNameAst;
  to: PieceNameAst;
  how: 'open' | 'flat' | 'shut' | 'round' | 'laid';
  /** `over Rnds 14-17` / `all round Rnd 24`; absent with `edge to edge` */
  over?: [number, number];
  overSpan?: Span;
  at?: SpotAst;
  from?: SpotAst;
  until?: SpotAst;
  cupped?: true;
  ways?: Way[];
  turn?: TurnAst;
  span: Span;
}

/** `hold Body: Rnd 1 at the bottom, st 18 of Rnd 14 at the front.` */
export interface HoldAst { kind: 'hold'; piece: PieceNameAst; first: Facing; turn?: TurnAst; span: Span }

/** `eyes on Head: …`, `nose on Muzzle: …` */
export interface DetailAst {
  kind: 'detail';
  what: string;
  piece: PieceNameAst;
  look: 'eye' | 'line' | 'filled';
  mm?: number;
  stitched?: true;
  color?: { key: string; span: Span };
  lines: (SpotAst | 'ring')[][];
  /** eyes: written `between Rnds 12 and 13, either side of sts 19-24` */
  between?: true;
  span: Span;
}

export type ProjectSection = PieceDefAst | MakeAst | SeamAst | AssemblyAst | BorderAst | SewAst | HoldAst | DetailAst;

export interface ProjectAst {
  /** every project line in file order */
  sections: ProjectSection[];
  /** the `join:` header (default join method for `joining …` / seams) */
  join?: { method: JoinMethod; span: Span };
}
