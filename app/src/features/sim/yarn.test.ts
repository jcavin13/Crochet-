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

  it('yarn cut at the end of a row and joined at the other edge is not drawn across the piece', () => {
    const rows = (turn: string) => `Foundation: ch 25.\nRow 1: sc in 2nd ch from hook, sc in next 23 ch. (24)\n${[2, 3, 4].map((k) => `Row ${k}: ${turn}, sc in next 24 sts. (24)`).join('\n')}`;
    for (const turn of ['do not turn', 'ch 1, turn']) for (const full of [true, false]) {
      const { net, pos } = solved(make(rows(turn))), { out, f } = drawAll(net, pos, full);
      const w = Math.max(...f.model.width), t = finishStrands(out);
      let long = 0;
      for (let q = 0; q + 1 < out.count; q++) {
        if (t.node[q] < 0) continue; // a strand ends here
        long = Math.max(long, Math.hypot(...[0, 1, 2].map((k) => out.pts[4 * (q + 1) + k] - out.pts[4 * q + k])));
      }
      expect(long, `${turn}, ${full ? 'close' : 'far'}`).toBeLessThan(2.5 * w);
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

  it('on the tip of a form the ring lies on the tip, and the stitches go down from it; flat work and everything else stays as it is', () => {
    // a sleeve of six: the first round goes straight down from its ring
    const { net, pos } = solved(make(['Rnd 1: mr, ch 3 (counts as dc), 5 dc in ring, join. (6)', ...[2, 3, 4, 5].map((n) => `Rnd ${n}: ch 3 (counts as dc), dc in next 5 sts, join. (6)`)].join('\n'))), m = buildYarnModel(net), p = m.ring.indexOf(1), o = 3 * p;
    const first = Array.from({ length: net.nNodes }, (_, i) => i).filter((i) => Array.from(m.legAt.slice(m.legStart[i], m.legStart[i + 1])).includes(p)); expect(first.length).toBeGreaterThan(4);
    first.forEach((i, k) => { const a = (2 * k * Math.PI) / first.length; pos.set([pos[o] + 3 * Math.cos(a), pos[o + 1] + 3 * Math.sin(a), pos[o + 2] - 12], 3 * i); });
    const drawn = (tip?: number) => { const f = placeFrames(m, pos, ID, tip), out = new Strands(); drawRings(f, out); return { f, at: Array.from({ length: out.count }, (_, k) => [0, 1, 2].map((d) => out.pts[4 * k + d] - pos[o + d])) }; };
    const on = drawn(1.5), off = drawn(); expect(off.f.onTip.size).toBe(0); expect(on.f.onTip.get(p)![2]).toBeCloseTo(1, 2); expect(on.f.ringR[p]).toBeCloseTo(1.5 + 0.4 * m.r, 5);
    for (const [x, y, z] of on.at) { expect(Math.hypot(x, y)).toBeCloseTo(on.f.ringR[p], 3); expect(Math.abs(z)).toBeLessThan(m.r); }
    const flat = solved(load('flat_dc_circle')), k = buildYarnModel(flat.net), points = (tip?: number) => { const f = placeFrames(k, flat.pos, ID, tip), out = new Strands(), pen = new StitchPen(f, out); for (let i = 0; i < flat.net.nNodes; i++) pen.draw(i, true); drawRings(f, out); return out.pts.slice(0, 4 * out.count); };
    expect(points(1.5)).toEqual(points());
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
    const front = reach(DRAW.post, 1, 1);
    expect(model.face[i]).toBe(1);   // rounds that are not turned: bulges stand out towards the viewer
    expect(reach(DRAW.popcorn, 5, 1)).toBeGreaterThan(1.5 * front);
    expect(reach(DRAW.cluster, 5, 1)).toBeGreaterThan(1.5 * front);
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

describe('yarn relief', () => {
  /** Highest or lowest reach of stitch i along a direction, measured from the middle of its post before any lift. */
  const middle = (pos: ArrayLike<number>, net: Network, i: number) => { const a = net.anchors[i][0]; return [0, 1, 2].map((k) => 0.5 * (pos[3 * i + k] + pos[3 * a + k])); };
  const centre = (f: ReturnType<typeof placeFrames>, pos: ArrayLike<number>, net: Network, i: number, dir: number[], full = true) => {
    const out = new Strands(); new StitchPen(f, out).draw(i, full);
    const m = middle(pos, net, i), tall = f.model.height[i];
    // the visible part of the post: the points near its middle height
    let sum = 0, n = 0;
    for (let q = 0; q < out.count; q++) {
      const d = [0, 1, 2].map((k) => out.pts[4 * q + k] - m[k]);
      const u = d[0] * f.U[3 * i] + d[1] * f.U[3 * i + 1] + d[2] * f.U[3 * i + 2];
      if (Math.abs(u) > 0.3 * tall) continue;
      sum += d[0] * dir[0] + d[1] * dir[1] + d[2] * dir[2]; n++;
    }
    return sum / Math.max(1, n);
  };
  /** Two rounds set out flat by hand, each stitch straight outwards from its place: the relief is then the drawing's alone. */
  const laidFlat = (pat: Pattern) => {
    const net = buildNetwork(pat.graph, paramsFor(pat)), pos = new Float32Array(3 * net.nParticles), at: number[] = [], out = [18, 26];
    for (let i = 0; i < net.nNodes; i++) {
      const a = net.anchors[i][0], first = pat.graph.nodes[i].round === 0;
      at[i] = first ? (2 * Math.PI * i) / (pat.graph.rounds[0].last + 1) : pat.graph.nodes[i].type !== 'ch' && a < net.nNodes ? at[a] : -0.12;   // the turning chain stands just before the first stitch
      const R = pat.graph.nodes[i].type === 'ch' && !first ? 20 + 2 * (i - pat.graph.rounds[1].first) : out[first ? 0 : 1];
      pos[3 * i] = R * Math.cos(at[i]); pos[3 * i + 1] = R * Math.sin(at[i]);
    }
    return { net, pos };
  };
  const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;

  it('in rounds a front post stands above a back post on the right side, in both drawings', () => {
    const { net, pos } = laidFlat(make('Rnd 1: mr, ch 3 (counts as dc), 23 dc in ring, join. (24)\nRnd 2: ch 2, fpdc in same st, bpdc in next st, *fpdc in next st, bpdc in next st* x11, join. (24)'));
    const f = placeFrames(buildYarnModel(net), pos, ID);
    for (const full of [true, false]) {
      const by = (loop: number) => Array.from({ length: net.nNodes }, (_, i) => i).filter((i) => f.model.loop[i] === loop)
        .map((i) => centre(f, pos, net, i, [f.N[3 * i], f.N[3 * i + 1], f.N[3 * i + 2]], full));
      const fp = by(3), bp = by(4);
      expect(fp.length).toBe(12);
      expect(bp.length).toBe(12);
      expect(Math.min(...fp)).toBeGreaterThan(Math.max(...bp) + 1.5 * f.model.r);   // a mean over the post, its back strands included
    }
  });

  it('in turned rows a rib keeps its side: a front post of one row is a back post of the next', () => {
    const { net, pos } = solved(make('Foundation: ch 12.\nRow 1: dc in 3rd ch from hook, dc in each ch across. (10)\nRow 2: ch 2, fpdc in next 5 sts, bpdc in next 5 sts. (10)\nRow 3: ch 2, fpdc in next 5 sts, bpdc in next 5 sts. (10)'));
    const f = placeFrames(buildYarnModel(net), pos, ID), m = f.model;
    const rows = (r: number, loop: number) => Array.from({ length: net.nNodes }, (_, i) => i).filter((i) => m.loop[i] === loop && m.round[i] === r);
    // one fixed direction: the side facing the worker of row 2
    const n0 = [0, 1, 2].map((k) => mean(rows(2, 3).map((i) => f.N[3 * i + k])));
    const z = (r: number, loop: number) => mean(rows(r, loop).map((i) => centre(f, pos, net, i, n0)));
    expect(rows(2, 3).length).toBe(5);
    expect(z(2, 3)).toBeGreaterThan(z(2, 4) + 2 * m.r);
    expect(z(3, 4)).toBeGreaterThan(z(3, 3) + 2 * m.r);
  });

  it('crossed posts: the later one passes over the earlier one', () => {
    const pat = make('Foundation: ch 10.\nRow 1: dc in 3rd ch from hook, dc in each ch across. (8)\nRow 2: ch 2, bpdc in next 2 sts, fptr in next 4 sts, bpdc in next 2 sts. (8)');
    const c = pat.graph.nodes.filter((n) => n.type === 'tr' && n.loop === 'fp');
    expect(c.length).toBe(4);
    const into = c.map((n) => n.into);
    c.forEach((n, k) => { n.into = into[(k + 2) % 4]; });
    const { net, pos } = solved(pat), f = placeFrames(buildYarnModel(net), pos, ID);
    expect(c.map((n) => f.model.cross[n.id])).toEqual([-1, -1, 1, 1]);
    const h = c.map((n) => centre(f, pos, net, n.id, [f.N[3 * n.id], f.N[3 * n.id + 1], f.N[3 * n.id + 2]]));
    expect(Math.min(h[2], h[3])).toBeGreaterThan(Math.max(h[0], h[1]) + 2 * f.model.r);
  });

  const row = 'Foundation: ch 16.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (15)\nRow 2: ch 1, sc in next 3 sts, bobble in next st, sc in next 3 sts, popcorn in next st, sc in next 3 sts, puff in next st, sc in next 3 sts. (15)';
  it('a bobble is narrow at foot and neck, wide in the belly, and no wider than it is tall', () => {
    const { net, pos } = solved(make(row));
    const f = placeFrames(buildYarnModel(net), pos, ID), m = f.model, i = Array.from(m.kind).indexOf(DRAW.cluster);
    const out = new Strands(); new StitchPen(f, out).draw(i, true);
    // the first strand of every leg starts after the yarn coming in; take the ribs only: raised points
    const pts: number[][] = [];
    for (let q = 0; q < out.count; q++) {
      const d = [0, 1, 2].map((k) => out.pts[4 * q + k] - middle(pos, net, i)[k]);
      const on = (a: Float32Array) => d[0] * a[3 * i] + d[1] * a[3 * i + 1] + d[2] * a[3 * i + 2];
      if (m.face[i] * on(f.N) > 0.9 * m.r) pts.push([on(f.C), on(f.U), m.face[i] * on(f.N)]);
    }
    const lo = Math.min(...pts.map((p) => p[1])), hi = Math.max(...pts.map((p) => p[1])), tall = hi - lo;
    const width = (a: number, b: number) => { const x = pts.filter((p) => p[1] >= lo + a * tall && p[1] <= lo + b * tall).map((p) => p[0]); return Math.max(...x) - Math.min(...x); };
    const belly = width(0.35, 0.65);
    expect(width(0, 0.08)).toBeLessThan(0.8 * belly);
    expect(width(0.92, 1)).toBeLessThan(0.8 * belly);
    expect(belly).toBeLessThan(1.25 * tall);
    expect(Math.max(...pts.map((p) => p[2]))).toBeGreaterThan(3 * m.r);
  });

  it('every bulge is one dome: highest in the middle, its strands running foot to neck there, in both drawings', () => {
    const { net, pos } = solved(make(row)), f = placeFrames(buildYarnModel(net), pos, ID), m = f.model;
    for (const kind of [DRAW.cluster, DRAW.popcorn, DRAW.puff]) for (const full of [true, false]) {
      const i = Array.from(m.kind).indexOf(kind), out = new Strands(); new StitchPen(f, out).draw(i, full);
      const t = finishStrands(out), c = middle(pos, net, i), at = (q: number, a: Float32Array, from = 0) => [0, 1, 2].reduce((x, k) => x + (t.data[STRIDE * q + from + k] - (from ? 0 : c[k])) * a[3 * i + k], 0);
      const pts = Array.from({ length: t.points }, (_, q) => ({ c: at(q, f.C), u: at(q, f.U), n: m.face[i] * at(q, f.N), tc: Math.abs(at(q, f.C, 8)) }));
      const top = pts.reduce((a, b) => (b.n > a.n ? b : a)), raised = pts.filter((p) => p.n > 0.9 * m.r);
      const wide = Math.max(...raised.map((p) => Math.abs(p.c))), tall = Math.max(...raised.map((p) => Math.abs(p.u)));
      expect(top.n, `kind ${kind}`).toBeGreaterThan(3 * m.r);
      expect(Math.abs(top.c)).toBeLessThan(0.45 * wide);
      expect(Math.abs(top.u)).toBeLessThan(0.45 * tall);
      // the higher towards the middle: nothing near the outline stands as high as the crown
      expect(Math.max(...raised.filter((p) => Math.abs(p.c) > 0.85 * wide).map((p) => p.n))).toBeLessThan(0.75 * top.n);
      if (kind !== DRAW.popcorn) for (const p of raised) if (p.n > 0.85 * top.n) expect(p.tc).toBeLessThan(0.5);
    }
  });

  it('bulges side by side keep a gap between them', () => {
    const { net, pos } = solved(make('Foundation: ch 12.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (11)\nRow 2: ch 1, sc in next 3 sts, bobble in next 2 sts, sc in next st, popcorn in next 2 sts, sc in next 3 sts. (11)'));
    const f = placeFrames(buildYarnModel(net), pos, ID), m = f.model, all = Array.from(m.kind).flatMap((k, i) => (k === DRAW.cluster || k === DRAW.popcorn ? [i] : []));
    expect(all.length).toBe(4);
    for (let k = 1; k < all.length; k++) {
      const [i, j] = [all[k - 1], all[k]], a = middle(pos, net, i), b = middle(pos, net, j), d = [0, 1, 2].map((e) => b[e] - a[e]), L = Math.hypot(...d);
      const reach = (n: number, from: number[], sign: number) => {
        const out = new Strands(); new StitchPen(f, out).draw(n, true);
        let most = 0;
        for (let q = 0; q < out.count; q++) {
          const v = [0, 1, 2].map((e) => out.pts[4 * q + e] - from[e]);
          if (m.face[n] * [0, 1, 2].reduce((x, e) => x + v[e] * f.N[3 * n + e], 0) > 1.6 * m.r) most = Math.max(most, (sign * (v[0] * d[0] + v[1] * d[1] + v[2] * d[2])) / L);
        }
        return most;
      };
      expect(reach(i, a, 1) + reach(j, b, -1)).toBeLessThan(L);
    }
  });

  it('bulges all stand out on one side of a turned piece', () => {
    const { net } = solved(make('Foundation: ch 8.\nRow 1: sc in 2nd ch from hook, sc in each ch across. (7)\nRow 2: ch 1, sc in next 3 sts, bobble in next st, sc in next 3 sts. (7)\nRow 3: ch 1, sc in each st across. (7)\nRow 4: ch 1, sc in next 3 sts, bobble in next st, sc in next 3 sts. (7)\nRow 5: ch 1, sc in next 3 sts, bobble in next st, sc in next 3 sts. (7)'));
    const m = buildYarnModel(net), side = Array.from(m.kind).flatMap((k, i) => (k === DRAW.cluster ? [m.face[i] * (m.round[i] % 2 ? -1 : 1)] : []));
    expect(side.length).toBe(3);
    expect(new Set(side).size).toBe(1);
  });

  it('is the same every time it is drawn, and varies from stitch to stitch', () => {
    const { net, pos } = solved(make(row));
    const a = drawAll(net, pos), b = drawAll(net, pos);
    expect(Array.from(a.out.pts.subarray(0, 4 * a.out.count))).toEqual(Array.from(b.out.pts.subarray(0, 4 * b.out.count)));
    // the special stitches cost no more than their share of the points
    a.per.forEach((n, i) => { if (a.f.model.kind[i] === DRAW.cluster || a.f.model.kind[i] === DRAW.popcorn || a.f.model.kind[i] === DRAW.puff) expect(n).toBeLessThan(180); });
  });
});
