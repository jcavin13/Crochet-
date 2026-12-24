/**
 * Sewing finished pieces together (spec/project.md 3, "Sewing pieces on"): the `sew`, `hold` and `eyes on`
 * lines of a project, resolved to rounds and stitches of the compiled pieces and checked. Nothing here makes a
 * stitch. The 3D view reads `graph.sewing` (core/sim/toy.ts).
 *
 * The checks work on a rough form of each piece: every round a circle as wide as its count, one stitch height
 * along the fabric from the round before, and turned to lie over the stitches it is worked into. Counts go up in steps
 * (six more, none, six more), so the slope is read off radii evened out over five rounds; else every step would cost height.
 */
import type { DiagnosticCode, Graph, Piece, Severity, Sewing, SewnDetail, SewnPart, Spot } from '../graph/types';
import { nodeCounts } from '../graph/targets';
import type { DetailAst, HoldAst, SewAst, Span, SpotAst } from '../notation/ast';
import { same } from '../sim/detmath';
import { stitchParam, type ParamSet } from '../params';

const TAU = 2 * Math.PI;

/** One round of a piece as a circle: `turn` is the angle of its first stitch, stitches follow at even steps. */
export interface RoundRing { count: number; r: number; z: number; turn: number; w: number; h: number }
export type P3 = [number, number, number];
const LEAN = 1.1;
/** A stuffed piece is about this much larger than its stitches at rest (the Stuffed view: 3 to 8 %). */
const FULL = 1.05;

/** The counted stitches of a round, in working order. */
export const roundStitches = (g: Graph, round: number): number[] => {
  const R = g.rounds[round], out: number[] = [];
  if (R && R.first >= 0) for (let i = R.first; i <= R.last; i++) if (nodeCounts(g.nodes[i])) out.push(i);
  return out;
};

/** The rounds of a piece as circles round a common axis, the first at height 0. Rows have none (empty). */
export function ringsOf(g: Graph, P: Pick<Piece, 'firstRound' | 'lastRound'>, params: ParamSet): RoundRing[] {
  const out: RoundRing[] = [], at = new Map<number, number>();
  for (let r = P.firstRound; r <= P.lastRound; r++) {
    if (g.rounds[r].kind === 'row') return [];
    const ids = roundStitches(g, r), n = ids.length, last = out[out.length - 1];
    if (!n) { out.push({ ...(last ?? { r: 0, z: 0, turn: 0, w: 1, h: 1 }), count: 0 }); continue; }
    const size = ids.map((i) => stitchParam(params, g.nodes[i].countsAs ?? g.nodes[i].type)), mean = (k: 'width' | 'height') => size.reduce((s, q) => s + q[k], 0) / n;
    const w = mean('width'), h = mean('height'), rr = (n * w) / TAU;
    let c = 0, s = 0;
    ids.forEach((i, k) => {
      // over the stitches it is worked into
      for (const a of g.nodes[i].into) { const q = 'node' in a ? at.get(a.node) : undefined; if (q !== undefined) { c += Math.cos(q - (TAU * k) / n); s += Math.sin(q - (TAU * k) / n); } }
    });
    // a spiral climbs one round in every turn and its stitches stand square on it, so each round falls back a little against
    // the one before, a narrow tube's most (LEAN: as in the filled shapes of the Stuffed view)
    const lean = last && !g.rounds[r].joined && !g.rounds[r - 1].joined ? (LEAN * h * h) / (TAU * rr * rr) : 0, turn = same((c || s ? Math.atan2(same(s), same(c)) : last?.turn ?? 0) - lean);
    ids.forEach((i, k) => at.set(i, turn + (TAU * k) / n));
    out.push({ count: n, r: rr, z: 0, turn, w, h });
  }
  const even = out.map((_, k) => {
    let s = 0, W = 0;
    // before the first round the radius goes on down through the middle; after the last it stays
    for (let q = -2; q <= 2; q++) { const j = k + q, f = 3 - Math.abs(q); s += f * (j === -1 ? 0 : j < 0 ? -out[0].r : out[Math.min(j, out.length - 1)].r); W += f; }
    return s / W;
  });
  out.forEach((R, k) => { if (k) R.z = out[k - 1].z + Math.sqrt(Math.max(0, R.h * R.h - (even[k] - even[k - 1]) * (even[k] - even[k - 1]))); });
  return out;
}
/** The angle of stitch `st` (1-based, may lie between two) of a round. */
export const spotAngle = (R: RoundRing, st: number) => R.turn + (TAU * (st - 1)) / Math.max(1, R.count);
export const spotPoint = (rings: RoundRing[], first: number, s: Spot): P3 => { const R = rings[s.round - first], a = spotAngle(R, s.st); return [R.r * Math.cos(a), R.r * Math.sin(a), R.z]; };
const far = (a: P3, b: P3) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

export type Report = (severity: Severity, code: DiagnosticCode, message: string, span: Span, piece?: string) => void;
class Wrong extends Error {}

