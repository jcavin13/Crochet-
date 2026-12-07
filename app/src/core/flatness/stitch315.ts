/**
 * Notation 3.15 stitches whose size is not their graph type's (shared by flatness and the sim):
 * a knot stitch (`ch`, tag "knot") is a loop drawn out `length` mm; a roll stitch (`hdc`, tag
 * "roll") grows with its wraps; a drop-loop join (`slst`, tag "drop") adds no height or loop.
 */
import type { Node } from '../graph';
import { heightOf as baseHeight, stitchParam, type ParamSet } from '../params';

/** a knot stitch's drawn-out loop when the pattern does not give its length (mm) */
export const KNOT_LENGTH = 9;
export const knotLength = (nd: { length?: number }) => (nd.length && nd.length > 0 ? nd.length : KNOT_LENGTH);

/** a roll (bullion) stitch of N wraps: an hdc's height at 2 wraps (or none stated), a treble's at 8, the same step per wrap */
export function rollHeight(params: ParamSet, nd: { wraps?: number }): number {
  const hdc = stitchParam(params, 'hdc').height, tr = stitchParam(params, 'tr').height;
  return Math.max(hdc, hdc + (((nd.wraps ?? 2) - 2) / 6) * (tr - hdc));
}

/** heightOf, with a roll stitch's wraps and a drop-loop join's zero height */
export function heightOf(params: ParamSet, n: Node): number {
  if (n.tag === 'roll') return rollHeight(params, n);
  if (n.tag === 'drop') return 0;
  return baseHeight(params, n);
}
