/** A tiny village: what each piece is, and what is worked out from it. Sizes in mm; z is up, the front faces −y. */
import type { AnimalDesign } from '../animal';
import type { ParamSet } from '../params';

export type V3 = [number, number, number];
export interface Ink { name: string; hex: string }

/* ------------------------------------------------------------------ houses */

export const HOUSES = ['cottage', 'town', 'church', 'shop'] as const;
export type HouseKind = (typeof HOUSES)[number];
/** What fills a window: panes of two chains, small panes, drawn curtains, a pointed church window, a wide shop window. */
export const WINDOWS = ['panes', 'small', 'curtain', 'tall', 'wide'] as const;
export type WindowKind = (typeof WINDOWS)[number];
/** gable: two slopes, a gable in front; side: the same with the gables at the sides; stepped: a stepped gable in front; hip: a pyramid. */
export const ROOFS = ['gable', 'side', 'stepped', 'hip'] as const;
export type RoofKind = (typeof ROOFS)[number];
/** scales: rows of shells; loops: rows of chain loops; ribs: rows of hdc in the back loops; snow: sc with bobbles. */
export const TILES = ['scales', 'loops', 'ribs', 'snow'] as const;
export type TileKind = (typeof TILES)[number];
export const SNOWS = ['none', 'ridge', 'eaves', 'both'] as const;
export type SnowKind = (typeof SNOWS)[number];

export interface HouseColours { wall: Ink; base: Ink; roof: Ink; /** every other row of tiles */ tile: Ink; snow: Ink; door: Ink; green: Ink }
export interface HouseDesign {
  what: 'house';
  title: string;
  kind: HouseKind;
  /** Stitches of the front and of a side, without the corner stitches; the front is odd. */
  front: number; side: number;
  storeys: number;
  window: WindowKind;
  roof: RoofKind; tiles: TileKind; snow: SnowKind;
  /** The door stands left or right of the window, or in the middle where there is no room for one. */
  door: 'left' | 'right';
  chimney: boolean; wreath: boolean; awning: boolean;
  colours: HouseColours;
  yarnId: string;
  seed?: number;
}

/* ------------------------------------------------------------------ everything else */

/** frilled: a cone with rounds of small scallops; snowy: the same with every scallop round in white; slim: tall and narrow, with garlands of bobbles. */
export const TREES = ['frilled', 'snowy', 'slim'] as const;
export type TreeKind = (typeof TREES)[number];
interface Base { title: string; yarnId: string; seed?: number }
export interface TreeDesign extends Base { what: 'tree'; kind: TreeKind; highCm: number; colours: { tree: Ink; edge: Ink; trunk: Ink } }
/** `round`: stitches round its body, 18 to 42, six at a time. */
export interface SnowmanDesign extends Base { what: 'snowman'; round: number; colours: { snow: Ink; hat: Ink; scarf: Ink; nose: Ink } }
export interface LampDesign extends Base { what: 'lamp'; highCm: number; colours: { post: Ink; snow: Ink } }
export interface FenceDesign extends Base { what: 'fence'; posts: number; colours: { fence: Ink; snow: Ink } }
/** `longCm` beyond `wideCm`: oblong with round ends. */
export interface GroundDesign extends Base { what: 'ground'; wideCm: number; longCm: number; bobbles: boolean; colours: { snow: Ink } }
export interface PondDesign extends Base { what: 'pond'; wideCm: number; colours: { ice: Ink; edge: Ink } }

/** A stuffed animal of the app (core/animal), small enough to live here. Its colours are its own. */
export interface AnimalPiece extends Base { what: 'animal'; animal: AnimalDesign }
/** A pattern as it is written: a lace tree of the app, or one the person has saved. It has to say how it stands: sewing lines, or a form. */
export interface TextPiece extends Base { what: 'text'; text: string; /** beside its name in lists */ from: string }

export type PieceDesign = AnimalPiece | TextPiece | HouseDesign | TreeDesign | SnowmanDesign | LampDesign | FenceDesign | GroundDesign | PondDesign;
export type What = PieceDesign['what'];

/* ------------------------------------------------------------------ worked out */

/**
 * Where a piece of the pattern lies on its card form (raise.ts). `u` runs along a round or a row, `v` from the first one on.
 * box: rounds round an oblong, from the ground up or (`down`) from the top; pyramid: rounds from the tip down; plane: rows on a flat
 * sheet; tube and cone: rounds round a stick or a cone; disc: rounds lying flat.
 */
export type Pose =
  | { on: 'box'; at: V3; wide: number; deep: number; /** the card inside, by whose sides the stitches are shared out; the lace stands a little off it */ card?: { wide: number; deep: number }; /** how far round, from the back left corner, the round begins (mm) */ start: number; /** worked from the top down */ down?: boolean; /** quarter turns about its own middle */ turn?: number; /** goes on from another piece on the same form */ grown?: boolean }
  | { on: 'pyramid'; tip: V3; wide: number; deep: number; high: number; /** the ridge of an oblong one, along y */ start?: number }
  | { on: 'plane'; /** the middle of the first row */ at: V3; u: V3; v: V3; /** the first row's stitches lie on those of another piece */ grown?: boolean }
  | { on: 'slopes'; /** the middle of the ridge */ at: V3; along: V3; a: V3; b: V3; /** the round, counted in the piece, with which the second slope begins */ second: number }
  | { on: 'tube'; at: V3; r: number; down?: boolean; /** a flat bottom of so many rounds before it goes up */ flat?: number }
  | { on: 'cone'; tip: V3; high: number; r: number }
  | { on: 'frill'; /** the piece it grows on, a cone */ of: string; /** degrees it stands off the slope */ off: number }
  | { on: 'disc'; at: V3; /** length of the straight sides of an oblong one */ long?: number }
  | { on: 'ring'; at: V3; r: number; n: V3 };

/** A flat piece of the card inside; `glow`: a window, lit from inside in the evening. */
export interface CardFace { at: V3[]; glow?: boolean; paper?: string }

export interface PieceText { name: string; before?: string[]; lines: string[]; /** made more than once */ times?: number }

export interface Plan<D extends PieceDesign = PieceDesign> {
  design: D;
  params: ParamSet;
  text: string;
  /** absent for what is stuffed: that is put together from its sewing lines */
  poses?: Record<string, Pose>;
  card: CardFace[];
  /** the room it takes (mm): across, front to back, up */
  size: V3;
  /** outlines to cut from card, at true size */
  cut?: CutPart[];
  /** small knots of yarn or beads that are not stitches (mm across) */
  knots?: { at: V3; mm: number; hex: string }[];
  /** a light stands in it, or it is one */
  light?: V3[];
}

/** A part of the card form, drawn flat (mm, y down): what to cut, where to fold, the holes for windows. */
export interface CutPart { name: string; count: number; cut: string; folds: string[]; holes: string[]; wide: number; high: number; /** where words go */ words: { x: number; y: number; text: string }[] }

export class VillageError extends Error {}
