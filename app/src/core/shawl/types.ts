/** What a lace shawl is, and what is worked out from it. */
import type { FlatVerdict } from '../sim/blockflat';
import type { Shawl, ShawlPins } from '../sim/shawl';
import type { YarnEstimate } from '../yarn';
import type { Pattern } from '../graph';
import type { RowText } from './rows';
import type { Border } from './border';

/** All three begin in the middle of the long edge and are worked to and fro. */
export const SHAPES = ['triangle', 'half circle', 'crescent'] as const;
export type Shape = (typeof SHAPES)[number];

/** What fills it. */
export const IDEAS = ['net', 'clusters', 'bands', 'diamonds', 'leaves', 'steps', 'star', 'pineapples'] as const;
export type Idea = (typeof IDEAS)[number];
/** The shapes each idea can be worked in, and how many variants it has there. */
export const FORMS: Readonly<Record<Idea, Readonly<Partial<Record<Shape, number>>>>> = {
  net: { triangle: 1, 'half circle': 1, crescent: 1 }, clusters: { triangle: 1, 'half circle': 1, crescent: 1 }, bands: { triangle: 2, 'half circle': 2, crescent: 2 },
  diamonds: { triangle: 2, 'half circle': 2, crescent: 2 }, leaves: { triangle: 1 }, steps: { triangle: 2 }, star: { triangle: 1 }, pineapples: { 'half circle': 1 },
};

/** The yarns: the stitch sizes come from spec/stitch_params.json and are estimates, for lace worked on a large hook and pinned out. */
export const YARNS = [
  { id: 'lace', name: 'Lace', params: 'lace-0_3.5mm' }, { id: 'fingering', name: 'Fingering', params: 'fingering-1_4.0mm' },
  { id: 'dk', name: 'DK', params: 'dk-3_4.0mm' }, { id: 'worsted', name: 'Worsted', params: 'worsted-4_5.0mm' },
] as const;
export type YarnId = (typeof YARNS)[number]['id'];

/** From tip to tip when pinned out, cm. A half circle is as deep as half its width, so it is asked for smaller. */
export const SIZES = ['small', 'medium', 'large'] as const;
export type Size = (typeof SIZES)[number];
export const SPAN_CM: Readonly<Record<Shape, Readonly<Record<Size, number>>>> = {
  triangle: { small: 115, medium: 150, large: 180 }, 'half circle': { small: 100, medium: 130, large: 155 }, crescent: { small: 120, medium: 155, large: 185 },
};
/** The smallest and the largest that can be asked for, cm. */
export const LEAST_CM = 70, MOST_CM = 200;

export interface ShawlColor { name: string; hex: string }
export interface ShawlDesign {
  id?: string; title: string;
  shape: Shape; idea: Idea; form: number; border: Border;
  yarn: YarnId; size: Size;
  /** the number that `randomShawl` drew it from */
  seed?: number;
  /** another width than the size's, cm */
  cm?: number;
  /** One: one yarn. More: stripes or bands take turns, and the last colour (or, of three, the first) is the border's. */
  colors: ShawlColor[];
}

/** Measures of the shawl as it lies pinned out, cm. */
export interface Measures {
  /** from tip to tip */
  span: number;
  /** straight down from the middle of the long edge to the lowest point */
  depth: number;
  /** crescent: how much higher the tips lie than the middle of the long edge (0 for the others) */
  rise: number;
  /** crescent: how much the middle of the neck, where the work began, stands above the lowest places of the top edge on either side of it (0 for the others) */
  neck: number;
}
/** What the blocking plan is drawn from, in mm of the drawing: x to the right, y up, the start at 0. */
export interface Board {
  /** the row ends along the top edge, left to right, without the tips */ wire: [number, number][];
  /** the pins of the lower edge, left to right, both wing tips among them */ tips: [number, number][];
  /** how some of the rows lie */ rows: [number, number][][];
  /** from tip to tip, and from one pin of the lower edge to the next (the middle one of all the distances) */ span: number; gap: number;
}
/** A shawl worked out, as plain data: it can cross from a worker to the page. */
export interface ShawlSheet {
  design: ShawlDesign;
  text: string;
  /** all rows, the border's included, and the border's alone */
  rows: number; borderRows: number;
  stitches: number;
  /** the rows one by one, before they are told in repeats, and the stitches each comes to */
  written: readonly RowText[]; counts: readonly number[];
  board: Board;
  /** pins along the lower edge, both tips among them; whether each stands in a point of the border */
  points: number; pointed: boolean;
  /** from one of them to the next, pinned out, cm: the usual distance (the two beside a tip may be nearer) */
  apart: number;
  /** as it is drawn from its stitches' sizes; `size`: pinned out, a guess (plan.ts `expected`) until it has been tried on the board */
  drawn: Measures; size: Measures;
  /** as it comes off the hook, laid out without pulling: a guess */
  loose: Measures;
  /** the share of chain in its rows: how open the lace is */
  open: number;
  yarn: YarnEstimate;
  /** what the app's Blocked view says, once it has been asked (`tryOut`, `settled`) */
  verdict?: { verdict: FlatVerdict; words: string; stretch: number };
}
export interface ShawlPlan extends ShawlSheet { pattern: Pattern; layout: Shawl; pins: ShawlPins }
/** A shawl that cannot be made as asked; the message is for the person. */
export class ShawlError extends Error {}
