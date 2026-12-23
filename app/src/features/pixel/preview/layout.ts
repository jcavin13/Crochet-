/**
 * Where every stitch of a pixel design lies in the finished piece, for the yarn preview.
 *
 * Pure geometry from the stitch sizes and the row / round structure: no simulation. Millimetres,
 * y up. Flat pieces start at the bottom-left corner, round pieces have their centre at (0, 0), and
 * everything is seen from the right side, as on the grid.
 *
 *  · Overlay mosaic: every row shows its front; a drop-down dc stands two rows tall in front of the
 *    row between, its foot in the front loop two rows below.
 *  · Flat rows: odd rows show the front of the stitches, even rows (worked back) their back.
 *  · Solid rounds: the stitches of a round stand evenly round the circle, over the stitches they are
 *    worked into on average. The increases make that place drift from round to round, so the picture
 *    turns a little against the grid (principles.md 4.4); `driftCells` says how much.
 *  · Filet rounds: the spokes stand over each other, so there is no drift.
 */
import { colorOf, stitchCounting, type Graph, type Node, type Pattern, type StitchType } from '@/core/graph';
import {
  isDropStitch,
  mosaicRowKey,
  normalizeSeamSpoke,
  rectCellSizeMm,
  rectReliefRowMap,
  type PixelGrid,
  type PixelStitchKind,
  type RectGrid,
  type RoundGrid,
  type RoundRingPlan,
} from '@/core/pixel';
import { computeSolidRoundRegistration, rsColumn } from '@/core/pixel/writers';
import { stitchParam, type ParamSet } from '@/core/params';

const TAU = 2 * Math.PI;

export type ArtKind = 'chain' | 'post' | 'bobble' | 'popcorn' | 'puff' | 'tile';

/** One way of drawing a stitch: stitches with the same art share one picture. */
export interface StitchArt {
  kind: ArtKind;
  /** yarn-overs lying round the post */
  wraps: number;
  /** as worked: 0 both loops, 1 front loop, 2 back loop, 3 front post, 4 back post */
  loop: 0 | 1 | 2 | 3 | 4;
  /** the side the maker had facing is the side we look at */
  front: boolean;
  /** distance to the next stitch of the row, mm */
  pitch: number;
  /** height it is drawn, and its own height, mm */
  height: number;
  own: number;
  /** a bulge with another one beside it: they press each other narrow */
  crowded?: boolean;
  /** the first or last stitch of a flat row: no thread comes over to it, or runs on from it */
  edge?: 'first' | 'last';
}

export interface PlacedStitch {
  /** top of the stitch, mm */
  x: number;
  y: number;
  /** turn of the stitch, radians, counter-clockwise; 0 stands upright */
  turn: number;
  /** how far its foot lies to its right, mm */
  foot: number;
  /** sideways stretch of the picture */
  stretch: number;
  art: number;
  color: string;
  /** drawing order: higher is nearer to the viewer */
  order: number;
}

export interface YarnLayout {
  arts: StitchArt[];
  stitches: PlacedStitch[];
  /** extent, mm */
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** the most any round is turned against the grid, in stitches of that round (solid rounds; else 0) */
  driftCells: number;
}

export interface LayoutInput {
  grid: PixelGrid;
  params: ParamSet;
  /** the written pattern: solid rounds take their stitches from it */
  pattern?: Pattern;
  /** filet rounds as written (chains and stitches per space) */
  effectivePlan?: readonly RoundRingPlan[];
  /** yarn of a pattern that names no colours */
  plain: string;
}

const BULGES = new Set<string>(['bobble', 'popcorn', 'puff']);
const WRAPS: Record<string, number> = { sc: 0, hdc: 1, dc: 1, tr: 2 };

/** Stitches with the same key look the same. */
export const artKey = (a: StitchArt) =>
  `${a.kind}|${a.wraps}|${a.loop}|${a.front ? 1 : 0}|${a.pitch.toFixed(3)}|${a.height.toFixed(3)}|${a.own.toFixed(3)}|${a.crowded ? 1 : 0}|${a.edge ?? ''}`;

