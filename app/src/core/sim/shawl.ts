/**
 * Shawls made in turned rows from the middle of the long edge (spec/physics.md 7.9): the triangle with a spine, the half
 * circle, the crescent. `findShawl` reads the shape off the stitches, `shawlLayout` draws it flat as it is pinned out, and
 * `shawlPins` says where a blocker puts the wire and the pins. Port: `crolab.shawl`.
 *
 * The shape is read from how the columns of stitches move from row to row, not from a header. Take the row below, its middle
 * at 0, and see how far each stitch stands from the one it is worked into, in row heights:
 *   a triangle     as far on either side as A = tan(angle between the spine and the way the rows go), the same all along the half row
 *   a half circle  in proportion to its place, 1 / the distance from the start
 *   a crescent     the same, but 1 / (R0 + that distance): the rows bend about a point R0 above the neck
 * Only sums, products and square roots go into the drawing besides `dsin` and `dcos`, so it is the same in every browser.
 */
import type { Graph } from '../graph';
import { dsin, dsincos } from './detmath';

export type ShawlKind = 'triangle' | 'half circle' | 'crescent';

/** What is known of the pattern when the shape is looked for: per node its width, height, whether it counts, and what it stands on (particles). */
export interface ShawlInput { g: Graph; w: ArrayLike<number>; h: ArrayLike<number>; counting: ArrayLike<boolean>; anchors: number[][] }

export interface Shawl {
  kind: ShawlKind;
  /** triangle: tan of the angle between the spine and the direction in which a half's rows are laid on (1: the spine and the long edge both at 45 degrees) */
  A: number;
  /** crescent: how far above the start the rows' centre lies; 0 for a half circle */
  R0: number;
  qx: Float64Array; qy: Float64Array; has: Uint8Array;
  /** per row: the distance of its line from the start */
  d: Float64Array;
  /** per row: how long its line is over what its stitches take up side by side (1.1: they have to stretch by a tenth) */
  pull: Float64Array;
  /** per row: the stitches at its two ends, the left one first */
  ends: [number, number][];
  /** per node: how far out it stands from the start, along the way its part of the row is laid on */
  rho: Float64Array;
  /** per node: its place along its row, 0 at the left end, 1 at the right one */
  v: Float64Array;
  /** the point of row r at place v, as far out as rho */
  at: (r: number, v: number, rho: number) => [number, number];
  /** the place v along row r that lies straight out over node i of an earlier row */
  above: (r: number, i: number) => number;
}

/** Where a blocker holds the shawl: the two wing tips and the points of the lower edge, left to right, then the row ends on the wire along the long edge. */
export interface ShawlPins { nodes: number[]; targets: Float64Array; /** how many of `nodes` are wing tips and points; the others are on the wire */ points: number; /** the lower edge has points of its own (else it is pinned at even distances) */ pointed: boolean; /** the length of the lower edge to one pin, mm */ each: number }

/** The fewest rows that make a shawl: less is a motif or a swatch. */
export const SHAWL_MIN_ROWS = 7;
/** Row ends must lie on the ends of the row below in at least this share of the rows. */
const EDGE_ROWS = 0.9;
/** The rows before the border, which has points of its own: at most the last four, and never more than a quarter. */
const body = (n: number) => n - Math.min(4, n >> 2);
/** How much room a chain takes in its row: one or two lie straight between their stitches, longer runs hang in loops that the next row pulls open. */
export const CHAIN_ROOM = [1, 0.95, 0.95, 0.85, 0.75] as const;
const room = (m: number) => CHAIN_ROOM[Math.min(m, CHAIN_ROOM.length - 1)];
/** How strongly a stitch is drawn to stand straight over its foot, against keeping its distance from its neighbours (a pull over one row height against one over one stitch); the points of a border stand over their own middles. */
const LEAN = 0.2, LEAN_EDGE = 0.6;
/** A loop that the next row pulls open hangs down by this share of its chains: a short one is nearly straight. */
const drop = (m: number) => (m < 3 ? 0 : m < 6 ? 0.2 : 0.33);

