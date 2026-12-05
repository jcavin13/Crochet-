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
  /** tiles per side (the longest diagonal) */
  n: number;
}

const tchOf = (g: Graph, id: number) => g.nodes[id]?.type === 'ch' && g.nodes[id].role === 'tch';

/** The tiles of a C2C piece, or null when the graph is not one. */
export function c2cTiles(g: Graph): C2CTile[] | null {
  if (g.rounds.length < 3 || g.pieces?.length) return null;
  if (!g.rounds.every((r) => r.kind === 'row')) return null;
  const spaceOfChain = new Map<number, number>();
  for (const sp of g.spaces) for (const c of sp.chains) spaceOfChain.set(c, sp.id);
  const tiles: C2CTile[] = [];
  let into = 0, total = 0;
  for (const R of g.rounds) {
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
        if (!sts.length || !g.nodes[tch[tch.length - 1]].countsAs) return null;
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
  // most tiles worked into the row below's spaces; at most one new tile per row
  if (total < 4 || into < total / 2) return null;
  const perRow = new Map<number, number>();
  for (const t of tiles) if (t.into < 0) perRow.set(t.row, (perRow.get(t.row) ?? 0) + 1);
  for (const v of perRow.values()) if (v > 1) return null;
  return tiles;
}

/** Grid cells of the tiles: rows on the diagonals, each tile next to the one it is worked onto. */
export function planC2C(tiles: C2CTile[]): C2CPlan | null {
  const rows = new Map<number, number[]>();
  tiles.forEach((t, k) => { const a = rows.get(t.row); if (a) a.push(k); else rows.set(t.row, [k]); });
  let n = 0;
  for (const a of rows.values()) n = Math.max(n, a.length);
  const cell: { i: number; j: number }[] = tiles.map(() => ({ i: -1, j: -1 }));
  const dir: Pt[] = tiles.map(() => ({ x: 1, y: 0 }));
  const bySpace = new Map<number, number>();
  const D: [number, number][] = [[1, 0], [0, 1]];
  let prevD = 1;
  let diag = -1;
  for (const [, ks] of [...rows.entries()].sort((a, b) => a[0] - b[0])) {
    diag++;
    const worked = ks.filter((k) => tiles[k].into >= 0);
    const fresh = ks.filter((k) => tiles[k].into < 0);
    if (!worked.length) {
      if (diag !== 0 || fresh.length !== 1) return null;
      cell[fresh[0]] = { i: 0, j: 0 };
      bySpace.set(tiles[fresh[0]].space, fresh[0]);
      continue;
    }
    const under = worked.map((k) => bySpace.get(tiles[k].into));
    if (under.some((u) => u === undefined)) return null;
    const ok = (d: number) => {
      const seen = new Set<string>();
      for (const u of under) {
        const c = { i: cell[u!].i + D[d][0], j: cell[u!].j + D[d][1] };
        if (c.i < 0 || c.j < 0 || c.i >= n || c.j >= n || seen.has(`${c.i},${c.j}`)) return false;
        seen.add(`${c.i},${c.j}`);
      }
      return true;
    };
    const d = ok(1 - prevD) ? 1 - prevD : ok(prevD) ? prevD : -1;
    if (d < 0) return null;
    prevD = d;
    const taken = new Set<string>();
    worked.forEach((k, q) => {
      const u = under[q]!;
      cell[k] = { i: cell[u].i + D[d][0], j: cell[u].j + D[d][1] };
      dir[k] = d === 0 ? { x: 1, y: 0 } : { x: 0, y: -1 };
      taken.add(`${cell[k].i},${cell[k].j}`);
    });
    // a new tile: the free end of the diagonal
    const sum = cell[worked[0]].i + cell[worked[0]].j;
    for (const k of fresh) {
      const ends = [{ i: 0, j: sum }, { i: sum, j: 0 }].filter((c) => c.i < n && c.j < n && !taken.has(`${c.i},${c.j}`));
      if (!ends.length) return null;
      cell[k] = ends[0];
      dir[k] = ends[0].i === 0 ? { x: 0, y: -1 } : { x: 1, y: 0 };
      taken.add(`${cell[k].i},${cell[k].j}`);
    }
    for (const k of ks) bySpace.set(tiles[k].space, k);
  }
  return { tiles, cell, dir, n };
}

/** Cell size (units): a dc stands about 1.5 units tall. */
const CELL = 1.7;

/** Lay the tiles of `plan` out on their grid, in place on `out` (a rows layout of the same graph). */
export function applyC2C(out: ChartLayout, g: Graph, plan: C2CPlan): void {
  const N = out.nodes;
  const done = new Uint8Array(N.length);
  const set = (id: number, x: number, y: number, rot: number, legs: Pt[] | null, kind?: ChartNode['kind']) => {
    const m = N[id];
    m.x = x; m.y = y; m.rot = rot; m.cx = x; m.cy = y;
    if (legs) {
      m.legs = legs;
      const L = legs[0];
      if (L) { const back = Math.min(0.4, Math.hypot(x - L.x, y - L.y) / 2); m.cx = x - Math.cos(rot) * back; m.cy = y - Math.sin(rot) * back; }
    }
    if (kind) m.kind = kind;
    done[id] = 1;
  };
  const angle = (p: Pt) => Math.atan2(p.y, p.x);
  plan.tiles.forEach((t, k) => {
    const { i, j } = plan.cell[k];
    const a = plan.dir[k];
    // posts spread across b: the turning chain on the side the next row works from
    const b: Pt = a.x !== 0 ? { x: 0, y: -1 } : { x: 1, y: 0 };
    // the cell's corner nearest the origin of a and b
    const o: Pt = { x: i * CELL, y: -j * CELL };
    const at = (u: number, v: number): Pt => ({ x: o.x + a.x * u + b.x * v + (a.y < 0 ? 0 : 0), y: o.y + a.y * u + b.y * v });
    const posts = [t.tch[t.tch.length - 1], ...t.sts];
    const m = posts.length;
    const off = (q: number) => CELL * (0.88 - (0.76 * q) / Math.max(1, m - 1));
    const rot = angle(a);
    const u0 = 0.18, u1 = CELL - 0.2;
    posts.forEach((id, q) => {
      const base = at(u0, off(q)), top = at(u1, off(q));
      if (q === 0) {
        // the turning chain: its chains stacked up the post, the last (counting as a dc) on top
        t.tch.forEach((c, s) => {
          const f = (s + 0.5) / t.tch.length;
          const p = at(u0 + (u1 - u0) * f, off(0));
          set(c, p.x, p.y, rot, c === id ? [base] : null, 'tch');
        });
        N[id].legs = [base];
        return;
      }
      set(id, top.x, top.y, rot, [base]);
    });
    // chains at the base of a new tile: along its base, under the stitches worked into them
    t.base.forEach((c, s) => {
      const users = posts.filter((p) => g.nodes[p].into.some((an) => 'node' in an && an.node === c));
      const q = users.length ? posts.indexOf(users[users.length - 1]) : Math.min(m - 1, s + 1);
      const p = at(u0 - 0.12, off(q));
      set(c, p.x, p.y, angle(b), null, 'chain');
      for (const u of users) N[u].legs = [{ x: p.x, y: p.y }];
    });
  });
  // slip stitches: on what they are worked into (a stitch's top, the middle of a space)
  for (const R of out.rounds) {
    if (R.first < 0) continue;
    for (let id = R.first; id <= R.last; id++) {
      if (done[id]) continue;
      const a = g.nodes[id].into[0];
      let p: Pt | null = null;
      if (a && 'node' in a && done[a.node]) p = { x: N[a.node].x, y: N[a.node].y };
      else if (a && 'space' in a) {
        const ch = g.spaces[a.space]?.chains ?? [];
        if (ch.length && ch.every((c) => done[c])) p = { x: ch.reduce((s, c) => s + N[c].x, 0) / ch.length, y: ch.reduce((s, c) => s + N[c].y, 0) / ch.length };
      }
      if (!p && id > 0 && done[id - 1]) p = { x: N[id - 1].x, y: N[id - 1].y };
      if (p) set(id, p.x, p.y, 0, N[id].legs.length ? [{ x: p.x, y: p.y }] : null);
    }
  }
  // spaces: a turning chain's space drawn along it
  for (const sp of out.spaces) {
    const ch = g.spaces[sp.id]?.chains ?? [];
    if (ch.length && ch.every((c) => done[c])) sp.d = `M${ch.map((c) => `${N[c].x.toFixed(3)} ${N[c].y.toFixed(3)}`).join('L')}`;
  }
  // rounds: bounds, labels by the row's first tile, outside the square
  const n = plan.n, mid = { x: (n * CELL) / 2, y: (-n * CELL) / 2 };
  const all: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const R of out.rounds) {
    if (R.first < 0) continue;
    const b: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (let id = R.first; id <= R.last; id++) {
      const q = N[id];
      for (const p of [q, ...q.legs]) { b.minX = Math.min(b.minX, p.x - 0.4); b.minY = Math.min(b.minY, p.y - 0.4); b.maxX = Math.max(b.maxX, p.x + 0.4); b.maxY = Math.max(b.maxY, p.y + 0.4); }
    }
    const k0 = plan.tiles.findIndex((t) => t.row === R.index);
    if (k0 >= 0) {
      const c = plan.cell[k0];
      const cc = { x: (c.i + 0.5) * CELL, y: -(c.j + 0.5) * CELL };
      const dx = cc.x - mid.x, dy = cc.y - mid.y, l = Math.hypot(dx, dy) || 1;
      // out from the square's centre to beyond its edge
      const reach = Math.max(Math.abs(dx), Math.abs(dy));
      const f = (n * CELL / 2 + 0.7) / Math.max(1e-9, reach);
      R.labelAt = { x: mid.x + dx * Math.max(1, f), y: mid.y + dy * Math.max(1, f) };
      if (l < 1e-9) R.labelAt = { x: mid.x - n * CELL / 2 - 0.7, y: mid.y };
      b.minX = Math.min(b.minX, R.labelAt.x - 0.5); b.maxX = Math.max(b.maxX, R.labelAt.x + 0.5);
      b.minY = Math.min(b.minY, R.labelAt.y - 0.5); b.maxY = Math.max(b.maxY, R.labelAt.y + 0.5);
    }
    R.bounds = b;
    all.minX = Math.min(all.minX, b.minX); all.minY = Math.min(all.minY, b.minY); all.maxX = Math.max(all.maxX, b.maxX); all.maxY = Math.max(all.maxY, b.maxY);
  }
  if (Number.isFinite(all.minX)) out.bounds = all;
  out.c2c = { n: plan.n, cell: CELL };
}
