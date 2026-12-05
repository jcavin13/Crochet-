/**
 * Growth of a project (lab/SPEC_NOTES.md P10–P11; `crolab.project.simulate_project`): pieces in
 * working order. A piece (role `piece`) is grown alone, in its own frame, exactly as the same piece
 * would be on its own (its standalone network, P0–P9, the perturbation P6 with its local ids — so
 * every copy of a motif grows identically; identical copies are grown once), then placed rigidly
 * (`placePiece`: at `place`, else by fitting its joins to the pieces already placed) and everything
 * placed is relaxed. Seam and border rounds are placed round by round on the project network (P10
 * for seam stitches, P9 round the assembly for the border) and relaxed. A final relaxation follows.
 *
 * Same public surface as `Grower` (snapshots per global round, phases, `advance(deadline)`), so
 * createSim / simulate drive either.
 */
import { simConfig as defaultConfig, type SimConfig } from '../params';
import type { Graph } from '../graph';
import { Lbfgs, springEnergy, now } from './lbfgs';
import type { Network } from './network';
import { applyRigid, cornerPoint, fitRigid, placeRigid, IDENTITY, type PieceNet, type Rigid } from './project';
import { Grower, Placer, gather, scatter, subProblem, GOLDEN, type GrowPhase, type SubProblem } from './solve';
import { addTableEnergy, type TableOptions } from './table';
import { dsin, npMean } from './detmath';
import { eigSym3 } from './metrics';
import { yarnNext, yarnPrev } from '../project/pieces';

type Step = { k: 'piece'; piece: number } | { k: 'round'; r: number };

export interface GrowerLike {
  readonly snapshots: Float64Array[];
  readonly roundEnergies: number[];
  readonly roundConverged: boolean[];
  readonly lastRound: number;
  phase: GrowPhase;
  energy: number;
  iterations: number;
  converged: boolean;
  planar: Float64Array | null;
  planarOnly: boolean;
  readonly X: Float64Array;
  advance(deadline?: number): boolean;
}

/** Structural key of a piece's standalone graph (identical copies of a motif grow identically). */
function structureKey(g: Graph): string {
  return JSON.stringify([
    g.nodes.map((n) => [n.type, n.round, n.role ?? '', n.countsAs ?? '', n.into]),
    g.spaces.map((s) => [s.kind, s.round, s.chains]),
    g.rounds.map((r) => [r.kind, r.first, r.last, !!r.turned, !!r.reversed]),
    g.shape ?? null,
  ]);
}

interface Grown { Y: Float64Array; snaps: Float64Array[]; conv: boolean[]; energies: number[]; iters: number }

/**
 * P11: the rigid motion of a piece grown alone (local positions Y, [3·nLocal]) into the project
 * (current positions X): at its `place` when it has one (its corners → side directions), else by
 * the least-squares fit of its join points onto their partners already placed (join slip stitch →
 * its anchor; seam stitch: its anchor in this piece → its anchor in the other; turning the piece
 * over when that fits better by a factor 2), else as grown (nothing placed yet) or to the right of
 * what is placed. z: the piece's mean height 0 (place) or the partners' mean height (joins).
 */
/**
 * Levelling of a piece grown alone (P11): the rotation taking the least-variance direction of its
 * node particles (oriented with n_z ≥ 0) to +z, about their centroid (Rodrigues; identity when it
 * is already level).
 */
