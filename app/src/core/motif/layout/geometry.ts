/**
 * Plane geometry for layouts (mm, y down): regular polygons, clipping, areas, and the two
 * generic analyses every tiling shares — which sides meet (collinear overlap of opposite edges,
 * so partial overlaps such as brick rows are found too) and the free boundary (with its corners
 * classified as convex / concave / seam points). Pure.
 */
export type Pt = [number, number];

export const DEG = Math.PI / 180;

/** Vertices of a regular n-gon with circumradius R around (cx, cy), first vertex at `a0` degrees. */
export function regPoly(n: number, R: number, cx: number, cy: number, a0: number): Pt[] {
  const out: Pt[] = [];
  for (let k = 0; k < n; k++) {
    const a = (a0 + (k * 360) / n) * DEG;
    out.push([cx + R * Math.cos(a), cy + R * Math.sin(a)]);
  }
  return out;
}

/** Circumradius of a regular n-gon with side s. */
export const circumR = (n: number, s: number) => s / (2 * Math.sin(Math.PI / n));
/** Apothem (centre to side) of a regular n-gon with side s. */
export const apothemOf = (n: number, s: number) => s / (2 * Math.tan(Math.PI / n));

/** Signed area (positive for the orientation every slot polygon is normalised to). */
export function signedArea(p: Pt[]): number {
  let a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i];
    const [x1, y1] = p[(i + 1) % p.length];
    a += x0 * y1 - x1 * y0;
  }
  return a / 2;
}
export const area = (p: Pt[]) => Math.abs(signedArea(p));

/** Same polygon with positive signed area. */
export function normalise(p: Pt[]): Pt[] {
  return signedArea(p) < 0 ? p.slice().reverse() : p;
}

export function centroid(p: Pt[]): Pt {
  let cx = 0, cy = 0, a = 0;
  for (let i = 0; i < p.length; i++) {
    const [x0, y0] = p[i];
    const [x1, y1] = p[(i + 1) % p.length];
    const c = x0 * y1 - x1 * y0;
    a += c; cx += (x0 + x1) * c; cy += (y0 + y1) * c;
  }
  if (Math.abs(a) < 1e-12) return p.reduce<Pt>((s, q) => [s[0] + q[0] / p.length, s[1] + q[1] / p.length], [0, 0]);
  return [cx / (3 * a), cy / (3 * a)];
}

/** Clip a polygon to the half-plane a·x + b·y <= c (Sutherland–Hodgman, one edge). */
export function clipHalf(p: Pt[], a: number, b: number, c: number): Pt[] {
  const out: Pt[] = [];
  const inside = (q: Pt) => a * q[0] + b * q[1] <= c + 1e-9;
  for (let i = 0; i < p.length; i++) {
    const P = p[i], Q = p[(i + 1) % p.length];
    const pi = inside(P), qi = inside(Q);
    if (pi) out.push(P);
    if (pi !== qi) {
      const fp = a * P[0] + b * P[1] - c, fq = a * Q[0] + b * Q[1] - c;
      const t = fp / (fp - fq);
      out.push([P[0] + t * (Q[0] - P[0]), P[1] + t * (Q[1] - P[1])]);
    }
  }
  return dedupe(out);
}

/** Clip to an axis-aligned box (any bound may be ±Infinity). */
export function clipBox(p: Pt[], x0: number, y0: number, x1: number, y1: number): Pt[] {
  let q = p;
  if (Number.isFinite(x0)) q = clipHalf(q, -1, 0, -x0);
  if (Number.isFinite(x1)) q = clipHalf(q, 1, 0, x1);
  if (Number.isFinite(y0)) q = clipHalf(q, 0, -1, -y0);
  if (Number.isFinite(y1)) q = clipHalf(q, 0, 1, y1);
  return q;
}

function dedupe(p: Pt[]): Pt[] {
  const out: Pt[] = [];
  for (const q of p) {
    const l = out[out.length - 1];
    if (!l || Math.hypot(l[0] - q[0], l[1] - q[1]) > 1e-7) out.push(q);
  }
  if (out.length > 1 && Math.hypot(out[0][0] - out[out.length - 1][0], out[0][1] - out[out.length - 1][1]) < 1e-7) out.pop();
  return out;
}

/** Point in polygon (ray casting). */
export function inPoly(pt: Pt, p: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if (yi > pt[1] !== yj > pt[1] && pt[0] < ((xj - xi) * (pt[1] - yi)) / (yj - yi) + xi) c = !c;
  }
  return c;
}