const edgeOf = (nth: number, last: number): StitchArt['edge'] => (nth === 0 ? 'first' : nth === last ? 'last' : undefined);

class Builder {
  arts: StitchArt[] = [];
  stitches: PlacedStitch[] = [];
  private ids = new Map<string, number>();
  constructor(private params: ParamSet) {}

  art(a: StitchArt): number {
    const key = artKey(a);
    let id = this.ids.get(key);
    if (id === undefined) {
      id = this.arts.length;
      this.arts.push(a);
      this.ids.set(key, id);
    }
    return id;
  }
  own(type: StitchType): number {
    return stitchParam(this.params, type).height;
  }
  put(s: Partial<PlacedStitch> & Pick<PlacedStitch, 'x' | 'y' | 'art' | 'color' | 'order'>) {
    this.stitches.push({ turn: 0, foot: 0, stretch: 1, ...s });
  }
  /** A turning chain that counts as a stitch: `n` chains standing on each other. */
  tower(n: number, x: number, y: number, height: number, turn: number, color: string, order: number, front: boolean) {
    const step = height / n;
    const art = this.art({ kind: 'chain', wraps: 0, loop: 0, front, pitch: step, height: step, own: step });
    for (let j = 0; j < n; j++) {
      const down = height - (j + 0.5) * step;
      this.put({ x: x + down * Math.sin(turn), y: y - down * Math.cos(turn), turn: turn + (front ? -Math.PI / 2 : Math.PI / 2), art, color, order });
    }
  }
  done(margin: number, box: [number, number, number, number], driftCells = 0): YarnLayout {
    this.stitches.sort((a, b) => a.order - b.order);
    return { arts: this.arts, stitches: this.stitches, x0: box[0] - margin, y0: box[1] - margin, x1: box[2] + margin, y1: box[3] + margin, driftCells };
  }
}

/** Drawing order inside the piece: a stitch lying behind the row below, one on it, one standing out. */
const orderOf = (row: number, step: number, art: StitchArt) => {
  const shownFront = art.loop === 0 ? 0 : (art.loop === 3 || art.loop === 1 ? 1 : -1) * (art.front ? 1 : -1);
  const bulge = BULGES.has(art.kind);
  return row + (bulge ? 1.5 : shownFront < 0 ? -1.5 : 0) + step * 1e-4;
};

/** How a relief stitch is made (type and loop) as worked on that side. */
function reliefArt(kind: PixelStitchKind, base: StitchType, flip: boolean): Pick<StitchArt, 'kind' | 'loop'> & { type: StitchType } {
  switch (kind) {
    case 'fp': return { kind: 'post', loop: flip ? 4 : 3, type: base };
    case 'bp': return { kind: 'post', loop: flip ? 3 : 4, type: base };
    case 'flo': return { kind: 'post', loop: flip ? 2 : 1, type: base };
    case 'blo': return { kind: 'post', loop: flip ? 1 : 2, type: base };
    case 'bobble': return { kind: 'bobble', loop: 0, type: 'dc' };
    case 'popcorn': return { kind: 'popcorn', loop: 0, type: 'popcorn' };
    case 'puff': return { kind: 'puff', loop: 0, type: 'puff' };
    case 'short': return { kind: 'post', loop: 0, type: 'sc' };
    case 'tall': return { kind: 'post', loop: 0, type: base === 'dc' ? 'tr' : 'dc' };
    default: return { kind: 'post', loop: 0, type: base };
  }
}

function colourLookup(grid: PixelGrid, plain: string): (key: string | undefined) => string {
  const map = new Map(grid.palette.map((p) => [p.key, p.hex]));
  return (key) => (key === undefined ? plain : map.get(key) ?? plain);
}

/* ------------------------------------------------------------------ flat pieces */

