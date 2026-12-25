/**
 * A drawn outline → a clean one: whatever was drawn is filled, the largest part kept, holes closed, the wobble of the hand
 * evened out, and the contour read off again as points at even steps. Units: cells of the grid; y runs up. Pure.
 */
import { same } from '../sim/detmath';

export type P2 = readonly [number, number];
/** What is not a shape one can work from is said in plain words. */
export class ShapeError extends Error {}

/** The long side of the drawing in cells: finer than a stitch for anything one would crochet. */
export const CELLS = 170;
const MARGIN = 6;

export interface Outline {
  w: number; h: number;
  /** cells inside: 1 */
  mask: Uint8Array;
  /** the contour at even steps, anticlockwise */
  line: P2[];
  step: number;
  /** cells per unit of the drawing, and the drawing's place of cell 0,0 */
  scale: number; x0: number; y0: number;
  /** length and width of its box, in cells */
  long: number;
  area: number;
  /** what was changed about the drawing */
  notes: string[];
}

/** Cells of a grid inside a line that may cross itself. */
function fill(P: P2[], w: number, h: number): Uint8Array {
  const m = new Uint8Array(w * h);
  for (let y = 0; y < h; y++) {
    const c: [number, number][] = [], v = y + 0.5;
    for (let k = 0; k < P.length; k++) {
      const a = P[k], b = P[(k + 1) % P.length];
      if (a[1] <= v === b[1] <= v) continue;
      c.push([a[0] + ((v - a[1]) / (b[1] - a[1])) * (b[0] - a[0]), b[1] > a[1] ? 1 : -1]);
    }
    c.sort((a, b) => a[0] - b[0]);
    let n = 0;
    for (let k = 0; k + 1 < c.length; k++) { n += c[k][1]; if (n) for (let x = Math.max(0, Math.ceil(c[k][0] - 0.5)); x <= Math.min(w - 1, Math.floor(c[k + 1][0] - 0.5)); x++) m[y * w + x] = 1; }
  }
  return m;
}
/** Connected parts of the cells with value v: which one each belongs to (from 1), and their sizes. */
function partsOf(m: Uint8Array, w: number, h: number, v: 0 | 1): { of: Int32Array; size: number[] } {
  const of = new Int32Array(m.length), size = [0], stack: number[] = [];
  for (let s = 0; s < m.length; s++) {
    if (m[s] !== v || of[s]) continue;
    const id = size.length; let n = 0;
    stack.push(s); of[s] = id;
    while (stack.length) {
      const q = stack.pop()!, x = q % w; n++;
      for (const t of [x > 0 ? q - 1 : -1, x < w - 1 ? q + 1 : -1, q - w, q + w]) if (t >= 0 && t < m.length && m[t] === v && !of[t]) { of[t] = id; stack.push(t); }
    }
    size.push(n);
  }
  return { of, size };
}
/** Evened out with a small bell three times over (whole numbers of cells: the same everywhere). */
function blurred(m: ArrayLike<number>, w: number, h: number, r: number): Float64Array {
  let a = Float64Array.from(m), b = new Float64Array(a.length);
  const n = 2 * r + 1;
  for (let k = 0; k < 3; k++) {
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let d = -r; d <= r; d++) { const q = x + d; if (q >= 0 && q < w) s += a[y * w + q]; } b[y * w + x] = s / n; }
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { let s = 0; for (let d = -r; d <= r; d++) { const q = y + d; if (q >= 0 && q < h) s += b[q * w + x]; } a[y * w + x] = s / n; }
  }
  return a;
}
/** The longest closed line at which a field of cell middles passes `at`, anticlockwise round what is above it. */
function level(f: Float64Array, w: number, h: number, at: number): P2[] {
  const next = new Map<string, { to: string; p: P2 }>(), key = (x: number, y: number, up: 0 | 1) => `${x},${y},${up}`;
  const pt = (x: number, y: number, up: 0 | 1): P2 => { const a = f[y * w + x], b = f[up ? (y + 1) * w + x : y * w + x + 1], t = (at - a) / (b - a); return up ? [x + 0.5, y + 0.5 + t] : [x + 0.5 + t, y + 0.5]; };
  for (let y = 0; y + 1 < h; y++) for (let x = 0; x + 1 < w; x++) {
    const c = [f[y * w + x], f[y * w + x + 1], f[(y + 1) * w + x + 1], f[(y + 1) * w + x]].map((v) => v > at), k = (c[0] ? 1 : 0) + (c[1] ? 2 : 0) + (c[2] ? 4 : 0) + (c[3] ? 8 : 0);
    if (k === 0 || k === 15) continue;
    // sides: 0 below, 1 right, 2 above, 3 left; lines run with the inside on their left
    const S: [number, number, 0 | 1][] = [[x, y, 0], [x + 1, y, 1], [x, y + 1, 0], [x, y, 1]], mid = (f[y * w + x] + f[y * w + x + 1] + f[(y + 1) * w + x] + f[(y + 1) * w + x + 1]) / 4 > at;
    const L: Record<number, [number, number][]> = { 1: [[0, 3]], 2: [[1, 0]], 3: [[1, 3]], 4: [[2, 1]], 5: mid ? [[0, 1], [2, 3]] : [[0, 3], [2, 1]], 6: [[2, 0]], 7: [[2, 3]], 8: [[3, 2]], 9: [[0, 2]], 10: mid ? [[3, 0], [1, 2]] : [[1, 0], [3, 2]], 11: [[1, 2]], 12: [[3, 1]], 13: [[0, 1]], 14: [[3, 0]] };
    for (const [a, b] of L[k]) next.set(key(...S[a]), { to: key(...S[b]), p: pt(...S[a]) });
  }
  let best: P2[] = [], most = 0;
  const seen = new Set<string>();
  for (const s of next.keys()) {
    if (seen.has(s)) continue;
    const P: P2[] = [];
    for (let k: string | undefined = s; k !== undefined && !seen.has(k); k = next.get(k)?.to) { seen.add(k); const n = next.get(k); if (n) P.push(n.p); }
    const a = Math.abs(areaOf(P));
    if (a > most) { most = a; best = P; }
  }
  return areaOf(best) < 0 ? best.reverse() : best;
}
/** The outer contour of a set of cells. */
export const contourOf = (m: Uint8Array, w: number, h: number): P2[] => level(blurred(m, w, h, 1), w, h, 0.5);
export const areaOf = (P: readonly P2[]): number => { let s = 0; for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length]; s += a[0] * b[1] - b[0] * a[1]; } return s / 2; };
/** A closed line as `n` points at even steps. */
export function evenly(P: readonly P2[], n: number): { line: P2[]; step: number } {
  const L = [0]; for (let k = 0; k < P.length; k++) { const a = P[k], b = P[(k + 1) % P.length]; L.push(L[k] + Math.sqrt((a[0] - b[0]) ** 2 + (a[1] - b[1]) ** 2)); }
  const all = L[P.length], out: P2[] = [];
  for (let i = 0, k = 0; i < n; i++) { const t = (i * all) / n; while (k + 1 < P.length && L[k + 1] < t) k++; const a = P[k], b = P[(k + 1) % P.length], u = (t - L[k]) / (L[k + 1] - L[k] || 1); out.push([same(a[0] + u * (b[0] - a[0])), same(a[1] + u * (b[1] - a[1]))]); }
  return { line: out, step: all / n };
}

