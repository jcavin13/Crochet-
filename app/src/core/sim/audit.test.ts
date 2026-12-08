// The concrete findings of the independent audit of the physics engine (docs/audit/2026-12-08-independent-audit.md,
// sections 1.1 Problems 1 and 3): each fix pinned by a test that fails without it, and the independent checks the
// audit asked for — finite-difference gradients of every energy term, and monotone tests (a round with twice its
// stitches never reads "blocks flat").
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { dcstep, Lbfgs, springEnergy, type SpringSet } from './lbfgs';
import { buildNetwork, MIN_REST, type Network } from './network';
import { referenceEmbedding, selectPins } from './embedding';
import { blockFlat, NO_LAYOUT, chainBars, orderEnergy, orderTurnCap, ringEnergy, roundStrains, type OrderPairs, type RingPairs } from './blockflat';

// a small deterministic generator (tests must not depend on Math.random)
function rng(seed: number) {
  let s = seed >>> 0;
  return () => { s = (Math.imul(s, 1664525) + 1013904223) >>> 0; return s / 4294967296; };
}

/** central-difference check of an energy's analytic gradient at X (stride 3), on every coordinate */
function fdCheck(E: (X: Float64Array, G: Float64Array) => number, X: Float64Array, h = 1e-6): number {
  const G = new Float64Array(X.length);
  E(X, G);
  const Gs = Float64Array.from(G);
  let worst = 0;
  const scale = Math.max(1e-8, ...Array.from(Gs, Math.abs));
  for (let i = 0; i < X.length; i++) {
    const x0 = X[i];
    X[i] = x0 + h; const ep = E(X, new Float64Array(X.length));
    X[i] = x0 - h; const em = E(X, new Float64Array(X.length));
    X[i] = x0;
    worst = Math.max(worst, Math.abs((ep - em) / (2 * h) - Gs[i]) / scale);
  }
  return worst;
}

const N8 = new URL('../../../../spec/fixtures/extra/n8/', import.meta.url).pathname;
const n8 = (f: string) => { const p = compilePattern(readFileSync(`${N8}${f}.cro`, 'utf8')).pattern!; return buildNetwork(p, paramsFor(p), simConfig); };
const springsOf = (net: Network): SpringSet => ({
  n: net.nParticles, m: net.m, I: net.I, J: net.J, L: net.L,
  kL: Float64Array.from(net.L, (L, q) => net.k[q] / L), slack: net.slack,
});

