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
import type { Graph, Space } from '../graph';
import { analyzeFlatness, midRingCovers } from '../flatness';
import { simConfig as defaultConfig, type SimConfig } from '../params';
import { COURSE, FAN_ON_LOOP, WALE, countsAsStitch, roundNodeIds, type Network } from './network';
import { applyRigid, fitRigid, placeRigid, type Rigid } from './project';
import { roundLayers } from './layers';
import { c2cPositions } from './c2c';
import { shawlPins } from './shawl';
import { spineTrees, type Spine } from './spine';

const TAU = 2 * Math.PI;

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
  /**
   * circular pieces: per round, [the radius R0 its circle is drawn at, the count rule's (v0.4.1) flat
   * stitch-top radius fit.rho, NaN when the rule has none] — the §7.3 pin-out floor reads them
   */
  radii: Map<number, RoundRadius>;
}

/** A round of a circular piece as drawn (E2) and as the count rule (flatness.md v0.4.1) sees it. */
export interface RoundRadius {
  /** the radius its circle is drawn at (R0: the flatness rule's v0.3 rho, a behind tier moved in, E2L) */
  drawn: number;
  /** the count rule's flat stitch-top radius (CircleFit.rho), NaN when the rule has none */
  fit: number;
  /** the count rule calls it over-full (ruffle, or flat only after blocking) */
  full: boolean;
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

/** N37: a piece worked in the round to straight sides: a polygon from its centre (N10) or an oval (E2o), drawn about the origin. */
const roundOutline = (net: Network): boolean => !net.project && (net.stadium !== undefined && net.stadium !== null && !net.outline
  || !!net.outline && net.outline.roundKind[net.graph.rounds.length - 1] === 'polygon');

export function referenceEmbedding(net: Network, uptoRound?: number, config: SimConfig = defaultConfig): Embedding {
  const N = net.nParticles, n = net.nNodes;
  const inc = included(net, uptoRound);
  const P = new Float64Array(2 * N).fill(NaN);
  const placed = new Uint8Array(N);
  let kind: EmbeddingKind = 'circle';
  let centre: [number, number] = [0, 0];
  const put = (i: number, x: number, y: number) => { P[2 * i] = x; P[2 * i + 1] = y; placed[i] = 1; };
  const radii = new Map<number, RoundRadius>();
  if (net.project) {
    kind = 'project';
    const pr = net.project;
    for (let i = 0; i < n; i++) if (inc[i] && pr.hasQ[i]) put(i, pr.qx[i], pr.qy[i]);
    const o = net.outline;
    if (o) for (let i = 0; i < n; i++) if (inc[i] && !placed[i] && o.has[i]) put(i, o.qx[i], o.qy[i]);
    projectPieceLayouts(net, inc, P, placed, config);
  } else if (net.outline) {
    kind = 'outline';
    const o = net.outline;
    for (let i = 0; i < n; i++) if (inc[i] && o.has[i]) put(i, o.qx[i], o.qy[i]);
    // a border laid out round corner-to-corner tiles: the tiles on their own grid
    if (net.c2c) c2cPositions(net.graph, net.c2c, (i, x, y) => { if (inc[i] && !placed[i]) put(i, x, y); });
  } else if (net.c2c) {
    // E5c: corner-to-corner tiles on their grid (N23)
    kind = 'outline';
    c2cPositions(net.graph, net.c2c, (i, x, y) => { if (inc[i]) put(i, x, y); });
  } else if (net.shawl) {
    // 7.9: a shawl in turned rows, drawn as it is pinned out
    kind = 'outline';
    const s = net.shawl;
    for (let i = 0; i < n; i++) if (inc[i] && s.has[i]) put(i, s.qx[i], s.qy[i]);
  } else if (!net.graph.rounds.some((rd) => rd.kind === 'round') || net.graph.rounds[0]?.kind === 'row') {
    // E5: rows with no outline (no foundation line: corner-to-corner, a row piece begun on its own
    // chains, also when a border round follows its rows) — not a circle: drawn by their own rest lengths
    kind = 'outline';
    geodesicLayout(net, inc, P, placed);
  } else if (net.stadium) {
    // E2o (round 12, stadium.ts): an oval worked round both sides of a foundation chain is a stadium
    kind = 'outline';
    const st = net.stadium;
    for (let i = 0; i < n; i++) if (inc[i] && st.has[i]) put(i, st.qx[i], st.qy[i]);
  } else {
    circleLayout(net, inc, P, placed, config, radii);
    for (const p of net.virtualSpace.keys()) if (inc[p]) put(p, 0, 0);
  }
  const filled = harmonicFill(net, inc, P, placed);
  if (kind !== 'circle') {
    const xs: number[] = [], ys: number[] = [];
    for (let i = 0; i < n; i++) if (inc[i] && !Number.isNaN(P[2 * i])) { xs.push(P[2 * i]); ys.push(P[2 * i + 1]); }
    if (xs.length) centre = [mean(xs), mean(ys)];
    // N37: a polygon's centre is its own, not the mean of its stitches (the seam's chains pull that aside)
    if (roundOutline(net)) centre = [0, 0];
  }
  return { P, centre, kind, filled, radii };
}

function circleLayout(net: Network, inc: Uint8Array, P: Float64Array, placed: Uint8Array, config: SimConfig, radii: Map<number, RoundRadius>) {
  const g = net.graph, n = net.nNodes, cg = net.course;
  if (!cg) return;
  const nR = g.rounds.length;
  const fl = analyzeFlatness(g, net.params, { tol: config.flatness?.tol, chainSlackMin: config.flatness?.chain_slack_min, chainNominal: config.flatness?.chain_nominal });
  const rows = new Map<number, { rho: number; r: number; fit: number; full: boolean }>();
  for (const row of fl.rounds) rows.set(row.round, { rho: row.rho, r: row.r, fit: row.fit ? row.fit.rho : NaN, full: row.class === 'ruffle' || row.afterBlocking });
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
  const trees = spineTrees(net.spines);
  const rootFrame = new Map<number, { o: [number, number]; uv: [[number, number], [number, number]] }>();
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
  // E4b leaves: spines a later round works into on the other side of their chains
  const leaves = findLeaves(net);
  const leafFrame = new Map<number, LeafFrame>();
  const onLeaf = new Set<number>();   // drawn on a leaf (E4b): later rounds stand out from where they are
  const leafy = new Set<number>();    // radial deviation inherited from a leaf
  // E4c rings made in the middle of a round (notation 3.13 N1): drawn with their round, not as a centre
  const midRing = new Map<number, Space>();
  for (const s of g.spaces) if (s.kind === 'ring' && s.mid && s.chains.length) midRing.set(cg.group[s.chains[0]], s);
  const midOfRound = new Map<number, Space[]>();
  for (const s of midRing.values()) { if (!midOfRound.has(s.round)) midOfRound.set(s.round, []); midOfRound.get(s.round)!.push(s); }

  for (const key of order) {
    const nodes = members.get(key)!.filter((i) => inc[i]);
    if (!nodes.length || !cg.closed.get(key) || midRing.has(key)) continue;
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
    // the radius the round is drawn at, and the count rule's (v0.4.1) flat radius of it (§7.3 floor)
    if (isRound(key)) radii.set(key, { drawn: R0, fit: rows.get(key)?.fit ?? NaN, full: rows.get(key)?.full ?? false });
    // E4b: a round's leaves stand on their bases, they take no room on its circle
    const uOf = isRound(key) && leaves.spine.size ? leafCourse(net, leaves, nodes) : (i: number) => cg.u[i];
    // E2 orientation from the anchors in other courses
    const pairs: [number, number][] = [];
    for (const i of nodes) {
      for (const a of net.anchors[i]) {
        if (a < n && placed[a] && cg.group[a] !== key) {
          if (Math.sqrt(P[2 * a] * P[2 * a] + P[2 * a + 1] * P[2 * a + 1]) > 1e-9) pairs.push([uOf(i), Math.atan2(P[2 * a + 1], P[2 * a])]);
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
      for (const a of net.anchors[i]) {
        if (!(a < n && placed[a] && cg.group[a] !== key)) continue;
        // E4b: a node worked into a leaf stands its height out from where that is drawn
        ds.push(onLeaf.has(a) ? Math.sqrt(P[2 * a] * P[2 * a] + P[2 * a + 1] * P[2 * a + 1]) + net.height[i] - R0 : dev[a]);
        if (onLeaf.has(a) || leafy.has(a)) leafy.add(i);
      }
      if (!ds.length) {
        // … and the deviation a leaf gives carries outward: a node with no anchor in another course
        // takes that of its anchors drawn before it in its own (`dc in first st`)
        for (const a of net.anchors[i]) if (a < i && nodeset.has(a) && leafy.has(a)) ds.push(dev[a]);
        if (ds.length) leafy.add(i);
      }
      dev[i] = ds.length ? mean(ds) : 0;
    }
    if (isRound(key)) {
      const r = key;
      const row = rows.get(r);
      const rise = row ? Math.max(0, row.r - row.rho) : 0;
      const th = (i: number) => phi + sigma * TAU * uOf(i);
      // E3a chain loops of this round: taut between their feet (length fit, physics.md §7.1)
      const loopsE3a: { chains: number[] }[] = g.spaces.filter((sp) => sp.kind === 'chsp' && sp.round === r && sp.chains.length);
      // … and so are the bare chains of a frame: a run of chains (no chain space) between two
      // stitches stood out from a spine's tip (N21, E4)
      const inSp = new Set(loopsE3a.flatMap((sp) => sp.chains));
      for (let k = 0; k < nodes.length; k++) {
        const c0 = nodes[k];
        if (g.nodes[c0].type !== 'ch' || inSp.has(c0) || !leafy.has(c0 - 1)) continue;
        const run = [c0];
        while (k + run.length < nodes.length && nodes[k + run.length] === run[run.length - 1] + 1 && g.nodes[nodes[k + run.length]].type === 'ch' && !inSp.has(nodes[k + run.length])) run.push(nodes[k + run.length]);
        if (run.length >= 2 && leafy.has(run[run.length - 1] + 1)) loopsE3a.push({ chains: run });
        k += run.length - 1;
      }
      for (const sp of loopsE3a) {
        const ch = sp.chains.filter((c) => nodeset.has(c));
        if (!ch.length || cg.c[ch[0]] <= 0) continue;
        const a = sp.chains[0] - 1, b = sp.chains[sp.chains.length - 1] + 1;
        const da = nodeset.has(a) ? dev[a] : 0;
        const db = nodeset.has(b) ? dev[b] : da;
        const m = sp.chains.length;
        // N51: a round's last loop, left open (a spiral goes on from it into the next round), comes back to the
        // round's first stitch: it hangs from there as the round's other loops hang from their stitches
        const back = nodeset.has(a) && !nodeset.has(b) && b < n && g.nodes[b].round === r + 1 && cg.closed.get(key)
          && nodes[0] < a && g.nodes[nodes[0]].type !== 'ch' ? nodes[0] : -1;
        if (!nodeset.has(a) || (!nodeset.has(b) && back < 0)) {
          // a foot in another course: the flatness rule's rise arc
          sp.chains.forEach((c, k) => {
            if (!nodeset.has(c)) return;
            const t = (k + 0.5) / m;
            dev[c] = da + (db - da) * t + rise * ((Math.PI / 2) * Math.sin(Math.PI * t) - 1);
            rc.set(c, rise);
          });
          continue;
        }
        const chain = [a, ...sp.chains, back < 0 ? b : back];
        const Ra = R0 + (rc.get(a) ?? 0) + da, Rb = back < 0 ? R0 + (rc.get(b) ?? 0) + db : R0 + (rc.get(back) ?? 0) + dev[back];
        const ts = chain.map((_, k) => (k === 0 ? 0 : k === m + 1 ? 1 : (k - 0.5) / m));
        const ths = chain.map((x) => th(x));
        if (back >= 0) ths[m + 1] += sigma * TAU;
        // (its last step as long as its first)
        const L = back < 0 ? restOf(net, chain, wCh) : restOf(net, [a, ...sp.chains], wCh) + (courseRest(net, a, sp.chains[0]) ?? wCh);
        const rad = (B: number, k: number) => Ra + (Rb - Ra) * ts[k] + B * Math.sin(Math.PI * ts[k]);
        const B = fitBump(L, (B) => polyLen(chain.length, (k) => rad(B, k), (k) => ths[k]));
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
      const th = phi + sigma * TAU * uOf(i);
      const Ri = R.get(i)!;
      P[2 * i] = Ri * Math.cos(th); P[2 * i + 1] = Ri * Math.sin(th); placed[i] = 1;
    }
    // E4c the round's mid rings, on their stems, their covers round them
    if (isRound(key)) for (const s of midOfRound.get(key) ?? []) midRingLayout(net, s, nodeset, sigma, R0, wCh, inc, P, placed, dev, onLeaf);
    // E4b stitches worked into a leaf: outside it in the leaf's frame; their chain loops between them
    if (isRound(key) && leaves.spine.size) leafRound(net, leaves, leafFrame, nodes, nodeset, key, R0, sigma, dev, P, placed, wCh, onLeaf);
    // E4 spines and pointed loops of this round
    if (isRound(key)) {
      for (const sp of spinesOf.get(key) ?? []) {
        if (!placed[sp.base]) continue;
        // N21: a branch is drawn in its tree's frame (its root's), at its angle off the arm
        const si = net.spines.indexOf(sp), root = trees.rootOf[si];
        const branch = root !== si && rootFrame.has(root);
        const o: [number, number] = branch ? rootFrame.get(root)!.o : [P[2 * sp.base], P[2 * sp.base + 1]];
        const [u, v] = branch ? rootFrame.get(root)!.uv : frame(o);
        if (!branch) rootFrame.set(si, { o, uv: [u, v] });
        const lay = branch ? trees.pos.get(root)! : sp.pos;
        for (const x of sp.nodes) {
          if (!inc[x] || (branch && x === sp.base)) continue;
          const [s_, t_] = lay.get(x)!;
          P[2 * x] = o[0] + s_ * u[0] + t_ * v[0]; P[2 * x + 1] = o[1] + s_ * u[1] + t_ * v[1]; placed[x] = 1;
        }
        // a spine's tip (its turning chain, picots) made between its last stem chain and its
        // return: carried on beyond the stem's end, and a later round worked into it (a frame)
        // stands out from where it is drawn (as from a leaf, E4b)
        const tipX = spineTip(net, sp, nodeset);
        if (tipX.length && sp.stem.length) {
          const q = sp.stem[sp.stem.length - 1];
          const q0 = sp.stem.length > 1 ? sp.stem[sp.stem.length - 2] : sp.base;
          let dx = P[2 * q] - P[2 * q0], dy = P[2 * q + 1] - P[2 * q0 + 1];
          const dl = Math.hypot(dx, dy) || 1; dx /= dl; dy /= dl;
          let c = 0, wPrev = net.width[q];
          for (const x of tipX) {
            c += 0.5 * (wPrev + net.width[x]); wPrev = net.width[x];
            P[2 * x] = P[2 * q] + c * dx; P[2 * x + 1] = P[2 * q + 1] + c * dy; placed[x] = 1;
          }
          for (const x of [...sp.nodes, ...tipX]) if (inc[x] && x !== sp.base) { dev[x] = Math.sqrt(P[2 * x] * P[2 * x] + P[2 * x + 1] * P[2 * x + 1]) - R0; onLeaf.add(x); }
        }
        const k = leaves.index.get(sp);
        if (k !== undefined) {
          // a leaf: its frame, and its nodes' radial deviation (later rounds inherit it, E3)
          leafFrame.set(k, { o, u, v });
          for (const x of sp.nodes) if (inc[x]) { dev[x] = Math.sqrt(P[2 * x] * P[2 * x] + P[2 * x + 1] * P[2 * x + 1]) - R0; onLeaf.add(x); }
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

/** E4c: the cover's gap at the ring's base, either side of the stem (radians). */
const MID_GAP = Math.PI / 12;

/**
 * E4c (docs/blocking_research.md §15) a ring made in the middle of a round (`Space.mid`, notation
 * 3.13 N1) is a small closed chain loop on the round's course where its first chain is made, not a
 * new centre. The plain chains made just before it (its stem) run straight out from the node before
 * them along the radius through it, each its course rest length; the ring is a circle of its own
 * course length standing on the stem's end, its first chain there and the others round it in the
 * round's sense; its cover (the nodes of the round worked round it, `flatness/midring.ts`) stands
 * round the ring in working order, from beside the stem round the far side and back: a stitch over
 * the ring chain its leg is in (the stitches on one chain spread along it), its height out from the
 * ring; a picot half its chains beyond the stitch before it; any other node half that stitch's
 * height out, midway between its neighbours; none within MID_GAP of the stem. The chains made after
 * the cover run straight back to the next node of the round. The cover and stalk take no room on
 * the round's circle (network.ts `midRingStanding`): its foot chains do. Later rounds stand out
 * from where these nodes are drawn, as from a leaf (E4b).
 */
function midRingLayout(net: Network, s: Space, nodeset: Set<number>, sigma: number, R0: number, wCh: number,
  inc: Uint8Array, P: Float64Array, placed: Uint8Array, dev: Float64Array, onLeaf: Set<number>) {
  const g = net.graph, cg = net.course!;
  const ring = new Set<number>();
  for (const sp of g.spaces) if (sp.kind === 'ring') for (const c of sp.chains) ring.add(c);
  const plain = (i: number) => i >= 0 && i < g.nodes.length && g.nodes[i].round === s.round && g.nodes[i].type === 'ch' && !g.nodes[i].countsAs && !ring.has(i) && nodeset.has(i);
  const stem: number[] = [];
  for (let i = s.chains[0] - 1; plain(i); i--) stem.unshift(i);
  const foot = stem.length ? stem[0] - 1 : s.chains[0] - 1;
  const at = (i: number): [number, number] | null => (i >= 0 && placed[i] && !Number.isNaN(P[2 * i]) ? [P[2 * i], P[2 * i + 1]] : null);
  const A = at(foot) ?? (stem.length ? at(stem[0]) : null);
  if (!A) return;
  const rA = Math.hypot(A[0], A[1]);
  const d: [number, number] = rA > 1e-9 ? [A[0] / rA, A[1] / rA] : [1, 0];
  const put = (i: number, x: number, y: number) => {
    P[2 * i] = x; P[2 * i + 1] = y; placed[i] = 1;
    dev[i] = Math.hypot(x, y) - R0; onLeaf.add(i);
  };
  // the stem, out along the radius
  let cum = 0, prev = foot;
  for (const c of stem) { cum += courseRest(net, prev, c) ?? wCh; put(c, A[0] + cum * d[0], A[1] + cum * d[1]); prev = c; }
  cum += stem.length || at(foot) ? (courseRest(net, prev, s.chains[0]) ?? wCh) : 0;
  const B: [number, number] = [A[0] + cum * d[0], A[1] + cum * d[1]];
  // the ring standing on it
  const C = cg.C.get(cg.group[s.chains[0]]) ?? s.chains.length * wCh;
  const rr = C / TAU;
  const O: [number, number] = [B[0] + rr * d[0], B[1] + rr * d[1]];
  const phi0 = Math.atan2(-d[1], -d[0]);
  s.chains.forEach((c, j) => { if (inc[c]) put(c, O[0] + rr * Math.cos(phi0 + sigma * TAU * j / s.chains.length), O[1] + rr * Math.sin(phi0 + sigma * TAU * j / s.chains.length)); });
  // its cover round it
  const cover = (midRingCovers(g).get(s.id) ?? []).filter((i) => inc[i] && nodeset.has(i));
  // a stitch over the chain it is worked into, the stitches on one chain spread along it; the other
  // nodes midway between their neighbours (before the first: halfway from the stem; after the last:
  // halfway to it); none closer to the stem than MID_GAP
  const idx = new Map<number, number>();
  s.chains.forEach((c, j) => idx.set(c, j));
  const on = new Map<number, number[]>();
  const chainOf = new Map<number, number>();
  for (const i of cover) {
    if (!countsAsStitch(g.nodes[i])) continue;
    const j = net.anchors[i].find((a) => idx.has(a));
    if (j === undefined) continue;
    chainOf.set(i, idx.get(j)!);
    if (!on.has(j)) on.set(j, []);
    on.get(j)!.push(i);
  }
  const m = s.chains.length;
  const t = new Map<number, number>();
  for (const [j, ids] of on) ids.forEach((i, k) => t.set(i, (idx.get(j)! + (k + 0.5) / ids.length) / m));
  const known = cover.filter((i) => t.has(i));
  for (const i of cover) {
    if (t.has(i)) continue;
    const a = [...known].reverse().find((x) => x < i), b = known.find((x) => x > i);
    t.set(i, a !== undefined && b !== undefined ? 0.5 * (t.get(a)! + t.get(b)!) : a !== undefined ? 0.5 * (t.get(a)! + 1) : b !== undefined ? 0.5 * t.get(b)! : 0.5);
  }
  const g0 = MID_GAP / TAU;
  let hLast = 0;
  for (const i of cover) {
    const nd = g.nodes[i];
    let r: number;
    if (countsAsStitch(nd)) { hLast = net.height[i]; r = rr + hLast; }
    else if (nd.type === 'picot') r = rr + hLast + ((nd.chains ?? 3) * wCh) / 2;
    else r = rr + 0.5 * hLast;
    const psi = phi0 + sigma * TAU * Math.min(1 - g0, Math.max(g0, t.get(i)!));
    put(i, O[0] + r * Math.cos(psi), O[1] + r * Math.sin(psi));
  }
  // (2026-12-09) a picot between two cover stitches stands out from the midpoint of their tops by as
  // much as its course springs reach (a triangle on their gap), not by half its chains beyond them:
  // pinned where it is drawn, it holds the ring at its own size
  cover.forEach((i, q) => {
    if (g.nodes[i].type !== 'picot' || q === 0 || q + 1 >= cover.length) return;
    const a = cover[q - 1], b = cover[q + 1], A = at(a), Bq = at(b);
    if (!A || !Bq || !countsAsStitch(g.nodes[a]) || !countsAsStitch(g.nodes[b])) return;
    const L = Math.min(courseRest(net, a, i) ?? Infinity, courseRest(net, i, b) ?? Infinity);
    if (!Number.isFinite(L)) return;
    const mx = 0.5 * (A[0] + Bq[0]), my = 0.5 * (A[1] + Bq[1]);
    const half = 0.5 * Math.hypot(Bq[0] - A[0], Bq[1] - A[1]);
    const ux = mx - O[0], uy = my - O[1], u = Math.hypot(ux, uy);
    if (u < 1e-9) return;
    const hgt = Math.sqrt(Math.max(0, L * L - half * half));
    put(i, mx + (ux / u) * hgt, my + (uy / u) * hgt);
  });
  // the chains back down to the next node of the round
  const back: number[] = [];
  const end = cover.length ? cover[cover.length - 1] : s.chains[s.chains.length - 1];
  for (let i = end + 1; plain(i); i++) back.push(i);
  const E = at(end), F = at(back.length ? back[back.length - 1] + 1 : -1);
  if (back.length && E && F && nodeset.has(back[back.length - 1] + 1)) {
    const seq = [end, ...back, back[back.length - 1] + 1];
    const L: number[] = [0];
    for (let k = 1; k < seq.length; k++) L.push(L[k - 1] + (courseRest(net, seq[k - 1], seq[k]) ?? wCh));
    const tot = L[L.length - 1] || 1;
    back.forEach((c, k) => { const t = L[k + 1] / tot; put(c, E[0] + t * (F[0] - E[0]), E[1] + t * (F[1] - E[1])); });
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

// ---------------------------------------------------------------------------------------------
// E4b leaves (physics.md §7.1): a spine (N5) whose chains a later round works into on their other
// side (`{node, part: "base"}`, notation.md §3.13) is a leaf: its stem is the midrib, its return
// stitches the first side (+t in the spine frame), the stitches on the other side of its chains the
// second side (−t), mirrored.
// ---------------------------------------------------------------------------------------------
interface LeafFrame { o: [number, number]; u: [number, number]; v: [number, number] }
interface Leaves {
  /** leaf spines, by index */
  spine: Map<number, Spine>;
  index: Map<Spine, number>;
  /** stem and tip chain → its leaf */
  chain: Map<number, number>;
  /** return stitch → its leaf */
  ret: Map<number, number>;
  /** the stitch a leaf stands on (and a stitch of its round worked into that one) → the leaf */
  base: Map<number, number>;
}

function findLeaves(net: Network): Leaves {
  const g = net.graph;
  const owner = new Map<number, number>();
  net.spines.forEach((sp, k) => { for (const c of sp.stem) owner.set(c, k); for (const c of sp.tip) owner.set(c, k); });
  const out: Leaves = { spine: new Map(), index: new Map(), chain: new Map(), ret: new Map(), base: new Map() };
  if (!owner.size) return out;
  for (const nd of g.nodes) {
    for (const a of nd.into) {
      if (!('node' in a) || a.part !== 'base') continue;
      const k = owner.get(a.node);
      if (k !== undefined && nd.round > g.nodes[a.node].round) out.spine.set(k, net.spines[k]);
    }
  }
  for (const [k, sp] of out.spine) {
    out.index.set(sp, k);
    for (const c of sp.stem) out.chain.set(c, k);
    for (const c of sp.tip) out.chain.set(c, k);
    for (const r of sp.ret) out.ret.set(r, k);
    out.base.set(sp.base, k);
  }
  // a stitch of the leaf's round worked into the stitch it stands on (a spiral round closing on it)
  for (const nd of g.nodes) {
    if (out.chain.has(nd.id) || out.ret.has(nd.id) || out.base.has(nd.id)) continue;
    for (const a of nd.into) {
      const k = 'node' in a && !a.part ? out.base.get(a.node) : undefined;
      if (k !== undefined && out.spine.get(k)!.base !== nd.id && nd.round === g.nodes[out.spine.get(k)!.stem[0]].round) { out.base.set(nd.id, k); break; }
    }
  }
  return out;
}

/**
 * E4b course coordinate of a round that makes leaves: the leaves' own nodes (stem, tip, return
 * stitches) take no length of the round's circle, so the stitch after a leaf (`sc in next sp` closing
 * it) follows its base. The other nodes keep their course rest lengths (a missing spring, or a leaf
 * between: the mean of the two widths); a leaf node takes the coordinate of the node before it.
 * Rounds without a leaf keep the N1 coordinate.
 */
function leafCourse(net: Network, lv: Leaves, nodes: number[]): (i: number) => number {
  const cg = net.course!;
  const own = new Set<number>();
  for (const sp of lv.spine.values()) for (const x of sp.nodes) own.add(x);
  if (!nodes.some((i) => own.has(i))) return (i) => cg.u[i];
  const kept = nodes.filter((i) => !own.has(i));
  if (kept.length < 2) return (i) => cg.u[i];
  const step = (a: number, b: number) => (b === a + 1 ? courseRest(net, a, b) : undefined) ?? 0.5 * (net.width[a] + net.width[b]);
  const cum = [0];
  for (let k = 1; k < kept.length; k++) cum.push(cum[k - 1] + step(kept[k - 1], kept[k]));
  const total = cum[kept.length - 1] + step(kept[kept.length - 1], kept[0]);
  const u = new Map<number, number>();
  const u0 = cg.u[kept[0]];
  kept.forEach((i, k) => u.set(i, u0 + cum[k] / total));
  let last = u0;
  for (const i of nodes) { if (u.has(i)) last = u.get(i)!; else u.set(i, last); }
  return (i) => u.get(i) ?? cg.u[i];
}

/**
 * The leaf a node is worked into and, per anchor, the anchor's position and outward normal in the
 * leaf frame (s along the midrib, t sideways): the other side of a stem chain (0, −1); a tip chain
 * away from the last stem chain (+s for a straight tip); a return stitch away from the midrib
 * (0, sgn t). Null unless every leg goes into one leaf in one of these ways (and none into a space).
 */
function leafAnchors(g: Graph, lv: Leaves, i: number, frames: Map<number, LeafFrame>, P: Float64Array): { k: number; at: [number, number, number, number, number][] } | null {
  const nd = g.nodes[i];
  if (!nd.into.length) return null;
  let k = -1;
  const at: [number, number, number, number, number][] = [];
  for (const a of nd.into) {
    if (!('node' in a)) return null;
    const c = a.node;
    let kk: number | undefined, nx = 0, ny = 0, base = false;
    if (a.part === 'base' && (kk = lv.chain.get(c)) !== undefined) {
      const sp = lv.spine.get(kk)!;
      const [s, t] = sp.pos.get(c)!;
      if (sp.lean && c === sp.stem[sp.stem.length - 1]) { nx = sp.lean.sin; ny = -sp.lean.cos; }   // leaning in round the point (N17)
      else if (sp.stem.includes(c)) { nx = 0; ny = -1; } else {
        const [sq] = sp.pos.get(sp.stem[sp.stem.length - 1])!;
        const h = Math.sqrt((s - sq) * (s - sq) + t * t);
        if (h > 1e-9) { nx = (s - sq) / h; ny = t / h; } else { nx = 1; ny = 0; }
      }
    } else if ((kk = lv.ret.get(c)) !== undefined) {
      const sp = lv.spine.get(kk)!;
      const t = sp.pos.get(c)![1];
      if (sp.lean && sp.lean.r === c) { nx = sp.lean.sin; ny = sp.lean.cos; } else { nx = 0; ny = t < 0 ? -1 : 1; }
    } else if (!a.part && (kk = lv.base.get(c)) !== undefined) {
      nx = 0; ny = -1;   // the stitch the leaf stands on: beside it, on the second side
      base = true;
    } else return null;
    if (k >= 0 && kk !== k) return null;
    if (nd.round <= g.nodes[lv.spine.get(kk)!.stem[0]].round) return null;
    k = kk;
    let [s, t] = lv.spine.get(kk)!.pos.get(c) ?? [0, 0];
    if (base) {
      // where it is drawn, in the leaf frame
      const fr = frames.get(kk);
      if (!fr) return null;
      const dx = P[2 * c] - fr.o[0], dy = P[2 * c + 1] - fr.o[1];
      s = dx * fr.u[0] + dy * fr.u[1]; t = dx * fr.v[0] + dy * fr.v[1];
    }
    at.push([c, s, t, nx, ny]);
  }
  return { k, at };
}

/**
 * E4b for one round: every node worked into a leaf (leafAnchors) stands its height out from its
 * anchors along their outward normal, in the leaf frame (the mean over its legs); a run of consecutive
 * nodes worked into the same place (`3 sc in other side of next ch` at the tip) is fanned, its normals
 * turned by (j − (m − 1)/2)·Δ, Δ = min(w/h, π/m), from the second side towards the first. The round's
 * other non-chain nodes keep their radius but turn to the angle of the mean of their anchors in other
 * courses. A chain loop of the round (a chain space; its feet the course neighbours, cyclic) with a
 * foot so placed or turned is drawn straight, then, loop by loop, as a taut bump (E3a's length fit)
 * to the outside of the course (right of the working direction for σ = +1), its height halved (at most
 * 8 times, then 0) while it crosses another course segment of the round. All these nodes take the
 * radial deviation of where they are drawn and are *on a leaf* (later rounds stand out from them, E3).
 */
function leafRound(net: Network, lv: Leaves, frames: Map<number, LeafFrame>, nodes: number[], nodeset: Set<number>, key: number,
  R0: number, sigma: number, dev: Float64Array, P: Float64Array, placed: Uint8Array, wCh: number, onLeaf: Set<number>) {
  const g = net.graph;
  const nrm = new Map<number, [number, number]>();   // leaf-placed node → its outward normal (global)
  let q = 0;
  while (q < nodes.length) {
    const i = nodes[q];
    const la = leafAnchors(g, lv, i, frames, P);
    if (!la || !frames.has(la.k)) { q++; continue; }
    const sig = la.at.map((x) => x[0]).join(',');
    const run = [i];
    while (q + run.length < nodes.length) {
      const j = nodes[q + run.length];
      const lj = leafAnchors(g, lv, j, frames, P);
      if (!lj || lj.k !== la.k || lj.at.map((x) => x[0]).join(',') !== sig) break;
      run.push(j);
    }
    const { o, u, v } = frames.get(la.k)!;
    const m = run.length;
    run.forEach((x, jx) => {
      const h = net.height[x];
      const d = m > 1 ? Math.min(h > 0 ? net.width[x] / h : Math.PI / m, Math.PI / m) : 0;
      const a = (jx - (m - 1) / 2) * d;
      const ca = Math.cos(a), sa = Math.sin(a);
      let ls = 0, lt = 0, ns = 0, nt = 0;
      for (const [, s, t, nx, ny] of la.at) {
        const rx = ca * nx - sa * ny, ry = sa * nx + ca * ny;
        ls += s + h * rx; lt += t + h * ry; ns += rx; nt += ry;
      }
      ls /= la.at.length; lt /= la.at.length;
      P[2 * x] = o[0] + ls * u[0] + lt * v[0]; P[2 * x + 1] = o[1] + ls * u[1] + lt * v[1]; placed[x] = 1;
      const gx = ns * u[0] + nt * v[0], gy = ns * u[1] + nt * v[1], gn = Math.sqrt(gx * gx + gy * gy);
      nrm.set(x, gn > 1e-12 ? [gx / gn, gy / gn] : [u[0], u[1]]);
    });
    q += m;
  }
  if (!nrm.size) return;
  // the round's other stitches turn to the angle of what they are worked into (their circle's angle
  // is the round's course coordinate, which the leaves' edges no longer follow)
  const turned: number[] = [];
  for (const i of nodes) {
    if (nrm.has(i) || g.nodes[i].type === 'ch') continue;
    let ax = 0, ay = 0, k = 0;
    for (const a of net.anchors[i]) if (a < net.nNodes && placed[a] && !nodeset.has(a)) { ax += P[2 * a]; ay += P[2 * a + 1]; k++; }
    if (!k || ax * ax + ay * ay <= 1e-18) continue;
    const r = Math.sqrt(P[2 * i] * P[2 * i] + P[2 * i + 1] * P[2 * i + 1]), t = Math.atan2(ay, ax);
    P[2 * i] = r * Math.cos(t); P[2 * i + 1] = r * Math.sin(t);
    turned.push(i);
  }
  const radial = (x: number): [number, number] => {
    const r = Math.sqrt(P[2 * x] * P[2 * x] + P[2 * x + 1] * P[2 * x + 1]);
    return r > 1e-9 ? [P[2 * x] / r, P[2 * x + 1] / r] : [0, 0];
  };
  const moved = [...nrm.keys()];
  const turnedSet = new Set(turned);
  // the round's chain loops with a foot on a leaf (feet: the course neighbours, cyclic), first straight
  const pos = new Map<number, number>();
  nodes.forEach((x, k) => pos.set(x, k));
  const loops: { chains: number[]; a: number; b: number; ts: number[]; mx: number; my: number }[] = [];
  for (const sp of g.spaces) {
    if (sp.kind !== 'chsp' || sp.round !== key || !sp.chains.length || !sp.chains.every((c) => nodeset.has(c))) continue;
    const ka = pos.get(sp.chains[0])!, kb = pos.get(sp.chains[sp.chains.length - 1])!;
    if (kb - ka !== sp.chains.length - 1) continue;
    const a = nodes[(ka - 1 + nodes.length) % nodes.length], b = nodes[(kb + 1) % nodes.length];
    if (a === b || !placed[a] || !placed[b] || !(nrm.has(a) || nrm.has(b) || turnedSet.has(a) || turnedSet.has(b))) continue;
    const ax = P[2 * a], ay = P[2 * a + 1], dx = P[2 * b] - ax, dy = P[2 * b + 1] - ay;
    const L = Math.sqrt(dx * dx + dy * dy);
    let mx: number, my: number;
    if (L > 1e-9) { mx = (sigma * dy) / L; my = (-sigma * dx) / L; }   // the outside of the course
    else {
      const na = nrm.get(a) ?? radial(a), nb = nrm.get(b) ?? radial(b);
      const sx = na[0] + nb[0], sy = na[1] + nb[1], sn = Math.sqrt(sx * sx + sy * sy);
      [mx, my] = sn > 1e-9 ? [sx / sn, sy / sn] : radial(a);
    }
    const m = sp.chains.length;
    const ts = [0, ...sp.chains.map((_, k) => (k + 0.5) / m), 1];
    loops.push({ chains: sp.chains, a, b, ts, mx, my });
  }
  const hang = (lp: typeof loops[number], B: number) => {
    const ax = P[2 * lp.a], ay = P[2 * lp.a + 1], dx = P[2 * lp.b] - ax, dy = P[2 * lp.b + 1] - ay;
    lp.chains.forEach((c, k) => {
      const t = lp.ts[k + 1], f = B * Math.sin(Math.PI * t);
      P[2 * c] = ax + dx * t + f * lp.mx; P[2 * c + 1] = ay + dy * t + f * lp.my; placed[c] = 1;
    });
  };
  for (const lp of loops) { hang(lp, 0); moved.push(...lp.chains); }
  // then each standing as a taut bump (E3a's length fit), lowered (halved, at most 8 times, then
  // straight) while it crosses another course segment of the round
  const arm = new Set<number>();
  for (const sp of net.spines) for (const x of sp.pos.keys()) arm.add(x);
  for (const pl of net.pointedLoops) for (const x of pl.pos.keys()) arm.add(x);
  const course = nodes.filter((x) => !arm.has(x) && placed[x]);
  const crosses = (lp: typeof loops[number]) => {
    const mine = [lp.a, ...lp.chains, lp.b];
    const own = new Set(mine);
    for (let k = 0; k < course.length; k++) {
      const c = course[k], d = course[(k + 1) % course.length];
      if (own.has(c) && own.has(d)) continue;
      for (let j = 0; j + 1 < mine.length; j++) {
        const e = mine[j], f = mine[j + 1];
        if (c === e || c === f || d === e || d === f) continue;
        if (segCross(P[2 * e], P[2 * e + 1], P[2 * f], P[2 * f + 1], P[2 * c], P[2 * c + 1], P[2 * d], P[2 * d + 1])) return true;
      }
    }
    return false;
  };
  for (const lp of loops) {
    const ax = P[2 * lp.a], ay = P[2 * lp.a + 1], dx = P[2 * lp.b] - ax, dy = P[2 * lp.b + 1] - ay;
    const seq = [lp.a, ...lp.chains, lp.b];
    let B = fitBump(restOf(net, seq, wCh), (B) => {
      let s = 0, px = ax, py = ay;
      for (let k = 1; k < lp.ts.length; k++) {
        const t = lp.ts[k], f = B * Math.sin(Math.PI * t);
        const x = ax + dx * t + f * lp.mx, y = ay + dy * t + f * lp.my;
        s += Math.sqrt((x - px) * (x - px) + (y - py) * (y - py));
        px = x; py = y;
      }
      return s;
    });
    for (let it = 0; it <= 8 && B > 0; it++) {
      hang(lp, B);
      if (!crosses(lp)) break;
      B = it < 8 ? B / 2 : 0;
      if (B === 0) hang(lp, 0);
    }
  }
  for (const x of moved) { dev[x] = Math.sqrt(P[2 * x] * P[2 * x] + P[2 * x + 1] * P[2 * x + 1]) - R0; onLeaf.add(x); }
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
/** E5 size limit: a larger rows piece without an outline is left unplaced (no reference blocking). */
export const GEODESIC_MAX_NODES = 1500;

/**
 * E5 (physics.md §7.1): a piece of rows with no outline is drawn by classical multidimensional
 * scaling of its geodesic distances — shortest paths along its course, wale and shear springs, by
 * rest length — the 2D layout whose distances best match them (a flat piece's geodesics are its
 * plane distances). The top two eigenvectors of B = −½ J D² J by 200 steps of subspace iteration from
 * a fixed start (Gram–Schmidt each step), scaled by √λ; then turned so the first node lies at
 * 225° from the centroid and mirrored so the last lies at y ≥ 0. Arithmetic only (no trig).
 */
function geodesicLayout(net: Network, inc: Uint8Array, P: Float64Array, placed: Uint8Array) {
  const n = net.nNodes;
  const ids: number[] = [];
  for (let i = 0; i < n; i++) if (inc[i]) ids.push(i);
  const m = ids.length;
  if (m < 3 || m > GEODESIC_MAX_NODES) return;
  const at = new Int32Array(n).fill(-1);
  ids.forEach((i, k) => { at[i] = k; });
  const adj: [number, number][][] = ids.map(() => []);
  for (let q = 0; q < net.m; q++) {
    const t = net.kind[q];
    if (t !== 0 && t !== 1 && t !== 2) continue;   // course, wale, shear
    const a = net.I[q], b = net.J[q];
    if (a >= n || b >= n || at[a] < 0 || at[b] < 0 || !(net.L[q] > 0)) continue;
    adj[at[a]].push([at[b], net.L[q]]);
    adj[at[b]].push([at[a], net.L[q]]);
  }
  // all-pairs shortest paths (Dijkstra, binary heap)
  const D2 = new Float64Array(m * m);
  const dist = new Float64Array(m);
  const heapD: number[] = [], heapV: number[] = [];
  const push = (d: number, v: number) => {
    heapD.push(d); heapV.push(v);
    let k = heapD.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (heapD[p] < heapD[k] || (heapD[p] === heapD[k] && heapV[p] <= heapV[k])) break;
      [heapD[p], heapD[k]] = [heapD[k], heapD[p]]; [heapV[p], heapV[k]] = [heapV[k], heapV[p]]; k = p;
    }
  };
  const pop = (): [number, number] => {
    const d = heapD[0], v = heapV[0];
    const ld = heapD.pop()!, lv = heapV.pop()!;
    if (heapD.length) {
      heapD[0] = ld; heapV[0] = lv;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let s = k;
        if (l < heapD.length && (heapD[l] < heapD[s] || (heapD[l] === heapD[s] && heapV[l] < heapV[s]))) s = l;
        if (r < heapD.length && (heapD[r] < heapD[s] || (heapD[r] === heapD[s] && heapV[r] < heapV[s]))) s = r;
        if (s === k) break;
        [heapD[s], heapD[k]] = [heapD[k], heapD[s]]; [heapV[s], heapV[k]] = [heapV[k], heapV[s]]; k = s;
      }
    }
    return [d, v];
  };
  for (let src = 0; src < m; src++) {
    dist.fill(Infinity);
    dist[src] = 0;
    push(0, src);
    while (heapD.length) {
      const [d, v] = pop();
      if (d > dist[v]) continue;
      for (const [u, L] of adj[v]) {
        const nd = d + L;
        if (nd < dist[u]) { dist[u] = nd; push(nd, u); }
      }
    }
    for (let k = 0; k < m; k++) {
      if (!Number.isFinite(dist[k])) return;   // not connected: leave it unplaced
      D2[src * m + k] = dist[k] * dist[k];
    }
  }
  // B = −½ J D² J
  const rowMean = new Float64Array(m);
  let all = 0;
  for (let a = 0; a < m; a++) { let t = 0; for (let b = 0; b < m; b++) t += D2[a * m + b]; rowMean[a] = t / m; all += t; }
  all /= m * m;
  const B = new Float64Array(m * m);
  for (let a = 0; a < m; a++) for (let b = 0; b < m; b++) B[a * m + b] = -0.5 * (D2[a * m + b] - rowMean[a] - rowMean[b] + all);
  // subspace iteration for the top two eigenvectors
  let v1: Float64Array = Float64Array.from({ length: m }, (_, i) => ((i * 7919) % 101) / 101 - 0.5);
  let v2: Float64Array = Float64Array.from({ length: m }, (_, i) => ((i * 104729) % 103) / 103 - 0.5);
  const mul = (v: Float64Array) => {
    const o = new Float64Array(m);
    for (let a = 0; a < m; a++) { let t = 0; for (let b = 0; b < m; b++) t += B[a * m + b] * v[b]; o[a] = t; }
    return o;
  };
  const dot = (x: Float64Array, y: Float64Array) => { let t = 0; for (let k = 0; k < m; k++) t += x[k] * y[k]; return t; };
  const unit = (x: Float64Array) => { const r = Math.sqrt(dot(x, x)); for (let k = 0; k < m; k++) x[k] /= r; return x; };
  for (let it = 0; it < 200; it++) {
    const w1 = unit(mul(v1));
    const w2 = mul(v2);
    const c = dot(w1, w2);
    for (let k = 0; k < m; k++) w2[k] -= c * w1[k];
    v1 = w1; v2 = unit(w2);
  }
  const l1 = dot(v1, mul(v1)), l2 = dot(v2, mul(v2));
  if (!(l1 > 0 && l2 > 0)) return;
  const s1 = Math.sqrt(l1), s2 = Math.sqrt(l2);
  const X = new Float64Array(m), Y = new Float64Array(m);
  for (let k = 0; k < m; k++) { X[k] = s1 * v1[k]; Y[k] = s2 * v2[k]; }
  // turn: the first node at 225°; mirror: the last at y ≥ 0
  const r0 = Math.sqrt(X[0] * X[0] + Y[0] * Y[0]);
  let cs = 1, sn = 0;
  if (r0 > 0) {
    const ux = X[0] / r0, uy = Y[0] / r0, t = -Math.SQRT1_2;
    cs = ux * t + uy * t; sn = ux * t - uy * t;
  }
  for (let k = 0; k < m; k++) { const x = X[k], y = Y[k]; X[k] = cs * x - sn * y; Y[k] = sn * x + cs * y; }
  const flip = Y[m - 1] < 0 ? -1 : 1;
  ids.forEach((i, k) => { P[2 * i] = X[k]; P[2 * i + 1] = flip * Y[k]; placed[i] = 1; });
}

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
      // anchors of earlier rounds only: a stitch worked into one of its own round (`sc in last dc`
      // closing a picot cluster) sits on that round's circle, not outside it
      const A = net.anchors[i].filter((a) => a < n && !Number.isNaN(P[2 * a]) && g.nodes[a].round !== g.nodes[i].round);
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
  /** (7.9) a shawl: its pins stand at `targets` as they are; the first `points` of them hold it out, the others are row ends on the wire along the long edge */
  shawl?: { points: number; pointed: boolean; each: number };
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

/** Directions tried round a boundary candidate, and how many in a row (1° each) must be free of fabric for it to be on the edge. */
const SEEN_DIRECTIONS = 360, SEEN_MIN = 30;

/**
 * The nodes that can be seen from outside the piece: some angle of at least SEEN_MIN degrees at the
 * node is crossed by no course or wale of the layout, however far out (crolab.embedding.seen_from_outside).
 * An edge stitch sees at least a notch's width (measured: 40° and more, a straight side 180°), a stitch
 * with fabric all round it at most a row end's slit (almost always 0°).
 */
export function seenFromOutside(net: Network, P: ArrayLike<number>, nodes: number[]): number[] {
  const n = net.nNodes, K = SEEN_DIRECTIONS;
  const segs: number[] = [];
  for (let s = 0; s < net.m; s++) {
    const a = net.I[s], b = net.J[s];
    if ((net.kind[s] === COURSE || net.kind[s] === WALE) && a < n && b < n && !Number.isNaN(P[2 * a]) && !Number.isNaN(P[2 * b])) segs.push(a, b);
  }
  const th = new Float64Array(n), bin = new Int32Array(n), d = new Int32Array(K + 1);
  return nodes.filter((p) => {
    for (let i = 0; i < n; i++) {
      const x = P[2 * i] - P[2 * p], y = P[2 * i + 1] - P[2 * p + 1];
      if (Number.isNaN(x) || x * x + y * y < 1e-12) { bin[i] = -1; continue; }
      th[i] = Math.atan2(y, x);
      // the directions lie 0.37° off the whole degrees, away from the angles symmetric layouts repeat
      bin[i] = Math.max(0, Math.ceil(((th[i] + Math.PI) / TAU) * K - 0.37));
    }
    d.fill(0);
    for (let q = 0; q < segs.length; q += 2) {
      let u = bin[segs[q]], v = bin[segs[q + 1]];
      if (u < 0 || v < 0 || u === v) continue;
      if (u > v) { const t = u; u = v; v = t; }
      // a segment through the node itself hides neither side
      const w = Math.abs(th[segs[q]] - th[segs[q + 1]]);
      if (Math.abs(w - Math.PI) < 1e-6) continue;
      if (w < Math.PI) { d[u]++; d[v]--; } else { d[0]++; d[u]--; d[v]++; d[K]--; }
    }
    let c = 0, run = 0, best = 0, lead = -1;
    for (let k = 0; k < K; k++) {
      c += d[k];
      if (c === 0) { run++; best = Math.max(best, run); } else { if (lead < 0) lead = k; run = 0; }
    }
    return lead < 0 || Math.max(best, run + lead) >= SEEN_MIN;
  });
}

/**
 * (2026-12-22) The scallops along the side of a row piece worked crosswise: a row starts with at least
 * FAN_ON_LOOP counting stitches, and as many as its chains or more, over the chain loop that ended the row
 * below, and nothing is worked into them. Their stitches, the loop's chains and the chains the row turns up
 * beside them. None in a corner-to-corner piece, whose tile loops are the tiles' own sides.
 * Port: crolab.embedding.side_scallops.
 */
export function sideScallops(net: Network): { stitches: number[]; loop: number[]; turn: number[] }[] {
  const g = net.graph, n = net.nNodes, used = new Set<number>(), out: { stitches: number[]; loop: number[]; turn: number[] }[] = [];
  if (net.c2c) return out;
  for (let i = 0; i < n; i++) if (countsAsStitch(g.nodes[i])) for (const a of g.nodes[i].into) if ('node' in a && !a.part) used.add(a.node);
  g.rounds.forEach((R, r) => {
    if (r < 1 || R.kind !== 'row' || g.rounds[r - 1].kind !== 'row' || R.first < 0) return;
    const c = g.rounds[r - 1].last, m: number[] = [], turn: number[] = [];
    let loop: number[] = [];
    for (let i = R.first; i <= R.last; i++) {
      if (!countsAsStitch(g.nodes[i])) { if (!m.length) turn.push(i); continue; }
      const a = g.nodes[i].into[0], sp = a && 'space' in a ? g.spaces[a.space] : undefined;
      if (!sp || sp.kind !== 'chsp' || !sp.chains.includes(c)) break;
      loop = sp.chains; m.push(i);
    }
    if (m.length >= FAN_ON_LOOP && m.length >= loop.length && !m.some((i) => used.has(i))) out.push({ stitches: m, loop, turn });
  });
  return out;
}

/**
 * The edge: the outermost node per angular sector (the chains under a side scallop's stitches
 * left out: a blocker pins the stitches on top, and in the solve the filled loop turns about its foot), without those that have fabric all round them
 * (`seenFromOutside`): on the far side of a long piece a sector can be narrower than a stitch, miss the
 * edge and find an inner one (crolab.embedding.boundary_nodes).
 */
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
  const best = new Map<number, [number, number]>(), under = new Set(sideScallops(net).flatMap((q) => [...q.loop, ...q.turn]));
  for (let i = 0; i < n; i++) {
    if (Number.isNaN(P[2 * i]) || under.has(i)) continue;
    const dx = P[2 * i] - cx, dy = P[2 * i + 1] - cy;
    const r = Math.sqrt(dx * dx + dy * dy);
    if (r <= 1e-9) continue;
    const th = Math.atan2(dy, dx);
    // (ties by rounding, as either side of a corner of a piece about its own centre: the first)
    const b = Math.min(bins - 1, Math.floor(((th + Math.PI) / TAU) * bins + 1e-9));
    const cur = best.get(b);
    if (!cur || r > cur[0] + 1e-6) best.set(b, [r, i]);
  }
  return seenFromOutside(net, P, [...best.keys()].sort((a, b) => a - b).map((b) => best.get(b)![1]));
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
  const found = repeatsOf(net, seq);
  if (found > 1) return { seq, n: found };
  // round 9: a round that opens with its repeat's own slip stitch (`*sl st in next sp, ch 5, …* x11`,
  // fastened off without a join) loses that stitch as travel, and its length is no longer a multiple
  // of the repeat: count the round again with its opening slip stitches
  const lead: number[] = [];
  for (const i of roundNodeIds(g, last)) { if (!trav.has(i) || g.nodes[i].type !== 'slst') break; if (!Number.isNaN(P[2 * i])) lead.push(i); }
  if (lead.length) {
    const seq2 = [...lead, ...seq];
    const n2 = repeatsOf(net, seq2);
    if (n2 > 1) return { seq: seq2, n: n2 };
  }
  return { seq, n: 1 };
}

function repeatsOf(net: Network, seq: number[]): number {
  const g = net.graph;
  const sig: string[] = [];
  let prev: string | null = null;
  const legsOf = (j: number) => (g.nodes[j]?.into ?? []).map((a) => ('space' in a ? 'S' : a.part === 'base' ? 'B' : 'N')).join('');
  // a piece with leaves (E4b): a stitch in a chain space also records how the space's two feet are
  // worked (up a leaf's second side, B; down its first, N), so fans along a leaf and between leaves differ
  const leafy = findLeaves(net).spine.size > 0;
  for (const i of seq) {
    const nd = g.nodes[i];
    const a0 = nd.into[0];
    const f = a0 === undefined ? null : 'space' in a0 ? `s${a0.space}` : `n${a0.node}`;
    let legs = legsOf(i);
    if (leafy && a0 !== undefined && 'space' in a0) {
      const ch = g.spaces[a0.space].chains;
      if (ch.length) legs += `(${legsOf(ch[0] - 1)},${legsOf(ch[ch.length - 1] + 1)})`;
    }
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
  return nBest;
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
  /** fan contact stiffness, relative to a course spring of the pair's widths (physics.md §7.3) */
  order_stiffness: number;
  /** ring contact stiffness (N9), relative to a course spring per mm of the pair's mean ring diameter */
  ring_stiffness: number;
  /** a repeat's other points within this fraction of its outermost one's radius are pinned too */
  pin_twin: number;
  /** N29: a judged round waves in the plane when its outline is this much longer than its reference shape's (isoperimetric quotient) */
  wave_tol: number;
}

export function blockingConfig(config: SimConfig = defaultConfig): BlockingConfig {
  const b = (config as unknown as { blocking?: Partial<BlockingConfig> }).blocking ?? {};
  return {
    pin_spacing: b.pin_spacing ?? 25, pin_point_band: b.pin_point_band ?? 0.35, smooth_relief: b.smooth_relief ?? 0.04,
    deep_relief: b.deep_relief ?? 0.35, boundary_bins: b.boundary_bins ?? 1440,
    s_min: b.s_min ?? 0.85, s_max: b.s_max ?? 1.35, compression_tol: b.compression_tol ?? 0.10, t1: b.t1 ?? 0.10, t2: b.t2 ?? 0.20,
    fold_tol: b.fold_tol ?? 0.20, search_steps: b.search_steps ?? 6, gtol: b.gtol ?? 1e-5,
    taut_strain: b.taut_strain ?? 0.02, order_stiffness: b.order_stiffness ?? 10,
    ring_stiffness: b.ring_stiffness ?? 50, pin_twin: b.pin_twin ?? 0.02,
    wave_tol: b.wave_tol ?? 0.05,
  };
}

/**
 * Where a side scallop is pinned: its stitch furthest from the loop's foot (the node the loop's first chain
 * comes from), ties the first. Port: crolab.embedding.scallop_tips.
 */
export function scallopTips(net: Network, P: ArrayLike<number>): number[] {
  return sideScallops(net).map(({ stitches, loop }) => {
    const f = loop[0] - 1;
    let tip = -1, far = -1;
    for (const i of stitches) { const d = Math.sqrt((P[2 * i] - P[2 * f]) ** 2 + (P[2 * i + 1] - P[2 * f + 1]) ** 2); if (d > far + 1e-9) { far = d; tip = i; } }
    return tip;
  }).filter((i) => i >= 0);
}

/** Twin points are pinned only on an edge of at most this many repeats (round 8b): with more, every repeat's point is already a pin. */
export const TWIN_MAX_REPEATS = 24;

/**
 * Pins of a smooth edge of solid fabric worked over chain loops (N33: some of its stitches stand on a loop's chains,
 * some on the stitches between), about `want` of them: every one on the like stitch of the edge's repeat, a stitch with a
 * stitch under it and the same edge to either side, every whole number of repeats. Spaced evenly without
 * regard to the repeat they meet it at a new place each time, and an edge too full for its size bends in lobes as
 * unlike as the places. Empty when no such pins come within a third of `want` (then: evenly spaced).
 * Port: crolab.embedding.loop_edge_pins.
 */
export function loopEdgePins(net: Network, seq: number[], want: number): number[] {
  const g = net.graph, L = seq.length, borne = net.borne;
  if (!borne || !seq.every((i) => countsAsStitch(g.nodes[i]) && net.anchors[i].length)) return [];
  const on = seq.map((i) => net.anchors[i].some((a) => borne[a] === 1));
  if (!on.some((x) => x) || on.every((x) => x)) return [];
  const sig = seq.map((i, k) => `${g.nodes[i].countsAs ?? g.nodes[i].type}${on[k] ? 'c' : ''}${net.anchors[i].length}`);
  let n = L;
  while (n > 1 && (L % n || sig.some((x, k) => x !== sig[(k + L / n) % L]))) n--;
  let m = 0;
  for (let d = 8; d <= Math.min(n, 64); d++) if (n % d === 0 && 3 * Math.max(d, want) <= 4 * Math.min(d, want) && (!m || Math.abs(d - want) <= Math.abs(m - want))) m = d;
  if (!m) return [];
  const p = L / n;
  for (let j = 0; j < p; j++) {
    if (on[j]) continue;
    let even = true;
    for (let k = 1; even && 2 * k <= p; k++) even = sig[(j + k) % L] === sig[(j - k + L) % L];
    if (even) return Array.from({ length: m }, (_, q) => seq[j + (q * L) / m]);
  }
  return [];
}

/** The pins a blocker would put in (crolab.embedding.select_pins; physics.md §7.2). */
export function selectPins(net: Network, emb: Embedding, mode: PinMode = 'auto', config: SimConfig = defaultConfig): Pins {
  const cfg = blockingConfig(config);
  if (net.shawl) {
    let last = net.graph.rounds.length - 1;
    while (last > 0 && Number.isNaN(emb.P[2 * net.graph.rounds[last].last])) last--;
    if (last > 0) {
      const { nodes, targets, points, pointed, each } = shawlPins(net.shawl, { g: net.graph, w: net.width, h: net.height, counting: net.graph.nodes.map(countsAsStitch) }, last, cfg.pin_spacing);
      return { nodes, targets, shawl: { points, pointed, each }, centre: emb.centre, repeats: 0, symmetric: true, valleys: false, boundary: nodes, groups: [[nodes, 0]] };
    }
  }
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
  if (emb.kind === 'circle' && mode !== 'every') {
    // an outer round worked only into rings made mid-round (`sc in 2nd picot of next ring`, E4c) is
    // pinned at those joins, as a frame round at its spine tips: the joins are where a blocker pins
    // (pulling each ring out on its stem), not the chain bars between them
    const onRing = new Set<number>();
    for (const [sid, cov] of midRingCovers(net.graph)) { for (const x of cov) onRing.add(x); for (const x of net.graph.spaces[sid].chains) onRing.add(x); }
    const st = B.filter((i) => net.graph.nodes[i].type !== 'ch' && net.graph.nodes[i].type !== 'slst');
    if (onRing.size && st.length >= 3 && st.every((i) => net.anchors[i].some((a) => onRing.has(a)))) {
      const d = wrapAngle(ang(st[1]) - ang(st[0]));
      const sgn = d < 0 ? -1 : 1;
      // (2026-12-09) at the picots the joins are worked into, on the rings themselves: the join
      // stitches follow on their short wales, and the ring's pins move together (blockflat
      // ringPinAnchors) — the outer round's circle is drawn beyond the rings, not where they hold it
      const into = st.map((i) => net.anchors[i].find((a) => onRing.has(a))!);
      groups.push([into.every((a) => a !== undefined && !Number.isNaN(P[2 * a])) ? into : st, sgn]);
      repeats = st.length; sym = true; done = true;
      // … and at the rings' other picots, which a blocker pins out round each ring (the k-th picot
      // of every ring together, when the rings are as many as the joins and alike)
      const held = new Set(st.flatMap((i) => net.anchors[i]));
      const per = [...midRingCovers(net.graph).values()].map((cov) => cov.filter((v) => net.graph.nodes[v].type === 'picot' && !held.has(v) && !Number.isNaN(P[2 * v])));
      if (per.length === st.length && per.every((x) => x.length === per[0].length)) {
        for (let k = 0; k < per[0].length; k++) groups.push([per.map((x) => x[k]), sgn]);
      }
    }
  }
  if (done) { /* pinned at the joins */ } else if (mode === 'every' && relief >= smooth) {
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
      // (not on a ring made mid-round: those rings are pinned by the mid-ring rule above)
      const ringCover = new Set<number>([...midRingCovers(net.graph).values()].flat());
      // twin points (2026-12-09): the repeat's other points as far out (within pin_twin), as the two
      // picots of a fan, are pinned too — one of a mirror pair alone pulls the piece lopsided (not the
      // tips of chain loops: tension-only, pinned all at once they hold the rounds below out)
      for (const k of extrema(meanR, eps, true).sort((a, b) => a - b)) {
        // (round 8b) a point of its own: between it and the repeat's point the edge dips at least a
        // third of the way to the valley (not a bump on one wavy scallop)
        const dip = (() => { let lo = Infinity; const [a, b] = k < jp ? [k, jp] : [jp, k]; for (let q = a; q <= b; q++) lo = Math.min(lo, meanR[q]); let lo2 = Infinity; for (let q = b; q <= a + p; q++) lo2 = Math.min(lo2, meanR[q % p]); return Math.max(lo, lo2); })();
        // … and far enough from it to take a pin of its own (a blocker pins a picot edge's points, not
        // every picot of a small repeat): at least 2 sc widths apart; and not on an edge of many repeats, already pinned at every one (TWIN_MAX_REPEATS)
        const gap = Math.hypot(P[2 * seq[k]] - P[2 * seq[jp]], P[2 * seq[k] + 1] - P[2 * seq[jp] + 1]);
        const deepDip = meanR[jp] - dip >= (meanR[jp] - meanR[jv]) / 3 && gap >= 2 * net.params.stitches.sc.width && n <= TWIN_MAX_REPEATS;
        // as far out: within pin_twin of the point, or within the point band of the repeat's relief
        // (the three picots of a scallop, the middle one a little further out)
        const far = meanR[k] >= meanR[jp] * (1 - cfg.pin_twin) || meanR[jp] - meanR[k] <= band * (meanR[jp] - meanR[jv]);
        if (k !== jp && deepDip && net.graph.nodes[seq[k]]?.type !== 'ch' && !ringCover.has(seq[k]) && far) groups.push([Array.from({ length: n }, (_, q) => seq[k + q * p]), sgn]);
      }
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
  if (!done && emb.kind === 'circle') {
    // a frame (N21): an outer round worked only into the tips of spines is pinned at those stitches
    const arm = new Set<number>();
    for (const sp of net.spines) {
      for (const x of sp.pos.keys()) arm.add(x);
      if (sp.stem.length && sp.ret.length) for (let x = sp.stem[sp.stem.length - 1] + 1; x < sp.ret[0]; x++) arm.add(x);
    }
    const st = B.filter((i) => net.graph.nodes[i].type !== 'ch' && net.graph.nodes[i].type !== 'slst');
    if (arm.size && st.length >= 3 && st.every((i) => net.anchors[i].some((a) => arm.has(a)))) {
      const d = wrapAngle(ang(st[1]) - ang(st[0]));
      groups.push([st, d < 0 ? -1 : 1]);
      repeats = st.length; sym = true; done = true;
    }
  }
  if (!done) {
    const rbar = mean(rr);
    const npins = Math.trunc(Math.min(64, Math.max(8, Math.floor((TAU * rbar) / spacing + 0.5))));
    const inOrder = emb.kind === 'circle' ? loopEdgePins(net, B.filter((i) => net.graph.nodes[i].type !== 'slst').sort((a, b) => a - b), npins) : [];
    if (inOrder.length) {
      sym = true;
      groups.push([inOrder, wrapAngle(ang(inOrder[1]) - ang(inOrder[0])) < 0 ? -1 : 1]);
    } else {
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
  }
  // (2026-12-09) the last row of a row piece with nothing after it (an edging): a blocker pins the
  // tip of every scallop or point, when the row's relief is at least half a stitch high
  const o = net.outline;
  const nR = net.graph.rounds.length;
  if (emb.kind !== 'circle' && o && nR && o.roundKind[nR - 1] === 'row') {
    const R = net.graph.rounds[nR - 1];
    const ids: number[] = [];
    for (let i = R.first; i >= 0 && i <= R.last && i < net.nNodes; i++) if (o.has[i] && !Number.isNaN(P[2 * i]) && !(o.rise && Number.isNaN(o.rise[i])) && net.graph.nodes[i].type !== 'slst') ids.push(i);
    const st = ids.filter((i) => countsAsStitch(net.graph.nodes[i]));
    if (ids.length >= 3 && st.length) {
      // (N41) in a mitred frame the row runs round all four sides: its height is how far out from its side it stands
      const y = ids.map((i) => (o.rise ? o.rise[i] : P[2 * i + 1]));
      const ymax = Math.max(...y), ymin = Math.min(...y);
      const hm = mean(st.map((i) => net.height[i]));
      if (ymax - ymin >= 0.5 * hm) {
        // one pin per run of the row standing in the upper half of its relief: at the run's highest
        // node (the middle one of a level top)
        const mid = ymin + 0.5 * (ymax - ymin), tol = 0.02 * hm;
        const tips: number[] = [];
        for (let k = 0; k < ids.length; ) {
          if (y[k] < mid) { k++; continue; }
          let e = k; while (e + 1 < ids.length && y[e + 1] >= mid) e++;
          let top = -Infinity; for (let q = k; q <= e; q++) top = Math.max(top, y[q]);
          const at: number[] = []; for (let q = k; q <= e; q++) if (y[q] >= top - tol) at.push(q);
          if (!o.mitre?.some((i) => i >= ids[k] && i <= ids[e])) tips.push(ids[at[(at.length - 1) >> 1]]);
          k = e + 1;
        }
        // (N41) a frame is pinned at its scallops, its corners and the strip's two ends, which are sewn, and not where
        // its edge is furthest from the middle, which on a rectangle is each scallop's flank nearer the corner
        if (o.rise && tips.length >= 2) {
          const pts = [st[0], ...(o.mitre ?? []), ...seenFromOutside(net, P, tips), st[st.length - 1]];
          groups.splice(0, groups.length, [[...new Set(pts)].sort((a, b) => a - b), 0]);
          repeats = groups[0][0].length; sym = false; useValleys = false;
        } else if (tips.length >= 2) {
          // (N47) … nor on a ring's own chain, with the stitches worked into the ring all round it
          const seen = seenFromOutside(net, P, tips);
          if (seen.length >= 2) groups.push([seen, 0]);
        }
      }
    }
  }
  // (2026-12-22) … and of every scallop of an edging worked crosswise (`scallopTips`)
  if (emb.kind !== 'circle' && o) {
    const tips = scallopTips(net, P);
    if (tips.length >= 2) groups.push([tips, 0]);
  }
  const nodes: number[] = [];
  for (const [ids] of groups) for (const i of ids) if (!nodes.includes(i)) nodes.push(i);
  if (emb.kind !== 'circle' && roundOutline(net) && net.outline) {
    // N37: a corner of two equally far stitches is held at its middle: by the one between them (a picot), else by
    // both. By the first alone, every corner is held on the same side and the piece twists
    const rad = (i: number) => Math.hypot(P[2 * i] - cx, P[2 * i + 1] - cy), far = mean(rr), R = net.graph.rounds[nR - 1], twins: number[] = [];
    const twin = (i: number, j: number) => j >= R.first && j <= R.last && j < net.nNodes && Math.abs(rad(j) - rad(i)) < 1e-6 && !nodes.includes(j);
    for (const g of groups) for (let k = 0; k < g[0].length; k++) {
      const i = g[0][k];
      if (!(rad(i) > far)) continue;
      const near = [i - 1, i + 1].filter((j) => twin(i, j)), over = [i - 1, i + 1].filter((j) => twin(i, 2 * j - i));
      if (near.length) twins.push(...near.filter((j) => !twins.includes(j)));
      else if (over.length === 1 && !nodes.includes(over[0])) { g[0][k] = over[0]; nodes[nodes.indexOf(i)] = over[0]; }
    }
    if (twins.length) { groups.push([twins, 0]); nodes.push(...twins); }
  }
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
      const here: number[] = [];
      let lastS = 0;
      for (let d = 1; d < path.length - 1; d++) {
        if (seg[d] - lastS >= spacing && total - seg[d] >= spacing / 2) { here.push(B[path[d]]); lastS = seg[d]; }
      }
      // N37: as many as that walk sets on average (a pin stands in a stitch, half a stitch past its spacing),
      // spread evenly between the two pins
      if (roundOutline(net)) {
        here.length = 0;
        const m = Math.floor((total - spacing / 2) / (spacing + (0.5 * total) / steps));
        for (let j = 1, d = 1; j <= m; j++) {
          const want = (total * j) / (m + 1);
          while (d + 1 < path.length - 1 && Math.abs(seg[d + 1] - want) < Math.abs(seg[d] - want) - 1e-6) d++;
          here.push(B[path[d]]);
        }
      }
      extra.push(...here);
    }
    const ex = extra.filter((i) => !nodes.includes(i));
    if (ex.length) { groups.push([ex, 0]); nodes.push(...ex); }
  }
  const pins: Pins = { nodes, targets: new Float64Array(0), centre: emb.centre, repeats, symmetric: sym, valleys: useValleys, boundary: B, groups };
  pins.targets = pinTargets(pins, P, emb.centre);
  return pins;
}

export { stitchNodes as embeddingStitchNodes };

/** Nodes of a spine's own round made between its last stem chain and its return that no spine
 * position covers (a turning chain left out of the stem, picots at the tip). */
function spineTip(net: Network, sp: Spine, nodeset: Set<number>): number[] {
  if (!sp.stem.length || !sp.ret.length) return [];
  const own = new Set(sp.nodes), out: number[] = [];
  for (let x = sp.stem[sp.stem.length - 1] + 1; x < sp.ret[0]; x++) if (nodeset.has(x) && !own.has(x) && !sp.pos.has(x)) out.push(x);
  return out;
}
