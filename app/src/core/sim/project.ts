/**
 * Multi-piece patterns ("projects", spec/project.md §5) in the spring sim: lab/SPEC_NOTES.md
 * N11–N16 and P10–P11. A line-by-line twin of `lab/src/crolab/project.py`; both are pinned by the
 * reference networks in `spec/fixtures/extra/projects/*.network.json`.
 *
 *  * N11 — no yarn across pieces: every course / course-bend / "next along the yarn" link uses
 *    `yarnPrev` / `yarnNext` (core/project); nothing links the last node of a piece to the first of
 *    the next.
 *  * N12 — per-piece reference layouts: every piece (role `piece`) gets the network of its
 *    standalone graph (`pieceGraph`, the definition as written: a join slip stitch that took the
 *    place of a chain is that chain again), mapped to global ids — so a motif inside a project has
 *    exactly the internal springs of the same motif alone.
 *  * N13 — join-as-you-go slip stitches: a join node keeps the springs of the chain it replaced
 *    (slack yarn, course springs to its yarn neighbours); its anchor in the neighbour is a wale
 *    spring with the slip stitch's own short rest length h_slst, attached by the chain-space rule
 *    counting that space's own occupants (every node of any piece anchored in it). A join worked
 *    after a stitch of a solid side (not in the piece view) gets tension-only course springs to its
 *    yarn neighbours. No shear or bend spring crosses a piece boundary: the seam hinges freely.
 *  * N14 — seams (`role: 'seam'`): each seam stitch has two wale springs, one per piece: the seam
 *    stitch's own height (sc / sl st seams), or SEWN_FRACTION × w_sc for sewn seams (whip stitch,
 *    mattress: the thread pulls the two edges together). The seam's yarn: tension-only course
 *    springs whose rest length is the spacing of the stitches it is worked into along the two
 *    edges (the mean of the two pieces' reference distances) — a straight line along the shared side.
 *  * N15 — the border (`role: 'border'`): N9 generalised from "rounds round a rectangle of rows" to
 *    "rounds round the assembly's outline". The pieces' reference layouts are put together into one
 *    assembly frame (`assemblyReference`); the outline's vertices are the pieces' corners where the
 *    interior angles meeting there add up to less than 180° (outward, fanned) or more than 180°
 *    (inward, gathered); the border's first-round corner is the place its corner group is worked
 *    into. Springs follow physics.md §3 with yarnPrev, rest lengths from the layout (N9).
 *  * P11 — placement: pieces are grown alone in their own frame (the standalone growth, P0–P9 with
 *    the piece's local ids), then placed rigidly: at `place` (mm, y down the page, rot clockwise;
 *    side 1 faces down at rot 0) when given, else by fitting the joins to the pieces already placed;
 *    then everything placed is relaxed.  P10 — a seam stitch starts at the mean of its two anchors,
 *    its wale rest length above them (+z): a ridge.
 */
import type { Anchor, Graph, Piece } from '../graph';
import { pieceView, yarnNext, yarnPrev, type PieceView } from '../project/pieces';
import { simConfig as defaultConfig, type ParamSet, type SimConfig } from '../params';
import { dcos, dsin, npMean } from './detmath';
import { hyp } from './lbfgs';
import { cornerTargets, turnParity } from '../graph/targets';
import {
  emptyOutline, entryKey, keyOf, locate, makePoly, outlineRound, tchColumns, type Acc, type Outline, type Share,
} from './outline';
import type { Network, SpringKind } from './network';

/** Rest length of a sewn seam's wale springs (whip stitch, mattress), as a fraction of w_sc (N14). */
export const SEWN_FRACTION = 0.2;

type P2 = [number, number];

/**
 * A rigid motion of a piece into the sim plane: optionally levelled first (`pre`: 3D rotation R
 * about the point o, x → o + R(x − o)), turned over (y → −y, z → −z), rotated in the plane and
 * translated.
 */
export interface Rigid {
  c: number; s: number; tx: number; ty: number; flip: boolean; tz: number; pre?: { R: number[]; o: [number, number, number] };
  /** P11 `place`: how far (mm) the join points moved the piece from its place (the safety-net correction) */
  corr?: number;
}
export const IDENTITY: Rigid = { c: 1, s: 0, tx: 0, ty: 0, flip: false, tz: 0 };

export function applyRigid(T: Rigid, x: number, y: number): P2 {
  const yy = T.flip ? -y : y;
  return [T.c * x - T.s * yy + T.tx, T.s * x + T.c * yy + T.ty];
}

/** One corner of a piece's last round: target key (global), position, interior angle (degrees). */
export interface PieceCorner { key: string; local: number[]; vertex: P2 | null; angle: number }

export interface PieceNet {
  piece: number;
  view: PieceView;
  /** the standalone network of the piece (N12) */
  net: Network;
  /** local particle → global particle */
  toGlobal: Int32Array;
  /** the piece's corners (polygon pieces with an outline), in side order (corner 1 first) */
  corners: PieceCorner[] | null;
  /**
   * the corners that orient the piece at its `place` (P11): `corners`, or — when the outline stops
   * below the last round (lace rounds past the polygon: a corner chained over, not worked into) — the
   * corners of the last round the outline follows (pieceCorners with `orient`)
   */
  orient?: PieceCorner[] | null;
  /** E6c: the piece's rounds past its outline, drawn outward from it (outerLayout), in its own frame */
  outer?: { from: number; X: Float64Array } | null;
  /** the rigid motion of the piece's reference layout into the assembly frame (null: no layout) */
  ref: Rigid | null;
}

export interface ProjectJoin {
  /** the two joined pieces (a < b) */
  a: number;
  b: number;
  /** seam piece, or −1 (join-as-you-go) */
  seam: number;
  method: string;
  /** sides (1-based) of a and b, when the pieces' `joins` name them */
  sideA?: number;
  sideB?: number;
  /** join / seam nodes */
  nodes: number[];
  /** the anchor particles in a and b along the join, in working order */
  edgeA: number[];
  edgeB: number[];
}

export interface ProjectNet {
  pieces: Piece[];
  /** per piece index: its network (role `piece`), else null */
  nets: (PieceNet | null)[];
  /** join-as-you-go nodes of `piece` pieces (some anchor in another piece) */
  joinNodes: number[];
  /** join nodes that are not in their piece's view (worked after a stitch of a solid side) */
  dropped: number[];
  /** 1 = a node of a seam piece */
  seam: Uint8Array;
  /** the border piece, −1 if none */
  border: number;
  /** assembled reference positions (pieces' layouts in the assembly frame; NaN where none) */
  qx: Float64Array;
  qy: Float64Array;
  hasQ: Uint8Array;
  joins: ProjectJoin[];
  /** piece index per node */
  pieceOf: Int32Array;
  /** why the border has no reference outline, when it has none */
  borderProblem?: string;
}

