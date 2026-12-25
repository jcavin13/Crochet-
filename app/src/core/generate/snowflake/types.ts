/**
 * Snowflake designer types. A snowflake is a small n-pointed lace motif (usually 6 points, in
 * thread): a centre round, 0–5 body rounds solved to lie flat like a doily, and one arm round whose
 * points are spines of chain with picot / trefoil / bobble tips and side branches, joined by valley
 * bridges. It is stiffened and pinned out, so the arm round is judged by how it blocks, not by the
 * circular flatness rule.
 */
import type { Pattern } from '../../graph';
import type { FlatnessReport, RoundClass } from '../../flatness';
import type { Entry, Op, RoundParams } from '../types';

export type SnowCentreStyle = 'ring' | 'spoked' | 'double-spoked' | 'cluster' | 'petal';
export type SnowBodyMotif = 'hexagon' | 'corners' | 'major-minor';
/**
 * Tip of a major arm. Version 2 of the sampler adds three (docs/round_catalogue.md):
 * 'crown' — the graded triple picot, the middle one longest (5-7-5, #20); 'cluster' — a pointed
 * loop crowned by three picots at its middle (#21, the picot cluster on a loop's middle chain);
 * 'straight' — a straight, even spike worked back in sc from the 2nd ch from the hook, set on a
 * solid body (#17, Beeton's point star).
 */
export type TipStyle = 'picot' | 'trefoil' | 'spike' | 'bobble' | 'loop' | 'crown' | 'cluster' | 'straight';
export type MinorStyle = 'none' | 'picot' | 'spike' | 'trefoil';
export type ValleyDepth = 'deep' | 'medium' | 'shallow';

/**
 * One pair of side branches of an arm written twig by twig (`ArmSpec.twigs`): a picot loop, a plain
 * twig of chain worked back in sl st, or a twig that ends in a picot; `gap` is the bare stretch of
 * spine on its inner side, in stitches.
 */
export interface ArmTwig { form: 'loop' | 'twig' | 'leaf'; /** loop: picot size, chains; twig, leaf: stitches along it. */ size: number; gap: number }

export interface ArmSpec {
  /** Spine length in chains (the arm without its tip), 3–24. */
  length: number;
  /** Pairs of side branches (picots) worked on the way back down the spine, 0–3. */
  branches: number;
  /** Picot size of the tip (and branches), in chains, 3–6. */
  picot: number;
  tip: TipStyle;
  /** Stitch worked back down the spine: slip stitches (delicate) or sc (bold). */
  back: 'slst' | 'sc';
  /** Branch picots grow by one chain each pair towards the centre (fern look). */
  graded?: boolean;
  /**
   * What each side branch is: a picot (default) or a real branch of chain worked back from the hook
   * (`ch 4, sc in 2nd ch from hook, sc in next 2 ch`), after which the arm goes on down its spine
   * (notation 3.13, spine return).
   */
  branchForm?: 'picot' | 'chain';
  /** Chain branches: stitches along each branch, 2–8 (default about a third of the spine). */
  branchLen?: number;
  /**
   * The arm spelled out twig by twig, from the middle outwards (the name snowflakes, core/name).
   * `length` then follows from the twigs, and `branches`, `graded`, `branchForm`, `branchLen` do nothing.
   */
  twigs?: ArmTwig[];
}

export interface MinorSpec {
  style: MinorStyle;
  /** Spine of a minor spike/trefoil, chains. */
  length: number;
  picot: number;
}

export interface ValleySpec {
  /** deep = taut bridges close to the body; shallow = slack bridges that pin out into a scallop. */
  depth: ValleyDepth;
  /** Anchor the bridge with an sc into the valley loop of the round below. */
  anchor: boolean;
  /** Fixed bridge chains per gap; undefined = solved from the gap and the depth. */
  chains?: number;
}

export interface SnowflakeSpec {
  /** Number of major points (5, 6, 8 or 12; 3–12 accepted). */
  points: number;
  centre: { style: SnowCentreStyle; params?: RoundParams };
  /** Body rounds between the centre and the arms (0–5), each solved to lie flat. */
  body: { motif: SnowBodyMotif; params?: RoundParams }[];
  arm: ArmSpec;
  /** Another arm for every second point (even numbers of points only): the snowflake then repeats every two points. */
  arm2?: ArmSpec;
  minor: MinorSpec;
  valley: ValleySpec;
  /**
   * An outer round joining the arm tips: each tip is made a real picot (`ch 9, ch-3 picot, sl st in
   * 2nd ch from hook, …`) and the next round is `sc in next picot, ch k` around, k sized from the
   * blocked tip-to-tip gap (or fixed by `chains`). The arms are then not on the last round.
   */
  outer?: { chains?: number };
  title?: string;
  seed?: number;
  terms?: 'US' | 'UK';
  notes?: string;
  /** Who made the design, for the `source:` line (default: the snowflake designer), and comment lines above the arm round. */
  by?: string;
  remarks?: string[];
  /**
   * The spring-network rules the body pull sizes the arm round with (bodypull.ts): absent, those
   * origin/main shipped (random v1, the presets and saved designs stay byte-identical); 2, the
   * current ones (core/sim/network.ts) — set by random version 2.
   */
  network?: 2;
}

