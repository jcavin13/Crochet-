/**
 * The lattice: every row works one unit into each space of the row below, so the units of a row stand between those of the
 * last one, as bricks do. A unit with its chains is twice as wide as a row is high, so on the slant the lattice is square: in a
 * triangle its squares run along the long edge and down the spine, and a figure can be drawn on them as on squared paper.
 */
import { carried } from './rows';

/** One unit: three trebles' worth of cloth, a single post in a wide opening, or a cluster in one. */
export type Cell = 'solid' | 'post' | 'bead';
const STITCH: Readonly<Record<Cell, string>> = { solid: '3 dc', post: 'dc', bead: 'cl' };
/** The stitch at either end of a row: as tall as the way it has to reach along the edge there. */
export type EdgeStitch = 'dc' | 'tr' | 'dtr';
export const EDGE_CHAIN: Readonly<Record<EdgeStitch, number>> = { dc: 3, tr: 4, dtr: 5 };

/** The chains between two units, so that their middles stand one unit apart. */
export const gapOf = (a: Cell, b: Cell): number => (a === 'solid' && b === 'solid' ? 1 : a === 'solid' || b === 'solid' ? 3 : 5);

/** What the next row meets: how many spaces, from the tip of a wing to the spine or across the whole row; and the length of the spine's own. */
export interface Below { spaces: number; spine?: number }

/** The spine's own space: a length that no other space of the row has, so that `to next ch-2 sp` finds it. */
const SPINE = 2, NET_SPINE = 4, NET = 5, NET_EDGE = 3;
const unit = (c: Cell) => `${STITCH[c]} in next sp`;
const start = (edge: EdgeStitch, ch: number) => `ch ${EDGE_CHAIN[edge] + ch} (counts as ${edge}, ch ${ch})`;

/**
 * A row of a triangle. `cells`: the units of one wing from its tip to the spine, one more than the row below had spaces there; the
 * other wing is its mirror image. `below` null: the first row, into the ring. `period`: after how many units a figure comes again.
 */
export function wingRow(below: Below | null, cells: readonly Cell[], edge: EdgeStitch, period: number): { text: string; next: Below } {
  const n = cells.length, last = STITCH[cells[n - 1]], tip = `(${last}, ch ${SPINE}, ${last})`, next: Below = { spaces: n, spine: SPINE };
  if (!below) return { text: `mr, ${start(edge, 1)}, ${tip} in ring, ch 1, ${edge} in ring`, next };
  if (below.spaces !== n - 1) throw new Error(`a row of ${n} units on ${below.spaces} spaces`);
  const out: string[] = [], back: string[] = [];
  for (let i = 0; i < n - 1; i++) { const g = gapOf(cells[i], cells[i + 1]); out.push(`${unit(cells[i])}, ch ${g}`); back.unshift(`ch ${g}, ${unit(cells[i])}`); }
  return { text: [start(edge, 1), carried(out, period, `to next ch-${below.spine} sp`), `${tip} in next ch-${below.spine} sp`, carried(back, period, 'to end'), 'ch 1', `${edge} in top of tch`].filter(Boolean).join(', '), next };
}

/** A row of long loops on a triangle: a net that the next row pulls open. */
export function wingNet(below: Below, edge: EdgeStitch): { text: string; next: Below } {
  const n = below.spaces, spine = `next ch-${below.spine} sp`;
  return {
    text: [start(edge, NET_EDGE), carried(Array<string>(n).fill(`sc in next sp, ch ${NET}`), 1, `to ${spine}`), `(sc, ch ${NET_SPINE}, sc) in ${spine}`, carried(Array<string>(n).fill(`ch ${NET}, sc in next sp`), 1, 'to end'), `ch ${NET_EDGE}`, `${edge} in top of tch`].join(', '),
    next: { spaces: n + 1, spine: NET_SPINE },
  };
}

/**
 * A row without a spine (half circle, crescent). `cells`: the units from the end where the row starts; `twice`: which spaces of
 * the row below take two of them. `below` null: the first row, into the ring.
 */
export function frontRow(below: Below | null, cells: readonly Cell[], edge: EdgeStitch, period: number, twice: readonly number[] = []): { text: string; next: Below } {
  const n = cells.length, next: Below = { spaces: n + 1 };
  if (!below) return { text: `mr, ${start(edge, 1)}, (${cells.map((c, i) => (i ? `ch ${gapOf(cells[i - 1], c)}, ` : '') + STITCH[c]).join(', ')}) in ring, ch 1, ${edge} in ring`, next };
  const two = new Set(twice), steps: string[] = [];
  if (below.spaces + two.size !== n) throw new Error(`a row of ${n} units on ${below.spaces} spaces`);
  for (let s = 0, i = 0; s < below.spaces; s++, i++) {
    const lead = i ? `ch ${gapOf(cells[i - 1], cells[i])}, ` : '';
    if (two.has(s)) { steps.push(`${lead}(${STITCH[cells[i]]}, ch ${gapOf(cells[i], cells[i + 1])}, ${STITCH[cells[i + 1]]}) in next sp`); i++; } else steps.push(lead + unit(cells[i]));
  }
  return { text: [start(edge, 1), carried(steps, Math.max(period, twice.length ? 12 : 1), 'to end'), 'ch 1', `${edge} in top of tch`].join(', '), next };
}

