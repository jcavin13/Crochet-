/**
 * "Surprise me" for overlay mosaic: original geometric designs, always valid.
 *
 * A mosaic picture is drawn here as lines of the second yarn (B) on a ground of the first (A):
 *   - `on(j, x)`   the j-th B row shows B in column x (else A's long stitch from the row above covers it);
 *   - `link(j, x)` B's long stitch covers the A row between B rows j and j + 1.
 * A link needs B at both its ends, which is the whole rule of overlay mosaic (mosaic.ts), so every
 * drawing made this way can be crocheted. Column x counts the squares between the two edge stitches.
 *
 * Every design is the same from the left and from the right, and is built on a repeat that ends evenly
 * at both sides of the width asked for. `mosaicQuality` then turns down drafts that are lopsided in
 * colour, cluttered, empty, or have stray squares.
 */
import type { PaletteColor, RectGrid } from './types';
import { createRectGrid } from './types';
import { mosaicHeight, mosaicRowKey } from './mosaic';

/** Bump when seeds should give other mosaic designs. */
export const MOSAIC_GENERATOR_VERSION = 1;

export const MOSAIC_KINDS = ['waves', 'zigzag', 'diamonds', 'pyramids', 'labyrinth', 'boxes', 'chevrons', 'weave', 'bands'] as const;
export type MosaicKind = (typeof MOSAIC_KINDS)[number];

export const MOSAIC_KIND_LABELS: Readonly<Record<MosaicKind, string>> = {
  waves: 'Waves',
  zigzag: 'Zigzag',
  diamonds: 'Diamonds',
  pyramids: 'Stepped pyramids',
  labyrinth: 'Labyrinth',
  boxes: 'Boxes',
  chevrons: 'Stepped chevrons',
  weave: 'Basket weave',
  bands: 'Banded sampler',
};

/** A drawing in B rows: `on` per B row and column, `link` upwards from it. */
export interface Lines {
  w: number;
  m: number;
  on: boolean[][];
  link: boolean[][];
}

type Rnd = () => number;
const mod = (a: number, n: number) => ((a % n) + n) % n;
const int = (rnd: Rnd, a: number, b: number) => a + Math.floor(rnd() * (b - a + 1));
const pick = <T,>(rnd: Rnd, list: readonly T[]): T => list[Math.floor(rnd() * list.length)];

export function lines(w: number, m: number, on: (j: number, x: number) => boolean, link?: (j: number, x: number) => boolean): Lines {
  const O = Array.from({ length: m }, (_, j) => Array.from({ length: w }, (_, x) => on(j, x)));
  const L = Array.from({ length: m }, (_, j) => Array.from({ length: w }, (_, x) => j + 1 < m && O[j][x] && O[j + 1][x] && (link ? link(j, x) : true)));
  return { w, m, on: O, link: L };
}

/** The drawing as a mosaic grid: a plain stitch at both edges, plain first and last row. */
export function linesToGrid(d: Lines, palette: PaletteColor[], title?: string): RectGrid {
  const grid = createRectGrid({ width: d.w + 2, height: 2 * d.m + 1, mode: 'color', mosaic: true, baseStitch: 'sc', palette, title });
  const b = palette[1];
  for (let j = 0; j < d.m; j++) {
    for (let x = 0; x < d.w; x++) {
      if (d.on[j][x]) grid.cells[2 * j + 1][x + 1] = { kind: 'color', key: b.key };
      if (d.link[j][x]) grid.cells[2 * j + 2][x + 1] = { kind: 'color', key: b.key };
    }
  }
  return grid;
}

/** Stack drawings from the bottom up. */
export function stack(parts: Lines[]): Lines {
  const on = parts.flatMap((p) => p.on);
  return { w: parts[0].w, m: on.length, on, link: parts.flatMap((p) => p.link) };
}
export const stripe = (w: number, n = 1): Lines => lines(w, n, () => true, () => false);
export const upsideDown = (d: Lines): Lines => ({ ...d, on: [...d.on].reverse(), link: [...d.link.slice(0, -1).reverse(), d.link[d.m - 1]] });

/* ------------------------------------------------------------------ repeats that end evenly */

/** Where the squares of one side lie in their repeats. */
export interface Spread {
  /** Squares in one repeat, and how many repeats. */
  size: number;
  n: number;
  /** Distance of each square from the middle of its repeat (halves count); a margin goes with its neighbour. */
  d: number[];
  /** Number of the repeat each square is in, counted from the first. */
  at: number[];
  /** Squares outside the repeats at each end. */
  margin: number;
}