function flatLayout(grid: RectGrid, params: ParamSet, plain: string): YarnLayout {
  const b = new Builder(params);
  const hex = colourLookup(grid, plain);
  const W = grid.width;
  const H = grid.height;
  const cell = rectCellSizeMm(grid, params);
  const firstKey = grid.palette[0]?.key;
  const keyAt = (r: number, c: number) => {
    const v = grid.cells[r][c];
    return v.kind === 'color' ? v.key : firstKey;
  };

  if (grid.mode === 'color' && grid.c2c) {
    // each tile: ch 3 and 3 dc side by side. Odd rows stand upright, even rows lie on their side
    // (their foot on the tile to the left), because they are worked into the side of the last row's tiles
    const side = cell.widthMm;
    const up = b.art({ kind: 'tile', wraps: 1, loop: 0, front: true, pitch: side, height: side, own: side });
    const across = b.art({ kind: 'tile', wraps: 1, loop: 0, front: false, pitch: side, height: side, own: side });
    for (let j = 0; j < H; j++) {
      for (let i = 0; i < W; i++) {
        const odd = (i + j) % 2 === 0;
        b.put({
          x: odd ? (i + 0.5) * side : (i + 1) * side,
          y: odd ? (j + 1) * side : (j + 0.5) * side,
          turn: odd ? 0 : -Math.PI / 2,
          art: odd ? up : across,
          color: hex(keyAt(j, i)),
          order: i + j,
        });
      }
    }
    return b.done(0.2 * side, [0, 0, W * side, H * side]);
  }

  const dc = stitchParam(params, 'dc');
  const ch = stitchParam(params, 'ch');
  const foundation = (n: number, pitch: number, x: number, color: string) => {
    const art = b.art({ kind: 'chain', wraps: 0, loop: 0, front: true, pitch, height: ch.height, own: ch.height });
    for (let i = 0; i < n; i++) b.put({ x: x + i * pitch, y: 0, art, color, order: -1 });
  };

  if (grid.mode === 'filet') {
    const step = grid.filetMeshWidth ?? 3;
    const pitch = cell.widthMm / step;
    const h = cell.heightMm;
    const left = 0.5 * dc.width;
    foundation(step * W + 1, pitch, left, plain);
    for (let r = 0; r < H; r++) {
      const front = r % 2 === 0;
      const post = b.art({ kind: 'post', wraps: WRAPS.dc, loop: 0, front, pitch, height: h, own: h });
      const closing = b.art({ kind: 'post', wraps: WRAPS.dc, loop: 0, front, pitch, height: h, own: h, edge: 'last' });
      const chain = b.art({ kind: 'chain', wraps: 0, loop: 0, front, pitch, height: ch.height, own: ch.height });
      const y = (r + 1) * h;
      const last = step * W;
      for (let p = 0; p <= last; p++) {
        const x = left + p * pitch;
        const nth = front ? last - p : p;
        const v = p % step === 0 ? undefined : grid.cells[r][Math.floor(p / step)];
        // the row's first post is its turning chain
        if (nth === 0) b.tower(3, x, y, h, 0, plain, r, front);
        else b.put({ x, y, art: v?.kind === 'filet' && !v.filled ? chain : nth === last ? closing : post, color: plain, order: r + nth * 1e-4 });
      }
    }
    return b.done(0.6 * dc.width, [0, 0, W * cell.widthMm + dc.width, H * h]);
  }

  const base = grid.baseStitch;
  const st = stitchParam(params, base);
  const w = st.width;
  const h = st.height;
  if (grid.mosaic) {
    const own = (r: number) => hex(mosaicRowKey(grid.palette, r));
    foundation(W, w, 0.5 * w, own(0));
    for (let r = 0; r < H; r++) {
      for (let i = 0; i < W; i++) {
        const c = W - 1 - i;
        const drop = isDropStitch(grid, r, c);
        const edge = i === 0 || i === W - 1;
        // a back-loop row stands behind the top of the row below; the edges (both loops) go over it,
        // and the long stitches lie in front of everything they pass
        const layer = drop ? 2 * H + r : edge ? H + r : -r;
        const art: StitchArt = { kind: 'post', wraps: drop ? WRAPS.dc : 0, loop: drop ? 1 : edge || r === 0 ? 0 : 2, front: true, pitch: w, height: drop ? 2 * h : h, own: drop ? dc.height : h, edge: edgeOf(i, W - 1) };
        b.put({ x: (c + 0.5) * w, y: (r + 1) * h, art: b.art(art), color: own(r), order: layer + i * 1e-4 });
      }
    }
    return b.done(0.6 * w, [0, 0, W * w, H * h]);
  }
  if (grid.mode === 'color') {
    foundation(W, w, 0.5 * w, hex(keyAt(0, W - 1)));
    for (let r = 0; r < H; r++) {
      const front = r % 2 === 0;
      const post: StitchArt = { kind: 'post', wraps: WRAPS[base], loop: 0, front, pitch: w, height: h, own: h };
      for (let i = 0; i < W; i++) {
        const c = rsColumn(front, i, W);
        const color = hex(keyAt(r, c));
        const x = (c + 0.5) * w;
        const y = (r + 1) * h;
        if (i === 0 && base === 'dc') b.tower(3, x, y, h, 0, color, r, front);
        else b.put({ x, y, art: b.art({ ...post, edge: edgeOf(i, W - 1) }), color, order: orderOf(r, i, post) });
      }
    }
    return b.done(0.6 * w, [0, 0, W * w, H * h]);
  }

  // relief: one yarn; a plain first row where the pattern has one, and a plain row back per square
  const { hasSetupRow, visualToPatternRow } = rectReliefRowMap(grid);
  const rows: (number | null)[] = [];
  if (hasSetupRow) rows.push(null);
  visualToPatternRow.forEach((n, r) => {
    while (rows.length < n - 1) rows.push(null);
    rows[n - 1] = r;
  });
  if ((grid.reliefRowsPerCell ?? (base === 'sc' ? 2 : 1)) === 2) rows.push(null);
  foundation(W, w, 0.5 * w, plain);
  rows.forEach((gridRow, r) => {
    const bulgeAt = (c: number) => { const v = gridRow === null ? undefined : grid.cells[gridRow][c]; return v?.kind === 'stitch' && BULGES.has(v.stitch); };
    const front = r % 2 === 0;
    for (let i = 0; i < W; i++) {
      const c = rsColumn(front, i, W);
      const v = gridRow === null ? undefined : grid.cells[gridRow][c];
      const m = reliefArt(v?.kind === 'stitch' ? v.stitch : 'plain', base, !front && (grid.rightSideAware ?? true));
      const art: StitchArt = { kind: m.kind, wraps: WRAPS[m.type] ?? 1, loop: m.loop, front, pitch: w, height: h, own: b.own(m.type), crowded: bulgeAt(c) && (bulgeAt(c - 1) || bulgeAt(c + 1)), edge: edgeOf(i, W - 1) };
      b.put({ x: (c + 0.5) * w, y: (r + 1) * h, art: b.art(art), color: plain, order: orderOf(r, i, art) });
    }
  });
  return b.done(0.6 * w, [0, 0, W * w, rows.length * h]);
}