interface Rows {
  n: number;
  /** per row: its nodes from .. to, the stitches that count, its direction (+1: left to right), its width */
  st: number[][]; dir: number[]; W: Float64Array;
  /** per node: its middle, measured from the middle of its row, left to right */
  y: Float64Array;
  /** per row: the height it adds */
  H: Float64Array;
}

function readRows({ g, w, h, counting, anchors }: ShawlInput): Rows | null {
  const nR = g.rounds.length, n = g.nodes.length;
  if (g.pieces?.length || nR < SHAWL_MIN_ROWS) return null;
  if (g.rounds.some((r, k) => r.first < 0 || r.kind !== 'row' || r.short || r.reversed || (k > 0 && !r.turned))) return null;
  const c = new Float64Array(n), run = new Int32Array(n);
  for (let i = 0; i < n; i++) if (counting[i]) c[i] = w[i];
  for (const s of g.spaces) if (s.kind === 'chsp') for (const k of s.chains) { run[k] = s.chains.length; if (!counting[k]) c[k] = w[k] * room(s.chains.length); }
  const out: Rows = { n: nR, st: [], dir: [], W: new Float64Array(nR), y: new Float64Array(n), H: new Float64Array(nR) };
  for (let r = 0; r < nR; r++) {
    const R = g.rounds[r], st: number[] = [];
    let cum = 0, H = 0;
    for (let i = R.first; i <= R.last; i++) {
      out.y[i] = cum + 0.5 * c[i]; cum += c[i];
      if (!counting[i]) continue;
      st.push(i);
      const a = anchors[i][0];
      H += h[i] + (a !== undefined && a < n && !counting[a] ? drop(run[a]) * run[a] * w[a] : 0);
    }
    if (st.length < 2) return null;
    const dir = r % 2 ? -1 : 1;
    for (let i = R.first; i <= R.last; i++) out.y[i] = dir * (out.y[i] - 0.5 * cum);
    out.st.push(st); out.dir.push(dir); out.W[r] = cum; out.H[r] = H / st.length;
  }
  return out;
}

/** Where the anchors of stitch i lie in their row (their mean), or NaN when they are not all in the row below. */
function footOf(inp: ShawlInput, rows: Rows, i: number, r: number): number {
  let s = 0, k = 0;
  for (const a of inp.anchors[i]) { if (a >= inp.g.nodes.length || inp.g.nodes[a].round !== r - 1) return NaN; s += rows.y[a]; k++; }
  return k ? s / k : NaN;
}

