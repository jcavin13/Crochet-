/**
 * "Surprise me" for overlay mosaic: original geometric designs, always valid.
 *
 * A mosaic picture is drawn here as lines of the second yarn (B) on a ground of the first (A):
 *   - `on(j, x)`   the j-th B row shows B in column x (else A's long stitch from the row above covers it);
 *   - `link(j, x)` B's long stitch covers the A row between B rows j and j + 1.
 * A link needs B at both its ends, which is the whole rule of overlay mosaic (mosaic.ts), so every
 * drawing made this way can be crocheted. Column x counts the squares between the two edge stitches.
 */
import type { PaletteColor, RectGrid } from './types';
import { createRectGrid } from './types';
import { mosaicHeight } from './mosaic';

/** Bump when seeds should give other mosaic designs. */
export const MOSAIC_GENERATOR_VERSION = 1;

export const MOSAIC_KINDS = ['waves', 'zigzag', 'diamonds', 'steps', 'labyrinth', 'boxes', 'blocks', 'bands'] as const;
export type MosaicKind = (typeof MOSAIC_KINDS)[number];

export const MOSAIC_KIND_LABELS: Readonly<Record<MosaicKind, string>> = {
  waves: 'Waves',
  zigzag: 'Zigzag',
  diamonds: 'Nested diamonds',
  steps: 'Stairs',
  labyrinth: 'Labyrinth',
  boxes: 'Nested boxes',
  blocks: 'Interlocking blocks',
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
  const [a, b] = palette;
  for (let j = 0; j < d.m; j++) {
    for (let x = 0; x < d.w; x++) {
      if (!d.on[j][x]) grid.cells[2 * j + 1][x + 1] = { kind: 'color', key: a.key };
      if (d.link[j][x]) grid.cells[2 * j + 2][x + 1] = { kind: 'color', key: b.key };
    }
  }
  return grid;
}

/** How far the line of column x is raised, in B rows: up and down again over `2 * half` columns, mirrored about the middle. */
function profile(rnd: Rnd, w: number, kind: 'round' | 'straight' | 'plateau', rise: number): number[] {
  // columns spent on each step of the climb
  const spans = Array.from({ length: rise + 1 }, (_, k) => {
    const end = k === 0 || k === rise;
    if (kind === 'round') return end ? int(rnd, 3, 4) : Math.abs(k - rise / 2) < 1 ? 1 : 2;
    if (kind === 'plateau') return end ? int(rnd, 4, 6) : 1;
    return end ? 1 : 2;
  });
  if (kind === 'straight') for (let k = 1; k < rise; k++) spans[k] = spans[1];
  const half = spans.flatMap((n, k) => Array<number>(n).fill(k));
  const wave = [...half, ...[...half].reverse().slice(1, -1)];
  const mid = (w - 1) / 2;
  const flip = rnd() < 0.5;
  return Array.from({ length: w }, (_, x) => {
    const v = wave[mod(Math.round(Math.abs(x - mid) - (w % 2 ? 0 : 0.5)), wave.length)];
    return flip ? rise - v : v;
  });
}

/** Lines following a profile, `period` B rows apart; `marks` says which rows of a period are B. Steps are joined. */
function contour(w: number, m: number, s: number[], marks: boolean[], phase: number, mirror: boolean): Lines {
  const p = marks.length;
  const level = (j: number) => (mirror ? Math.abs(2 * j - (m - 1)) / 2 - ((m - 1) / 2) % 1 : j);
  const hit = (j: number, x: number) => marks[mod(level(j) - s[x] + phase, p)];
  const join = (j: number, x: number) => {
    // a line that climbs one step here: its lower and upper row meet in this column
    if (hit(j, x)) return true;
    const n = x + 1 < w ? x + 1 : x;
    return s[n] !== s[x] && hit(j, n) && !marks.every((v, k) => v || marks[mod(k + 1, p)]);
  };
  return lines(w, m, join);
}

