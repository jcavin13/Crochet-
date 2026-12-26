/**
 * Tilings as data + geometry. Each tiling names its slot kinds (which shape goes where), builds
 * slot outlines from the motifs' side length, and lets the generic analysis in geometry.ts find
 * which sides meet and the free boundary. Units: mm, y down.
 *
 * `s` is the side length of the tiling's polygons (all kinds of one tiling share it — that is
 * what makes them tile); for circle tilings it is the diameter. Pieces cut by a straight edge
 * (half hexagons, setting triangles, quarter squares) become part slots: kind `<base>/half`,
 * `<base>/quarter` or `<base>/part`.
 */
import type { MotifShapeKind } from '../types';
import { SIDES_OF } from '../types';
import { apothemOf, area, centroid, circumR, clipBox, inPoly, normalise, regPoly, type Pt } from './geometry';

export type TilingId =
  | 'square-grid' | 'square-diamond' | 'square-brick'
  | 'hex-pointy' | 'hex-flat'
  | 'triangle-grid'
  | 'oct-square' | 'trihex' | 'rhombitrihex'
  | 'circle-square' | 'circle-hex'
  | 'strip' | 'bunting' | 'ring' | 'rows';

export type RegionKind = 'rect' | 'size' | 'hex' | 'diamond';

export type Region =
  | { kind: 'rect'; cols: number; rows: number }
  | { kind: 'size'; widthCm: number; heightCm: number }
  | { kind: 'hex'; n: number }
  | { kind: 'diamond'; n: number };

export interface RowDef { count: number; /** offset in half motifs */ offset: number }

export interface TilingOptions {
  /** Fill jagged edges with part motifs (half hexagons, setting triangles…). */
  straighten?: boolean;
  /** Circle tilings: small filler circles in the gaps. */
  fillers?: boolean;
  /**
   * Circle tilings (issue M14): 'picots' joins every circle contact — circle to circle and filler to
   * circle — at the picots that face each other (`joining picot a to picot b of P`, spec/project.md
   * 4) when both designs end in a picot edge (generator 3), with each circle turned so its picots
   * face its contacts; with `fillers`, circle-hex also gets a small filler in each triangular gap.
   * Absent: as before (touch points every 30°; the square packing's 45° filler contacts in words;
   * no fillers in hex packing), so saved layouts compile to the same text.
   */
  fillerJoins?: 'picots';
  /** Bunting: gap between pennants, mm. */
  gapMm?: number;
  /** 'rows' tiling: count and offset of each row. */
  rowDefs?: RowDef[];
}

export type PieceShape = MotifShapeKind | 'any';

export interface SlotKindDef {
  id: string;
  label: string;
  /** 'any': the shape of the design assigned to the main kind (strips, rings, bunting, rows) */
  shape: PieceShape;
  role: 'main' | 'filler' | 'part';
  /** part kinds: the kind whose design they are cut from */
  partOf?: string;
  part?: 'half' | 'quarter' | 'part';
}

export interface TilingDef {
  id: TilingId;
  name: string;
  family: 'square' | 'hexagon' | 'triangle' | 'octagon' | 'circle' | 'mixed' | 'line';
  blurb: string;
  kinds: SlotKindDef[];
  regions: RegionKind[];
  /** label of the straighten option, when the tiling has jagged edges that part motifs can fill */
  straighten?: string;
  /** default for `straighten` */
  straightenDefault?: boolean;
  fillersOption?: string;
  /** what joins where, in words */
  joinNote: string;
  /** circles: joined at touch points only */
  pointJoins?: boolean;
  /** an extra seam closes the strip into a loop */
  wrap?: boolean;
}

