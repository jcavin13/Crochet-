/**
 * Project compiler (spec/project.md): a `.cro` file with pieces, copies, joins, seams and a border
 * → one stitch graph with global ids and `graph.pieces`.
 *
 *  1. Every definition (`piece Name:`) is compiled once on its own (its diagnostics are reported
 *     once, named after the definition) — unless it writes explicit joins (`along side … of P`),
 *     which only make sense in place.
 *  2. The pieces are made in order (make lines, assembly sugar expanded by assembly.ts, or every
 *     definition once when the file has no make / assembly line) into one Compiler, which starts a
 *     new yarn for each piece. A copy is compiled from the definition's AST (parsed once).
 *     Join-as-you-go: the copy's last round gets a join plan (joins.ts) whose items are the explicit
 *     `along side b of P` / `sl st in … of it` items — the same code path as a hand-written join.
 *  3. Seams are seam pieces (one row of seam stitches), the border is a piece whose first round is
 *     worked into the assembly's perimeter (perimeter.ts).
 */
import { Compiler, Silent, TargetError, type CompileOptions, type CompileResult, type ExtSide, type JoinPlan, type PieceContext } from '../graph/compile';
import { anchorId, type Entry } from '../graph/targets';
import type {
  Diagnostic, DiagnosticCode, Graph, JoinMethod, Node, Pattern, Piece, PieceJoin, PiecePlace, Severity,
} from '../graph/types';
import type { AssemblyAst, BorderAst, DetailAst, HoldAst, Item, MakeAst, PatternAst, PieceDefAst, SeamAst, SewAst, Span } from '../notation/ast';
import { parsePieceShape } from '../notation/parser';
import { parseShapeFrom } from '../notation/headers';
import { paletteKey } from '../notation/headers';
import { paramsFor, stitchParam } from '../params';
import { expandAssembly } from './assembly';
import { blockedGeometry, type BlockedGeometry } from './geometry';
import { circleGeo, joinPoint, regularPolygonGeo, SEAM_GAP, solvePlacements, type PieceGeo, type PlaceEdge } from './layout';
import { pieceGraph } from './pieces';
import { analyzeFlatness } from '../flatness';
import { shapeWarning } from '../flatness/corners';
import { buildPlan, isMismatch, jaygMatch, mismatchMessage, seamPairs, seamStitch, type PlannedJoin } from './joins';
import { assemblyPerimeter } from './perimeter';
import { resolveSewing } from './sewing';
import { facing, facingWithPicots, sidesOf, sideWords, type PieceSides } from './sides';

const norm = (s: string) => s.trim().toLowerCase().replace(/\s+/g, ' ');

interface DefInfo {
  ast: PieceDefAst;
  /** compiled on its own (absent: it writes explicit joins, or it does not compile) */
  graph?: Graph;
  sides?: PieceSides;
  ok: boolean;
  /** compiled in place, in the project (it writes its own joins, or works into another piece) */
  contextual: boolean;
  /** it writes its own joins ("along side … of …", "… of it") */
  explicitJoins: boolean;
  /** it works into a round of another piece ("… of Rnd 11 of Body") */
  worksInto: boolean;
  /** diagnostics of the definition: code|line|col */
  keys: Set<string>;
  shape?: Piece['shape'];
}

type Step =
  | { kind: 'make'; ast: MakeAst; name: string; place?: PiecePlace }
  | { kind: 'seam'; ast: SeamAst }
  | { kind: 'border'; ast: BorderAst };

/** Explicit joins: `along side …` or a target `… of it` / `… of Motif 1`. */
function usesJoins(items: Item[]): boolean {
  for (const it of items) {
    if (it.kind === 'along') return true;
    if ((it.kind === 'stitch' || it.kind === 'group') && it.target?.of) return true;
    if ((it.kind === 'group' || it.kind === 'repeat') && usesJoins(it.items)) return true;
  }
  return false;
}

/** `… of Rnd 11 of Body`: a round of another piece (notation.md 3.13) — not a join. */
function usesWorksInto(items: Item[]): boolean {
  for (const it of items) {
    if ((it.kind === 'stitch' || it.kind === 'group') && it.target?.round?.kind === 'of' && it.target.round.piece) return true;
    if (it.kind === 'stitch' && it.legs?.some((l) => l.kind === 'leg' && l.target.round?.kind === 'of' && !!l.target.round.piece)) return true;
    if (it.kind === 'skip' && it.round?.kind === 'of' && it.round.piece) return true;
    if ((it.kind === 'group' || it.kind === 'repeat') && usesWorksInto(it.items)) return true;
  }
  return false;
}

const dkey = (d: Diagnostic) => `${d.code}|${d.line}|${d.col}`;

