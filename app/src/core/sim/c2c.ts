/**
 * Corner-to-corner (C2C) tiles in the sims (SPEC_NOTES N23, physics.md §7.1 E5c): a piece worked in
 * diagonal rows of tiles, each tile a turning chain that counts as a dc and is also its ch-3 space,
 * plus 3 dc worked into the ch-3 space of a tile of the row below (or, for the tile that starts a
 * row, into the chains at the start of the row). Detected structurally, as the chart does
 * (`core/chart/c2c.ts`), and laid out on a grid of square cells — squares and rectangles: increase
 * rows, straight-side rows ("sl st in next 3 sts" over the first tile, or "sk next ch-3 sp"),
 * decrease rows. Port: `crolab.network.c2c_plan`.
 *
 * Grid: the first tile at cell (0, 0); the k-th row of tiles (k = 0, 1, …) stands its posts along
 * a = (0, 1) for even k and (1, 0) for odd k, each tile one cell along a from the tile it is worked
 * onto; the tile that starts a row (its own chains) is the free diagonal neighbour of the row's
 * nearest worked tile. A tile's turning chain is on the side b = (a_y, a_x) (the side the next row
 * works into), its last dc on the other; the cell size is the mean of 3 dc widths and a dc height
 * (as the blanket studio sizes a tile).
 */
import type { Graph } from '../graph';

export interface C2CTileSim {
  row: number;
  /** the tile's turning chains (the last counts as a dc), in order */
  tch: number[];
  /** its dc */
  sts: number[];
  /** chains at its base (a tile that starts a row on its own chains) */
  base: number[];
  /** its own ch-3 space, −1 if none */
  space: number;
  /** the space of the tile it is worked onto, −1 for a tile on its own chains */
  into: number;
}

export interface C2CNet {
  tiles: C2CTileSim[];
  /** per tile: grid cell [i, j], post direction a, across direction b (towards its turning chain) */
  cell: [number, number][];
  a: [number, number][];
  b: [number, number][];
  /** cell side, mm */
  c: number;
  /** node → tile (its turning chains, dc and base chains), −1 elsewhere */
  tileOf: Int32Array;
}

const isTch = (g: Graph, id: number) => g.nodes[id]?.type === 'ch' && g.nodes[id].role === 'tch';

/** The tiles of a C2C piece, or null when the graph is not one (the chart's rule). */
export function c2cTilesSim(g: Graph): C2CTileSim[] | null {
  if (g.rounds.length < 2 || g.pieces?.length) return null;
  // the body is the rows; rounds worked round it afterwards are its border, as the chart reads it (`bodyEnd`)
  const end = g.rounds.findIndex((r) => r.kind !== 'row');
  const body = end < 0 ? g.rounds : g.rounds.slice(0, end);
  if (body.length < 2 || g.rounds.slice(body.length).some((r) => r.kind !== 'round')) return null;
  const spaceOfChain = new Map<number, number>();
  for (const sp of g.spaces) for (const c of sp.chains) spaceOfChain.set(c, sp.id);
  const tiles: C2CTileSim[] = [];
  let into = 0;
  for (const R of body) {
    if (R.first < 0) continue;
    let id = R.first;
    let base: number[] = [];
    let rowTiles = 0;
    while (id <= R.last) {
      const nd = g.nodes[id];
      if (nd.type === 'ch' && !nd.role) { base.push(id); id++; continue; }
      if (isTch(g, id)) {
        const tch: number[] = [];
        while (id <= R.last && isTch(g, id)) tch.push(id++);
        const sts: number[] = [];
        while (id <= R.last && g.nodes[id].type !== 'ch' && g.nodes[id].type !== 'slst') sts.push(id++);
        if (!sts.length || !g.nodes[tch[tch.length - 1]].countsAs) return null;
        const a = g.nodes[sts[0]].into[0];
        let below = -1;
        if (a && 'space' in a) {
          const sp = g.spaces[a.space];
          if (!sp || !sp.chains.length || !sp.chains.every((c) => isTch(g, c) && g.nodes[c].round === R.index - 1)) return null;
          below = a.space;
          into++;
        } else if (!base.length) return null;
        rowTiles++;
        tiles.push({ row: R.index, tch, sts, base, space: spaceOfChain.get(tch[tch.length - 1]) ?? -1, into: below });
        base = [];
        continue;
      }
      if (nd.type !== 'slst') return null;
      id++;
    }
    if (!rowTiles) return null;
  }
  if (tiles.length < 3 || into < tiles.length / 2) return null;
  const fresh = new Map<number, number>();
  for (const t of tiles) if (t.into < 0) fresh.set(t.row, (fresh.get(t.row) ?? 0) + 1);
  for (const v of fresh.values()) if (v > 1) return null;
  return tiles;
}