// ---------------------------------------------------------------------------------------------
// anchors → particles over the whole project
// ---------------------------------------------------------------------------------------------
/**
 * physics.md "Anchor → particle" over the project graph: a chain space's occupants are every node
 * (of any piece) anchored in it, in working order — the space's own occupants, so a corner space
 * shared by several joins (and a border round) spreads them along its chains.
 */
/**
 * physics.md "Anchor → particle" over the project graph, per leg: a chain space's occupants are every
 * node (of any piece) anchored in it, in working order — the space's own occupants, so a corner space
 * shared by several joins (and a border round) spreads them along its chains.
 */
export function globalLegs(g: Graph, spaceParticle: Map<number, number>): number[][] {
  const occ = new Map<number, Map<number, number>>();
  for (const nd of g.nodes) {
    for (const a of nd.into) {
      if (!('space' in a)) continue;
      let m = occ.get(a.space);
      if (!m) { m = new Map(); occ.set(a.space, m); }
      if (!m.has(nd.id)) m.set(nd.id, m.size + 1);
    }
  }
  const flips = turnParity(g);
  return g.nodes.map((nd) => nd.into.map((a) => {
    if ('node' in a) return a.node;
    const sp = g.spaces[a.space];
    const ord = occ.get(a.space)!;
    const m = ord.size, jj = ord.get(nd.id)!;
    const n = sp.chains.length;
    if (sp.kind === 'ring' && n === 0) return spaceParticle.get(a.space)!;
    if (sp.kind === 'ring') return sp.chains[Math.floor(((jj - 1) * n) / m)];
    const q = Math.min(Math.max(Math.floor((jj * (n + 1)) / (m + 1) + 0.5), 1), n);
    return sp.chains[flips(sp.round, nd.round) ? n - q : q - 1];
  }));
}

/** Distinct particles in leg order. */
export const distinct = (ps: number[]): number[] => ps.filter((p, q) => ps.indexOf(p) === q);

// ---------------------------------------------------------------------------------------------
// rigid fits
// ---------------------------------------------------------------------------------------------
/** Least-squares rigid motion P → Q in 2D (rotation + translation; `allowFlip`: also try turning P over). */
export function fitRigid(P: P2[], Q: P2[], allowFlip = false): Rigid {
  const one = (flip: boolean): { T: Rigid; res: number } => {
    const Pf = P.map(([x, y]) => [x, flip ? -y : y] as P2);
    const px = npMean(Pf.map((p) => p[0])), py = npMean(Pf.map((p) => p[1]));
    const qx = npMean(Q.map((p) => p[0])), qy = npMean(Q.map((p) => p[1]));
    let a = 0, b = 0;
    Pf.forEach((p, k) => {
      const ux = p[0] - px, uy = p[1] - py, vx = Q[k][0] - qx, vy = Q[k][1] - qy;
      a += ux * vx + uy * vy;
      b += ux * vy - uy * vx;
    });
    const r = Math.sqrt(a * a + b * b);
    const c = r > 1e-12 ? a / r : 1, s = r > 1e-12 ? b / r : 0;
    const T: Rigid = { c, s, tx: qx - (c * px - s * py), ty: qy - (s * px + c * py), flip, tz: 0 };
    let res = 0;
    P.forEach((p, k) => { const m = applyRigid(T, p[0], p[1]); res += (m[0] - Q[k][0]) ** 2 + (m[1] - Q[k][1]) ** 2; });
    return { T, res };
  };
  const A = one(false);
  if (!allowFlip || P.length < 3) return A.T;
  const B = one(true);
  return B.res < 0.5 * A.res ? B.T : A.T;
}

/**
 * P11 `place`: the rigid motion that puts a piece with these corner points (corner 1 first, in its
 * own frame, y up) at `place` (page mm, y down; rot degrees clockwise on the page): side k (corner k
 * → k + 1) faces 90° − (k − 1)·360°/n + rot on the page, i.e. the opposite angle in the sim plane
 * (y up). A piece whose corners run clockwise is turned over first. Without corners: translated so
 * that `centre` lands at the place.
 */
export function placeRigid(corners: P2[] | null, centre: P2, place: { x: number; y: number; rot: number }): Rigid {
  const target: P2 = [place.x, -place.y];
  if (!corners || corners.length < 3) return { c: 1, s: 0, tx: target[0] - centre[0], ty: target[1] - centre[1], flip: false, tz: 0 };
  const n = corners.length;
  let A2 = 0;
  for (let k = 0; k < n; k++) { const a = corners[k], b = corners[(k + 1) % n]; A2 += a[0] * b[1] - a[1] * b[0]; }
  const flip = A2 < 0;
  const C = corners.map(([x, y]) => [x, flip ? -y : y] as P2);
  const cx = npMean(C.map((p) => p[0])), cy = npMean(C.map((p) => p[1]));
  let a = 0, b = 0;
  for (let k = 0; k < n; k++) {
    const m0 = 0.5 * (C[k][0] + C[(k + 1) % n][0]) - cx, m1 = 0.5 * (C[k][1] + C[(k + 1) % n][1]) - cy;
    const l = Math.sqrt(m0 * m0 + m1 * m1);
    if (!(l > 0)) continue;
    const th = ((90 - (k * 360) / n + place.rot) * Math.PI) / 180;
    const v0 = dcos(th), v1 = -dsin(th);
    a += (m0 * v0 + m1 * v1) / l;
    b += (m0 * v1 - m1 * v0) / l;
  }
  const r = Math.sqrt(a * a + b * b);
  const c = r > 1e-12 ? a / r : 1, s = r > 1e-12 ? b / r : 0;
  return { c, s, tx: target[0] - (c * cx - s * cy), ty: target[1] - (s * cx + c * cy), flip, tz: 0 };
}

// ---------------------------------------------------------------------------------------------
// corners of a piece (side numbering of core/project sides.ts, from the outline layout)
// ---------------------------------------------------------------------------------------------
/**
 * The corners of a polygon piece's last round, from its outline layout: each corner group of the
 * last outline round (it must be the piece's last round); its target is the chain space inside it
 * (the middle one), else its middle stitch — the rule of core/project sides.ts. Sorted by the
 * target's position in the round (corner 1 = the first at or after the start of the round), so
 * side k runs from corner k to corner k + 1 as in spec/project.md §2.
 */
