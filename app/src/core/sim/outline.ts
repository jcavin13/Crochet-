/**
 * Planar reference layouts for pieces with corners (lab/SPEC_NOTES.md N8–N10, P9): rows, the
 * border rounds worked around them (notation.md 3.9), and polygons worked from the centre with
 * their increases concentrated at the corners (granny squares, mitred squares, hexagons, …).
 * A line-by-line port of `lab/src/crolab/outline.py`.
 *
 * N1's reference cells assume a round is a circle round a centre. A row piece has no centre: its
 * rows are straight open courses, its border rounds run round a rectangle with four corners, and a
 * square from the centre has straight sides. For these the reference geometry is an explicit flat
 * layout Q (one 2D point per node), like the spine layouts of N5:
 *
 *  * Foundation span (the chains under the first row): one straight course whose length is the
 *    first row's (the chain stretches to the row it carries), y = 0.
 *  * Rows: straight courses one above the other, x by the row's own course coordinate in a global
 *    frame (the direction flips with every turned row; the offset aligns the row with the row
 *    below on average, as N1 does for open courses), y = base of the row + the stitch's height.
 *  * Outline rounds (border rounds, polygon rounds): the reference curve of round k is the mitred
 *    offset of round k−1's (the body rectangle for a border; a regular n-gon for the round under
 *    the first polygon round) by the round's mean height. Its corner groups (the stitches worked
 *    into a corner) are mapped, by their own course coordinate, onto the corner section — the
 *    corner entry's share projected outward plus the corner's fan of length 2·h·tan(θ/2) — and the
 *    stitches between two corners onto the straight section between the two corner sections. So a
 *    side with the right number of stitches and corners with the right increases lie exactly in
 *    the reference; a side with too many stitches is squeezed into its section (the stitches'
 *    course springs are longer than the room they have: the edge waves), too few are stretched
 *    over it (it puckers), missing corner increases stretch the corner (it cups).
 *
 * The polygon is mitred, not rounded: a flat n-gon's perimeter grows 2·n·h·tan(π/n) per round of
 * height h (8h for a square), which is what real granny squares do and what the blanket studio's
 * polygon check (core/blanket/checks.ts) assumes; a rounded offset (2πh) would call every flat
 * granny square 27 % over at the corners.
 */
import type { Anchor, Graph } from '../graph';
import { borderLists, type Entry } from '../graph/targets';
import { cornerGroups, detectPolygon, starPolygon } from '../flatness/corners';
import { closedLoops, midRingCovers, midRingStalks } from '../flatness/midring';
import { dcos, dsin, npMean } from './detmath';
import { c2cPositions, c2cTilesSim, type C2CNet } from './c2c';

export type OutlineKind = 'foundation' | 'row' | 'border' | 'polygon' | 'polybase' | 'halfbase' | 'half';
type P2 = [number, number];

/** Convex polygon with arc-length parametrisation from vertex 0. */
export interface Poly {
  V: P2[];
  L: number[];
  cum: number[];
  P: number;
  t: P2[];
  n: P2[];
  /** orientation: +1 counter-clockwise (positive area), −1 clockwise */
  sgn: number;
}

export interface OutlineCorner { key: string; vertex: number; nodes: number[] }

/** One outline round (border or polygon round). */
export interface OutlineCourse {
  round: number;
  kind: 'border' | 'polygon';
  /** reference curve of the round (mean height) */
  poly: Poly;
  /** +1: the round runs with increasing arc-length, −1 against it */
  dir: number;
  h: number;
  corners: OutlineCorner[];
  /** the round's nodes in working order, starting at the first corner's core */
  order: number[];
  /** segments in working order: corner group q then the side after it (own and section lengths, mm) */
  segments: { region: 2 | 3; index: number; own: number; len: number }[];
}

export interface Outline {
  /** corner-to-corner tiles under a border (N23): their nodes' places on the grid the border was laid round */
  tiles?: Map<number, P2>;
  /** reference position per node (NaN where none) */
  qx: Float64Array;
  qy: Float64Array;
  has: Uint8Array;
  /** course contribution per node in the outline courses (mm) */
  c: Float64Array;
  /** arc-length of the node on its round's reference curve (outline rounds; NaN otherwise) */
  S: Float64Array;
  /** per round: its part in the layout (null: none) */
  roundKind: (OutlineKind | null)[];
  courses: Map<number, OutlineCourse>;
  /** region per node: 0 none, 1 body, 2 side, 3 corner; index = edge / vertex of the polygon */
  region: Uint8Array;
  regionIndex: Int16Array;
  /** the body rectangle of a row piece (O_0), null for polygon pieces */
  body: Poly | null;
  /** the n-gon of the base round of a polygon piece (centred at the origin), null otherwise */
  base: Poly | null;
  /** number of corners of the outline courses (0: rows only) */
  K: number;
  /** foundation span (chains under the first row) */
  span: number[];
  /**
   * Turning-chain columns: per turning chain in a run between two laid-out nodes, the factor its
   * run's course springs are scaled by so that the run is a straight column between them (0: none).
   */
  colScale: Float64Array;
  /**
   * Compliance factor per node of an outline round (N9): the course rest lengths of its segment
   * (side run or corner group) are its stitch widths × this; 1 elsewhere. See `segLam`.
   */
  lam: Float64Array;
  /**
   * A row's mid rings covered with stitches only (N30): the cover in working order, the radius R of the
   * circle its tops are drawn on, and the part f of their widths its stitches have there (1: they fit).
   */
  rings?: { cover: number[]; R: number; f: number }[];
  /** A mitred frame (`evenMitre`): how far each node stands out from its side's inner line (N41: the edge's scallops are found by it). */
  rise?: Float64Array;
  /** … and its last row's nodes on a mitre: the frame's corners. */
  mitre?: number[];
  /**
   * N54: a strip that closes into a frame, its two ends side by side at the last corner: the pairs of nodes that meet there and
   * how far apart they are when the ends touch. The seam is not in the pattern: the blocked view draws it and says so.
   */
  sewn?: { a: number; b: number; gap: number }[];
}

/** a ring's cover packs to this part of its stitch widths and no further (`flatness.pack_min`, R3) */
export const RING_PACK_MIN = 0.6;

// ---------------------------------------------------------------------------------------------
// small geometry
// ---------------------------------------------------------------------------------------------
const hyp2 = (x: number, y: number) => Math.sqrt(x * x + y * y);
const mod = (x: number, P: number) => x - P * Math.floor(x / P);
/** x wrapped into (−P/2, P/2]. */
const wrapc = (x: number, P: number) => x - P * Math.floor(x / P + 0.5);

export function makePoly(V: P2[]): Poly {
  const K = V.length;
  let A2 = 0;
  for (let j = 0; j < K; j++) { const a = V[j], b = V[(j + 1) % K]; A2 += a[0] * b[1] - a[1] * b[0]; }
  const L: number[] = [], cum: number[] = [], t: P2[] = [], n: P2[] = [];
  let s = 0;
  for (let j = 0; j < K; j++) {
    const a = V[j], b = V[(j + 1) % K];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l = hyp2(dx, dy);
    L.push(l); cum.push(s); s += l;
    const tj: P2 = l > 0 ? [dx / l, dy / l] : [1, 0];
    t.push(tj);
    n.push(A2 > 0 ? [tj[1], -tj[0]] : [-tj[1], tj[0]]);
  }
  return { V, L, cum, P: s, t, n, sgn: A2 > 0 ? 1 : -1 };
}

/** S taken into [0, P). */
function norm(poly: Poly, S: number): number {
  let s = mod(S, poly.P);
  if (!(s < poly.P)) s = 0;
  if (s < 0) s = 0;
  return s;
}

/** Edge index containing arc-length S (cum_j ≤ S < cum_j + L_j), S taken into [0, P). */
function edgeAt(poly: Poly, S: number): number {
  const s = norm(poly, S);
  let j = poly.V.length - 1;
  for (let q = 0; q < poly.V.length; q++) if (s < poly.cum[q] + poly.L[q]) { j = q; break; }
  return j;
}

export function pointAt(poly: Poly, S: number): P2 {
  const s = norm(poly, S);
  const j = edgeAt(poly, s);
  const u = Math.min(Math.max(s - poly.cum[j], 0), poly.L[j]);
  return [poly.V[j][0] + poly.t[j][0] * u, poly.V[j][1] + poly.t[j][1] * u];
}

function normalAt(poly: Poly, S: number): P2 { return poly.n[edgeAt(poly, S)]; }

/** Closest boundary point's arc-length (first edge on ties). */
export function locate(poly: Poly, p: P2): number {
  let best = Infinity, S = 0;
  for (let j = 0; j < poly.V.length; j++) {
    const v = poly.V[j];
    let u = (p[0] - v[0]) * poly.t[j][0] + (p[1] - v[1]) * poly.t[j][1];
    u = Math.min(Math.max(u, 0), poly.L[j]);
    const d = hyp2(p[0] - v[0] - poly.t[j][0] * u, p[1] - v[1] - poly.t[j][1] * u);
    if (d < best - 1e-12) { best = d; S = poly.cum[j] + u; }
  }
  return S;
}

/**
 * Corner extension e_j = h·tan(θ_j/2) at every vertex (θ_j = turning angle at vertex j); negative
 * at an inward (reflex) vertex of an assembly's outline (SPEC_NOTES N13), where the offset edges
 * are shorter. A convex polygon (every single piece) has the same values as before.
 */
function extensions(poly: Poly, h: number): number[] {
  const K = poly.V.length;
  const e: number[] = [];
  for (let j = 0; j < K; j++) {
    const a = poly.t[(j + K - 1) % K], b = poly.t[j];
    const c0 = a[0] * b[1] - a[1] * b[0];
    const cr = c0 * poly.sgn < 0 ? -Math.abs(c0) : Math.abs(c0);
    const dt = a[0] * b[0] + a[1] * b[1];
    e.push(1 + dt > 1e-12 ? (h * cr) / (1 + dt) : 0);
  }
  return e;
}

/** Mitred outward offset by h. Returns the new polygon and the extensions. */
export function offsetPoly(poly: Poly, h: number): { poly: Poly; e: number[] } {
  const K = poly.V.length;
  const V: P2[] = [];
  for (let j = 0; j < K; j++) {
    const a = poly.n[(j + K - 1) % K], b = poly.n[j];
    const d = 1 + a[0] * b[0] + a[1] * b[1];
    V.push([poly.V[j][0] + (h * (a[0] + b[0])) / d, poly.V[j][1] + (h * (a[1] + b[1])) / d]);
  }
  return { poly: makePoly(V), e: extensions(poly, h) };
}

/**
 * Arc-length S on `old` → arc-length on its offset `neu` (extensions e): the point moves along
 * the outward normal of its edge. A point exactly at a vertex belongs to the edge after it
 * (`end` false) or before it (`end` true).
 */
function project(old: Poly, neu: Poly, e: number[], S: number, end: boolean): number {
  const K = old.V.length;
  const s = norm(old, S);
  let j = edgeAt(old, s);
  let u = s - old.cum[j];
  if (end && u < 1e-9 * Math.max(1, old.P)) { j = (j + K - 1) % K; u = old.L[j]; }
  return neu.cum[j] + e[j] + u;
}

// ---------------------------------------------------------------------------------------------
// graph helpers
// ---------------------------------------------------------------------------------------------
const NON_COUNTING = new Set(['ch', 'slst', 'picot']);
/** N8d: a fan of this many stitches or more in one stitch of a piece's last row is a rounded scallop */
export const EDGE_FAN = 5;
function counts(g: Graph, i: number): boolean {
  const n = g.nodes[i];
  if (n.countsAs) return true;
  if (n.role === 'tch') return false;
  return !NON_COUNTING.has(n.type);
}
export const keyOf = (a: Anchor): string => ('space' in a ? `s${a.space}` : a.part ? `n${a.node}:${a.part}` : `n${a.node}`);
export function entryKey(e: Entry): string {
  if (e.kind === 'space') return `s${e.space}`;
  if (e.kind === 'rowEnd') return `n${e.node}:side`;
  if (e.kind === 'base') return `n${e.node}:base`;
  return `n${e.node}`;
}
function roundIds(g: Graph, r: number): number[] {
  const R = g.rounds[r];
  const out: number[] = [];
  if (R.first >= 0) for (let i = R.first; i <= R.last; i++) out.push(i);
  return out;
}

/** Minimal cyclic arc (positions in 0..m−1) covering the sorted positions `pos`. */
function cyclicArc(pos: number[], m: number): [number, number] {
  if (pos.length === 1) return [pos[0], pos[0]];
  let gapAt = pos.length - 1, gap = pos[0] + m - pos[pos.length - 1];
  for (let q = 0; q + 1 < pos.length; q++) {
    const d = pos[q + 1] - pos[q];
    if (d > gap) { gap = d; gapAt = q; }
  }
  return [pos[(gapAt + 1) % pos.length], pos[gapAt]];
}


/** Share of a corner entry on the previous curve: a node's own share, or the union of a space's chains'. */
function entryShare(g: Graph, key: string, sh: Map<number, Share>, P: number): Share | null {
  if (key.startsWith('s')) {
    const xs = g.spaces[Number(key.slice(1))].chains.filter((ch) => sh.has(ch)).map((ch) => sh.get(ch)!);
    if (!xs.length) return null;
    const ref = xs[0].lo;
    let lo = ref, hi = xs[0].hi;
    for (const x of xs.slice(1)) {
      const a = ref + wrapc(x.lo - ref, P);
      lo = Math.min(lo, a);
      hi = Math.max(hi, a + (x.hi - x.lo));
    }
    return { lo, hi };
  }
  return sh.get(Number(key.slice(1).split(':')[0])) ?? null;
}

// ---------------------------------------------------------------------------------------------
// build
// ---------------------------------------------------------------------------------------------
export interface Share { lo: number; hi: number }
export interface Acc { A: number; B: number; R: number }

/**
 * Layout rules newer than `buildNetwork`'s `version: 1` (decision 55): round 11's mitred sides laid
 * mitre to mitre (`evenSides`), crosswise short-row wedges turned (`wedges`) and a side fan with a
 * row worked round it laid as two arcs (`roundFans`). Omitted: off.
 */
export interface OutlineOptions { evenSides?: boolean; wedges?: boolean; roundFans?: boolean; spread?: boolean; narrow?: boolean; c2c?: C2CNet | null }

export function buildOutline(g: Graph, wEff: ArrayLike<number>, w: ArrayLike<number>, h: ArrayLike<number>, chainNominal: number, tol: number, opts: OutlineOptions = {}): Outline | null {
  const out = buildLayout(g, wEff, w, h, chainNominal, tol, opts);
  if (out) tchColumns(g, out, w, h);
  return out;
}

/**
 * Joining slip stitches (N9): a slip stitch of an outline round worked into a laid-out stitch of
 * its own round (the `join`) lies on that stitch, its own height away from it towards the node
 * before it (no reference cells: it is not a stitch-counting node; region none).
 *
 * Turning-chain columns (N8): a maximal run of turning chains (not counting) whose neighbours a
 * (before) and b (after) both have reference positions, b in a's round or the next, is a straight
 * column from a to b: its chains get reference positions evenly along it by course rest length, and
 * the run's course springs (a → first chain … last chain → b) are scaled by |Q_b − Q_a| / (their
 * summed width rest lengths). Without it, the 15.6 mm of yarn of a dc row's `ch 3` over a 12.35 mm
 * row bulges out of the fabric at every row end.
 */
/**
 * Yarn neighbours for `tchColumns` on a project graph (SPEC_NOTES N11: no yarn across pieces), and
 * the nodes it may lay out (a project's border). Omitted: i − 1 / i + 1 and every node, as before.
 */
export interface YarnLinks { prev: (i: number) => number | undefined; next: (i: number) => number | undefined; only?: (i: number) => boolean }

export function tchColumns(g: Graph, out: Outline, w: ArrayLike<number>, h: ArrayLike<number>, yarn?: YarnLinks) {
  const n = g.nodes.length;
  const prevOf = (i: number): number => (yarn ? yarn.prev(i) ?? -1 : i - 1);
  const nextOf = (i: number): number => (yarn ? yarn.next(i) ?? n : i + 1);
  const only = yarn?.only;
  // a joining slip stitch of an outline round lies on the stitch it is worked into
  for (let i = 0; i < n; i++) {
    const nd = g.nodes[i];
    const k = out.roundKind[nd.round];
    if (only && !only(i)) continue;
    if (nd.type !== 'slst' || out.has[i] || !(k === 'border' || k === 'polygon') || nd.into.length !== 1) continue;
    const a = nd.into[0];
    if (!('node' in a) || a.part || !out.has[a.node] || g.nodes[a.node].round !== nd.round) continue;
    // on the stitch it joins, its height away towards the stitch before it
    let ux = 0, uy = 0;
    const ip = prevOf(i);
    if (ip >= 0 && out.has[ip]) {
      const dx = out.qx[ip] - out.qx[a.node], dy = out.qy[ip] - out.qy[a.node];
      const dd = hyp2(dx, dy);
      if (dd > 0) { const f = Math.min(h[i], dd) / dd; ux = f * dx; uy = f * dy; }
    }
    out.qx[i] = out.qx[a.node] + ux; out.qy[i] = out.qy[a.node] + uy; out.has[i] = 1;
  }
  const tch = (i: number) => g.nodes[i].type === 'ch' && g.nodes[i].role === 'tch' && !g.nodes[i].countsAs;
  let i = 0;
  while (i < n) {
    if (!tch(i) || (only && !only(i))) { i++; continue; }
    let j = i;
    while (j + 1 < n && tch(j + 1) && nextOf(j) === j + 1) j++;
    const a = prevOf(i), b = nextOf(j);
    if (a >= 0 && b < n && out.has[a] && out.has[b] && !out.has[i] && g.nodes[b].round >= g.nodes[a].round && g.nodes[b].round <= g.nodes[a].round + 1) {
      const D = hyp2(out.qx[b] - out.qx[a], out.qy[b] - out.qy[a]);
      let S = 0;
      for (let q = a; q < b; q++) S += 0.5 * (w[q] + w[q + 1]);
      if (S > 0) {
        const f = D / S;
        let cum = 0;
        for (let q = i; q <= j; q++) {
          cum += 0.5 * (w[q - 1] + w[q]);
          const t = cum / S;
          out.qx[q] = out.qx[a] + t * (out.qx[b] - out.qx[a]);
          out.qy[q] = out.qy[a] + t * (out.qy[b] - out.qy[a]);
          out.has[q] = 1;
          out.colScale[q] = f;
          out.region[q] = out.region[a] === 1 || out.region[b] === 1 ? 1 : 0;
        }
      }
    }
    i = j + 1;
  }
}

