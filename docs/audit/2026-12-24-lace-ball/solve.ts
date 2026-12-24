/**
 * A lace ball settled on a balloon: every stitch stays on a sphere of a given size and the app's usual springs come to
 * rest. Finds the balloon at which the lace is taut, the most stretched link, and the stretch by latitude.
 *
 * From `app/`:
 *   npx tsx ../docs/audit/2026-12-24-lace-ball/solve.ts            every design of core/ball: a table
 *   npx tsx ../docs/audit/2026-12-24-lace-ball/solve.ts <id> …     those designs, with the stretch by latitude
 *   npx tsx ../docs/audit/2026-12-24-lace-ball/solve.ts seeds 1 20 "Surprise me" seeds 1 to 20
 *   npx tsx ../docs/audit/2026-12-24-lace-ball/solve.ts tryout     the first try-out (ball.ts)
 *   SAVE=dir …                                                     also writes <id>.json (radius and positions) for pictures
 *
 * What it does not know: stitch sizes are nominal; the thread does not slip, touch itself or stiffen; the balloon is a
 * true sphere. A one-piece ball is drawn together at the end by springs that the pattern's graph does not have.
 */
import { TEXT } from './ball';
import { mkdirSync, writeFileSync } from 'node:fs';
import { BALL_STYLES, planBall, randomBall, tautOver, type BallDesign } from '../../../app/src/core/ball';
import { compilePattern } from '../../../app/src/core/notation';
import { buildNetwork, COURSE, WALE, type Network } from '../../../app/src/core/sim/network';
import { Lbfgs, springEnergy, type SpringSet } from '../../../app/src/core/sim/lbfgs';
import { paramsFor, stitchParam } from '../../../app/src/core/params';
import { stitchCounting, type Pattern } from '../../../app/src/core/graph';

const TAU = 2 * Math.PI;
/** The mean stretch at which the lace is called taut. */
export const TAUT = 0.02;

export interface Ball { pattern: Pattern; net: Network; halves: boolean; /** stitches of the last round of a one-piece ball, drawn together at the end */ drawn: number[]; /** the step from one turn of a spiral to the next: its last node and the first of the next turn */ steps: [number, number, number][] }

export function prepare(text: string): Ball {
  const c = compilePattern(text), bad = c.diagnostics.filter((d) => d.severity !== 'info');
  if (!c.pattern || bad.length) throw new Error(bad.map((d) => `${d.code} ${d.piece ?? ''} ${d.message}`).join('\n'));
  const net = buildNetwork(c.pattern, paramsFor(c.pattern)), g = net.graph, halves = (g.pieces?.length ?? 1) === 2, last = g.rounds[g.rounds.length - 1];
  // a spiral has no joins: the thread runs on from the last node of a turn to the first of the next (a spring the app's network does not have yet)
  const P = paramsFor(c.pattern), wide = (i: number) => stitchParam(P, g.nodes[i].type).width;
  const steps = halves ? [] : g.rounds.slice(1).flatMap((r, k): [number, number, number][] => (g.rounds[k].joined || g.rounds[k].turned ? [] : [[g.rounds[k].last, r.first, (wide(g.rounds[k].last) + wide(r.first)) / 2]]));
  return { pattern: c.pattern, net, halves, steps, drawn: halves ? [] : g.nodes.slice(last.first, last.last + 1).filter(stitchCounting).map((n) => n.id) };
}

const meanAngle = (v: number[]) => { let c = 0, s = 0; for (const a of v) { c += Math.cos(a); s += Math.sin(a); } return Math.atan2(s, c); };