/** Role of each chain loop of a repeat, for the round above. */
export type SlotRole = 'point' | 'minor' | 'valley';

export interface SnowPlannedRound {
  kind: 'centre' | 'body' | 'arms' | 'frame';
  name: string;
  params: RoundParams;
  ops: Op[];
  entries: Entry[];
  /** Roles of the chain loops of one repeat (spaceSlots order). */
  roles: SlotRole[];
  ringChains?: number;
  /** Predicted flatness (body rounds). */
  e: number; eMin: number; eMax: number;
  cls: 'flat' | 'cup' | 'ruffle';
  rho: number; r: number;
  prevLead: number;
  /** Repeats of `ops` in the round when not one per point (`arm2`: one per two points). */
  repeats?: number;
}

export interface SnowRound {
  number: number;
  kind: SnowPlannedRound['kind'];
  name: string;
  params: RoundParams;
  /** Body/centre: flatness class from the real check. Arm round: 'pointed' (judged by blocking). */
  class: RoundClass | 'pointed';
  e: number;
  message: string;
  stitches: number;
  text: string;
  /** Radius handed on (body) or tip radius (arms), mm. */
  radiusMm: number;
}

export interface Pt { x: number; y: number }
export interface Seg { a: Pt; b: Pt }

export interface Bridge {
  /** Chains in the bridge. */
  chains: number;
  /** Straight gap between the two sc it joins (body pulled taut), mm. */
  gapMm: number;
  /** Thread (sc → chains → sc) at block stretch / straight gap between its sc: < 0.97 too short, > 2.2 sags. */
  ratio: number;
  /** Where the bridge is pinned (its midpoint pulled outward). */
  pin: Pt;
  verdict: 'tight' | 'ok' | 'sags';
}

export interface BlockedShape {
  points: number;
  /** Radius where the arms start (top of the body), mm. */
  bodyR: number;
  /** Major tip radius, mm. */
  tipR: number;
  /** Minor tip radius (0 when none), mm. */
  minorTipR: number;
  /** Deepest valley pin radius, mm. */
  valleyR: number;
  /** Smallest distance between the arms of neighbouring points (branches included), minus thread, mm. */
  clearanceMm: number;
  /** Diameter across the points, mm (tip to opposite tip; odd n: tip to the opposite valley edge). */
  acrossMm: number;
  /** Outline, closed, in mm (centre at 0,0; first major point straight up). */
  outline: Pt[];
  /** Pin marks: tips, branch tips and valleys, mm. */
  pins: { p: Pt; kind: 'tip' | 'branch' | 'valley' | 'minor' }[];
  /** Segments drawn by previews: spines, branches, bridges. */
  arms: { spine: Seg[]; branches: Seg[]; tips: Pt[] }[];
  bridges: Bridge[];
  /** Every valley bridge of the piece as anchor → pin → anchor (for drawing). */
  web: { a: Pt; pin: Pt; b: Pt }[];
  /** Body radii of each centre/body round, mm. */
  rings: number[];
  /**
   * Pin points of every anchor of the arm round, in working order (repeat by repeat), for mapping
   * the template onto stitches (the 3D view's blocked solve): an arm's tip, its trefoil side picots
   * and its branch picots (in working order); a valley anchor's sc. `web` lists the bridges in the
   * same order.
   */
  anchorPins: AnchorPins[];
  /**
   * Largest thread stretch pinning to this template asks for: block_stretch − 1 (every pin is where
   * the thread reaches at block stretch), more where a bridge is too short to reach its pin.
   */
  pinStretch: number;
  /** With an outer round: index (0-based) of the arm round in the graph (otherwise the last round). */
  armRound?: number;
  /** With an outer round: the tip-to-tip chains, for drawing. */
  frame?: Seg[];
}

export interface AnchorPins {
  kind: 'point' | 'minor' | 'valley';
  /** Arm tip, or the valley sc. */
  tip: Pt;
  /** Trefoil side picots, in working order. */
  sides: Pt[];
  /** Branch picots, in working order (outermost pair first). */
  branches: Pt[];
}

export interface SnowCheckItem {
  id: 'body' | 'web' | 'clearance' | 'shape' | 'frame';
  ok: boolean;
  /** One sentence, crocheter's words. */
  text: string;
}

export interface SnowCheck {
  ok: boolean;
  /** "Blocks to a crisp star: tip radius 4.1 cm, valley radius 2.3 cm, arm branches clear each other by 3 mm." */
  summary: string;
  items: SnowCheckItem[];
}

export interface SnowStats {
  rounds: number;
  stitches: number;
  /** Across the points when blocked, mm. */
  diameterMm: number;
  /** Thread length, m: core/yarn nominal estimate, net (generate.ts `yarnOf`). */
  threadM: number;
  /** Thread, grams (core/yarn nominal estimate, net; with threadM). */
  threadG: number;
}

export interface SnowflakeResult {
  spec: SnowflakeSpec;
  text: string;
  pattern?: Pattern;
  flatness?: FlatnessReport;
  rounds: SnowRound[];
  planned: SnowPlannedRound[];
  shape: BlockedShape;
  check: SnowCheck;
  stats: SnowStats;
  warnings: string[];
  diagnostics: { severity: string; code: string; message: string }[];
}
