/**
 * Symmetry of a multi-piece pattern (spec/project.md): of each piece, and of the arrangement.
 *
 *  - Per definition: the single-piece analysis of its first copy cut out of the project
 *    (`pieceGraph`), where join slip stitches are the chains they replace again — so a join does
 *    not break the piece's own symmetry. A copy whose cut-out graph differs from the first copy's
 *    is analysed too and noted.
 *  - The arrangement: each piece as its outline shape (a regular n-gon is D_n, a half / quarter
 *    motif D1, a circle any rotation) at its place, labelled by its definition (and, as an option,
 *    its colourway). The rotation order is the largest N (of 6, 4, 3, 2) such that turning the
 *    whole layout about its centre by 360°/N maps every piece onto one with the same label and an
 *    orientation its shape allows; mirror axes are tested every 7.5° and through each piece's
 *    centre. Translation periods (regular tilings): the shortest lattice vectors of the piece
 *    centres that map labels onto equal labels wherever both ends are pieces.
 *  - Defects: a piece next to a neighbour (touching across one of its sides) but not joined to it,
 *    and a colourway that breaks an otherwise periodic arrangement.
 *
 * Placements: `Piece.place` (mm) when every piece has one, else solved from the joins with the
 * side convention of core/project (`solvePlaces`; regular polygons and circles only), or given by
 * the caller (the chart's solved placement).
 */
import type { Graph } from '../graph';
import { piecesOf, pieceGraph, pieceView } from '../project/pieces';
import { sidesOf } from '../project/sides';

type Pt = { x: number; y: number };

/** Where a piece lies: centre and orientation (degrees, clockwise on the page; 0 = side 1 down / the axis vertical). */
export interface PiecePose { x: number; y: number; phi: number }

export interface PieceSymmetryEntry {
  /** definition name (or the piece's own name for a one-off piece) */
  def: string;
  /** the copies (piece ids) */
  pieces: number[];
  order: number;
  mirror: boolean;
  group: string;
  /** "Square: D4 (12 copies)" */
  text: string;
  /** copies whose cut-out graph differs from the first copy's, with their own group */
  variants?: { piece: number; group: string }[];
}

export interface AssemblyDefect { piece: number; message: string; side?: number }

export interface AssemblySymmetry {
  /** rotation order and mirror of the arrangement, ignoring colour */
  order: number;
  mirror: boolean;
  group: string;
  /** the same, telling colourways apart */
  colorOrder: number;
  colorMirror: boolean;
  colorGroup: string;
  /** centre of the arrangement (in the placements' units) */
  center: Pt;
  /** mirror axes ignoring colour: angles (degrees, page, y down) through `center` */
  axes: number[];
  colorAxes: number[];
  /** translation periods (regular tilings), in motifs along the lattice: [across, down] per vector */
  periods?: { across: number; down: number }[];
  colorPeriods?: { across: number; down: number }[];
  /** plain-language lines */
  text: string[];
  defects: AssemblyDefect[];
  /** the placements used */
  poses: Map<number, PiecePose>;
  source: 'place' | 'solved' | 'given';
}

const r1 = (v: number) => Math.round(v * 10) / 10;
const mod = (a: number, m: number) => ((a % m) + m) % m;
const angDiff = (a: number, b: number, period: number) => { const d = mod(a - b, period); return Math.min(d, period - d); };

/**
 * Placements of the pieces solved from the joins (regular polygons and circles), with core/project's
 * side convention: with rot = 0 side k of an n-gon faces 90° − (k − 1)·360°/n (page, y down).
 * Centres in units of the polygons' apothem-to-apothem distance (inradius 1 each).
 * TODO(core/project): this belongs next to `expandAssembly` as the inverse of `place`.
 */
