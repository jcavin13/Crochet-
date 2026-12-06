/**
 * Corner-to-corner bodies in the blanket studio (issue B1, notation.md 3.14): the row rule, the
 * written rows compiled for squares and rectangles of many sizes, counts per row, tile counts,
 * colours per tile, the border round the tiles, US/UK round trip and the swatch over the cap.
 */
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { compilePattern, parse, print } from '../notation';
import { colorOf, type Graph } from '../graph';
import { paramSetById } from '../params';
import { c2cTiles, planC2C } from '../chart/c2c';
import { C2C_BORDER_KINDS, c2cBodyLines, c2cCell, c2cRows, c2cTileColors } from './c2c';
import { DEFAULT_SPEC, designBlanket, plainCount, toUK, type BlanketSpec } from '.';
import { estimateYarnFromCounts } from '../yarn';

const P = paramSetById('worsted-4_5.0mm')!;
const errors = (src: string) => compilePattern(src).diagnostics.filter((d) => d.severity === 'error');

/** The body alone as a pattern (rows only), one colour. */
function bodyText(W: number, H: number, colors?: string[][], perTile = false): string {
  const t = colors ?? c2cTileColors(W, H, 'diagonal', (n) => Array(n).fill('A'));
  const lines = c2cBodyLines(W, H, t, c2cCell(P), perTile);
  const used = [...new Set(lines.flatMap((l) => [l.color, ...Object.keys(l.byColor ?? {})]))];
  const head = ['title: c2c', 'terms: US', ...(used.length > 1 ? [`colors: ${used.map((k) => `${k} ${k}col #${k === 'A' ? 'aaaaaa' : k === 'B' ? 'bbbbbb' : 'cccccc'}`).join('; ')}`] : []), ''];
  let prev: string | undefined;
  const rows = lines.map((l) => {
    const lab = used.length > 1 && l.color !== prev ? ` (${l.color})` : '';
    prev = l.endColor ?? l.color;
    return `Row ${l.n}${lab}: ${l.text}. ${l.count}`;
  });
  return [...head, ...rows].join('\n') + '\n';
}

const SIZES: [number, number][] = [[1, 1], [1, 2], [1, 5], [2, 1], [5, 1], [2, 2], [3, 3], [5, 5], [6, 6], [2, 7], [7, 2], [4, 6], [6, 4], [3, 8], [9, 5]];

describe('C2C row rule', () => {
  for (const [W, H] of SIZES) {
    it(`${W} x ${H}: every tile once, rows of min(d+1, W, H, W+H-1-d) tiles`, () => {
      const rows = c2cRows(W, H);
      expect(rows).toHaveLength(W + H - 1);
      const seen = new Set<string>();
      for (const r of rows) {
        expect(r.cells.length).toBe(Math.min(r.d + 1, W, H, W + H - 1 - r.d));
        for (const [i, j] of r.cells) {
          expect(i + j).toBe(r.d);
          expect(i >= 0 && i < W && j >= 0 && j < H).toBe(true);
          seen.add(`${i},${j}`);
        }
      }
      expect(seen.size).toBe(W * H);
      // increase rows to the shorter side, then straight rows (one side grows, one stays), then decrease rows
      const kind = rows.slice(1).map((r) => (r.startNew && r.endWork ? 'inc' : !r.startNew && !r.endWork ? 'dec' : 'straight'));
      const m = Math.min(W, H);
      expect(kind.filter((k) => k === 'inc')).toHaveLength(m - 1);
      expect(kind.filter((k) => k === 'straight')).toHaveLength(Math.abs(W - H));
      expect(kind.filter((k) => k === 'dec')).toHaveLength(m - 1);
      expect(kind.join(' ')).toMatch(/^(inc ?)*(straight ?)*(dec ?)*$/);
    });
  }
});

describe('C2C body compiles', () => {
  for (const [W, H] of SIZES) {
    it(`${W} x ${H}: 0 errors, 4 sts and one ch-3 sp per tile, counts as annotated`, () => {
      const src = bodyText(W, H);
      const { pattern, diagnostics } = compilePattern(src);
      expect(diagnostics.filter((d) => d.severity === 'error')).toEqual([]);
      expect(diagnostics.filter((d) => d.severity === 'warning')).toEqual([]);
      const g = pattern!.graph;
      const rows = c2cRows(W, H);
      expect(g.rounds).toHaveLength(rows.length);
      expect(g.rounds.map((R) => R.stitchCount)).toEqual(rows.map((r) => 4 * r.cells.length));
      const tiles = g.rounds.map((R) => g.spaces.filter((s) => s.round === R.index && s.chains.length === 3).length);
      expect(tiles).toEqual(rows.map((r) => r.cells.length));
      expect(tiles.reduce((a, b) => a + b, 0)).toBe(W * H);
      // the annotation is the tile count
      for (const [k, line] of src.split('\n').filter((l) => l.startsWith('Row')).entries()) expect(line.endsWith(`(${rows[k].cells.length} ch-3 sp${rows[k].cells.length === 1 ? '' : 's'})`)).toBe(true);
      // the closed-form node count is the compiled one
      const keys = c2cBodyLines(W, H, c2cTileColors(W, H, 'diagonal', (n) => Array(n).fill('A')), c2cCell(P), false);
      expect(keys.reduce((a, l) => a + Object.values(l.keys).reduce((x, y) => x + y, 0), 0)).toBe(g.nodes.length);
      expect(keys.reduce((a, l) => a + (l.keys.dc ?? 0), 0)).toBe(g.nodes.filter((n) => n.type === 'dc').length);
    });
  }
  it('the 5 x 5 square has the per-row counts of the reference fixture', () => {
    const fx = compilePattern(readFileSync(resolve(__dirname, '../../../../spec/fixtures/extra/blanket2/c2c_square_5.cro'), 'utf8')).pattern!.graph;
    const ours = compilePattern(bodyText(5, 5)).pattern!.graph;
    expect(ours.rounds.map((R) => R.stitchCount)).toEqual(fx.rounds.map((R) => R.stitchCount));
    expect(ours.nodes.length).toBe(fx.nodes.length);
    // the chart lays the tiles out on the same 5 x 5 grid
    expect(planC2C(c2cTiles(ours)!)!.cell).toEqual(planC2C(c2cTiles(fx)!)!.cell);
  });
  it('per-tile colours: "change to X" before a tile, every tile in its colour', () => {
    for (const [W, H] of [[6, 4], [4, 6], [5, 5], [1, 4]] as [number, number][]) {
      for (const by of ['across', 'up'] as const) {
        const t = c2cTileColors(W, H, by, (n) => Array.from({ length: n }, (_, q) => 'ABC'[Math.floor(q / 2) % 3]));
        const src = bodyText(W, H, t, true);
        const { pattern, diagnostics } = compilePattern(src);
        expect(diagnostics.filter((d) => d.severity !== 'info')).toEqual([]);
        const g = pattern!.graph;
        // each tile's 3 dc are in the tile's colour: walk the rows and tiles in order
        const rows = c2cRows(W, H);
        const one = new Set(t.flat()).size === 1;
        for (const R of g.rounds) {
          const dcs = g.nodes.filter((n) => n.round === R.index && n.type === 'dc');
          const cells = rows[R.index].cells;
          expect(dcs).toHaveLength(3 * cells.length);
          cells.forEach(([i, j], k) => { for (let q = 0; q < 3; q++) expect(colorOf(g, dcs[3 * k + q].id)).toBe(one ? undefined : t[i][j]); });
        }
      }
    }
  });
});

const spec = (p: Partial<BlanketSpec> = {}): BlanketSpec => ({
  ...DEFAULT_SPEC, size: { widthCm: 30, heightCm: 30 }, body: { pattern: 'c2c' }, stripes: { kind: 'even', rows: 3, colors: ['A', 'B', 'C'] },
  border: { ...DEFAULT_SPEC.border, layers: [{ kind: 'sc', color: 'E' }, { kind: 'hdc', color: 'A' }] }, ...p,
});

function nodesByColor(g: Graph): Record<string, number> {
  const out: Record<string, number> = {};
  for (const n of g.nodes) { const c = colorOf(g, n.id) ?? '?'; out[c] = (out[c] ?? 0) + 1; }
  return out;
}

describe('C2C blankets in the studio', () => {
  const cases: [string, Partial<BlanketSpec>][] = [
    ['square, diagonal stripes', {}],
    ['rectangle, horizontal stripes', { size: { widthCm: 40, heightCm: 25 }, c2c: { colorBy: 'across' } }],
    ['tall rectangle, vertical stripes', { size: { widthCm: 20, heightCm: 45 }, c2c: { colorBy: 'up' } }],
    ['no border', { size: { widthCm: 25, heightCm: 35 }, border: { ...DEFAULT_SPEC.border, enabled: false } }],
    ['every plain border kind, crab last', { size: { widthCm: 22, heightCm: 30 }, border: { ...DEFAULT_SPEC.border, layers: C2C_BORDER_KINDS.map((kind, i) => ({ kind, color: 'ABCDE'[i] })) } }],
    ['one tile wide, with its border (B1)', { size: { widthCm: 2, heightCm: 12 } }],
    ['one tile wide, picot edge', { size: { widthCm: 12, heightCm: 2 }, border: { ...DEFAULT_SPEC.border, layers: [{ kind: 'sc', color: 'E' }, { kind: 'picot', color: 'A' }] } }],
    ['shell edge after a set-up round (B1)', { border: { ...DEFAULT_SPEC.border, layers: [{ kind: 'sc', color: 'E' }, { kind: 'shell', color: 'A' }] } }],
    ['shell edge on a rectangle, crab last', { size: { widthCm: 40, heightCm: 25 }, border: { ...DEFAULT_SPEC.border, layers: [{ kind: 'crab', color: 'B' }, { kind: 'shell', color: 'A' }] } }],
    ['shell edge on a tall rectangle', { size: { widthCm: 20, heightCm: 45 }, c2c: { colorBy: 'up' }, border: { ...DEFAULT_SPEC.border, layers: [{ kind: 'hdc', color: 'E' }, { kind: 'shell', color: 'A' }] } }],
    ['picot edge (B1)', { size: { widthCm: 35, heightCm: 20 }, border: { ...DEFAULT_SPEC.border, layers: [{ kind: 'sc', color: 'E' }, { kind: 'picot', color: 'A' }] } }],
  ];
  for (const [name, p] of cases) {
    it(`${name}: compiles whole with 0 errors; sizes, counts, tiles and colours from the closed form`, () => {
      const d = designBlanket(spec(p));
      expect(d.c2c).toBeDefined();
      expect(d.compiled).toBe('full');
      expect(d.diagnostics.full.filter((x) => x.severity !== 'info')).toEqual([]);
      expect(d.diagnostics.swatch.filter((x) => x.severity !== 'info')).toEqual([]);
      expect(d.warnings).toEqual([]);
      if (p.border?.enabled !== false) {
        // every border kind asked for is worked (B1): nothing dropped, one round per layer (+ a set-up round before shells)
        const want = (p.border?.layers ?? spec().border.layers).length + 1;
        expect(d.lines.filter((l) => l.section === 'border').length).toBeGreaterThanOrEqual(want);
        expect(d.checks.polygon.every((x) => x.class === 'flat'), JSON.stringify(d.checks.polygon)).toBe(true);
      }
      const g = d.pattern!.graph;
      const { W, H } = d.c2c!;
      expect(d.counts.nodes).toBe(g.nodes.length);
      expect(d.counts.rows).toBe(W + H - 1);
      // per row: stitches and tiles as annotated
      const body = d.lines.filter((l) => l.label === 'Row');
      body.forEach((l, k) => {
        const tiles = Number(/^\((\d+) ch-3 sps?\)$/.exec(l.count)![1]);
        expect(g.rounds[k].stitchCount).toBe(4 * tiles);
        expect(g.spaces.filter((s) => s.round === k && s.chains.length === 3).length).toBe(tiles);
      });
      expect(body.reduce((a, l) => a + Number(/\d+/.exec(l.count)![0]), 0)).toBe(W * H);
      // border rounds: the engine's counts are the compiler's
      d.lines.filter((l) => l.label === 'Rnd').forEach((l, k) => expect(plainCount(l.count)).toBe(g.rounds[body.length + k].stitchCount));
      // yarn per colour: the nodes of each colour, as compiled
      const byColor = Object.fromEntries(Object.entries(d.counts.byColor).map(([c, k]) => [c, Object.values(k).reduce((a, b) => a + b, 0)]));
      expect(byColor).toEqual(nodesByColor(g));
      expect(estimateYarnFromCounts(d.counts.keys, d.params).net.meters).toBeGreaterThan(0);
      // size from the tile size
      expect(d.size.body!.widthCm).toBeCloseTo((W * d.c2c!.cellMm) / 10, 1);
      // the chart / 3D swatch is the tiles alone, and compiles
      expect(d.swatch!.graph.rounds.every((R) => R.kind === 'row')).toBe(true);
    });
  }
  it('fits the tiles to the target size', () => {
    const d = designBlanket(spec({ size: { widthCm: 60, heightCm: 40 } }));
    expect(Math.abs(d.size.achieved.widthCm - 60)).toBeLessThan(d.c2c!.cellMm / 10);
    expect(Math.abs(d.size.achieved.heightCm - 40)).toBeLessThan(d.c2c!.cellMm / 10);
    expect(d.c2c!.W).toBeGreaterThan(d.c2c!.H);
    expect(d.checks.edges.every((e) => e.class === 'ok')).toBe(true);
    expect(d.checks.polygon.every((p) => p.class === 'flat')).toBe(true);
  });
  it('tile size follows the gauge', () => {
    const a = designBlanket(spec({ size: { widthCm: 50, heightCm: 50 }, border: { ...DEFAULT_SPEC.border, enabled: false } }));
    const b = designBlanket(spec({ size: { widthCm: 50, heightCm: 50 }, border: { ...DEFAULT_SPEC.border, enabled: false }, gauge: { sts: 12, rows: 6 } }));
    expect(b.c2c!.cellMm).toBeGreaterThan(a.c2c!.cellMm);
    expect(b.c2c!.W).toBeLessThan(a.c2c!.W);
  });
  it('drops border kinds it cannot place round the tiles, with the reason', () => {
    const d = designBlanket(spec({ border: { ...DEFAULT_SPEC.border, layers: [{ kind: 'sc', color: 'E' }, { kind: 'granny', color: 'A' }] } }));
    expect(d.warnings.join(' ')).toMatch(/Not worked on a C2C body: granny round/);
    expect(d.lines.filter((l) => l.section === 'border')).toHaveLength(2);
    expect(d.diagnostics.full.filter((x) => x.severity === 'error')).toEqual([]);
  });
  it('shells on C2C (B1): every physical side is whole shells, a fan in each corner, the compiler\'s corners on a shell or an sc', () => {
    for (const size of [{ widthCm: 30, heightCm: 30 }, { widthCm: 50, heightCm: 22 }, { widthCm: 18, heightCm: 40 }]) {
      const d = designBlanket(spec({ size, border: { ...DEFAULT_SPEC.border, layers: [{ kind: 'sc', color: 'E' }, { kind: 'shell', color: 'A' }] } }));
      const b = d.lines.filter((l) => l.section === 'border');
      expect(b.map((l) => l.note)).toEqual(['edge round: sc round the tiles, 3 sc at each corner', 'Single crochet round', expect.stringMatching(/^set-up round/), 'Shell edging']);
      const shell = b[b.length - 1].text;
      // 4 corner fans + shells; never "in corner" with a skip
      expect(shell).not.toMatch(/sk next corner/);
      expect((shell.match(/5 dc in corner/g) ?? []).length).toBeGreaterThanOrEqual(2);
      expect(d.diagnostics.full.filter((x) => x.severity !== 'info')).toEqual([]);
      // the shell round: 5 dc groups and sc only; its stitch count is 6 per shell (5 dc + sc) round the four sides
      const g = d.pattern!.graph;
      const last = g.rounds[g.rounds.length - 1];
      const types = new Set(g.nodes.filter((n) => n.round === last.index && !['ch', 'slst'].includes(n.type)).map((n) => n.type));
      expect([...types].sort()).toEqual(['dc', 'sc']);
    }
    // a strip one tile wide: straight after the edge round its short sides cannot take whole shells —
    // said so, not worked; after an sc round they can
    const s = designBlanket(spec({ size: { widthCm: 2, heightCm: 20 }, border: { ...DEFAULT_SPEC.border, layers: [{ kind: 'shell', color: 'A' }] } }));
    expect(s.warnings.join(' ')).toMatch(/Shell edging not worked/);
    expect(s.diagnostics.full.filter((x) => x.severity === 'error')).toEqual([]);
    const s2 = designBlanket(spec({ size: { widthCm: 2, heightCm: 20 }, border: { ...DEFAULT_SPEC.border, layers: [{ kind: 'sc', color: 'E' }, { kind: 'shell', color: 'A' }] } }));
    expect(s2.c2c!.W).toBe(1);
    expect(s2.warnings).toEqual([]);
    expect(s2.lines.filter((l) => l.section === 'border').map((l) => l.note).pop()).toBe('Shell edging');
    expect(s2.diagnostics.full.filter((x) => x.severity !== 'info')).toEqual([]);
  });
  it('round-trips US / UK: the UK text compiles to the same graph, and prints back to US', () => {
    for (const p of [{}, { size: { widthCm: 35, heightCm: 20 }, c2c: { colorBy: 'across' as const } }]) {
      const us = designBlanket(spec(p));
      const uk = designBlanket(spec({ ...p, terms: 'UK' }));
      expect(uk.text).toMatch(/terms: UK/);
      expect(uk.text).toMatch(/3 tr in same sp/);
      expect(uk.diagnostics.full.filter((x) => x.severity !== 'info')).toEqual([]);
      const a = us.pattern!.graph, b = uk.pattern!.graph;
      expect(b.nodes.map((n) => n.type)).toEqual(a.nodes.map((n) => n.type));
      expect(b.rounds.map((R) => R.stitchCount)).toEqual(a.rounds.map((R) => R.stitchCount));
      expect(toUK(us.text)).toBe(uk.text);
      const back = print(parse(uk.text).ast, { terms: 'US' });
      expect(errors(back)).toEqual([]);
      expect(compilePattern(back).pattern!.graph.nodes.length).toBe(a.nodes.length);
    }
  });
  it('over the stitch cap: the whole pattern is written and counted, a swatch is compiled', () => {
    const d = designBlanket(spec({ size: { widthCm: 127, heightCm: 152 } }));
    expect(d.counts.nodes).toBeGreaterThan(50_000);
    expect(d.compiled).toBe('swatch');
    expect(d.pattern).toBeUndefined();
    expect(d.swatch).toBeDefined();
    expect(d.diagnostics.swatch.filter((x) => x.severity === 'error')).toEqual([]);
    expect(d.warnings.join(' ')).toMatch(/more than the 50,000/);
    // still exact: a smaller cap compiles a mid-size one whole with the same node count
    const m = designBlanket(spec({ size: { widthCm: 60, heightCm: 70 } }));
    expect(m.counts.nodes).toBe(m.pattern!.graph.nodes.length);
    // the swatch keeps the shape: taller than wide
    expect(d.c2c!.swatch.H).toBeGreaterThan(d.c2c!.swatch.W);
  });
});
