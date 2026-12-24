/**
 * TypeScript mirror of `spec/pattern.schema.json` (v0.1) plus the shared Diagnostic type.
 *
 * Keep this file in lock-step with the schema: every property here exists there and vice versa.
 */

/** Stitch types stored in the graph. Always US names (decision 4). */
export type StitchType =
  | 'ch'
  | 'slst'
  | 'sc'
  | 'hdc'
  | 'dc'
  | 'tr'
  | 'dtr'
  /** triple treble (UK quadruple treble), notation.md 3.1 */
  | 'trtr'
  /** quadruple treble (UK quintuple treble) */
  | 'qtr'
  /** reverse single crochet / crab stitch (UK reverse dc), notation.md 3.14; its round is `reversed` */
  | 'rsc'
  | 'puff'
  | 'popcorn'
  | 'picot';

export const STITCH_TYPES: readonly StitchType[] = [
  'ch', 'slst', 'sc', 'hdc', 'dc', 'tr', 'dtr', 'trtr', 'qtr', 'rsc', 'puff', 'popcorn', 'picot',
];

/** Terminology of notation text. The graph is always US. */
export type Terms = 'US' | 'UK';

/** `loop` property of a node. Omitted = both loops. */
export type LoopMod = 'flo' | 'blo' | 'fp' | 'bp';

/** What one leg of a stitch is worked into: a node (stitch top or individual chain) or a space. */
export type Anchor = NodeAnchor | SpaceAnchor;
/**
 * `part` (optional, notation.md 3.9) says which part of the node is worked into:
 *  - 'side': the end of the row that node is the edge stitch of ("sc in row end"), worked from the
 *    side by a border round;
 *  - 'base': the unused (bottom) loops of a chain, i.e. the other side of a foundation chain.
 * Omitted: the top of the stitch, or the chain itself.
 *
 * `between` (optional, notation.md 3.13 "Between two stitches"): the leg goes into the gap between
 * stitch `node` and stitch `between`, the stitch that follows it in their round's working order
 * (the round's first stitch when `node` is its last — the gap at the join). Never with `part`. A
 * reader that ignores `between` sees an ordinary anchor on `node` (half a stitch off).
 */
export interface NodeAnchor { node: number; part?: AnchorPart; between?: number }
export type AnchorPart = 'side' | 'base';
/**
 * `around` (optional, notation.md 3.17): the stitch is worked over the chain of the space,
 * enclosing it (`5 sc working over next ch-7 sp of Rnd 4 of Wheel 1`: a join made by working round
 * another piece's chain). Absent: an ordinary stitch in the space (which also goes under its chain;
 * the flag records that the pattern says the chain is enclosed).
 */
export interface SpaceAnchor { space: number; around?: true }

export type GroupKind = 'inc' | 'shell' | 'v';

/**
 * `tag` of a node:
 *  - 'cluster': a cluster (dcNtog in one place);
 *  - 'sewn': a sewn seam stitch (whip stitch, mattress; spec/project.md 1, 4), a `slst` node that is
 *    not crocheted;
 *  - 'drop' (notation.md 3.15): a drop-loop join, a `slst` node — the working loop taken off the
 *    hook and pulled through its anchor; no stitch is made (height and yarn about nil);
 *  - 'knot' (3.15): a knot stitch (Solomon's knot), a `ch` node with no anchor — a loop drawn out to
 *    `length` mm and locked with an sc in its back strand; it is not part of any chain space and
 *    does not count as a stitch;
 *  - 'roll' (3.15): a roll / bullion stitch, an `hdc` node — `wraps` turns of yarn round the hook
 *    drawn through at once (a consumer that does not know the tag sees an hdc);
 *  - 'clones' (3.17): a Clones knot, a `ch` node with no anchor — the chain before it drawn out long,
 *    the yarn wrapped `wraps` times round it and drawn through; the `slst` node right after it,
 *    into that chain, catches it down at its base. Like a knot stitch it is not part of any chain
 *    space and does not count as a stitch (a consumer that does not know the tag sees a chain and a
 *    slip stitch).
 */
export type NodeTag = 'cluster' | 'sewn' | 'drop' | 'knot' | 'roll' | 'clones';


/** Span in the notation text (1-based; columns in UTF-16 code units; end exclusive). */
export interface SrcSpan {
  line: number;
  col: number;
  endLine?: number;
  endCol?: number;
}

