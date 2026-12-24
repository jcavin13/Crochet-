/**
 * The spring network of spec/physics.md §1–3 as amended by lab/SPEC_NOTES.md (C1–C5, N1–N10, N17):
 * a line-by-line port of `lab/src/crolab/network.py` (`variant="metric"`).
 *
 * Particle indexing (C5): particle i < nNodes is node i (the top of the stitch); particles
 * nNodes.. are the virtual particles of the magic rings, in increasing space id.
 *
 * Parity with the lab is enforced by network.test.ts against spec/fixtures/<name>.network.json
 * (written by `python -m crolab.export_network`).
 */
import type { Graph, Node, Pattern } from '../graph';
import { isOval, stadiumReference, type Stadium } from './stadium';
import { analyzeFlatness, closedLoops, knotLength, midRingCovers, midRingStalks, rollHeight } from '../flatness';
import { roundLayers } from './layers';
import { borderLists, turnParity } from '../graph/targets';
import { simConfig as defaultConfig, type ParamSet, type SimConfig } from '../params';
import { hyp, sq } from './lbfgs';
import { dcos, dsin, npMean } from './detmath';
import { armBases, findLeaves, findPointedLoops, findSpines, onArm, spineTrees, type PointedLoop, type Spine } from './spine';
import { buildOutline, type Outline } from './outline';
import { c2cPlan, c2cTilesSim, type C2CNet } from './c2c';
import { shawlLayout, type Shawl } from './shawl';
import { buildProjectNetwork, type ProjectNet } from './project';

/** the shortest rest length of a spring, as a fraction of a chain's width (audit 2026-12-08) */
export const MIN_REST = 0.1;
export const COURSE = 0, WALE = 1, SHEAR = 2, BEND_COURSE = 3, BEND_WALE = 4;
export type SpringKind = 0 | 1 | 2 | 3 | 4;
export const KIND_NAMES = ['course', 'wale', 'shear', 'bend_course', 'bend_wale'] as const;

export interface Spring { i: number; j: number; L: number; k: number; kind: SpringKind; slack: boolean }

export interface Network {
  nNodes: number;
  nParticles: number;
  /** Number of springs. */
  m: number;
  /** Springs in generation order (lab order), i < j. Typed-array views of the same data below. */
  I: Int32Array; J: Int32Array; L: Float64Array; k: Float64Array; kind: Uint8Array;
  /** 1 = tension-only spring (N4). */
  slack: Uint8Array;
  /** The same springs as plain objects, in generation order (i < j). */
  springs: Spring[];
  /** Round per particle (virtual ring particles: the ring's round). */
  particleRound: Int32Array;
  /** virtual particle -> magic ring space id, and back. */
  virtualSpace: Map<number, number>;
  spaceParticle: Map<number, number>;
  /** Per node: distinct anchor particles in leg order. */
  anchors: number[][];
  /** Course width / effective height per node. */
  width: Float64Array;
  height: Float64Array;
  graph: Graph;
  params: ParamSet;
  /** Spines (chains with stitches worked back along them), SPEC_NOTES N5. */
  spines: Spine[];
  /** Pointed loops (`ch ≥ 4, picot, ch ≥ 4` off one stitch, nothing worked into them), SPEC_NOTES N6. */
  pointedLoops: PointedLoop[];
  /**
   * Planar reference layout of rows, borders and polygon rounds (SPEC_NOTES N8–N10), or null. For a
   * project: the border's layout round the assembly (N15), with the pieces' layouts in the assembly
   * frame; null without a border.
   */
  outline: Outline | null;
  /** Multi-piece patterns (graph.pieces): the pieces' own networks, joins, seams (SPEC_NOTES N11–N15). */
  project?: ProjectNet;
  /** Corner-to-corner tiles on their grid (N23), single pieces only; null otherwise. */
  c2c?: C2CNet | null;
  /** The reference geometry's courses (N1), single pieces only (used by embedding.ts). */
  course?: CourseGroups;
  /** (round 12, not version 1) an oval worked round a foundation chain: its stadium reference (E2o, stadium.ts) */
  stadium?: Stadium;
  /** (7.9, not version 1) a shawl in turned rows from the middle of the long edge: its flat drawing (shawl.ts) */
  shawl?: Shawl;
  /** (N33, not version 1) per node: a chain of a chain space that a counting stitch is worked into itself */
  borne?: Uint8Array;
}

