import { planHouse } from './house';
import type { PieceDesign, Plan } from './types';
/** The pattern of a piece and the form it lies on. */
export function planPiece(d: PieceDesign): Plan {
  if (d.what === 'house') return planHouse(d);
  throw new Error('not yet');
}
