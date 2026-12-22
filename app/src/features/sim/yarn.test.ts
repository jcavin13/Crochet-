// The yarn look: the paths of the yarn, checked as numbers (no graphics card needed).
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Pattern } from '@/core/graph';
import { paramsFor } from '@/core/params';
import { compilePattern } from '@/core/notation';
import { buildNetwork, simulate, type Network } from '@/core/sim';
import { categoryKey, diameterFor } from '@/core/yarn';
import { type Palette } from './topology';
import { plainYarn, yarnColors } from './yarnColors';
import { buildYarnModel, DRAW, placeFrames, SQUEEZE, WRAPS } from './yarnFrames';
import { drawRings, finishStrands, groupNodes, MAX_POINTS, Neighbours, StitchPen, Strands, STRIDE } from './yarnPaths';
import { chooseDetail, DETAIL_PX, TRIANGLE_BUDGET } from './yarnScene';
import { nextSlow } from './YarnPiece';

const fixtures = fileURLToPath(new URL('../../../../spec/fixtures/', import.meta.url));
const load = (n: string) => JSON.parse(readFileSync(`${fixtures}${n}.graph.json`, 'utf8')) as Pattern;
const ID = [1, 0, 0, 0, 1, 0, 0, 0, 1];

function solved(pat: Pattern) {
  const params = paramsFor(pat);
  return { net: buildNetwork(pat.graph, params), pos: Float32Array.from(simulate(pat, params).positions) };
}
const make = (rows: string) => {
  const r = compilePattern(`title: t\nterms: US\nnotation: 2\nparams: worsted-4_5.0mm\n\n${rows}\n`);
  if (!r.pattern) throw new Error('does not parse');
  return r.pattern;
};
/** Every stitch drawn, with the points each one took. */
function drawAll(net: Network, pos: ArrayLike<number>, full = true) {
  const f = placeFrames(buildYarnModel(net), pos, ID), out = new Strands(), pen = new StitchPen(f, out);
  const per: number[] = [];
  for (let i = 0; i < net.nNodes; i++) { const a = out.count; pen.draw(i, full); per.push(out.count - a); }
  return { f, out, per };
}
const finite = (a: ArrayLike<number>, n: number) => { for (let i = 0; i < n; i++) if (!Number.isFinite(a[i])) return false; return true; };