export function compileProject(ast: PatternAst, opts: CompileOptions = {}): CompileResult {
  const project = ast.project!;
  const diags: Diagnostic[] = [];
  const add = (severity: Severity, code: DiagnosticCode, message: string, span: Span, piece?: string) => {
    const d: Diagnostic = { severity, code, message, ...span };
    if (piece) d.piece = piece;
    diags.push(d);
  };
  const params = paramsFor({ meta: { title: '', params: ast.headers.find((h) => h.key === 'params')?.value } } as Pattern);

  // ---- definitions
  const defs = new Map<string, DefInfo>();
  /**
   * A declared shape the stitches do not bear out: W_SHAPE at the definition's `shape:` header,
   * once per definition, as for a single-piece file (notation.md 3.11) — never a silent circle. A
   * definition that writes its own joins is checked on the first piece made from it.
   */
  const shapeChecked = new Set<DefInfo>();
  const shapeCheck = (d: DefInfo, g: Graph) => {
    if (shapeChecked.has(d)) return;
    shapeChecked.add(d);
    const h = d.ast.headers.find((x) => x.key === 'shape');
    const message = h && g.shape ? shapeWarning(g, { stars: true, seam: true }) : undefined;
    if (h && message) add('warning', 'W_SHAPE', message, h.span, d.ast.name);
  };
  for (const sec of project.sections) {
    if (sec.kind !== 'piece') continue;
    if (defs.has(norm(sec.name))) { add('error', 'E_SYNTAX', `"piece ${sec.name}" is defined twice — give each definition its own name.`, sec.nameSpan, sec.name); continue; }
    const explicitJoins = sec.rounds.some((r) => usesJoins(r.items));
    const worksInto = sec.rounds.some((r) => usesWorksInto(r.items));
    const contextual = explicitJoins || worksInto;
    const info: DefInfo = { ast: sec, ok: true, contextual, explicitJoins, worksInto, keys: new Set() };
    const sh = sec.headers.find((h) => h.key === 'shape');
    const decl = sh ? parsePieceShape(sh.value) : undefined;
    if (decl) info.shape = { n: decl.n, ...(decl.rect ? { rect: true } : {}), ...(decl.part ? { part: decl.part } : {}) };
    if (!sec.rounds.length) { add('error', 'E_SYNTAX', `"piece ${sec.name}" has no rounds — its rounds ("Rnd 1: …") follow the "piece ${sec.name}:" line.`, sec.span, sec.name); info.ok = false; }
    else if (!contextual) {
      const c = new Compiler({ headers: [], terms: ast.terms, rounds: sec.rounds, ...(ast.palette ? { palette: ast.palette } : {}), ...(ast.version ? { version: ast.version } : {}) });
      c.beginPiece({ index: 0, prefix: `${sec.name}, ` });
      c.compileRounds(sec.rounds);
      for (const d of c.diags) { d.piece = sec.name; diags.push(d); info.keys.add(dkey(d)); }
      info.ok = !c.diags.some((d) => d.severity === 'error');
      if (info.ok) {
        const g: Graph = { nodes: c.nodes, spaces: c.spaces, rounds: c.rounds.map((R) => { const o = { ...R }; delete o.piece; return o; }) };
        const shape = defShape(sec, g);
        if (shape) g.shape = shape;
        info.graph = g;
        shapeCheck(info, g);
        // a half / quarter motif's sides need its declared part (graph.shape cannot say it): read
        // them on a one-piece project graph that carries the definition's shape
        info.sides = info.shape?.part
          ? sidesOf({ ...g, pieces: [{ id: 0, name: sec.name, role: 'piece', firstRound: 0, lastRound: g.rounds.length - 1, firstNode: g.nodes.length ? 0 : -1, lastNode: g.nodes.length - 1, shape: info.shape }] }, 0)
          : sidesOf(g, 0);
      }
    }
    defs.set(norm(sec.name), info);
  }

  // ---- what is made, in order
  const steps: Step[] = [];
  const sewLines: (SewAst | HoldAst | DetailAst)[] = [];
  const placeLines: AssemblyAst[] = [];
  const hasMake = project.sections.some((s) => s.kind === 'make' || (s.kind === 'assembly' && s.form !== 'place'));
  /**
   * The definition's blocked geometry (the flatness module's apothem of its last round): the sugar's
   * places put joined sides where they meet. Fallback (no polygon apothem): the stitch widths along
   * side 1 as the side length.
   */
  const geometryOf = (d: DefInfo): BlockedGeometry => {
    const n = d.sides?.n ?? 4;
    const geo = d.graph ? blockedGeometry(d.graph, params, n) : undefined;
    if (geo) return geo;
    const side = d.sides?.sides[0];
    let mm = 0;
    if (d.graph && side) side.entries.forEach((e, i) => {
      const half = i === 0 || i === side.entries.length - 1 ? 0.5 : 1;
      if (e.kind === 'space') mm += half * (d.graph!.spaces[e.space]?.chains.length ?? 1) * stitchParam(params, 'ch').width;
      else if (e.kind === 'stitch') mm += half * stitchParam(params, d.graph!.nodes[e.node].countsAs ?? d.graph!.nodes[e.node].type).width;
      else mm += half * stitchParam(params, 'sc').width;
    });
    else mm = 100;
    const k = Math.max(3, n);
    const apothem = mm / (2 * Math.tan(Math.PI / k));
    return { n: k, side: mm, apothem, circumradius: apothem / Math.cos(Math.PI / k) };
  };
  for (const sec of project.sections) {
    if (sec.kind === 'piece') { if (!hasMake) steps.push({ kind: 'make', ast: { kind: 'make', name: sec.name, nameSpan: sec.nameSpan, def: sec.name, defSpan: sec.nameSpan, joins: [], span: sec.span }, name: sec.name }); }
    else if (sec.kind === 'make') {
      const n = sec.count;
      if (n === undefined) steps.push({ kind: 'make', ast: sec, name: sec.name });
      else for (let k = 1; k <= n; k++) steps.push({ kind: 'make', ast: sec, name: `${sec.name} ${k}` });
    } else if (sec.kind === 'seam') steps.push({ kind: 'seam', ast: sec });
    else if (sec.kind === 'border') steps.push({ kind: 'border', ast: sec });
    else if (sec.kind === 'sew' || sec.kind === 'hold' || sec.kind === 'detail') sewLines.push(sec);
    else if (sec.form === 'place') placeLines.push(sec);
    else {
      const d = defs.get(norm(sec.def ?? ''));
      if (!d) { add('error', 'E_UNKNOWN_PIECE', `assembly: no piece definition named "${sec.def}" — ${defList(defs)}.`, sec.defSpan ?? sec.span); continue; }
      if (!d.ok || !d.sides) continue;
      const n = d.sides.n;
      if (sec.form === 'honeycomb' && n !== 6) { add('error', 'E_SYNTAX', `assembly: a honeycomb needs hexagons, but ${d.ast.name} is ${d.sides.name === 'circle' ? 'a circle' : `a ${d.sides.name}`}.`, sec.defSpan ?? sec.span); continue; }
      if (sec.form === 'grid' && n !== 4) { add('error', 'E_SYNTAX', `assembly: a grid needs squares (or rectangles), but ${d.ast.name} is ${d.sides.name === 'circle' ? 'a circle' : `a ${d.sides.name}`}.`, sec.defSpan ?? sec.span); continue; }
      if (sec.join?.kind === 'seam' && sec.join.color) {
        const k = paletteKey(ast.palette, sec.join.color);
        if (!k) { add('error', 'E_UNKNOWN_COLOR', `assembly: unknown colour "${sec.join.color}" for the seams.`, sec.span); continue; }
        sec.join.color = k;
      }
      const ex = expandAssembly(sec, n, geometryOf(d));
      for (const m of ex.makes) steps.push({ kind: 'make', ast: m, name: m.name, place: ex.places.get(m.name) });
      for (const s of ex.seams) steps.push({ kind: 'seam', ast: s });
    }
  }

  // ---- compile the pieces
  const G = new Compiler(ast);
  if (opts.hookProbe) G.probe = opts.hookProbe;
  const pieces: Piece[] = [];
  const byName = new Map<string, number>();
  const allNames = new Set(steps.filter((s) => s.kind === 'make').map((s) => norm((s as { name: string }).name)));
  const sideCache = new Map<number, PieceSides>();
  const joinedSet = new Map<string, string>(); // "piece:side" → who joined it
  const joinSpan = new Map<string, Span>(); // joinKey → the text that made the join
  const snapshot = (): Graph => ({ nodes: G.nodes, spaces: G.spaces, rounds: G.rounds, pieces: pieces.slice() });
  const sides = (id: number): PieceSides => {
    let s = sideCache.get(id);
    if (!s) { s = sidesOf(snapshot(), id); sideCache.set(id, s); }
    return s;
  };
  const defaultSeam: JoinMethod = project.join && project.join.method !== 'as you go' ? project.join.method : 'sc seam';
  const failed = new Set<string>(); // pieces whose definition does not compile: joins to them are cascades
  const findPiece = (name: string, span: Span, who: string): number => {
    const id = byName.get(norm(name));
    if (id !== undefined) return id;
    if (failed.has(norm(name))) throw new Silent();
    if (allNames.has(norm(name))) throw new TargetError('E_JOIN_ORDER', `${who}: ${name} is made later — a piece can only join pieces made before it; make ${name} first (or join it from ${name}'s own make line).`, span);
    throw new TargetError('E_UNKNOWN_PIECE', `${who}: there is no piece named "${name}" — ${pieceList(pieces)}.`, span);
  };
  /** The picots / chain loops of a piece's last round in working order, each with the side it lies on (0-based). */
  const numbered = (S: PieceSides | undefined, unit: 'picot' | 'loop', g: Graph): { side: number; entry: Entry; at: number }[] => {
    const out: { side: number; entry: Entry; at: number; key: number }[] = [];
    const seen = new Set<string>();
    (S?.sides ?? []).forEach((sd, k) => {
      const list = unit === 'picot' ? (sd.picots ?? []).map((q) => ({ e: q.entry, at: q.after })) : sd.entries.flatMap((e, i) => (e.kind === 'space' ? [{ e, at: i }] : []));
      for (const { e, at } of list) {
        const key = e.kind === 'space' ? `s${e.space}` : `n${(e as { node: number }).node}`;
        if (seen.has(key)) continue;
        seen.add(key);
        out.push({ side: k, entry: e, at, key: e.kind === 'space' ? g.spaces[e.space].chains[0] ?? e.space : (e as { node: number }).node });
      }
    });
    return out.sort((a, b) => a.key - b.key);
  };
  const sameEntry = (a: Entry, b: Entry) => a.kind === b.kind && (a.kind === 'space' ? a.space === (b as { space: number }).space : (a as { node: number }).node === (b as { node: number }).node);
  /**
   * Two circles joined at a picot (loop) each: the pair of touch points (1-based) that places the two
   * picots together. A picot lies δ past its touch point on one circle and δ' on the other; the
   * circles touch at the points, so the picots meet when δ + δ' = 0 (the two circles run opposite
   * ways along the shared tangent): of the two points either side of each picot, the pair with the
   * smallest |δ + δ'|.
   */
  const touchPoints = (SX: PieceSides | undefined, qx: { at: number }, SN: PieceSides | undefined, qn: { at: number }): { points: [number, number]; at: [number, number] } | undefined => {
    if (!SX || !SN || SX.shape !== 'circle' || SN.shape !== 'circle' || !SX.points || !SN.points) return undefined;
    const turnOf = (S: PieceSides, at: number) => ((at + 0.5) / S.sides[0].entries.length) * S.points!.length; // position in point steps (a picot lies between the target it follows and the next)
    const around = (S: PieceSides, at: number) => {
      const k = S.points!.length;
      const turn = turnOf(S, at);
      const lo = Math.floor(turn) % k;
      return [lo, (lo + 1) % k].map((p) => ({ p: p + 1, d: turn - Math.floor(turn) - (p === lo ? 0 : 1) }));
    };
    let best: [number, number] | undefined, bd = Infinity;
    for (const a of around(SX, qx.at)) for (const b of around(SN, qn.at)) {
      const d = Math.abs(a.d + b.d);
      if (d < bd - 1e-9) { bd = d; best = [a.p, b.p]; }
    }
    if (!best) return undefined;
    // the exact positions (1-based point steps): the whole points above tie whenever the two offsets
    // are not opposite, so placement uses these (layout.ts, `PlaceEdge.point.xAt / yAt`)
    const exact = (S: PieceSides, at: number) => { const k = S.points!.length; return (((turnOf(S, at) % k) + k) % k) + 1; };
    return { points: best, at: [exact(SX, qx.at), exact(SN, qn.at)] };
  };
  const sideOfPiece = (id: number, side: number, span: Span, who: string) => {
    const S = sides(id);
    const P = pieces[id];
    if (S.shape === 'circle') {
      if (side !== 1) throw new TargetError('E_UNKNOWN_SIDE', `${who}: ${P.name} is a circle — it has one side (side 1) and 12 touch points ("point 1" … "point 12").`, span);
    } else if (side < 1 || side > S.sides.length) {
      throw new TargetError('E_UNKNOWN_SIDE', `${who}: ${P.name} (${S.name}) has ${S.sides.length} sides — there is no side ${side}.`, span);
    }
    return S.sides[side - 1];
  };
  const pointOf = (id: number, point: number, span: Span, who: string): Entry => {
    const S = sides(id);
    if (S.shape !== 'circle' || !S.points) throw new TargetError('E_UNKNOWN_SIDE', `${who}: ${pieces[id].name} is ${S.name === 'none' ? 'not a motif' : `a ${S.name}`}, not a circle — join its sides ("side N"), not points.`, span);
    if (point < 1 || point > S.points.length) throw new TargetError('E_UNKNOWN_SIDE', `${who}: a circle has touch points 1 … ${S.points.length} — there is no point ${point}.`, span);
    return S.sides[0].entries[S.points[point - 1]];
  };
  const report = (e: unknown, piece?: string) => {
    if (e instanceof Silent) return;
    if (!(e instanceof TargetError)) throw e;
    add('error', e.code, e.msg, e.span, piece);
  };
  const finishPiece = (P: Piece, firstRound: number, firstNode: number, before: number, defKeys?: Set<string>) => {
    P.firstRound = firstRound;
    P.lastRound = G.rounds.length - 1;
    P.firstNode = G.nodes.length > firstNode ? firstNode : -1;
    P.lastNode = G.nodes.length > firstNode ? G.nodes.length - 1 : -1;
    const fresh = G.diags.splice(before);
    const seen = new Set(diags.map(dkey));
    for (const d of fresh) {
      if (defKeys?.has(dkey(d))) continue; // reported once, for the definition
      if (seen.has(dkey(d)) && d.severity !== 'error') continue;
      d.piece = d.piece ?? P.name;
      diags.push(d);
      seen.add(dkey(d));
    }
    pieces.push(P);
    byName.set(norm(P.name), P.id);
  };

  let seamNo = 0;
  for (const st of steps) {
    if (G.tooBig) break;
    if (st.kind === 'make') {
      const m = st.ast;
      const who = `${st.name}`;
      if (byName.has(norm(st.name))) { add('error', 'E_SYNTAX', `there is already a piece named "${st.name}" — every piece needs its own name.`, m.nameSpan, st.name); continue; }
      const d = defs.get(norm(m.def));
      if (!d) { add('error', 'E_UNKNOWN_PIECE', `${who}: no piece definition named "${m.def}" — ${defList(defs)}.`, m.defSpan, st.name); continue; }
      if (!d.ok) { failed.add(norm(st.name)); continue; }
      // colourway
      let colorMap: Record<string, string> | undefined;
      for (const c of m.colours ?? []) {
        const a = paletteKey(ast.palette, c.from), b = paletteKey(ast.palette, c.to);
        if (!a || !b) { add('error', 'E_UNKNOWN_COLOR', `${who}: colours ${c.from}=${c.to} — ${!a ? c.from : c.to} is not in the colors: header${ast.palette ? ` (${ast.palette.map((e) => e.key).join(', ')})` : ''}.`, c.span, st.name); continue; }
        colorMap = colorMap ?? {};
        colorMap[a] = b;
      }
      const id = pieces.length;
      const P: Piece = { id, name: st.name, role: 'piece', def: d.ast.name, firstRound: 0, lastRound: 0, firstNode: -1, lastNode: -1 };
      if (st.place) P.place = st.place;
      if (colorMap) P.colors = colorMap;
      // joins of the last round (join as you go)
      const planned: PlannedJoin[] = [];
      const joins: PieceJoin[] = [];
      for (const j of m.joins) {
        const where = `${who}, joining ${j.point ? 'point' : 'side'} ${j.side} to ${j.to.point ? 'point' : 'side'} ${j.to.side} of ${j.to.piece}`;
        try {
          const to = findPiece(j.to.piece, j.to.pieceSpan, who);
          if (d.worksInto) throw new TargetError('E_SYNTAX', `${where}: ${d.ast.name} is worked into a round of another piece ("… of Rnd N of …"), so it is made in place and has no finished shape to join as you go — write its joins out ("along side … of …").`, j.span);
          if (d.explicitJoins || !d.sides) throw new TargetError('E_SYNTAX', `${where}: ${d.ast.name} writes its own joins ("along side … of …"); it cannot also be joined with "joining …".`, j.span);
          if (j.unit) {
            // `joining picot a to picot b of P` / `loop a to loop b` (spec/project.md 4): one join at
            // the a-th picot (chain loop) of the new piece's last round into the b-th of P's
            const X = d.sides;
            const what = j.unit === 'picot' ? 'picots' : 'chain loops';
            const xs = numbered(X, j.unit, d.graph!);
            const ns = numbered(sides(to), j.unit, snapshot());
            if (j.side < 1 || j.side > xs.length) throw new TargetError('E_UNKNOWN_SIDE', `${where}: ${d.ast.name}'s last round has ${xs.length} ${what}${xs.length ? ` (${j.unit} 1 … ${xs.length})` : ''}.`, j.sideSpan);
            if (j.to.side < 1 || j.to.side > ns.length) throw new TargetError('E_UNKNOWN_SIDE', `${where}: the last round of ${pieces[to].name} has ${ns.length} ${what}${ns.length ? ` (${j.unit} 1 … ${ns.length})` : ''}.`, j.to.sideSpan);
            const x = xs[j.side - 1], nb = ns[j.to.side - 1];
            for (const [k, who2] of [[`${id}:${j.unit}${j.side}`, `${j.unit} ${j.side} of ${st.name}`], [`${to}:${j.unit}${j.to.side}`, `${j.unit} ${j.to.side} of ${pieces[to].name}`]] as const) {
              if (j.unit === 'picot' && joinedSet.has(k)) throw new TargetError('E_SIDE_JOINED_TWICE', `${where}: ${who2} is already joined (${joinedSet.get(k)}) — a picot takes one join.`, j.span);
              joinedSet.set(k, where);
            }
            const xSide = X!.sides[x.side], nSide = sides(to).sides[nb.side];
            const F = j.unit === 'picot' ? facingWithPicots(nSide, X!.orientation) : facing(nSide, X!.orientation);
            const f = F.findIndex((e) => sameEntry(e, nb.entry));
            const xi = j.unit === 'picot' ? xSide.picots!.findIndex((q) => sameEntry(q.entry, x.entry)) : xSide.entries.findIndex((e) => sameEntry(e, x.entry));
            planned.push({ side: xSide, piece: pieces[to].name, toSide: nb.side + 1, F, pairs: [{ x: xi, f }], span: j.span, at: j.unit === 'picot' ? 'picots' : 'loops' });
            const pj: PieceJoin = { piece: id, side: x.side + 1, to, toSide: nb.side + 1, method: 'as you go', at: j.unit === 'picot' ? 'picots' : 'loops', index: j.side, toIndex: j.to.side };
            // circles: placed by the touch points nearest the two picots / loops
            const tps = touchPoints(X!, x, sides(to), nb);
            if (tps) { pj.point = tps.points[0]; pj.toPoint = tps.points[1]; pj.pointAt = round6(tps.at[0]); pj.toPointAt = round6(tps.at[1]); }
            joins.push(pj);
            joinSpan.set(joinKey(pj), j.span);
            continue;
          }
          if (j.point || j.to.point) {
            if (!(j.point && j.to.point)) throw new TargetError('E_SYNTAX', `${where}: join a point to a point ("joining point 4 to point 10 of Circle 1").`, j.span);
            if (j.at) throw new TargetError('E_SYNTAX', `${where}: "at ${j.at}" chooses the join points along a side — a touch point is one join already; join a side instead ("joining side 1 to side 1 of …").`, j.span);
            const X = d.sides;
            if (X.shape !== 'circle' || !X.points) throw new TargetError('E_UNKNOWN_SIDE', `${where}: ${d.ast.name} is a ${X.name}, not a circle — join its sides.`, j.sideSpan);
            if (j.side < 1 || j.side > X.points.length) throw new TargetError('E_UNKNOWN_SIDE', `${where}: a circle has touch points 1 … ${X.points.length}.`, j.sideSpan);
            const f = pointOf(to, j.to.side, j.to.sideSpan, where);
            const key = `${id}:p${j.side}`;
            if (joinedSet.has(key)) throw new TargetError('E_SIDE_JOINED_TWICE', `${where}: point ${j.side} of ${st.name} is already joined (${joinedSet.get(key)}).`, j.sideSpan);
            joinedSet.set(key, where);
            planned.push({ side: X.sides[0], piece: pieces[to].name, toSide: j.to.side, F: [f], pairs: [{ x: X.points[j.side - 1], f: 0 }], span: j.span, point: true });
            const pj: PieceJoin = { piece: id, side: 1, to, toSide: 1, method: 'as you go', point: j.side, toPoint: j.to.side };
            joins.push(pj);
            joinSpan.set(joinKey(pj), j.span);
            continue;
          }
          const X = d.sides;
          if (X.shape === 'circle') throw new TargetError('E_UNKNOWN_SIDE', `${where}: ${d.ast.name} is a circle — circles join at touch points: "joining point 4 to point 10 of ${j.to.piece}" (12 points, every 30°).`, j.sideSpan);
          if (j.side < 1 || j.side > X.sides.length) throw new TargetError('E_UNKNOWN_SIDE', `${where}: ${d.ast.name} (${X.name}) has ${X.sides.length} sides — there is no side ${j.side}.`, j.sideSpan);
          const xs = X.sides[j.side - 1];
          if (X.shape === 'rows' && xs.kind !== 'top' && xs.kind !== 'full') {
            const what = xs.kind === 'foundation' ? 'its foundation edge' : xs.kind === 'cut' ? 'its cut edge (the row ends)' : 'a row-end edge';
            const along = X.sides.filter((x) => x.kind === 'top' || x.kind === 'full').map((x) => x.index);
            throw new TargetError('E_SYNTAX', `${where}: side ${j.side} of ${d.ast.name} is ${what} — a piece worked in rows joins as you go only along its last row (side${along.length === 1 ? '' : 's'} ${along.join(', ')}); join side ${j.side} with a seam ("seam: side ${j.side} of ${st.name} to side ${j.to.side} of ${j.to.piece}").`, j.sideSpan);
          }
          const ns = sideOfPiece(to, j.to.side, j.to.sideSpan, where);
          for (const [k, what] of [[`${id}:${j.side}`, `side ${j.side} of ${st.name}`], [`${to}:${j.to.side}`, `side ${j.to.side} of ${pieces[to].name}`]] as const) {
            if (joinedSet.has(k)) throw new TargetError('E_SIDE_JOINED_TWICE', `${where}: ${what} is already joined (${joinedSet.get(k)}) — a side can be joined only once.`, j.span);
          }
          const mt = jaygMatch(xs, ns, { easing: m.easing, ...(j.at ? { at: j.at } : {}) });
          if (isMismatch(mt)) {
            throw new TargetError('E_JOIN_MISMATCH', `${where}: ${mismatchMessage(mt, `side ${j.side} of ${st.name} (${d.ast.name})`, `side ${j.to.side} of ${pieces[to].name}`, d.ast.name)}`, j.span);
          }
          joinedSet.set(`${id}:${j.side}`, where);
          joinedSet.set(`${to}:${j.to.side}`, where);
          planned.push({ side: xs, piece: pieces[to].name, toSide: j.to.side, F: j.at === 'picots' ? facingWithPicots(ns, X.orientation) : facing(ns, X.orientation), pairs: mt.pairs, span: j.span, ...(j.at ? { at: j.at } : {}) });
          const pj: PieceJoin = { piece: id, side: j.side, to, toSide: j.to.side, method: 'as you go' };
          if (mt.eased) pj.easing = true;
          if (j.at) pj.at = j.at;
          joins.push(pj);
          joinSpan.set(joinKey(pj), j.span);
        } catch (e) { report(e, st.name); }
      }
      if (joins.length) P.joins = joins;
      let plan: JoinPlan | undefined;
      if (planned.length && d.graph) plan = buildPlan(d.graph, planned);
      const firstRound = G.rounds.length, firstNode = G.nodes.length, before = G.diags.length;
      const sideOf = (name: string, side: number, point: boolean, span: Span): ExtSide => {
        const to = findPiece(name, span, who);
        if (to === id) throw new TargetError('E_UNKNOWN_PIECE', `${who}: a piece cannot join itself.`, span);
        if (point) return { piece: to, name: pieces[to].name, side, point: true, list: [pointOf(to, side, span, who)] };
        return { piece: to, name: pieces[to].name, side, list: facingWithPicots(sideOfPiece(to, side, span, who), own) };
      };
      // which way round the new piece numbers its sides (its definition's, else from its rounds)
      const own: 1 | -1 = d.sides?.orientation ?? astOrientation(d.ast);
      if (d.shape) {
        P.shape = { ...d.shape };
        const from = d.ast.headers.find((h) => h.key === 'shape-from');
        const num = from ? parseShapeFrom(from.value) : undefined;
        if (num !== undefined && !d.shape.part) {
          const k = d.ast.rounds.findIndex((r) => r.label.kind === 'round' && r.label.from <= num && num <= Math.max(r.label.from, r.label.to));
          if (k >= 0) P.shape.from = firstRound + roundIndexOf(d.ast, num);
        }
      }
      // `… of Rnd 11 of Body` (notation.md 3.13): a round of a piece made earlier, by its label
      const roundOfPiece = (name: string, label: string, alt: string, span: Span): number => {
        const to = findPiece(name, span, who);
        if (to === id) throw new TargetError('E_UNKNOWN_PIECE', `${who}: "of ${label} of ${name}" — that is this piece; leave "of ${name}" out.`, span);
        const Q = pieces[to];
        if (Q.role !== 'piece' || Q.firstNode < 0) throw new TargetError('E_UNKNOWN_PIECE', `${who}: ${name} has no rounds to work into.`, span);
        for (const want of [label, alt]) for (let r = Q.firstRound; r <= Q.lastRound; r++) if (G.rounds[r]?.label === want) return r;
        throw new TargetError('E_NO_TARGET', `${who}: ${name} has no ${label} (its rounds are ${G.rounds[Q.firstRound].label} … ${G.rounds[Q.lastRound].label}).`, span);
      };
      const ctx: PieceContext = { index: id, prefix: `${st.name}, `, ...(colorMap ? { colorMap } : {}), ...(plan ? { plan } : {}), sideOf, roundOfPiece };
      G.beginPiece(ctx);
      G.compileRounds(d.ast.rounds);
      if (ctx.worksInto?.length) {
        const w: { piece: number; round: number }[] = [];
        for (const x of ctx.worksInto) { const to = byName.get(norm(x.piece)); if (to !== undefined) w.push({ piece: to, round: x.round }); }
        if (w.length) P.worksInto = w;
      }
      finishPiece(P, firstRound, firstNode, before, d.keys);
      // stitches worked into a round of another piece are not joins (spec/project.md 3)
      const cross = (id: number) => { const n = G.nodes[id]; return !!ctx.crossAnchors && n.into.length > 0 && n.into.every((a) => ctx.crossAnchors!.has(anchorId(a))); };
      markJoins(P, cross);
      if (d.explicitJoins) deriveJoins(P, cross);
      if (d.contextual) {
        if (P.shape && !P.shape.part && P.firstNode >= 0) shapeCheck(d, pieceGraph(snapshot(), P.id));
      }
    } else if (st.kind === 'seam') {
      const s = st.ast;
      const name = `Seam ${++seamNo}`;
      const where = `${name} (side ${s.a.side} of ${s.a.piece} to side ${s.b.side} of ${s.b.piece})`;
      const method = s.method ?? defaultSeam;
      try {
        if (method === 'as you go') throw new TargetError('E_SYNTAX', `${where}: "as you go" is not a seam — join as you go on the make line ("make …, joining side 4 to side 2 of Motif 1"), or seam with sc seam, sl st seam, whip stitch or mattress.`, s.methodSpan ?? s.span);
        const pa = findPiece(s.a.piece, s.a.pieceSpan, where), pb = findPiece(s.b.piece, s.b.pieceSpan, where);
        if (pa === pb) throw new TargetError('E_UNKNOWN_PIECE', `${where}: a seam joins two different pieces.`, s.span);
        if (pieces[pa].role !== 'piece' || pieces[pb].role !== 'piece') throw new TargetError('E_UNKNOWN_PIECE', `${where}: seams join motifs, not seams or borders.`, s.span);
        const A = sideOfPiece(pa, s.a.side, s.a.sideSpan, where), B = sideOfPiece(pb, s.b.side, s.b.sideSpan, where);
        for (const [k, what] of [[`${pa}:${s.a.side}`, `side ${s.a.side} of ${s.a.piece}`], [`${pb}:${s.b.side}`, `side ${s.b.side} of ${s.b.piece}`]] as const) {
          if (joinedSet.has(k)) throw new TargetError('E_SIDE_JOINED_TWICE', `${where}: ${what} is already joined (${joinedSet.get(k)}) — a side can be joined only once.`, s.span);
        }
        const snap = snapshot();
        const pr = seamPairs(snap, A, B, { easing: s.easing });
        if (isMismatch(pr)) {
          throw new TargetError('E_JOIN_MISMATCH', `${where}: ${mismatchMessage(pr, `side ${s.a.side} of ${s.a.piece}`, `side ${s.b.side} of ${s.b.piece}`, pieces[pb].def)} (${sideWords(A)} against ${sideWords(B)})`, s.span);
        }
        joinedSet.set(`${pa}:${s.a.side}`, where);
        joinedSet.set(`${pb}:${s.b.side}`, where);
        const look = seamStitch(method, s.blo);
        const nodes: Omit<Node, 'id' | 'round'>[] = pr.pairs.map(([x, y]) => {
          const n: Omit<Node, 'id' | 'round'> = { type: look.type, into: [x, y] };
          if (look.loop) n.loop = look.loop;
          if (look.tag) n.tag = look.tag;
          return n;
        });
        const id = pieces.length;
        const P: Piece = { id, name, role: 'seam', firstRound: 0, lastRound: 0, firstNode: -1, lastNode: -1 };
        const pj: PieceJoin = { piece: pa, side: s.a.side, to: pb, toSide: s.b.side, method };
        if (s.blo) pj.blo = true;
        if (pr.eased) pj.easing = true;
        P.joins = [pj];
        joinSpan.set(joinKey(pj), s.span);
        const firstRound = G.rounds.length, firstNode = G.nodes.length, before = G.diags.length;
        G.beginPiece({ index: id, prefix: `${name}, ` });
        G.syntheticRound(method === 'whip stitch' || method === 'mattress' ? 'Seam (sewn)' : 'Seam', 'row', s.span, nodes, s.color?.key);
        finishPiece(P, firstRound, firstNode, before);
      } catch (e) { report(e, name); }
    } else {
      const b = st.ast;
      if (!pieces.some((p) => p.role === 'piece')) { add('error', 'E_NO_ASSEMBLY', 'border: there are no pieces to work round — make the pieces first ("make …" or "assembly: …").', b.span, 'Border'); continue; }
      const per = assemblyPerimeter(snapshot());
      if (per.problems.length) { add('error', 'E_NO_ASSEMBLY', `border: ${per.problems.join(' ')}`, b.span, 'Border'); continue; }
      const id = pieces.length;
      const name = pieces.some((p) => p.role === 'border') ? `Border ${pieces.filter((p) => p.role === 'border').length + 1}` : 'Border';
      const P: Piece = { id, name, role: 'border', firstRound: 0, lastRound: 0, firstNode: -1, lastNode: -1 };
      const firstRound = G.rounds.length, firstNode = G.nodes.length, before = G.diags.length;
      G.beginPiece({ index: id, prefix: `${name}, `, startTargets: per.entries, startLabel: "the assembly's edge" });
      if (b.color) G.pendingColor = b.color.key;
      if (!b.rounds.length) add('error', 'E_SYNTAX', 'border: no rounds — the border\'s rounds ("Rnd 1: …") follow the "border:" line.', b.span, name);
      G.compileRounds(b.rounds);
      finishPiece(P, firstRound, firstNode, before);
    }
  }

  /**
   * Hand-written join slip stitches (explicit `… of it` joins, no join plan) say what they did in
   * `node.joinAt` too. The round as written is all there is, so the rule is the usual granny
   * practice: a join slip stitch worked into a space of the neighbour, or next to a plain chain of
   * its own round, took a chain's place ('chain'); one between stitches, into a stitch, was added
   * after a stitch ('stitch'). (The join plan of `joining …` records exactly what it did.)
   */
  function markJoins(P: Piece, cross: (id: number) => boolean) {
    if (P.firstNode < 0) return;
    const pieceOf = (a: { node: number } | { space: number }) => ('node' in a ? G.rounds[G.nodes[a.node].round]?.piece : G.rounds[G.spaces[a.space].round]?.piece);
    // a join is a slip stitch (spec/project.md: `joinAt` is only on join-as-you-go slip stitches)
    const isJoinNode = (id: number) => { const n = G.nodes[id]; return !!n && id >= P.firstNode && id <= P.lastNode && n.type === 'slst' && n.into.length > 0 && n.into.every((a) => pieceOf(a) !== P.id) && !cross(id); };
    const plainCh = (id: number, round: number) => { const n = G.nodes[id]; return !!n && id >= P.firstNode && id <= P.lastNode && n.round === round && n.type === 'ch' && !n.role && !n.countsAs; };
    for (let id = P.firstNode; id <= P.lastNode; id++) {
      const n = G.nodes[id];
      if (n.joinAt || !isJoinNode(id)) continue;
      let a = id, b = id;
      while (isJoinNode(a - 1) && G.nodes[a - 1].round === n.round) a--;
      while (isJoinNode(b + 1) && G.nodes[b + 1].round === n.round) b++;
      // right after a picot of its round: the picot's middle chain (a picot joined at picots, spec/project.md 4)
      const afterPicot = G.nodes[a - 1]?.type === 'picot' && G.nodes[a - 1].round === n.round && a - 1 >= P.firstNode;
      n.joinAt = n.into.some((x) => 'space' in x) || afterPicot || plainCh(a - 1, n.round) || plainCh(b + 1, n.round) ? 'chain' : 'stitch';
    }
  }

  /** Explicit joins: which of the new piece's sides (and of the neighbour's) the join stitches landed on. */
  function deriveJoins(P: Piece, cross: (id: number) => boolean) {
    if (P.firstNode < 0) return;
    const snap = snapshot();
    const X = sidesOf(snap, P.id);
    if (!X.sides.length) return;
    const tally = new Map<string, number>();
    const pieceOf = (r: number) => snap.rounds[r]?.piece ?? -1;
    for (let id = P.firstNode; id <= P.lastNode; id++) {
      const n = G.nodes[id];
      const outside = n.into.filter((a) => ('node' in a ? pieceOf(G.nodes[a.node].round) : pieceOf(G.spaces[a.space].round)) !== P.id);
      if (!outside.length || outside.length !== n.into.length || cross(id)) continue;
      const a = outside[0];
      const to = 'node' in a ? pieceOf(G.nodes[a.node].round) : pieceOf(G.spaces[a.space].round);
      const T = sides(to);
      const tSides = T.sides.filter((s) => s.entries.some((e) => sameAnchor(e, a))).map((s) => s.index);
      // the new piece's side(s): those holding the nearest own target before the join (a corner: two)
      let xSides: number[] = [];
      for (let k = id - 1; k >= P.firstNode && !xSides.length; k--) {
        const m = G.nodes[k];
        if (m.into.length && m.into.every((b) => ('node' in b ? pieceOf(G.nodes[b.node].round) : pieceOf(G.spaces[b.space].round)) !== P.id)) continue;
        const sp = m.type === 'ch' ? G.spaces.find((s) => s.chains.includes(k)) : undefined;
        xSides = X.sides.filter((s) => s.entries.some((e) => (sp && e.kind === 'space' && e.space === sp.id) || (e.kind === 'stitch' && e.node === k))).map((s) => s.index);
        if (m.type !== 'ch' && !xSides.length) break;
      }
      if (!xSides.length || !tSides.length) continue;
      for (const xs of xSides) for (const ts of tSides) {
        const key = `${xs}|${to}|${ts}`;
        tally.set(key, (tally.get(key) ?? 0) + 1 / (xSides.length * tSides.length));
      }
    }
    const joins: PieceJoin[] = [];
    const used = new Set<string>();
    for (const [key, w] of [...tally].sort((x, y) => y[1] - x[1])) {
      if (w < 0.5) break; // a corner alone touches two sides of each piece: it decides nothing
      const [xs, to, ts] = key.split('|').map(Number);
      if (used.has(`x${xs}`) || used.has(`${to}:${ts}`)) continue;
      used.add(`x${xs}`); used.add(`${to}:${ts}`);
      joins.push({ piece: P.id, side: xs, to, toSide: ts, method: 'as you go' });
      joinedSet.set(`${P.id}:${xs}`, `${P.name}'s own joins`);
      joinedSet.set(`${to}:${ts}`, `${P.name}'s own joins`);
    }
    if (joins.length) P.joins = joins.sort((a, b) => a.side - b.side);
  }

  // ---- layout hints
  for (const pl of placeLines) for (const p of pl.places ?? []) {
    const id = byName.get(norm(p.piece));
    if (id === undefined) { add('error', 'E_UNKNOWN_PIECE', `assembly: place — there is no piece named "${p.piece}" — ${pieceList(pieces)}.`, p.pieceSpan); continue; }
    pieces[id].place = { x: p.x, y: p.y, rot: p.rot ?? 0 };
  }

  // ---- join loops that cannot close (no layout hints to go by): W_JOIN_LOOP
  if (!diags.some((d) => d.severity === 'error') && pieces.some((p) => p.role === 'piece' && !p.place)) {
    for (const w of joinLoops(snapshot(), params)) add('warning', 'W_JOIN_LOOP', w.message, joinSpan.get(w.key) ?? { line: 1, col: 1, endLine: 1, endCol: 1 }, w.piece);
  }

  // ---- pieces sewn to each other (sewing.ts): after all of them are made, in any order of the lines
  const sewing = resolveSewing(sewLines, snapshot(), params, (name, span, who) => { const id = findPiece(name, span, who); if (pieces[id].role !== 'piece') throw new TargetError('E_UNKNOWN_PIECE', `${who}: ${pieces[id].name} is a ${pieces[id].role}, not a piece.`, span); return id; }, add, (e) => report(e));

  // ---- pieces joined to nothing
  const motifs = pieces.filter((p) => p.role === 'piece');
  if (motifs.length > 1) {
    const linked = new Set<number>();
    for (const p of pieces) for (const j of p.joins ?? []) { linked.add(j.piece); linked.add(j.to); }
    for (const p of pieces) for (const w of p.worksInto ?? []) { linked.add(p.id); linked.add(w.piece); }
    for (const s of sewing?.parts ?? []) { linked.add(s.piece); linked.add(s.to); }
    // (a piece that only grows out of another, as a flap or a gable does, says nothing of how the rest are put on)
    const any = pieces.some((p) => p.joins?.length) || !!sewing?.parts.length;
    for (const p of motifs) {
      if (linked.has(p.id)) continue;
      const st = steps.find((s) => s.kind === 'make' && s.name === p.name) as { ast: MakeAst } | undefined;
      if (st?.ast.joins.length) continue; // its joins failed: already reported
      add(any ? 'warning' : 'info', 'W_PIECE_UNJOINED', any
        ? sewing?.parts.length ? `${p.name} is not sewn to any other piece: add a line "sew ${p.name} to …".` : `${p.name} is not joined to any other piece — add "joining side N to side M of …" to its make line, or a "seam:" line.`
        : linked.size ? `${p.name}: no line says how it is joined to the other pieces (put on by hand, as the pattern's own words say).`
          : `${p.name}: the pieces are not joined to each other (separate pieces, e.g. a set of coasters).`, st ? st.ast.nameSpan : { line: 1, col: 1, endLine: 1, endCol: 1 }, p.name);
      if (!any) break;
    }
  }

  const diagnostics = diags;
  if (diagnostics.some((d) => d.severity === 'error') || !pieces.length) {
    if (!pieces.length && !diagnostics.some((d) => d.severity === 'error')) add('error', 'E_NO_ASSEMBLY', 'the pattern defines pieces but makes none — add "make Motif 1: <piece>." lines or an "assembly:" line.', project.sections[0]?.span ?? { line: 1, col: 1, endLine: 1, endCol: 1 });
    return { diagnostics };
  }
  const graph: Pattern['graph'] = { nodes: G.outNodes(), spaces: G.spaces, rounds: G.rounds, pieces, ...(sewing ? { sewing } : {}) };
  const meta = G.meta();
  const pattern: Pattern = opts.notation !== undefined
    ? { format: 'crochet-pattern', version: '0.1', meta, notation: opts.notation, graph }
    : { format: 'crochet-pattern', version: '0.1', meta, graph };
  return { pattern, diagnostics };
}