export function pieceCorners(view: PieceView, net: Network, orient = false): PieceCorner[] | null {
  const o = net.outline;
  const g = view.graph;
  let last = g.rounds.length - 1;
  // orient: the last polygon round the outline follows (a lace round past it keeps its corners in
  // that round's order: rounds start where the round below started)
  if (orient && o && o.courses.get(last)?.kind !== 'polygon') {
    let k = -1;
    for (const [r, c] of o.courses) if (c.kind === 'polygon' && r > k) k = r;
    if (k >= 0) last = k;
  }
  const course = o?.courses.get(last);
  if (!o || !course || course.kind !== 'polygon') return null;
  const K = course.corners.length;
  const out: { pos: number; c: PieceCorner }[] = [];
  for (const cn of course.corners) {
    const set = new Set(cn.nodes);
    const inside = g.spaces.filter((sp) => sp.round === last && sp.kind === 'chsp' && sp.chains.length > 0
      && sp.chains.every((ch) => set.has(ch)) && sp.chains[0] !== cn.nodes[0] && sp.chains[sp.chains.length - 1] !== cn.nodes[cn.nodes.length - 1]);
    let key: string, local: number[], pos: number;
    if (inside.length) {
      const sp = inside[Math.floor((inside.length - 1) / 2)];
      const ga = view.spaces[sp.id];
      key = 'space' in ga ? `s${ga.space}` : `n${ga.node}`;
      local = sp.chains.slice();
      pos = sp.chains[0];
    } else {
      const cnt = cn.nodes.filter((i) => countsNode(g, i));
      const mid = cnt.length ? cnt[Math.floor(cnt.length / 2)] : cn.nodes[Math.floor(cn.nodes.length / 2)];
      key = `n${view.nodes[mid]}`;
      local = [mid];
      pos = mid;
    }
    const v = cn.vertex;
    const tp = course.poly.t[(v + K - 1) % K], tn = course.poly.t[v];
    const cr = tp[0] * tn[1] - tp[1] * tn[0], dt = tp[0] * tn[0] + tp[1] * tn[1];
    // interior angle: 180° minus the turn (the polygon's orientation decides its sign)
    const turn = (Math.atan2(cr * course.poly.sgn, dt) * 180) / Math.PI;
    out.push({ pos, c: { key, local, vertex: course.poly.V[v], angle: 180 - turn } });
  }
  out.sort((x, y) => x.pos - y.pos);
  return out.map((x) => x.c);
}

const NON_COUNTING = new Set(['ch', 'slst', 'picot']);
function countsNode(g: Graph, i: number): boolean {
  const n = g.nodes[i];
  if (n.countsAs) return true;
  if (n.role === 'tch') return false;
  return !NON_COUNTING.has(n.type);
}

// ---------------------------------------------------------------------------------------------
// network (N11–N15)
// ---------------------------------------------------------------------------------------------
interface Gen { gi: number[]; gj: number[]; gL: number[]; gk: number[]; gt: number[]; gs: number[] }

