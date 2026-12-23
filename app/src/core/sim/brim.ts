/**
 * The brim of a hat in the filled-out view (stuff.ts `brim`, physics.md §7.5). The filling ends at the band; the brim goes
 * on from there, away from round 1, under its own springs. The hat is settled first and held still.
 *
 * Every round of the brim is kept round: what is solved for is how wide and how high each one lies (and where its
 * joining stitches go). That is ASSUMED. Left free, the springs would rather lay the brim in waves: the filling has stretched the
 * band, the springs resist the fold at the front loops, and the counts go up in steps (six more, six more, none), each a small
 * fold too. But the gain is only what a stitch's weight does over half a millimetre, and neither weight nor stiffness is
 * measured, so the springs cannot say whether a brim waves (docs/audit/2026-12-23-hat-brims/). Its counts are within a tenth of an even
 * slope, which the flatness rule takes as even.
 */
import { npMean } from './detmath';
import type { Form } from './formStart';
import { Lbfgs, springEnergy, type SpringSet } from './lbfgs';
import { countsAsStitch, roundNodeIds, type Network } from './network';

const GTOL = 1e-5;

/** The brim that begins at round `from` (0-based), hung on the settled round before it; resumable. */
export class Brim {
  converged = true;
  iterations = 0;
  /** energy of the brim's springs */
  get energy(): number { return this.opt.f; }
  /** every particle of the brim */
  readonly ids: number[];
  private readonly opt: Lbfgs;
  private readonly lay: (v: ArrayLike<number>) => Float64Array;