describe('audit 1.1 Problem 3: L-BFGS', () => {
  it('a line search that ends on a step of 0 is not convergence (strict)', () => {
    // MINPACK's line search can accept a step of 0 (its stpmin and rounding warnings, which L-BFGS-B
    // accepts): x does not move, f0 − f1 = 0 and the relative-decrease test reads it as converged. The
    // line search is replaced here by one that ends so, on f = ½|x|² far from its minimum.
    const fg = (x: Float64Array, g: Float64Array) => { g.set(x); return 0.5 * (x[0] ** 2 + x[1] ** 2); };
    const status = (strict: boolean) => {
      const opt = new Lbfgs(fg, Float64Array.of(3, 4), { gtol: 1e-8, strict });
      const o = opt as unknown as { lineSearch: (f: number, g: number, s: number) => number | null; phi: (a: number) => number; f: number };
      o.lineSearch = () => { o.f = o.phi(0); return 0; };
      opt.iterate();
      return [opt.status, opt.gnorm] as const;
    };
    // the default (scipy-compatible: kept for the grower's lab parity and the snowflake generator's text)
    expect(status(false)).toEqual(['converged', 4]);
    // strict: no memory to refresh, so the solve has stalled — it is not reported converged
    expect(status(true)).toEqual(['stalled', 4]);
  });

  it('the first step after a memory refresh is scaled as the first one (strict)', () => {
    const fg = (x: Float64Array, g: Float64Array) => { let f = 0; for (let i = 0; i < x.length; i++) { const a = 10 ** i; f += 0.5 * a * x[i] ** 2; g[i] = a * x[i]; } return f; };
    for (const strict of [false, true]) {
      const opt = new Lbfgs(fg, Float64Array.of(1, 1, 1, 1), { gtol: 1e-12, strict });
      const seen: [number, number][] = [];
      const o = opt as unknown as { lineSearch: (f: number, g: number, s: number) => number | null; resetMemory: () => void; d: Float64Array };
      const ls = o.lineSearch.bind(opt);
      o.lineSearch = (f, g, s) => { seen.push([s, Math.min(1 / Math.hypot(...o.d), 1e10)]); return ls(f, g, s); };
      opt.iterate(); opt.iterate();
      o.resetMemory();
      opt.iterate();
      expect(seen.length).toBe(3);
      // the very first step is scaled in both
      expect(seen[0][0] / seen[0][1]).toBeCloseTo(1, 12);
      // after the refresh: scaled (strict), 1 (scipy)
      if (strict) expect(seen[2][0] / seen[2][1]).toBeCloseTo(1, 12); else expect(seen[2][0]).toBe(1);
      expect(seen[2][1]).toBeLessThan(1);
    }
  });

  it('dcstep never returns NaN (strict): a negative radicand in the bracketed cubic', () => {
    // case 4 (bracketed, |dp| >= |dx|), θ = 0 while dy·dp > 0: sqrt of a negative
    const S = () => ({ stx: 0, fx: 0, gx: -1, sty: 2, fy: -100, gy: -295, brackt: true });
    expect(Number.isNaN(dcstep(S(), 1, -1, -2, 0, 10))).toBe(true);
    const st = dcstep(S(), 1, -1, -2, 0, 10, true);
    expect(Number.isFinite(st)).toBe(true);
  });

  it('a step outside the domain (non-finite energy) caps later steps (strict) and the solve converges', () => {
    // f = −log(1 − x) + x²: finite for x < 1 only; the first step overshoots
    const fg = (x: Float64Array, g: Float64Array) => {
      if (!(x[0] < 1)) { g[0] = NaN; return Infinity; }
      g[0] = 1 / (1 - x[0]) + 2 * x[0];
      return -Math.log(1 - x[0]) + x[0] * x[0];
    };
    const opt = new Lbfgs(fg, Float64Array.of(-3), { gtol: 1e-9, strict: true });
    opt.run();
    expect(opt.status).toBe('converged');
    // minimum: 1/(1 − x) + 2x = 0 → x = (1 − √3)/2
    expect(opt.x[0]).toBeCloseTo((1 - Math.sqrt(3)) / 2, 6);
  });
});

describe('audit 1.1 Problem 3: no spring of zero rest length (drop-loop joins)', () => {
  it('every rest length > 0 and every stiffness k/L finite; the spring energy is finite', () => {
    const net = n8('drop_petals');
    const drops = net.graph.nodes.filter((x) => x.tag === 'drop').map((x) => x.id);
    expect(drops.length).toBe(6);
    let floored = 0;
    for (let q = 0; q < net.m; q++) {
      expect(net.L[q]).toBeGreaterThan(0);
      expect(Number.isFinite(net.k[q] / net.L[q])).toBe(true);
      if (net.L[q] === MIN_REST * net.params.stitches.ch.width) floored++;
    }
    // the six wale springs of the drop joins (L = 0 before the fix)
    expect(floored).toBe(6);
    const emb = referenceEmbedding(net);
    const X = new Float64Array(3 * net.nParticles);
    for (let p = 0; p < net.nParticles; p++) { X[3 * p] = emb.P[2 * p] || 0; X[3 * p + 1] = emb.P[2 * p + 1] || 0; }
    const E = springEnergy(springsOf(net), X, new Float64Array(X.length));
    expect(Number.isFinite(E)).toBe(true);
  });
});

