/** What a design of stiffened lace on a form is, and what is worked out from it. */
import type { BallColor, Ink } from '../ball/types';
import type { Tier } from '../ball/model';
import type { Op } from '../generate/types';
import type { ParamSet } from '../params';
import type { FormSpec } from './shape';

export const SHAPES = ['bell', 'egg', 'icicle', 'tree', 'angel', 'lantern'] as const;
export type Shape = (typeof SHAPES)[number];

/**
 * What the lace carries through. From the balls (core/ball): star, leaves, fans, scales, puffs, wheel, pineapple, swirl, berries. Drawn for the
 * forms (ideas.ts): petals, web, diamonds, chequers, belt, arches, twist, ropes, ribs, tiers, garland.
 */
export const FORM_IDEAS = ['star', 'leaves', 'fans', 'scales', 'puffs', 'wheel', 'pineapple', 'swirl', 'berries',
  'boughs', 'petals', 'web', 'diamonds', 'chequers', 'belt', 'arches', 'twist', 'ropes', 'ribs', 'tiers', 'garland'] as const;
export type FormIdea = (typeof FORM_IDEAS)[number];
/** How the open edge is finished. */
export const EDGES = ['plain', 'loops', 'scallops', 'points', 'picots', 'fans', 'flounce'] as const;
export type Edge = (typeof EDGES)[number];

export interface FormDesign {
  title: string;
  shape: Shape;
  /** The size of the form, mm (shape.ts says what each kind needs). An egg: the whole egg. */
  size: { wide?: number; high?: number; tip?: number; ball?: number; around?: number };
  idea: FormIdea;
  /** Which of the idea's forms. */
  form?: number;
  /** Repeats round. */
  order: number;
  edge: Edge;
  /** Rounds of wider loops before the edge, which make it flare. */
  flare?: number;
  threadId: string; hookMm?: number;
  color: BallColor; second?: BallColor;
  /** The seed of a drawn design. */
  seed?: number;
}

/** A round as it is written: `text` without its label and count. */
export interface FormRound { n: number; ops: Op[]; tier?: Tier; text: string; counted: string; count: number; ink?: Ink; /** notes before it */ before?: string[]; /** past the foot of the form */ edge?: boolean; /** a flounce begins here, in a round worked long before */ flounce?: boolean }
export interface FormPiece {
  /** Its name in the pattern; none: the pattern is this one piece. */
  name?: string;
  spec: FormSpec;
  rounds: FormRound[];
  /** Laid on its form (core/sim/onForm): the size it fits, as a share of the one asked for; rounds by their numbers. */
  size: number; /** how much too far its last round is drawn down to the foot, mm (a sleeve: how much of the height asked for is missing) */ tug?: number; /** a sleeve: how much of the height of its jar it covers, mm */ tall?: number; narrow: number[]; full: number[]; /** right at a limit: not named, but another draft is taken where there is one */ atLimit?: number[]; worst: number; flare?: number;
}
export interface FormPlan {
  design: FormDesign; params: ParamSet;
  pieces: FormPiece[];
  stitches: number; threadM: number; secondM?: number;
  warnings: string[];
  text: string;
}
export class FormError extends Error {}