/** A fractional touch position kept to 6 decimals (the compiled graph is JSON). */
const round6 = (v: number) => Math.round(v * 1e6) / 1e6;

const joinKey = (j: PieceJoin) => `${j.piece}:${j.point ?? j.side}|${j.to}:${j.toPoint ?? j.toSide}`;

/**
 * Join loops that cannot close (spec/project.md 3, `W_JOIN_LOOP`): the pieces placed from their
 * joins by core/project's placement solver (layout.ts) — regular polygons at their blocked size
 * (geometry.ts), circles at their last round's radius; pieces in rows are left out — and every join
 * that did not place a piece checked against the placement. Each warning names the pieces of the loop.
 */
function joinLoops(graph: Graph, params: ReturnType<typeof paramsFor>): { key: string; piece: string; message: string }[] {
  const pieces = graph.pieces ?? [];
  const faces = new Map<number, PieceGeo[]>();
  const wsc = stitchParam(params, 'sc').width || 1;
  for (const P of pieces) {
    if (P.role !== 'piece' || P.firstNode < 0) continue;
    const S = sidesOf(graph, P.id);
    const g = pieceGraph(graph, P.id);
    if (S.shape === 'polygon') {
      const geo = blockedGeometry(g, params, S.n);
      if (geo) faces.set(P.id, [regularPolygonGeo(S.n, geo.apothem, S.orientation)]);
    } else if (S.shape === 'circle') {
      let r: number | undefined;
      try { const rep = analyzeFlatness(g, params); r = rep.rounds[rep.rounds.length - 1]?.r; } catch { r = undefined; }
      if (r && r > 0) faces.set(P.id, [circleGeo(r)]);
    }
  }
  const edges: (PlaceEdge & { j: PieceJoin })[] = [];
  for (const P of pieces) for (const j of P.joins ?? []) {
    if (!faces.has(j.piece) || !faces.has(j.to)) continue;
    const gap = (SEAM_GAP[j.method] ?? 0.7) * wsc;
    edges.push(j.point !== undefined
      ? { x: j.to, sx: 1, y: j.piece, sy: 1, gap, point: joinPoint(j), j }
      : { x: j.to, sx: j.toSide, y: j.piece, sy: j.side, gap, j });
  }
  if (!edges.length) return [];
  const order = pieces.filter((p) => faces.has(p.id)).map((p) => p.id);
  const sol = solvePlacements({ order, faces, edges, tol: { abs: 0.6 * wsc, rel: 0.05, deg: 5 } });
  // the loop: the path between the two pieces over the joins that placed them, and this join
  const tree = new Map<number, { e: PlaceEdge; to: number }[]>();
  for (const e of sol.used) {
    (tree.get(e.x) ?? tree.set(e.x, []).get(e.x)!).push({ e, to: e.y });
    (tree.get(e.y) ?? tree.set(e.y, []).get(e.y)!).push({ e, to: e.x });
  }
  const path = (a: number, b: number): number[] => {
    const prev = new Map<number, number>([[a, -1]]);
    const q = [a];
    while (q.length) { const u = q.shift()!; for (const { to } of tree.get(u) ?? []) if (!prev.has(to)) { prev.set(to, u); q.push(to); } }
    if (!prev.has(b)) return [a, b];
    const out: number[] = [];
    for (let u = b; u !== -1; u = prev.get(u)!) out.push(u);
    return out.reverse();
  };
  const what = (j: PieceJoin, mine: boolean) => j.point !== undefined
    ? `point ${mine ? j.point : j.toPoint} of ${pieces[mine ? j.piece : j.to].name}`
    : `side ${mine ? j.side : j.toSide} of ${pieces[mine ? j.piece : j.to].name}`;
  return sol.loops.map((l) => {
    const e = l.edge as PlaceEdge & { j: PieceJoin };
    const loop = path(e.x, e.y).map((id) => pieces[id].name);
    const names = loop.length > 2 ? `${loop.slice(0, -1).join(', ')} and ${loop[loop.length - 1]}` : loop.join(' and ');
    const point = e.j.point !== undefined;
    return {
      key: joinKey(e.j),
      piece: pieces[e.j.piece].name,
      message: `the joins of ${names} form a loop that cannot close: placed by their other joins, ${what(e.j, true)} lies ${Math.round(l.off)} mm${point ? '' : ` and ${Math.round(l.turn)}°`} from ${what(e.j, false)} — check the ${point ? 'point' : 'side'} numbers (${point ? 'a circle\'s 12 touch points are 30° apart; three circles that touch each other use points 60° apart on each' : 'spec/project.md 2'}), or give the pieces "assembly: place …" hints.`,
    };
  });
}

