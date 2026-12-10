/**
 * Edging / insertion designer — types (pure TS; no React/DOM).
 *
 * An edging or insertion is a strip worked lengthwise: a foundation chain the length of the edge,
 * then a few rows along it, every row a repeat of a short block across the length (method 1 of
 * docs/edging_designer.md). It is built from layers: a heading row on the foundation chain, body
 * rows, and — for an edging — a finishing row along one side; an insertion ends with a straight
 * row like its heading, so both its sides are straight.
 */
import type { Terms } from '../graph';

export type EdgingKind = 'edging' | 'insertion';
/** Row 1, worked into the foundation chain. */
export type HeadingKind = 'sc' | 'dc' | 'mesh' | 'arches';
export type BodyKind = 'solid' | 'mesh' | 'filet' | 'vstitch' | 'shells' | 'clusters' | 'popcorn' | 'arches' | 'shell-v' | 'ring-band';
export type EdgeKind = 'scallops' | 'picot-scallops' | 'shell-picot' | 'points' | 'fringe' | 'crab'
  | 'arch-fans' | 'graduated-fans' | 'picot-arches' | 'trefoil' | 'rings' | 'knot-loops' | 'roll-fans';
export type LayerKind = BodyKind | EdgeKind;

export type Height = 'sc' | 'hdc' | 'dc' | 'tr';
export type FiletMotif = 'diamond' | 'checks' | 'blocks';

/** Parameters of a layer; every key optional ('auto' = the repeat solver picks). */
export interface LayerParams {
  /** solid: the row's stitch; mesh / vstitch: dc or tr */
  st?: Height;
  /** shells: dc per shell (3 | 5 | 7); scallops: dc per fan (5 | 7 | 9) */
  size?: number;
  /** clusters: puff stitch or 3-dc cluster */
  cluster?: 'puff' | 'cl';
  /** clusters: chains between clusters (1 | 2) */
  gap?: number;
  /** popcorn: a popcorn every n stitches (4 | 6 | 8); fringe: a loop every n stitches (3 | 4 | 5) */
  every?: number;
  /** fringe: chains per loop */
  ch?: number;
  /** filet: the motif and its width in meshes */
  motif?: FiletMotif;
  meshes?: number;
  /** roll fans: wraps of each roll stitch */
  wraps?: number;
  /** rings: what covers each ring — 10 sc, or a clover of dc parted by picots */
  ring?: 'sc' | 'clover';
}

export interface Layer { kind: LayerKind; params?: LayerParams }

export type LengthSpec =
  | { mode: 'repeats'; repeats: number }
  | { mode: 'cm'; cm: number }
  /** round a square of this side, eased one repeat at each corner, ends joined */
  | { mode: 'square'; sideCm: number }
  /** round a rectangle (or a square) with mitred corners: whole repeats on every side, the corners
   *  increased row by row, the strip's two ends meeting at the fourth corner */
  | { mode: 'frame'; widthCm: number; heightCm: number };

/** A crosswise edging: a band of `size` repeats across, a fan worked into a chain loop at the end of
 *  every second row; its length grows two rows (one fan) per repeat. */
export type CrossBand = 'solid' | 'mesh' | 'vstitch';
export type CrossShape = 'fan' | 'graduated' | 'picot-point' | 'shell' | 'fan2';
export interface CrosswiseParams {
  band: CrossBand;
  /** across the band: dc (solid), meshes (mesh) or V-stitches (vstitch) */
  size: number;
  /** dc in each fan */
  fan: number;
  /** chains of the loop each fan is worked into */
  loop: number;
  /** picots in the fans */
  picots?: boolean;
  /** the free side's shape (default: a fan in a loop) */
  shape?: CrossShape;
}

