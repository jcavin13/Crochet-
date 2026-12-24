import { describe, expect, it } from 'vitest';
import { stitchCounting, validateGraph, type Graph } from '../graph';
import { compilePattern, parse, print } from '../notation';
import { stitchParam } from '../params';
import { estimateYarn } from '../yarn';
import { flapRows } from './flaps';
import { measure } from './measure';
import { hatText } from './plan';
import {
  EAR_AT, FLAP_DEEP, FLAP_WIDE, flapExamples, flapsBarred, HAT_STYLES, hatStyle, HEAD_SIZES, headSize, planHat, tiesAllowed, usualLength,
  type BrimKind, type HatDesign, type HatPlan,
} from './index';

const base: HatDesign = { ...hatStyle('beanie').design, stripes: undefined };
const compiled = (p: HatPlan, name = '') => {
  const c = compilePattern(p.text);
  expect(c.diagnostics.filter((d) => d.severity !== 'info').map((d) => `${d.code} ${d.message}`), name).toEqual([]);
  return c.pattern!;
};
/** Counted stitches of every round of a piece. */
const roundsOf = (g: Graph, name: string): number[][] => {
  const P = g.pieces!.find((x) => x.name === name)!;
  return g.rounds.slice(P.firstRound, P.lastRound + 1).map((r) => g.nodes.slice(r.first, r.last + 1).filter(stitchCounting).map((n) => n.id));
};
const names = (g: Graph) => (g.pieces ?? []).map((p) => p.name);

function fnv1a(s: string, h = 0x811c9dc5): number { for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return h >>> 0; }
const said = (d: HatDesign) => { try { return planHat(d).text; } catch (e) { return (e as Error).message; } };

describe('hats without flaps', () => {
  // made with the code as it was before flaps (4cb2177), not with this one
  const BEFORE: Record<string, string> = { beanie: '80f07b98', 'watch-cap': '9ca78733', slouchy: '0a9e441e', bucket: 'a8d731dd', sun: '0c86376f', winter: 'e265e1ec', baby: '0eb90c21' };
  it('every style, size and stitch, with other fits, ribs and gauges: the text of before, byte for byte', () => {
    for (const s of HAT_STYLES) {
      let h = fnv1a(said(s.design));
      for (const z of HEAD_SIZES) for (const stitch of ['sc', 'hdc', 'dc'] as const) for (const more of [{}, { headCm: z.headCm + 0.7, fit: 'snug' as const }, { gauge: { stitches: 17, rows: 13 }, rib: 2 as const }]) h = fnv1a(said({ ...s.design, size: z.id, stitch, ...more }), h);
      expect(h.toString(16).padStart(8, '0'), s.id).toBe(BEFORE[s.id]);
    }
  });
  it('an edge that takes no flaps: the reason, and the hat as it is without them', () => {
    for (const brim of ['folded', 'rolled', 'bucket', 'sun'] as BrimKind[]) {
      expect(flapsBarred(brim)).toMatch(/plain edge/i);
      expect(planHat({ ...base, brim, flaps: { ties: true, width: 1.2 } }).text).toBe(planHat({ ...base, brim }).text);
    }
    expect(flapsBarred('plain')).toBeNull(); expect(flapsBarred('rib')).toBeNull();
  });
});

