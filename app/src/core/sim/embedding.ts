/**
 * Reference embedding and pin selection (spec/physics.md §7): a line-by-line port of
 * `lab/src/crolab/embedding.py` (the rules E1–E6 are documented there and in physics.md).
 *
 *   referenceEmbedding(net, uptoRound?) → Embedding   deterministic planar drawing of the pattern
 *   selectPins(net, emb, mode?, config?) → Pins         the pins a blocker would put in
 *   pinTargets(pins, Q, centre)          → targets      symmetric targets from any positions
 *   embeddingIssues(net, emb)            → string[]     fold-free check (crossings, nesting)
 *
 * Parity with the lab: spec/fixtures/extra/blocking/<name>.blocking.json (embedding within 1e-6,
 * the same pins), checked by blocking.test.ts.
 */
import type { Graph } from '../graph';
import { analyzeFlatness } from '../flatness';
import { simConfig as defaultConfig, type SimConfig } from '../params';
import { countsAsStitch, roundNodeIds, type Network } from './network';
import { applyRigid, fitRigid, placeRigid, type Rigid } from './project';
import { roundLayers } from './layers';

const TAU = 2 * Math.PI;
type P2 = [number, number];

/** a wrapped to [−π, π). */
export function wrapAngle(a: number): number { return a - TAU * Math.floor(a / TAU + 0.5); }

export type EmbeddingKind = 'circle' | 'outline' | 'project';

export interface Embedding {
  /** [2 nParticles] positions (NaN: not made / not included). */
  P: Float64Array;
  centre: [number, number];
  kind: EmbeddingKind;
  /** particles placed by the harmonic fill (E5) */
  filled: number[];
}

/** A round's travel stitches (its leading slip stitches and turning chains) and every turning chain that is not a counts-as top (N3). */
export function travelNodes(g: Graph): Set<number> {
  const out = new Set<number>();
  const tch = (i: number) => g.nodes[i].role === 'tch' && !g.nodes[i].countsAs;
  for (const rd of g.rounds) {
    for (let i = rd.first; i >= 0 && i <= rd.last && (g.nodes[i].type === 'slst' || tch(i)); i++) out.add(i);
  }
  for (let i = 0; i < g.nodes.length; i++) if (tch(i)) out.add(i);
  return out;
}

function stitchNodes(g: Graph, r: number): number[] {
  return roundNodeIds(g, r).filter((i) => countsAsStitch(g.nodes[i]));
}

function included(net: Network, uptoRound?: number): Uint8Array {
  const inc = new Uint8Array(net.nParticles);
  for (let p = 0; p < net.nParticles; p++) inc[p] = uptoRound === undefined || net.particleRound[p] <= uptoRound ? 1 : 0;
  return inc;
}

const mean = (xs: number[]) => { let s = 0; for (const x of xs) s += x; return s / xs.length; };

export function referenceEmbedding(net: Network, uptoRound?: number, config: SimConfig = defaultConfig): Embedding {
  const N = net.nParticles, n = net.nNodes;
  const inc = included(net, uptoRound);
  const P = new Float64Array(2 * N).fill(NaN);
  const placed = new Uint8Array(N);
  let kind: EmbeddingKind = 'circle';
  let centre: [number, number] = [0, 0];
  const put = (i: number, x: number, y: number) => { P[2 * i] = x; P[2 * i + 1] = y; placed[i] = 1; };
  if (net.project) {
    kind = 'project';
    const pr = net.project;
    for (let i = 0; i < n; i++) if (inc[i] && pr.hasQ[i]) put(i, pr.qx[i], pr.qy[i]);
    const o = net.outline;
    if (o) for (let i = 0; i < n; i++) if (inc[i] && !placed[i] && o.has[i]) put(i, o.qx[i], o.qy[i]);
    projectPieceLayouts(net, inc, P, placed, config);
    projectOuterRounds(net, inc, P, placed);
  } else if (net.outline) {
    kind = 'outline';
    const o = net.outline;
    for (let i = 0; i < n; i++) if (inc[i] && o.has[i]) put(i, o.qx[i], o.qy[i]);
  } else {
    circleLayout(net, inc, P, placed, config);
    for (const p of net.virtualSpace.keys()) if (inc[p]) put(p, 0, 0);
  }
  const filled = harmonicFill(net, inc, P, placed);
  if (kind !== 'circle') {
    const xs: number[] = [], ys: number[] = [];
    for (let i = 0; i < n; i++) if (inc[i] && !Number.isNaN(P[2 * i])) { xs.push(P[2 * i]); ys.push(P[2 * i + 1]); }
    if (xs.length) centre = [mean(xs), mean(ys)];
  }
  return { P, centre, kind, filled };
}

