/**
 * Notation that is on its way (another part of the build adds it to the parser): the layout must
 * place it sensibly — and never crash — before the parser writes it. (A stitch worked BETWEEN two
 * stitches is written now, anchor `{ node, between }`: compiled from its text here.) The other graphs
 * are compiled from today's notation and then edited by hand:
 *  - anchor parts this layout does not know: read as the top of the stitch;
 *  - stitches worked into a slip stitch, and into a stitch made earlier in the same round;
 *  - stitches taller than a double treble (trtr, …) whose glyphs come later.
 */
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import type { Anchor, Graph, Pattern, StitchType } from '../graph';
import { pieceView } from '../project/pieces';
import { chartToSvg, layoutChart, wedgeView } from './index';
import type { ChartLayout, Pt } from './types';

const compile = (text: string): Pattern => {
  const r = compilePattern(text);
  expect(r.pattern, r.diagnostics?.map((d) => d.message).join('; ')).toBeTruthy();
  return r.pattern!;
};
/** A deep copy of the graph to edit. */
const edit = (p: Pattern): Graph => JSON.parse(JSON.stringify(p.graph)) as Graph;

function expectSane(L: ChartLayout, where: string) {
  for (const n of L.nodes) {
    for (const v of [n.x, n.y, n.cx, n.cy, n.rot, n.s, n.r]) expect(Number.isFinite(v), `${where}: node ${n.id}`).toBe(true);
    for (const q of n.legs) expect(Number.isFinite(q.x) && Number.isFinite(q.y), `${where}: leg of ${n.id}`).toBe(true);
  }
  for (const k of ['minX', 'minY', 'maxX', 'maxY'] as const) expect(Number.isFinite(L.bounds[k]), where).toBe(true);
  for (const R of L.rounds) {
    if (R.first < 0) continue;
    const course = L.nodes.slice(R.first, R.last + 1).filter((n) => n.course);
    for (let i = 1; i < course.length; i++) expect(R.dir * (course[i].s - course[i - 1].s), `${where} ${R.label}`).toBeGreaterThanOrEqual(-1e-9);
  }
  // and it draws
  expect(chartToSvg(L, { legend: false }).length).toBeGreaterThan(100);
}

const CIRCLE = [
  'title: dc circle', 'params: worsted-4_5.0mm',
  'Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 11 dc in ring, join. (12)',
  'Rnd 2: ch 3 (counts as dc), dc in same st, 2 dc in each st around, join. (24)',
  'Rnd 3: ch 1, sc in each st around, join. (24)',
].join('\n');

const ROWS = [
  'title: rows', 'params: worsted-4_5.0mm',
  'Foundation: ch 9.',
  'Row 1: sc in 2nd ch from hook, sc in each ch across. (8)',
  'Row 2: ch 1, turn, sc in each st across. (8)',
].join('\n');

/** The stitches of a round that stand between two of the round below, with the two. */
const between = (g: Graph, k: number) => {
  const out: { id: number; t: number; u: number }[] = [];
  for (let id = g.rounds[k].first; id <= g.rounds[k].last; id++) {
    const a = g.nodes[id].into[0];
    if (g.nodes[id].type === 'sc' && a && 'node' in a && a.between !== undefined) out.push({ id, t: a.node, u: a.between });
  }
  return out;
};

/** How far q is from the middle of the arc from A to B about the centre of their round. */
const gapDist = (q: Pt, A: Pt, B: Pt, c: Pt = { x: 0, y: 0 }) => {
  const mx = (A.x + B.x) / 2 - c.x, my = (A.y + B.y) / 2 - c.y, m = Math.hypot(mx, my);
  const r = (Math.hypot(A.x - c.x, A.y - c.y) + Math.hypot(B.x - c.x, B.y - c.y)) / 2;
  return Math.hypot(q.x - c.x - (mx / m) * r, q.y - c.y - (my / m) * r);
};
/** (A counting chain's node stands at its last chain's middle, a little below its top.) */
const gapTol = (g: Graph, t: number, u: number) => (g.nodes[t].type === 'ch' || g.nodes[u].type === 'ch' ? 0.25 : 0.02);