/** Nested outlines round centres on a grid of tiles; `dist` in columns, B rows counted double. */
function rings(w: number, m: number, tw: number, th: number, brick: boolean, dist: (dx: number, dj: number) => number, inB: (d: number) => boolean): Lines {
  const cx = (w - 1) / 2;
  const cj = (m - 1) / 2;
  const on = (j: number, x: number) => {
    const row = Math.floor((j - cj) / th + 0.5);
    const shift = brick && mod(row, 2) ? tw / 2 : 0;
    const dx = Math.abs(mod(x - cx + shift + tw / 2, tw) - tw / 2);
    const dj = Math.abs(j - cj - row * th);
    return inB(dist(dx, dj));
  };
  return lines(w, m, on);
}

/** A tile of connected lines, chosen at random and then mirrored or turned, so that it reads as a pattern. */
function labyrinthTile(rnd: Rnd, tw: number, th: number, sym: 'mirror' | 'turn'): Lines {
  const on = Array.from({ length: th }, () => Array<boolean>(tw).fill(false));
  const link = Array.from({ length: th }, () => Array<boolean>(tw).fill(false));
  const put = (j: number, x: number) => {
    on[mod(j, th)][mod(x, tw)] = true;
    if (sym === 'mirror') on[mod(j, th)][mod(-x, tw)] = true;
    else on[mod(th - 1 - j, th)][mod(-x, tw)] = true;
  };
  const tie = (j: number, x: number) => {
    link[mod(j, th)][mod(x, tw)] = true;
    if (sym === 'mirror') link[mod(j, th)][mod(-x, tw)] = true;
    else link[mod(th - 2 - j, th)][mod(-x, tw)] = true;
  };
  const strokes = int(rnd, 2, 3);
  for (let k = 0; k < strokes; k++) {
    let x = int(rnd, 0, Math.floor(tw / 2));
    let j = int(rnd, 0, th - 1);
    let dir = rnd() < 0.5 ? 1 : -1;
    const turns = int(rnd, 2, 4);
    for (let t = 0; t < turns; t++) {
      const len = pick(rnd, [2, 3, 4, 4, 5]);
      for (let i = 0; i <= len; i++) put(j, x + dir * i);
      x += dir * len;
      const up = int(rnd, 1, 2);
      for (let i = 0; i < up; i++) { put(j + i, x); put(j + i + 1, x); tie(j + i, x); }
      j += up;
      if (rnd() < 0.75) dir = -dir;
    }
  }
  return { w: tw, m: th, on, link };
}

const tiled = (t: Lines, w: number, m: number, x0: number, j0: number): Lines =>
  lines(w, m, (j, x) => t.on[mod(j + j0, t.m)][mod(x + x0, t.w)], (j, x) => t.link[mod(j + j0, t.m)][mod(x + x0, t.w)]);

/** Stack drawings from the bottom up. */
function stack(parts: Lines[]): Lines {
  const w = parts[0].w;
  const on = parts.flatMap((p) => p.on);
  const link = parts.flatMap((p) => p.link);
  return { w, m: on.length, on, link };
}
const stripe = (w: number, n = 1): Lines => lines(w, n, () => true, () => false);

const tileWidth = (w: number, wish: number) => {
  // a whole number of repeats, or one that is mirrored at both edges
  const n = Math.max(1, Math.round(w / wish));
  return Math.max(4, 2 * Math.round(w / n / 2));
};