/** Start: distance from the pole from the heights of the rounds, azimuth from what each stitch is worked into. */
export function start(b: Ball, R: number): Float64Array {
  const { net } = b, g = net.graph, N = net.nParticles, P = paramsFor(b.pattern);
  const az = new Float64Array(N).fill(NaN), colat = new Float64Array(N).fill(0.004), X = new Float64Array(3 * N);
  const pieces = g.pieces ?? [{ firstRound: 0, lastRound: g.rounds.length - 1, firstNode: 0, lastNode: g.nodes.length - 1 }];
  pieces.forEach((Q, half) => {
    const rs: number[] = []; for (let r = Q.firstRound; r <= Q.lastRound; r++) rs.push(r);
    const nodes = rs.map((r) => g.nodes.slice(g.rounds[r].first, g.rounds[r].last + 1));
    // a round of loops reaches about as far as a tall stitch
    const tall = nodes.map((ns) => { const h = ns.filter(stitchCounting).map((n) => stitchParam(P, (n.countsAs ?? n.type) as never).height); return Math.max(...h) + (ns.some((n) => n.type === 'ch' && n.role !== 'tch') && Math.max(...h) < 3 ? 2 : 0); });
    const total = tall.reduce((x, y) => x + y, 0) + (b.halves ? 1 : 1.5); let sum = 0;
    rs.forEach((r, k) => {
      sum += tall[k];
      const spiral = b.steps.length > 0, screw = (j: number, n: number) => (spiral && k > 0 ? Math.max(0.02, Math.min(Math.PI - 0.02, th + ((j / n - 0.5) * tall[k] * Math.PI) / total)) : th);
      const th = (sum / total) * (b.halves ? Math.PI / 2 : Math.PI), ids = nodes[k].map((n) => n.id);
      if (k === 0) ids.forEach((i, j) => { az[i] = (TAU * j) / ids.length; });
      else {
        const own = ids.map((i) => { const a = net.anchors[i].filter((q) => q < g.nodes.length && q >= Q.firstNode && !Number.isNaN(az[q])); return a.length && (g.nodes[i].type !== 'ch' || g.nodes[i].countsAs) ? meanAngle(a.map((q) => az[q])) : NaN; });
        // unwrap in working order, fill the chains between, spread what shares a place
        const u: number[] = []; let prev = NaN;
        own.forEach((a, j) => { if (Number.isNaN(a)) { u[j] = NaN; return; } if (Number.isNaN(prev)) prev = a; let v = a; while (v < prev - Math.PI) v += TAU; while (v > prev + Math.PI) v -= TAU; v = Math.max(v, prev); u[j] = v; prev = v; });
        const known = u.map((v, j) => [v, j] as const).filter(([v]) => !Number.isNaN(v)), first = known[0], end = known[known.length - 1];
        for (let j = 0; j < u.length; j++) if (Number.isNaN(u[j])) {
          const q = known.find(([, k2]) => k2 > j) ?? ([first[0] + TAU, first[1] + u.length] as const), a = [...known].reverse().find(([, k2]) => k2 < j) ?? ([end[0] - TAU, end[1] - u.length] as const);
          u[j] = a[0] + ((q[0] - a[0]) * (j - a[1])) / (q[1] - a[1]);
        }
        for (let it = 0; it < 6; it++) { const v = u.slice(); for (let j = 1; j + 1 < u.length; j++) u[j] = (v[j - 1] + 2 * v[j] + v[j + 1]) / 4; }
        ids.forEach((i, j) => { az[i] = u[j]; });
      }
      ids.forEach((i, j) => { colat[i] = half === 0 ? screw(j, ids.length) : Math.PI - th; });
    });
    if (half === 1) {
      // both right sides are outside, so the second half runs the other way round; turned until its joins meet the first
      const off: number[] = [];
      for (let i = Q.firstNode; i <= Q.lastNode; i++) for (const q of net.anchors[i]) if (q < Q.firstNode) off.push(az[q] + az[i]);
      const t = meanAngle(off);
      for (let i = Q.firstNode; i <= Q.lastNode; i++) az[i] = t - az[i];
    }
  });
  for (const [p, s] of net.virtualSpace) { const south = b.halves && g.spaces[s].round > pieces[0].lastRound; colat[p] = south ? Math.PI - 0.004 : 0.004; az[p] = 0; }
  for (let i = 0; i < N; i++) { const t = colat[i], a = az[i]; X[3 * i] = R * Math.sin(t) * Math.cos(a); X[3 * i + 1] = R * Math.sin(t) * Math.sin(a); X[3 * i + 2] = R * Math.cos(t); }
  return X;
}

