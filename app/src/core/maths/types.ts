import type { CoralForm } from './coral';

/** Every piece, in the order of the page. */
export const PIECES = ['mobius', 'half', 'third', 'chain', 'klein', 'kleinhat', 'torus', 'double', 'triple', 'mug', 'unknot', 'trefoil', 'trefoilleft', 'eight', 'hopf', 'solomon', 'borromean', 'hopfband', 'trefoilband', 'seifert', 'trousers', 'hyperbolic', 'trumpet', 'coral', 'reef'] as const;
export type PieceId = (typeof PIECES)[number];

export interface MathDesign {
  piece: PieceId;
  /** 1 small to 3 large (planes and corals to 5) */
  size: number;
  /** plain stitches between two increases (hyperbolic plane, trumpet) */
  every: number;
  /** how tightly a coral ruffles: 1 to 3 */
  curl: number;
  form: CoralForm;
  /** which reef, and which way the ruffles fall */
  seed: number;
  yarnId: string;
  colours: string;
  title?: string;
}
export interface Yarn { key: string; name: string; hex: string }