/** Plain-object view of the springs (for tests and debugging). */
export function springsOf(net: Network): Spring[] {
  const out: Spring[] = [];
  for (let s = 0; s < net.m; s++) {
    out.push({ i: net.I[s], j: net.J[s], L: net.L[s], k: net.k[s], kind: net.kind[s] as SpringKind, slack: net.slack[s] === 1 });
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// graph helpers (mirror crolab.graph.Graph)
// ---------------------------------------------------------------------------------------------
const NON_COUNTING = new Set(['ch', 'slst', 'picot']);

export function countsAsStitch(n: Node): boolean {
  if (n.countsAs) return true;
  if (n.role === 'tch') return false;
  return !NON_COUNTING.has(n.type);
}
export const effectiveType = (n: Node): string => n.countsAs ?? n.type;
export function roundNodeIds(g: Graph, r: number): number[] {
  const rd = g.rounds[r];
  if (!rd || rd.first < 0) return [];
  const out: number[] = [];
  for (let i = rd.first; i <= rd.last; i++) out.push(i);
  return out;
}
/** Distinct nodes anchored in space s, in working order. */
export function nodesInSpace(g: Graph, s: number): number[] {
  const out: number[] = [];
  for (const n of g.nodes) if (n.into.some((a) => 'space' in a && a.space === s)) out.push(n.id);
  return out;
}
/**
 * `nodesInSpace` for every space at once, in one pass over the nodes (the same lists, in the same
 * order): calling it per space is quadratic, and a 49k-stitch moss-stitch throw with thousands of
 * ch-1 spaces spent 25 s there (app pass 2026-12-10, A1).
 */
export function spaceMembers(g: Graph): number[][] {
  const out: number[][] = g.spaces.map(() => []);
  for (const n of g.nodes) {
    for (let k = 0; k < n.into.length; k++) {
      const a = n.into[k];
      if (!('space' in a)) continue;
      const list = out[a.space];
      // distinct: a node with two legs into one space is listed once (its id is the last one pushed)
      if (list && list[list.length - 1] !== n.id) list.push(n.id);
    }
  }
  return out;
}
export const isMagicRing = (g: Graph, s: number) => g.spaces[s].kind === 'ring' && g.spaces[s].chains.length === 0;

function param(set: ParamSet, t: string, key: 'width' | 'height' | 'stiffness'): number {
  const p = set.stitches[t];
  if (!p) throw new Error(`stitch parameter set ${set.id} has no '${t}'`);
  return p[key];
}

/**
 * Seam slip stitches of arm spaces (SPEC_NOTES N7): a chain space that carries an arm (a member is
 * the base of a spine or of a pointed loop) and whose first member is a slip stitch that starts its
 * round (only slip stitches before it in the round: `sl st in next ch-2 sp, ch 1, (sc, <arm>, sc) in
 * same sp`). Returns that slip stitch per space. In such a space the slip stitch takes no share of
 * the chains: the other members are distributed as if it were not there, and it attaches to the
 * chain of the first of them (it only carries the hook to where the round's first stitch is made;
 * stitches worked into a space slide along the loop, so the arm sits where it sits in every repeat).
 */
export function seamSlipStitches(g: Graph, bases: Set<number>, members: number[][] = spaceMembers(g)): Map<number, number> {
  const out = new Map<number, number>();
  for (const s of g.spaces) {
    if (s.kind !== 'chsp') continue;
    const mem = members[s.id];
    if (mem.length < 2 || !mem.some((v) => bases.has(v))) continue;
    const f = mem[0], nd = g.nodes[f];
    if (nd.type !== 'slst') continue;
    const rd = g.rounds[nd.round];
    let lead = true;
    for (let i = rd.first; i < f; i++) if (g.nodes[i].type !== 'slst') lead = false;
    if (lead) out.set(s.id, f);
  }
  return out;
}

/**
 * N34: the slip stitch that carries the yarn into a loop to start a round there (`sl st in next ch-5 sp,
 * ch 1, sc in same sp`) — per chain space, as `seamSlipStitches`: it takes no share of the chains when the
 * round's first stitch, right after it (but for chains that do not count), is worked into the same loop. A
 * starting chain that counts as a stitch stands on that slip stitch, which keeps its share.
 */
export function startSlipStitches(g: Graph, members: number[][] = spaceMembers(g)): Map<number, number> {
  const out = new Map<number, number>();
  for (const s of g.spaces) {
    const [f, i] = members[s.id];
    if (s.kind !== 'chsp' || i === undefined || !leadsRound(g, f)) continue;
    let q = f + 1;
    while (q < i && g.nodes[q].role === 'tch' && !g.nodes[q].countsAs) q++;
    if (q === i && g.nodes[i].round === g.nodes[f].round && countsAsStitch(g.nodes[i])) out.set(s.id, f);
  }
  return out;
}
/** Node p is a slip stitch with only slip stitches before it in its round, and not only slip stitches in it. */
function leadsRound(g: Graph, p: number): boolean {
  const rd = g.rounds[g.nodes[p].round];
  if (rd.kind !== 'round') return false;
  for (let q = rd.first; q <= p; q++) if (g.nodes[q].type !== 'slst') return false;
  for (let q = p + 1; q <= rd.last; q++) if (g.nodes[q].type !== 'slst') return true;
  return false;
}

/** A chain space that is a turning chain (a C2C tile: `ch 3 (counts as dc, sp)`, notation.md 3.14). */
export function tchSpace(g: Graph, chains: number[]): boolean {
  return chains.length > 0 && chains.every((c) => g.nodes[c].role === 'tch');
}

export function resolveAnchorParticles(g: Graph, spaceParticle: Map<number, number>, seam: Map<number, number> = new Map(), members: number[][] = spaceMembers(g)): number[][] {
  const orderInSpace = new Map<number, Map<number, number>>();
  for (const s of g.spaces) {
    const m = new Map<number, number>();
    // N7: a seam slip stitch of an arm space takes no share; it attaches where the first other member does
    const sl = seam.get(s.id);
    members[s.id].filter((v) => v !== sl).forEach((nid, idx) => m.set(nid, idx + 1));
    orderInSpace.set(s.id, m);
  }
  // N23: only in a C2C piece (the chart's rule) is a turning-chain space a tile, entered from its top
  const tiles = g.spaces.some((sp) => sp.kind !== 'ring' && tchSpace(g, sp.chains)) && !!c2cTilesSim(g);
  // a loop closed back on its own course and covered there (notation 3.13 N1) is covered from the
  // slip stitch that closes it, at its last chain: its members spread from there back to its first
  const covered = new Set<number>();
  for (const [s, lp] of closedLoops(g)) if (lp.cover.length > 1) covered.add(s);
  const flips = turnParity(g);
  const out: number[][] = [];
  for (const nd of g.nodes) {
    const ps: number[] = [];
    for (const a of nd.into) {
      let p: number;
      if ('node' in a) p = a.node;
      else {
        const s = a.space;
        const sp = g.spaces[s];
        const chains = sp.chains;
        const ord = orderInSpace.get(s)!;
        const m = ord.size;
        const jj = ord.get(nd.id) ?? 1;   // N7: the seam slip stitch goes where the first other member goes
        if (sp.kind === 'ring' && chains.length === 0) p = spaceParticle.get(s)!;
        else if (sp.kind === 'ring') {
          const n = chains.length;
          const q = Math.floor(((jj - 1) * n) / m) + 1;
          p = chains[q - 1];
        } else {
          const n = chains.length;
          let q = Math.floor((jj * (n + 1)) / (m + 1) + 0.5);
          q = Math.min(Math.max(q, 1), n);
          // N23: a C2C tile's space is its turning chain, entered from its top (the counting chain,
          // where the row arrives): its members spread from there down to the chain it rose from
          // a turned round arrives at the loop's far end (physics.md §3)
          const back = (tiles && tchSpace(g, chains)) || covered.has(s) || flips(sp.round, nd.round);
          p = back ? chains[n - q] : chains[q - 1];
        }
      }
      if (!ps.includes(p)) ps.push(p);
      // N19: a leg into the gap between two stitches (notation.md 3.13 `between`) hangs on both of
      // them, like the two legs of a decrease: it stands midway between their tops
      if ('node' in a && a.between !== undefined && a.between !== a.node && !ps.includes(a.between)) ps.push(a.between);
    }
    out.push(ps);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// reference ("prescribed metric") geometry — SPEC_NOTES N1
// ---------------------------------------------------------------------------------------------
/** Course key: round r → r; chain ring of space s → nRounds + s. */
export interface CourseGroups {
  group: Int32Array;
  /** per node: nominal course contribution c_j (N1) */
  c: Float64Array;
  isRing: (key: number) => boolean;
  u: Float64Array;
  C: Map<number, number>;
  closed: Map<number, boolean>;
  rhoG: Map<number, number>;
  Cnode: Float64Array;
}

const TAU = 2 * Math.PI;

function mean(xs: ArrayLike<number>): number {
  let s = 0;
  for (let i = 0; i < xs.length; i++) s += xs[i];
  return xs.length ? s / xs.length : NaN;
}

function courseGroups(g: Graph, w: Float64Array, wEff: Float64Array, h: Float64Array, cfg: SimConfig, params: ParamSet,
  standing: Set<number> = new Set()): CourseGroups {
  const n = g.nodes.length;
  const nR = g.rounds.length;
  const cn = cfg.flatness?.chain_nominal ?? 0.85;
  const smin = cfg.flatness?.chain_slack_min ?? 0.3;
  const flRound = new Map<number, { cls: string; cMin: number; cMax: number; rho: number; r: number }>();
  if (g.spaces.some((sp) => sp.kind === 'chsp')) {
    const rep = analyzeFlatness(g, params, { tol: cfg.flatness?.tol, chainSlackMin: cfg.flatness?.chain_slack_min, chainNominal: cfg.flatness?.chain_nominal });
    // the circle rule's chain fraction is for rounds round a centre: rows and border rounds (where
    // core/flatness now reports rho = 0) are left out, as the lab does
    const border = borderLists(g);
    for (const row of rep.rounds) {
      if (g.rounds[row.round]?.kind === 'row' || border.has(row.round)) continue;
      flRound.set(row.round, { cls: row.class, cMin: row.cMin, cMax: row.cMax, rho: row.rho, r: row.r });
    }
  }
  const chainFrac = new Map<number, number>();
  for (const [r, row] of flRound) {
    if (row.cls === 'n/a' || row.cMax <= row.cMin) continue;
    const sumSt = row.cMin - (smin * (row.cMax - row.cMin)) / (1 - smin);
    const sumCh = (row.cMax - row.cMin) / (1 - smin);
    const f = (TAU * row.rho - sumSt) / sumCh;
    chainFrac.set(r, Math.min(1, Math.max(smin, f)));
  }
  const ringChain = new Map<number, number>();
  for (const s of g.spaces) if (s.kind === 'ring') for (const ch of s.chains) ringChain.set(ch, s.id);
  const chainSpace = new Map<number, number>();
  for (const s of g.spaces) for (const ch of s.chains) chainSpace.set(ch, s.id);

  const group = new Int32Array(n);
  const c = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const nd = g.nodes[i];
    if (ringChain.has(i)) { group[i] = nR + ringChain.get(i)!; c[i] = w[i]; continue; }
    const r = nd.round;
    group[i] = r;
    if (standing.has(i)) continue;   // N17: a leaf's own nodes stand out from its base, off the circle
    if (countsAsStitch(nd)) c[i] = wEff[i];
    else if (chainSpace.has(i) && g.spaces[chainSpace.get(i)!].kind === 'chsp' && g.spaces[chainSpace.get(i)!].round === r) {
      c[i] = (chainFrac.has(r) ? chainFrac.get(r)! : cn) * w[i];
    }
  }
  const cum = new Map<number, number>();
  const u = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    const key = group[i];
    const s0 = cum.get(key) ?? 0;
    u[i] = s0 + 0.5 * c[i];
    cum.set(key, s0 + c[i]);
  }
  const C = new Map(cum);
  for (let i = 0; i < n; i++) { const Cg = C.get(group[i])!; u[i] = Cg > 0 ? u[i] / Cg : 0; }
  const isRing = (key: number) => key >= nR;
  const closed = new Map<number, boolean>();
  for (const key of C.keys()) closed.set(key, isRing(key) || g.rounds[key].kind === 'round');
  const rhoG = geodesicRadii(g, C, h, closed, isRing, nR);
  const Cnode = new Float64Array(n);
  for (let i = 0; i < n; i++) {
    Cnode[i] = C.get(group[i])!;
    const r = g.nodes[i].round;
    if (c[i] > 0 && !countsAsStitch(g.nodes[i]) && !isRing(group[i]) && flRound.has(r)) {
      const row = flRound.get(r)!;
      Cnode[i] += TAU * (row.r - row.rho);
    }
  }
  return { group, c, isRing, u, C, closed, rhoG, Cnode };
}

function geodesicRadii(g: Graph, C: Map<number, number>, h: Float64Array, closed: Map<number, boolean>,
  isRing: (k: number) => boolean, nR: number): Map<number, number> {
  const hb: number[] = [];
  for (let r = 0; r < nR; r++) {
    const st = roundNodeIds(g, r).filter((i) => countsAsStitch(g.nodes[i]));
    hb.push(st.length ? npMean(st.map((i) => h[i])) : 0);
  }
  const rr: number[] = [];
  for (let r = 0; r < nR; r++) if (closed.get(r) && (C.get(r) ?? 0) > 0) rr.push(r);
  const out = new Map<number, number>();
  for (const [key, Ck] of C) if (isRing(key)) out.set(key, Ck / TAU);
  rr.forEach((r, idx) => {
    const Cr = C.get(r)!;
    const intoRing = roundNodeIds(g, r).some((i) => countsAsStitch(g.nodes[i])
      && g.nodes[i].into.some((a) => 'space' in a && isMagicRing(g, a.space)));
    if (intoRing || rr.length === 1) { out.set(r, Cr / TAU); return; }
    const lo = idx > 0 ? rr[idx - 1] : r;
    const hi = idx + 1 < rr.length ? rr[idx + 1] : r;
    const dC = C.get(hi)! - C.get(lo)!;
    const dr = (hi !== r ? hb[hi] : 0) + (lo !== r ? hb[r] : 0);
    const slope = dr > 0 ? dC / dr : 0;
    out.set(r, Math.abs(slope) > 1e-9 ? Math.abs(Cr / slope) : Infinity);
  });
  return out;
}

const wrap = (x: number) => x - Math.floor(x + 0.5);

/** Mid-ring covers and stalks of rounds (not rows: an outline lays those out, outline.ts). */
export function midRingStanding(g: Graph): Set<number> {
  const out = new Set<number>();
  for (const [s, ids] of midRingCovers(g)) if (g.rounds[g.spaces[s].round]?.kind === 'round') for (const v of ids) out.add(v);
  for (const v of midRingStalks(g)) if (g.rounds[g.nodes[v].round]?.kind === 'round') out.add(v);
  return out;
}

class Reference {
  readonly lace = new Set<number>();
  readonly counting: boolean[];
  readonly sigma = new Map<string, number>();
  readonly shift = new Map<string, number>();
  constructor(g: Graph, anchors: number[][], readonly cg: CourseGroups, n: number) {
    const G = cg.group;
    for (const s of g.spaces) if (s.kind === 'chsp') for (const ch of s.chains) this.lace.add(G[ch]);
    this.counting = g.nodes.map(countsAsStitch);
    // a stitch worked into a mid ring (notation 3.13 N1) stands on its chain (wale h), not on an
    // annulus round the ring as if the ring were the piece's centre
    const midGroup = new Set<number>();
    for (const s of g.spaces) if (s.kind === 'ring' && s.mid && s.chains.length) midGroup.add(G[s.chains[0]]);
    const pairs = new Map<string, [number, number][]>();
    for (let i = 0; i < n; i++) {
      for (const a of anchors[i]) {
        if (a < n && G[a] !== G[i] && this.counting[i] && !midGroup.has(G[a])) {
          const key = `${G[i]},${G[a]}`;
          if (!pairs.has(key)) pairs.set(key, []);
          pairs.get(key)!.push([i, a]);
        }
      }
    }
    for (const [key, lst] of pairs) {
      let tot = 0;
      let prev: number | null = null;
      const sorted = [...lst].sort((x, y) => x[0] - y[0] || x[1] - y[1]);
      for (const [i, a] of sorted) {
        if (anchors[i][0] !== a) continue;
        if (prev !== null && prev !== a) tot += a > prev ? 1 : -1;
        prev = a;
      }
      this.sigma.set(key, tot < 0 ? -1 : 1);
      this.shift.set(key, 0);
      const [gi, ga] = key.split(',').map(Number);
      this.shift.set(key, npMean(lst.map(([i, a]) => this.raw(i, a, gi, ga))));
    }
  }
  has(i: number, p: number): boolean {
    return this.counting[i] && this.sigma.has(`${this.cg.group[i]},${this.cg.group[p]}`);
  }
  private raw(i: number, p: number, gi: number, ga: number): number {
    const cg = this.cg;
    const v = this.sigma.get(`${gi},${ga}`)! > 0 ? cg.u[i] : 1 - cg.u[i];
    if (cg.closed.get(ga)) return wrap(v - cg.u[p]);
    return v * cg.C.get(gi)! - cg.u[p] * cg.C.get(ga)!;
  }
  offset(i: number, p: number): number {
    const gi = this.cg.group[i], ga = this.cg.group[p];
    const x = this.raw(i, p, gi, ga) - this.shift.get(`${gi},${ga}`)!;
    return this.cg.closed.get(ga) ? wrap(x) : x;
  }
  closedPair(i: number, p: number): boolean {
    return !!this.cg.closed.get(this.cg.group[i]) && !!this.cg.closed.get(this.cg.group[p]);
  }
  cell(i: number, p: number, h: number): number {
    const cg = this.cg;
    const x = this.offset(i, p);
    if (!this.closedPair(i, p)) return hyp(h, x);
    const Ct = cg.Cnode[i], Cb = cg.Cnode[p];
    const dC = Math.abs(Ct - Cb);
    if (dC < 1e-9 * Math.max(Ct, Cb)) return hyp(h, x * Ct);
    const rb = (h * Cb) / dC, rt = (h * Ct) / dC, alpha = dC / h;
    return Math.sqrt(h * h + 4 * rt * rb * sq(dsin(0.5 * alpha * x)));
  }
  waleBend(i: number, a: number, b: number, hi: number, ha: number): number {
    const cg = this.cg;
    const x = this.offset(i, a) + this.offset(a, b);
    const lat = this.closedPair(i, a) && this.closedPair(a, b) ? x * Math.sqrt(cg.Cnode[i] * cg.Cnode[b]) : x;
    return hyp(hi + ha, lat);
  }
}

/** Chord of an arc of length `arc` on a circle of radius R (R infinite, missing or <= 0: straight). */
export function circleChord(arc: number, R: number | undefined): number {
  if (R === undefined || !(R > 0 && R < Infinity)) return arc;
  const x = Math.min(arc / (2 * R), Math.PI / 2);
  return 2 * R * dsin(x);
}

// ---------------------------------------------------------------------------------------------
// build
// ---------------------------------------------------------------------------------------------
/** notation 3.15: the thickness of a padding ring's bundle of N wraps (about a third of a sc's width per yarn, √N of them across). */
export const paddingBulk = (params: ParamSet, wraps: number | undefined) => (param(params, 'sc', 'width') / 3) * Math.sqrt(Math.max(1, wraps ?? 10));

/** N18: the fewest counting stitches in one chain space that make a fan standing on its loop. */
export const FAN_ON_LOOP = 3;
/** N20: the fewest stitches in a fan that opens as a sector (a scallop); a granny's `3 dc in next ch-1 sp` is a block of its mesh. */
export const FAN_SECTOR_MIN = 5;

/**
 * Options of buildNetwork. `version: 1` builds the network exactly as origin/main did before the
 * 2026-12 rules (notation 3.15 drop/knot/roll/padding, picot neighbours, N28 loop fill, the rejoin
 * length and N16 back tiers, knot slack): a generator that sizes stitches from the network (the
 * snowflake body pull, random v1 and the presets) passes it so old designs stay byte-identical.
 * Omitted, the current rules.
 */
export interface NetworkOptions { version?: 1; /** a piece of a project */ piece?: boolean }

export function buildNetwork(input: Pattern | Graph, params: ParamSet, config: SimConfig = defaultConfig, opts: NetworkOptions = {}): Network {
  const g: Graph = 'graph' in input ? input.graph : input;
  const cfg = config;
  const v1 = opts.version === 1;
  // a project (several pieces, real joins): the pieces' own networks + join, seam and border springs
  if (g.pieces && g.pieces.length) return buildProjectNetwork(g, params, cfg, (pg, pp, pc) => buildNetwork(pg, pp, pc, { piece: true }));
  // N43 and N45 act in a pattern worked in rows only: no round in it, and not a piece of a project, whose joins and border are not seen here
  const inRows = !v1 && !opts.piece && !g.rounds.some((r) => r.kind === 'round');
  const n = g.nodes.length;
  const types = g.nodes.map((nd) => nd.type as string);
  const eff = g.nodes.map(effectiveType);
  const w = Float64Array.from(eff, (t) => param(params, t, 'width'));      // N2
  const wEff = Float64Array.from(eff, (t) => param(params, t, 'width'));
  const h = Float64Array.from(eff, (t) => param(params, t, 'height'));
  // notation 3.15: a drop-loop join adds no height and no loop of its own; a knot stitch is a loop
  // drawn out `length` mm (KNOT_LENGTH when unstated); a roll stitch grows with its wraps
  if (!v1) for (let i = 0; i < n; i++) {
    const nd = g.nodes[i];
    if (nd.tag === 'drop') { h[i] = 0; w[i] = 0; wEff[i] = 0; }
    else if (nd.tag === 'knot') { w[i] = wEff[i] = knotLength(nd); }
    else if (nd.tag === 'roll') h[i] = rollHeight(params, nd);
  }
  const sCourse = Float64Array.from(types, (t) => param(params, t, 'stiffness'));
  const sWale = Float64Array.from(eff, (t) => param(params, t, 'stiffness'));
  const counting = g.nodes.map(countsAsStitch);

  const spaceParticle = new Map<number, number>();
  const virtualSpace = new Map<number, number>();
  const prounds: number[] = g.nodes.map((nd) => nd.round);
  for (const s of g.spaces) {
    if (!isMagicRing(g, s.id)) continue;
    const p = n + spaceParticle.size;
    spaceParticle.set(s.id, p);
    virtualSpace.set(p, s.id);
    prounds.push(s.round);
  }
  const nParticles = n + spaceParticle.size;
  const pointedLoops = findPointedLoops(g, w);
  const members = spaceMembers(g);
  const anchors = resolveAnchorParticles(g, spaceParticle, new Map([...(v1 ? [] : startSlipStitches(g, members)), ...seamSlipStitches(g, armBases(g, pointedLoops), members)]), members);

  // N24: a spike ("sc in next st 2 rnds below") draws its loop up past the rounds it skips: it is as
  // tall as its own height plus the stitches it passes down through (the path from the round
  // just finished down to its anchor)
  const hw = spikeHeights(g, anchors, h, n);

  // N23: corner-to-corner tiles — each tile a block of posts standing on the turning chain of the
  // tile it is worked onto (or on its own chains), held square on it by shears, its own turning
  // chain a post (two-sided), not a slack loop
  const c2c = c2cPlan(g, param(params, 'dc', 'width'), param(params, 'dc', 'height'));
  const tilePost = new Int32Array(n).fill(-1), tileCol = new Int32Array(n).fill(-1);
  const tileBase: number[][] = [], tileXb: number[][] = [], tileXt = new Float64Array(n);
  if (c2c) {
    const bySpace = new Map<number, number>();
    c2c.tiles.forEach((t, k) => { if (t.space >= 0) bySpace.set(t.space, k); });
    c2c.tiles.forEach((t, k) => {
      const base = t.into >= 0 ? c2c.tiles[bySpace.get(t.into)!].tch : t.base;
      tileBase.push(base);
      let Cb = 0;
      for (const c of base) Cb += w[c];
      let cum = 0;
      tileXb.push(base.map((c) => { const x = cum + 0.5 * w[c] - 0.5 * Cb; cum += w[c]; return x; }));
      const posts = [t.tch[t.tch.length - 1], ...t.sts];
      let Ct = 0;
      for (const p of posts) Ct += wEff[p];
      cum = 0;
      // the posts in working order run from the base's far end (its last chain) back to its first
      for (const p of posts) { tilePost[p] = k; tileXt[p] = -(cum + 0.5 * wEff[p] - 0.5 * Ct); cum += wEff[p]; }
      const t0 = t.tch[0];
      if (t0 > 0 && (g.nodes[t0 - 1].type === 'slst' || t.base.includes(t0 - 1))) tileCol[t0 - 1] = k;
      for (const v of t.tch) tileCol[v] = k;
    });
  }
  const ringLen = new Map<number, number>(), padOf = new Map<number, number>();
  for (const [s, p] of spaceParticle) {
    const members = nodesInSpace(g, s);
    if (members.length) ringLen.set(p, (members.length * npMean(members.map((i) => wEff[i]))) / TAU);
    // (a padding ring, 3.15: the wound bundle does not close up — the stitches stand on it, their
    // feet half its thickness out from the centre)
    if (!v1 && g.spaces[s].padding) padOf.set(p, 0.5 * paddingBulk(params, g.spaces[s].wraps));
  }
  const Lc = (a: number, b: number) => 0.5 * (w[a] + w[b]);
  const tchChain = g.nodes.map((nd) => nd.role === 'tch' && !nd.countsAs);
  const chspChain = new Uint8Array(n);
  for (const sp of g.spaces) if (sp.kind === 'chsp') for (const ch of sp.chains) chspChain[ch] = 1;
  // N5 spines and N17 leaves (a spine a later round works into on the other side of its chains)
  const spines = findSpines(g, w, h, param(params, 'ch', 'width'));
  const lv = findLeaves(g, spines, w, h);
  // N17: a leg into the other side of a leaf chain, into a leaf's return stitch or into its base
  const leafLeg = (i: number, p: number) => lv.leafLegs.get(i)?.has(p) === true;
  const standing = new Set<number>();
  for (const lf of lv.leaves) for (const v of spines[lf.spine].pos.keys()) standing.add(v);
  // N21: so do the branched arms of a round worked round a centre (a spine and its branches — a tree
  // of more than one spine — stand out from the arm's base; `(sc, <arm>, sc) in same sp`: the
  // closing sc is the opening sc's neighbour)
  const trees = spineTrees(spines);
  spines.forEach((sp, k) => {
    const r = trees.rootOf[k];
    if (g.rounds[g.nodes[sp.stem[0]].round]?.kind !== 'round' || !trees.rootOf.some((x, j) => x === r && j !== r)) return;
    for (const v of sp.pos.keys()) standing.add(v);
  });
  // a ring made in the middle of a round (notation 3.13 N1) stands off the round on its stem, its
  // cover round it: they take no room on the round's circle (the stalk's feet do)
  for (const v of midRingStanding(g)) standing.add(v);
  const cg = courseGroups(g, w, wEff, h, cfg, params, standing);
  // N18: a fan on a chain loop — at least FAN_ON_LOOP counting stitches worked into one chain space
  // (the space, or a chain of it) — stands on its chain: wale h
  const loopOf = new Int32Array(n).fill(-1);
  g.spaces.forEach((sp, k) => { if (sp.kind === 'chsp') for (const ch of sp.chains) loopOf[ch] = k; });
  const onLoop = new Map<number, number>();
  for (let i = 0; i < n; i++) {
    if (!counting[i]) continue;
    const ks = new Set<number>();
    for (const p of anchors[i]) if (p < n && loopOf[p] >= 0) ks.add(loopOf[p]);
    for (const k of ks) onLoop.set(k, (onLoop.get(k) ?? 0) + 1);
  }
  const loopLeg = (i: number, p: number) => counting[i] && p < n && loopOf[p] >= 0 && (onLoop.get(loopOf[p]) ?? 0) >= FAN_ON_LOOP;
  // N20: the fan as a strip — an annular sector (at most a half circle) with the loop's chains on the
  // inner arc and the stitch tops on the outer arc, both spread by their widths in working order
  const fanTop = new Map<string, number>();   // `${stitch},${space}` -> fraction of the outer arc
  const fanBot = new Float64Array(n).fill(NaN);   // chain -> fraction of the inner arc
  const fanArc = new Map<number, [number, number]>();   // space -> [Ct, Cb]
  const packF = new Float64Array(n).fill(1);   // fan stitch -> its fan's packing (outer arc / widths)
  const cand: [number, number[]][] = [];
  /** per space: the counting stitches worked into it, in working order (not to be changed) */
  const workedInto: readonly number[][] = members.map((M) => M.filter((i) => counting[i]));
  g.spaces.forEach((sp, k) => {
    // (rows keep their outline's flat layout, N8)
    if (sp.kind !== 'chsp' || !sp.chains.length || g.rounds[sp.round]?.kind === 'row') return;
    // worked into the space (`in next sp`), not into its chains one by one (`dc in each ch`)
    const M = workedInto[k];
    // a loop filled stitch for chain (`15 sc in next ch-15 sp`) lies along its chain as a foundation
    // does (N18): only a fan fuller than its loop (a scallop) opens into a sector
    if (M.length < FAN_SECTOR_MIN || M.length <= sp.chains.length) return;
    // a shell with chains at its middle (`(3 dc, ch 3, 3 dc) in next sp`) opens round a corner, its
    // halves apart: a solid fan (no chain between its stitches) is a strip
    for (let q = 0; q + 1 < M.length; q++) for (let x = M[q] + 1; x < M[q + 1]; x++) if (g.nodes[x].type === 'ch') return;
    cand.push([k, M]);
  });
  // N22: side-by-side fans share the room. A fan that adjoins another fan of its round (no chain
  // between them; slip stitches skipped) cannot open as if alone on its loop: neighbouring fans meet
  // at the stitch their loops hang from, and their end stitches can lean into the gap that stitch
  // leaves but not past each other. Its opening is at most its share of the round (β = 2π·Ct/W_r)
  // plus 2·asin(w_j / 2h), w_j the width of that stitch.
  const fanOfCand = new Int32Array(n).fill(-1);
  for (const [k, M] of cand) for (const i of M) fanOfCand[i] = k;
  const roundW = new Map<number, number>();
  for (let i = 0; i < n; i++) if (counting[i]) roundW.set(g.nodes[i].round, (roundW.get(g.nodes[i].round) ?? 0) + wEff[i]);
  const alphaCap = new Map<number, number>();
  for (const [k, M] of cand) {
    // (audit 2 §6) the neighbours within the fan's own round only
    const rm = g.nodes[M[0]].round;
    let a = M[0] - 1;
    while (a >= 0 && g.nodes[a].round === rm && !counting[a] && g.nodes[a].type !== 'ch') a--;
    if (a >= 0 && g.nodes[a].round !== rm) a = -1;
    let b = M[M.length - 1] + 1;
    while (b < n && g.nodes[b].round === rm && !counting[b] && g.nodes[b].type !== 'ch') b++;
    if (b < n && g.nodes[b].round !== rm) b = n;
    const side = (a >= 0 && fanOfCand[a] >= 0 && fanOfCand[a] !== k) || (b < n && fanOfCand[b] >= 0 && fanOfCand[b] !== k);
    if (!side) continue;
    let Ct = 0;
    for (const i of M) Ct += wEff[i];
    const c0 = g.spaces[k].chains[0];
    const wj = c0 > 0 ? w[c0 - 1] : w[M[0]];
    alphaCap.set(k, Math.min(Math.PI, (TAU * Ct) / roundW.get(g.nodes[M[0]].round)! + 2 * Math.asin(Math.min(1, wj / (2 * h[M[0]])))));
  }
  const alphaOf = (k: number, Ct: number, Cb: number, hh: number) => Math.min((Ct - Cb) / hh, alphaCap.get(k) ?? Math.PI);
  for (const [k, M] of cand) {
    const sp = g.spaces[k];
    let Ct = 0, Cb = 0;
    for (const i of M) Ct += wEff[i];
    for (const c of sp.chains) Cb += w[c];
    let cum = 0;
    for (const i of M) { fanTop.set(`${i},${k}`, (cum + 0.5 * wEff[i]) / Ct); cum += wEff[i]; }
    cum = 0;
    for (const c of sp.chains) { fanBot[c] = (cum + 0.5 * w[c]) / Cb; cum += w[c]; }
    fanArc.set(k, [Ct, Cb]);
    const alpha = alphaOf(k, Ct, Cb, h[M[0]]);
    const f = alpha > 0 ? Math.min(1, ((Cb / alpha + h[M[0]]) * alpha) / Ct) : 1;
    if (f < 1) for (const i of M) packF[i] = Math.min(packF[i], f);
  }
  // a stitch worked into a packed fan stitch stands on it (wale h) and shears against its packed neighbours
  const packedLeg = (i: number, p: number) => counting[i] && p < n && packF[p] < 1;
  const fanCell = (i: number, c: number) => {
    const k = loopOf[c];
    const [Ct, Cb] = fanArc.get(k)!;
    const x = fanTop.get(`${i},${k}`)! - fanBot[c];
    const hh = h[i], dC = Ct - Cb;
    if (dC <= 1e-9 * Ct) return hyp(hh, x * Ct);
    const alpha = alphaOf(k, Ct, Cb, hh);
    const rb = Cb / alpha, rt = rb + hh;
    return Math.sqrt(hh * hh + 4 * rt * rb * sq(dsin(0.5 * alpha * x)));
  };
  // the planar layout of rows, borders and polygon rounds (N8–N10), used below
  const laid = buildOutline(g, wEff, w, h, cfg.flatness?.chain_nominal ?? 0.85, cfg.flatness?.tol ?? 0.1, v1 ? {} : { evenSides: true, wedges: true, roundFans: true, spread: true, narrow: inRows, c2c });
  const ref = new Reference(g, anchors, cg, n);
  // (7.9) a shawl in turned rows has its own flat drawing; its stitches stand on the ones below at their own height, not at
  // the slant that rows laid side by side as rectangles would give them
  // (a half square of so many rows, N16, is a shawl too)
  const shawl = inRows && !c2c && (!laid || laid.roundKind[0] === 'halfbase') ? shawlLayout({ g, w: wEff, h, counting, anchors }) : null;
  const outline = shawl ? null : laid;
  if (shawl) ref.sigma.clear();
  const G = cg.group;
  const seam = (a: number, b: number) => counting[a] && counting[b] && G[a] !== G[b] && ref.has(b, a);
  // N31: the yarn's step up into the next round, where it does not leave from a stitch (seam): from the
  // stitch a joining slip stitch is worked into (or from the round's last chain or picot) to the foot of
  // node i, then up its height; the slip stitches that carry the yarn to the round's first stitch step the
  // same way. Along: the distance between the two, but no more than to the next stitch (stitches passed
  // over are drawn together, as inside a round). A foot on a chain loop hangs free, not square to the
  // stitch: the yarn is only as long as the way there over the fabric and up (N34: tension-only, `loose`).
  const loose = new Set<number>();
  const stepUp = (p: number, i: number): number => {
    const rp = g.rounds[g.nodes[p].round], ri = g.rounds[g.nodes[i].round], a = anchors[i][0];
    if (v1 || rp.kind !== 'round' || ri.kind !== 'round' || rp.piece !== ri.piece) return 0;
    if (rp === ri && !(g.nodes[p].round > 0 && leadsRound(g, p))) return 0;
    if (a === undefined || a >= n || standing.has(i) || standing.has(p)) return 0;
    const f = g.nodes[p].type === 'slst' && anchors[p][0] < n ? anchors[p][0] : p;
    const first = i - p === 2 ? stepLen(p + 1) : 0;
    if (chspChain[a]) {
      const along = wayOver(f, a, i);
      if (along === undefined) return 0;
      loose.add(p * n + i);
      return first + along + hw[i];
    }
    if (G[f] !== G[a] || !cg.closed.get(G[a])) return 0;   // worked behind, or into another course: not known here
    const way = 2 * (cg.C.get(G[a])! / TAU) * Math.abs(dsin(Math.PI * (cg.u[a] - cg.u[f])));
    return hyp(hw[i], Math.min(way, first + Lc(f, a)));
  };
  /** the course step from node i − 1 to i, its step up (N31) included */
  const stepLen = (i: number) => (seam(i - 1, i) ? Lc(i - 1, i) : Math.max(Lc(i - 1, i), stepUp(i - 1, i)));
  // the shortest way from node f to node a over the fabric made before node i: along the yarn inside a
  // round (its last node beside its first), and up or down the stitches
  let standOn: number[][] | null = null;
  const wayOver = (f: number, a: number, i: number): number | undefined => {
    if (!standOn) {
      standOn = Array.from({ length: n }, () => []);
      for (let q = 0; q < n; q++) for (const c of anchors[q]) if (c < n) standOn[c].push(q);
    }
    const D = new Map<number, number>([[f, 0]]), done = new Set<number>();
    for (;;) {
      let q = -1, d = Infinity;
      for (const [v, x] of D) if (!done.has(v) && x < d) { d = x; q = v; }
      if (q < 0) return undefined;
      if (q === a) return d;
      done.add(q);
      const go = (v: number, L: number) => { if (v < i && d + L < (D.get(v) ?? Infinity)) D.set(v, d + L); };
      for (const v of [q - 1, q + 1]) if (v >= 0 && v < i && g.nodes[v].round === g.nodes[q].round) go(v, Lc(q, v));
      const R = g.rounds[g.nodes[q].round];
      if (R.kind === 'round' && (q === R.first || q === R.last)) go(R.first + R.last - q, Lc(R.first, R.last));
      for (const v of anchors[q]) if (v < n) go(v, hw[q]);
      for (const v of standOn[q]) go(v, hw[v]);
    }
  };

  // N45: two stitches of unlike height side by side: the yarn goes along the tops by their mean width and climbs from
  // the one to the other, so the course spring between them is as long as the way from top to top. How high a top
  // stands over its foot: the stitch's height, but a shell worked into one stitch leans, its tops on a circle round
  // the foot (radius the height, or as wide as the shell needs over a half turn)
  const reach = Float64Array.from(h);
  // ... and only at an edge: what is worked into a stitch lies level over it and its neighbours (the layouts stand a row on
  // the mean height of the one below), so there the yarn goes along level; a joining slip stitch holds nothing
  const under = new Uint8Array(n);
  for (let i = 0; i < n; i++) if (g.nodes[i].type !== 'slst') for (const a of anchors[i]) if (a < n && prounds[a] !== prounds[i]) under[a] = 1;
  const footOf = (i: number) => (counting[i] && anchors[i].length === 1 && anchors[i][0] < n ? anchors[i][0] : -1);
  for (let i = 0; i < n; i++) {
    const a = footOf(i);
    if (a < 0 || chspChain[a] || (i > 0 && footOf(i - 1) === a && prounds[i - 1] === prounds[i])) continue;
    let e = i, W = w[i];
    while (e + 1 < n && footOf(e + 1) === a && prounds[e + 1] === prounds[i]) W += w[++e];
    if (e === i) continue;
    for (let q = i, s = 0; q <= e; s += w[q++]) { const R = Math.max(h[q], W / Math.PI); if (R > 0) reach[q] = R * dcos((s + 0.5 * w[q] - 0.5 * W) / R); }
  }
  /** the climb from the top of stitch p to the top of stitch q, two stitches of one round or row (0: alike, or not two stitches) */
  const climb = (p: number, q: number): number => {
    if (!inRows || !counting[p] || !counting[q] || prounds[p] !== prounds[q] || under[p] || under[q] || standing.has(p) || standing.has(q)) return 0;
    const a = footOf(p), b = footOf(q), dh = Math.abs(h[p] - h[q]);
    // the feet stand at unlike heights where the two stitches below them do (a short stitch over a tall one levels the edge)
    const foot = a >= 0 && b >= 0 && counting[a] && counting[b] && prounds[a] === prounds[b] ? h[a] - h[b] : 0;
    return Math.min(dh, Math.abs(reach[p] - reach[q] + foot));
  };

  const gi: number[] = [], gj: number[] = [], gL: number[] = [], gk: number[] = [], gt: number[] = [];
  const push = (a: number, b: number, L: number, k: number, t: number) => { gi.push(a); gj.push(b); gL.push(L); gk.push(k); gt.push(t); };
  const kc = cfg.k_course, kw = cfg.k_wale, ks = cfg.k_shear, kb = cfg.k_bend;

  for (let i = 1; i < n; i++) {
    let L = Lc(i - 1, i);
    if (G[i - 1] === G[i] && cg.closed.get(G[i]) && !ref.lace.has(G[i])) L = Math.max(circleChord(L, cg.rhoG.get(G[i])), stepUp(i - 1, i));
    else if (seam(i - 1, i)) L = ref.cell(i, i - 1, h[i]);
    else L = Math.max(L, stepUp(i - 1, i));
    const up = climb(i - 1, i);
    if (up > 0) L = hyp(L, up);
    push(i - 1, i, L, kc * Math.min(sCourse[i - 1], sCourse[i]), COURSE);
  }
  for (let i = 0; i < n; i++) {
    for (const p of anchors[i]) {
      let L: number;
      if (tilePost[i] >= 0) L = h[i];                     // N23: a tile's post stands on its base
      else if (virtualSpace.has(p)) L = Math.max(h[i] + (padOf.get(p) ?? 0), ringLen.get(p) ?? 0);
      else if (leafLeg(i, p)) L = h[i];                   // N17: it stands on the chain / the stitch
      else if (loopLeg(i, p)) L = h[i];                   // N18: it stands on its chain
      else if (packedLeg(i, p)) L = h[i];                 // N20: it stands on a packed fan stitch
      else L = ref.has(i, p) ? ref.cell(i, p, hw[i]) : hw[i];
      push(i, p, L, kw * sWale[i], WALE);
    }
  }
  // N33: a loop's chain that a stitch is worked into itself (`tr in each ch of next ch-5 sp`) is held by it: it is a base
  // like any stitch's top, and the stitches on it stand side by side
  const borne = new Uint8Array(n);
  if (!v1) for (let i = 0; i < n; i++) if (counting[i]) for (const x of g.nodes[i].into) if ('node' in x && x.node < n && chspChain[x.node]) borne[x.node] = 1;
  for (let i = 0; i < n; i++) {
    if (!counting[i]) continue;                          // N3
    for (const a of anchors[i]) {
      const tk = tilePost[i];
      const e = tk >= 0 ? tileBase[tk].indexOf(a) : -1;
      if (e >= 0) {
        // N23: a tile's post shears onto the base chains either side of its own, the tile a trapezoid
        // (posts spread by their widths at the top, by the chains' at the base)
        for (const f of [e - 1, e + 1]) if (f >= 0 && f < tileBase[tk].length) push(i, tileBase[tk][f], hyp(h[i], tileXt[i] - tileXb[tk][f]), ks * sWale[i], SHEAR);
        continue;
      }
      if (a < n && chspChain[a] && loopLeg(i, a) && fanTop.has(`${i},${loopOf[a]}`)) {
        // N20: a fan stitch shears against the chains either side of its own (not N4's slack loop)
        for (const nb of [a - 1, a + 1]) if (nb >= 0 && nb < n && nb !== i && loopOf[nb] === loopOf[a]) push(i, nb, fanCell(i, nb), ks * sWale[i], SHEAR);
        continue;
      }
      if (a >= n || (chspChain[a] && !borne[a])) continue;              // N4, N33
      // (2026-12-09) nor against a picot's neighbours: a picot is a small closed loop standing out of
      // its round, and a stitch worked into it (a join) sits on its tip, not beside its base
      if (!v1 && g.nodes[a].type === 'picot') continue;
      for (const nb of [a - 1, a + 1]) {
        if (nb >= 0 && nb < n && prounds[nb] === prounds[a] && nb !== i && !(tchChain[nb] || (chspChain[nb] && !borne[nb]))) {
          const L = packedLeg(i, a) ? hyp(h[i], Lc(a, nb) * (packF[nb] < 1 ? Math.max(packF[a], packF[nb]) : 1))
            : ref.has(i, a) && G[nb] === G[a] && !leafLeg(i, a) ? ref.cell(i, nb, hw[i]) : hyp(hw[i], Lc(a, nb));
          push(i, nb, L, ks * sWale[i], SHEAR);
        }
      }
    }
  }
  for (let i = 2; i < n; i++) {
    if (tchChain[i - 2] || tchChain[i - 1] || tchChain[i]) continue;
    const arc = stepLen(i - 1) + stepLen(i);
    const k1 = G[i - 1];
    const cont = G[i - 2] === k1 && k1 === G[i] && !!cg.closed.get(k1) && !ref.lace.has(k1);
    let L = cont ? circleChord(arc, cg.rhoG.get(k1)) : arc;
    if (!cont && seam(i - 2, i)) L = ref.cell(i, i - 2, h[i]);
    else { const up = stepUp(i - 2, i); if (up) L = Math.max(up, Lc(i - 2, i - 1) + Lc(i - 1, i)); }
    const rise = counting[i - 1] && prounds[i - 1] === prounds[i] ? climb(i - 2, i) : 0;   // N45
    if (rise > 0) L = hyp(L, rise);
    push(i - 2, i, L, kb, BEND_COURSE);
  }
  for (let i = 0; i < n; i++) {
    if (!anchors[i].length) continue;
    const a = anchors[i][0];
    if (a >= n || !anchors[a].length) continue;
    const b = anchors[a][0];
    if (b >= n || b === i) continue;
    let L = hw[i] + hw[a];
    if (ref.has(i, a) && ref.has(a, b)) L = ref.waleBend(i, a, b, hw[i], hw[a]);
    push(i, b, L, kb, BEND_WALE);
  }

  // N8–N10: rows, border rounds and polygon rounds take their reference cells from the planar
  // layout (outline.ts): wale, shear and wale-bend rest lengths are layout distances; course
  // springs keep the stitch widths, bent by the chord/arc ratio of the reference curve; the
  // foundation span takes the first row's length
  if (outline) applyOutline(outline, g.nodes.map((nd) => nd.round), counting, chspChain, Lc, gi, gj, gL, gt);
  // E2o (round 12, not for version 1): an oval round a foundation chain takes its wale, shear and
  // wale-bend rest lengths from its stadium (stadium.ts), its foundation chain the straight sides'
  // length, and its course bends their chord there (scaled from the stadium path to the stitches' own
  // length), not from E2's disc
  const stadium = !v1 && !outline && !c2c && isOval(g) ? stadiumReference(g, cg, w, h, (i) => counting[i]) : null;
  if (stadium) {
    const has = (p: number) => p < n && stadium.has[p] === 1;
    const dist = (a: number, b: number) => hyp(stadium.qx[a] - stadium.qx[b], stadium.qy[a] - stadium.qy[b]);
    for (let idx = 0; idx < gi.length; idx++) {
      const a = gi[idx], b = gj[idx], t = gt[idx];
      if (!has(a) || !has(b)) continue;
      // (E2's N1 cells drew the chain as a circle of its own length, so a round-1 stitch's wale to its
      // chain read as long as the disc, and put a side stitch's offset from its anchor as a share of
      // the round, though a stadium's sides do not grow)
      if (t === WALE || t === SHEAR || t === BEND_WALE) { if (g.nodes[a].round !== g.nodes[b].round) gL[idx] = dist(a, b); continue; }
      const lo = Math.min(a, b), hi = Math.max(a, b), r = g.nodes[lo].round, Pk = stadium.per[r];
      // the foundation chain drawn out to the straight sides' length (straight: its chords are its length)
      if ((t === COURSE || t === BEND_COURSE) && r === 0 && g.nodes[hi].round === 0) { gL[idx] = Math.max(gL[idx], dist(lo, hi)); continue; }
      if (t !== BEND_COURSE) continue;
      if (hi - lo !== 2 || g.nodes[hi].round !== r || !(Pk > 0) || !has(lo + 1)) continue;
      let path = stadium.S[hi] - stadium.S[lo];
      path -= Pk * Math.floor(path / Pk + 0.5);
      path = Math.abs(path);
      if (path < 1e-9) continue;
      gL[idx] = (dist(lo, hi) * (Lc(lo, lo + 1) + Lc(lo + 1, hi))) / path;
    }
  }

  // N5: every spring between two nodes of one spine takes its rest length from the spine's flat
  // reference layout; course bends along the stem and along the return row get course stiffness.
  // N21: a spine and its branches are one tree, laid out in the root's frame (spineTrees); the return
  // row of a spine runs on past the branches worked from it (a course spring between consecutive
  // return stitches that the branches separate)
  if (spines.length) {
    const tr = trees;
    const owner = new Map<number, number>();
    const stem = new Set<number>(), ret = new Set<number>();
    spines.forEach((sp, si) => {
      for (const v of sp.pos.keys()) owner.set(v, tr.rootOf[si]);
      for (const v of sp.stem) stem.add(v);
      for (const v of sp.ret) ret.add(v);
    });
    const tpos = (r: number, v: number) => tr.pos.get(r)!.get(v)!;
    for (let idx = 0; idx < gi.length; idx++) {
      const a = gi[idx], b = gj[idx];
      const sa = owner.get(a), sb = owner.get(b);
      if (sa === undefined || sa !== sb) continue;
      const pa = tpos(sa, a), pb = tpos(sa, b);
      gL[idx] = hyp(pa[0] - pb[0], pa[1] - pb[1]);
      if (gt[idx] === BEND_COURSE) {
        const lo = Math.min(a, b);
        const trip = [lo, lo + 1, lo + 2];
        if (trip.every((v) => stem.has(v)) || trip.every((v) => ret.has(v))) gk[idx] = kc * Math.min(sCourse[lo], sCourse[lo + 1], sCourse[lo + 2]);
      }
    }
    spines.forEach((sp, si) => {
      const r = tr.rootOf[si];
      if (![...tr.rootOf].some((x, k) => k !== si && x === r && spines[k].base > sp.base)) return;
      for (let q = 0; q + 1 < sp.ret.length; q++) {
        const a = sp.ret[q], b = sp.ret[q + 1];
        if (b - a <= 1 || owner.get(a) !== r || owner.get(b) !== r) continue;
        const pa = tpos(r, a), pb = tpos(r, b);
        push(a, b, hyp(pa[0] - pb[0], pa[1] - pb[1]), kc * Math.min(sCourse[a], sCourse[b]), COURSE);
      }
    });
  }

  // N17: a leaf is a strip of fabric on both sides of its midrib: every spring between two nodes of
  // one leaf (its spine and its leaf stitches) takes its rest length from the leaf layout, and course
  // bends along a run of leaf stitches get course stiffness, as along the return row (N5)
  if (lv.leaves.length) {
    const lown = new Map<number, number>();
    const stitchOf = new Map<number, number>();
    lv.leaves.forEach((lf, li) => {
      for (const v of lf.pos.keys()) lown.set(v, li);
      for (const v of lf.stitches) stitchOf.set(v, li);
    });
    for (let idx = 0; idx < gi.length; idx++) {
      const a = gi[idx], b = gj[idx];
      const la = lown.get(a), lb = lown.get(b);
      if (la === undefined || la !== lb) continue;
      const lf = lv.leaves[la];
      const pa = lf.pos.get(a)!, pb = lf.pos.get(b)!;
      gL[idx] = hyp(pa[0] - pb[0], pa[1] - pb[1]);
      if (gt[idx] === BEND_COURSE) {
        const lo = Math.min(a, b);
        if (stitchOf.get(lo) === la && stitchOf.get(lo + 1) === la && stitchOf.get(lo + 2) === la) gk[idx] = kc * Math.min(sCourse[lo], sCourse[lo + 1], sCourse[lo + 2]);
      }
    }
  }

  // N6: pointed loops are starched open loops: every spring between two nodes of one loop (its feet
  // included) takes its rest length from the loop's flat layout and is two-sided; course bends along
  // the loop get course stiffness
  const loopOwner = new Map<number, number>();
  if (pointedLoops.length) {
    pointedLoops.forEach((pl, li) => { for (const v of pl.pos.keys()) loopOwner.set(v, li); });
    for (let idx = 0; idx < gi.length; idx++) {
      const a = gi[idx], b = gj[idx];
      const la = loopOwner.get(a), lb = loopOwner.get(b);
      if (la === undefined || la !== lb) continue;
      const pa = pointedLoops[la].pos.get(a)!, pb = pointedLoops[la].pos.get(b)!;
      gL[idx] = hyp(pa[0] - pb[0], pa[1] - pb[1]);
      if (gt[idx] === BEND_COURSE) {
        const lo = Math.min(a, b);
        gk[idx] = kc * Math.min(sCourse[lo], sCourse[lo + 1], sCourse[lo + 2]);
      }
    }
  }

  // N20: a fan's tops lie on the outer arc of its sector; a fan that would open past a half circle
  // packs its stitches onto the arc it has (Cb + π·h): course springs and bends along the fan
  // (consecutive stitches of one fan) take that arc's spacing and chords
  if (fanArc.size) {
    const fanOf = new Int32Array(n).fill(-1);
    for (const key of fanTop.keys()) {
      const [i, k] = key.split(',').map(Number);
      fanOf[i] = fanOf[i] === -1 ? k : -2;
    }
    for (let idx = 0; idx < gi.length; idx++) {
      const t = gt[idx];
      if (t !== COURSE && t !== BEND_COURSE) continue;
      const lo = Math.min(gi[idx], gj[idx]), hi = Math.max(gi[idx], gj[idx]);
      if (hi >= n) continue;
      const k = fanOf[lo];
      if (k < 0) continue;
      let same = true;
      for (let v = lo + 1; v <= hi; v++) if (fanOf[v] !== k) same = false;
      if (!same) continue;
      const [Ct, Cb] = fanArc.get(k)!;
      const hh = h[lo];
      const alpha = alphaOf(k, Ct, Cb, hh);
      if (!(alpha > 0)) continue;
      const rt = Cb / alpha + hh;
      const f = Math.min(1, (rt * alpha) / Ct);
      let arc = 0;
      for (let v = lo; v < hi; v++) arc += Lc(v, v + 1) * f;
      gL[idx] = t === COURSE ? arc : 2 * rt * dsin(Math.min(arc / (2 * rt), Math.PI / 2));
    }
  }

  // N23: a tile's turning chain is a post: course bends along it get course stiffness (as N5's stem)
  if (c2c) {
    for (let idx = 0; idx < gi.length; idx++) {
      if (gt[idx] !== BEND_COURSE) continue;
      const lo = Math.min(gi[idx], gj[idx]);
      if (lo + 2 < n && tileCol[lo] >= 0 && tileCol[lo + 1] === tileCol[lo] && tileCol[lo + 2] === tileCol[lo]) gk[idx] = kc * Math.min(sCourse[lo], sCourse[lo + 1], sCourse[lo + 2]);
    }
  }
  // N28 (round 9): a loop filled along its chain (`15 sc in next ch-15 sp`: at least FAN_ON_LOOP
  // stitches, no more than the loop's chains, so no fan opens, N18) is wider in stitches than in
  // chains when its stitches are wider than a chain: they are pushed together on it, as the flatness
  // rule reads such a round ("its stitches pushed together on the chain"), not standing at full width
  // in a strip the chain cannot hold — which would wave in the plane. Course springs and bends between
  // consecutive stitches of the loop take the room along the chain (packing room / Ct, below).
  if (!v1) {
    const fillOf = new Int32Array(n).fill(-1), fillF = new Map<number, number>();
    // the perimeter of each loop round at rest: its stitches and its loops' chains
    const perim = new Map<number, number>();
    const perimOf = (r: number) => {
      if (!perim.has(r)) {
        let C = 0;
        for (let i = 0; i < n; i++) if (g.nodes[i].round === r && counting[i]) C += w[i];
        for (const s2 of g.spaces) if (s2.kind === 'chsp' && s2.round === r) for (const c of s2.chains) C += w[c];
        perim.set(r, C);
      }
      return perim.get(r)!;
    };
    g.spaces.forEach((sp, k) => {
      if (sp.kind !== 'chsp' || !sp.chains.length || g.rounds[sp.round]?.kind === 'row') return;
      const M = workedInto[k];
      if (M.length < FAN_ON_LOOP || M.length > sp.chains.length || M.some((i) => fillOf[i] !== -1 || standing.has(i))) return;
      // (a round the outline lays out — a polygon side, a border — keeps its layout's lengths, N8–N10)
      if (outline?.roundKind[g.nodes[M[0]].round]) return;
      // The stitches' feet lie on the chain; their tops stand a stitch height out from the loop, on a
      // circle that much wider (the loop round's perimeter C at rest, radius C / 2π): the course along
      // the tops has room Cb·(1 + 2π·h / C), taller stitches more. Only a fill wider than that packs.
      let Ct = 0, Cb = 0, hm = 0;
      for (const i of M) { Ct += wEff[i]; hm += h[i] / M.length; }
      for (const c of sp.chains) Cb += w[c];
      const C = perimOf(sp.round);
      const room = Cb * (1 + (C > 0 ? (2 * Math.PI * hm) / C : 0));
      if (!(Ct > room)) return;
      for (const i of M) fillOf[i] = k;
      fillF.set(k, room / Ct);
    });
    if (fillF.size) for (let idx = 0; idx < gi.length; idx++) {
      const t = gt[idx];
      if (t !== COURSE && t !== BEND_COURSE) continue;
      const lo = Math.min(gi[idx], gj[idx]), hi = Math.max(gi[idx], gj[idx]);
      if (hi >= n || fillOf[lo] < 0) continue;
      let same = true;
      for (let v = lo + 1; v <= hi; v++) if (fillOf[v] !== fillOf[lo]) same = false;
      if (same) gL[idx] *= fillF.get(fillOf[lo])!;
    }
  }
  // N22 (b): a stitch worked alone into a packed fan stitch (its one leg, the only stitch worked
  // there) packs with it, as spec/flatness.md R3 lets a round worked one into each stitch of a packed
  // round pack: course springs and bends between such stitches take the packing of their anchors
  {
    const perPlace = new Map<number, number>();
    for (let i = 0; i < n; i++) if (counting[i]) for (const p of anchors[i]) perPlace.set(p, (perPlace.get(p) ?? 0) + 1);
    const pk = new Float64Array(n).fill(1);
    for (let i = 0; i < n; i++) {
      if (!counting[i] || anchors[i].length !== 1) continue;
      const p = anchors[i][0];
      if (p < n && packF[p] < 1 && perPlace.get(p) === 1) pk[i] = packF[p];
    }
    for (let idx = 0; idx < gi.length; idx++) {
      const t = gt[idx];
      if (t !== COURSE && t !== BEND_COURSE) continue;
      const lo = Math.min(gi[idx], gj[idx]), hi = Math.max(gi[idx], gj[idx]);
      if (hi >= n || pk[lo] === 1 || pk[hi] === 1) continue;
      let all = true;
      for (let v = lo + 1; v < hi; v++) if (pk[v] === 1) all = false;
      if (all) gL[idx] *= Math.max(pk[lo], pk[hi]);
    }
  }
  // N26: a round that starts at the tip of an arm the round before ended away from (`sc in next
  // picot` after a join at the arm's base) has an unwritten travel: the yarn goes up the arm (slip
  // stitches, or cut and rejoined). The course springs across that step are slack, as long as the
  // step plus the arm's stem — not a short course pulling the base onto the tip.
  const travel = new Map<number, number>();
  // the nodes of each mid ring of a round (its chains, cover and stem) and its stem's length
  const ringOfMid = new Map<number, number>(), ringStem = new Map<number, number>();
  {
    const stalks = midRingStalks(g);
    for (const [sid, cov] of midRingCovers(g)) {
      const sp = g.spaces[sid];
      if (g.rounds[sp.round]?.kind !== 'round') continue;
      for (const v of [...sp.chains, ...cov]) ringOfMid.set(v, sid);
      let L = 0;
      for (let v = sp.chains[0] - 1; stalks.has(v); v--) { ringOfMid.set(v, sid); L += w[v]; }
      ringStem.set(sid, L);
    }
  }
  for (let i = 1; i < n; i++) {
    if (g.nodes[i].round === g.nodes[i - 1].round || !counting[i] || !anchors[i].length) continue;
    const a = anchors[i][0];
    const sp = spines.find((S) => onArm(S, a));
    if (!sp || onArm(sp, i - 1)) continue;
    let stem = 0;
    for (const v of sp.stem) stem += w[v];
    travel.set(i, stem);
  }
  // … and likewise a round that starts on a ring made mid-round in the round before (E4c: `ch 1, sc
  // in 2nd picot of next ring`): up its stem, from the step into the round's first node
  g.rounds.forEach((R, k) => {
    if (k === 0 || !(R.first > 0) || R.kind !== 'round') return;
    let i = R.first;
    while (i <= R.last && !counting[i]) i++;
    if (i > R.last || !anchors[i].length) return;
    const rg = ringOfMid.get(anchors[i][0]);
    if (rg === undefined || ringOfMid.get(R.first - 1) === rg || travel.has(R.first)) return;
    travel.set(R.first, ringStem.get(rg) ?? 0);
  });
  const travelOf = (lo: number, hi: number) => { for (let t = lo + 1; t <= hi; t++) if (travel.has(t)) return t; return -1; };
  if (travel.size) for (let idx = 0; idx < gi.length; idx++) {
    if (gt[idx] !== COURSE && gt[idx] !== BEND_COURSE) continue;
    const t = travelOf(Math.min(gi[idx], gj[idx]), Math.max(gi[idx], gj[idx]));
    if (t >= 0) gL[idx] += travel.get(t)!;
  }
  // N27: a row worked without turning after another row (notation.md 3.14, "do not turn": fastened off
  // and begun again at the start of the row below) — the step from the row below's end to its start
  // is not a stretch of yarn the fabric holds taut: tension-only
  const rejoin = new Set<number>();
  if (!g.pieces?.length) g.rounds.forEach((R, k) => { if (k > 0 && R.first > 0 && R.kind === 'row' && !R.turned && g.rounds[k - 1].kind === 'row') rejoin.add(R.first); });
  const rejoinIn = (lo: number, hi: number) => { for (let t = lo + 1; t <= hi; t++) if (rejoin.has(t)) return true; return false; };
  // (2026-12-09) … and as long as the row below: the new row starts at that row's other end, and the
  // cut yarn holds nothing between them (a short tension-only step pulled the ends of the rows
  // together: Beeton's clover border crumpled)
  const rejoinLen = new Map<number, number>();
  if (!v1) for (const t of rejoin) {
    const R = g.rounds[g.nodes[t].round - 1];
    let len = 0;
    for (let i = R.first + 1; i <= R.last && i < n; i++) len += Lc(i - 1, i);
    rejoinLen.set(t, len);
  }
  // N16 (2026-12-09): a back tier — consecutive stitches of a round worked into two chain spaces of
  // the round below with a whole petal between them (three or more of its stitches, none worked into
  // by this round: `(sc, 7 dc, sc) in next ch-1 sp` between ogee petals) — carries its yarn behind
  // that petal, not across its face: the step is tension-only and as long as the petal's top
  // (only in a layered piece: the round after it, or it, is worked behind — a rose's tiers; a granny
  // square's clusters side by side in its spaces are not petals in front)
  const behind = v1 ? [] : roundLayers(g).behind;
  if (!g.pieces?.length && behind.some((b) => b)) {
    const spaceOf = (i: number): number | undefined => {
      const a = g.nodes[i].into[0];
      if (!a) return undefined;
      if ('space' in a) return g.spaces[a.space]?.kind === 'chsp' ? a.space : undefined;
      const sp = g.spaces.find((x) => x.kind === 'chsp' && x.chains.includes(a.node));
      return sp?.id;
    };
    g.rounds.forEach((R, r) => {
      if (r < 1 || R.kind !== 'round' || R.first < 0 || !(behind[r] || behind[r + 1])) return;
      const below = g.rounds[r - 1];
      const used = new Set<number>();
      for (let i = R.first; i <= R.last && i < n; i++) for (const a of g.nodes[i].into) if ('node' in a) used.add(a.node);
      let prev = -1;
      for (let i = R.first; i <= R.last && i < n; i++) {
        if (!counting[i]) continue;
        if (prev >= 0 && i === prev + 1) {
          const sa = spaceOf(prev), sb = spaceOf(i);
          if (sa !== undefined && sb !== undefined && sa !== sb && g.spaces[sa].round === r - 1 && g.spaces[sb].round === r - 1) {
            const lo = g.spaces[sa].chains[g.spaces[sa].chains.length - 1], hi = g.spaces[sb].chains[0];
            if (lo < hi && lo >= below.first && hi <= below.last) {
              let st = 0, free = true, len = 0;
              for (let k = lo + 1; k < hi; k++) if (counting[k]) { st++; if (used.has(k)) free = false; }
              for (let k = lo + 1; k <= hi; k++) len += Lc(k - 1, k);
              if (st >= FAN_ON_LOOP && free) { rejoin.add(i); rejoinLen.set(i, len); }
            }
          }
        }
        prev = i;
      }
    });
  }
  const rejoinExtra = (lo: number, hi: number) => { let x = 0; for (let t = lo + 1; t <= hi; t++) x += rejoinLen.get(t) ?? 0; return x; };
  // C4: duplicates keep the largest k; on a tie the first generated
  const best = new Map<number, number>();
  for (let idx = 0; idx < gi.length; idx++) {
    const a = gi[idx], b = gj[idx];
    if (a === b) continue;
    const key = Math.min(a, b) * nParticles + Math.max(a, b);
    const cur = best.get(key);
    if (cur === undefined || gk[idx] > gk[cur]) best.set(key, idx);
  }
  // a mid ring's stem and the chains back from it (E4c) bend stiffly enough to stand straight: their
  // bend springs push as well as pull (their course springs stay tension-only), so a ring is held out
  // on both, not left to swing on whichever goes slack
  const stemOf = new Set<number>();
  for (const v of midRingStalks(g)) if (g.rounds[g.nodes[v].round]?.kind === 'round') stemOf.add(v);
  const keep = [...best.values()].sort((x, y) => x - y);
  const m = keep.length;
  const I = new Int32Array(m), J = new Int32Array(m), L = new Float64Array(m), K = new Float64Array(m);
  const kind = new Uint8Array(m), slack = new Uint8Array(m);
  keep.forEach((idx, s) => {
    const a = Math.min(gi[idx], gj[idx]), b = Math.max(gi[idx], gj[idx]);
    I[s] = a; J[s] = b; L[s] = gL[idx]; K[s] = gk[idx]; kind[s] = gt[idx];
    const lo = loopOwner.get(a);
    let col = c2c !== null && tileCol[a] >= 0;
    for (let q = a + 1; col && q <= b; q++) if (q >= n || tileCol[q] !== tileCol[a]) col = false;
    if (gt[idx] === BEND_COURSE && b - a === 2 && stemOf.has(a + 1)) slack[s] = 0;
    else if ((gt[idx] === COURSE || gt[idx] === BEND_COURSE) && rejoin.size && rejoinIn(a, b)) { slack[s] = 1; L[s] += rejoinExtra(a, b); }
    else if ((gt[idx] === COURSE || gt[idx] === BEND_COURSE) && travel.size && travelOf(a, b) >= 0) slack[s] = 1;
    else if ((gt[idx] === COURSE || gt[idx] === BEND_COURSE) && loose.has(a * n + b)) slack[s] = 1;   // N34
    else if ((gt[idx] === COURSE || gt[idx] === BEND_COURSE) && !(lo !== undefined && lo === loopOwner.get(b)) && !col) {
      for (let q = a; q <= b && q < n; q++) if (chspChain[q] || (!v1 && g.nodes[q].tag === 'knot')) { slack[s] = 1; break; }
    }
  });
  // audit 2026-12-08: no spring of zero rest length. A drop-loop join (notation 3.15) has no height
  // or width, so its wale springs came out at L = 0, and the solvers' stiffness k/L at Infinity (NaN
  // energy). Such a spring ties two points that lie on each other: it keeps MIN_REST of a chain's
  // width (about the yarn's thickness) so that k/L stays finite. Rest lengths above 0 are unchanged
  const Lmin = MIN_REST * param(params, 'ch', 'width');
  for (let q = 0; q < m; q++) if (!(L[q] > 0)) L[q] = Lmin;
  const springs: Spring[] = [];
  for (let q = 0; q < m; q++) springs.push({ i: I[q], j: J[q], L: L[q], k: K[q], kind: kind[q] as SpringKind, slack: slack[q] === 1 });
  return {
    nNodes: n, nParticles, m, I, J, L, k: K, kind, slack, springs,
    particleRound: Int32Array.from(prounds), virtualSpace, spaceParticle, anchors,
    width: w, height: h, graph: g, params, spines, pointedLoops, outline, course: cg, c2c, borne,
    ...(shawl ? { shawl } : {}),
    ...(stadium ? { stadium } : {}),
  };
}

/** SPEC_NOTES N8–N10: rest lengths from the outline layout (crolab.network._apply_outline). */
function applyOutline(o: Outline, round: number[], counting: boolean[], chsp: Uint8Array, Lc: (a: number, b: number) => number,
  gi: number[], gj: number[], gL: number[], gt: number[]) {
  const n = round.length;
  const has = (p: number) => p < n && o.has[p] === 1;
  const dist = (a: number, b: number) => hyp(o.qx[a] - o.qx[b], o.qy[a] - o.qy[b]);
  const span = new Set(o.span);
  const ocourse = (i: number) => o.roundKind[round[i]] === 'border' || o.roundKind[round[i]] === 'polygon' || o.roundKind[round[i]] === 'polybase';
  for (let idx = 0; idx < gi.length; idx++) {
    const a = gi[idx], b = gj[idx], t = gt[idx];
    if (t === WALE || t === SHEAR || t === BEND_WALE) {
      // a border stitch worked into a corner-to-corner tile: into the tile's free edge, which is up to a
      // cell away from the node that stands for its row end, so its springs take the layout's distance
      const q = has(a) ? o.tiles?.get(b) : undefined;
      if (q && counting[a]) { gL[idx] = hyp(o.qx[a] - q[0], o.qy[a] - q[1]); continue; }
      if (counting[a] && has(a) && has(b) && !(o.colScale[b] > 0)) gL[idx] = dist(a, b);
      // the base round of a polygon worked into a magic ring: spokes to the n-gon's centre
      else if (t === WALE && b >= n && counting[a] && has(a) && (o.roundKind[round[a]] === 'polybase' || o.roundKind[round[a]] === 'halfbase')) gL[idx] = hyp(o.qx[a], o.qy[a]);
      continue;
    }
    // course and course bend: a < b, b − a ∈ {1, 2}
    const lo = Math.min(a, b), hi = Math.max(a, b);
    if (t === COURSE && (o.colScale[lo] > 0 || o.colScale[hi] > 0)) {
      gL[idx] = Lc(lo, hi) * (o.colScale[lo] > 0 ? o.colScale[lo] : o.colScale[hi]);
      continue;
    }
    if (!has(lo) || !has(hi)) continue;
    if (span.has(lo) && span.has(hi) && (hi - lo === 1 || span.has(lo + 1))) {
      let L = 0.5 * (o.c[lo] + o.c[hi]);
      if (hi - lo === 2) L += o.c[lo + 1];
      gL[idx] = L;
    } else if (round[lo] === round[hi] && o.roundKind[round[lo]] === 'row') {
      // a chain space in a row spans the stitches it skips (its chains' c is the row's stitch width):
      // its (slack) springs take the layout distance; the rest of a row is straight (unchanged)
      let slackish = false;
      for (let q = lo; q <= hi; q++) if (chsp[q]) slackish = true;
      if (slackish) gL[idx] = dist(lo, hi);
    } else if (round[lo] !== round[hi]) {
      if (counting[lo] && counting[hi]) gL[idx] = dist(lo, hi);
    } else if (ocourse(lo)) {
      let slackish = false;
      for (let q = lo; q <= hi; q++) if (chsp[q]) slackish = true;
      const poly = o.courses.get(round[lo])?.poly ?? (o.roundKind[round[lo]] === 'polybase' ? o.base : undefined);
      if (slackish || !poly) continue;
      const Sa = o.S[lo], Sb = o.S[hi];
      if (!Number.isFinite(Sa) || !Number.isFinite(Sb)) continue;
      let path = Sb - Sa;
      path -= poly.P * Math.floor(path / poly.P + 0.5);
      path = Math.abs(path);
      if (path < 1e-9) continue;
      let arc = 0;
      for (let q = lo; q < hi; q++) arc += 0.5 * (Lc(q, q) * o.lam[q] + Lc(q + 1, q + 1) * o.lam[q + 1]);
      // the reference chord (corner bend and height steps included), scaled from the reference
      // path to the stitches' own (compliant) length
      gL[idx] = (dist(lo, hi) * arc) / path;
    }
  }
  // N30: the cover of a row's mid ring goes round the ring: its bends are chords of the circle its tops
  // are on, its course springs the widths they have there (the straight row's 2·w coiled it up)
  if (o.rings) {
    const at = new Map<number, number>();
    o.rings.forEach((rg, k) => { for (const v of rg.cover) at.set(v, k); });
    for (let idx = 0; idx < gi.length; idx++) {
      if (gt[idx] !== COURSE && gt[idx] !== BEND_COURSE) continue;
      const lo = Math.min(gi[idx], gj[idx]), hi = Math.max(gi[idx], gj[idx]);
      const k = at.get(lo);
      if (k !== undefined && at.get(hi) === k) {
        const { R, f } = o.rings[k];
        let arc = 0;
        for (let v = lo; v < hi; v++) arc += Lc(v, v + 1) * f;
        gL[idx] = gt[idx] === COURSE ? arc : 2 * R * dsin(Math.min(arc / (2 * R), Math.PI / 2));
      } else if (gt[idx] === BEND_COURSE && has(lo) && has(hi) && (k !== undefined || at.has(hi) || at.has(lo + 1))) gL[idx] = dist(lo, hi);
    }
  }
}

/**
 * N24: wale heights — a spike stitch (a single leg on a stitch two or more rounds down, reached
 * through a stitch of each round between: notation.md 3.13 "N rnds below") is drawn up to the
 * working height, its height plus those of the stitches on that path; every other node its own.
 */
export function spikeHeights(g: Graph, anchors: number[][], h: ArrayLike<number>, n: number): Float64Array {
  const hw = Float64Array.from(h as ArrayLike<number>);
  const up = new Map<number, number[]>();
  for (let j = 0; j < n; j++) {
    const a = g.nodes[j].into;
    if (a.length !== 1 || !('node' in a[0]) || a[0].part || a[0].between !== undefined) continue;
    const p = a[0].node;
    if (g.nodes[p].round !== g.nodes[j].round - 1) continue;
    if (!up.has(p)) up.set(p, []);
    up.get(p)!.push(j);
  }
  for (let i = 0; i < n; i++) {
    const nd = g.nodes[i];
    if (!countsAsStitch(nd) || nd.into.length !== 1 || anchors[i].length !== 1) continue;
    const a = nd.into[0];
    if (!('node' in a) || a.part || a.between !== undefined) continue;
    const p = a.node, d = nd.round - g.nodes[p].round;
    if (d < 2 || g.rounds[nd.round].kind !== g.rounds[g.nodes[p].round].kind) continue;
    // the path up from p, one stitch per round, to a stitch of the round just finished
    let level = [p];
    const par = new Map<number, number>();
    for (let k = 1; k < d && level.length; k++) {
      const next: number[] = [];
      for (const q of level) for (const j of up.get(q) ?? []) if (countsAsStitch(g.nodes[j]) && !par.has(j)) { par.set(j, q); next.push(j); }
      level = next;
    }
    if (!level.length) continue;
    // the stitch nearest before i in working order (the one "next st" counted from)
    let top = level[0];
    for (const j of level) if (j < i && (top > i || j > top)) top = j;
    let add = 0;
    for (let j = top; j !== p; j = par.get(j)!) add += h[j];
    hw[i] = h[i] + add;
  }
  return hw;
}
