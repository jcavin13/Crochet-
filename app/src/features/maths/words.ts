/** The page's words: the groups of pieces, their controls, and from where each is seen first. */
import type { CoralForm, MathDesign, PieceId } from '@/core/maths';

export interface Group { title: string; say: string; pieces: readonly PieceId[] }
export const GROUPS: readonly Group[] = [
  { title: 'Coral and curved planes', say: 'Fabric with more stitches than a flat piece has room for.', pieces: ['reef', 'coral', 'hyperbolic', 'trumpet'] },
  { title: 'Bands with a twist', say: 'Every pattern says “be careful not to twist”. Here you do it on purpose.', pieces: ['mobius', 'half', 'third', 'chain'] },
  { title: 'Bottles without an inside', say: 'Fabric that goes through itself, by way of a slit.', pieces: ['klein', 'kleinhat'] },
  { title: 'How many holes?', say: 'Squeeze and stretch them as you like: the number of holes stays.', pieces: ['torus', 'double', 'triple', 'mug'] },
  { title: 'Knots', say: 'A stuffed tube, tied, its ends sewn together. One of the four is not a knot.', pieces: ['unknot', 'trefoil', 'trefoilleft', 'eight'] },
  { title: 'Links', say: 'Rings that hold each other.', pieces: ['hopf', 'solomon', 'borromean'] },
  { title: 'Edges that are knots', say: 'Follow the coloured edge with a finger.', pieces: ['hopfband', 'trefoilband', 'seifert', 'trousers'] },
];
export const groupOf = (p: PieceId): Group => GROUPS.find((g) => g.pieces.includes(p))!;

/** height above the table, turn to the left, and distance (times the usual) of the first look */
const LOOKS: Partial<Record<PieceId, [number, number, number]>> = {
  mobius: [35, 0, 0.9], half: [45, 0, 0.9], third: [45, 0, 0.9], chain: [45, 0, 0.72], klein: [15, 0, 0.95], kleinhat: [15, 0, 0.95], torus: [45, 0, 0.9], double: [60, 0, 0.9], triple: [60, 0, 0.9], mug: [32, 200, 0.95], unknot: [70, 0, 0.9],
  trefoil: [75, 0, 0.9], trefoilleft: [75, 0, 0.9], eight: [75, 0, 0.9], hopf: [50, 0, 0.9], solomon: [60, 0, 0.9], borromean: [35, 0, 0.9], hopfband: [42, 0, 0.9], trefoilband: [50, 0, 0.9], seifert: [55, 20, 0.95], trousers: [25, 20, 0.95], hyperbolic: [40, 0, 0.9], trumpet: [25, 0, 0.95], coral: [38, 0, 0.9], reef: [28, 0, 0.85],
};
export const lookOf = (p: PieceId): [number, number, number] => LOOKS[p] ?? [35, 0, 0.95];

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
