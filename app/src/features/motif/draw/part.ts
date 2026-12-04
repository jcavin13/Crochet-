/**
 * Geometry of half and quarter motifs for drawing: which piece of the polygon a part is, where
 * its straight cut edges are, and where the rows turn. Pure; mm, y down, the polygon convention of
 * ./texture (`vertexAngle`).
 *
 * A half is cut through two opposite corners (half hexagon = trapezoid, half square = triangle,
 * half octagon); a quarter square is the triangle centre–corner–corner (one full side, two cuts
 * from the centre). That matches core/motif `partialMotif` (`edge.parts`: n/2 or n/4 full sides
 * and the cut edges) and the layout planner's part slots (a whole motif clipped by a straight line
 * through its centre).
 */
import { vertexAngle } from './texture';

export type Pt = [number, number];

/** How far `p` lies inside the outline (apothem `a`, n sides, rotated by `rot` radians); negative outside. */
export function insideDepth(p: Pt, n: number, a: number, rot = 0): number {
  if (!n) return a - Math.hypot(p[0], p[1]);
  let d = Infinity;
  for (let k = 0; k < n; k++) {
    const na = vertexAngle(n, k) + Math.PI / n + rot;
    d = Math.min(d, a - (p[0] * Math.cos(na) + p[1] * Math.sin(na)));
  }
  return d;
}

/**
 * The region of a part, shown with its cut edge at the bottom (half) or its full side at the top
 * (quarter): the rotation to apply to the whole motif (degrees) and the clip polygon in the rotated
 * frame.
 */
export function partShape(n: number, apothem: number, part: 'half' | 'quarter'): { rotate: number; poly: Pt[] } | null {
  if (!n || n % 2 || (part === 'quarter' && n !== 4)) return null;
  const R = apothem / Math.cos(Math.PI / n);
  const a0 = vertexAngle(n, 0);
  if (part === 'half') {
    const th = Math.PI - a0;
    const poly: Pt[] = [];
    for (let k = 0; k <= n / 2; k++) { const a = vertexAngle(n, k) + th; poly.push([R * Math.cos(a), R * Math.sin(a)]); }
    return { rotate: (th * 180) / Math.PI, poly };
  }
  const th = (5 * Math.PI) / 4 - a0;
  const v = (k: number): Pt => { const a = vertexAngle(n, k) + th; return [R * Math.cos(a), R * Math.sin(a)]; };
  return { rotate: (th * 180) / Math.PI, poly: [[0, 0], v(0), v(1)] };
}

/** Edges of a clip polygon that are cut (lie inside the outline), not the motif's own sides. */
export function cutEdges(poly: Pt[], n: number, apothem: number, rot = 0): [Pt, Pt][] {
  const out: [Pt, Pt][] = [];
  const eps = apothem * 0.02;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i], q = poly[(i + 1) % poly.length];
    const mid: Pt = [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
    if (Math.hypot(q[0] - p[0], q[1] - p[1]) > eps && insideDepth(mid, n, apothem, rot) > eps) out.push([p, q]);
  }
  return out;
}

/** Bounding box of points. */
export function bbox(pts: Pt[]): { x: number; y: number; w: number; h: number } {
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const x = Math.min(...xs), y = Math.min(...ys);
  return { x, y, w: Math.max(...xs) - x, h: Math.max(...ys) - y };
}

/**
 * Where to put the row-direction hint of each row: the unit direction from the cut edges into the
 * part (rows run across it, turning at the cut edges), and the tangent the rows run along.
 */
export function rowDirection(poly: Pt[], cuts: [Pt, Pt][]): { dx: number; dy: number } | null {
  if (!cuts.length || poly.length < 3) return null;
  const cx = poly.reduce((a, p) => a + p[0], 0) / poly.length, cy = poly.reduce((a, p) => a + p[1], 0) / poly.length;
  const mx = cuts.reduce((a, [p, q]) => a + (p[0] + q[0]) / 2, 0) / cuts.length, my = cuts.reduce((a, [p, q]) => a + (p[1] + q[1]) / 2, 0) / cuts.length;
  const dx = cx - mx, dy = cy - my, L = Math.hypot(dx, dy);
  return L > 1e-6 ? { dx: dx / L, dy: dy / L } : null;
}

/** Distance from the centre to an outline of apothem `a` along unit direction (dx, dy). */
export function reach(n: number, a: number, dx: number, dy: number, rot = 0): number {
  if (!n) return a;
  let m = 0;
  for (let k = 0; k < n; k++) { const na = vertexAngle(n, k) + Math.PI / n + rot; m = Math.max(m, dx * Math.cos(na) + dy * Math.sin(na)); }
  return a / Math.max(1e-6, m);
}