export interface Settled { R: number; X: Float64Array; steps: number; status: string; mean: number; /** the most stretched link of the lace, and of the steps from round to round (starting chains, and the last round of a whole ball, drawn together) */ worst: number; worstAt: string; step: number; /** per 15° from the pole (both halves together): mean and largest stretch */ zones: { from: number; mean: number; worst: number; links: number }[] }

/** Settle on a ball of radius R (the thread's middle): every particle stays on it. */
export function settle(b: Ball, R: number, X0?: Float64Array): Settled {
  const { net } = b, g = net.graph, N = net.nParticles, F = b.steps.length, E = b.drawn.length, M = N + (E ? 1 : 0), m = net.m + E + F;
  const cat = (a: ArrayLike<number>, f: (k: number) => number) => Float64Array.from({ length: m }, (_, q) => (q < net.m ? a[q] : f(q - net.m)));
  const S: SpringSet = {
    n: M, m, I: Int32Array.from(cat(net.I, (k) => (k < E ? b.drawn[k] : b.steps[k - E][0]))), J: Int32Array.from(cat(net.J, (k) => (k < E ? N : b.steps[k - E][1]))),
    L: cat(net.L, (k) => (k < E ? Math.max(0.6, (E * 1.1) / TAU) : b.steps[k - E][2])), kL: cat(Float64Array.from(net.k, (k, q) => k / net.L[q]), (k) => (k < E ? 2 : 0.6 / b.steps[k - E][2])), slack: Uint8Array.from(cat(net.slack, () => 1)),
  };
  const X1 = new Float64Array(3 * M); X1.set((X0 ?? start(b, R)).subarray(0, 3 * N)); if (E) X1[3 * N + 2] = -R;
  const x = new Float64Array(3 * M), gx = new Float64Array(3 * M), y0 = X1.map((v) => v / R);
  const lay = (y: ArrayLike<number>) => { for (let i = 0; i < M; i++) { const l = Math.hypot(y[3 * i], y[3 * i + 1], y[3 * i + 2]); for (let d = 0; d < 3; d++) x[3 * i + d] = (R * y[3 * i + d]) / l; } return x; };
  const o = new Lbfgs((y, gy) => {
    const e = springEnergy(S, lay(y), gx);
    for (let i = 0; i < M; i++) { const l = Math.hypot(y[3 * i], y[3 * i + 1], y[3 * i + 2]); let a = 0; for (let d = 0; d < 3; d++) a += (gx[3 * i + d] * y[3 * i + d]) / l; for (let d = 0; d < 3; d++) gy[3 * i + d] = (R / l) * (gx[3 * i + d] - (a * y[3 * i + d]) / l); }
    return e;
  }, y0, { gtol: 2e-3, maxIter: 2500 });
  const status = o.run(Infinity); lay(o.x);
  // the thread itself: links along a round and up a stitch (not the helper springs); a loose chain counts as not stretched
  const last = b.drawn.length ? g.nodes[b.drawn[0]].round : -1;
  const stepping = (i: number) => { const n = g.nodes[i]; return !!n && (n.role === 'tch' || n.countsAs !== undefined || n.round === last || (n.type === 'slst' && !n.into.some((a) => 'space' in a && g.rounds[g.spaces[a.space].round].piece !== g.rounds[n.round].piece))); };
  let e = 0, l = 0, worst = -1, step = 0, at = 0; const zones = Array.from({ length: 6 }, (_, k) => ({ from: 15 * k, e: 0, l: 0, worst: 0, links: 0 }));
  const len = (q: number) => { const a = 3 * net.I[q], c = 3 * net.J[q]; return Math.hypot(x[a] - x[c], x[a + 1] - x[c + 1], x[a + 2] - x[c + 2]); };
  for (let q = 0; q < net.m; q++) {
    if (net.kind[q] !== COURSE && net.kind[q] !== WALE) continue;
    const d0 = len(q) - net.L[q], d = net.slack[q] ? Math.max(0, d0) : d0, z = (x[3 * net.I[q] + 2] + x[3 * net.J[q] + 2]) / 2;
    const Z = zones[Math.min(5, Math.floor(Math.acos(Math.min(1, Math.abs(z) / R)) / (Math.PI / 12)))];
    e += d; l += net.L[q]; Z.e += d; Z.l += net.L[q]; Z.links++; Z.worst = Math.max(Z.worst, d / net.L[q]);
    if (stepping(net.I[q]) || stepping(net.J[q])) step = Math.max(step, d / net.L[q]);
    else if (d / net.L[q] > worst) { worst = d / net.L[q]; at = q; }
  }
  const name = (i: number) => (i < g.nodes.length ? `${g.nodes[i].type} ${g.rounds[g.nodes[i].round].label}` : 'ring');
  return {
    R, X: Float64Array.from(x.subarray(0, 3 * N)), steps: o.iter, status, mean: e / l, worst, step,
    worstAt: `${name(net.I[at])} to ${name(net.J[at])}, ${Math.round((180 / Math.PI) * Math.acos(Math.max(-1, Math.min(1, x[3 * net.I[at] + 2] / R))))} deg`,
    zones: zones.filter((z) => z.links).map((z) => ({ from: z.from, mean: z.e / z.l, worst: z.worst, links: z.links })),
  };
}

