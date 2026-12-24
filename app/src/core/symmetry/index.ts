/**
 * Symmetry analysis of a stitch graph (pure; no DOM). Method and limits: README.md here.
 *
 *   analyzeSymmetry(graph) → SymmetryReport
 *     per round: own rotational order, cumulative order of the piece so far, mirror symmetry,
 *     "almost symmetric" defects (a typo in one repeat) with the nodes that break the repeat;
 *     whole piece: order, dihedral or cyclic group label, plain-language summary, and a drawing
 *     frame (sector boundaries and mirror axes on the outermost round) for chart overlays.
 */
import type { Graph } from '../graph';
import { buildSequences, type Elem, type Leg, type RoundSeq } from './sequence';
import { analyzeArrangement, pieceSymmetries, type AssemblySymmetry, type PieceSymmetryEntry, type PiecePose } from './assembly';
import { piecesOf, pieceView } from '../project/pieces';

export { analyzeArrangement, pieceSymmetries, solvePlaces } from './assembly';
export type { AssemblySymmetry, AssemblyDefect, PieceSymmetryEntry, PiecePose } from './assembly';

export type { Elem, Leg, RoundSeq } from './sequence';
export { buildSequences } from './sequence';

export interface SymmetryDefect {
  round: number;
  /** Node ids that break the round's dominant repeat. */
  nodes: number[];
  message: string;
  /** The order the round would have without this defect. */
  order?: number;
  /** 1-based stitch numbers (within the round) around the defect, for messages and jumping. */
  stitches?: [number, number];
}
export interface RoundSymmetry {
  round: number;
  label: string;
  /** Rotational order of this round on its own (1 = no repeat). */
  order: number;
  /** True if one repeat reads the same forwards and backwards (dihedral / mirror symmetry). */
  mirror: boolean;
  /** Stitch-counting nodes per repeat. */
  period: number;
  /** Order the round would have without its defects, when that is higher than `order`. */
  nearOrder?: number;
  defects: SymmetryDefect[];
  /** Order of the piece from the centre up to and including this round. */
  cumulative?: number;
  /** The piece up to this round is mirror-symmetric. */
  cumulativeMirror?: boolean;
  /** Number of structural elements (stitches, chain spaces, picots) in the round. */
  elements?: number;
}
/**
 * Where to draw the symmetry on a chart: positions on `round`'s element sequence, in element
 * units (an integer = through that element, x.5 = between element x and x+1, wrapping).
 */
export interface SymmetryFrame {
  round: number;
  /** Representative node id of every element of `round` (chart positions come from these). */
  elementNodes: number[];
  /** `order` sector boundaries; sector 0 (from sectors[0] to sectors[1]) is one repeat. */
  sectors: number[];
  /** Mirror axes as half-lines from the centre (2·order of them) when the piece is dihedral. */
  axes: number[];
}
export interface SymmetryReport {
  /** Rotational order of the whole piece: the largest n for which every round is n-fold. */
  order: number;
  /** Whole piece mirror-symmetric (dihedral D_n rather than cyclic C_n). */
  mirror: boolean;
  /** 'D6', 'C12', 'C1'… */
  group: string;
  rounds: RoundSymmetry[];
  defects: SymmetryDefect[];
  /** Plain-language summary lines. */
  summary: string[];
  /** False for pieces worked in rows. */
  applicable: boolean;
  /** Drawing frame for chart overlays (absent when not applicable). */
  frame?: SymmetryFrame;
  /**
   * Multi-piece patterns (spec/project.md): the symmetry of each definition (its first copy cut
   * out with `pieceGraph`, joins read as the chains they replace) and of the arrangement. Then
   * `order` / `mirror` / `group` are the arrangement's (ignoring colour), `rounds` the first
   * piece's, `defects` the pieces' (global node ids) — absent for a single-piece pattern.
   */
  pieces?: PieceSymmetryEntry[];
  assembly?: AssemblySymmetry;
  /** The pieces are sewn together in space (a stuffed animal): there is no arrangement on the page to speak of. */
  sewn?: true;
  /** The declared group (SymmetryOptions.intended) and how the stitches bear it out. */
  intended?: IntendedSymmetry;
}

export interface SymmetryOptions {
  /** Placements of a project's pieces (e.g. the chart's solved ones); default `Piece.place`, else solved from the joins. */
  poses?: Map<number, PiecePose>;
  /**
   * The group the design declares (`symmetry: C8 (rotation only, by design)` / `symmetry: D8`, the
   * pattern's `meta.extra.symmetry`; `declaredSymmetry(meta)`). A declared rotation-only group is the
   * design's intent, not a defect: the report says so (`intended`) and in its summary.
   */
  intended?: string;
  /**
   * How a foundation chain (an oval's, worked on both sides) is read: 'line' (default) — a line of
   * chains, which the half turn takes end for end; 'ring' — a ring of chains that can only be turned,
   * as the analysis read it before 2026-12-09. The oval generator declares its header from the 'ring'
   * reading so that its patterns keep their text (docs/generators_v7_plan.md).
   */
  foundation?: 'line' | 'ring';
}

/** What the analysis says about a declared group (SymmetryReport.intended). */
export interface IntendedSymmetry {
  /** 'C8', 'D8' as declared. */
  group: string;
  order: number;
  mirror: boolean;
  /**
   * 'as declared': the stitches have the declared group (a declared C_n with no mirror is the
   * design, not a defect); 'mirror in the design': declared D_n, the stitches read C_n of the same
   * order (increases or skips fall to one side within some repeats); 'mirror too': declared C_n,
   * the stitches are D_n; 'lower order': the stitches repeat fewer times than declared.
   */
  status: 'as declared' | 'mirror in the design' | 'mirror too' | 'lower order';
  message: string;
}