export interface Bounds { x0: number; y0: number; x1: number; y1: number }
export function boundsOf(pts: Pt[], b: Bounds = { x0: Infinity, y0: Infinity, x1: -Infinity, y1: -Infinity }): Bounds {
  for (const [x, y] of pts) {
    if (x < b.x0) b.x0 = x; if (x > b.x1) b.x1 = x;
    if (y < b.y0) b.y0 = y; if (y > b.y1) b.y1 = y;
  }
  return b;
}

/* ------------------------------------------------------------------ side contacts */

/** Something with an outline: polygon slots (circles have poly = [] and are handled apart). */
export interface Outlined { poly: Pt[] }

export interface Contact {
  a: number; b: number;
  /** side index of a (poly[i] → poly[i+1]) and of b */
  sideA: number; sideB: number;
  /** overlap length, mm */
  length: number;
  /** overlap end points */
  p: Pt; q: Pt;
}

interface EdgeRec { slot: number; side: number; t0: number; t1: number; dir: number; P: Pt; u: Pt }

/**
 * Sides that meet: pairs of edges of different polygons on the same line, running in opposite
 * directions, overlapping by more than `minLen` mm. Handles partial overlaps (offset rows).
 */
export function findContacts(polys: Outlined[], minLen = 0.5, active?: (i: number) => boolean): Contact[] {
  const buckets = new Map<string, EdgeRec[]>();
  polys.forEach((s, i) => {
    if (active && !active(i)) return;
    const p = s.poly;
    for (let k = 0; k < p.length; k++) {
      const P = p[k], Q = p[(k + 1) % p.length];
      const dx = Q[0] - P[0], dy = Q[1] - P[1];
      const len = Math.hypot(dx, dy);
      if (len < 1e-6) continue;
      let phi = Math.atan2(dy, dx);
      if (phi < 0) phi += Math.PI;
      if (phi >= Math.PI - 1e-7) phi -= Math.PI;
      const u: Pt = [Math.cos(phi), Math.sin(phi)];
      const nrm: Pt = [-u[1], u[0]];
      const c = nrm[0] * P[0] + nrm[1] * P[1];
      const tP = u[0] * P[0] + u[1] * P[1], tQ = u[0] * Q[0] + u[1] * Q[1];
      const key = `${Math.round(phi * 2000)}|${Math.round(c * 20)}`;
      const rec: EdgeRec = { slot: i, side: k, t0: Math.min(tP, tQ), t1: Math.max(tP, tQ), dir: tQ > tP ? 1 : -1, P: [P[0], P[1]], u };
      const b = buckets.get(key);
      if (b) b.push(rec); else buckets.set(key, [rec]);
    }
  });
  const out: Contact[] = [];
  for (const list of buckets.values()) {
    if (list.length < 2) continue;
    list.sort((x, y) => x.t0 - y.t0);
    for (let i = 0; i < list.length; i++) {
      const e = list[i];
      for (let j = i + 1; j < list.length && list[j].t0 < e.t1 - minLen; j++) {
        const f = list[j];
        if (f.slot === e.slot || f.dir === e.dir) continue;
        const lo = Math.max(e.t0, f.t0), hi = Math.min(e.t1, f.t1);
        if (hi - lo <= minLen) continue;
        // points on the line at lo and hi
        const base = e.P, tb = e.u[0] * base[0] + e.u[1] * base[1];
        const at = (t: number): Pt => [base[0] + (t - tb) * e.u[0], base[1] + (t - tb) * e.u[1]];
        const [a, b] = e.slot < f.slot ? [e, f] : [f, e];
        out.push({ a: a.slot, b: b.slot, sideA: a.side, sideB: b.side, length: hi - lo, p: at(lo), q: at(hi) });
      }
    }
  }
  out.sort((x, y) => x.a - y.a || x.b - y.b || x.sideA - y.sideA);
  return out;
}

/* ------------------------------------------------------------------ boundary */

export interface FreeSeg {
  slot: number;
  side: number;
  /** oriented like the slot's polygon */
  p: Pt; q: Pt;
  length: number;
  /** fraction of the slot's side this segment covers */
  ofSide: number;
}