function circleLayout(net: Network, inc: Uint8Array, P: Float64Array, placed: Uint8Array, config: SimConfig) {
  const g = net.graph, n = net.nNodes, cg = net.course;
  if (!cg) return;
  const nR = g.rounds.length;
  const fl = analyzeFlatness(g, net.params, { tol: config.flatness?.tol, chainSlackMin: config.flatness?.chain_slack_min, chainNominal: config.flatness?.chain_nominal });
  const rows = new Map<number, { rho: number; r: number }>();
  for (const row of fl.rounds) rows.set(row.round, { rho: row.rho, r: row.r });
  const wCh = net.params.stitches.ch?.width ?? 1;
  const order: number[] = [];
  const members = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    const k = cg.group[i];
    if (!members.has(k)) { members.set(k, []); order.push(k); }
    members.get(k)!.push(i);
  }
  const spinesOf = new Map<number, typeof net.spines>();
  // a spine opening a spiral round has its base in the round before: keyed by its first stem chain
  for (const sp of net.spines) { const r = g.nodes[sp.stem[0]].round; if (!spinesOf.has(r)) spinesOf.set(r, []); spinesOf.get(r)!.push(sp); }
  const loopsOf = new Map<number, typeof net.pointedLoops>();
  for (const pl of net.pointedLoops) { const r = g.nodes[pl.base].round; if (!loopsOf.has(r)) loopsOf.set(r, []); loopsOf.get(r)!.push(pl); }
  const dev = new Float64Array(n);
  const ringChain = new Set<number>();
  for (const s of g.spaces) if (s.kind === 'ring') for (const c of s.chains) ringChain.add(c);
  const rho = (r: number) => rows.get(r)?.rho ?? 0;
  const isRound = (key: number) => key < nR;
  // E2L tiers: a round worked behind stands on what it is worked into; its tier is moved in with it
  const lay = roundLayers(g);
  const shift = new Map<number, number>();
  const rhoL = (r: number) => rho(r) - (shift.get(lay.layer[r]) ?? 0);
  const behindBase = new Map<number, number>();

  for (const key of order) {
    const nodes = members.get(key)!.filter((i) => inc[i]);
    if (!nodes.length || !cg.closed.get(key)) continue;
    const C = cg.C.get(key) ?? 0;
    let R0 = isRound(key) ? rhoL(key) : C / TAU;
    if (isRound(key) && lay.behind[key]) {
      // E2L: the mean over its stitches of (radius of what it is worked into + its wale rest length)
      let sR = 0, sB = 0, k = 0;
      for (const i of nodes) {
        if (!countsAsStitch(g.nodes[i])) continue;
        const A = net.anchors[i].filter((a) => a < n && placed[a]);
        if (!A.length) continue;
        const ra = mean(A.map((a) => Math.sqrt(P[2 * a] * P[2 * a] + P[2 * a + 1] * P[2 * a + 1])));
        sB += ra; sR += ra + mean(A.map((a) => waleRest(net, i, a) ?? 0)); k++;
      }
      if (k) { R0 = sR / k; behindBase.set(key, sB / k); shift.set(lay.layer[key], rho(key) - R0); }
    }
    if (!(C > 0 && R0 > 0)) continue;
    // E2 orientation from the anchors in other courses
    const pairs: [number, number][] = [];
    for (const i of nodes) {
      for (const a of net.anchors[i]) {
        if (a < n && placed[a] && cg.group[a] !== key) {
          if (Math.sqrt(P[2 * a] * P[2 * a] + P[2 * a + 1] * P[2 * a + 1]) > 1e-9) pairs.push([cg.u[i], Math.atan2(P[2 * a + 1], P[2 * a])]);
          break;
        }
      }
    }
    let sigma = 1, phi = 0;
    if (pairs.length) {
      let tot = 0;
      for (let k = 1; k < pairs.length; k++) {
        const d = wrapAngle(pairs[k][1] - pairs[k - 1][1]);
        if (Math.abs(d) > 1e-9) tot += d > 0 ? 1 : -1;
      }
      sigma = tot < 0 ? -1 : 1;
      let ss = 0, cc = 0;
      for (const [u, t] of pairs) { ss += Math.sin(t - sigma * TAU * u); cc += Math.cos(t - sigma * TAU * u); }
      phi = Math.atan2(ss, cc);
    }
    // E3 radial deviation
    const nodeset = new Set(nodes);
    const rc = new Map<number, number>();
    for (const i of nodes) {
      const ds: number[] = [];
      for (const a of net.anchors[i]) if (a < n && placed[a] && cg.group[a] !== key) ds.push(dev[a]);
      dev[i] = ds.length ? mean(ds) : 0;
    }
    if (isRound(key)) {
      const r = key;
      const row = rows.get(r);
      const rise = row ? Math.max(0, row.r - row.rho) : 0;
      const th = (i: number) => phi + sigma * TAU * cg.u[i];
      // E3a chain loops of this round: taut between their feet (length fit, physics.md §7.1)
      for (const sp of g.spaces) {
        if (sp.kind !== 'chsp' || sp.round !== r || !sp.chains.length) continue;
        const ch = sp.chains.filter((c) => nodeset.has(c));
        if (!ch.length || cg.c[ch[0]] <= 0) continue;
        const a = sp.chains[0] - 1, b = sp.chains[sp.chains.length - 1] + 1;
        const da = nodeset.has(a) ? dev[a] : 0;
        const db = nodeset.has(b) ? dev[b] : da;
        const m = sp.chains.length;
        if (!nodeset.has(a) || !nodeset.has(b)) {
          // a foot in another course (a spiral's last loop): the flatness rule's rise arc
          sp.chains.forEach((c, k) => {
            if (!nodeset.has(c)) return;
            const t = (k + 0.5) / m;
            dev[c] = da + (db - da) * t + rise * ((Math.PI / 2) * Math.sin(Math.PI * t) - 1);
            rc.set(c, rise);
          });
          continue;
        }
        const chain = [a, ...sp.chains, b];
        const Ra = R0 + (rc.get(a) ?? 0) + da, Rb = R0 + (rc.get(b) ?? 0) + db;
        const ts = chain.map((_, k) => (k === 0 ? 0 : k === m + 1 ? 1 : (k - 0.5) / m));
        const ths = chain.map((x) => th(x));
        const rad = (B: number, k: number) => Ra + (Rb - Ra) * ts[k] + B * Math.sin(Math.PI * ts[k]);
        const B = fitBump(restOf(net, chain, wCh), (B) => polyLen(chain.length, (k) => rad(B, k), (k) => ths[k]));
        sp.chains.forEach((c, k) => {
          if (!nodeset.has(c)) return;
          dev[c] = rad(B, k + 1) - R0 - rise;
          rc.set(c, rise);
        });
      }
      // E3b a fan — a run of stitches whose first legs go into one chain space — that is longer than its
      // place on the circle stands as a scallop: its radius raised by H·sin(π(k + ½)/m), H the length fit
      let k0 = 0;
      while (k0 < nodes.length) {
        const s0 = fanSpace(net, nodes[k0]);
        let k1 = k0 + 1;
        if (s0 >= 0) while (k1 < nodes.length && fanSpace(net, nodes[k1]) === s0) k1++;
        const run = nodes.slice(k0, k1);
        k0 = k1;
        if (s0 < 0 || run.length < 3) continue;
        const m = run.length;
        const base = run.map((i) => R0 + (rc.get(i) ?? 0) + dev[i]);
        const ths = run.map((i) => th(i));
        const H = fitBump(restOf(net, run, wCh), (H) => polyLen(m, (k) => base[k] + H * Math.sin(Math.PI * (k + 0.5) / m), (k) => ths[k]));
        run.forEach((i, k) => { dev[i] += H * Math.sin(Math.PI * (k + 0.5) / m); });
      }
      let last = -1;
      for (const i of nodes) {
        if (g.nodes[i].type === 'picot') dev[i] = (last >= 0 ? dev[last] : 0) + ((g.nodes[i].chains ?? 3) * wCh) / 2;
        else last = i;
      }
    }
    const R = new Map<number, number>();
    for (const i of nodes) R.set(i, R0 + (rc.get(i) ?? 0) + dev[i]);
    if (isRound(key)) {
      const r = key;
      const Rlo = behindBase.get(r) ?? (r >= 1 ? rhoL(r - 1) : 0);
      const tch = (i: number) => g.nodes[i].role === 'tch' && !g.nodes[i].countsAs && !ringChain.has(i);
      let k = 0;
      while (k < nodes.length) {
        const i = nodes[k];
        if (tch(i)) {
          const run = [i];
          while (k + run.length < nodes.length) {
            const j = nodes[k + run.length];
            if (g.nodes[j].role === 'tch' && !g.nodes[j].countsAs && j === run[run.length - 1] + 1) run.push(j); else break;
          }
          const nxt = run[run.length - 1] + 1;
          const dNext = nodeset.has(nxt) ? dev[nxt] : 0;
          const m = run.length;
          run.forEach((j, q0) => {
            const q = q0 + 1;
            const Rj = Rlo + ((R0 + dNext - Rlo) * q) / (m + 1);
            R.set(j, Rj);
            dev[j] = Rj - R0;
          });
          k += m;
        } else k++;
      }
    }
    for (const i of nodes) {
      const th = phi + sigma * TAU * cg.u[i];
      const Ri = R.get(i)!;
      P[2 * i] = Ri * Math.cos(th); P[2 * i + 1] = Ri * Math.sin(th); placed[i] = 1;
    }
    // E4 spines and pointed loops of this round
    if (isRound(key)) {
      for (const sp of spinesOf.get(key) ?? []) {
        if (!placed[sp.base]) continue;
        const o: [number, number] = [P[2 * sp.base], P[2 * sp.base + 1]];
        const [u, v] = frame(o);
        for (const x of sp.nodes) {
          if (!inc[x]) continue;
          const [s_, t_] = sp.pos.get(x)!;
          P[2 * x] = o[0] + s_ * u[0] + t_ * v[0]; P[2 * x + 1] = o[1] + s_ * u[1] + t_ * v[1]; placed[x] = 1;
        }
      }
      for (const pl of loopsOf.get(key) ?? []) {
        if (!(placed[pl.base] && placed[pl.close])) continue;
        const o: [number, number] = [P[2 * pl.base], P[2 * pl.base + 1]];
        const [u, v] = frame(o);
        const sg = (P[2 * pl.close] - o[0]) * v[0] + (P[2 * pl.close + 1] - o[1]) * v[1] < 0 ? -1 : 1;
        for (const x of pl.nodes) {
          if (!inc[x]) continue;
          const [s_, t_] = pl.pos.get(x)!;
          P[2 * x] = o[0] + s_ * u[0] + sg * t_ * v[0]; P[2 * x + 1] = o[1] + s_ * u[1] + sg * t_ * v[1]; placed[x] = 1;
        }
      }
    }
  }
}

