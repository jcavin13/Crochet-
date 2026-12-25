/**
 * A free piece worked outwards from a ring, made round after round as in life: every round is set down beyond the one before, and the whole then
 * comes to rest (solve.ts) before the next is begun. Which way a ruffle first bends is decided by a small push, different at every stitch, from a
 * number: another number gives another drape of the same fabric, as another way of laying it down does.
 */
import { prng } from '../generate/random';
import type { SimConfig } from '../params';
import type { Network } from '../sim/network';
import { fabricOf, type Fabric } from './fabric';
import { revolved } from './inflate';
import { Apart, neighbourhood, settle, springsFor, type MathSprings } from './solve';

export interface Shaped { x: Float64Array; ok: boolean; springs: MathSprings; fabric: Fabric }
export interface GrowOptions { seed?: number; bend?: number; /** least distance of fabric from fabric, in stitch widths */ apart?: number; pause?: () => Promise<boolean>; told?: (share: number) => void; /** so many rounds begin as a body of revolution (inflate.ts), without a push: a trumpet, round up to its rim */ calm?: number; gtol?: number }

export async function grow(net: Network, cfg: SimConfig, o: GrowOptions = {}): Promise<Shaped | null> {
  const f = fabricOf(net), s = springsFor(net, f, cfg, { bend: o.bend }), g = net.graph, n = net.nParticles, x = new Float64Array(3 * n), r = prng((o.seed ?? 1) >>> 0);
  let w = 0, h = 0; for (const i of f.course) { w += net.width[i] / f.course.length; h += net.height[i] / f.course.length; }
  const near = neighbourhood(f, 3), rounds = g.rounds.length, made = new Uint8Array(n), byRound: number[][] = Array.from({ length: rounds }, () => []);
  for (const i of f.course) byRound[g.nodes[i].round].push(i);
  // smooth pushes: a few waves round the piece, of chance size
  const waves = Array.from({ length: 6 }, (_, k) => ({ k: k + 2, a: r() - 0.5, p: 2 * Math.PI * r() }));
  const lift = (t: number) => waves.reduce((v, q) => v + q.a * Math.sin(2 * Math.PI * q.k * t + q.p), 0);
  for (const p of net.virtualSpace.keys()) made[p] = f.used[p];
  const chains = f.used.reduce<number[]>((l, u, p) => { if (u && !f.course.includes(p) && !net.virtualSpace.has(p)) l.push(p); return l; }, []);
  chains.forEach((p, k) => { const R = (chains.length * w) / (2 * Math.PI), t = (2 * Math.PI * k) / chains.length; x[3 * p] = R * Math.cos(t); x[3 * p + 1] = R * Math.sin(t); made[p] = 1; });
  const calm = o.calm ?? 0, round = calm ? revolved(net, f) : null;
  let y: Float64Array = x, ok = true;
  for (let q = 0; q < rounds; q++) {
    const ids = byRound[q]; if (!ids.length) continue;
    if (round && q < calm) { for (const i of ids) { made[i] = 1; for (let d = 3 * i; d < 3 * i + 3; d++) y[d] = round[d]; } if (q < calm - 1) continue; }
    else     ids.forEach((i, k) => {
      const legs = f.legs[i], c = [0, 0, 0];
      for (const p of legs) for (let d = 0; d < 3; d++) c[d] += y[3 * p + d] / legs.length;
      let u = [0, 0, 0];
      const p = legs[0], pp = f.legs[p]?.[0];
      const t = (2 * Math.PI * k) / ids.length;
      if (pp === undefined) u = chains.length ? [0, 0, 1] : [Math.cos(t), Math.sin(t), 0]; else u = [0, 1, 2].map((d) => y[3 * p + d] - y[3 * pp + d]);
      const l = Math.hypot(u[0], u[1], u[2]) || 1; u = u.map((v) => v / l);
      // stitches in one place side by side
      const mates = ids.filter((j) => f.legs[j].length === 1 && legs.length === 1 && f.legs[j][0] === p), m = mates.indexOf(i), off = pp === undefined ? 0 : (m - (mates.length - 1) / 2) * 0.6 * w;
      const e = ids[(k + 1) % ids.length], a = f.legs[e]?.[0] ?? p; let v = [0, 1, 2].map((d) => y[3 * a + d] - y[3 * p + d]);
      if (Math.hypot(...v) < 1e-6) { const b = f.legs[ids[(k + ids.length - 1) % ids.length]][0]; v = [0, 1, 2].map((d) => y[3 * p + d] - y[3 * b + d]); }
      const z = Math.hypot(...v) || 1; v = v.map((q1) => q1 / z);
      const N = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]], push = 0.12 * w * lift(k / ids.length) + 0.04 * w * (r() - 0.5);
      for (let d = 0; d < 3; d++) x[3 * i + d] = c[d] + 0.9 * h * u[d] + off * v[d] + push * N[d];
      y[3 * i] = x[3 * i]; y[3 * i + 1] = x[3 * i + 1]; y[3 * i + 2] = x[3 * i + 2];
    });
    for (const i of ids) made[i] = 1;
    const at = Array.from({ length: s.m }, (_, k) => k).filter((k) => made[s.I[k]] && made[s.J[k]]), last = q === rounds - 1;
    const part = { n, m: at.length, I: Int32Array.from(at, (k) => s.I[k]), J: Int32Array.from(at, (k) => s.J[k]), L: Float64Array.from(at, (k) => s.L[k]), kL: Float64Array.from(at, (k) => s.kL[k]), slack: new Uint8Array(at.length) };
    const res = await settle({ springs: part, apart: o.apart === 0 ? null : new Apart((o.apart ?? 0.8) * Math.min(w, h), near, made, 0.3) }, y, { gtol: last ? o.gtol ?? 1e-3 : 4e-3, maxIter: last ? 6000 : 500, pause: o.pause });
    if (!res) return null;
    y = res.x; ok = res.ok; o.told?.((q + 1) / rounds);
  }
  return { x: y, ok, springs: s, fabric: f };
}