describe('flaps, read off the compiled stitches', () => {
  /** Everything that has to hold for a hat with flaps. */
  function holds(d: HatDesign, name: string) {
    const p = planHat(d), F = p.flaps!, g = compiled(p, name).graph;
    expect(validateGraph(g).filter((x) => x.severity === 'error'), name).toEqual([]);
    const hat = roundsOf(g, 'Hat'), last = hat[hat.length - 1], n = last.length;
    expect(hat.map((r) => r.length), name).toEqual(p.rounds.map((r) => r.count));
    const [right, left] = ['Right flap', 'Left flap'].map((x) => {
      const rows = roundsOf(g, x);
      expect(rows.map((r) => r.length), `${name} ${x}`).toEqual(F.counts);
      return rows[0].map((id) => last.indexOf((g.nodes[id].into[0] as { node: number }).node));
    });
    // side by side in the last round of the hat, and the left flap the mirror image of the right one about the centre back
    expect(right.every((k, i) => k === right[0] + i) && right[0] >= 1, name).toBe(true);
    expect(left.map((k) => n - 1 - k).reverse(), name).toEqual(right);
    // the smaller gap is at the back, and each flap covers the ear (0.18 to 0.24 of the way round from the centre back)
    const back = 2 * right[0], front = left[0] - right[right.length - 1] - 1, half = 0.5 / n;
    expect(back, name).toBe(2 * F.back); expect(front, name).toBe(F.front); expect(back, name).toBeLessThan(front);
    expect(right[0] / n, name).toBeLessThanOrEqual(0.18 + half); expect((right[right.length - 1] + 1) / n, name).toBeGreaterThanOrEqual(0.24 - half);
    expect(Math.abs((right[0] + right.length / 2) / n - EAR_AT), name).toBeLessThanOrEqual(half + 1e-9);
    // straight, then one or two stitches fewer at both ends of a row, more towards the tip
    F.counts.slice(1).forEach((c, k) => expect([0, 2, 4], name).toContain(F.counts[k] - c));
    expect(F.counts[F.counts.length - 1], name).toBeGreaterThanOrEqual(2); expect(F.counts[F.counts.length - 1], name).toBeLessThan(F.counts[0]);
    // the sizes said are those the stitches make
    const st = stitchParam(p.params, F.stitch);
    expect(F.widthCm).toBeCloseTo((right.length * p.finished.circumferenceCm) / n, 6);
    expect(F.depthCm).toBeCloseTo((F.counts.length * st.height) / 10, 6);
    expect(Math.abs(F.depthCm - p.headCm * 0.17 * (d.flaps!.depth ?? 1)), `${name} depth`).toBeLessThanOrEqual(Math.max(st.height / 20 + 1e-9, 0));
    // the hat itself: the size it says, without its flaps
    const bare = { ...p, flaps: undefined }, m = measure({ ...bare, text: hatText(bare) });
    expect(m.problems, name).toEqual([]);
    expect(m.lengthCm).toBeCloseTo(p.finished.lengthCm, 2); expect(m.circumferenceCm).toBeCloseTo(p.finished.circumferenceCm, 2);
    return { p, g };
  }
  it('every size, stitch and gauge, on a plain edge and on ribs', () => {
    let k = 0, off = 0;
    for (const z of HEAD_SIZES) for (const stitch of ['sc', 'hdc', 'dc'] as const) for (const yarnId of ['worsted-4_5.0mm', 'dk-3_4.0mm', 'bulky-5_6.5mm']) {
      const f = [{}, { width: FLAP_WIDE.min, depth: FLAP_DEEP.min }, { width: FLAP_WIDE.max, depth: FLAP_DEEP.max }][k % 3];
      const d: HatDesign = { ...base, size: z.id, stitch, yarnId, brim: k % 2 ? 'rib' : 'plain', rib: k % 4 === 1 ? 2 : 1, fit: (['regular', 'snug', 'slouchy'] as const)[Math.floor(k / 2) % 3], crown: (['round', 'star', 'spiral'] as const)[Math.floor(k / 3) % 3], flaps: f };
      const { p } = holds(d, `${z.id} ${stitch} ${yarnId} ${JSON.stringify(f)} ${d.brim} ${d.fit}`);
      off = Math.max(off, Math.abs(p.off.circumferencePct)); k++;
    }
    expect(k).toBe(90); expect(off).toBeLessThan(10);
  });
  it('a gauge and a head of the person\'s own', () => {
    for (const headCm of [31, 43.5, 52.6, 57.5, 63]) for (const [stitch, gauge] of [['sc', { stitches: 22, rows: 21 }], ['hdc', { stitches: 12, rows: 8.5 }], ['dc', { stitches: 15, rows: 7 }]] as const) holds({ ...base, headCm, stitch, gauge, flaps: {} }, `${headCm} ${stitch}`);
  });
  it('both flaps are worked alike, in turned rows, the first with the right side of the hat facing', () => {
    for (const e of flapExamples()) {
      const g = compiled(e.plan, e.name).graph, of = (x: string) => roundsOf(g, x).map((r) => r.map((id) => g.nodes[id].type));
      expect(of('Left flap'), e.name).toEqual(of('Right flap'));
      const P = g.pieces!.find((x) => x.name === 'Right flap')!;
      expect(g.rounds.slice(P.firstRound, P.lastRound + 1).map((r) => !!r.turned), e.name).toEqual(e.plan.flaps!.counts.map((_, k) => k > 0));
      expect(P.worksInto, e.name).toEqual([{ piece: 0, round: e.rounds - 1 }]);
    }
  });
  it('the end is round: half a circle as wide as the flap, bending one way, and every row can be worked', () => {
    expect(flapRows(14, 11, 1.3)).toEqual([14, 14, 14, 14, 14, 14, 14, 14, 12, 10, 6]);
    expect(flapRows(19, 15, 1.3)).toEqual([19, 19, 19, 19, 19, 19, 19, 19, 19, 19, 19, 17, 15, 11, 7]);
    for (const aspect of [0.95, 1.3, 1.9]) for (let w = 4; w <= 40; w++) for (let n = 3; n <= 30; n++) {
      const c = flapRows(w, n, aspect), name = `${w} ${n} ${aspect}`, less = c.slice(1).map((x, k) => (c[k] - x) / 2);
      expect(c).toHaveLength(n); expect(c[0], name).toBe(w);
      less.forEach((x, k) => { expect([0, 1, 2], name).toContain(x); expect(4 * x, name).toBeLessThanOrEqual(c[k]); if (k) expect(x, name).toBeGreaterThanOrEqual(less[k - 1]); });
      expect(c[n - 1], name).toBeGreaterThanOrEqual(2);
      // deep enough for the whole half circle: every row within a stitch and a half a side of it
      const round = w / 2 / aspect;
      if (w >= 9 && w <= 24 && aspect < 1.5 && n > round + 1) c.forEach((x, k) => {
        const down = Math.max(0, k + 0.5 - (n - Math.round(round))) / Math.round(round);
        expect(Math.abs(x - w * Math.sqrt(1 - down * down)) / 2, `${name} row ${k + 1}`).toBeLessThan(1.5);
      });
    }
  });
  it('two stitches fewer at an end are written as two decreases', () => {
    const p = planHat({ ...base, flaps: {} });
    expect(p.flaps!.counts).toEqual([14, 14, 14, 14, 14, 14, 14, 14, 12, 10, 6]);
    expect(p.text).toContain('Row 11: ch 2, hdc2tog x2, hdc in next 2 sts, hdc2tog x2, fasten off. (6)');
    expect(p.text).toContain('so that it comes out round.');
  });
});