/** An open edge may be this much smaller or larger than the rounds it lies over, a flat one than its line. */
const OPEN_FIT: [number, number] = [0.62, 1.55], FLAT_FIT: [number, number] = [0.82, 1.22], CUPPED_FIT: [number, number] = [0.5, 1.06], ROUND_FIT: [number, number] = [0.8, 1.25];

/** Resolves the lines against the pieces made; reports what does not exist, does not fit or overlaps. */
export function resolveSewing(lines: (SewAst | HoldAst | DetailAst)[], g: Graph, params: ParamSet, find: (name: string, span: Span, who: string) => number, report: Report, fail: (e: unknown) => void): Sewing | undefined {
  if (!lines.length) return undefined;
  const pieces = g.pieces ?? [], out: Sewing = { parts: [], details: [] };
  const cache = new Map<number, RoundRing[]>(), rings = (id: number) => { let v = cache.get(id); if (!v) cache.set(id, v = ringsOf(g, pieces[id], params)); return v; };
  const stop = (message: string, span: Span, piece?: string): never => { report('error', 'E_SEW_PLACE', message, span, piece); throw new Wrong(); };
  const roundIn = (id: number, n: number, span: Span, who: string): number => {
    const P = pieces[id];
    for (let r = P.firstRound; r <= P.lastRound; r++) if (g.rounds[r].label === `Rnd ${n}`) return r;
    return stop(`${who}: ${P.name} has no Rnd ${n} (it has ${g.rounds[P.firstRound].label} to ${g.rounds[P.lastRound].label}).`, span, P.name);
  };
  const spotIn = (id: number, s: SpotAst, who: string): Spot => {
    const round = roundIn(id, s.round, s.span, who), n = roundStitches(g, round).length;
    if (s.st < 0.5 || s.st > n + 0.5) stop(`${who}: Rnd ${s.round} of ${pieces[id].name} has ${n} stitches, so there is no st ${Math.ceil(s.st)}.`, s.span, pieces[id].name);
    // the gap at the start of a round is written one way only
    return { round, st: s.st === 0.5 ? n + 0.5 : s.st };
  };
  const name = (id: number) => pieces[id].name;
  const spans = new Map<SewnPart, SewAst>();
  const sewnTo = new Map<number, number>();
  for (const s of lines) {
    try {
      if (s.kind === 'hold') {
        const who = `hold ${s.piece.name}`, id = find(s.piece.name, s.piece.span, who);
        if (out.hold) stop(`${who}: the object is already held by ${name(out.hold.piece)}. Keep one "hold" line.`, s.span, name(id));
        out.hold = { piece: id, first: s.first, ...(s.turn ? { turn: { spot: spotIn(id, s.turn.spot, who), side: s.turn.side } } : {}) };
      } else if (s.kind === 'detail') {
        const who = `${s.what} on ${s.piece.name}`, id = find(s.piece.name, s.piece.span, who);
        const d: SewnDetail = { piece: id, what: s.what, kind: s.look, lines: s.lines.map((l) => l.map((x) => (x === 'ring' ? x : spotIn(id, x, who)))) };
        if (s.mm) d.mm = s.mm;
        if (s.stitched) d.stitched = true;
        if (s.color) d.color = s.color.key;
        out.details.push(d);
      } else {
        const who = `sew ${s.piece.name} to ${s.to.name}`, id = find(s.piece.name, s.piece.span, who), to = find(s.to.name, s.to.span, who);
        if (id === to) stop(`${who}: a piece cannot be sewn to itself.`, s.span, name(id));
        if (sewnTo.has(id)) stop(`${who}: ${name(id)} is already sewn to ${name(sewnTo.get(id)!)}. A piece has one "sew" line.`, s.span, name(id));
        for (let q: number | undefined = to; q !== undefined; q = sewnTo.get(q)) if (q === id) stop(`${who}: ${name(to)} is itself sewn to ${name(id)}, so neither has a place. Leave out one of the two lines.`, s.span, name(id));
        const p: SewnPart = { piece: id, to, how: s.how };
        if (s.how === 'round') p.rounds = s.over ? [roundIn(to, s.over[0], s.overSpan!, who), 0] : [pieces[to].lastRound, 0];
        else if (s.over) p.rounds = [roundIn(to, s.over[0], s.overSpan!, who), roundIn(to, s.over[1], s.overSpan!, who)];
        if (s.how === 'round') p.rounds![1] = p.rounds![0];
        if (s.at) p.at = spotIn(to, s.at, who);
        if (s.from) p.from = spotIn(to, s.from, who);
        if (s.until) p.until = spotIn(to, s.until, who);
        if (s.cupped) p.cupped = true;
        if (s.ways) p.ways = s.ways;
        if (s.turn) p.turn = { spot: spotIn(id, s.turn.spot, who), side: s.turn.side };
        if (p.at && p.rounds && (p.at.round < p.rounds[0] - 1 || p.at.round > p.rounds[1])) stop(`${who}: the middle, Rnd ${s.at!.round}, does not lie in Rnds ${s.over![0]}-${s.over![1]}.`, s.at!.span, name(id));
        sewnTo.set(id, to); spans.set(p, s); out.parts.push(p);
      }
    } catch (e) { if (!(e instanceof Wrong)) fail(e); }
  }
  if (out.hold && sewnTo.has(out.hold.piece)) report('error', 'E_SEW_PLACE', `hold ${name(out.hold.piece)}: ${name(out.hold.piece)} is sewn to ${name(sewnTo.get(out.hold.piece)!)}. Hold the piece the others are sewn to.`, lines.find((l) => l.kind === 'hold')!.span, name(out.hold.piece));
  check(out.parts, g, rings, (p, code, message) => report('warning', code, message, spans.get(p)!.span, name(p.piece)));
  return out;
}