/** An outline with no layout yet (n nodes, nR rounds). */
export function emptyOutline(n: number, nR: number): Outline {
  return {
    qx: new Float64Array(n).fill(NaN), qy: new Float64Array(n).fill(NaN), has: new Uint8Array(n), c: new Float64Array(n),
    S: new Float64Array(n).fill(NaN), roundKind: new Array(nR).fill(null), courses: new Map(), region: new Uint8Array(n),
    regionIndex: new Int16Array(n).fill(-1), body: null, base: null, K: 0, span: [], colScale: new Float64Array(n), lam: new Float64Array(n).fill(1),
  };
}

/**
 * A circular arc of length L from A to B bulging away from the rows below (+y; a vertical chord: +x):
 * its radius, and the point at fraction t of the way along it from A, at radius `rad` from its
 * centre. L / d = (θ/2) / sin(θ/2) for its angle θ in (0, 2π) (80 bisection steps); A = B: a circle
 * standing on A; L ≤ d: (nearly) the straight chord.
 */
export function arcFrame(ax: number, ay: number, bx: number, by: number, L: number): { R: number; at: (t: number, rad: number) => readonly [number, number] } {
  const d = hyp2(bx - ax, by - ay);
  const mx = 0.5 * (ax + bx), my = 0.5 * (ay + by);
  let th = 2 * Math.PI - 1e-6;
  if (d > 1e-9 && L > d) {
    let lo = 1e-9, hi = 2 * Math.PI - 1e-9;
    for (let it = 0; it < 80; it++) { const m = 0.5 * (lo + hi); if (m / 2 / dsin(m / 2) < L / d) lo = m; else hi = m; }
    th = 0.5 * (lo + hi);
  } else if (d > 1e-9) th = 1e-6;
  const R = L / th;
  let nx = d > 1e-9 ? -(by - ay) / d : 0, ny = d > 1e-9 ? (bx - ax) / d : 1;
  if (ny < 0 || (ny === 0 && nx < 0)) { nx = -nx; ny = -ny; }
  const ox = mx - nx * R * dcos(th / 2), oy = my - ny * R * dcos(th / 2);
  const pa = Math.atan2(ay - oy, ax - ox);
  const mid = Math.atan2(ny, nx);
  const wrap = (x: number) => x - 2 * Math.PI * Math.floor(x / (2 * Math.PI) + 0.5);
  const sg = wrap(mid - pa) >= 0 ? 1 : -1;
  return { R, at: (t: number, rad: number) => [ox + rad * dcos(pa + sg * th * t), oy + rad * dsin(pa + sg * th * t)] as const };
}

/** A chain loop of course length L from A to B standing away from the rows below (+y): the arc of
 * `arcFrame` while that is at most a half circle on AB; a longer one rises as a hairpin, two straight
 * legs drawing in from A and B to a half circle half AB wide over them, so that it keeps between A
 * and B instead of swelling over its neighbours (and two loops from one stitch part at their feet).
 * `at(t)` is the point at fraction t of its length. */
export function loopFrame(ax: number, ay: number, bx: number, by: number, L: number): (t: number) => readonly [number, number] {
  const d = hyp2(bx - ax, by - ay);
  if (!(d > 1e-9) || L <= 0.5 * Math.PI * d) { const { R, at } = arcFrame(ax, ay, bx, by, L); return (t) => at(t, R); }
  const ux = (bx - ax) / d, uy = (by - ay) / d;
  let nx = -uy, ny = ux;
  if (ny < 0 || (Math.abs(ny) < 1e-12 && nx < 0)) { nx = -nx; ny = -ny; }
  const r = 0.25 * d, leg = 0.5 * (L - Math.PI * r);
  const H = Math.sqrt(Math.max(0, leg * leg - (0.5 * d - r) ** 2));
  const mx = 0.5 * (ax + bx), my = 0.5 * (ay + by);
  // the legs' tops, the half circle's ends
  const a2x = mx - ux * r + nx * H, a2y = my - uy * r + ny * H;
  const b2x = mx + ux * r + nx * H, b2y = my + uy * r + ny * H;
  const cx = mx + nx * H, cy = my + ny * H;
  const pa = Math.atan2(a2y - cy, a2x - cx), sg = ux * ny - uy * nx > 0 ? -1 : 1;
  return (t) => {
    const u = t * L;
    if (u <= leg) { const f = u / leg; return [ax + f * (a2x - ax), ay + f * (a2y - ay)]; }
    if (u >= L - leg) { const f = (L - u) / leg; return [bx + f * (b2x - bx), by + f * (b2y - by)]; }
    const th = pa + sg * ((u - leg) / r);
    return [cx + r * dcos(th), cy + r * dsin(th)];
  };
}

