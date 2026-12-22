/**
 * Corner-to-corner (C2C) tiles (notation.md 3.14): a piece worked in diagonal rows of tiles, each
 * tile a turning chain that counts as a dc and is also its ch-3 space, and 3 dc — worked into the
 * ch-3 space of a tile of the row below (or, for the tile that starts an increase row, into the
 * chains at the start of the row). Laid out as plain rows the tiles tangle; a C2C chart draws them
 * as a square (or rectangle) of tiles on the diagonal, each tile's posts standing out from the tile
 * it is worked onto, its turning chain on the side the next row works into.
 *
 * Detected structurally — rows whose stitches are worked into the turning-chain spaces of the row
 * below — not by name.
 */
import type { Graph } from '../graph';
import { anchorNodes } from './anchors';
import type { Bounds, ChartLayout, ChartNode, Pt } from './types';

export interface C2CTile {
  row: number;
  /** the tile's turning chains (the last counts as a dc), in order */
  tch: number[];
  /** its 3 (or so) dc */
  sts: number[];
  /** chains at its base (the tile that starts an increase row): worked into by its stitches */
  base: number[];
  /** the tile's own ch-3 space (spaces id), −1 if none */
  space: number;
  /** the space of the tile below it is worked into, −1 for a new tile */
  into: number;
}

export interface C2CPlan {
  tiles: C2CTile[];
  /** per tile: grid cell (i along x, j up) */
  cell: { i: number; j: number }[];
  /** per tile: the direction its posts stand (unit, page coordinates) */
  dir: Pt[];
  /** tiles across (w) and up (h); n = the longer side */
  n: number;
  w: number;
  h: number;
}

const tchOf = (g: Graph, id: number) => g.nodes[id]?.type === 'ch' && g.nodes[id].role === 'tch';

/** Index of the first round after the body's rows (the rows come first; anything after them is a round), or −1. */
function bodyEnd(g: Graph): number {
  const k = g.rounds.findIndex((r) => r.kind !== 'row');
  const end = k < 0 ? g.rounds.length : k;
  if (end < 2 || g.rounds.slice(end).some((r) => r.kind !== 'round')) return -1;
  return end;
}

/**
 * The tiles of a C2C piece, or null when the graph is not one. The body is the rows; rounds worked
 * round it afterwards (a border) are left to the border layout.
 */
export function c2cTiles(g: Graph): C2CTile[] | null {
  if (g.pieces?.length) return null;
  const end = bodyEnd(g);
  if (end < 0) return null;
  const spaceOfChain = new Map<number, number>();
  for (const sp of g.spaces) for (const c of sp.chains) spaceOfChain.set(c, sp.id);
  const tiles: C2CTile[] = [];
  let into = 0, total = 0;
  for (const R of g.rounds.slice(0, end)) {
    if (R.first < 0) continue;
    let id = R.first;
    let base: number[] = [];
    let rowTiles = 0;
    while (id <= R.last) {
      const nd = g.nodes[id];
      if (nd.type === 'ch' && !nd.role) { base.push(id); id++; continue; }
      if (tchOf(g, id)) {
        const tch: number[] = [];
        while (id <= R.last && tchOf(g, id)) tch.push(id++);
        const sts: number[] = [];
        while (id <= R.last && g.nodes[id].type !== 'ch' && g.nodes[id].type !== 'slst') sts.push(id++);
        // a tile is a few stitches (a row of a plain fabric is one long "tile")
        if (!sts.length || sts.length > 6 || !g.nodes[tch[tch.length - 1]].countsAs) return null;
        const a = g.nodes[sts[0]].into[0];
        let below = -1;
        if (a && 'space' in a) {
          const sp = g.spaces[a.space];
          // into a turning-chain space of the row below
          if (!sp || !sp.chains.length || !sp.chains.every((c) => tchOf(g, c) && g.nodes[c].round === R.index - 1)) return null;
          below = a.space;
          into++;
        } else if (!base.length) return null;
        total++;
        rowTiles++;
        tiles.push({ row: R.index, tch, sts, base, space: spaceOfChain.get(tch[tch.length - 1]) ?? -1, into: below });
        base = [];
        continue;
      }
      // slip stitches (into a space, over a tile), anything else between tiles
      if (nd.type !== 'slst') return null;
      id++;
    }
    if (!rowTiles) return null;
  }
  // some tiles worked into the row below's spaces (all of them but one per row, bar a strip one
  // tile wide); at most one new tile per row
  if (total < 3 || !into) return null;
  const perRow = new Map<number, number>();
  for (const t of tiles) if (t.into < 0) perRow.set(t.row, (perRow.get(t.row) ?? 0) + 1);
  for (const v of perRow.values()) if (v > 1) return null;
  return tiles;
}