export interface Node {
  /** Equals the index in graph.nodes (working order). */
  id: number;
  type: StitchType;
  /** Index into graph.rounds. */
  round: number;
  /** One entry per leg. Empty for ch (except a counting turning-chain top) and picot. */
  into: Anchor[];
  loop?: LoopMod;
  /** Chain belonging to a turning chain. */
  role?: 'tch';
  /** On the top chain of a turning chain that counts as a stitch. */
  countsAs?: StitchType;
  /**
   * 'cluster': a cluster (dcNtog in one place). 'sewn': a sewn seam stitch (whip stitch, mattress;
   * spec/project.md 1, 4) — a `slst` node that is not crocheted, so counts, yarn and charts can
   * tell it apart.
   */
  tag?: NodeTag;
  /**
   * A join-as-you-go slip stitch (spec/project.md 4): what it did to its own round, recorded by the
   * compiler — 'chain': it took the place of a chain of its round (`pieceGraph` turns it back into
   * that chain); 'stitch': it was added right after a stitch (`pieceGraph` drops it).
   */
  joinAt?: 'chain' | 'stitch';
  /**
   * Only in the view of one piece (`pieceGraph`, spec/project.md 3): a stitch of a piece worked into
   * a round of another piece (`… of Rnd 3 of Body`, `Piece.worksInto`). Its anchors lie in that other
   * piece, outside the view, so `into` is empty there; this says what it hangs on: the other piece
   * and the round (global indices, as in `worksInto`). Never in a whole-project graph.
   */
  external?: { piece: number; round: number };
  /** popcorn: number of dc inside (default 5). */
  legs?: number;
  /** puff: number of loops (default 3). */
  loops?: number;
  /** picot: number of chains (default 3). */
  chains?: number;
  /**
   * A knot stitch (`tag: 'knot'`, notation.md 3.15): the length of its drawn-out loop in mm, when the
   * pattern states it. Absent: not stated (a consumer picks a default, about 3 sc heights).
   */
  length?: number;
  /**
   * A roll / bullion stitch (`tag: 'roll'`, notation.md 3.15): the wraps round the hook; a Clones
   * knot (`tag: 'clones'`, 3.17): the wraps round its drawn-out chain — when stated.
   */
  wraps?: number;
  /**
   * The stitch is worked over a cord or a ring held along the round as well as into its anchors
   * (notation.md 3.17): `Rnd 5 (over cord): …`, `working over ring, … drop ring`. 'cord': a
   * padding cord (Irish crochet), an open strand carried in the stitches; 'ring': a closed ring
   * (bone, metal or plastic ring, an embroidery hoop) covered by them. On every node made while the
   * cord or ring is held except chains and picots, which are made in the air. No node stands for
   * the cord itself.
   */
  over?: 'cord' | 'ring';
  /** Nodes produced by one compound (inc / shell / V-stitch) share a group id. */
  group?: { kind: GroupKind; id: number };
  /**
   * Working colour (a `meta.palette` key) from this node on, in working order (notation.md 3.10).
   * Stored only on the node where the colour changes: a node without `color` is in the colour of
   * the nearest earlier node that has one, or in the default yarn if none has. `colorOf(graph, id)`
   * resolves it.
   */
  color?: string;
  src?: SrcSpan;
}

export interface Space {
  /** Equals the index in graph.spaces. */
  id: number;
  kind: 'chsp' | 'ring';
  round: number;
  /** Chain node ids in working order. Empty for a magic ring. */
  chains: number[];
  /**
   * A ring closed on the round's own course (notation.md 3.13, "Rings made in a round", N1): made
   * after something else in its round, or closed with `sl st in Nth ch from hook to form ring`. It
   * lies along the round like a chain loop closed on itself, not at the centre of the piece; stitches
   * worked into it (`12 sc in ring`) anchor `{space}` in its own round. Absent: a starting ring.
   */
  mid?: true;
  /**
   * A padding ring (notation.md 3.15, `pr`): thread wound round a gauge and covered with stitches,
   * so the ring has a size of its own (a magic ring is drawn up to nothing). Only on `kind: 'ring'`.
   */
  padding?: true;
  /** padding ring: the number of wraps, when the pattern states it */
  wraps?: number;
}

export type RoundKind = 'round' | 'row' | 'foundation';