export function buildProjectNetwork(g: Graph, params: ParamSet, cfg: SimConfig = defaultConfig,
  build: (g: Graph, params: ParamSet, cfg: SimConfig) => Network): Network {
  const pieces = g.pieces!;
  const n = g.nodes.length;
  const par = (t: string, k: 'width' | 'height' | 'stiffness') => {
    const p = params.stitches[t];
    if (!p) throw new Error(`stitch parameter set ${params.id} has no '${t}'`);
    return p[k];
  };
  const eff = g.nodes.map((nd) => nd.countsAs ?? nd.type);
  const w = Float64Array.from(eff, (t) => par(t, 'width'));
  const h = Float64Array.from(eff, (t) => par(t, 'height'));
  const sCourse = Float64Array.from(g.nodes, (nd) => par(nd.type, 'stiffness'));
  const sWale = Float64Array.from(eff, (t) => par(t, 'stiffness'));
  const counting = g.nodes.map((_, i) => countsNode(g, i));
  const tchChain = g.nodes.map((nd) => nd.role === 'tch' && !nd.countsAs);
  const chspChain = new Uint8Array(n);
  for (const sp of g.spaces) if (sp.kind === 'chsp') for (const ch of sp.chains) chspChain[ch] = 1;
  const pieceOf = new Int32Array(n);
  for (const P of pieces) if (P.firstNode >= 0) for (let i = P.firstNode; i <= P.lastNode; i++) pieceOf[i] = P.id;
  const prev = (i: number) => yarnPrev(g, i);
  const next = (i: number) => yarnNext(g, i);
  const kc = cfg.k_course, kw = cfg.k_wale, ks = cfg.k_shear, kb = cfg.k_bend;
  const Lc = (a: number, b: number) => 0.5 * (w[a] + w[b]);

  // C5 over the project: node particles, then one virtual particle per magic ring by space id
  const spaceParticle = new Map<number, number>();
  const virtualSpace = new Map<number, number>();
  const prounds: number[] = g.nodes.map((nd) => nd.round);
  for (const s of g.spaces) {
    if (!(s.kind === 'ring' && s.chains.length === 0)) continue;
    const p = n + spaceParticle.size;
    spaceParticle.set(s.id, p); virtualSpace.set(p, s.id); prounds.push(s.round);
  }
  const nParticles = n + spaceParticle.size;
  const legs = globalLegs(g, spaceParticle);
  const glob = legs.map(distinct);
  const anchors: number[][] = g.nodes.map(() => []);
  const G: Gen = { gi: [], gj: [], gL: [], gk: [], gt: [], gs: [] };
  const push = (a: number, b: number, L: number, k: number, t: number, slack: number) => {
    G.gi.push(a); G.gj.push(b); G.gL.push(L); G.gk.push(k); G.gt.push(t); G.gs.push(slack);
  };

  // N12: every piece's own network, on its standalone graph
  const nets: (PieceNet | null)[] = pieces.map(() => null);
  const joinNodes: number[] = [];
  const dropped: number[] = [];
  for (const P of pieces) {
    if (P.role !== 'piece' || P.firstNode < 0) continue;
    const view = pieceView(g, P.id);
    const net = build(view.graph, params, cfg);
    const toGlobal = new Int32Array(net.nParticles);
    for (let l = 0; l < net.nNodes; l++) toGlobal[l] = view.nodes[l];
    for (const [p, s] of net.virtualSpace) {
      const a = view.spaces[s];
      if (!('space' in a) || !spaceParticle.has(a.space)) throw new Error(`${P.name}: magic ring ${s} has no project particle`);
      toGlobal[p] = spaceParticle.get(a.space)!;
    }
    for (let s = 0; s < net.m; s++) push(toGlobal[net.I[s]], toGlobal[net.J[s]], net.L[s], net.k[s], net.kind[s], net.slack[s]);
    for (let l = 0; l < net.nNodes; l++) anchors[view.nodes[l]] = net.anchors[l].map((p) => toGlobal[p]);
    const corners = pieceCorners(view, net);
    nets[P.id] = { piece: P.id, view, net, toGlobal, corners, orient: corners ?? pieceCorners(view, net, true), outer: outerLayout(net), ref: null };
    // N13: join-as-you-go nodes of this piece
    for (let i = P.firstNode; i <= P.lastNode; i++) {
      const nd = g.nodes[i];
      const other: number[] = [];
      nd.into.forEach((a, q) => {
        if (pieceOfAnchor(g, pieceOf, a) === P.id) return;
        const p = legs[i][q];
        if (!other.includes(p)) other.push(p);
      });
      if (!other.length) continue;
      joinNodes.push(i);
      if (!view.local.has(i)) {
        dropped.push(i);
        const a = prev(i), b = next(i);
        if (a !== undefined) push(a, i, Lc(a, i), kc * Math.min(sCourse[a], sCourse[i]), 0, 1);
        if (b !== undefined) push(i, b, Lc(i, b), kc * Math.min(sCourse[i], sCourse[b]), 0, 1);
      }
      for (const p of other) {
        push(i, p, h[i], kw * sWale[i], 1, 0);
        if (!anchors[i].includes(p)) anchors[i].push(p);
      }
    }
  }

  // reference positions of the pieces in their own frames (for the seams' spacing)
  const localQ = (p: number): P2 | null => {
    if (p >= n) return null;
    const pn = nets[pieceOf[p]];
    const o = pn?.net.outline;
    const l = pn?.view.local.get(p);
    if (!pn || !o || l === undefined || !o.has[l]) return null;
    return [o.qx[l], o.qy[l]];
  };

  // N14: seams
  const seam = new Uint8Array(n);
  const wSc = par('sc', 'width');
  const hSlst = par('slst', 'height');
  for (const P of pieces) {
    if (P.role !== 'seam' || P.firstNode < 0) continue;
    for (let i = P.firstNode; i <= P.lastNode; i++) {
      seam[i] = 1;
      anchors[i] = glob[i].slice();
      const nd = g.nodes[i];
      const L = nd.tag === 'sewn' ? SEWN_FRACTION * wSc : h[i];
      for (const p of anchors[i]) push(i, p, L, kw * sWale[i], 1, 0);
      // the seam stitch's base loop goes through both edges: a tension-only tie between its two
      // anchors, the base of a slip stitch long (N14)
      if (anchors[i].length >= 2 && anchors[i][0] < n && anchors[i][1] < n) push(anchors[i][0], anchors[i][1], hSlst, kw * sWale[i], 1, 1);
      const a = prev(i);
      if (a === undefined) continue;
      const ds: number[] = [];
      const A = g.nodes[a].into, B = nd.into;
      for (let q = 0; q < Math.min(A.length, B.length); q++) {
        const pa = legs[a][q], pb = legs[i][q];
        if (pa >= n || pb >= n || pieceOf[pa] !== pieceOf[pb]) continue;
        const qa = localQ(pa), qb = localQ(pb);
        if (qa && qb) ds.push(hyp(qa[0] - qb[0], qa[1] - qb[1]));
      }
      let Ls = ds.length ? npMean(ds) : Lc(a, i);
      if (!(Ls > 1e-6)) Ls = Lc(a, i);
      push(a, i, Ls, kc * Math.min(sCourse[a], sCourse[i]), 0, 1);
    }
  }

  // the assembly frame (pieces' reference layouts put together), N15 border
  const ref = assemblyReference(g, pieces, nets, glob, pieceOf, seam, n);
  const border = pieces.findIndex((P) => P.role === 'border' && P.firstNode >= 0);
  let outline: Outline | null = null;
  let borderProblem: string | undefined;
  if (border >= 0) {
    const B = pieces[border];
    const joinSet = [...joinNodes];
    for (let i = 0; i < n; i++) if (seam[i]) joinSet.push(i);
    const res = borderOutline(g, B, nets, ref, joinSet, w, h, counting, cfg.flatness?.chain_nominal ?? 0.85, cfg.flatness?.tol ?? 0.1);
    outline = res.outline;
    borderProblem = res.problem;
    const Bn: number[] = [];
    for (let i = B.firstNode; i <= B.lastNode; i++) Bn.push(i);
    const BG: Gen = { gi: [], gj: [], gL: [], gk: [], gt: [], gs: [] };
    const bpush = (a: number, b: number, L: number, k: number, t: number, slack: number) => {
      BG.gi.push(a); BG.gj.push(b); BG.gL.push(L); BG.gk.push(k); BG.gt.push(t); BG.gs.push(slack);
    };
    const ringLen = new Map<number, number>();
    for (const i of Bn) anchors[i] = glob[i].slice();
    for (const i of Bn) {
      const a = prev(i);
      if (a !== undefined) bpush(a, i, Lc(a, i), kc * Math.min(sCourse[a], sCourse[i]), 0, chspChain[a] || chspChain[i] ? 1 : 0);
    }
    for (const i of Bn) for (const p of anchors[i]) bpush(i, p, virtualSpace.has(p) ? Math.max(h[i], ringLen.get(p) ?? 0) : h[i], kw * sWale[i], 1, 0);
    for (const i of Bn) {
      if (!counting[i]) continue;
      for (const a of anchors[i]) {
        if (a >= n || chspChain[a]) continue;
        for (const nb of [prev(a), next(a)]) {
          if (nb !== undefined && prounds[nb] === prounds[a] && nb !== i && !(tchChain[nb] || chspChain[nb])) bpush(i, nb, hyp(h[i], Lc(a, nb)), ks * sWale[i], 2, 0);
        }
      }
    }
    for (const i of Bn) {
      const a = prev(i);
      const b = a === undefined ? undefined : prev(a);
      if (a === undefined || b === undefined || tchChain[b] || tchChain[a] || tchChain[i]) continue;
      bpush(b, i, Lc(b, a) + Lc(a, i), kb, 3, chspChain[b] || chspChain[a] || chspChain[i] ? 1 : 0);
    }
    for (const i of Bn) {
      if (!anchors[i].length) continue;
      const a = anchors[i][0];
      if (a >= n || !anchors[a].length) continue;
      const b = anchors[a][0];
      if (b >= n || b === i) continue;
      bpush(i, b, h[i] + h[a], kb, 4, 0);
    }
    if (outline) {
      // N9 rest lengths from the layout (applyOutline's rules, on the border's springs)
      applyBorderOutline(outline, prounds, counting, chspChain, Lc, BG);
    }
    for (let q = 0; q < BG.gi.length; q++) push(BG.gi[q], BG.gj[q], BG.gL[q], BG.gk[q], BG.gt[q], BG.gs[q]);
  }

  // C4 over the project: duplicates keep the largest k; on a tie the first generated
  const best = new Map<number, number>();
  for (let q = 0; q < G.gi.length; q++) {
    const a = G.gi[q], b = G.gj[q];
    if (a === b) continue;
    const key = Math.min(a, b) * nParticles + Math.max(a, b);
    const cur = best.get(key);
    if (cur === undefined || G.gk[q] > G.gk[cur]) best.set(key, q);
  }
  const keep = [...best.values()].sort((x, y) => x - y);
  const m = keep.length;
  const I = new Int32Array(m), J = new Int32Array(m), L = new Float64Array(m), K = new Float64Array(m);
  const kind = new Uint8Array(m), slack = new Uint8Array(m);
  keep.forEach((q, s) => {
    I[s] = Math.min(G.gi[q], G.gj[q]); J[s] = Math.max(G.gi[q], G.gj[q]);
    L[s] = G.gL[q]; K[s] = G.gk[q]; kind[s] = G.gt[q]; slack[s] = G.gs[q];
  });
  const springs = keep.map((_, s) => ({ i: I[s], j: J[s], L: L[s], k: K[s], kind: kind[s] as SpringKind, slack: slack[s] === 1 }));
  const project: ProjectNet = {
    pieces, nets, joinNodes, dropped, seam, border, pieceOf, qx: ref.qx, qy: ref.qy, hasQ: ref.has, joins: projectJoins(g, pieces, glob, pieceOf, seam, joinNodes),
  };
  if (borderProblem) project.borderProblem = borderProblem;
  return {
    nNodes: n, nParticles, m, I, J, L, k: K, kind, slack, springs,
    particleRound: Int32Array.from(prounds), virtualSpace, spaceParticle, anchors,
    width: w, height: h, graph: g, params, spines: [], pointedLoops: [], outline, project,
  };
}

