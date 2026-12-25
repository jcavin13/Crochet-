/**
 * How many stitches a round needs on a surface of constant negative curvature. Rounds a height h apart lie on circles about the start; on the
 * hyperbolic plane of radius of curvature R the circle at distance ρ is 2πR·sinh(ρ/R) long (on a flat one 2πρ). Far out every round is e^(h/R)
 * times the one before, and "n stitches, then an increase" makes every round (n + 2)/(n + 1) times the one before. So R = h / ln((n + 2)/(n + 1)).
 * Crochet found this first: Daina Taimina, 1997.
 *
 * The hyperbolic sine is made from that ratio by sums and products alone, so that the counts are the same in every browser.
 */
import { same } from '../sim/detmath';

/** growth from round to round */
export const growthOf = (every: number): number => (every + 2) / (every + 1);
/** ln of a number between 1 and 2 by its series in (q − 1)/(q + 1) */
export function lnOf(q: number): number { const y = (q - 1) / (q + 1), y2 = y * y; let t = y, s = 0; for (let k = 1; k < 80; k += 2) { s += t / k; t *= y2; } return 2 * s; }
/** Radius of curvature, in the unit of the row height. */
export const radiusOf = (every: number, height: number): number => height / lnOf(growthOf(every));
/** e^(ρ/R) as a power of the growth, for whole rounds. */
const power = (q: number, r: number): number => { let v = 1; for (let i = 0; i < r; i++) v *= q; return v; };
/** Length of the circle `r` rounds from the middle, in stitches of width w. */
export function circleStitches(every: number, r: number, w: number, h: number): number {
  const q = growthOf(every), e = power(q, r);
  return same((Math.PI * radiusOf(every, h) * (e - 1 / e)) / w);
}
/** Area within r rounds: 2πR²(cosh(ρ/R) − 1). */
export function discArea(every: number, r: number, h: number): number { const q = growthOf(every), e = power(q, r), R = radiusOf(every, h); return Math.PI * R * R * (e + 1 / e - 2); }
/** Stitches at which "n, then an increase" grows no faster than a flat piece: there the trumpet's edge lies flat, 2πR round. */
export const rimStitches = (every: number, w: number, h: number): number => same((2 * Math.PI * radiusOf(every, h)) / w);