describe('a stitch worked between two stitches (notation.md 3.13), compiled from pattern text', () => {
  it('radial: half-way between the two stitches named, at their height', () => {
    const p = compile(CIRCLE.replace('Rnd 3: ch 1, sc in each st around', 'Rnd 3: ch 1, *sc between next 2 sts* x24'));
    const g = p.graph;
    const L = layoutChart(g, paramsFor(p));
    expectSane(L, 'gap');
    const L0 = layoutChart(compile(CIRCLE).graph, paramsFor(p));
    const r2 = L0.rounds[1].r;
    const sts = between(g, 2);
    expect(sts).toHaveLength(24);
    const R2 = g.rounds[1];
    for (const { id, t, u } of sts) {
      // the next stitch of Rnd 2 after t (wrapping): what the text names
      let next = -1;
      for (let x = t + 1; x <= R2.last && next < 0; x++) if (g.nodes[x].type === 'dc' || g.nodes[x].countsAs) next = x;
      for (let x = R2.first; x < t && next < 0; x++) if (g.nodes[x].type === 'dc' || g.nodes[x].countsAs) next = x;
      expect(u).toBe(next);
      const leg = L.nodes[id].legs[0];
      const A = L.nodes[t], B = L.nodes[u];
      const angle = (q: { x: number; y: number }) => Math.atan2(-q.y, q.x);
      const mid = Math.atan2(Math.sin(angle(A)) + Math.sin(angle(B)), Math.cos(angle(A)) + Math.cos(angle(B)));
      const d = Math.abs(Math.atan2(Math.sin(angle(leg) - mid), Math.cos(angle(leg) - mid)));
      expect(d, `sc ${id} between ${t} and ${u}`).toBeLessThan(0.02);
      // on the round's top, not on the chord between the two tops
      expect(Math.abs(Math.hypot(leg.x, leg.y) - r2)).toBeLessThan(0.35);
    }
    // the round is turned half a stitch against the one worked into the tops: its stitches still in order
    const tops = sts.map(({ id }) => L.nodes[id]);
    for (let i = 1; i < tops.length; i++) expect(tops[i].s).not.toBe(tops[i - 1].s);
  });

  it('rows: half-way between the two stitches', () => {
    const p = compile(ROWS.replace('sc in each st across. (8)', '*sc between next 2 sts* x7. (7)').replace('Row 1: sc in 2nd ch from hook, *sc between next 2 sts* x7. (7)', 'Row 1: sc in 2nd ch from hook, sc in each ch across. (8)'));
    const L = layoutChart(p.graph, paramsFor(p));
    expectSane(L, 'rows gap');
    const sts = between(p.graph, 2);
    expect(sts).toHaveLength(7);
    for (const { id, t, u } of sts) {
      expect(Math.abs(t - u)).toBe(1);
      expect(Math.abs(L.nodes[id].legs[0].x - (L.nodes[t].x + L.nodes[u].x) / 2), `sc ${id}`).toBeLessThan(1e-6);
    }
  });

  it('several stitches in one gap fan from it (a shell between two stitches)', () => {
    const p = compile(CIRCLE.replace('Rnd 3: ch 1, sc in each st around', 'Rnd 3: ch 1, *2 sc between next 2 sts, sk next st* x12'));
    const g = p.graph;
    const L = layoutChart(g, paramsFor(p));
    expectSane(L, 'gap fan');
    const sts = between(g, 2);
    expect(sts).toHaveLength(24);
    for (let i = 0; i < sts.length; i += 2) {
      const [x, y] = [sts[i], sts[i + 1]];
      expect(x.t).toBe(y.t);
      expect(L.nodes[x.id].fan && L.nodes[y.id].fan).toBe(true);
      const a = L.nodes[x.id].legs[0], b = L.nodes[y.id].legs[0];
      expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(1e-9);
      // both from the gap's middle
      const A = L.nodes[x.t], B = L.nodes[x.u];
      expect(gapDist(a, A, B)).toBeLessThan(gapTol(g, x.t, x.u));
      expect(Math.hypot(L.nodes[x.id].x - L.nodes[y.id].x, L.nodes[x.id].y - L.nodes[y.id].y)).toBeGreaterThan(0.3);
    }
  });

  it('in a piece of a project as in a piece on its own', () => {
    const p = compile(['title: two', 'params: worsted-4_5.0mm', 'notation: 2', 'piece A:', ...CIRCLE.split('\n').slice(2, 4), 'Rnd 3: ch 1, *sc between next 2 sts* x24, join, fasten off. (24)', 'make A: A.'].join('\n'));
    const v = pieceView(p.graph, 0).graph;
    expect(between(v, 2)).toHaveLength(24);
    const L = layoutChart(p.graph, paramsFor(p));
    for (const { id, t, u } of between(p.graph, 2)) {
      const q = L.nodes[id].legs[0], A = L.nodes[t], B = L.nodes[u];
      expect(gapDist(q, A, B, L.project!.pieces[0].place)).toBeLessThan(gapTol(p.graph, t, u));
    }
  });
});

