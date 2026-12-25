/**
 * Bands joined with half twists, worked from the chain in their middle: with an odd number of half twists the stitches run along one side of the
 * chain, over the join and along its other side, and the band has one side and one edge; with an even number they stay on one side of the chain.
 */
import type { SimConfig } from '../params';
import type { Network } from '../sim/network';
import { fabricOf, topologyOf, type Fabric } from './fabric';
import type { P3 } from './measure';
import { Rounds, type Rnd } from './rounds';
import { Apart, neighbourhood, settle, springsFor } from './solve';
import type { AmiStitch } from '../amigurumi';

export interface BandPlan { around: number; halfTwists: number; stitch: AmiStitch; rounds: Rnd[] }

const TURN = ['', 'over once: half a twist', 'over twice: one whole twist', 'over three times: one and a half twists', 'over four times: two whole twists', 'over five times: two and a half twists'];
/** `around`: chains in the middle ring. `height`: rounds of the pattern (each adds a row to both sides of an odd band). */
export function bandPlan(around: number, height: number, halfTwists: number, stitch: AmiStitch): BandPlan {
  const p = new Rounds(stitch), odd = halfTwists % 2 === 1;
  p.say(`Work ${around} ${stitch} into the ring. You have a strip one row high whose ends are held together only by the join of the chain.`);
  if (halfTwists) p.say(`Now turn the end you have just made ${TURN[halfTwists]}, always the same way, and lay it beside the beginning.`);
  if (odd) p.say('So the empty side of the chain has come up beside your last stitch. Go on along it, over the join, and back to where the chain ends.')
    .add(`${stitch} in each ch of ring, ${stitch} in other side of each ch across`, 2 * around);
  else p.say('The first stitch of the strip stands beside your last one again. Go on into it, and round and round.').add(`${stitch} in each ch of ring`, around);
  p.even(height - 1);
  return { around, halfTwists, stitch, rounds: p.list };
}

export interface BandShape { x: Float64Array; ok: boolean; fabric: Fabric; middle: P3[]; rims: P3[][] }
const pts = (x: ArrayLike<number>, ids: number[]): P3[] => ids.map((i) => [x[3 * i], x[3 * i + 1], x[3 * i + 2]] as const);

/** The start is placed (a round band with its twists spread evenly); where it comes to rest is the springs' doing. `hand`: 1 or −1, which way it is twisted. */
export async function bandShape(net: Network, cfg: SimConfig, p: BandPlan, o: { hand?: 1 | -1; pause?: () => Promise<boolean>; told?: (s: number) => void } = {}): Promise<BandShape | null> {
  const f = fabricOf(net), s = springsFor(net, f, cfg, { bend: 4 }), g = net.graph, ring = g.spaces.find((q) => q.kind === 'ring')!.chains, N = ring.length, u = new Float64Array(net.nParticles), v = new Float64Array(net.nParticles), side = new Float64Array(net.nParticles), x = new Float64Array(3 * net.nParticles);
  const w = net.width[f.course[0]], h = net.height[f.course[0]], R = (N * w) / (2 * Math.PI), hand = o.hand ?? 1;
  ring.forEach((c, k) => { u[c] = k / N; });
  for (const i of f.course) {
    const l = f.legs[i][0], a = g.nodes[i].into[0];
    side[i] = side[l] || ('node' in a && a.part === 'base' ? -1 : 1); u[i] = u[l]; v[i] = v[l] + side[i] * h;
  }
  let lo = 0, hi = 0; for (const i of f.course) { lo = Math.min(lo, v[i]); hi = Math.max(hi, v[i]); }
  for (let i = 0; i < net.nParticles; i++) {
    if (!f.used[i]) continue;
    const a = 2 * Math.PI * u[i], t = hand * p.halfTwists * a / 2 + 0.6, q = v[i] - (lo + hi) / 2, r = R + q * Math.cos(t) * 0.98;
    x[3 * i] = r * Math.cos(a); x[3 * i + 1] = r * Math.sin(a); x[3 * i + 2] = q * Math.sin(t);
  }
  const apart = new Apart(0.8 * Math.min(w, h), neighbourhood(f, 3), f.used, 0.3);
  const r = await settle({ springs: s, apart }, x, { gtol: 5e-4, maxIter: 5000, pause: o.pause });
  if (!r) return null; o.told?.(1);
  // particles that are no part of the fabric (the slip stitch of the ring, the two that end the edge) lie on what they are worked into
  onPlace(net, f, r.x);
  return { x: r.x, ok: r.ok, fabric: f, middle: pts(r.x, ring), rims: topologyOf(f).rims.map((q) => pts(r.x, q)) };
}
/** Slip stitches make no fabric of their own: they are drawn beside what they are worked into. */
export function onPlace(net: Network, f: Fabric, x: Float64Array): void {
  for (let i = 0; i < net.nNodes; i++) if (!f.used[i]) { const l = net.anchors[i], h = 0.25 * net.width[i]; const a = l[0] ?? Math.max(0, i - 1), b = l[1] ?? a, below = f.legs[a]?.[0]; for (let d = 0; d < 3; d++) x[3 * i + d] = (x[3 * a + d] + x[3 * b + d]) / 2 + (below !== undefined ? (h * (x[3 * a + d] - x[3 * below + d])) / (net.height[a] || 1) : 0); }
}