/**
 * Whole repeats of `lo` to `hi` squares over a length, the same from both ends: n repeats, or n and
 * one square more so that both ends are the line between two repeats. A margin of up to two squares at
 * each end takes up what is left.
 */
export function spreads(length: number, lo: number, hi: number): Spread[] {
  const out: Spread[] = [];
  for (let margin = 0; margin <= 2; margin++) {
    const inner = length - 2 * margin;
    for (let size = lo; size <= Math.min(hi, inner); size++) {
      for (const extra of [0, 1]) {
        if ((inner - extra) % size) continue;
        const n = (inner - extra) / size;
        const mid = (size - 1 + extra) / 2;
        const inside = Array.from({ length }, (_, i) => Math.max(0, Math.min(inner - 1, i - margin)));
        // counted from both ends, so that a line between two repeats does not make one side different
        const from = (i: number) => Math.min(n - 1, Math.floor(i / size));
        const at = inside.map((i) => (2 * i < inner ? from(i) : n - 1 - from(inner - 1 - i)));
        out.push({ size, n, at, margin, d: inside.map((i, x) => Math.abs(i - at[x] * size - mid)) });
      }
    }
  }
  return out;
}

const outside = (s: Spread, i: number) => i < s.margin || i >= s.d.length - s.margin;

/** Repeats across the width, mostly without a margin; the middle of the picture is the middle of a repeat or the line between two. */
function across(rnd: Rnd, w: number, lo: number, hi: number, ok: (s: Spread) => boolean = () => true): Spread {
  const all = spreads(w, lo, hi).filter(ok);
  const full = all.filter((s) => !s.margin);
  if (full.length && rnd() < 0.6) return pick(rnd, full);
  return all.length ? pick(rnd, all) : { size: w, n: 1, margin: 0, at: Array<number>(w).fill(0), d: Array.from({ length: w }, (_, i) => Math.abs(i - (w - 1) / 2)) };
}

/** The spreads whose repeat is nearest a wished size (all of about the same size). */
function nearest(all: Spread[], wish: number, m: number): Spread[] {
  if (!all.length) return [{ size: m, n: 1, margin: 0, at: Array<number>(m).fill(0), d: Array.from({ length: m }, (_, i) => Math.abs(i - (m - 1) / 2)) }];
  const best = Math.min(...all.map((s) => Math.abs(s.size - wish)));
  return all.filter((s) => Math.abs(s.size - wish) <= best + 0.5);
}

/* ------------------------------------------------------------------ the families */

/** B rows of one repeat upwards: lines and bands that take about half of the picture. */
const BANDS = [[1, 1, 0], [1, 1, 1, 0], [1, 1, 0, 0], [1, 1, 1, 0, 0], [1, 1, 1, 0, 0, 0], [1, 1, 0, 0, 1, 0, 0], [1, 1, 1, 0, 0, 1, 0, 0]].map((b) => b.map(Boolean));

/** Lines that follow a profile, one above the other. The steps of a line one row high are joined; thicker ones overlap by themselves. */
function contour(m: number, s: number[], marks: boolean[], phase: number): Lines {
  const p = marks.length;
  const mark = (j: number, x: number, up = 0) => marks[mod(j - s[x] + phase + up, p)];
  const thin = (j: number, x: number) => mark(j, x) && !mark(j, x, 1) && !mark(j, x, -1);
  return lines(s.length, m, (j, x) => mark(j, x) || (s[x + 1] > s[x] && thin(j, x + 1)) || (s[x - 1] > s[x] && thin(j, x - 1)));
}

/** Nested outlines round the middle of each repeat, in bands counted from the middle outwards. */
function nested(
  cols: Spread, rows: Spread, brick: boolean, dist: (dx: number, dj: number) => number, bands: number[], first: boolean, frame: boolean,
): Lines {
  const inB = (d: number) => {
    let on = first;
    let end = 0;
    for (const b of bands) {
      end += b;
      if (d < end) return on;
      on = !on;
    }
    return on;
  };
  return lines(cols.d.length, rows.d.length, (j, x) => {
    if (outside(cols, x) || outside(rows, j)) return frame;
    const here = dist(cols.d[x], rows.d[j]);
    return inB(brick ? Math.min(here, dist(cols.size / 2 - cols.d[x], rows.size / 2 - rows.d[j])) : here);
  });
}

