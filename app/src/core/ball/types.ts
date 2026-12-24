/** What a lace ball design is, and what is worked out from it. */
import type { Op } from '../generate/types';
import type { ParamSet } from '../params';
import type { Tier } from './model';

/** Two halves, the second joined to the first in its last round; or one piece from pole to pole. */
export type Construction = 'halves' | 'one-piece';
/** The idea a ball carries through. */
export const IDEAS = ['star', 'leaves', 'pineapple', 'swirl', 'fans', 'puffs', 'wheel', 'scales'] as const;
export type Idea = (typeof IDEAS)[number];
/** The part of a ball a round belongs to, from the pole out. */
export type Zone = 'pole' | 'middle' | 'equator' | 'lower middle' | 'lower pole';

export interface BallColor { name: string; hex: string }

export interface BallDesign {
  title: string;
  /** Stitch sizes of a thread (spec/stitch_params.json). */
  threadId: string;
  hookMm?: number;
  /** Diameter wanted, cm. */
  diameterCm: number;
  /** Repeats round the ball, 6 to 12. */
  order: number;
  construction: Construction;
  idea: Idea;
  /** Which of the idea's forms: a whole number, each idea has its own. */
  form?: number;
  /** Little picots where the idea has room for them. */
  picots?: boolean;
  color: BallColor;
  /** The seed of a drawn design. */
  seed?: number;
}

export interface BallRound {
  /** Number within its piece, from 1. */
  n: number;
  zone: Zone;
  /** One repeat. */
  ops: Op[];
  /** What it was laid on, and how it lies. */
  tier: Tier;
  /** Stitches of the round, without chains. */
  count: number;
  /** Instructions without label and count. */
  text: string;
  /** The count at the end of the round, in brackets. */
  counted: string;
}

export interface BallPlan {
  design: BallDesign;
  params: ParamSet;
  /** Rounds of the half, or of the whole ball. */
  rounds: BallRound[];
  /** Stitches of the whole ball, chains included. */
  stitches: number;
  /** Diameter of the finished ball: the size to blow the balloon up to. */
  finishedCm: number;
  offPct: number;
  threadM: number;
  /** Things to know before starting, in plain words. */
  warnings: string[];
  text: string;
}

export class BallError extends Error {}
