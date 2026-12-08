/**
 * Independent audit 2 (docs/audit/2026-12-08-independent-audit-2.md, Section 3): crash, NaN and
 * export defects of the chart engine, each with the case that showed it.
 */
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { paramsFor } from '../params';
import { compilePattern } from '../notation';
import { designBlanket } from '../blanket';
import { specFromQuery } from '../../features/chart/swatch';
import { chartToSvg, glyph, layoutChart, scFeet, startMarkPath } from './index';
import type { ChartLayout, ChartNode, Pt, SymbolSpec } from './types';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const layOf = (text: string): ChartLayout => {
  const p = compilePattern(text).pattern;
  if (!p) throw new Error('pattern does not compile');
  return layoutChart(p.graph, paramsFor(p));
};
const fileChart = (rel: string) => layOf(readFileSync(ROOT + rel, 'utf8'));
const num = '-?(?:\\d+\\.?\\d*|\\.\\d+)(?:[eE][-+]?\\d+)?';
/** Line segments of a glyph stroke made of `M x y L x y` pairs. */
const segs = (d: string): [Pt, Pt][] => [...d.matchAll(new RegExp(`M(${num}) (${num})L(${num}) (${num})`, 'g'))].map((m) => [{ x: +m[1], y: +m[2] }, { x: +m[3], y: +m[4] }]);
const sym = (base: SymbolSpec['base'], hatches: number, extra: Partial<SymbolSpec> = {}): SymbolSpec => ({ key: base, base, legs: 1, cluster: false, hatches, ...extra });
const node = (id: number, type: SymbolSpec['base'], T: Pt, leg: Pt, s: SymbolSpec): ChartNode => ({
  id, round: 0, kind: 'stitch', type, symbol: s, x: T.x, y: T.y, rot: Math.atan2(T.y - leg.y, T.x - leg.x), legs: [leg], cx: T.x, cy: T.y, s: 0, course: true, r: Math.hypot(T.x, T.y),
});

describe('layout: crashes and corrupted paths', () => {
  it('a row with an edge fan followed by an empty row ("Row 3: fasten off.") lays out', () => {
    // (sideNext read the next row's nodes from R.first = -1)
    const text = ['Row 1: ch 10, sc in 2nd ch from hook, sc in each ch across. (9)', 'Row 2: ch 1, 5 dc in next st, sc in next 8 sts. (13)', 'Row 3: fasten off.'].join('\n');
    expect(() => layOf(text)).not.toThrow();
  });

  it('a ring made inside a row of a ripple keeps its circle when the rows are drawn as waves', () => {
    // (applyWave read every pair of numbers in a path as a point, so a relative arc's radii and
    // flags were sheared like coordinates)
    const d0 = designBlanket(specFromQuery(new URLSearchParams('blanket=rect:ripple:sc,sc'))!, undefined, { fullLimit: 0 });
    // (the swatch's rows, without its colour changes)
    const lines = (d0.swatch as unknown as { notation: string }).notation.split('\n').filter((l) => /^(Foundation|Row)/.test(l)).map((l) => l.replace(/ \([A-Z]\):/, ':'));
    const row = lines.find((l) => l.startsWith('Rows 2-4: '))!.slice('Rows 2-4: '.length);
    const ring = row.replace('3 dc in next st* x2,', '3 dc in next st* x2, ch 6, ss in 6th ch from hook to form ring,');
    expect(ring).not.toBe(row);
    const L = layOf([lines[0], lines[1], 'Row 2: ' + row, 'Row 3: ' + ring, 'Row 4: ' + row].join('\n'));
    expect(L.wave).toBeTruthy();
    const sp = L.spaces.find((s) => s.kind === 'ring')!;
    expect(sp).toBeDefined();
    const arcs = [...sp.d.matchAll(new RegExp(`[aA](${num}) (${num}) (${num}) (${num}) (${num})`, 'g'))];
    expect(arcs.length).toBe(2);
    for (const m of arcs) {
      expect(Math.abs(+m[1] - +m[2]), sp.d).toBeLessThan(1e-6); // a circle: rx = ry
      expect(+m[1]).toBeGreaterThan(0.3);
      expect(['0', '1']).toContain(m[4]); // large-arc flag
      expect(['0', '1']).toContain(m[5]); // sweep flag
    }
  });
});