/**
 * Grid cells of the tiles: rows on the diagonals, each tile next to the one it is worked onto. A
 * row's tiles all stand the same way, the next row's at right angles (the second row across, the
 * third up, …), so the side of each tile that faces out is fixed; a new tile starts its row at the
 * end of the diagonal its row stands away from. The grid's width and height follow (a rectangle:
 * increase rows, straight-side rows, decrease rows), and must hold every tile once.
 */
export function planC2C(tiles: C2CTile[]): C2CPlan | null {
  const rows = new Map<number, number[]>();
  tiles.forEach((t, k) => { const a = rows.get(t.row); if (a) a.push(k); else rows.set(t.row, [k]); });
  const cell: { i: number; j: number }[] = tiles.map(() => ({ i: -1, j: -1 }));
  const dir: Pt[] = tiles.map(() => ({ x: 1, y: 0 }));
  const bySpace = new Map<number, number>();
  const D: [number, number][] = [[1, 0], [0, 1]];
  const A: Pt[] = [{ x: 1, y: 0 }, { x: 0, y: -1 }];
  const taken = new Set<string>();
  const key = (c: { i: number; j: number }) => `${c.i},${c.j}`;
  let diag = -1;
  for (const [, ks] of [...rows.entries()].sort((a, b) => a[0] - b[0])) {
    diag++;
    const worked = ks.filter((k) => tiles[k].into >= 0);
    const fresh = ks.filter((k) => tiles[k].into < 0);
    if (diag === 0) {
      if (worked.length || fresh.length !== 1) return null;
      cell[fresh[0]] = { i: 0, j: 0 };
      dir[fresh[0]] = A[1];
      taken.add('0,0');
      bySpace.set(tiles[fresh[0]].space, fresh[0]);
      continue;
    }
    const under = worked.map((k) => bySpace.get(tiles[k].into));
    if (under.some((u) => u === undefined)) return null;
    const ok = (d: number) => {
      const seen = new Set<string>();
      for (const u of under) {
        const c = { i: cell[u!].i + D[d][0], j: cell[u!].j + D[d][1] };
        if (taken.has(key(c)) || seen.has(key(c))) return false;
        seen.add(key(c));
      }
      return true;
    };
    // the second row stands across, the third up, …
    const want = diag % 2 === 1 ? 0 : 1;
    const d = ok(want) ? want : ok(1 - want) ? 1 - want : -1;
    if (d < 0) return null;
    worked.forEach((k, q) => {
      const u = under[q]!;
      cell[k] = { i: cell[u].i + D[d][0], j: cell[u].j + D[d][1] };
      dir[k] = A[d];
      taken.add(key(cell[k]));
    });
    // a new tile: the end of the diagonal the row stands away from (else the other end)
    for (const k of fresh) {
      const ends = (d === 0 ? [{ i: 0, j: diag }, { i: diag, j: 0 }] : [{ i: diag, j: 0 }, { i: 0, j: diag }]).filter((c) => !taken.has(key(c)));
      if (!ends.length) return null;
      cell[k] = ends[0];
      dir[k] = A[d];
      taken.add(key(cell[k]));
    }
    for (const k of ks) bySpace.set(tiles[k].space, k);
  }
  let w = 0, h = 0;
  for (const c of cell) { w = Math.max(w, c.i + 1); h = Math.max(h, c.j + 1); }
  // a full rectangle, each cell once, rows on the diagonals
  if (w * h !== tiles.length || taken.size !== tiles.length) return null;
  if (tiles.some((t, k) => cell[k].i + cell[k].j !== t.row - tiles[0].row)) return null;
  return { tiles, cell, dir, n: Math.max(w, h), w, h };
}

/** Cell size (units): a dc stands about 1.5 units tall. */
export const C2C_CELL = 1.7;
const CELL = C2C_CELL;

