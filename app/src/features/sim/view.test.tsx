// Feature-level checks that run in node: the sim driver (the code inside the worker and the
// main-thread fallback), the render topology, and the 2D SVG fallback rendering.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { renderToStaticMarkup } from 'react-dom/server';
import type { Pattern } from '@/core/graph';
import { paramsFor, simConfig } from '@/core/params';
import { compilePattern } from '@/core/notation';
import { buildNetwork, ringsUnder, simulate } from '@/core/sim';
import { createDriver } from './driver';
import type { SimFrame } from './protocol';
import { SvgView } from './SvgView';
import { buildTopology, parseColor, PICOT_SEGS, picotLoops, rotationToY, tierOffset, type Palette } from './topology';

const fixtures = fileURLToPath(new URL('../../../../spec/fixtures/', import.meta.url));
const load = (n: string) => JSON.parse(readFileSync(fixtures + n + '.graph.json', 'utf8')) as Pattern;

const palette: Palette = {
  roundA: [0.6, 0.2, 0.1], roundB: [0.2, 0.3, 0.5], borderA: [0, 0.5, 0.3], borderB: [0, 0.3, 0.2], chain: [0.5, 0.5, 0.5], ink: [0.1, 0.1, 0.1], muted: [0.4, 0.4, 0.4],
  flat: [0, 0.5, 0.3], cup: [0, 0.4, 0.6], ruffle: [0.8, 0.3, 0], tension: [0.8, 0.3, 0], compression: [0, 0.4, 0.6],
  neutral: [0.6, 0.6, 0.6], highlight: [0.5, 0.3, 0], bg: [1, 1, 0.95], dark: false, join: [0.2, 0.2, 0.25],
};

describe('sim driver (worker body / main-thread fallback)', () => {
  it('grows, reports frames, then the solved metric; scrubbing back is answered from the snapshot', async () => {
    const pat = load('sc_cone');
    const frames: SimFrame[] = [];
    let resolve!: () => void;
    let wanted = 1;
    const doneP = () => new Promise<void>((r) => { resolve = r; });
    let p = doneP();
    const driver = createDriver({
      budget: 5,
      schedule: (fn) => setTimeout(fn, 0),
      emit: (f) => { frames.push(f); if (f.step.done && --wanted === 0) resolve(); },
      error: (_j, m) => { throw new Error(m); },
    });
    driver.handle({ type: 'init', job: 1, graph: pat.graph, params: paramsFor(pat), config: simConfig, uptoRound: 7, blocked: false });
    await p;
    const last = frames[frames.length - 1];
    expect(frames.length).toBeGreaterThan(1);               // intermediate growth frames were sent
    expect(last.metric?.class).toBe('cup');
    expect(last.accuracy).toBe('reference');
    expect(last.strain?.length).toBeGreaterThan(0);
    const ref = simulate(pat, paramsFor(pat));
    expect(Array.from(last.positions)).toEqual(Array.from(Float32Array.from(ref.positions)));
    // scrub to round 2: one frame, done immediately
    const before = frames.length;
    wanted = 1; p = doneP();
    driver.handle({ type: 'upto', job: 1, round: 2 });
    await p;
    expect(frames.length).toBe(before + 1);
    expect(Array.from(frames[frames.length - 1].positions)).toEqual(Array.from(Float32Array.from(ref.snapshots[2])));
    // blocked: verdict reported
    wanted = 1; p = doneP();
    driver.handle({ type: 'upto', job: 1, round: 7 });
    driver.handle({ type: 'blocked', job: 1, blocked: true });
    await p;
    await new Promise((r) => setTimeout(r, 50));
    const b = frames[frames.length - 1];
    expect(b.block?.verdict).toBeDefined();
    driver.handle({ type: 'dispose', job: 1 });
  });
});