function buildLayout(g: Graph, wEff: ArrayLike<number>, w: ArrayLike<number>, h: ArrayLike<number>, chainNominal: number, tol: number, opts: OutlineOptions): Outline | null {
  const n = g.nodes.length, nR = g.rounds.length;
  const out = emptyOutline(n, nR);
  // course contributions: counting nodes w_X, chains of a chain space of their round chain_nominal·w_ch
  const chsp = new Map<number, number>();
  for (const s of g.spaces) if (s.kind === 'chsp') for (const ch of s.chains) chsp.set(ch, s.round);
  // (notation 3.13 N1) a ring made in the middle of a row stands on the row where its first chain is
  // made: its chains take its diameter of the row (drawn round it after the row, `midRings` below)
  // made: its chains take its diameter of the row, and the chains it stands on (its stem, and the
  // chains back down after its cover) none but their feet (drawn after the row, `midRings` below)
  const midRing = new Map<number, number[]>();
  for (const s of g.spaces) if (s.kind === 'ring' && s.mid && s.chains.length) for (const ch of s.chains) midRing.set(ch, s.chains);
  const stalk = midRingStalks(g);
  // … and so does a chain loop closed back on its row (`ch 7, sl st in 4th last sc`) and the nodes
  // that cover it in that row: they stand over the stitches the loop is closed over (`closedRowLoops`)
  const rowLoops = [...closedLoops(g).values()].filter((lp) => g.rounds[g.spaces[lp.space].round]?.kind === 'row');
  const onLoop = new Set<number>();
  for (const lp of rowLoops) { for (const c of g.spaces[lp.space].chains) onLoop.add(c); for (const v of lp.cover) onLoop.add(v); }
  // (round 9) the cover of a row's mid ring (`10 sc in ring`) goes round the ring, not along the row:
  // it takes no room on the row's line (as midRingStanding keeps a round's covers off its circle)
  const ringCover = new Set<number>();
  for (const [sid, cov] of midRingCovers(g)) if (g.rounds[g.spaces[sid].round]?.kind === 'row') for (const v of cov) ringCover.add(v);
  for (let i = 0; i < n; i++) {
    if (stalk.has(i) || onLoop.has(i) || ringCover.has(i)) continue;
    if (counts(g, i)) out.c[i] = wEff[i];
    else if (chsp.get(i) === g.nodes[i].round) out.c[i] = chainNominal * w[i];
    else if (midRing.has(i)) out.c[i] = w[i] / Math.PI;
    // a knot stitch's loop lies along its row at its drawn-out length where it fits (standingGaps)
    else if (g.nodes[i].tag === 'knot') out.c[i] = w[i];
  }
  const set = (i: number, x: number, y: number) => { out.qx[i] = x; out.qy[i] = y; out.has[i] = 1; };
  const hbar = (r: number) => {
    const st = roundIds(g, r).filter((i) => counts(g, i));
    return st.length ? npMean(st.map((i) => h[i])) : 0;
  };

  // a row's mid rings: each stands on its stem straight up from the row's line at its place (the
  // stem's chains their widths apart), a circle of its chains' length, its first chain at the top of
  // the stem and the others round it against the row's direction f (so that the stitches worked into
  // it in order, on an arc over it, are over the chains they are in); the chains after its cover run
  // straight from the stem's top back down to the node after them
  const midRings = (ids: number[], f: number) => {
    const done = new Set<number>();
    for (const i of ids) {
      const ch = midRing.get(i);
      if (!ch || done.has(ch[0]) || !ch.every((c) => out.has[c])) continue;
      done.add(ch[0]);
      let C = 0;
      for (const c of ch) C += w[c];
      const rr = C / (2 * Math.PI);
      const xm = npMean(ch.map((c) => out.qx[c])), y0 = npMean(ch.map((c) => out.qy[c]));
      const stem: number[] = [];
      for (let q = ch[0] - 1; stalk.has(q); q--) stem.unshift(q);
      let up = 0;
      for (const q of stem) { up += w[q]; set(q, xm, y0 + up - 0.5 * w[q]); out.region[q] = 1; }
      ch.forEach((c, j) => { const th = -0.5 * Math.PI - f * (2 * Math.PI * j) / ch.length; set(c, xm + rr * dcos(th), y0 + up + rr + rr * dsin(th)); });
      // the slip stitch closing it, into its first chain: just inside the ring there
      const z0 = ch[ch.length - 1] + 1;
      if (z0 < n && g.nodes[z0].type === 'slst' && g.nodes[z0].into.some((a) => 'node' in a && a.node === ch[0])) { set(z0, xm, y0 + up + 0.4 * rr); out.region[z0] = 1; }
      const sp = g.spaces.find((x) => x.chains[0] === ch[0])!;
      const cov = midRingCovers(g).get(sp.id) ?? [];
      // (round 9) its cover round it, half a stitch out, in working order the way its chains go
      const round = cov.filter((v) => v !== z0);
      // (N30) a cover of stitches only stands its full height out from the ring, where its tops have
      // the room of that circle; its course and bend springs follow it there (`applyOutline`)
      const plain = round.length >= 3 && round.every((v) => counts(g, v));
      round.forEach((v, k) => {
        const th = -0.5 * Math.PI - f * (2 * Math.PI * (k + 0.5)) / round.length, rc = rr + (plain ? 1 : 0.5) * h[v];
        set(v, xm + rc * dcos(th), y0 + up + rr + rc * dsin(th)); out.region[v] = 1;
      });
      if (plain) {
        let Ct = 0;
        for (const v of round) Ct += w[v];
        const R = rr + npMean(round.map((v) => h[v]));
        (out.rings ??= []).push({ cover: round, R, f: Math.min(1, Math.max(RING_PACK_MIN, (2 * Math.PI * R) / Ct)) });
      }
      const back: number[] = [];
      for (let q = (cov.length ? cov[cov.length - 1] : ch[ch.length - 1]) + 1; stalk.has(q); q++) back.push(q);
      const z = back.length ? back[back.length - 1] + 1 : -1;
      if (back.length && out.has[z]) {
        const x1 = out.qx[ch[0]], y1 = out.qy[ch[0]];
        back.forEach((q, k) => { const t = (k + 1) / (back.length + 1); set(q, x1 + t * (out.qx[z] - x1), y1 + t * (out.qy[z] - y1)); out.region[q] = 1; });
      }
    }
  };
  // a row's closed loops, in working order: each an arc of its chains' length from the node before
  // its first chain (A) back to the node it is closed on (B), bulging away from the rows below; its
  // closing slip stitch on B; its cover from B round an arc its stitches' height further out back to
  // A (in working order by width, a picot half its chains beyond the stitch before it, any other node
  // half that stitch's height out)
  const closedRowLoops = (r: number) => {
    for (const lp of rowLoops) {
      const sp = g.spaces[lp.space];
      if (sp.round !== r) continue;
      const a = sp.chains[0] - 1, b = lp.foot;
      if (!out.has[a] || !out.has[b]) continue;
      const ax = out.qx[a], ay = out.qy[a], bx = out.qx[b], by = out.qy[b];
      let L = 0;
      for (const c of sp.chains) L += w[c];
      L += 0.5 * (w[a] + w[sp.chains[sp.chains.length - 1]]);
      const { R, at } = arcFrame(ax, ay, bx, by, L);
      sp.chains.forEach((c, k) => { const [x, y] = at((k + 1) / (sp.chains.length + 1), R); set(c, x, y); out.region[c] = 1; });
      let W = 0;
      for (const v of lp.cover) W += w[v];
      let cum = 0, hLast = 0;
      for (const v of lp.cover) {
        const nd = g.nodes[v];
        const t = 1 - (W > 0 ? (cum + 0.5 * w[v]) / W : 0.5);
        cum += w[v];
        let rad: number;
        if (v === lp.cover[0]) { set(v, bx, by); out.region[v] = 1; continue; }
        if (counts(g, v)) { hLast = h[v]; rad = R + hLast; }
        else if (nd.type === 'picot') rad = R + hLast + 0.5 * (nd.chains ?? 3) * w[sp.chains[0]];
        else rad = R + 0.5 * hLast;
        const [x, y] = at(t, rad);
        set(v, x, y); out.region[v] = 1;
      }
    }
  };

  let shares: Map<number, Share> | null = null;   // node shares on the previous outline curve
  const acc = new Map<string, Acc>();             // cumulative compliance per side / corner
  let prev: Poly | null = null;
  let r0 = -1;   // first round handled as an outline round
  let K = 0;

  // ---------------- rows (N8) ----------------
  // a row piece: rows on a foundation round, or (N8a) a first row begun on its own chains ("Row 1:
  // ch 21, dc in 9th ch from hook, …"; not corner-to-corner tiles, N23): its chains up to the last
  // one worked into are the foundation, the rest of the round is Row 1
  const plainCh = (i: number) => g.nodes[i].type === 'ch' && !g.nodes[i].countsAs && !g.nodes[i].role;
  let own = -1;
  if (nR >= 1 && g.rounds[0].kind === 'row' && !g.pieces?.length && !c2cTilesSim(g)) {
    const ids0 = roundIds(g, 0);
    let hi0 = -1;
    for (const i of ids0) {
      if (plainCh(i)) continue;
      for (const a of g.nodes[i].into) if ('node' in a && !a.part && a.node < i && g.nodes[a.node].round === 0 && plainCh(a.node)) hi0 = Math.max(hi0, a.node);
    }
    if (hi0 >= 0 && ids0.every((i) => i > hi0 || plainCh(i)) && ids0.some((i) => i > hi0 && counts(g, i))) own = hi0;
  }
  const r1 = own >= 0 ? 0 : 1;
  const rowIds = (r: number) => (r === 0 && own >= 0 ? roundIds(g, 0).filter((i) => i > own) : roundIds(g, r));
  const rowPiece = own >= 0 || (nR >= 2 && g.rounds[0].kind === 'foundation' && g.rounds[1].kind === 'row');
  if (rowPiece) {
    let last = r1;
    while (last + 1 < nR && g.rounds[last + 1].kind === 'row') last++;
    // foundation span: the chains under the first row
    const worked: number[] = [];
    for (const i of rowIds(r1)) {
      const nd = g.nodes[i];
      if (nd.type === 'ch' && !nd.countsAs) continue;
      for (const a of nd.into) if ('node' in a && !a.part && g.nodes[a.node].round === 0 && g.nodes[a.node].type === 'ch' && !g.nodes[a.node].countsAs && (own < 0 || a.node <= own)) worked.push(a.node);
    }
    if (!worked.length) return null;
    // a chain space in a row sits over the stitches it skips: each of its chains takes the row's
    // mean stitch width (the blanket library's convention: a ch-1 sp in moss or mesh is a column)
    for (let r = r1; r <= last; r++) {
      const ids = rowIds(r);
      const st = ids.filter((i) => counts(g, i));
      if (!st.length) continue;
      const wr = npMean(st.map((i) => wEff[i]));
      for (const i of ids) if (!counts(g, i) && chsp.get(i) === r && !stalk.has(i) && !onLoop.has(i)) out.c[i] = wr;
    }
    const lo = Math.min(...worked), hi = Math.max(...worked);
    const span: number[] = [];
    for (let i = lo; i <= hi; i++) if (g.nodes[i].type === 'ch') span.push(i);
    // N8c: the non-counting nodes between two stitches of a row that hold chains of the row's own
    // chain spaces (`dc in next st, ch 7, dc in next st`; `ch 2, ch-5 picot, ch 2`) span what lies
    // between those stitches' legs in the row below, less half of each stitch. When that is shorter
    // than the chains themselves, the chains stand up as an arc between the two stitches instead of
    // lying along the row a stitch width each (N8's filet convention, kept where the chains fit:
    // `ch 2, sk 2`): they take only that room of the row (none for a loop between adjacent or the
    // same stitches), and after the row is laid out all those nodes are put on a loop of
    // their course length from the one stitch to the other (`loopFrame`). In the first row, whose
    // length sets the foundation's, only chains between stitches in the same or adjacent chains
    // (`firstRoom`); not in a row worked only into spaces (N8b).
    const standing = new Set<number>();
    const extra = new Map<number, number>();
    // (round 11) fans the next row goes round (`roundFans`): the first stitch of each, and each fan
    // stitch's base (the centre of its arc)
    const rounded = new Set<number>();
    const fanBase = new Map<number, P2>();
    // the first row's stitches: into the same or the next chain of what it is worked on (`(tr, ch 3,
    // tr) in next ch`), its chains between them span nothing; otherwise they are taken to fit
    const firstRoom = (p: number, q: number) => {
      const fa = (i: number) => g.nodes[i].into.find((a) => 'node' in a && !a.part && g.nodes[a.node].round === 0 && g.nodes[a.node].type === 'ch');
      const a = fa(p), b = fa(q);
      return a && b && 'node' in a && 'node' in b && Math.abs(a.node - b.node) <= 1 ? 0 : NaN;
    };
    const standingGaps = (ids: number[], r: number, first = false) => {
      const res: { p: number; q: number; nodes: number[] }[] = [];
      const ax = (i: number, viaSpace = false): P2 | null => {
        for (const a of g.nodes[i].into) if ('node' in a && !a.part && course.has(a.node) && out.has[a.node]) return [out.qx[a.node], out.qy[a.node]];
        // (round 10, knots only) a stitch into a chain space of the row below: the middle of its chains
        if (viaSpace) for (const a of g.nodes[i].into) {
          if (!('space' in a)) continue;
          const cs = (g.spaces[a.space]?.chains ?? []).filter((c) => course.has(c) && out.has[c]);
          if (cs.length) return [npMean(cs.map((c) => out.qx[c])), npMean(cs.map((c) => out.qy[c]))];
        }
        return null;
      };
      const pos = new Map(ids.map((i, k) => [i, k] as [number, number]));
      // a ring beside a stitch worked into a chain space (`sc in next ch-3 sp, ch 7, sl st in 6th ch from
      // hook, 10 sc in ring, ch 1, sc in next st`): the room between the nearest stitches either side that
      // are worked into stitches, less what the row's other nodes take of it, shared among the rings there
      const ringRoom = (kp: number, kq: number) => {
        const on = (k: number) => counts(g, ids[k]) && !ringCover.has(ids[k]) && !!ax(ids[k]);
        let a = kp, b = kq;
        while (a >= 0 && !on(a)) a--;
        while (b < ids.length && !on(b)) b++;
        if (a < 0 || b >= ids.length) return NaN;
        const xa = ax(ids[a])!, xb = ax(ids[b])!;
        let left = hyp2(xb[0] - xa[0], xb[1] - xa[1]) - 0.5 * (out.c[ids[a]] + out.c[ids[b]]), rings = 0;
        for (let k = a + 1; k < b; ) {
          // from one of the row's stitches to the next: with a ring between them it takes a share, else its own width
          let e = k, own = 0, has = false;
          while (e < b && (!counts(g, ids[e]) || ringCover.has(ids[e]))) { own += out.c[ids[e]]; if (midRing.has(ids[e])) has = true; e++; }
          if (has) rings++; else left -= own;
          if (e < b) left -= out.c[ids[e]];
          k = e + 1;
        }
        return rings ? left / rings : NaN;
      };
      // (N48) the chain in the middle of a V (`sk next st, (dc, ch 1, dc) in next st, sk next st`) has no room between its
      // legs, which stand in one stitch: it opens over what the V's neighbours leave free of the stitches skipped beside
      // it, half of that where the neighbour is a V too, and no further than its own width
      const vRoom = new Map<number, number>();
      if (opts.spread && !first) {
        const foot = (i: number) => { const a = g.nodes[i].into[0]; return g.nodes[i].into.length === 1 && a && 'node' in a && !a.part && course.has(a.node) && out.has[a.node] ? a.node : -1; };
        const grp: { a: number; st: number[]; ch: number[]; W: number }[] = [], gap: number[] = [];
        let run: number[] = [];
        for (const i of ids) {
          if (!counts(g, i) || ringCover.has(i)) { run.push(i); continue; }
          const a = foot(i), cur = grp[grp.length - 1];
          if (cur && a >= 0 && cur.a === a) { cur.st.push(i); cur.W += out.c[i]; cur.ch.push(...run); }
          else { grp.push({ a, st: [i], ch: [], W: out.c[i] }); let L = 0; for (const x of run) L += out.c[x]; gap.push(L); }
          run = [];
        }
        const own = (e: { ch: number[] }) => e.ch.length > 0 && e.ch.every((x) => chsp.get(x) === r && g.nodes[x].type === 'ch');
        const side = (k: number, j: number) => {
          const e = grp[k], f = grp[j];
          if (!f || f.a < 0) return 0;
          const free = hyp2(out.qx[f.a] - out.qx[e.a], out.qy[f.a] - out.qy[e.a]) - 0.5 * (e.W + f.W) - gap[Math.max(k, j)];
          return free * (own(f) ? 0.5 : 1);   // (less than nothing where the stitches beside it need its room)
        };
        grp.forEach((e, k) => { if (e.a >= 0 && own(e)) { let have = 0; for (const x of e.ch) have += out.c[x]; vRoom.set(e.a, Math.min(1, Math.max(0, side(k, k - 1) + side(k, k + 1)) / have)); } });
      }
      const halves: number[] = [];
      let p = -1;
      for (const i of ids) {
        // (a ring's covering stitches are on the ring, not the row: the gap is from stitch to stitch of the row)
        if (!counts(g, i) || ringCover.has(i)) continue;
        if (p >= 0) {
          const between = ids.slice(pos.get(p)! + 1, pos.get(i)!);
          // (round 10) a knot stitch's drawn-out loop is a chain of its row too: `sc, 2 knot sts, sk 3, sc`
          // stands as a loop between the stitches, not along the row at its drawn-out length
          const ch = between.filter((x) => chsp.get(x) === r || g.nodes[x].tag === 'knot');
      const room = first ? firstRoom(p, i) : (() => {
            const knots = between.some((x) => g.nodes[x].tag === 'knot');
            const xp = ax(p, knots), xq = ax(i, knots), a = g.nodes[i].into[0], v = a && 'node' in a && between.length ? vRoom.get(a.node) : undefined;
            if (v !== undefined && ch.length === between.length && g.nodes[p].into.some((b) => 'node' in b && 'node' in a && b.node === a.node)) { let L = 0; for (const x of ch) L += out.c[x]; return v * L; }
            if (!(xp && xq) && between.some((x) => midRing.has(x))) return ringRoom(pos.get(p)!, pos.get(i)!);
            return xp && xq ? hyp2(xq[0] - xp[0], xq[1] - xp[1]) - 0.5 * (out.c[p] + out.c[i]) : NaN;
          })();
          const ring = between.filter((x) => stalk.has(x) || midRing.has(x));
          if (ring.length && Number.isFinite(room) && between.every((x) => !counts(g, x) || ringCover.has(x))) {
            // a mid ring between them hangs on its stem over what lies between their legs: the row
            // keeps that room (at most its stem and back chains lying along it), the ring midway
            let have = 0, mat = 0;
            for (const x of between) { have += out.c[x]; if (stalk.has(x)) mat += w[x]; }
            const e = Math.min(Math.max(0, room - have), mat);
            if (e > 0) { extra.set(between[0], (extra.get(between[0]) ?? 0) + 0.5 * e); extra.set(i, (extra.get(i) ?? 0) + 0.5 * e); halves.push(0.5 * e); }
            // (round 10) … and no more: a ring on its stem and back chains over skipped stitches (`ch 7,
            // sl st in 6th ch from hook, 10 sc in ring, ch 1, sk next 2 sts`) stands over their room, its
            // own chains taking none of the row beyond it (ring-band was a tenth too long, sheared)
            if (have > room && room > 0) for (const x of between) out.c[x] *= room / have;
          }
          if (ch.length && !between.some((x) => midRing.has(x) || stalk.has(x) || onLoop.has(x))) {
            if (Number.isFinite(room)) {
              let Lch = 0;
              for (const c of ch) Lch += w[c];
              if (room < Lch) {
                for (const c of ch) out.c[c] = Math.max(0, room) / ch.length;
                for (const x of between) standing.add(x);
                res.push({ p, q: i, nodes: between });
              } else if (opts.spread && !first && between.every((x) => !counts(g, x))) {
                // (N42) chains lie over the stitches they skip: they take that room and no more, where the row's
                // stitches are wider than those (`ch 2, sk next 2 sts` between puffs over dc)
                let have = 0;
                for (const c of ch) have += out.c[c];
                if (have > room * (1 + 1e-9)) for (const c of ch) out.c[c] *= room / have;
              }
            }
          }
        }
        p = i;
      }
      // a mid ring after the row's last stitch (or before its first) as far out as the others are
      // from the stitches beside them
      if (halves.length && p >= 0) {
        const tail = ids.slice(pos.get(p)! + 1);
        if (tail.some((x) => stalk.has(x) || midRing.has(x))) extra.set(tail[0], (extra.get(tail[0]) ?? 0) + npMean(halves));
        const first = ids.find((x) => counts(g, x));
        if (first !== undefined && ids.slice(0, pos.get(first)!).some((x) => stalk.has(x) || midRing.has(x))) extra.set(first, (extra.get(first) ?? 0) + npMean(halves));
      }
      return res;
    };
    const gaps1 = standingGaps(rowIds(r1), r1, true);
    let C1 = 0;
    for (const i of rowIds(r1)) C1 += out.c[i];
    // … and a first row whose loops stand leaves the foundation no shorter than its chains: what it
    // lacks goes to where it skips chains (`sk next 3 ch`), by the chains skipped
    if (gaps1.length) {
      let Wf = 0;
      for (let i = lo; i <= hi; i++) if (g.nodes[i].type === 'ch') Wf += w[i];
      const fch = (i: number) => { const a = g.nodes[i].into.find((x) => 'node' in x && !x.part && g.nodes[x.node].round === 0 && g.nodes[x.node].type === 'ch'); return a && 'node' in a ? a.node : -1; };
      const skips: [number, number][] = [];
      let prev = -1;
      for (const i of rowIds(r1)) {
        if (!counts(g, i)) continue;
        const a = fch(i), b = prev >= 0 ? fch(prev) : -1;
        if (a >= 0 && b >= 0 && Math.abs(a - b) > 1) skips.push([i, Math.abs(a - b) - 1]);
        prev = i;
      }
      let K = 0;
      for (const [, k] of skips) K += k;
      if (Wf > C1 && K > 0) { for (const [i, k] of skips) extra.set(i, (extra.get(i) ?? 0) + ((Wf - C1) * k) / K); C1 = Wf; }
    }
    if (!(C1 > 0)) return null;
    const cs = C1 / span.length;
    span.forEach((i, k) => { out.c[i] = cs; set(i, cs * (k + 0.5), 0); });
    out.span = span;
    if (own < 0) out.roundKind[0] = 'foundation';
    let course = new Set(span);
    let f = 1, ybase = 0;
    let held: number[] = [], stepped = false;
    // N8b: a row worked only into chain spaces of the row below (an edging's scallops): each run of
    // stitches in one space centred over it, a fan of 3 or more at least 1.5 × as long as its space
    // as a circular arc over it (radius max(L/π, half the space), tops on the arc); the other nodes
    // of the row linear in their course coordinate between them; the next row starts above the arcs
    const spaceRow = (ids: number[], s: Float64Array, f: number, y0: number, hb: number): number => {
      let top = y0 + hb;
      const runs: { sp: number; ids: number[] }[] = [];
      for (const i of ids) {
        if (!counts(g, i)) continue;
        const a = g.nodes[i].into.find((x) => 'space' in x);
        if (!a || !('space' in a)) continue;
        const rl = runs[runs.length - 1];
        if (rl && rl.sp === a.space && rl.ids[rl.ids.length - 1] === i - 1) rl.ids.push(i);
        else if (rl && rl.sp === a.space && g.spaces[a.space]?.mid && !ids.some((x) => x > rl.ids[rl.ids.length - 1] && x < i && counts(g, x))) {
          // stitches into one mid ring with only chains or slip stitches between them (a clover's
          // three leaves, `(4 tr, ch 3, 5 tr, ch 3, 4 tr) in next ring`) are one fan over it
          // (a slip stitch joining a leaf to the one before, `ss in 8th last tr`, on the arc there too)
          for (const x of ids) if (x > rl.ids[rl.ids.length - 1] && x < i && (out.c[x] > 0 || g.nodes[x].type === 'slst')) rl.ids.push(x);
          rl.ids.push(i);
        } else runs.push({ sp: a.space, ids: [i] });
      }
      const done = new Set<number>();
      // the centre of each mid ring's run (a clover's ring), to keep its neighbours' clear of it
      const ringAt: number[] = [];
      for (const run of runs) {
        if (!g.spaces[run.sp]?.mid) continue;
        const ch = (g.spaces[run.sp]?.chains ?? []).filter((c) => course.has(c));
        if (ch.length) ringAt.push(npMean(ch.map((c) => out.qx[c])));
      }
      for (const run of runs) {
        const ch = (g.spaces[run.sp]?.chains ?? []).filter((c) => course.has(c));
        if (!ch.length) continue;
        const xa = Math.min(...ch.map((c) => out.qx[c] - 0.5 * out.c[c])), xb = Math.max(...ch.map((c) => out.qx[c] + 0.5 * out.c[c]));
        const xm = 0.5 * (xa + xb), ym = npMean(ch.map((c) => out.qy[c]));
        const i0 = run.ids[0];
        let L = 0;
        for (const i of run.ids) L += out.c[i];
        const arc = run.ids.filter((i) => counts(g, i)).length >= 3 && L >= 1.5 * (xb - xa);
        // round a mid ring (a loop standing on its stem) the stitches close further round it, all but
        // its stem's sixth (a clover's leaves); no further out than halfway to the next ring's, where
        // the leaves of two clovers meet (closer round it than their widths: crowded)
        const mid = !!g.spaces[run.sp]?.mid;
        let R = Math.max(L / (mid ? (5 / 3) * Math.PI : Math.PI), 0.5 * (xb - xa));
        if (mid) for (const x of ringAt) if (Math.abs(x - xm) > 1e-9) R = Math.min(R, 0.45 * Math.abs(x - xm));
        const k = mid ? Math.min(1, ((5 / 3) * Math.PI * R) / L) : 1;
        for (const i of run.ids) {
          const u = s[i] - (s[i0] - 0.5 * out.c[i0]);
          if (arc) {
            const th = 0.5 * Math.PI + f * k * (0.5 * (L / R) - u / R);
            set(i, xm + R * dcos(th), ym + R * dsin(th));
          } else set(i, xm + f * (u - 0.5 * L), y0 + h[i]);
          done.add(i);
        }
        if (arc) top = Math.max(top, ym + R);
      }
      const at = ids.filter((i) => done.has(i));
      if (!at.length) return top;
      for (const i of ids) {
        if (done.has(i)) { out.region[i] = 1; continue; }
        let p = -1, q = -1;
        for (const j of at) { if (j < i) p = j; else if (q < 0) q = j; }
        // a slip stitch between two runs (`ss in middle ch of next ch-7 sp` between two clovers):
        // midway from the one run's end to the other's start
        if (g.nodes[i].type === 'slst' && !(out.c[i] > 0) && p >= 0 && q >= 0) {
          set(i, 0.5 * (out.qx[p] + out.qx[q]), 0.5 * (out.qy[p] + out.qy[q])); out.region[i] = 1; continue;
        }
        // … before the first run or after the last: a step on from its end, the way the run goes
        if (g.nodes[i].type === 'slst' && !(out.c[i] > 0) && (p >= 0) !== (q >= 0)) {
          const k = at.indexOf(p >= 0 ? p : q), o = at[p >= 0 ? k - 1 : k + 1];
          if (o !== undefined) {
            const e = at[k];
            set(i, 2 * out.qx[e] - out.qx[o], 2 * out.qy[e] - out.qy[o]); out.region[i] = 1; continue;
          }
        }
        if (!(out.c[i] > 0)) continue;
        out.region[i] = 1;
        if (p >= 0 && q >= 0) {
          const t = (s[i] - s[p]) / (s[q] - s[p]);
          set(i, out.qx[p] + t * (out.qx[q] - out.qx[p]), y0 + hb);
        } else {
          const j = p >= 0 ? p : q;
          set(i, out.qx[j] + f * (s[i] - s[j]), y0 + hb);
        }
      }
      return top;
    };
    // N8e (round 10): the same for a fan in a chain loop (`7 dc in next ch-5 sp`, a crosswise
    // edging's scallop, the loop ending the row below), about the loop's chains; and in any row, not
    // only the last, a fan nothing is worked into but row ends (`leave rem sts unworked` above it): an
    // edge all the same — there only the fan's own stitches are laid round its base
    const edgeFans = (ids: number[], s: Float64Array, f: number, y0: number, onlyFree = false): number => {
      // a loop's chains on the course below; (round 12, `roundFans`) or, when none are, a loop made
      // further down and skipped since (`ch 5`, then `ch 1, sk next ch-5 sp`, then `7 dc in next ch-5 sp
      // of Row 2`): its chains where they were laid
      const loopCh = (sp: number): number[] => {
        const chs = g.spaces[sp].chains;
        const on = chs.filter((c) => course.has(c) && out.has[c]);
        if (on.length || !opts.roundFans) return on;
        return chs.length && chs.every((c) => out.has[c] && g.nodes[c].round < g.nodes[ids[0]].round) ? chs : [];
      };
      const runs: { a: number; ids: number[] }[] = [];
      let prevSt = -1;
      for (const i of ids) {
        if (!counts(g, i) || !(out.c[i] > 0)) continue;
        const an = g.nodes[i].into;
        let a = an.length === 1 && 'node' in an[0] && !an[0].part && course.has(an[0].node) ? an[0].node : -1;
        if (a < 0 && an.length === 1 && 'space' in an[0] && g.spaces[an[0].space]?.kind === 'chsp' && loopCh(an[0].space).length) a = n + an[0].space;
        // (consecutive stitches: chains and picots between them are carried along, laid on the arc)
        const rl = runs[runs.length - 1];
        if (a >= 0 && rl && rl.a === a && rl.ids[rl.ids.length - 1] === prevSt) rl.ids.push(i);
        else runs.push({ a, ids: [i] });
        prevSt = i;
      }
      const free = (rn: { a: number; ids: number[] }) => {
        if (shell.has(rn.ids[0])) return true;
        const inRun = new Set(rn.ids);
        // (round 11, `roundFans`) or worked round only by the next row, a stitch in each (a crosswise
        // two-row fan: `ch 1, (dc, ch 1) in each st across` round it): that row goes round it too
        const rNext = g.nodes[rn.ids[0]].round + 1;
        // (only a fan in a chain loop: a shell in a stitch under a row of sc is a row of the band)
        // (N46) … at an end of its row: a scallop beside the band, not a corner group or the filling of an arch in the
        // middle of a row (`(3 tr, ch 1, 3 tr) in next ch-1 sp`, `5 sc in next ch-5 sp`), which the next row runs over
        const st = ids.filter((i) => counts(g, i) && out.c[i] > 0);
        const inLoop = rn.a >= n && (rn.ids[0] === st[0] || rn.ids[rn.ids.length - 1] === st[st.length - 1]);
        for (let j = rn.ids[rn.ids.length - 1] + 1; j < n; j++) for (const a of g.nodes[j].into) {
          if (!('node' in a) || !inRun.has(a.node) || a.part === 'side') continue;
          if (opts.roundFans && inLoop && g.nodes[j].round === rNext && g.rounds[rNext]?.kind === 'row' && counts(g, j) && g.nodes[j].into.length === 1) { rounded.add(rn.ids[0]); continue; }
          return false;
        }
        return true;
      };
      const fans = runs.filter((rn) => rn.a >= 0 && rn.ids.length >= EDGE_FAN && (!onlyFree || free(rn)));
      if (!fans.length) return -Infinity;
      let top = -Infinity;
      const done = new Set<number>();
      for (const rn of fans) {
        const ch = rn.a >= n ? loopCh(rn.a - n) : [];
        const bx = rn.a >= n ? npMean(ch.map((c) => out.qx[c])) : out.qx[rn.a], by = rn.a >= n ? npMean(ch.map((c) => out.qy[c])) : out.qy[rn.a];
        let L = 0, hm = 0;
        for (const i of rn.ids) { L += out.c[i]; hm += h[i]; }
        hm /= rn.ids.length;
        const rho = Math.max(hm, L / Math.PI), phi = L / rho;
        let u = 0;
        for (const i of rn.ids) {
          const th = 0.5 * Math.PI + f * (0.5 * phi - (u + 0.5 * out.c[i]) / rho);
          u += out.c[i];
          set(i, bx + rho * dcos(th), by + rho * dsin(th));
          top = Math.max(top, by + rho * dsin(th));
          done.add(i);
        }
      }
      if (onlyFree) {
        // the row's other stitches stay; the fan meets the one next to it a stitch apart (shifted
        // whole, its end there), so the course does not span a gap
        const st = ids.filter((i) => counts(g, i) && out.c[i] > 0);
        for (const rn of fans) {
          const k0 = st.indexOf(rn.ids[0]), k1 = st.indexOf(rn.ids[rn.ids.length - 1]);
          const nb = k1 + 1 < st.length ? st[k1 + 1] : k0 > 0 ? st[k0 - 1] : -1;
          if (nb < 0) continue;
          const e = nb > rn.ids[0] ? rn.ids[rn.ids.length - 1] : rn.ids[0];
          const bxr = rn.a >= n ? npMean(loopCh(rn.a - n).map((c) => out.qx[c])) : out.qx[rn.a];
          const dx = Math.sign(out.qx[nb] - bxr) || 1;
          const tx = out.qx[nb] - dx * 0.5 * (out.c[nb] + out.c[e]) - out.qx[e], ty = out.qy[nb] - out.qy[e];
          for (const i of rn.ids) set(i, out.qx[i] + tx, out.qy[i] + ty);
          if (rounded.has(rn.ids[0])) {
            const byr = rn.a >= n ? npMean(loopCh(rn.a - n).map((c) => out.qy[c])) : out.qy[rn.a];
            for (const i of rn.ids) fanBase.set(i, [bxr + tx, byr + ty]);
          }
        }
        // the chains and picots between a fan's stitches: on the arc between their neighbours
        for (const rn of fans) for (let k = 0; k + 1 < rn.ids.length; k++) {
          const p = rn.ids[k], q = rn.ids[k + 1];
          for (let i = p + 1; i < q; i++) if (out.has[i]) { const t = (i - p) / (q - p); set(i, out.qx[p] + t * (out.qx[q] - out.qx[p]), out.qy[p] + t * (out.qy[q] - out.qy[p])); done.add(i); }
        }
        for (const i of done) out.region[i] = 1;
        return top;
      }
      const at = ids.filter((i) => done.has(i));
      for (const i of ids) {
        if (done.has(i) || !(out.c[i] > 0)) continue;
        let p = -1, q = -1;
        for (const j of at) { if (j < i) p = j; else if (q < 0) q = j; }
        const y = y0 + (counts(g, i) ? h[i] : hbar(g.nodes[i].round));
        if (p >= 0 && q >= 0) { const t = (s[i] - s[p]) / (s[q] - s[p]); set(i, out.qx[p] + t * (out.qx[q] - out.qx[p]), y); }
        else { const j = p >= 0 ? p : q; set(i, out.qx[j] + f * (s[i] - s[j]), y); }
      }
      return top;
    };
    // (round 11, `roundFans`) a row worked round a fan, a stitch in each fan stitch: each stands its
    // height out from the stitch it is worked into, away from the fan's base (a second arc round the
    // first); the chains between them on that arc, midway; a node before the first or after the last
    // of them (the chain from the band to the fan) midway between its neighbours
    const roundFanRow = (ids: number[]) => {
      const done: number[] = [];
      for (const i of ids) {
        const a = g.nodes[i].into[0];
        if (!counts(g, i) || g.nodes[i].into.length !== 1 || !a || !('node' in a) || a.part) continue;
        const b = fanBase.get(a.node);
        if (!b || !out.has[a.node]) continue;
        const vx = out.qx[a.node] - b[0], vy = out.qy[a.node] - b[1], L = hyp2(vx, vy);
        if (!(L > 0)) continue;
        set(i, out.qx[a.node] + (h[i] * vx) / L, out.qy[a.node] + (h[i] * vy) / L); out.region[i] = 1;
        done.push(i);
      }
      if (!done.length) return;
      const bs = done.map((i) => fanBase.get((g.nodes[i].into[0] as { node: number }).node)!);
      const bx = npMean(bs.map((p) => p[0])), by = npMean(bs.map((p) => p[1]));
      const lo = done[0], hi = done[done.length - 1];
      for (const i of ids) {
        if (done.includes(i) || i < lo - 1 || i > hi + 1 || counts(g, i)) continue;
        let p = -1, q = -1;
        for (let j = i - 1; j >= 0 && p < 0; j--) if (out.has[j] && (done.includes(j) || g.nodes[j].round === g.nodes[i].round)) p = j;
        for (let j = i + 1; j < n && q < 0; j++) if (out.has[j] && done.includes(j)) q = j;
        if (p < 0 || q < 0) {
          if (p < 0 && q < 0) continue;
          // past the arc's end (the ch 1 after its last stitch): on round the arc by half the step
          // between its last two stitches (lying on that stitch would give a spring no length, whose
          // infinite stiffness poisons the blocked solve)
          const k = p >= 0 ? p : q, dk = done.indexOf(k), k2 = dk < 0 ? -1 : (done[p >= 0 ? dk - 1 : dk + 1] ?? -1);
          if (k2 < 0) { set(i, out.qx[k], out.qy[k]); continue; }
          const vx = out.qx[k] - bx, vy = out.qy[k] - by, ux = out.qx[k2] - bx, uy = out.qy[k2] - by;
          const lv = hyp2(vx, vy), lu = hyp2(ux, uy);
          const mx_ = ux / lu + vx / lv, my_ = uy / lu + vy / lv, lm = hyp2(mx_, my_);
          if (!(lv > 0 && lu > 0 && lm > 0)) { set(i, out.qx[k], out.qy[k]); continue; }
          // the half turn from u to v (the bisector m against u), applied to v
          const rc = (mx_ * ux + my_ * uy) / (lm * lu), rs = (ux * my_ - uy * mx_) / (lm * lu);
          set(i, bx + rc * vx - rs * vy, by + rs * vx + rc * vy);
          continue;
        }
        const mx = 0.5 * (out.qx[p] + out.qx[q]), my = 0.5 * (out.qy[p] + out.qy[q]);
        const R = 0.5 * (hyp2(out.qx[p] - bx, out.qy[p] - by) + hyp2(out.qx[q] - bx, out.qy[q] - by)), Lm = hyp2(mx - bx, my - by);
        if (done.includes(p) && Lm > 0) set(i, bx + ((mx - bx) * R) / Lm, by + ((my - by) * R) / Lm); else set(i, mx, my);
        out.region[i] = 1;
      }
    };
    // (N44) the shell a crosswise edging's row starts or ends with, in the band's end stitch (`ch 3, 7 dc in next st, dc
    // in next 2 sts`), of which the next row works no more than the stitch nearest the band: it stands out beside the
    // band, which goes on straight up. Its stitches, or none
    const endShell = (ids: number[]): Set<number> => {
      const st = ids.filter((i) => counts(g, i) && out.c[i] > 0);
      for (const from of [0, st.length - 1]) {
        const dir = from ? -1 : 1, a = st.length ? g.nodes[st[from]].into : [];
        if (a.length !== 1 || !('node' in a[0]) || a[0].part) continue;
        const base = a[0].node, run: number[] = [];
        for (let k = from; k >= 0 && k < st.length; k += dir) { const b = g.nodes[st[k]].into; if (b.length !== 1 || !('node' in b[0]) || b[0].part || b[0].node !== base) break; run.push(st[k]); }
        if (run.length < EDGE_FAN || run.length === st.length) continue;
        const near = run[run.length - 1], far = new Set(run.slice(0, -1));
        if (!g.nodes.some((nd) => nd.into.some((x) => 'node' in x && x.part !== 'side' && far.has(x.node))) && g.nodes.some((nd) => nd.into.some((x) => 'node' in x && !x.part && x.node === near))) return new Set(run);
      }
      return new Set();
    };
    let shell = new Set<number>();
    // (round 11, `OutlineOptions.wedges`) short-row wedges: stitches of a row the next row leaves
    // (`leave rem sts unworked`) and a later row picks up again (`dc in next 5 sts` over the held
    // ones): the rows between them are a wedge that turns the strip (a crosswise frame's corner)
    const wedges = opts.wedges ? findWedges(g, r1, last, rowIds) : [];
    const yStart = new Map<number, number>();
    const headingRows: number[] = [];
    for (let r = r1; r <= last; r++) {
      const ids = rowIds(r);
      yStart.set(r, ybase);
      // (notation 3.15) a row worked only into row ends (`2 sc in each row end across`) runs down one
      // side of the rows before it, as a border's side (3.9): its stitches spread evenly from the
      // top row's end to the bottom of the first row, each standing out from the side by its height
      const sideSt = ids.filter((i) => counts(g, i));
      if (r > r1 && sideSt.length && sideSt.every((i) => g.nodes[i].into.length > 0 && g.nodes[i].into.every((a) => 'node' in a && a.part === 'side' && out.has[a.node]))) {
        const an = sideSt.map((i) => (g.nodes[i].into[0] as { node: number }).node);
        let cx = 0, m = 0;
        for (let i = 0; i < n; i++) if (out.has[i]) { cx += out.qx[i]; m++; }
        cx /= m;
        const sg = npMean(an.map((a) => out.qx[a])) >= cx ? 1 : -1;
        const edge = sg > 0 ? Math.max(...an.map((a) => out.qx[a] + 0.5 * out.c[a])) : Math.min(...an.map((a) => out.qx[a] - 0.5 * out.c[a]));
        const yTop = Math.max(...an.map((a) => out.qy[a])), yBot = Math.min(...an.map((a) => out.qy[a] - h[a]));
        const down = out.qy[an[0]] >= out.qy[an[an.length - 1]];
        sideSt.forEach((i, k) => {
          const t = (k + 0.5) / sideSt.length;
          set(i, edge + sg * h[i], down ? yTop + t * (yBot - yTop) : yBot + t * (yTop - yBot));
          out.region[i] = 1;
        });
        for (const i of ids) {
          if (out.has[i]) continue;
          let j = sideSt[0];
          for (const k of sideSt) if (Math.abs(k - i) < Math.abs(j - i)) j = k;
          set(i, edge + sg * 0.5 * h[j], out.qy[j] + (i < j === down ? 1 : -1) * 0.5 * out.c[i]);
        }
        out.roundKind[r] = 'row';
        course = new Set(ids);
        headingRows.push(r);
        continue;
      }
      const gaps = r > r1 ? standingGaps(ids, r) : gaps1;
      const s = new Float64Array(n);
      let cum = 0;
      for (const i of ids) { cum += extra.get(i) ?? 0; s[i] = cum + 0.5 * out.c[i]; cum += out.c[i]; }
      // [stitch, anchor key, anchor x]: its legs into the row below; a row worked only into chain
      // spaces of the row below (a hook-end loop, M4) stands each space on its chains' mean
      const pairs: [number, number, number][] = [];
      shell = opts.spread && r < last ? endShell(ids) : new Set();
      for (const i of ids) {
        if (!counts(g, i) || shell.has(i)) continue;
        const seen = new Set<number>();
        for (const a of g.nodes[i].into) if ('node' in a && !a.part && course.has(a.node) && !seen.has(a.node)) { seen.add(a.node); pairs.push([i, a.node, out.qx[a.node]]); }
      }
      let viaSpace = false;
      if (!pairs.length) {
        viaSpace = true;
        for (const i of ids) {
          if (!counts(g, i)) continue;
          const a = g.nodes[i].into.find((x) => 'space' in x);
          const ch = a && 'space' in a ? (g.spaces[a.space]?.chains ?? []).filter((c) => course.has(c)) : [];
          if (ch.length) pairs.push([i, npMean(ch), npMean(ch.map((c) => out.qx[c]))]);
        }
      }
      if (!pairs.length) return null;
      let tot = 0, prevA: number | null = null, prevI = -1;
      for (const [i, key] of pairs) {
        if (i === prevI) continue;
        prevI = i;
        if (prevA !== null && prevA !== key) tot += key > prevA ? 1 : -1;
        prevA = key;
      }
      f = f * (tot < 0 ? -1 : 1);
      // (round 10) each stitch below once, under the middle of what is worked into it: a fan or shell
      // in one stitch is centred over it, not counted once a stitch (which drifts the rows sideways)
      const byKey = new Map<number, { x: number; s: number[] }>();
      for (const [i, key, x] of pairs) { const e = byKey.get(key) ?? { x, s: [] }; e.s.push(s[i]); byKey.set(key, e); }
      if (opts.narrow && !viaSpace && byKey.size > 1) {
        // (N43) a row narrower than what it is worked into is spread over it: its stitches stay as tall as they are
        // and its course is drawn tight. Laid at its own width its outer stitches leaned out to several times their
        // height, with nothing to say they were stretched
        const e = [...byKey.values()], a = e[0], b = e[e.length - 1], own = Math.abs(npMean(b.s) - npMean(a.s)), over = Math.abs(b.x - a.x);
        if (own > 0 && over > own * (1 + tol)) { const k = over / own; for (const i of ids) s[i] *= k; for (const v of e) v.s = v.s.map((q) => q * k); }
      }
      const x0 = npMean([...byKey.values()].map((e) => e.x - f * npMean(e.s)));
      const hb = hbar(r);
      if (viaSpace) ybase = spaceRow(ids, s, f, ybase, hb);
      else {
        for (const i of ids) {
          if (!(out.c[i] > 0)) continue;
          set(i, x0 + f * s[i], ybase + (counts(g, i) ? h[i] : hb));
          out.region[i] = 1;
        }
        // (notation 3.15) once a short row has held stitches back, each stitch stands on its own
        // stitch below (the held ones a row or two lower): the rows step where the short rows ended,
        // and the nodes that stand on nothing (a turning chain) at the height of the nearest that does
        if (stepped && !wedges.length) {
          const yOf = new Map<number, number>();
          for (const i of ids) {
            if (!(out.c[i] > 0) || !counts(g, i)) continue;
            const ys = g.nodes[i].into.filter((a) => 'node' in a && !a.part && course.has(a.node)).map((a) => out.qy[(a as { node: number }).node]);
            if (ys.length) { yOf.set(i, Math.max(...ys) + h[i]); set(i, out.qx[i], yOf.get(i)!); }
          }
          const st = ids.filter((i) => yOf.has(i));
          for (const i of ids) {
            if (!(out.c[i] > 0) || yOf.has(i) || !st.length) continue;
            let j = st[0];
            for (const k of st) if (Math.abs(k - i) < Math.abs(j - i)) j = k;
            set(i, out.qx[i], yOf.get(j)! - h[j] + hb);
          }
        }
        // N8d (2026-12-09): the last row of a piece with nothing after it (an edging's scallops,
        // `7 dc in next st`): a fan of EDGE_FAN or more stitches in one stitch stands round it as a
        // rounded scallop (tops on an arc about the stitch, radius max(height, length/π)), not along
        // the row; the row's other stitches run between the fans
        const fanTop = r === last && last + 1 >= nR ? edgeFans(ids, s, f, ybase) : edgeFans(ids, s, f, ybase, true);
        ybase += hb;
        let top = fanTop;
        for (const gp of gaps) {
          if (!out.has[gp.p] || !out.has[gp.q]) continue;
          const seq = [gp.p, ...gp.nodes, gp.q];
          const cumL = [0];
          for (let k = 1; k < seq.length; k++) cumL.push(cumL[k - 1] + 0.5 * (w[seq[k - 1]] + w[seq[k]]));
          const L = cumL[cumL.length - 1];
          const at = loopFrame(out.qx[gp.p], out.qy[gp.p], out.qx[gp.q], out.qy[gp.q], L);
          gp.nodes.forEach((v, k) => { const [x, y] = at(cumL[k + 1] / L); set(v, x, y); out.region[v] = 1; top = Math.max(top, y); });
        }
        // the next row starts above the arcs
        ybase = Math.max(ybase, top);
      }
      if (fanBase.size) roundFanRow(ids);
      midRings(ids, f);
      closedRowLoops(r);
      out.roundKind[r] = 'row';
      const was = course;
      course = new Set(ids.filter((i) => out.c[i] > 0 || ((onLoop.has(i) || standing.has(i)) && out.has[i])));
      // (notation 3.15) a short row holds the stitches of the row below it did not reach: they stay
      // on top, to be worked by a later row (anchors two rows back), until one does
      const workedNow = new Set<number>();
      for (const i of ids) for (const a of g.nodes[i].into) if ('node' in a) workedNow.add(a.node);
      if (g.rounds[r].short) for (const c of was) if (!workedNow.has(c) && !held.includes(c)) held.push(c);
      held = held.filter((c) => !workedNow.has(c));
      if (held.length) stepped = true;
      for (const c of held) course.add(c);
    }
    for (const i of span) out.region[i] = 1;
    if (wedges.length) turnWedges(g, out, wedges, yStart, ybase, headingRows, h, rowIds);
    mitreRows(g, out, r1, last, rowIds, opts, h);
    // body rectangle
    let xL = Infinity, xR = -Infinity;
    for (let i = 0; i < n; i++) if (out.has[i]) { xL = Math.min(xL, out.qx[i] - 0.5 * out.c[i]); xR = Math.max(xR, out.qx[i] + 0.5 * out.c[i]); }
    const lists = borderLists(g);
    const list = lists.get(last + 1);
    if (!list || g.rounds[last + 1]?.kind !== 'round') return out;
    const cornersE = list.filter((e) => e.corner);
    if (cornersE.length !== 4) return out;
    // vertices in list order: the rectangle corner nearest each corner entry
    const V: P2[] = cornersE.map((e) => {
      const i = (e as { node: number }).node;
      const y = e.kind === 'base' ? 0 : ybase;
      return [Math.abs(out.qx[i] - xL) <= Math.abs(out.qx[i] - xR) ? xL : xR, y];
    });
    const keyset = new Set(V.map((v) => `${v[0]},${v[1]}`));
    if (keyset.size !== 4 || !(xR > xL) || !(ybase > 0)) return out;
    const O0 = makePoly(V);
    out.body = O0;
    shares = new Map();
    for (const e of cornersE) {
      const i = (e as { node: number }).node;
      const y = e.kind === 'base' ? 0 : ybase;
      const a = locate(O0, [out.qx[i] - 0.5 * out.c[i], y]), b = locate(O0, [out.qx[i] + 0.5 * out.c[i], y]);
      const lo2 = a, hi2 = a + wrapc(b - a, O0.P);
      shares.set(i, { lo: Math.min(lo2, hi2), hi: Math.max(lo2, hi2) });
    }
    prev = O0;
    r0 = last + 1;
    K = 4;
    // border rounds: every following round with a corner list
    const cornerKeys = new Map<number, string[]>();
    cornerKeys.set(r0, cornersE.map(entryKey));
    for (let r = r0 + 1; r < nR && lists.has(r); r++) cornerKeys.set(r, lists.get(r)!.filter((e) => e.corner).map(entryKey));
    for (let r = r0; r < nR && cornerKeys.has(r); r++) {
      const res = outlineRound(g, out, r, 'border', cornerKeys.get(r)!, prev!, shares!, K, h, hbar(r), tol, acc);
      if (!res) break;
      prev = res.poly; shares = res.shares;
    }
    out.K = K;
    return out;
  }

  // ---------------- a border round corner-to-corner tiles (N23) ----------------
  // the tiles themselves keep their own plan (c2cPositions); only the rounds worked round them are laid
  // out here, round the grid's rectangle. The pattern's corner entries are the ends of the last tile and
  // of the first one, a tile apart, so the four corners are found as a hook finds them: the place nearest
  // each vertex that takes two or more stitches (`3 sc in corner`, `6 sc in next row end`), else the place
  // nearest it. A round whose corners do not fit stays unplaced: blocked, it is not judged (`c2cUnlaid`)
  if (opts.c2c) return c2cBorder(g, out, opts.c2c, h, hbar, tol) ? out : null;

  // ---------------- half polygons in rows from a ring (N16) ----------------
  if (halfLayout(g, out, h)) return out;

  // ---------------- polygons from the centre (N10) ----------------
  const runs = polygonRuns(g, out.c, h);
  if (!runs) return null;
  const { first, last: lastR, n: nc, corners } = runs;
  // the round under the first polygon round: a regular n-gon of its own course length, its corner
  // entries' centres at the vertices, the rest of it piecewise linear between them
  const base = first - 1;
  const ids = roundIds(g, base);
  const s = new Map<number, number>();
  let C = 0;
  for (const i of ids) { s.set(i, C + 0.5 * out.c[i]); C += out.c[i]; }
  if (!(C > 0)) return null;
  const keys0 = corners.get(first)!;
  const centre = (key: string): number => {
    if (key.startsWith('s')) {
      const ch = g.spaces[Number(key.slice(1))].chains;
      return 0.5 * (s.get(ch[0])! - 0.5 * out.c[ch[0]] + s.get(ch[ch.length - 1])! + 0.5 * out.c[ch[ch.length - 1]]);
    }
    return s.get(Number(key.slice(1)))!;
  };
  // the corner centres in the base round's own (working) order: a turned first polygon round lists
  // its corners the other way round (its vertices then run backwards, outlineRound's d = −1)
  const csRaw = keys0.map(centre);
  const cs0 = [csRaw[0], ...csRaw.slice(1).sort((x, y) => mod(x - csRaw[0], C) - mod(y - csRaw[0], C))];
  const Rc = C / (2 * nc * dsin(Math.PI / nc));
  const V: P2[] = [];
  for (let j = 0; j < nc; j++) {
    // a square or an octagon stands on a side, as it is drawn and photographed (not on a corner)
    const th = (2 * Math.PI * j) / nc + (nc % 4 === 0 ? Math.PI / nc : 0);
    V.push([Rc * dcos(th), Rc * dsin(th)]);
  }
  const O = makePoly(V);
  out.base = O;
  const side = O.P / nc;
  // own coordinate → arc-length: corner centre q at vertex q (cum_q), linear in between (cyclic)
  const mapBase = (x: number): number => {
    const xm = mod(x - cs0[0], C);
    for (let q = 0; q < nc; q++) {
      const a = mod(cs0[q] - cs0[0], C), b = q + 1 < nc ? mod(cs0[q + 1] - cs0[0], C) : C;
      if (xm >= a && (xm < b || q === nc - 1)) return mod(O.cum[q] + ((xm - a) / Math.max(b - a, 1e-12)) * side, O.P);
    }
    return 0;
  };
  shares = new Map();
  for (const i of ids) {
    if (!(out.c[i] > 0)) continue;
    const Si = mapBase(s.get(i)!);
    const a = mapBase(s.get(i)! - 0.5 * out.c[i]);
    const b = mapBase(s.get(i)! + 0.5 * out.c[i]);
    const lo2 = Si + wrapc(a - Si, O.P), hi2 = Si + wrapc(b - Si, O.P);
    shares.set(i, { lo: Math.min(lo2, hi2), hi: Math.max(lo2, hi2) });
    // the n-gon is where this round's tops are (the next round is worked into them): no height offset
    const p = pointAt(O, Si);
    set(i, p[0], p[1]);
    out.S[i] = norm(O, Si);
    out.region[i] = 1;
  }
  out.roundKind[base] = 'polybase';
  for (let r = 0; r < base; r++) for (const i of roundIds(g, r)) out.region[i] = 1;
  prev = O;
  for (let r = first; r <= lastR; r++) {
    const res = outlineRound(g, out, r, 'polygon', corners.get(r)!, prev, shares, nc, h, hbar(r), tol, acc);
    if (!res) break;
    prev = res.poly; shares = res.shares;
  }
  if (!out.courses.size) return null;
  out.K = nc;
  return out;
}

