/**
 * Chart follow-up (round 3c): corner-to-corner rectangles and bordered C2C blankets from the
 * blanket studio, per-tile colours, a foundation chain written at the start of Row 1, and the
 * reverse sc glyph at phone width.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramSetById, paramsFor } from '../params';
import type { Pattern } from '../graph';
import { c2cBodyLines, c2cCell, c2cTileColors } from '../blanket/c2c';
import { C2C_BORDER_KINDS, DEFAULT_SPEC, designBlanket, type BlanketSpec } from '../blanket';
import { c2cTileFills, glyph, layoutChart, lodGlyph, yarnColorsOf } from './index';
import { c2cTiles, planC2C } from './c2c';
import type { ChartLayout } from './types';

const P = paramSetById('worsted-4_5.0mm')!;
const CORPUS = fileURLToPath(new URL('../../../../data/corpus/', import.meta.url));
const compile = (text: string): Pattern => {
  const r = compilePattern(text);
  expect(r.pattern, r.diagnostics?.map((d) => d.message).join('; ')).toBeTruthy();
  return r.pattern!;
};
const legLen = (L: ChartLayout, id: number) => Math.max(0, ...L.nodes[id].legs.map((l) => Math.hypot(L.nodes[id].x - l.x, L.nodes[id].y - l.y)));

/** A W × H C2C body (rows only), coloured in horizontal stripes of A, B, C. */
function body(W: number, H: number): { text: string; colors: string[][] } {
  const colors = c2cTileColors(W, H, 'across', (n) => Array.from({ length: n }, (_, q) => 'ABC'[q % 3]));
  const lines = c2cBodyLines(W, H, colors, c2cCell(P), true);
  let prev: string | undefined;
  const rows = lines.map((l) => {
    const lab = l.color !== prev ? ` (${l.color})` : '';
    prev = l.endColor ?? l.color;
    return `Row ${l.n}${lab}: ${l.text}. ${l.count}`;
  });
  return { text: ['title: c2c', 'terms: US', 'params: worsted-4_5.0mm', 'colors: A red #c0392b; B blue #2e86c1; C gold #f1c40f', '', ...rows].join('\n') + '\n', colors };
}

describe('C2C rectangles: a grid of W × H tiles', () => {
  for (const [W, H] of [[6, 4], [4, 6], [1, 5], [5, 1], [3, 8], [9, 5], [2, 2]] as [number, number][]) {
    it(`${W} x ${H}: every tile in its own cell, rows on the diagonals, no leg across the piece`, () => {
      const { text, colors } = body(W, H);
      const p = compile(text);
      const plan = planC2C(c2cTiles(p.graph)!)!;
      expect(plan).toBeTruthy();
      expect([plan.w, plan.h]).toEqual([W, H]);
      expect(new Set(plan.cell.map((c) => `${c.i},${c.j}`)).size).toBe(W * H);
      plan.tiles.forEach((t, k) => expect(plan.cell[k].i + plan.cell[k].j).toBe(t.row));
      const L = layoutChart(p.graph, paramsFor(p));
      expect(L.c2c).toMatchObject({ w: W, h: H, n: Math.max(W, H) });
      const c = L.c2c!.cell;
      for (const n of L.nodes) {
        expect(legLen(L, n.id)).toBeLessThan(c);
        expect(n.x).toBeGreaterThan(-0.5);
        expect(n.x).toBeLessThan(W * c + 0.5);
        expect(n.y).toBeLessThan(0.5);
        expect(n.y).toBeGreaterThan(-H * c - 0.5);
      }
      // per-tile colours: each cell filled in its tile's colour (the studio's tile (i, j): i across, j up)
      const yarn = yarnColorsOf(p)!;
      expect(L.c2c!.tiles).toHaveLength(W * H);
      for (const t of L.c2c!.tiles) {
        const i = Math.round(t.x / c), j = Math.round(-t.y / c);
        expect(yarn.colorOf(t.node), `tile ${i},${j}`).toBe(colors[i][j]);
      }
      const fills = c2cTileFills(L, yarn);
      expect(fills.map((f) => f.key).sort()).toEqual([...new Set(colors.flat())].sort());
      expect(fills.reduce((a, f) => a + (f.d.match(/M/g) ?? []).length, 0)).toBe(W * H);
    });
  }
});