/** An edge against the place it is sewn to, and the parts of one piece against each other. */
function check(parts: SewnPart[], g: Graph, rings: (id: number) => RoundRing[], warn: (p: SewnPart, code: DiagnosticCode, message: string) => void) {
  const pieces = g.pieces!, cm = (mm: number) => `${(mm / 10).toFixed(1)} cm`, lab = (r: number) => g.rounds[r].label.replace(/^Rnd /, '');
  const off = (q: number, [lo, hi]: [number, number]) => q < lo || q > hi;
  /** where each part lies: points along its line, and how far it reaches round each */
  const place: { p: SewnPart; at: P3[]; reach: number }[] = [];
  for (const p of parts) {
    const T = rings(p.to), S = rings(p.piece), first = pieces[p.to].firstRound, edge = S[S.length - 1];
    if (!T.length || !edge?.count) continue;
    const who = `${pieces[p.piece].name} to ${pieces[p.to].name}`, spot = (s: Spot) => spotPoint(T, first, s);
    if (p.how === 'open') {
      const wide = 2 * edge.r, deep = T.slice(p.rounds![0] - first, p.rounds![1] - first + 1).reduce((t, R) => t + R.h, 0);
      if (off(deep / wide, OPEN_FIT) && Math.abs(deep - wide) > 1.3 * edge.h) warn(p, 'W_SEW_FIT', `${who}: the open edge is ${cm(wide)} across, but Rnds ${lab(p.rounds![0])}-${lab(p.rounds![1])} are ${cm(deep)}. About ${Math.max(1, Math.round(wide / T[p.at!.round - first].h))} rounds would fit.`);
      place.push({ p, at: [spot(p.at!)], reach: edge.r });
    } else if (p.how === 'flat' || p.how === 'shut') {
      const wide = (edge.count * edge.w) / 2, line = lineOn(T, first, p.from!, p.until!), long = FULL * far(line[0], line[line.length - 1]);
      // (whole stitches: a stitch more or less can always be eased in)
      if (off(long / wide, p.cupped ? CUPPED_FIT : FLAT_FIT) && Math.abs(long - wide) > 1.2 * edge.w) warn(p, 'W_SEW_FIT', `${who}: the edge is ${cm(wide)} wide when flat, but the two ends are ${cm(long)} apart.`);
      place.push({ p, at: line, reach: 0.4 * edge.w });
    } else if (p.how === 'round') {
      const on = T[p.rounds![0] - first];
      if (off(edge.count / Math.max(1, on.count), ROUND_FIT)) warn(p, 'W_SEW_FIT', `${who}: the edge has ${edge.count} stitches and Rnd ${lab(p.rounds![0])} has ${on.count}. They should have about the same number.`);
    } else place.push({ p, at: [spot(p.at!)], reach: 0 });
  }
  place.forEach((a, k) => {
    for (const b of place.slice(k + 1)) {
      if (a.p.to !== b.p.to || !a.reach || !b.reach) continue;
      const gap = Math.min(...a.at.flatMap((u) => b.at.map((v) => far(u, v))));
      if (gap < 0.8 * (a.reach + b.reach)) warn(b.p, 'W_SEW_OVERLAP', `${pieces[b.p.piece].name} and ${pieces[a.p.piece].name} are sewn to the same place on ${pieces[b.p.to].name}.`);
    }
  });
}

/** The line on a piece from one place to another, as nine points. */
export function lineOn(T: RoundRing[], first: number, a: Spot, b: Spot, n = 8): P3[] {
  const A = T[a.round - first], B = T[b.round - first], u = spotAngle(A, a.st);
  let v = spotAngle(B, b.st);
  v -= TAU * Math.round((v - u) / TAU);
  return Array.from({ length: n + 1 }, (_, k): P3 => {
    const t = k / n, q = a.round - first + t * (b.round - a.round), i = Math.min(T.length - 1, Math.floor(q)), j = Math.min(T.length - 1, i + 1), f = q - i;
    const r = T[i].r + f * (T[j].r - T[i].r), z = T[i].z + f * (T[j].z - T[i].z), c = u + t * (v - u);
    return [r * Math.cos(c), r * Math.sin(c), z];
  });
}
