/** The page's words: the groups of pieces, their controls, and from where each is seen first. */
import type { CoralForm, MathDesign, PieceId } from '@/core/maths';

export interface Group { title: string; say: string; pieces: readonly PieceId[] }
export const GROUPS: readonly Group[] = [
  { title: 'Coral and curved planes', say: 'Fabric with more stitches than a flat piece has room for.', pieces: ['reef', 'coral', 'hyperbolic', 'trumpet'] },
  { title: 'Bands with a twist', say: 'Every pattern says “be careful not to twist”. Here you do it on purpose.', pieces: ['mobius', 'half', 'third', 'chain'] },
  { title: 'Bottles without an inside', say: 'Fabric that goes through itself, by way of a slit.', pieces: ['klein', 'kleinhat'] },
  { title: 'How many holes?', say: 'Squeeze and stretch them as you like: the number of holes stays.', pieces: ['torus', 'double', 'triple', 'mug'] },
  { title: 'Knots', say: 'A stuffed tube, tied, and closed on itself. One of the four is no knot.', pieces: ['unknot', 'trefoil', 'trefoilleft', 'eight'] },
  { title: 'Links', say: 'Rings that hold each other.', pieces: ['hopf', 'solomon', 'borromean'] },
  { title: 'Edges that are knots', say: 'Follow the coloured edge with a finger.', pieces: ['hopfband', 'trefoilband', 'seifert', 'trousers'] },
];
export const groupOf = (p: PieceId): Group => GROUPS.find((g) => g.pieces.includes(p))!;

/** height above the table, turn to the left, and distance (times the usual) of the first look */
const LOOKS: Partial<Record<PieceId, [number, number, number]>> = {
  mobius: [35, 0, 1.03], half: [45, 0, 1.03], third: [45, 0, 1.03], chain: [45, 0, 0.98], klein: [15, 0, 1.08], kleinhat: [15, 0, 1.08], torus: [45, 0, 1.03], double: [60, 0, 1.03], triple: [60, 0, 1.03], mug: [32, 215, 1.25], unknot: [70, 0, 1.03],
  trefoil: [75, 0, 1.03], trefoilleft: [75, 0, 1.03], eight: [75, 90, 1.03], hopf: [50, 0, 1.03], solomon: [60, 0, 1.03], borromean: [35, 0, 1.03], hopfband: [42, 0, 1.03], trefoilband: [50, 0, 1.03], seifert: [55, 20, 1.08], trousers: [25, 20, 1.08], hyperbolic: [40, 0, 1.03], trumpet: [25, 0, 1.08], coral: [38, 0, 1.03], reef: [28, 0, 0.97],
};
export const lookOf = (p: PieceId): [number, number, number] => LOOKS[p] ?? [35, 0, 1.05];

/** How high and how far round, for the views that find the distance themselves. */
export const seenFrom = (p: PieceId): [number, number] => [lookOf(p)[0], lookOf(p)[1]];

export const FORM_WORDS: Readonly<Record<CoralForm, string>> = { lettuce: 'Frill', brain: 'Brain', cup: 'Cup', plate: 'Plate', finger: 'Finger' };
export const CURL_WORDS = ['', 'loose', 'curly', 'tight'];
/** What a step of the size slider is for this piece. */
export function sizeLabel(d: MathDesign): string {
  const S = ['', 'small', 'medium', 'large'];
  if (d.piece === 'mobius' || d.piece === 'half' || d.piece === 'third') return ['', 'bracelet', 'headband', 'cowl'][d.size];
  if (d.piece === 'kleinhat') return ['', 'head 50 cm', 'head 54 cm', 'head 58 cm'][d.size];
  if (d.piece === 'trumpet') return d.size === 1 ? 'up to the rim' : `${[0, 2, 3, 4, 5][d.size - 1]} rounds past the rim`;
  return S[d.size] ?? String(d.size);
}
