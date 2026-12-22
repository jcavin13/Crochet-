/**
 * The marks of notation.md 3.17 on the chart: a Clones knot as one ball on its loop, the cord or ring
 * stitches are worked over as a line along their base, their legend entries; `around` joins get no
 * mark of their own (the drawing is the one without the flag).
 */
import { describe, expect, it } from 'vitest';
import { analyzeFlatness } from '../flatness';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { buildHitIndex, chartToSvg, cordRuns, glyph, hitTest, layoutChart, legendEntries, lodGlyph, sampleGlyph, wedgeView, assemblyToSvg } from './index';

const chart = (text: string) => {
  const p = compilePattern(text).pattern!;
  expect(p, text).toBeTruthy();
  return { p, g: p.graph, L: layoutChart(p.graph, paramsFor(p)) };
};
const RING = 'Rnd 1: ch 8, join to form ring.\nRnd 2: ch 1, 16 sc in ring, join. (16)\n';
const NET = `${RING}Rnd 3: ch 1, *sc in next st, ch 5, clones knot (10 wraps), ch 5, sk next st* x8, join.\nRnd 4: *sc in next ch-5 sp, ch 5* x16, join.\n`;
const R1 = 'Rnd 1: mr, 6 sc in ring, join. (6)\n';
const dist = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.hypot(a.x - b.x, a.y - b.y);
/** the points a path passes through: the ends of its M, L and C pieces */
const through = (d: string) => [...d.matchAll(/[MLC]([^MLCZ]*)/g)].map((m) => { const v = m[1].trim().split(/\s+/).map(Number); return { x: v[v.length - 2], y: v[v.length - 1] }; });

describe('a Clones knot on the chart (3.17)', () => {
  const { p, g, L } = chart(NET);
  const knots = g.nodes.filter((n) => n.tag === 'clones').map((n) => n.id);

  it('is one filled ball; its closing sl st draws nothing', () => {
    expect(knots).toHaveLength(8);
    for (const id of knots) {
      for (const draw of [glyph, lodGlyph]) {
        expect(draw(L.nodes[id]).stroke).toBe('');
        expect(draw(L.nodes[id]).fill).not.toBe('');
        expect(draw(L.nodes[id + 1])).toEqual({ stroke: '', fill: '' });
      }
      // both on one spot, where a tap finds the knot
      expect(dist(L.nodes[id], L.nodes[id + 1])).toBe(0);
      expect(hitTest(buildHitIndex(L), L.nodes[id].x, L.nodes[id].y)).toBe(id);
    }
    // the other sl sts keep their dots
    const other = L.nodes.filter((n) => n.type === 'slst' && !knots.includes(n.id - 1));
    expect(other.length).toBeGreaterThan(0);
    for (const n of other) expect(glyph(n).fill).not.toBe('');
  });

  it('sits on its chain loop, not at the tip of an arm', () => {
    expect(L.rounds.some((r) => r.pointed)).toBe(false);
    expect(L.nodes.some((n) => n.arm)).toBe(false);
    for (const id of knots) {
      const [a, k, b] = [L.nodes[id - 1], L.nodes[id], L.nodes[id + 2]];
      // between the chains either side of it, clear of both ovals
      for (const c of [a, b]) { expect(dist(c, k)).toBeGreaterThan(0.45); expect(dist(c, k)).toBeLessThan(1.4); }
      // at the top of its loop
      expect(Math.hypot(k.x, k.y)).toBeGreaterThan(Math.hypot(a.x, a.y));
      expect(Math.hypot(k.x, k.y)).toBeGreaterThan(Math.hypot(b.x, b.y));
    }
  });

  it('stitches of the next round stand on the half of the loop they are worked into', () => {
    const r4 = g.rounds.length - 1;
    const sc = g.nodes.filter((n) => n.round === r4 && n.type === 'sc');
    expect(sc).toHaveLength(16);
    for (const n of sc) {
      const own = g.spaces[(n.into[0] as { space: number }).space].chains.map((c) => L.nodes[c]);
      const foot = L.nodes[n.id].legs[0];
      expect(Math.min(...own.map((c) => dist(c, foot)))).toBeLessThan(0.4);
    }
  });

  it('opens a round, stands twice in a loop, and works in rows', () => {
    const texts = [
      `${RING}Rnd 3: *ch 5, clones knot (10 wraps), ch 2, sk next st, sc in next st* x8, join.\n`,
      `${RING}Rnd 3: ch 1, *sc in next st, ch 3, clones knot, ch 3, clones knot, ch 3, sk next st* x8, join.\n`,
      'Row 1: ch 13, sc in 2nd ch from hook, sc in next 11 ch. (12)\nRow 2: ch 1, turn, sc in next st, *ch 4, clones knot (12 wraps), ch 4, sk next 3 sts, sc in next st* x2, sc in next 3 sts.\n',
    ];
    for (const t of texts) {
      const c = chart(t);
      const ks = c.g.nodes.filter((n) => n.tag === 'clones').map((n) => c.L.nodes[n.id]);
      expect(ks.length).toBeGreaterThan(1);
      for (const k of ks) {
        for (const o of c.L.nodes) {
          if (o.id === k.id || o.id === k.id + 1) continue;
          expect(dist(o, k), `${t} ${o.id}/${k.id}`).toBeGreaterThan(0.4);
        }
      }
    }
  });

  it('leaves the flatness verdicts as they are', () => {
    const fl = analyzeFlatness(g, paramsFor(p), { rule: 'v0.4.4' });
    expect(L.rounds.map((r) => r.flat)).toEqual(fl.rounds);
  });

  it('has a legend entry in plain words, and none for its sl st', () => {
    const e = legendEntries(L).filter((x) => x.spec.tag === 'clones');
    expect(e.map((x) => [x.abbr, x.name, x.count])).toEqual([['Clones knot', 'yarn wrapped 10 times round a long chain, closed with a sl st', 8]]);
    expect(legendEntries(L, 'UK').find((x) => x.spec.tag === 'clones')!.name).toMatch(/closed with a ss$/);
    expect(legendEntries(L).find((x) => x.key === 'slst')!.count).toBe(L.nodes.filter((n) => n.type === 'slst').length - 8);
    expect(sampleGlyph(e[0].spec).fill).not.toBe('');
    expect(chartToSvg(L)).toContain('>Clones knot</tspan>');
  });
});

