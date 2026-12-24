// The quick drawing: the lace of each shape on its form, inside its box, in both threads.
import { describe, expect, it } from 'vitest';
import { FORM_STYLES, sketchForm } from '@/core/form';
import { drawForm, hull } from './drawing';

const numbers = (d: string) => [...d.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
describe('the quick drawing', () => {
  for (const id of ['garland-tree', 'petticoat-tree', 'chapel-bell', 'petal-egg', 'needle-icicle', 'little-town', 'pleated-angel']) it(id, () => {
    const p = sketchForm(FORM_STYLES.find((s) => s.id === id)!.design), D = drawForm(p), all = D.threads.flatMap((t) => Object.values(t.lines)).join(''), n = numbers(all), box = numbers(D.form.join(''));
    expect(all).not.toMatch(/NaN|Infinity|undefined/); expect(Math.min(...n)).toBeGreaterThanOrEqual(-51); expect(Math.max(...n)).toBeLessThanOrEqual(51); expect(D.form.length).toBe({ egg: 2, angel: 2 }[p.design.shape as 'egg'] ?? 1); expect(!!D.mouth).toBe(p.design.shape === 'lantern');
    expect(D.threads.map((t) => t.mark)).toEqual(p.design.second ? ['A', 'B'] : ['A']); expect((all.match(/M/g) ?? []).length).toBeGreaterThan(50);
    // the lace lies on its form: as wide as it, but for its edge
    const xs = (v: number[]) => v.filter((_, i) => i % 2 === 0), w = (v: number[]) => Math.max(...v) - Math.min(...v); expect(w(xs(n)) / w(xs(box))).toBeGreaterThan(0.85);
    // tall things fill the box from top to bottom
    expect(w([...n, ...box])).toBeGreaterThan(95);
  });
  it('the line round points', () => { expect(hull([[0, 0], [2, 0], [2, 2], [0, 2], [1, 1], [1, 0]])).toHaveLength(4); });
});
