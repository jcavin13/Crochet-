/**
 * Types of the chart layout (pure data; no React, no DOM).
 *
 * Coordinates are SVG user units with y pointing DOWN. One unit = the width of one sc in the
 * chosen parameter set (`ChartLayout.unit` = mm per unit), so symbol sizes are constant across
 * yarn weights while round radii keep the real piece's proportions.
 */
import type { LoopMod, StitchType } from '../graph';
import type { RoundFlatness } from '../flatness';
import type { FrameSpec } from './frames';

export type Pt = { x: number; y: number };

/** What a node is drawn as. */
export type ChartNodeKind =
  /** sc, hdc, dc, tr, dtr, tog/cluster, puff, popcorn: stem(s) from anchor point(s) to the top */
  | 'stitch'
  /** a chain of a chain space or a plain chain: oval along an arc / the course */
  | 'chain'
  /** a chain of a turning chain (stacked radially); `countsAs` top included */
  | 'tch'
  /** a chain of a chain ring (laid on the ring circle) */
  | 'ringch'
  /** slip stitch: join, ring join, or a slip stitch sitting on its anchor */
  | 'slst'
  | 'picot';

/** Structural description of a symbol — the glyph is generated from this, not looked up. */
export interface SymbolSpec {
  /** Legend key, e.g. 'dc', 'dc3tog', 'tr3cl', 'puff3', 'pc5', 'picot', 'fpdc', 'sc:blo', 'ch', 'slst'. */
  key: string;
  base: StitchType;
  /** Legs joined at the top (tog / cluster / popcorn legs). 1 for ordinary stitches. */
  legs: number;
  cluster: boolean;
  /** hatches per leg = yarn-overs drawn (hdc 0, dc 1, tr 2, dtr 3) */
  hatches: number;
  loop?: LoopMod;
  /** puff: loops; picot: chains */
  size?: number;
  /**
   * A seam stitch of a multi-piece pattern (spec/project.md 4): an sc / sl st worked through both
   * pieces (drawn on the seam line with a leg into each), or a sewn stitch (whip stitch, mattress:
   * a short oblique tick across the seam line).
   */
  seam?: 'sc' | 'slst' | 'sewn';
  /** A spike (notation.md 3.13): worked into a round below the last one; drawn elongated. Key `<key>:spike`. */
  spike?: boolean;
  /**
   * Stitches of notation.md 3.15: a drop-loop join (a sl st that adds no height: a short loop-through
   * mark), a knot stitch (a chain drawn out long: an elongated loop, `size` = its length in mm), a roll
   * (bullion) stitch (an hdc of wraps: a coil round the stem, `size` = wraps). A Clones knot
   * (notation.md 3.17): a filled ball (`size` = wraps); its closing slip stitch has the tag too and is not drawn.
   */
  tag?: 'drop' | 'knot' | 'roll' | 'clones';
  /** Legend entry only: the line under stitches worked over a cord or ring (cords.ts). */
  over?: 'cord' | 'ring';
  /** Worked into a stitch a short row left (notation.md 3.15): drawn like a spike, named apart. Key `<key>:held`. */
  held?: boolean;
}