describe('render topology and SVG fallback', () => {
  const pat = load('simple_doily');
  const res = simulate(pat, paramsFor(pat), { gtolRound: 1e-4, gtolFinal: 1e-5 });
  const topo = buildTopology(res.network);

  it('one post per (stitch, anchor), yarn through consecutive tops, slack loops marked light', () => {
    const legs = res.network.anchors.reduce((s, a) => s + a.length, 0);
    expect(topo.stitches.count).toBe(legs);
    // the yarn runs past picots (each picot is drawn as its own closed loop of chains instead)
    expect(topo.picots.count).toBeGreaterThan(0);
    expect(topo.yarn.count).toBe(res.network.nNodes - 1 - topo.picots.count);
    for (let k = 0; k < topo.picots.count; k++) expect(res.network.graph.nodes[topo.picots.base[k]].type).not.toBe('picot');
    expect(Array.from(topo.yarn.light).some((x) => x === 1)).toBe(true);
    expect(Array.from(topo.stitches.spring).every((s) => s >= 0)).toBe(true);
  });

  it('picots are closed loops standing off their base stitch, about their chains around', () => {
    const K = PICOT_SEGS + 1;
    const buf = picotLoops(topo, Float32Array.from(res.positions), rotationToY([0, 0, 1]), [0, 0, 0], new Float32Array(3 * K * topo.picots.count));
    for (let k = 0; k < topo.picots.count; k++) {
      const o = 3 * K * k;
      // closed: first point = last point = the base stitch
      expect(Math.hypot(buf[o] - buf[o + 3 * (K - 1)], buf[o + 1] - buf[o + 3 * (K - 1) + 1], buf[o + 2] - buf[o + 3 * (K - 1) + 2])).toBeLessThan(1e-6);
      let per = 0;
      for (let j = 0; j + 1 < K; j++) per += Math.hypot(buf[o + 3 * j + 3] - buf[o + 3 * j], buf[o + 3 * j + 4] - buf[o + 3 * j + 1], buf[o + 3 * j + 5] - buf[o + 3 * j + 2]);
      const C = topo.picots.chains[k] * topo.wch;
      expect(per / C).toBeGreaterThan(0.6);
      expect(per / C).toBeLessThan(1.4);
    }
  });

  it('rotationToY takes the axis to +Y', () => {
    for (const a of [[0, 0, 1], [1, 2, -3], [0, -1, 0], [0.3, 0.9, 0.1]] as [number, number, number][]) {
      const n = Math.hypot(...a);
      const R = rotationToY(a);
      const y = [R[0] * a[0] + R[1] * a[1] + R[2] * a[2], R[3] * a[0] + R[4] * a[1] + R[5] * a[2], R[6] * a[0] + R[7] * a[1] + R[8] * a[2]];
      expect(y[0] / n).toBeCloseTo(0, 9); expect(y[1] / n).toBeCloseTo(1, 9); expect(y[2] / n).toBeCloseTo(0, 9);
    }
  });

  it('SvgView draws every segment and top of the solved piece', () => {
    const html = renderToStaticMarkup(
      <SvgView topology={topo} positions={Float32Array.from(res.positions)} rotation={rotationToY([0, 0, 1])}
        colors={{ by: 'round', palette }} highlightNode={5} />,
    );
    expect((html.match(/<line /g) ?? []).length).toBe(topo.stitches.count + topo.yarn.count + topo.picots.count * PICOT_SEGS);
    expect((html.match(/<circle /g) ?? []).length).toBe(topo.nNodes + 1);
    expect(html).not.toMatch(/NaN/);
  });

  it('parses theme colours', () => {
    expect(parseColor('#a3412a')).toEqual([0xa3 / 255, 0x41 / 255, 0x2a / 255]);
    expect(parseColor(' rgb(10, 20, 30)')).toEqual([10 / 255, 20 / 255, 30 / 255]);
    expect(parseColor('nonsense', [1, 2, 3])).toEqual([1, 2, 3]);
  });
});