/** The ball radius at which the mean stretch is `want`, from a first guess, to about 0.3 %. */
export function taut(b: Ball, guess: number, want = TAUT): Settled {
  // (a loose ball may fold over at a pole: begin with one that is a little too big, and never go on from a fold)
  const folded = (s: Settled) => { const r = reach(b, s); return r.some((x, k) => k > 0 && r[k - 1] - x > 4 && b.net.graph.rounds[k].piece === b.net.graph.rounds[k - 1].piece); };
  let lo: Settled | undefined, hi: Settled | undefined, R = 1.1 * guess, best!: Settled;
  for (let k = 0; k < 12; k++) {
    const near = lo && hi ? (Math.abs(lo.R - R) < Math.abs(hi.R - R) ? lo : hi) : lo ?? hi;
    best = settle(b, R, near && !folded(near) ? Float64Array.from(near.X, (v) => (v * R) / near.R) : undefined);
    if (Math.abs(best.mean - want) < 0.0008) break;
    if (best.mean < want) lo = best; else hi = best;
    if (lo && hi && hi.R / lo.R < 1.002) break;
    R = lo && hi ? lo.R + (hi.R - lo.R) * Math.min(0.85, Math.max(0.15, (want - lo.mean) / (hi.mean - lo.mean))) : lo ? R * (1 + Math.max(0.012, 0.8 * (want - lo.mean))) : R * (1 - Math.max(0.012, 0.8 * (best.mean - want)));
  }
  return best;
}

/** How far each round lies from the pole it was begun at, mm along the ball (mean of its stitches). */
export function reach(b: Ball, s: Settled): number[] {
  const g = b.net.graph, two = b.halves ? g.pieces![1].firstRound : Infinity;
  return g.rounds.map((r, k) => { const ns = g.nodes.slice(r.first, r.last + 1).filter(stitchCounting); return ns.reduce((t, n) => { const c = Math.acos(Math.max(-1, Math.min(1, s.X[3 * n.id + 2] / s.R))); return t + s.R * (k >= two ? Math.PI - c : c); }, 0) / ns.length; });
}

/**
 * How crooked the ball hangs, degrees: the first rounds of the two halves (or of the two poles of a one-piece ball that
 * mirrors itself) turned against each other, within a repeat. `order`: repeats round the ball.
 */
