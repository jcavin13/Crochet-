/**
 * Where the arms start when the snowflake is blocked: the body pulled out by its arms, solved with
 * the spring model itself (docs/flatness_radius_note.md).
 *
 * The flatness rule hands each round on at r_k = ρ_k + ½·√(L² − d²) (a loop pulled into a V by one
 * stitch at its middle, on the arc 2πρ). For the snowflake template that was 6–17 % too large where
 * several stitches share a loop (double-pointed: `(2 dc, ch 2, 2 dc, ch 2, sc) in each ch-7`) and too
 * small where a loop under an arm is pulled to a point; closed-form corrections of it either
 * over-stretched some designs or left others slack (the table in the note). The honest answer is
 * the equilibrium of the same network the 3D view blocks:
 *
 *  * the pattern with a picot standing in for each arm (`(sc, picot, sc) in next sp`: the same
 *    stitches in the same places) is grown flat on the table (core/sim, table mode, loose tolerance);
 *  * the valley bridges are left out (they are sized from the result);
 *  * every stitch of the arm round worked into the body is pulled outwards (along its direction from
 *    the centre in the grown piece) with the force
 *    a pinned arm pulls with: a chain at block stretch (k_course · s_ch · (block_stretch − 1));
 *  * the in-plane equilibrium (L-BFGS) gives the arm-base and valley-stitch positions; where several
 *    arms pull through one loop and a thread would stretch beyond block stretch, the pull is eased
 *    in proportion (the weakest thread sets how hard the piece can be pinned) and solved again.
 *
 * It takes 5–50 ms per body (cached per body and arm layout), and the body is the only part that
 * needs it: arms, picots and bridges are placed from their reference layouts (geometry.ts).
 */
import type { Graph } from '../../graph';
import { simConfig, stitchParam, type ParamSet } from '../../params';
import { buildNetwork } from '../../sim/network';
import { Grower } from '../../sim/solve';
import { Lbfgs, springEnergy2, type SpringSet } from '../../sim/lbfgs';
import type { V2 } from './taut';

/**
 * Positions (mm, centre of round 1 at the origin, round 1 counter-clockwise) of every node of rounds
 * 0..last after pulling each `pull` node outwards with its force; the chains of round `last`
 * (bridges) carry no force.
 */
export function pulledBody(g: Graph, params: ParamSet, pull: Pull[], network: 1 | 2 = 1): (V2 | null)[] {
  return pullOut(grownBody(g, params, network), params, pull).pos;
}

export interface Pull { node: number; force: number; group: number; reach: number }
/** The body grown flat on the table (x, y per placed particle), centred on round 1: what every pull of it starts from (never changed once made). */
export interface GrownBody { n: number; placed: number[]; idx: Int32Array; x0: Float64Array; springs: SpringSet; kind: number[] }

/** The slower half of the solve: it depends on the pattern only, so one body serves every arm length tried on it. */
export function grownBody(g: Graph, params: ParamSet, network: 1 | 2 = 1): GrownBody {
  const last = g.rounds.length - 1;
  const net = buildNetwork(g, params, simConfig, network === 1 ? { version: 1 } : {});
  const n = net.nNodes;
  // bridges (chains of the arm round) carry nothing
  const bridge = new Uint8Array(net.nParticles);
  for (const s of g.spaces) if (s.kind === 'chsp' && s.round === last) for (const c of s.chains) bridge[c] = 1;
  for (let q = 0; q < net.m; q++) if (bridge[net.I[q]] || bridge[net.J[q]]) net.k[q] = 0;
  const gr = new Grower(net, simConfig, { table: true, gtolRound: 1e-3, gtolFinal: 1e-3, maxIter: 3000, maxIterFinal: 3000 });
  gr.planarOnly = true;
  gr.advance();
  const X0 = gr.planar ?? gr.X;
  const N = net.nParticles;
  const placed: number[] = [];
  for (let p = 0; p < N; p++) if (!Number.isNaN(X0[3 * p]) && !bridge[p]) placed.push(p);
  const idx = new Int32Array(N).fill(-1);
  placed.forEach((p, k) => { idx[p] = k; });
  const sel: number[] = [];
  for (let q = 0; q < net.m; q++) if (idx[net.I[q]] >= 0 && idx[net.J[q]] >= 0 && net.k[q] > 0) sel.push(q);
  const springs: SpringSet = {
    n: placed.length, m: sel.length,
    I: Int32Array.from(sel, (q) => idx[net.I[q]]), J: Int32Array.from(sel, (q) => idx[net.J[q]]),
    L: Float64Array.from(sel, (q) => net.L[q]), kL: Float64Array.from(sel, (q) => net.k[q] / net.L[q]),
    slack: Uint8Array.from(sel, (q) => net.slack[q]),
  };
  // centre: round 1
  const r0 = g.rounds[0];
  let cx = 0, cy = 0, k0 = 0;
  for (let i = r0.first; i <= r0.last; i++) if (idx[i] >= 0) { cx += X0[3 * i]; cy += X0[3 * i + 1]; k0++; }
  cx /= Math.max(1, k0); cy /= Math.max(1, k0);
  const x0 = new Float64Array(2 * placed.length);
  placed.forEach((p, k) => { x0[2 * k] = X0[3 * p] - cx; x0[2 * k + 1] = X0[3 * p + 1] - cy; });
  return { n, placed, idx, x0, springs, kind: sel.map((q) => net.kind[q]) };
}

