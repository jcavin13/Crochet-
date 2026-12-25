/** From a plan to its shape in space and its numbers: what the stitches say by themselves, and what is measured on the shape. */
import type { Pattern } from '../graph';
import { compilePattern } from '../notation';
import { simConfig } from '../params';
import { buildNetwork, type Network } from '../sim';
import { bandShape } from './band';
import { cutsOf, fabricOf, topologyOf, type Fabric, type Topology } from './fabric';
import { grow } from './grow';
import { handleShape } from './handles';
import { inflate } from './inflate';
import { kleinShape } from './klein';
import { radiusOf } from './laws';
import { alexanderAt, curvature, jones, jonesWords, linking, type P3 } from './measure';
import type { MathPlan } from './plan';
import { reefShape, type Placed } from './reef';
import { seifertShape } from './seifert';
import { knotShape, torusShape } from './tube';

export interface Knotted { /** what the line is: the tube itself, or the edge */ of: 'tube' | 'edge'; determinant: number; at2: number; jones: string | null }
export interface Numbers {
  /** from the stitch graph alone */
  topology: Omit<Topology, 'rims'> & { edges: number; edgeStitches: number[] };
  /** from the shape */
  links: { a: number; b: number; times: number }[];
  linkOf: 'rings' | 'edges' | 'bands' | null;
  knot: Knotted | null;
  curvature: { theory: number; measured: number; radius: number } | null;
  /** size over all, mm: longest, middle, shortest */
  size: [number, number, number];
  stitches: number;
  /** places where one face of the fabric passes through another that it does not touch: 0 when nothing goes through anything */
  passes: number;
}
export interface Shaped { network: Network; positions: Float32Array; up: [number, number, number]; numbers: Numbers; placed: Placed[]; settled: boolean }

/** The network as it is drawn: every stitch on the places the fabric says (fabric.ts), which for the second lip of a slit are not in the order the network assumes. */
export function drawn(net: Network, f: Fabric): Network { return { ...net, anchors: net.anchors.map((a, i) => (f.legs[i].length ? f.legs[i] : a)) }; }
/** What can be sent from a worker to the page: without the plane layouts, which hold functions and are not used here. */
export const portable = (net: Network): Network => ({ ...net, outline: null, c2c: null, course: undefined, stadium: undefined, shawl: undefined, ...(net.project ? { project: { ...net.project, nets: [] } } : {}) }) as Network;