export const TILINGS: TilingDef[] = [
  { id: 'square-grid', name: 'Square grid', family: 'square', blurb: 'Squares in rows and columns — the classic granny blanket.', kinds: [{ id: 'A', label: 'Squares', shape: 'square', role: 'main' }], regions: ['rect', 'size'], joinNote: 'Every inner side meets one neighbour; four corners meet at each inner point.' },
  { id: 'square-diamond', name: 'Squares on point', family: 'square', blurb: 'Squares turned 45° (diamonds), with half-square setting triangles along the edges and quarter squares in the corners.', kinds: [{ id: 'A', label: 'Squares (on point)', shape: 'square', role: 'main' }], regions: ['rect', 'size'], straighten: 'Setting triangles and corner quarters for straight edges', straightenDefault: true, joinNote: 'Diamonds meet side to side; the setting triangles fill the zigzag edge.' },
  { id: 'square-brick', name: 'Offset squares (brick)', family: 'square', blurb: 'Every other row shifted by half a square, like brickwork.', kinds: [{ id: 'A', label: 'Squares', shape: 'square', role: 'main' }], regions: ['rect', 'size'], straighten: 'Half squares at the ends of the shifted rows', straightenDefault: true, joinNote: 'Top and bottom sides meet two neighbours, half a side each; side seams stagger.' },
  { id: 'hex-pointy', name: 'Honeycomb (pointy top)', family: 'hexagon', blurb: 'Hexagons in offset rows, points up: jagged top and bottom edges.', kinds: [{ id: 'A', label: 'Hexagons', shape: 'hexagon', role: 'main' }], regions: ['rect', 'size', 'hex', 'diamond'], straighten: 'Half hexagons to straighten the sides', joinNote: 'Each inner hexagon meets six neighbours; three corners meet at each inner point.' },
  { id: 'hex-flat', name: 'Honeycomb (flat top)', family: 'hexagon', blurb: 'Hexagons in offset columns, flat side up: jagged left and right edges.', kinds: [{ id: 'A', label: 'Hexagons', shape: 'hexagon', role: 'main' }], regions: ['rect', 'size', 'hex', 'diamond'], straighten: 'Half hexagons to straighten the top and bottom', joinNote: 'Each inner hexagon meets six neighbours; three corners meet at each inner point.' },
  { id: 'triangle-grid', name: 'Triangles', family: 'triangle', blurb: 'Equilateral triangles, alternately point up and point down. One row is a strip; a hexagon region is made of six big triangles.', kinds: [{ id: 'A', label: 'Triangles', shape: 'triangle', role: 'main' }], regions: ['rect', 'size', 'hex', 'diamond'], straighten: 'Half triangles at the row ends', joinNote: 'Each inner triangle meets three neighbours; six corners meet at each inner point (bulky — choose a flat join).' },
  { id: 'oct-square', name: 'Octagons + squares (4.8.8)', family: 'mixed', blurb: 'Octagons in a grid with small squares on point filling the gaps.', kinds: [{ id: 'O', label: 'Octagons', shape: 'octagon', role: 'main' }, { id: 'S', label: 'Small squares', shape: 'square', role: 'filler' }], regions: ['rect', 'size'], straighten: 'Half and quarter squares along the edges', straightenDefault: true, joinNote: 'Octagons meet octagons on four sides and small squares on the other four; the small square side must equal the octagon side.' },
  { id: 'trihex', name: 'Hexagons + triangles (3.6.3.6)', family: 'mixed', blurb: 'Hexagons touching point to point, triangles in the gaps (a star-and-hexagon "kagome" look).', kinds: [{ id: 'H', label: 'Hexagons', shape: 'hexagon', role: 'main' }, { id: 'T', label: 'Triangles', shape: 'triangle', role: 'filler' }], regions: ['rect', 'size'], joinNote: 'Every hexagon side meets a triangle; hexagons never meet each other along a side.' },
  { id: 'rhombitrihex', name: 'Hexagons + squares + triangles (3.4.6.4)', family: 'mixed', blurb: 'Hexagons separated by squares, with small triangles where three squares meet.', kinds: [{ id: 'H', label: 'Hexagons', shape: 'hexagon', role: 'main' }, { id: 'S', label: 'Squares', shape: 'square', role: 'filler' }, { id: 'T', label: 'Triangles', shape: 'triangle', role: 'filler' }], regions: ['rect', 'size'], joinNote: 'Hexagons meet squares only; squares meet hexagons and triangles. All three need the same side length.' },
  { id: 'circle-square', name: 'Circles (square packing)', family: 'circle', blurb: 'Circles in rows and columns, joined where they touch; star-shaped gaps between.', kinds: [{ id: 'C', label: 'Circles', shape: 'circle', role: 'main' }, { id: 'F', label: 'Gap fillers', shape: 'circle', role: 'filler' }], regions: ['rect', 'size'], fillersOption: 'Small circles in the gaps (0.41 × the diameter)', pointJoins: true, joinNote: 'Circles touch at four points each: joined at the touch points only. The gaps stay open unless filled.' },
  { id: 'circle-hex', name: 'Circles (hex packing)', family: 'circle', blurb: 'Circles in offset rows, each touching six; small triangular gaps.', kinds: [{ id: 'C', label: 'Circles', shape: 'circle', role: 'main' }, { id: 'F', label: 'Gap fillers', shape: 'circle', role: 'filler' }], regions: ['rect', 'size'], fillersOption: 'Tiny circles in the triangular gaps (0.15 × the diameter; with joins at picots only)', pointJoins: true, joinNote: 'Circles touch at six points: joined at the touch points only. The gaps (about 9 % of the area) are too small for most filler motifs and stay open, unless the circles join at picots and tiny picot fillers are chosen.' },
  { id: 'strip', name: 'Strip', family: 'line', blurb: 'One to three motifs wide and N long: a scarf, table runner or tote panel.', kinds: [{ id: 'A', label: 'Motifs', shape: 'any', role: 'main' }], regions: ['rect', 'size'], joinNote: 'Motifs joined end to end (and side to side when more than one wide).' },
  { id: 'bunting', name: 'Bunting / garland', family: 'line', blurb: 'Pennants hanging from a chain cord with a gap between them.', kinds: [{ id: 'A', label: 'Pennants', shape: 'any', role: 'main' }], regions: ['rect'], joinNote: 'The motifs do not touch: each hangs from a chain cord worked across its top edge.' },
  { id: 'ring', name: 'Ring / cowl', family: 'line', blurb: 'A strip whose last motif joins back to the first: a cowl, headband or cushion band.', kinds: [{ id: 'A', label: 'Motifs', shape: 'any', role: 'main' }], regions: ['rect'], wrap: true, joinNote: 'Like a strip, plus one closing seam from the last motif back to the first (drawn opened out).' },
  { id: 'rows', name: 'Free rows', family: 'line', blurb: 'Your own rows: how many motifs in each and how far each row is shifted (in half motifs).', kinds: [{ id: 'A', label: 'Motifs', shape: 'any', role: 'main' }], regions: ['rect'], joinNote: 'Sides that meet are found from the geometry; shifted rows meet half a side at a time.' },
];