describe('3D page wording (review R1/R2/R24)', async () => {
  const { explainDisagreement, closedShapeNote, SENSITIVITY_NOTE } = await import('./explain');
  const classes = ['flat', 'cup', 'ruffle'] as const;
  it('never tells the user to trust one model over the other', () => {
    for (const s of classes) for (const a of [...classes, 'n/a' as const]) {
      const t = explainDisagreement(s, a) ?? '';
      expect(t).not.toMatch(/trust/i);
      if (s !== a && a !== 'n/a') expect(t).toContain(SENSITIVITY_NOTE);
    }
    expect(SENSITIVITY_NOTE).toMatch(/±10 %/);
    expect(SENSITIVITY_NOTE).toMatch(/tendency, not a verdict/);
    expect(SENSITIVITY_NOTE).toMatch(/no stuffing/);
  });
  it('the ruffle teaching case (sim says cup) explains the shape measure', () => {
    expect(explainDisagreement('cup', 'ruffle')).toMatch(/strongly ruffled piece/);
  });
  it('closed shapes get the empty-bag note', () => {
    expect(closedShapeNote([{ class: 'flat' }, { class: 'cup', closing: true }], 1)).toMatch(/empty bag/);
    expect(closedShapeNote([{ class: 'flat' }, { class: 'cup', closing: true }], 0)).toBeNull();
  });
});

describe('the blocked verdict says when its solve did not settle (2026-12-10)', async () => {
  const { BlockVerdict, UNSETTLED_NOTE } = await import('./BlockVerdict');
  const conv = (converged: boolean) => ({ converged, gradRel: converged ? 0.001 : 40, iters: 12, status: converged ? 'converged' as const : 'line search' as const, solves: 8, solvesConverged: converged ? 8 : 7 });
  it('a converged solve: the verdict alone', () => {
    const html = renderToStaticMarkup(<BlockVerdict flat={{ verdict: 'blocks flat', disagrees: [], convergence: conv(true) }} />);
    expect(html).toContain('data-verdict="blocks flat"');
    expect(html).not.toContain(UNSETTLED_NOTE);
  });
  it('an unconverged solve: the plain note beside the verdict', () => {
    const html = renderToStaticMarkup(<BlockVerdict flat={{ verdict: 'firm pinning', disagrees: [], convergence: conv(false) }} />);
    expect(html).toContain('data-testid="sim-block-unsettled"');
    expect(html).toContain('the solve did not settle; treat this verdict as uncertain');
  });
});

describe('convergence is reported (review R12)', () => {
  it('the incremental sim says whether the shown state settled', async () => {
    const { createSim } = await import('@/core/sim');
    const pat = load('sc_cone');
    const h = createSim(pat, paramsFor(pat), { uptoRound: 2 });
    expect(h.converged()).toBeUndefined();
    let st = h.step(50);
    while (!st.done) st = h.step(50);
    expect(h.converged()).toBe(true);
    // an iteration cap that cannot be met is reported per round
    const capped = simulate(pat, paramsFor(pat), { maxIter: 2, uptoRound: 3 });
    expect(capped.roundsConverged.length).toBe(4);
    expect(capped.roundsConverged.some((c) => !c)).toBe(true);
    h.dispose();
  }, 120_000);
});

describe('N52: rings under a row are drawn one layer behind it', () => {
  it('ring-band: those rings half a stitch back, everything else where it was', () => {
    const pat = compilePattern(readFileSync(new URL('../../../../data/presets/edging/ring-band.cro', import.meta.url), 'utf8')).pattern!;
    const net = buildNetwork(pat, paramsFor(pat)), t = buildTopology(net), down = new Set(ringsUnder(net).flatMap((r) => r.nodes));
    expect(down.size).toBeGreaterThan(0);
    expect([t.nLayers, t.ringLayer]).toEqual([2, true]);
    const X = tierOffset(new Float32Array(3 * net.nParticles), t, [1, 0, 0, 0, 0, 1, 0, -1, 0]);
    for (let i = 0; i < net.nNodes; i++) expect(X[3 * i + 2]).toBeCloseTo(down.has(i) ? -0.5 * t.wbar : 0, 5);
  });
});
