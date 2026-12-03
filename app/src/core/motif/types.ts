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
}

/** One round as a coloured band, for schematic previews (centre outward). */
export interface MotifBand {
  /** Index into pattern.graph.rounds. */
  round: number;
  label: string;
  /** Key into MotifDesign.colors. */
  colorKey: string;
  /** Band extent, as distance from the centre to the band's inner / outer edge measured to the SIDE (apothem), mm. */
  rInner: number;
  rOuter: number;
  /** Outline of this band's outer edge. A motif can go from circle rounds to polygon rounds. */
  outline: 'circle' | 'polygon';
  /** Rough look, for texture hints in previews. */
  texture: 'solid' | 'lace' | 'cluster' | 'petal' | 'mesh' | 'ridge';
}

export interface MotifColor { key: string; name: string; hex: string }

export interface MotifDesign {
  /** Stable id once saved. */
  id?: string;
  title: string;
  shape: MotifShapeKind;
  /** The notation text (compiles with zero errors/warnings). Colour changes are annotations, not graph. */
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
}

/** Same design, different colours: maps each of the design's colour keys to a colour. */
export interface MotifColorway { id: string; name: string; colors: Record<string, MotifColor> }