export interface ChartNode {
  id: number;
  round: number;
  kind: ChartNodeKind;
  type: StitchType;
  symbol: SymbolSpec;
  /** Reference point: the top for stitches (where the next round attaches), the centre for chains / dots. */
  x: number;
  y: number;
  /** Direction in radians (SVG angle, y down): of the stem (base → top) for stitches and picots; of the course tangent for chains. */
  rot: number;
  /** Anchor points (one per leg), the stem starts. Empty for chains, picots. */
  legs: Pt[];
  /** Centre of the glyph (for hit testing / tooltips). */
  cx: number;
  cy: number;
  /** Course coordinate: unwrapped angle (radial, radians, counter-clockwise) or x (rows). Monotone within a round. */
  s: number;
  /** Whether this node takes part in the round's course (ordering / spacing). */
  course: boolean;
  /** Distance of the top from the centre (radial) or height (rows). */
  r: number;
  /** Shares its anchor with another stitch of the round (increase, shell, V…): drawn fanning from the anchor. */
  fan?: boolean;
  /**
   * A single crochet of a row that grows by increases (rows charts): its cross drawn straight under
   * its top, at the row's pitch, not down its lean; in an increase (`fan`), with a stalk to its stitch.
   */
  incRow?: boolean;
  /** For picots: the base point is (x, y); `rot` points outward. */
  role?: 'join' | 'ringjoin' | 'travel';
  /**
   * Part of a radial arm (a chain spine worked back along, or a pointed chain loop): its place on the
   * arm. A leaf (a spine worked up its other side too, notation.md 3.13): `side` for the stitches of
   * its other side (mirrored), `edge` for what a later round works round the leaf (on its outline).
   */
  arm?: 'spine' | 'tip' | 'back' | 'branch' | 'loop' | 'side' | 'edge';
  /** Glyph size factor (picots on arms are drawn as larger loops). Default 1. */
  scale?: number;
  /** A knot stitch's drawn-out loop: its length in chart units. */
  len?: number;
  /** A join-as-you-go slip stitch of a multi-piece pattern, drawn on the seam line (a larger dot). */
  joinMark?: boolean;
  /**
   * A spike (notation.md 3.13, "sc in next st 2 rows below"): it stands as tall as the stitches
   * beside it and its leg reaches down to the earlier round it is worked into (an elongated symbol).
   */
  spike?: boolean;
  /** Part of a round worked behind the last one (into an earlier round only): drawn as a layer behind (lighter, dashed). */
  behind?: boolean;
  /** Worked over a cord or a ring (notation.md 3.17): a line runs along the base of these stitches (cords.ts). */
  over?: 'cord' | 'ring';
}

export interface ChartSpace {
  id: number;
  round: number;
  kind: 'chsp' | 'ring';
  /** SVG path of the arc the chains lie on (chsp) or the ring circle. */
  d: string;
  /** Furthest radius / height reached by the arc. */
  apex: number;
}

export interface ChartRound {
  index: number;
  label: string;
  /** Short label drawn on the chart, e.g. '3'. */
  short: string;
  kind: 'round' | 'row' | 'foundation';
  /** Mean stitch-top radius (radial) or row height (rows). */
  r: number;
  /** Inner edge of the round's band (the previous round's r, or 0). */
  r0: number;
  /** Furthest radius reached by anything in the round (arcs, picots). */
  rOuter: number;
  /** Working direction: +1 counter-clockwise (radial) / left→right (rows), −1 the other way. */
  dir: 1 | -1;
  joined: boolean;
  /** A row worked along one side of the rows before it (notation.md 3.15): drawn turned 90°, beside that side. */
  side?: boolean;
  /** Label anchor and the text's rotation (radians). */
  labelAt: Pt;
  first: number;
  last: number;
  /** Bounds of this round's symbols (inclusive of earlier rounds is up to the caller). */
  bounds: Bounds;
  /**
   * Worked on without a join (a spiral, "do not join"): drawn level like a joined round, with a
   * small arrow at its first stitch pointing the way it is worked.
   */
  continuous?: boolean;
  /** Course coordinate where the round starts. */
  s0: number;
  /** Analytic flatness for this round (radial only). */
  flat?: RoundFlatness;
  /**
   * Pointed round (radial): it has arms — chain spines worked back along, or long chain loops with
   * a picot at the top — that stand far beyond the ring. Such a round is judged by blocking, not by
   * the circular flatness rule; its band is drawn as `outline` instead of a ring.
   */
  pointed?: boolean;
  /** Pointed rounds: the outer outline, a radius per angle (`outlineN` points at angles 2πi/N, counter-clockwise from 3 o'clock). */
  outline?: number[];
  /**
   * The round's course is not a circle / a row (frames.ts): a polygon round from the centre, a
   * round round a foundation chain (stadium) or a border round round a body worked in rows. Its
   * band and edge are drawn as this shape at heights r0..r.
   */
  frame?: FrameSpec;
  /** A border round worked round a body in rows (notation.md 3.9). */
  border?: boolean;
  /**
   * Row 1 that starts with its own foundation chain ("Row 1: ch 42, dc in 5th ch from hook, …",
   * foundation.ts): the last node of that chain, laid out as a line under the row (first..foundation).
   */
  foundation?: number;
  /** Centre of the round's circle when it is not the origin (the closing disc of a closed 3-D piece). */
  center?: Pt;
  /**
   * Radial: a round worked only into rounds before the last one (notation.md 3.13 — behind petals,
   * into free loops): laid out at the height it is worked to and drawn as a layer behind. No band.
   */
  behind?: boolean;
  /**
   * Laid out as lobes (lobes.ts): chain loops thrown out from the ring and covered on both sides, and
   * the rounds round their outline. Not a ring about the centre: no flatness band; drawn by its
   * symbols alone.
   */
  lobed?: boolean;
  /** Pointed rounds: the arms (base angle, base radius and tip radius) in working order. */
  arms?: ChartArm[];
  /**
   * Pointed rounds: the blocking outline — a closed polygon through the arm tips and the pins of
   * the valley bridges between them (drawn as a faint dashed line, like the designer's Preview).
   */
  hull?: Pt[];
}

