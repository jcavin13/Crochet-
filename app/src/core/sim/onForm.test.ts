// Lace on a form (onForm.ts; physics.md §7.8).
import { describe, expect, it } from 'vitest';
import { outline, parseForms, Profile, scaled, type FormSpec } from '../form/shape';
import { recorded } from '../form/recorded';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { buildNetwork, countsAsStitch, roundNodeIds, type Network } from './network';
import { formParts, FormSettle, placing, setupForm } from './onForm';
import { createSim } from './sim';

const HEAD = 'yarn: thread-10\nhook: 1.5mm\nparams: thread-10_1.5mm\nnotation: 2\n\n';
/** a net on a cone: 12 dc, then a dc over every dc, loops of so many chains between them; `hem` close stitches in every loop, and so many wide loops for an edge */
const net12 = (loops: number[], hem = 3, edge = '') => {
  const out = ['Rnd 1: mr, ch 3 (counts as dc), 11 dc in ring, join. (12)', `Rnd 2: ch 3 (counts as dc), ch ${loops[0]}, *dc in next st, ch ${loops[0]}* x11, join.`];
  loops.slice(1).forEach((k, i) => out.push(`Rnd ${i + 3}: ch 3 (counts as dc), ch ${k}, sk next ch-${loops[i]} sp, *dc in next st, ch ${k}, sk next ch-${loops[i]} sp* x11, join.`));
  const r = loops.length + 2, l = loops[loops.length - 1]; if (hem) out.push(`Rnd ${r}: ch 1, sc in same st, ${hem} sc in next ch-${l} sp, ch 1, *sc in next st, ${hem} sc in next ch-${l} sp, ch 1* x11, join.`);
  return `${HEAD}${out.join('\n')}\n${edge}`;
};
const CONE = parseForms('cone, 42 mm wide, 42 mm high, 8 mm tip, to Rnd 11')![0], LOOPS = [1, 2, 3, 3, 4, 5, 5, 6, 7];
const netOf = (text: string): Network => { const c = compilePattern(text); if (!c.pattern || c.diagnostics.some((d) => d.severity === 'error')) throw new Error(c.diagnostics.map((d) => d.message).join('; ')); return buildNetwork(c.pattern.graph, paramsFor(c.pattern), simConfig); };
const settle = (text: string, forms: FormSpec[], thread = 0) => { const net = netOf(text), j = setupForm(net, simConfig, { forms, thread }); expect(j.run()).toBe('done'); return { net, j, X: j.positions(), r: j.report()! }; };
const stitches = (net: Network, r: number) => roundNodeIds(net.graph, r).filter((i) => countsAsStitch(net.graph.nodes[i])), avg = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
const sleeve = (n: number, rounds: number) => `${HEAD}Rnd 1: ch ${n}, join to form ring, ch 1, sc in each ch of ring, join. (${n})\n${Array.from({ length: rounds }, (_, k) => `Rnd ${k + 2}: ch 1, sc in each st around, join. (${n})`).join('\n')}\n`;

describe('which patterns can be shown on a form', () => {
  const why = (text: string, header?: string) => { const r = formParts(netOf(text), header ? parseForms(header) : undefined); return r.ok ? r.parts.length : r.reason; };
  it('those that name one, for every piece, in rounds from the end the form begins at; else the reason', () => {
    expect(why(net12(LOOPS), 'cone, 60 mm wide, 60 mm high, to Rnd 11')).toBe(1); expect(why(net12(LOOPS))).toBe('none');
    expect(why(net12(LOOPS), 'cone, 60 mm wide, 60 mm high, to Rnd 40')).toBe('round'); expect(why(net12(LOOPS), 'Skirt: cone, 60 mm wide, 60 mm high')).toBe('names');
    expect(why(net12(LOOPS), 'jar, 230 mm around, 85 mm high')).toBe('start'); expect(why(sleeve(96, 3), 'cone, 60 mm wide, 60 mm high')).toBe('start'); expect(why(sleeve(96, 3), 'jar, 230 mm around, 85 mm high')).toBe(1);
    expect(why(`${HEAD}Row 1: ch 11, sc in 2nd ch from hook, sc in next 9 chs, turn. (10)\nRow 2: ch 1, sc in each st across. (10)\n`, 'cone, 60 mm wide, 60 mm high')).toBe('rows');
  });
});