export const TILING_BY_ID = Object.fromEntries(TILINGS.map((t) => [t.id, t])) as Record<TilingId, TilingDef>;

/* ------------------------------------------------------------------ raw pieces */

export interface RawPiece {
  kind: string;
  shape: MotifShapeKind;
  /** centre of the FULL motif, mm */
  cx: number; cy: number;
  /** first vertex angle, degrees (polygons) */
  a0: number;
  /** polygons: side; circles: radius */
  size: number;
  row: number; col: number;
  key: string;
  /** clip box (straightened edges) */
  clip?: [number, number, number, number];
}

export interface BuildCtx {
  s: number;
  /** shape of the main kind (for 'any' tilings) */
  shape: MotifShapeKind;
  region: Exclude<Region, { kind: 'size' }>;
  opts: TilingOptions;
}

const SQ3 = Math.sqrt(3);
const SQ2 = Math.SQRT2;
const piece = (kind: string, shape: MotifShapeKind, size: number, cx: number, cy: number, a0: number, col: number, row: number, clip?: RawPiece['clip']): RawPiece =>
  ({ kind, shape, size, cx, cy, a0, col, row, key: `${kind}:${col}:${row}`, clip });

/** Canonical first-vertex angle of the glyph (a flat side at the bottom). */
export const baseAngle = (n: number) => 90 + 180 / n;

function rectOf(r: BuildCtx['region']): { cols: number; rows: number } {
  return r.kind === 'rect' ? { cols: Math.max(1, Math.round(r.cols)), rows: Math.max(1, Math.round(r.rows)) } : { cols: Math.max(1, r.n), rows: Math.max(1, r.n) };
}

