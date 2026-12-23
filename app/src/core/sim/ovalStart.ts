/**
 * The form of a piece worked round both sides of a foundation chain (a foot, a muzzle), for the Stuffed view:
 * every round a stadium round the chain, as wide as its own count, one round height along the fabric from the
 * round before; its stitches spread along it by their widths, turned to lie over the stitches they are worked
 * into. stadium.ts lays the same rounds flat, each further out; here a round is only as large as its count.
 */
import type { SimConfig } from '../params';
import { dcos, dsin, npMean } from './detmath';
import type { Form } from './formStart';
import { BEND_WALE, countsAsStitch, roundNodeIds, SHEAR, WALE, type Network } from './network';

const TAU = 2 * Math.PI, GOLDEN = Math.PI * (3 - Math.sqrt(5));

/** The stadium round the segment −a…a at distance d: the point a share t of the way round, from (−a, −d) anticlockwise. */
function at(t: number, a: number, d: number): [number, number] {
  let s = (t - Math.floor(t)) * (4 * a + TAU * d);
  if (s < 2 * a) return [s - a, -d];
  s -= 2 * a;
  if (s < Math.PI * d) return [a + d * dsin(s / d), -d * dcos(s / d)];
  s -= Math.PI * d;
  if (s < 2 * a) return [a - s, d];
  s -= 2 * a;
  return [-a - d * dsin(s / d), d * dcos(s / d)];
}
/** and the share at which the direction of a point from the chain meets it */
function shareOf(x: number, y: number, a: number, d: number): number {
  const P = 4 * a + TAU * d;
  if (x > a) return (2 * a + d * (Math.atan2(y, x - a) + 0.5 * Math.PI)) / P;
  if (x < -a) { let t = Math.atan2(y, x + a); if (t < 0) t += TAU; return (4 * a + Math.PI * d + d * (t - 0.5 * Math.PI)) / P; }
  return (y < 0 ? x + a : 2 * a + Math.PI * d + (a - x)) / P;
}

/** R: half the width of every round, Z its height. Null when the piece is not such an oval, or a stitch has no place in it. */
export function ovalForm(net: Network, cfg: SimConfig): Form | null {
  const g = net.graph, S = net.stadium, cg = net.course, nR = g.rounds.length;
  if (net.project || !S || !cg || nR < 3 || net.nParticles !== net.nNodes) return null;
  const wbar = npMean(Array.from(net.width)), X = new Float64Array(3 * net.nParticles).fill(NaN), R: number[] = [0], Z: number[] = [0];
  const put = (i: number, x: number, y: number, z: number) => { X[3 * i] = x; X[3 * i + 1] = y; X[3 * i + 2] = z + 0.2 * cfg.perturb_eps * wbar * dsin(GOLDEN * (i + 1)); };
  for (const i of roundNodeIds(g, 0)) { if (!S.has[i]) return null; put(i, S.qx[i], S.qy[i], 0); }
  // 2a: the length of the straight sides; `size`: how much smaller than its widest round the oval has become
  let a = -1, top = 0, r0 = 0, z0 = 0, p0 = 0, size0 = 1;
  for (let r = 1; r < nR; r++) {
    const ids = roundNodeIds(g, r), st = ids.filter((i) => countsAsStitch(g.nodes[i])), C = cg.C.get(r) ?? 0;
    if (!st.length || !(C > 0)) return null;
    const h = npMean(st.map((i) => net.height[i]));
    if (a < 0) { a = (S.per[r] - TAU * h) / 4; p0 = 4 * a; }
    if (!(a > 0)) return null;
    // rounds grow round the chain; once they draw in, the whole oval gets smaller
    top = Math.max(top, C, 4 * a + TAU * h);
    const size = C / top, d = Math.min(size * ((top - 4 * a) / TAU), r0 + h), b = size * a, step = Math.min(h, Math.abs(C - p0) / TAU);
    z0 += Math.sqrt(h * h - step * step);
    // where each stitch lies along the round: its share of the course, turned to fit the stitches below
    let turn = 0, way = 1, off = Infinity;
    const want = st.map((i): [number, number] => {
      if (r === 1) return [cg.u[i], S.S[i] / S.per[r]];
      const v = net.anchors[i], x = npMean(v.map((q) => X[3 * q])), y = npMean(v.map((q) => X[3 * q + 1]));
      return [cg.u[i], shareOf((x * size) / size0, (y * size) / size0, b, d)];
    });
    for (const w of [1, -1]) {
      let c = 0, s = 0;
      for (const [u, t] of want) { c += dcos(TAU * (t - w * u)); s += dsin(TAU * (t - w * u)); }
      const o = Math.atan2(s, c) / TAU;
      let e = 0;
      for (const [u, t] of want) { const q = t - w * u - o; e += (q - Math.round(q)) * (q - Math.round(q)); }
      if (e < off) { off = e; turn = o; way = w; }
    }
    if (!Number.isFinite(off)) return null;
    const counted = new Set(st);
    for (const i of ids) {
      if (counted.has(i)) { const [x, y] = at(turn + way * cg.u[i], b, d); put(i, x, y, z0); continue; }
      // a joining slip stitch or turning chain starts where it is worked into, or beside the stitch before
      const q = net.anchors[i][0] ?? i - 1;
      put(i, X[3 * q], X[3 * q + 1], X[3 * q + 2]);
    }
    p0 = C; r0 = d; size0 = size;
    R.push(d); Z.push(z0);
  }
  return X.some(Number.isNaN) ? null : { X, R, Z };
}

/**
 * The rest length of a spring of such an oval, for the Stuffed view, or null to keep the network's own. The network
 * takes an oval's lengths up and across its rounds from the flat stadium, which is right as long as every round lies
 * outside the one before. Where the rounds go straight up or draw in, that makes them far too long (a diagonal of the
 * last round of a foot 129 mm, for stitches 6 mm tall). Here they are the distances in the oval's own form, a stitch
 * no longer than its height and half a stitch it leans, a diagonal than one and a half; a bend is straight at rest.
 */
export function ovalLength(net: Network, form: ArrayLike<number>, q: number): number | null {
  const k = net.kind[q], a = net.I[q], b = net.J[q];
  if (k !== WALE && k !== SHEAR && k !== BEND_WALE) return null;
  const hi = net.particleRound[a] > net.particleRound[b] ? a : b, h = net.height[hi], w = net.width[hi];
  if (!(h > 0) || !(w > 0)) return null;
  if (k === BEND_WALE) return h + (net.anchors[hi].length ? net.height[net.anchors[hi][0]] || h : h);
  const d = [0, 1, 2].map((c) => form[3 * a + c] - form[3 * b + c]), l = Math.sqrt(d[0] * d[0] + d[1] * d[1] + d[2] * d[2]), lean = k === WALE ? 0.5 * w : 1.5 * w;
  return Math.max(0.5 * h, Math.min(l, Math.sqrt(h * h + lean * lean)));
}