describe('lace on a cone', () => {
  const { net, X, r, j } = settle(net12(LOOPS), [CONE]), p = r.parts[0], fits = p.fits;
  it('lies on it: every stitch as far from the axis as the cone is there, the last round at its foot', () => {
    const { wide, high, tip } = fits as Required<FormSpec>;
    for (let i = 0; i < net.nNodes; i++) { const out = Math.hypot(X[3 * i], X[3 * i + 1]), down = high - X[3 * i + 2]; if (down > 3 && down < high - 1) expect(out, `stitch ${i}`).toBeCloseTo(tip / 2 + (down * (wide - tip)) / 2 / high, 1); }
    for (const i of stitches(net, 10)) expect(X[3 * i + 2]).toBeCloseTo(0, 1);
    expect(j.converged()).toBe(true); expect(p.named).toEqual(CONE); expect(fits.wide! / CONE.wide!).toBeCloseTo(p.size, 9);
  });
  it('is stretched by 2 % on average at the size that fits: looser on a smaller one, tighter on a larger', () => {
    expect(p.pull).toBeCloseTo(simConfig.blocking.taut_strain, 2); expect(p.from).toBeLessThan(p.size); expect(p.to!).toBeGreaterThan(p.size);
    // counted by hand: in a round of 12 dc and 12 loops the thread is as long as the stitches are wide, the chains as long as they are, 2 to 6 % more on the form
    const mid = 7, own = roundNodeIds(net.graph, mid).filter((i) => net.graph.nodes[i].type !== 'slst').length; expect(own).toBeGreaterThan(60);
    expect(p.rounds[mid].stretch).toBeGreaterThan(-0.01); expect(p.rounds[mid].stretch).toBeLessThan(0.06);
  });
  it('the slope the solver goes down is that of the stretch it adds up', () => {
    const on = [new Profile(scaled(CONE, 1), 200)], N = net.nParticles, which = new Int32Array(N), held = new Float64Array(N).fill(-1), y = new Float64Array(2 * N); held[5] = 20;
    for (let i = 0; i < N; i++) { const a = i * 2.39, s = 4 + ((i * 7.3) % 60); y[2 * i] = s * Math.cos(a); y[2 * i + 1] = s * Math.sin(a); }
    const s = new FormSettle(net, 1.1, on, which, held, y, 1e-6), f = (s.opt as unknown as { fg: (y: Float64Array, g: Float64Array) => number }).fg ?? null;
    if (!f) throw new Error('the solver keeps its function elsewhere now'); const g = new Float64Array(2 * N), g2 = new Float64Array(2 * N); f(y, g);
    for (const q of [0, 1, 10, 11, 101, 333, 2 * N - 3]) { const h = 1e-5, a = y.slice(), b = y.slice(); a[q] += h; b[q] -= h; const slope = (f(a, g2) - f(b, g2)) / (2 * h); expect(slope).toBeCloseTo(g[q], Math.abs(g[q]) > 100 ? 0 : 2); }
  });
  it('can be stopped at any moment and goes on to the same end', () => {
    const k = setupForm(net, simConfig, { forms: [CONE] }); let n = 0; while (k.run(performance.now() + 2) === 'running') { n++; expect(Number.isFinite(k.positions()[0])).toBe(true); } expect(n).toBeGreaterThan(3); expect(k.positions()).toEqual(X); expect(k.report()).toEqual(r);
  });
  it('a round made far too narrow, or far too full, is named, and no other', () => {
    // (loops of 6 chains made 2, or 14 dc more worked in between)
    const tight = settle(net12([1, 2, 3, 3, 4, 2, 5, 6, 7]), [CONE]).r.parts[0]; expect(tight.narrow).toEqual([6]); expect(tight.full).toEqual([]); expect(tight.rounds[6].stretch).toBeGreaterThan(0.06);
    const solid = settle(net12(LOOPS, 9), [CONE]).r.parts[0]; expect(solid.full).toEqual([10]); expect(p.narrow).toEqual([]); expect(p.full).toEqual([]);
  });
});