export function levelOf(Y: Float64Array, nNodes: number): { R: number[]; o: [number, number, number] } {
  const ids: number[] = [];
  for (let i = 0; i < nNodes; i++) if (!Number.isNaN(Y[3 * i])) ids.push(i);
  const o: [number, number, number] = [npMean(ids.map((i) => Y[3 * i])), npMean(ids.map((i) => Y[3 * i + 1])), npMean(ids.map((i) => Y[3 * i + 2]))];
  const C = [[0, 0, 0], [0, 0, 0], [0, 0, 0]];
  for (const i of ids) {
    const d = [Y[3 * i] - o[0], Y[3 * i + 1] - o[1], Y[3 * i + 2] - o[2]];
    for (let a = 0; a < 3; a++) for (let b = 0; b < 3; b++) C[a][b] += d[a] * d[b];
  }
  let nv = eigSym3(C).vectors[0];
  if (nv[2] < 0) nv = nv.map((x) => -x);
  const v = [nv[1], -nv[0], 0];          // n × z
  const s2 = v[0] * v[0] + v[1] * v[1];
  const c = nv[2];
  if (!(s2 > 1e-24)) return { R: [1, 0, 0, 0, 1, 0, 0, 0, 1], o };
  const f = (1 - c) / s2;
  // R = I + [v]x + f [v]x^2, [v]x = [[0, -v2, v1], [v2, 0, -v0], [-v1, v0, 0]] with v2 = 0
  const R = [
    1 - f * v[1] * v[1], f * v[0] * v[1], v[1],
    f * v[0] * v[1], 1 - f * v[0] * v[0], -v[0],
    -v[1], v[0], 1 - f * s2,
  ];
  return { R, o };
}

/** Y levelled by `pre` (a copy). */
export function levelled(Y: Float64Array, pre: { R: number[]; o: [number, number, number] }): Float64Array {
  const out = new Float64Array(Y.length);
  const { R, o } = pre;
  for (let p = 0; p < Y.length / 3; p++) {
    if (Number.isNaN(Y[3 * p])) { out[3 * p] = NaN; out[3 * p + 1] = NaN; out[3 * p + 2] = NaN; continue; }
    const d0 = Y[3 * p] - o[0], d1 = Y[3 * p + 1] - o[1], d2 = Y[3 * p + 2] - o[2];
    out[3 * p] = o[0] + R[0] * d0 + R[1] * d1 + R[2] * d2;
    out[3 * p + 1] = o[1] + R[3] * d0 + R[4] * d1 + R[5] * d2;
    out[3 * p + 2] = o[2] + R[6] * d0 + R[7] * d1 + R[8] * d2;
  }
  return out;
}

export function pieceTransform(net: Network, pn: PieceNet, Y0: Float64Array, X: Float64Array): Rigid {
  const pre = levelOf(Y0, pn.net.nNodes);
  const Y = levelled(Y0, pre);
  return { ...planeTransform(net, pn, Y, X), pre };
}