export function solvePlaces(graph: Graph): Map<number, PiecePose> {
  const all = piecesOf(graph).filter((p) => p.role === 'piece');
  const out = new Map<number, PiecePose>();
  if (!all.length) return out;
  const nOf = new Map(all.map((p) => [p.id, sidesOf(graph, p.id).n || p.shape?.n || 0]));
  const normal = (p: number, k: number, phi: number) => {
    const n = nOf.get(p) || 4;
    return ((90 - ((k - 1) * 360) / n + phi) * Math.PI) / 180;
  };
  const edges: { x: number; sx: number; y: number; sy: number; point?: boolean }[] = [];
  for (const P of piecesOf(graph)) for (const j of P.joins ?? []) {
    if (j.point === undefined) edges.push({ x: j.to, sx: j.toSide, y: j.piece, sy: j.side });
    else edges.push({ x: j.to, sx: j.toPoint ?? 1, y: j.piece, sy: j.point, point: true });
  }
  out.set(all[0].id, { x: 0, y: 0, phi: 0 });
  const queue = [all[0].id];
  while (queue.length) {
    const id = queue.shift()!;
    for (const e of edges) {
      if (e.x !== id && e.y !== id) continue;
      const other = e.x === id ? e.y : e.x;
      if (out.has(other) || !nOf.has(other)) continue;
      const fs = e.x === id ? e.sx : e.sy, ms = e.x === id ? e.sy : e.sx;
      const F = out.get(id)!;
      if (e.point) {
        // circles: 12 touch points every 30°, counter-clockwise on the page from point 1 (at phi)
        const a = ((90 - (fs - 1) * 30 + F.phi) * Math.PI) / 180;
        const phi = mod((a * 180) / Math.PI + 180 - (90 - (ms - 1) * 30), 360);
        out.set(other, { x: F.x + 2 * Math.cos(a), y: F.y + 2 * Math.sin(a), phi });
        queue.push(other);
        continue;
      }
      const a = normal(id, fs, F.phi);
      const nm = nOf.get(other) || 4;
      // the moving piece's side ms faces back: its normal = a + 180°
      const phi = mod((a * 180) / Math.PI + 180 - (90 - ((ms - 1) * 360) / nm), 360);
      out.set(other, { x: F.x + 2 * Math.cos(a), y: F.y + 2 * Math.sin(a), phi });
      queue.push(other);
    }
  }
  return out;
}

interface Item { piece: number; p: Pt; phi: number; rotSym: number; label: string; clabel: string }

function arrangementGroup(items: Item[], useColor: boolean, tol: number): { order: number; mirror: boolean; axes: number[]; center: Pt } {
  const c = items.reduce((a, it) => ({ x: a.x + it.p.x / items.length, y: a.y + it.p.y / items.length }), { x: 0, y: 0 });
  const lab = (it: Item) => (useColor ? it.clabel : it.label);
  const match = (q: Pt, phi: number, label: string, mirrorImg: boolean) => items.some((it) => {
    if (lab(it) !== label) return false;
    if (Math.hypot(it.p.x - q.x, it.p.y - q.y) > tol) return false;
    if (it.rotSym === 0) return true;
    void mirrorImg;
    return angDiff(phi, it.phi, 360 / it.rotSym) < 3;
  });
  const rot = (deg: number) => {
    const t = (deg * Math.PI) / 180, cs = Math.cos(t), sn = Math.sin(t);
    return items.every((it) => {
      const x = it.p.x - c.x, y = it.p.y - c.y;
      return match({ x: c.x + x * cs - y * sn, y: c.y + x * sn + y * cs }, it.phi + deg, lab(it), false);
    });
  };
  let order = 1;
  for (const N of [6, 4, 3, 2]) if (rot(360 / N)) { order = N; break; }
  // mirrors: about axes through the centre
  const cands = new Set<number>();
  for (let k = 0; k < 24; k++) cands.add(k * 7.5);
  for (const it of items) { const a = (Math.atan2(it.p.y - c.y, it.p.x - c.x) * 180) / Math.PI; if (Math.hypot(it.p.x - c.x, it.p.y - c.y) > tol) cands.add(r1(mod(a, 180))); }
  const axes: number[] = [];
  for (const al of [...cands].sort((a, b) => a - b)) {
    const t = (2 * al * Math.PI) / 180, cs = Math.cos(t), sn = Math.sin(t);
    const ok = items.every((it) => {
      const x = it.p.x - c.x, y = it.p.y - c.y;
      const q = { x: c.x + x * cs + y * sn, y: c.y + x * sn - y * cs };
      // a shape symmetric about its own vertical axis, turned by phi, reflects to orientation 2·al − phi + 180
      return match(q, 2 * al - it.phi + 180, lab(it), true);
    });
    if (ok && !axes.some((a) => angDiff(a, al, 180) < 2)) axes.push(al);
  }
  return { order, mirror: axes.length > 0, axes, center: c };
}

