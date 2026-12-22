// Issue C-vine-leaf (2026-12-09): a piece the chart cannot draw faithfully shows a plain notice in
// place of the drawing, with "Show the drawing anyway"; with that chosen, the drawing is shown.
// (The vine leaf, the first such piece, is laid out as lobes since 2026-12-10, lobes.ts, and drawn;
// the gathered-picots fixture, issue C-picot-gather, is drawn faithfully since 2026-12-10. No piece in
// the corpus, the fixtures or the presets fails any more: the notice is shown here for the vine leaf
// laid out by the rounds layout — its lobes turned off — the drawing the verdict was made for.)
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { compilePattern } from '@/core/notation';
import { ChartView, chartCannotDraw, chartFaultNote, getChartLayout } from './ChartView';
import { paramsFor } from '@/core/params';
import { layoutChart } from '@/core/chart';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const load = (rel: string) => compilePattern(readFileSync(ROOT + rel, 'utf8')).pattern!;
const LEAF = load('data/corpus/vintage-riego-vine-leaf-3.cro');
const PICOTS = load('spec/fixtures/extra/earlier/picot_gather.cro');
const CIRCLE = load('spec/fixtures/flat_dc_circle.cro');
/** The vine leaf on a circle (the rounds layout, its lobes turned off): round 2 is not a chart. */
const ROUNDS_LEAF = layoutChart(LEAF.graph, paramsFor(LEAF), { shapes: false });

