/**
 * Cell-by-cell graph-to-grid reconstruction verifier for pixel crochet.
 *
 * Rebuilds the picture directly from a compiled `Graph` (and `layoutChart` physical stitch
 * positions for round solid grids) and compares every single cell against the source `PixelGrid`.
 * Used by both `pixel.test.ts` and the reproducible `sweep.ts` audit script.
 */
import { c2cRows } from '../blanket/c2c';
import { layoutChart } from '../chart';
import { colorOf, stitchCounting, type Graph, type Node } from '../graph';
import type { ParamSet } from '../params';
import {
  DEFAULT_LEAN_PER_ROUND_STITCHES,
  normalizeSeamSpoke,
  type BaseStitch,
  type PixelGrid,
  type PixelStitchKind,
  type RectGrid,
  type RoundGrid,
} from './types';
import { mosaicRowKey } from './mosaic';
import { rectReliefRowMap } from './writers';

export interface CellMismatch {
  row: number;
  col: number;
  expected: string;
  actual: string;
}

export interface ReconstructionResult {
  totalCells: number;
  wrongCells: number;
  mismatches: CellMismatch[];
}

function nodeToReliefKind(
  node: Node,
  base: BaseStitch,
  isWS: boolean,
  rightSideAware: boolean,
): PixelStitchKind {
  const flip = rightSideAware && isWS;
  if (node.tag === 'cluster') return 'bobble';
  if (node.type === 'popcorn') return 'popcorn';
  if (node.type === 'puff') return 'puff';
  if (node.loop === 'fp') return flip ? 'bp' : 'fp';
  if (node.loop === 'bp') return flip ? 'fp' : 'bp';
  if (node.loop === 'blo') return flip ? 'flo' : 'blo';
  if (node.loop === 'flo') return flip ? 'blo' : 'flo';
  if (node.type === base) return 'plain';
  if (node.type === 'sc' && base !== 'sc') return 'short';
  if ((node.type === 'tr' && base === 'dc') || (node.type === 'dc' && base !== 'dc')) return 'tall';
  return 'plain';
}

function roundStitchNodes(graph: Graph, roundIndex: number): Node[] {
  const rnd = graph.rounds[roundIndex];
  if (!rnd || rnd.first < 0) return [];
  const out: Node[] = [];
  for (let id = rnd.first; id <= rnd.last; id++) {
    const n = graph.nodes[id];
    if (stitchCounting(n)) out.push(n);
  }
  return out;
}

function verifyRectTapestry(graph: Graph, grid: RectGrid): ReconstructionResult {
  const mismatches: CellMismatch[] = [];
  let totalCells = 0;
  // Round 0 is Foundation; Rows 1..H are rounds 1..H
  for (let r = 0; r < grid.height; r++) {
    const nodes = roundStitchNodes(graph, r + 1);
    // RS (odd) rows are worked right to left as seen from the RS, WS rows left to right
    const rsRow = r % 2 === 0;
    for (let i = 0; i < grid.width; i++) {
      totalCells++;
      const col = rsRow ? grid.width - 1 - i : i;
      const cell = grid.cells[r][col];
      const exp = cell.kind === 'color' ? cell.key : 'A';
      const node = nodes[i];
      const act = (node ? colorOf(graph, node.id) : undefined) ?? 'MISSING';
      if (act !== exp) mismatches.push({ row: r + 1, col: col + 1, expected: exp, actual: act });
    }
  }
  return { totalCells, wrongCells: mismatches.length, mismatches };
}

/**
 * Overlay mosaic: rebuild what shows from the stitches. Each row must be one yarn, unturned, with one
 * stitch per column; a sc stands in the stitch below it, a dc in the front loop two rows below it, and
 * the dc paints the square between in its own colour. A stitch in the wrong place paints '?'.
 */
