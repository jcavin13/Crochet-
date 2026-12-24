import { describe, expect, it } from 'vitest';
import { HAT_STYLES, hatStyle, planHat } from '@/core/hat';
import { stitchParam } from '@/core/params';
import { brimSlope, drawHat, stitchesOf, TIE_DRAWN } from './drawing';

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
  it('a brim that stands out is one even slope, as wide at the edge as its stitches and as long as its rounds', () => {
    // mm the edge lies below the band in the 3D view (docs/audit/2026-12-23-hat-brims/widths.txt)
    const seen3d = { 'bucket sc': 42.7, 'bucket hdc': 43.4, 'bucket dc': 50.1, 'sun sc': 26.0, 'sun hdc': 37.5, 'sun dc': 45.6 } as Record<string, number>;
    for (const style of ['bucket', 'sun'] as const) for (const stitch of ['sc', 'hdc', 'dc'] as const) {
      const p = planHat({ ...hatStyle(style).design, stitch }), brim = p.rounds.filter((r) => r.part === 'brim'), w = stitchParam(p.params, stitch).width;
      const from = { r: (p.stitches * w) / (2 * Math.PI), z: -170 }, slope = brimSlope(brim, from, w), edge = slope[slope.length - 1];
      expect(edge.r * 2 * Math.PI).toBeCloseTo(brim[brim.length - 1].count * w, 6);
      const pts = [from, ...slope], steps = slope.map((q, k) => Math.hypot(q.r - pts[k].r, q.z - pts[k].z));
      steps.forEach((l, k) => expect(l, `${style} ${stitch} round ${k + 1}`).toBeCloseTo(brim[k].height, 6));
      const turn = slope.map((q, k) => (q.r - pts[k].r) / steps[k]);
      expect(Math.max(...turn) - Math.min(...turn)).toBeLessThan(1e-9);
      expect(Math.abs(from.z - edge.z - seen3d[`${style} ${stitch}`]), `${style} ${stitch}`).toBeLessThan(8);
      // and that is what is drawn: the brim's layer is as wide as its edge
      const x = [...drawHat(p).layers[0].part.matchAll(/(-?[\d.]+) -?[\d.]+/g)].map((m) => +m[1]);
      expect(Math.max(...x), `${style} ${stitch}`).toBeCloseTo(edge.r, 0);
    }
    // more stitches than the brim is deep: nearly flat, never upwards
    expect(brimSlope([{ count: 400, height: 5 }], { r: 80, z: 0 }, 6)[0].z).toBeLessThan(0);
  });
  it('flaps hang at the stitches where they are worked, from every side', () => {
    const p = planHat({ ...hatStyle('beanie').design, flaps: {} }), F = p.flaps!, R = (p.finished.circumferenceCm * 10) / 2 / Math.PI, COS = Math.cos(0.27);
    const xs = (d: string) => [...d.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => +m[1]);
    const a = (stitch: number, facing: number) => 2 * Math.PI * (stitch / p.stitches - facing);
    // from the side: one whole flap in front, the other one behind it
    const side = drawHat(p, 'side').layers, near = side[side.length - 1];
    expect(side).toHaveLength(3); expect(side[0].shade).toBeGreaterThan(near.shade!);
    expect(Math.min(...xs(near.part))).toBeCloseTo(R * Math.sin(a(F.back, 0.25)), 0);
    expect(Math.max(...xs(near.part))).toBeCloseTo(R * Math.sin(a(F.back + F.stitches, 0.25)), 0);
    expect(near.rounds.match(/M/g)).toHaveLength(F.counts.length);
    // as deep as its rows
    const mid = [...near.part.matchAll(/(-?[\d.]+) (-?[\d.]+)/g)].map((m) => +m[2]);
    expect(Math.max(...mid) - Math.min(...mid)).toBeGreaterThan(F.depthCm * 10 * COS - 1); expect(Math.max(...mid) - Math.min(...mid)).toBeLessThan(F.depthCm * 10 * COS + 8);
    // from the front and the back: alike on both sides, and further apart at the front
    const gap = (view: 'front' | 'back') => {
      const L = drawHat(p, view).layers.filter((l) => l.shade !== undefined), all = L.map((l) => xs(l.part)), left = all.filter((x) => Math.max(...x) < 0), right = all.filter((x) => Math.min(...x) > 0);
      expect(left).toHaveLength(right.length); expect(left.length).toBeGreaterThan(0);
      expect(Math.min(...left.flat())).toBeCloseTo(-Math.max(...right.flat()), 0); expect(Math.max(...left.flat())).toBeCloseTo(-Math.min(...right.flat()), 0);
      const seen = L.filter((l) => l.shade! < 0.4).map((l) => xs(l.part));
      return Math.min(...seen.map((x) => Math.min(...x.map(Math.abs))));
    };
    expect(gap('front')).toBeGreaterThan(gap('back') + 5);
  });
  it('ties are drawn shorter than they are, from the tip down; without flaps the drawing is as before', () => {
    const d = hatStyle('beanie').design, bare = drawHat(planHat({ ...d, flaps: {} }), 'side'), tied = drawHat(planHat({ ...d, flaps: { ties: true } }), 'side'), p = planHat({ ...d, flaps: { ties: true } });
    expect(bare.layers.every((l) => !l.cords)).toBe(true); expect(tied.layers.filter((l) => l.cords)).toHaveLength(2);
    expect(tied.box[3]).toBeGreaterThan(bare.box[3] + 60); expect(tied.box[3]).toBeLessThan(bare.box[3] + p.flaps!.ties * 6 * TIE_DRAWN);
    expect(drawHat(planHat(d)).layers).toHaveLength(1);
  });
});