export interface ChartArm {
  kind: 'spine' | 'loop';
  /** First and last node id of the arm (contiguous in working order). */
  first: number;
  last: number;
  /** Course angle of the arm (radians, counter-clockwise from 3 o'clock). */
  s: number;
  /** Radius of the arm's base and of its tip (chart units). */
  r0: number;
  r1: number;
  /** Spine chains (base → tip), the tip loop's chains, and the stitches worked back along the spine. */
  spine: number[];
  tip: number[];
}

export interface Bounds { minX: number; minY: number; maxX: number; maxY: number }

export interface ChartLayout {
  mode: 'radial' | 'rows';
  /**
   * Corner-to-corner tiles (c2c.ts): drawn as a grid of `w` × `h` tiles of `cell` units (n = the
   * longer side), x 0..w·cell, y −h·cell..0; per tile its cell's corner (x, y) and a stitch of it
   * (`node`, for its yarn colour).
   */
  /** A narrow edging worked crosswise in short rows (edging.ts): the number of scallops. */
  edging?: { units: number };
  /**
   * A closed 3-D piece (closing.ts): the note that it is not flat, and — when the rounds after the
   * widest only decrease — the closing half drawn as a second disc (its rounds have `center`).
   */
  closed?: {
    note: string; noteAt: Pt; disc?: { from: number; widest: number; center: Pt; r: number };
    /**
     * A piece that closes and widens again (a head and a body): its side view beside the chart — one
     * bar per round, first round at the top, as wide as its stitch count (`cx` the centre line; each
     * bar `half` units either side of it at `y`, `h` high), the silhouette of the stuffed piece.
     */
    profile?: { title: string; titleAt: Pt; cx: number; h: number; rows: { round: number; label: string; count: number; y: number; half: number }[] };
  };
  c2c?: { n: number; w: number; h: number; cell: number; tiles: { x: number; y: number; node: number }[] };
  /** mm per chart unit (= sc width of the parameter set). */
  unit: number;
  nodes: ChartNode[];
  spaces: ChartSpace[];
  rounds: ChartRound[];
  /** Centre ring (radial): magic ring or chain ring. */
  /** The first ring: a magic ring, a chain ring, or a padding ring (thread wound `wraps` times, notation.md 3.15). */
  ring?: { kind: 'magic' | 'chain' | 'padding'; r: number; space: number; wraps?: number };
  bounds: Bounds;
  /**
   * Shape beyond circles and rows: a polygon from the centre (n corners, rounds `from`… drawn as
   * polygons), a piece worked round a foundation chain (stadium), or a body in rows with a border
   * worked round it (`rect` = the body's rectangle, rounds `from`… are border rounds).
   */
  shape?: { kind: 'polygon'; n: number; from: number } | { kind: 'stadium'; from: number } | { kind: 'border'; from: number; rect: Pt[] };
  /**
   * A multi-piece pattern (spec/project.md): every piece laid out by the single-piece layout in its
   * own frame and placed on the page (assembly.ts). Node ids and round indices are global; nodes
   * and rounds are in page coordinates. Absent for a single-piece pattern.
   */
  project?: ChartAssembly;
  /**
   * Rows of a ripple (chevron): the rows are drawn as zigzags — every point of the rows layout moved
   * up by z(x), piecewise linear through (x[i], z[i]), constant beyond the ends (layout.ts
   * `waveZ`). Heights (`r`, `r0` of the rounds) are before the shear.
   */
  wave?: { x: number[]; z: number[] };
  /**
   * A mitred frame worked lengthwise (mitre.ts): the strip drawn turned round its rectangle, each
   * corner's wedge of increases opened out over its mitre, the two ends meeting at the fourth.
   * Points are page coordinates; the rounds' heights (`r`, `r0`) are the strip's.
   */
  mitre?: { corners: number };
}