/** Lattice of the piece centres: the two shortest independent vectors, and periods of the labels. */
function lattice(items: Item[], tol: number) {
  const vs: Pt[] = [];
  for (let i = 0; i < items.length; i++) for (let j = 0; j < items.length; j++) if (i !== j) vs.push({ x: items[j].p.x - items[i].p.x, y: items[j].p.y - items[i].p.y });
  vs.sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  const a1 = vs.find((v) => Math.hypot(v.x, v.y) > tol && (Math.abs(v.x) >= Math.abs(v.y) - 1e-6 ? v.x > 0 : v.y > 0));
  if (!a1) return null;
  const a2 = vs.find((v) => Math.hypot(v.x, v.y) > tol && Math.abs(a1.x * v.y - a1.y * v.x) > tol * Math.hypot(a1.x, a1.y) && (v.y > 0 || (Math.abs(v.y) < 1e-6 && v.x > 0)));
  return { a1, a2 };
}

function periodsOf(items: Item[], useColor: boolean, tol: number, L: { a1: Pt; a2?: Pt }) {
  const lab = (it: Item) => (useColor ? it.clabel : it.label);
  const at = (q: Pt) => items.find((it) => Math.hypot(it.p.x - q.x, it.p.y - q.y) < tol);
  const valid = (t: Pt) => {
    let pairs = 0;
    for (const it of items) {
      const o = at({ x: it.p.x + t.x, y: it.p.y + t.y });
      if (!o) continue;
      pairs++;
      if (lab(o) !== lab(it) || (it.rotSym > 0 && angDiff(o.phi, it.phi, 360 / it.rotSym) > 3)) return false;
    }
    return pairs >= Math.max(1, items.length / 3);
  };
  const out: { across: number; down: number; v: Pt }[] = [];
  const cand: { i: number; j: number; v: Pt }[] = [];
  for (let i = -6; i <= 6; i++) for (let j = -6; j <= 6; j++) {
    if (!i && !j) continue;
    if (!L.a2 && j) continue;
    const v = { x: i * L.a1.x + j * (L.a2?.x ?? 0), y: i * L.a1.y + j * (L.a2?.y ?? 0) };
    cand.push({ i, j, v });
  }
  cand.sort((a, b) => Math.hypot(a.v.x, a.v.y) - Math.hypot(b.v.x, b.v.y));
  for (const c of cand) {
    if (out.length >= 2) break;
    if (out.some((o) => Math.abs(o.v.x * c.v.y - o.v.y * c.v.x) < 1e-6 * (1 + Math.hypot(c.v.x, c.v.y)))) continue;
    if (c.j < 0 || (c.j === 0 && c.i < 0)) continue;
    if (valid(c.v)) out.push({ across: c.i, down: c.j, v: c.v });
  }
  return out.map(({ across, down }) => ({ across, down }));
}

const periodWords = (p: { across: number; down: number }[], hex: boolean) => p.map((q) => {
  const parts: string[] = [];
  const word = (n: number, w: string) => `${Math.abs(n)} motif${Math.abs(n) === 1 ? '' : 's'} ${w}`;
  if (q.across) parts.push(word(q.across, q.across > 0 ? 'across' : 'back'));
  if (q.down) parts.push(word(q.down, hex ? 'along the diagonal' : q.down > 0 ? 'down' : 'up'));
  return parts.length > 1 ? `(${parts.join(', ')})` : parts[0] ?? '0';
}).join(' and ');

const KEYS = new WeakMap<Graph, Map<number, string>>();
/** Structural key of a piece (its cut-out stitches and anchors), shared by identical motifs. */
function structKey(graph: Graph, id: number): string {
  let m = KEYS.get(graph);
  if (!m) { m = new Map(); KEYS.set(graph, m); }
  let k = m.get(id);
  if (k === undefined) {
    const g = pieceView(graph, id).graph;
    k = JSON.stringify(g.nodes.map((n) => [n.type, n.round, n.into, n.role ?? '', n.countsAs ?? '', n.tag ?? '', n.loop ?? '']));
    const all = [...m.entries()].find(([, v]) => v === k);
    m.set(id, k);
    if (all) return String(all[0]);
  }
  const first = [...m.entries()].find(([, v]) => v === k)!;
  return String(first[0]);
}

