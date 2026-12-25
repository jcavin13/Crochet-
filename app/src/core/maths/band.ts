/**
 * Bands joined with half twists, worked from the chain in their middle: with an odd number of half twists the stitches run along one side of the
 * chain, over the join and along its other side, and the band has one side and one edge; with an even number they stay on one side of the chain.
 */
import type { SimConfig } from '../params';
import type { Network } from '../sim/network';
import { fabricOf, topologyOf, type Fabric } from './fabric';
import { linking, type P3 } from './measure';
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

/** What a Möbius band falls into when it is cut: along its middle, or a third of the way in. Worked as finished pieces, no scissors needed. */
export interface BandPiece { name: string; around: number; /** half twists of its own */ halfTwists: number; rounds: Rnd[]; /** where it lay in the band it was cut from: once or twice round, from this far off the middle (mm) */ turns: 1 | 2; from: number; /** a band of a chain: its place in it */ link?: number }
export type BandSet = 'one' | 'half' | 'third' | 'chain';
export function bandSet(set: BandSet, around: number, height: number, halfTwists: number, stitch: AmiStitch, h: number): BandPiece[] {
  if (set === 'one') return [{ name: 'Band', ...bandPlan(around, height, halfTwists, stitch), turns: 1, from: 0 }];
  if (set === 'chain') return Array.from({ length: 5 }, (_, k): BandPiece => { const p = bandPlan(around, height, 1, stitch); if (k) p.rounds[0] = { ...p.rounds[0], before: [`Before you join the chain, draw it through band ${k}.`, ...(p.rounds[0].before ?? [])] }; return { name: `Band ${k + 1}`, ...p, turns: 1, from: 0, link: k }; });
  const long = (rows: number, name: string, from: number): BandPiece => ({ name, ...bandPlan(2 * around, rows, 4, stitch), turns: 2, from });
  if (set === 'half') return [long(height, 'Long band', 0.8 * h)];
  const third = Math.max(1, Math.round(height / 3)), outer = long(Math.max(2, 2 * third), 'Long band', (third + 0.9) * h);
  outer.rounds[0] = { ...outer.rounds[0], before: ['Before you join the chain, draw it once through the short band.', ...(outer.rounds[0].before ?? [])] };
  return [{ name: 'Short band', ...bandPlan(around, third, 1, stitch), turns: 1, from: 0 }, outer];
}

export interface BandShape { x: Float64Array; ok: boolean; fabric: Fabric; /** per piece: its middle or starting chain, and its edges */ pieces: { middle: P3[]; rims: P3[][] }[] }
const pts = (x: ArrayLike<number>, ids: number[]): P3[] => ids.map((i) => [x[3 * i], x[3 * i + 1], x[3 * i + 2]] as const);

/**
 * The start is placed: round bands with their twists spread evenly, the cut ones where they lay before the cut. Where they come to rest is the
 * springs' doing, and as fabric does not pass through fabric, twists and links stay what they were. `hand`: 1 or −1, which way it is twisted.
 */