/** The group a pattern declares in its `symmetry:` header (kept in meta.extra), or undefined. */
export function declaredSymmetry(meta: { extra?: Record<string, string> } | undefined): string | undefined {
  const v = meta?.extra?.symmetry?.trim();
  const m = v ? /^([CD])(\d+)\b/.exec(v) : null;
  return m ? `${m[1]}${m[2]}` : undefined;
}

/** Compare a declared group with what the stitches have. */
export function intendedOf(declared: string, order: number, mirror: boolean): IntendedSymmetry | undefined {
  const m = /^([CD])(\d+)$/.exec(declared);
  if (!m) return undefined;
  const dMirror = m[1] === 'D', n = Number(m[2]);
  const found = `${mirror ? 'D' : 'C'}${order}`;
  const base = { group: declared, order: n, mirror: dMirror };
  if (order % n !== 0) {
    return { ...base, status: 'lower order', message: `Declared ${declared}, but the stitches repeat ${order} time${order === 1 ? '' : 's'} round (${found}).` };
  }
  if (!dMirror && !mirror) {
    return { ...base, status: 'as declared', message: `Rotation only, as designed (${declared}): the leaning zones turn one way, so there are no mirror axes — intended, not a defect.` };
  }
  if (!dMirror && mirror) {
    return { ...base, status: 'mirror too', message: `Declared rotation only (${declared}); the stitches are mirror-symmetric as well (${found}).` };
  }
  if (mirror) return { ...base, status: 'as declared', message: `Mirror-symmetric, as designed (${declared}).` };
  return { ...base, status: 'mirror in the design', message: `Designed ${declared}: every zone is mirror-symmetric; the stitches read ${found} because increases or skips fall to one side of some repeats (as in any solid circle).` };
}

// ------------------------------------------------------------------------------------------------

const mod = (a: number, m: number) => ((a % m) + m) % m;

function divisorsDesc(n: number): number[] {
  const out: number[] = [];
  for (let d = 1; d * d <= n; d++) if (n % d === 0) { out.push(d); if (d * d !== n) out.push(n / d); }
  return out.sort((a, b) => b - a);
}
function gcd(a: number, b: number): number { while (b) [a, b] = [b, a % b]; return a; }

/** A gap leg (between two stitches) is marked with its span: it is not the leg into stitch a. */
const gapMark = (l: Leg) => (l.gap ? `^${l.gap}` : '');
function fullLabel(e: Elem): string {
  return `${e.base}|${e.legs.map((l) => (l.sub >= 0 ? `${l.tl}@${l.sub}` : l.tl) + gapMark(l)).join(',')}`;
}
function mirrorLabel(e: Elem): string {
  return `${e.base}|${[...e.legs].reverse().map((l) => (l.sub >= 0 ? `${l.tl}@${l.size - 1 - l.sub}` : l.tl) + gapMark(l)).join(',')}`;
}

class Interner {
  private m = new Map<string, number>();
  id(s: string): number { let v = this.m.get(s); if (v === undefined) { v = this.m.size; this.m.set(s, v); } return v; }
}

interface Ctx {
  seqs: RoundSeq[];
  L: number[];
  lab: number[][];
  mir: number[][];
  /**
   * A foundation chain (an oval's, worked on both sides): a line of chains, not a cycle. A line
   * maps onto itself only unchanged or end for end (chain j ↔ chain L − 1 − j); it cannot be shifted.
   */
  lin: boolean[];
}

/** How the legs into a foundation line move: 'id' (unchanged), 'rev' (end for end), or either. */
type LineMap = 'id' | 'rev';
/** Of the maps still possible for the legs into a line, those this leg (a → b) allows. */
function lineMaps(was: Set<LineMap> | undefined, a: number, b: number, Lq: number, gap = 0): Set<LineMap> {
  const out = new Set<LineMap>();
  for (const m of was ?? (['id', 'rev'] as LineMap[])) {
    if (m === 'id' ? a === b : a + b + gap === Lq - 1) out.add(m);
  }
  return out;
}

/**
 * Is round r invariant under shifting its elements by p, with anchors in round q moving by
 * shift(q)? shift(q) === null: any constant shift (determined from the first leg into q).
 */
function rotOK(c: Ctx, r: number, p: number, shift: (q: number) => number | null | LineMap): boolean {
  const L = c.L[r], lab = c.lab[r], el = c.seqs[r].elems;
  const D = new Map<number, number>();
  const M = new Map<number, Set<LineMap>>();
  for (let i = 0; i < L; i++) {
    const j = (i + p) % L;
    if (lab[i] !== lab[j]) return false;
    const a = el[i].legs, b = el[j].legs;
    if (a.length !== b.length) return false;
    for (let k = 0; k < a.length; k++) {
      const q = a[k].round;
      if (q < 0 || a[k].pos < 0) continue;
      if (b[k].round !== q) return false;
      const Lq = c.L[q];
      if (!Lq) continue;
      let s = shift(q);
      if (c.lin[q]) {
        // a line is not shifted: its legs stay put or go end for end (the half turn of an oval)
        const m = lineMaps(s === 'id' || s === 'rev' ? new Set([s]) : M.get(q), a[k].pos, b[k].pos, Lq);
        if (!m.size) return false;
        M.set(q, m);
        continue;
      }
      if (s === 'id' || s === 'rev') return false;
      if (s === null) {
        const known = D.get(q);
        const d = mod(b[k].pos - a[k].pos, Lq);
        if (known === undefined) { D.set(q, d); continue; }
        s = known;
      }
      if (mod(a[k].pos + s, Lq) !== b[k].pos) return false;
    }
  }
  return true;
}