/** The body's nodes laid out on the tile grid (indexed by node id; `done` marks the ones placed). */
export interface C2CPlaced {
  done: Uint8Array;
  x: Float64Array;
  y: Float64Array;
  rot: Float64Array;
  legs: Pt[][];
  kind: (ChartNode['kind'] | undefined)[];
  /** a row end worked from the side (notation.md 3.9) by a border: the middle of the tile's edge on that side */
  side: Map<number, Pt>;
  /** … and that edge (its two ends) */
  sideEdge: Map<number, [Pt, Pt]>;
  /** the stitches worked into each row end, in working order */
  sideKids: Map<number, number[]>;
  /** per tile: its cell's corner and size (page coordinates; the cell spans x..x+size, y−size..y) */
  cells: { x: number; y: number; node: number }[];
  /** the grid's rectangle (page coordinates, y down): x 0..w·cell, y −h·cell..0 */
  w: number;
  h: number;
}

/** Lay the body's tiles out on their grid. */
export function placeC2C(g: Graph, plan: C2CPlan): C2CPlaced {
  const N = g.nodes.length;
  const P: C2CPlaced = {
    done: new Uint8Array(N), x: new Float64Array(N), y: new Float64Array(N), rot: new Float64Array(N),
    legs: Array.from({ length: N }, () => []), kind: new Array(N), side: new Map(), sideEdge: new Map(), sideKids: new Map(), cells: [],
    w: plan.w * CELL, h: plan.h * CELL,
  };
  const set = (id: number, x: number, y: number, rot: number, legs: Pt[], kind?: ChartNode['kind']) => {
    P.x[id] = x; P.y[id] = y; P.rot[id] = rot; P.legs[id] = legs; P.done[id] = 1;
    if (kind) P.kind[id] = kind;
  };
  const angle = (p: Pt) => Math.atan2(p.y, p.x);
  plan.tiles.forEach((t, k) => {
    const { i, j } = plan.cell[k];
    const a = plan.dir[k];
    // posts spread across b, the turning chain (the tile's ch-3 sp) on the far side: standing
    // across, the sp faces up; standing up, it faces right (as the rows are worked)
    const b: Pt = a.x !== 0 ? { x: 0, y: -1 } : { x: 1, y: 0 };
    // the cell's corner the posts stand from (their bases on the cell's near side)
    const o: Pt = { x: i * CELL, y: -j * CELL };
    const at = (u: number, v: number): Pt => ({ x: o.x + a.x * u + b.x * v, y: o.y + a.y * u + b.y * v });
    P.cells.push({ x: i * CELL, y: -j * CELL, node: t.sts[0] });
    const posts = [t.tch[t.tch.length - 1], ...t.sts];
    const m = posts.length;
    const off = (q: number) => CELL * (0.88 - (0.76 * q) / Math.max(1, m - 1));
    const rot = angle(a);
    const u0 = 0.18, u1 = CELL - 0.2;
    // row ends (a border worked from the side): the turning chain's side, the last stitch's side
    // (a row end whose side lies inside the piece: the stitches worked into it go round the tile's
    // own edge on the piece's edge — its post tops or its base — as they are worked)
    const W = plan.w * CELL, Hh = -plan.h * CELL, e = 1e-6;
    const onEdge = ([p, q]: [Pt, Pt]) => (Math.abs(p.x - q.x) < e && (Math.abs(p.x) < e || Math.abs(p.x - W) < e)) || (Math.abs(p.y - q.y) < e && (Math.abs(p.y) < e || Math.abs(p.y - Hh) < e));
    const sp: [Pt, Pt] = [at(0, CELL), at(CELL, CELL)], dc: [Pt, Pt] = [at(0, 0), at(CELL, 0)];
    const tops: [Pt, Pt] = [at(CELL, 0), at(CELL, CELL)], base: [Pt, Pt] = [at(0, 0), at(0, CELL)];
    const edgeFor = (own: [Pt, Pt]): [Pt, Pt] => (onEdge(own) ? own : [tops, base].find((x) => onEdge(x)) ?? own);
    const mid = ([p, q]: [Pt, Pt]) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 });
    const eSp = edgeFor(sp), eDc = edgeFor(dc);
    for (const c of t.tch) { P.side.set(c, mid(eSp)); P.sideEdge.set(c, eSp); }
    for (const s of t.sts) { P.side.set(s, mid(eDc)); P.sideEdge.set(s, eDc); }
    posts.forEach((id, q) => {
      const base = at(u0, off(q)), top = at(u1, off(q));
      if (q === 0) {
        // the turning chain: its chains stacked up the post, the last (counting as a dc) on top
        t.tch.forEach((c, s) => {
          const f = (s + 0.5) / t.tch.length;
          const p = at(u0 + (u1 - u0) * f, off(0));
          set(c, p.x, p.y, rot, c === id ? [base] : [], 'tch');
        });
        return;
      }
      set(id, top.x, top.y, rot, [base]);
    });
    // chains at the base of a new tile: along its base, under the stitches worked into them
    t.base.forEach((c, s) => {
      const users = posts.filter((p) => g.nodes[p].into.some((an) => 'node' in an && an.node === c));
      const q = users.length ? posts.indexOf(users[users.length - 1]) : Math.min(m - 1, s + 1);
      const p = at(u0 - 0.12, off(q));
      set(c, p.x, p.y, angle(b), [], 'chain');
      for (const u of users) P.legs[u] = [{ x: p.x, y: p.y }];
    });
  });
  // slip stitches: on what they are worked into (a stitch's top, the middle of a space)
  const end = plan.tiles[plan.tiles.length - 1].row;
  for (const R of g.rounds) {
    if (R.first < 0 || R.index > end) continue;
    for (let id = R.first; id <= R.last; id++) {
      if (P.done[id]) continue;
      const a = g.nodes[id].into[0];
      let p: Pt | null = null;
      if (a && 'node' in a && anchorNodes(a).every((t) => P.done[t])) {
        const at = anchorNodes(a);
        p = { x: at.reduce((s, t) => s + P.x[t], 0) / at.length, y: at.reduce((s, t) => s + P.y[t], 0) / at.length };
      }
      else if (a && 'space' in a) {
        const ch = g.spaces[a.space]?.chains ?? [];
        if (ch.length && ch.every((c) => P.done[c])) p = { x: ch.reduce((s, c) => s + P.x[c], 0) / ch.length, y: ch.reduce((s, c) => s + P.y[c], 0) / ch.length };
      }
      if (!p && id > 0 && P.done[id - 1]) p = { x: P.x[id - 1], y: P.y[id - 1] };
      if (p) set(id, p.x, p.y, 0, g.nodes[id].into.length ? [{ x: p.x, y: p.y }] : []);
    }
  }
  for (const nd of g.nodes) for (const a of nd.into) {
    if (!('node' in a) || a.part !== 'side' || !P.sideEdge.has(a.node)) continue;
    const L = P.sideKids.get(a.node);
    if (L) { if (L[L.length - 1] !== nd.id) L.push(nd.id); } else P.sideKids.set(a.node, [nd.id]);
  }
  return P;
}