export interface EdgingSpec {
  v: 1;
  kind: EdgingKind;
  title?: string;
  heading: HeadingKind;
  /** body rows, from the heading outward */
  body: Layer[];
  /** finishing row along the free side (edgings only) */
  edge?: Layer;
  /** insertions: the body rows are worked again in reverse after the middle row (default true) */
  mirror?: boolean;
  length: LengthSpec;
  terms?: Terms;
  /** the seed of a "surprise me" design */
  seed?: number;
  /** worked crosswise instead (short rows across the width; the heading, body and edge are not used) */
  crosswise?: CrosswiseParams;
  /** the "surprise me" version that drew it (absent: version 1) */
  seedVersion?: number;
  /**
   * The generator version that writes it (absent: 1). Version 1 is frozen: every design saved with
   * it opens unchanged. Version 2 (round 5) changes only mitred frames (Row 1 turns the corners, the
   * increases are sized from the foundation and the corner chain counts as a chain) and crosswise
   * frames (corners of mixed short-row wedges that turn a right angle, or a warning); every other
   * design writes the same text under both. Version 3 (generators v7) writes a cornered crosswise
   * frame's last row `M sc in each of next N row ends`; every other design as version 2.
   */
  gen?: number;
}

/** One item worked into a place, or made free. US stitch words. */
export type Item =
  /** `wraps`: a roll (bullion) stitch's wraps round the hook */
  | { st: StitchWord; n?: number; wraps?: number }
  /** knot stitches (Solomon's knots, notation 3.15) drawn out to `mm`: made in the air, not stitches */
  | { knot: number; n?: number }
  /** chains made in the group; `loop`: a loop off the edge (fringe), not on the row's course */
  | { ch: number; loop?: boolean }
  | { picot: number }
  /** a ring made mid-row on a chain stem and covered at once (notation 3.4/3.13 N1): "ch 8, sl st in
   *  6th ch from hook to form ring, 10 sc in ring, ch 2" — the stem, the ring, its cover, back down */
  | { ring: { stem: number; size: number; cover: Item[] } };
export type StitchWord = 'sc' | 'hdc' | 'dc' | 'tr' | 'dtr' | 'puff' | 'pc' | 'cl' | 'rsc' | 'roll';

/** An entry a row leaves for the next one to work into (working order). */
/** `ring`: a stitch covering a ring made mid-row — it counts in its row, and a later row passes over it (notation 3.4) */
export type Entry = { kind: 'st'; st: StitchWord; ring?: true } | { kind: 'sp'; len: number; loop?: boolean };

/** A row's operation on the row below: `col` is a working column of the row below. */
export type Op =
  | { kind: 'tch'; st: Height; counts: boolean; block?: number }
  | { kind: 'work'; col: number; items: Item[]; block?: number }
  | { kind: 'free'; items: Item[]; block?: number };

export type RowClass = 'flat' | 'ruffle' | 'cup';

export interface EdgingRow {
  number: number;
  /** the layer the row is made by ('heading' for Row 1) */
  layer: LayerKind | 'heading';
  /** a row inserted by the planner (a solid row a popcorn row needs) */
  auto?: boolean;
  /** the row's role */
  role: 'heading' | 'body' | 'edge' | 'closing';
  label: string;
  text: string;
  /** plain explanation for a crocheter */
  explain: string;
  stitches: number;
  spaces: number;
  /** row length check: course over the strip's length − 1 (chains span one stitch each) */
  e: number;
  class: RowClass;
  heightMm: number;
  /** abbreviation of the layer and its chosen parameters */
  summary: string;
  /** frame: the row's corner — its stitch and how many each side of the corner chain */
  corner?: { st: StitchWord; arms: number };
}

export interface EdgingStats {
  /** stitches per repeat (the repeat width, in foundation stitches) */
  repeatWidth: number;
  repeats: number;
  /** stitches of Row 1 */
  foundation: number;
  /** chains of the foundation chain */
  chains: number;
  rows: number;
  lengthMm: number;
  depthMm: number;
  repeatMm: number;
  yarnM: number;
  yarnG: number;
  yarnPerRepeatM: number;
  /** square mode: repeats along each side and eased at each corner */
  perSide?: number;
  /** frame: repeats along the width and along the height (each worked twice) */
  sides?: [number, number];
  /** an arch heading's repeat (4: ch-3 arches; 5 or 3 when fitted to the rows above) */
  headingPeriod?: number;
}

export interface EdgingResult {
  spec: EdgingSpec;
  text: string;
  pattern?: import('../graph').Pattern;
  rows: EdgingRow[];
  warnings: string[];
  notes: string[];
  stats: EdgingStats;
  diagnostics: { severity: string; code: string; message: string }[];
  /** the layer parameters the solver chose, per expanded row layer */
  chosen: { kind: LayerKind; params: LayerParams; period: number }[];
}
