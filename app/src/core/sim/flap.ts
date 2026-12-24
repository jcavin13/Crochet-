/**
 * A part worked in rows into some stitches of an open piece's last round (a hat's earflap), in the filled-out view
 * (stuff.ts, physics.md §7.5). The piece is filled and settled first, its open end as if sewn on, and then held still.
 *
 * The flap goes on from that edge, away from round 1. It starts on the wall carried on straight down: every row centred
 * over what it is worked into, its stitches side by side, one row height further on. Then every stitch settles
 * under the flap's own springs, and nothing else holds it. That start is within a millimetre or two of rest, because a
 * straight row that keeps its length along a round edge can only go on along the wall, like a strip bent round a tube.
 *
 * ASSUMED: the start. The springs hardly resist a slight bend, so a flap that leans or curls is at rest as well and stays
 * near where it began. No weight, no head inside, and no curl of the fabric's own are in this.
 */
import { npMean, dcos, dsin } from './detmath';
import { Lbfgs, springEnergy, type SpringSet } from './lbfgs';
import { countsAsStitch, type Network } from './network';

const TAU = 2 * Math.PI, GTOL = 1e-5;

/** A flap: the piece, the piece it hangs on, and its rows. `ids`: what is shown, without a tie (a chain after the last stitch of a row). */
export interface FlapPart { piece: number; name: string; into: number; rows: number[][]; ids: number[] }

/** The part `piece`, if it is worked in rows, without chain loops, into stitches of another piece's last round; else null. */
export function flapPart(net: Network, piece: number): FlapPart | null {
  const g = net.graph, P = g.pieces?.[piece];
  if (!P || P.firstNode < 0 || P.worksInto?.length !== 1) return null;
  const W = P.worksInto[0], Q = g.pieces![W.piece], rows: number[][] = [], ids: number[] = [];
  if (W.round !== Q.lastRound || g.rounds[Q.lastRound].kind !== 'round') return null;
  for (let r = P.firstRound; r <= P.lastRound; r++) {
    const all: number[] = [];
    for (let i = P.firstNode; i <= P.lastNode; i++) if (g.nodes[i].round === r) all.push(i);
    const st = all.filter((i) => countsAsStitch(g.nodes[i]));
    // a row of chains alone is a tie; nothing may be worked on from it
    if (!st.length && rows.length) continue;
    if (g.rounds[r].kind !== 'row' || st.length < (rows.length ? 1 : 2) || st.some((i) => !net.anchors[i].length)) return null;
    // every stitch on the row before, the first row on the edge
    const under = rows.length ? new Set(ids) : null;
    if (st.some((i) => net.anchors[i].some((a) => (under ? !under.has(a) : a < Q.firstNode || a > Q.lastNode)))) return null;
    rows.push(st);
    ids.push(...all.filter((i) => i <= st[st.length - 1]));
  }
  // (the chains of a tie are not shown, so they are no loop in the fabric)
  const shown = new Set(ids);
  return rows.length && !g.spaces.some((s) => s.chains.some((c) => shown.has(c))) ? { piece, name: P.name, into: W.piece, rows, ids } : null;
}

/** One flap on the settled edge `band` (its stitches in order); `up`: across the edge, away from round 1. Resumable. */
export class Flap {
  converged = true;
  iterations = 0;
  private readonly opt: Lbfgs;