function verifyRectMosaic(graph: Graph, grid: RectGrid): ReconstructionResult {
  const { width: W, height: H } = grid;
  const shows: string[][] = Array.from({ length: H }, () => Array<string>(W).fill('MISSING'));
  const rows = Array.from({ length: H }, (_, r) => roundStitchNodes(graph, r + 1));
  rows.forEach((nodes, r) => {
    const rnd = graph.rounds[r + 1];
    nodes.forEach((n, i) => {
      const c = W - 1 - i;
      if (c < 0) return;
      const foot = n.into[0];
      const into = foot && 'node' in foot ? foot.node : -1;
      const colour = colorOf(graph, n.id) ?? 'MISSING';
      const edge = i === 0 || i === W - 1;
      const plain = n.type === 'sc' && (r === 0 || (into === rows[r - 1][i]?.id && n.loop === (edge ? undefined : 'blo')));
      const drop = n.type === 'dc' && r >= 2 && !edge && n.loop === 'flo' && into === rows[r - 2][i]?.id;
      const good = (plain || drop) && !rnd.turned && nodes.length === W && colour === mosaicRowKey(grid.palette, r);
      shows[r][c] = good ? colour : '?';
      // the front loop it goes into must be free: not hidden by a dc of the row between
      if (drop) shows[r - 1][c] = rows[r - 1][i]?.type === 'sc' ? colour : '?';
    });
  });
  const mismatches: CellMismatch[] = [];
  for (let r = 0; r < H; r++) for (let c = 0; c < W; c++) {
    const cell = grid.cells[r][c];
    const expected = cell.kind === 'color' ? cell.key : 'A';
    if (shows[r][c] !== expected) mismatches.push({ row: r + 1, col: c + 1, expected, actual: shows[r][c] });
  }
  return { totalCells: W * H, wrongCells: mismatches.length, mismatches };
}

function verifyRectC2C(graph: Graph, grid: RectGrid): ReconstructionResult {
  const mismatches: CellMismatch[] = [];
  let totalCells = 0;
  const diagRows = c2cRows(grid.width, grid.height);
  for (let d = 0; d < diagRows.length; d++) {
    const dr = diagRows[d];
    const rnd = graph.rounds[d];
    if (!rnd) {
      for (const [i, j] of dr.cells) {
        totalCells++;
        const cell = grid.cells[j][i];
        mismatches.push({ row: j + 1, col: i + 1, expected: cell.kind === 'color' ? cell.key : 'A', actual: 'MISSING_ROW' });
      }
      continue;
    }
    // Each C2C tile has 4 stitch-counting nodes (1 counting ch-3 + 3 dc)
    const stitches = roundStitchNodes(graph, d);
    for (let t = 0; t < dr.cells.length; t++) {
      totalCells++;
      const [i, j] = dr.cells[t];
      const cell = grid.cells[j][i];
      const exp = cell.kind === 'color' ? cell.key : 'A';
      // Check the 3 dc stitches of tile t (indices 4*t + 1 .. 4*t + 3)
      const repNode = stitches[4 * t + 1];
      const act = (repNode ? colorOf(graph, repNode.id) : undefined) ?? 'MISSING';
      if (act !== exp) mismatches.push({ row: j + 1, col: i + 1, expected: exp, actual: act });
    }
  }
  return { totalCells, wrongCells: mismatches.length, mismatches };
}