/** The shape the rows make, or null when they make none of these. */
export function findShawl(inp: ShawlInput): { kind: ShawlKind; A: number; R0: number; rows: Rows } | null {
  const { g, anchors } = inp, rows = readRows(inp);
  if (!rows) return null;
  // the first row all worked into one place
  const first = new Set(rows.st[0].map((i) => { const a = g.nodes[i].into[0]; return !a ? -1 : 'space' in a ? a.space : g.nodes.length + a.node; }));
  if (first.size !== 1 || first.has(-1)) return null;
  // each row runs from one end of the row below to the other
  let good = 0;
  for (let r = 1; r < rows.n; r++) {
    const st = rows.st[r], half = 0.5 * rows.W[r - 1], a = footOf(inp, rows, st[0], r), b = footOf(inp, rows, st[st.length - 1], r), near = Math.max(0.12 * half, 2.2 * inp.w[st[0]]);
    if (Math.abs(a) >= half - near && Math.abs(b) >= half - near && a * b < 0) good++;
  }
  if (good < EDGE_ROWS * (rows.n - 1)) return null;
  // how the stitches stand over the row below: delta = H (A sgn y + y / R). A border's last rows skip and gather: they are left out
  let sumA = 0, sumH = 0, wider = 1, from = 0, to = 0, D = rows.H[0], wings = 0, deep = D;
  for (let r = 1; r < rows.n; r++) {
    const H = rows.H[r], half = 0.5 * rows.W[r - 1];
    let s1 = 0, sy = 0, syy = 0, d1 = 0, dy = 0;
    if (r < body(rows.n) && half > 2.5 * H) for (const i of rows.st[r]) {
      const y0 = footOf(inp, rows, i, r), ay = Math.abs(y0);
      if (!(ay <= 0.8 * half) || ay < 0.6 * H) continue;
      const d = ((y0 < 0 ? -1 : 1) * (rows.y[i] - y0)) / H;
      s1++; sy += ay; syy += ay * ay; d1 += d; dy += d * ay;
    }
    const det = s1 * syy - sy * sy;
    if (s1 >= 6 && det > 1e-9 * s1 * syy) {
      sumA += (H * (d1 * syy - dy * sy)) / det; sumH += H;
      // how much wider the same columns are than in the row below, all rows together: (R0 + to) / (R0 + from)
      const more = (H * (s1 * dy - sy * d1)) / det;
      wider *= 1 + more;
      // … and what the row reaches out at each end beyond that
      wings += 0.5 * rows.W[r] - half * (1 + more);
      if (!from) from = D;
      to = D + H;
    }
    D += H;
    if (r < body(rows.n)) deep = D;
  }
  if (!(sumH > 0)) return null;
  const A = sumA / sumH, R0 = wider > 1 ? (to - wider * from) / (wider - 1) : Infinity, last = rows.W[body(rows.n) - 1];
  const E = wings / sumH;
  if (A > 0.5) return A < 2.2 ? { kind: 'triangle', A: Math.abs(A - 1) < 0.3 ? 1 : A, R0: 0, rows } : null;
  if (A < -0.5) return null;
  // ends that go straight out from the start: half a turn about it; ends that reach out sideways: wings
  if (E < 0.6) return R0 < 0.35 * deep && Math.abs(last / (Math.PI * deep) - 1) < 0.5 ? { kind: 'half circle', A: 0, R0: 0, rows } : null;
  const bent = Math.max(R0, 0.3 * deep);
  return R0 < 5 * deep && last > 1.6 * deep && last / (bent + deep) < 1.9 * Math.PI ? { kind: 'crescent', A: 0, R0: bent, rows } : null;
}

/** The least squares of y = a + b x + c x x. */
function parabola(xs: ArrayLike<number>, ys: ArrayLike<number>): (x: number) => number {
  const s = [0, 0, 0, 0, 0], t = [0, 0, 0], k = 1 / xs[xs.length - 1];
  for (let i = 0; i < xs.length; i++) { const x = xs[i] * k; let p = 1; for (let q = 0; q < 5; q++) { s[q] += p; if (q < 3) t[q] += p * ys[i]; p *= x; } }
  const M = [[s[0], s[1], s[2], t[0]], [s[1], s[2], s[3], t[1]], [s[2], s[3], s[4], t[2]]];
  for (let q = 0; q < 3; q++) for (let r = 0; r < 3; r++) if (r !== q) { const f = M[r][q] / M[q][q]; for (let e = q; e < 4; e++) M[r][e] -= f * M[q][e]; }
  const [a, b, c] = [0, 1, 2].map((q) => M[q][3] / M[q][q]);
  return (x) => a + (b + c * x * k) * x * k;
}