describe('bordered C2C blankets: the border round the tile grid', () => {
  const spec = (p: Partial<BlanketSpec>): BlanketSpec => ({
    ...DEFAULT_SPEC, construction: 'rect', size: { widthCm: 25, heightCm: 18 }, body: { pattern: 'c2c' }, c2c: { colorBy: 'diagonal' },
    stripes: { kind: 'even', rows: 2, colors: ['A', 'B'] }, ...p,
  });
  const cases: [string, Partial<BlanketSpec>][] = [
    ['sc edge and crab stitch', { border: { ...DEFAULT_SPEC.border, enabled: true, layers: [{ kind: 'sc', color: 'E' }, { kind: 'crab', color: 'A' }] } }],
    ['every plain kind, tall', { size: { widthCm: 22, heightCm: 30 }, border: { ...DEFAULT_SPEC.border, enabled: true, layers: C2C_BORDER_KINDS.map((kind, i) => ({ kind, color: 'ABCDE'[i] })) } }],
  ];
  for (const [name, p] of cases) {
    it(`${name}: tiles on their grid, every border round outside it, short legs`, () => {
      const d = designBlanket(spec(p));
      const g = d.pattern!.graph;
      const L = layoutChart(g, d.params);
      expect(L.c2c).toMatchObject({ w: d.c2c!.W, h: d.c2c!.H });
      expect(L.shape?.kind).toBe('border');
      const c = L.c2c!.cell, w = L.c2c!.w * c, h = L.c2c!.h * c;
      const border = L.rounds.filter((r) => r.border);
      expect(border.length).toBe(d.lines.filter((l) => l.label === 'Rnd').length);
      for (const R of border) {
        expect(R.short.startsWith('R')).toBe(true);
        for (let id = R.first; id <= R.last; id++) {
          const n = L.nodes[id];
          // outside the grid (a stitch's top), its legs short
          const out = Math.max(-n.x, n.x - w, n.y, -h - n.y);
          if (n.kind === 'stitch') expect(out, `${R.label} node ${id}`).toBeGreaterThan(0.2);
          if (n.kind === 'stitch') expect(legLen(L, id), `${R.label} node ${id}`).toBeLessThan(2.6);
        }
      }
      // the row numbers stand beyond the border
      const outer = Math.max(...border.map((r) => r.rOuter));
      for (const R of L.rounds.filter((r) => !r.border && r.first >= 0)) {
        const out = Math.max(-R.labelAt.x, R.labelAt.x - w, R.labelAt.y, -h - R.labelAt.y);
        expect(out).toBeGreaterThan(outer);
      }
    });
  }
});