function pieceOfAnchor(g: Graph, pieceOf: Int32Array, a: Anchor): number {
  if ('node' in a) return pieceOf[a.node];
  const s = g.spaces[a.space];
  return g.rounds[s.round].piece ?? 0;
}

/** applyOutline (network.ts) restricted to the border's springs; a, b of a wale / shear: (stitch, anchor). */
function applyBorderOutline(o: Outline, round: number[], counting: boolean[], chsp: Uint8Array, Lc: (a: number, b: number) => number, G: Gen) {
  const has = (p: number) => p < counting.length && o.has[p] === 1;
  const dist = (a: number, b: number) => hyp(o.qx[a] - o.qx[b], o.qy[a] - o.qy[b]);
  for (let q = 0; q < G.gi.length; q++) {
    const a = G.gi[q], b = G.gj[q], t = G.gt[q];
    if (t === 1 || t === 2 || t === 4) {
      if (counting[a] && has(a) && has(b) && !(o.colScale[b] > 0)) G.gL[q] = dist(a, b);
      continue;
    }
    const lo = Math.min(a, b), hi = Math.max(a, b);
    if (t === 0 && (o.colScale[lo] > 0 || o.colScale[hi] > 0)) {
      G.gL[q] = Lc(lo, hi) * (o.colScale[lo] > 0 ? o.colScale[lo] : o.colScale[hi]);
      continue;
    }
    if (!has(lo) || !has(hi)) continue;
    if (round[lo] !== round[hi]) {
      if (counting[lo] && counting[hi]) G.gL[q] = dist(lo, hi);
      continue;
    }
    if (o.roundKind[round[lo]] !== 'border' || G.gs[q]) continue;
    const poly = o.courses.get(round[lo])?.poly;
    if (!poly) continue;
    const Sa = o.S[lo], Sb = o.S[hi];
    if (!Number.isFinite(Sa) || !Number.isFinite(Sb)) continue;
    let path = Sb - Sa;
    path -= poly.P * Math.floor(path / poly.P + 0.5);
    path = Math.abs(path);
    if (path < 1e-9) continue;
    let arc = 0;
    for (let k = lo; k < hi; k++) arc += 0.5 * (Lc(k, k) * o.lam[k] + Lc(k + 1, k + 1) * o.lam[k + 1]);
    G.gL[q] = (dist(lo, hi) * arc) / path;
  }
}

// ---------------------------------------------------------------------------------------------
// the assembly frame
// ---------------------------------------------------------------------------------------------
interface Ref { qx: Float64Array; qy: Float64Array; has: Uint8Array; c: Float64Array }

/**
 * The pieces' reference layouts (outline Q) put together in one frame: each piece, in order, by
 * the least-squares rigid fit of its join points to their partners in pieces already placed (the
 * join slip stitch onto its anchor, a seam stitch's two anchors onto each other) — at least two;
 * else at its `place`; else the first piece where it is, a later one to the right of the others.
 */
