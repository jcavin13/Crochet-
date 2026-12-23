/**
 * Hollow pieces in the 3D view's "On a table" (spec/physics.md §7.4; decision 128). With the present weight and
 * springs every bowl, basket, tube and ball slumps on the table (table.ts), and how much a real one does is not
 * measured. The view therefore shows such a piece's free shape (formStart.ts) set down on the table, and says so.
 * Viewer only: nothing is solved here, and `simulate()`, `restOnTable`, reports and `createSim({ table: true })`
 * do not use it.
 */
import { simConfig, type SimConfig } from '../params';
import { FORM_MAX_NODES, FORM_MIN_RISE, formOf } from './formStart';
import { networkMetric, type ShapeMetric } from './metrics';
import type { Network } from './network';
import { npMean } from './detmath';

/**
 * Can the piece be hollow? From the graph and its rest lengths: worked in rounds only, no chain spaces (lace), and
 * its own form (`formOf`: every round on its own circle) rises at least FORM_MIN_RISE of its largest radius, the
 * limit at which the Free view starts from that form. Not above FORM_MAX_NODES, where that view does not.
 */
export function mayStand(net: Network, cfg: SimConfig = simConfig): boolean {
  if (net.nNodes > FORM_MAX_NODES || net.graph.spaces.some((s) => s.kind === 'chsp')) return false;
  let f: ReturnType<typeof formOf>;
  try { f = formOf(net, cfg); } catch { return false; }
  return !!f && Math.max(...f.Z) - Math.min(...f.Z) >= FORM_MIN_RISE * Math.max(...f.R);
}

/** … and is it? Its finished free shape is a cup with every round level: W below the limit of "flat" (`tau_flat`). */
export const standsFree = (m: Pick<ShapeMetric, 'class' | 'W'>, cfg: SimConfig = simConfig): boolean => m.class === 'cup' && m.W < cfg.tau_flat;

/** A mouth at least this share of the widest round is an opening (a bowl), a smaller one a closed end (a mushroom cap). */
const MOUTH = 0.5;
/** tan 10°: a foot narrower than this share of the centre's height tips over (a cone on its point). */
const TIP = 0.176;

/** Turned so that `axis` points up (+z) or, `way` −1, down. */
function turned(X: ArrayLike<number>, axis: readonly number[], way: 1 | -1): Float64Array {
  const [a, b, c] = [way * axis[0], way * axis[1], way * axis[2]];
  // e, g, (a, b, c): a right-handed frame, e at right angles to the coordinate axis furthest from the direction
  const t = Math.abs(c) > 0.9 ? [1, 0, 0] : [0, 0, 1];
  let e = [t[1] * c - t[2] * b, t[2] * a - t[0] * c, t[0] * b - t[1] * a];
  const l = Math.sqrt(e[0] * e[0] + e[1] * e[1] + e[2] * e[2]);
  e = e.map((v) => v / l);
  const g = [b * e[2] - c * e[1], c * e[0] - a * e[2], a * e[1] - b * e[0]];
  const Y = new Float64Array(X.length);
  for (let q = 0; q < X.length; q += 3) {
    const x = X[q], y = X[q + 1], z = X[q + 2];
    Y[q] = x * e[0] + y * e[1] + z * e[2];
    Y[q + 1] = x * g[0] + y * g[1] + z * g[2];
    Y[q + 2] = x * a + y * b + z * c;
  }
  return Y;
}

/**
 * Which way up the finished free shape X stands: 1 first round down, −1 last round down. A piece with an opening
 * stands with it up unless it would tip over; any other piece on its broader end.
 */
export function wayUp(net: Network, X: ArrayLike<number>, axis: readonly number[]): 1 | -1 {
  const Y = turned(X, axis, 1), n = net.nNodes, h = npMean(Array.from(net.height));
  let cx = 0, cy = 0, cz = 0, lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { cx += Y[3 * i] / n; cy += Y[3 * i + 1] / n; cz += Y[3 * i + 2] / n; lo = Math.min(lo, Y[3 * i + 2]); hi = Math.max(hi, Y[3 * i + 2]); }
  // how far the piece reaches from its middle within one stitch of each end, and per round on average
  let below = 0, above = 0;
  const last = net.graph.rounds.length - 1, sum = new Float64Array(last + 1), cnt = new Float64Array(last + 1);
  for (let i = 0; i < n; i++) {
    const dx = Y[3 * i] - cx, dy = Y[3 * i + 1] - cy, r = Math.sqrt(dx * dx + dy * dy), z = Y[3 * i + 2];
    if (z <= lo + h) below = Math.max(below, r);
    if (z >= hi - h) above = Math.max(above, r);
    sum[net.particleRound[i]] += r; cnt[net.particleRound[i]]++;
  }
  const R = Array.from(sum, (s, r) => (cnt[r] ? s / cnt[r] : 0));
  if (R[last] < MOUTH * Math.max(...R)) return above > below ? -1 : 1;
  return below < TIP * (cz - lo) && above > below ? -1 : 1;
}

/** A free state X set down on the table: its axis upright, its lowest particle at z = 0, its middle over the origin. */
export function setDown(net: Network, X: ArrayLike<number>, way: 1 | -1, cfg: SimConfig = simConfig): Float32Array {
  const Y = turned(X, networkMetric(net, X, cfg).axis, way);
  let lo = Infinity, cx = 0, cy = 0, k = 0;
  for (let q = 0; q < Y.length; q += 3) if (!Number.isNaN(Y[q])) { lo = Math.min(lo, Y[q + 2]); cx += Y[q]; cy += Y[q + 1]; k++; }
  const out = new Float32Array(Y.length);
  for (let q = 0; q < Y.length; q += 3) { out[q] = Y[q] - cx / k; out[q + 1] = Y[q + 1] - cy / k; out[q + 2] = Y[q + 2] - lo; }
  return out;
}