describe('audit: finite-difference gradients of every energy term', () => {
  it('springEnergy on random small graphs (slack and bilateral springs)', () => {
    const r = rng(7);
    for (let t = 0; t < 20; t++) {
      const n = 6 + Math.floor(r() * 5), m = 10 + Math.floor(r() * 10);
      const I = new Int32Array(m), J = new Int32Array(m), L = new Float64Array(m), kL = new Float64Array(m), slack = new Uint8Array(m);
      for (let q = 0; q < m; q++) {
        I[q] = Math.floor(r() * n); J[q] = (I[q] + 1 + Math.floor(r() * (n - 1))) % n;
        L[q] = 0.5 + 2 * r(); kL[q] = 0.1 + 5 * r(); slack[q] = r() < 0.4 ? 1 : 0;
      }
      const X = Float64Array.from({ length: 3 * n }, () => 4 * r() - 2);
      const sp: SpringSet = { n, m, I, J, L, kL, slack };
      expect(fdCheck((x, g) => springEnergy(sp, x, g), X)).toBeLessThan(1e-5);
    }
  });

  it('springEnergy on the drop-loop and knot networks (notation 3.15), near their reference layouts', () => {
    const r = rng(11);
    for (const f of ['drop_petals', 'knot_lattice']) {
      const net = n8(f);
      const emb = referenceEmbedding(net);
      const X = new Float64Array(3 * net.nParticles);
      for (let p = 0; p < net.nParticles; p++) {
        X[3 * p] = (emb.P[2 * p] || 0) + 0.3 * (r() - 0.5); X[3 * p + 1] = (emb.P[2 * p + 1] || 0) + 0.3 * (r() - 0.5); X[3 * p + 2] = 0.3 * (r() - 0.5);
      }
      expect(fdCheck((x, g) => springEnergy(springsOf(net), x, g), X), f).toBeLessThan(1e-5);
    }
  });

  it('orderEnergy (fan contact) on random pairs, turned back, in order and past the forward cap', () => {
    const r = rng(3);
    let tested = 0;
    for (let t = 0; t < 200; t++) {
      const n = 4;
      const X = Float64Array.from({ length: 3 * n }, () => 4 * r() - 2);
      const op: OrderPairs = {
        a: Int32Array.of(0), b: Int32Array.of(1), p: Int32Array.of(2), q: Int32Array.of(3),
        sigma: Float64Array.of(r() < 0.5 ? -1 : 1), rho: Float64Array.of(0.5 + r()), k: Float64Array.of(0.5 + r()),
        thc: Float64Array.of(orderTurnCap(Math.PI * r())),
      };
      const E = (x: Float64Array, g: Float64Array) => orderEnergy(op, x, g, 0.9);
      // away from the kinks (θ = 0, θc, ±π) the energy is smooth
      const mx = 0.5 * (X[6] + X[9]), my = 0.5 * (X[7] + X[10]);
      const ux = X[0] - mx, uy = X[1] - my, vx = X[3] - mx, vy = X[4] - my;
      const th = Math.atan2(op.sigma[0] * (ux * vy - uy * vx), ux * vx + uy * vy);
      if (Math.abs(th) < 0.05 || Math.abs(th - op.thc[0]) < 0.05 || Math.PI - Math.abs(th) < 0.05) continue;
      expect(fdCheck(E, X)).toBeLessThan(1e-4);
      tested++;
    }
    expect(tested).toBeGreaterThan(100);
  });

  it('orderEnergy is continuous across atan2\'s branch cut (θ = ±π)', () => {
    // bases at the origin (p = q), a's top on +x, b's top at angle θ: E just short of +π equals E just past −π
    const op: OrderPairs = { a: Int32Array.of(0), b: Int32Array.of(1), p: Int32Array.of(2), q: Int32Array.of(2), sigma: Float64Array.of(1), rho: Float64Array.of(1), k: Float64Array.of(1), thc: Float64Array.of(orderTurnCap(0.4)) };
    const at = (th: number) => orderEnergy(op, Float64Array.of(1, 0, 0, Math.cos(th), Math.sin(th), 0, 0, 0, 0), new Float64Array(9), 1);
    const e = 1e-7;
    expect(at(Math.PI - e)).toBeCloseTo(at(-Math.PI + e), 5);
    expect(at(-Math.PI + e)).toBeCloseTo(0.5 * Math.PI ** 2, 5);
    // in order (between 0 and θc): no contact
    expect(at(0.4)).toBe(0);
  });

  it('ringEnergy (ring contact) on random ring pairs', () => {
    const r = rng(5);
    let tested = 0;
    for (let t = 0; t < 50; t++) {
      const n = 10;
      const X = Float64Array.from({ length: 3 * n }, () => 2 * r() - 1);
      const rp: RingPairs = {
        members: Int32Array.of(0, 1, 2, 3, 4, 5, 6, 7, 8, 9), start: Int32Array.of(0, 4, 7, 10),
        round: Int32Array.of(0, 0, 0), D: Float64Array.of(1 + r(), 1 + r(), 1 + r()),
        a: Int32Array.of(0, 1), b: Int32Array.of(1, 2), k: Float64Array.of(0.5 + r(), 0.5 + r()),
      };
      const E = (x: Float64Array, g: Float64Array) => ringEnergy(rp, x, g);
      if (!(E(X, new Float64Array(3 * n)) > 0)) continue;
      expect(fdCheck(E, X)).toBeLessThan(1e-5);
      tested++;
    }
    expect(tested).toBeGreaterThan(20);
  });
});