  /** X: positions of all particles, the body's settled; the flap's are filled in. `move`: another start (the audit's), from the place along the edge and down (mm) and the edge's radius. */
  constructor(net: Network, private readonly X: Float64Array, readonly part: FlapPart, band: number[], up: number[], move?: (along: number, down: number, R: number) => [number, number, number]) {
    const g = net.graph, o = [0, 1, 2].map((d) => npMean(band.map((i) => X[3 * i + d])));
    const u0 = Math.abs(up[0]) < 0.9 ? [1 - up[0] * up[0], -up[0] * up[1], -up[0] * up[2]] : [-up[0] * up[1], 1 - up[1] * up[1], -up[1] * up[2]];
    const l = Math.sqrt(u0[0] * u0[0] + u0[1] * u0[1] + u0[2] * u0[2]), u = u0.map((v) => v / l), w = [up[1] * u[2] - up[2] * u[1], up[2] * u[0] - up[0] * u[2], up[0] * u[1] - up[1] * u[0]];
    const polar = (i: number) => { const v = [0, 1, 2].map((d) => X[3 * i + d] - o[d]), x = v[0] * u[0] + v[1] * u[1] + v[2] * u[2], y = v[0] * w[0] + v[1] * w[1] + v[2] * w[2]; return { a: Math.atan2(y, x), r: Math.sqrt(x * x + y * y) }; };
    // the edge as a circle; along it from the middle of what the first row is worked into, in mm
    const feet = [...new Set(part.rows[0].flatMap((i) => net.anchors[i]))], R = npMean(feet.map((i) => polar(i).r));
    const at = new Map<number, [number, number]>();
    let last = polar(feet[0]).a;
    for (const i of feet) { let a = polar(i).a; a -= TAU * Math.floor((a - last) / TAU + 0.5); last = a; at.set(i, [a, 0]); }
    const a0 = npMean(feet.map((i) => at.get(i)![0]));
    for (const i of feet) at.set(i, [(at.get(i)![0] - a0) * R, 0]);
    let down = 0;
    for (const st of part.rows) {
      const over = st.map((i) => npMean(net.anchors[i].map((a) => at.get(a)![0]))), mid = npMean(over), way = over[over.length - 1] < over[0] ? -1 : 1, h = npMean(st.map((i) => net.height[i])), W = st.reduce((s, i) => s + net.width[i], 0);
      let run = -W / 2;
      for (const i of st) { at.set(i, [mid + way * (run + net.width[i] / 2), down + h]); run += net.width[i]; }
      // the turning chain climbs beside the first stitch
      const turn = part.ids.filter((i) => g.nodes[i].round === g.nodes[st[0]].round && !at.has(i));
      turn.forEach((i, k) => at.set(i, [mid - (way * W) / 2, down + (h * (k + 1)) / (turn.length + 1)]));
      down += h;
    }
    const to = new Map(part.ids.map((i, k) => [i, k])), idx = [...part.ids], sel: number[] = [], mine = to.size;
    for (let q = 0; q < net.m; q++) {
      const I = net.I[q], J = net.J[q], a = to.get(I) ?? mine, b = to.get(J) ?? mine;
      if (a >= mine && b >= mine) continue;
      // (a spring to a tie, which is left out, pulls on nothing)
      if (Number.isNaN(X[3 * (a < mine ? J : I)]) && !(a < mine && b < mine)) continue;
      sel.push(q);
      for (const p of [I, J]) if (!to.has(p)) { to.set(p, idx.length); idx.push(p); }
    }
    const S: SpringSet = {
      n: idx.length, m: sel.length, I: Int32Array.from(sel, (q) => to.get(net.I[q])!), J: Int32Array.from(sel, (q) => to.get(net.J[q])!),
      L: Float64Array.from(sel, (q) => net.L[q]), kL: Float64Array.from(sel, (q) => net.k[q] / net.L[q]), slack: Uint8Array.from(sel, (q) => net.slack[q]),
    };
    const x0 = new Float64Array(3 * idx.length);
    idx.forEach((i, k) => {
      if (k >= mine) { for (let d = 0; d < 3; d++) x0[3 * k + d] = X[3 * i + d]; return; }
      const [x, z] = at.get(i)!, [s, r, t] = move ? move(x, z, R) : [x / R, R, z], c = dcos(a0 + s), sn = dsin(a0 + s);
      for (let d = 0; d < 3; d++) x0[3 * k + d] = o[d] + r * (c * u[d] + sn * w[d]) + t * up[d];
    });
    this.opt = new Lbfgs((x, gx) => { const E = springEnergy(S, x, gx); gx.fill(0, 3 * mine); return E; }, x0, { gtol: GTOL, maxIter: 20000 });
  }
  get energy(): number { return this.opt.f; }

  run(deadline = Infinity): 'running' | 'done' {
    const st = this.opt.run(deadline), x = this.opt.x;
    this.part.ids.forEach((i, k) => { for (let d = 0; d < 3; d++) this.X[3 * i + d] = x[3 * k + d]; });
    this.iterations = this.opt.iter;
    if (st === 'running') return 'running';
    this.converged = st === 'converged' || this.opt.gnorm <= 10 * GTOL;
    return 'done';
  }
}