describe('stitches worked over a cord or a ring (3.17)', () => {
  it('a line runs along the base of the marked round: a cord open, a ring closed', () => {
    for (const kind of ['cord', 'ring'] as const) {
      const { g, L } = chart(`${R1}Rnd 2 (over ${kind}): ch 1, 2 sc in each st around, join. (12)\nRnd 3: ch 1, sc in each st around, join. (12)\n`);
      const runs = cordRuns(L);
      expect(runs.map((r) => [r.kind, r.round])).toEqual([[kind, 1]]);
      expect(runs[0].d.endsWith('Z')).toBe(kind === 'ring');
      const pts = through(runs[0].d);
      for (const n of g.nodes) {
        if (n.round !== 1 || n.type !== 'sc') continue;
        const c = L.nodes[n.id], foot = c.legs[0];
        // it passes the stitch between its foot and its cross
        const q = pts.reduce((m, s) => (dist(s, foot) < dist(m, foot) ? s : m));
        expect(dist(q, foot)).toBeGreaterThan(0.1);
        expect(dist(q, foot)).toBeLessThan(0.35);
        expect(dist(q, c)).toBeLessThan(dist(foot, c));
      }
    }
  });

  it('runs only under the stitches made while it is held', () => {
    const { g, L } = chart(`${R1}Rnd 2: ch 1, 2 sc in next 2 sts, working over cord, 2 sc in next 2 sts, drop cord, 2 sc in next 2 sts, join.\n`);
    const [run, ...rest] = cordRuns(L);
    expect(rest).toEqual([]);
    const near = (id: number) => Math.min(...through(run.d).map((q) => dist(q, L.nodes[id].legs[0])));
    const sc = g.nodes.filter((n) => n.round === 1 && n.type === 'sc');
    for (const n of sc) { if (n.over) expect(near(n.id)).toBeLessThan(0.35); else expect(near(n.id)).toBeGreaterThan(0.35); }
    // put down and taken up again: two lines; round after round: one each
    expect(cordRuns(chart(`${R1}Rnd 2: ch 1, working over cord, 2 sc in next 2 sts, drop cord, 2 sc in next 2 sts, working over cord, 2 sc in next 2 sts, drop cord, join.\n`).L)).toHaveLength(2);
    expect(cordRuns(chart(`${R1}Rnd 2: ch 1, working over ring, 2 sc in each st around, join. (12)\nRnd 3: ch 1, sc in each st around, drop ring, join. (12)\n`).L).map((r) => r.round)).toEqual([1, 2]);
  });

  it('is drawn in the export under the stitches, told apart, and only up to the round shown', () => {
    const svg = (k: string, o = {}) => chartToSvg(chart(`${R1}Rnd 2 (over ${k}): ch 1, 2 sc in each st around, join. (12)\n`).L, o);
    const line = (s: string) => /<path data-over="[^>]*>/.exec(s)?.[0] ?? '';
    expect(line(svg('cord'))).toContain('stroke-dasharray');
    expect(line(svg('ring'))).toContain('data-over="ring"');
    expect(line(svg('ring'))).not.toContain('stroke-dasharray');
    const s = svg('cord');
    expect(s.indexOf('data-over')).toBeLessThan(s.indexOf('data-node'));
    expect(svg('cord', { uptoRound: 0 })).not.toContain('data-over');
  });

  it('has a legend entry each, after the stitches', () => {
    const { L } = chart(`${R1}Rnd 2 (over ring): ch 1, 2 sc in each st around, join. (12)\nRnd 3 (over cord): ch 1, sc in each st around, join. (12)\n`);
    const e = legendEntries(L);
    expect(e.slice(-2).map((x) => [x.abbr, x.name])).toEqual([
      ['over cord', 'stitches worked over a cord (dashed line at their base)'],
      ['over ring', 'stitches worked over a ring (solid line at their base)'],
    ]);
    expect(sampleGlyph(e[e.length - 1].spec).cord?.kind).toBe('ring');
    expect(legendEntries(L, 'US', 0).some((x) => x.spec.over)).toBe(false);
  });

  it('follows the piece into rows, the one-repeat view and an assembled chart', () => {
    const rows = chart('Row 1: ch 11, sc in 2nd ch from hook, sc in next 9 ch. (10)\nRow 2 (over cord): ch 1, turn, sc in each st across. (10)\n').L;
    const ys = through(cordRuns(rows)[0].d).map((q) => q.y);
    expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(0.05);
    const six = chart(`${R1}Rnd 2 (over ring): ch 1, 2 sc in each st around, join. (12)\nRnd 3: ch 1, *sc in next st, 2 sc in next st* x6, join. (18)\n`);
    const w = wedgeView(six.L, 6)!;
    expect(w).toBeTruthy();
    expect(chartToSvg(six.L, { wedge: w })).toContain('data-over="ring"');
    const p = compilePattern('notation: 2\npiece A:\nRnd 1: mr, ch 1, 6 sc in ring, join. (6)\nRnd 2 (over cord): ch 1, 2 sc in each st around, join. (12)\npiece B:\nRnd 1: mr, ch 1, 6 sc in ring, join. (6)\nmake A 1: A.\nmake B 1: B.\n').pattern!;
    const A = layoutChart(p.graph, paramsFor(p));
    expect(A.project).toBeTruthy();
    expect(cordRuns(A)).toHaveLength(1);
    const svg = assemblyToSvg(A);
    expect(svg).toContain('data-over="cord"');
    expect(svg).toContain('>over cord</tspan>');
    // one piece alone: the other's cord is neither drawn nor listed
    const only = (name: string) => assemblyToSvg(A, { view: { kind: 'piece', piece: A.project!.pieces.findIndex((q) => q.name === name) } });
    expect(only('A 1')).toContain('>over cord</tspan>');
    expect(only('B 1')).not.toContain('over cord');
  });
});

describe('patterns without these marks', () => {
  it('a join worked over a chain space is drawn as the same stitch in the space', () => {
    const t = (prep: string) => `Rnd 1: mr, *sc in ring, ch 7* x6, join.\nRnd 2: *5 sc ${prep} next ch-7 sp* x6, join.\n`;
    expect(chartToSvg(chart(t('working over')).L)).toBe(chartToSvg(chart(t('in')).L));
  });

  it('get no new field, line or legend entry', () => {
    const { L } = chart(`${R1}Rnd 2: ch 1, 2 sc in each st around, join. (12)\n`);
    expect(cordRuns(L)).toEqual([]);
    expect(L.nodes.some((n) => 'over' in n)).toBe(false);
    expect(chartToSvg(L)).not.toContain('data-over');
  });
});
