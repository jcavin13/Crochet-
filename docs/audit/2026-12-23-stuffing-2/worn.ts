// Parts worked into a body: their triangles for the drawings, and how many of their stitches lie inside the body's real surface.
import { allTriangles, strip } from '../../../app/src/core/sim/closedSurface';
import { hungPart } from '../../../app/src/core/sim/skirt';
import type { ClosedSurface, Network } from './lib';
export interface Worn { name: string; nodes: number[]; tri: number[] }
export function stripsOf(net: Network): Worn[] {
  return (net.graph.pieces ?? []).flatMap((P) => {
    const h = hungPart(net, P.id);
    if (!h) return [];
    const tri: number[] = [], under = [...new Set(h.rounds[0].flatMap((i) => net.anchors[i]))].sort((a, b) => a - b);
    let low = under;
    for (const ids of h.rounds) {
      const at = new Map(low.map((p, k) => [p, k])), T = strip(low, ids, ids.map((i) => net.anchors[i].filter((a) => at.has(a)).map((a) => at.get(a)!)));
      if (T) tri.push(...T);
      low = ids;
    }
    return [{ name: h.name, nodes: h.rounds.flat(), tri }];
  });
}
/** How many of the stitches lie inside the closed surface (winding number), the furthest in (mm), and the least distance to it (mm). */
export function inside(s: ClosedSurface, X: ArrayLike<number>, nodes: number[]): { n: number; of: number; deep: number; least: number } {
  const T = allTriangles(s), mids = s.lids.map(({ rim }) => [0, 1, 2].map((d) => rim.reduce((t, i) => t + X[3 * i + d], 0) / rim.length));
  const at = (i: number) => (i < 0 ? mids[-1 - i] : [X[3 * i], X[3 * i + 1], X[3 * i + 2]]);
  let n = 0, deep = 0, least = Infinity;
  for (const i of nodes) {
    const p = at(i); let w = 0, near = Infinity;
    for (let t = 0; t < T.length; t += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => at(T[t + k]).map((v, d) => v - p[d])), la = Math.hypot(...a), lb = Math.hypot(...b), lc = Math.hypot(...c);
      const dot = (u: number[], v: number[]) => u[0] * v[0] + u[1] * v[1] + u[2] * v[2];
      w += 2 * Math.atan2(a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0]), la * lb * lc + dot(a, b) * lc + dot(b, c) * la + dot(c, a) * lb);
      // distance to the triangle, on a grid fine enough for a count in tenths of a millimetre
      for (let u = 0; u <= 6; u++) for (let v = 0; u + v <= 6; v++) near = Math.min(near, Math.hypot(...[0, 1, 2].map((d) => (u * a[d] + v * b[d] + (6 - u - v) * c[d]) / 6)));
    }
    const isIn = Math.abs(w) > 2 * Math.PI;
    if (isIn) { n++; deep = Math.max(deep, near); }
    least = Math.min(least, isIn ? -near : near);
  }
  return { n, of: nodes.length, deep: +deep.toFixed(1), least: +least.toFixed(1) };
}