// monotone tests: a round worked with twice the stitches it needs (+100 %) never reads "blocks flat"
const H = 'params: worsted-4_5.0mm\n\n';
const LACE12 = 'Rnd 1: mr, ch 4 (counts as dc and ch 1), *dc in ring, ch 1* x11, join. (12)\nRnd 2: sl st in next ch-1 sp, ch 4 (counts as dc and ch 1), dc in same sp, ch 1, *(dc, ch 1, dc, ch 1) in next ch-1 sp* x11, join. (24)\n';
const OVAL = readFileSync(new URL('../../../../spec/fixtures/extra/blocking/oval_mat.cro', import.meta.url).pathname, 'utf8')
  .split('\n').filter((l) => /^(Foundation|Rnd [123]:)/.test(l)).join('\n') + '\n';
const SOLID3 = 'Rnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: 2 sc in each st around, join. (12)\nRnd 3: *sc, 2 sc in next st* x6, join. (18)\n';
const CASES: [string, string, string][] = [
  ['a solid round', SOLID3 + 'Rnd 4: *2 sc, 2 sc in next st* x6, join. (24)\n', SOLID3 + 'Rnd 4: *3 sc in next st, 2 sc in next st, 3 sc in next st* x6, join. (48)\n'],
  ['an open lace round', LACE12 + 'Rnd 3: sl st in next ch-1 sp, ch 4 (counts as dc and ch 1), *(dc, ch 1, dc, ch 1) in next ch-1 sp, (dc, ch 1) in next ch-1 sp* x11, (dc, ch 1, dc, ch 1) in next ch-1 sp, join. (36)\n',
    LACE12 + 'Rnd 3: sl st in next ch-1 sp, ch 4 (counts as dc and ch 1), (dc, ch 1, dc, ch 1) in same sp, *(dc, ch 1, dc, ch 1, dc, ch 1) in next ch-1 sp* x23, join. (72)\n'],
  ['a ring round', 'Rnd 1: ch 6, join to form ring, 12 sc in ring, join. (12)\nRnd 2: 2 sc in each st around, join. (24)\n',
    'Rnd 1: ch 6, join to form ring, 24 sc in ring, join. (24)\nRnd 2: *sc, 2 sc in next st* x12, join. (36)\n'],
  ['an oval round', OVAL + 'Rnd 4: ch 1, sc in same st, 2 sc in next st, sc in next 18 sts, 2 sc in next st, sc in next 2 sts, 2 sc in next st, sc in next 2 sts, 2 sc in next st, sc in next 18 sts, 2 sc in next st, sc in next 2 sts, 2 sc in next st, sc in next st, join. (56)\n',
    OVAL + 'Rnd 4: ch 1, 2 sc in same st, 2 sc in each of next 37 sts, 3 sc in each of next 12 sts, join. (112)\n'],
];
const block = (text: string) => { const p = compilePattern(H + text).pattern!; return blockFlat(buildNetwork(p, paramsFor(p), simConfig)); };

