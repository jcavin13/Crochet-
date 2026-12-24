/**
 * Figures on the lattice of a triangle: squared paper whose `u` counts away from the spine along the long edge and whose `v`
 * counts down from the long edge. A figure comes again after `period` squares both ways, so its rows do too.
 */
import type { Cell } from './lattice';

export interface Figure { period: number; at: (u: number, v: number) => Cell }

const mod = (x: number, n: number) => ((x % n) + n) % n;
/** A figure from a picture: `#` cloth, `o` a cluster, anything else open; its rows run down from the long edge. */
export function picture(rows: readonly string[]): Figure {
  const n = rows.length;
  if (rows.some((r) => r.length !== n)) throw new Error('a figure is as wide as it is high');
  return { period: n, at: (u, v) => { const c = rows[mod(v, n)][mod(u, n)]; return c === '#' ? 'solid' : c === 'o' ? 'bead' : 'post'; } };
}