/**
 * Where stitch `id`, worked into the row end of `t` (a tile's side), stands on that side: the
 * stitches worked into one row end spread along the tile's edge, from the end nearer the stitches
 * worked before them to the end nearer those after. Null when `t` is not a tile's row end.
 */
export function c2cSidePoint(g: Graph, P: C2CPlaced, id: number, t: number): Pt | null {
  const e = P.sideEdge.get(t), L = P.sideKids.get(t);
  if (!e || !L) return null;
  const j = L.indexOf(id), m = L.length;
  if (j < 0) return null;
  const rnd = g.nodes[id].round;
  const anchorPt = (q: number): Pt | null => {
    const a = g.nodes[q].into[0];
    if (!a) return null;
    if ('node' in a) return a.part === 'side' ? P.side.get(a.node) ?? null : P.done[a.node] ? { x: P.x[a.node], y: P.y[a.node] } : null;
    const ch = g.spaces[a.space]?.chains ?? [];
    return ch.length && ch.every((c) => P.done[c]) ? { x: ch.reduce((s, c) => s + P.x[c], 0) / ch.length, y: ch.reduce((s, c) => s + P.y[c], 0) / ch.length } : null;
  };
  const near = (from: number, step: number): Pt | null => {
    for (let q = from; q >= 0 && q < g.nodes.length && g.nodes[q].round === rnd; q += step) {
      if (L.includes(q)) continue;
      const p = anchorPt(q);
      if (p) return p;
    }
    return null;
  };
  const before = near(L[0] - 1, -1), after = near(L[m - 1] + 1, 1);
  let [a, b] = e;
  const d = (p: Pt, q: Pt | null) => (q ? Math.hypot(p.x - q.x, p.y - q.y) : 0);
  if (d(b, before) + d(a, after) < d(a, before) + d(b, after)) [a, b] = [b, a];
  const f = 0.12 + (0.76 * (j + 0.5)) / m;
  return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
}

