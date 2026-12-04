/**
 * CONTRACT — the shape of a designed motif, shared by the motif generator (core/motif), the
 * layout planner (core/motif/layout) and the UI. Additive changes only: two agents build against
 * this file in parallel.
 */
import type { Pattern } from '../graph';

/** Outline of the finished motif. `circle` has no sides or corners. */
export type MotifShapeKind = 'triangle' | 'square' | 'pentagon' | 'hexagon' | 'octagon' | 'circle';

export const SIDES_OF: Record<MotifShapeKind, number> = { triangle: 3, square: 4, pentagon: 5, hexagon: 6, octagon: 8, circle: 0 };

/** What a neighbouring motif (or a join, or a border) meets: the last round, per side. */
export interface MotifEdge {
  /** Number of sides (0 for a circle). */
  sides: number;
  /** Stitch-counting nodes along ONE side of the last round, corners excluded. For a circle: the whole round. */
  stitchesPerSide: number;
  /** What sits at each corner of the last round. */
  cornerKind: 'ch-sp' | 'stitch' | 'none';
  /** Chains in the corner space when cornerKind is 'ch-sp'. */
  cornerChains?: number;
  /** Stitch type of the last round's side stitches (US id: sc, hdc, dc…). */
  stitch: string;
  /** Blocked geometry in mm for the chosen yarn/hook: side length, centre-to-side, centre-to-corner. For a circle sideMm = circumference, apothemMm = circumradiusMm = radius. */
  sideMm: number;
  apothemMm: number;
  circumradiusMm: number;
  /**
   * ADDED (motif generator) — half / quarter motifs only: the outline's sides in working order,
   * each a full edge (joins to a whole motif stitch for stitch: `stitches` equals the parent's
   * stitchesPerSide) or the straight cut edge (row ends; `stitches` = rows along it).
   */
  parts?: {
    kind: 'full' | 'cut'; stitches: number; lengthMm: number;
    /**
     * ADDED — direction of this side's outward normal in the motif's own frame, degrees, in the
     * layout convention (vertex k at 90° + 180°/n + k·360°/n, y down): a half keeps vertices
     * 0…n/2 (full sides 0…n/2−1, the cut from vertex n/2 back to vertex 0); a quarter square keeps
     * the centre and vertices 0, 1 (cut centre→vertex 0, full side 0, cut vertex 1→centre).
     */
    angleDeg?: number;
  }[];
  /** ADDED — the last round has chain spaces along its sides (a granny-style edge: join group to group / into the spaces). */
  hasChainSpaces?: boolean;
  /** ADDED — chain spaces along ONE side of the last round (corner spaces excluded). */
  spacesPerSide?: number;
  /** ADDED — the last round's (or row's) instruction line, as written in `text` ("Rnd 5: …"). */
  lastRoundText?: string;
}

/** One round as a coloured band, for schematic previews (centre outward). */
export interface MotifBand {
  /** Index into pattern.graph.rounds. */
  round: number;
  label: string;
  /** Key into MotifDesign.colors — the colour the round starts in (equal to the graph's colorOf of its first node). */
  colorKey: string;
  /** Band extent, as distance from the centre to the band's inner / outer edge measured to the SIDE (apothem), mm. */
  rInner: number;
  rOuter: number;
  /** Outline of this band's outer edge. A motif can go from circle rounds to polygon rounds. */
  outline: 'circle' | 'polygon';
  /** Rough look, for texture hints in previews. */
  texture: 'solid' | 'lace' | 'cluster' | 'petal' | 'mesh' | 'ridge';
  /** ADDED — the round's (row's) layer kind (core/motif LAYERS key: 'granny', 'solid', 'moss', 'vstitch'…). */
  kind?: string;
  /** ADDED — stitch-counting nodes of the round (row). */
  stitches?: number;
}

export interface MotifColor { key: string; name: string; hex: string }

export interface MotifDesign {
  /** Stable id once saved. */
  id?: string;
  title: string;
  shape: MotifShapeKind;
  /** The notation text (compiles with zero errors/warnings). Colour changes are part of the graph ("Rnd 3 (B):", notation.md 3.10). */
  text: string;
  /** Compiled pattern (always present for a generated motif). */
  pattern?: Pattern;
  edge: MotifEdge;
  bands: MotifBand[];
  colors: MotifColor[];
  /** Net yarn per colour key for ONE motif, metres (from core/yarn, before allowance). */
  yarnByColor: Record<string, number>;
  /** Total stitches and chains in one motif. */
  stitches: number;
  /** True when every round passes the shape check (circle rule, then polygon rule). */
  flat: boolean;
  warnings: string[];
  /** Id of the stitch_params set the geometry was computed with. */
  paramsId: string;
  /** Generator input, opaque to consumers, so a saved motif can be re-opened and edited. */
  spec?: unknown;
  seed?: number;
  /** ADDED — 'whole' (default when absent), or a half / quarter motif for straightening a layout's edges (worked in rows). */
  part?: 'whole' | 'half' | 'quarter';
  /** ADDED — half / quarter motifs: id or title of the motif they are cut from. */
  parentTitle?: string;
  /** ADDED — per round, centre outward (index = pattern.graph.rounds index): what it is and how it checks. */
  rounds?: MotifRoundInfo[];
  /** ADDED — saved motifs: when stored (ms since epoch). */
  savedAt?: number;
}

/** ADDED — one round of a generated motif, for layer lists and previews. */
export interface MotifRoundInfo {
  index: number;
  /** Layer kind (core/motif LAYERS key), e.g. 'granny', 'solid', 'ring'. */
  kind: string;
  stage: 'centre' | 'shape' | 'body' | 'edge';
  /** Index into the spec's layers; −1 for a round the generator added. */
  source: number;
  auto?: boolean;
  autoReason?: string;
  params: Record<string, number | string>;
  colorKey: string;
  /** The round's notation line ("Rnd 3: …"). */
  text: string;
  class: 'flat' | 'cup' | 'ruffle' | 'n/a';
  /** Nominal excess against the rule that judged it (polygon or circle). */
  e: number;
  /** Flat only with loose chain loops. */
  loose: boolean;
  message: string;
  shape: 'circle' | 'polygon';
  stitches: number;
  /** Across (flat to flat) after this round, mm. */
  acrossMm: number;
  /** Stitches per side after this round (polygon rounds; [total] for circle rounds). */
  perSide: number[];
}

/** Same design, different colours: maps each of the design's colour keys to a colour. */
export interface MotifColorway { id: string; name: string; colors: Record<string, MotifColor> }
