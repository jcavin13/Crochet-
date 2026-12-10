// The concrete findings of the independent audit of the physics engine (docs/audit/2026-12-08-independent-audit.md,
// sections 1.1 Problems 1 and 3): each fix pinned by a test that fails without it, and the independent checks the
// audit asked for — finite-difference gradients of every energy term, and monotone tests (a round with twice its
// stitches never reads "blocks flat").
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { dcstep, Lbfgs, springEnergy, type SpringSet } from './lbfgs';
import { buildNetwork, MIN_REST, WALE, type Network } from './network';
import { referenceEmbedding, selectPins } from './embedding';
import { barEnergy, type BarPairs, barStrain, blockFlat, judgedCompression, NO_LAYOUT, chainBars, orderEnergy, orderTurnCap, ORDER_FADE, ringEnergy, roundStrains, type OrderPairs, type RingPairs } from './blockflat';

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

  it('orderEnergy is C¹ at its pivot: a top coming onto m fades the contact out (2026-12-10, issues P18)', () => {
    // p = q at the origin, b's top at (1, 0), a's top at distance ε from m in every direction: the old
    // form jumped there (θ flips by π) with a gradient growing as 1/ε
    const op: OrderPairs = { a: Int32Array.of(0), b: Int32Array.of(1), p: Int32Array.of(2), q: Int32Array.of(2), sigma: Float64Array.of(1), rho: Float64Array.of(1), k: Float64Array.of(1), thc: Float64Array.of(orderTurnCap(0.4)) };
    let gAll = 0, gTiny = 0;
    for (const eps of [1e-2, 1e-4, 1e-6, 1e-8]) {
      for (let j = 0; j <= 36; j++) {
        const phi = -Math.PI + (2 * Math.PI * j) / 36;
        const G = new Float64Array(9);
        const E = orderEnergy(op, Float64Array.of(eps * Math.cos(phi), eps * Math.sin(phi), 0, 1, 0, 0, 0, 0, 0), G, 1);
        expect(E).toBeLessThanOrEqual(0.5 * Math.PI ** 2 * 3 * (eps / ORDER_FADE) ** 2 + 1e-15);
        const g = Math.max(...Array.from(G, Math.abs));
        gAll = Math.max(gAll, g);
        if (eps === 1e-8) gTiny = Math.max(gTiny, g);
      }
    }
    expect(gAll).toBeLessThan(10);
    expect(gTiny).toBeLessThan(1e-5);
    // inside the fade the gradient matches finite differences too
    const r = rng(17);
    let tested = 0;
    for (let t = 0; t < 300; t++) {
      const X = Float64Array.from({ length: 12 }, () => 2 * r() - 1);
      const op2: OrderPairs = { ...op, p: Int32Array.of(2), q: Int32Array.of(3), thc: Float64Array.of(orderTurnCap(Math.PI * r())) };
      const mx = 0.5 * (X[6] + X[9]), my = 0.5 * (X[7] + X[10]);
      const ux = X[0] - mx, uy = X[1] - my, vx = X[3] - mx, vy = X[4] - my;
      const th = Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy);
      const nu = Math.hypot(ux, uy), nv = Math.hypot(vx, vy);
      if (Math.min(nu, nv) >= ORDER_FADE || Math.abs(nu - ORDER_FADE) < 0.02 || Math.abs(nv - ORDER_FADE) < 0.02) continue;
      if (Math.abs(th) < 0.05 || Math.abs(th - op2.thc[0]) < 0.05 || Math.PI - Math.abs(th) < 0.05) continue;
      expect(fdCheck((x, g) => orderEnergy(op2, x, g, 1), X)).toBeLessThan(1e-4);
      tested++;
    }
    expect(tested).toBeGreaterThan(20);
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

  it('barEnergy (bar contact) on random pairs: in contact (pressed) and apart (0)', () => {
    const r = rng(13);
    let pressed = 0, apart = 0;
    for (let t = 0; t < 100; t++) {
      const n = 5;
      const X = Float64Array.from({ length: 3 * n }, () => 2 * r() - 1);
      const bp: BarPairs = { a: Int32Array.of(0, 1, 3), b: Int32Array.of(1, 2, 4), need: Float64Array.of(0.5 + r(), 0.5 + r(), 0.5 + r()), k: Float64Array.of(0.5 + r(), 0.5 + r(), 0.5 + r()) };
      const E = (x: Float64Array, g: Float64Array) => barEnergy(bp, x, g);
      // away from the kink chord = need the energy is smooth
      const d = (i: number, j: number) => Math.hypot(X[3 * j] - X[3 * i], X[3 * j + 1] - X[3 * i + 1]);
      if ([0, 1, 2].some((k) => Math.abs(d(bp.a[k], bp.b[k]) - bp.need[k]) < 0.02)) continue;
      if (E(X, new Float64Array(3 * n)) > 0) pressed++; else apart++;
      expect(fdCheck(E, X)).toBeLessThan(1e-5);
    }
    expect(pressed).toBeGreaterThan(20);
    expect(apart).toBeGreaterThan(5);
    // one pair, need 1: apart → 0; at 0.6 → ½·k·0.4²
    const one: BarPairs = { a: Int32Array.of(0), b: Int32Array.of(1), need: Float64Array.of(1), k: Float64Array.of(2) };
    expect(barEnergy(one, Float64Array.of(0, 0, 0, 1.2, 0, 0), new Float64Array(6))).toBe(0);
    expect(barEnergy(one, Float64Array.of(0, 0, 0, 0.6, 0, 0), new Float64Array(6))).toBeCloseTo(0.5 * 2 * 0.16, 12);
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

  it('vintage-white-cosy-rosette-8 (+353 % nominal): its chain-separated rounds are measured, and the disagreement with the count rule is flagged', () => {
    const p = compilePattern(readFileSync(new URL('../../../../data/corpus/vintage-white-cosy-rosette-8.cro', import.meta.url).pathname, 'utf8')).pattern!;
    const net = buildNetwork(p, paramsFor(p), simConfig);
    const emb = referenceEmbedding(net);
    const inc = Uint8Array.from({ length: net.nParticles }, (_, q) => (Number.isNaN(emb.P[2 * q]) ? 0 : 1));
    const bars = chainBars(net, inc);
    const rs = roundStrains(net, emb.P, inc, 2, bars);
    // Rnd 2 and Rnd 3: no two counting stitches side by side, so no fabric course; their ch-1 bars are measured
    for (const r of [1, 2]) { expect(rs.get(r)!.course).toBeNull(); expect(rs.get(r)!.bars).not.toBeNull(); }
    const b = blockFlat(net);
    // (2026-12-09) This test pinned "not blocks flat" earlier in this batch, on a measure whose
    // single-chain spacer need was the bar's network rest length (inflated by layout) — a bug, fixed:
    // need = the stitches' widths, and bar contact sets a slack bar's chord. The sim now finds room for
    // its rounds in the plane; the count rule says Rnd 4 ruffles (+353 %; it classes Rnd 3 flat). The
    // piece stays visible as disputed.
    expect(b.verdict, b.message).toBe('blocks flat');
    expect(b.disagrees.some((d) => d.round === 3 && d.countClass === 'ruffle'), b.message).toBe(true);
    expect(b.message).toMatch(/Rnd 4 as \d+ % over flat \(ruffles\).*The two disagree/);
  }, 120_000);
  it('no disagreement flag where the sim and the count rule agree: a flat disc, a clearly ruffled disc', () => {
    const flat = block(SOLID3 + 'Rnd 4: *2 sc, 2 sc in next st* x6, join. (24)\nRnd 5: *3 sc, 2 sc in next st* x6, join. (30)\n');
    expect(flat.verdict, flat.message).toBe('blocks flat');
    expect(flat.disagrees, flat.message).toEqual([]);
    const ruffled = block(SOLID3 + 'Rnd 4: *3 sc in next st* x18, join. (54)\nRnd 5: *2 sc in next st* x54, join. (108)\n');
    expect(ruffled.verdict, ruffled.message).toBe('will not block flat');
    expect(ruffled.disagrees, ruffled.message).toEqual([]);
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

describe('audit 2 §6: the chain-bar measure', () => {
  // Rnd 2: sc, ch 3 — six bars of three chains; Rnd 3 (mixed): sc pairs and ch-2 bars
  const T = H + 'Rnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: *sc in next st, ch 3* x6, join. (6)\n';
  const setup = () => {
    const p = compilePattern(T).pattern!;
    const net = buildNetwork(p, paramsFor(p), simConfig);
    const emb = referenceEmbedding(net);
    const inc = Uint8Array.from({ length: net.nParticles }, (_, q) => (Number.isNaN(emb.P[2 * q]) ? 0 : 1));
    const bars = chainBars(net, inc);
    const bar = bars.get(1)![0];
    return { net, emb, inc, bars, bar };
  };
  const restOfLink = (net: Network, i: number) => { let L = Infinity; for (let q = 0; q < net.m; q++) if (net.I[q] === i && net.J[q] === i + 1) L = Math.min(L, net.L[q]); return L; };
  it('(a) a taut chain does not hide end stitches pushed onto each other', () => {
    const { net, emb, bar } = setup();
    expect(bar.b - bar.a - 1).toBe(3);
    const Y = Float64Array.from(emb.P);
    // the end stitches on one spot, the chain pulled out sideways into a taut V (every link past its rest)
    Y[2 * bar.b] = Y[2 * bar.a]; Y[2 * bar.b + 1] = Y[2 * bar.a + 1];
    const out = 2 * restOfLink(net, bar.a) * 1.1;
    for (let i = bar.a + 1; i < bar.b; i++) { const t = Math.min(i - bar.a, bar.b - i); Y[2 * i] = Y[2 * bar.a] + t * out; Y[2 * i + 1] = Y[2 * bar.a + 1]; }
    const r = barStrain(net, Y, bar.a, bar.b, bar.rest);
    expect(r.taut).toBe(true);
    expect(r.crowd).toBeLessThan(-0.9 * r.need);   // chord 0: fully crowded
  });
  it('(a) a taut chain pulled past its nominal length reports its stretch (judged: no; named: yes)', () => {
    const { net, emb, bar } = setup();
    const Y = Float64Array.from(emb.P);
    const dx = Y[2 * bar.b] - Y[2 * bar.a], dy = Y[2 * bar.b + 1] - Y[2 * bar.a + 1], d = Math.hypot(dx, dy);
    const f = (1.3 * bar.rest) / d;
    for (let i = bar.a + 1; i <= bar.b; i++) {
      // the bar laid straight, 30 % longer than its rest
      let along = 0; for (let k = bar.a; k < i; k++) along += restOfLink(net, k);
      Y[2 * i] = Y[2 * bar.a] + (dx / d) * along * 1.3; Y[2 * i + 1] = Y[2 * bar.a + 1] + (dy / d) * along * 1.3;
    }
    expect(f).toBeGreaterThan(0);
    const r = barStrain(net, Y, bar.a, bar.b, bar.rest);
    expect(r.taut).toBe(true);
    expect(r.stretch).toBeCloseTo(0.3, 6);
    expect(r.crowd).toBe(0);
  });
  it('(b) a bar the design draws as a loop (more chain than a half circle over its span) is marked, not read as a spacer', () => {
    const lace = compilePattern(H + LACE12).pattern!;
    const nl = buildNetwork(lace, paramsFor(lace), simConfig);
    const el = referenceEmbedding(nl);
    const il = Uint8Array.from({ length: nl.nParticles }, (_, q) => (Number.isNaN(el.P[2 * q]) ? 0 : 1));
    for (const [, bs] of chainBars(nl, il, el.P)) for (const br of bs) expect(br.loop).toBe(false);   // dc, ch 1: spacers
    const p = compilePattern(H + 'Rnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: *sc in next st, ch 12* x6, join. (6)\n').pattern!;
    const n2 = buildNetwork(p, paramsFor(p), simConfig);
    const e2 = referenceEmbedding(n2);
    const i2 = Uint8Array.from({ length: n2.nParticles }, (_, q) => (Number.isNaN(e2.P[2 * q]) ? 0 : 1));
    const bs = chainBars(n2, i2, e2.P).get(1)!;
    expect(bs.length).toBeGreaterThan(0);
    for (const br of bs) expect(br.loop).toBe(true);
    // its crowding is not counted: the round has nothing judged by its bars
    expect(roundStrains(n2, e2.P, i2, 2, chainBars(n2, i2, e2.P)).get(1)!.bars).toBeNull();
  });
  it('(b) a round of doubled chain loops is named "not judged: loop length", never a silent 0 %', () => {
    const b = block('Rnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: *sc in next st, ch 12* x6, join. (6)\n');
    expect(b.notJudged.some((x) => x.round === 1 && x.why === 'loop length'), b.message).toBe(true);
    expect(b.verdict).toBe('not judged');   // its only other round is worked into a ring
    expect(b.message).toMatch(/Rnd 2 \(chain loops longer than a half circle/);
  }, 120_000);
  it('(c) a round with both fabric course and chain bars is judged by the two together, length-weighted', () => {
    expect(judgedCompression({ course: 0.01, bars: -0.3, whole: -0.1 })).toBe(-0.1);   // both: the whole course
    expect(judgedCompression({ course: 0.01, bars: -0.3 })).toBe(-0.3);                // no whole given: the more compressed
    expect(judgedCompression({ course: -0.2, bars: -0.05 })).toBe(-0.2);
    expect(judgedCompression({ course: null, bars: -0.1 })).toBe(-0.1);
    expect(judgedCompression({ course: 0.02, bars: null })).toBe(0.02);
    expect(judgedCompression({ course: -0.4, bars: -0.1 }, true)).toBe(-0.1);   // a loop round: its bars only
    // a round of sc pairs and ch-2 bars, its bars squeezed: the round reads compressed
    const p = compilePattern(H + 'Rnd 1: mr, 8 sc in ring, join. (8)\nRnd 2: *sc in next 2 sts, ch 2, sk next st, sc in next st* x2, join. (6)\n').pattern!;
    const net = buildNetwork(p, paramsFor(p), simConfig);
    const emb = referenceEmbedding(net);
    const inc = Uint8Array.from({ length: net.nParticles }, (_, q) => (Number.isNaN(emb.P[2 * q]) ? 0 : 1));
    const bars = chainBars(net, inc);
    const Y = Float64Array.from(emb.P);
    for (const br of bars.get(1) ?? []) { for (let i = br.a + 1; i <= br.b; i++) { Y[2 * i] = Y[2 * br.a]; Y[2 * i + 1] = Y[2 * br.a + 1]; } }
    const v = roundStrains(net, Y, inc, 2, bars).get(1)!;
    expect(v.bars).not.toBeNull();
    expect(v.course).not.toBeNull();
    expect(v.whole).not.toBeNull();
    expect(judgedCompression(v)).toBe(v.whole);
    // a length-weighted mean of the two: never above the course (the crushed bars pull the round down),
    // never below the bars (one short bar does not outweigh the fabric around it)
    expect(v.bars!).toBeLessThan(-0.5);
    expect(v.whole!).toBeLessThan(v.course! - 0.05);
    expect(v.whole!).toBeGreaterThan(v.bars!);
  });
  it('(d) "stays too full even when pinned out N %" counts N from the natural size', () => {
    // compression_tol 0: no size takes the last bit of fullness out, so no s* and the message is the "stays too full" one
    const cfg = { ...simConfig, blocking: { ...simConfig.blocking, compression_tol: 0 } } as typeof simConfig;
    const p = compilePattern(H + CASES[0][2]).pattern!;
    const b = blockFlat(buildNetwork(p, paramsFor(p), simConfig), { config: cfg });
    expect(b.s).toBeNull();
    expect(b.natural).not.toBe(1);
    expect(b.message).toContain(`pinned out ${Math.round((b.shownS / b.natural - 1) * 100)} % beyond its natural size`);
  }, 300_000);
});

describe('audit 2 §6: N22 side-by-side fans look for neighbours in their own round only', () => {
  // Rnd 3 ends on a fan; Rnd 4's fans have a chain between them (not side by side). Before the fix the
  // first fan of Rnd 4 found Rnd 3's last fan behind the join and was packed as if side by side, so
  // the sc of Rnd 5 standing on it got other wale rest lengths than those on the five fans like it
  it('six alike fans of Rnd 4 (nine dc on a ch-2 loop, packed): the stitches of Rnd 5 on each stand alike', () => {
    const T = H + 'Rnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: *sc in next st, ch 3* x6, join. (6)\n' +
      'Rnd 3: ch 2 (loop), 5 dc in next ch-3 sp, *ch 2, 5 dc in next ch-3 sp* x5, join. (30)\n' +
      'Rnd 4: *9 dc in next ch-2 sp, ch 1* x6, join. (54)\nRnd 5: *sc in next 9 sts, sk next ch-1 sp* x6, join. (54)\n';
    const p = compilePattern(T).pattern!;
    expect(p).toBeTruthy();
    const net = buildNetwork(p, paramsFor(p), simConfig);
    const g = p.graph;
    const fanOf = (i: number) => { const sp = g.nodes[i].into.find((a) => 'space' in a); return sp && 'space' in sp ? sp.space : -1; };
    const byFan = new Map<number, number[]>();
    const r5 = g.rounds[4];
    for (let i = r5.first; i <= r5.last; i++) {
      if (g.nodes[i].type !== 'sc') continue;
      for (let q = 0; q < net.m; q++) {
        // a wale spring runs from the anchor (I) to the stitch (J)
        if (net.kind[q] !== WALE || net.J[q] !== i || net.I[q] >= net.nNodes || g.nodes[net.I[q]].round !== 3) continue;
        const f = fanOf(net.I[q]);
        if (!byFan.has(f)) byFan.set(f, []);
        byFan.get(f)!.push(net.L[q]);
      }
    }
    const fans = [...byFan.values()];
    expect(fans).toHaveLength(6);
    const mean = (x: number[]) => x.reduce((a, b) => a + b, 0) / x.length;
    for (const f of fans) expect(mean(f)).toBeCloseTo(mean(fans[2]), 6);
  });
});