/** The border rounds of a corner-to-corner piece round its grid of tiles; false when there are none or they do not fit. */
function c2cBorder(g: Graph, out: Outline, plan: C2CNet, h: ArrayLike<number>, hbar: (r: number) => number, tol: number): boolean {
  const c = plan.c, r0 = Math.max(...plan.tiles.map((t) => t.row)) + 1, nR = g.rounds.length;
  if (r0 >= nR) return false;
  const W = c * (Math.max(...plan.cell.map((q) => q[0])) + 1), H = c * (Math.max(...plan.cell.map((q) => q[1])) + 1);
  const body = makePoly([[0, 0], [W, 0], [W, H], [0, H]]);
  const at = new Map<number, P2>();
  c2cPositions(g, plan, (i, x, y) => at.set(i, [x, y]));
  let prev = body, shares = new Map<number, Share>();
  const acc = new Map<string, Acc>();
  for (let r = r0; r < nR; r++) {
    // the places of the round before that take two or more stitches of this one
    const into = new Map<string, { a: Anchor; k: number }>();
    for (const i of roundIds(g, r)) for (const a of g.nodes[i].into) { const e = into.get(keyOf(a)) ?? { a, k: 0 }; e.k++; into.set(keyOf(a), e); }
    const place = (a: Anchor): P2 | null => {
      if (r > r0) { const x = entryShare(g, keyOf(a), shares, prev.P); return x && pointAt(prev, norm(prev, 0.5 * (x.lo + x.hi))); }
      const t = plan.tileOf['space' in a ? g.spaces[a.space].chains[0] ?? -1 : a.node] ?? -1;
      if (t < 0) return null;
      return 'space' in a || a.part === 'side' ? [(plan.cell[t][0] + 0.5) * c, (plan.cell[t][1] + 0.5) * c] : at.get(a.node) ?? null;
    };
    const keys: string[] = [];
    for (let v = 0; v < 4; v++) {
      let best: { key: string; a: Anchor } | null = null;
      for (const [least, reach] of [[2, 1.5 * c], [1, Infinity]]) {
        let bd = reach;
        for (const [key, e] of into) {
          const p = e.k >= least && !keys.includes(key) ? place(e.a) : null;
          const d = p ? hyp2(p[0] - prev.V[v][0], p[1] - prev.V[v][1]) : Infinity;
          if (d < bd) { bd = d; best = { key, a: e.a }; }
        }
        if (best) break;
      }
      if (!best) return r > r0;
      keys.push(best.key);
      if (r === r0) {
        // a corner tile worked into its row end or its ch-3 sp is gone round on both its free sides; a corner stitch is a point
        const a = best.a, tile = 'space' in a || a.part === 'side';
        for (const i of 'space' in a ? g.spaces[a.space].chains : [a.node]) {
          const half = tile ? c : 0.5 * out.c[i];
          shares.set(i, { lo: prev.cum[v] - half, hi: prev.cum[v] + half });
        }
      }
    }
    // outlineRound takes the corners in working order
    const seq = [...into.keys()];
    keys.sort((a, b) => seq.indexOf(a) - seq.indexOf(b));
    const res = outlineRound(g, out, r, 'border', keys, prev, shares, 4, h, hbar(r), tol, acc);
    if (!res) return r > r0;
    prev = res.poly; shares = res.shares;
    if (r === r0) { out.body = body; out.K = 4; out.tiles = at; }
  }
  return true;
}

