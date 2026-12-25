/**
 * Pieces whose rounds are uneven on purpose, so that they come out bent or lopsided (core/anything), in the Stuffed view.
 * Used only where a pattern says that it was made that way (`StuffOptions.asWorked`); every other piece is stuffed as before.
 */
import type { Graph } from '../graph/types';
import type { SimConfig } from '../params';
import { roundStitches } from '../project/sewing';
import { BEND_WALE, COURSE, SHEAR, WALE, type Network } from './network';
import { setupStuffing, type StuffJob, type StuffOptions } from './stuff';

/**
 * Are the increases and decreases of a piece placed for a bent or lopsided form? Then a round has both, or has them on one side.
 * Even rounds have them at even steps.
 */
export function isUneven(g: Graph): boolean {
  let odd = 0;
  for (let r = 1; r < g.rounds.length; r++) {
    const ids = roundStitches(g, r), kids = new Map<number, number>(), at: number[] = [];
    let dec = 0, inc = 0;
    ids.forEach((i, k) => {
      const legs = g.nodes[i].into.flatMap((a) => ('node' in a ? [a.node] : []));
      if (legs.length > 1) { dec++; at.push(k); }
      for (const l of legs) { const n = (kids.get(l) ?? 0) + 1; kids.set(l, n); if (n === 2) { inc++; at.push(k); } }
    });
    if (inc && dec) odd++;
    else if (at.length > 1) { const gaps = at.map((v, k) => (k ? v - at[k - 1] : v + ids.length - at[at.length - 1])); if (Math.max(...gaps) > 2 * Math.min(...gaps) + 3) odd++; }
  }
  return odd > 1;
}
/**
 * The springs of a bent piece. The app's network takes every round for a circle and lengthens each stitch by how far it would lean
 * there, which would work the bend out of the fabric again. Here every stitch is as wide and as high as it is.
 */
function asWorked(net: Network): Network {
  const L = Float64Array.from(net.L), n = net.nNodes;
  for (let e = 0; e < net.m; e++) {
    const a = net.I[e], b = net.J[e], k = net.kind[e]; if (a >= n || b >= n || k === COURSE) continue;
    const h = net.height[b], w = (net.width[a] + net.width[b]) / 2;
    if (k === WALE) L[e] = h; else if (k === SHEAR) L[e] = Math.sqrt(h * h + w * w); else if (k === BEND_WALE) L[e] = 2 * h;
  }
  return { ...net, L };
}
/** Stuffs one piece: `setupStuffing`, or the same for a bent one, from the same straight start. */
export const stuffAsWorked = (net: Network, cfg: SimConfig, o: StuffOptions): StuffJob => (isUneven(net.graph) ? { ...setupStuffing(asWorked(net), cfg, { ...o, mu: 0 }), bent: true } : setupStuffing(net, cfg, o));