describe('ties are for grown heads only', () => {
  it('every named size: no tie in the text or the stitches below "Teen, adult S", whatever the design asks for', () => {
    for (const z of HEAD_SIZES) {
      const grown = ['adult-s', 'adult-m', 'adult-l', 'adult-xl'].includes(z.id), p = planHat({ ...base, size: z.id, flaps: { ties: true } }), g = compiled(p, z.id).graph;
      expect(tiesAllowed({ size: z.id }), z.id).toBe(grown);
      expect(names(g), z.id).toEqual(['Hat', 'Right flap', 'Left flap', ...(grown ? ['Right tie', 'Left tie'] : [])]);
      expect(/^piece .* tie:/m.test(p.text), z.id).toBe(grown); expect(p.flaps!.ties > 0, z.id).toBe(grown);
      if (!grown) {
        expect(p.text, z.id).toBe(planHat({ ...base, size: z.id, flaps: {} }).text);
        expect(p.text, z.id).toMatch(/no ties/);
        // no long chain anywhere either
        expect(Math.max(...[...p.text.matchAll(/\bch (\d+)/g)].map((m) => +m[1])), z.id).toBeLessThanOrEqual(2);
      } else expect(p.text, z.id).toMatch(/14 and over only: a cord at the neck can strangle a child/);
    }
  });
  it('a measured head counts by its measure, not by the name left in the design', () => {
    for (const headCm of [20, 33, 41, 46.5, 50, 53, 53.9]) for (const size of ['child', 'adult-xl'] as const) {
      const p = planHat({ ...base, size, headCm, flaps: { ties: true } });
      expect(p.flaps!.ties, `${headCm}`).toBe(0); expect(p.text, `${headCm}`).not.toMatch(/^piece .* tie:/m);
    }
    expect(planHat({ ...base, headCm: headSize('adult-s').headCm, flaps: { ties: true } }).flaps!.ties).toBeGreaterThan(0);
  });
  it('without being asked for there are none', () => {
    for (const z of HEAD_SIZES) expect(planHat({ ...base, size: z.id, flaps: {} }).flaps!.ties, z.id).toBe(0);
  });
  it('a tie hangs from the middle of the tip', () => {
    const p = planHat({ ...base, flaps: { ties: true } }), g = compiled(p).graph, tip = roundsOf(g, 'Right flap').pop()!, T = g.pieces!.find((x) => x.name === 'Right tie')!;
    const on = g.nodes.slice(T.firstNode, T.lastNode + 1).flatMap((n) => n.into).map((a) => tip.indexOf((a as { node: number }).node)).filter((k) => k >= 0);
    expect(on).toEqual([tip.length / 2 - 1, tip.length / 2]);
  });
});