function squareGrid(s: number, cols: number, rows: number, kind = 'A'): RawPiece[] {
  const out: RawPiece[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push(piece(kind, 'square', s, (c + 0.5) * s, (r + 0.5) * s, 45, c, r));
  return out;
}

function diamonds(s: number, cols: number, rows: number, straight: boolean): RawPiece[] {
  const d = s * SQ2, W = cols * d, H = rows * d;
  const out: RawPiece[] = [];
  const clip: RawPiece['clip'] = [0, 0, W, H];
  for (let r = 0; r <= 2 * rows; r++) {
    for (let c = 0; c <= 2 * cols; c++) {
      if ((r + c) % 2) continue;
      const edgeX = c === 0 || c === 2 * cols, edgeY = r === 0 || r === 2 * rows;
      if ((edgeX || edgeY) && !straight) continue;
      out.push(piece('A', 'square', s, (c * d) / 2, (r * d) / 2, 0, c, r, edgeX || edgeY ? clip : undefined));
    }
  }
  return out;
}

function brick(s: number, cols: number, rows: number, straight: boolean, kind = 'A'): RawPiece[] {
  const out: RawPiece[] = [];
  for (let r = 0; r < rows; r++) {
    const odd = r % 2 === 1;
    if (odd && straight) for (let c = 0; c <= cols; c++) out.push(piece(kind, 'square', s, c * s, (r + 0.5) * s, 45, c, r, c === 0 || c === cols ? [0, -Infinity, cols * s, Infinity] : undefined));
    else for (let c = 0; c < cols; c++) out.push(piece(kind, 'square', s, (c + 0.5) * s + (odd ? s / 2 : 0), (r + 0.5) * s, 45, c, r));
  }
  return out;
}

function hexes(s: number, ctx: BuildCtx, flat: boolean, kind = 'A'): RawPiece[] {
  const out: RawPiece[] = [];
  const W = s * SQ3;
  const reg = ctx.region;
  const a0 = flat ? 0 : 30;
  // place in "pointy" coordinates then swap axes for flat-top
  const put = (x: number, y: number, c: number, r: number, clip?: RawPiece['clip']) =>
    out.push(flat ? piece(kind, 'hexagon', s, y, x, a0, r, c, clip && [clip[1], clip[0], clip[3], clip[2]]) : piece(kind, 'hexagon', s, x, y, a0, c, r, clip));
  if (reg.kind === 'hex' || reg.kind === 'diamond') {
    const n = Math.max(1, reg.n);
    for (let r = -n + 1; r < n; r++) {
      for (let q = -n + 1; q < n; q++) {
        if (reg.kind === 'hex' && Math.abs(q + r) >= n) continue;
        if (reg.kind === 'diamond' && (q < 0 || r < 0)) continue;
        put(W * (q + r / 2), 1.5 * s * r, q + Math.floor(r / 2) + n, r + n);
      }
    }
    return out;
  }
  const { cols, rows } = rectOf(reg);
  const straight = !!ctx.opts.straighten;
  for (let r = 0; r < rows; r++) {
    const y = s + 1.5 * s * r;
    if (r % 2 === 0) for (let c = 0; c < cols; c++) put((c + 0.5) * W, y, c, r);
    else if (straight) for (let c = 0; c <= cols; c++) put(c * W, y, c, r, c === 0 || c === cols ? [0, -Infinity, cols * W, Infinity] : undefined);
    else for (let c = 0; c < cols; c++) put((c + 1) * W, y, c, r);
  }
  return out;
}

function triangles(s: number, ctx: BuildCtx, kind = 'A'): RawPiece[] {
  const h = (s * SQ3) / 2;
  const out: RawPiece[] = [];
  const tri = (k: number, r: number, clip?: RawPiece['clip']) => {
    const up = (((k + r) % 2) + 2) % 2 === 0;
    return piece(kind, 'triangle', s, (k * s) / 2, r * h + (up ? (2 * h) / 3 : h / 3), up ? 270 : 90, k, r, clip);
  };
  const reg = ctx.region;
  if (reg.kind === 'hex' || reg.kind === 'diamond') {
    const n = Math.max(1, reg.n);
    const shape: Pt[] = reg.kind === 'hex' ? regPoly(6, n * s, 0, 0, 0) : [[0, 0], [n * s, 0], [1.5 * n * s, n * h], [0.5 * n * s, n * h]];
    for (let r = -n - 1; r <= n + 1; r++) {
      for (let k = -4 * n - 2; k <= 4 * n + 2; k++) {
        const t = tri(k, r);
        if (inPoly([t.cx, t.cy], shape)) out.push({ ...t, key: `${kind}:${k}:${r}`, col: k + 4 * n + 2, row: r + n + 1 });
      }
    }
    return out;
  }
  const { cols, rows } = rectOf(reg);
  const straight = !!ctx.opts.straighten;
  for (let r = 0; r < rows; r++) {
    if (straight) for (let k = 0; k <= 2 * cols; k++) out.push(tri(k, r, k === 0 || k === 2 * cols ? [0, -Infinity, cols * s, Infinity] : undefined));
    else for (let k = 1; k < 2 * cols; k++) out.push(tri(k, r));
  }
  return out;
}

function octSquare(s: number, cols: number, rows: number, straight: boolean): RawPiece[] {
  const A = s * (1 + SQ2), W = cols * A, H = rows * A;
  const out: RawPiece[] = [];
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push(piece('O', 'octagon', s, (c + 0.5) * A, (r + 0.5) * A, 22.5, 2 * c + 1, 2 * r + 1));
  for (let r = 0; r <= rows; r++) {
    for (let c = 0; c <= cols; c++) {
      const edge = r === 0 || r === rows || c === 0 || c === cols;
      if (edge && !straight) continue;
      out.push(piece('S', 'square', s, c * A, r * A, 0, 2 * c, 2 * r, edge ? [0, 0, W, H] : undefined));
    }
  }
  return out;
}

/** Hexagon lattice in offset rows (positions), for the mixed tilings. */
function offsetLattice(cols: number, rows: number, a1x: number, a2: Pt) {
  const pos = (i: number, j: number): Pt => [a1x * i + (j % 2 === 0 ? 0 : a2[0]), j * a2[1]];
  return pos;
}

function trihex(s: number, cols: number, rows: number): RawPiece[] {
  const out: RawPiece[] = [];
  const a1: Pt = [2 * s, 0], a2: Pt = [s, SQ3 * s];
  const pos = offsetLattice(cols, rows, a1[0], a2);
  const have = new Set<string>();
  const k = (p: Pt) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const p = pos(i, j); have.add(k(p)); out.push(piece('H', 'hexagon', s, p[0], p[1], 0, 2 * i + (j % 2), 2 * j)); }
  const seen = new Set<string>();
  for (let j = -1; j <= rows; j++) {
    for (let i = -1; i <= cols; i++) {
      const P = pos(i, j);
      const P1: Pt = [P[0] + a1[0], P[1]], P2: Pt = [P[0] + a2[0], P[1] + a2[1]], P3: Pt = [P[0] + a1[0] + a2[0], P[1] + a2[1]];
      const cand: [Pt, number, Pt[]][] = [
        [[P[0] + s, P[1] + s / SQ3], 270, [P, P1, P2]],
        [[P[0] + 2 * s, P[1] + (2 * s) / SQ3], 90, [P1, P2, P3]],
      ];
      for (const [c, a0, around] of cand) {
        const n = around.filter((q) => have.has(k(q))).length;
        if (n < 2 || seen.has(k(c))) continue;
        seen.add(k(c));
        out.push(piece('T', 'triangle', s, c[0], c[1], a0, Math.round(c[0] / s), Math.round((2 * c[1]) / (SQ3 * s))));
      }
    }
  }
  return out;
}