/** A row of long loops without a spine. */
export function frontNet(below: Below, edge: EdgeStitch, twice: readonly number[] = []): { text: string; next: Below } {
  return { text: `${start(edge, NET_EDGE)}, ${loops(below.spaces, twice, 'to end')}, ch ${NET_EDGE}, ${edge} in top of tch`, next: { spaces: below.spaces + twice.length + 1 } };
}
/** Loops into `n` spaces, two into some of them. */
const loops = (n: number, twice: readonly number[], end: string) => carried(Array.from({ length: n }, (_, i) => `${i ? `ch ${NET}, ` : ''}${twice.includes(i) ? `(sc, ch ${NET}, sc)` : 'sc'} in next sp`), 12, end);

/** The row below between two straight edges. `half`: it began and ended with half a space; `cloth`: it has a stitch beside each end stitch. */
export interface Even { spaces: number; half: boolean; cloth?: boolean }
const endOn = (below: Even) => [...(below.cloth ? ['sk next dc'] : []), 'dc in top of tch'];

/**
 * A row between two straight edges (half circle), which stand square to the rows: every other row has half a unit at either end.
 * `half`: the row below began and ended with half a space, and this one has the half units. `cells`: the whole units; `twice`:
 * which of the spaces they go into (counted without the two half ones) take two of them.
 */
export function evenRow(below: Even | null, cells: readonly Cell[], ends: Cell, period: number, twice: readonly number[] = []): { text: string; next: Even } {
  const n = cells.length, gap = (i: number) => gapOf(cells[i - 1], cells[i]);
  if (!below) return { text: `mr, ${start('dc', 1)}, (${cells.map((c, i) => (i ? `ch ${gap(i)}, ` : '') + STITCH[c]).join(', ')}) in ring, ch 1, dc in ring`, next: { spaces: n + 1, half: true } };
  const into = below.half ? below.spaces - 2 : below.spaces, two = new Set(twice), steps: string[] = [];
  if (into + two.size !== n) throw new Error(`a row of ${n} units on ${into} spaces`);
  for (let s = 0, i = 0; s < into; s++, i++) {
    const lead = i ? `ch ${gap(i)}, ` : below.half && ends === 'solid' ? `ch ${gapOf('solid', cells[0])}, ` : '';
    if (two.has(s)) { steps.push(`${lead}(${STITCH[cells[i]]}, ch ${gap(i + 1)}, ${STITCH[cells[i + 1]]}) in next sp`); i++; } else steps.push(lead + unit(cells[i]));
  }
  if (!below.half) return { text: [start('dc', 1), carried(steps, Math.max(period, twice.length ? 12 : 1), 'to end'), 'ch 1', ...endOn(below)].join(', '), next: { spaces: n + 1, half: true } };
  const row = carried(steps, Math.max(period, twice.length ? 12 : 1), 'to last 2 sts'), a = gapOf('post', cells[0]), z = gapOf(cells[n - 1], ends);
  return {
    text: (ends === 'solid' ? ['ch 3 (counts as dc)', 'dc in next sp', row, `ch ${z}`, 'dc in next sp', 'dc in top of tch'] : [start('dc', a), 'sk next sp', row, `ch ${gapOf(cells[n - 1], 'post')}`, 'sk next sp', 'dc in top of tch']).join(', '),
    next: { spaces: n + 1, half: false, cloth: ends === 'solid' },
  };
}

/** A row of long loops between two straight edges. */
export function evenNet(below: Even, twice: readonly number[] = []): { text: string; next: Even } {
  const n = below.half ? below.spaces - 2 : below.spaces, spaces = n + twice.length + 1;
  return below.half ? { text: `${start('dc', NET)}, sk next sp, ${loops(n, twice, 'to last 2 sts')}, ch ${NET}, sk next sp, dc in top of tch`, next: { spaces, half: false } }
    : { text: `${start('dc', NET_EDGE)}, ${loops(n, twice, 'to end')}, ch ${NET_EDGE}, ${endOn(below).join(', ')}`, next: { spaces, half: true } };
}