describe('chart notice for a piece the chart cannot draw', () => {
  it('a drawing that is not a chart shows the notice, not the drawing', () => {
    const html = renderToStaticMarkup(<ChartView pattern={LEAF} layout={ROUNDS_LEAF} />);
    expect(html).toContain('aria-label="Chart not drawn"');
    expect(html).toContain('can&#x27;t be charted yet');
    expect(html).toContain('stitch counts are not affected');
    expect(html).toContain('the Counter and the 3D view still work');
    expect(html).toContain('Show the drawing anyway');
    expect(html).not.toContain('<svg');
  });

  it('"Show the drawing anyway" draws it, with a line saying so and a way to hide it again', () => {
    const shown: boolean[] = [];
    const html = renderToStaticMarkup(<ChartView pattern={LEAF} layout={ROUNDS_LEAF} drawAnyway onDrawAnywayChange={(v) => shown.push(v)} />);
    expect(html).toContain('<svg');
    expect(html).not.toContain('aria-label="Chart not drawn"');
    expect(html).toContain('Drawing shown anyway');
    expect(html).toContain('Hide the drawing');
  });

  it('the rounds before the one that fails are drawn as usual', () => {
    expect(chartCannotDraw(ROUNDS_LEAF)).toBe(1);
    expect(chartCannotDraw(ROUNDS_LEAF, 0)).toBeUndefined();
    const html = renderToStaticMarkup(<ChartView pattern={LEAF} layout={ROUNDS_LEAF} uptoRound={0} />);
    expect(html).toContain('<svg');
    expect(html).not.toContain('Drawing shown anyway');
  });

  it('the vine leaf, laid out as lobes, is drawn with no notice and no flatness band', () => {
    const L = getChartLayout(LEAF, paramsFor(LEAF));
    expect(chartCannotDraw(L)).toBeUndefined();
    const html = renderToStaticMarkup(<ChartView pattern={LEAF} />);
    expect(html).toContain('<svg');
    expect(html).not.toContain('Chart not drawn');
    expect(html).not.toContain('Drawing shown anyway');
    expect(html).toContain('<g class="ch-bands"></g>');
  });

  it('the gathered picots (C-picot-gather) are drawn with no notice', () => {
    const L = getChartLayout(PICOTS, paramsFor(PICOTS));
    expect(chartCannotDraw(L)).toBeUndefined();
    const html = renderToStaticMarkup(<ChartView pattern={PICOTS} />);
    expect(html).toContain('<svg');
    expect(html).not.toContain('Chart not drawn');
  });

  it('a correct chart is drawn with no notice', () => {
    const html = renderToStaticMarkup(<ChartView pattern={CIRCLE} />);
    expect(html).toContain('<svg');
    expect(html).not.toContain('Chart not drawn');
    expect(html).not.toContain('Drawing shown anyway');
  });

  it('a piece whose rounds lie across each other: the notice says it cannot be charted legibly, and where', () => {
    for (const [f, round] of [['white-mat-leaves-8', 7], ['kerzman-leaf-rosette-8', 9]] as const) {
      const p = load(`data/presets/doily/after-vintage-${f}.cro`);
      const L = getChartLayout(p, paramsFor(p));
      expect(chartCannotDraw(L, undefined, p.graph)).toBe(round);
      const html = renderToStaticMarkup(<ChartView pattern={p} />);
      expect(html).not.toContain('<svg');
      expect(html).toContain('can&#x27;t be charted legibly');
      expect(html).toContain(L.rounds[round].label);
      expect(html).toContain('drawn on top of each other');
      expect(html).toContain('stitch counts are not affected');
      // the rounds before it are drawn, and so is all of it when asked for
      expect(renderToStaticMarkup(<ChartView pattern={p} uptoRound={round - 1} />)).toContain('<svg');
      const anyway = renderToStaticMarkup(<ChartView pattern={p} drawAnyway />);
      expect(anyway).toContain('<svg');
      expect(anyway).toContain('symbols lie on top of each other');
      expect(chartFaultNote(L, p.graph, round - 1)).toBe('');
    }
  });

  it('a layout that does not match the pattern is not shown as its chart', () => {
    const L = structuredClone(getChartLayout(CIRCLE, paramsFor(CIRCLE)));
    const R = L.rounds[1];
    const legs = L.nodes.slice(R.first, R.last + 1).map((n) => n.legs);
    for (let i = 0; i < legs.length; i++) L.nodes[R.first + i].legs = legs[(i + 3) % legs.length].length ? legs[(i + 3) % legs.length] : L.nodes[R.first + i].legs;
    const html = renderToStaticMarkup(<ChartView pattern={CIRCLE} layout={L} />);
    expect(html).not.toContain('<svg');
    expect(html).toContain('drawn in the wrong places');
  });

  it('a few stitches drawn on their neighbours: the chart is shown, and a line says where', () => {
    const p = load('data/presets/edging/frame-crab.cro'), L = structuredClone(getChartLayout(p, paramsFor(p)));
    // (the frame's corner as it was drawn until mitre.ts kept its increases apart: the two crosses of
    // "2 sc in next st" at the start of Rows 2 and 4 one on the other)
    for (const k of [1, 3]) {
      const [a, b] = L.nodes.slice(L.rounds[k].first).filter((n) => n.kind === 'stitch');
      const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2, cx: (a.cx + b.cx) / 2, cy: (a.cy + b.cy) / 2 };
      Object.assign(a, m); Object.assign(b, { ...m, x: m.x + 0.05, cx: m.cx + 0.05 });
    }
    expect(renderToStaticMarkup(<ChartView pattern={p} layout={L} />)).toContain('<svg');
    expect(chartFaultNote(L, p.graph)).toMatch(/^2 stitches are drawn on top of a neighbour \(.+\)\. Go by the written pattern there\.$/);
    expect(chartFaultNote(getChartLayout(CIRCLE, paramsFor(CIRCLE)), CIRCLE.graph)).toBe('');
  });
});

describe('the zoom hint', () => {
  it('has a strip of its own above the drawing: it is never laid over the stitches (C10)', () => {
    const css = readFileSync(ROOT + 'app/src/features/chart/chart.css', 'utf8');
    const rules = [...css.matchAll(/([^{}]*\.ch-labelhint[^{}]*)\{([^}]*)\}/g)].map((m) => m[2]).join(';');
    expect(rules).not.toMatch(/position:\s*(absolute|fixed|sticky)|margin[^;]*-\d/);
    expect(css).toMatch(/\.ch-view\.has-hint \{[^}]*flex-direction: column/);
  });
});
