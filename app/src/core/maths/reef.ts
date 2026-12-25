/** The little reef in space: the rock filled, every coral come to rest by itself, set on the rock, and then all of them together, so that neighbours make room. */
import type { SimConfig } from '../params';
import type { Network } from '../sim/network';
import { fabricOf } from './fabric';
import { grow } from './grow';
import { bodyOf, inflate } from './inflate';
import { Apart, KEPT, neighbourhood, settle, springsFor, type Filled } from './solve';
import type { ReefPart } from './coral';

export interface Placed { name: string; /** the stitch of the rock it is sewn round: round and place in it, from 1 */ round: number; stitch: number }
export interface Reef { x: Float64Array; placed: Placed[]; ok: boolean }
const STEPS = 22;
type V = [number, number, number];
const unit = (v: V): V => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** Turns z to `up`, after a turn round itself. */
function frame(up: V, spin: number): number[] {
  const [x, y, z] = up, c = Math.cos(spin), s = Math.sin(spin), a = z > -0.999 ? 1 / (1 + z) : 0;
  const M = z > -0.999 ? [1 - a * x * x, -a * x * y, x, -a * x * y, 1 - a * y * y, y, -x, -y, z] : [1, 0, 0, 0, -1, 0, 0, 0, -1];
  return [M[0] * c + M[1] * s, -M[0] * s + M[1] * c, M[2], M[3] * c + M[4] * s, -M[3] * s + M[4] * c, M[5], M[6] * c + M[7] * s, -M[6] * s + M[7] * c, M[8]];
}

