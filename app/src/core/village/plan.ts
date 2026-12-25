import { planAnimal } from '../animal';
import { paramSetById, paramsFile } from '../params';
import { planHouse } from './house';
import { planFence, planGround, planLamp, planPond, planSnowman, planTree } from './pieces';
import { VillageError, type PieceDesign, type Plan } from './types';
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
    case 'animal': { const p = planAnimal(d.animal), h = p.heightCm * 10; return { design: d, params: p.params, text: p.text, card: [], size: [0.6 * h, 0.6 * h, h] }; }
    case 'text': {
      const id = /^params: *(\S+)/m.exec(d.text)?.[1], params = paramSetById(id) ?? paramSetById(paramsFile.default_set);
      if (!params) throw new VillageError('Choose a yarn first.');
      return { design: d, params, text: d.text, card: [], size: [60, 60, 100] };
    }
  }
}
