/**
 * The middle line of an outline: where the largest circles that fit inside have their middles. It is a tree of branches with a
 * width everywhere, and says where a shape has its body and its limbs. Small bumps are left out by how much of the contour they
 * take. Units: cells. Pure.
 */
import { same } from '../sim/detmath';
import type { P3, Tree3 } from './cut';
import type { Outline, P2 } from './outline';

export interface Mid { x: number; y: number; r: number }
/** `line`: from a to b, both ends included. `tip`: where an end of the shape lies, beyond its last circle. */
export interface Limb { a: number; b: number; line: Mid[] }
export interface Tree { nodes: (Mid & { tip?: P2 })[]; limbs: Limb[] }


/** `least`: a limb must have at least this much of the contour round it (cells). */
export function middleOf(o: Outline, least: number): Tree {
  const { w, h, mask, line, step } = o, M = line.length, near = new Int32Array(w * h).fill(-1), dist = new Float64Array(w * h);
  // the nearest point of the contour, by buckets of the contour's points
  for (let y = 0; y < h; y++) {
    let guess = -1;
    for (let x = 0; x < w; x++) {
      const q = y * w + x; if (!mask[q]) { guess = -1; continue; }
      const X = x + 0.5, Y = y + 0.5;
      let best = Infinity, at = 0;
      const d = (k: number) => (line[k][0] - X) ** 2 + (line[k][1] - Y) ** 2;
      if (guess >= 0) { best = d(guess); at = guess; }
      // (a point k steps along lies no nearer than its distance less the steps)
      for (let k = 0; k < M;) { const v = d(k); if (v < best || (v === best && k < at)) { best = v; at = k; } const gap = Math.sqrt(v) - Math.sqrt(best); k += Math.max(1, Math.floor(gap / step)); }
      near[q] = guess = at; dist[q] = Math.sqrt(best);
    }
  }
  const arc = (i: number, j: number) => { const d = Math.abs(i - j); return Math.min(d, M - d) * step; };
  const on = new Map<number, { arc: number; a: number; b: number }>();
  let root = 0;
  for (let q = 0; q < w * h; q++) if (mask[q] && dist[q] > dist[root]) root = q;
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const q = y * w + x; if (!mask[q]) continue;
    let best = { arc: 0, a: 0, b: 0 };
    for (const t of [q + 1, q + w]) if (mask[t]) { const s = arc(near[q], near[t]); if (s > best.arc) best = { arc: s, a: near[q], b: near[t] }; }
    if (best.arc > least) on.set(q, best);
  }
  if (!on.has(root)) on.set(root, { arc: Infinity, a: 0, b: 0 });
  const mid = (q: number): Mid => ({ x: (q % w) + 0.5, y: Math.floor(q / w) + 0.5, r: same(dist[q]) });
  /* ways through these cells from the root, the farthest first; each new one ends where it meets one that is there */
  const cost = new Map<number, number>([[root, 0]]), from = new Map<number, number>(), open: number[] = [root], done = new Set<number>();
  while (open.length) {
    let k = 0; for (let i = 1; i < open.length; i++) if (cost.get(open[i])! < cost.get(open[k])!) k = i;
    const q = open[k]; open[k] = open[open.length - 1]; open.pop();
    if (done.has(q)) continue; done.add(q);
    // two cells far: the line may be broken by the grid
    for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) {
      const t = q + dy * w + dx; if (!on.has(t) || done.has(t) || Math.abs((t % w) - (q % w)) > 2) continue;
      const l = Math.sqrt(dx * dx + dy * dy), c = cost.get(q)! + l * (l > 1.5 ? 1.6 : 1) * (1 + 1.5 / (1 + dist[t]));
      if (c < (cost.get(t) ?? Infinity)) { cost.set(t, c); from.set(t, q); open.push(t); }
    }
  }
  const nodes: Tree['nodes'] = [mid(root)], limbs: Limb[] = [], at = new Map<number, { limb: number; k: number } | { node: number }>([[root, { node: 0 }]]), used = [root];
  const free = new Set([...done]);
  const clear = (q: number) => { const x = q % w, y = Math.floor(q / w); for (let dy = -3; dy <= 3; dy++) for (let dx = -3; dx <= 3; dx++) if (x + dx >= 0 && x + dx < w && y + dy >= 0) free.delete((y + dy) * w + x + dx); };
  clear(root);
  while (free.size) {
    let tip = -1; for (const q of free) if (tip < 0 || cost.get(q)! > cost.get(tip)! || (cost.get(q)! === cost.get(tip)! && q < tip)) tip = q;
    const way = [tip]; let q = tip;
    while (!at.has(q)) { q = from.get(q)!; way.push(q); }
    way.forEach(clear);
    if (way.length < 4) continue;
    way.reverse();
    const hit = at.get(q)!;
    let node: number;
    if ('node' in hit) node = hit.node;
    else {
      // the limb it meets is parted there
      const L = limbs[hit.limb], rest: Limb = { a: nodes.length, b: L.b, line: L.line.slice(hit.k) };
      node = nodes.length; nodes.push(L.line[hit.k]); limbs.push(rest);
      L.b = node; L.line = L.line.slice(0, hit.k + 1);
      for (const [c, v] of at) if ('limb' in v && v.limb === hit.limb && v.k > hit.k) at.set(c, { limb: limbs.length - 1, k: v.k - hit.k });
      at.set(q, { node });
    }
    const e = on.get(tip)!, s = Math.min(e.a, e.b), t = Math.max(e.a, e.b), half = t - s <= M / 2 ? (s + t) / 2 : (s + t + M) / 2, end = nodes.length;
    nodes.push({ ...mid(tip), tip: line[Math.round(half) % M] });
    const id = limbs.length;
    limbs.push({ a: node, b: end, line: way.map(mid) });
    way.forEach((c, k) => { if (k) at.set(c, k === way.length - 1 ? { node: end } : { limb: id, k }); });
    used.push(...way);
  }
  return { nodes, limbs };
}

/** The same tree in space, in the plane y = 0: x to the right, z up. */
export const inSpace = (t: Tree): Tree3 => ({ nodes: t.nodes.map((q) => ({ p: [q.x, 0, q.y], r: q.r, ...(q.tip ? { tip: [q.tip[0], 0, q.tip[1]] as P3 } : {}) })), limbs: t.limbs.map((l) => ({ a: l.a, b: l.b, line: l.line.map((q) => ({ p: [q.x, 0, q.y], r: q.r })) })) });