/**
 * E6b pieces of a project without an assembled reference (circles, motifs whose outline is not
 * detected): the piece's own reference embedding (E1–E5 on its standalone network), put into the
 * assembly frame by its join points — each join node's (or, when the node is not in the piece's view,
 * the nearest earlier node's) local position paired with the positions of its anchors in pieces
 * already placed: two or more pairs → least-squares rigid fit; one pair → turned so that the join
 * point faces away from the other piece's centroid and moved onto it; none → its `place`, else to the
 * right of everything placed (20 mm gap). Pieces in order; nodes already placed keep their positions.
 */
function projectPieceLayouts(net: Network, inc: Uint8Array, P: Float64Array, placed: Uint8Array, config: SimConfig) {
  const pr = net.project!;
  const n = net.nNodes;
  for (const pn of pr.nets) {
    if (!pn) continue;
    const ids = pn.view.nodes;
    if (ids.some((gid) => pr.hasQ[gid])) continue;
    const E = referenceEmbedding(pn.net, undefined, config).P;
    const loc = (l: number): [number, number] | null => (Number.isNaN(E[2 * l]) ? null : [E[2 * l], E[2 * l + 1]]);
    const piece = pr.pieces[pn.piece];
    const A: [number, number][] = [], B: [number, number][] = [], other: number[] = [];
    for (let i = piece.firstNode; i <= piece.lastNode; i++) {
      let j = i;
      while (j >= piece.firstNode && !pn.view.local.has(j)) j--;
      if (j < piece.firstNode) continue;
      const q = loc(pn.view.local.get(j)!);
      if (!q) continue;
      for (const p of net.anchors[i]) {
        if (p >= n || pr.pieceOf[p] === pn.piece || !placed[p] || !inc[p]) continue;
        A.push(q); B.push([P[2 * p], P[2 * p + 1]]); other.push(pr.pieceOf[p]);
      }
    }
    let cx = 0, cy = 0, k = 0;
    ids.forEach((_, l) => { const q = loc(l); if (q) { cx += q[0]; cy += q[1]; k++; } });
    if (!k) continue;
    cx /= k; cy /= k;
    let T: Rigid;
    if (A.length >= 2) T = fitRigid(A, B, false);
    else if (A.length === 1) {
      let ox = 0, oy = 0, m = 0;
      for (let p = 0; p < n; p++) if (placed[p] && inc[p] && pr.pieceOf[p] === other[0]) { ox += P[2 * p]; oy += P[2 * p + 1]; m++; }
      ox /= m || 1; oy /= m || 1;
      const a0 = Math.atan2(A[0][1] - cy, A[0][0] - cx), a1 = Math.atan2(oy - B[0][1], ox - B[0][0]);
      const c = Math.cos(a1 - a0), sn = Math.sin(a1 - a0);
      T = { c, s: sn, tx: B[0][0] - (c * A[0][0] - sn * A[0][1]), ty: B[0][1] - (sn * A[0][0] + c * A[0][1]), flip: false, tz: 0 };
    } else if (piece.place) T = placeRigid(null, [cx, cy], piece.place);
    else {
      let xmax = -Infinity, ymid = 0, m = 0, xmin = Infinity;
      for (let p = 0; p < n; p++) if (placed[p] && inc[p]) { xmax = Math.max(xmax, P[2 * p]); ymid += P[2 * p + 1]; m++; }
      ids.forEach((_, l) => { const q = loc(l); if (q) xmin = Math.min(xmin, q[0]); });
      T = m ? { c: 1, s: 0, tx: xmax - xmin + 20, ty: ymid / m - cy, flip: false, tz: 0 } : { c: 1, s: 0, tx: 0, ty: 0, flip: false, tz: 0 };
    }
    ids.forEach((gid, l) => {
      const q = loc(l);
      if (!q || !inc[gid] || placed[gid]) return;
      const [x, y] = applyRigid(T, q[0], q[1]);
      P[2 * gid] = x; P[2 * gid + 1] = y; placed[gid] = 1;
    });
  }
}

/**
 * E6c: the first round of a piece the outline does not follow, after its last polygon round (lace
 * rounds past the polygon whose corner is chained over: the White tidy's Rnd 8–9), or -1. Its rounds
 * from there on are drawn outward by projectOuterRounds.
 */