export interface Round {
  index: number;
  /** e.g. 'Rnd 3', 'Row 2', 'Foundation' */
  label: string;
  kind: RoundKind;
  joined?: boolean;
  /** true if this round is worked in the opposite direction to the previous one. */
  turned?: boolean;
  /**
   * A round of reverse sc (crab stitch, notation.md 3.14): it walks the round below backwards, in
   * the order a turned round would, but the work is NOT turned (turned stays false; the same side
   * faces). Absent = false.
   */
  reversed?: boolean;
  /** id of the first node of the round; -1 if the round has no nodes */
  first: number;
  /** id of the last node of the round (inclusive); -1 if empty */
  last: number;
  /** number of stitch-counting nodes (notation.md 3.8) */
  stitchCount: number;
  declaredCount?: number;
  src?: { line: number; endLine?: number };
  /** Index into graph.pieces (spec/project.md 1); absent in a single-piece pattern. */
  piece?: number;
  /**
   * A short row (notation.md 3.15): it stopped before the end of the row below (`leave rem sts
   * unworked`); the stitches it left are worked by a later row that arrives at that end, so anchors
   * from a later row into the row below this one are expected. Absent = false.
   */
  short?: true;
}


/**
 * Declared outline of the piece (`shape:` / `shape-from:` headers, notation.md 3.11), resolved by
 * the compiler. n = 0: a circle (the corner detector is not consulted); n ≥ 3: an n-gon, whose
 * corners the detector finds in guided mode; rect: a rectangle (four corners, not evenly spaced);
 * from: index of the first polygon round (graph.rounds), when `shape-from:` names one.
 */
export interface ShapeDeclaration { n: number; rect?: boolean; from?: number }

export interface Graph {
  nodes: Node[];
  spaces: Space[];
  rounds: Round[];
  /** Optional: the declared outline (absent: the corner detector decides on its own). */
  shape?: ShapeDeclaration;
  /**
   * Optional (spec/project.md 1): the pieces of a multi-piece pattern, in working order. Absent:
   * one piece (every single-piece pattern). Node i follows node i−1 along the yarn only when both
   * lie in the same piece — use `yarnPrev(graph, id)` (core/project), never `id − 1`.
   */
  pieces?: Piece[];
  /**
   * Optional (spec/project.md 3, "Sewing pieces on"): how the finished pieces are sewn together into one
   * object, how it is held, and its eyes, nose and mouth. Absent: nothing is sewn on (every pattern
   * without a `sew` / `hold` / `eyes on …` line). It changes no stitch.
   */
  sewing?: Sewing;
}

/**
 * A place on a piece worked in rounds: the top of stitch `st` (1-based, among the counted stitches) of a
 * round (global index). `st` may lie between two stitches: 12.5 is the gap after stitch 12.
 */
export interface Spot { round: number; st: number }

/** A direction of the object as it is held: `out` is level, away from the piece it is sewn to. */
export type Way = 'up' | 'down' | 'forwards' | 'backwards' | 'out';
export type Facing = 'front' | 'back' | 'top' | 'bottom';

/** `sew Left ear to Head: …` */
export interface SewnPart {
  piece: number;
  to: number;
  /**
   * open: its open last round lies on the other piece as a ring, over `rounds`, its middle at `at`;
   * flat: it is pressed flat and its last round sewn shut along the line from `from` to `until`;
   * shut: it is stuffed, and its last round sewn shut along such a line (an arm that hangs);
   * round: its last round all round the round `rounds[0]` of the other piece, edge to edge when that is its last;
   * laid: the whole piece lies on the other one, its middle at `at`, sewn round its edge.
   */
  how: 'open' | 'flat' | 'shut' | 'round' | 'laid';
  rounds?: [number, number];
  at?: Spot;
  from?: Spot;
  until?: Spot;
  /** flat: curved round its middle line, open to the front */
  cupped?: true;
  /** which way it points (absent: straight out from the place it is sewn to) */
  ways?: Way[];
  /** which stitch of the piece itself faces which way */
  turn?: { spot: Spot; side: Facing };
}

/** `eyes on Head: …`, `nose on Muzzle: …` */
export interface SewnDetail {
  piece: number;
  /** the word it was written with: "eyes", "nose", "mouth" … */
  what: string;
  /** eye: a safety eye (or an embroidered dot, `stitched`) of `mm` at every spot; line / filled: embroidery through the spots */
  kind: 'eye' | 'line' | 'filled';
  mm?: number;
  stitched?: true;
  color?: string;
  /** one list per line; for eyes one spot each */
  lines: (Spot | 'ring')[][];
}

