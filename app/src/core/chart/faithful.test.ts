/**
 * Issue C-vine-leaf (2026-12-09): a piece the layout cannot draw is not shown as a chart. The verdict
 * (faithful.ts) is computed from the finished layout, beside it: a round fails when most of its drawn
 * stems each cut through three or more other stems of the round.
 */
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { paramSetById, paramsFor } from '../params';
import { PRESETS, generateDoily } from '../generate';
import { EDGING_PRESETS, generateEdging } from '../edging';
import { compilePattern } from '../notation';
import { chartToSvg, chartVerdict, layoutChart } from './index';
import type { ChartLayout } from './types';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const chartOf = (rel: string): ChartLayout => {
  const p = compilePattern(readFileSync(ROOT + rel, 'utf8')).pattern!;
  return layoutChart(p.graph, paramsFor(p));
};
const T = paramSetById('thread-10_1.5mm')!;

describe('a drawing that is not a faithful chart is recognised', () => {
  // (the leaf is now laid out as lobes, lobes.ts; its rounds layout — the drawing the owner saw,
  // byte-identical with the shapes off — is still the test's case)
  it("Riego's vine leaf (three unequal loops in turned rounds, put on a circle): round 2 fails", () => {
    const p = compilePattern(readFileSync(ROOT + 'data/corpus/vintage-riego-vine-leaf-3.cro', 'utf8')).pattern!;
    const L = layoutChart(p.graph, paramsFor(p), { shapes: false });
    const v = chartVerdict(L);
    expect(v.faithful).toBe(false);
    expect(v.failing.map((t) => t.round)).toEqual([1]);
    // every drawn stem of round 2 cuts through three or more others (598 crossing pairs)
    const t = v.failing[0];
    expect(t.stems).toBe(60);
    expect(t.tangled).toBe(60);
    expect(t.pairs).toBeGreaterThan(500);
  });

  it('the gathered picots fixture (C-picot-gather): drawn faithfully, each dc of round 3 over its ch-2 space', () => {
    // (it failed, all 6 stems of round 3 tangled, until 2026-12-10: each "ch 4, sl st in top of last
    // dc" was taken for the round's join, a turn each, and the dc stood about 150 degrees round the
    // circle from their spaces)
    const L = chartOf('spec/fixtures/extra/earlier/picot_gather.cro');
    const v = chartVerdict(L);
    expect(v.faithful).toBe(true);
    expect(v.worst).toBeUndefined();
    const R = L.rounds[2];
    const dcs = L.nodes.slice(R.first, R.last + 1).filter((n) => n.type === 'dc');
    expect(dcs.length).toBe(6);
    for (const n of dcs) {
      const d = Math.atan2(n.y, n.x) - Math.atan2(n.legs[0].y, n.legs[0].x);
      expect(Math.abs(Math.atan2(Math.sin(d), Math.cos(d))), `dc ${n.id}`).toBeLessThan((10 * Math.PI) / 180);
    }
    // the sl st closing each ch-4 loop sits on the top of its dc, not half-way to the next
    for (const n of L.nodes.slice(R.first, R.last)) {
      if (n.type !== 'slst' || n.role !== 'join' || n.id === R.last) continue;
      const dc = dcs.filter((q) => q.id < n.id).pop()!;
      expect(Math.hypot(n.x - dc.x, n.y - dc.y), `sl st ${n.id}`).toBeLessThan(1);
    }
  });

  it('the vine leaf laid out as lobes is a faithful chart: no stem of any round crosses another', () => {
    const v = chartVerdict(chartOf('data/corpus/vintage-riego-vine-leaf-3.cro'));
    expect(v.faithful).toBe(true);
    expect(v.failing).toEqual([]);
    expect(v.worst).toBeUndefined();
  });

  it('the verdict sits beside the layout and does not change it', () => {
    const L = chartOf('data/corpus/vintage-riego-vine-leaf-3.cro');
    const before = JSON.stringify(L), svg = chartToSvg(L);
    chartVerdict(L);
    expect(JSON.stringify(L)).toBe(before);
    expect(chartToSvg(L)).toBe(svg);
  });

  // correct charts of every kind of layout: none is flagged, and none comes near the threshold
  const CORRECT: [string, string][] = [
    ['round', 'spec/fixtures/flat_dc_circle.cro'],
    ['round, lace', 'data/corpus/vintage-beeton-doyley-rosette-8.cro'],
    ['oval (stadium)', 'spec/fixtures/extra/blocking/oval_mat.cro'],
    ['oval (stadium), vintage', 'data/corpus/vintage-corticelli-1919-oval-cover.cro'],
    ['rows', 'spec/fixtures/extra/earlier/unturned_rows.cro'],
    ['rows, filet', 'spec/fixtures/extra/earlier/filet_band.cro'],
    ['layered', 'spec/fixtures/extra/earlier/layered_flower.cro'],
    ['layered, vintage', 'data/corpus/vintage-priscilla-1912-layered-rose-6.cro'],
    ['star', 'data/corpus/vintage-beeton-doyley-star-16.cro'],
    ['star, pointed', 'data/corpus/vintage-beeton-doyley-point-star-6.cro'],
    ['polygon', 'spec/fixtures/extra/flatness/granny_split_seam.cro'],
    ['edging, crosswise', 'spec/fixtures/extra/blocking/edging_crosswise_fan.cro'],
    ['edging, ring band', 'spec/fixtures/extra/blocking/edging_ring_band.cro'],
    ['edging, vintage', 'data/corpus/vintage-kerzman-scallop-edging.cro'],
    ['multi-piece', 'spec/fixtures/extra/projects/project_granny_2x2_jayg.cro'],
  ];
  for (const [kind, rel] of CORRECT) {
    it(`${kind}: ${rel.split('/').pop()} is not flagged`, () => {
      const v = chartVerdict(chartOf(rel));
      expect(v.faithful).toBe(true);
      // (the worst share measured over every correct chart is 0.09, granny_split_seam's seam)
      if (v.worst) expect(v.worst.tangled / v.worst.stems).toBeLessThan(0.1);
    });
  }

  it('presets are not flagged: every doily preset and every edging preset', () => {
    for (const d of PRESETS) expect(chartVerdict(layoutChart(generateDoily(d.spec, T).pattern!.graph, T)).faithful, d.id).toBe(true);
    for (const e of EDGING_PRESETS) expect(chartVerdict(layoutChart(generateEdging(e.spec, T).pattern!.graph, T)).faithful, e.id).toBe(true);
  });
});
