/** Round texts for hats (notation 2): joined rounds start in the stitch of the join, spirals just go on. */
import { compressUnits, type AmiStitch, type Unit } from '../amigurumi';

/** Chain that lifts a joined round to its height; it is never a stitch. */
export const LIFT: Readonly<Record<AmiStitch, number>> = { sc: 1, hdc: 2, dc: 2 };

export interface RoundStyle { joined: boolean; stitch: AmiStitch }

const rotated = (u: Unit[]): Unit[] => { const k = u.indexOf('st'); return u[0] === 'dec' && k > 0 ? [...u.slice(k), ...u.slice(0, k)] : u; };

/** A round of plain stitches, increases and decreases. `loop`: the round is worked in one loop only. */
export function unitsText(units: Unit[], s: RoundStyle, loop?: 'flo' | 'blo'): string {
  if (!s.joined) return compressUnits(units, s.stitch, { loop });
  const u = rotated(units), l = loop ? ` ${loop}` : '';
  const first = u[0] === 'inc' ? `2 ${s.stitch}${l} in same st` : `${s.stitch}${l} in same st`;
  const rest = u.slice(1);
  return [`ch ${LIFT[s.stitch]}`, first, ...(rest.length ? [compressUnits(rest, s.stitch, { loop })] : []), 'join'].join(', ');
}

export const ringText = (n: number, s: RoundStyle): string => (s.joined ? `mr, ch ${LIFT[s.stitch]}, ${n} ${s.stitch} in ring, join` : `mr, ${n} ${s.stitch} in ring`);

/** So many of one stitch, side by side. */
export interface Run { st: string; n: number }
const isPost = (st: string) => /^[fb]p/.test(st);
const place = (r: Run) => `${r.st} ${isPost(r.st) ? 'around' : 'in'} next ${r.n === 1 ? 'st' : `${r.n} sts`}`;

/** A group of stitches repeated `times` round a joined round. */
export function motifText(runs: Run[], times: number, lift: number): string {
  const all = runs.filter((r) => r.n > 0), [a, ...more] = all;
  const once = [{ st: a.st, n: a.n - 1 }, ...more].filter((r) => r.n > 0).map(place);
  const repeat = times > 1 ? [`*${all.map(place).join(', ')}* x${times - 1}`] : [];
  return [`ch ${lift}`, `${a.st} ${isPost(a.st) ? 'around' : 'in'} same st`, ...once, ...repeat, 'join'].join(', ');
}
