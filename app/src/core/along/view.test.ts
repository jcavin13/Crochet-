// How the chart lies while one crochets along: the work in one spot, what is made on the hand's
// side, the back in view after a turn.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation/index';
import type { Pattern } from '../graph/types';
import { layoutChart, type ChartLayout } from '../chart/index';
import { paramsFor } from '../params/index';
import { buildSteps } from '../counter/index';
import { seatAt, turnsOver, type Hand } from './index';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const compile = (text: string): Pattern => compilePattern(text).pattern!;
const read = (f: string) => compile(readFileSync(`${root}${f}`, 'utf8'));
const chart = (p: Pattern): ChartLayout => layoutChart(p.graph, paramsFor(p));

/** Of the steps with a next one in their round: how many have it on the side the work goes to. */
function onwards(p: Pattern, hand: Hand): { right: number; of: number } {
  const L = chart(p), g = p.graph, S = buildSteps(p).steps;
  let right = 0, of = 0;
  for (let k = 0; k + 1 < S.length; k++) {
    if (S[k].round !== S[k + 1].round) continue;
    const a = seatAt(L, g, S[k], hand), b = seatAt(L, g, S[k + 1], hand);
    const dx = ((b.x - a.x) * -a.uy + (b.y - a.y) * a.ux) * (a.over ? -1 : 1);
    if (Math.abs(dx) < 0.25) continue;
    of++;
    // right-handed people work to the left; crab stitch goes back to the right
    if ((dx < 0) === ((hand === 'right') !== !!g.rounds[S[k].round].reversed)) right++;
  }
  return { right, of };
}

describe('the place of work', () => {
  it('what comes next lies where the hand goes, in every kind of piece', () => {
    const files = [
      ...readdirSync(`${root}data/corpus`).filter((f) => f.endsWith('.cro')).map((f) => `data/corpus/${f}`),
      ...readdirSync(`${root}spec/fixtures`).filter((f) => f.endsWith('.cro')).map((f) => `spec/fixtures/${f}`),
      ...['blanket/hexagon', 'amigurumi/sphere', 'amigurumi/headbody', 'motif/classic-granny', 'motif/crab-square', 'doily/oval-mat-sc', 'edging/shell-v-insertion'].map((f) => `data/presets/${f}.cro`),
    ];
    let right = 0, of = 0;
    for (const f of files) { const p = read(f); if (p.graph.nodes.length > 5000) continue; const o = onwards(p, 'right'); right += o.right; of += o.of; }
    expect(of).toBeGreaterThan(15_000);
    // (the rest are arms and loops, which do go back on themselves)
    expect(right / of).toBeGreaterThan(0.96);
  });

  it('for the left hand everything is the mirror image', () => {
    for (const f of ['spec/fixtures/simple_doily.cro', 'data/corpus/granny-square-motif.cro', 'data/presets/amigurumi/sphere.cro']) {
      const p = read(f), L = chart(p), g = p.graph;
      for (const R of g.rounds) if (R.first >= 0) expect(turnsOver(L, g, R.index, 'left'), `${f} ${R.label}`).toBe(!turnsOver(L, g, R.index, 'right'));
      const o = onwards(p, 'left');
      expect(o.right / o.of).toBeGreaterThan(0.95);
    }
  });

  it('rows turn the piece over, rounds do not', () => {
    const rows = compile(['title: Scarf', '', 'Row 1: ch 21, sc in 2nd ch from hook, sc in next 19 chs. (20)', ...[2, 3, 4, 5].map((r) => `Row ${r}: ch 1, turn, sc in next 20 sts. (20)`)].join('\n'));
    const L = chart(rows), over = rows.graph.rounds.map((R) => turnsOver(L, rows.graph, R.index, 'right'));
    for (let r = 1; r < over.length; r++) expect(over[r], `row ${r + 1}`).toBe(!over[r - 1]);
    // straight up the page, however the stitches at the edges lean
    for (const r of [1, 2, 3]) { const s = seatAt(L, rows.graph, { first: rows.graph.rounds[r].first + 1, last: rows.graph.rounds[r].first + 1 }, 'right'); expect(s.ux).toBeCloseTo(0, 5); expect(s.uy).toBeCloseTo(-1, 5); }
    const d = read('spec/fixtures/simple_doily.cro'), D = chart(d);
    for (const R of d.graph.rounds) expect(turnsOver(D, d.graph, R.index, 'right')).toBe(false);
  });

  it('a corner of a granny square is turned over its stitches, not all at once', () => {
    const p = read('data/corpus/granny-square-motif.cro'), L = chart(p), g = p.graph, S = buildSteps(p).steps.filter((s) => s.round === 4 && s.first < g.rounds[4].last - 3);
    let turned = 0, most = 0;
    for (let k = 0; k + 1 < S.length; k++) {
      const a = seatAt(L, g, S[k], 'right'), b = seatAt(L, g, S[k + 1], 'right');
      const d = Math.atan2(a.ux * b.uy - a.uy * b.ux, a.ux * b.ux + a.uy * b.uy);
      turned += d; most = Math.max(most, Math.abs(d));
    }
    expect(Math.abs(turned)).toBeGreaterThan(1.8 * Math.PI);
    expect(most).toBeLessThan((60 * Math.PI) / 180);
  });
});