/** Symmetry of the arrangement of a project's pieces. */
export function analyzeArrangement(graph: Graph, given?: Map<number, PiecePose>): AssemblySymmetry | undefined {
  const pieces = piecesOf(graph).filter((p) => p.role === 'piece' && p.firstNode >= 0);
  if (pieces.length < 1) return undefined;
  let poses: Map<number, PiecePose>;
  let source: AssemblySymmetry['source'];
  if (given && pieces.every((p) => given.has(p.id))) { poses = given; source = 'given'; }
  else if (pieces.every((p) => p.place)) {
    poses = new Map(pieces.map((p) => [p.id, { x: p.place!.x, y: p.place!.y, phi: p.place!.rot }]));
    source = 'place';
  } else { poses = solvePlaces(graph); source = 'solved'; }
  const items: Item[] = [];
  for (const P of pieces) {
    const q = poses.get(P.id);
    if (!q) continue;
    const S = sidesOf(graph, P.id);
    const part = P.shape?.part;
    const rotSym = part ? 1 : S.shape === 'circle' ? 0 : S.shape === 'polygon' ? S.n : S.shape === 'rows' ? 2 : 1;
    // identical stitches under different names (hand-written copies) are the same motif
    const label = `${structKey(graph, P.id)}|${part ?? ''}|${S.shape}${S.n}`;
    items.push({ piece: P.id, p: { x: q.x, y: q.y }, phi: q.phi, rotSym, label, clabel: `${label}|${JSON.stringify(P.colors ?? {})}` });
  }
  if (!items.length) return undefined;
  // tolerance: a fraction of the closest spacing
  let dmin = Infinity;
  for (let i = 0; i < items.length; i++) for (let j = i + 1; j < items.length; j++) dmin = Math.min(dmin, Math.hypot(items[i].p.x - items[j].p.x, items[i].p.y - items[j].p.y));
  if (!Number.isFinite(dmin) || dmin <= 0) dmin = 1;
  const tol = dmin * 0.18;
  const g0 = arrangementGroup(items, false, tol);
  const g1 = arrangementGroup(items, true, tol);
  const grp = (o: number, m: boolean) => `${m ? 'D' : 'C'}${o}`;
  const out: AssemblySymmetry = {
    order: g0.order, mirror: g0.mirror, group: grp(g0.order, g0.mirror),
    colorOrder: g1.order, colorMirror: g1.mirror, colorGroup: grp(g1.order, g1.mirror),
    center: g0.center, axes: g0.axes, colorAxes: g1.axes, text: [], defects: [], poses, source,
  };
  const hex = items.some((it) => it.rotSym === 6);
  const L = items.length >= 3 ? lattice(items, tol) : null;
  if (L) {
    out.periods = periodsOf(items, false, tol, L);
    out.colorPeriods = periodsOf(items, true, tol, L);
  }
  const colourways = new Set(items.map((it) => it.clabel)).size;
  const words = (o: number, m: boolean) => (o > 1 ? `${o}-fold${m ? ' with mirrors' : ''}` : m ? 'mirror only' : 'no symmetry');
  if (out.group === out.colorGroup || colourways <= new Set(items.map((it) => it.label)).size) {
    out.text.push(`Layout: ${out.group} (${words(out.order, out.mirror)}).`);
  } else {
    out.text.push(`Layout: ${out.group} ignoring colour, ${out.colorGroup} with colours (${words(out.colorOrder, out.colorMirror)}).`);
  }
  if (out.colorPeriods?.length && colourways > 1) {
    const basic = out.colorPeriods.every((p) => Math.abs(p.across) + Math.abs(p.down) === 1);
    if (!basic) out.text.push(`Colourways repeat every ${periodWords(out.colorPeriods, hex)}.`);
  }
  // defects: touching but not joined
  const joined = new Set<string>();
  for (const P of piecesOf(graph)) for (const j of P.joins ?? []) { joined.add(`${j.piece}|${j.to}`); joined.add(`${j.to}|${j.piece}`); }
  const byId = new Map(items.map((it) => [it.piece, it]));
  let touching = 0;
  const unjoined: AssemblyDefect[] = [];
  for (const it of items) {
    const S = sidesOf(graph, it.piece);
    if (S.shape !== 'polygon') continue;
    for (const sd of S.sides) {
      const a = ((90 - ((sd.index - 1) * 360) / S.n + it.phi) * Math.PI) / 180;
      const nb = items.find((o) => {
        if (o === it) return false;
        const dx = o.p.x - it.p.x, dy = o.p.y - it.p.y, d = Math.hypot(dx, dy);
        if (d > dmin * 1.2) return false;
        return Math.abs(Math.atan2(Math.sin(Math.atan2(dy, dx) - a), Math.cos(Math.atan2(dy, dx) - a))) < (12 * Math.PI) / 180;
      });
      if (nb && it.piece > nb.piece) touching++;
      if (nb && !joined.has(`${it.piece}|${nb.piece}`) && it.piece > nb.piece) {
        const nm = (id: number) => graph.pieces?.[id]?.name ?? '';
        unjoined.push({ piece: it.piece, side: sd.index, message: `${nm(it.piece)} is not joined on side ${sd.index} to ${nm(nb.piece)}, though they touch there.` });
      }
    }
  }
  // (an arrangement mostly not joined is not finished yet, or sewn later: not a defect)
  if (unjoined.length && unjoined.length <= Math.max(1, touching * 0.25)) out.defects.push(...unjoined);
  // a colourway that breaks an otherwise periodic arrangement
  if (L && colourways > 1 && out.colorPeriods && out.colorPeriods.length < (L.a2 ? 2 : 1)) {
    const at = (q: Pt) => items.find((o) => Math.hypot(o.p.x - q.x, o.p.y - q.y) < tol);
    let best: { bad: Item[]; v: Pt } | undefined;
    for (let i = 0; i <= 3; i++) for (let j = 0; j <= 3; j++) {
      if (!i && !j) continue;
      const v = { x: i * L.a1.x + j * (L.a2?.x ?? 0), y: i * L.a1.y + j * (L.a2?.y ?? 0) };
      const votes = new Map<Item, number>();
      let pairs = 0, mism = 0;
      for (const it of items) {
        const o = at({ x: it.p.x + v.x, y: it.p.y + v.y });
        if (!o) continue;
        pairs++;
        if (o.clabel !== it.clabel) { mism++; votes.set(it, (votes.get(it) ?? 0) + 1); votes.set(o, (votes.get(o) ?? 0) + 1); }
      }
      if (pairs < items.length / 3 || !mism) continue;
      const bad = [...votes].filter(([, k]) => k >= 2 || items.length < 6).map(([x]) => x);
      if (bad.length && bad.length <= Math.max(1, Math.floor(items.length / 10)) && (!best || bad.length < best.bad.length)) best = { bad, v };
    }
    if (best) for (const b of best.bad) {
      out.defects.push({ piece: b.piece, message: `${graph.pieces?.[b.piece]?.name ?? ''} breaks the colourway pattern (the others repeat regularly).` });
    }
  }
  void byId;
  for (const d of out.defects) out.text.push(d.message);
  return out;
}