function sameAnchor(e: Entry, a: { node: number } | { space: number }): boolean {
  if ('space' in a) return e.kind === 'space' && e.space === a.space;
  return e.kind !== 'space' && e.node === a.node;
}

/**
 * Which way round a definition numbers its sides, from its rounds alone (sides.ts `roundDirection`;
 * used for a definition that writes its own joins and so is not compiled alone): rounds +1 unless
 * turned an odd number of times; a piece ending in rows −1 when its last row is a right-side row.
 */
export function astOrientation(def: PieceDefAst): 1 | -1 {
  let dir: 1 | -1 = 1, started = false, prev: string | undefined, lastKind: string | undefined;
  for (const r of def.rounds) {
    const kind = r.label.kind;
    if (kind === 'foundation') continue;
    const count = r.label.parity ? Math.floor((Math.max(r.label.from, r.label.to) - r.label.from) / 2) + 1 : Math.max(r.label.from, r.label.to) - r.label.from + 1;
    for (let k = 0; k < count; k++) {
      // a round of reverse sc travels the way a turned round would (notation.md 3.14; rows and a
      // round round rows are turned already)
      const turned = (prev === 'row' && (kind === 'row' || kind === 'round')) || (kind === 'round' && (r.items[0]?.kind === 'turn' || makesRsc(r.items)));
      if (started && turned) dir = (-dir) as 1 | -1;
      started = true;
      prev = kind;
    }
    lastKind = kind;
  }
  return lastKind === 'row' ? ((-dir) as 1 | -1) : dir;
}