export function assemblyReference(g: Graph, pieces: Piece[], nets: (PieceNet | null)[], glob: number[][], pieceOf: Int32Array, seam: Uint8Array, n: number): Ref {
  const ref: Ref = { qx: new Float64Array(n).fill(NaN), qy: new Float64Array(n).fill(NaN), has: new Uint8Array(n), c: new Float64Array(n) };
  const local = (p: number): P2 | null => {
    const pn = nets[pieceOf[p]];
    const o = pn?.net.outline;
    const l = pn?.view.local.get(p);
    if (!pn || !o || l === undefined) return null;
    if (o.has[l]) return [o.qx[l], o.qy[l]];
    const X = pn.outer?.X;
    return X && !Number.isNaN(X[2 * l]) ? [X[2 * l], X[2 * l + 1]] : null;
  };
  const done = new Set<number>();
  for (const P of pieces) {
    const pn = nets[P.id];
    if (!pn || !pn.net.outline) continue;
    const A: P2[] = [], B: P2[] = [];
    const pair = (mine: number, theirs: number) => {
      if (theirs >= n || !done.has(pieceOf[theirs]) || !ref.has[theirs]) return;
      const q = local(mine);
      if (q) { A.push(q); B.push([ref.qx[theirs], ref.qy[theirs]]); }
    };
    // joined sides corner to corner: side a of P (corners a, a + 1) faces side b of Q reversed
    for (const j of sideJoins(pieces, P.id)) {
      const qn = nets[j.other];
      if (!done.has(j.other) || !qn?.ref || !pn.corners || !qn.corners) continue;
      const na = pn.corners.length, nb = qn.corners.length;
      if (j.side < 1 || j.side > na || j.otherSide < 1 || j.otherSide > nb) continue;
      const a0 = pn.corners[j.side - 1].vertex, a1 = pn.corners[j.side % na].vertex;
      const b0 = qn.corners[j.otherSide - 1].vertex, b1 = qn.corners[j.otherSide % nb].vertex;
      if (!a0 || !a1 || !b0 || !b1) continue;
      A.push(a0, a1);
      B.push(applyRigid(qn.ref, b1[0], b1[1]), applyRigid(qn.ref, b0[0], b0[1]));
    }
    // else the join points themselves
    if (A.length < 2) {
      for (let i = P.firstNode; i <= P.lastNode; i++) {
        const own = pn.view.local.has(i) ? i : yarnPrev(g, i) ?? i;
        for (const p of glob[i]) if (p < n && pieceOf[p] !== P.id) pair(own, p);
      }
      for (let i = 0; i < n; i++) {
        if (!seam[i] || glob[i].length < 2) continue;
        const [a, b] = glob[i];
        if (pieceOf[a] === P.id && pieceOf[b] !== P.id) pair(a, b);
        else if (pieceOf[b] === P.id && pieceOf[a] !== P.id) pair(b, a);
      }
    }
    const o = pn.net.outline;
    const pts: P2[] = [];
    for (let l = 0; l < pn.net.nNodes; l++) if (o.has[l]) pts.push([o.qx[l], o.qy[l]]);
    let T: Rigid;
    if (A.length >= 2) T = fitRigid(A, B, false);
    else if (P.place) {
      const C = (pn.orient ?? pn.corners)?.map((c) => cornerPoint(o.qx, o.qy, c.local)) ?? null;
      T = placeRigid(C, [npMean(pts.map((p) => p[0])), npMean(pts.map((p) => p[1]))], P.place);
    } else if (!done.size) T = IDENTITY;
    else {
      let xmax = -Infinity, ymid = 0, k = 0;
      for (let i = 0; i < n; i++) if (ref.has[i]) { xmax = Math.max(xmax, ref.qx[i]); ymid += ref.qy[i]; k++; }
      const xmin = Math.min(...pts.map((p) => p[0]));
      const yc = npMean(pts.map((p) => p[1]));
      T = { c: 1, s: 0, tx: xmax - xmin + 20, ty: (k ? ymid / k : 0) - yc, flip: false, tz: 0 };
    }
    pn.ref = T;
    const X = pn.outer?.X;
    for (let l = 0; l < pn.net.nNodes; l++) {
      const own = o.has[l] ? true : X && !Number.isNaN(X[2 * l]) ? false : null;
      if (own === null) continue;
      const gid = pn.view.nodes[l];
      const p = own ? applyRigid(T, o.qx[l], o.qy[l]) : applyRigid(T, X![2 * l], X![2 * l + 1]);
      ref.qx[gid] = p[0]; ref.qy[gid] = p[1]; ref.has[gid] = 1; ref.c[gid] = o.c[l];
    }
    done.add(P.id);
  }
  // seam stitches: midway between their two anchors
  for (let i = 0; i < n; i++) {
    if (!seam[i]) continue;
    const ps = glob[i].filter((p) => p < n && ref.has[p]);
    if (ps.length < 2) continue;
    ref.qx[i] = npMean(ps.map((p) => ref.qx[p])); ref.qy[i] = npMean(ps.map((p) => ref.qy[p])); ref.has[i] = 1;
  }
  return ref;
}

/**
 * E6c (physics.md §7.1): a polygon piece whose outline stops below its last round (lace rounds past
 * the polygon whose corner is chained over, not worked into: the White tidy's Rnd 8–9) has those
 * rounds drawn outward from the outline, round by round in its own frame: a stitch whose anchors are
 * all drawn stands its wale rest length (mean over its anchors) out from their mean (the foot), along
 * the outward normal of the outline's last polygon at the nearest point (beyond a corner: away from
 * the corner); the round's other nodes (chains, picots, stitches over undrawn anchors) evenly between
 * the drawn nodes before and after them in the round (cyclic). Null when the outline reaches the last
 * round (every other piece). `from` = the first such round; X = positions of those rounds' nodes.
 */