/**
 * Valid mirror centres of round r: c such that element c−i is the mirror image of element i,
 * with anchors in round q mirrored about some centre c'_q (accepted by `okPrev`). Candidates are
 * tested modulo `p` (the reflection classes under the round's rotations).
 */
function mirrorCentres(c: Ctx, r: number, p: number, okPrev: (q: number, cq: number) => boolean, limit = Infinity): number[] {
  const L = c.L[r], lab = c.lab[r], mir = c.mir[r], el = c.seqs[r].elems;
  const out: number[] = [];
  for (let cc = 0; cc < Math.min(p, L) && out.length < limit; cc++) {
    let ok = true;
    const C = new Map<number, number>();
    const Mq = new Map<number, Set<LineMap>>();
    for (let i = 0; i < L && ok; i++) {
      const j = mod(cc - i, L);
      if (lab[j] !== mir[i]) { ok = false; break; }
      const a = el[i].legs, b = el[j].legs;
      if (a.length !== b.length) { ok = false; break; }
      for (let k = 0; k < a.length; k++) {
        const bk = b[a.length - 1 - k];
        const q = a[k].round;
        if (q < 0 || a[k].pos < 0) continue;
        if (bk.round !== q || bk.gap !== a[k].gap) { ok = false; break; }
        const Lq = c.L[q];
        if (!Lq) continue;
        if (c.lin[q]) {
          // a mirror of the round leaves a foundation line as it is (the axis along the line) or
          // turns it end for end (the axis across it); both are symmetries of a line
          const m = lineMaps(Mq.get(q), a[k].pos, bk.pos, Lq, a[k].gap);
          if (!m.size) { ok = false; break; }
          Mq.set(q, m);
          continue;
        }
        // a gap leg sits at pos + gap/2: the gap after a[k] mirrors onto the gap after bk
        const cq = mod(a[k].pos + bk.pos + a[k].gap, Lq);
        const known = C.get(q);
        if (known === undefined) C.set(q, cq);
        else if (known !== cq) { ok = false; break; }
      }
    }
    if (!ok) continue;
    for (const [q, cq] of C) if (!okPrev(q, cq)) { ok = false; break; }
    if (ok) out.push(cc);
  }
  return out;
}

// ---------------------------------------------------------------- defects ("almost symmetric")

interface Tok { id: number; parts: { base: string; tls: string; deltas: string } }

/** Own-structure tokens: element label + (repaired) target labels + how far each leg advances. */
function defectTokens(c: Ctx, r: number, repaired: string[][], removed: Set<number>[], missing: Map<number, number>[], intern: Interner): Tok[] {
  const el = c.seqs[r].elems;
  // positions as if the surplus items found in lower rounds were not there, and the items a repeat
  // cut short lacks were (an extra stitch in one repeat, or a repeat stopped early, must not make the
  // next round look displaced)
  const at = (q: number, pos: number) => {
    let k = 0;
    for (const x of removed[q] ?? []) if (x < pos) k++;
    for (const [x, m] of missing[q] ?? []) if (x <= pos) k -= m;
    return pos - k;
  };
  const len = (q: number) => { let k = c.L[q] - (removed[q]?.size ?? 0); for (const m of missing[q]?.values() ?? []) k += m; return k; };
  const last = new Map<number, number>();
  // last leg position per round, cyclically: start from the final anchored element
  for (let i = el.length - 1; i >= 0; i--) {
    for (let k = el[i].legs.length - 1; k >= 0; k--) {
      const l = el[i].legs[k];
      if (l.round >= 0 && l.pos >= 0 && !last.has(l.round)) last.set(l.round, at(l.round, l.pos));
    }
  }
  return el.map((e) => {
    const tls = e.legs.map((l) => {
      const t = l.round >= 0 && l.pos >= 0 ? (repaired[l.round]?.[l.pos] ?? l.tl) : l.tl;
      return l.sub >= 0 ? `${t}@${l.sub}` : t;
    }).join(',');
    const deltas = e.legs.map((l) => {
      if (l.round < 0 || l.pos < 0) return 'R';
      const Lq = len(l.round);
      const pos = at(l.round, l.pos);
      const prev = last.get(l.round);
      last.set(l.round, pos);
      // into a foundation line: how far along it, either way (the half turn runs the line backwards)
      const step = c.lin[l.round] ? Math.abs(pos - (prev ?? 0)) : mod(pos - (prev ?? 0), Lq);
      return prev === undefined ? '?' : `${l.round === r - 1 ? '' : `q${l.round}:`}${step}`;
    }).join(',');
    const parts = { base: e.base, tls, deltas };
    return { id: intern.id(`${parts.base}|${tls}|${deltas}`), parts };
  });
}

interface BlockResult { good: number; bad: { start: number; len: number }[]; word: number[]; wordStart: number }