/** The shawl drawn flat, its long edge along the top and the rows going down; the start at the origin. Null when it is no shawl. */
export function shawlLayout(inp: ShawlInput): Shawl | null {
  const found = findShawl(inp);
  if (!found) return null;
  const { g, w, h, counting, anchors } = inp, { kind, A, R0, rows } = found, n = g.nodes.length;
  const out: Shawl = {
    kind, A, R0, qx: new Float64Array(n).fill(NaN), qy: new Float64Array(n).fill(NaN), has: new Uint8Array(n), d: new Float64Array(rows.n), pull: new Float64Array(rows.n),
    ends: rows.st.map((st, r) => (rows.dir[r] > 0 ? [st[0], st[st.length - 1]] : [st[st.length - 1], st[0]])), rho: new Float64Array(n).fill(NaN), v: new Float64Array(n).fill(NaN), at: () => [NaN, NaN], above: () => NaN,
  };
  if (kind === 'crescent') {
    // the ends of the rows lie on a smooth line: half their lengths as a parabola of how far down they are, which the rows' own heights decide, carried on into the border
    draw((r, d) => (0.5 * rows.W[Math.min(r, body(rows.n) - 1)]) / (R0 + d));
    const n0 = body(rows.n), half = parabola(out.d.slice(0, n0), rows.W.slice(0, n0).map((x) => 0.5 * x));
    // … but the first row's ends are both in the ring, so it reaches out no further than they are long; the rows after it catch up
    const first = Math.max(h[out.ends[0][0]], h[out.ends[0][1]]), d0 = out.d[0], quick = (1.6 * (half(0.5 * out.d[n0 - 1]) - half(d0))) / (0.5 * out.d[n0 - 1] - d0);
    draw((_, d) => Math.max(0.5 * first, Math.min(half(d), first + quick * (d - d0))) / (R0 + d));
  } else draw(() => 0.5 * Math.PI);
  return out;

  /** One pass, row by row. `turn(r, d)`: half the angle a curved row goes through. */
  function draw(turn: (r: number, d: number) => number): void {
    // triangle: each half's rows run along (tx, ty), laid on along (nx, ny); the spine at -tan1 of it, the edge at +tan2
    const cos1 = 1 / Math.sqrt(1 + A * A), sin1 = A * cos1, full = A + 1 / A;
    // (asked for two or three times on end for the same stitch)
    let angle = NaN, both: [number, number] = [0, 1];
    const trig = (th: number) => (th === angle ? both : (angle = th, both = dsincos(th)));
    const put = (i: number, x: number, y: number) => { out.qx[i] = x; out.qy[i] = y; out.has[i] = 1; };
    const place = (r: number, v: number, rho: number, d: number): [number, number] => {
      if (kind === 'triangle') { const s = v < 0.5 ? -1 : 1, t = rho * (Math.abs(2 * v - 1) * full - A); return [s * (sin1 * rho + cos1 * t), -cos1 * rho + sin1 * t]; }
      const th = (2 * v - 1) * turn(r, d);
      const [sin, cos] = trig(th);
      return [(R0 + rho) * sin, R0 - (R0 + rho) * cos];
    };
    const outward = (r: number, v: number, d: number): [number, number] => {
      if (kind === 'triangle') return Math.abs(v - 0.5) < 1e-6 ? [0, -1] : [(v < 0.5 ? -1 : 1) * sin1, -cos1];
      const th = (2 * v - 1) * turn(r, d);
      const [sin, cos] = trig(th);
      return [sin, -cos];
    };
    /**
     * Where the stitches of a row stand along it, from its left end, on a line of length L at distance d: spread by their own widths,
     * and drawn a little towards standing straight over their feet (`LEAN`), the two ends at the ends of the line.
     */
    const seat = (r: number, left: readonly number[], d: number, D: number): number => {
      const m = left.length, L = kind === 'triangle' ? 2 * d * full : 2 * turn(r, d) * (R0 + d), gap: number[] = [], foot: number[] = [];
      let sum = 0;
      for (let k = 1; k < m; k++) { gap.push(Math.max(rows.y[left[k]] - rows.y[left[k - 1]], 1e-6)); sum += gap[k - 1]; }
      left.forEach((i, k) => {
        let q = 0, c = 0;
        if (r) for (const a of anchors[i]) if (a < n && out.has[a]) {
          const v = out.v[a], s = (Math.abs(v - 0.5) < 1e-3 ? k - 0.5 * (m - 1) : v - 0.5) < 0 ? -1 : 1;
          q += kind === 'triangle' ? s * (out.rho[a] * (Math.abs(2 * v - 1) * full - A) + A * d) : (2 * v - 1) * turn(r - 1, D) * (R0 + d); c++;
        }
        foot.push(c ? 0.5 * L + q / c : NaN);
      });
      // one spring between every two neighbours, one from each stitch to its foot: three terms a line, solved straight through
      const x = new Float64Array(m), p = new Float64Array(m), e = new Float64Array(m), t = L / sum, lean = (r >= body(rows.n) ? LEAN_EDGE : LEAN) / (rows.H[r] * rows.H[r]), wide = (sum * t) / (m - 1), k1 = (k: number) => 1 / (gap[k] * t * wide);
      x[m - 1] = L;
      for (let k = 1; k < m - 1; k++) {
        const a = k1(k - 1), b = k1(k), f = Number.isNaN(foot[k]) ? 0 : lean, den = a + b + f - a * p[k - 1];
        p[k] = b / den; e[k] = (a * gap[k - 1] * t - b * gap[k] * t + (f ? f * foot[k] : 0) + a * e[k - 1]) / den;
      }
      for (let k = m - 2; k > 0; k--) x[k] = e[k] + p[k] * x[k + 1];
      left.forEach((i, k) => { out.v[i] = x[k] / L; });
      return L;
    };
    let D = 0;
    out.at = (r, v, rho) => place(r, v, rho, out.d[r]);
    out.above = (r, i) => {
      const v = out.v[i], d = out.d[r], q = g.nodes[i].round;
      if (kind === 'triangle') { const s = v < 0.5 ? -1 : 1; return Math.abs(v - 0.5) < 1e-3 ? 0.5 : 0.5 + (0.5 * s * (out.rho[i] * (Math.abs(2 * v - 1) * full - A) + A * d)) / (d * full); }
      return 0.5 + (0.5 * (2 * v - 1) * turn(q, out.d[q])) / turn(r, d);
    };
    for (let r = 0; r < rows.n; r++) {
      const st = rows.st[r], R = g.rounds[r], left = rows.dir[r] > 0 ? st : st.slice().reverse(), rho = new Float64Array(left.length);
      let d = D + rows.H[r], L = 0;
      for (let pass = 0; pass < 2; pass++) {
        L = seat(r, left, d, D); out.pull[r] = L / rows.W[r];
        left.forEach((i, k) => {
          const v = out.v[i], [nx, ny] = outward(r, v, d), [px, py] = place(r, v, d, d);
          let ax = 0, ay = 0, m = 0, base = 0;
          // (a stitch passes half of its own ups and downs on to the next row, a loop all of them)
          for (const a of anchors[i]) { if (a < n && out.has[a]) { ax += out.qx[a]; ay += out.qy[a]; base += counting[a] ? 0.5 * (D + out.rho[a]) : out.rho[a]; } m++; }
          ax /= m || 1; ay /= m || 1; base /= m || 1;
          // the stitch stands up from its foot as far as its own height reaches when it leans over to its place
          const across = (px - ax) * -ny + (py - ay) * nx;
          rho[k] = base + Math.sqrt(Math.max(h[i] * h[i] - across * across, 0.1225 * h[i] * h[i]));
        });
        // the row's own line: its middle nine tenths, by width
        let s = 0, W = 0;
        left.forEach((i, k) => { if (Math.abs(out.v[i] - 0.5) <= 0.45) { s += w[i] * rho[k]; W += w[i]; } });
        d = W > 0 ? s / W : D + rows.H[r];
      }
      // keep each repeat's own ups and downs, and take out what wanders along the row
      const reach = 3 * rows.H[r], at = left.map((i) => out.v[i] * L);
      let lo = 0, hi = 0, s = 0, W = 0;
      const level = new Float64Array(left.length);
      for (let k = 0; k < left.length; k++) {
        while (hi < left.length && at[hi] <= at[k] + reach) { s += w[left[hi]] * rho[hi]; W += w[left[hi]]; hi++; }
        while (at[lo] < at[k] - reach) { s -= w[left[lo]] * rho[lo]; W -= w[left[lo]]; lo++; }
        level[k] = s / W;
      }
      // (in the first row all feet are in one place: its stitches stay below the turning chain, which lies along the edge)
      const least = D + (r ? 0.2 : 0.8) * (d - D);
      left.forEach((i, k) => { out.rho[i] = k === 0 || k === left.length - 1 ? d : Math.max(least, d + rho[k] - level[k]); const [x, y] = place(r, out.v[i], out.rho[i], d); put(i, x, y); });
      out.d[r] = d;
      // the chains between two stitches hang in a bow as long as they are; a picot stands out from its stitch
      let p = -1;
      for (let i = R.first; i <= R.last; i++) {
        if (!counting[i]) continue;
        if (p >= 0 && i > p + 1) hang(r, p, i, d);
        p = i;
      }
      // the turning chain stands beside the first stitch, or is it
      const top = st[0], foot = anchors[top].length && anchors[top][0] < n && out.has[anchors[top][0]] ? anchors[top][0] : -1, fx = foot < 0 ? 0 : out.qx[foot], fy = foot < 0 ? 0 : out.qy[foot];
      for (let i = R.first; i < top; i++) { out.v[i] = out.v[top]; const t = (i - R.first + 1) / (top - R.first + 1); put(i, fx + t * (out.qx[top] - fx), fy + t * (out.qy[top] - fy)); out.rho[i] = D + t * (d - D); }
      for (let i = p + 1; i <= R.last; i++) { out.v[i] = out.v[p]; const [nx, ny] = outward(r, out.v[p], d); put(i, out.qx[p] + h[i] * nx, out.qy[p] + h[i] * ny); out.rho[i] = out.rho[p] + h[i]; }
      D = d;
    }

    function hang(r: number, p: number, q: number, d: number) {
      const px = out.qx[p], py = out.qy[p], dx = out.qx[q] - px, dy = out.qy[q] - py, chord = Math.sqrt(dx * dx + dy * dy);
      let L = 0, prev = p;
      const at = new Map<number, number>();
      for (let i = p + 1; i <= q; i++) { if (g.nodes[i].type === 'picot') continue; L += 0.5 * (w[prev] + w[i]); at.set(i, L); prev = i; }
      const v = 0.5 * (out.v[p] + out.v[q]), [nx, ny] = outward(r, kind === 'triangle' && Math.abs(v - 0.5) < 0.02 ? 0.5 : v, d), drop = L > chord ? 0.45 * Math.sqrt(L * L - chord * chord) : 0;
      for (let i = p + 1; i < q; i++) {
        if (g.nodes[i].type === 'picot') { out.v[i] = out.v[i - 1]; const [ox, oy] = outward(r, out.v[i], d); put(i, out.qx[i - 1] + h[i] * ox, out.qy[i - 1] + h[i] * oy); out.rho[i] = out.rho[i - 1] + h[i]; continue; }
        const t = at.get(i)! / L, b = drop * dsin(Math.PI * t);
        put(i, px + t * dx + b * nx, py + t * dy + b * ny);
        out.rho[i] = out.rho[p] + t * (out.rho[q] - out.rho[p]) + b;
        out.v[i] = out.v[p] + t * (out.v[q] - out.v[p]);
      }
    }
  }
}