describe('audit: monotone — +100 % stitches never read "blocks flat"', () => {
  for (const [what, , doubled] of CASES) {
    it(what, () => {
      const b = block(doubled);
      expect(b.verdict, b.message).not.toBe('blocks flat');
    }, 120_000);
  }
  it('a single round worked into a ring is not judged (never "blocks flat, 0 %")', () => {
    for (const n of [12, 24]) {
      const b = block(`Rnd 1: ch 6, join to form ring, ${n} sc in ring, join. (${n})\n`);
      expect(b.verdict).toBe('not judged');
      expect(b.message).toMatch(/Not judged: Rnd 1 \(worked into a ring/);
      expect(b.notJudged).toEqual([{ round: 0, why: 'ring' }]);
    }
  });
});

describe('audit 1.1 Problem 1: rounds of stitches separated by chains are judged (chain bars)', () => {
  it('a (dc, ch 1) round has no fabric course but has chain bars, and its strain is judged', () => {
    const b = block(LACE12 + 'Rnd 3: sl st in next ch-1 sp, ch 4 (counts as dc and ch 1), (dc, ch 1, dc, ch 1) in same sp, *(dc, ch 1, dc, ch 1, dc, ch 1) in next ch-1 sp* x23, join. (72)\n');
    const r3 = b.rounds.find((r) => r.round === 2)!;
    expect(r3.course).toBeNull();
    expect(r3.bars).not.toBeNull();
    expect(r3.judged).toBe(true);
  });

  it('vintage-white-cosy-rosette-8 (+353 % nominal): its chain-separated rounds are measured, it no longer reads "blocks flat, 0 %"', () => {
    const p = compilePattern(readFileSync(new URL('../../../../data/corpus/vintage-white-cosy-rosette-8.cro', import.meta.url).pathname, 'utf8')).pattern!;
    const net = buildNetwork(p, paramsFor(p), simConfig);
    const emb = referenceEmbedding(net);
    const inc = Uint8Array.from({ length: net.nParticles }, (_, q) => (Number.isNaN(emb.P[2 * q]) ? 0 : 1));
    const bars = chainBars(net, inc);
    const rs = roundStrains(net, emb.P, inc, 2, bars);
    // Rnd 2 and Rnd 3: no two counting stitches side by side, so no fabric course; their ch-1 bars are measured
    for (const r of [1, 2]) { expect(rs.get(r)!.course).toBeNull(); expect(rs.get(r)!.bars).not.toBeNull(); }
    const b = blockFlat(net);
    expect(b.verdict, b.message).not.toBe('blocks flat');
  }, 120_000);
});

describe('audit 1.1 Problems 1 and 3: verdict bookkeeping', () => {
  it('the edge stretch is measured from the natural size; the shown state of a piece no size works for is s_max', () => {
    for (const [, base, doubled] of CASES) {
      for (const text of [base, doubled]) {
        const b = block(text);
        if (b.verdict === 'not judged') continue;
        if (b.s !== null) {
          const edge = b.s / b.natural - 1;
          expect(b.needed).toBeGreaterThanOrEqual(Math.max(0, edge) - 1e-12);
          if (/pinned out \d+ % beyond its natural size|pin the edge out/.test(b.message)) expect(b.needed).toBeCloseTo(edge, 9);
          expect(b.shownS).toBe(b.s);
        } else expect(b.shownS).toBe(simConfig.blocking.s_max);
        // a solve counted converged within 10 × gtol says so
        for (const sv of b.solves) if (sv.loose) { expect(sv.converged).toBe(true); expect(sv.gnorm).toBeLessThanOrEqual(10 * simConfig.blocking.gtol); }
      }
    }
  }, 300_000);
});

describe('audit 1.1 Problem 1: a project with fewer than two pins has no verdict', () => {
  // a project of two small rectangles; boundary_bins 1–2 leave its outline fewer than 3 nodes, so no
  // pins (selectPins); with 3 bins it has 3 pins and is judged
  const P = 'title: t\nterms: US\nyarn: worsted-4\nhook: 5.0mm\nparams: worsted-4_5.0mm\nnotation: 2\n\npiece P:\nshape: rectangle\n' +
    'Row 1: ch 4, sc in 2nd ch from hook, sc in next ch. (2)\n\nmake P 1: P.\nmake P 2: P.\n';
  const cfg = (bins: number) => ({ ...simConfig, blocking: { ...simConfig.blocking, boundary_bins: bins } }) as typeof simConfig;
  it('0 pins: NO_LAYOUT, never a verdict; 3 pins: a verdict', () => {
    const p = compilePattern(P).pattern!;
    const net = buildNetwork(p, paramsFor(p), simConfig);
    expect(net.project).toBeTruthy();
    for (const bins of [1, 2]) {
      expect(selectPins(net, referenceEmbedding(net, undefined, cfg(bins)), 'auto', cfg(bins)).nodes.length).toBeLessThan(2);
      expect(() => blockFlat(net, { config: cfg(bins) })).toThrow(NO_LAYOUT);
    }
    expect(selectPins(net, referenceEmbedding(net, undefined, cfg(3)), 'auto', cfg(3)).nodes.length).toBeGreaterThanOrEqual(2);
    expect(blockFlat(net, { config: cfg(3) }).verdict).not.toBe('not judged');
  }, 120_000);
});
