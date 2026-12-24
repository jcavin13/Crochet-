/** What a lace ball design is, and what is worked out from it. */
import type { Op } from '../generate/types';
import type { ParamSet } from '../params';
import type { Tier } from './model';

/**
 * Two halves, the second joined to the first in its last round; one piece from pole to pole, in joined rounds; or one
 * unbroken spiral from pole to pole.
 */
export type Construction = 'halves' | 'one-piece' | 'spiral';
export const CONSTRUCTIONS: readonly Construction[] = ['halves', 'one-piece', 'spiral'];
/** The idea a ball carries through. */
export const IDEAS = ['star', 'leaves', 'pineapple', 'swirl', 'fans', 'puffs', 'wheel', 'scales', 'net', 'ribbon',
  // the second set: figures.ts, stripes.ts, beads.ts
  'web', 'lotus', 'argyle', 'chequers', 'belt', 'firs', 'drops', 'stripes', 'berries', 'ropes'] as const;
export type Idea = (typeof IDEAS)[number];
/** The ideas that came later. */
export const SECOND_SET: readonly Idea[] = IDEAS.slice(IDEAS.indexOf('web'));
/** The ways each idea can be worked. */
export const WAYS: Readonly<Record<Idea, readonly Construction[]>> = {
  star: ['halves', 'one-piece'], leaves: ['one-piece', 'halves'], pineapple: ['halves'], swirl: ['one-piece', 'halves'], fans: ['one-piece', 'halves'],
  puffs: ['halves'], wheel: ['halves'], scales: ['halves', 'one-piece'], net: ['spiral'], ribbon: ['spiral'],
  web: ['one-piece'], lotus: ['one-piece'], argyle: ['one-piece'], chequers: ['one-piece'], belt: ['one-piece'], firs: ['one-piece'], drops: ['one-piece'], stripes: ['one-piece'],
  berries: ['halves'], ropes: ['one-piece'],
};
/**
 * Ideas that need a ball of some size to have room, and those that do not reach round a very large one; the others can be made in
 * every size. In cotton no. 10: with a thicker thread all of it grows as the stitches do (`leastOf`, `mostOf` in choices.ts).
 */
export const LEAST_CM: Readonly<Partial<Record<Idea, number>>> = { pineapple: 8 };
export const MOST_CM: Readonly<Partial<Record<Idea, number>>> = { puffs: 10 };
/** The part of a ball a round belongs to, from the pole out. */
export type Zone = 'pole' | 'middle' | 'equator' | 'lower middle' | 'lower pole';

/** Ideas with plain rounds of net, which can carry picots. */
export const PICOTS: readonly Idea[] = ['star', 'puffs'];
/** The forms of an idea (`form`), in the words of the page. */
export const FORMS: Readonly<Partial<Record<Idea, readonly string[]>>> = {
  leaves: ['Even bands', 'Bands that swell in the middle'], swirl: ['Narrow bands', 'Broad bands'], fans: ['Close shells', 'Open shells'],
  puffs: ['Puffs', 'Clusters'], wheel: ['Straight spokes', 'Spokes in pairs', 'Spokes in threes'], scales: ['Close fans', 'Airy fans'], ribbon: ['Groups of three', 'Shells of five'],
  web: ['A plain web', 'Dew on the web'], lotus: ['Broad petals', 'Slim petals'], argyle: ['Diamonds apart', 'Diamonds close together'], belt: ['Hearts', 'Bells', 'Baubles'],
  stripes: ['Winding stripes', 'Straight stripes', 'Zigzag stripes'], berries: ['Puffs', 'Clusters'], ropes: ['Ropes that wind', 'Ropes that zigzag'],
};
/** Ideas that can be worked in two colours (`second`): the rounds, or the stripes, take turns. */
export const TWO_COLOURS: readonly Idea[] = ['stripes', 'scales', 'belt', 'firs', 'web', 'berries'];

/** A thread: the first colour or the second. */
export type Ink = 'A' | 'B';
export interface BallColor { name: string; hex: string }

export interface BallDesign {
  title: string;
  /** Stitch sizes of a thread (spec/stitch_params.json). */
  threadId: string;
  hookMm?: number;
  /** Diameter wanted, cm. */
  diameterCm: number;
  /** Repeats round the ball, 6 to 12; in a spiral the loops of one turn, 14 to 20. */
  order: number;
  construction: Construction;
  idea: Idea;
  /** Which of the idea's forms: a whole number, each idea has its own. */
  form?: number;
  /** Little picots on the plain rounds of the net (ideas in PICOTS). */
  picots?: boolean;
  color: BallColor;
  /** A second colour (ideas in TWO_COLOURS; the others take no notice of it). */
  second?: BallColor;
  /** The seed of a drawn design. */
  seed?: number;
}

export interface BallRound {
  /** Number within its piece, from 1. */
  n: number;
  zone: Zone;
  /** The colour it is worked in, in a ball of two; a round of stripes is begun in it. */
  ink?: Ink;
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

/** A link stretched by more than this share stands out: the ideas stay below 0.4, wherever they lie well. A guess, no thread was measured. */
export const STRAINED = 0.4;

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
  /** What of it is the second colour's. */
  secondM?: number;
  /** What the lace does on the balloon it fits (core/sim/onBall); not there in a sketch. Rounds by their number within the piece. */
  balloon?: {
    /** the lace begins to be taut; a round begins to be stretched too far (null: never below the size said) */
    fromCm: number; toCm: number | null;
    /** the most stretched link, as a share */
    worst: number;
    /** the round it is in, when that is much more than anywhere else (STRAINED); such a place shows, and may give */
    strained?: number;
    narrow: number[]; full: number[];
    /** rounds right at a limit, neither well inside nor to be named */
    atLimit?: number[];
    /** mean stretch of every round of the piece */
    stretch: number[];
  };
  /** Things to know before starting, in plain words. */
  warnings: string[];
  text: string;
}

export class BallError extends Error {}