/** Connected lines at random in half a repeat; the mirror makes the other half, so they join up and read as a pattern. */
function labyrinth(rnd: Rnd, w: number, m: number): Lines {
  const cols = across(rnd, w, 10, 18);
  const half = Math.floor(cols.size / 2) + 1;
  const high = pick(rnd, [4, 5, 6, 7].filter((h) => h <= m).concat(m < 4 ? [m] : []));
  const mirror = rnd() < 0.4;
  const on = Array.from({ length: high }, () => Array<boolean>(half + 1).fill(false));
  const link = Array.from({ length: high }, () => Array<boolean>(half + 1).fill(false));
  const fold = (x: number) => { const y = mod(x, 2 * half); return y > half ? 2 * half - y : y; };
  const put = (j: number, x: number) => { on[mod(j, high)][fold(x)] = true; };
  let x = int(rnd, 0, half);
  let j = 0;
  let dir = rnd() < 0.5 ? 1 : -1;
  for (let turn = int(rnd, 3, 6); turn > 0; turn--) {
    const len = int(rnd, 2, Math.max(2, half - 1));
    for (let i = 0; i <= len; i++) put(j, x + dir * i);
    x += dir * len;
    const up = int(rnd, 1, 2);
    for (let i = 0; i < up; i++) { put(j + i, x); put(j + i + 1, x); link[mod(j + i, high)][fold(x)] = true; }
    j += up;
    if (rnd() < 0.7) dir = -dir;
  }
  const X = (c: number) => Math.floor(cols.d[c]);
  const J = (r: number) => (mirror ? Math.min(mod(r, 2 * high), 2 * high - 1 - mod(r, 2 * high)) : mod(r, high));
  const up = (r: number, c: number) => {
    if (!mirror) return link[J(r)][X(c)];
    const q = mod(r, 2 * high);
    return q < high - 1 ? link[q][X(c)] : q === high - 1 || q === 2 * high - 1 ? link[high - 1][X(c)] : link[2 * high - 2 - q][X(c)];
  };
  return lines(w, m, (r, c) => on[J(r)][X(c)], (r, c) => up(r, c));
}

/** One field of a family, `w` squares wide and `m` B rows tall. */
export function mosaicField(kind: Exclude<MosaicKind, 'bands'>, rnd: Rnd, w: number, m: number): Lines {
  switch (kind) {
    case 'waves': {
      const cols = across(rnd, w, 11, 20);
      const reach = cols.size / 2;
      const rise = int(rnd, 2, Math.max(2, Math.min(4, Math.floor(reach / 2.6))));
      const s = cols.d.map((d) => Math.round((rise * (1 - Math.cos((Math.PI * d) / reach))) / 2));
      const marks = pick(rnd, BANDS);
      return contour(m, s, marks, int(rnd, 0, marks.length - 1));
    }
    case 'zigzag': {
      const cols = across(rnd, w, 8, 20);
      const step = pick(rnd, [1, 1.5, 2]);
      const s = cols.d.map((d) => Math.floor(d / step));
      const marks = pick(rnd, BANDS);
      return contour(m, s, marks, int(rnd, 0, marks.length - 1));
    }
    case 'diamonds': {
      const cols = across(rnd, w, 12, 34);
      const rows = pick(rnd, nearest(spreads(m, 5, 17), cols.size / 2, m));
      // the middle is a clear diamond of its own, in either yarn; bands of three or more join up along the slope
      const bands = [pick(rnd, [2.5, 3.5, 4.5, 5.5]), ...Array.from({ length: 12 }, () => pick(rnd, [3, 3, 4, 5]))];
      const slant = cols.size / rows.size;
      return nested(cols, rows, rnd() < 0.6, (dx, dj) => dx + slant * dj, bands, rnd() < 0.5, rnd() < 0.5);
    }
    case 'boxes': {
      const cols = across(rnd, w, 8, 18);
      const rows = pick(rnd, nearest(spreads(m, 4, 9), cols.size / 2, m));
      const brick = rnd() < 0.55;
      const t = pick(rnd, [2, 2, 3]);
      const bands = [pick(rnd, [1.5, 2, 2.5, 3]), t, 2, t, 2, t, 2];
      const k = cols.size / rows.size;
      return nested(cols, rows, brick, (dx, dj) => Math.max(dx, k * dj), bands, rnd() < 0.5, rnd() < 0.5);
    }
    case 'pyramids': {
      // stepped triangles, the ones that point up fitting between the ones that point down
      const cols = across(rnd, w, 10, 24);
      const tiers = pick(rnd, [3, 4, 5, 6].filter((h) => cols.size / 2 / h >= 1 && cols.size / 2 / h <= 3).concat(cols.size > 16 ? [] : [4]));
      const step = cols.size / 2 / tiers;
      const turn = pick(rnd, ['same', 'brick', 'mirror'] as const);
      const wall = pick(rnd, [0, 0, 1, 2]);
      return lines(w, m, (j, x) => {
        const row = Math.floor(j / tiers);
        const v = turn === 'mirror' && row % 2 ? tiers - 1 - (j % tiers) : j % tiers;
        const d = turn === 'brick' && row % 2 ? cols.size / 2 - cols.d[x] : cols.d[x];
        const reach = (tiers - v) * step;
        if (d >= reach) return false;
        // hollow: only the outline and the foot
        return !wall || v < 1 || d >= reach - wall - step + 1;
      });
    }
    case 'chevrons': {
      const cols = across(rnd, w, 3, 7, (c) => c.n % 2 === 1 && c.d.length === c.size * c.n + 2 * c.margin);
      const bw = Math.min(8, cols.size);
      const high = int(rnd, 2, 4);
      const cut = int(rnd, 1, Math.max(1, Math.min(3, bw - 2)));
      const twice = rnd() < 0.5 ? 1 : 0;
      const mid = (w - 1) / 2;
      return lines(w, m, (j, x) => {
        const row = Math.floor(j / high);
        const up = j - row * high;
        const lean = up === high - 1 ? cut : up === high - 2 && twice && high > 2 ? cut - 1 : 0;
        return mod(Math.floor((Math.abs(x - mid) + lean + (row % 2 ? bw : 0) + bw / 2) / bw), 2) === 0;
      });
    }
    case 'weave': {
      // upright bars pass over and under level ones, block by block
      const cols = across(rnd, w, 4, 13, (c) => c.n % 2 === 1 && c.n > (w > 24 ? 3 : 1));
      const rows = pick(rnd, nearest(spreads(m, 3, 6), cols.size / 2 + pick(rnd, [-1, 0, 1]), m));
      const bar = pick(rnd, [1, 1.5, 2]);
      const first = rnd() < 0.5 ? 0 : bar;
      const upright = (j: number, x: number) => (cols.at[x] + rows.at[j]) % 2 === 1;
      return lines(w, m, (j, x) => !upright(j, x) || mod(cols.d[x] + first, 2 * bar) < bar, (j, x) => upright(j, x) || upright(j + 1, x));
    }
    case 'labyrinth':
      return labyrinth(rnd, w, m);
  }
}