describe('symbols: the feet of stems on single crochets', () => {
  // an sc standing straight up (dir at 30° from the vertical), long enough for a full-size cross
  const dir = { x: Math.sin(Math.PI / 6), y: -Math.cos(Math.PI / 6) };
  const leg = { x: 0, y: 0 }, T = { x: dir.x * 2, y: dir.y * 2 };
  const sc = node(0, 'sc', T, leg, sym('sc', 0));
  // its cross (symbols.ts scCross): centre 0.42 below the top, half-size 0.21
  const C = { x: T.x - dir.x * 0.42, y: T.y - dir.y * 0.42 }, a = 0.21;
  const along = (p: Pt) => (p.x - C.x) * dir.x + (p.y - C.y) * dir.y;

  it("a stem starts where its line leaves the cross's outline, for the '×' and for the '+' cross", () => {
    const fx = scFeet([sc])(T)!, fp = scFeet([sc], { sc: 'plus' })(T)!;
    // the outline through the arms' ends: a ×'s a square of half-side a/√2, a +'s a diamond of half-diagonal a
    const ax = Math.abs(dir.x), ay = Math.abs(dir.y);
    expect(along(fx)).toBeCloseTo(a / Math.SQRT2 / Math.max(ax, ay), 6);
    expect(along(fp)).toBeCloseTo(a / (ax + ay), 6);
    // (on that outline: the square's edge, the diamond's edge)
    expect(Math.max(Math.abs(fx.x - C.x), Math.abs(fx.y - C.y))).toBeCloseTo(a / Math.SQRT2, 6);
    expect(Math.abs(fp.x - C.x) + Math.abs(fp.y - C.y)).toBeCloseTo(a, 6);
  });

  it("a dc standing on an sc: its hatch is slanted across the stem as drawn (from the cross), not the sc's top", () => {
    // (a short dc leaning across the sc: its stem from the cross turns about 7° from the line to the sc's top)
    const dc = node(1, 'dc', { x: T.x + 2, y: T.y - 0.6 }, T, sym('dc', 1));
    const feet = scFeet([sc, dc]);
    const s = segs(glyph(dc, { feet }).stroke);
    const [A, Tt] = s[0];
    const st = { x: Tt.x - A.x, y: Tt.y - A.y }, sl = Math.hypot(st.x, st.y);
    const u = { x: st.x / sl, y: st.y / sl }, q = { x: -u.y, y: u.x };
    const [h0, h1] = s[1];
    const hv = { x: h1.x - h0.x, y: h1.y - h0.y };
    // the slash: 0.85 across the stem for every 0.45 along it (symbols.ts hatches)
    // (to the rounding of the path's numbers: 3 decimals on a slash 0.2 long; drawn along the old line, 0.69)
    expect(Math.abs(Math.abs((hv.x * u.x + hv.y * u.y) / (hv.x * q.x + hv.y * q.y)) - 0.45 / 0.85)).toBeLessThan(0.03);
  });

  it('a roll (bullion) stitch on an sc starts at the cross too', () => {
    const L = fileChart('spec/fixtures/extra/n8/roll_wheel.cro');
    const feet = scFeet(L.nodes);
    const rolls = L.nodes.filter((n) => n.kind === 'stitch' && n.symbol.tag === 'roll');
    expect(rolls.length).toBeGreaterThan(0);
    let onSc = 0;
    for (const n of rolls) {
      const f = feet(n.legs[0]);
      if (!f) continue;
      onSc++;
      const [A] = segs(glyph(n, { feet }).stroke)[0];
      // the stem's foot: the usual gap (0.1) past the cross's top, toward the roll's top
      expect(Math.hypot(A.x - f.x, A.y - f.y)).toBeLessThan(0.11);
    }
    expect(onSc).toBeGreaterThan(0);
  });
});