export interface Sewing {
  /** the piece the others are sewn to, and how the object is held */
  hold?: { piece: number; first: Facing; turn?: { spot: Spot; side: Facing } };
  parts: SewnPart[];
  details: SewnDetail[];
}

/** What a piece is: a motif / panel, a separate-yarn seam joining two pieces, or a border round the assembly. */
export type PieceRole = 'piece' | 'seam' | 'border';

/**
 * Join methods (spec/project.md 4): slip-stitch join-as-you-go, crocheted seams, sewn seams.
 * 'point' is a join-as-you-go slip stitch at one touch point (circles).
 */
export type JoinMethod = 'as you go' | 'sc seam' | 'sl st seam' | 'whip stitch' | 'mattress';

/**
 * One joined side pair: side `side` of piece `piece` is joined to side `toSide` of piece `to`
 * (1-based side numbers, spec/project.md 2). A join-as-you-go piece lists the sides of its own last
 * round it joined to earlier pieces; a seam piece lists the two sides it sews together. For a
 * circle (one side), `point`/`toPoint` name the touch points joined.
 */
export interface PieceJoin {
  piece: number;
  side: number;
  to: number;
  toSide: number;
  method: JoinMethod;
  /** circles: the touch point joined (1-based) on `piece` / on `to` */
  point?: number;
  toPoint?: number;
  /**
   * picot / loop joins between circles: where the joined picot (loop) lies on each circle, in touch
   * point steps (1-based, fractional: 3.25 is a quarter of the way from point 3 to point 4); `point`
   * / `toPoint` are the nearest whole points. The placement solver touches the circles here, so the
   * picots meet exactly (spec/project.md 4).
   */
  pointAt?: number;
  toPointAt?: number;
  /** through the back loops only (seams) */
  blo?: boolean;
  /** an `easing` join: the two sides offer different numbers of join points (≤ 10 % apart) */
  easing?: boolean;
  /** `at loops` / `at picots` (spec/project.md 4): joined only at the side's chain loops, or only at its picots */
  at?: 'loops' | 'picots';
  /** `joining picot a to picot b of P` / `loop a to loop b`: the picot (loop) numbers joined, in each last round's working order */
  index?: number;
  toIndex?: number;
}

/** Layout hint of a piece (spec/project.md 1, 3): position in mm (x right, y down the page) and rotation in degrees (clockwise on the page). */
export interface PiecePlace { x: number; y: number; rot: number }

/**
 * A piece of a multi-piece pattern (spec/project.md 1). Ranges are inclusive and contiguous:
 * pieces[i+1].firstRound = pieces[i].lastRound + 1, likewise for nodes.
 */
export interface Piece {
  /** Equals the index in graph.pieces. */
  id: number;
  /** "Motif 3", "Seam 1", "Border" */
  name: string;
  role: PieceRole;
  /** Name of the definition this piece is a copy of (`piece Square:`). */
  def?: string;
  firstRound: number;
  lastRound: number;
  /** -1 / -1 when the piece has no nodes */
  firstNode: number;
  lastNode: number;
  place?: PiecePlace;
  /** Colourway: the definition's colour key → the palette key this copy uses (`colours A=C B=A`). */
  colors?: Record<string, string>;
  /** The piece's declared outline (its definition's `shape:` / `shape-from:` headers; `from` is a global round index). */
  shape?: ShapeDeclaration & { part?: 'half' | 'quarter' };
  /** Sides this piece joins (join-as-you-go pieces, seams), see PieceJoin. */
  joins?: PieceJoin[];
  /**
   * Rounds of other pieces this piece's stitches are worked into (`sc in flo of each st of Rnd 11
   * of Body`, notation.md 3.13): `round` is a global round index of piece `piece`. The stitches
   * themselves say where (their `into` anchors name that round's nodes, `loop` the loop used).
   */
  worksInto?: { piece: number; round: number }[];
}

/** One colour of the palette (`colors:` header, notation.md 3.10). */
export interface PaletteColorEntry { key: string; name: string; hex?: string }

export interface Meta {
  title: string;
  terms?: Terms;
  yarn?: string;
  hook?: string;
  params?: string;
  source?: string;
  license?: string;
  author?: string;
  year?: string;
  notes?: string;
  /**
   * Colour plan as written by the pattern (`colors:` header), e.g. "A Oatmeal #e8dcc8; B Sage
   * #9caf88". Colour changes are node `color` keys (notation.md 3.10); `palette` is this header parsed.
   */
  colors?: string;
  /** The `colors:` header read as a palette, when it has the form "A Oatmeal #e9dfcc; B Sage #a3b18a". */
  palette?: PaletteColorEntry[];
  /** `shape:` header as written ("square", "polygon 7", "circle"); see graph.shape. */
  shape?: string;
  /** `shape-from:` header as written ("Rnd 4"). */
  shapeFrom?: string;
  extra?: Record<string, string>;
}

