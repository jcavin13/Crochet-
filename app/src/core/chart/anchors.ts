/**
 * What an anchor works into, as the layout and its passes read it (graph/types.ts `Anchor`).
 *
 * A stitch worked between two stitches (notation.md 3.13) has the anchor `{ node, between }`: its
 * place is the gap between the two, a place of its own — not the top of `node`.
 */
import type { Anchor } from '../graph';

/** Where an anchor works: stitches with the same key are worked into one place (a fan). */
export const anchorKey = (a: Anchor): string =>
  ('node' in a ? (a.between !== undefined ? `g${a.node}` : `n${a.node}`) : `s${a.space}`);

/** The node(s) a node anchor stands on: the stitch, or the two stitches either side of the gap. */
export const anchorNodes = (a: { node: number; between?: number }): number[] =>
  (a.between !== undefined ? [a.node, a.between] : [a.node]);