export function outerLayout(net: Network): { from: number; X: Float64Array } | null {
  const o = net.outline, g = net.graph, nl = net.nNodes;
  if (!o) return null;
  let k = -1;
  for (const [r, c] of o.courses) if (c.kind === 'polygon' && r > k) k = r;
  if (k < 0 || k + 1 >= g.rounds.length) return null;
  const V = o.courses.get(k)!.poly.V, K = V.length;
  let cx = 0, cy = 0;
  for (const v of V) { cx += v[0]; cy += v[1]; }
  cx /= K; cy /= K;
  const nrm: P2[] = [];
  for (let q = 0; q < K; q++) {
    const a = V[q], b = V[(q + 1) % K];
    let nx = b[1] - a[1], ny = -(b[0] - a[0]);
    const l = Math.sqrt(nx * nx + ny * ny) || 1;
    nx /= l; ny /= l;
    if (nx * (0.5 * (a[0] + b[0]) - cx) + ny * (0.5 * (a[1] + b[1]) - cy) < 0) { nx = -nx; ny = -ny; }
    nrm.push([nx, ny]);
  }
  const outward = (x: number, y: number): P2 => {
    let best = Infinity, bq = 0, bt = 0, inside = true;
    for (let q = 0; q < K; q++) {
      const a = V[q], b = V[(q + 1) % K];
      if ((x - a[0]) * nrm[q][0] + (y - a[1]) * nrm[q][1] > 0) inside = false;
      const ex = b[0] - a[0], ey = b[1] - a[1];
      const t = Math.min(1, Math.max(0, ((x - a[0]) * ex + (y - a[1]) * ey) / (ex * ex + ey * ey || 1)));
      const d = (x - a[0] - t * ex) ** 2 + (y - a[1] - t * ey) ** 2;
      if (d < best) { best = d; bq = q; bt = t; }
    }
    if (!inside && (bt <= 0 || bt >= 1)) {
      const v = V[bt <= 0 ? bq : (bq + 1) % K];
      const dx = x - v[0], dy = y - v[1], l = Math.sqrt(dx * dx + dy * dy);
      if (l > 1e-9) return [dx / l, dy / l];
    }
    return nrm[bq];
  };
  // wale rest lengths (kind 1 = WALE, network.ts)
  const wale = new Map<number, number>();
  for (let q = 0; q < net.m; q++) if (net.kind[q] === 1) wale.set(Math.min(net.I[q], net.J[q]) * net.nParticles + Math.max(net.I[q], net.J[q]), net.L[q]);
  const X = new Float64Array(2 * nl).fill(NaN);
  for (let l = 0; l < nl; l++) if (o.has[l]) { X[2 * l] = o.qx[l]; X[2 * l + 1] = o.qy[l]; }
  for (let r = k + 1; r < g.rounds.length; r++) {
    const rd = g.rounds[r];
    const ids: number[] = [];
    for (let i = rd.first; i >= 0 && i <= rd.last; i++) ids.push(i);
    for (const l of ids) {
      const A = net.anchors[l].filter((a) => a < nl);
      if (!A.length || A.some((a) => Number.isNaN(X[2 * a]))) continue;
      const fx = npMean(A.map((a) => X[2 * a])), fy = npMean(A.map((a) => X[2 * a + 1]));
      const hw = npMean(A.map((a) => wale.get(Math.min(l, a) * net.nParticles + Math.max(l, a)) ?? net.height[l]));
      const [ux, uy] = outward(fx, fy);
      X[2 * l] = fx + hw * ux; X[2 * l + 1] = fy + hw * uy;
    }
    const m = ids.length;
    const have: number[] = [];
    ids.forEach((l, q) => { if (!Number.isNaN(X[2 * l])) have.push(q); });
    if (!have.length) break;
    for (let q = 0; q < have.length; q++) {
      const a = have[q], b = q + 1 < have.length ? have[q + 1] : have[0] + m;
      const la = ids[a], lb = ids[b % m];
      for (let j = a + 1; j < b; j++) {
        const t = (j - a) / (b - a), l = ids[j % m];
        X[2 * l] = X[2 * la] + t * (X[2 * lb] - X[2 * la]); X[2 * l + 1] = X[2 * la + 1] + t * (X[2 * lb + 1] - X[2 * la + 1]);
      }
    }
  }
  for (let l = 0; l < nl; l++) if (o.has[l]) { X[2 * l] = NaN; X[2 * l + 1] = NaN; }
  return { from: k + 1, X };
}

/** The joined side pairs of piece `id` (its own join-as-you-go joins, and seams naming it), from `piece.joins`. */
export function sideJoins(pieces: Piece[], id: number): { side: number; other: number; otherSide: number }[] {
  const out: { side: number; other: number; otherSide: number }[] = [];
  for (const Q of pieces) {
    for (const j of Q.joins ?? []) {
      if (j.point !== undefined) continue;
      if (Q.role === 'seam' || Q.id === id) {
        if (j.piece === id) out.push({ side: j.side, other: j.to, otherSide: j.toSide });
        else if (j.to === id) out.push({ side: j.toSide, other: j.piece, otherSide: j.side });
      }
    }
  }
  return out;
}

/** Rest length of a seam stitch's base tie (N14): the height of a slip stitch. */
export function seamBase(net: Network, i: number): number {
  void i;
  const p = net.params.stitches.slst;
  return p ? p.height : 1;
}

export function cornerPoint(X: ArrayLike<number>, Y: ArrayLike<number>, ids: number[]): P2 {
  return [npMean(ids.map((i) => X[i])), npMean(ids.map((i) => Y[i]))];
}

// ---------------------------------------------------------------------------------------------
// the border's reference layout (N15)
// ---------------------------------------------------------------------------------------------
/**
 * N9 round the assembly: the outline O_0 is the polygon of the assembly's vertices — the pieces'
 * corners (their last outline round's polygon vertices, in the assembly frame) clustered where they
 * meet; a cluster whose interior angles add up to less than 179° is an outward corner, more than
 * 181° an inward one (180°: a straight junction, not a vertex; 360°: inside the assembly). The
 * border's first round has one corner per vertex: of the places at the vertex (each piece's corner
 * target, and the join nodes worked into them) the one it works most stitches into. Later border
 * rounds carry their corners by notation.md 3.9 (`cornerTargets`). Then each border round is laid
 * out by `outlineRound` exactly as round a rectangle of rows.
 */
