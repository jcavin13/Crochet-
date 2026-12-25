/**
 * The middle line of an outline: where the largest circles that fit inside have their middles. It is a tree of branches with a
 * width everywhere, and says where a shape has its body and its limbs. Small bumps are left out by how much of the contour they
 * take. Units: cells. Pure.
 */
import { same } from '../sim/detmath';
import type { Outline, P2 } from './outline';

export interface Mid { x: number; y: number; r: number }
/** `line`: from a to b, both ends included. `tip`: where an end of the shape lies, beyond its last circle. */
export interface Limb { a: number; b: number; line: Mid[] }
export interface Tree { nodes: (Mid & { tip?: P2 })[]; limbs: Limb[] }

const far = (a: { x: number; y: number }, b: { x: number; y: number }) => Math.sqrt((a.x - b.x) ** 2 + (a.y - b.y) ** 2);
export const lengthOf = (l: readonly Mid[]) => { let s = 0; for (let k = 1; k < l.length; k++) s += far(l[k - 1], l[k]); return s; };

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

/* ------------------------------------------------------------------ tidying */

export const limbsAt = (t: Tree, n: number) => t.limbs.map((l, k) => ({ l, k })).filter(({ l }) => l.a === n || l.b === n).map((x) => x.k);
export const other = (l: Limb, n: number) => (l.a === n ? l.b : l.a);
/** A limb's line starting at node n. */
export const leaving = (l: Limb, n: number): Mid[] => (l.a === n ? l.line : [...l.line].reverse());

/** How far an end sticks out of the circle it grows from. */
export function sticksOut(t: Tree, limb: number, from: number): number {
  const l = t.limbs[limb], tip = t.nodes[other(l, from)], j = t.nodes[from], end = tip.tip ? { x: tip.tip[0], y: tip.tip[1] } : tip;
  return far(end, j) - j.r;
}

/** Limbs shorter than `least` go, the shortest first; circles that lie in one another become one place; what then runs on is one limb. */
export function tidied(t0: Tree, least: number): { tree: Tree; dropped: { x: number; y: number; out: number }[] } {
  const t: Tree = { nodes: t0.nodes.map((n) => ({ ...n })), limbs: t0.limbs.map((l) => ({ ...l, line: [...l.line] })) }, dropped: { x: number; y: number; out: number }[] = [];
  const joinUp = () => {
    for (let n = 0; n < t.nodes.length; n++) {
      const at = limbsAt(t, n);
      if (at.length !== 2 || at[0] === at[1]) continue;
      const [a, b] = at.map((k) => t.limbs[k]), A = [...leaving(a, n)].reverse(), B = leaving(b, n), one: Limb = { a: other(a, n), b: other(b, n), line: [...A, ...B.slice(1)] };
      t.limbs = t.limbs.filter((l) => l !== a && l !== b); t.limbs.push(one); n = -1;
    }
  };
  joinUp();
  for (;;) {
    let worst = -1, least1 = least;
    t.limbs.forEach((l, k) => {
      for (const [from, end] of [[l.a, l.b], [l.b, l.a]]) if (limbsAt(t, end).length === 1 && limbsAt(t, from).length > 2) { const s = sticksOut(t, k, from); if (s < least1) { least1 = s; worst = k; } }
    });
    if (worst < 0) break;
    const l = t.limbs[worst], end = limbsAt(t, l.b).length === 1 ? l.b : l.a, e = t.nodes[end];
    dropped.push({ x: e.tip?.[0] ?? e.x, y: e.tip?.[1] ?? e.y, out: least1 });
    t.limbs.splice(worst, 1); joinUp();
  }
  // places whose circles overlap by more than half: one place
  for (;;) {
    const k = t.limbs.findIndex((l) => limbsAt(t, l.a).length > 2 && limbsAt(t, l.b).length > 2 && l.a !== l.b && lengthOf(l.line) < 0.75 * Math.max(t.nodes[l.a].r, t.nodes[l.b].r));
    if (k < 0) break;
    const l = t.limbs[k], A = t.nodes[l.a], B = t.nodes[l.b], keep = A.r >= B.r ? l.a : l.b, gone = keep === l.a ? l.b : l.a, C = t.nodes[keep];
    t.limbs.splice(k, 1);
    // of two as large, the middle between them
    if (Math.abs(A.r - B.r) < 0.12 * C.r) { C.x = (A.x + B.x) / 2; C.y = (A.y + B.y) / 2; }
    for (const m of t.limbs) { if (m.a === gone) { m.a = keep; m.line[0] = { ...C }; } if (m.b === gone) { m.b = keep; m.line[m.line.length - 1] = { ...C }; } }
    joinUp();
  }
  return { tree: t, dropped };
}
