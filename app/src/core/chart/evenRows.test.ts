// Rows that ran away up a piece (2026-12-22): each row is drawn on the one below, and a column whose
// stitches differ in height from the rest of the row in the same place every row — a bobble always over
// the last bobble, the dc up the side of a V-stitch piece — stood further off its row each time, up
// to 63 units on a blanket; rows with symbols wider than their stitch crept outwards the same way.
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { randomBlanket } from '../blanket';
import { designWithProject, patternText } from '../../features/blanket/withProject';
import { chartFaults, layoutChart } from './index';
import type { ChartLayout } from './types';

const HEAD = 'title: t\nterms: US\nhook: 5mm\nparams: worsted-4_5.0mm\nlicense: CC0-1.0\nnotation: 2\n\n';
const chart = (text: string) => {
  const c = compilePattern(text);
  expect(c.diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
  const g = c.pattern!.graph;
  return { g, L: layoutChart(g, paramsFor(c.pattern!)) };
};
/** Rows of the body: how far a stitch's top is off its row's middle one at most, and each row's width. */
const rowsOf = (L: ChartLayout) => {
  const off: number[] = [], width: number[] = [];
  for (const R of L.rounds) {
    const ns = R.kind === 'row' && R.first >= 0 ? L.nodes.slice(R.first, R.last + 1).filter((n) => n.kind === 'stitch') : [];
    if (ns.length < 3) continue;
    const ys = ns.map((n) => n.y).sort((a, b) => a - b), xs = ns.map((n) => n.x), mid = ys[ys.length >> 1];
    off.push(Math.max(...ys.map((y) => Math.abs(y - mid))));
    width.push(Math.max(...xs) - Math.min(...xs));
  }
  return { off, width };
};
const rows = (n: number, f: (r: number) => string) => Array.from({ length: n - 1 }, (_, i) => `Row ${i + 2}: ch 1, ${f(i + 2)}.\n`).join('');
const base = (ch: number) => `Foundation: ch ${ch}.\nRow 1: sc in 2nd ch from hook, sc in each ch across.\n`;
const vst = (w: number, n: number) => `${HEAD}Foundation: ch ${3 * w + 5}.\nRow 1: dc in 4th ch from hook, *sk next ch, v-st in next ch, sk next ch* x${w}, dc in next ch.\nRows 2-${n}: ch 3 (counts as dc), *v-st in next ch-1 sp* x${w}, sk next st, dc in next st.\n`;
const bobble = (w: number, n: number) => HEAD + base(4 * w + 4) + rows(n, (r) => (r % 2 ? 'sc in each st across' : `sc in next 3 sts, *bobble in next st, sc in next 3 sts* x${w}`));

describe('rows stay on their line and in their width all the way up', () => {
  // (three Vs a row: the rows could be a frame's three corners)
  for (const [w, n] of [[3, 40], [10, 12], [10, 100], [30, 60]]) {
    it(`V-stitch, ${w} Vs x ${n} rows: the dc at the sides keep up with the Vs`, () => {
      const { g, L } = chart(vst(w, n));
      expect(Math.max(...rowsOf(L).off)).toBeLessThan(0.5);
      expect(chartFaults(L, g)).toEqual([]);
    });
    it(`bobbles, ${w} a row x ${n} rows: no bobble climbs off its row, and the rows do not widen`, () => {
      const { g, L } = chart(bobble(w, n));
      const { off, width } = rowsOf(L);
      expect(Math.max(...off)).toBeLessThan(1.5);
      expect(Math.max(...width) - Math.min(...width)).toBeLessThan(0.5);
      expect(chartFaults(L, g)).toEqual([]);
    });
  }
  it('any tall stitch among short ones in the same place: tr columns, blocks of dc and sc', () => {
    for (const row of ['sc in next 3 sts, *tr in next st, sc in next 3 sts* x10', 'sc in next 3 sts, *dc in next 2 sts, sc in next 2 sts* x10']) {
      const { g, L } = chart(HEAD + base(44).replace('each ch across', 'next 42 ch') + rows(60, () => row));
      expect(Math.max(...rowsOf(L).off)).toBeLessThan(5);
      expect(chartFaults(L, g)).toEqual([]);
    }
  });
  it('a piece of a few rows is drawn as before, each stitch its own height on the one below', () => {
    const { L } = chart(bobble(5, 4));
    const { off } = rowsOf(L);
    // (Row 2's bobbles a dc's height over its sc, and Row 4's on top of them)
    expect(off[1]).toBeCloseTo(0.95, 2);
    expect(off[3]).toBeCloseTo(1.9, 2);
  });
  it('the blanket designer: V-stitch (seeds 6, 7) and bobble rows (19) with a border', () => {
    for (const s of [6, 7, 19]) {
      const { g, L } = chart(patternText(designWithProject(randomBlanket(s))));
      expect(Math.max(...rowsOf(L).off), `seed ${s}`).toBeLessThan(1.5);
      expect(chartFaults(L, g), `seed ${s}`).toEqual([]);
    }
  }, 60000);
});