/**
 * How well the rows fit their places: the mean of `pull` over every four rows of the body that follow each other, from the fifth
 * row on (`[k]`: rows k + 4 to k + 7; no further than row `last`, when only so much is made). Below 1 they are too full, above it they have to stretch. Four, because the rows of a half circle are a
 * little full and a little short in turn.
 */
export function rowFit(s: Shawl, last = Infinity): number[] {
  const n = Math.min(body(s.d.length), last + 1), out: number[] = [];
  for (let r = 4; r + 3 < n; r++) out.push((s.pull[r] + s.pull[r + 1] + s.pull[r + 2] + s.pull[r + 3]) / 4);
  return out;
}

/**
 * The pins of the shawl up to row `last`: a pin in each wing tip, one in every point of the lower edge and one at the end of the
 * spine; the row ends on a wire along the long edge, spread as the rows are deep. An edge without points has a pin about every
 * `spacing` mm. The two wings are pinned as each other's mirror image, the points all as far out as they are on average.
 */
export function shawlPins(s: Shawl, { g, w, h, counting }: Pick<ShawlInput, 'g' | 'w' | 'h' | 'counting'>, last: number, spacing: number): ShawlPins {
  const R = g.rounds[last], [a, b] = s.ends[last], ids: number[] = [];
  for (let i = R.first; i <= R.last; i++) if (g.nodes[i].type !== 'slst' && g.nodes[i].role !== 'tch' && i !== a && i !== b) ids.push(i);
  ids.sort((p, q) => s.v[p] - s.v[q] || p - q);
  const st = ids.filter((i) => counting[i]), hm = st.reduce((x, i) => x + h[i], 0) / Math.max(1, st.length), [ax, ay] = s.at(last, 0, s.d[last]);
  let length = 0;
  for (let k = 1, px = ax, py = ay; k <= 200; k++) { const [x, y] = s.at(last, k / 200, s.d[last]); length += Math.sqrt((x - px) * (x - px) + (y - py) * (y - py)); px = x; py = y; }
  // The points: the row's picots; else the middles of its fans (five stitches or more in one place); else what stands out from the
  // rest of the edge. Each only if they come at even distances, wide enough apart to have a pin each
  const every = (t: readonly number[]) => length / Math.max(1, t.length);
  // (picots and fans are points by their stitches: their distances may differ more, as the first drawing has them)
  const regular = (t: readonly number[], most = 1.7) => { let gap = 0; for (let k = 1; k < t.length; k++) gap = Math.max(gap, s.v[t[k]] - s.v[t[k - 1]]); return t.length >= 4 && every(t) >= 0.6 * spacing && gap * length < Math.max(most * every(t), spacing); };
  const fans: number[] = [];
  for (let k = 0, e = 0; k < st.length; k = e) {
    const at = (i: number) => { const x = g.nodes[i].into[0]; return !x ? NaN : 'space' in x ? -1 - x.space : x.node; };
    for (e = k + 1; e < st.length && at(st[e]) === at(st[k]); e++);
    if (e - k >= 5) fans.push(st[(k + e - 1) >> 1]);
  }
  const sure = [ids.filter((i) => g.nodes[i].type === 'picot'), fans].find((t) => regular(t, 2.6)), tips = sure ?? high(), each = every(tips), pointed = !!sure || regular(tips);
  /** The runs of the edge that stand in the upper half of its relief, each at its highest place; a dip narrower than two stitches does not end a run. */
  function high(): number[] {
    const out: number[] = [], dip = (2.5 * w[st[0]]) / length, near = (9 * w[st[0]]) / length;
    // (its relief there: over nine stitches either way, as wide as one point of a wide border)
    const top = ids.filter((i, k) => {
      let lo = s.rho[i], hi = lo;
      for (let q = k - 1; q >= 0 && s.v[i] - s.v[ids[q]] <= near; q--) { lo = Math.min(lo, s.rho[ids[q]]); hi = Math.max(hi, s.rho[ids[q]]); }
      for (let q = k + 1; q < ids.length && s.v[ids[q]] - s.v[i] <= near; q++) { lo = Math.min(lo, s.rho[ids[q]]); hi = Math.max(hi, s.rho[ids[q]]); }
      return hi - lo >= 0.5 * hm && s.rho[i] >= 0.5 * (lo + hi);
    });
    for (let k = 0, e = 0; k < top.length; k = e) {
      let hi = -Infinity;
      for (e = k; e < top.length && (e === k || s.v[top[e]] - s.v[top[e - 1]] <= dip); e++) hi = Math.max(hi, s.rho[top[e]]);
      const at = top.slice(k, e).filter((i) => s.rho[i] >= hi - 0.05 * hm);
      out.push(at[(at.length - 1) >> 1]);
    }
    return out;
  }
  let points = tips;
  // without points: about `spacing` apart, on the highest stitch near each place
  if (!pointed) {
    const m = Math.max(2, Math.round((0.5 * length) / spacing)), step = 1 / (2 * m), take = new Set<number>();
    for (let q = 1; q < 2 * m; q++) {
      let best = -1;
      for (const i of st) { const off = Math.abs(s.v[i] - q * step); if (off <= 0.35 * step && (best < 0 || s.rho[i] - 2 * off * length * 0.1 > s.rho[best] - 2 * Math.abs(s.v[best] - q * step) * length * 0.1 + 1e-9)) best = i; }
      if (best >= 0) take.add(best);
    }
    points = [...take];
  }
  // the end of the spine: what stands in the middle of the row
  let spine = -1;
  if (s.kind === 'triangle') {
    for (const i of ids) if (spine < 0 || Math.abs(s.v[i] - 0.5) < Math.abs(s.v[spine] - 0.5) - 1e-9) spine = i;
    // (of an odd number of points the middle one; its neighbours keep their own pins, however close the first drawing puts them)
    const sorted = [...points].sort((p, q) => s.v[p] - s.v[q]), odd = sorted.length % 2 === 1;
    const mid = pointed ? (odd ? [sorted[sorted.length >> 1]] : []) : points.filter((i) => Math.abs(s.v[i] - 0.5) * length < 0.6 * spacing);
    if (mid.length === 1) spine = mid[0];
    points = [...points.filter((i) => !mid.includes(i)), spine];
  }
  points.sort((p, q) => s.v[p] - s.v[q]);
  // a point stands straight out over the place its stitches grow from: the space they were worked into, and the one that was worked into
  const over = (i: number): number => {
    let f = -1;
    for (let k = i; ;) {
      while (k > 0 && !g.nodes[k].into.length && g.nodes[k - 1].round === g.nodes[k].round) k--;
      const at = g.nodes[k].into[0];
      if (!at || !('space' in at) || g.spaces[at.space].kind !== 'chsp' || !(g.nodes[k].round > last - 4)) break;
      const c = g.spaces[at.space].chains;
      f = c[c.length >> 1]; k = c[0];
    }
    return f < 0 ? s.v[i] : s.above(last, f);
  };
  const usual = points.filter((i) => i !== spine), out = usual.reduce((x, i) => x + s.rho[i], 0) / Math.max(1, usual.length);
  const nodes = [a, ...points, b], m = nodes.length, T: number[] = [];
  // points stand at even distances (on either side of the spine), as near over their places as that allows, and the wings alike:
  // the place of the k-th from a wing's tip is x0 + k step, by least squares over both wings
  const side = usual.length >> 1, both = (k: number) => 0.5 * (over(usual[k]) + 1 - over(usual[usual.length - 1 - k])), count = spine < 0 ? usual.length : side;
  let sk = 0, sv = 0, skk = 0, skv = 0;
  for (let k = 0; k < count; k++) { const y = both(k); sk += k; sv += y; skk += k * k; skv += k * y; }
  let step = count > 1 ? (count * skv - sk * sv) / (count * skk - sk * sk) : 0, x0 = (sv - step * sk) / Math.max(1, count);
  // (the spine is one of the points, or stands half way between two, and the distances run on to it: only the step is left to choose)
  if (spine >= 0 && side) {
    const odd = tips.includes(spine) ? 0 : 0.5, from = side - odd;
    let a = 0, b = 0;
    for (let k = 0; k < side; k++) { a += (from - k) * (0.5 - both(k)); b += (from - k) * (from - k); }
    step = Math.min(a / b, 0.5 / (from + 0.25)); x0 = 0.5 - from * step;
  }
  nodes.forEach((i, k) => {
    const u = k - 1, w = spine < 0 || u < side ? x0 + u * step : 1 - x0 - (m - 3 - u) * step;
    // (an edge without points: its place and its mirror image's, their mean)
    const v = i === spine ? 0.5 : i === a ? 0 : i === b ? 1 : pointed ? w : 0.5 * (s.v[i] + 1 - s.v[nodes[m - 1 - k]]);
    T.push(...s.at(last, v, i === a || i === b ? s.d[last] : i === spine ? Math.max(s.rho[i], out) : out));
  });
  for (let r = 0; r < last; r++) for (const i of s.ends[r]) { nodes.push(i); T.push(s.qx[i], s.qy[i]); }
  return { nodes, targets: Float64Array.from(T), points: m, pointed, each: length / (m - 1) };
}
