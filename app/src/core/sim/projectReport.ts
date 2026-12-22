/**
 * Shape report of a project (lab/SPEC_NOTES.md N16; `crolab.regions.project_report`, line by line):
 *
 *  * per piece: its own shape class (physics.md §5 on that piece's nodes in the assembled, relaxed
 *    state; pieces worked in rows, seams and the border by the PCA axis);
 *  * per join (each pair of joined pieces): a verdict from the relaxed state —
 *      gap    = how far the join holds the edges apart beyond its rest length, / w̄
 *               (join-as-you-go: the join slip stitch's wale stretch; seams: anchor-to-anchor distance)
 *      wave   = RMS out-of-plane offset of the two edges along the join (about a parabola fitted
 *               along each edge, in the plane of the two pieces: a long bow of the free hinge is
 *               not a pucker), / w̄
 *      strain = |strain of side a − strain of side b|, each side's measured corner-to-corner length
 *               against its own flat layout (the longer side is gathered, the shorter stretched; both
 *               moving together is the pieces' own relaxation, not the join)
 *    → 'gapes' when gap > JOIN_TAU.gap, else 'puckers' when wave > JOIN_TAU.wave or strain >
 *      JOIN_TAU.strain, else 'flat'. `mismatch` (reference side lengths, a/b − 1) says which side is
 *      longer, for the message;
 *  * the border's per-side / per-corner verdicts (regions.ts, round the assembly);
 *  * overall: 'flat' when every piece, join and border region is flat.
 */
import { simConfig as defaultConfig, type SimConfig } from '../params';
import { npMean } from './detmath';
import { referenceEmbedding } from './embedding';
import { eigSym3, shapeMetric, type ShapeMetric } from './metrics';
import type { Network } from './network';
import { regionShape, type RegionReport } from './regions';
import { cornerPoint, seamBase, type ProjectJoin } from './project';

export const JOIN_TAU = { gap: 0.25, wave: 0.4, strain: 0.08 } as const;
export type JoinVerdict = 'flat' | 'puckers' | 'gapes';

export interface PieceShape { piece: number; name: string; role: string; metric: ShapeMetric }
export interface JoinReport {
  a: number; b: number; seam: number; method: string; sideA?: number; sideB?: number;
  verdict: JoinVerdict; gap: number; wave: number; strain: number; mismatch: number;
  /** "Seam Motif 1 – Motif 2: lies flat" */
  message: string;
  /** the sides meet at one point only and no side corners measure them: the strain is 0 by construction, not a finding */
  onePoint?: true;
  /** the join / seam nodes and the edge particles (for highlighting) */
  nodes: number[]; edgeA: number[]; edgeB: number[];
}
export interface ProjectReport {
  pieces: PieceShape[];
  joins: JoinReport[];
  border: RegionReport | null;
  /** the whole assembly by the PCA axis */
  assembly: ShapeMetric;
  overall: 'flat' | 'not flat';
}

type V3 = [number, number, number];
const get = (X: ArrayLike<number>, i: number): V3 => [X[3 * i], X[3 * i + 1], X[3 * i + 2]];
const d3 = (a: V3, b: V3) => Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2 + (a[2] - b[2]) ** 2);

function nodesMetric(net: Network, X: ArrayLike<number>, ids: number[], pca: boolean, cfg: SimConfig): ShapeMetric {
  const Xs = new Float64Array(3 * ids.length);
  const rr = new Int32Array(ids.length);
  ids.forEach((i, q) => { Xs[3 * q] = X[3 * i]; Xs[3 * q + 1] = X[3 * i + 1]; Xs[3 * q + 2] = X[3 * i + 2]; rr[q] = net.particleRound[i]; });
  return shapeMetric(Xs, rr, cfg, { pca });
}

/**
 * Residuals of xs about the least-squares parabola in t: a join whose two pieces bend together
 * (a free hinge, a long bow) is not a pucker; ripples along it are.
 */