export function outerFrom(pn: { net: Network; ref: unknown }): number {
  const o = pn.net.outline;
  if (!o || !pn.ref) return -1;
  let k = -1;
  for (const [r, c] of o.courses) if (c.kind === 'polygon' && r > k) k = r;
  return k >= 0 && k + 1 < pn.net.graph.rounds.length ? k + 1 : -1;
}

/**
 * E6c (projects): rounds of a placed polygon piece past its outline, round by round in the piece's
 * own frame: a stitch whose anchors are all drawn stands its wale rest length (mean over the anchors)
 * out from their mean (the foot), along the outward normal of the outline's last polygon at the
 * nearest point (beyond a corner: away from the corner); the round's other nodes (chains, picots,
 * stitches whose anchors are not drawn) evenly between the drawn ones before and after them in the
 * round (cyclic). Then put into the assembly by the piece's rigid motion; nodes already placed keep
 * their positions.
 */
function projectOuterRounds(net: Network, inc: Uint8Array, P: Float64Array, placed: Uint8Array) {
  const pr = net.project!;
  for (const pn of pr.nets) {
    if (!pn || !pn.ref) continue;
    const r0 = outerFrom(pn);
    if (r0 < 0) continue;
    const o = pn.net.outline!, g = pn.net.graph, nl = pn.net.nNodes;
    const V = o.courses.get(r0 - 1)!.poly.V, K = V.length;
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
    const X = new Float64Array(2 * nl).fill(NaN);
    for (let l = 0; l < nl; l++) if (o.has[l]) { X[2 * l] = o.qx[l]; X[2 * l + 1] = o.qy[l]; }
    for (let r = r0; r < g.rounds.length; r++) {
      const ids = roundNodeIds(g, r);
      for (const l of ids) {
        const A = pn.net.anchors[l].filter((a) => a < nl);
        if (!A.length || A.some((a) => Number.isNaN(X[2 * a]))) continue;
        const fx = mean(A.map((a) => X[2 * a])), fy = mean(A.map((a) => X[2 * a + 1]));
        const hw = mean(A.map((a) => waleRest(pn.net, l, a) ?? pn.net.height[l]));
        const [ux, uy] = outward(fx, fy);
        X[2 * l] = fx + hw * ux; X[2 * l + 1] = fy + hw * uy;
      }
      const m = ids.length;
      const have: number[] = [];
      ids.forEach((l, k) => { if (!Number.isNaN(X[2 * l])) have.push(k); });
      if (!have.length) break;
      for (let q = 0; q < have.length; q++) {
        const a = have[q], b = q + 1 < have.length ? have[q + 1] : have[0] + m;
        const la = ids[a], lb = ids[b % m];
        for (let k = a + 1; k < b; k++) {
          const t = (k - a) / (b - a), l = ids[k % m];
          X[2 * l] = X[2 * la] + t * (X[2 * lb] - X[2 * la]); X[2 * l + 1] = X[2 * la + 1] + t * (X[2 * lb + 1] - X[2 * la + 1]);
        }
      }
    }
    for (let l = 0; l < nl; l++) {
      const gid = pn.view.nodes[l];
      if (o.has[l] || Number.isNaN(X[2 * l]) || !inc[gid] || placed[gid]) continue;
      const [x, y] = applyRigid(pn.ref, X[2 * l], X[2 * l + 1]);
      P[2 * gid] = x; P[2 * gid + 1] = y; placed[gid] = 1;
    }
  }
}

/** Sum of the course rest lengths between consecutive nodes of seq (a missing spring: one chain width). */
function restOf(net: Network, seq: number[], wCh: number): number {
  let A = 0;
  for (let k = 1; k < seq.length; k++) A += courseRest(net, seq[k - 1], seq[k]) ?? wCh;
  return A;
}

const courseRestCache: WeakMap<Network, Map<number, number>> = new WeakMap();
function courseRest(net: Network, a: number, b: number): number | undefined {
  let m = courseRestCache.get(net);
  if (!m) {
    m = new Map();
    for (let q = 0; q < net.m; q++) if (net.kind[q] === 0) m.set(net.I[q] * net.nParticles + net.J[q], net.L[q]);
    courseRestCache.set(net, m);
  }
  return m.get(Math.min(a, b) * net.nParticles + Math.max(a, b));
}

function waleRest(net: Network, a: number, b: number): number | undefined {
  let m = waleRestCache.get(net);
  if (!m) {
    m = new Map();
    for (let q = 0; q < net.m; q++) if (net.kind[q] === 1) m.set(net.I[q] * net.nParticles + net.J[q], net.L[q]);
    waleRestCache.set(net, m);
  }
  return m.get(Math.min(a, b) * net.nParticles + Math.max(a, b));
}
const waleRestCache: WeakMap<Network, Map<number, number>> = new WeakMap();

/** Length of the polyline through (R(k), θ(k)), k = 0..m−1. */
function polyLen(m: number, R: (k: number) => number, th: (k: number) => number): number {
  let L = 0, px = 0, py = 0;
  for (let k = 0; k < m; k++) {
    const x = R(k) * Math.cos(th(k)), y = R(k) * Math.sin(th(k));
    if (k) L += Math.sqrt((x - px) * (x - px) + (y - py) * (y - py));
    px = x; py = y;
  }
  return L;
}

/** The bump height B in [0, A/2] at which len(B) = A (60 bisection steps; 0 when len(0) ≥ A). */
function fitBump(A: number, len: (B: number) => number): number {
  if (!(len(0) < A)) return 0;
  let lo = 0, hi = A / 2;
  if (len(hi) <= A) return hi;
  for (let it = 0; it < 60; it++) { const mid = 0.5 * (lo + hi); if (len(mid) < A) lo = mid; else hi = mid; }
  return 0.5 * (lo + hi);
}

/** The chain space a counting stitch's first leg is worked into (−1: none, a ring, or not a stitch). */
function fanSpace(net: Network, i: number): number {
  const nd = net.graph.nodes[i];
  if (!countsAsStitch(nd) || !nd.into.length) return -1;
  const a = nd.into[0];
  return 'space' in a && net.graph.spaces[a.space].kind === 'chsp' ? a.space : -1;
}

function frame(o: [number, number]): [[number, number], [number, number]] {
  const h = Math.sqrt(o[0] * o[0] + o[1] * o[1]);
  const u: [number, number] = h > 1e-9 ? [o[0] / h, o[1] / h] : [1, 0];
  return [u, [-u[1], u[0]]];
}

/**
 * E5: unplaced included particles by the harmonic solve over springs (weights k / L) with the placed
 * ones fixed, plus eps (x − c0) (eps = 1e-9 × the largest weight, c0 the centroid of the placed
 * particles). Conjugate gradients (Jacobi preconditioned) to a relative residual of 1e-14.
 */
