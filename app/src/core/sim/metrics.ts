/**
 * Shape metric and flat / cup / ruffle classifier (spec/physics.md §5) — a port of
 * `crolab/metrics.py` including the PCA sign convention (SPEC_NOTES: flip the least-variance
 * eigenvector so that its largest-magnitude component is positive).
 */
import { simConfig as defaultConfig, type SimConfig } from '../params';
import type { ShapeClass } from '../flatness';
import { hyp, sq } from './lbfgs';

export interface ShapeMetric {
  class: ShapeClass;
  A: number;
  W: number;
  Rg: number;
  outer_radius: number;
  axis: [number, number, number];
  centroid: [number, number, number];
  axisKind: 'rounds' | 'pca' | 'given';
}

/** Eigen-decomposition of a symmetric 3×3 matrix (cyclic Jacobi). Columns of V are eigenvectors. */
export function eigSym3(Ain: number[][]): { values: number[]; vectors: number[][] } {
  const A = Ain.map((r) => r.slice());
  const V = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  for (let sweep = 0; sweep < 50; sweep++) {
    const off = sq(A[0][1]) + sq(A[0][2]) + sq(A[1][2]);
    if (off < 1e-30 * (sq(A[0][0]) + sq(A[1][1]) + sq(A[2][2]) + 1e-300)) break;
    for (const [p, q] of [[0, 1], [0, 2], [1, 2]] as const) {
      if (Math.abs(A[p][q]) < 1e-300) continue;
      const theta = (A[q][q] - A[p][p]) / (2 * A[p][q]);
      const t = Math.sign(theta || 1) / (Math.abs(theta) + Math.sqrt(theta * theta + 1));
      const c = 1 / Math.sqrt(t * t + 1), s = t * c;
      for (let k = 0; k < 3; k++) {
        const akp = A[k][p], akq = A[k][q];
        A[k][p] = c * akp - s * akq; A[k][q] = s * akp + c * akq;
      }
      for (let k = 0; k < 3; k++) {
        const apk = A[p][k], aqk = A[q][k];
        A[p][k] = c * apk - s * aqk; A[q][k] = s * apk + c * aqk;
      }
      for (let k = 0; k < 3; k++) {
        const vkp = V[k][p], vkq = V[k][q];
        V[k][p] = c * vkp - s * vkq; V[k][q] = s * vkp + c * vkq;
      }
    }
  }
  const order = [0, 1, 2].sort((a, b) => A[a][a] - A[b][b]);
  return { values: order.map((i) => A[i][i]), vectors: order.map((i) => [V[0][i], V[1][i], V[2][i]]) };
}

/** Rounds that enclose less than this share of R_g² each, on average, face nowhere (a piece folded flat on itself). */
const MIN_LOOP_AREA = 1e-3;

/**
 * The fabric's normal of a piece worked in rounds (physics.md §5 step 2): the direction most of the area
 * its rounds enclose faces — the principal axis of Σ a aᵀ / |a| over the rounds' area vectors a, so it does
 * not depend on which way a round is worked. A flat piece: its plane's normal; a ball, tube or cone: its
 * axis (every round encloses it). Null when the rounds enclose next to nothing.
 */
export function roundsNormal(D: number[][], rr: number[], rounds: number[], Rg: number): [number, number, number] | null {
  const M = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  let total = 0;
  for (const r of rounds) {
    const P = D.filter((_, q) => rr[q] === r);
    if (P.length < 3) continue;
    const a = [0, 0, 0];
    const o = P[0];
    for (let k = 1; k + 1 < P.length; k++) {
      const u = [P[k][0] - o[0], P[k][1] - o[1], P[k][2] - o[2]], v = [P[k + 1][0] - o[0], P[k + 1][1] - o[1], P[k + 1][2] - o[2]];
      a[0] += (u[1] * v[2] - u[2] * v[1]) / 2;
      a[1] += (u[2] * v[0] - u[0] * v[2]) / 2;
      a[2] += (u[0] * v[1] - u[1] * v[0]) / 2;
    }
    const l = hyp(a[0], a[1], a[2]);
    if (!(l > 0)) continue;
    total += l;
    for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) M[p][q] += (a[p] * a[q]) / l;
  }
  if (!(total > MIN_LOOP_AREA * Rg * Rg * rounds.length)) return null;
  return eigSym3(M).vectors[2] as [number, number, number];
}

/**
 * X: flat [3·n] positions of the real (node) particles (extra entries ignored); nodeRounds: round
 * per node. Rows with NaN are particles not yet made and are skipped. `pca`: a piece made in rows (the
 * least-variance direction); `axis`: the direction to measure along (on a table: its normal).
 */