function rhombitrihex(s: number, cols: number, rows: number): RawPiece[] {
  const out: RawPiece[] = [];
  const D = s * (1 + SQ3);
  const a2: Pt = [D / 2, (D * SQ3) / 2];
  const pos = offsetLattice(cols, rows, D, a2);
  const have = new Set<string>();
  const k = (p: Pt) => `${Math.round(p[0] * 10)},${Math.round(p[1] * 10)}`;
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const p = pos(i, j); have.add(k(p)); out.push(piece('H', 'hexagon', s, p[0], p[1], 30, 2 * i + (j % 2), 2 * j)); }
  const seen = new Set<string>();
  const add = (kind: string, shape: MotifShapeKind, c: Pt, a0: number) => {
    if (seen.has(k(c))) return;
    seen.add(k(c));
    out.push(piece(kind, shape, s, c[0], c[1], a0, Math.round((2 * c[0]) / D), Math.round(c[1] / (a2[1] / 2))));
  };
  for (let j = -1; j <= rows; j++) {
    for (let i = -1; i <= cols; i++) {
      const P = pos(i, j);
      const P1: Pt = [P[0] + D, P[1]], P2: Pt = [P[0] + a2[0], P[1] + a2[1]], P3: Pt = [P1[0] + a2[0], P1[1] + a2[1]];
      const h = (q: Pt) => have.has(k(q));
      const mid = (p: Pt, q: Pt): Pt => [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2];
      if (h(P) && h(P1)) add('S', 'square', mid(P, P1), 45);
      if (h(P) && h(P2)) add('S', 'square', mid(P, P2), 105);
      if (h(P1) && h(P2)) add('S', 'square', mid(P1, P2), 165);
      if (h(P) && h(P1) && h(P2)) add('T', 'triangle', [(P[0] + P1[0] + P2[0]) / 3, (P[1] + P1[1] + P2[1]) / 3], 90);
      if (h(P1) && h(P2) && h(P3)) add('T', 'triangle', [(P1[0] + P2[0] + P3[0]) / 3, (P1[1] + P2[1] + P3[1]) / 3], 270);
    }
  }
  return out;
}

