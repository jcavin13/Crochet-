/**
 * Borders: they sit on the last row's spaces and fit their number exactly. `fits` says which numbers go (one wing of a triangle,
 * or the whole row); the end of a triangle's spine always has a point.
 */
import type { Below } from './lattice';
import { runs, type RowText } from './rows';

export const BORDERS = ['shells', 'open fans', 'leaf points', 'picot loops'] as const;
export type Border = (typeof BORDERS)[number];

/** Does the border fit this many spaces? `wing`: spaces from a wing's tip to the spine; else across the whole row. */
export function fits(b: Border, spaces: number, wing: boolean): boolean {
  if (b === 'picot loops') return spaces >= 4;
  if (b === 'leaf points') return wing ? spaces >= 6 && spaces % 4 === 2 : spaces >= 5 && spaces % 4 === 1;
  return spaces >= 5 && spaces % 2 === 1;
}

const times = (n: number, step: string) => (n > 0 ? [runs(Array<string>(n).fill(step), true)] : []);
const row = (note: string | undefined, ...parts: (string | string[])[]): RowText => ({ text: parts.flat().join(', '), ...(note ? { note } : {}) });

export function borderRows(b: Border, below: Below): RowText[] {
  const wing = below.spine !== undefined, n = below.spaces, tip = `next ch-${below.spine} sp`;
  if (!fits(b, n, wing)) throw new Error(`${b} on ${n} spaces`);
  switch (b) {
    case 'shells': {
      const shell = '(4 dc, picot, 3 dc) in next sp', a = 'ch 1, sc in same st', z = 'sc in top of tch';
      return [wing
        ? row('Border', a, 'sc in next sp', `*${shell}, sc in next sp* to ${tip}`, `(5 dc, picot, 4 dc) in ${tip}`, 'sc in next sp', `*${shell}, sc in next sp* to end`, z)
        : row('Border', a, 'sc in next sp', `*${shell}, sc in next sp* to end`, z)];
    }
    case 'open fans': {
      const fan = '(dc, ch 1, dc, ch 1, dc, ch 1, dc, ch 1, dc) in next sp', a = 'ch 1, sc in same st', top = 'sc in next ch-1 sp, ch 3', arc = `(${top}) x3, sc in next ch-1 sp`;
      const m = (n - 1) / 2;
      return [wing
        ? row('Border', a, 'sc in next sp', `*${fan}, sc in next sp* to ${tip}`, `(dc, ch 1, dc, ch 1, dc, ch 1, dc, ch 1, dc, ch 1, dc) in ${tip}`, 'sc in next sp', `*${fan}, sc in next sp* to end`, 'sc in top of tch')
        : row('Border', a, 'sc in next sp', `*${fan}, sc in next sp* to end`, 'sc in top of tch'),
      wing
        ? row(undefined, a, 'sc in next sc', times(m, `${arc}, sc in next sc`), `(${top}) x4, sc in next ch-1 sp, sc in next sc`, times(m, `${arc}, sc in next sc`), 'sc in next sc')
        : row(undefined, a, 'sc in next sc', times(m, `${arc}, sc in next sc`), 'sc in next sc')];
    }
    case 'leaf points': {
      const base = '(2 dc, ch 2, 2 dc)', first = (at: string) => `ch 5, sk next sp, ${base} in ${at}, ch 5, sk next sp, sc in next sp`, m = wing ? (n - 2) / 4 : (n - 1) / 4;
      const second = 'ch 3, tr in next 2 dc, (2 tr, ch 2, 2 tr) in next ch-2 sp, tr in next 2 dc, ch 3, sc in next sc', third = 'ch 2, tr in next 4 tr, (2 tr, picot, 2 tr) in next ch-2 sp, tr in next 4 tr, ch 2, sc in next sc';
      const all = wing ? 2 * m + 1 : m;
      return [
        wing ? row('Border', 'ch 1, sc in same st', 'ch 3', 'sc in next sp', times(m, first('next sp')), first(tip), times(m, first('next sp')), 'ch 3', 'sc in top of tch')
          : row('Border', 'ch 1, sc in same st', 'ch 3', 'sc in next sp', times(m, first('next sp')), 'ch 3', 'sc in top of tch'),
        row(undefined, 'ch 1, sc in same st', 'ch 3, sc in next sc', times(all, second), 'ch 3, sc in next sc'),
        row(undefined, 'ch 1, sc in same st', 'ch 3, sc in next sc', times(all, third), 'ch 3, sc in next sc'),
      ];
    }
    case 'picot loops': {
      const loop = '(3 sc, picot, 3 sc) in next ch-7 sp', all = wing ? 2 * n + 1 : n - 1;
      return [
        wing ? row('Border', 'ch 6 (counts as tr, ch 2)', 'sc in next sp', times(n - 1, 'ch 7, sc in next sp'), `ch 7, (sc, ch 7, sc) in ${tip}`, times(n, 'ch 7, sc in next sp'), 'ch 2', 'tr in top of tch')
          : row('Border', 'ch 5 (counts as dc, ch 2)', 'sc in next sp', times(n - 1, 'ch 7, sc in next sp'), 'ch 2', 'dc in top of tch'),
        row(undefined, 'ch 1, sc in same st', '2 sc in next ch-2 sp', times(all, loop), '2 sc in next ch-2 sp', 'sc in top of tch'),
      ];
    }
  }
}
