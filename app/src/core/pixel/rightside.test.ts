/**
 * Working direction: the finished fabric, seen from its right side (RS), must match the grid as
 * drawn on screen (col 0 on the left, row 0 at the bottom, ring sector angles counter-clockwise).
 *
 * This test does NOT reuse the writers' own direction logic (nor `verify.ts`, which shared the old
 * left-to-right assumption). It rebuilds the picture from the compiled stitch graph using only the
 * graph's topology (which stitch is worked into which) plus the physical conventions of
 * right-handed crochet:
 *
 *  - Rows: the foundation chain is made left to right as you look at Row 1 (Row 1 is the RS), and
 *    Row 1 is worked back along it from the hook end, right to left. So foundation chain k lies at
 *    x = k, measured from the left as seen from the RS; every later stitch sits over what it is
 *    worked into (a chain space at the mean of its chains; loose chains between their neighbours).
 *    A turned row flips the side facing the maker (post / loop stitches read the other way round).
 *  - C2C: Row 1's tile is worked right to left along its 6 chains, so the 3 chains skipped at the
 *    hook end (its ch-3 sp) stand on its RIGHT edge seen from the RS (Row 1 = RS).
 *  - Rounds: Rnd 1 is worked counter-clockwise seen from the RS; every later stitch sits at the
 *    angle of the stitch it is worked into, so turned rounds come out by themselves.
 *
 * The rebuilt picture is compared with the grid, cell by cell, on asymmetric grids (an L shape and
 * a single odd cell in a corner) for every technique. A mirrored writer fails every case here.
 */
import { describe, expect, it } from 'vitest';
import { PALETTES, paletteFrom } from '../blanket/colors';
import { c2cRows } from '../blanket/c2c';
import { colorOf, stitchCounting, type Graph, type Node } from '../graph';
import { compilePattern } from '../notation';
import { paramSetById } from '../params';
import { pixelChartToSvg } from './chart';
import {
  buildRowByRowGuide,
  createRectGrid,
  createRoundGrid,
  rectReliefRowMap,
  rotatedRing,
  writePixelPattern,
  type BaseStitch,
  type CellValue,
  type PixelStitchKind,
  type RectGrid,
  type RoundGrid,
} from './index';

const P = paramSetById('worsted-4_5.0mm')!;
const PAL = paletteFrom(PALETTES[0].colors);
const A = PAL[0].key;
const B = PAL[1].key;
const C = PAL[2].key;

function compile(text: string): Graph {
  const res = compilePattern(text);
  const errors = res.diagnostics.filter((d) => d.severity === 'error');
  expect(errors, text).toEqual([]);
  expect(res.pattern, text).toBeTruthy();
  return res.pattern!.graph;
}

function ids(g: Graph, r: number): number[] {
  const R = g.rounds[r];
  if (!R || R.first < 0) return [];
  return Array.from({ length: R.last - R.first + 1 }, (_, i) => R.first + i);
}

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;

/** x of every node, from the left as seen from the RS (see the file comment). */
function rowXs(g: Graph): (number | undefined)[] {
  const x: (number | undefined)[] = new Array(g.nodes.length).fill(undefined);
  const spaceX = (sid: number) => {
    const xs = g.spaces[sid].chains.map((c) => x[c]);
    return xs.every((v) => v !== undefined) ? mean(xs as number[]) : undefined;
  };
  g.rounds.forEach((R, r) => {
    const list = ids(g, r);
    if (R.kind === 'foundation') {
      list.forEach((id, k) => (x[id] = k));
      return;
    }
    for (const id of list) {
      const n = g.nodes[id];
      if (!n.into.length) continue;
      const xs = n.into.map((a) => ('node' in a ? x[a.node] : spaceX(a.space)));
      if (xs.every((v) => v !== undefined)) x[id] = mean(xs as number[]);
    }
    // loose chains (and anything else without an anchor): between their working-order neighbours
    for (let k = 0; k < list.length; k++) {
      if (x[list[k]] !== undefined) continue;
      let a = k - 1;
      while (a >= 0 && x[list[a]] === undefined) a--;
      let b = k + 1;
      while (b < list.length && x[list[b]] === undefined) b++;
      const xa = a >= 0 ? x[list[a]] : undefined;
      const xb = b < list.length ? x[list[b]] : undefined;
      if (xa !== undefined && xb !== undefined) x[list[k]] = xa + ((xb - xa) * (k - a)) / (b - a);
      else x[list[k]] = xa ?? xb;
    }
  });
  return x;
}