function harmonicFill(net: Network, inc: Uint8Array, P: Float64Array, placed: Uint8Array): number[] {
  const N = net.nParticles;
  const free: number[] = [];
  for (let p = 0; p < N; p++) if (inc[p] && !placed[p]) free.push(p);
  if (!free.length) return [];
  let c0x = 0, c0y = 0, nc = 0;
  for (let p = 0; p < N; p++) if (inc[p] && placed[p]) { c0x += P[2 * p]; c0y += P[2 * p + 1]; nc++; }
  if (nc) { c0x /= nc; c0y /= nc; }
  const idx = new Int32Array(N).fill(-1);
  free.forEach((p, q) => { idx[p] = q; });
  const m = free.length;
  const diag = new Float64Array(m), bx = new Float64Array(m), by = new Float64Array(m);
  const off: [number, number, number][] = [];
  let wmax = 0;
  for (let s = 0; s < net.m; s++) {
    const a = net.I[s], b = net.J[s];
    if (!(inc[a] && inc[b])) continue;
    const w = net.k[s] / net.L[s];
    for (const [x, y] of [[a, b], [b, a]]) {
      const qx = idx[x];
      if (qx < 0) continue;
      diag[qx] += w;
      if (idx[y] >= 0) { off.push([qx, idx[y], w]); wmax = Math.max(wmax, w); }
      else { bx[qx] += w * P[2 * y]; by[qx] += w * P[2 * y + 1]; }
    }
  }
  for (let q = 0; q < m; q++) wmax = Math.max(wmax, diag[q]);
  const eps = wmax > 0 ? 1e-9 * wmax : 1e-9;
  for (let q = 0; q < m; q++) { diag[q] += eps; bx[q] += eps * c0x; by[q] += eps * c0y; }
  const mul = (x: Float64Array, out: Float64Array) => {
    for (let q = 0; q < m; q++) out[q] = diag[q] * x[q];
    for (const [r, c, w] of off) out[r] -= w * x[c];
  };
  const solve = (b: Float64Array): Float64Array => {
    const x = new Float64Array(m);
    for (let q = 0; q < m; q++) x[q] = b[q] / diag[q];
    const r = new Float64Array(m), z = new Float64Array(m), p = new Float64Array(m), Ap = new Float64Array(m);
    mul(x, Ap);
    let bn = 0;
    for (let q = 0; q < m; q++) { r[q] = b[q] - Ap[q]; z[q] = r[q] / diag[q]; p[q] = z[q]; bn += b[q] * b[q]; }
    bn = Math.sqrt(bn) || 1;
    let rz = 0;
    for (let q = 0; q < m; q++) rz += r[q] * z[q];
    for (let it = 0; it < 20 * m + 100; it++) {
      let rn = 0;
      for (let q = 0; q < m; q++) rn += r[q] * r[q];
      if (Math.sqrt(rn) <= 1e-14 * bn) break;
      mul(p, Ap);
      let pAp = 0;
      for (let q = 0; q < m; q++) pAp += p[q] * Ap[q];
      if (!(pAp > 0)) break;
      const alpha = rz / pAp;
      for (let q = 0; q < m; q++) { x[q] += alpha * p[q]; r[q] -= alpha * Ap[q]; z[q] = r[q] / diag[q]; }
      let rz2 = 0;
      for (let q = 0; q < m; q++) rz2 += r[q] * z[q];
      const beta = rz2 / rz;
      rz = rz2;
      for (let q = 0; q < m; q++) p[q] = z[q] + beta * p[q];
    }
    return x;
  };
  const X = solve(bx), Y = solve(by);
  free.forEach((p, q) => { P[2 * p] = X[q]; P[2 * p + 1] = Y[q]; placed[p] = 1; });
  return free;
}

// ---------------------------------------------------------------------------------------------
// fold-free check
// ---------------------------------------------------------------------------------------------
export function segCross(ax: number, ay: number, bx: number, by: number, cx: number, cy: number, dx: number, dy: number): boolean {
  const orient = (px: number, py: number, qx: number, qy: number, rx: number, ry: number) => (qx - px) * (ry - py) - (qy - py) * (rx - px);
  const d1 = orient(cx, cy, dx, dy, ax, ay), d2 = orient(cx, cy, dx, dy, bx, by);
  const d3 = orient(ax, ay, bx, by, cx, cy), d4 = orient(ax, ay, bx, by, dx, dy);
  const e = 1e-9;
  return ((d1 > e && d2 < -e) || (d1 < -e && d2 > e)) && ((d3 > e && d4 < -e) || (d3 < -e && d4 > e));
}

/**
 * Fold-free check (crolab.embedding.embedding_issues): (a) no two course segments of the same
 * course cross (spines and pointed loops left out); (b) circular pieces: every stitch-counting node
 * lies at least as far from the centre as the mean of the real anchor particles it is worked into.
 */
export function embeddingIssues(net: Network, emb: Embedding, uptoRound?: number): string[] {
  const g = net.graph, n = net.nNodes, P = emb.P, cg = net.course;
  const out: string[] = [];
  const R = uptoRound === undefined ? g.rounds.length : Math.min(g.rounds.length, uptoRound + 1);
  const arm = new Set<number>();
  for (const sp of net.spines) for (const v of sp.pos.keys()) arm.add(v);
  for (const pl of net.pointedLoops) for (const v of pl.pos.keys()) arm.add(v);
  const groups = new Map<number, number[]>();
  for (let i = 0; i < n; i++) {
    if (Number.isNaN(P[2 * i]) || g.nodes[i].round >= R || arm.has(i)) continue;
    const key = cg ? cg.group[i] : g.nodes[i].round;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key)!.push(i);
  }
  const nR = g.rounds.length;
  for (const [key, ids] of groups) {
    if (ids.length < 4) continue;
    const closed = cg ? !!cg.closed.get(key) : g.rounds[key].kind === 'round';
    const segs: [number, number][] = [];
    for (let k = 0; k + 1 < ids.length; k++) segs.push([ids[k], ids[k + 1]]);
    if (closed) segs.push([ids[ids.length - 1], ids[0]]);
    let bad = 0;
    const k = segs.length;
    for (let s = 0; s < k; s++) {
      for (let t = s + 2; t < k; t++) {
        if (s === 0 && t === k - 1 && closed) continue;
        const [a, b] = segs[s], [c, d] = segs[t];
        if (segCross(P[2 * a], P[2 * a + 1], P[2 * b], P[2 * b + 1], P[2 * c], P[2 * c + 1], P[2 * d], P[2 * d + 1])) bad++;
      }
    }
    if (bad) out.push(`${key < nR ? g.rounds[key].label : `ring ${key - nR}`}: ${bad} crossing course segment pairs`);
  }
  if (emb.kind === 'circle') {
    const [cx, cy] = emb.centre;
    const rad = (i: number) => Math.sqrt((P[2 * i] - cx) ** 2 + (P[2 * i + 1] - cy) ** 2);
    const badR = new Map<number, number>();
    for (let i = 0; i < n; i++) {
      if (Number.isNaN(P[2 * i]) || !countsAsStitch(g.nodes[i]) || g.nodes[i].round >= R) continue;
      const A = net.anchors[i].filter((a) => a < n && !Number.isNaN(P[2 * a]));
      if (A.length && rad(i) < mean(A.map(rad)) - 1e-6) badR.set(g.nodes[i].round, (badR.get(g.nodes[i].round) ?? 0) + 1);
    }
    for (const [r, k] of [...badR].sort((a, b) => a[0] - b[0])) out.push(`${g.rounds[r].label}: ${k} stitches inside what they are worked into`);
  }
  return out;
}