describe('svg export', () => {
  const svgOf = (rel: string, o = {}) => chartToSvg(fileChart(rel), o);

  it('no text smaller than 1px before its transform (browsers and PDF tools enforce a minimum font size)', () => {
    const s = svgOf('spec/fixtures/simple_doily.cro', { title: 'Simple doily' });
    const sizes = [...s.matchAll(/font(?:-size)?[:=]\s*"?(?:[a-z0-9 ]*?\s)?(\d*\.?\d+)px/g), ...s.matchAll(/font-size="(\d*\.?\d+)"/g)].map((m) => +m[1]);
    expect(sizes.length).toBeGreaterThan(0);
    for (const v of sizes) expect(v).toBeGreaterThanOrEqual(1);
  });

  it('the viewBox is wide enough for a long title and for a legend entry, even round a small chart', () => {
    const L = layOf('Rnd 1: mr, 6 sc in ring, join. (6)');
    const title = 'A very small chart with a rather long title of its own';
    const s = chartToSvg(L, { title });
    const vb = s.match(/viewBox="(\S+) (\S+) (\S+) (\S+)"/)!;
    // (≈0.36 units per character of the 0.7 title font, as the wedge view reckons it)
    expect(+vb[3]).toBeGreaterThanOrEqual(title.length * 0.36 + 1.2);
    const wide = chartToSvg(L);
    const vb2 = wide.match(/viewBox="(\S+) (\S+) (\S+) (\S+)"/)!;
    // the legend's "sc single crochet" (≈0.22 units per character, after the 1.2 sample) fits
    expect(+vb2[3]).toBeGreaterThanOrEqual(1.2 + 'sc single crochet'.length * 0.22);
  });

  it('two charts in one page do not share a pattern id', () => {
    const a = svgOf('spec/fixtures/chain_space_motif.cro'), b = svgOf('spec/fixtures/extra/blocking/vintage_cone_star_7.cro');
    const ids = (s: string) => [...s.matchAll(/<pattern id="([^"]+)"/g)].map((m) => m[1]);
    expect(ids(a).length).toBe(1);
    expect(ids(b).length).toBe(1);
    expect(ids(a)[0]).not.toBe(ids(b)[0]);
    // every fill refers to its own chart's pattern
    for (const s of [a, b]) for (const m of s.matchAll(/url\(#([^)]+)\)/g)) expect(ids(s)).toContain(m[1]);
  });
});

describe('start marks of rounds worked on without a join', () => {
  const spiral = ['Rnd 1: mr, 6 sc in ring. (6)', 'Rnd 2: 2 sc in each st around. (12)', 'Rnd 3: *sc in next st, 2 sc in next st* x6. (18)', 'Rnd 4: *sc in next 2 sts, 2 sc in next st* x6. (24)', 'Rnd 5: sc in each st around. (24)'].join('\n');
  const tri = (d: string): Pt[] => [...d.matchAll(new RegExp(`[ML](${num}) (${num})`, 'g'))].map((m) => ({ x: +m[1], y: +m[2] }));

  it('the arrowhead lies along the round, clear of the stitches, even where the round opens with an increase', () => {
    const L = layOf(spiral);
    for (const R of L.rounds.slice(1)) {
      const p = tri(startMarkPath(L, R));
      expect(p.length, R.label).toBe(3);
      const c = { x: (p[0].x + p[1].x + p[2].x) / 3, y: (p[0].y + p[1].y + p[2].y) / 3 };
      const back = { x: (p[1].x + p[2].x) / 2, y: (p[1].y + p[2].y) / 2 };
      const ax = { x: p[0].x - back.x, y: p[0].y - back.y }, al = Math.hypot(ax.x, ax.y);
      // along the course: square to the radius at its centre
      expect(Math.abs((ax.x * c.x + ax.y * c.y) / (al * Math.hypot(c.x, c.y))), R.label).toBeLessThan(0.1);
      // not on a stitch's top (the tops of this round are at least 0.3 from it)
      const tops = L.nodes.filter((n) => n.round === R.index && n.kind === 'stitch');
      expect(Math.min(...tops.map((n) => Math.hypot(n.x - c.x, n.y - c.y))), R.label).toBeGreaterThan(0.25);
    }
  });

  it('a round of one stitch still gets its mark', () => {
    const L = layOf(['Rnd 1: mr, sc in ring. (1)', 'Rnd 2: 3 sc in next st. (3)', 'Rnd 3: 2 sc in each st around. (6)'].join('\n'));
    const R = L.rounds[0];
    expect(R.continuous).toBe(true);
    expect(L.nodes.slice(R.first, R.last + 1).filter((n) => n.kind === 'stitch' || n.kind === 'tch').length).toBe(1);
    expect(startMarkPath(L, R)).not.toBe('');
  });

  it('an oval worked in a spiral round a foundation chain (a stadium) marks where each round starts', () => {
    const L = layOf(['Foundation: ch 9.', 'Rnd 1: sc in 2nd ch from hook, sc in next 6 chs, 3 sc in next ch, working along the other side of the chain, sc in next 6 chs, 2 sc in next ch. (18)', 'Rnd 2: 2 sc in next st, sc in next 6 sts, 2 sc in each of next 3 sts, sc in next 6 sts, 2 sc in each of next 2 sts. (24)', 'Rnd 3: sc in each st around. (24)'].join('\n'));
    expect(L.shape?.kind).toBe('stadium');
    const marked = L.rounds.filter((R) => R.first >= 0 && R.index >= 1 && startMarkPath(L, R) !== '');
    expect(marked.length).toBeGreaterThanOrEqual(2);
  });
});

describe('every corpus and fixture chart is finite', () => {
  const walk = (d: string): string[] => readdirSync(d).flatMap((f) => { const p = d + '/' + f; return statSync(p).isDirectory() ? walk(p) : p.endsWith('.cro') ? [p] : []; });
  const files = [...walk(ROOT + 'data/corpus'), ...walk(ROOT + 'spec/fixtures')].sort();
  /** Every number in the layout's geometry (not the flatness record each round carries). */
  const bad = (o: unknown, at: string, out: string[], depth = 0): void => {
    if (o == null || depth > 7) return;
    if (typeof o === 'number') { if (!Number.isFinite(o)) out.push(at); return; }
    if (typeof o !== 'object') return;
    for (const [k, v] of Object.entries(o as Record<string, unknown>)) if (k !== 'flat') bad(v, `${at}.${k}`, out, depth + 1);
  };
  it.each(files.map((f) => [f.slice(ROOT.length)]))('%s: no NaN in any coordinate or path', (rel) => {
    const p = compilePattern(readFileSync(ROOT + rel, 'utf8')).pattern;
    if (!p) return; // (files with errors are the notation suite's)
    const L = layoutChart(p.graph, paramsFor(p));
    const out: string[] = [];
    bad(L.nodes, 'nodes', out); bad(L.spaces, 'spaces', out); bad(L.rounds, 'rounds', out); bad(L.bounds, 'bounds', out);
    expect(out.slice(0, 5)).toEqual([]);
    for (const sp of L.spaces) expect(sp.d, `${rel} space ${sp.id}`).not.toMatch(/NaN|Infinity/);
    expect(chartToSvg(L)).not.toMatch(/NaN|Infinity/);
  });
});