describe('other forms', () => {
  it('a sleeve of close sc: its jar is as wide as its stitches side by side, and 2 % or so more', () => {
    const { r, X, net } = settle(sleeve(96, 8), parseForms('jar, 230 mm around, 40 mm high')!), p = r.parts[0], by = p.fits.around! / (96 * 2.4); expect(by).toBeGreaterThan(1.005); expect(by).toBeLessThan(1.035);
    // nine rounds of 2.28 mm, a little lower for being pulled wide; standing at the foot of the jar
    expect(p.tall!).toBeGreaterThan(9 * 2.28 * 0.9); expect(p.tall!).toBeLessThan(9 * 2.28 * 1.01); expect(avg(stitches(net, 8).map((i) => X[3 * i + 2]))).toBeCloseTo(0, 6); expect(p.narrow).toEqual([]);
  });
  it('the thread lies on the form with its middle half a thread out: the form is that much smaller', () => {
    const a = settle(net12(LOOPS), [CONE]).r.parts[0], b = settle(net12(LOOPS), [CONE], 0.8).r.parts[0]; expect((a.size - b.size) * 42).toBeCloseTo(0.8, 6);
  });
  it('an edge stands out as far as its counts ask for: hardly where they do not grow, 50 degrees at most', () => {
    const edge = (n: number) => `Rnd 12: ch 1, sc in same st, ch ${n}, sk next 3 sts, sk next ch-1 sp, *sc in next st, ch ${n}, sk next 3 sts, sk next ch-1 sp* x11, join.\nRnd 13: ch 3 (counts as dc), ch ${n}, sk next ch-${n} sp, *dc in next st, ch ${n}, sk next ch-${n} sp* x11, join.\nRnd 14: ch 3 (counts as dc), ch ${n}, sk next ch-${n} sp, *dc in next st, ch ${n}, sk next ch-${n} sp* x11, join.\n`;
    const at = (n: number) => settle(net12(LOOPS, 3, edge(n)), [CONE]), some = at(5), wide = at(14); expect(some.r.parts[0].flare!).toBeLessThan(wide.r.parts[0].flare!); expect(wide.r.parts[0].flare!).toBeLessThanOrEqual(50); expect(wide.r.parts[0].flare!).toBeGreaterThan(40);
    const out = stitches(wide.net, 13).map((i) => Math.hypot(wide.X[3 * i], wide.X[3 * i + 1])); expect(avg(out)).toBeGreaterThan(wide.r.parts[0].fits.wide! / 2 + 4);
    // what fits is a matter of the rounds on the form alone
    expect(Math.abs(wide.r.parts[0].size - some.r.parts[0].size)).toBeLessThan(0.02);
  });
  it('a flounce worked into an early round stands out from there and does not pull the lace out of place', () => {
    const own = net12(LOOPS), fl = 'Rnd 12: *3 dc in flo of next st of Rnd 6, sk next ch-4 sp of Rnd 6* x12, join. (36)\nRnd 13: ch 3 (counts as dc), dc in same st, *2 dc in next st* x35, join. (72)\n';
    const text = own + fl; const c = compilePattern(text); expect(c.diagnostics.filter((d) => d.severity === 'error').map((d) => d.message)).toEqual([]);
    const { net, X, r } = settle(text, [CONE]), p = r.parts[0], f = p.flounces![0]; expect(f.round).toBe(5); expect(f.angle).toBeGreaterThan(20); expect(f.angle).toBeLessThanOrEqual(65);
    const height = (k: number) => avg(stitches(net, k).map((i) => X[3 * i + 2])), out = (k: number) => avg(stitches(net, k).map((i) => Math.hypot(X[3 * i], X[3 * i + 1]))); expect(height(12)).toBeLessThan(height(5)); expect(out(12)).toBeGreaterThan(out(6));
    expect(Math.hypot(avg(stitches(net, 5).map((i) => X[3 * i])), avg(stitches(net, 5).map((i) => X[3 * i + 1])))).toBeLessThan(0.6); expect(Math.abs(p.size - settle(own, [CONE]).r.parts[0].size)).toBeLessThan(0.04);
  });
});