// ---------------------------------------------------------------------------------------------
// pin selection
// ---------------------------------------------------------------------------------------------
export type PinMode = 'auto' | 'points' | 'valleys' | 'every';
export const PIN_MODES: PinMode[] = ['auto', 'points', 'valleys', 'every'];

export interface Pins {
  nodes: number[];
  /** [2 · nodes.length] targets in the reference embedding (scale 1) */
  targets: Float64Array;
  centre: [number, number];
  /** number of points (0: evenly spaced pins round a smooth edge) */
  repeats: number;
  symmetric: boolean;
  valleys: boolean;
  /** the boundary nodes the pins were chosen from, by angle */
  boundary: number[];
  /** (node list, sgn): a symmetric group (sgn ±1, the direction the repeats run) or own positions (0) */
  groups: [number[], number][];
}

/** Targets of the pins from positions Q (crolab.embedding.pin_targets). */
export function pinTargets(pins: Pick<Pins, 'nodes' | 'groups'>, Q: ArrayLike<number>, centre: [number, number]): Float64Array {
  const [cx, cy] = centre;
  const out = new Map<number, [number, number]>();
  for (const [ids, sgn] of pins.groups) {
    if (sgn === 0) { for (const i of ids) out.set(i, [Q[2 * i], Q[2 * i + 1]]); continue; }
    const m = ids.length;
    const step = (sgn * TAU) / m;
    let ss = 0, cc = 0, R = 0;
    ids.forEach((i, q) => {
      const a = Math.atan2(Q[2 * i + 1] - cy, Q[2 * i] - cx);
      ss += Math.sin(a - q * step); cc += Math.cos(a - q * step);
    });
    for (const i of ids) R += Math.sqrt((Q[2 * i] - cx) ** 2 + (Q[2 * i + 1] - cy) ** 2);
    R /= m;
    const t0 = Math.atan2(ss, cc);
    ids.forEach((i, q) => { if (!out.has(i)) out.set(i, [cx + R * Math.cos(t0 + q * step), cy + R * Math.sin(t0 + q * step)]); });
  }
  const T = new Float64Array(2 * pins.nodes.length);
  pins.nodes.forEach((i, k) => { const t = out.get(i)!; T[2 * k] = t[0]; T[2 * k + 1] = t[1]; });
  return T;
}

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length;
  return m % 2 ? s[(m - 1) / 2] : 0.5 * (s[m / 2 - 1] + s[m / 2]);
}

/** Outermost node per angular sector (crolab.embedding.boundary_nodes). */
export function boundaryNodes(net: Network, emb: Embedding, maxBins = 1440): number[] {
  const P = emb.P, n = net.nNodes;
  const [cx, cy] = emb.centre;
  const ids: number[] = [];
  for (let i = 0; i < n; i++) if (!Number.isNaN(P[2 * i])) ids.push(i);
  if (!ids.length) return [];
  let rmax = 0;
  for (const i of ids) rmax = Math.max(rmax, Math.sqrt((P[2 * i] - cx) ** 2 + (P[2 * i + 1] - cy) ** 2));
  const wmed = median(ids.map((i) => net.width[i]));
  const bins = wmed > 0 ? Math.trunc(Math.min(maxBins, Math.max(12, Math.floor((TAU * rmax) / (1.5 * wmed))))) : maxBins;
  const best = new Map<number, [number, number]>();
  for (let i = 0; i < n; i++) {
    if (Number.isNaN(P[2 * i])) continue;
    const dx = P[2 * i] - cx, dy = P[2 * i + 1] - cy;
    const r = Math.sqrt(dx * dx + dy * dy);
    if (r <= 1e-9) continue;
    const th = Math.atan2(dy, dx);
    const b = Math.min(bins - 1, Math.floor(((th + Math.PI) / TAU) * bins));
    const cur = best.get(b);
    if (!cur || r > cur[0]) best.set(b, [r, i]);
  }
  return [...best.keys()].sort((a, b) => a - b).map((b) => best.get(b)![1]);
}

/**
 * The round a circular piece is pinned by: the last round made; in a layered piece (E2L) the round
 * whose non-travel nodes reach furthest from the centre on average (ties: the later), as a blocker
 * pins the outermost tier, wherever it was worked.
 */
export function pinRound(net: Network, emb: Embedding): number {
  const P = emb.P, g = net.graph;
  let last = -1;
  for (let i = 0; i < net.nNodes; i++) if (!Number.isNaN(P[2 * i])) last = Math.max(last, g.nodes[i].round);
  if (last < 0) return last;
  const lay = roundLayers(g);
  if (!lay.behind.some((b, r) => b && r <= last)) return last;
  const trav = travelNodes(g);
  const [cx, cy] = emb.centre;
  let best = last, bestR = -Infinity;
  for (let r = 0; r <= last; r++) {
    let s = 0, k = 0;
    for (const i of roundNodeIds(g, r)) {
      if (Number.isNaN(P[2 * i]) || trav.has(i)) continue;
      s += Math.sqrt((P[2 * i] - cx) ** 2 + (P[2 * i + 1] - cy) ** 2); k++;
    }
    if (k && s / k >= bestR) { bestR = s / k; best = r; }
  }
  return best;
}