/** Cover the cyclic token sequence with copies of its most frequent length-p word. */
function blocks(t: number[], p: number): BlockResult | null {
  const L = t.length;
  if (p < 1 || p > L) return null;
  const counts = new Map<string, { n: number; at: number }>();
  for (let s = 0; s < L; s++) {
    let k = '';
    for (let j = 0; j < p; j++) k += `${t[(s + j) % L]},`;
    const v = counts.get(k);
    if (v) v.n++; else counts.set(k, { n: 1, at: s });
  }
  let best: { n: number; at: number } | undefined;
  for (const v of counts.values()) if (!best || v.n > best.n) best = v;
  if (!best) return null;
  const word = Array.from({ length: p }, (_, j) => t[(best!.at + j) % L]);
  const isWord = (s: number) => { for (let j = 0; j < p; j++) if (t[(s + j) % L] !== word[j]) return false; return true; };
  const occ: boolean[] = Array.from({ length: L }, (_, s) => isWord(s));
  const walk = (start: number) => {
    let pos = 0, good = 0;
    const bad: { start: number; len: number }[] = [];
    while (pos < L) {
      const s = (start + pos) % L;
      if (occ[s] && pos + p <= L) { good++; pos += p; continue; }
      let k = 1;
      while (pos + k < L && !(occ[(start + pos + k) % L] && pos + k + p <= L)) k++;
      bad.push({ start: s, len: k });
      pos += k;
    }
    // merge bad stretches separated by at most one good copy (a displaced stitch touches two copies)
    const merged: { start: number; len: number }[] = [];
    for (const x of bad) {
      const prev = merged[merged.length - 1];
      const off = mod(x.start - start, L);
      if (prev && off - (mod(prev.start - start, L) + prev.len) <= p) {
        const nl = off + x.len - mod(prev.start - start, L);
        good -= Math.round((nl - prev.len - x.len) / p);
        prev.len = nl;
      } else merged.push({ ...x });
    }
    return { good, bad: merged, word, wordStart: start };
  };
  let best2: BlockResult | null = null;
  for (let s = 0; s < L; s++) {
    if (!occ[s] || occ[mod(s - p, L)] && best2) continue;
    const r = walk(s);
    const len = (x: BlockResult) => x.bad.reduce((a, y) => a + y.len, 0);
    if (!best2 || r.bad.length < best2.bad.length || (r.bad.length === best2.bad.length && len(r) < len(best2))) best2 = r;
    if (best2.bad.length <= 1 && len(best2) <= p + 2) break;
  }
  return best2;
}

/** "dc, ch 1, dc, dc" → "dc, ch 1, 2 dc". */
function fmt(h: string[]): string {
  const runs: [string, number][] = [];
  for (const x of h) { const last = runs[runs.length - 1]; if (last && last[0] === x) last[1]++; else runs.push([x, 1]); }
  return runs.map(([x, k]) => (k > 1 ? `${k} ${x}` : x)).join(', ');
}

/**
 * Lengths of the common start and the common end of two token runs (not overlapping): by whole
 * token (stitch, targets, advance), or — when that leaves a change rather than items only added or
 * only missing — by stitch alone if that does (a short last repeat whose first stitch moved).
 */
function commonEnds(seg: Tok[], ref: Tok[]): [number, number] {
  const full = ends(seg.map((x) => String(x.id)), ref.map((x) => String(x.id)));
  if (full[0] + full[1] === Math.min(seg.length, ref.length)) return full;
  const base = ends(seg.map((x) => x.parts.base), ref.map((x) => x.parts.base));
  return base[0] + base[1] === Math.min(seg.length, ref.length) ? base : full;
}
function ends(A: string[], B: string[]): [number, number] {
  let a = 0;
  while (a < A.length && a < B.length && A[a] === B[a]) a++;
  let z = 0;
  while (z < A.length - a && z < B.length - a && A[A.length - 1 - z] === B[B.length - 1 - z]) z++;
  return [a, z];
}

function describeDiff(seg: Tok[], ref: Tok[], humanSeg: string[], humanRef: string[]): string {
  if (seg.length === ref.length) {
    for (let i = 0; i < seg.length; i++) {
      const a = seg[i].parts, b = ref[i].parts;
      if (a.base !== b.base) return `one repeat has ${humanSeg[i]} where the others have ${humanRef[i]}`;
    }
    for (let i = 0; i < seg.length; i++) {
      const a = seg[i].parts, b = ref[i].parts;
      if (a.tls !== b.tls) {
        const w = (s: string) => s.split(',').map((x) => x.replace(/@\d+$/, '').replace(/^sp(\d+)$/, 'ch-$1 sp')).join(' + ');
        return `one repeat works a ${humanSeg[i]} into ${w(a.tls)} where the others work into ${w(b.tls)}`;
      }
    }
    for (let i = 0; i < seg.length; i++) {
      const a = seg[i].parts, b = ref[i].parts;
      if (a.deltas !== b.deltas) {
        const sk = (d: string) => {
          const v = Number(d.split(',')[0]);
          return Number.isFinite(v) ? (v === 0 ? 'works into the same place' : v === 1 ? 'goes into the next place' : `skips ${v - 1}`) : 'is placed differently';
        };
        return `one repeat ${sk(a.deltas)} before its ${humanSeg[i]} where the others ${sk(b.deltas).replace(/^works/, 'work').replace(/^goes/, 'go').replace(/^skips/, 'skip').replace(/^is/, 'are')}`;
      }
    }
    return 'one repeat is worked differently';
  }
  // what differs between the common start and the common end (by stitch): "ch 1, dc where the
  // others have ch 3", "lacks 11 items (11 sc)", "1 extra item (sc)"
  const [a, z] = commonEnds(seg, ref);
  const A = seg, B = ref;
  const sm = humanSeg.slice(a, A.length - z), rm = humanRef.slice(a, B.length - z);
  if (!rm.length && sm.length) return `one repeat has ${sm.length} extra item${sm.length > 1 ? 's' : ''} (${fmt(sm)})`;
  if (!sm.length && rm.length) return `one repeat lacks ${rm.length} item${rm.length > 1 ? 's' : ''} (${fmt(rm)})`;
  if (sm.length + rm.length <= 8) return `one repeat has ${fmt(sm)} where the others have ${fmt(rm)}`;
  return seg.length > ref.length
    ? `one repeat has ${seg.length - ref.length} extra item${seg.length - ref.length > 1 ? 's' : ''} (${fmt(humanSeg)} where the others have ${fmt(humanRef)})`
    : `one repeat is short by ${ref.length - seg.length} item${ref.length - seg.length > 1 ? 's' : ''} (${fmt(humanSeg)} where the others have ${fmt(humanRef)})`;
}

