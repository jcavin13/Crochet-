// Round numbers on a big chart on a phone (issue A6): hidden below a legible size, display only.
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { layoutChart } from '@/core/chart';
import { compilePattern } from '@/core/notation';
import { paramsFor } from '@/core/params';
import { LABEL_UNITS, MIN_LABEL_PX, labelsLegible } from './ChartView';

const ROOT = fileURLToPath(new URL('../../../../', import.meta.url));

describe('round numbers are shown only at a legible size', () => {
  it('the threshold is the label height on screen', () => {
    expect(LABEL_UNITS).toBe(0.42); // chart.css draws round numbers 0.42 units tall
    expect(labelsLegible(MIN_LABEL_PX / LABEL_UNITS)).toBe(true);
    expect(labelsLegible(MIN_LABEL_PX / LABEL_UNITS - 0.01)).toBe(false);
    expect(labelsLegible(7)).toBe(false); // about 3 px: the report's case
    expect(labelsLegible(40)).toBe(true);
    expect(labelsLegible(0)).toBe(true); // not measured yet (first render, print, SSR): as before
  });

  it('the biggest corpus chart fitted to a phone hides them; zoomed in it shows them', () => {
    const dir = ROOT + 'data/corpus';
    let widest = 0;
    for (const f of readdirSync(dir).filter((x) => x.endsWith('.cro'))) {
      const { pattern } = compilePattern(readFileSync(`${dir}/${f}`, 'utf8'));
      if (!pattern || pattern.graph.pieces?.length) continue;
      const L = layoutChart(pattern.graph, paramsFor(pattern));
      if (L.mode !== 'radial') continue;
      const xs = L.nodes.map((n) => n.x);
      widest = Math.max(widest, Math.max(...xs) - Math.min(...xs));
    }
    const phonePx = 412 - 32; // the chart's width at 412 px with the page gutters
    const fit = phonePx / widest;
    expect(labelsLegible(fit)).toBe(false);
    expect(labelsLegible(fit * 8)).toBe(true); // the chart's own zoom goes this far
  });
});
