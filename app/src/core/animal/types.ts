/** What an animal is made of, and what is worked out from it. */
import type { Gauge } from '../amigurumi';
import type { LeftOut } from './choices';
import type { ParamSet } from '../params';

export const SPECIES = ['bear', 'bunny', 'cat', 'dog', 'fox', 'pig', 'mouse', 'elephant', 'sheep', 'frog', 'dragon', 'turtle', 'penguin', 'duck', 'octopus', 'whale'] as const;
export type Species = (typeof SPECIES)[number];

/**
 * How the finished animal holds itself. sitting: upright, legs to the front; standing: upright on its legs or on its seat;
 * fours: on four legs; low: a round body close to the ground (turtle, whale); arms: on eight arms (octopus).
 */
export const POSTURES = ['sitting', 'standing', 'fours', 'low', 'arms'] as const;
export type Posture = (typeof POSTURES)[number];

export const EARS = ['none', 'round', 'pointed', 'long', 'floppy', 'big', 'side'] as const;
export const MUZZLES = ['none', 'round', 'pointed', 'snout', 'beak', 'bill', 'trunk'] as const;
export const ARMS = ['none', 'arms', 'wings', 'flippers'] as const;
export const LEGS = ['none', 'legs', 'feet'] as const;
export const TAILS = ['none', 'ball', 'long', 'thin', 'bushy', 'thick', 'curl', 'stub', 'fluke'] as const;
export const EXTRAS = ['belly', 'cheeks', 'whiskers', 'innerears', 'horns', 'spikes', 'wings', 'eyebumps', 'eyepatches', 'wool', 'tusks', 'spout'] as const;
export type EarKind = (typeof EARS)[number];
export type MuzzleKind = (typeof MUZZLES)[number];
export type ArmKind = (typeof ARMS)[number];
/** `eight` and `shell` are not offered for an animal of one kind: only a baby of two kinds (`Cross`) has them where they do not belong. */
export type LegKind = (typeof LEGS)[number] | 'eight';
export type TailKind = (typeof TAILS)[number];
export type Extra = (typeof EXTRAS)[number] | 'shell';

/** The parts a baby can have from one parent or the other (core/breed). */
export const PARTS = ['head', 'body', 'ears', 'muzzle', 'arms', 'legs', 'tail'] as const;
export type Part = (typeof PARTS)[number];
/**
 * A baby of two kinds: whose each part is. It brings its measures and its markings along, and what only one kind has on its own (eight arms, a
 * shell, a tail fin, a water spout, ears on an octopus) may be there. `species` is the kind the body comes from.
 */
export interface Cross {
  parts: Record<Part, Species>;
  /** parts worked in the colour `dark` (the other parent's) where they would be in the main one */
  second?: Part[];
}

/** What each yarn is for. Only the ones a design uses are listed in the pattern. */
export const ROLES = ['main', 'light', 'dark', 'accent', 'blush', 'thread'] as const;
export type Role = (typeof ROLES)[number];
export interface Colour { name: string; hex: string }

/** Sizes against the species' own: 1 is as it comes. */
export interface Proportions { head: number; body: number; ears: number; muzzle: number; arms: number; legs: number; tail: number; eyes: number }

export interface AnimalDesign {
  title: string;
  species: Species;
  /** a baby of two kinds */
  cross?: Cross;
  /** Height as it sits or stands, to the top of the head: ears, horns and a raised tail not counted. */
  sizeCm: number;
  yarnId: string;
  hookMm?: number;
  /** The person's own gauge in sc. */
  gauge?: Gauge;
  posture: Posture;
  /** Head and body worked as one piece (sitting and standing animals). */
  onePiece?: boolean;
  ears: EarKind;
  muzzle: MuzzleKind;
  arms: ArmKind;
  legs: LegKind;
  /** with `legs: feet`. flat (the usual): pressed and lying on the table like a duck's; round: little stuffed ones. */
  feet?: 'flat' | 'round';
  tail: TailKind;
  extras: Extra[];
  /** with the extra `wings`: how large they are; large is the usual. */
  wingSize?: 'small' | 'large';
  proportions: Proportions;
  /** safety: plastic eyes with a washer; stitched: embroidered, for a child under 3. */
  eyes: 'safety' | 'stitched';
  colours: Record<Role, Colour>;
}

export interface PieceRound { count: number; text: string; role: Role }
export interface PieceDef {
  name: string;
  rounds: PieceRound[];
  /** what is written before its first round */
  before: string[];
  /** … before a round (1-based) */
  notes?: Record<number, string[]>;
  /** pressed flat or laid flat: takes no stuffing */
  flat: boolean;
  /** … after its last round */
  after?: string[];
}
/** A line of the sewing up, with what is said before it. */
export interface SewLine { say?: string[]; text: string }

export interface AnimalPlan {
  design: AnimalDesign;
  params: ParamSet;
  gauge: Gauge;
  measured: boolean;
  defs: PieceDef[];
  /** the pieces made: name, definition */
  makes: { name: string; def: string }[];
  sewing: SewLine[];
  /** expected height, stuffed firmly (cm) */
  heightCm: number;
  stitches: number;
  /** what is left out or comes out differently, each with the choice that caused it */
  notes: LeftOut[];
  warnings: string[];
  text: string;
}
export class AnimalError extends Error {}