describe('pieces beside each other', () => {
  it('the two ends of an egg meet at its middle, each with its beginning at its own end', () => {
    const [a, b] = parseForms('A: egg, 60 mm wide, 80 mm high, blunt end; B: egg, 60 mm wide, 80 mm high, pointed end')!, all = [{ spec: a, name: 'A' }, { spec: b, name: 'B' }], h = [a, b].map((f) => outline(f, 1)[1][1]);
    expect(placing(all, 0)(30, 0, h[0])[2]).toBeCloseTo(0, 6); expect(placing(all, 1)(30, 0, h[1])[2]).toBeCloseTo(0, 6); expect(placing(all, 0)(0, 0, 0)[2] * placing(all, 1)(0, 0, 0)[2]).toBeLessThan(0); expect(Math.abs(placing(all, 0)(0, 0, 0)[2] - placing(all, 1)(0, 0, 0)[2])).toBeCloseTo(80, 6);
    // turned over, not mirrored: the right side stays outside
    const det = (k: number) => { const o = placing(all, k)(0, 0, 0), [x, y, z] = [[1, 0, 0], [0, 1, 0], [0, 0, 1]].map((v) => placing(all, k)(v[0], v[1], v[2]).map((q, i) => q - o[i])); return x[0] * (y[1] * z[2] - y[2] * z[1]) - x[1] * (y[0] * z[2] - y[2] * z[0]) + x[2] * (y[0] * z[1] - y[1] * z[0]); }; expect(det(0)).toBeCloseTo(1, 9); expect(det(1)).toBeCloseTo(1, 9);
  });
  it('the halves of an egg are held by their loops: these reach the line round the middle, side by side and point to point; what they hang on stays clear of it', () => {
    for (const id of ['petal-egg', 'star-egg', 'basket-egg']) {
      const c = compilePattern(recorded(id)).pattern!, net = buildNetwork(c.graph, paramsFor(c), simConfig), g = c.graph, j = setupForm(net, simConfig, { forms: parseForms((c.meta.extra as Record<string, string>).form)!, thread: 0.5, quick: true }); j.run(); const X = j.positions();
      const [a, b] = g.pieces!.map((P) => {
        const up = P.name === 'Pointed half' ? 1 : -1, ids = stitches(net, P.lastRound), loops = g.spaces.filter((s) => s.kind === 'chsp' && s.round === P.lastRound).map((s) => s.chains[Math.floor((s.chains.length - 1) / 2)]);
        for (const i of ids) expect(up * X[3 * i + 2], `${id} ${P.name}: a stitch`).toBeGreaterThan(1.2); for (const i of loops) { expect(up * X[3 * i + 2], `${id} ${P.name}: a loop`).toBeGreaterThan(-0.1); expect(up * X[3 * i + 2]).toBeLessThan(1); }
        // nothing of one half lies over the other
        for (let i = g.rounds[P.firstRound].first; i <= g.rounds[P.lastRound].last; i++) expect(up * X[3 * i + 2]).toBeGreaterThan(-0.6);
        return loops.map((i) => Math.atan2(X[3 * i + 1], X[3 * i])).sort((x, y) => x - y);
      });
      expect(b.length, id).toBe(a.length); const off = a.map((x) => Math.min(...b.map((y) => Math.abs(Math.atan2(Math.sin(x - y), Math.cos(x - y)))))); /* (turned anyhow it would be a quarter of a loop, 1.57, on average; loops of two lengths do not all meet) */ expect(avg(off) * a.length, id).toBeLessThan(1.1);
    }
  });
  it('tip down: the beginning of the lace is lowest', () => { const f = parseForms('cone, 26 mm wide, 125 mm high, tip down')!; const put = placing([{ spec: f[0], name: '' }], 0); expect(put(0, 0, 0)[2]).toBeLessThan(put(0, 0, -100)[2]); });
  it('an angel: wings one on each side of the neck by their beginnings, reaching up and out; the halo over the head', () => {
    const forms = parseForms('Body: doll, 24 mm ball, 78 mm wide, 120 mm high; Left wing: flat; Right wing: flat; Halo: flat')!, all = forms.map((spec) => ({ spec, name: spec.piece! })), wing = [5, 5, 0, 15, 9, 0, 25, 1, 0, 25, 12, 0];
    const at = (k: number, i: number) => placing(all, k, wing)(wing[3 * i], wing[3 * i + 1], 0); for (const [k, side] of [[1, -1], [2, 1]]) { expect(at(k, 0)[0] * side).toBeCloseTo(1, 6); expect(at(k, 3)[0] * side).toBeGreaterThan(12); expect(at(k, 0)[2]).toBeGreaterThan(90); expect(at(k, 0)[2]).toBeLessThan(110); expect(at(k, 3)[1]).toBeGreaterThan(0); }
    expect(placing(all, 3)(8, 0, 0)[2]).toBeGreaterThan(120);
  });
});

describe('through createSim', () => {
  it('sends the report, shows earlier rounds as they lie on the form, and gives no verdict of another view', () => {
    const c = compilePattern(net12(LOOPS)).pattern!, sim = createSim(c.graph, paramsFor(c), { form: { forms: [CONE], thread: 0.8 } }); while (!sim.step(1000).done);
    expect(sim.form()!.parts[0].fits.wide).toBeGreaterThan(30); expect(sim.converged()).toBe(true); expect(sim.metric()).toBeUndefined(); expect(sim.ball()).toBeUndefined(); expect(sim.stuffed()).toBeUndefined(); expect(sim.block()).toBeUndefined();
    const full = sim.positions.slice(); sim.setUptoRound(3); while (!sim.step(1000).done); const part = sim.positions; for (const i of stitches(netOf(net12(LOOPS)), 3)) expect(part[3 * i]).toBe(full[3 * i]);
  });
  it('a pattern that names none is refused in words', () => { const c = compilePattern(net12(LOOPS)).pattern!, sim = createSim(c.graph, paramsFor(c), { form: { forms: [] } }); expect(() => { while (!sim.step(1000).done); }).toThrow(/names no form/); });
});