describe('the hat with flaps', () => {
  it('ends higher, because the flaps cover the ears: over the ear hole, above the lobe', () => {
    for (const z of HEAD_SIZES) {
      const d = { ...base, size: z.id }, with_ = usualLength({ ...d, flaps: {} });
      expect(with_).toBeCloseTo(0.85 * usualLength(d), 6);
    }
    // measured on adults: 17 to 17.5 cm from the crown to the ear hole, ears 6 to 6.5 cm long (docs/hats/principles.md)
    const m = usualLength({ ...base, flaps: {} });
    expect(m).toBeGreaterThan(17.5); expect(m).toBeLessThan(17.5 + 3.2);
    expect(m + planHat({ ...base, flaps: {} }).flaps!.depthCm).toBeGreaterThan(17.5 + 3.2 + 3);
  });
  it('another size keeps the look: the same share of the edge, the same shape', () => {
    for (const z of HEAD_SIZES) {
      const F = planHat({ ...base, size: z.id, yarnId: 'dk-3_4.0mm', flaps: {} }).flaps!, n = 2 * (F.back + F.stitches) + F.front;
      expect(Math.abs(F.stitches / n - 0.18), z.id).toBeLessThan(0.013); expect(F.depthCm / F.widthCm, z.id).toBeGreaterThan(0.8); expect(F.depthCm / F.widthCm, z.id).toBeLessThan(1.25);
    }
  });
  it('yarn: the flaps and ties are counted', () => {
    const need = (d: HatDesign) => { const p = planHat(d); return estimateYarn(compiled(p), p.params).total.meters; }, lengthCm = 19;
    const bare = need({ ...base, lengthCm }), flaps = need({ ...base, lengthCm, flaps: {} }), ties = need({ ...base, lengthCm, flaps: { ties: true } });
    const p = planHat({ ...base, lengthCm, flaps: {} }), share = (2 * p.flaps!.counts.reduce((a, b) => a + b, 0)) / p.rounds.reduce((s, r) => s + r.count, 0);
    expect(flaps / bare - 1).toBeGreaterThan(0.7 * share); expect(flaps / bare - 1).toBeLessThan(1.4 * share);
    expect(ties).toBeGreaterThan(flaps);
  });
  it('colour: as the edge, or one of its own', () => {
    const two = { ...hatStyle('beanie').design, brimColor: 'B' };
    expect(planHat({ ...two, flaps: {} }).flaps!.color).toBe('B');
    const p = planHat({ ...two, flaps: { color: 'A' } });
    expect(p.text).toMatch(/piece Left flap:\n(#.*\n)+Row 1 \(A\):/);
  });
  it('the text prints and reads back the same, in US and UK terms', () => {
    const p = planHat({ ...base, flaps: { ties: true } }), g = compiled(p).graph, shape = (x: Graph) => x.nodes.map((n) => [n.type, n.into]);
    for (const terms of ['US', 'UK'] as const) {
      const c = compilePattern(print(parse(p.text).ast, { terms }));
      expect(c.diagnostics.filter((d) => d.severity !== 'info')).toEqual([]); expect(shape(c.pattern!.graph)).toEqual(shape(g));
    }
  });
  it('says where to join, which side faces and that both are fastened off', () => {
    for (const e of flapExamples()) {
      const F = e.plan.flaps!, t = e.text;
      expect(t, e.name).toContain('right side facing you'); expect(t, e.name).toMatch(new RegExp(`Rnd ${e.rounds} is at the centre back`));
      expect(t, e.name).toContain(`leave ${F.at[0]} sts free`); expect(t, e.name).toContain(`leave ${F.at[1]} sts, and join`);
      expect(t.match(/fasten off/g)!.length, e.name).toBe(3 + (F.ties ? 2 : 0));
      expect(t, e.name).toMatch(/# Finish: weave in the ends/);
    }
  });
});