/** Is round r seen from its right side? The first worked row/round faces the RS; a turned one flips it. */
function rsFacing(g: Graph): boolean[] {
  const out: boolean[] = [];
  let rs = true;
  let started = false;
  g.rounds.forEach((R, r) => {
    if (R.kind === 'foundation') {
      out[r] = true;
      return;
    }
    if (started && R.turned) rs = !rs;
    started = true;
    out[r] = rs;
  });
  return out;
}

/** What a stitch looks like from the RS. */
function rsKind(n: Node, base: BaseStitch, rs: boolean): PixelStitchKind {
  let k: PixelStitchKind;
  if (n.tag === 'cluster') k = 'bobble';
  else if (n.type === 'popcorn') k = 'popcorn';
  else if (n.type === 'puff') k = 'puff';
  else if (n.loop) k = n.loop;
  else if (n.type === base) k = 'plain';
  else if (n.type === 'sc') k = 'short';
  else k = 'tall';
  if (!rs) {
    const swap: Partial<Record<PixelStitchKind, PixelStitchKind>> = { fp: 'bp', bp: 'fp', blo: 'flo', flo: 'blo' };
    k = swap[k] ?? k;
  }
  return k;
}

function counting(g: Graph, r: number): Node[] {
  return ids(g, r).map((id) => g.nodes[id]).filter((n) => stitchCounting(n));
}

const sortByX = (nodes: Node[], x: (number | undefined)[]) =>
  nodes.slice().sort((a, b) => (x[a.id] ?? NaN) - (x[b.id] ?? NaN));

/* ------------------------------------------------------------------ fabric pictures */

/** Colours of a tapestry piece, row by row, left to right as seen from the RS. */
function tapestryFabric(g: Graph, H: number): string[][] {
  const x = rowXs(g);
  return Array.from({ length: H }, (_, r) => sortByX(counting(g, r + 1), x).map((n) => colorOf(g, n.id) ?? '?'));
}

/** Filled (true) / open (false) meshes of a filet piece, row by row, left to right from the RS. */
function filetFabric(g: Graph, H: number, M: number): (boolean | 'bad')[][] {
  const x = rowXs(g);
  return Array.from({ length: H }, (_, r) => {
    const sts = counting(g, r + 1).map((n) => x[n.id]!);
    const chains = ids(g, r + 1)
      .map((id) => g.nodes[id])
      .filter((n) => n.type === 'ch' && n.role !== 'tch' && !n.into.length)
      .map((n) => x[n.id]!);
    const lo = Math.min(...sts);
    const hi = Math.max(...sts);
    const step = (hi - lo) / M;
    return Array.from({ length: M }, (_, j) => {
      const a = lo + j * step + 0.01;
      const b = lo + (j + 1) * step - 0.01;
      const inSts = sts.filter((v) => v > a && v < b).length;
      const inCh = chains.filter((v) => v > a && v < b).length;
      if (inSts > 0 && inCh === 0) return true;
      if (inCh > 0 && inSts === 0) return false;
      return 'bad';
    });
  });
}

/** Relief kinds of a relief piece, by written row, left to right as seen from the RS. */
function reliefFabric(g: Graph, base: BaseStitch): PixelStitchKind[][] {
  const x = rowXs(g);
  const rs = rsFacing(g);
  const out: PixelStitchKind[][] = [];
  for (let r = 1; r < g.rounds.length; r++) out[r] = sortByX(counting(g, r), x).map((n) => rsKind(n, base, rs[r]));
  return out;
}

/** Tile colours of a C2C piece placed by c2c.ts's frame: out[j][i]. */
function c2cFabric(g: Graph, W: number, H: number): string[][] {
  const out: string[][] = Array.from({ length: H }, () => Array<string>(W).fill('?'));
  c2cRows(W, H).forEach((row, k) => {
    const dcs = ids(g, k).map((id) => g.nodes[id]).filter((n) => n.type === 'dc' && n.role !== 'tch');
    expect(dcs.length).toBe(3 * row.cells.length);
    row.cells.forEach(([i, j], t) => {
      const cols = new Set(dcs.slice(3 * t, 3 * t + 3).map((n) => colorOf(g, n.id)));
      expect(cols.size).toBe(1);
      out[j][i] = [...cols][0] ?? '?';
    });
  });
  return out;
}