/**
 * Lay the tiles of `plan` out on their grid, in place on `out` (a rows layout of the same graph;
 * border rounds already laid out round the grid by layout.ts are kept, the rows' labels go beyond them).
 */
export function applyC2C(out: ChartLayout, g: Graph, plan: C2CPlan, placed?: C2CPlaced): void {
  const P = placed ?? placeC2C(g, plan);
  const N = out.nodes;
  for (let id = 0; id < N.length; id++) {
    if (!P.done[id]) continue;
    const m = N[id];
    m.x = P.x[id]; m.y = P.y[id]; m.rot = P.rot[id]; m.cx = m.x; m.cy = m.y;
    if (P.kind[id]) m.kind = P.kind[id]!;
    m.legs = m.kind === 'stitch' || (m.kind === 'tch' && g.nodes[id].countsAs) ? P.legs[id] : [];
    const L = m.legs[0];
    if (L && m.kind === 'stitch') { const back = Math.min(0.4, Math.hypot(m.x - L.x, m.y - L.y) / 2); m.cx = m.x - Math.cos(m.rot) * back; m.cy = m.y - Math.sin(m.rot) * back; }
  }
  // spaces: a turning chain's space drawn along it
  for (const sp of out.spaces) {
    const ch = g.spaces[sp.id]?.chains ?? [];
    if (ch.length && ch.every((c) => P.done[c])) sp.d = `M${ch.map((c) => `${N[c].x.toFixed(3)} ${N[c].y.toFixed(3)}`).join('L')}`;
  }
  // rows: bounds, labels by the row's first tile, outside the grid (and its border)
  const end = plan.tiles[plan.tiles.length - 1].row;
  let margin = 0;
  for (const R of out.rounds) if (R.border && R.first >= 0) margin = Math.max(margin, R.rOuter);
  const all: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const R of out.rounds) {
    if (R.first < 0) continue;
    if (R.index > end) { grow(all, R.bounds); continue; }
    const b: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (let id = R.first; id <= R.last; id++) {
      const q = N[id];
      for (const p of [q, ...q.legs]) { b.minX = Math.min(b.minX, p.x - 0.4); b.minY = Math.min(b.minY, p.y - 0.4); b.maxX = Math.max(b.maxX, p.x + 0.4); b.maxY = Math.max(b.maxY, p.y + 0.4); }
    }
    const k0 = plan.tiles.findIndex((t) => t.row === R.index);
    if (k0 >= 0) {
      const c = plan.cell[k0];
      // beyond the side of the grid (and its border) nearest the row's first tile, level with it
      // (ties — a corner, a strip one tile wide — alternate between rows)
      const m = margin + 0.7;
      const cx = (c.i + 0.5) * CELL, cy = -(c.j + 0.5) * CELL;
      const sides = [
        { d: c.i, at: { x: -m, y: cy } },
        { d: c.j, at: { x: cx, y: m } },
        { d: plan.w - 1 - c.i, at: { x: P.w + m, y: cy } },
        { d: plan.h - 1 - c.j, at: { x: cx, y: -P.h - m } },
      ];
      const order = R.index % 2 ? [2, 3, 0, 1] : [0, 1, 2, 3];
      let best = order[0];
      for (const q of order) if (sides[q].d < sides[best].d) best = q;
      R.labelAt = sides[best].at;
      b.minX = Math.min(b.minX, R.labelAt.x - 0.5); b.maxX = Math.max(b.maxX, R.labelAt.x + 0.5);
      b.minY = Math.min(b.minY, R.labelAt.y - 0.5); b.maxY = Math.max(b.maxY, R.labelAt.y + 0.5);
    }
    R.bounds = b;
    grow(all, b);
  }
  if (Number.isFinite(all.minX)) out.bounds = all;
  out.c2c = { n: plan.n, w: plan.w, h: plan.h, cell: CELL, tiles: P.cells };
}

function grow(a: Bounds, b: Bounds) {
  a.minX = Math.min(a.minX, b.minX); a.minY = Math.min(a.minY, b.minY); a.maxX = Math.max(a.maxX, b.maxX); a.maxY = Math.max(a.maxY, b.maxY);
}