/** The parts of every side not covered by a contact: the free outline of the assembled piece. */
export function freeSegments(polys: Outlined[], contacts: Contact[], active?: (i: number) => boolean, minLen = 0.5): FreeSeg[] {
  const cover = new Map<string, [number, number][]>();
  const add = (slot: number, side: number, p: Pt, q: Pt) => {
    const poly = polys[slot].poly;
    const P = poly[side], Q = poly[(side + 1) % poly.length];
    const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
    const t = (x: Pt) => ((x[0] - P[0]) * (Q[0] - P[0]) + (x[1] - P[1]) * (Q[1] - P[1])) / (L * L);
    const a = t(p), b = t(q);
    const k = `${slot}:${side}`;
    const list = cover.get(k) ?? [];
    list.push([Math.min(a, b), Math.max(a, b)]);
    cover.set(k, list);
  };
  for (const c of contacts) { add(c.a, c.sideA, c.p, c.q); add(c.b, c.sideB, c.p, c.q); }
  const out: FreeSeg[] = [];
  polys.forEach((s, i) => {
    if (active && !active(i)) return;
    const poly = s.poly;
    for (let k = 0; k < poly.length; k++) {
      const P = poly[k], Q = poly[(k + 1) % poly.length];
      const L = Math.hypot(Q[0] - P[0], Q[1] - P[1]);
      const iv = (cover.get(`${i}:${k}`) ?? []).sort((x, y) => x[0] - y[0]);
      let t = 0;
      const emit = (t0: number, t1: number) => {
        if ((t1 - t0) * L <= minLen) return;
        out.push({ slot: i, side: k, p: [P[0] + t0 * (Q[0] - P[0]), P[1] + t0 * (Q[1] - P[1])], q: [P[0] + t1 * (Q[0] - P[0]), P[1] + t1 * (Q[1] - P[1])], length: (t1 - t0) * L, ofSide: t1 - t0 });
      };
      for (const [a, b] of iv) { if (a > t) emit(t, a); t = Math.max(t, b); }
      if (t < 1) emit(t, 1);
    }
  });
  return out;
}

export interface OutlineVertex {
  at: Pt;
  /** turn angle in degrees: > 0 convex (outer corner), < 0 concave (inner corner), ≈ 0 straight */
  turn: number;
  kind: 'convex' | 'concave' | 'seam' | 'straight';
  /** slots of the incoming and outgoing segments */
  from: number; to: number;
}

export interface OutlineLoop { segs: FreeSeg[]; vertices: OutlineVertex[]; length: number }

/** Chain free segments into closed loops and classify each vertex. */
export function outlineLoops(free: FreeSeg[], straightDeg = 4): OutlineLoop[] {
  const key = (p: Pt) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
  const byStart = new Map<string, number[]>();
  free.forEach((s, i) => { const k = key(s.p); const l = byStart.get(k); if (l) l.push(i); else byStart.set(k, [i]); });
  const used = new Uint8Array(free.length);
  const loops: OutlineLoop[] = [];
  for (let i0 = 0; i0 < free.length; i0++) {
    if (used[i0]) continue;
    const segs: FreeSeg[] = [];
    let i = i0;
    for (let guard = 0; guard <= free.length; guard++) {
      used[i] = 1;
      segs.push(free[i]);
      const cand = (byStart.get(key(free[i].q)) ?? []).filter((j) => !used[j] || j === i0);
      if (!cand.length) break;
      // several candidates (pieces touching at a point): take the sharpest left turn
      let next = cand[0];
      if (cand.length > 1) {
        const d1 = dirOf(free[i]);
        let best = -Infinity;
        for (const j of cand) { const t = turnDeg(d1, dirOf(free[j])); if (t > best) { best = t; next = j; } }
      }
      if (next === i0) break;
      i = next;
    }
    const vertices: OutlineVertex[] = segs.map((s, k) => {
      const prev = segs[(k - 1 + segs.length) % segs.length];
      const t = turnDeg(dirOf(prev), dirOf(s));
      const kind: OutlineVertex['kind'] = Math.abs(t) < straightDeg ? (prev.slot !== s.slot ? 'seam' : 'straight') : t > 0 ? 'convex' : 'concave';
      return { at: s.p, turn: t, kind, from: prev.slot, to: s.slot };
    });
    loops.push({ segs, vertices, length: segs.reduce((a, s) => a + s.length, 0) });
  }
  loops.sort((a, b) => b.length - a.length);
  return loops;
}

const dirOf = (s: FreeSeg): Pt => [s.q[0] - s.p[0], s.q[1] - s.p[1]];
/** Signed turn from direction d1 to d2, degrees (positive = towards the inside of positive polygons). */
export function turnDeg(d1: Pt, d2: Pt): number {
  const cr = d1[0] * d2[1] - d1[1] * d2[0];
  const dt = d1[0] * d2[0] + d1[1] * d2[1];
  return Math.atan2(cr, dt) / DEG;
}