describe('yarn paths', () => {
  const names = readdirSync(fixtures).filter((f) => f.endsWith('.graph.json')).map((f) => f.replace('.graph.json', ''));

  it('are finite, bounded and as thick as the yarn for every fixture', () => {
    expect(names.length).toBeGreaterThan(3);
    for (const name of names) {
      const { net, pos } = solved(load(name));
      const r = 0.5 * SQUEEZE * diameterFor(categoryKey(net.params.yarn_weight));
      for (const full of [true, false]) {
        const { out, per, f } = drawAll(net, pos, full);
        expect(f.model.r).toBeCloseTo(r, 5);
        expect(finite(out.pts, 4 * out.count), name).toBe(true);
        expect(Math.max(...per), name).toBeLessThanOrEqual(MAX_POINTS);
        for (let q = 0; q < out.count; q++) { expect(out.pts[4 * q + 3]).toBeGreaterThan(0.2 * r); expect(out.pts[4 * q + 3]).toBeLessThan(1.3 * r); }
        // every placed stitch is drawn
        per.forEach((n, i) => { if (f.ok[i]) expect(n, `${name} stitch ${i}`).toBeGreaterThan(1); });
        const t = finishStrands(out);
        expect(finite(t.data, STRIDE * t.points)).toBe(true);
        expect(t.points).toBe(out.count);
        let ends = 0;
        for (let q = 0; q < t.points; q++) if (t.node[q] < 0) ends++;
        expect(ends).toBe(out.strands);
      }
    }
  }, 60_000);

  it('the frames are square, and flat work shows its right side upwards', () => {
    const { net, pos } = solved(load('flat_dc_circle'));
    const f = placeFrames(buildYarnModel(net), pos, ID);
    for (let i = 0; i < net.nNodes; i++) {
      const v = (a: Float32Array) => [a[3 * i], a[3 * i + 1], a[3 * i + 2]], dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
      const C = v(f.C), U = v(f.U), N = v(f.N);
      for (const a of [C, U, N]) expect(dot(a, a)).toBeCloseTo(1, 3);
      expect(dot(C, U)).toBeCloseTo(0, 3); expect(dot(C, N)).toBeCloseTo(0, 3); expect(dot(U, N)).toBeCloseTo(0, 3);
    }
  });

  it('a stitch runs from the place it is worked into to its top, where the graph says', () => {
    const { net, pos } = solved(load('flat_dc_circle'));
    const model = buildYarnModel(net), f = placeFrames(model, pos, ID);
    let seen = 0;
    for (let i = 0; i < net.nNodes; i++) {
      if (model.kind[i] !== DRAW.post || net.anchors[i].length !== 1 || model.ring[net.anchors[i][0]]) continue;
      const out = new Strands(); new StitchPen(f, out).draw(i, true);
      const near = (p: number) => { let d = Infinity; for (let q = 0; q < out.count; q++) d = Math.min(d, Math.hypot(out.pts[4 * q] - f.pos[3 * p], out.pts[4 * q + 1] - f.pos[3 * p + 1], out.pts[4 * q + 2] - f.pos[3 * p + 2])); return d; };
      expect(near(i)).toBeLessThan(2.2 * model.r);
      expect(near(net.anchors[i][0])).toBeLessThan(4 * model.r);
      seen++;
    }
    expect(seen).toBeGreaterThan(20);
  });

  it('has one slanting wrap for every yarn-over: sc 0, hdc 1, dc 1, tr 2, dtr 3', () => {
    expect(WRAPS).toMatchObject({ sc: 0, hdc: 1, dc: 1, tr: 2, dtr: 3 });
    for (const [st, ch] of [['sc', 1], ['hdc', 2], ['dc', 3], ['tr', 4], ['dtr', 5]] as const) {
      const { net, pos } = solved(make(`Rnd 1: mr, ch ${ch}, 16 ${st} in ring, join.`));
      const { f } = drawAll(net, pos);
      const m = f.model, i = Array.from(m.kind).lastIndexOf(DRAW.post) - 3;
      expect(m.wraps[i]).toBe(WRAPS[st]);
      // in the simple drawing each wrap is a strand of its own beside the body, the back and the top
      const out = new Strands(); new StitchPen(f, out).draw(i, false);
      expect(out.strands - 3, st).toBe(WRAPS[st]);
    }
  });

  it('draws what is placed and nothing else while the piece is still growing', () => {
    const { net, pos } = solved(load('simple_doily'));
    const part = pos.slice(), cut = Math.floor(net.nNodes / 2);
    for (let i = cut; i < net.nNodes; i++) part[3 * i] = part[3 * i + 1] = part[3 * i + 2] = NaN;
    part[3 * 5 + 1] = NaN;   // one missing in the middle
    for (const full of [true, false]) {
      const { out, per, f } = drawAll(net, part, full);
      drawRings(f, out);
      expect(finite(out.pts, 4 * out.count)).toBe(true);
      expect(per[5]).toBe(0);
      expect(per.slice(cut).every((n) => n === 0)).toBe(true);
      expect(finite(finishStrands(out).data, STRIDE * out.count)).toBe(true);
    }
    const none = drawAll(net, new Float32Array(pos.length).fill(NaN));
    expect(none.out.count).toBe(0);
    expect(groupNodes(none.f)).toEqual([]);
  });

  it('puts a drawn ring under stitches worked over a hard ring', () => {
    const { net, pos } = solved(make('Rnd 1 (over ring): mr, ch 1, 24 sc in ring, join. (24)'));
    const f = placeFrames(buildYarnModel(net), pos, ID), out = new Strands();
    drawRings(f, out);
    expect(out.stuff).toContain(2);
    expect(finite(out.pts, 4 * out.count)).toBe(true);
  });

  it('shows raised stitches as bulges', () => {
    const { net, pos } = solved(load('flat_dc_circle'));
    const model = buildYarnModel(net), i = Array.from(model.kind).lastIndexOf(DRAW.post);
    const reach = (kind: number, count: number, side: number) => {
      model.kind[i] = kind; model.count[i] = count;
      const f = placeFrames(model, pos, ID), out = new Strands(); new StitchPen(f, out).draw(i, true);
      expect(finite(out.pts, 4 * out.count)).toBe(true);
      expect(out.count).toBeLessThanOrEqual(MAX_POINTS);
      let most = -Infinity;
      for (let q = 0; q < out.count; q++) { let d = 0; for (let k = 0; k < 3; k++) d += (out.pts[4 * q + k] - f.pos[3 * i + k]) * f.N[3 * i + k]; most = Math.max(most, side * d); }
      return most;
    };
    const front = reach(DRAW.post, 1, 1), back = reach(DRAW.post, 1, -1);
    expect(reach(DRAW.popcorn, 5, 1)).toBeGreaterThan(1.5 * front);
    expect(reach(DRAW.cluster, 5, -1)).toBeGreaterThan(1.5 * back);
    for (const k of Object.values(DRAW)) reach(k, 40, 1);   // no kind passes the bound, however large its count
  });

  it('groups hold every stitch once, and the shade between strands stays in range', () => {
    const { net, pos } = solved(load('simple_doily'));
    const { f, out } = drawAll(net, pos);
    const sets = groupNodes(f, 50);
    expect(sets.length).toBeGreaterThan(1);
    expect(groupNodes(f, 1).length).toBeLessThanOrEqual(40);
    expect(sets.flat().sort((a, b) => a - b)).toEqual(Array.from({ length: net.nNodes }, (_, i) => i).filter((i) => f.ok[i]));
    const t = finishStrands(out), s = new Neighbours(t, f.model.r).shade(t, f.model.r);
    expect(s.length).toBe(4 * t.points);
    expect(s.some((v) => v !== 0)).toBe(true);
  });
});