export function detrend2(t: number[], xs: number[]): number[] {
  const n = t.length;
  const mt = npMean(t);
  const u = t.map((v) => v - mt);
  let s0 = n, s1 = 0, s2 = 0, s3 = 0, s4 = 0, y0 = 0, y1 = 0, y2 = 0;
  u.forEach((v, q) => { s1 += v; s2 += v * v; s3 += v * v * v; s4 += v * v * v * v; y0 += xs[q]; y1 += v * xs[q]; y2 += v * v * xs[q]; });
  // solve [[s0 s1 s2] [s1 s2 s3] [s2 s3 s4]] c = y (Cramer)
  const det3 = (a: number[][]) => a[0][0] * (a[1][1] * a[2][2] - a[1][2] * a[2][1]) - a[0][1] * (a[1][0] * a[2][2] - a[1][2] * a[2][0]) + a[0][2] * (a[1][0] * a[2][1] - a[1][1] * a[2][0]);
  const M = [[s0, s1, s2], [s1, s2, s3], [s2, s3, s4]];
  const D = det3(M);
  if (!(Math.abs(D) > 1e-12 * Math.max(1, s4 * s0 * s2))) { const m = npMean(xs); return xs.map((v) => v - m); }
  const col = (k: number) => M.map((row, i) => row.map((v, j) => (j === k ? [y0, y1, y2][i] : v)));
  const c0 = det3(col(0)) / D, c1 = det3(col(1)) / D, c2 = det3(col(2)) / D;
  return xs.map((v, q) => v - c0 - c1 * u[q] - c2 * u[q] * u[q]);
}

/**
 * Reference span of an edge: the distance between its two ends in their piece's own layout (a join
 * runs corner to corner), else the path of stitch widths along it. Chain loops along an edge are
 * slack, so the span — not the path — is what a mismatched side changes.
 */
function refSpan(net: Network, edge: number[]): number {
  const pr = net.project!;
  if (edge.length < 2) return 0;
  const a = edge[0], b = edge[edge.length - 1];
  const pn = pr.nets[pr.pieceOf[a]];
  const o = pn?.net.outline;
  const la = pn?.view.local.get(a), lb = pn?.view.local.get(b);
  if (o && la !== undefined && lb !== undefined && o.has[la] && o.has[lb]) return Math.hypot(o.qx[la] - o.qx[lb], o.qy[la] - o.qy[lb]);
  let L = 0;
  for (let k = 1; k < edge.length; k++) L += 0.5 * (net.width[edge[k - 1]] + net.width[edge[k]]);
  return L;
}

/**
 * A joined side by its corners: the two corner targets (global particles) and their distance in the
 * piece's own layout. Null without sides or corners.
 */
function sideCorners(net: Network, piece: number, side: number | undefined): { ends: [number[], number[]]; ref: number } | null {
  const pn = net.project!.nets[piece];
  const o = pn?.net.outline;
  if (!pn || !o || !pn.corners || side === undefined || side < 1 || side > pn.corners.length) return null;
  const c0 = pn.corners[side - 1].local, c1 = pn.corners[side % pn.corners.length].local;
  const q0 = cornerPoint(o.qx, o.qy, c0), q1 = cornerPoint(o.qx, o.qy, c1);
  const tg = (ls: number[]) => ls.map((l) => pn.toGlobal[l]);
  return { ends: [tg(c0), tg(c1)], ref: Math.hypot(q0[0] - q1[0], q0[1] - q1[1]) };
}

function sideSpan(X: ArrayLike<number>, ends: [number[], number[]]): number {
  const m = (ids: number[]): V3 => [npMean(ids.map((i) => X[3 * i])), npMean(ids.map((i) => X[3 * i + 1])), npMean(ids.map((i) => X[3 * i + 2]))];
  return d3(m(ends[0]), m(ends[1]));
}

/** Each piece's own flat reference layout (embedding.ts; NaN where a node is not drawn), solved once. */
const FLAT = new WeakMap<Network, Float64Array>();
function flatLayout(net: Network): Float64Array {
  let P = FLAT.get(net);
  if (!P) FLAT.set(net, (P = referenceEmbedding(net).P));
  return P;
}

/**
 * Where the particle i stands in its piece's own flat reference layout. A stitch the piece alone does
 * not have (a slip stitch made into the neighbour) stands at the stitch made before it in its round.
 */
function flatPoint(net: Network, i: number): [number, number] | null {
  const pr = net.project!, nodes = net.graph.nodes;
  const pn = pr.nets[pr.pieceOf[i]];
  if (!pn) return null;
  const P = flatLayout(pn.net);
  const local = (p: number) => { const l = pn.view.local.get(p); return l !== undefined && !Number.isNaN(P[2 * l]) ? l : -1; };
  let l = local(i);
  for (let p = i - 1; l < 0 && i < net.nNodes && p >= 0 && nodes[p].round === nodes[i].round; p--) l = local(p);
  return l < 0 ? null : [P[2 * l], P[2 * l + 1]];
}

