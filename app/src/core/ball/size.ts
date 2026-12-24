/** The size a ball comes out at: the ball on which its rounds reach just from the pole to the equator (or to the other pole). */
import type { Op } from '../generate/types';
import { dip, lay, roomOf, type Stage, type Tier } from './model';

/** The rounds laid on a ball of another size. */
export function laidOn(g: Stage, rounds: readonly Op[][]): Tier[] {
  const out: Tier[] = [];
  for (const ops of rounds) out.push(lay(g, out[out.length - 1] ?? null, ops));
  return out;
}

/** Where a piece ends: a half at the lowest point of its last loops, a whole ball where its last stitches are drawn together. */
export function reachOf(g: Stage, last: Tier, whole: boolean): number {
  if (whole) return last.s + Math.max(0.6, (g.order * last.spots.length * 1.1) / (2 * Math.PI));
  const hang = last.spots.filter((x) => x.e.kind === 'sp'), join = hang.length ? Math.max(...hang.map((x) => x.s + dip(x.w, roomOf(last, x), 1))) : last.s;
  return join;
}

/** Radius at which the rounds just reach. */
export function naturalRadius(g: Stage, rounds: readonly Op[][], whole: boolean): number {
  const part = whole ? Math.PI : Math.PI / 2, f = (R: number) => { const h = { ...g, R }, t = laidOn(h, rounds); return reachOf(h, t[t.length - 1], whole) - part * R; };
  let a = g.R * 0.5, b = g.R * 1.8;
  for (let k = 0; k < 40; k++) { const m = (a + b) / 2; if (f(m) > 0) a = m; else b = m; }
  return (a + b) / 2;
}