function circles(d: number, cols: number, rows: number, hex: boolean, fillers: boolean): RawPiece[] {
  const out: RawPiece[] = [];
  const dy = hex ? (d * SQ3) / 2 : d;
  for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) out.push(piece('C', 'circle', d / 2, (c + 0.5) * d + (hex && r % 2 ? d / 2 : 0), d / 2 + r * dy, 0, c, r));
  if (!hex && fillers) {
    const rf = (d * (SQ2 - 1)) / 2;
    for (let r = 1; r < rows; r++) for (let c = 1; c < cols; c++) out.push(piece('F', 'circle', rf, c * d, r * d, 0, c, r));
  }
  if (hex && fillers) {
    // (M14, `fillerJoins: 'picots'` only) a small circle in each gap between three touching circles:
    // at the triangle's centre, radius d/2 · (2/√3 − 1) ≈ 0.077 d; row r and r + 1 make the triangles
    const rf = (d / 2) * (2 / SQ3 - 1);
    const at = (r: number, c: number) => [(c + 0.5) * d + (r % 2 ? d / 2 : 0), d / 2 + r * dy];
    for (let r = 0; r + 1 < rows; r++) {
      const lo = r % 2 ? 0 : -1; // the row below starts half a circle left (even r) or right (odd r)
      for (let c = 0; c < cols; c++) {
        const tris = [[[r, c], [r, c + 1], [r + 1, c + 1 + lo]], [[r + 1, c + lo], [r + 1, c + 1 + lo], [r, c]]] as [number, number][][];
        tris.forEach(([a, b, e], k) => {
          if ([a, b, e].some(([rr, cc]) => cc < 0 || cc >= cols || rr >= rows)) return;
          const [p, q, t] = [at(...a), at(...b), at(...e)];
          // key F:(2c + k):r — two gaps per circle and row pair
          out.push(piece('F', 'circle', rf, (p[0] + q[0] + t[0]) / 3, (p[1] + q[1] + t[1]) / 3, 0, 2 * c + k, r));
        });
      }
    }
  }
  return out;
}

/** Width (across, side to side) and pitch of one motif of a shape with side s, for line layouts. */
function lineGeom(shape: MotifShapeKind, s: number) {
  const n = SIDES_OF[shape];
  if (n === 0) return { w: s, h: s };
  if (shape === 'square') return { w: s, h: s };
  if (shape === 'hexagon') return { w: s * SQ3, h: 2 * s };
  if (shape === 'octagon') return { w: s * (1 + SQ2), h: s * (1 + SQ2) };
  if (shape === 'triangle') return { w: s, h: (s * SQ3) / 2 };
  return { w: 2 * circumR(n, s), h: circumR(n, s) + apothemOf(n, s) };
}

/** Any shape in rows (strip, ring): delegates to the shape's own tiling. */
function lineOf(ctx: BuildCtx, cols: number, rows: number): RawPiece[] {
  const { s, shape } = ctx;
  switch (shape) {
    case 'square': return squareGrid(s, cols, rows);
    case 'hexagon': return hexes(s, { ...ctx, region: { kind: 'rect', cols, rows }, opts: {} }, false);
    case 'triangle': return triangles(s, { ...ctx, region: { kind: 'rect', cols: Math.ceil((cols + 1) / 2), rows }, opts: {} }).filter((p) => p.col <= cols);
    case 'octagon': return octSquare(s, cols, rows, false).filter((p) => p.kind === 'O').map((p) => ({ ...p, kind: 'A', key: `A:${p.col}:${p.row}` }));
    default: {
      // circles and pentagons: touching at points
      const g = lineGeom(shape, s);
      const out: RawPiece[] = [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          out.push(shape === 'circle'
            ? piece('A', 'circle', s / 2, (c + 0.5) * g.w, (r + 0.5) * g.h, 0, c, r)
            : piece('A', shape, s, (c + 0.5) * g.w, r * g.h + circumR(SIDES_OF[shape], s), 270, c, r));
        }
      }
      return out;
    }
  }
}

function bunting(ctx: BuildCtx, cols: number): RawPiece[] {
  const { s, shape } = ctx;
  const gap = ctx.opts.gapMm ?? 30;
  const g = lineGeom(shape, s);
  const out: RawPiece[] = [];
  for (let c = 0; c < cols; c++) {
    const x = c * (g.w + gap) + g.w / 2;
    if (shape === 'triangle') out.push(piece('A', 'triangle', s, x, (s * SQ3) / 6, 90, c, 0));
    else if (shape === 'circle') out.push(piece('A', 'circle', s / 2, x, s / 2, 0, c, 0));
    else {
      const n = SIDES_OF[shape];
      out.push(piece('A', shape, s, x, apothemOf(n, s), baseAngle(n), c, 0));
    }
  }
  return out;
}