describe('yarn detail', () => {
  it('follows the size on the screen and stays inside the triangle budget', () => {
    expect(chooseDetail([DETAIL_PX[3] + 1, 0.5, 0], [100, 100, 100], () => 1000)).toEqual([3, 0, -1]);
    const n = 40, seg = 7000;   // ten thousand stitches, all close
    const cost = [8, 10, 28, 140];
    const level = chooseDetail(new Array(n).fill(9), new Array(n).fill(2500), () => seg);
    expect(level.reduce((a, l) => a + cost[l] * (l ? seg : 2500), 0)).toBeLessThanOrEqual(TRIANGLE_BUDGET);
  });
  it('turns coarse only after several slow frames in a row', () => {
    let n = 0;
    n = nextSlow(n, 90); n = nextSlow(n, 90); expect(n).toBeLessThan(3);
    n = nextSlow(n, 90); expect(n).toBe(3);
    expect(nextSlow(1, 16)).toBeLessThan(1);
  });
});

describe('yarn colours', () => {
  const palette = { highlight: [1, 0.8, 0], bg: [1, 1, 1], dark: false } as unknown as Palette;
  it('uses the pattern colours, else a plain yarn, and marks a stitch', () => {
    const c = yarnColors(3, { by: 'round', palette, yarn: [[1, 0, 0], undefined, [1, 0, 0]] } as never, 2);
    expect(Array.from(c.slice(0, 3))).toEqual([255, 0, 0]);
    expect(c[5]).toBeGreaterThan(c[3]);   // plain light-theme yarn is blue
    expect(c[7]).toBeGreaterThan(50);     // marked: no longer red
    expect(plainYarn({ dark: true })).not.toEqual(plainYarn({ dark: false }));
  });
});