/**
 * One outline round: offset the previous curve, find the corner groups, map the round's nodes.
 * Returns null (and leaves the round alone) when the corners cannot be matched to the vertices.
 */
export function outlineRound(
  g: Graph, out: Outline, r: number, kind: 'border' | 'polygon', keys: string[], prev: Poly, shares: Map<number, Share>, K: number,
  h: ArrayLike<number>, hb: number, tol: number, acc: Map<string, Acc>,
): { poly: Poly; shares: Map<number, Share> } | null {
  if (keys.length !== K || !(hb > 0)) return null;
  const ids = roundIds(g, r);
  const m = ids.length;
  if (!m) return null;
  // corner entries → shares on the previous curve → vertices
  const sh: Share[] = [];
  for (const k of keys) { const x = entryShare(g, k, shares, prev.P); if (!x) return null; sh.push(x); }
  const vtx = sh.map((x) => {
    const mid = 0.5 * (x.lo + x.hi);
    let best = 0, bd = Infinity;
    for (let j = 0; j < K; j++) { const d = Math.abs(wrapc(mid - prev.cum[j], prev.P)); if (d < bd - 1e-12) { bd = d; best = j; } }
    return best;
  });
  const d = K >= 2 && vtx[1] === (vtx[0] + K - 1) % K ? -1 : 1;
  for (let q = 0; q < K; q++) if (vtx[(q + 1) % K] !== (((vtx[q] + d) % K) + K) % K) return null;
  // corner groups: the minimal cyclic run of the round's nodes worked into each corner entry
  const groups: [number, number][] = [];
  for (const k of keys) {
    const ps: number[] = [];
    ids.forEach((i, q) => { if (g.nodes[i].into.some((a) => keyOf(a) === k)) ps.push(q); });
    if (!ps.length) return null;
    groups.push(cyclicArc(ps, m));
  }
  // rotate the round to start at the first group; groups must follow one another without overlap
  const start = groups[0][0];
  const rel = (q: number) => mod(q - start, m);
  const G = groups.map(([a, b]) => [rel(a), rel(b)] as [number, number]);
  for (let q = 0; q < K; q++) {
    if (G[q][1] < G[q][0]) return null;
    if (q + 1 < K && G[q + 1][0] <= G[q][1]) return null;
  }
  const order = ids.map((_, k) => ids[(start + k) % m]);
  const cumAt: number[] = [0];
  for (const i of order) cumAt.push(cumAt[cumAt.length - 1] + out.c[i]);
  const C = cumAt[m];
  if (!(C > 0)) return null;
  // new curve, corner sections
  const { poly, e } = offsetPoly(prev, hb);
  const P = poly.P;
  const secA: number[] = [], secB: number[] = [];
  for (let q = 0; q < K; q++) {
    const v = vtx[q];
    const cv = poly.cum[v];
    const a = cv + wrapc(project(prev, poly, e, sh[q].lo, false) - cv, P);
    const b = cv + wrapc(project(prev, poly, e, sh[q].hi, true) - cv, P);
    // an inward (reflex) vertex has no fan: its section is the projected share (it gathers)
    const ev = Math.max(e[v], 0);
    secA.push(Math.min(cv - ev, a, b));
    secB.push(Math.max(cv + ev, a, b));
  }
  // corner segments in own coordinate: the whole group, or — for a group with a chain space inside
  // it (the next round's corner, cornerTargets) — its core centred on that space, no longer than the
  // corner's section (a granny's `(3 dc, ch 2, 3 dc)`: the 3-dc halves lie along the sides)
  const core: [number, number][] = [];
  const kIn = new Map<number, number>();
  order.forEach((i, k) => kIn.set(i, k));
  for (let q = 0; q < K; q++) {
    const g0 = cumAt[G[q][0]], g1 = cumAt[G[q][1] + 1];
    const lo = order[G[q][0]], hi = order[G[q][1]];
    const inside = g.spaces.filter((sp) => sp.kind === 'chsp' && sp.round === r && sp.chains.length > 0
      && kIn.has(sp.chains[0]) && kIn.get(sp.chains[0])! > kIn.get(lo)! && kIn.get(sp.chains[sp.chains.length - 1])! < kIn.get(hi)!);
    const need = secB[q] - secA[q];
    if (inside.length && g1 - g0 > need) {
      const sp = inside[Math.floor((inside.length - 1) / 2)];
      const k0 = kIn.get(sp.chains[0])!, k1 = kIn.get(sp.chains[sp.chains.length - 1])!;
      const cen = 0.5 * (cumAt[k0] + cumAt[k1 + 1]);
      let c0 = cen - 0.5 * need;
      c0 = Math.min(Math.max(c0, g0), g1 - need);
      core.push([c0, c0 + need]);
    } else core.push([g0, g1]);
  }
  // segments in round order from the first corner's core: corner q, then the side to corner q+1
  type Seg = { s0: number; s1: number; len: number; region: number; index: number };
  const segs: Seg[] = [];
  let total = 0;
  const base0 = core[0][0];
  for (let q = 0; q < K; q++) {
    const cl = secB[q] - secA[q];
    segs.push({ s0: core[q][0], s1: core[q][1], len: cl, region: 3, index: vtx[q] });
    const nq = (q + 1) % K;
    const sl = d > 0 ? mod(secA[nq] - secB[q], P) : mod(secA[q] - secB[nq], P);
    const s1 = q + 1 < K ? core[nq][0] : base0 + C;
    if (s1 < core[q][1] - 1e-9) return null;
    segs.push({ s0: core[q][1], s1, len: sl, region: 2, index: d > 0 ? vtx[q] : vtx[nq] });
    total += cl + sl;
  }
  if (Math.abs(total - P) > 1e-6 * P) return null;
  const T0 = d > 0 ? secA[0] : secB[0];
  const segStart: number[] = [];
  let T = T0;
  for (const sg of segs) { segStart.push(T); T += d * sg.len; }
  /** own coordinate (cyclic, from the rotated start) → segment index */
  const segIdx = (x0: number): number => {
    const x = x0 < base0 - 1e-12 ? x0 + C : x0;
    for (let q = 0; q < segs.length; q++) if (x < segs[q].s1 - 1e-12) return q;
    return segs.length - 1;
  };
  const mapS = (x0: number, q = segIdx(x0)): number => {
    const x = x0 < base0 - 1e-12 ? x0 + C : x0;
    const sg = segs[q];
    const f = sg.s1 > sg.s0 ? (x - sg.s0) / (sg.s1 - sg.s0) : 0.5;
    return segStart[q] + d * f * sg.len;
  };
  const segOf = (x: number): Seg => segs[segIdx(x)];
  // cumulative compliance (N9): per side / corner, the natural excess A (own − section) accumulates
  // over the outline rounds; up to tol of the accumulated own length B is absorbed; a round's
  // course springs take its section plus the growth of the residual R this round
  const segLam = segs.map((sg) => {
    const own = sg.s1 - sg.s0;
    const key = `${sg.region}:${sg.index}`;
    const st = acc.get(key) ?? { A: 0, B: 0, R: 0 };
    st.A += own - sg.len;
    st.B += tol * own;
    const Rn = Math.sign(st.A) * Math.max(0, Math.abs(st.A) - st.B);
    const eff = sg.len + Rn - st.R;
    st.R = Rn;
    acc.set(key, st);
    return own > 0 ? Math.min(2, Math.max(0.5, eff / own)) : 1;
  });
  const newShares = new Map<number, Share>();
  order.forEach((i, k) => {
    if (!(out.c[i] > 0)) return;
    const sc = 0.5 * (cumAt[k] + cumAt[k + 1]);
    const qs = segIdx(sc);
    const Si = mapS(sc, qs);
    // the node's share: its own interval through the map (continuous across segment boundaries)
    const a = mapS(cumAt[k]), b = mapS(cumAt[k + 1] - 1e-9 * C);
    newShares.set(i, { lo: Math.min(a, b), hi: Math.max(a, b) });
    const p = pointAt(poly, Si), nn = normalAt(poly, Si);
    const dh = counts(g, i) ? h[i] - hb : 0;
    out.qx[i] = p[0] + dh * nn[0]; out.qy[i] = p[1] + dh * nn[1]; out.has[i] = 1;
    out.S[i] = norm(poly, Si);
    const sg = segOf(sc);
    out.region[i] = sg.region; out.regionIndex[i] = sg.index;
    out.lam[i] = segLam[segs.indexOf(sg)];
  });
  out.roundKind[r] = kind;
  // the round's order for measuring, from the first corner's core
  let k0 = 0;
  while (k0 < m && 0.5 * (cumAt[k0] + cumAt[k0 + 1]) < base0 - 1e-12) k0++;
  const order2 = [...order.slice(k0), ...order.slice(0, k0)];
  out.courses.set(r, { round: r, kind, poly, dir: d, h: hb, order: order2, segments: segs.map((sg) => ({ region: sg.region as 2 | 3, index: sg.index, own: sg.s1 - sg.s0, len: sg.len })), corners: keys.map((key, q) => ({ key, vertex: vtx[q], nodes: order.slice(G[q][0], G[q][1] + 1) })) });
  return { poly, shares: newShares };
}