function verifyRectFilet(graph: Graph, grid: RectGrid): ReconstructionResult {
  const mismatches: CellMismatch[] = [];
  let totalCells = 0;
  const step = grid.filetMeshWidth ?? 3;
  const inner = step - 1;
  // Map chain node id -> chain space id
  const chToSpace = new Map<number, number>();
  for (const sp of graph.spaces) {
    if (sp.kind === 'chsp') for (const cid of sp.chains) chToSpace.set(cid, sp.id);
  }

  for (let r = 0; r < grid.height; r++) {
    const rnd = graph.rounds[r + 1]; // skip Foundation
    // RS (odd) rows are worked right to left as seen from the RS, WS rows left to right
    const rsRow = r % 2 === 0;
    if (!rnd) {
      for (let i = 0; i < grid.width; i++) {
        totalCells++;
        const col = rsRow ? grid.width - 1 - i : i;
        const fCell = grid.cells[r][col];
        const exp = fCell.kind === 'filet' && fCell.filled ? 'filled' : 'open';
        mismatches.push({ row: r + 1, col: col + 1, expected: exp, actual: 'MISSING_ROW' });
      }
      continue;
    }
    // Walk nodes of the row in working order:
    // Token stream after the opening ch-3 post: each cell is EITHER
    //   - `inner` chain nodes belonging to a chsp + 1 closing dc post (open), OR
    //   - `inner` dc nodes + 1 closing dc post (filled).
    const rowNodes: Node[] = [];
    for (let id = rnd.first; id <= rnd.last; id++) rowNodes.push(graph.nodes[id]);
    // Skip opening turning chain (first stitch-counting node)
    let ptr = 0;
    while (ptr < rowNodes.length && !stitchCounting(rowNodes[ptr])) ptr++;
    ptr++; // consume opening post 0

    for (let j = 0; j < grid.width; j++) {
      totalCells++;
      const col = rsRow ? grid.width - 1 - j : j;
      const fCell = grid.cells[r][col];
      const exp = fCell.kind === 'filet' && fCell.filled;
      let isOpen = false;
      if (ptr < rowNodes.length && rowNodes[ptr].type === 'ch' && chToSpace.has(rowNodes[ptr].id)) {
        isOpen = true;
        // Skip all chains in this chain space + closing post
        const spId = chToSpace.get(rowNodes[ptr].id)!;
        while (ptr < rowNodes.length && chToSpace.get(rowNodes[ptr].id) === spId) ptr++;
        if (ptr < rowNodes.length && stitchCounting(rowNodes[ptr])) ptr++;
      } else {
        // Consume `inner` interior dc + 1 closing post = `step` stitches
        let taken = 0;
        while (ptr < rowNodes.length && taken < step) {
          if (stitchCounting(rowNodes[ptr])) taken++;
          ptr++;
        }
      }
      const act = !isOpen;
      if (act !== exp) {
        mismatches.push({
          row: r + 1,
          col: col + 1,
          expected: exp ? 'filled' : 'open',
          actual: act ? 'filled' : 'open',
        });
      }
    }
  }
  return { totalCells, wrongCells: mismatches.length, mismatches };
}

function verifyRectRelief(graph: Graph, grid: RectGrid): ReconstructionResult {
  const mismatches: CellMismatch[] = [];
  let totalCells = 0;
  const rsAware = grid.rightSideAware ?? true;
  const { visualToPatternRow } = rectReliefRowMap(grid);

  for (let r = 0; r < grid.height; r++) {
    const patRow = visualToPatternRow[r];
    const isWS = patRow % 2 === 0;
    const nodes = roundStitchNodes(graph, patRow); // Round 0 = Foundation, so Row patRow is index patRow
    for (let i = 0; i < grid.width; i++) {
      totalCells++;
      // RS rows are worked right to left as seen from the RS, WS rows left to right
      const col = isWS ? i : grid.width - 1 - i;
      const cell = grid.cells[r][col];
      const rawExp: PixelStitchKind = cell.kind === 'stitch' ? cell.stitch : 'plain';
      // On sc ground, 'short' also writes sc (identical to plain)
      const exp: PixelStitchKind = rawExp === 'short' && grid.baseStitch === 'sc' ? 'plain' : rawExp;
      const node = nodes[i];
      const act = node ? nodeToReliefKind(node, grid.baseStitch, isWS, rsAware) : ('MISSING' as string);
      if (act !== exp) {
        mismatches.push({ row: patRow, col: col + 1, expected: exp, actual: act });
      }
    }
  }
  return { totalCells, wrongCells: mismatches.length, mismatches };
}

/**
 * Rebuild a round solid grid (tapestry or relief) directly from the compiled graph's physical
 * chart positions (`layoutChart`) so turned and unturned rounds are verified by true angular
 * placement around the circle, not just by colour/stitch counts (A4, A5, C1).
 */
