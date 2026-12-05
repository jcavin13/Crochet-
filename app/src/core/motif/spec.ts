/**
 * Generator input for one motif: the shape, the repeats of the centre, a stack of layers (one round
 * each, centre outward), an optional edge target and a colour plan. Parameters left out of a
 * layer's `params` are solved (flatness first, then style).
 */
import type { MotifColor, MotifShapeKind } from './types';

export type Height = 'sc' | 'hdc' | 'dc' | 'tr';

/** Where a layer sits in the motif: the round centre, the round that makes the corners, the cornered body, the edge. */
export type Stage = 'centre' | 'shape' | 'body' | 'edge';

export type LayerKind =
  // centre: circle rounds with m-fold symmetry (the doily motif library)
  | 'ring' | 'band' | 'spokes' | 'wheel' | 'clusters' | 'bobbles' | 'puffs' | 'popcorns' | 'petals' | 'loops' | 'starburst' | 'flower'
  // centre layers of several rounds (notation 3.13: worked into earlier rounds, the other side of chains)
  | 'rose' | 'leaves'
  // shaping: circle → polygon, or a polygon straight from the ring
  | 'granny-start' | 'solid-start' | 'shape-granny' | 'shape-graded' | 'shape-pins' | 'shape-clusters'
  // polygon body
  | 'granny' | 'solid' | 'ridge' | 'crunch' | 'moss' | 'mesh' | 'vstitch' | 'shells' | 'cluster-row' | 'puff-row' | 'bobble-row' | 'lace'
  // edge (last round; also used round a circle)
  | 'edge' | 'edge-granny' | 'edge-picot' | 'edge-shell' | 'edge-crab';

export type ParamValue = number | string;
export type LayerParams = Record<string, ParamValue>;

export interface MotifLayer {
  kind: LayerKind;
  /** Pinned parameters; anything absent is solved. */
  params?: LayerParams;
  /** Colour key for this round (overrides the colour plan). */
  color?: string;
  /** Numbers frozen: "re-solve all" leaves the layer alone. */
  locked?: boolean;
}

export type ColorPlanKind = 'single' | 'each' | 'centre-rings-edge' | 'random' | 'gradient';
export interface ColorPlan { kind: ColorPlanKind; seed?: number }

export interface EdgeTarget {
  /** Stitches along one side of the last round (corners excluded). */
  stitchesPerSide?: number;
  /** Length of one side, mm. */
  sideMm?: number;
  /** Across flat to flat (circle: diameter), mm. */
  acrossMm?: number;
}

export interface MotifSpec {
  v: 1;
  shape: MotifShapeKind;
  /** Repeats round the centre (m); must be a multiple of the number of sides. Default: per shape. */
  repeats?: number;
  layers: MotifLayer[];
  target?: EdgeTarget;
  /** Colours: palette (keys A, B, …) and how rounds are coloured. */
  palette?: MotifColor[];
  colorPlan?: ColorPlan;
  /** Stitch heights the solver may use where a height is on auto. */
  heights?: Height[];
  /** 0 solid … 1 lacy: tie-breaker between flat choices. */
  lacy?: number;
  terms?: 'US' | 'UK';
  title?: string;
  seed?: number;
}

export const DEFAULT_REPEATS: Record<MotifShapeKind, number> = { triangle: 6, square: 8, pentagon: 10, hexagon: 12, octagon: 8, circle: 12 };