/** Per definition: the symmetry of its first copy (and of any copy that differs). */
export function pieceSymmetries(graph: Graph, analyze: (g: Graph) => { order: number; mirror: boolean; group: string; applicable: boolean }): PieceSymmetryEntry[] {
  const pieces = piecesOf(graph).filter((p) => p.role === 'piece' && p.firstNode >= 0);
  const byDef = new Map<string, number[]>();
  for (const P of pieces) { const k = P.def ?? P.name; const l = byDef.get(k); if (l) l.push(P.id); else byDef.set(k, [P.id]); }
  const sig = (id: number) => {
    const g = pieceView(graph, id).graph;
    return JSON.stringify(g.nodes.map((n) => [n.type, n.round, n.into, n.role ?? '', n.countsAs ?? '', n.tag ?? '', n.loop ?? '']));
  };
  const out: PieceSymmetryEntry[] = [];
  for (const [def, ids] of byDef) {
    const r = analyze(pieceGraph(graph, ids[0]));
    const s0 = sig(ids[0]);
    const variants: { piece: number; group: string }[] = [];
    for (const id of ids.slice(1)) {
      if (sig(id) === s0) continue;
      const rv = analyze(pieceGraph(graph, id));
      variants.push({ piece: id, group: rv.applicable ? rv.group : 'rows' });
    }
    const group = r.applicable ? r.group : 'rows';
    const e: PieceSymmetryEntry = {
      def, pieces: ids, order: r.order, mirror: r.mirror, group,
      text: `${def}: ${r.applicable ? group : 'worked in rows'}${ids.length > 1 ? ` (${ids.length} copies)` : ''}`,
    };
    if (variants.length) e.variants = variants;
    out.push(e);
  }
  return out;
}
