/**
 * A tiny village of crochet: houses over card forms, trees, a snowman, a lamp, a fence, a pond, and the snow they stand on.
 *
 *   planPiece(design)          → the pattern of a piece, the form of card it lies on
 *   raise(network, poses)      → every stitch at its place on the form
 *   randomVillage(seed)        → a whole village
 */
export * from './types';
export { openings, raise } from './raise';
export { planPiece } from './plan';
export * from './sets';
export * from './village';
export { codeOf, designOf } from './code';
export { laidOut } from './laid';