describe('notation the layout does not know yet never crashes it', () => {
  it('an unknown anchor part is read as the top of the stitch', () => {
    const p = compile(CIRCLE);
    const g = edit(p);
    const R3 = g.rounds[2];
    for (let id = R3.first; id <= R3.last; id++) {
      const n = g.nodes[id];
      if (n.type === 'sc') (n.into as Anchor[])[0] = { node: (n.into[0] as { node: number }).node, part: 'flo-of-somewhere' as never };
    }
    const L = layoutChart(g, paramsFor(p));
    expectSane(L, 'unknown part');
    const L0 = layoutChart(p.graph, paramsFor(p));
    for (let id = R3.first; id <= R3.last; id++) {
      expect(Math.hypot(L.nodes[id].x - L0.nodes[id].x, L.nodes[id].y - L0.nodes[id].y), `node ${id}`).toBeLessThan(1e-9);
    }
  });

  it('a gap or unknown part on a chain, a ring chain, a picot, a space-less node', () => {
    const p = compile([
      'title: picot ring', 'params: thread-10_1.5mm',
      'Rnd 1: ch 6, join to form ring, ch 1, *sc in ring, ch 3, picot, ch 3* x6, join. (6 sc, 6 picots)',
      'Rnd 2: sl st in next 3 ch, ch 1, *sc in next picot, ch 7* x6, join. (6 sc, 6 ch-7 sps)',
    ].join('\n'));
    for (const part of ['gap', 'nonsense', 'side', 'base']) {
      const g = edit(p);
      for (const n of g.nodes) n.into = n.into.map((a) => ('node' in a ? { node: a.node, part: part as never } : a));
      const L = layoutChart(g, paramsFor(p));
      expectSane(L, `part ${part}`);
    }
    // (and between any two neighbours: chains, picots, a round's last stitch and the next round's first)
    const g = edit(p);
    for (const n of g.nodes) n.into = n.into.map((x) => ('node' in x ? { node: x.node, between: Math.min(g.nodes.length - 1, x.node + 1) } : x));
    expectSane(layoutChart(g, paramsFor(p)), 'between neighbours');
  });

  it('a stitch worked into a slip stitch (the join of the round before)', () => {
    const p = compile(CIRCLE);
    const g = edit(p);
    const R2 = g.rounds[1], R3 = g.rounds[2];
    const join2 = R2.last;
    expect(g.nodes[join2].type).toBe('slst');
    // the first sc of Rnd 3 goes into Rnd 2's joining sl st
    let first = -1;
    for (let id = R3.first; id <= R3.last && first < 0; id++) if (g.nodes[id].type === 'sc') first = id;
    (g.nodes[first].into as Anchor[])[0] = { node: join2 };
    const L = layoutChart(g, paramsFor(p));
    expectSane(L, 'into sl st');
    // its leg reaches the sl st
    const leg = L.nodes[first].legs[0], sl = L.nodes[join2];
    expect(Math.hypot(leg.x - sl.x, leg.y - sl.y)).toBeLessThan(0.5);
  });

  it('a stitch worked into a stitch made earlier in the same round', () => {
    const p = compile(CIRCLE);
    const g = edit(p);
    const R3 = g.rounds[2];
    const sc: number[] = [];
    for (let id = R3.first; id <= R3.last; id++) if (g.nodes[id].type === 'sc') sc.push(id);
    // the 6th sc goes into the 5th (worked over it), the last into the first
    (g.nodes[sc[5]].into as Anchor[])[0] = { node: sc[4] };
    (g.nodes[sc[sc.length - 1]].into as Anchor[])[0] = { node: sc[0] };
    const L = layoutChart(g, paramsFor(p));
    expectSane(L, 'same round');
    // standing on the stitch it is worked into
    const m = L.nodes[sc[5]], t = L.nodes[sc[4]];
    expect(Math.hypot(m.legs[0].x - t.x, m.legs[0].y - t.y)).toBeLessThan(1e-6);
  });

  it('stitches taller than a double treble (types the params and glyphs do not know yet)', () => {
    const p = compile(CIRCLE);
    for (const type of ['trtr', 'quadtr', 'dtr']) {
      const g = edit(p);
      const R2 = g.rounds[1];
      for (let id = R2.first; id <= R2.last; id++) if (g.nodes[id].type === 'dc') g.nodes[id].type = type as StitchType;
      const L = layoutChart(g, paramsFor(p));
      expectSane(L, type);
      expect(wedgeView(L, 12)).toBeTruthy();
    }
  });
});