/** Circular pieces: the pinned round's nodes (pinRound) without its travel stitches, by angle (then id). */
export function outerRoundNodes(net: Network, emb: Embedding): number[] {
  const P = emb.P, g = net.graph;
  const last = pinRound(net, emb);
  if (last < 0) return [];
  const [cx, cy] = emb.centre;
  const trav = travelNodes(g);
  const out: { i: number; a: number }[] = [];
  for (let i = 0; i < net.nNodes; i++) {
    if (Number.isNaN(P[2 * i]) || g.nodes[i].round !== last || trav.has(i)) continue;
    if (Math.sqrt((P[2 * i] - cx) ** 2 + (P[2 * i + 1] - cy) ** 2) <= 1e-9) continue;
    out.push({ i, a: Math.atan2(P[2 * i + 1] - cy, P[2 * i] - cx) });
  }
  out.sort((x, y) => (x.a - y.a) || (x.i - y.i));
  return out.map((x) => x.i);
}

/**
 * E2L: how far the tiers in front of the pinned round's tier reach (the largest radius of a node of
 * a round of a lower tier; 0 when the piece is not layered). Valleys of the pinned round inside it lie
 * under a front tier, where no pin can go: `auto` does not pin them.
 */
export function frontReach(net: Network, emb: Embedding): number {
  const P = emb.P, g = net.graph;
  const pr = pinRound(net, emb);
  if (pr < 0) return 0;
  const lay = roundLayers(g);
  const [cx, cy] = emb.centre;
  let reach = 0;
  for (let i = 0; i < net.nNodes; i++) {
    if (Number.isNaN(P[2 * i]) || lay.layer[g.nodes[i].round] >= lay.layer[pr]) continue;
    reach = Math.max(reach, Math.sqrt((P[2 * i] - cx) ** 2 + (P[2 * i + 1] - cy) ** 2));
  }
  return reach;
}

export const REPEAT_MAX = 64;

/** Structural repeats of the outermost round (crolab.embedding.repeat_structure). */
export function repeatStructure(net: Network, emb: Embedding): { seq: number[]; n: number } {
  const g = net.graph, P = emb.P;
  const last = pinRound(net, emb);
  if (last < 0) return { seq: [], n: 1 };
  const trav = travelNodes(g);
  const seq = roundNodeIds(g, last).filter((i) => !trav.has(i) && !Number.isNaN(P[2 * i]));
  while (seq.length && g.nodes[seq[seq.length - 1]].type === 'slst') seq.pop();
  const sig: string[] = [];
  let prev: string | null = null;
  for (const i of seq) {
    const nd = g.nodes[i];
    const a0 = nd.into[0];
    const f = a0 === undefined ? null : 'space' in a0 ? `s${a0.space}` : `n${a0.node}`;
    const legs = nd.into.map((a) => ('space' in a ? 'S' : 'N')).join('');
    sig.push(`${nd.countsAs ?? nd.type}:${legs}:${nd.chains ?? ''}:${f !== null && f === prev ? 1 : 0}`);
    prev = f;
  }
  const L = sig.length;
  let nBest = 1;
  for (let nn = L; nn > 1; nn--) {
    if (L % nn) continue;
    const p = L / nn;
    let mis = 0;
    for (let k = 0; k < L; k++) if (sig[k] !== sig[(k + p) % L]) mis++;
    if (mis <= 0.05 * L) { nBest = nn; break; }
  }
  while (nBest > REPEAT_MAX) {
    let d = REPEAT_MAX;
    while (nBest % d) d--;
    nBest = d;
  }
  return { seq, n: nBest };
}

/** Cyclic local extrema (plateau runs bounded by strictly lower/higher values give their middle index). */
function extrema(r: number[], eps: number, wantMax: boolean): number[] {
  const m = r.length;
  if (m < 3) return [];
  const sg = wantMax ? 1 : -1;
  const v = r.map((x) => sg * x);
  let start = -1;
  for (let k = 0; k < m; k++) if (Math.abs(v[k] - v[(k - 1 + m) % m]) > eps) { start = k; break; }
  if (start < 0) return [];
  const runs: [number, number][] = [];
  let k = 0;
  while (k < m) {
    const a = (start + k) % m;
    let L = 1;
    while (k + L < m && Math.abs(v[(start + k + L) % m] - v[a]) <= eps) L++;
    runs.push([a, L]);
    k += L;
  }
  const out: number[] = [];
  const R = runs.length;
  runs.forEach(([a, L], q) => {
    const prev = v[runs[(q - 1 + R) % R][0]], nxt = v[runs[(q + 1) % R][0]];
    if (v[a] > prev && v[a] > nxt) out.push((a + Math.floor((L - 1) / 2)) % m);
  });
  return out.sort((x, y) => x - y);
}

function plateauPick(vals: number[], eps: number, wantMax: boolean): number {
  let best = vals[0];
  for (const x of vals) best = wantMax ? Math.max(best, x) : Math.min(best, x);
  const tied: number[] = [];
  vals.forEach((x, k) => { if (Math.abs(x - best) <= eps) tied.push(k); });
  const run = [tied[0]];
  for (const k of tied.slice(1)) { if (k === run[run.length - 1] + 1) run.push(k); else break; }
  return run[Math.floor((run.length - 1) / 2)];
}

export interface BlockingConfig {
  pin_spacing: number; pin_point_band: number; smooth_relief: number; deep_relief: number; boundary_bins: number;
  s_min: number; s_max: number; compression_tol: number; t1: number; t2: number; fold_tol: number; search_steps: number; gtol: number;
  /** the pins are taut when they pull outward with this strain of a chain each (natural size, §7.3) */
  taut_strain: number;
}

export function blockingConfig(config: SimConfig = defaultConfig): BlockingConfig {
  const b = (config as unknown as { blocking?: Partial<BlockingConfig> }).blocking ?? {};
  return {
    pin_spacing: b.pin_spacing ?? 25, pin_point_band: b.pin_point_band ?? 0.35, smooth_relief: b.smooth_relief ?? 0.04,
    deep_relief: b.deep_relief ?? 0.35, boundary_bins: b.boundary_bins ?? 1440,
    s_min: b.s_min ?? 0.85, s_max: b.s_max ?? 1.35, compression_tol: b.compression_tol ?? 0.10, t1: b.t1 ?? 0.10, t2: b.t2 ?? 0.20,
    fold_tol: b.fold_tol ?? 0.20, search_steps: b.search_steps ?? 6, gtol: b.gtol ?? 1e-5,
    taut_strain: b.taut_strain ?? 0.02,
  };
}