/** Angle in turns, wrapped to [0, 1). */
const wrap = (a: number) => ((a % 1) + 1) % 1;
/** Signed shortest difference b - a, in turns. */
const dAng = (a: number, b: number) => {
  const d = wrap(b - a);
  return d > 0.5 ? d - 1 : d;
};

/**
 * Counting stitches of every round, sorted counter-clockwise as seen from the RS. Rnd 1 is worked
 * CCW from the RS; every later stitch sits at the angle of the stitch it is worked into (stitches
 * sharing one, a touch apart along the round's own working direction, read from its anchors).
 */
function roundsCCW(g: Graph, rings: number): Node[][] {
  const ang: number[] = [];
  const out: Node[][] = [];
  for (let r = 0; r < rings; r++) {
    const sts = counting(g, r);
    if (r === 0) {
      sts.forEach((n, k) => (ang[n.id] = (k + 0.5) / sts.length));
    } else {
      const base = sts.map((n) => {
        const a = n.into.find((q) => 'node' in q);
        expect(a, `Rnd ${r + 1} stitch ${n.id} has a node anchor`).toBeTruthy();
        return ang[(a as { node: number }).node];
      });
      let dirSum = 0;
      for (let k = 1; k < base.length; k++) dirSum += Math.sign(dAng(base[k - 1], base[k]));
      const dir = dirSum >= 0 ? 1 : -1;
      const eps = 0.2 / sts.length;
      let k = 0;
      while (k < sts.length) {
        let e = k + 1;
        while (e < sts.length && Math.abs(dAng(base[k], base[e])) < 1e-9) e++;
        const cnt = e - k;
        for (let q = k; q < e; q++) ang[sts[q].id] = wrap(base[q] + dir * eps * (q - k - (cnt - 1) / 2));
        k = e;
      }
    }
    out.push(sts.slice().sort((a, b) => ang[a.id] - ang[b.id]));
  }
  return out;
}

/* ------------------------------------------------------------------ grids */

const col = (key: string): CellValue => ({ kind: 'color', key });

/** 5 x 4: an L of B (left column + bottom row, 3 long) and one C in the top-right corner. */
function lTapestry(baseStitch: BaseStitch): RectGrid {
  const g = createRectGrid({ width: 5, height: 4, mode: 'color', palette: PAL, baseStitch });
  for (let r = 0; r < 4; r++) g.cells[r][0] = col(B);
  for (let c = 0; c < 3; c++) g.cells[0][c] = col(B);
  g.cells[3][4] = col(C);
  return g;
}

function lFilet(mesh: 2 | 3): RectGrid {
  const g = createRectGrid({ width: 4, height: 3, mode: 'filet', filetMeshWidth: mesh });
  for (let r = 0; r < 3; r++) g.cells[r][0] = { kind: 'filet', filled: true };
  g.cells[0][1] = { kind: 'filet', filled: true };
  g.cells[2][3] = { kind: 'filet', filled: true };
  return g;
}

const st = (stitch: PixelStitchKind): CellValue => ({ kind: 'stitch', stitch });

function keysOf(g: RectGrid): string[][] {
  return g.cells.map((row) => row.map((c) => (c.kind === 'color' ? c.key : '?')));
}

/* ------------------------------------------------------------------ tests */