export async function bandShape(net: Network, cfg: SimConfig, plan: readonly BandPiece[], o: { hand?: 1 | -1; pause?: () => Promise<boolean>; told?: (s: number) => void } = {}): Promise<BandShape | null> {
  const f = fabricOf(net), s = springsFor(net, f, cfg, { bend: 4 }), g = net.graph, x = new Float64Array(3 * net.nParticles), w = net.width[f.course[0]], h = net.height[f.course[0]], hand = o.hand ?? 1;
  const rings = g.spaces.filter((q) => q.kind === 'ring'), first = plan[0];
  plan.forEach((p, b) => {
    const ring = rings[b].chains, N = ring.length, inside = new Set(ring), u = new Map<number, number>(), v = new Map<number, number>(), side = new Map<number, number>(), end = b + 1 < rings.length ? rings[b + 1].chains[0] : net.nNodes;
    ring.forEach((c, k) => { u.set(c, k / N); v.set(c, 0); });
    for (const i of f.course) {
      const l = f.legs[i][0]; if (i < ring[0] || i >= end || !(inside.has(l) || side.has(l))) continue;
      const a = g.nodes[i].into[0]; side.set(i, side.get(l) ?? ('node' in a && a.part === 'base' ? -1 : 1)); u.set(i, u.get(l)!); v.set(i, v.get(l)! + side.get(i)! * h);
    }
    const lo = Math.min(...v.values()), hi = Math.max(...v.values()), cut = p.turns === 2, R = (first.around * w) / (2 * Math.PI) * (cut || plan.length > 1 && p.link === undefined ? 1.06 : 1), k = cut ? 1 : p.halfTwists;
    for (const [i, t] of u) {
      const a = 2 * Math.PI * t * p.turns, q = cut ? p.from + v.get(i)! : v.get(i)! - (lo + hi) / 2, c = (hand * k * a) / 2 + 0.6, r = R + 0.98 * q * Math.cos(c), P = [r * Math.cos(a), r * Math.sin(a), q * Math.sin(c)];
      // the bands of a chain stand crosswise to each other, a little over a radius apart
      const at = p.link === undefined ? P : [P[0] + 1.18 * R * p.link, p.link % 2 ? P[2] : P[1], p.link % 2 ? P[1] : -P[2]];
      for (let d = 0; d < 3; d++) x[3 * i + d] = at[d];
    }
  });
  // (cut bands are held a little further apart than fabric would, so that the cut shows; places nearer than a stitch could slip through a gap)
  const loose = plan.some((p) => p.turns === 2), near = neighbourhood(f, loose ? 5 : 3), m = Math.min(w, h), rims = topologyOf(f).rims;
  const read = (y: Float64Array): BandShape['pieces'] => plan.map((_, b) => { const from = rings[b].chains[0], to = b + 1 < rings.length ? rings[b + 1].chains[0] : net.nNodes; return { middle: pts(y, rings[b].chains), rims: rims.filter((q) => q[0] >= from && q[0] < to).map((q) => pts(y, q)) }; });
  // what goes through what, in the start and at the end: a solver takes steps, and a step could carry one strand past another
  const held = (p: BandShape['pieces']) => [...p.filter((q) => q.rims.length > 1).map((q) => linking(q.rims[0], q.rims[1])), ...p.slice(1).map((q, b) => linking(q.middle, p[b].middle))].map((v) => Math.round(v)).join(), was = held(read(x));
  let y: Float64Array = x, ok = true;
  for (const hard of loose ? [1.15, 1.3, 1.45] : [0.8, 1.1]) {
    const firm = new Apart(hard * m, near, f.used, loose ? 3 : 0.4); y = x;
    // the air comes in little by little and pushes softly; the fabric itself pushes back hard
    for (const air of loose ? [1.5, 1.8, 2.2] : [0]) { const last = !loose || air > 2, r = await settle({ springs: s, apart: air ? [firm, new Apart(air * m, near, f.used, 0.12)] : firm }, y, { gtol: last ? 5e-4 : 1e-2, maxIter: last ? 5000 : 500, pause: o.pause }); if (!r) return null; y = r.x; ok = r.ok; }
    if (held(read(y)) === was) break; ok = false;
  }
  o.told?.(1);
  onPlace(net, f, y);
  return { x: y, ok, fabric: f, pieces: read(y) };
}
/** Slip stitches make no fabric of their own: they are drawn beside what they are worked into. */
export function onPlace(net: Network, f: Fabric, x: Float64Array): void {
  for (let i = 0; i < net.nNodes; i++) if (!f.used[i]) { const l = net.anchors[i], h = 0.25 * net.width[i]; const a = l[0] ?? Math.max(0, i - 1), b = l[1] ?? a, below = f.legs[a]?.[0]; for (let d = 0; d < 3; d++) x[3 * i + d] = (x[3 * a + d] + x[3 * b + d]) / 2 + (below !== undefined ? (h * (x[3 * a + d] - x[3 * below + d])) / (net.height[a] || 1) : 0); }
}