/** Two stitches of one round with nothing worked between them. */
function nextTo(net: Network, a: number, b: number): boolean {
  const nodes = net.graph.nodes;
  return Math.abs(a - b) === 1 && a < net.nNodes && b < net.nNodes && nodes[a].round === nodes[b].round;
}

/**
 * Reference path along an edge's particles: the distances between them in their piece's own flat
 * layout. Consecutive join points need not be neighbours (joined at loops they are a side apart). Two
 * stitches made one after the other are a stitch width apart whatever shape the piece takes: a tube or
 * a ball has no true flat layout, which would draw its rounds too long. Widths also stand in where the
 * layout does not draw a stitch.
 */
function refPath(net: Network, edge: number[]): number {
  const pr = net.project!;
  let L = 0;
  for (let k = 1; k < edge.length; k++) {
    const a = edge[k - 1], b = edge[k];
    if (nextTo(net, a, b)) { L += 0.5 * (net.width[a] + net.width[b]); continue; }
    const pn = pr.nets[pr.pieceOf[a]];
    const o = pn?.net.outline;
    const la = pn?.view.local.get(a), lb = pn?.view.local.get(b);
    if (o && la !== undefined && lb !== undefined && o.has[la] && o.has[lb]) { L += Math.hypot(o.qx[la] - o.qx[lb], o.qy[la] - o.qy[lb]); continue; }
    const p = flatPoint(net, a), q = flatPoint(net, b);
    L += p && q ? Math.hypot(p[0] - q[0], p[1] - q[1]) : 0.5 * (net.width[a] + net.width[b]);
  }
  return L;
}

function path(X: ArrayLike<number>, edge: number[]): number {
  let L = 0;
  for (let k = 1; k < edge.length; k++) L += d3(get(X, edge[k - 1]), get(X, edge[k]));
  return L;
}

function span(X: ArrayLike<number>, edge: number[]): number {
  return edge.length < 2 ? 0 : d3(get(X, edge[0]), get(X, edge[edge.length - 1]));
}

export function joinReport(net: Network, X: ArrayLike<number>, J: ProjectJoin): JoinReport {
  const pr = net.project!;
  const g = net.graph;
  const wbar = npMean(Array.from(net.width));
  // gap
  const gaps: number[] = [];
  if (J.seam < 0) {
    for (const i of J.nodes) {
      for (let s = 0; s < net.m; s++) {
        const a = net.I[s], b = net.J[s];
        if (net.kind[s] !== 1 || (a !== i && b !== i)) continue;
        const p = a === i ? b : a;
        if (p >= net.nNodes || pr.pieceOf[p] === pr.pieceOf[i]) continue;
        gaps.push(Math.max(0, d3(get(X, i), get(X, p)) - net.L[s]));
      }
    }
  } else {
    // seams: the two edges' distance beyond the seam stitch's base tie (N14)
    for (const i of J.nodes) { const A = net.anchors[i]; if (A.length >= 2) gaps.push(Math.max(0, d3(get(X, A[0]), get(X, A[1])) - seamBase(net, i))); }
  }
  const gap = gaps.length ? npMean(gaps) / wbar : 0;
  // the plane of the two pieces
  const ids: number[] = [];
  for (const P of [pr.pieces[J.a], pr.pieces[J.b]]) for (let i = P.firstNode; i >= 0 && i <= P.lastNode; i++) ids.push(i);
  const c: V3 = [npMean(ids.map((i) => X[3 * i])), npMean(ids.map((i) => X[3 * i + 1])), npMean(ids.map((i) => X[3 * i + 2]))];
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const i of ids) { const d = [X[3 * i] - c[0], X[3 * i + 1] - c[1], X[3 * i + 2] - c[2]]; for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += d[a] * d[b]; }
  const nv = eigSym3(C).vectors[0];
  const z = (i: number) => (X[3 * i] - c[0]) * nv[0] + (X[3 * i + 1] - c[1]) * nv[1] + (X[3 * i + 2] - c[2]) * nv[2];
  const res: number[] = [];
  for (const e of [J.edgeA, J.edgeB]) {
    if (e.length < 3) continue;
    const t: number[] = [0];
    for (let k = 1; k < e.length; k++) t.push(t[k - 1] + d3(get(X, e[k - 1]), get(X, e[k])));
    res.push(...detrend2(t, e.map(z)));
  }
  const wave = res.length ? Math.sqrt(res.reduce((s, v) => s + v * v, 0) / res.length) / wbar : 0;
  // both sides by their corners when both pieces have them, else both by the join's end points
  const ca0 = sideCorners(net, J.a, J.sideA), cb0 = sideCorners(net, J.b, J.sideB);
  const ca = ca0 && cb0 ? ca0 : null, cb = ca0 && cb0 ? cb0 : null;
  const ra = ca ? ca.ref : refPath(net, J.edgeA), rb = cb ? cb.ref : refPath(net, J.edgeB);
  const ma = ca ? sideSpan(X, ca.ends) : path(X, J.edgeA), mb = cb ? sideSpan(X, cb.ends) : path(X, J.edgeB);
  const sa = ra > 0 ? ma / ra - 1 : 0, sb = rb > 0 ? mb / rb - 1 : 0;
  // a join forces its two sides to one length: a mismatch shows as the difference of their strains
  // (the longer side gathered, the shorter stretched); both sides moving together is the pieces' own
  const strain = Math.abs(sa - sb);
  const mismatch = rb > 0 ? ra / rb - 1 : 0;
  const verdict: JoinVerdict = gap > JOIN_TAU.gap ? 'gapes' : wave > JOIN_TAU.wave || strain > JOIN_TAU.strain ? 'puckers' : 'flat';
  const na = pr.pieces[J.a].name, nb = pr.pieces[J.b].name;
  const what = J.seam >= 0 ? 'Seam' : 'Join';
  const longer = mismatch >= 0 ? na : nb;
  const pct = Math.round(Math.abs(mismatch) * 100);
  // by the join points the two paths can differ by a chain at each corner: a side is called longer only
  // when the strain, not the wave, is over its limit
  const byLength = pct >= 2 && (!!ca || strain > JOIN_TAU.strain);
  const onePoint = !(ca && cb) && (J.edgeA.length < 2 || J.edgeB.length < 2);
  const msg = verdict === 'flat' ? (onePoint ? 'held at one point, so its length is not tested' : 'lies flat')
    : verdict === 'puckers' ? (byLength ? `puckers: ${longer}'s side is ${pct} % longer` : 'puckers along the join')
      : `gapes: the edges are held ${(gap * wbar).toFixed(1)} mm apart`;
  void g;
  return {
    a: J.a, b: J.b, seam: J.seam, method: J.method, sideA: J.sideA, sideB: J.sideB, verdict, gap, wave, strain, mismatch, ...(onePoint ? { onePoint } : {}),
    message: `${what} ${na} – ${nb}: ${msg}`, nodes: J.nodes, edgeA: J.edgeA, edgeB: J.edgeB,
  };
}