// ---------------------------------------------------------------- main

export function analyzeSymmetry(graph: Graph, opts: SymmetryOptions = {}): SymmetryReport {
  const r = graph.pieces && graph.pieces.length ? analyzeProject(graph, opts) : analyzeSingle(graph, opts);
  if (!opts.intended || !r.applicable) return r;
  // a declared group: say how the stitches bear it out, right after the whole-piece line
  const intended = intendedOf(opts.intended, r.order, r.mirror);
  if (!intended) return r;
  return { ...r, intended, summary: [r.summary[0], intended.message, ...r.summary.slice(1)] };
}

/** A multi-piece pattern: each definition on its own, and the arrangement (assembly.ts). */
function analyzeProject(graph: Graph, opts: SymmetryOptions): SymmetryReport {
  const singles = new Map<Graph, SymmetryReport>();
  const one = (g: Graph) => { let r = singles.get(g); if (!r) { r = analyzeSingle(g, opts); singles.set(g, r); } return r; };
  const pieces = pieceSymmetries(graph, one);
  // (parts sewn together in space have no arrangement on the page)
  const assembly = graph.sewing ? undefined : analyzeArrangement(graph, opts.poses);
  const all = piecesOf(graph);
  // the pieces' own defects, once per definition, on its first copy (global ids)
  const defects: SymmetryDefect[] = [];
  let rounds: RoundSymmetry[] = [];
  for (const e of pieces) {
    const id = e.pieces[0];
    const v = pieceView(graph, id);
    const r = one(v.graph);
    const P = all[id];
    const mapped = r.rounds.map((x) => ({
      ...x, round: v.rounds[x.round] ?? x.round, label: `${P.name}, ${x.label}`,
      defects: x.defects.map((d) => ({ ...d, round: v.rounds[d.round] ?? d.round, nodes: d.nodes.map((n) => v.nodes[n]), message: `${e.def}, ${d.message}` })),
    }));
    if (!rounds.length) rounds = mapped;
    // (and an ear or an arm is worked in halves: "almost 3-fold" is no fault in it)
    if (!graph.sewing) for (const x of mapped) defects.push(...x.defects);
  }
  for (const d of assembly?.defects ?? []) {
    const P = all[d.piece];
    const R = graph.rounds[P.lastRound];
    const nodes: number[] = [];
    for (let k = R?.first ?? -1; k >= 0 && k <= R.last; k++) nodes.push(k);
    defects.push({ round: P.lastRound, nodes, message: d.message });
  }
  const order = assembly?.order ?? 1, mirror = assembly?.mirror ?? false;
  const summary = [
    `Pieces: ${pieces.map((e) => e.text).join('; ')}.`,
    ...(assembly?.text ?? []),
    ...pieces.flatMap((e) => (e.variants ?? []).map((x) => `${all[x.piece].name} differs from the other copies of ${e.def}: ${x.group}.`)),
    ...defects.filter((d) => !assembly?.defects.some((a) => a.message === d.message)).map((d) => d.message),
  ];
  return { order, mirror, group: `${mirror ? 'D' : 'C'}${order}`, rounds, defects, summary, applicable: true, pieces, ...(assembly ? { assembly } : {}), ...(graph.sewing ? { sewn: true as const } : {}) };
}