/* ------------------------------------------------------------------ round pieces */

/** Top of a stitch at `turns` of a circle (counter-clockwise from the right), and which way it stands. */
const onCircle = (radius: number, turns: number) => ({
  x: radius * Math.cos(TAU * turns),
  y: radius * Math.sin(TAU * turns),
  turn: TAU * turns - Math.PI / 2,
});

export interface SolidRound {
  nodes: Node[];
  /** place of each stitch, in turns counter-clockwise from the join */
  at: number[];
  /** place of the stitch it is worked into */
  into: number[];
  front: boolean;
}

/**
 * The stitches of solid rounds as they settle: evenly round the circle, each round turned so that
 * its stitches stand over the ones they are worked into on average.
 */
export function settleRounds(graph: Graph, rings: number): SolidRound[] {
  const out: SolidRound[] = [];
  let front = true;
  for (let r = 0; r < rings; r++) {
    const rd = graph.rounds[r];
    const nodes: Node[] = [];
    for (let id = rd.first; id <= rd.last; id++) if (stitchCounting(graph.nodes[id])) nodes.push(graph.nodes[id]);
    const N = nodes.length;
    if (r === 0) {
      const at = nodes.map((_, i) => (i + 0.5) / N);
      out.push({ nodes, at, into: at, front });
      continue;
    }
    if (rd.turned) front = !front;
    const dir = front ? 1 : -1;
    const prev = out[r - 1];
    const place = new Map(prev.nodes.map((n, i) => [n.id, prev.at[i]]));
    const parent = nodes.map((n) => {
      const a = n.into[0];
      return a && 'node' in a ? place.get(a.node) : undefined;
    });
    // follow the round without jumping where the circle closes
    const into: number[] = [];
    let last = parent.find((p) => p !== undefined) ?? 0;
    for (const p of parent) {
      if (p !== undefined) last += ((((p - last + 0.5) % 1) + 1) % 1) - 0.5;
      into.push(last);
    }
    let start = 0;
    for (let i = 0; i < N; i++) start += (into[i] - (dir * i) / N) / N;
    out.push({ nodes, at: nodes.map((_, i) => start + (dir * i) / N), into, front });
  }
  return out;
}