export interface Pattern {
  format: 'crochet-pattern';
  version: '0.1';
  meta: Meta;
  /** The .cro source text this graph was compiled from. */
  notation?: string;
  graph: Graph;
}

// ---------------------------------------------------------------------------------------------
// Diagnostics (notation.md section 4)
// ---------------------------------------------------------------------------------------------

export type Severity = 'error' | 'warning' | 'info';

export type DiagnosticCode =
  | 'E_SYNTAX'
  | 'E_UNKNOWN_STITCH'
  | 'E_UNCLOSED_REPEAT'
  | 'E_UNCLOSED_GROUP'
  | 'E_ROUND_NUMBER'
  | 'E_NO_TARGET'
  | 'E_NO_SPACE'
  | 'E_SPACE_LENGTH'
  | 'E_NO_RING'
  | 'E_NO_CHAIN'
  | 'E_REPEAT_UNEVEN'
  | 'E_COUNT_MISMATCH'
  | 'E_AFTER_FASTEN_OFF'
  | 'W_UNWORKED'
  | 'W_UNKNOWN_HEADER'
  /** `(6 dc)` in the middle of a round: a group of counted stitches with no place (notation.md 3.6). */
  | 'W_GROUP_NO_PLACE'
  /** `2 sc in next 2 sts`: a count with a counted place, read as that many in each (notation.md 3.2). */
  | 'W_COUNT_PLACE'
  /** `sc x3 in next st`: an `xN` count followed by a place, read as N in that place (notation.md 3.2). */
  | 'W_SUFFIX_COUNT'
  /** `(6 sc)` for a round of 6 sc and 6 dc: typed count parts that do not add up to the round (notation.md 3.8). */
  | 'W_COUNT_INCOMPLETE'
  /** `dc in last st` where that is the stitch just made, not one of the round below (notation.md 3.13). */
  | 'W_JUST_MADE'
  /** A colour key the `colors:` header does not list (notation.md 3.10). */
  | 'E_UNKNOWN_COLOR'
  /** `shape:` / `shape-from:` that do not fit the piece (notation.md 3.11). */
  | 'W_SHAPE'
  | 'I_COUNT_UNVERIFIED'
  | 'I_REDUNDANT_TURN'
  /** Not in notation.md's list: the "info" for a trailing unworked turning chain in a row (3.3). */
  | 'I_UNWORKED_TCH'
  /** spec/project.md: the two sides of a join offer different numbers of join points. */
  | 'E_JOIN_MISMATCH'
  /** spec/project.md: a piece / definition name that is not defined. */
  | 'E_UNKNOWN_PIECE'
  /** spec/project.md: a side number the piece does not have. */
  | 'E_UNKNOWN_SIDE'
  /** spec/project.md: a side that is already joined. */
  | 'E_SIDE_JOINED_TWICE'
  /** spec/project.md: joining to a piece that is made later. */
  | 'E_JOIN_ORDER'
  /** spec/project.md: a piece that is joined to nothing (info / warning). */
  | 'W_PIECE_UNJOINED'
  /** spec/project.md: joins that form a loop the pieces cannot close geometrically (warning). */
  | 'W_JOIN_LOOP'
  /** spec/project.md, "Sewing pieces on": a place to sew to that does not exist, or parts sewn to each other in a ring. */
  | 'E_SEW_PLACE'
  /** … an edge that does not fit the place it is sewn to (warning). */
  | 'W_SEW_FIT'
  /** … two parts sewn to the same place (warning). */
  | 'W_SEW_OVERLAP'
  /** spec/project.md: a border (or a join) with no pieces to work round. */
  | 'E_NO_ASSEMBLY';

export interface Diagnostic {
  severity: Severity;
  code: DiagnosticCode;
  message: string;
  line: number;
  col: number;
  endLine: number;
  endCol: number;
  /** Graph round index (node.round) the diagnostic belongs to, when applicable. */
  round?: number;
  /** Multi-piece patterns: the piece (or definition) the diagnostic belongs to, e.g. "Motif 3", "Square". */
  piece?: string;
}