function analyzeSingle(graph: Graph, opts: SymmetryOptions = {}): SymmetryReport {
  const S = buildSequences(graph, { slipLoopAnchors: true });
  if (!S.applicable) {
    return {
      order: 1, mirror: false, group: 'C1', rounds: [], defects: [], applicable: false,
      summary: ['Worked in rows — rotational symmetry applies to pieces worked in the round.'],
    };
  }
  const intern = new Interner();
  const c: Ctx = {
    seqs: S.rounds,
    L: S.rounds.map((r) => r.elems.length),
    lab: S.rounds.map((r) => r.elems.map((e) => intern.id(fullLabel(e)))),
    mir: S.rounds.map((r) => r.elems.map((e) => intern.id(mirrorLabel(e)))),
    // a foundation chain of plain chains (an oval's): a line (see Ctx.lin)
    lin: S.rounds.map((r) => opts.foundation !== 'ring' && graph.rounds[r.round]?.kind === 'foundation' && r.elems.length > 0 && r.elems.every((e) => e.kind === 'ch' && !e.legs.length)),
  };
  const nR = S.rounds.length;
  const cum: number[] = new Array(nR).fill(0);
  const own: number[] = new Array(nR).fill(1);
  const ownMirror: boolean[] = new Array(nR).fill(false);
  // mirror centres of the piece so far, as residues modulo L_r / cum_r (null: round has no elements)
  const S_m: (Set<number> | null)[] = new Array(nR).fill(null);
  const cumMirror: boolean[] = new Array(nR).fill(false);
  let cumPrev = 0; // 0 = unconstrained
  let mirrorAlive = true;

  for (let r = 0; r < nR; r++) {
    const L = c.L[r];
    if (!L) { cum[r] = cumPrev; cumMirror[r] = mirrorAlive; continue; }
    if (c.lin[r]) {
      // a line of chains: the half turn (end for end) and the two mirrors (along it, across it) —
      // D2 — whatever its length; the rounds on it decide which of these the piece keeps
      own[r] = 2; ownMirror[r] = true;
      cum[r] = cumPrev === 0 ? 2 : gcd(2, cumPrev);
      cumPrev = cum[r];
      cumMirror[r] = mirrorAlive;
      continue;
    }
    // own order
    for (const n of divisorsDesc(L)) if (rotOK(c, r, L / n, () => null)) { own[r] = n; break; }
    // cumulative order
    const bound = cumPrev === 0 ? L : gcd(L, cumPrev);
    const dir = S.rounds[r].dir;
    let cr = 1;
    for (const n of divisorsDesc(bound)) {
      const ok = rotOK(c, r, L / n, (q) => {
        const Lq = c.L[q];
        // a foundation line: unchanged by the whole turn, end for end by the half turn
        if (c.lin[q]) return n === 1 ? 'id' : n === 2 ? 'rev' : NaN;
        if (Lq % n !== 0) return NaN; // impossible → mismatch
        return mod(dir * S.rounds[q].dir * (Lq / n), Lq);
      });
      if (ok) { cr = n; break; }
    }
    cum[r] = cr;
    cumPrev = cr;
    // own mirror (anchors mirrored about any centre)
    ownMirror[r] = mirrorCentres(c, r, L / own[r], () => true, 1).length > 0;
    // cumulative mirror
    if (mirrorAlive) {
      const centres = mirrorCentres(c, r, L / cr, (q, cq) => {
        if (c.lin[q]) return true;
        const Sq = S_m[q];
        if (!Sq) return true;
        const pq = c.L[q] / cum[q];
        return Sq.has(mod(cq, pq));
      });
      if (centres.length) S_m[r] = new Set(centres); else mirrorAlive = false;
    }
    cumMirror[r] = mirrorAlive;
  }

  // ---- defects
  const repaired: string[][] = S.rounds.map((r) => r.elems.map((e) => e.base));
  const removed: Set<number>[] = S.rounds.map(() => new Set<number>());
  /** per round: items a repeat cut short lacks, as position (the element after them) → count */
  const missing: Map<number, number>[] = S.rounds.map(() => new Map<number, number>());
  const defects: SymmetryDefect[] = [];
  const near: (number | undefined)[] = new Array(nR).fill(undefined);
  const dIntern = new Interner();
  let cumBefore = 0;
  for (let r = 0; r < nR; r++) {
    const L = c.L[r];
    if (!L) continue;
    // a foundation line has no repeat to break: it hands on its own symmetry (the half turn)
    if (c.lin[r]) { cumBefore = cum[r]; continue; }
    const toks = defectTokens(c, r, repaired, removed, missing, dIntern);
    const t = toks.map((x) => x.id);
    // the order this round "should" have: what the piece had below it, else the next round's own
    // order — or, when a stray item here also breaks the next round's repeat (its anchors), the own
    // order of the first round above that repeats at all
    const cands: number[] = [];
    if (cumBefore > 1) cands.push(cumBefore);
    const above = own.findIndex((o, q) => q > r && c.L[q] > 0 && o > 1);
    if (above === r + 1 || (above > r + 1 && cumBefore <= 1)) cands.push(gcd(own[above], cumBefore || own[above]));
    let ownT = 1;
    for (const n of divisorsDesc(L)) {
      let ok = true;
      const p = L / n;
      for (let i = 0; i < L && ok; i++) if (t[i] !== t[(i + p) % L]) ok = false;
      if (ok) { ownT = n; break; }
    }
    const tried = new Set<number>();
    let found: SymmetryDefect | undefined;
    for (const top of cands) {
      for (const n of divisorsDesc(top)) {
        if (found || n <= Math.max(ownT, 1) || n < 2 || tried.has(n) || ownT % n === 0) continue;
        tried.add(n);
        const maxBad = Math.max(1, Math.floor(n / 6));
        // the repeat length: L / n rounded, else (one repeat cut short or run long by up to a whole
        // repeat less one item — a last repeat that stops where the round began) the nearest length
        // whose n copies cover all but one stretch
        const p0 = Math.round(L / n);
        const lengths = [p0];
        for (let d = 1; d <= p0; d++) for (const q of [p0 + d, p0 - d]) if (q >= 2 && Math.abs(n * q - L) < q) lengths.push(q);
        let p = 0, b: BlockResult | null = null, badLen = 0;
        for (const q of lengths) {
          if (q < 1 || (q === p0 && Math.abs(L - n * q) > Math.max(2, Math.floor(q / 2)))) continue;
          const bq = blocks(t, q);
          if (!bq) continue;
          const bl = bq.bad.reduce((a, x) => a + x.len, 0);
          // p0: a few stray stretches; another length: exactly one stretch shorter or longer than a repeat
          const ok = q === p0
            ? !(bq.bad.length === 0 || bq.bad.length > maxBad || bq.good < n - 2 * maxBad || bl > bq.bad.length * (2 * q + 2))
            : bq.bad.length === 1 && bq.good === n - 1 && bl === L - (n - 1) * q && bl !== q;
          if (ok) { p = q; b = bq; badLen = bl; break; }
        }
        if (!b) continue;
        const el = S.rounds[r].elems;
        // only surplus: n whole copies and a few items between them (an extra stitch, not a changed one)
        const surplus = b.good === n && badLen === L - n * p && b.bad.every((x) => x.len < p);
        // a near-symmetry is a round of exact copies with a slip in it: when the items that differ from
        // the good copies are more than a quarter of the round, the round is not "n-fold except" (three
        // deliberately unequal divisions are not a broken 3-fold), and nothing is reported. Corpus and
        // fixtures: the largest slip kept is 4 items of 19 (21%), the smallest dropped 20 of 60 (33%).
        const differing = (seg: { start: number; len: number }) => {
          if (surplus) return seg.len;
          const o = mod(seg.start - b!.wordStart, p);
          const ref = Array.from({ length: p }, (_, j) => toks[(b!.wordStart + ((o + j) % p)) % L]);
          const idx = Array.from({ length: seg.len }, (_, j) => toks[(seg.start + j) % L]);
          if (seg.len === p) return idx.filter((x, j) => x.id !== ref[j].id).length;
          const [a, z] = commonEnds(idx, ref);
          return Math.max(seg.len - a - z, p - a - z);
        };
        if (4 * b.bad.reduce((x, seg) => x + differing(seg), 0) > L) continue;
        const nodes: number[] = [];
        let msgs: string[] = [];
        let stA = Infinity, stB = -Infinity;
        /** a single stray stretch: its stitch numbers in working order (it may run across the round's start) */
        let numbersInOrder: number[] = [];
        // stitch numbers within the round
        const stitchNo = new Map<number, number>();
        let k = 0;
        for (const e of el) if (e.stitch) stitchNo.set(el.indexOf(e), ++k);
        for (const seg of b.bad) {
          const idx = Array.from({ length: seg.len }, (_, j) => (seg.start + j) % L);
          // a substitution in one copy: only the elements that differ from the good copies
          let hit = idx;
          if (seg.len === p) {
            const o = mod(seg.start - b.wordStart, p);
            const diff = idx.filter((i, j) => toks[i].id !== toks[(b.wordStart + ((o + j) % p)) % L].id);
            if (diff.length) hit = diff;
          } else if (!surplus) {
            // a repeat cut short or run long: the items between its common start and end with a
            // good copy (when items are only missing: the whole short repeat)
            const o = mod(seg.start - b.wordStart, p);
            const ref = Array.from({ length: p }, (_, j) => toks[(b.wordStart + ((o + j) % p)) % L]);
            const [a, z] = commonEnds(idx.map((i) => toks[i]), ref);
            const mid = idx.slice(a, seg.len - z);
            hit = mid.length ? mid : idx;
            // items only missing (one repeat stopped early): the rounds above see them put back
            if (!mid.length && seg.len < p && b.bad.length === 1) {
              const x = seg.start + a;
              missing[r].set(x >= L ? x - L : x, p - seg.len);
            }
          }
          hit.forEach((i) => nodes.push(...el[i].nodes));
          const numbers = hit.map((i) => stitchNo.get(i)).filter((x): x is number => x !== undefined);
          if (b.bad.length === 1) numbersInOrder = numbers;
          if (!numbers.length) {
            // a space only: name the stitches either side
            const a0 = hit[0], a1 = hit[hit.length - 1];
            for (let j = 1; j < L; j++) { const v = stitchNo.get(mod(a0 - j, L)); if (v) { numbers.push(v); break; } }
            for (let j = 1; j < L; j++) { const v = stitchNo.get((a1 + j) % L); if (v) { numbers.push(v); break; } }
          }
          if (numbers.length) { stA = Math.min(stA, ...numbers); stB = Math.max(stB, ...numbers); }
          // reference: the word aligned at the segment start
          // reference word tokens taken from a good copy
          const goodStart = b.wordStart;
          const refToks = Array.from({ length: p }, (_, j) => toks[(goodStart + j) % L]);
          const refHuman = Array.from({ length: p }, (_, j) => el[(goodStart + j) % L].human);
          // align the bad segment to the word when it is a substitution of a whole copy
          if (surplus) {
            idx.forEach((i) => removed[r].add(i));
            msgs.push(`there ${seg.len > 1 ? 'are' : 'is'} ${seg.len} extra item${seg.len > 1 ? 's' : ''} (${fmt(idx.map((i) => el[i].human))}) between two repeats`);
            continue;
          }
          let segToks = idx.map((i) => toks[i]);
          let segHuman = idx.map((i) => el[i].human);
          let refT = refToks, refH = refHuman;
          if (seg.len === p) {
            const o = mod(seg.start - goodStart, p);
            refT = Array.from({ length: p }, (_, j) => refToks[(o + j) % p]);
            refH = Array.from({ length: p }, (_, j) => refHuman[(o + j) % p]);
            // repair labels for the next round's view
            idx.forEach((i, j) => { if (refT[j].parts.base !== toks[i].parts.base) repaired[r][i] = refT[j].parts.base; });
          } else if (seg.len > 0) {
            // a repeat cut short or run long: compared with the copy aligned at its start
            const o = mod(seg.start - goodStart, p);
            refT = Array.from({ length: p }, (_, j) => refToks[(o + j) % p]);
            refH = Array.from({ length: p }, (_, j) => refHuman[(o + j) % p]);
          }
          msgs.push(describeDiff(segToks, refT, segHuman, refH));
        }
        msgs = [...new Set(msgs)];
        const span = (x: number, y: number) => (x === y ? `${x}` : `${x}–${y}`);
        const wrapAt = numbersInOrder.findIndex((x, i) => i > 0 && x < numbersInOrder[i - 1]);
        const where = !Number.isFinite(stA) ? ''
          : wrapAt > 0 ? ` near stitches ${span(numbersInOrder[0], numbersInOrder[wrapAt - 1])} and ${span(numbersInOrder[wrapAt], numbersInOrder[numbersInOrder.length - 1])}`
            : stA === stB ? ` near stitch ${stA}` : ` near stitches ${stA}–${stB}`;
        const label = S.rounds[r].label;
        found = {
          round: S.rounds[r].round, nodes: [...new Set(nodes)].sort((a, b2) => a - b2), order: n,
          message: `${label} is ${n}-fold except${where}: ${msgs.join('; ')}.`,
        };
        if (Number.isFinite(stA)) found.stitches = [stA, stB];
      }
      if (found) break;
    }
    if (found) { defects.push(found); near[r] = found.order; }
    cumBefore = found ? (cumBefore ? gcd(cumBefore, found.order!) : found.order!) : (cumBefore ? gcd(cumBefore, ownT) : ownT);
    if (cum[r] > cumBefore) cumBefore = cum[r];
  }

  // ---- assemble
  const rounds: RoundSymmetry[] = S.rounds.map((rs, r) => {
    const R = graph.rounds[rs.round];
    const out: RoundSymmetry = {
      round: rs.round, label: rs.label, order: own[r], mirror: ownMirror[r],
      period: own[r] ? Math.round((R?.stitchCount ?? 0) / own[r]) : 0,
      defects: defects.filter((d) => d.round === rs.round),
      cumulative: cum[r] || 1, cumulativeMirror: cumMirror[r], elements: c.L[r],
    };
    if (near[r] && near[r]! > own[r]) out.nearOrder = near[r];
    return out;
  });
  let lastR = -1;
  for (let r = nR - 1; r >= 0; r--) if (c.L[r]) { lastR = r; break; }
  const order = lastR >= 0 ? cum[lastR] || 1 : 1;
  const mirror = lastR >= 0 ? cumMirror[lastR] : false;
  const group = `${mirror ? 'D' : 'C'}${order}`;

  let frame: SymmetryFrame | undefined;
  if (lastR >= 0) {
    const L = c.L[lastR], p = L / order;
    const ms = S_m[lastR];
    const centre = mirror && ms && ms.size ? Math.min(...ms) : -1;
    const s0 = centre >= 0 ? centre / 2 : -0.5;
    frame = {
      round: S.rounds[lastR].round,
      elementNodes: S.rounds[lastR].elems.map((e) => e.rep),
      sectors: Array.from({ length: order }, (_, k) => mod(s0 + k * p, L)),
      axes: centre >= 0 ? Array.from({ length: 2 * order }, (_, k) => mod((centre + k * p) / 2, L)) : [],
    };
  }

  return { order, mirror, group, rounds, defects, summary: summarize(rounds, order, mirror, group, defects), applicable: true, frame };
}

