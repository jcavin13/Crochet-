// The quick drawings on the cards: what a piece is drawn as, from its stitch counts alone.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '@/app/coreApi';
import { HAT_STYLES, planHat } from '@/core/hat';
import { planShawl, STYLES } from '@/core/shawl';
import { shawlImage } from './QuickPic';
import { quickShape } from './shape';

const file = (f: string) => readFileSync(fileURLToPath(new URL(`../../../../../${f}`, import.meta.url)), 'utf8');
const of = (text: string) => quickShape(compilePattern(text).pattern!);

describe('quick drawings', () => {
  it('every hat is drawn from the side, in its own colours, one band for each round', () => {
    for (const s of HAT_STYLES) {
      const plan = planHat(s.design), p = compilePattern(plan.text).pattern!, q = quickShape(p)!; expect(q.kind, s.id).toBe('side');
      expect(q.bands.length, s.id).toBeGreaterThan(20); expect(new Set(q.bands.map((b) => b.color)).size, s.id).toBe(new Set(p.graph.nodes.map((n) => n.color).filter(Boolean)).size || 1);
      // about as wide as the hat is round (a brim or a rib makes it wider), and taller than flat
      expect(q.box[2] / 10, s.id).toBeGreaterThan(plan.finished.circumferenceCm / Math.PI - 2); expect(q.box[3] / q.box[2], s.id).toBeGreaterThan(0.35);
    }
  });
  it('balls, cones and bowls from the side; a bowl stands on the end it was begun at and is open above', () => {
    for (const f of ['spec/fixtures/sc_sphere.cro', 'spec/fixtures/sc_cone.cro', 'data/presets/amigurumi/pear.cro', 'data/presets/amigurumi/headbody.cro']) expect(of(file(f))!.kind, f).toBe('side');
    const bowl = of(file('data/presets/amigurumi/bowl.cro'))!; expect(bowl.kind).toBe('side'); expect(bowl.mouth).toBeDefined(); expect(of(file('data/presets/amigurumi/cone.cro'))!.mouth).toBeUndefined();
  });
  it('lace and flat circles are no hats, whatever their counts do', () => {
    for (const f of ['spec/fixtures/simple_doily.cro', 'spec/fixtures/flat_sc_circle.cro', 'spec/fixtures/flat_dc_circle.cro', 'data/corpus/sunburst-dtr-doily-20.cro', 'data/corpus/granny-square-motif.cro', 'data/corpus/petal-doily-12.cro', 'data/presets/mandala/sunburst.cro', 'data/presets/mandala/petal-wheel.cro', 'data/corpus/popcorn-ridge-mat-8.cro', 'data/presets/motif/solid-granny.cro']) expect(of(file(f))!.kind, f).toBe('disc');
  });
  it('rows are rows, and pieces that are joined are left to their chart', () => {
    expect(of(file('data/presets/edging/scallop.cro'))!.kind).toBe('rows');
    expect(of('title: Two\nyarn: worsted\n\npiece A:\nRnd 1: mr, 6 sc in ring. (6)\n\nmake A1: A.')).toBeNull();
  });
  it('a shawl from its text alone is the drawing of its designer, in its colours; a blanket and a doily are no shawls', () => {
    for (const id of ['market-day', 'pineapple-moon', 'dune-grass']) {
      const d = { ...STYLES.find((s) => s.id === id)!, cm: 90 }, src = shawlImage(compilePattern(planShawl(d).text).pattern!)!, svg = decodeURIComponent(src.slice(src.indexOf(',') + 1));
      expect(src.startsWith('data:image/svg+xml,'), id).toBe(true); for (const c of d.colors) expect(svg, id).toContain(`stroke="${c.hex}"`); expect(svg).not.toMatch(/NaN|undefined|#888888/);
      // wider than deep, as it is worn
      const [, , w, h] = /viewBox="([-\d. ]+)"/.exec(svg)![1].split(' ').map(Number); expect(w, id).toBeGreaterThan(1.5 * h);
    }
    for (const f of ['data/presets/blanket/granny-stripe-baby.cro', 'data/presets/edging/scallop.cro', 'spec/fixtures/simple_doily.cro']) expect(shawlImage(compilePattern(file(f)).pattern!), f).toBeUndefined();
  });
  it('gives numbers only', () => { for (const s of HAT_STYLES) { const q = of(planHat(s.design).text)!; expect(q.box.every(Number.isFinite)).toBe(true); expect(q.bands.map((b) => b.d).join('') + q.lines).not.toMatch(/NaN|undefined/); } });
});
