/** A second colour inside a round: ops that say which thread they are worked with. (The ops of the doily designer have one colour.) */
import { sectorEntries } from '../generate/emit';
import type { Op } from '../generate/types';
import type { BallRound, Ink } from './types';

export const inkOf = (o: Op): Ink | undefined => (o as { ink?: Ink }).ink;
export const dyed = (o: Op, ink: Ink): Op => Object.assign({}, o, { ink });

/** The thread of every place of a round, in working order (`tier.spots`). A loop between two colours has that of the stitch before it. */
export function inksAt(r: BallRound): Ink[] {
  const own = r.ink ?? 'A', out: { sp: boolean; ink: Ink }[] = [];
  if (r.ops.some(inkOf)) for (const o of r.ops) for (const e of sectorEntries([o])) { const sp = e.kind === 'sp'; if (!(sp && out[out.length - 1]?.sp)) out.push({ sp, ink: inkOf(o) ?? own }); }
  return r.tier.spots.map((x, k) => (out.length === r.tier.spots.length && out[k].sp === (x.e.kind === 'sp') ? out[k].ink : own));
}
