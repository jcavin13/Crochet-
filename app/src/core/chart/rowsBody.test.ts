/**
 * Rows charts (2026-12-10 follow-ups):
 *  - C-rows-bow: a body worked in rows over chain spaces (granny stripe, moss / linen stitch) stays
 *    level and square. Stitches worked into a ch-1 space stood on the chain's drawn bow (a cosmetic
 *    lift of about 0.08 over the row's tops), while the edge stitches, worked into stitch tops, did
 *    not: every row the middle climbed over the edges, so the rows bowed more and more up the piece
 *    and drifted out at the top corners.
 *  - C6: an increase in a row ("3 sc in next st") fans out from its stitch with its tops at about
 *    the normal pitch, the row widening, not crowded into one blob.
 */
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { layoutChart } from './index';
import type { ChartLayout } from './types';
import type { Pattern } from '../graph';

function lay(text: string): { L: ChartLayout; p: Pattern } {
  const r = compilePattern(text);
  if (!r.pattern) throw new Error(r.diagnostics.map((d) => d.message).join('; '));
  return { L: layoutChart(r.pattern.graph, paramsFor(r.pattern)), p: r.pattern };
}

/** The stitches of each row (and a turning chain counting as one): their top heights and x. */
function rows(L: ChartLayout, p: Pattern) {
  return L.rounds.filter((R) => R.kind === 'row' && R.first >= 0).map((R) => {
    const ns = L.nodes.slice(R.first, R.last + 1).filter((n) => n.course && (p.graph.nodes[n.id].type !== 'ch' || !!p.graph.nodes[n.id].countsAs));
    // (a turning chain counting as a stitch: its symbols stacked up the row's end, x only)
    const sts = ns.filter((n) => p.graph.nodes[n.id].type !== 'ch');
    return { label: R.label, ys: sts.map((n) => -n.y), xs: ns.map((n) => n.x) };
  });
}

const GRANNY_STRIPE = (rowsN: number, reps: number) => [
  'title: granny stripe',
  'notation: 2',
  `Foundation: ch ${4 * reps + 6}.`,
  `Row 1: dc in 4th ch from hook, dc in next 2 chs, *ch 1, sk next ch, dc in next 3 chs* x${reps}. (${3 * reps + 3})`,
  ...Array.from({ length: rowsN - 1 }, (_, i) => (i % 2 === 0
    ? `Row ${i + 2}: ch 4 (counts as dc, ch 1), *3 dc in next ch-1 sp, ch 1* x${reps}, sk next 2 sts, dc in next st.`
    : `Row ${i + 2}: ch 3 (counts as dc), 2 dc in next ch-1 sp, *ch 1, 3 dc in next ch-1 sp* x${reps - 1}, ch 1, 2 dc in next ch-1 sp, dc in next st.`)),
].join('\n');

const MOSS = (rowsN: number, reps: number) => [
  'title: moss',
  'notation: 2',
  `Foundation: ch ${2 * reps + 2}.`,
  `Row 1: sc in 2nd ch from hook, *ch 1, sk next ch, sc in next ch* x${reps}. (${reps + 1} sc, ${reps} ch-1 sps)`,
  ...Array.from({ length: rowsN - 1 }, (_, i) => (i % 2 === 0
    ? `Row ${i + 2}: ch 1, sc in next st, sc in next ch-1 sp, *ch 1, sk next st, sc in next ch-1 sp* x${reps - 1}, sc in next st.`
    : `Row ${i + 2}: ch 1, sc in next st, *ch 1, sk next st, sc in next ch-1 sp* x${reps - 1}, ch 1, sk next st, sc in next st.`)),
].join('\n');

describe('C-rows-bow: a body in rows over chain spaces stays level and square', () => {
  it.each([
    ['granny stripe', GRANNY_STRIPE(40, 8), 0.1],
    ['moss stitch', MOSS(60, 12), 0.1],
  ])('%s: every row\'s tops level, its ends over the first row\'s', (_name, text, tol) => {
    const { L, p } = lay(text);
    const rs = rows(L, p);
    expect(rs.length).toBeGreaterThan(30);
    const x0 = Math.min(...rs[0].xs), x1 = Math.max(...rs[0].xs);
    for (const r of rs) {
      // (the tops of one row's stitches, all of one height, at one level)
      expect(Math.max(...r.ys) - Math.min(...r.ys), `${r.label} tops`).toBeLessThan(tol);
      // (and the row's ends over the first row's: no drift out at the top corners)
      expect(Math.abs(Math.min(...r.xs) - x0), `${r.label} left end`).toBeLessThan(0.35);
      expect(Math.abs(Math.max(...r.xs) - x1), `${r.label} right end`).toBeLessThan(0.35);
    }
  });
});

