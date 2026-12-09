// Issue C-vine-leaf (2026-12-09): a piece the chart cannot draw faithfully shows a plain notice in
// place of the drawing, with "Show the drawing anyway"; with that chosen, the drawing is shown.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { compilePattern } from '@/core/notation';
import { ChartView, chartCannotDraw, getChartLayout } from './ChartView';
import { paramsFor } from '@/core/params';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));
const load = (rel: string) => compilePattern(readFileSync(ROOT + rel, 'utf8')).pattern!;
const LEAF = load('data/corpus/vintage-riego-vine-leaf-3.cro');
const CIRCLE = load('spec/fixtures/flat_dc_circle.cro');

describe('chart notice for a piece the chart cannot draw', () => {
  it('the vine leaf shows the notice, not the drawing', () => {
    const html = renderToStaticMarkup(<ChartView pattern={LEAF} />);
    expect(html).toContain('aria-label="Chart not drawn"');
    expect(html).toContain('can&#x27;t be charted yet');
    expect(html).toContain('stitch counts are not affected');
    expect(html).toContain('the Counter and the 3D view still work');
    expect(html).toContain('Show the drawing anyway');
    expect(html).not.toContain('<svg');
  });

  it('"Show the drawing anyway" draws it, with a line saying so and a way to hide it again', () => {
    const shown: boolean[] = [];
    const html = renderToStaticMarkup(<ChartView pattern={LEAF} drawAnyway onDrawAnywayChange={(v) => shown.push(v)} />);
    expect(html).toContain('<svg');
    expect(html).not.toContain('aria-label="Chart not drawn"');
    expect(html).toContain('Drawing shown anyway');
    expect(html).toContain('Hide the drawing');
  });

  it('the rounds before the one that fails are drawn as usual', () => {
    const L = getChartLayout(LEAF, paramsFor(LEAF));
    expect(chartCannotDraw(L)).toBe(1);
    expect(chartCannotDraw(L, 0)).toBeUndefined();
    const html = renderToStaticMarkup(<ChartView pattern={LEAF} uptoRound={0} />);
    expect(html).toContain('<svg');
    expect(html).not.toContain('Drawing shown anyway');
  });

  it('a correct chart is drawn with no notice', () => {
    const html = renderToStaticMarkup(<ChartView pattern={CIRCLE} />);
    expect(html).toContain('<svg');
    expect(html).not.toContain('Chart not drawn');
    expect(html).not.toContain('Drawing shown anyway');
  });
});