/** Rigid placement of a piece's own layout on the page: chart units; `rot` radians, clockwise on the page (SVG rotate). */
export interface PiecePlacement { x: number; y: number; rot: number }

export interface ChartPieceSide {
  /** 1-based side number (core/project sides) */
  index: number;
  /** from its first corner to its second (working order), page coordinates */
  a: Pt;
  b: Pt;
  /** joined to side `toSide` of piece `to` */
  joined?: { to: number; toSide: number; method: string };
}

export interface ChartPiece {
  id: number;
  name: string;
  role: 'piece' | 'seam' | 'border';
  def?: string;
  /** 1-based position among the pieces (role 'piece') in working order */
  order: number;
  /** The piece's own chart (its `pieceGraph`, local ids and coordinates; a half / quarter motif redrawn as a fan). Shared between identical copies. */
  local?: ChartLayout;
  /** local → page */
  place: PiecePlacement;
  /** How the placement was found: the first piece, solved from a join, from `Piece.place`, or set aside (no join, no place). */
  placedBy: 'origin' | 'join' | 'place' | 'aside';
  /** The piece's outline (page coordinates, counter-clockwise on the page), a little outside its last round. */
  outline: Pt[];
  sides: ChartPieceSide[];
  /** circles: the 12 touch points (page coordinates) */
  points?: Pt[];
  center: Pt;
  bounds: Bounds;
  shape: 'polygon' | 'circle' | 'rows' | 'fan' | 'none';
  n: number;
  /** the piece's global rounds and nodes (inclusive; −1 when it has none) */
  firstRound: number;
  lastRound: number;
  firstNode: number;
  lastNode: number;
  /** Round outlines of the piece in local coordinates (the low-zoom glyph): global round index and path. */
  edges: { round: number; d: string }[];
}

/** A join stitch drawn on the seam line, with a tie to what it works into in the neighbour. */
export interface ChartJoinMark {
  /** the join node (global id) */
  id: number;
  /** the piece that made it and the piece it works into */
  piece: number;
  to: number;
  at: Pt;
  /** where it works into the neighbour (the tie's end) */
  target: Pt;
  kind: 'jayg' | 'point';
}

/** A joined side pair: the seam line between two pieces (join-as-you-go or a separate seam). */
export interface ChartSeamLine {
  a: number; sideA: number;
  b: number; sideB: number;
  /** ends of the seam line, page coordinates */
  p0: Pt; p1: Pt;
  method: string;
  /** the seam piece (separate-yarn seams) */
  seam?: number;
  /** the join / seam stitches on it (global ids) */
  nodes: number[];
}

export interface ChartAssembly {
  pieces: ChartPiece[];
  joins: ChartJoinMark[];
  seams: ChartSeamLine[];
  /** the assembly's outline (page coordinates) when the perimeter closes, else [] */
  outline: Pt[];
  /** Border rounds: the course of each round round the outline (page path) and its height above it. */
  border?: { piece: number; rounds: { round: number; h: number; d: string }[] };
  /** chart units per mm of `Piece.place` (from the solved placement) */
  placeScale: number;
  /** placement problems: inconsistent loops, pieces that disagree with their `place` */
  problems: string[];
}

export interface LayoutOptions {
  /** Minimum radial distance between the stitch tops of consecutive rounds (chart units). Default 0.8. */
  minRoundGap?: number;
  /** Fraction of a round's circumference symbols may fill before the radius is pushed out. Default 0.96. */
  fill?: number;
  /** Start angle of the rounds (radians, counter-clockwise from 3 o'clock). Default π/2 (12 o'clock). */
  startAngle?: number;
  /** Force a layout mode. Default: 'rows' if any round is a Row, else 'radial'. */
  mode?: 'radial' | 'rows';
  /** Lay closed rounds of an n-fold piece out exactly n-fold (core/symmetry). Default true. */
  symmetric?: boolean;
  /**
   * Polygons, stadiums and borders (frames.ts): cornered pieces from the centre drawn as polygons,
   * pieces worked round a foundation chain as stadiums, border rounds round a body in rows as
   * rounded rectangles. Default true; false draws every closed round as a circle / a row.
   */
  shapes?: boolean;
}
