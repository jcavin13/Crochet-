/**
 * A snowflake in yarn, seen from above, for places where many are shown at once or one is printed: the piece pinned out by the 3D view's own
 * solver, its stitches drawn by the 3D view's own pen (sim/yarnPaths), flattened into short strokes from the lowest to the highest. No stitch
 * is made up here. Works in a worker; `paint` puts it on a canvas.
 */
import type { Graph } from '@/core/graph';
import type { ParamSet } from '@/core/params';
import { createSim, type BlockPin } from '@/core/sim';
import { buildYarnModel, placeFrames } from '@/features/sim/yarnFrames';
import { drawRings, StitchPen, Strands } from '@/features/sim/yarnPaths';

export interface YarnPicture {
  /** half the side of the square that holds it, mm; its middle is at 0, 0 */
  half: number;
  /** thickness of the yarn, mm */
  yarn: number;
  /** points x, y (mm, y down), stroke after stroke, lowest first */
  points: Float32Array;
  /** where each stroke begins, and the end of the last */
  start: Uint32Array;
  /** 0 … 255: how high it lies */
  high: Uint8Array;
}

const FLAT = [1, 0, 0, 0, 1, 0, 0, 0, 1];
/** Points of a stroke: short, so that yarn that passes over and then under is drawn so. */
const PIECE = 4;

export function yarnPicture(graph: Graph, params: ParamSet, pins: (BlockPin & { x: number; y: number })[], mm = pins.reduce((a, p) => Math.max(a, Math.hypot(p.x, p.y)), 1)): YarnPicture {
  const sim = createSim(graph, params, { table: true, pins, blocked: true, accuracy: 'fast' });
  while (!sim.step(1e9).done) { /* until it lies still */ }
  sim.block();
  const X = sim.positions, model = buildYarnModel(sim.network), f = placeFrames(model, X, FLAT), s = new Strands(), pen = new StitchPen(f, s);
  for (let i = 0; i < model.n; i++) if (f.ok[i]) pen.draw(i, false);
  drawRings(f, s);
  // the pins give the way up: the first point of the template is at the top
  let ax = 0, ay = 0, bx = 0, by = 0, cx = 0, cy = 0, dx = 0, dy = 0;
  for (const p of pins) { ax += X[3 * p.node]; ay += X[3 * p.node + 1]; bx += p.x; by += -p.y; }
  const k = pins.length || 1; ax /= k; ay /= k; bx /= k; by /= k;
  for (const p of pins) { const x = X[3 * p.node] - ax, y = X[3 * p.node + 1] - ay, u = p.x - bx, v = -p.y - by; cx += x * u + y * v; cy += x * v - y * u; dx += x * u - y * v; dy += x * v + y * u; }
  // (turned, or turned over: whichever fits the marks)
  const flip = Math.hypot(dx, dy) > Math.hypot(cx, cy), e = flip ? Math.hypot(dx, dy) : Math.hypot(cx, cy), c = (flip ? dx : cx) / (e || 1), q = (flip ? dy : cy) / (e || 1);
  const put = (x: number, y: number): [number, number] => { x -= ax; y -= ay; if (flip) y = -y; return [c * x - q * y + bx, -(q * x + c * y + by)]; };
  const P = s.pts, strokes: { a: number; b: number; z: number }[] = [];
  let lo = Infinity, hi = -Infinity;
  for (let t = 0; t < s.strands; t++) for (let a = s.start[t]; a < s.start[t + 1] - 1; a += PIECE - 1) {
    const b = Math.min(s.start[t + 1], a + PIECE);
    let z = 0; for (let i = a; i < b; i++) z += P[4 * i + 2];
    z = (flip ? -z : z) / (b - a); lo = Math.min(lo, z); hi = Math.max(hi, z);
    strokes.push({ a, b, z });
  }
  strokes.sort((u, v) => u.z - v.z || u.a - v.a);
  const points = new Float32Array(2 * strokes.reduce((n, u) => n + u.b - u.a, 0)), start = new Uint32Array(strokes.length + 1), high = new Uint8Array(strokes.length);
  let o = 0;
  strokes.forEach((u, i) => {
    start[i] = o / 2; high[i] = Math.round(255 * (u.z - lo) / (hi - lo || 1));
    for (let j = u.a; j < u.b; j++) { const [x, y] = put(P[4 * j], P[4 * j + 1]); points[o++] = x; points[o++] = y; }
  });
  start[strokes.length] = o / 2;
  return { half: mm + 4, yarn: 2 * model.r, points, start, high };
}