// ---------------------------------------------------------------------------------------------
// polygon detection (N10)
// ---------------------------------------------------------------------------------------------
/** a polygon is built over several rounds: a single cornered round is lace (stitches in spaces) */
export const POLY_MIN_RUN = 2;

/**
 * The polygon rounds of a piece worked from the centre, from the shared corner detector
 * (core/flatness/corners.ts `detectPolygon`, the chart's and the corner rule's): from its first
 * cornered round (later, past any round whose stitches differ in height by more than 1.5× — a
 * squaring round makes corners from height, not increases), every following round that has the n
 * corner groups (N36: of stitches of any heights, but for a star, whose points are its long stitches); at
 * least POLY_MIN_RUN of them. Corner entries: the place each group is worked into.
 */
export function polygonRuns(g: Graph, c: ArrayLike<number>, h?: ArrayLike<number>): { first: number; last: number; n: number; corners: Map<number, string[]> } | null {
  void c;
  const info = detectPolygon(g);
  if (!info) return null;
  const n = info.n, nR = g.rounds.length;
  const groupsAt = new Map<number, number[][]>();
  /** the round's corner groups: the detector's, else carried from the round below (cornerTargets' rule) */
  const groupsOf = (k: number): number[][] | null => {
    if (groupsAt.has(k)) return groupsAt.get(k)!;
    // a declared shape (guided detection): only its own corners; a round without them is carried
    let gs: number[][] | null = info.groups.get(k) ?? (info.declared ? [] : cornerGroups(g, k));
    if (gs.length !== n) {
      gs = null;
      const prev = k > 0 && k - 1 >= info.from ? groupsOf(k - 1) : null;
      const R = g.rounds[k];
      if (prev && R.first >= 0) {
        const out: number[][] = [];
        for (const ids of prev) {
          const lo = ids[0], hi = ids[ids.length - 1];
          const inside = g.spaces.filter((sp) => sp.round === k - 1 && sp.kind === 'chsp' && sp.chains.length > 0 && sp.chains[0] > lo && sp.chains[sp.chains.length - 1] < hi);
          const key = inside.length ? `s${inside[Math.floor((inside.length - 1) / 2)].id}` : `n${ids[Math.floor(ids.length / 2)]}`;
          const mine: number[] = [];
          for (let id = R.first; id <= R.last; id++) if (counts(g, id) && g.nodes[id].into.some((a) => keyOf(a) === key)) mine.push(id);
          if (!mine.length) { out.length = 0; break; }
          out.push(mine);
        }
        if (out.length === n) gs = out;
      }
    }
    if (gs) groupsAt.set(k, gs);
    return gs;
  };
  const keysOf = (k: number): string[] | null => {
    const groups = groupsOf(k);
    if (!groups) return null;
    // a corner group's first node with a leg (a group can start with a chain or a join stitch)
    const firsts = groups.map((ids) => ids.find((i) => g.nodes[i].into.length));
    if (firsts.some((i) => i === undefined)) return null;
    return firsts.map((i) => keyOf(g.nodes[i!].into[0]));
  };
  let first = info.from;
  while (first < nR && (first < 1 || (h && !evenHeights(g, first, h)) || !keysOf(first))) first++;
  const corners = new Map<number, string[]>();
  let last = first - 1;
  const star = starPolygon(g, info);
  for (let k = first; k < nR; k++) {
    if (star && h && !evenHeights(g, k, h)) break;   // N36
    const ks = keysOf(k);
    if (!ks) break;
    corners.set(k, ks);
    last = k;
  }
  // one cornered round on a squaring round (graded heights) that the pattern declares the polygon's
  // first round (`shape-from:`): the squaring round made the corners, the round on it is the
  // polygon's edge (not lace; undeclared, a graded round of petals is no squaring round)
  const onSquaring = !!h && info.declared && last === first && first - 1 === info.from && first - 1 >= 1 && !evenHeights(g, first - 1, h);
  if (last - first + 1 < POLY_MIN_RUN && !onSquaring) return null;
  return { first, last, n, corners };
}

/** No counting node of round r is more than 1.5× as tall as another (not a squaring round). */
export function evenHeights(g: Graph, r: number, h: ArrayLike<number>): boolean {
  let lo = Infinity, hi = 0;
  for (const i of roundIds(g, r)) if (counts(g, i)) { lo = Math.min(lo, h[i]); hi = Math.max(hi, h[i]); }
  return !(hi > 1.5 * lo);
}

/**
 * Pins for blocking an outline piece (viewer, physics.md §6 explicit pins): the outermost outline
 * round's stitches (and chain-space chains) at their reference positions — a border pinned to its
 * reference rectangle, a polygon to its polygon; a piece of rows alone: its perimeter (the last
 * row, the first and last stitch of every row, the foundation span). Null without an outline.
 */
export function outlinePins(net: { nNodes: number; graph: Graph; outline: Outline | null }): { node: number; x: number; y: number }[] | null {
  const o = net.outline;
  if (!o) return null;
  const rounds = [...o.courses.keys()].sort((a, b) => a - b);
  const ids: number[] = [];
  if (rounds.length) {
    for (const i of o.courses.get(rounds[rounds.length - 1])!.order) if (o.has[i] && o.c[i] > 0) ids.push(i);
  } else {
    const rows = o.roundKind.map((k, r) => (k === 'row' ? r : -1)).filter((r) => r >= 0);
    const set = new Set<number>(o.span);
    rows.forEach((r, k) => {
      const st = roundIds(net.graph, r).filter((i) => o.has[i] && o.c[i] > 0);
      if (!st.length) return;
      if (k === rows.length - 1) for (const i of st) set.add(i);
      set.add(st[0]); set.add(st[st.length - 1]);
    });
    ids.push(...[...set].sort((a, b) => a - b));
  }
  return ids.map((i) => ({ node: i, x: o.qx[i], y: o.qy[i] }));
}

// ---------------------------------------------------------------------------------------------
// half polygons worked in rows from a ring (N16)
// ---------------------------------------------------------------------------------------------
/**
 * SPEC_NOTES N16 — a half motif (`shape: half hexagon`: rows turned back and forth from a magic
 * ring, its corners at the chain spaces of each row): every round is a row; the first row's
 * counting stitches are worked into a magic ring and it has m − 1 ≥ 1 chain spaces between its
 * stitch groups. Its reference: the first row is half of a regular 2m-gon (m sides, the cut along
 * the diameter y = 0) of its own course length, its chain spaces' centres at the vertices, the ring
 * at the centre; each later row is the mitred outward offset of the row below by its mean height,
 * its two ends sliding along the cut; its corner groups (stitches worked into the corners of the
 * row below) are centred on the vertices by their inner chain space, everything else spread
 * linearly by its own course coordinate between corners and ends (a turned row runs the other
 * way). Q = that point + (h_i − h̄) along the edge's outward normal. Rest lengths of wales, shears,
 * wale bends, jogs and the ring spokes come from Q (applyOutline); course springs keep the widths.
 */
function halfLayout(g: Graph, out: Outline, h: ArrayLike<number>): boolean {
  const nR = g.rounds.length;
  if (nR < 2 || g.shape || !g.rounds.every((r) => r.kind === 'row')) return false;
  const ring = (a: Anchor) => 'space' in a && g.spaces[a.space].kind === 'ring' && g.spaces[a.space].chains.length === 0;
  const ids0 = roundIds(g, 0);
  const st0 = ids0.filter((i) => counts(g, i));
  if (!st0.length || !st0.every((i) => g.nodes[i].into.length > 0 && g.nodes[i].into.every(ring))) return false;
  const sp0 = g.spaces.filter((sp) => sp.kind === 'chsp' && sp.round === 0 && sp.chains.length > 0);
  const m = sp0.length + 1;
  if (m < 2) return false;
  // own course coordinates of a row in working order
  const own = (r: number) => {
    const ids = roundIds(g, r);
    const x = new Map<number, number>();
    let C = 0;
    for (const i of ids) { x.set(i, C + 0.5 * out.c[i]); C += out.c[i]; }
    return { ids, x, C };
  };
  const spaceCentre = (sp: { chains: number[] }, x: Map<number, number>) =>
    0.5 * (x.get(sp.chains[0])! - 0.5 * out.c[sp.chains[0]] + x.get(sp.chains[sp.chains.length - 1])! + 0.5 * out.c[sp.chains[sp.chains.length - 1]]);
  // polyline helpers (open): vertices V[0..m]
  type Line = P2[];
  const placeOn = (V: Line, cs: number[], C: number, x: number, dir: number, hi: number, hb: number, counting: boolean): [number, number, number] => {
    // own coordinate → (edge, fraction): knots 0, corner centres, C ↦ vertices 0..m (or m..0)
    const knots = [0, ...cs, C];
    let k = 0;
    while (k < knots.length - 2 && x > knots[k + 1]) k++;
    const f = knots[k + 1] > knots[k] ? Math.min(Math.max((x - knots[k]) / (knots[k + 1] - knots[k]), 0), 1) : 0.5;
    const a = dir > 0 ? V[k] : V[m - k], b = dir > 0 ? V[k + 1] : V[m - k - 1];
    const px = a[0] + f * (b[0] - a[0]), py = a[1] + f * (b[1] - a[1]);
    // outward normal of the edge (away from the centre)
    const ex = b[0] - a[0], ey = b[1] - a[1], L = Math.sqrt(ex * ex + ey * ey) || 1;
    let nx = ey / L, ny = -ex / L;
    if (nx * (px) + ny * (py) < 0) { nx = -nx; ny = -ny; }
    const dh = counting ? hi - hb : 0;
    return [px + dh * nx, py + dh * ny, k];
  };
  const cornerLen = (key: string): number => key.startsWith('s')
    ? g.spaces[Number(key.slice(1))].chains.reduce((a, ch) => a + out.c[ch], 0) : out.c[Number(key.slice(1))];
  // row 0: half of a regular 2m-gon whose side is the row's own length between two corners (its
  // ends stop at the cut: they lack the half corners a full round would have there)
  const r0 = own(0);
  if (!(r0.C > 0)) return false;
  sp0.sort((a, b) => a.chains[0] - b.chains[0]);
  let keys = sp0.map((sp) => `s${sp.id}`);
  const cs0 = sp0.map((sp) => spaceCentre(sp, r0.x));
  const inner: number[] = [];
  for (let q = 1; q < cs0.length; q++) inner.push(cs0[q] - cs0[q - 1]);
  const s0 = inner.length ? npMean(inner) : r0.C / m;
  const R0 = s0 / (2 * dsin(Math.PI / (2 * m)));
  let V: Line = [];
  for (let j = 0; j <= m; j++) V.push([R0 * dcos((Math.PI * j) / m), R0 * dsin((Math.PI * j) / m)]);
  for (const i of r0.ids) {
    if (!(out.c[i] > 0)) continue;
    const q = placeOn(V, cs0, r0.C, r0.x.get(i)!, 1, h[i], 0, false);
    out.qx[i] = q[0]; out.qy[i] = q[1]; out.has[i] = 1; out.region[i] = 1;
  }
  out.roundKind[0] = 'halfbase';
  let order = keys.slice();  // corner keys in arc order (end 0 → end m)
  for (let r = 1; r < nR; r++) {
    const R = own(r);
    if (!(R.C > 0)) break;
    // corner groups: the row's counting nodes worked into the corners below, in working order
    const groups: { key: string; nodes: number[] }[] = [];
    for (const i of R.ids) {
      if (!counts(g, i)) continue;
      const k = g.nodes[i].into.map(keyOf).find((x) => order.includes(x));
      if (k === undefined) continue;
      const gp = groups.find((x) => x.key === k);
      if (gp) gp.nodes.push(i); else groups.push({ key: k, nodes: [i] });
    }
    if (groups.length !== m - 1) break;
    const dir = order.indexOf(groups[0].key) === 0 ? 1 : -1;
    if (groups.some((gp, q) => order.indexOf(gp.key) !== (dir > 0 ? q : m - 2 - q))) break;
    // the corner's centre: its inner chain space, else its middle stitch
    const cs: number[] = [];
    const next: string[] = [];
    for (const gp of groups) {
      const lo = gp.nodes[0], hiN = gp.nodes[gp.nodes.length - 1];
      const inside = g.spaces.filter((sp) => sp.kind === 'chsp' && sp.round === r && sp.chains.length > 0 && sp.chains[0] > lo && sp.chains[sp.chains.length - 1] < hiN);
      if (inside.length) { const sp = inside[Math.floor((inside.length - 1) / 2)]; cs.push(spaceCentre(sp, R.x)); next.push(`s${sp.id}`); }
      else { const mid = gp.nodes[Math.floor(gp.nodes.length / 2)]; cs.push(R.x.get(mid)!); next.push(`n${mid}`); }
    }
    // the offset polyline: interior vertices mitred, the ends on the cut (y = 0)
    const hb = npMean(R.ids.filter((i) => counts(g, i)).map((i) => h[i]));
    if (!(hb > 0)) break;
    const nrm: P2[] = [];
    for (let j = 0; j < m; j++) {
      const a = V[j], b = V[j + 1];
      const ex = b[0] - a[0], ey = b[1] - a[1], L = Math.sqrt(ex * ex + ey * ey) || 1;
      let nx = ey / L, ny = -ex / L;
      if (nx * (a[0] + b[0]) + ny * (a[1] + b[1]) < 0) { nx = -nx; ny = -ny; }
      nrm.push([nx, ny]);
    }
    const W: Line = [];
    for (let j = 0; j <= m; j++) {
      if (j === 0 || j === m) {
        // the offset edge meets the cut line y = 0
        const e = j === 0 ? 0 : m - 1;
        const a = V[e], b = V[e + 1], nn = nrm[e];
        const pa: P2 = [a[0] + hb * nn[0], a[1] + hb * nn[1]], pb: P2 = [b[0] + hb * nn[0], b[1] + hb * nn[1]];
        const dy = pb[1] - pa[1];
        const t = Math.abs(dy) > 1e-12 ? -pa[1] / dy : 0;
        W.push([pa[0] + t * (pb[0] - pa[0]), 0]);
      } else {
        const a = nrm[j - 1], b = nrm[j];
        const d = 1 + a[0] * b[0] + a[1] * b[1];
        W.push([V[j][0] + (hb * (a[0] + b[0])) / d, V[j][1] + (hb * (a[1] + b[1])) / d]);
      }
    }
    // N10's corner sections on the new polyline: corner q (vertex q + 1 in arc order) gets the
    // corner entry's length below plus its fan 2·h·tan(θ/2), centred on the vertex; its group's core
    // (centred on its inner chain space, no longer than the section) maps onto it, the stitches
    // between onto the straight runs between sections, the ends onto the end edges
    const cum: number[] = [0];
    for (let j = 0; j < m; j++) cum.push(cum[j] + Math.hypot(W[j + 1][0] - W[j][0], W[j + 1][1] - W[j][1]));
    const Ltot = cum[m];
    const knotsOwn: number[] = [0], knotsArc: number[] = [dir > 0 ? 0 : Ltot];
    for (let q = 0; q < groups.length; q++) {
      const arcIdx = order.indexOf(groups[q].key);          // corner index in arc order
      const j = arcIdx + 1;                                 // its vertex
      const a = nrm[j - 1], b = nrm[j];
      const cr = Math.abs(a[0] * b[1] - a[1] * b[0]), dt = a[0] * b[0] + a[1] * b[1];
      const e = 1 + dt > 1e-12 ? (hb * cr) / (1 + dt) : 0;
      const prevLen = cornerLen(order[arcIdx]);
      const need = prevLen + 2 * e;
      const gp = groups[q];
      const g0 = R.x.get(gp.nodes[0])! - 0.5 * out.c[gp.nodes[0]], g1 = R.x.get(gp.nodes[gp.nodes.length - 1])! + 0.5 * out.c[gp.nodes[gp.nodes.length - 1]];
      let c0 = g0, c1 = g1;
      if (g1 - g0 > need) { c0 = Math.min(Math.max(cs[q] - 0.5 * need, g0), g1 - need); c1 = c0 + need; }
      knotsOwn.push(c0, c1);
      knotsArc.push(cum[j] - dir * 0.5 * need, cum[j] + dir * 0.5 * need);
    }
    knotsOwn.push(R.C); knotsArc.push(dir > 0 ? Ltot : 0);
    const arcOf = (x: number): number => {
      let k = 0;
      while (k < knotsOwn.length - 2 && x > knotsOwn[k + 1]) k++;
      const f = knotsOwn[k + 1] > knotsOwn[k] ? Math.min(Math.max((x - knotsOwn[k]) / (knotsOwn[k + 1] - knotsOwn[k]), 0), 1) : 0.5;
      return knotsArc[k] + f * (knotsArc[k + 1] - knotsArc[k]);
    };
    for (const i of R.ids) {
      if (!(out.c[i] > 0)) continue;
      const S = Math.min(Math.max(arcOf(R.x.get(i)!), 0), Ltot);
      let j = 0;
      while (j < m - 1 && S > cum[j + 1]) j++;
      const f = cum[j + 1] > cum[j] ? (S - cum[j]) / (cum[j + 1] - cum[j]) : 0;
      const px = W[j][0] + f * (W[j + 1][0] - W[j][0]), py = W[j][1] + f * (W[j + 1][1] - W[j][1]);
      const dh = counts(g, i) ? h[i] - hb : 0;
      out.qx[i] = px + dh * nrm[j][0]; out.qy[i] = py + dh * nrm[j][1]; out.has[i] = 1; out.region[i] = 1;
    }
    out.roundKind[r] = 'half';
    V = W;
    // corner keys for the next row, in arc order
    order = dir > 0 ? next : next.slice().reverse();
    keys = order;
  }
  return out.roundKind[1] === 'half';
}

