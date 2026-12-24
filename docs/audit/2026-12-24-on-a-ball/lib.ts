// Shared helpers of the "On a ball" audit. Run any script here with: cd app && npx tsx ../docs/audit/2026-12-24-on-a-ball/<script>.ts
import { compilePattern } from '../../../app/src/core/notation';
import type { Graph } from '../../../app/src/core/graph';
import { paramsFor, simConfig, type ParamSet } from '../../../app/src/core/params';
import { buildNetwork, type Network } from '../../../app/src/core/sim/network';
import { readFileSync } from 'node:fs';
import { TEXT } from '../2026-12-24-lace-ball/ball';
export { simConfig, TEXT };
/** one thread from pole to pole, no joins */
export const SPIRAL = readFileSync(`${__dirname}/../2026-12-24-lace-ball/spiral.cro`, 'utf8');
export const f = (v: number, d = 1) => v.toFixed(d);
export const mean = (v: ArrayLike<number>) => { let s = 0; for (let i = 0; i < v.length; i++) s += v[i]; return s / v.length; };
export function compiled(text: string) {
  const c = compilePattern(text), bad = c.diagnostics.filter((d) => d.severity === 'error');
  if (!c.pattern || bad.length) throw new Error(bad.map((d) => `${d.piece ?? ''} ${d.round ?? ''} ${d.message}`).join('\n'));
  return { graph: c.pattern.graph, params: paramsFor(c.pattern), warnings: c.diagnostics.filter((d) => d.severity === 'warning') };
}
export const netOf = (graph: Graph, params: ParamSet): Network => buildNetwork(graph, params, simConfig);
/**
 * The same ball with the second half joined the other way round: join k goes where join −k went. "corresponding" in place of "next"
 * (notation.md 3.13, on the branch of the ball designer): both halves then have their right side outside.
 */
export function backwards(graph: Graph): Graph {
  const g = structuredClone(graph), A = g.pieces![0], B = g.pieces![1], joins = g.nodes.map((_, i) => i).filter((i) => i >= B.firstNode && i <= B.lastNode && g.nodes[i].into.some((a) => ('node' in a ? a.node <= A.lastNode : g.spaces[a.space].round <= A.lastRound)));
  const at = joins.map((i) => g.nodes[i].into), joinAt = joins.map((i) => (g.nodes[i] as { joinAt?: unknown }).joinAt);
  joins.forEach((i, k) => { const q = (joins.length - k) % joins.length; g.nodes[i].into = at[q]; if (joinAt[q] !== undefined) (g.nodes[i] as { joinAt?: unknown }).joinAt = joinAt[q]; });
  return g;
}
import { categoryKey, diameterFor } from '../../../app/src/core/yarn';
/** the thread's thickness, mm */
export const yarnThickness = (p: ParamSet) => diameterFor(categoryKey(p.yarn_weight) ?? '');
import { buildYarnModel, placeFrames } from '../../../app/src/features/sim/yarnFrames';
/** share of the stitches (not chains) that the drawing shows with their right side away from the balloon, part by part */
export function outside(graph: Graph, net: Network, X: ArrayLike<number>): number[] {
  const F = placeFrames(buildYarnModel(net), X, [1, 0, 0, 0, 1, 0, 0, 0, 1]);
  return (graph.pieces ?? [{ firstNode: 0, lastNode: graph.nodes.length - 1 }]).map((p) => { let k = 0, n = 0; for (let i = p.firstNode; i <= p.lastNode; i++) { if (['ch', 'slst', 'picot'].includes(graph.nodes[i].type)) continue; n++; if (F.N[3 * i] * X[3 * i] + F.N[3 * i + 1] * X[3 * i + 1] + F.N[3 * i + 2] * X[3 * i + 2] > 0) k++; } return k / n; });
}
/** pairs of yarn links (along a round, and a stitch on what it is worked into) that cross on the ball without sharing a stitch: [within the parts, between the halves] */
export function crossings(net: Network, X: ArrayLike<number>): [number, number] {
  const N = net.nParticles, u = (i: number) => { const l = Math.hypot(X[3 * i], X[3 * i + 1], X[3 * i + 2]); return [X[3 * i] / l, X[3 * i + 1] / l, X[3 * i + 2] / l]; }, P = Array.from({ length: N }, (_, i) => u(i)), links: [number, number][] = [];
  for (let q = 0; q < net.m; q++) if (net.kind[q] <= 1) links.push([net.I[q], net.J[q]]);
  const cr = (a: number[], b: number[]) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], dot = (a: number[], b: number[]) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
  const mid = links.map(([a, b]) => P[a].map((v, d) => (v + P[b][d]) / 2)), long = Math.max(...links.map(([a, b]) => Math.hypot(...P[a].map((v, d) => v - P[b][d])))), cell = new Map<string, number[]>(), key = (m: number[]) => m.map((v) => Math.floor(v / long));
  mid.forEach((m, k) => { const c = key(m).join(); if (!cell.has(c)) cell.set(c, []); cell.get(c)!.push(k); });
  const part = net.project?.pieceOf; let own = 0, two = 0;
  links.forEach(([a, b], k) => { const [x, y, z] = key(mid[k]); for (let dx = -1; dx < 2; dx++) for (let dy = -1; dy < 2; dy++) for (let dz = -1; dz < 2; dz++) for (const q of cell.get([x + dx, y + dy, z + dz].join()) ?? []) {
    if (q <= k) continue; const [c, d] = links[q]; if (a === c || a === d || b === c || b === d) continue;
    const n1 = cr(P[a], P[b]), n2 = cr(P[c], P[d]); if (dot(n1, P[c]) * dot(n1, P[d]) >= -1e-12 || dot(n2, P[a]) * dot(n2, P[b]) >= -1e-12 || dot(mid[k], mid[q]) < 0) continue;
    if (part && part[a] !== part[c]) two++; else own++; } });
  return [own, two];
}