/** `drawn`: the line as it was drawn, y up; it is closed from its end to its start. */
export function readOutline(drawn: readonly P2[]): Outline {
  const P = drawn.filter((p) => Number.isFinite(p[0]) && Number.isFinite(p[1]));
  if (P.length < 3) throw new ShapeError('Draw a closed outline first.');
  const xs = P.map((p) => p[0]), ys = P.map((p) => p[1]), lo = [xs, ys].map((v) => v.reduce((a, b) => Math.min(a, b))), hi = [xs, ys].map((v) => v.reduce((a, b) => Math.max(a, b))), box = Math.max(hi[0] - lo[0], hi[1] - lo[1]);
  if (!(box > 0)) throw new ShapeError('Draw a closed outline first.');
  const scale = CELLS / box, x0 = lo[0] - MARGIN / scale, y0 = lo[1] - MARGIN / scale, w = Math.ceil((hi[0] - lo[0]) * scale) + 2 * MARGIN, h = Math.ceil((hi[1] - lo[1]) * scale) + 2 * MARGIN, notes: string[] = [];
  const m = fill(P.map((p): P2 => [(p[0] - x0) * scale, (p[1] - y0) * scale]), w, h);
  // holes are closed: rounds cannot go through them
  const out = partsOf(m, w, h, 0), sea = out.of[0], holes = out.size.reduce((s, n, k) => (k && k !== sea ? s + n : s), 0);
  if (holes > 40) notes.push('The gap inside your drawing is filled: a stuffed piece has no hole there.');
  for (let q = 0; q < m.length; q++) if (!m[q] && out.of[q] !== sea) m[q] = 1;
  const f = blurred(m, w, h, 1), smooth = new Uint8Array(m.length);
  for (let q = 0; q < m.length; q++) smooth[q] = f[q] > 0.5 ? 1 : 0;
  const got = partsOf(smooth, w, h, 1);
  let big = 0; got.size.forEach((n, k) => { if (k && n > (got.size[big] || 0)) big = k; });
  if (!big || got.size[big] < 60) throw new ShapeError('This outline has no inside to stuff. Draw a line round a shape and come back to where you began.');
  const rest = got.size.reduce((s, n, k) => (k && k !== big ? s + n : s), 0);
  if (rest > 0.02 * got.size[big]) notes.push('Your drawing falls into several shapes. The largest one is used.');
  for (let q = 0; q < m.length; q++) if (got.of[q] !== big) { smooth[q] = 0; if (got.of[q]) f[q] = 0; }
  const raw = level(f, w, h, 0.5), { line, step } = evenly(raw, 720), bx = line.map((p) => p[0]), by = line.map((p) => p[1]);
  return { w, h, mask: smooth, line, step, scale, x0, y0, long: Math.max(Math.max(...bx) - Math.min(...bx), Math.max(...by) - Math.min(...by)), area: Math.abs(areaOf(line)), notes };
}