function freeRows(ctx: BuildCtx): RawPiece[] {
  const { s, shape } = ctx;
  const defs = ctx.opts.rowDefs?.length ? ctx.opts.rowDefs : [{ count: 5, offset: 0 }, { count: 4, offset: 1 }, { count: 5, offset: 0 }];
  const out: RawPiece[] = [];
  if (shape === 'hexagon') {
    const W = s * SQ3;
    defs.forEach((d, r) => {
      let o = Math.round(d.offset);
      if (((o - r) % 2 + 2) % 2 !== 0) o += 1;
      for (let c = 0; c < d.count; c++) out.push(piece('A', 'hexagon', s, (W / 2) * (2 * c + o + 1), s + 1.5 * s * r, 30, c, r));
    });
    return out;
  }
  if (shape === 'triangle') {
    const h = (s * SQ3) / 2;
    defs.forEach((d, r) => {
      const o = Math.round(d.offset);
      for (let c = 0; c < d.count; c++) {
        const k = c + o;
        const up = (((k + r) % 2) + 2) % 2 === 0;
        out.push(piece('A', 'triangle', s, (k * s) / 2, r * h + (up ? (2 * h) / 3 : h / 3), up ? 270 : 90, c, r));
      }
    });
    return out;
  }
  const g = lineGeom(shape, s);
  let y = 0;
  defs.forEach((d, r) => {
    const o = d.offset;
    if (shape === 'circle' && r > 0) y += Math.abs(o - defs[r - 1].offset) % 2 === 1 ? (g.h * SQ3) / 2 : g.h;
    else if (r > 0) y += g.h;
    for (let c = 0; c < d.count; c++) {
      const x = (g.w / 2) * (2 * c + o + 1);
      if (shape === 'circle') out.push(piece('A', 'circle', s / 2, x, y + g.h / 2, 0, c, r));
      else if (shape === 'square') out.push(piece('A', 'square', s, x, y + g.h / 2, 45, c, r));
      else if (shape === 'octagon') out.push(piece('A', 'octagon', s, x, y + g.h / 2, 22.5, c, r));
      else out.push(piece('A', shape, s, x, y + circumR(SIDES_OF[shape], s), 270, c, r));
    }
  });
  return out;
}

/** Raw pieces of a tiling (before clipping, masking and analysis). */
export function buildPieces(id: TilingId, ctx: BuildCtx): RawPiece[] {
  const { s } = ctx;
  const { cols, rows } = rectOf(ctx.region);
  const straight = ctx.opts.straighten ?? TILING_BY_ID[id].straightenDefault ?? false;
  switch (id) {
    case 'square-grid': return squareGrid(s, cols, rows);
    case 'square-diamond': return diamonds(s, cols, rows, straight);
    case 'square-brick': return brick(s, cols, rows, straight);
    case 'hex-pointy': return hexes(s, { ...ctx, opts: { ...ctx.opts, straighten: straight } }, false);
    case 'hex-flat': return hexes(s, { ...ctx, opts: { ...ctx.opts, straighten: straight } }, true);
    case 'triangle-grid': return triangles(s, { ...ctx, opts: { ...ctx.opts, straighten: straight } });
    case 'oct-square': return octSquare(s, cols, rows, straight);
    case 'trihex': return trihex(s, cols, rows);
    case 'rhombitrihex': return rhombitrihex(s, cols, rows);
    case 'circle-square': return circles(s, cols, rows, false, !!ctx.opts.fillers);
    case 'circle-hex': return circles(s, cols, rows, true, !!ctx.opts.fillers && ctx.opts.fillerJoins === 'picots');
    case 'strip': case 'ring': return lineOf(ctx, cols, rows);
    case 'bunting': return bunting(ctx, cols);
    case 'rows': return freeRows(ctx);
  }
}

/** Finished extent (mm) of a cols × rows rectangle region, closed form (no joins, no border). */
export function extentOf(id: TilingId, s: number, shape: MotifShapeKind, cols: number, rows: number, opts: TilingOptions = {}): { w: number; h: number } {
  const straight = opts.straighten ?? TILING_BY_ID[id].straightenDefault ?? false;
  switch (id) {
    case 'square-grid': return { w: cols * s, h: rows * s };
    case 'square-diamond': return { w: cols * s * SQ2, h: rows * s * SQ2 };
    case 'square-brick': return { w: (cols + (straight || rows < 2 ? 0 : 0.5)) * s, h: rows * s };
    case 'hex-pointy': return { w: (cols + (straight || rows < 2 ? 0 : 0.5)) * s * SQ3, h: (1.5 * rows + 0.5) * s };
    // the honeycomb turned a quarter (`hexes`): `cols` runs down the piece and `rows` across it
    case 'hex-flat': return { w: (1.5 * rows + 0.5) * s, h: (cols + (straight || rows < 2 ? 0 : 0.5)) * s * SQ3 };
    case 'triangle-grid': return { w: cols * s, h: (rows * s * SQ3) / 2 };
    case 'oct-square': return { w: cols * s * (1 + SQ2), h: rows * s * (1 + SQ2) };
    case 'trihex': return { w: 2 * s * cols + (rows > 1 ? s : 0), h: rows * SQ3 * s };
    case 'rhombitrihex': { const D = s * (1 + SQ3); return { w: D * (cols - 1) + s * SQ3 + (rows > 1 ? D / 2 : 0), h: (rows - 1) * (D * SQ3) / 2 + 2 * s }; }
    case 'circle-square': return { w: cols * s, h: rows * s };
    case 'circle-hex': return { w: (cols + (rows > 1 ? 0.5 : 0)) * s, h: s + ((rows - 1) * s * SQ3) / 2 };
    case 'bunting': { const g = lineGeom(shape, s); return { w: cols * g.w + (cols - 1) * (opts.gapMm ?? 30), h: g.h }; }
    default: {
      const g = lineGeom(shape, s);
      if (shape === 'hexagon') return { w: (cols + (rows > 1 ? 0.5 : 0)) * g.w, h: (1.5 * rows + 0.5) * s };
      if (shape === 'triangle') return { w: ((cols + 1) * s) / 2, h: (rows * s * SQ3) / 2 };
      return { w: cols * g.w, h: rows * g.h };
    }
  }
}

