/** Stuffed pieces: laid out as a body of revolution of their own counts, then filled until the fabric is stretched by the amount of physics.md 7.5. */
import type { SimConfig } from '../params';
import type { Network } from '../sim/network';
import { fabricOf, topologyOf, type Fabric } from './fabric';
import { Apart, neighbourhood, settle, springsFor, stretchOf, volumeOf, type Filled, type MathSprings } from './solve';

/** The faces of a piece turned outwards, with a lid over every open end, in the shape `x`. */
export function bodyOf(f: Fabric, x: ArrayLike<number>): Filled {
  const heads = new Map<string, [number, number]>();
  for (let t = 0; t < f.tri.length; t += 3) for (let k = 0; k < 3; k++) heads.set(`${f.tri[t + k]} ${f.tri[t + ((k + 1) % 3)]}`, [f.tri[t + k], f.tri[t + ((k + 1) % 3)]]);
  // a lid runs along the rim the other way than the faces do
  const lids = topologyOf(f).rims.map((r) => (heads.has(`${r[0]} ${r[1]}`) ? r.slice().reverse() : r)), tri = f.tri.slice(), body = { tri, lids, V0: 1 };
  if (volumeOf(body, x) < 0) { for (let t = 0; t < tri.length; t += 3) { const a = tri[t]; tri[t] = tri[t + 1]; tri[t + 1] = a; } body.lids = lids.map((l) => l.slice().reverse()); }
  body.V0 = volumeOf(body, x);
  return body;
}

/** Rounds of a spiral as circles one above the other, as their counts and heights ask for; round 1 at the bottom, or the top when `down`. */
export function revolved(net: Network, f: Fabric): Float64Array {
  const g = net.graph, x = new Float64Array(3 * net.nParticles), rounds = g.rounds.map((r) => f.course.filter((i) => g.nodes[i].round === r.index)).filter((l) => l.length);
  let z = 0, before = 0; const turn = new Float64Array(net.nParticles);
  rounds.forEach((ids, k) => {
    const w = ids.reduce((s, i) => s + net.width[i], 0), R = w / (2 * Math.PI), h = net.height[ids[0]], dr = k ? R - before : 0;
    if (k) z += Math.sqrt(Math.max((0.25 * h) ** 2, h * h - dr * dr)); else z = 0.3 * h;
    let shift = 0;
    if (k) { let c = 0, s = 0; ids.forEach((i, m) => { const p = f.legs[i][0], t = turn[p] - (2 * Math.PI * m) / ids.length; c += Math.cos(t); s += Math.sin(t); }); shift = Math.atan2(s, c); }
    ids.forEach((i, m) => { const t = (2 * Math.PI * m) / ids.length + shift; turn[i] = t; x[3 * i] = R * Math.cos(t); x[3 * i + 1] = R * Math.sin(t); x[3 * i + 2] = z; });
    before = R;
  });
  // the chains of a starting ring stand under round 1
  for (const i of rounds[0] ?? []) for (const p of f.legs[i]) if (p < net.nNodes) { x[3 * p] = x[3 * i]; x[3 * p + 1] = x[3 * i + 1]; x[3 * p + 2] = x[3 * i + 2] - net.height[i]; }
  return x;
}

export interface Stuffed { x: Float64Array; fabric: Fabric; springs: MathSprings; body: Filled; stretch: number; ok: boolean }
/** Fills one piece until its fabric is longer by `stretch`. `floor`: pressed down on a table by so much a stitch. */
export async function inflate(net: Network, cfg: SimConfig, stretch: number, o: { start?: Float64Array; pause?: () => Promise<boolean>; told?: (s: number) => void; apart?: number; tries?: number } = {}): Promise<Stuffed | null> {
  const f = fabricOf(net), s = springsFor(net, f, cfg), body = { ...bodyOf(f, o.start ?? revolved(net, f)) }, x0 = o.start ?? revolved(net, f);
  const w = f.course.reduce((v, i) => v + Math.min(net.width[i], net.height[i]), 0) / f.course.length, apart = o.apart === 0 ? null : new Apart((o.apart ?? 0.8) * w, neighbourhood(f, 3), f.used, 0.3);
  let x = x0, had: [number, number] | null = null, ok = true, now = 0; const tries = o.tries ?? 7;
  body.V0 *= 1 + 3 * stretch;
  for (let k = 0; k < tries; k++) {
    const last = k === tries - 1, r = await settle({ springs: s, apart, filled: [body] }, x, { gtol: last ? 5e-4 : 2e-3, maxIter: 3000, pause: o.pause });
    if (!r) return null;
    x = r.x; ok = r.ok; now = stretchOf(s, x, s.yarn); o.told?.((k + 1) / tries);
    if (Math.abs(now - stretch) < 0.002) break;
    const u = Math.log(body.V0), slope = had && Math.abs(u - had[0]) > 1e-6 ? Math.max(0.05, Math.min(1, (now - had[1]) / (u - had[0]))) : 1 / 3;
    had = [u, now]; body.V0 = Math.exp(u + Math.max(-0.4, Math.min(0.4, (stretch - now) / slope)));
  }
  return { x, fabric: f, springs: s, body, stretch: now, ok };
}