const whole = (v: number) => Math.round(v) + 0;
/** Shapes a plan. Null when it was given up (`pause` said no). */
export async function shapeOf(plan: MathPlan, o: { pattern?: Pattern; pause?: () => Promise<boolean>; told?: (share: number) => void } = {}): Promise<Shaped | null> {
  const pattern = o.pattern ?? compilePattern(plan.text).pattern; if (!pattern) throw new Error('The pattern does not come out.');
  const net = buildNetwork(pattern.graph, plan.params, simConfig), m = plan.making, go = { pause: o.pause, told: o.told }; let x: Float64Array, ok = true, lines: P3[][] = [], what: Numbers['linkOf'] = null, fabric: Fabric | null = null, placed: Placed[] = [], knot: Knotted | null = null, up: [number, number, number] = [0, 0, 1];
  const knotted = (l: P3[][], of: Knotted['of']): Knotted => { const J = jones(l); return { of, determinant: alexanderAt(l, -1), at2: alexanderAt(l, 2), jones: J && jonesWords(J) }; };
  switch (m.kind) {
    case 'band': { const s = await bandShape(net, simConfig, m.pieces, { ...go, hand: plan.design.piece === 'trefoilband' ? -1 : 1 }); if (!s) return null; ({ x, ok, fabric } = s); const rims = s.pieces.flatMap((p) => p.rims); if (s.pieces.length > 1) { lines = s.pieces.map((p) => p.middle); what = 'bands'; } else if (rims.length > 1) { lines = rims; what = 'edges'; } if (s.pieces.length === 1) knot = knotted(rims.length > 1 ? [rims[0]] : rims, 'edge'); break; }
    case 'klein': { const s = await kleinShape(net, simConfig, m.plan, go); if (!s) return null; ({ x, ok, fabric } = s); break; }
    case 'torus': { const s = await torusShape(net, simConfig, go); if (!s) return null; ({ x, ok, fabric } = s); break; }
    case 'handles': { const s = await handleShape(net, simConfig, m.plan, go); if (!s) return null; ({ x, ok, fabric } = s); break; }
    case 'knot': { const s = await knotShape(net, simConfig, m.id, go); if (!s) return null; ({ x, ok, fabric } = s); if (s.axes.length > 1) { lines = s.axes; what = 'rings'; } knot = knotted(s.axes, 'tube'); if (s.axes.length === 1) up = flattest(s.axes[0]); break; }
    case 'seifert': { const s = await seifertShape(net, simConfig, m.plan, go); if (!s) return null; ({ x, ok, fabric } = s); if (s.rims.length > 1) { lines = s.rims; what = 'edges'; } knot = s.rims.length === 1 ? knotted(s.rims, 'edge') : null; break; }
    case 'free': {
      if (m.stuffed) { const s = await inflate(net, simConfig, 0.05, go); if (!s) return null; ({ x, ok, fabric } = s); up = [0, 0, -1]; }
      else { const s = await grow(net, simConfig, { ...go, seed: plan.design.seed, calm: m.calm }); if (!s) return null; ({ x, ok, fabric } = s); up = m.stem ? standing(net, s.x) : [0, 0, 1]; }
      break;
    }
    case 'reef': { const s = await reefShape(net, simConfig, m.plan.parts, go); if (!s) return null; ({ x, ok, placed } = s); break; }
  }
  fabric ??= fabricOf(net);
  const t = topologyOf(fabric), links: Numbers['links'] = [];
  for (let a = 0; a < lines.length; a++) for (let b = a + 1; b < lines.length; b++) links.push({ a, b, times: whole(linking(lines[a], lines[b])) });
  const { rims, ...counts } = t, g = net.graph;
  // the curvature of the plane and the trumpet, away from the middle and the edge
  let curve: Numbers['curvature'] = null;
  if (plan.design.piece === 'hyperbolic' || plan.design.piece === 'trumpet') {
    const h = plan.params.stitches.sc.height, R = radiusOf(plan.design.every, h), n = g.rounds.length, from = plan.design.piece === 'trumpet' ? 3 : 1;
    curve = { theory: -1 / (R * R), measured: curvature(fabric, x, fabric.course.filter((i) => g.nodes[i].round >= from && g.nodes[i].round < n - 1)).mean, radius: R };
  }
  return { network: portable(drawn(net, fabric)), positions: Float32Array.from(x), up, placed, settled: ok, numbers: { topology: { ...counts, edges: rims.length, edgeStitches: rims.map((r) => r.length) }, links, linkOf: what, knot, curvature: curve, size: sizeOf(x, net.nNodes, up), stitches: fabric.course.length, passes: cutsOf(fabric, x) } };
}
/** The direction a line is least deep in: seen from there, a knot shows most of itself. By powers of (trace − covariance). */
function flattest(l: readonly P3[]): [number, number, number] {
  const c = [0, 1, 2].map((d) => l.reduce((s, p) => s + p[d], 0) / l.length), C = [0, 1, 2].map((a) => [0, 1, 2].map((b) => l.reduce((s, p) => s + (p[a] - c[a]) * (p[b] - c[b]), 0))), t = C[0][0] + C[1][1] + C[2][2];
  let v = [0.3, 0.2, 1]; for (let k = 0; k < 200; k++) { const w = [0, 1, 2].map((a) => t * v[a] - C[a][0] * v[0] - C[a][1] * v[1] - C[a][2] * v[2]), n = Math.hypot(...w) || 1; v = w.map((q) => q / n); }
  return v[2] < 0 ? [-v[0], -v[1], -v[2]] : [v[0], v[1], v[2]];
}
/** From the first ring to the middle of the whole. */
function standing(net: Network, x: Float64Array): [number, number, number] {
  const c = [0, 0, 0], a = [0, 0, 0], n = net.nNodes, k = net.graph.rounds[Math.min(3, net.graph.rounds.length - 1)].last + 1;
  for (let i = 0; i < n; i++) for (let d = 0; d < 3; d++) { c[d] += x[3 * i + d] / n; if (i < k) a[d] += x[3 * i + d] / k; }
  const v = c.map((q, d) => q - a[d]), l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l];
}
function sizeOf(x: ArrayLike<number>, n: number, up: readonly number[]): [number, number, number] {
  const span = (d: number[]) => { let a = Infinity, b = -Infinity; for (let i = 0; i < n; i++) { const v = x[3 * i] * d[0] + x[3 * i + 1] * d[1] + x[3 * i + 2] * d[2]; if (v < a) a = v; if (v > b) b = v; } return b - a; };
  const u = Math.abs(up[2]) > 0.9 ? [1, 0, 0] : [up[1], -up[0], 0], l = Math.hypot(...u), e = u.map((v) => v / l), f = [up[1] * e[2] - up[2] * e[1], up[2] * e[0] - up[0] * e[2], up[0] * e[1] - up[1] * e[0]]; let best = [0, Infinity];
  for (let k = 0; k < 18; k++) { const t = (k * Math.PI) / 18, q = span(e.map((v, d) => Math.cos(t) * v + Math.sin(t) * f[d])); best = [Math.max(best[0], q), Math.min(best[1], q)]; }
  return [best[0], best[1], span([...up])];
}