export function crooked(b: Ball, s: Settled, order: number): number {
  const g = b.net.graph, at = (r: number) => { let c = 0, q = 0; for (const n of g.nodes.slice(g.rounds[r].first, g.rounds[r].last + 1)) if (stitchCounting(n)) { const a = 2 * order * Math.atan2(s.X[3 * n.id + 1], s.X[3 * n.id]); c += Math.cos(a); q += Math.sin(a); } return Math.atan2(q, c) / (2 * order); };
  const step = Math.PI / order, d = at(2) - at(b.halves ? g.pieces![1].firstRound + 2 : g.rounds.length - 3), m = d - step * Math.round(d / step);
  return Math.abs((180 / Math.PI) * m);
}

export function save(dir: string, id: string, b: Ball, s: Settled, text: string) {
  mkdirSync(dir, { recursive: true });
  writeFileSync(`${dir}/${id}.json`, JSON.stringify({ R: +s.R.toFixed(3), X: Array.from(s.X, (v) => +v.toFixed(3)), text }));
}

const pct = (x: number) => (100 * x).toFixed(1);
/** One ball: what the pattern says and what the springs say. */
export function measure(id: string, d: BallDesign, dir?: string) {
  const p = planBall(d), b = prepare(p.text), s = taut(b, 5 * p.finishedCm);
  if (dir) save(dir, id, b, s, p.text);
  return { p, b, s };
}
function show(id: string, d: BallDesign, long: boolean) {
  const { p, b, s } = measure(id, d, process.env.SAVE), whole = d.construction === 'spiral' ? undefined : crooked(b, s, d.order);
  console.log(`${id.padEnd(16)} ${d.construction.padEnd(9)} said ${p.finishedCm.toFixed(1)} taut ${(s.R / 5).toFixed(1)} cm (${((100 * s.R) / 5 / p.finishedCm - 100).toFixed(1).padStart(4)} %)  ${String(p.stitches).padStart(4)} sts ${String(Math.ceil(p.threadM)).padStart(3)} m  worst ${pct(s.worst).padStart(4)} % (steps ${pct(s.step).padStart(4)})  by 15 deg from the pole: ${s.zones.map((z) => pct(z.mean)).join(' ')}  ${whole === undefined ? '' : `crooked ${whole.toFixed(1)} deg`} ${s.status}`);
  if (!long) return;
  // the rounds against the ball: room 2 pi R sin(s/R), the width of the round laid straight, and where the springs put it
  const R = (5 * p.finishedCm) / tautOver(d.idea), at = reach(b, s), k = R / s.R;
  for (const r of p.rounds) console.log(`   ${String(r.n).padStart(2)} ${r.zone.padEnd(12)} ${((180 * r.tier.s) / (Math.PI * R)).toFixed(0).padStart(4)} deg  room ${(2 * Math.PI * R * Math.sin(r.tier.s / R)).toFixed(0).padStart(4)} mm  width ${pct(r.tier.width / r.tier.arc).padStart(5)} %  said ${r.tier.s.toFixed(1).padStart(5)} mm, settled ${(at[r.n - 1] * k).toFixed(1).padStart(5)}`);
}
if (/solve\.ts$/.test(process.argv[1] ?? '')) {
  const [what, a, z] = process.argv.slice(2);
  if (what === 'tryout') { const b = prepare(TEXT.replaceAll('in next ch-7 sp of Rnd 11', 'in corresponding ch-7 sp of Rnd 11')), s = taut(b, 40); console.log(`taut at ${(s.R / 5).toFixed(1)} cm, worst ${pct(s.worst)} % at ${s.worstAt}`); }
  else if (what === 'seeds') for (let k = +a; k <= +z; k++) show(`seed ${k}`, randomBall(k), false);
  else for (const st of BALL_STYLES) if (!what || process.argv.slice(2).includes(st.id)) show(st.id, st.design, !!what);
}