/** A narrow border for the bottom of a piece (the top gets it upside down): a line with teeth on it, or two lines and bricks between. */
function border(rnd: Rnd, w: number): Lines {
  const cols = across(rnd, w, 4, 10);
  const reach = cols.size * pick(rnd, [0.25, 0.3, 0.35]);
  const open = rnd() < 0.5;
  const body = lines(w, 2, (j, x) => j === 0 || cols.d[x] < reach !== open);
  return rnd() < 0.5 ? stack([stripe(w), body, stripe(w)]) : stack([body, stripe(w)]);
}

/** Level lines and one row of bars or dots between them: a grid, not a figure. */
const isPlaid = (d: Lines): boolean => new Set(d.on.filter((row) => row.includes(false) && row.includes(true)).map((row) => row.join())).size < 2;

const FIELDS = MOSAIC_KINDS.filter((k) => k !== 'bands');
const tooSmall = (w: number, m: number) => w < 8 || m < 6;

export function mosaicLines(kind: MosaicKind, rnd: Rnd, w: number, m: number): Lines {
  if (tooSmall(w, m)) {
    // too small for a repeat: upright bars between level lines
    const cols = pick(rnd, spreads(w, 2, 4).concat(spreads(w, 1, 1)));
    const from = int(rnd, 0, 1);
    return lines(w, m, () => true, (j, x) => (j + from) % 2 === 0 && Math.floor(cols.d[x]) === 0);
  }
  if (kind !== 'bands') {
    // a plain stripe or two at the bottom and top, so the field starts and ends cleanly
    // on tall pieces sometimes a border of teeth or bricks instead
    const edge = m >= 16 && rnd() < 0.4 ? border(rnd, w) : stripe(w, m > 12 ? int(rnd, 1, 2) : 1);
    let field = mosaicField(kind, rnd, w, m - 2 * edge.m);
    for (let n = 0; n < 8 && isPlaid(field); n++) field = mosaicField(kind, rnd, w, m - 2 * edge.m);
    return stack([edge, rnd() < 0.5 ? field : upsideDown(field), upsideDown(edge)]);
  }
  // a wide band in the middle and the same narrow one below and above it
  const side = Math.max(2, Math.min(6, Math.round((m - 4) * 0.27)));
  const lower = mosaicField(pick(rnd, FIELDS), rnd, w, side);
  const centre = mosaicField(pick(rnd, FIELDS), rnd, w, m - 2 * side - 4);
  return stack([stripe(w), lower, stripe(w), centre, stripe(w), upsideDown(lower), stripe(w)]);
}

