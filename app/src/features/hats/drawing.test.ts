import { describe, expect, it } from 'vitest';
import { HAT_STYLES, hatStyle, planHat } from '@/core/hat';
import { drawHat, stitchesOf } from './drawing';

const ys = (d: string) => [...d.matchAll(/-?[\d.]+ (-?[\d.]+)/g)].map((m) => +m[1]);

describe('the side drawing', () => {
  it('reads the raised stitches of a round out of its instruction', () => {
    const p = planHat(hatStyle('winter').design), bobbles = p.rounds.find((r) => /bobble/.test(r.text))!, rib = p.rounds[p.rounds.length - 1];
    const dots = stitchesOf(bobbles.text, bobbles.count)!;
    expect(dots).toHaveLength(bobbles.count);
    expect(dots.filter((c) => c === 'o').length).toBe(bobbles.count / 4);
    const posts = stitchesOf(rib.text, rib.count)!;
    expect(posts.filter((c) => c === 'f').length).toBe(rib.count / 2);
    expect(posts.filter((c) => c === 'b').length).toBe(rib.count / 2);
    expect(stitchesOf(p.rounds[0].text, p.rounds[0].count)).toBeNull();
  });
  it('every style: one line per round where it is worked, and every number is a number', () => {
    for (const s of HAT_STYLES) {
      const p = planHat(s.design), D = drawHat(p), all = JSON.stringify(D);
      expect(all, s.id).not.toMatch(/NaN|Infinity|null/);
      const lines = D.layers.reduce((n, l) => n + (l.rounds.match(/M/g)?.length ?? 0), 0);
      if (s.id !== 'watch-cap' && s.id !== 'baby') expect(lines, s.id).toBe(p.rounds.length);
      expect(D.box[2], s.id).toBeGreaterThan((p.finished.circumferenceCm * 10) / Math.PI - 1);
    }
  });
  it('stripes stand at the height of their rounds', () => {
    const p = planHat(hatStyle('beanie').design), D = drawHat(p), L = D.layers[0];
    // the lower edge of the hat and that of the lower stripe: as far apart as the rounds between them
    const after = p.rounds.slice(p.rounds.map((r) => r.color).lastIndexOf('B') + 1).reduce((s, r) => s + r.height, 0);
    const stripes = L.areas.filter((a) => a.color === 'B').map((a) => Math.max(...ys(a.d)));
    expect(Math.max(...ys(L.part)) - Math.max(...stripes)).toBeCloseTo(after * Math.cos(0.27), 0);
  });
  it('a folded rib covers half of what is worked, a slouchy hat is wider than its band', () => {
    const p = planHat(hatStyle('watch-cap').design), [body, cuff] = drawHat(p).layers;
    const tall = Math.max(...ys(cuff.part)) - Math.min(...ys(cuff.part));
    const worked = p.rounds.filter((r) => /fp/.test(r.text)).reduce((s, r) => s + r.height, 0);
    expect(tall).toBeGreaterThan(0.45 * worked); expect(tall).toBeLessThan(0.85 * worked);
    expect(Math.abs(Math.max(...ys(body.part)) - Math.max(...ys(cuff.part)))).toBeLessThan(2);
    const slouchy = planHat(hatStyle('slouchy').design);
    expect(drawHat(slouchy).box[2]).toBeGreaterThan((slouchy.finished.sidesCm * 10) / Math.PI);
  });
});
