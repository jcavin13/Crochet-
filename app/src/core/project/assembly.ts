/**
 * `assembly:` sugar (spec/project.md 3) expanded into the make / seam lines it stands for, with
 * layout hints. Pure.
 *
 * Side directions (shared with the layout planner): with rot = 0, side 1's outward normal points
 * down the page and the sides follow counter-clockwise as seen on the page (the direction a
 * right-handed crocheter works a round): side k of an n-gon faces 90° − (k − 1)·360°/n, angles
 * measured clockwise from +x with y down the page. A square: 1 down, 2 right, 3 up, 4 left. A
 * hexagon (flat top and bottom): 1 down, 2 down-right, 3 up-right, 4 up, 5 up-left, 6 down-left.
 *
 *  - `grid C x R of Def`: column c = 0…C−1 left to right, row r = 0…R−1 bottom to top. Made in
 *    serpentine order (row 0 left to right, row 1 right to left, …); joined as you go, each motif
 *    joins its left / right neighbour already made (side 4 to side 2 / side 2 to side 4) and the
 *    one below (side 1 to side 3). With seams: all motifs first, then the horizontal seams
 *    (between rows, bottom up, left to right: side 3 of the lower to side 1 of the upper), then the
 *    vertical seams (between columns, left to right, bottom up: side 2 of the left to side 4 of
 *    the right). place: x = c·2a, y = (R − 1 − r)·2a (a = the definition's blocked apothem,
 *    geometry.ts: centres of pieces joined side to side are 2a apart).
 *  - `honeycomb C x R of Def` (hexagons, flat top): odd columns sit half a hexagon higher. Made row
 *    by row (r = 0… bottom up), each row left to right; each motif joins every neighbour already
 *    made: below (1 ↔ 4), lower left (6 ↔ 3), upper left (5 ↔ 2), lower right (2 ↔ 5).
 *    place: x = 1.5·c·R, y = (R − 1 − r)·2a − (c odd ? a : 0) (R = circumradius).
 *  - `strip N of Def`: a row, each motif joined to the one before by its side 2 + n/2 to the
 *    previous one's side 2 (a square strip: side 4 to side 2).
 * Names: `Motif 1`… (or `as Block` → `Block 1`…), numbered in making order.
 */
import type { AssemblyAst, JoinClauseAst, MakeAst, SeamAst, Span } from '../notation/ast';
import type { PiecePlace } from '../graph/types';
import type { BlockedGeometry } from './geometry';

export interface Expanded {
  makes: MakeAst[];
  seams: SeamAst[];
  places: Map<string, PiecePlace>;
}

const sideRef = (side: number, piece: string, span: Span) => ({ side, piece, sideSpan: span, pieceSpan: span, span });

/**
 * Expand grid / honeycomb / strip; `n` = sides of the definition's polygon, `geo` = its blocked
 * geometry (geometry.ts: the flatness module's apothem; or a bare side length, mm).
 */
export function expandAssembly(a: AssemblyAst, n: number, geo: BlockedGeometry | number): Expanded {
  const g: BlockedGeometry = typeof geo === 'number'
    ? { n, side: geo, apothem: geo / (2 * Math.tan(Math.PI / Math.max(3, n))), circumradius: geo / (2 * Math.sin(Math.PI / Math.max(3, n))) }
    : geo;
  // two pieces joined side to side have their centres two apothems apart
  const pitch = 2 * g.apothem;
  const span = a.span;
  const prefix = a.prefix ?? 'Motif';
  const C = a.cols ?? 1, R = a.rows ?? 1;
  const out: Expanded = { makes: [], seams: [], places: new Map() };
  const name = new Map<string, string>();
  const order: [number, number][] = [];
  if (a.form === 'grid') for (let r = 0; r < R; r++) for (let k = 0; k < C; k++) order.push([r % 2 ? C - 1 - k : k, r]);
  else for (let r = 0; r < R; r++) for (let c = 0; c < C; c++) order.push([c, r]);
  order.forEach(([c, r], i) => name.set(`${c},${r}`, `${prefix} ${i + 1}`));
  const at = (c: number, r: number) => name.get(`${c},${r}`);
  const made = new Set<string>();
  // neighbours: [dc, dr, my side, their side]
  const nbrs = (c: number, r: number): [number, number, number, number][] => {
    if (a.form === 'honeycomb') {
      const up = c % 2 ? 1 : 0;
      return [[0, -1, 1, 4], [0, 1, 4, 1], [1, up - 1, 2, 5], [1, up, 3, 6], [-1, up, 5, 2], [-1, up - 1, 6, 3]];
    }
    if (a.form === 'strip') { const e = 2, w = 2 + Math.floor(n / 2); return [[-1, 0, w, e], [1, 0, e, w]]; }
    return [[-1, 0, 4, 2], [1, 0, 2, 4], [0, -1, 1, 3], [0, 1, 3, 1]];
  };
  for (const [c, r] of order) {
    const nm = at(c, r)!;
    const joins: JoinClauseAst[] = [];
    if (a.join?.kind === 'jayg') {
      for (const [dc, dr, mine, theirs] of nbrs(c, r)) {
        const key = `${c + dc},${r + dr}`;
        if (made.has(key)) joins.push({ side: mine, sideSpan: span, to: sideRef(theirs, name.get(key)!, span), span });
      }
      joins.sort((x, y) => x.side - y.side);
    }
    made.add(`${c},${r}`);
    out.makes.push({ kind: 'make', name: nm, nameSpan: span, def: a.def!, defSpan: a.defSpan ?? span, joins, span });
    let place: PiecePlace;
    if (a.form === 'honeycomb') place = { x: 1.5 * c * g.circumradius, y: (R - 1 - r) * pitch - (c % 2 ? pitch / 2 : 0), rot: 0 };
    else if (a.form === 'strip') {
      const ang = ((90 - 360 / Math.max(3, n)) * Math.PI) / 180; // side 2's normal
      place = { x: c * pitch * Math.cos(ang), y: c * pitch * Math.sin(ang), rot: 0 };
    } else place = { x: c * pitch, y: (R - 1 - r) * pitch, rot: 0 };
    out.places.set(nm, { x: round2(place.x), y: round2(place.y), rot: 0 });
  }
  if (a.join?.kind === 'seam') {
    const j = a.join;
    const seam = (p: string, ps: number, q: string, qs: number): SeamAst => {
      const sm: SeamAst = { kind: 'seam', a: sideRef(ps, p, span), b: sideRef(qs, q, span), method: j.method, span };
      if (j.color) sm.color = { key: j.color, span };
      if (j.blo) sm.blo = true;
      return sm;
    };
    if (a.form === 'grid') {
      for (let r = 0; r + 1 < R; r++) for (let c = 0; c < C; c++) out.seams.push(seam(at(c, r)!, 3, at(c, r + 1)!, 1));
      for (let c = 0; c + 1 < C; c++) for (let r = 0; r < R; r++) out.seams.push(seam(at(c, r)!, 2, at(c + 1, r)!, 4));
    } else {
      // every contact once, from the motif made first
      const done = new Set<string>();
      for (const [c, r] of order) for (const [dc, dr, mine, theirs] of nbrs(c, r)) {
        const q = at(c + dc, r + dr);
        if (!q) continue;
        const key = [at(c, r), q].sort().join('|');
        if (done.has(key)) continue;
        done.add(key);
        out.seams.push(seam(at(c, r)!, mine, q, theirs));
      }
    }
  }
  return out;
}

const round2 = (x: number) => Math.round(x * 100) / 100 + 0;
