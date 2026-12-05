/**
 * Notation that is on its way (another part of the build adds it to the parser): the layout must
 * place it sensibly — and never crash — before the parser writes it. The graphs here are compiled
 * from today's notation and then edited by hand:
 *  - a stitch worked BETWEEN two stitches: anchor `{ node, part: 'gap' }` — half-way between the
 *    stitch named and the next one of its round;
 *  - anchor parts this layout does not know: read as the top of the stitch;
 *  - stitches worked into a slip stitch, and into a stitch made earlier in the same round;
 *  - stitches taller than a double treble (trtr, …) whose glyphs come later.
 */
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import type { Anchor, Graph, Pattern, StitchType } from '../graph';
import { chartToSvg, layoutChart, wedgeView } from './index';
import type { ChartLayout } from './types';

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

describe('a stitch worked between two stitches (part: gap)', () => {
  it('radial: half-way between the stitch named and the next one of its round, at their height', () => {
    const p = compile(CIRCLE);
    const g = edit(p);
    const R3 = g.rounds[2], R2 = g.rounds[1];
    // every sc of Rnd 3 goes between the stitch it was in and the next one
    const sts: number[] = [];
    for (let id = R3.first; id <= R3.last; id++) if (g.nodes[id].type === 'sc') sts.push(id);
    for (const id of sts) {
      const a = g.nodes[id].into[0] as { node: number };
      (g.nodes[id].into as Anchor[])[0] = { node: a.node, part: 'gap' as never };
    }
    const L = layoutChart(g, paramsFor(p));
    expectSane(L, 'gap');
    const L0 = layoutChart(p.graph, paramsFor(p));
    const r2 = L0.rounds[1].r;
    let checked = 0;
    for (const id of sts) {
      const t = (g.nodes[id].into[0] as { node: number }).node;
      // the next stitch of Rnd 2 after t (wrapping)
      let u = -1;
      for (let x = t + 1; x <= R2.last && u < 0; x++) if (g.nodes[x].type === 'dc' || g.nodes[x].countsAs) u = x;
      for (let x = R2.first; x < t && u < 0; x++) if (g.nodes[x].type === 'dc' || g.nodes[x].countsAs) u = x;
      const leg = L.nodes[id].legs[0];
      const A = L.nodes[t], B = L.nodes[u];
      const angle = (q: { x: number; y: number }) => Math.atan2(-q.y, q.x);
      const mid = Math.atan2(Math.sin(angle(A)) + Math.sin(angle(B)), Math.cos(angle(A)) + Math.cos(angle(B)));
      const d = Math.abs(Math.atan2(Math.sin(angle(leg) - mid), Math.cos(angle(leg) - mid)));
      expect(d, `sc ${id} between ${t} and ${u}`).toBeLessThan(0.02);
      // on the round's top, not on the chord between the two tops
      expect(Math.abs(Math.hypot(leg.x, leg.y) - r2)).toBeLessThan(0.35);
      checked++;
    }
    expect(checked).toBe(24);
    // the round is turned half a stitch against the one worked into the tops: its stitches still in order
    const tops = sts.map((id) => L.nodes[id]);
    for (let i = 1; i < tops.length; i++) expect(tops[i].s).not.toBe(tops[i - 1].s);
  });

  it('rows: half-way between the stitch and the next one of its row', () => {
    const p = compile(ROWS);
    const g = edit(p);
    const R2 = g.rounds[2], R1 = g.rounds[1];
    const sts: number[] = [];
    for (let id = R2.first; id <= R2.last; id++) if (g.nodes[id].type === 'sc') sts.push(id);
    // the first 7 go between (the last stitch of a row has no next one: worked into its top)
    for (const id of sts) {
      const a = g.nodes[id].into[0] as { node: number };
      (g.nodes[id].into as Anchor[])[0] = { node: a.node, part: 'gap' as never };
    }
    const L = layoutChart(g, paramsFor(p));
    expectSane(L, 'rows gap');
    for (const id of sts) {
      const t = (g.nodes[id].into[0] as { node: number }).node;
      const u = t + 1 <= R1.last ? t + 1 : -1;
      const leg = L.nodes[id].legs[0];
      if (u < 0) { expect(Math.abs(leg.x - L.nodes[t].x)).toBeLessThan(1e-6); continue; }
      expect(Math.abs(leg.x - (L.nodes[t].x + L.nodes[u].x) / 2), `sc ${id}`).toBeLessThan(1e-6);
    }
  });

  it('several stitches in one gap fan from it (a shell between two stitches)', () => {
    const p = compile(CIRCLE);
    const g = edit(p);
    const R3 = g.rounds[2];
    // the 2nd and 3rd sc of Rnd 3 both go into the gap after the 2nd stitch of Rnd 2
    const sts: number[] = [];
    for (let id = R3.first; id <= R3.last; id++) if (g.nodes[id].type === 'sc') sts.push(id);
    const t = (g.nodes[sts[1]].into[0] as { node: number }).node;
    (g.nodes[sts[1]].into as Anchor[])[0] = { node: t, part: 'gap' as never };
    (g.nodes[sts[2]].into as Anchor[])[0] = { node: t, part: 'gap' as never };
    const L = layoutChart(g, paramsFor(p));
    expectSane(L, 'gap fan');
    expect(L.nodes[sts[1]].fan && L.nodes[sts[2]].fan).toBe(true);
    const a = L.nodes[sts[1]].legs[0], b = L.nodes[sts[2]].legs[0];
    expect(Math.hypot(a.x - b.x, a.y - b.y)).toBeLessThan(1e-9);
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
