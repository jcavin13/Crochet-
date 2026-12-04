/** Shared result types of the layout planner. */
import type { MotifDesign } from '../types';
import type { Pt } from './geometry';
import type { Piece } from './tilings';

export interface Slot extends Piece {
  /** index in plan.slots */
  id: number;
  /** switched off by the mask (kept so it can be switched back on) */
  off: boolean;
  /** rings from the centre (0 = centre) */
  ring: number;
  /** drawn centre and outline (spread apart by the join allowance), mm */
  x: number; y: number;
  outline: Pt[];
}

export interface LayoutContact {
  a: number; b: number;
  /** side indices (-1 for circles) */
  sideA: number; sideB: number;
  /** shared length, mm (0 for point contacts) */
  length: number;
  type: 'side' | 'point' | 'wrap';
  /** drawn end points of the shared stretch */
  p: Pt; q: Pt;
}

/** What a slot holds. */
export interface Placement {
  slot: number;
  design?: string;
  colorway?: string;
  /** painted by hand */
  painted?: boolean;
}

export type DesignLookup = (id: string | undefined) => MotifDesign | undefined;
