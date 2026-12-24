/** What a hat design is, and what is worked out from it. */
import type { AmiStitch } from '../amigurumi';
import type { Gauge } from '../amigurumi';
import type { ParamSet } from '../params';
import type { Fit, SizeId } from './sizes';

export type HatStitch = AmiStitch;
/** Where the crown's increases stand: shifted every round (round), or in lines that run straight out or turn. */
export type CrownKind = 'round' | 'star' | 'spiral';
export type BrimKind = 'plain' | 'rib' | 'folded' | 'rolled' | 'bucket' | 'sun';
export const TEXTURE_KINDS = ['bobbles', 'puffs', 'lines', 'ribs', 'basket'] as const;
export type TextureKind = (typeof TEXTURE_KINDS)[number];

export interface HatColor { key: string; name: string; hex: string }

export interface TextureBand {
  kind: TextureKind;
  /** Where on the sides: 0 right under the crown, 1 right above the brim. */
  at: number;
  /** Rows of puffs or bobbles, rounds of raised lines or ribs, rows of basket blocks. */
  rows: number;
  /** Puffs and bobbles: in every second stitch, not every third or fourth. */
  close?: boolean;
  color?: string;
}
/** A stripe on the sides, `rounds` rounds deep; `at` as for a texture band. */
export interface Stripe { color: string; at: number; rounds: number }

export interface HatDesign {
  title: string;
  size: SizeId;
  /** The person's own measurement; wins over the named size. */
  headCm?: number;
  /** Centre of the crown to the lower edge as worn (cm); for a brimmed hat, to where the brim begins. */
  lengthCm?: number;
  fit: Fit;
  /** The person's own ease, percent smaller than the head; wins over the fit. */
  easePct?: number;
  /** Stitch sizes of a yarn (spec/stitch_params.json). */
  yarnId: string;
  hookMm?: number;
  /** The person's own gauge, measured in `stitch`. */
  gauge?: Gauge;
  stitch: HatStitch;
  crown: CrownKind;
  brim: BrimKind;
  /** Rib of 1 front, 1 back, or 2 and 2. */
  rib?: 1 | 2;
  /** Depth of the brim as a share of the usual depth (1). */
  brimDepth?: number;
  colors: HatColor[];
  /** Colour of the brim (default: the first). */
  brimColor?: string;
  stripes?: Stripe[];
  /** Colours taken in turn, so many rounds each, from the first round of the sides (or of the crown) down to the brim. */
  repeat?: { colors: string[]; rounds: number[]; from: 'crown' | 'sides' };
  textures?: TextureBand[];
  /** Earflaps, on a plain edge or a rib. */
  flaps?: FlapDesign;
}

export interface FlapDesign {
  /** Width and depth against the usual ones (1). */
  width?: number;
  depth?: number;
  /** Colour of the flaps and their ties (default: that of the edge). */
  color?: string;
  /** Ties from the tips; grown heads only (`tiesAllowed`). */
  ties?: boolean;
}

export interface FlapPlan {
  stitch: AmiStitch;
  /** Stitches along the edge, and in every row from there to the tip. */
  stitches: number;
  counts: number[];
  /** Stitches of the hat's edge left free: from the centre back to a flap, and between the flaps at the front. */
  back: number;
  front: number;
  /** Stitches of the last round before the right and the left flap, counted from the centre back. */
  at: [number, number];
  /** The round of the hat they are worked into. */
  last: number;
  color?: string;
  /** Chains of a tie; 0: none. */
  ties: number;
  widthCm: number;
  depthCm: number;
  tipCm: number;
  backCm: number;
  frontCm: number;
  rowMm: number;
}

export type HatPart = 'crown' | 'sides' | 'gather' | 'brim';

export interface HatRound {
  n: number;
  part: HatPart;
  count: number;
  /** How far the round takes the fabric on (mm). */
  height: number;
  /** Instructions without label, colour and count. */
  text: string;
  /** Colour worked in; undefined for a hat of one colour. */
  color?: string;
  /** Comment lines before it. */
  before?: string[];
  /** Crown and brim: stitches added over the round before. */
  added?: number;
  /** Crown with lines of increases: where they stand, in turns round the hat (0 to 1). */
  lines?: number[];
  /** Crown: worked at the rate of a flat circle. */
  flat?: boolean;
}

export interface HatPlan {
  design: HatDesign;
  /** Stitch sizes used: the yarn's, or worked out from the person's gauge. */
  params: ParamSet;
  gauge: Gauge;
  /** The gauge was measured by the person. */
  measured: boolean;
  headCm: number;
  easePct: number;
  /** Stitches a flat circle adds in a round at this gauge. */
  flatRate: number;
  /** Stitches of the band that sits round the head, and of the sides (more in a slouchy hat). */
  stitches: number;
  sideStitches: number;
  joined: boolean;
  rounds: HatRound[];
  target: { circumferenceCm: number; lengthCm: number };
  finished: {
    /** Round the band, laid flat and not stretched. */
    circumferenceCm: number;
    sidesCm: number;
    /** Centre of the crown to the lower edge as worn, or to where a brim begins. */
    lengthCm: number;
    crownDiameterCm: number;
    /** Rolled up, folded up or standing out: the depth seen. */
    brimCm: number;
  };
  flaps?: FlapPlan;
  /** How far the finished hat is from what was asked, percent. */
  off: { circumferencePct: number; lengthPct: number };
  /** Things the person should know before starting, in plain words. */
  warnings: string[];
  text: string;
}

export class HatError extends Error {}