/**
 * Round 9: a strip mitred round a rectangle (the edging designer's frames): rows worked along a
 * foundation whose later rows each make the same K ≥ 1 corner groups `(a sts, ch 1, a sts)` stacked
 * one on the other (row 2 into a stitch of row 1, each later row into the ch-1 space of the row below).
 * Laid straight, the corners would fan out of the row; a blocker pins the frame as the rectangle it
 * makes: the strip turns 90° at each corner (clockwise, the rows growing outward), the foundation the
 * inner edge, each corner group on the mitre (the diagonal: a node d above the inner edge at its
 * corner stands d out along both sides' normals). The strip's two ends (sewn together, not in the
 * graph) stay as they fall. Positions only: the layout's lengths are re-read from them (N8).
 */
function mitreRows(g: Graph, out: Outline, r1: number, last: number, rowIds: (r: number) => number[], opts: OutlineOptions = {}, h?: ArrayLike<number>): void {
  if (last <= r1) return;
  const n = g.nodes.length;
  const place = (i: number) => { const a = g.nodes[i]?.into[0]; return a === undefined ? '' : 'space' in a ? `s${a.space}` : `n${a.node}`; };
  // the corners: the corner groups of the highest row that has any (a lower row may have V stitches
  // too), traced down the column they stack in — each worked into the ch-1 space of the group below,
  // the lowest into a stitch: the apex on the inner edge
  const groupsOf = (r: number) => g.spaces.filter((sp) => {
    if (sp.kind !== 'chsp' || sp.round !== r || sp.chains.length < 1 || sp.chains.length > 3) return false;
    const a = sp.chains[0] - 1, b = sp.chains[sp.chains.length - 1] + 1;
    return a >= 0 && b < n && counts(g, a) && counts(g, b) && g.nodes[a].round === r && g.nodes[b].round === r
      && place(a) !== '' && place(a) === place(b) && sp.chains.every((c) => out.has[c]);
  });
  let top = -1;
  for (let r = last; r > r1 && top < 0; r--) if (groupsOf(r).length) top = r;
  if (top < 0) return;
  const cols: Map<number, number>[] = [];     // per corner: row -> x
  const cornerCh = new Set<number>();          // the first chain of each corner group's chain
  const apexNodes: number[] = [];              // the stitch each corner column stands on (its apex)
  for (const sp0 of groupsOf(top).sort((p, q) => out.qx[p.chains[0]] - out.qx[q.chains[0]])) {
    const col = new Map<number, number>();
    let sp: typeof sp0 | undefined = sp0;
    while (sp) {
      col.set(sp.round, npMean(sp.chains.map((c) => out.qx[c])));
      cornerCh.add(sp.chains[0]);
      const a0: Graph['nodes'][number]['into'][number] | undefined = g.nodes[sp.chains[0] - 1].into[0];
      if (!a0) return;
      if ('space' in a0) { const below: typeof sp0 = g.spaces[a0.space]; if (!groupsOf(below.round).includes(below)) return; sp = below; }
      else { if (!out.has[a0.node]) return; col.set(g.nodes[a0.node].round, out.qx[a0.node]); apexNodes.push(a0.node); sp = undefined; }
    }
    cols.push(col);
  }
  const K = cols.length;
  const low = (col: Map<number, number>) => Math.min(...col.keys());
  // (round 10) a mitre's corners stack: each column holds corner groups in two rows or more besides its
  // apex, and a strip turned round a rectangle has at most four (a row of V stitches over a
  // row, `(dc, ch 1, dc) in next st` ×10 under clover rings, is not ten corners)
  if (K < 1 || K > 4 || cols.some((col) => low(col) !== r1 || col.size < 3)) return;
  // … and the strip grows at them: a corner adds stitches every row (its outer edge longer), at least
  // one a corner a row from the apex row to the top — columns of V stitches over V stitches with the
  // stitches either side skipped (`sk next st, (dc, ch 1, dc) in next ch-1 sp, sk next st`, an
  // insertion) keep their count and are no corners
  const stitchesOf = (r: number) => rowIds(r).filter((i) => counts(g, i)).length;
  if (stitchesOf(top) - stitchesOf(r1) < K * (top - r1)) return;
  const X = new Map<number, number[]>();
  for (let r = r1; r <= last; r++) if (cols.every((col) => col.has(r))) X.set(r, cols.map((col) => col.get(r)!));
  const ap = X.get(r1)!;
  if (ap.some((x, j) => j > 0 && !(x > ap[j - 1]))) return;
  let y0 = Infinity;
  for (let i = 0; i < n; i++) if (out.has[i] && g.nodes[i].round <= r1) y0 = Math.min(y0, out.qy[i]);
  if (!Number.isFinite(y0)) return;
  // directions of the K + 1 runs, the inner corners
  const t: P2[] = [[1, 0]];
  for (let j = 0; j < K; j++) { const [tx, ty] = t[j]; t.push([ty, -tx]); }
  const nrm = (j: number): P2 => [-t[j][1], t[j][0]];
  const C: P2[] = [[ap[0], y0]];
  for (let j = 1; j < K; j++) C.push([C[j - 1][0] + t[j][0] * (ap[j] - ap[j - 1]), C[j - 1][1] + t[j][1] * (ap[j] - ap[j - 1])]);
  const xsOf = (r: number): number[] => { for (let q = Math.min(r, last); q >= r1; q--) if (X.has(q)) return X.get(q)!; return ap; };
  if (opts.evenSides === true) {
    // (round 12) Row 1 carries the corner increase (`2a+1 sts in` the corner chain, generator 2): each
    // apex stitch is one of three or more worked into one foundation node — the corners are sized from
    // the foundation, so the apex is the foundation's corner, not Row 1's centre line
    const fan = (i: number) => {
      const a = g.nodes[i].into[0];
      if (!a || !('node' in a)) return 0;
      return rowIds(r1).filter((j) => counts(g, j) && g.nodes[j].into.some((b) => 'node' in b && b.node === a.node && !b.part)).length;
    };
    const fromFoundation = apexNodes.length === K && apexNodes.every((i) => fan(i) >= 3);
    evenMitre(g, out, r1, last, rowIds, h, K, t, nrm, ap, X, xsOf, y0, cornerCh, fromFoundation);
    return;
  }
  for (let i = 0; i < n; i++) {
    if (!out.has[i] || g.nodes[i].round > last) continue;
    const xs = xsOf(Math.max(r1, g.nodes[i].round));
    const x = out.qx[i], d = out.qy[i] - y0;
    let k = 0;
    while (k < K && xs[k] < x) k++;
    const j = Math.max(0, k - 1);                     // the corner it is measured from
    const tj = k === 0 ? t[0] : t[k];
    const [n0, n1] = [nrm(j), nrm(j + 1)];
    const u = x - xs[j];
    out.qx[i] = C[j][0] + d * (n0[0] + n1[0]) + u * tj[0];
    out.qy[i] = C[j][1] + d * (n0[1] + n1[1]) + u * tj[1];
  }
}

/**
 * Round 11 (`OutlineOptions.evenSides`): the mitred strip laid side by side from mitre to mitre.
 * The edging designer sizes each row's corner increase by its centre's distance from Row 1's centre
 * (docs/edging_designer.md, round 2: 8·d more length a row), so the corner apex is Row 1's centre
 * line, not the foundation: there a row's middle (a stitch's width is taken at its middle) needs the
 * inner side's length plus 2·d_c, d_c its middle's height above that line. Each row's stitches between
 * two corner columns span exactly that, evenly; their tops stand h/2 clear of each mitre, where the
 * corner chain (on the mitre) bridges the opening; the end runs reach the fourth corner's mitre
 * likewise (three corners: the strip's two ends sewn there). The foundation (below the apex line)
 * lies straight under Row 1 along each side, its inner corner left a little open. Round 9 laid each
 * row at its straight spacing from the corner before, so every row ended 2d off the next mitre
 * (Row 1 short, the corner stitches piled up past it or torn from it) and the ends fell short.
 */
function evenMitre(g: Graph, out: Outline, r1: number, last: number, rowIds: (r: number) => number[], h: ArrayLike<number> | undefined,
  K: number, t: P2[], nrm: (j: number) => P2, ap: number[], X: Map<number, number[]>, xsOf: (r: number) => number[], y0: number, corners: Set<number>,
  fromFoundation = false): void {
  const n = g.nodes.length;
  const hRow = new Map<number, number>(), top = new Map<number, number>();
  for (let r = 0; r <= last; r++) {
    const st = rowIds(r).filter((i) => counts(g, i) && out.has[i]);
    if (!st.length) continue;
    hRow.set(r, h ? npMean(st.map((i) => h[i])) : 0);
    top.set(r, npMean(st.map((i) => out.qy[i])));
  }
  const ya = fromFoundation ? y0 : (top.get(r1) ?? y0) - 0.5 * (hRow.get(r1) ?? 0);
  const C: P2[] = [[ap[0], ya]];
  for (let j = 1; j < K; j++) C.push([C[j - 1][0] + t[j][0] * (ap[j] - ap[j - 1]), C[j - 1][1] + t[j][1] * (ap[j] - ap[j - 1])]);
  // each row's extent (outer edges of its first and last nodes) and the foundation's, for the end runs
  const lo = new Map<number, number>(), hi = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    if (!out.has[i] || g.nodes[i].round > last) continue;
    const r = g.nodes[i].round, c = 0.5 * out.c[i];
    lo.set(r, Math.min(lo.get(r) ?? Infinity, out.qx[i] - c)); hi.set(r, Math.max(hi.get(r) ?? -Infinity, out.qx[i] + c));
  }
  const lo0 = lo.get(0) ?? ap[0], hi0 = hi.get(0) ?? ap[K - 1];
  // the corner chain's width in a row that has corner groups (the designer counts it in the row's
  // length, as a stitch width): the run leaves it that room at the mitre
  const cw = new Map<number, number>();
  for (const sp of g.spaces) if (sp.kind === 'chsp' && X.has(sp.round) && sp.round > r1 && sp.chains.every((c) => out.has[c]) && corners.has(sp.chains[0])) {
    let L = 0;
    for (const c of sp.chains) L += out.c[c];
    cw.set(sp.round, L);
  }
  const ends = K === 3;
  const pairs = ends ? stripEnds(g, out, last) : [];
  out.rise = new Float64Array(n).fill(NaN);
  for (let i = 0; i < n; i++) {
    if (!out.has[i] || g.nodes[i].round > last) continue;
    const r = g.nodes[i].round;
    const xs = xsOf(Math.max(r1, r));
    const x = out.qx[i], d = out.qy[i] - ya;
    out.rise[i] = d;
    let k = 0;
    while (k < K && xs[k] < x) k++;
    const j = Math.max(0, k - 1);
    const tj = t[k];
    // (with the apex on the foundation, the foundation chain lies on that line: it is laid as below it)
    if (d < 0 || (fromFoundation && d <= 1e-9)) {
      // below the apex line (the foundation, the inner edge): from inner mitre to inner mitre, its
      // corner shortened by |d| a side (it lies on the inside of the turn, eased in, not crossing)
      let u = x - xs[j];
      if (k >= 1 && k < K && xs[k] - xs[j] > 1e-9) u *= Math.max(0.5, (ap[k] - ap[j] + 2 * d) / (xs[k] - xs[j]));
      else if (ends && k === 0 && xs[0] - (lo.get(r) ?? x) > 1e-9) u *= Math.max(0.5, (ap[0] - lo0 + 2 * d) / (ap[0] - lo0));
      else if (ends && k === K && (hi.get(r) ?? x) - xs[K - 1] > 1e-9) u *= Math.max(0.5, (hi0 - ap[K - 1] + 2 * d) / (hi0 - ap[K - 1]));
      const [n0, n1] = [nrm(j), nrm(j + 1)];
      out.qx[i] = C[j][0] + d * (n0[0] + n1[0]) + u * tj[0];
      out.qy[i] = C[j][1] + d * (n0[1] + n1[1]) + u * tj[1];
      continue;
    }
    // (the run's length from its row's tops, so a loop standing over the row keeps its shape)
    const hm = hRow.get(r) ?? 0, dc = Math.max(0, (top.has(r) ? top.get(r)! - ya : d) - 0.5 * hm);
    let u = x - xs[j];
    if (k >= 1 && k < K && xs[k] - xs[j] > 1e-9) {
      const Lc = ap[k] - ap[j] + 2 * dc, wc = cw.get(r) ?? 0;
      u = Math.abs(u) < 1e-9 ? 0 : Math.abs(x - xs[k]) < 1e-9 ? Lc + hm : 0.5 * (hm + wc) + (u * (Lc - wc)) / (xs[k] - xs[j]);
    } else if (ends && k === 0 && xs[0] - (lo.get(r) ?? x) > 1e-9) { const wc = 0.5 * (cw.get(r) ?? 0); u = Math.abs(u) < 1e-9 ? 0 : -0.5 * (hm + wc) + (u * (ap[0] - lo0 + 2 * dc - wc)) / (xs[0] - lo.get(r)!); }
    else if (ends && k === K && (hi.get(r) ?? x) - xs[K - 1] > 1e-9) { const wc = 0.5 * (cw.get(r) ?? 0); u = Math.abs(u) < 1e-9 ? 0 : 0.5 * (hm + wc) + (u * (hi0 - ap[K - 1] + 2 * dc - wc)) / (hi.get(r)! - xs[K - 1]); }
    if (r === last && (Math.abs(u) < 1e-9 || (k < K && Math.abs(x - xs[k]) < 1e-9))) (out.mitre ??= []).push(i);
    // (N40) … and every node straight out from its place along the side: measured from its corner's mitre at
    // the height of the row's tops, not at its own height, which leaned rings, fans and arches over by 45 degrees
    // (a node on the mitre itself, the corner's chain, stays on it)
    const da = Math.abs(u) < 1e-9 ? d : dc + 0.5 * hm, [n0, n1] = [nrm(j), nrm(j + 1)], [a0, a1] = k === 0 ? [d, da] : [da, d];
    out.qx[i] = C[j][0] + a0 * n0[0] + a1 * n1[0] + u * tj[0];
    out.qy[i] = C[j][1] + a0 * n0[1] + a1 * n1[1] + u * tj[1];
  }
  // N54: the two ends come to one corner when the first run is as long as the side across from it, and so is the last: the
  // rectangle closes, to within the width of the two stitches that would meet there. Every row's ends then face each other
  // across that corner's mitre, half a row's height clear of it
  const near = pairs.length ? out.c[pairs[0][0]] + out.c[pairs[0][1]] : 0;
  const off = Math.max(Math.abs(ap[0] - lo0 - (ap[2] - ap[1])), Math.abs(hi0 - ap[2] - (ap[1] - ap[0])));
  if (pairs.length && off <= near) out.sewn = pairs.map(([a, b]) => ({ a, b, gap: 0.5 * (out.c[a] + out.c[b]) }));
}