/** How far each round is turned against its place on the grid, in stitches of that round. */
export function roundDrift(rounds: readonly SolidRound[], grid: RoundGrid): number[] {
  const turned = grid.mode === 'color' && (grid.leanRemedy ?? 'turn') === 'turn';
  const { emittedToCell } = computeSolidRoundRegistration(grid.plan, turned);
  return rounds.map(({ at }, r) => {
    // a stitch belongs in the middle of its cell; all stitches of a round are off by the same amount
    const N = at.length;
    const off = at[0] * N - (emittedToCell[r][0] + 0.5);
    return off - N * Math.round(off / N);
  });
}

function nodeArt(n: Node): Pick<StitchArt, 'kind' | 'loop'> & { type: StitchType } {
  if (n.tag === 'cluster') return { kind: 'bobble', loop: 0, type: 'dc' };
  if (n.type === 'popcorn' || n.type === 'puff') return { kind: n.type, loop: 0, type: n.type };
  const loop = n.loop === 'flo' ? 1 : n.loop === 'blo' ? 2 : n.loop === 'fp' ? 3 : n.loop === 'bp' ? 4 : 0;
  return { kind: 'post', loop, type: n.type };
}

function roundLayout(grid: RoundGrid, input: LayoutInput): YarnLayout {
  const { params, plain, pattern } = input;
  const b = new Builder(params);
  const hex = colourLookup(grid, plain);
  const plan = input.effectivePlan ?? grid.plan;
  const outer = plan[plan.length - 1];
  const seam = outer ? normalizeSeamSpoke(grid.plan, grid.seamSpoke) / outer.sectors : 0;
  const scSize = stitchParam(params, 'sc');
  let edge = outer?.radiusMm ?? 0;
  let drift = 0;
  /** stitches differ a little in width from round to round: one picture for sizes that are close */
  const fit = (arc: number, unit: number) => {
    const q = 0.08 * unit;
    const pitch = Math.max(q, Math.round(arc / q) * q);
    return { pitch, stretch: arc / pitch };
  };

  if (grid.mode === 'filet') {
    const st = grid.baseStitch === 'hdc' ? 'hdc' : 'dc';
    const w = stitchParam(params, st).width;
    const chH = stitchParam(params, 'ch').height;
    grid.cells.forEach((row, r) => {
      const p = plan[r];
      const color = hex(grid.ringColors?.[r]);
      const h = p.radiusMm - (r ? plan[r - 1].radiusMm : 0);
      const first = Math.round(seam * p.sectors) % p.sectors;
      row.forEach((v, j) => {
        const filled = v.kind === 'filet' && v.filled;
        const inner = filled ? p.filledInterior : p.openChains;
        const step = 1 / p.sectors / (inner + 1);
        const { pitch, stretch } = fit(TAU * p.radiusMm * step, w);
        const nth = (j - first + p.sectors) % p.sectors;
        const spoke = onCircle(p.radiusMm, j / p.sectors);
        const post = b.art({ kind: 'post', wraps: WRAPS[st], loop: 0, front: true, pitch, height: h, own: h });
        // the first post of a round is its turning chain
        if (nth === 0) b.tower(st === 'dc' ? 3 : 2, spoke.x, spoke.y, h, spoke.turn, color, r, true);
        else b.put({ ...spoke, art: post, stretch, color, order: r + nth * 1e-3 });
        const art = filled ? post : b.art({ kind: 'chain', wraps: 0, loop: 0, front: true, pitch, height: chH, own: chH });
        for (let k = 1; k <= inner; k++) b.put({ ...onCircle(p.radiusMm, j / p.sectors + k * step), art, stretch, color, order: r + nth * 1e-3 + k * 1e-5 });
      });
    });
    const rim = grid.finishingRound ? pattern?.graph.rounds[grid.rings] : undefined;
    if (rim && pattern) {
      const nodes: Node[] = [];
      for (let id = rim.first; id <= rim.last; id++) if (stitchCounting(pattern.graph.nodes[id])) nodes.push(pattern.graph.nodes[id]);
      edge += scSize.height;
      const { pitch, stretch } = fit((TAU * edge) / nodes.length, scSize.width);
      const art = b.art({ kind: 'post', wraps: 0, loop: 0, front: true, pitch, height: scSize.height, own: scSize.height });
      const color = hex(grid.ringColors?.[grid.rings - 1]);
      nodes.forEach((_, i) => b.put({ ...onCircle(edge, seam + i / nodes.length), art, stretch, color, order: grid.rings + i * 1e-4 }));
    }
  } else if (pattern) {
    const rounds = settleRounds(pattern.graph, grid.rings);
    for (const d of roundDrift(rounds, grid)) if (Math.abs(d) > Math.abs(drift)) drift = d;
    rounds.forEach(({ nodes, at, into, front }, r) => {
      const R = plan[r].radiusMm;
      const inside = r ? plan[r - 1].radiusMm : 0;
      const h = R - inside;
      const N = nodes.length;
      const bulgeAt = (i: number) => BULGES.has(nodeArt(nodes[(i + N) % N]).kind);
      nodes.forEach((n, i) => {
        const m = nodeArt(n);
        const own = b.own(m.type);
        const { pitch, stretch } = fit((TAU * R) / nodes.length, stitchParam(params, grid.baseStitch).width);
        const art: StitchArt = { kind: m.kind, wraps: WRAPS[m.type] ?? 1, loop: m.loop, front, pitch, height: h, own, crowded: bulgeAt(i) && (bulgeAt(i - 1) || bulgeAt(i + 1)) };
        b.put({
          ...onCircle(R, seam + at[i]),
          // its foot is on the stitch it is worked into (counter-clockwise is to its left)
          foot: r ? -TAU * (into[i] - at[i]) * inside : 0,
          art: b.art(art),
          stretch,
          color: hex(grid.mode === 'color' ? colorOf(pattern.graph, n.id) : undefined),
          order: orderOf(r, i, art),
        });
      });
    });
  }
  return b.done(0.6 * scSize.width, [-edge, -edge, edge, edge], drift);
}

/** Lay out the stitches of a pixel design. */
export function yarnLayout(input: LayoutInput): YarnLayout {
  return input.grid.shape === 'rect' ? flatLayout(input.grid, input.params, input.plain) : roundLayout(input.grid, input);
}

/** Height of a cell against its width (1: square), for flat pieces. */
export function flatStretch(grid: RectGrid, params: ParamSet): number {
  const c = rectCellSizeMm(grid, params);
  return c.heightMm / c.widthMm;
}