/** Whether a round's items make a reverse sc (its round is `reversed`, notation.md 3.14). */
function makesRsc(items: Item[]): boolean {
  return items.some((it) => (it.kind === 'stitch' && it.spec.kind === 'rsc') || ((it.kind === 'group' || it.kind === 'repeat') && makesRsc(it.items)));
}

/** graph.rounds index (within the definition) of `Rnd num`. */
function roundIndexOf(def: PieceDefAst, num: number): number {
  let k = 0;
  for (const r of def.rounds) {
    const to = Math.max(r.label.from, r.label.to);
    if (r.label.kind === 'round' && num >= r.label.from && num <= to) return k + (r.label.parity ? 0 : num - r.label.from);
    k += r.label.parity ? Math.floor((to - r.label.from) / 2) + 1 : to - r.label.from + 1;
  }
  return k;
}

/** graph.shape of a definition compiled on its own, from its `shape:` / `shape-from:` headers. */
function defShape(def: PieceDefAst, g: Graph): Graph['shape'] {
  const h = def.headers.find((x) => x.key === 'shape');
  const decl = h ? parsePieceShape(h.value) : undefined;
  if (!decl || decl.part) return undefined;
  const out: NonNullable<Graph['shape']> = { n: decl.n };
  if (decl.rect) out.rect = true;
  const f = def.headers.find((x) => x.key === 'shape-from');
  const num = f ? parseShapeFrom(f.value) : undefined;
  if (num !== undefined && decl.n >= 3) {
    const idx = g.rounds.findIndex((r) => r.kind === 'round' && r.label === `Rnd ${num}`);
    if (idx >= 0) out.from = idx;
  }
  return out;
}

function defList(defs: Map<string, DefInfo>): string {
  const names = [...defs.values()].map((d) => d.ast.name);
  return names.length ? `the file defines ${names.join(', ')}` : 'the file defines no pieces ("piece Name:" lines)';
}

function pieceList(pieces: Piece[]): string {
  const names = pieces.filter((p) => p.role === 'piece').map((p) => p.name);
  return names.length ? `pieces made so far: ${names.length > 8 ? `${names.slice(0, 8).join(', ')}, …` : names.join(', ')}` : 'no piece has been made yet';
}