/**
 * The two ends of a strip worked along its foundation, row by row (N54): the foundation's two end chains that hold a stitch,
 * then the first and the last stitch of each row, of those worked into the row below. None when a row has no two
 * ends, or when anything is worked after the last row or into a row's end: the end is then an edge of its own.
 */
function stripEnds(g: Graph, out: Outline, last: number): [number, number][] {
  if (last !== g.rounds.length - 1) return [];
  const end = new Map<number, [number, number]>(), foot = heldChains(g, out), add = (r: number, i: number) => {
    const e = end.get(r);
    if (!e) end.set(r, [i, i]); else { if (out.qx[i] < out.qx[e[0]]) e[0] = i; if (out.qx[i] > out.qx[e[1]]) e[1] = i; }
  };
  for (const c of foot) add(-1, c);
  const under = (nd: Graph['nodes'][number], a: Graph['nodes'][number]['into'][number]) =>
    ('node' in a ? g.nodes[a.node].round < nd.round || foot.includes(a.node) : g.spaces[a.space].round < nd.round);
  for (const nd of g.nodes) {
    if (nd.into.some((a) => 'node' in a && a.part === 'side')) return [];
    if (counts(g, nd.id) && out.has[nd.id] && nd.into.every((a) => under(nd, a))) add(nd.round, nd.id);
  }
  const rows = [...end.keys()].sort((p, q) => p - q).map((r) => end.get(r)!);
  const all = g.nodes.every((nd) => !counts(g, nd.id) || !out.has[nd.id] || end.has(nd.round));
  return foot.length && all && rows.every(([a, b]) => a !== b) ? rows : [];
}

/** The foundation's chains that hold a stitch (N54), in the order the stitches are made. */
function heldChains(g: Graph, out: Outline): number[] {
  const span = new Set(out.span), held = new Set<number>();
  for (const nd of g.nodes) for (const a of nd.into) if ('node' in a && !a.part && span.has(a.node) && out.has[a.node]) held.add(a.node);
  return [...held];
}

/** A short-row wedge: rows a..p−1 leave `held` (stitches of row a − 1), row p picks them up again. */
export interface Wedge { a: number; p: number; held: number[] }

/**
 * Round 11 (`OutlineOptions.wedges`): the short-row wedges of a row piece (notation 3.15). A counting
 * stitch of row q that no row works until row p ≥ q + 2 (`leave rem sts unworked`, then `dc in next 5
 * sts` over it), the rows between all short: rows q + 1 … p − 1 are a wedge (the edging designer's
 * crosswise corner, docs/edging_designer.md round 3). Stitches held for good (a crosswise fan left out
 * of every later row) are none: nothing picks them up. Overlapping (nested) short rows are none either.
 */
export function findWedges(g: Graph, r1: number, last: number, rowIds: (r: number) => number[]): Wedge[] {
  const n = g.nodes.length;
  const firstWorker = new Int32Array(n).fill(-1);
  for (let j = 0; j < n; j++) for (const a of g.nodes[j].into) {
    if (!('node' in a) || a.part) continue;
    const r = g.nodes[j].round;
    if (firstWorker[a.node] < 0 || r < firstWorker[a.node]) firstWorker[a.node] = r;
  }
  const out: Wedge[] = [];
  for (let q = r1; q + 2 <= last; q++) {
    const by = new Map<number, number[]>();
    for (const c of rowIds(q)) {
      if (!counts(g, c)) continue;
      const p = firstWorker[c];
      if (p < q + 2 || p > last) continue;
      let ok = true;
      for (let r = q + 1; r < p; r++) if (g.rounds[r].kind !== 'row' || !g.rounds[r].short) ok = false;
      // … every wedge row as wide (its stitches not in a chain loop): a pair of short rows over the
      // same outer stitches, not rows each shorter than the last (a bump: N8's stepped rows)
      const band = (r: number) => rowIds(r).filter((i) => counts(g, i) && !g.nodes[i].into.some((a) => 'space' in a)).length;
      for (let r = q + 2; r < p; r++) if (band(r) !== band(q + 1)) ok = false;
      if (ok) by.set(p, [...(by.get(p) ?? []), c]);
    }
    for (const [p, held] of by) out.push({ a: q + 1, p, held });
  }
  // nested short rows (`sc in next 8 sts, leave rem sts unworked`, then `sc in next 4 sts, leaving 4
  // sts unworked` inside them: a bump in the middle of a piece, N8's stepped rows) are no wedge: a
  // wedge's rows hold nothing that a later row picks up, and no two wedges overlap
  return out.filter((w) => !out.some((v) => v !== w && v.a < w.p && w.a < v.p));
}

/** N32: a strip is a frame when its wedges turn it once round within this (radians: 15°) … */
export const FRAME_TURN = Math.PI / 12;
/** … and is laid closed when no wedge has to open or shut by more than this share of its angle. */
export const FRAME_EASE = 0.3;

/**
 * N32 (2026-12-22): a strip whose wedges turn it once round is a frame, its two ends sewn together at the
 * last corner (the edging designer's crosswise frame). The wedges' own angles bring the last row back only
 * nearly to the foundation: the designer's first side is three rows longer than the third and its corners
 * add up to 363°, so the strip's end was laid over its first rows. The frame is laid closed, as it is sewn:
 * the wedges ease open or shut, each by the smallest share of its angle (least squares, Newton on the three
 * conditions), so that the last row's tops meet the foundation chain, half a chain's width off it. A strip
 * that turns less or more than once round (FRAME_TURN; generator 1's corners add up to 292°), or would
 * need more than FRAME_EASE of a wedge, is no closed frame and stays open. Returns the stitches of the last row that meet the
 * foundation (none: open).
 */
function closeFrame(plan: { w: Wedge; Y0: number; dY: number; xp: number; sgn: number; theta: number }[], g: Graph, out: Outline,
  er: Int32Array, h: ArrayLike<number>, rowIds: (r: number) => number[]): number[] {
  const K = plan.length;
  if (K < 3 || plan.some((q) => q.sgn !== plan[0].sgn)) return [];
  // the last row across the band, its middle on the straight layout; the foundation it is sewn to
  let last = -1;
  for (let i = 0; i < er.length; i++) if (out.has[i] && er[i] === g.nodes[i].round) last = Math.max(last, er[i]);
  if (last < plan[K - 1].w.p) return [];
  const band = rowIds(last).filter((i) => counts(g, i) && out.has[i] && g.nodes[i].into.some((a) => 'node' in a && !a.part));
  if (!band.length) return [];
  const xm = npMean(band.map((i) => out.qx[i])), ym = npMean(band.map((i) => out.qy[i])), total = plan[0].sgn * 2 * Math.PI;
  if (Math.abs(plan.reduce((v, q) => v + q.theta, 0) - 2 * Math.PI) > FRAME_TURN) return [];
  const base = rowIds(0).filter((i) => out.has[i] && g.nodes[i].type === 'ch');
  const seam = base.length ? 0.5 * npMean(base.map((i) => out.c[i])) : 0.5 * h[band[0]];
  const e = new Array<number>(K).fill(0);
  for (let it = 0; it < 12; it++) {
    const th = plan.map((q, k) => q.sgn * q.theta * (1 + e[k]));
    const map = (x: number, y: number, from: number): P2 => {
      for (let k = from; k >= 0; k--) {
        const q = plan[k], c = dcos(th[k]), sn = dsin(th[k]), vx = x - q.xp, vy = y - q.Y0 - q.dY;
        x = q.xp + c * vx - sn * vy; y = q.Y0 + sn * vx + c * vy;
      }
      return [x, y];
    };
    const E = map(xm, ym, K - 1);
    const r = [xm - E[0], -seam - E[1], total - th.reduce((a, b) => a + b, 0)];
    if (it > 0 && Math.abs(r[0]) + Math.abs(r[1]) < 1e-10 && Math.abs(r[2]) < 1e-12) break;
    // a wedge's share moves the end about its pivot, where the wedges before it have put that
    const J = plan.map((q, k) => { const p = map(q.xp, q.Y0, k - 1), t = q.sgn * q.theta; return [-(E[1] - p[1]) * t, (E[0] - p[0]) * t, t]; });
    const A = [0, 1, 2].map((a) => [0, 1, 2].map((b) => J.reduce((v, j) => v + j[a] * j[b], 0)));
    const det = (m: number[][]) => m[0][0] * (m[1][1] * m[2][2] - m[1][2] * m[2][1]) - m[0][1] * (m[1][0] * m[2][2] - m[1][2] * m[2][0]) + m[0][2] * (m[1][0] * m[2][1] - m[1][1] * m[2][0]);
    const D = det(A);
    if (!(Math.abs(D) > 1e-9)) return [];
    const l = [0, 1, 2].map((q) => det(A.map((row, a) => row.map((v, b) => (b === q ? r[a] : v)))) / D);
    for (let k = 0; k < K; k++) e[k] += J[k][0] * l[0] + J[k][1] * l[1] + J[k][2] * l[2];
  }
  if (e.some((x) => !(Math.abs(x) <= FRAME_EASE))) return [];
  plan.forEach((q, k) => { q.theta *= 1 + e[k]; });
  return band;
}

/**
 * Round 11: a strip with short-row wedges is turned at each, not stacked straight. Row by row the
 * layout above stacks the rows of a wedge as if they ran the whole band (each its height higher);
 * but they work only the outer stitches, the held ones the pivot: at the band's outer edge (distance
 * ρ from the pivot, the boundary between the held and the worked stitches of the row under the wedge)
 * the wedge stands its rows' height H, at the pivot nothing, so it turns the strip by θ = H/ρ (the
 * designer's θ = 2·m·h / ((W − s)·w)). Each wedge row is turned about the pivot by its share of θ, every
 * later row by θ (the wedge's straight height taken out), the last wedge first so the turns compose. A
 * row worked into row ends (the heading along the straight side) is laid stitch by stitch beside the
 * row end it is worked into and turns with that row. Positions only: the layout's lengths are re-read.
 */
function turnWedges(g: Graph, out: Outline, wedges: Wedge[], yStart: Map<number, number>, yEnd: number, headingRows: number[],
  h: ArrayLike<number>, rowIds: (r: number) => number[]): void {
  const n = g.nodes.length;
  const ys = (r: number) => yStart.get(r) ?? yEnd;
  const er = new Int32Array(n);
  for (let i = 0; i < n; i++) er[i] = g.nodes[i].round;
  // the heading: each stitch beside the row end it is worked into (the straight layout spread them
  // evenly over the whole side, wedge rows included, which no longer reach it)
  for (const hr of headingRows) {
    const ids = rowIds(hr), st = ids.filter((i) => counts(g, i) && out.has[i] && g.nodes[i].into[0] && 'node' in g.nodes[i].into[0]);
    if (!st.length) continue;
    const off = new Map<number, [number, number, number]>();
    for (const i of ids) {
      if (!out.has[i] || st.includes(i)) continue;
      let j = st[0];
      for (const k of st) if (Math.abs(k - i) < Math.abs(j - i)) j = k;
      off.set(i, [j, out.qx[i] - out.qx[j], out.qy[i] - out.qy[j]]);
    }
    const anc = (i: number) => (g.nodes[i].into[0] as { node: number }).node;
    const down = out.qy[anc(st[0])] >= out.qy[anc(st[st.length - 1])];
    const groups = new Map<number, number[]>();
    for (const i of st) groups.set(anc(i), [...(groups.get(anc(i)) ?? []), i]);
    for (const [a, grp] of groups) {
      const ha = h[a] > 0 ? h[a] : npMean(grp.map((i) => h[i]));
      grp.forEach((i, k) => {
        const sg = Math.sign(out.qx[i] - out.qx[a]) || 1;
        const f = (k + 0.5) / grp.length;
        out.qx[i] = out.qx[a] + sg * (0.5 * out.c[a] + h[i]);
        out.qy[i] = out.qy[a] - ha + (down ? 1 - f : f) * ha;
        er[i] = g.nodes[a].round;
      });
    }
    for (const [i, [j, dx, dy]] of off) { out.qx[i] = out.qx[j] + dx; out.qy[i] = out.qy[j] + dy; er[i] = er[j]; }
  }
  // each wedge's pivot and turn, from the straight layout
  const plan = wedges.map((w) => {
    const q = w.a - 1;
    const Y0 = ys(w.a), dY = ys(w.p) - Y0;
    const A = new Set<number>();
    for (const i of rowIds(w.a)) if (counts(g, i)) for (const a of g.nodes[i].into) if ('node' in a && !a.part && g.nodes[a.node].round === q && out.has[a.node]) A.add(a.node);
    const H = w.held.filter((c) => out.has[c]);
    if (!A.size || !H.length || !(dY > 0)) return null;
    const ax = [...A].map((i) => out.qx[i]), hx = H.map((i) => out.qx[i]);
    const sgn = Math.sign(npMean(ax) - npMean(hx)) || 1;
    const xh = sgn > 0 ? Math.max(...H.map((i) => out.qx[i] + 0.5 * out.c[i])) : Math.min(...H.map((i) => out.qx[i] - 0.5 * out.c[i]));
    const xa = sgn > 0 ? Math.min(...[...A].map((i) => out.qx[i] - 0.5 * out.c[i])) : Math.max(...[...A].map((i) => out.qx[i] + 0.5 * out.c[i]));
    const xp = 0.5 * (xh + xa);
    // the band: counting stitches of the wedge rows worked into stitches (a fan in a loop is not band)
    let rho = 0, Hb = 0;
    for (let r = w.a; r < w.p; r++) {
      const band = rowIds(r).filter((i) => counts(g, i) && out.has[i] && g.nodes[i].into.some((a) => 'node' in a && !a.part));
      if (!band.length) continue;
      Hb += npMean(band.map((i) => h[i]));
      for (const i of band) rho = Math.max(rho, sgn * (out.qx[i] - xp) + 0.5 * out.c[i]);
    }
    if (!(rho > 0) || !(Hb > 0)) return null;
    return { w, Y0, dY, xp, sgn, theta: Hb / rho };
  });
  const band = closeFrame(plan.filter((q) => q !== null), g, out, er, h, rowIds);
  for (let k = plan.length - 1; k >= 0; k--) {
    const P = plan[k];
    if (!P) continue;
    const { w, Y0, dY, xp, sgn, theta } = P;
    for (let i = 0; i < n; i++) {
      if (!out.has[i] || er[i] < w.a) continue;
      let ang: number, vx = out.qx[i] - xp, vy: number;
      if (er[i] >= w.p) { ang = sgn * theta; vy = out.qy[i] - Y0 - dY; }
      else { const yr = ys(er[i] + 1); ang = (sgn * theta * (yr - Y0)) / dY; vy = out.qy[i] - yr; }
      const c = dcos(ang), sn = dsin(ang);
      out.qx[i] = xp + c * vx - sn * vy;
      out.qy[i] = Y0 + sn * vx + c * vy;
    }
  }
  // N54: the closed frame's last row meets the foundation, each stitch the nearest chain that holds one, when the two are
  // equally long (to within a stitch at each end) and nothing is worked into the last row
  if (!band.length || g.rounds.some((R) => R.kind === 'round')) return;
  const base = heldChains(g, out), long = (v: number[]) => v.reduce((x, i) => x + out.c[i], 0);
  const free = (i: number) => !g.nodes.some((nd) => nd.round > g.nodes[i].round && nd.into.some((a) => 'node' in a && a.node === i && !a.part));
  if (!base.length || !band.every(free) || Math.abs(long(band) - long(base)) > out.c[band[0]] + out.c[band[band.length - 1]]) return;
  out.sewn = band.map((a) => {
    const d = (b: number) => hyp2(out.qx[a] - out.qx[b], out.qy[a] - out.qy[b]), b = base.reduce((p, q) => (d(q) < d(p) ? q : p));
    return { a, b, gap: 0.5 * out.c[b] };
  });
}
