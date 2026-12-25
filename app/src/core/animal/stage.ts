/** What the parts of one animal are set on while it is planned, and small helpers they share. */
import type { Facing, Way } from '../graph/types';
import type { Look } from './looks';
import type { Def, Maker, Site } from './maker';
import type { AnimalDesign } from './types';

export const RAD = Math.PI / 180;
export type Placed = Site & { /** the stitch that faces the front (or the top) */ spot: string };

export interface Stage {
  d: AnimalDesign; L: Look; m: Maker;
  /** height of the whole, width of the head (mm) */
  H: number; hw: number;
  body: Placed;
  /** the piece, or the part of one, that carries the face and the ears */
  head: Placed;
}

export const FIRM = 'Stuff it firmly, a little at a time.', LIGHT = 'Stuff it lightly.';
export const FLAT = 'Do not stuff. Press it flat, with the start of the rounds in the middle of the back.';
export const CLOSE = 'Weave the end through the front loops of the last round and pull tight to close.';

export const both = (m: Maker, name: string, def: Def): [string, string] => [m.make(`Left ${name}`, def), m.make(`Right ${name}`, def)];
/** Puts words before the line written last. */
export const explain = (m: Maker, ...say: string[]) => { m.sewing[m.sewing.length - 1].say = say; };
/** A stitch number moved on round a round of n. */
export const moved = (st: number, by: number, n: number) => ((((st - 1 + by) % n) + n) % n) + 1;
/** The whole stitch, or the gap, in the middle of the back of a round. */
export const back = (m: Maker, s: Site, round: number) => { const n = s.def.rings[round - 1].count, c = m.mid(s, round); return moved(c, n / 2, n); };
/** … the whole stitch nearest to it */
export const backStitch = (m: Maker, s: Site, round: number) => Math.min(s.def.rings[round - 1].count, Math.max(1, Math.round(back(m, s, round))));
/** Stitch at an angle, a whole one. */
export const whole = (m: Maker, s: Site, round: number, angle: number) => { const n = s.def.rings[round - 1].count; return moved(Math.round(m.st(s, round, angle)), 0, n); };

/**
 * A pressed or shut edge along one round, `span` stitches of it, its middle at `angle` on either side of the front:
 * [left: from, to], [right: from, to], and how many stitches lie between the two at the front.
 */
export function along(m: Maker, s: Site, round: number, angle: number, span: number): { left: [number, number]; right: [number, number]; apart: number } {
  const n = s.def.rings[round - 1].count, from = angle - (span * Math.PI) / n, [a, b] = m.pair(s, round, from);
  return { left: [a, moved(a, s.sense * span, n)], right: [b, moved(b, -s.sense * span, n)], apart: m.apart(s, round, from, 0) };
}
/** Stitches of the piece that carries it which a pressed edge of `def` covers. */
export const spanOf = (m: Maker, s: Site, def: Def) => Math.max(1, Math.round((def.rings[def.rings.length - 1].count * m.w) / 2 / (m.w * s.k)));
export const at = (spot: string, side: Facing) => `${spot} at the ${side}`;
export type Ways = Way[];