function planeTransform(net: Network, pn: PieceNet, Y: Float64Array, X: Float64Array): Rigid {
  const pr = net.project!;
  const P = pr.pieces[pn.piece];
  const nl = pn.net.nNodes;
  const placed = (A: Float64Array, i: number) => !Number.isNaN(A[3 * i]);
  const ids: number[] = [];
  for (let l = 0; l < nl; l++) if (placed(Y, l)) ids.push(l);
  const zOf = (flip: boolean) => npMean(ids.map((l) => (flip ? -Y[3 * l + 2] : Y[3 * l + 2])));
  const A: [number, number][] = [], B: [number, number][] = [];
  const za: number[] = [], zb: number[] = [];
  const g = net.graph;
  const pair = (mineGlobal: number, theirs: number) => {
    const l = pn.view.local.get(mineGlobal);
    if (l === undefined || !placed(Y, l) || !placed(X, theirs)) return;
    A.push([Y[3 * l], Y[3 * l + 1]]); B.push([X[3 * theirs], X[3 * theirs + 1]]);
    za.push(Y[3 * l + 2]); zb.push(X[3 * theirs + 2]);
  };
  for (const i of pr.joinNodes) {
    if (pr.pieceOf[i] !== P.id) continue;
    const own = pn.view.local.has(i) ? i : yarnPrev(g, i) ?? yarnNext(g, i) ?? i;
    for (const p of net.anchors[i]) if (p < net.nNodes && pr.pieceOf[p] !== P.id) pair(own, p);
  }
  for (let i = 0; i < net.nNodes; i++) {
    if (!pr.seam[i] || net.anchors[i].length < 2) continue;
    const [a, b] = net.anchors[i];
    if (pr.pieceOf[a] === P.id && pr.pieceOf[b] !== P.id) pair(a, b);
    else if (pr.pieceOf[b] === P.id && pr.pieceOf[a] !== P.id) pair(b, a);
  }
  if (P.place) {
    // `place` gives the orientation (which side faces where) and the position; when the piece has
    // join points into pieces already placed, the position is corrected by them (the layout's
    // spacing is an estimate from stitch widths: for granny hexagons 30 % off the sim's size)
    const C = (pn.orient ?? pn.corners)?.map((c) => cornerPoint(xs(Y), ys(Y), c.local)) ?? null;
    const T = placeRigid(C, [npMean(ids.map((l) => Y[3 * l])), npMean(ids.map((l) => Y[3 * l + 1]))], P.place);
    if (!A.length) return { ...T, tz: -zOf(T.flip) };
    const M = A.map((a) => applyRigid(T, a[0], a[1]));
    const dx = npMean(B.map((b, k) => b[0] - M[k][0])), dy = npMean(B.map((b, k) => b[1] - M[k][1]));
    return { ...T, tx: T.tx + dx, ty: T.ty + dy, tz: npMean(zb) - npMean(za.map((z) => (T.flip ? -z : z))), corr: Math.sqrt(dx * dx + dy * dy) };
  }
  if (A.length >= 2) {
    const T = fitRigid(A, B, true);
    return { ...T, tz: npMean(zb) - npMean(za.map((z) => (T.flip ? -z : z))) };
  }
  if (A.length === 1) return { c: 1, s: 0, tx: B[0][0] - A[0][0], ty: B[0][1] - A[0][1], flip: false, tz: zb[0] - za[0] };
  let any = false, xmax = -Infinity, ysum = 0, k = 0;
  for (let p = 0; p < net.nNodes; p++) if (placed(X, p)) { any = true; xmax = Math.max(xmax, X[3 * p]); ysum += X[3 * p + 1]; k++; }
  if (!any) return IDENTITY;
  const xmin = Math.min(...ids.map((l) => Y[3 * l]));
  const wbar = npMean(Array.from(net.width));
  return { c: 1, s: 0, tx: xmax - xmin + 2 * wbar, ty: ysum / k - npMean(ids.map((l) => Y[3 * l + 1])), flip: false, tz: -zOf(false) };
}

function xs(Y: Float64Array): Float64Array { const o = new Float64Array(Y.length / 3); for (let i = 0; i < o.length; i++) o[i] = Y[3 * i]; return o; }
function ys(Y: Float64Array): Float64Array { const o = new Float64Array(Y.length / 3); for (let i = 0; i < o.length; i++) o[i] = Y[3 * i + 1]; return o; }

/** Write a piece grown alone into X by the rigid motion T (its dropped join nodes on the stitch before them). */
export function placePiece(net: Network, pn: PieceNet, Y0: Float64Array, X: Float64Array, T: Rigid): number[] {
  const out: number[] = [];
  const Y = T.pre ? levelled(Y0, T.pre) : Y0;
  for (let p = 0; p < pn.net.nParticles; p++) {
    if (Number.isNaN(Y[3 * p])) continue;
    const q = pn.toGlobal[p];
    const [x, y] = applyRigid(T, Y[3 * p], Y[3 * p + 1]);
    X[3 * q] = x; X[3 * q + 1] = y; X[3 * q + 2] = (T.flip ? -Y[3 * p + 2] : Y[3 * p + 2]) + T.tz;
    out.push(q);
  }
  const pr = net.project!;
  for (const i of pr.dropped) {
    if (pr.pieceOf[i] !== pn.piece) continue;
    const b = yarnPrev(net.graph, i) ?? yarnNext(net.graph, i);
    if (b === undefined || Number.isNaN(X[3 * b])) continue;
    X[3 * i] = X[3 * b]; X[3 * i + 1] = X[3 * b + 1]; X[3 * i + 2] = X[3 * b + 2] + net.height[i];
    out.push(i);
  }
  return out.sort((a, b) => a - b);
}