export function shapeMetric(X: ArrayLike<number>, nodeRounds: ArrayLike<number>, config: SimConfig = defaultConfig, opts: { pca?: boolean; axis?: [number, number, number] } = {}): ShapeMetric {
  const n = nodeRounds.length;
  const sel: number[] = [];
  for (let i = 0; i < n; i++) if (!Number.isNaN(X[3 * i])) sel.push(i);
  const c: [number, number, number] = [0, 0, 0];
  for (const i of sel) for (let d = 0; d < 3; d++) c[d] += X[3 * i + d];
  for (let d = 0; d < 3; d++) c[d] /= sel.length || 1;
  const D = sel.map((i) => [X[3 * i] - c[0], X[3 * i + 1] - c[1], X[3 * i + 2] - c[2]]);
  let ss = 0;
  for (const v of D) ss += v[0] * v[0] + v[1] * v[1] + v[2] * v[2];
  const Rg = sel.length ? Math.sqrt(ss / sel.length) : 0;
  const rr = sel.map((i) => nodeRounds[i]);
  const rounds = [...new Set(rr)].sort((a, b) => a - b);
  const centroidOf = (r: number) => {
    const m = [0, 0, 0]; let k = 0;
    sel.forEach((i, q) => { if (rr[q] === r) { for (let d = 0; d < 3; d++) m[d] += X[3 * i + d]; k++; } });
    return m.map((v) => v / k);
  };
  let axis: [number, number, number] = [0, 0, 1];
  let axisKind: ShapeMetric['axisKind'] = 'pca';
  if (rounds.length) {
    const f = centroidOf(rounds[0]), l = centroidOf(rounds[rounds.length - 1]);
    const a = [l[0] - f[0], l[1] - f[1], l[2] - f[2]];
    const nr = !opts.axis && !opts.pca && Rg > 0 ? roundsNormal(D, rr, rounds, Rg) : null;
    if (opts.axis) {
      axis = opts.axis;
      axisKind = 'given';
    } else {
      const cov = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
      for (const v of D) for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) cov[p][q] += v[p] * v[q];
      for (let p = 0; p < 3; p++) for (let q = 0; q < 3; q++) cov[p][q] /= D.length || 1;
      const v = nr ?? eigSym3(cov).vectors[0];
      if (nr) axisKind = 'rounds';
      let k = 0;
      for (let d = 1; d < 3; d++) if (Math.abs(v[d]) > Math.abs(v[k])) k = d;
      // the way the rounds march (a cup opens upwards), else the largest component positive
      const up = v[0] * a[0] + v[1] * a[1] + v[2] * a[2];
      const sgn = (nr && Math.abs(up) > config.axis_min * Rg ? up : v[k]) < 0 ? -1 : 1;
      axis = [sgn * v[0], sgn * v[1], sgn * v[2]];
    }
  }
  const z = D.map((v) => v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2]);
  const zbar: number[] = [], sig: number[] = [];
  for (const r of rounds) {
    const zs = z.filter((_, q) => rr[q] === r);
    if (zs.length >= 3) {
      const m = zs.reduce((s, v) => s + v, 0) / zs.length;
      zbar.push(m);
      sig.push(Math.sqrt(zs.reduce((s, v) => s + sq(v - m), 0) / zs.length));
    }
  }
  let A = 0, W = 0;
  if (Rg > 0 && zbar.length) {
    A = (Math.max(...zbar) - Math.min(...zbar)) / Rg;
    W = Math.max(...sig) / Rg;
  }
  const tau = config.tau_flat;
  const cls: ShapeClass = A < tau && W < tau ? 'flat' : W > A ? 'ruffle' : 'cup';
  let outer = 0;
  if (rounds.length) {
    const last = rounds[rounds.length - 1];
    let s = 0, k = 0;
    D.forEach((v, q) => {
      if (rr[q] !== last) return;
      const t = z[q];
      s += hyp(v[0] - t * axis[0], v[1] - t * axis[1], v[2] - t * axis[2]);
      k++;
    });
    outer = k ? s / k : 0;
  }
  return { class: cls, A, W, Rg, outer_radius: outer, axis, centroid: c, axisKind };
}

/**
 * A row encloses nothing, so a piece made in rows has no rounds' normal: it uses the PCA axis, the
 * normal of a flat piece (SPEC_NOTES "Shape metric").
 */
export function usesPcaAxis(g: { rounds: { kind: string }[]; pieces?: unknown[] }): boolean {
  // a project: its pieces lie side by side (SPEC_NOTES N16)
  if (g.pieces && g.pieces.length) return true;
  return g.rounds.some((r) => r.kind === 'row');
}

/** shapeMetric of the real particles of a network's positions (axis rule as above, unless `axis` is given). */
export function networkMetric(net: { nNodes: number; particleRound: Int32Array; graph: { rounds: { kind: string }[]; pieces?: unknown[] } }, X: ArrayLike<number>, config: SimConfig = defaultConfig, axis?: [number, number, number]): ShapeMetric {
  const Xs = 'subarray' in X ? (X as Float64Array).subarray(0, 3 * net.nNodes) : X;
  return shapeMetric(Xs, net.particleRound.subarray(0, net.nNodes), config, { pca: usesPcaAxis(net.graph), axis });
}