/** `net`: the whole pattern, its first piece the rock, the others in the order of `parts`. */
export async function reefShape(net: Network, cfg: SimConfig, parts: readonly ReefPart[], o: { pause?: () => Promise<boolean>; told?: (s: number) => void } = {}): Promise<Reef | null> {
  const nets = net.project!.nets, pieces = net.graph.pieces!, at = (name: string) => { const k = pieces.findIndex((p) => p.name === name); return { piece: nets[pieces[k].id]!, p: pieces[k] }; };
  const X = new Float64Array(3 * net.nParticles), rockNet = nets[pieces[0].id]!, R = await inflate(rockNet.net, cfg, 0.015, { pause: o.pause });
  if (!R) return null;
  // round 1 of the rock is its underside's middle no more than its top: the plan counts from the top, so it stands as it was worked, turned over
  const rockX = R.x, n = rockNet.net.nNodes; let lo = Infinity, hi = -Infinity;
  for (let i = 0; i < n; i++) { rockX[3 * i + 1] *= -1; rockX[3 * i + 2] *= -1; lo = Math.min(lo, rockX[3 * i + 2]); hi = Math.max(hi, rockX[3 * i + 2]); }
  for (let p = 0; p < rockNet.net.nParticles; p++) { if (p >= n) { rockX[3 * p + 1] *= -1; rockX[3 * p + 2] *= -1; } rockX[3 * p + 2] -= (lo + hi) / 2; for (let d = 0; d < 3; d++) X[3 * rockNet.toGlobal[p] + d] = rockX[3 * p + d]; }
  const placed: Placed[] = [], tie = new Float64Array(net.nParticles), filled: Filled[] = [], to = new Float64Array(3 * net.nParticles), shapes = new Map<string, Float64Array>(); let ok = R.ok;
  for (const p of rockNet.toGlobal) tie[p] = 3;
  for (let k = 0; k < parts.length; k++) {
    const part = parts[k], { piece } = at(part.name), key = `${part.def} ${part.form === 'finger' ? 0 : part.seed}`;
    let S = shapes.get(key);
    if (!S) {
      if (part.form === 'finger') { const s = await inflate(piece.net, cfg, 0.05, { pause: o.pause, tries: 4 }); if (!s) return null; S = s.x; ok &&= s.ok; }
      else { const s = await grow(piece.net, cfg, { seed: part.seed, pause: o.pause }); if (!s) return null; S = s.x; ok &&= s.ok; }
      shapes.set(key, S);
    }
    // the place: where a line from the middle of the rock in that direction comes out
    const a = part.down * Math.PI, b = 2 * Math.PI * part.round, dir: V = [Math.sin(a) * Math.cos(b), Math.sin(a) * Math.sin(b), Math.cos(a)];
    let best = -1, far = -Infinity;
    for (let i = 0; i < n; i++) { const v = unit([rockX[3 * i], rockX[3 * i + 1], rockX[3 * i + 2]]), c = v[0] * dir[0] + v[1] * dir[1] + v[2] * dir[2]; if (c > far) { far = c; best = i; } }
    const nd = rockNet.net.graph.nodes[best], rd = rockNet.net.graph.rounds[nd.round]; placed.push({ name: part.name, round: nd.round + 1, stitch: best - rd.first + 1 });
    const foot: V = [rockX[3 * best], rockX[3 * best + 1], rockX[3 * best + 2]], up = unit([dir[0], dir[1], dir[2] + (part.form === 'finger' ? 0.9 : 0.45)]), M = frame(up, 2 * Math.PI * ((part.seed * 0.618) % 1));
    // a frill is sewn on by its first ring, a finger by its open last round
    const g = piece.net.graph, own = part.form === 'finger' ? Array.from({ length: g.rounds[g.rounds.length - 1].last - g.rounds[g.rounds.length - 1].first + 1 }, (_, q) => g.rounds[g.rounds.length - 1].first + q) : Array.from({ length: g.rounds[0].last - g.rounds[0].first + 1 }, (_, q) => q);
    const c = own.reduce<V>((v, i) => [v[0] + S![3 * i] / own.length, v[1] + S![3 * i + 1] / own.length, v[2] + S![3 * i + 2] / own.length], [0, 0, 0]);
    // which way it stands: from that ring to the middle of the whole
    let ax: V = [0, 0, 0]; for (let i = 0; i < piece.net.nNodes; i++) for (let d = 0; d < 3; d++) ax[d] += (S[3 * i + d] - c[d]) / piece.net.nNodes;
    if (part.form === 'plate' || part.form === 'brain') ax = [0, 0, 1];
    ax = unit(ax); const B = frame(ax, 0), lift = part.form === 'finger' ? 2 : part.form === 'plate' || part.form === 'brain' ? 7 : 3;
    for (let p = 0; p < piece.net.nParticles; p++) {
      const v = [0, 1, 2].map((d) => S![3 * p + d] - c[d]), u = [0, 1, 2].map((d) => B[d] * v[0] + B[3 + d] * v[1] + B[6 + d] * v[2]), q = 3 * piece.toGlobal[p];
      for (let d = 0; d < 3; d++) X[q + d] = foot[d] + lift * up[d] + M[3 * d] * u[0] + M[3 * d + 1] * u[1] + M[3 * d + 2] * u[2];
    }
    for (const i of own) {
      const q = 3 * piece.toGlobal[i]; tie[q / 3] = 1;
      // an open end is sewn on all round: every stitch of it lies on the rock, whichever way the finger leans
      if (part.form === 'finger') { const v: V = [X[q], X[q + 1], X[q + 2]], l = Math.hypot(...v) || 1; let on = 0, near = -Infinity; for (let j = 0; j < n; j++) { const r = Math.hypot(rockX[3 * j], rockX[3 * j + 1], rockX[3 * j + 2]), c = (rockX[3 * j] * v[0] + rockX[3 * j + 1] * v[1] + rockX[3 * j + 2] * v[2]) / (r * l); if (c > near) { near = c; on = r; } } for (let d = 0; d < 3; d++) X[q + d] = (v[d] / l) * (on + 3); }
    }
    o.told?.(0.75 * (k + 1) / parts.length);
  }
  to.set(X);
  const f = fabricOf(net), s = springsFor(net, f, cfg);
  for (const part of parts) if (part.form === 'finger') { const { piece } = at(part.name), pf = fabricOf(piece.net), local = new Float64Array(3 * piece.net.nParticles); piece.toGlobal.forEach((q, p) => { for (let d = 0; d < 3; d++) local[3 * p + d] = X[3 * q + d]; }); const body = bodyOf(pf, local); filled.push({ tri: body.tri.map((p) => piece.toGlobal[p]), lids: body.lids.map((l) => l.map((p) => piece.toGlobal[p])), V0: 1.15 * body.V0 }); }
  // every coral is set down small at its place and let grow there: so none of them starts inside another
  const apart = new Apart(KEPT * Math.min(net.width[1], net.height[1]), neighbourhood(f, 2), f.used, 2), size = new Float64Array(net.nParticles).fill(1), rocky = new Uint8Array(net.nParticles), feet = new Map<number, V>();
  for (const p of rockNet.toGlobal) rocky[p] = 1;
  parts.forEach((part) => { const { piece } = at(part.name), own = piece.toGlobal.filter((p) => tie[p]), c = own.reduce<V>((v, p) => [v[0] + X[3 * p] / own.length, v[1] + X[3 * p + 1] / own.length, v[2] + X[3 * p + 2] / own.length], [0, 0, 0]); for (const p of piece.toGlobal) feet.set(p, c); });
  let x: Float64Array = X.slice(), had = 1, done = true;
  // (by a tenth at a time: in larger strides an edge could be carried past a neighbour)
  for (let g = STEPS; g >= 0; g--) {
    const k = 1 / 1.1 ** g;
    for (const [p, c] of feet) { for (let d = 0; d < 3; d++) { x[3 * p + d] = c[d] + (k / had) * (x[3 * p + d] - c[d]); if (tie[p]) to[3 * p + d] = c[d] + k * (X[3 * p + d] - c[d]); } size[p] = k; }
    const springs = { ...s, L: s.L.map((l, q) => (rocky[s.I[q]] ? l : k * l)), kL: s.kL.map((l, q) => (rocky[s.I[q]] ? l : l / k)) }; apart.size = size;
    const r = await settle({ springs, apart, filled: filled.map((b) => ({ ...b, V0: k * k * k * b.V0 })), tie: { to, k: tie }, floor: (lo - hi) / 2 }, x, { gtol: k < 1 ? 2e-2 : 2e-3, maxIter: k < 1 ? 60 : 2500, pause: o.pause });
    if (!r) return null; x = r.x; had = k; done = r.ok; o.told?.(0.75 + 0.25 * k);
  }
  return { x, placed, ok: ok && done };
}