export class ProjectGrower implements GrowerLike {
  readonly placer: Placer;
  readonly snapshots: Float64Array[] = [];
  readonly roundEnergies: number[] = [];
  readonly roundConverged: boolean[] = [];
  readonly lastRound: number;
  phase: GrowPhase = 'round';
  energy = 0;
  iterations = 0;
  converged = true;
  planar: Float64Array | null = null;
  planarOnly = false;
  /** ms spent growing each piece (sub-growth + placement + relaxation), by piece index */
  readonly pieceMs: number[] = [];
  /** P11: per piece placed at its `place` next to pieces already placed, the correction its join points made (mm) */
  readonly placeCorrection: number[] = [];
  private readonly steps: Step[] = [];
  private si = 0;
  private opt: Lbfgs | null = null;
  private sub: SubProblem | null = null;
  private subGrower: Grower | null = null;
  private pending: { piece: number; before: Float64Array; T: Rigid; grown: Grown } | null = null;
  private readonly cache = new Map<string, Grown>();
  private readonly gtolRound: number;
  private readonly gtolFinal: number;
  private readonly maxIter: number;
  private readonly maxIterFinal: number;
  private readonly table: TableOptions | null;
  private readonly cfg: SimConfig;
  private t0 = 0;

  constructor(readonly net: Network, cfg: SimConfig = defaultConfig, opts: { uptoRound?: number; gtolRound?: number; gtolFinal?: number; maxIter?: number; maxIterFinal?: number; table?: boolean | TableOptions } = {}) {
    this.cfg = cfg;
    this.placer = new Placer(net, cfg);
    const R = net.graph.rounds.length;
    this.lastRound = opts.uptoRound === undefined ? R - 1 : Math.min(opts.uptoRound, R - 1);
    this.gtolRound = opts.gtolRound ?? 1e-6;
    this.gtolFinal = opts.gtolFinal ?? 1e-8;
    this.maxIter = opts.maxIter ?? 20000;
    this.maxIterFinal = opts.maxIterFinal ?? 50000;
    this.table = opts.table ? (opts.table === true ? {} : opts.table) : null;
    const pr = net.project!;
    for (const P of pr.pieces) {
      if (pr.nets[P.id]) this.steps.push({ k: 'piece', piece: P.id });
      else for (let r = P.firstRound; r <= P.lastRound; r++) this.steps.push({ k: 'round', r });
    }
    if (this.lastRound < 0) this.phase = 'done';
  }

  get X(): Float64Array { return this.placer.X; }

  private relax(gtol: number, maxIter: number) {
    const mask = this.placer.placedMask();
    this.sub = subProblem(this.net, mask);
    const sp = this.sub.springs;
    let fg = (x: Float64Array, g: Float64Array) => springEnergy(sp, x, g);
    const table = this.table;
    const X = this.placer.X;
    if (table && this.phase !== 'release') {
      for (let p = 0; p < this.net.nParticles; p++) if (mask[p]) X[3 * p + 2] = 0;
      fg = (x, g) => { const E = springEnergy(sp, x, g); for (let q = 2; q < g.length; q += 3) g[q] = 0; return E; };
    } else if (table) {
      const wbar = npMean(Array.from(this.net.width));
      for (let p = 0; p < this.net.nParticles; p++) if (mask[p]) X[3 * p + 2] = 0.5 * this.cfg.perturb_eps * wbar * (1 + dsin(GOLDEN * (p + 1)));
      const opts = { ...table, z0: table.z0 ?? -1e-3 };
      fg = (x, g) => addTableEnergy(x, g, springEnergy(sp, x, g), opts);
    }
    this.opt = new Lbfgs(fg, gather(X, this.sub.idx), { gtol, maxIter });
  }

  sync() { if (this.opt && this.sub) scatter(this.placer.X, this.sub.idx, this.opt.x); }

