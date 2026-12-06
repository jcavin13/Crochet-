/**
 * Chart of notation 3.15 (spec/notation.md; fixtures spec/fixtures/extra/n8): the drop-loop join,
 * the knot stitch, the roll stitch, the padding ring, short rows and a row worked along one side.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import type { Pattern } from '../graph';
import { chartToSvg, glyph, layoutChart, legendEntries } from './index';
import type { ChartLayout } from './types';

const N8 = fileURLToPath(new URL('../../../../spec/fixtures/extra/n8/', import.meta.url));
const CORPUS = fileURLToPath(new URL('../../../../data/corpus/', import.meta.url));
const load = (path: string): Pattern => {
  const r = compilePattern(readFileSync(path, 'utf8'));
  expect(r.pattern, path).toBeTruthy();
  return r.pattern!;
};
const lay = (p: Pattern): ChartLayout => layoutChart(p.graph, paramsFor(p));
const segs = (d: string) => (d.match(/L/g) ?? []).length;

describe('notation 3.15 on the chart', () => {
  it('drop-loop join: its own mark (a short loop-through connector), not a sl st dot, and its own legend entry', () => {
    const p = load(N8 + 'drop_petals.cro');
    const L = lay(p);
    const drops = p.graph.nodes.filter((n) => n.type === 'slst' && n.tag === 'drop');
    expect(drops.length).toBe(6);
    for (const d of drops) {
      const m = L.nodes[d.id];
      expect(m.symbol.key).toBe('slst:drop');
      const g = glyph(m);
      expect(g.fill).toBe('');
      expect(segs(g.stroke)).toBeGreaterThanOrEqual(2);
    }
    const lg = legendEntries(L);
    expect(lg.find((e) => e.key === 'slst:drop')?.abbr).toBe('drop loop');
    expect(lg.find((e) => e.key === 'slst:drop')?.count).toBe(6);
  });

  it('knot stitch: an elongated loop as long as its knot, no two overlapping; its own legend entry by length', () => {
    const p = load(N8 + 'knot_lattice.cro');
    const L = lay(p);
    const knots = p.graph.nodes.filter((n) => n.type === 'ch' && n.tag === 'knot');
    expect(knots.length).toBe(18);
    for (const k of knots) {
      const m = L.nodes[k.id];
      expect(m.symbol.tag).toBe('knot');
      expect(m.symbol.size).toBe(k.length);
      // longer than a chain's oval (0.5 across)
      expect(m.len!).toBeGreaterThan(0.75);
      // its stroke spans its length
      const xs = [...glyph(m).stroke.matchAll(/[ML]([-\d.]+) ([-\d.]+)/g)].map((q) => Math.hypot(+q[1] - m.x, +q[2] - m.y));
      expect(Math.max(...xs)).toBeGreaterThan(m.len! / 2 - 0.15);
    }
    // two knots one after the other: end to end
    for (let i = 0; i + 1 < knots.length; i++) {
      const a = L.nodes[knots[i].id], b = L.nodes[knots[i + 1].id];
      if (b.id !== a.id + 1) continue;
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeGreaterThanOrEqual(Math.min(a.len!, b.len!) * 0.95 - 1e-9);
    }
    // the longer knots of Rnd 3 drawn longer than those of Rnd 2 where they have room
    const lg = legendEntries(L);
    expect(lg.map((e) => e.abbr)).toEqual(expect.arrayContaining(['knot st (8 mm)', 'knot st (10 mm)']));
  });

  it('roll stitch and padding ring: a coil of wraps round the stem; a thick ring', () => {
    const p = load(N8 + 'roll_wheel.cro');
    const L = lay(p);
    const rolls = p.graph.nodes.filter((n) => n.type === 'hdc' && n.tag === 'roll');
    expect(rolls.length).toBe(8);
    for (const r of rolls) {
      const m = L.nodes[r.id];
      expect(m.symbol.key).toBe('roll8');
      // stem + bar + one line per wrap
      expect(segs(glyph(m).stroke)).toBeGreaterThanOrEqual(2 + 8);
      expect(segs(glyph({ ...m, symbol: { ...m.symbol, size: 4, key: 'roll4' } }).stroke)).toBe(2 + 4);
    }
    expect(L.ring).toMatchObject({ kind: 'padding', wraps: 15 });
    const lg = legendEntries(L);
    expect(lg.find((e) => e.key === 'roll8')?.abbr).toBe('8-wrap roll st');
    expect(lg.find((e) => e.key === 'pr')?.name).toMatch(/padding ring/);
    expect(lg.some((e) => e.key === 'mr')).toBe(false);
    const svg = chartToSvg(L);
    expect(svg).toContain('data-sym="pr"');
    // the Clark button starts on one too
    expect(lay(load(CORPUS + 'vintage-clark-button-5.cro')).ring?.kind).toBe('padding');
  });

  it('short rows: partial-width rows; the row two later goes on into the held stitches, named apart from spikes', () => {
    const p = load(N8 + 'short_row_wedge.cro');
    const g = p.graph;
    const L = lay(p);
    expect(g.rounds[1].short && g.rounds[2].short).toBe(true);
    const span = (k: number) => {
      const xs: number[] = [];
      for (let id = g.rounds[k].first; id <= g.rounds[k].last; id++) if (g.nodes[id].type === 'sc') xs.push(L.nodes[id].x);
      return Math.max(...xs) - Math.min(...xs);
    };
    expect(span(1)).toBeLessThan(span(0) * 0.75);
    expect(span(2)).toBeLessThan(span(1) * 0.6);
    // Row 4: 4 into Row 3, then 4 into the stitches of Row 1 that Row 2 left
    const R4 = g.rounds[3];
    let held = 0;
    for (let id = R4.first; id <= R4.last; id++) {
      const n = g.nodes[id];
      if (n.type !== 'sc') continue;
      const a = n.into[0];
      if (!('node' in a) || g.nodes[a.node].round !== 0) continue;
      held++;
      const m = L.nodes[id];
      expect(m.symbol.held).toBe(true);
      expect(m.symbol.key).toBe('sc:held');
      // its leg in the stitch of Row 1 it is worked into
      const A = L.nodes[a.node];
      expect(Math.hypot(m.legs[0].x - A.x, m.legs[0].y - A.y)).toBeLessThan(0.3);
      // level with the rest of its row
      expect(Math.abs(m.y - L.nodes[R4.first + 1].y)).toBeLessThan(0.3);
    }
    expect(held).toBe(4);
    const e = legendEntries(L).find((q) => q.key === 'sc:held')!;
    expect(e.name).toMatch(/short row/);
    expect(e.abbr).not.toMatch(/spike/);
  });

  it('a row worked along one side: turned 90°, a column beside the side, from the last row down to the first', () => {
    const p = load(N8 + 'side_edge.cro');
    const g = p.graph;
    const L = lay(p);
    const R = L.rounds[4];
    expect(R.side).toBe(true);
    let maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    for (const n of L.nodes) if (n.round < 4) { maxX = Math.max(maxX, n.x); minY = Math.min(minY, n.y); maxY = Math.max(maxY, n.y); }
    const sts: number[] = [];
    for (let id = R.first; id <= R.last; id++) if (g.nodes[id].type === 'sc') sts.push(id);
    expect(sts.length).toBe(8);
    for (const id of sts) {
      const m = L.nodes[id];
      // beside the block, standing out sideways
      expect(m.x).toBeGreaterThan(maxX + 0.3);
      expect(Math.abs(Math.cos(m.rot))).toBeGreaterThan(0.99);
      // its leg on the row end it is worked into
      const a = g.nodes[id].into[0];
      if (!('node' in a)) throw new Error('row end');
      expect(Math.abs(m.legs[0].y - L.nodes[a.node].y)).toBeLessThan(0.6);
      expect(m.y).toBeGreaterThan(minY - 1.2);
      expect(m.y).toBeLessThan(maxY + 1.2);
    }
    // in working order down the side (the last row first), each clear of the next
    for (let i = 1; i < sts.length; i++) expect(L.nodes[sts[i]].y - L.nodes[sts[i - 1]].y).toBeGreaterThan(0.55);
    expect(R.bounds.maxX).toBeGreaterThan(maxX + 1);
    expect(L.bounds.maxX).toBeGreaterThanOrEqual(R.bounds.maxX);
  });
});