function rangeLabel(rs: RoundSymmetry[], a: number, b: number): string {
  const la = rs[a].label, lb = rs[b].label;
  if (a === b) return la;
  const na = /(\d+)/.exec(la)?.[1], nb = /(\d+)/.exec(lb)?.[1];
  if (na && nb && /^Rnd/.test(la) && /^Rnd/.test(lb)) return `Rnds ${na}–${nb}`;
  return `${la} – ${lb}`;
}

function summarize(rounds: RoundSymmetry[], order: number, mirror: boolean, group: string, defects: SymmetryDefect[]): string[] {
  const out: string[] = [];
  const rs = rounds.filter((r) => (r.elements ?? 0) > 0);
  if (!rs.length) return ['No rounds to analyse.'];
  out.push(order > 1
    ? `Whole piece: ${order}-fold${mirror ? ' with mirror symmetry' : ''}.`
    : mirror ? 'Whole piece: no rotational repeat, but mirror-symmetric.' : 'Whole piece: no rotational symmetry.');
  const cums = rs.map((r) => r.cumulative ?? 1);
  if (cums.every((x) => x === cums[0])) {
    if (rs.length > 1) out.push(`Every round keeps it ${cums[0]}-fold.`);
  } else {
    let i = 0;
    while (i + 1 < rs.length && cums[i + 1] === cums[0]) i++;
    const parts = [`${rangeLabel(rs, 0, i)} ${i === 0 ? 'is' : 'are'} ${cums[0]}-fold`];
    for (let j = i + 1; j < rs.length; j++) {
      if (cums[j] !== cums[j - 1]) parts.push(`${rs[j].label} reduces it to ${cums[j]}`);
    }
    out.push(`${parts.join('; ')}.`);
  }
  const firstDefect = defects.length ? Math.min(...defects.map((d) => d.round)) : Infinity;
  const extra = rs.filter((r) => r.order > (r.cumulative ?? 1) && r.order > 1 && r.round < firstDefect);
  for (const r of extra.slice(0, 2)) {
    out.push(`${r.label} repeats ${r.order} times, but it sits on the rounds below so that the piece stays ${r.cumulative}-fold.`);
  }
  if (extra.length > 2) out.push(`(${extra.length - 2} more round${extra.length - 2 > 1 ? 's' : ''} repeat more often than the piece as a whole.)`);
  for (const d of defects) out.push(d.message);
  return out;
}