/** One field of a family. */
export function mosaicField(kind: Exclude<MosaicKind, 'bands'>, rnd: Rnd, w: number, m: number): Lines {
  switch (kind) {
    case 'waves':
    case 'zigzag': {
      const rise = int(rnd, 2, 4);
      const s = profile(rnd, w, kind === 'waves' ? (rnd() < 0.7 ? 'round' : 'plateau') : 'straight', rise);
      const marks = pick(rnd, [[1, 0, 0], [1, 0, 0, 0], [1, 1, 0, 0], [1, 1, 0, 1, 0], [1, 1, 1, 0, 0, 0], [1, 1, 0, 0, 1, 0, 0]]).map(Boolean);
      return contour(w, m, s, marks, int(rnd, 0, marks.length - 1), rnd() < 0.35);
    }
    case 'diamonds': {
      const tw = tileWidth(w, int(rnd, 10, 18));
      const th = tw / 2;
      const p = pick(rnd, [4, 6, 6, 8]);
      const t = p === 8 ? pick(rnd, [2, 4]) : 2;
      const inv = rnd() < 0.5;
      return rings(w, m, tw, th, rnd() < 0.5, (dx, dj) => dx + 2 * dj, (d) => (mod(Math.floor(d + 0.5), p) < t + 1) !== inv);
    }
    case 'boxes': {
      const tw = tileWidth(w, int(rnd, 8, 16));
      const th = Math.max(4, Math.round(tw / 2) + int(rnd, 0, 1));
      const p = pick(rnd, [4, 4, 6]);
      const inv = rnd() < 0.5;
      return rings(w, m, tw, th, rnd() < 0.6, (dx, dj) => Math.max(dx, 2 * dj), (d) => (mod(Math.floor(d + 0.5), p) < p / 2) !== inv);
    }
    case 'steps': {
      const k = int(rnd, 2, 5);
      const p = int(rnd, 3, 5);
      const dir = rnd() < 0.5 ? 1 : -1;
      const hook = rnd() < 0.6;
      const thick = p >= 5 && rnd() < 0.5 ? 2 : 1;
      return lines(w, m, (j, x) => {
        const col = Math.floor(x / k);
        const at = mod(j - dir * col, p);
        if (at < thick) return true;
        // the riser at the start of a tread, and a hook hanging off its end
        if (mod(x, k) === (dir > 0 ? 0 : k - 1) && mod(j - dir * (col - dir), p) < thick) return true;
        return hook && k > 2 && mod(x, k) === (dir > 0 ? k - 1 : 0) && at === p - 1;
      });
    }
    case 'blocks': {
      const bw = int(rnd, 3, 6);
      const bh = int(rnd, 2, 4);
      const cut = int(rnd, 1, Math.min(2, bw - 2));
      const mid = (w - 1) / 2;
      return lines(w, m, (j, x) => {
        const row = Math.floor(j / bh);
        const at = j - row * bh;
        const lean = at === bh - 1 ? cut : 0;
        return mod(Math.floor((Math.abs(x - mid) + lean + (row % 2 ? bw : 0) + bw / 2) / bw), 2) === 0;
      });
    }
    case 'labyrinth': {
      const tw = tileWidth(w, int(rnd, 10, 16));
      const th = int(rnd, 4, 6);
      const t = labyrinthTile(rnd, tw, th, pick(rnd, ['mirror', 'turn'] as const));
      return tiled(t, w, m, mod(-Math.floor((w - 1) / 2), tw), 0);
    }
  }
}

export function mosaicLines(kind: MosaicKind, rnd: Rnd, w: number, m: number): Lines {
  if (kind !== 'bands') {
    // a plain stripe or two at the bottom and top, so the field starts and ends cleanly
    const edge = m > 12 ? int(rnd, 1, 2) : 1;
    return stack([stripe(w, edge), mosaicField(kind, rnd, w, m - 2 * edge), stripe(w, edge)]);
  }
  const mid = Math.max(3, Math.round(m * 0.4));
  const side = Math.floor((m - mid - 4) / 2);
  const kinds = ['waves', 'zigzag', 'diamonds', 'steps', 'labyrinth', 'boxes', 'blocks'] as const;
  const lower = mosaicField(pick(rnd, kinds), rnd, w, Math.max(2, side));
  const flipped: Lines = { ...lower, on: [...lower.on].reverse(), link: [...lower.link.slice(0, -1).reverse(), lower.link[lower.m - 1]] };
  const centre = mosaicField(pick(rnd, kinds), rnd, w, m - 2 * Math.max(2, side) - 4);
  return stack([stripe(w), lower, stripe(w), centre, stripe(w), flipped, stripe(w)]);
}

export function mosaicCandidate(kind: MosaicKind, rnd: Rnd, opts: { width: number; height: number; palette: PaletteColor[] }): RectGrid {
  const H = Math.max(9, mosaicHeight(opts.height));
  const W = Math.max(8, Math.floor(opts.width));
  return linesToGrid(mosaicLines(kind, rnd, W - 2, (H - 1) / 2), opts.palette, `${MOSAIC_KIND_LABELS[kind]} mosaic`);
}