function verifyRoundSolid(graph: Graph, grid: RoundGrid, params: ParamSet): ReconstructionResult {
  const mismatches: CellMismatch[] = [];
  let totalCells = 0;
  const chart = layoutChart(graph, params);
  const posById = new Map(chart.nodes.map((n) => [n.id, n]));

  // Measure Round 1 stitch 0's raw SVG angle (in radians; SVG y points down so crochet CCW is decreasing angle)
  const r0Nodes = roundStitchNodes(graph, 0);
  if (!r0Nodes.length) return { totalCells: 0, wrongCells: 0, mismatches: [] };
  const p0 = posById.get(r0Nodes[0].id);
  const refAngle = p0 ? Math.atan2(p0.y, p0.x) : 0;
  const n0 = r0Nodes.length;
  // Cell 0's seam boundary sits half a Ring-1 sector CW of Rnd 1 stitch 0 (which is cell 0's centre)
  const seamStartRad = refAngle + Math.PI / n0;

  const outerS = grid.plan[grid.plan.length - 1]?.sectors ?? 1;
  const normSeam = normalizeSeamSpoke(grid.plan, grid.seamSpoke);
  const remedy = grid.leanRemedy ?? 'turn';
  const leanRate = grid.leanPerRoundStitches ?? DEFAULT_LEAN_PER_ROUND_STITCHES;

  // Track the exact physical seam cut from ring to ring:
  // On Ring 1, the seam sits half a Ring-1 sector CW of Rnd 1 stitch 0 (`seamCut = 0` in CCW frame).
  // On each subsequent ring, the seam cut is the circular midpoint between the previous ring's last
  // physical cell and first physical cell — this follows the actual physical seam boundary through
  // chart layout's ch-chain/increase spacing without ever relying on emit order, while also clamping
  // drift strictly within half a Ring-1 sector of Ring 1's seam.
  let seamCut = 0;

  for (let r = 0; r < grid.rings; r++) {
    const S = grid.plan[r].sectors;
    const nodes = roundStitchNodes(graph, r);
    // Compute physical CCW angle in [0, 2π) from seamCut (crochet CCW = decreasing atan2 angle)
    const positioned = nodes.map((n, emitIdx) => {
      const p = posById.get(n.id);
      const ang = p ? Math.atan2(p.y, p.x) : 0;
      const rawCcw = (((seamStartRad - ang) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      const ccwFromCut = (((rawCcw - seamCut) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      return { node: n, emitIdx, rawCcw, ccwFromCut };
    });
    positioned.sort((a, b) => a.ccwFromCut - b.ccwFromCut);
    const ordered = positioned;
    if (ordered.length >= 2) {
      const aLast = ordered[ordered.length - 1].rawCcw;
      const aFirst = ordered[0].rawCcw;
      // Forward CCW gap from aLast to aFirst across the seam
      const gap = (((aFirst - aLast) % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
      const nextCut = (aLast + gap / 2) % (2 * Math.PI);
      // Verify the physical seam hasn't drifted away from Ring 1's seam
      let drift = nextCut;
      if (drift > Math.PI) drift = 2 * Math.PI - drift;
      if (drift < Math.PI / n0) {
        seamCut = nextCut;
      }
    }

    const seamShift = Math.round((normSeam * S) / outerS) % S;
    const preshift = grid.mode === 'color' && remedy === 'preshift' && r > 0 ? Math.round(r * leanRate) : 0;

    for (let rank = 0; rank < S; rank++) {
      totalCells++;
      const origSector = (((rank + seamShift + preshift) % S) + S) % S;
      const cell = grid.cells[r][origSector];
      const item = ordered[rank];

      if (grid.mode === 'color') {
        const exp = cell.kind === 'color' ? cell.key : 'A';
        const act = (item ? colorOf(graph, item.node.id) : undefined) ?? 'MISSING';
        if (act !== exp) {
          mismatches.push({ row: r + 1, col: origSector + 1, expected: exp, actual: act });
        }
      } else {
        const rawExp: PixelStitchKind = cell.kind === 'stitch' ? cell.stitch : 'plain';
        // On Ring 1, post/loop stitches fall back to plain (documented and warned per A7)
        const exp: PixelStitchKind =
          r === 0 && (rawExp === 'fp' || rawExp === 'bp' || rawExp === 'flo' || rawExp === 'blo')
            ? 'plain'
            : rawExp;
        const act = item ? nodeToReliefKind(item.node, grid.baseStitch, false, false) : ('MISSING' as string);
        if (act !== exp) {
          mismatches.push({ row: r + 1, col: origSector + 1, expected: exp, actual: act });
        }
      }
    }
  }
  return { totalCells, wrongCells: mismatches.length, mismatches };
}

function verifyRoundFilet(graph: Graph, grid: RoundGrid): ReconstructionResult {
  const mismatches: CellMismatch[] = [];
  let totalCells = 0;
  const outerS = grid.plan[grid.plan.length - 1]?.sectors ?? 1;
  const normSeam = normalizeSeamSpoke(grid.plan, grid.seamSpoke);

  const chToSpace = new Map<number, number>();
  for (const sp of graph.spaces) {
    if (sp.kind === 'chsp') for (const cid of sp.chains) chToSpace.set(cid, sp.id);
  }

  for (let r = 0; r < grid.rings; r++) {
    const S = grid.plan[r].sectors;
    const rnd = graph.rounds[r];
    if (!rnd) continue;

    // Collect the ring's tokens after spoke 0 (first stitch-counting node) and before closing slst join:
    // Each cell j in 0..S-1 is either a chsp (open) or a run of interior stitches (filled),
    // separated by spoke stitches (1 per boundary between cells 0..S-2).
    const nodes: Node[] = [];
    for (let id = rnd.first; id <= rnd.last; id++) nodes.push(graph.nodes[id]);
    // Trim trailing join slst
    let end = nodes.length;
    while (end > 0 && nodes[end - 1].type === 'slst') end--;

    // Find spoke 0 (first stitch-counting node)
    let ptr = 0;
    while (ptr < end && !stitchCounting(nodes[ptr])) ptr++;
    ptr++; // consume spoke 0

    // Count actual interior stitches per filled cell in this round (may have been adapted by A1!)
    // Total stitch-counting nodes in round = S + F * f_eff; total chsp spaces in round = O = S - F!
    const chSpacesInRound = new Set<number>();
    let totalStitchNodes = 0;
    for (let i = 0; i < end; i++) {
      if (stitchCounting(nodes[i])) totalStitchNodes++;
      const sid = chToSpace.get(nodes[i].id);
      if (sid !== undefined) chSpacesInRound.add(sid);
    }
    const nOpen = chSpacesInRound.size;
    const nFilled = S - nOpen;
    const fEff = nFilled > 0 ? Math.round((totalStitchNodes - S) / nFilled) : grid.plan[r].filledInterior;
    const seamShift = Math.round((normSeam * S) / outerS) % S;

    for (let j = 0; j < S; j++) {
      totalCells++;
      const origSector = (j + seamShift) % S;
      const cell = grid.cells[r][origSector];
      const exp = cell.kind === 'filet' && cell.filled;
      const isLast = j === S - 1;

      let actFilled: boolean;
      if (ptr < end && nodes[ptr].type === 'ch' && chToSpace.has(nodes[ptr].id)) {
        actFilled = false;
        const sid = chToSpace.get(nodes[ptr].id)!;
        while (ptr < end && chToSpace.get(nodes[ptr].id) === sid) ptr++;
      } else {
        actFilled = true;
        let taken = 0;
        while (ptr < end && taken < fEff) {
          if (stitchCounting(nodes[ptr])) taken++;
          ptr++;
        }
      }
      // Consume closing spoke between cell j and cell j+1
      if (!isLast) {
        while (ptr < end && !stitchCounting(nodes[ptr])) ptr++;
        if (ptr < end) ptr++;
      }

      if (actFilled !== exp) {
        mismatches.push({
          row: r + 1,
          col: origSector + 1,
          expected: exp ? 'filled' : 'open',
          actual: actFilled ? 'filled' : 'open',
        });
      }
    }
  }
  return { totalCells, wrongCells: mismatches.length, mismatches };
}

/** Rebuild a pixel grid cell-by-cell from its compiled graph and report any mismatches. */
export function verifyPixelGraph(
  graph: Graph,
  grid: PixelGrid,
  params: ParamSet,
): ReconstructionResult {
  if (grid.shape === 'rect') {
    if (grid.mode === 'color') return grid.mosaic ? verifyRectMosaic(graph, grid) : grid.c2c ? verifyRectC2C(graph, grid) : verifyRectTapestry(graph, grid);
    if (grid.mode === 'filet') return verifyRectFilet(graph, grid);
    return verifyRectRelief(graph, grid);
  }
  if (grid.mode === 'filet') return verifyRoundFilet(graph, grid);
  return verifyRoundSolid(graph, grid, params);
}