  /**
   * X: positions of all particles, the hat's settled; the brim's are filled in. `band`: the stitches of the band in order;
   * `up`: across it, away from round 1. `form`: the piece by its counts (`formOf`): how wide each round starts, and
   * where round it each stitch stands. `v`: another start (radius and height of every round), for the audit.
   */
  constructor(net: Network, private readonly X: Float64Array, form: Form, from: number, band: number[], up: number[], v?: ArrayLike<number>) {
    const g = net.graph, F = form.X, rounds = g.rounds.slice(from).map((_, k) => roundNodeIds(g, from + k)), nr = rounds.length;
    const ids = this.ids = rounds.flat(), o = [0, 1, 2].map((d) => npMean(band.map((i) => X[3 * i + d])));
    // the band's own frame, turned so that the form's band lies on the settled one
    const u0 = Math.abs(up[0]) < 0.9 ? [1 - up[0] * up[0], -up[0] * up[1], -up[0] * up[2]] : [-up[0] * up[1], 1 - up[1] * up[1], -up[1] * up[2]];
    const l = Math.sqrt(u0[0] * u0[0] + u0[1] * u0[1] + u0[2] * u0[2]), u = u0.map((v) => v / l), w = [up[1] * u[2] - up[2] * u[1], up[2] * u[0] - up[0] * u[2], up[0] * u[1] - up[1] * u[0]];
    const flat = (i: number) => { const v = [0, 1, 2].map((d) => X[3 * i + d] - o[d]); return [v[0] * u[0] + v[1] * u[1] + v[2] * u[2], v[0] * w[0] + v[1] * w[1] + v[2] * w[2]]; };
    const unit = (x: number, y: number) => { const r = Math.sqrt(x * x + y * y) || 1; return [x / r, y / r, r]; };
    const turn = (flip: number) => {
      let c = 0, s = 0;
      for (const i of band) { const [a, b] = unit(F[3 * i], flip * F[3 * i + 1]), [p, q] = unit(flat(i)[0], flat(i)[1]); c += a * p + b * q; s += a * q - b * p; }
      const [cs, sn, size] = unit(c, s);
      return { flip, cs, sn, size };
    };
    const T = [turn(1), turn(-1)].reduce((a, b) => (b.size > a.size ? b : a));
    /** where round the axis a particle stands: a direction across the axis, and how far out in the form */
    const at = (i: number) => {
      const [a, b, r] = unit(F[3 * i], T.flip * F[3 * i + 1]), x = T.cs * a - T.sn * b, y = T.sn * a + T.cs * b;
      return { n: [0, 1, 2].map((d) => x * u[d] + y * w[d]), r };
    };
    const wide = npMean(band.map((i) => unit(flat(i)[0], flat(i)[1])[2])) - form.R[from - 1];
    // counted stitches lie on their round's circle; the chain and slip stitch of a joined round are free
    const tied: { i: number; k: number; n: number[] }[] = [], loose: number[] = [];
    const v0 = new Float64Array(2 * nr + 3 * ids.filter((i) => !countsAsStitch(g.nodes[i])).length);
    // the start: every round as wide as its count, down an even slope from the band to the edge. (Read round by round the
    // counts are a staircase, and some of its steps would turn up instead of down.)
    const long = rounds.reduce((s, q) => s + npMean(q.filter((i) => countsAsStitch(g.nodes[i])).map((i) => net.height[i])), 0), out = form.R[from + nr - 1] - form.R[from - 1];
    const down = Math.sqrt(Math.max(0, long * long - out * out)) / nr;
    rounds.forEach((q, k) => {
      v0[2 * k] = form.R[from + k] + wide; v0[2 * k + 1] = (k + 1) * down;
      for (const i of q) {
        const p = at(i);
        if (countsAsStitch(g.nodes[i])) { tied.push({ i, k, n: p.n }); continue; }
        for (let d = 0; d < 3; d++) v0[2 * nr + 3 * loose.length + d] = o[d] + (p.r + wide) * p.n[d] + (k + 1) * down * up[d];
        loose.push(i);
      }
    });
    if (v) for (let k = 0; k < 2 * nr; k++) v0[k] = v[k];
    const mine = new Uint8Array(net.nParticles), sel: number[] = [];
    for (const i of ids) mine[i] = 1;
    for (let q = 0; q < net.m; q++) if (mine[net.I[q]] || mine[net.J[q]]) sel.push(q);
    const S: SpringSet = {
      n: net.nParticles, m: sel.length, I: Int32Array.from(sel, (q) => net.I[q]), J: Int32Array.from(sel, (q) => net.J[q]),
      L: Float64Array.from(sel, (q) => net.L[q]), kL: Float64Array.from(sel, (q) => net.k[q] / net.L[q]), slack: Uint8Array.from(sel, (q) => net.slack[q]),
    };
    const x = Float64Array.from(X), gx = new Float64Array(x.length);
    this.lay = (v) => {
      for (const { i, k, n } of tied) for (let d = 0; d < 3; d++) x[3 * i + d] = o[d] + v[2 * k] * n[d] + v[2 * k + 1] * up[d];
      loose.forEach((i, m) => { for (let d = 0; d < 3; d++) x[3 * i + d] = v[2 * nr + 3 * m + d]; });
      return x;
    };
    this.opt = new Lbfgs((v, gv) => {
      const E = springEnergy(S, this.lay(v), gx);
      gv.fill(0);
      for (const { i, k, n } of tied) for (let d = 0; d < 3; d++) { gv[2 * k] += gx[3 * i + d] * n[d]; gv[2 * k + 1] += gx[3 * i + d] * up[d]; }
      loose.forEach((i, m) => { for (let d = 0; d < 3; d++) gv[2 * nr + 3 * m + d] = gx[3 * i + d]; });
      return E;
    }, v0, { gtol: GTOL, maxIter: 20000 });
  }

  run(deadline = Infinity): 'running' | 'done' {
    const st = this.opt.run(deadline), x = this.lay(this.opt.x);
    for (const i of this.ids) for (let d = 0; d < 3; d++) this.X[3 * i + d] = x[3 * i + d];
    this.iterations = this.opt.iter;
    if (st === 'running') return 'running';
    this.converged = st === 'converged' || this.opt.gnorm <= 10 * GTOL;
    return 'done';
  }
}