/** Tiles on their grid (see the file comment), or null when they do not fit one. */
export function c2cPlan(g: Graph, dcWidth: number, dcHeight: number): C2CNet | null {
  const tiles = c2cTilesSim(g);
  if (!tiles) return null;
  const rows: number[][] = [];
  let last = -1;
  tiles.forEach((t, k) => { if (t.row !== last) { rows.push([]); last = t.row; } rows[rows.length - 1].push(k); });
  const cell: [number, number][] = tiles.map(() => [-1, -1]);
  const A: [number, number][] = tiles.map(() => [0, 1]);
  const B: [number, number][] = tiles.map(() => [1, 0]);
  const taken = new Set<string>();
  const key = (c: [number, number]) => `${c[0]},${c[1]}`;
  const bySpace = new Map<number, number>();
  for (let q = 0; q < rows.length; q++) {
    const ks = rows[q];
    const a: [number, number] = q % 2 === 0 ? [0, 1] : [1, 0];
    const b: [number, number] = [a[1], a[0]];
    if (q === 0) {
      if (ks.length !== 1 || tiles[ks[0]].into >= 0) return null;
      cell[ks[0]] = [0, 0];
    } else {
      for (const k of ks) {
        if (tiles[k].into < 0) continue;
        const u = bySpace.get(tiles[k].into);
        if (u === undefined) return null;
        const c: [number, number] = [cell[u][0] + a[0], cell[u][1] + a[1]];
        if (taken.has(key(c))) return null;
        cell[k] = c;
        taken.add(key(c));
      }
      for (let x = 0; x < ks.length; x++) {
        const k = ks[x];
        if (tiles[k].into >= 0) continue;
        // the free diagonal neighbour of the nearest worked tile of the row
        const nb = ks[x + 1] !== undefined && tiles[ks[x + 1]].into >= 0 ? ks[x + 1] : ks[x - 1];
        if (nb === undefined || tiles[nb].into < 0) return null;
        const [i, j] = cell[nb];
        const cand = ([[i - 1, j + 1], [i + 1, j - 1]] as [number, number][]).filter((c) => c[0] >= 0 && c[1] >= 0 && !taken.has(key(c)));
        if (!cand.length) return null;
        // (2026-12-22) both free (a rectangle two tiles wide): the one beside the last tile of the row
        // below, where the hook is when it makes the chains
        const [u, v] = cell[rows[q - 1][rows[q - 1].length - 1]];
        cell[k] = cand.find((c) => Math.abs(c[0] - u) + Math.abs(c[1] - v) === 1) ?? cand[0];
      }
    }
    for (const k of ks) {
      taken.add(key(cell[k]));
      A[k] = a;
      B[k] = b;
      if (tiles[k].space >= 0) bySpace.set(tiles[k].space, k);
    }
  }
  const tileOf = new Int32Array(g.nodes.length).fill(-1);
  tiles.forEach((t, k) => { for (const v of [...t.tch, ...t.sts, ...t.base]) tileOf[v] = k; });
  return { tiles, cell, a: A, b: B, c: (3 * dcWidth + dcHeight) / 2, tileOf };
}

/** The first border round of a corner-to-corner piece that its layout could not place (its corners were not found), −1 if none. */
export function c2cUnlaid(g: Graph, plan: C2CNet | null | undefined, roundKind?: readonly unknown[]): number {
  return plan ? g.rounds.findIndex((r, k) => r.kind === 'round' && r.first >= 0 && !roundKind?.[k]) : -1;
}

/**
 * Reference positions of the tiles' nodes (E5c): in each cell its posts (the counting turning
 * chain first, on the b side, the last dc on the other) from the base (u = 0) to the top (u = 0.9 c),
 * spread evenly across; the turning chains up its post; a tile's own base chains under the posts
 * worked into them. Other nodes (slip stitches) are left to the harmonic fill.
 */
export function c2cPositions(g: Graph, plan: C2CNet, put: (i: number, x: number, y: number) => void): void {
  const c = plan.c;
  plan.tiles.forEach((t, k) => {
    const [i, j] = plan.cell[k], a = plan.a[k], b = plan.b[k];
    const at = (u: number, v: number): [number, number] => [i * c + a[0] * u + b[0] * v, j * c + a[1] * u + b[1] * v];
    const posts = [t.tch[t.tch.length - 1], ...t.sts];
    const m = posts.length;
    const vq = (q: number) => c * (1 - (q + 0.5) / m);
    const top = 0.9 * c;
    t.tch.forEach((ch, s) => { const p = at((top * (s + 1)) / t.tch.length, vq(0)); put(ch, p[0], p[1]); });
    posts.forEach((id, q) => { if (q > 0) { const p = at(top, vq(q)); put(id, p[0], p[1]); } });
    t.base.forEach((ch, s) => {
      let q = -1;
      posts.forEach((p, x) => { if (g.nodes[p].into.some((an) => 'node' in an && an.node === ch)) q = x; });
      const p = at(0, vq(q >= 0 ? q : Math.min(m - 1, s + 1)));
      put(ch, p[0], p[1]);
    });
  });
}