/** The pins a blocker would put in (crolab.embedding.select_pins; physics.md §7.2). */
export function selectPins(net: Network, emb: Embedding, mode: PinMode = 'auto', config: SimConfig = defaultConfig): Pins {
  const cfg = blockingConfig(config);
  const spacing = cfg.pin_spacing, band = cfg.pin_point_band, smooth = cfg.smooth_relief, deep = cfg.deep_relief;
  const P = emb.P;
  const [cx, cy] = emb.centre;
  const B = emb.kind !== 'circle' ? boundaryNodes(net, emb, cfg.boundary_bins) : outerRoundNodes(net, emb);
  const empty: Pins = { nodes: [], targets: new Float64Array(0), centre: emb.centre, repeats: 0, symmetric: false, valleys: false, boundary: B, groups: [] };
  if (B.length < 3) return empty;
  const rad = (i: number) => Math.sqrt((P[2 * i] - cx) ** 2 + (P[2 * i + 1] - cy) ** 2);
  const ang = (i: number) => Math.atan2(P[2 * i + 1] - cy, P[2 * i] - cx);
  const rr = B.map(rad), th = B.map(ang);
  let rmax = rr[0], rmin = rr[0];
  for (const x of rr) { rmax = Math.max(rmax, x); rmin = Math.min(rmin, x); }
  const eps = 1e-9 * rmax;
  const relief = (rmax - rmin) / rmax;
  const groups: [number[], number][] = [];
  let repeats = 0, sym = false, useValleys = false, done = false;
  if (mode === 'every' && relief >= smooth) {
    const ks = extrema(rr, eps, true);
    if (ks.length >= 2) { groups.push([ks.map((k) => B[k]), 0]); repeats = ks.length; done = true; }
  } else if (emb.kind === 'circle' && relief >= smooth) {
    const { seq, n } = repeatStructure(net, emb);
    if (n >= 3) {
      const p = seq.length / n;
      const meanR: number[] = [];
      for (let j = 0; j < p; j++) { let s = 0; for (let q = 0; q < n; q++) s += rad(seq[j + q * p]); meanR.push(s / n); }
      const jp = plateauPick(meanR, eps, true), jv = plateauPick(meanR, eps, false);
      const points: number[] = [], valleys: number[] = [];
      for (let q = 0; q < n; q++) { points.push(seq[jp + q * p]); valleys.push(seq[jv + q * p]); }
      const d = wrapAngle(ang(points[1 % n]) - ang(points[0]));
      const sgn = d < 0 ? -1 : 1;
      groups.push([points, sgn]);
      repeats = n; sym = true; done = true;
      const rp = mean(points.map(rad)), rv = mean(valleys.map(rad));
      if (jv !== jp && (mode === 'valleys' || (mode === 'auto' && (rp - rv) / rp > deep && rv >= frontReach(net, emb)))) { useValleys = true; groups.push([valleys, sgn]); }
    }
  } else if (emb.kind !== 'circle' && relief >= smooth) {
    const maxima = extrema(rr, eps, true);
    const cut = rmax - band * (rmax - rmin);
    const ks = maxima.filter((k) => rr[k] >= cut);
    if (ks.length >= 2) {
      repeats = ks.length;
      const corners = ks.map((k) => B[k]);
      let g0: [number[], number] = [corners, 0];
      if (ks.length >= 3) {
        const st = pinTargets({ nodes: corners, groups: [[corners, 1]] }, P, emb.centre);
        if (corners.every((i, q) => Math.sqrt((st[2 * q] - P[2 * i]) ** 2 + (st[2 * q + 1] - P[2 * i + 1]) ** 2) <= 0.05 * rmax)) { g0 = [corners, 1]; sym = true; }
      }
      groups.push(g0);
      const vs: number[] = [];
      for (let q = 0; q < ks.length; q++) {
        const a = ks[q], b = ks[(q + 1) % ks.length];
        const steps = ((b - a) % B.length + B.length) % B.length || B.length;
        const span: number[] = [];
        for (let d = 1; d < steps; d++) span.push((a + d) % B.length);
        if (span.length) vs.push(span[plateauPick(span.map((k) => rr[k]), eps, false)]);
      }
      const rp = mean(ks.map((k) => rr[k]));
      if (vs.length && (mode === 'valleys' || (mode === 'auto' && (rp - mean(vs.map((k) => rr[k]))) / rp > deep))) {
        useValleys = true;
        groups.push([vs.map((k) => B[k]).filter((i) => !corners.includes(i)), 0]);
      }
      done = true;
    }
  }
  if (!done) {
    const rbar = mean(rr);
    const npins = Math.trunc(Math.min(64, Math.max(8, Math.floor((TAU * rbar) / spacing + 0.5))));
    let k0 = 0;
    while (rr[k0] < rmax - eps) k0++;   // first outermost (ties within eps)
    const step = TAU / npins;
    const ks: number[] = [];
    for (let q = 0; q < npins; q++) {
      const want = th[k0] + q * step;
      let best = 0, bd = Infinity;
      for (let k = 0; k < B.length; k++) { const dd = Math.abs(wrapAngle(th[k] - want)); if (dd < bd) { bd = dd; best = k; } }
      if (!ks.includes(best)) ks.push(best);
    }
    sym = ks.length === npins;
    groups.push([ks.map((k) => B[k]), sym ? 1 : 0]);
  }
  const nodes: number[] = [];
  for (const [ids] of groups) for (const i of ids) if (!nodes.includes(i)) nodes.push(i);
  if (emb.kind !== 'circle' && nodes.length) {
    // blocking wires: extra pins every `spacing` mm along the boundary between the chosen ones
    const pos = new Map(B.map((i, k) => [i, k] as const));
    const ks = nodes.filter((i) => pos.has(i)).map((i) => pos.get(i)!).sort((a, b) => a - b);
    const extra: number[] = [];
    for (let q = 0; q < ks.length; q++) {
      const a = ks[q], b = ks[(q + 1) % ks.length];
      const steps = ((b - a) % B.length + B.length) % B.length || B.length;
      const path: number[] = [];
      for (let d = 0; d <= steps; d++) path.push((a + d) % B.length);
      const seg = [0];
      for (let k = 0; k + 1 < path.length; k++) {
        const x = B[path[k]], y = B[path[k + 1]];
        seg.push(seg[seg.length - 1] + Math.sqrt((P[2 * y] - P[2 * x]) ** 2 + (P[2 * y + 1] - P[2 * x + 1]) ** 2));
      }
      const total = seg[seg.length - 1];
      let lastS = 0;
      for (let d = 1; d < path.length - 1; d++) {
        if (seg[d] - lastS >= spacing && total - seg[d] >= spacing / 2) { extra.push(B[path[d]]); lastS = seg[d]; }
      }
    }
    const ex = extra.filter((i) => !nodes.includes(i));
    if (ex.length) { groups.push([ex, 0]); nodes.push(...ex); }
  }
  const pins: Pins = { nodes, targets: new Float64Array(0), centre: emb.centre, repeats, symmetric: sym, valleys: useValleys, boundary: B, groups };
  pins.targets = pinTargets(pins, P, emb.centre);
  return pins;
}

export { stitchNodes as embeddingStitchNodes };