/** A rectangle region's motifs across and down as the piece lies (a flat-top honeycomb is laid out turned a quarter). */
export const acrossDown = (id: TilingId, r: { cols: number; rows: number }): [number, number] => (id === 'hex-flat' ? [r.rows, r.cols] : [r.cols, r.rows]);

/** Counts that come closest to a target size (mm). */
export function fitCounts(id: TilingId, s: number, shape: MotifShapeKind, widthMm: number, heightMm: number, opts: TilingOptions = {}): { cols: number; rows: number } {
  if (id === 'hex-flat') return fitCounts('hex-pointy', s, shape, heightMm, widthMm, { ...opts, straighten: opts.straighten ?? TILING_BY_ID[id].straightenDefault });
  const best = (f: (n: number) => number, target: number) => {
    let bn = 1, be = Infinity;
    for (let n = 1; n <= 400; n++) {
      const e = Math.abs(f(n) - target);
      if (e < be) { be = e; bn = n; }
      if (f(n) > target * 1.5 + s) break;
    }
    return bn;
  };
  const rows0 = Math.max(2, Math.round(heightMm / s));
  const cols = best((n) => extentOf(id, s, shape, n, rows0, opts).w, widthMm);
  const rows = id === 'bunting' ? 1 : best((n) => extentOf(id, s, shape, cols, n, opts).h, heightMm);
  return { cols, rows };
}

/* ------------------------------------------------------------------ finished pieces */

export interface Piece extends RawPiece {
  /** outline, mm (positive orientation); empty for circles */
  poly: Pt[];
  /** area fraction of the full motif (parts < 1) */
  fraction: number;
  part: 'full' | 'half' | 'quarter' | 'part';
  /** the kind the part is cut from (= kind for full pieces) */
  base: string;
}

/** Outline of a full motif piece. */
export function fullOutline(p: RawPiece): Pt[] {
  const n = SIDES_OF[p.shape];
  if (n === 0) return [];
  return normalise(regPoly(n, circumR(n, p.size), p.cx, p.cy, p.a0));
}

/** Clip, classify parts, drop slivers. */
export function finishPieces(raw: RawPiece[]): Piece[] {
  const out: Piece[] = [];
  for (const p of raw) {
    const full = fullOutline(p);
    if (!p.clip || !full.length) {
      out.push({ ...p, poly: full, fraction: 1, part: 'full', base: p.kind });
      continue;
    }
    const cut = normalise(clipBox(full, ...p.clip));
    const f = cut.length >= 3 ? area(cut) / area(full) : 0;
    if (f < 0.1) continue;
    const part: Piece['part'] = f > 0.97 ? 'full' : Math.abs(f - 0.5) < 0.06 ? 'half' : Math.abs(f - 0.25) < 0.06 ? 'quarter' : 'part';
    const kind = part === 'full' ? p.kind : `${p.kind}/${part}`;
    out.push({ ...p, kind, key: `${kind}:${p.col}:${p.row}`, poly: part === 'full' ? full : cut, fraction: part === 'full' ? 1 : f, part, base: p.kind });
  }
  return out;
}

/** Kind definition for any kind id that occurs (including part kinds). */
export function kindDef(t: TilingDef, id: string): SlotKindDef {
  const k = t.kinds.find((x) => x.id === id);
  if (k) return k;
  const [base, part] = id.split('/') as [string, 'half' | 'quarter' | 'part'];
  const b = t.kinds.find((x) => x.id === base) ?? t.kinds[0];
  const word = part === 'half' ? 'Half' : part === 'quarter' ? 'Quarter' : 'Part';
  const what = t.id === 'square-diamond' || (t.id === 'oct-square' && part === 'half') ? (part === 'half' ? 'Setting triangles' : 'Corner triangles') : `${word} ${b.label.toLowerCase()}`;
  return { id, label: what, shape: b.shape, role: 'part', partOf: base, part };
}

export { centroid };
