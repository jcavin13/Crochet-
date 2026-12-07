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
  // design elements, round three: a tall-stitch cross from the ring (Kerzman's No. I Square)
  | 'cross-start'
  // generator 3: a flower of popcorns, clusters, puffs or bobbles in the ring, its spaces the corners
  | 'flower-start'
  // round four: tall spokes from the ring (vintage wheels, catalogue #33 / principle P11)
  | 'wheel-start'
  // round four: circle to square in one round (#25), block-and-bar rounds and deep fan borders (#28)
  | 'bridge' | 'block-bar' | 'edge-fans'
  // polygon body
  | 'granny' | 'solid' | 'ridge' | 'crunch' | 'moss' | 'mesh' | 'vstitch' | 'shells' | 'cluster-row' | 'puff-row' | 'bobble-row' | 'lace'
  // round three: turned ridge / plain rounds, mesh borders with wide corners, popcorn rows with popcorn corners
  | 'turned' | 'mesh-border' | 'popcorn-row'
  // edge (last round; also used round a circle)
  | 'edge' | 'edge-granny' | 'edge-picot' | 'edge-shell' | 'edge-crab'
  // round three: a loop fringe and picot scallops (the doily designer's elements)
  | 'edge-fringe' | 'edge-scallop';

/** A start that makes the corners in the ring (round 1 is already the polygon). */
export const isRingStart = (k: LayerKind | string) => k === 'granny-start' || k === 'solid-start' || k === 'cross-start' || k === 'flower-start' || k === 'wheel-start';
/** A ring start whose corners are chain spaces (the polygon's corners start as spaces, granny-like). */
export const isSpaceStart = (k: LayerKind | string) => k === 'granny-start' || k === 'cross-start' || k === 'flower-start' || k === 'wheel-start';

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
  /**
   * Generator version (absent = 1, every design saved before it): 2 works an octagon's granny rounds
   * like a real granny (issue M10) — chains between the groups, so every group of the next round goes
   * into a space, and the plain round of the alternate-round scheme keeps the corner a space by
   * splitting its group round the corner chain (`(dc, ch 2, dc)` in the corner sp). Saved designs
   * without it are made exactly as before. 3 adds planner lookahead (issue M14): when a round of the
   * plan cannot lie flat, the rounds just before it are tried with their other parameter choices and
   * the plan that lies flat (or comes closest) is kept; everything generator 2 does is kept.
   */
  gen?: 2 | 3;
}

export const DEFAULT_REPEATS: Record<MotifShapeKind, number> = { triangle: 6, square: 8, pentagon: 10, hexagon: 12, octagon: 8, circle: 12 };
