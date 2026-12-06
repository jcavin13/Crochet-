// Blanket previews on one page (issue B5): every SVG id is unique per preview instance, and every
// url(#…) / href="#…" points at an id of its own preview.
import { describe, expect, it } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { designBlanket } from '@/core/blanket';
import { DEMO_BY_ID } from './demos';
import { BlanketPreview } from './Preview';

describe('blanket preview ids (B5)', () => {
  it('two previews of the same design share no ids, and each references only its own', () => {
    for (const id of ['moss-throw', 'c2c-square']) {
      const spec = DEMO_BY_ID[id]!.spec;
      const design = designBlanket(spec);
      const html = renderToStaticMarkup(<div><BlanketPreview design={design} spec={spec} /><BlanketPreview design={design} spec={spec} /></div>);
      const svgs = html.split('<svg').slice(1);
      expect(svgs).toHaveLength(2);
      const idsOf = (s: string) => [...s.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]);
      const refsOf = (s: string) => [...s.matchAll(/url\(#([^)]+)\)|href="#([^"]+)"/g)].map((m) => m[1] ?? m[2]);
      const [a, b] = svgs.map(idsOf);
      expect(a.length).toBeGreaterThan(0);
      expect(a.filter((x) => b.includes(x))).toEqual([]);
      svgs.forEach((s) => { const own = idsOf(s); for (const r of refsOf(s)) expect(own, `${id}: #${r}`).toContain(r); });
    }
  });
});
