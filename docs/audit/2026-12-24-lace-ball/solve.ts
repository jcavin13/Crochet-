import { TEXT } from './ball';
import { compilePattern } from '../../../app/src/core/notation';
import { buildNetwork } from '../../../app/src/core/sim/network';
import { Lbfgs, springEnergy, type SpringSet } from '../../../app/src/core/sim/lbfgs';
import { paramsFor } from '../../../app/src/core/params';
import { writeFileSync } from 'node:fs';
const pat = compilePattern(TEXT).pattern!, net = buildNetwork(pat, paramsFor(pat)), g = net.graph, N = net.nParticles;
/** Start: colatitude from the rounds' heights, azimuth from what each stitch is worked into. */
export function start(R: number): Float64Array {
  const az = new Float64Array(N).fill(NaN), X = new Float64Array(3 * N), mean = (v: number[]) => { let c = 0, s = 0; for (const a of v) { c += Math.cos(a); s += Math.sin(a); } return Math.atan2(s, c); };
  const last = g.pieces![0].lastRound - g.pieces![0].firstRound, colat = new Float64Array(N);
  for (const P of g.pieces!) {
    const rs = []; for (let r = P.firstRound; r <= P.lastRound; r++) rs.push(r);
    for (const r of rs) {
      const k = r - P.firstRound, ids: number[] = []; for (let i = P.firstNode; i <= P.lastNode; i++) if (g.nodes[i].round === r) ids.push(i);
      const th = ((k + 1) / (last + 1)) * (Math.PI / 2) * 0.99;
      const own = ids.map((i) => { const a = net.anchors[i].filter((q) => q < N && !(P.id === 1 && q <= g.pieces![0].lastNode) && !Number.isNaN(az[q])); return a.length && g.nodes[i].type !== 'ch' ? mean([...a].map((q) => az[q])) : NaN; });
      if (k === 0) ids.forEach((i, j) => { az[i] = (2 * Math.PI * j) / ids.length; });
      else {
        // unwrap in working order, fill the chains between, spread what shares a place
        const T = 2 * Math.PI, u: number[] = []; let prev = NaN;
        own.forEach((a, j) => { if (Number.isNaN(a)) { u[j] = NaN; return; } if (Number.isNaN(prev)) prev = a; let b = a; while (b < prev - Math.PI) b += T; while (b > prev + Math.PI) b -= T; b = Math.max(b, prev); u[j] = b; prev = b; });
        const known = u.map((v, j) => [v, j] as const).filter(([v]) => !Number.isNaN(v)), first = known[0], end = known[known.length - 1];
        for (let j = 0; j < u.length; j++) if (Number.isNaN(u[j])) { const b = known.find(([, q]) => q > j) ?? ([first[0] + T, first[1] + u.length] as const), a = [...known].reverse().find(([, q]) => q < j) ?? ([end[0] - T, end[1] - u.length] as const); u[j] = a[0] + ((b[0] - a[0]) * (j - a[1])) / (b[1] - a[1]); }
        // even it out a little so that nothing coincides
        for (let it = 0; it < 6; it++) { const v = u.slice(); for (let j = 1; j + 1 < u.length; j++) u[j] = (v[j - 1] + 2 * v[j] + v[j + 1]) / 4; }
        ids.forEach((i, j) => { az[i] = u[j]; });
      }
      for (const i of ids) colat[i] = P.id === 0 ? th : Math.PI - th;
    }
  }
  for (const [p, s] of net.virtualSpace) { const r = g.spaces[s].round; colat[p] = r <= g.pieces![0].lastRound ? 0.004 : Math.PI - 0.004; az[p] = 0; }
  for (let i = 0; i < N; i++) { const t = colat[i], a = az[i]; X[3 * i] = R * Math.sin(t) * Math.cos(a); X[3 * i + 1] = R * Math.sin(t) * Math.sin(a); X[3 * i + 2] = R * Math.cos(t); }
  return X;
}
const S: SpringSet = { n: N, m: net.m, I: net.I, J: net.J, L: net.L, kL: Float64Array.from(net.k, (k, q) => k / net.L[q]), slack: net.slack };
/** settle on a ball of radius R: every particle stays on it */
export function settle(R: number, X0: Float64Array) {
  const x = new Float64Array(3 * N), gx = new Float64Array(3 * N), y0 = X0.map((v) => v / Math.hypot(1) / R);
  const lay = (y: ArrayLike<number>) => { for (let i = 0; i < N; i++) { const l = Math.hypot(y[3 * i], y[3 * i + 1], y[3 * i + 2]); for (let d = 0; d < 3; d++) x[3 * i + d] = (R * y[3 * i + d]) / l; } return x; };
  const o = new Lbfgs((y, gy) => { const E = springEnergy(S, lay(y), gx); for (let i = 0; i < N; i++) { const l = Math.hypot(y[3 * i], y[3 * i + 1], y[3 * i + 2]); let a = 0; for (let d = 0; d < 3; d++) a += (gx[3 * i + d] * y[3 * i + d]) / l; for (let d = 0; d < 3; d++) gy[3 * i + d] = (R / l) * (gx[3 * i + d] - (a * y[3 * i + d]) / l); } return E; }, y0, { gtol: 1e-3, maxIter: 6000 });
  const st = o.run(Infinity); lay(o.x);
  let e = 0, l = 0, worst = 0; for (let q = 0; q < net.m; q++) if (!net.slack[q]) { const a = 3 * net.I[q], b = 3 * net.J[q], d = Math.hypot(x[a] - x[b], x[a + 1] - x[b + 1], x[a + 2] - x[b + 2]); e += d - net.L[q]; l += net.L[q]; worst = Math.max(worst, d / net.L[q] - 1); }
  return { X: Float64Array.from(x), E: o.f, st, it: o.iter, mean: e / l, worst };
}
if (process.argv[2] === 'save') { const R = +process.argv[3], r = settle(R, start(R)); console.log(R, r.E, r.mean, r.worst); writeFileSync('ball.json', JSON.stringify({ R, X: Array.from(r.X, (v) => +v.toFixed(3)) })); }
