/**
 * Chart follow-up (round 3b): the leaf-ring square's square rounds, real chain branches on
 * snowflake arms, crab stitch (reversed rounds) and corner-to-corner tiles.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, paramSetById, paramsFile } from '../params';
import type { Pattern } from '../graph';
import { designMotif, presetById } from '../motif';
import { generateSnowflake, SNOWFLAKE_BRANCH_PRESETS } from '../generate/snowflake';
import { chartToSvg, layoutChart, wedgeView } from './index';
import { c2cTiles, planC2C } from './c2c';
import type { ChartLayout } from './types';

const FIX = fileURLToPath(new URL('../../../../spec/fixtures/', import.meta.url));
const compile = (text: string): Pattern => {
  const r = compilePattern(text);
  expect(r.pattern, r.diagnostics?.map((d) => d.message).join('; ')).toBeTruthy();
  return r.pattern!;
};
const fixture = (rel: string) => compile(readFileSync(`${FIX}${rel}.cro`, 'utf8'));
const maxLeg = (L: ChartLayout, from = 0, to = L.nodes.length - 1) => {
  let m = 0;
  for (let id = from; id <= to; id++) for (const l of L.nodes[id].legs) m = Math.max(m, Math.hypot(L.nodes[id].x - l.x, L.nodes[id].y - l.y));
  return m;
};

describe('leaf-ring square (a squaring round of plain fans, corners turned by the next round)', () => {
  const params = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
  const d = designMotif(presetById('leaf-square')!.spec, params);
  const L = layoutChart(d.pattern!.graph, params);
  it('no leg is drawn across the piece (the square\'s corners stand over the corner groups)', () => {
    // the longest legs are the corner fans' (8 dc in a ch-8 loop), well under the piece's half-width
    expect(maxLeg(L)).toBeLessThan(6);
    const last = L.rounds[L.rounds.length - 1];
    expect(maxLeg(L, last.first, last.last)).toBeLessThan(3);
  });
  it('and its one-repeat view neither', () => {
    const W = wedgeView(L, 4)!;
    expect(W).toBeTruthy();
    for (const n of W.layout.nodes) {
      if (!W.inside[n.id]) continue;
      for (const l of n.legs) expect(Math.hypot(n.x - l.x, n.y - l.y), `node ${n.id}`).toBeLessThan(6);
    }
  });
});

describe('snowflake arms with real chain branches', () => {
  const th = paramSetById('thread-10_1.5mm')!;
  for (const p of SNOWFLAKE_BRANCH_PRESETS) {
    it(`${p.id}: the stitches worked back along a branch stand clear of the spine's chains`, () => {
      const L = layoutChart(generateSnowflake(p.spec, th).pattern!.graph, th);
      const spine = L.nodes.filter((n) => n.arm === 'spine' && n.kind === 'chain');
      const back = L.nodes.filter((n) => n.arm === 'back' && n.kind === 'stitch');
      expect(back.length).toBeGreaterThan(0);
      let mn = Infinity;
      for (const b of back) for (const s of spine) mn = Math.min(mn, Math.hypot(b.cx - s.x, b.cy - s.y));
      expect(mn).toBeGreaterThan(0.42); // (0.32 rooted on the spine)
    });
  }
});

describe('crab stitch: a reversed round', () => {
  it('runs the other way round, each rsc standing on its own stitch', () => {
    const p = compile([
      'title: crab circle', 'params: worsted-4_5.0mm',
      'Rnd 1: ch 4, join to form ring, ch 3 (counts as dc), 11 dc in ring, join. (12)',
      'Rnd 2: ch 3 (counts as dc), dc in same st, 2 dc in each st around, join. (24)',
      'Rnd 3: ch 1, do not turn, rsc in each st around, join. (24)',
    ].join('\n'));
    const L = layoutChart(p.graph, paramsFor(p));
    const R2 = L.rounds[1], R3 = L.rounds[2];
    expect(R3.dir).toBe(-R2.dir);
    expect(maxLeg(L, R3.first, R3.last)).toBeLessThan(1.5);
    expect(chartToSvg(L, { legend: true })).toContain('crab');
  });

  it('a crab-edged square: the border rounds draw without long legs', () => {
    const p = fixture('extra/blanket2/crab_edged_square');
    const L = layoutChart(p.graph, paramsFor(p));
    const R = L.rounds[L.rounds.length - 1];
    expect(maxLeg(L, R.first, R.last)).toBeLessThan(2);
  });
});

describe('corner-to-corner tiles', () => {
  const p = fixture('extra/blanket2/c2c_square_5');
  it('detected from the structure: 25 tiles on a 5 × 5 grid, each cell once', () => {
    const t = c2cTiles(p.graph)!;
    expect(t).toBeTruthy();
    expect(t.length).toBe(25);
    const plan = planC2C(t)!;
    expect(plan.n).toBe(5);
    expect(new Set(plan.cell.map((c) => `${c.i},${c.j}`)).size).toBe(25);
    // a row on a diagonal
    plan.tiles.forEach((tile, k) => expect(plan.cell[k].i + plan.cell[k].j).toBe(tile.row));
  });
  it('laid out as a square of tiles: every post inside its cell, no leg across the piece', () => {
    const L = layoutChart(p.graph, paramsFor(p));
    expect(L.c2c?.n).toBe(5);
    const side = L.c2c!.n * L.c2c!.cell;
    expect(maxLeg(L)).toBeLessThan(L.c2c!.cell);
    for (const n of L.nodes) {
      expect(n.x).toBeGreaterThan(-0.5);
      expect(n.x).toBeLessThan(side + 0.5);
      expect(n.y).toBeLessThan(0.5);
      expect(n.y).toBeGreaterThan(-side - 0.5);
    }
  });
  it('plain rows are not C2C', () => {
    const q = compile([
      'title: rows', 'params: worsted-4_5.0mm', 'Foundation: ch 9.',
      'Row 1: sc in 2nd ch from hook, sc in each ch across. (8)',
      'Row 2: ch 1, sc in each st across. (8)',
      'Row 3: ch 1, sc in each st across. (8)',
    ].join('\n'));
    expect(c2cTiles(q.graph)).toBeNull();
    expect(layoutChart(q.graph, paramsFor(q)).c2c).toBeUndefined();
  });
});
