// Vintage-style priors, pinned per version.
//
// The vintage sampler (core/mine/vintage.ts) draws openings, layer order, endings, symmetry and
// each layer's character from counts over the reconstructed vintage pieces. Those counts used to
// be read straight from the shipped catalogue, so regenerating the catalogue (43 → 50 pieces,
// 5 → 7 books, in e27f44e) silently changed every saved vintage seed. The weights are now a
// table here, one frozen snapshot per version:
//
//   1  the catalogue before that regeneration (43 pieces, 5 books): saves without a version
//   2  the catalogue after it (50 pieces, 7 books)
//   3  the catalogue of corpus batch 7 (56 vintage files: 54 pieces, 8 books; the wedge star, gap
//      round, pair mesh and pineapple layers in the designer)
//   4  the catalogue regenerated with the generators of 2026-12-11 (72 pieces, 10 books; G12). From
//      this version "more like this" also varies the pieces' newer pinned reconstructions
//      (app/frozen/after.ts: a pin read from version 4 on), so the same seed of a piece can give
//      another design on version 3 and on version 4
//
// A new snapshot is a new version; an existing one is never edited.
import type { LayerPriors } from '@/core/mine/catalogue';
import v1 from './priors-v1.json';
import v2 from './priors-v2.json';
import v3 from './priors-v3.json';
import v4 from './priors-v4.json';

export type VintagePriorsVersion = 1 | 2 | 3 | 4;
export interface VintagePriorTable { all: LayerPriors; books: Record<string, LayerPriors> }

export const VINTAGE_PRIORS: Record<VintagePriorsVersion, VintagePriorTable> = {
  1: v1 as unknown as VintagePriorTable,
  2: v2 as unknown as VintagePriorTable,
  3: v3 as unknown as VintagePriorTable,
  4: v4 as unknown as VintagePriorTable,
};
/** The version new vintage pages start on. */
export const VINTAGE_PRIORS_LATEST: VintagePriorsVersion = 4;

/** The pinned table of a version (absent or unknown → 1, the weights every older save was made with). */
export function vintagePriorTable(version?: number): VintagePriorTable {
  return VINTAGE_PRIORS[version === 4 ? 4 : version === 3 ? 3 : version === 2 ? 2 : 1];
}

/** The priors to sample from: one book's (when that version has it), or every book's. */
export function vintagePriors(version?: number, book?: string): LayerPriors {
  const t = vintagePriorTable(version);
  return (book && t.books[book]) || t.all;
}
