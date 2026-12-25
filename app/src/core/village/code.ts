/**
 * A piece's choices in one short word, written into the `source:` line of its pattern, so that the pattern alone says on which form it lies,
 * wherever it is opened. Colours and names are not part of it. The letters are fixed: patterns that people have kept carry them.
 */
import { fence, ground, house, lamp, pond, tree } from './sets';
import { HOUSES, ROOFS, SNOWS, TILES, TREES, WINDOWS, type PieceDesign } from './types';

const yes = (b: boolean) => (b ? '1' : '0');
export function codeOf(d: PieceDesign): string {
  switch (d.what) {
    case 'house': return ['house', d.kind, d.front, d.side, d.storeys, d.window, d.roof, d.tiles, d.snow, d.door, `${yes(d.chimney)}${yes(d.wreath)}${yes(d.awning)}`].join('-');
    case 'tree': return `tree-${d.kind}-${d.highCm}`;
    case 'lamp': return `lamp-${d.highCm}`;
    case 'fence': return `fence-${d.posts}`;
    case 'ground': return `snow-${d.wideCm}-${d.longCm}-${yes(d.bobbles)}`;
    case 'pond': return `pond-${d.wideCm}`;
    case 'snowman': return `snowman-${d.round}`;
    default: return '';
  }
}
export const sourceOf = (d: PieceDesign) => `generated (tiny village: ${codeOf(d)})`;
const one = <T extends string>(x: string | undefined, of: readonly T[]): T | null => (of.includes(x as T) ? (x as T) : null);
/** The design a `source:` line speaks of, in colours of its own; null for everything else. Stuffed pieces need no form. */
export function designOf(source: string | undefined, yarnId: string | undefined): PieceDesign | null {
  const m = /^generated \(tiny village: ([a-z0-9.-]+)\)$/.exec(source?.trim() ?? ''); if (!m || !yarnId) return null;
  const [what, ...p] = m[1].split('-'), n = p.map(Number);
  switch (what) {
    case 'house': {
      const kind = one(p[0], HOUSES), window = one(p[4], WINDOWS), roof = one(p[5], ROOFS), tiles = one(p[6], TILES), snow = one(p[7], SNOWS), door = one(p[8], ['left', 'right'] as const);
      return kind && window && roof && tiles && snow && door && n[1] > 0 && n[2] > 0 && n[3] > 0 ? { ...house(kind, 'cream', {}, yarnId), front: n[1], side: n[2], storeys: n[3], window, roof, tiles, snow, door, chimney: p[9]?.[0] === '1', wreath: p[9]?.[1] === '1', awning: p[9]?.[2] === '1' } : null;
    }
    case 'tree': { const kind = one(p[0], TREES); return kind && n[1] > 0 ? { ...tree(kind), highCm: n[1], yarnId } : null; }
    case 'lamp': return n[0] > 0 ? { ...lamp(), highCm: n[0], yarnId } : null;
    case 'fence': return n[0] > 0 ? { ...fence(), posts: n[0], yarnId } : null;
    case 'snow': return n[0] > 0 && n[1] > 0 ? { ...ground(), wideCm: n[0], longCm: n[1], bobbles: p[2] === '1', yarnId } : null;
    case 'pond': return n[0] > 0 ? { ...pond(), wideCm: n[0], yarnId } : null;
    default: return null;
  }
}