/**
 * The report of a project in the relaxed state X. `rested` (P12, rest.ts `restOnTable`): the same
 * state laid on a table — when given, each piece's class is judged on it (a joined assembly lies on
 * something; a motif rippled about its free join lines at no energy cost lies down there), while
 * the joins, the border and the whole assembly keep the free state's verdicts.
 */
export function projectReport(net: Network, X: ArrayLike<number>, cfg: SimConfig = defaultConfig, rested?: ArrayLike<number>): ProjectReport | null {
  const pr = net.project;
  if (!pr) return null;
  const g = net.graph;
  const pieces: PieceShape[] = [];
  const Xp = rested ?? X;
  for (const P of pr.pieces) {
    if (P.firstNode < 0) continue;
    const ids: number[] = [];
    for (let i = P.firstNode; i <= P.lastNode; i++) if (!Number.isNaN(Xp[3 * i])) ids.push(i);
    if (!ids.length) continue;
    const pca = P.role !== 'piece' || g.rounds.slice(P.firstRound, P.lastRound + 1).some((r) => r.kind === 'row');
    pieces.push({ piece: P.id, name: P.name, role: P.role, metric: nodesMetric(net, Xp, ids, pca, cfg) });
  }
  const joins = pr.joins.filter((J) => J.nodes.every((i) => !Number.isNaN(X[3 * i]))).map((J) => joinReport(net, X, J));
  const border = net.outline && pr.border >= 0 && !Number.isNaN(X[3 * pr.pieces[pr.border].lastNode]) ? regionShape(net, X) : null;
  const all: number[] = [];
  for (let i = 0; i < net.nNodes; i++) if (!Number.isNaN(X[3 * i])) all.push(i);
  const assembly = nodesMetric(net, X, all, true, cfg);
  const overall = pieces.every((p) => p.metric.class === 'flat') && joins.every((j) => j.verdict === 'flat') && (!border || border.overall === 'flat') ? 'flat' : 'not flat';
  return { pieces, joins, border, assembly, overall };
}