export function borderOutline(g: Graph, B: Piece, nets: (PieceNet | null)[], ref: Ref, joinSet: number[], w: Float64Array, h: Float64Array,
  counting: boolean[], chainNominal: number, tol: number): { outline: Outline | null; problem?: string } {
  const n = g.nodes.length;
  const out = emptyOutline(n, g.rounds.length);
  for (let i = 0; i < n; i++) if (ref.has[i]) { out.qx[i] = ref.qx[i]; out.qy[i] = ref.qy[i]; out.has[i] = 1; out.c[i] = ref.c[i]; out.region[i] = 1; }
  const bset = (i: number) => i >= B.firstNode && i <= B.lastNode;
  for (let i = B.firstNode; i <= B.lastNode; i++) {
    out.has[i] = 0; out.qx[i] = NaN; out.qy[i] = NaN; out.region[i] = 0;
    const nd = g.nodes[i];
    if (counting[i]) out.c[i] = w[i];
    else {
      const sp = g.spaces.find((s) => s.kind === 'chsp' && s.round === nd.round && s.chains.includes(i));
      out.c[i] = sp ? chainNominal * w[i] : 0;
    }
  }
  // the pieces' corners in the assembly frame
  type C = { piece: number; key: string; local: number[]; V: P2; angle: number };
  const cs: C[] = [];
  for (const pn of nets) {
    if (!pn || !pn.ref || !pn.corners) continue;
    for (const c of pn.corners) if (c.vertex) cs.push({ piece: pn.piece, key: c.key, local: c.local, V: applyRigid(pn.ref, c.vertex[0], c.vertex[1]), angle: c.angle });
  }
  if (!cs.length) return { outline: null, problem: 'the pieces have no polygon outline' };
  const wch = npMean(Array.from(w).filter((_, i) => g.nodes[i].type === 'ch'));
  const tolC = 2 * (Number.isFinite(wch) ? wch : 4);
  const clusters: { members: C[] }[] = [];
  for (const c of cs) {
    const hit = clusters.find((cl) => hyp(cl.members[0].V[0] - c.V[0], cl.members[0].V[1] - c.V[1]) <= tolC);
    if (hit) hit.members.push(c); else clusters.push({ members: [c] });
  }
  const r1 = B.firstRound;
  const R1 = g.rounds[r1];
  const ids1: number[] = [];
  for (let i = R1.first; i >= 0 && i <= R1.last; i++) ids1.push(i);
  const verts: { at: number; key: string; V: P2; angle: number }[] = [];
  for (const cl of clusters) {
    const angle = cl.members.reduce((s, c) => s + c.angle, 0);
    if (angle >= 359 || (angle >= 179 && angle <= 181)) continue;
    const cand: string[] = [];
    for (const c of cl.members) if (!cand.includes(c.key)) cand.push(c.key);
    for (const j of joinSet) {
      if (g.nodes[j].into.some((a) => cand.includes(keyOf(a))) && !cand.includes(`n${j}`)) cand.push(`n${j}`);
    }
    let bestKey = '', bestN = 0, bestAt = Infinity;
    for (const k of cand) {
      const hits = ids1.filter((i) => g.nodes[i].into.some((a) => keyOf(a) === k));
      if (hits.length > bestN || (hits.length === bestN && hits.length > 0 && hits[0] < bestAt)) { bestKey = k; bestN = hits.length; bestAt = hits[0]; }
    }
    if (!bestN) return { outline: null, problem: 'the border\'s first round does not work into a corner of the assembly' };
    verts.push({ at: bestAt, key: bestKey, V: [npMean(cl.members.map((c) => c.V[0])), npMean(cl.members.map((c) => c.V[1]))], angle });
  }
  if (verts.length < 3) return { outline: null, problem: 'the assembly\'s outline has fewer than three corners' };
  verts.sort((a, b) => a.at - b.at);
  const O0 = makePoly(verts.map((v) => v.V));
  const K = verts.length;
  // shares of the corner entries on O_0
  const shares = new Map<number, Share>();
  const shareOf = (i: number) => {
    if (!out.has[i]) return;
    const S = locate(O0, [out.qx[i], out.qy[i]]);
    const c = out.c[i] > 0 ? out.c[i] : w[i];
    shares.set(i, { lo: S - 0.5 * c, hi: S + 0.5 * c });
  };
  for (const v of verts) {
    if (v.key.startsWith('s')) for (const ch of g.spaces[Number(v.key.slice(1))].chains) shareOf(ch);
    else shareOf(Number(v.key.slice(1)));
  }
  const hbar = (r: number) => {
    const st: number[] = [];
    for (let i = g.rounds[r].first; i >= 0 && i <= g.rounds[r].last; i++) if (counting[i]) st.push(h[i]);
    return st.length ? npMean(st) : 0;
  };
  const acc = new Map<string, Acc>();
  let keys = verts.map((v) => v.key);
  let prevPoly = O0;
  let sh = shares;
  for (let r = r1; r <= B.lastRound; r++) {
    if (r > r1) {
      const R = g.rounds[r - 1];
      const list = cornerTargets(g.nodes, g.spaces, r - 1, R, keys.map(anchorOfKey));
      // a turned round, and a reversed one (crab stitch, notation.md 3.14), walks the round below backwards
      const lst = g.rounds[r].turned || g.rounds[r].reversed ? list.slice().reverse() : list;
      keys = lst.filter((e) => e.corner).map(entryKey);
    }
    const res = outlineRound(g, out, r, 'border', keys, prevPoly, sh, K, h, hbar(r), tol, acc);
    if (!res) break;
    prevPoly = res.poly; sh = res.shares;
  }
  if (!out.courses.size) return { outline: null, problem: 'the border\'s corners do not match the assembly\'s outline' };
  out.K = K;
  tchColumns(g, out, w, h, { prev: (i) => yarnPrev(g, i), next: (i) => yarnNext(g, i), only: bset });
  return { outline: out };
}

function anchorOfKey(k: string): Anchor {
  return k.startsWith('s') ? { space: Number(k.slice(1)) } : { node: Number(k.slice(1).split(':')[0]) };
}

// ---------------------------------------------------------------------------------------------
// joined side pairs
// ---------------------------------------------------------------------------------------------
function projectJoins(g: Graph, pieces: Piece[], glob: number[][], pieceOf: Int32Array, seam: Uint8Array, joinNodes: number[]): ProjectJoin[] {
  const out: ProjectJoin[] = [];
  const find = (a: number, b: number, s: number) => out.find((J) => J.a === a && J.b === b && J.seam === s);
  const n = g.nodes.length;
  for (const i of joinNodes) {
    const own = pieceOf[i];
    for (const p of glob[i]) {
      if (p >= n || pieceOf[p] === own) continue;
      const a = Math.min(own, pieceOf[p]), b = Math.max(own, pieceOf[p]);
      let J = find(a, b, -1);
      if (!J) {
        const pj = (pieces[own].joins ?? []).find((x) => x.to === pieceOf[p]);
        J = { a, b, seam: -1, method: pj?.method ?? 'as you go', nodes: [], edgeA: [], edgeB: [] };
        if (pj) { if (own === a) { J.sideA = pj.side; J.sideB = pj.toSide; } else { J.sideA = pj.toSide; J.sideB = pj.side; } }
        out.push(J);
      }
      if (!J.nodes.includes(i)) J.nodes.push(i);
      // the join slip stitch lies on its own piece's edge; its anchor on the other's
      const mine = own === a ? J.edgeA : J.edgeB, theirs = own === a ? J.edgeB : J.edgeA;
      if (!mine.includes(i)) mine.push(i);
      if (!theirs.includes(p)) theirs.push(p);
    }
  }
  for (const P of pieces) {
    if (P.role !== 'seam' || P.firstNode < 0) continue;
    const pj = P.joins?.[0];
    let J: ProjectJoin | undefined;
    for (let i = P.firstNode; i <= P.lastNode; i++) {
      if (!seam[i] || glob[i].length < 2) continue;
      const [x, y] = glob[i];
      const px = pieceOf[x], py = pieceOf[y];
      if (!J) {
        J = { a: Math.min(px, py), b: Math.max(px, py), seam: P.id, method: pj?.method ?? 'sc seam', nodes: [], edgeA: [], edgeB: [] };
        if (pj) { if (pj.piece === J.a) { J.sideA = pj.side; J.sideB = pj.toSide; } else { J.sideA = pj.toSide; J.sideB = pj.side; } }
        out.push(J);
      }
      J.nodes.push(i);
      const ea = px === J.a ? x : y, eb = px === J.a ? y : x;
      if (!J.edgeA.includes(ea)) J.edgeA.push(ea);
      if (!J.edgeB.includes(eb)) J.edgeB.push(eb);
    }
  }
  return out;
}