/* ------------------------------------------------------------------ what a good one looks like */

export interface MosaicQuality {
  /** Share of the squares between the edges that show the second yarn. */
  balance: number;
  /** Patches of 1 to 4 squares that do not touch the edge. */
  stray: number;
  /** Share of neighbouring squares that differ: low is empty, high is clutter. */
  busy: number;
  /** Side of the largest square of one colour, in squares. */
  block: number;
  /** Rows that are only stripes, as a share of all. */
  plain: number;
  /** Different rows among the others: one or two make a plaid, not a figure. */
  rows: number;
}

export function mosaicQuality(grid: RectGrid): MosaicQuality {
  const [W, H] = [grid.width - 2, grid.height];
  const b = mosaicRowKey(grid.palette, 1);
  const v = grid.cells.map((row) => row.slice(1, -1).map((c) => (c.kind === 'color' && c.key === b ? 1 : 0)));
  let lit = 0;
  let unlike = 0;
  let pairs = 0;
  let plain = 0;
  let block = 0;
  const big = v.map((row) => row.map(() => 1));
  for (let r = 0; r < H; r++) {
    if (v[r].every((x) => x === v[r][0])) plain++;
    for (let c = 0; c < W; c++) {
      lit += v[r][c];
      if (c) { pairs++; if (v[r][c] !== v[r][c - 1]) unlike++; }
      if (r) { pairs++; if (v[r][c] !== v[r - 1][c]) unlike++; }
      if (r && c && v[r][c] === v[r - 1][c] && v[r][c] === v[r][c - 1] && v[r][c] === v[r - 1][c - 1]) big[r][c] = 1 + Math.min(big[r - 1][c], big[r][c - 1], big[r - 1][c - 1]);
      block = Math.max(block, big[r][c]);
    }
  }
  let stray = 0;
  const seen = v.map((row) => row.map(() => false));
  for (let r = 0; r < H; r++) {
    for (let c = 0; c < W; c++) {
      if (seen[r][c]) continue;
      seen[r][c] = true;
      const todo: [number, number][] = [[r, c]];
      let size = 0;
      let edge = false;
      while (todo.length) {
        const [y, x] = todo.pop()!;
        size++;
        edge ||= x === 0 || x === W - 1;
        for (const [q, p] of [[y + 1, x], [y - 1, x], [y, x + 1], [y, x - 1]]) {
          if (q < 0 || p < 0 || q >= H || p >= W || seen[q][p] || v[q][p] !== v[r][c]) continue;
          seen[q][p] = true;
          todo.push([q, p]);
        }
      }
      if (size < 5 && !edge) stray++;
    }
  }
  const rows = new Set(v.filter((row) => row.some((x) => x !== row[0])).map((row) => row.join(''))).size;
  return { balance: lit / (W * H), stray, rows, busy: unlike / Math.max(1, pairs), block, plain: plain / H };
}

/** 0 when a draft meets every rule, else how far it is off. */
export function mosaicFault(q: MosaicQuality): number {
  const off = (v: number, lo: number, hi: number) => Math.max(0, lo - v, v - hi);
  return off(q.balance, 0.36, 0.64) * 10 + q.stray * 0.5 + off(q.busy, 0.22, 0.42) * 20 + off(q.block, 2, 7) + off(q.plain, 0, 0.35) * 5 + off(q.rows, 3, Infinity) * 0.5;
}

const DRAFTS = 40;

/** A design of a family: the first draft that meets the rules, or the nearest to them. */
export function mosaicCandidate(kind: MosaicKind, rnd: Rnd, opts: { width: number; height: number; palette: PaletteColor[] }): RectGrid {
  const w = Math.max(1, Math.floor(opts.width) - 2);
  const m = (mosaicHeight(opts.height) - 1) / 2;
  // three bands need the height for it
  if (kind === 'bands' && m < 13) kind = pick(rnd, FIELDS);
  let best: RectGrid | undefined;
  let least = Infinity;
  for (let n = 0; n < DRAFTS && least > 0; n++) {
    const grid = linesToGrid(mosaicLines(kind, rnd, w, m), opts.palette, `${tooSmall(w, m) ? 'Barred' : MOSAIC_KIND_LABELS[kind]} mosaic`);
    const fault = mosaicFault(mosaicQuality(grid));
    if (fault < least) [best, least] = [grid, fault];
  }
  return best!;
}
