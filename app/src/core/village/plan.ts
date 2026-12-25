import { planHouse } from './house';
import { planFence, planGround, planLamp, planPond, planSnowman, planTree } from './pieces';
import type { PieceDesign, Plan } from './types';
/** The pattern of a piece, and the form it lies on. */
export function planPiece(d: PieceDesign): Plan {
  switch (d.what) {
    case 'house': return planHouse(d);
    case 'tree': return planTree(d);
    case 'snowman': return planSnowman(d);
    case 'lamp': return planLamp(d);
    case 'fence': return planFence(d);
    case 'ground': return planGround(d);
    case 'pond': return planPond(d);
  }
}
