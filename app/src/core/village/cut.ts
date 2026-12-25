/** The card form of a house, laid out flat at true size (mm, y down). */
import type { CutPart, HouseDesign } from './types';
import type { Side } from './walls';
export interface CutSpec { wide: number; deep: number; walls: number; rise: number; half: number; gables: Side[]; tower: { front: number; side: number } | null; w: number; hd: number }
export function cutHouse(_d: HouseDesign, _s: CutSpec): CutPart[] { return []; }