  /** Grow piece `piece` alone (cached per structure); returns null while it is still growing. */
  private growPiece(piece: number, deadline: number): Grown | null {
    const pn = this.net.project!.nets[piece]!;
    const key = structureKey(pn.view.graph);
    const hit = this.cache.get(key);
    if (hit) return hit;
    if (!this.subGrower) {
      this.subGrower = new Grower(pn.net, this.cfg, { gtolRound: this.gtolRound, maxIter: this.maxIter, table: !!this.table, roundsOnly: true });
    }
    if (!this.subGrower.advance(deadline)) return null;
    const sg = this.subGrower;
    this.subGrower = null;
    const grown: Grown = { Y: Float64Array.from(sg.X), snaps: sg.snapshots, conv: sg.roundConverged, energies: sg.roundEnergies, iters: sg.iterations };
    this.cache.set(key, grown);
    return grown;
  }

  /** Global rounds done (snapshots) cover the target? */
  private reached(): boolean { return this.snapshots.length > this.lastRound; }

  advance(deadline = Infinity): boolean {
    const pr = this.net.project!;
    while (this.phase !== 'done') {
      if (!this.opt) {
        if (this.phase === 'round') {
          if (this.si >= this.steps.length || this.reached()) { this.phase = 'final'; continue; }
          const st = this.steps[this.si];
          if (st.k === 'piece') {
            if (!this.t0) this.t0 = now();
            const grown = this.growPiece(st.piece, deadline);
            if (!grown) return false;
            const pn = pr.nets[st.piece]!;
            const before = Float64Array.from(this.placer.X);
            const T = pieceTransform(this.net, pn, grown.Y, this.placer.X);
            if (T.corr !== undefined) this.placeCorrection[st.piece] = T.corr;
            placePiece(this.net, pn, grown.Y, this.placer.X, T);
            this.pending = { piece: st.piece, before, T, grown };
            this.relax(this.gtolRound, this.maxIter);
          } else {
            this.placer.placeRound(st.r);
            this.relax(this.gtolRound, this.maxIter);
          }
        } else if (this.phase === 'final') this.relax(this.gtolFinal, this.maxIterFinal);
        else this.relax(this.gtolRound, this.maxIterFinal);
      }
      const opt = this.opt!;
      const st = opt.run(deadline);
      if (st === 'running') { this.sync(); return false; }
      this.sync();
      this.iterations += opt.iter;
      this.energy = opt.f;
      this.opt = null;
      const ok = st === 'converged' || opt.gnorm <= 10 * this.gtolRound;
      if (this.phase === 'round') {
        const step = this.steps[this.si];
        if (step.k === 'piece' && this.pending) {
          // snapshots of the piece's rounds: the pieces before it + the piece growing in place
          const { piece, before, T, grown } = this.pending;
          const P = pr.pieces[piece];
          const pn = pr.nets[piece]!;
          const nr = P.lastRound - P.firstRound + 1;
          for (let k = 0; k < nr - 1; k++) {
            const S = Float64Array.from(before);
            if (grown.snaps[k]) placePiece(this.net, pn, grown.snaps[k], S, T);
            this.snapshots.push(S);
            this.roundEnergies.push(grown.energies[k] ?? 0);
            this.roundConverged.push(grown.conv[k] ?? true);
          }
          this.snapshots.push(Float64Array.from(this.placer.X));
          this.roundEnergies.push(opt.f);
          this.roundConverged.push(ok);
          this.pending = null;
          this.pieceMs[piece] = now() - this.t0;
          this.t0 = now();
        } else {
          this.snapshots.push(Float64Array.from(this.placer.X));
          this.roundEnergies.push(opt.f);
          this.roundConverged.push(ok);
        }
        this.si++;
        if (this.si >= this.steps.length || this.reached()) this.phase = 'final';
      } else if (this.phase === 'final') {
        this.converged = st === 'converged' || opt.gnorm <= 10 * this.gtolFinal;
        if (this.table) { this.planar = Float64Array.from(this.placer.X); this.phase = this.planarOnly ? 'done' : 'release'; }
        else this.phase = 'done';
      } else {
        this.converged = this.converged && ok;
        this.phase = 'done';
      }
      if (deadline !== Infinity && now() >= deadline) return this.phase === 'done';
    }
    return true;
  }
}