describe('working direction: the right side of the fabric matches the grid as drawn', () => {
  for (const base of ['sc', 'hdc', 'dc'] as const) {
    it(`tapestry ${base}: L shape and corner cell land where drawn, Row 1 starts at the right edge`, () => {
      const grid = lTapestry(base);
      const w = writePixelPattern(grid, { params: P });
      const fabric = tapestryFabric(compile(w.text), grid.height);
      expect(fabric).toEqual(keysOf(grid));

      const guide = buildRowByRowGuide(grid);
      expect(guide[0].label).toBe('Row 1');
      expect(guide[0].direction).toContain('←');
      expect(guide[0].direction).toContain('RS');
      // Row 1 (bottom row) is A A ... reading from the right edge: cells[0][4], [0][3] are A, then 3 B
      expect(guide[0].runs.startsWith(`2 ${PAL[0].name}`)).toBe(true);
      expect(guide[1].direction).toContain('→');
      expect(guide[1].direction).toContain('WS');
      // the top row (Row 4, WS) is worked left to right: B first, C last
      expect(guide[3].runs.startsWith(`1 ${PAL[1].name}`)).toBe(true);
      expect(guide[3].runs.endsWith(`1 ${PAL[2].name} (${C})`)).toBe(true);
    });
  }

  for (const mesh of [3, 2] as const) {
    it(`filet (mesh ${mesh}): filled L and corner block land where drawn`, () => {
      const grid = lFilet(mesh);
      const w = writePixelPattern(grid, { params: P });
      const fabric = filetFabric(compile(w.text), grid.height, grid.width);
      expect(fabric).toEqual(grid.cells.map((row) => row.map((c) => c.kind === 'filet' && c.filled)));
      const guide = buildRowByRowGuide(grid);
      expect(guide[0].direction).toContain('←');
      // Row 1 from the right edge: 2 open, then 2 filled
      expect(guide[0].runs).toBe('2 open, 2 filled');
      expect(w.text).toContain('# Row 1 meshes (RS, right to left): 2 open, 2 filled.');
    });
  }

  it('relief dc (1 row per cell, Row 1 is a relief row): post and loop stitches seen from the RS match the grid', () => {
    const grid = createRectGrid({ width: 5, height: 4, mode: 'stitch', baseStitch: 'dc' });
    grid.cells[0][0] = st('blo');
    grid.cells[0][4] = st('bobble');
    for (let r = 1; r < 4; r++) grid.cells[r][0] = st('fp');
    grid.cells[1][1] = st('bp');
    grid.cells[2][3] = st('flo');
    grid.cells[3][4] = st('bobble');
    const { hasSetupRow, visualToPatternRow } = rectReliefRowMap(grid);
    expect(hasSetupRow).toBe(false);
    const w = writePixelPattern(grid, { params: P });
    const fabric = reliefFabric(compile(w.text), 'dc');
    for (let r = 0; r < grid.height; r++) {
      expect(fabric[visualToPatternRow[r]], `visual row ${r}`).toEqual(grid.cells[r].map((c) => (c.kind === 'stitch' ? c.stitch : '?')));
    }
    const guide = buildRowByRowGuide(grid);
    expect(guide[0].direction).toContain('←');
    expect(guide[0].runs.startsWith('1 bobble')).toBe(true);
  });

  it('relief dc with a set-up row (front post on the bottom row): WS rows swap fp/bp and loops, picture still matches', () => {
    const grid = createRectGrid({ width: 4, height: 3, mode: 'stitch', baseStitch: 'dc' });
    grid.cells[0][0] = st('fp');
    grid.cells[0][1] = st('fp');
    grid.cells[1][0] = st('fp');
    grid.cells[2][3] = st('blo');
    grid.cells[1][3] = st('bp');
    const { hasSetupRow, visualToPatternRow } = rectReliefRowMap(grid);
    expect(hasSetupRow).toBe(true);
    const g = compile(writePixelPattern(grid, { params: P }).text);
    const fabric = reliefFabric(g, 'dc');
    expect(fabric[1]).toEqual(['plain', 'plain', 'plain', 'plain']);
    for (let r = 0; r < grid.height; r++) {
      expect(fabric[visualToPatternRow[r]], `visual row ${r}`).toEqual(grid.cells[r].map((c) => (c.kind === 'stitch' ? c.stitch : '?')));
    }
  });

  it('relief sc (2 rows per cell): bobbles and posts on the RS where drawn', () => {
    const grid = createRectGrid({ width: 5, height: 3, mode: 'stitch', baseStitch: 'sc' });
    grid.cells[0][0] = st('bobble');
    grid.cells[1][0] = st('bobble');
    grid.cells[0][1] = st('bobble');
    grid.cells[2][4] = st('fp');
    grid.cells[1][3] = st('blo');
    const { visualToPatternRow } = rectReliefRowMap(grid);
    const g = compile(writePixelPattern(grid, { params: P }).text);
    const fabric = reliefFabric(g, 'sc');
    for (let r = 0; r < grid.height; r++) {
      expect(fabric[visualToPatternRow[r]], `visual row ${r}`).toEqual(grid.cells[r].map((c) => (c.kind === 'stitch' ? c.stitch : '?')));
    }
  });

  it('corner-to-corner: Row 1 starts in the bottom-left corner seen from the RS and the picture is not mirrored', () => {
    const W = 4;
    const H = 3;
    const grid = createRectGrid({ width: W, height: H, mode: 'color', c2c: true, palette: PAL });
    for (let r = 0; r < H; r++) grid.cells[r][0] = col(B);
    for (let c = 0; c < 3; c++) grid.cells[0][c] = col(B);
    grid.cells[H - 1][W - 1] = col(C);
    const w = writePixelPattern(grid, { params: P });
    const g = compile(w.text);

    // Physical anchor of c2c.ts's frame: Row 2's worked tile goes into the ch-3 sp of Row 1's tile,
    // made of the chains skipped at the hook end (role 'tch' chains of Row 1). Row 1 is worked right
    // to left on the RS, so those chains are the right edge of the first tile: the tile worked
    // into them lies to its right, and c2c.ts must call it (i = 1, j = 0).
    const row2 = ids(g, 1).map((id) => g.nodes[id]);
    const slst = row2.find((n) => n.type === 'slst' && n.into.some((a) => 'space' in a))!;
    const sp = g.spaces[(slst.into.find((a) => 'space' in a) as { space: number }).space];
    expect(sp.chains.every((c) => g.nodes[c].round === 0 && g.nodes[c].role === 'tch')).toBe(true);
    const row1Chains = ids(g, 0).filter((id) => g.nodes[id].type === 'ch');
    expect(sp.chains).toEqual(row1Chains.slice(-3)); // the last chains made: at the hook end
    expect(c2cRows(W, H)[1].cells[1]).toEqual([1, 0]);

    expect(c2cFabric(g, W, H)).toEqual(keysOf(grid));

    const guide = buildRowByRowGuide(grid);
    expect(guide[0].direction).toContain('bottom-left');
    expect(w.text).toMatch(/Row 1 starts in the bottom-left corner/);
    const svg = pixelChartToSvg(grid, { params: P });
    expect(svg).toContain('Row 1 starts bottom-left');
  });

  const roundColour = (g: RoundGrid, r: number, s: number, key: string) => {
    g.cells[r][s] = col(key);
  };

  for (const remedy of ['turn', 'none', 'blo'] as const) {
    it(`round tapestry (${remedy}): a lopsided motif is not mirrored (CCW from the RS, turned rounds too)`, () => {
      const grid = createRoundGrid({ rings: 4, mode: 'color', params: P, palette: PAL, leanRemedy: remedy });
      roundColour(grid, 1, 1, B);
      roundColour(grid, 2, 1, B);
      roundColour(grid, 2, 2, B);
      roundColour(grid, 3, 2, C);
      roundColour(grid, 3, 3, B);
      roundColour(grid, 3, 4, B);
      const g = compile(writePixelPattern(grid, { params: P }).text);
      const ccw = roundsCCW(g, grid.rings);
      for (let r = 0; r < grid.rings; r++) {
        const want = rotatedRing(grid.cells[r], grid.seamSpoke, grid.plan).map((c) => (c.kind === 'color' ? c.key : '?'));
        expect(ccw[r].map((n) => colorOf(g, n.id)), `Rnd ${r + 1}`).toEqual(want);
      }
      const guide = buildRowByRowGuide(grid);
      expect(guide[0].direction).toContain('↺');
      if (remedy === 'turn') expect(guide[1].direction).toContain('↻');
    });
  }

  it('round tapestry with a moved seam: still counter-clockwise from the seam', () => {
    const grid = createRoundGrid({ rings: 3, mode: 'color', params: P, palette: PAL, leanRemedy: 'turn', seamSpoke: 6 });
    roundColour(grid, 2, 7, B);
    roundColour(grid, 2, 8, C);
    roundColour(grid, 1, 4, B);
    const g = compile(writePixelPattern(grid, { params: P }).text);
    const ccw = roundsCCW(g, grid.rings);
    for (let r = 0; r < grid.rings; r++) {
      const want = rotatedRing(grid.cells[r], grid.seamSpoke, grid.plan).map((c) => (c.kind === 'color' ? c.key : '?'));
      expect(ccw[r].map((n) => colorOf(g, n.id)), `Rnd ${r + 1}`).toEqual(want);
    }
  });

  it('round relief: lopsided post/bobble motif is not mirrored', () => {
    const grid = createRoundGrid({ rings: 4, mode: 'stitch', params: P, baseStitch: 'dc' });
    grid.cells[1][1] = st('bobble');
    grid.cells[2][1] = st('fp');
    grid.cells[2][2] = st('fp');
    grid.cells[3][3] = st('bp');
    grid.cells[3][4] = st('blo');
    const g = compile(writePixelPattern(grid, { params: P }).text);
    const ccw = roundsCCW(g, grid.rings);
    const rs = rsFacing(g);
    for (let r = 1; r < grid.rings; r++) {
      const want = rotatedRing(grid.cells[r], grid.seamSpoke, grid.plan).map((c) => (c.kind === 'stitch' ? c.stitch : '?'));
      expect(ccw[r].map((n) => rsKind(n, 'dc', rs[r])), `Rnd ${r + 1}`).toEqual(want);
    }
  });

  it('round filet: a lopsided open/filled motif is not mirrored', () => {
    const grid = createRoundGrid({ rings: 4, mode: 'filet', params: P, baseStitch: 'dc', fill: { kind: 'filet', filled: true } });
    grid.cells[1][1] = { kind: 'filet', filled: false };
    grid.cells[2][1] = { kind: 'filet', filled: false };
    grid.cells[2][2] = { kind: 'filet', filled: false };
    grid.cells[3][3] = { kind: 'filet', filled: false };
    const w = writePixelPattern(grid, { params: P });
    const g = compile(w.text);
    const plan = w.effectivePlan!;
    const rs = rsFacing(g);
    for (let r = 0; r < grid.rings; r++) {
      // tokens in working order: stitches, and runs of loose chains (open sectors)
      const toks: ('st' | 'open')[] = [];
      for (const id of ids(g, r)) {
        const n = g.nodes[id];
        if (n.type === 'slst') continue;
        if (n.type === 'ch' && n.role !== 'tch' && !n.into.length) {
          if (toks[toks.length - 1] !== 'open') toks.push('open');
        } else if (stitchCounting(n)) toks.push('st');
      }
      const S = plan[r].sectors;
      const f = plan[r].filledInterior;
      let pos = 1; // the first spoke (ch 3 that counts)
      const worked: boolean[] = [];
      for (let j = 0; j < S; j++) {
        if (toks[pos] === 'open') {
          worked.push(false);
          pos++;
        } else {
          for (let q = 0; q < f; q++) expect(toks[pos++]).toBe('st');
          worked.push(true);
        }
        if (j < S - 1) expect(toks[pos++]).toBe('st');
      }
      expect(pos).toBe(toks.length);
      // every filet round is worked CCW from the RS (unturned, joined): working order = CCW order
      expect(rs[r]).toBe(true);
      const want = rotatedRing(grid.cells[r], grid.seamSpoke, plan).map((c) => c.kind === 'filet' && c.filled);
      expect(worked, `Rnd ${r + 1}`).toEqual(want);
    }
  });

  it('rect chart puts RS (odd) row numbers on the right edge and WS (even) on the left, with a direction note', () => {
    const grid = lTapestry('sc');
    const svg = pixelChartToSvg(grid, { params: P });
    const num = (n: number) => new RegExp(`<text x="[\\d.]+" y="[\\d.]+" text-anchor="(start|end)">${n}</text>`).exec(svg)?.[1];
    expect(num(1)).toBe('start'); // right of the grid
    expect(num(3)).toBe('start');
    expect(num(2)).toBe('end'); // left of the grid
    expect(num(4)).toBe('end');
    expect(svg).toContain('Row 1 (RS) starts at the right edge');
  });
});