describe('C6: an increase in a row fans out from its stitch', () => {
  const SWATCH = [
    'title: inc swatch',
    'notation: 2',
    'Row 1: ch 11, sc in 2nd ch from hook, sc in each ch across. (10)',
    'Row 2: ch 1, sc in next 4 sts, 3 sc in next st, sc in next 5 sts. (12)',
    'Row 3: ch 1, sc in next 5 sts, 2 sc in next st, sc in next 6 sts. (13)',
    'Row 4: ch 1, sc in each st across. (13)',
  ].join('\n');
  const round = (L: ChartLayout, label: string) => L.rounds.find((q) => q.label === label)!;
  /** The stitches of a row worked into one stitch of the row below. */
  const group = (L: ChartLayout, p: Pattern, label: string) => {
    const R = round(L, label);
    const by = new Map<number, number[]>();
    for (let id = R.first; id <= R.last; id++) {
      const a = p.graph.nodes[id].into;
      if (p.graph.nodes[id].type !== 'sc' || a.length !== 1 || !('node' in a[0])) continue;
      by.set(a[0].node, [...(by.get(a[0].node) ?? []), id]);
    }
    return [...by.values()].find((g) => g.length > 1)!.map((id) => L.nodes[id]);
  };

  it.each([['Row 2', 3], ['Row 3', 2]] as const)('%s: its %i stitches stand from one point, their tops about a stitch apart', (label, m) => {
    const { L, p } = lay(SWATCH);
    const g = group(L, p, label);
    expect(g.length).toBe(m);
    // (the legs meet at the stitch worked into)
    for (const n of g) {
      expect(n.legs.length).toBe(1);
      expect(Math.hypot(n.legs[0].x - g[0].legs[0].x, n.legs[0].y - g[0].legs[0].y)).toBeLessThan(1e-6);
    }
    // (the tops at about the row's pitch: they were 0.255 apart for "3 sc in next st", one blob)
    const xs = g.map((n) => n.x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(0.5);
    // (the tops level with the row's other tops)
    const R = round(L, label);
    const other = L.nodes.slice(R.first, R.last + 1).find((n) => p.graph.nodes[n.id].type === 'sc' && !g.includes(n))!;
    for (const n of g) expect(Math.abs(n.y - other.y)).toBeLessThan(0.05);
  });

  it('the row widens a little either side, and the row below stays where it was', () => {
    const { L, p } = lay(SWATCH);
    const xs = (label: string) => {
      const R = round(L, label);
      return L.nodes.slice(R.first, R.last + 1).filter((n) => p.graph.nodes[n.id].type === 'sc').map((n) => n.x);
    };
    const r1 = xs('Row 1'), r2 = xs('Row 2');
    // (Row 1 a plain row on its chain, a stitch apart)
    expect(Math.min(...r1)).toBeCloseTo(0.32, 2);
    expect(Math.max(...r1)).toBeCloseTo(6.08, 2);
    // (Row 2, two stitches more: wider, shared either side, by less than a stitch each side)
    const grow = Math.max(...r2) - Math.min(...r2) - (Math.max(...r1) - Math.min(...r1));
    expect(grow).toBeGreaterThan(0.4);
    expect(Math.min(...r1) - Math.min(...r2)).toBeLessThan(0.45);
    expect(Math.max(...r2) - Math.max(...r1)).toBeLessThan(0.45);
  });

  it('a shell over skipped stitches still fans over its stitch: the row keeps over the one below', () => {
    const { L, p } = lay([
      'title: shells', 'notation: 2',
      'Row 1: ch 20, sc in 2nd ch from hook, sc in each ch across. (19)',
      'Row 2: ch 1, sc in next st, *sk 2 sts, 7 dc in next st, sk 2 sts, sc in next st* x3. (25)',
    ].join('\n'));
    const xs = (label: string) => { const R = round(L, label); return L.nodes.slice(R.first, R.last + 1).filter((n) => p.graph.nodes[n.id].type !== 'ch').map((n) => n.x); };
    expect(Math.min(...xs('Row 2'))).toBeGreaterThan(Math.min(...xs('Row 1')) - 0.35);
    expect(Math.max(...xs('Row 2'))).toBeLessThan(Math.max(...xs('Row 1')) + 0.35);
  });
});