/** The body pulled at one set of forces: the positions after each stage of the pull (full, then eased). */
export interface PullStages { x: Float64Array[] }

/**
 * The grown body pulled outwards by its arms, in equilibrium. Solved in the plane (every z is 0).
 *
 * `from` (the stages of a pull of the same body with other reaches) is only where the solver starts:
 * the equilibrium is the same, and one arm length more or less moves it so little that it is found in
 * a fraction of the steps. For a design to be the same whatever was made before it, `from` must itself
 * follow from the body alone (build.ts uses the pull at REFERENCE_REACH).
 */
export function pullOut({ n, placed, idx, x0, springs, kind }: GrownBody, params: ParamSet, pull: Pull[], from?: PullStages): { pos: (V2 | null)[]; stages: PullStages } {
  const pulledAll = pull.filter((p) => idx[p.node] >= 0);
  const pulled = pulledAll.map((p) => idx[p.node]);
  const force = pulledAll.map((p) => p.force);
  // each arm pulls its stitches towards its tip: a point `reach` out along the radial line through
  // the middle of its stitches (they converge on the arm, as in the pinned piece)
  const mid = new Map<number, [number, number, number]>();
  pulledAll.forEach((p, j) => { const k = pulled[j]; const m = mid.get(p.group) ?? [0, 0, 0]; m[0] += x0[2 * k]; m[1] += x0[2 * k + 1]; m[2]++; mid.set(p.group, m); });
  const dir = pulledAll.map((p, j) => {
    const k = pulled[j];
    const m = mid.get(p.group)!;
    const mx0 = m[0] / m[2], my0 = m[1] / m[2], rm = Math.hypot(mx0, my0) || 1;
    const tx = (mx0 / rm) * (rm + p.reach), ty = (my0 / rm) * (rm + p.reach);
    const X = tx - x0[2 * k], Y = ty - x0[2 * k + 1]; const r = Math.hypot(X, Y) || 1;
    return [X / r, Y / r];
  });
  // no net force (the round's seam makes the grown piece slightly lopsided): it would drift away
  dir.forEach((d, j) => { d[0] *= force[j]; d[1] *= force[j]; });
  const mx = dir.reduce((a, d) => a + d[0], 0) / Math.max(1, dir.length), my = dir.reduce((a, d) => a + d[1], 0) / Math.max(1, dir.length);
  for (const d of dir) { d[0] -= mx; d[1] -= my; }
  const fg = (x: Float64Array, g: Float64Array) => {
    let E = springEnergy2(springs, x, g);
    pulled.forEach((k, j) => {
      E -= x[2 * k] * dir[j][0] + x[2 * k + 1] * dir[j][1];
      g[2 * k] -= dir[j][0]; g[2 * k + 1] -= dir[j][1];
    });
    return E;
  };
  // pull as hard as the weakest thread allows: if a chain loop ends up stretched more than block
  // stretch (several arms pulling through one loop), ease the pull in proportion and solve again
  const wch = stitchParam(params, 'ch').width * 0.99;
  const strainMax = (x: Float64Array) => {
    let m = 0;
    for (let q = 0; q < springs.m; q++) {
      if (kind[q] > 1) continue;
      const a = 2 * springs.I[q], b = 2 * springs.J[q];
      const e = Math.hypot(x[a] - x[b], x[a + 1] - x[b + 1]) / springs.L[q] - 1;
      if (e > m && springs.L[q] >= wch) m = e;
    }
    return m;
  };
  const stages: Float64Array[] = [];
  const solve = (start: Float64Array) => {
    const opt = new Lbfgs(fg, from?.x[stages.length] ?? start, { gtol: 1e-5, maxIter: 20000 });
    opt.run();
    stages.push(opt.x);
    return opt.x;
  };
  let x = solve(x0);
  const limit = simConfig.block_stretch - 1;
  for (let it = 0; it < 3; it++) {
    const m = strainMax(x);
    if (m <= limit * 1.1) break;
    const f = limit / m;
    for (const d of dir) { d[0] *= f; d[1] *= f; }
    x = solve(x);
  }
  const out: (V2 | null)[] = new Array(n).fill(null);
  placed.forEach((p, k) => { if (p < n) out[p] = [x[2 * k], x[2 * k + 1]]; });
  return { pos: out, stages: { x: stages } };
}
