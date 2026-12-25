/** The chart of a shawl in turned rows: drawn as it lies pinned out (spec/physics.md 7.9), not as rows one above the other. */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { layoutChart } from './index';

const chart = (name: string) => { const p = compilePattern(readFileSync(new URL(`../../../../spec/fixtures/extra/blocking/${name}.cro`, import.meta.url), 'utf8')).pattern!; return { g: p.graph, c: layoutChart(p.graph, paramsFor(p)) }; };

describe('the chart of a shawl', () => {
  for (const name of ['shawl_triangle', 'shawl_half_circle', 'shawl_crescent']) it(`${name}: every stitch has its place, the rows go down from the long edge`, () => {
    const { g, c } = chart(name), at = new Map(c.nodes.map((n) => [n.id, n]));
    expect(c.nodes).toHaveLength(g.nodes.length);
    for (const n of c.nodes) for (const v of [n.x, n.y, n.cx, n.cy, n.rot, ...n.legs.flatMap((l) => [l.x, l.y])]) expect(Number.isFinite(v)).toBe(true);
    // the middle of each row lies lower than that of the row before it
    const mid = g.rounds.map((r) => { const st = c.nodes.filter((n) => n.id >= r.first && n.id <= r.last && g.nodes[n.id].type !== 'ch'), near = [...st].sort((a, b) => Math.abs(a.x) - Math.abs(b.x))[0]; return near.y; });
    for (let r = 1; r < mid.length; r++) expect(mid[r]).toBeGreaterThan(mid[r - 1]);
    // odd rows run from left to right, even ones back
    g.rounds.forEach((r, k) => { const a = at.get(r.first)!, b = at.get(r.last)!; expect(Math.sign(b.x - a.x)).toBe(k % 2 ? -1 : 1); });
    // everything is inside the picture
    for (const n of c.nodes) { expect(n.x).toBeGreaterThan(c.bounds.minX); expect(n.x).toBeLessThan(c.bounds.maxX); expect(n.y).toBeGreaterThan(c.bounds.minY - 1e-9); expect(n.y).toBeLessThan(c.bounds.maxY); }
  });
  it('a stitch stands on what it is worked into, no longer than its height and a little', () => {
    const { g, c } = chart('shawl_triangle');
    for (const n of c.nodes) { const t = g.nodes[n.id].type; if (t !== 'dc' || !n.legs.length) continue; const l = Math.hypot(n.x - n.legs[0].x, n.y - n.legs[0].y); expect(l).toBeGreaterThan(0.6); expect(l).toBeLessThan(3.2); }
  });
  it('a rectangle keeps the drawing it had', () => {
    const p = compilePattern('notation: 2\nFoundation: ch 11.\nRow 1: sc in 2nd ch from hook, sc in each ch across.\nRows 2-9: ch 1, sc in each st across.').pattern!, c = layoutChart(p.graph, paramsFor(p));
    // rows one above the other, the last one on top
    const y = (r: number) => c.nodes.find((n) => n.id === p.graph.rounds[r].last)!.y;
    expect(y(9)).toBeLessThan(y(1));
  });
});