describe('a foundation chain written at the start of Row 1', () => {
  it('is laid out as a line under the row, the row standing on it', () => {
    // "Row 1: ch 21, sc in 2nd ch from hook, sc in each ch across."
    const p = compile(readFileSync(`${CORPUS}vintage-kerzman-shell-stitch.cro`, 'utf8'));
    expect(p.graph.rounds[0].kind).toBe('row');
    const L = layoutChart(p.graph, paramsFor(p));
    expect(L.mode).toBe('rows');
    expect(L.rounds).toHaveLength(p.graph.rounds.length);
    const R = L.rounds[0];
    expect(R.first).toBe(p.graph.rounds[0].first);
    expect(R.foundation).toBeGreaterThan(R.first);
    const chains = L.nodes.slice(R.first, R.foundation! + 1);
    const sts = L.nodes.slice(R.foundation! + 1, R.last + 1).filter((n) => n.type === 'sc');
    expect(sts.length).toBe(20);
    // the chain on one level, below every stitch of the row, a stitch width apart
    const ys = chains.map((n) => n.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.3);
    for (const s of sts) expect(s.y).toBeLessThan(Math.min(...ys) - 0.5);
    const xs = chains.map((n) => n.x).sort((a, b) => a - b);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(0.4);
    // every sc stands over the chain it is worked into
    for (const s of sts) for (const l of s.legs) { expect(l.y).toBeGreaterThan(Math.min(...ys) - 0.4); expect(Math.abs(l.x - s.x)).toBeLessThan(0.3); }
  });
  it('the same piece with its own Foundation line (the belt): Row 1 stands on it, its counting chain over the last chain', () => {
    const p = compile(readFileSync(`${CORPUS}vintage-clark-popcorn-belt.cro`, 'utf8'));
    const g = p.graph;
    expect(g.rounds[0].kind).toBe('foundation');
    expect(g.rounds[1].turned).toBe(false);
    const L = layoutChart(g, paramsFor(p));
    expect(L.rounds[0].foundation).toBeUndefined();
    const R1 = L.rounds[1];
    const tchTop = L.nodes.slice(R1.first, R1.last + 1).find((n) => g.nodes[n.id].countsAs)!;
    const a = g.nodes[tchTop.id].into[0];
    expect(a && 'node' in a && a.node).toBe(g.rounds[0].last);
    // the counting chain rises straight over the last foundation chain, each dc over its chain
    expect(Math.abs(tchTop.x - L.nodes[g.rounds[0].last].x)).toBeLessThan(0.3);
    for (let id = R1.first; id <= R1.last; id++) {
      const n = L.nodes[id];
      if (n.type !== 'dc') continue;
      const t = g.nodes[id].into[0] as { node: number };
      expect(Math.abs(n.x - L.nodes[t.node].x), `dc ${id}`).toBeLessThan(0.3);
      expect(n.y).toBeLessThan(L.nodes[t.node].y - 0.8);
    }
  });
  it('a C2C tile\'s 3 base chains are not a foundation', () => {
    const p = compile(body(3, 3).text);
    expect(layoutChart(p.graph, paramsFor(p)).rounds[0].foundation).toBeUndefined();
  });
});

describe('reverse sc (crab stitch) glyph', () => {
  const p = compile([
    'title: crab circle', 'params: worsted-4_5.0mm',
    'Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 11 dc in ring, join. (12)',
    'Rnd 2: ch 1, sc in each st around, join. (12)',
    'Rnd 3: ch 1, do not turn, rsc in each st around, join. (12)',
  ].join('\n'));
  const L = layoutChart(p.graph, paramsFor(p));
  const sc = L.nodes.find((n) => n.type === 'sc')!, rsc = L.nodes.find((n) => n.type === 'rsc')!;
  const extent = (d: string, n: { x: number; y: number }) => {
    const nums = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);
    let m = 0;
    for (let i = 0; i + 1 < nums.length; i += 2) m = Math.max(m, Math.hypot(nums[i] - n.x, nums[i + 1] - n.y));
    return m;
  };
  it('stands apart from a plain sc: a half circle round the cross, larger than the sc', () => {
    const a = glyph(sc).stroke, b = glyph(rsc).stroke;
    expect(b).toContain('C');
    expect(b.length).toBeGreaterThan(2 * a.length);
    // the curl reaches round the cross on both sides
    const ca = { x: rsc.x, y: rsc.y };
    expect(extent(b, ca)).toBeGreaterThan(0.5);
  });
  it('and at the far zoom tiers too', () => {
    expect(lodGlyph(rsc).stroke).not.toBe(lodGlyph({ ...rsc, symbol: { ...rsc.symbol, base: 'sc' } }).stroke);
  });
});
