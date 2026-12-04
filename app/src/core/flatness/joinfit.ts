/**
 * Flatness of a multi-piece pattern (spec/project.md 5, spec/flatness.md "Joins and borders of a
 * project"):
 *  - each piece by its own rule, on the piece cut out of the project (`pieceGraph`);
 *  - a join fit per joined side pair: the two sides' blocked lengths — a polygon side from its
 *    last round's apothem (2·a·tan(π/n)), a side of a piece in rows from the widths along it —
 *    within 4 % fit, 4–10 % can be eased in, beyond 10 % the seam puckers. The same thresholds as
 *    the layout planner's compatibility check (core/motif/layout/compat.ts imports them from here);
 *  - the border's first round on the assembly's perimeter: each straight run between corners by
 *    the edge fit (stitches × width against the run's length); each outward corner by the corner
 *    rule (a corner turning by θ grows 2·h·tan(θ/2) per round of height h, so its group needs
 *    that many stitch widths more than one stitch); each inward corner the same amount LESS —
 *    a decrease (sc2tog / sc3tog over the corner), else the border ruffles there.
 */
import type { Graph } from '../graph';
import { stitchParam, type ParamSet } from '../params';
import { anchorId, entryAnchor } from '../graph/targets';
import { piecesOf, pieceGraph } from '../project/pieces';
import { sidesOf, type PieceSides, type Side } from '../project/sides';
import { assemblyPerimeter } from '../project/perimeter';
import { edgeFit, type EdgeFit } from './polygon';
import type { FlatnessOptions, FlatnessReport, RoundFlatness } from './index';

/** Sides within this relative difference lie flat when joined. */
export const JOIN_FIT_OK = 0.04;
/** Up to this they can be eased in while joining; beyond, the seam puckers. */
export const JOIN_FIT_EASE = 0.1;

export type JoinFitVerdict = 'fit' | 'ease' | 'pucker';

/** Verdict for two side lengths (one source of truth with the layout planner's check). */
export function fitVerdict(a: number, b: number): { verdict: JoinFitVerdict; diff: number } {
  const diff = Math.abs(a - b) / Math.max(a, b, 1e-9);
  return { verdict: diff <= JOIN_FIT_OK ? 'fit' : diff <= JOIN_FIT_EASE ? 'ease' : 'pucker', diff };
}

export interface JoinFit {
  a: { piece: number; side: number; mm: number };
  b: { piece: number; side: number; mm: number };
  method: string;
  diff: number;
  verdict: JoinFitVerdict;
  message: string;
}

export interface PieceFlatness {
  piece: number;
  name: string;
  report: FlatnessReport;
}

export interface BorderCornerFit {
  /** index into the perimeter entries */
  at: number;
  kind: 'corner' | 'inner';
  /** the outline's angle there (sum of the pieces' interior angles), degrees */
  angle: number;
  /** stitches in the corner group of the first border round, and what the rule asks for */
  stitches: number;
  need: number;
  message: string;
}

export interface BorderFit {
  piece: number;
  runs: EdgeFit[];
  corners: BorderCornerFit[];
}

export interface ProjectFlatness {
  pieces: PieceFlatness[];
  joinFit: JoinFit[];
  border?: BorderFit;
}

const cm = (mm: number) => `${(mm / 10).toFixed(1)} cm`;

/** Blocked length of a side, mm. */
export function sideLengthMm(graph: Graph, S: PieceSides, side: Side, rep: FlatnessReport | undefined, params: ParamSet, nominal = false): number {
  if (!nominal && S.shape === 'polygon' && rep) {
    const last = rep.rounds[rep.rounds.length - 1];
    if (last?.polygon) return 2 * last.polygon.apothem * Math.tan(Math.PI / S.n);
  }
  let mm = 0;
  side.entries.forEach((e, i) => {
    const half = i === 0 || i === side.entries.length - 1 ? 0.5 : 1;
    if (e.kind === 'space') mm += half * (side.chainNodes[i]?.length ?? graph.spaces[e.space]?.chains.length ?? 1) * stitchParam(params, 'ch').width;
    else if (e.kind === 'rowEnd') mm += half * stitchParam(params, graph.nodes[e.node].countsAs ?? graph.nodes[e.node].type).height;
    else if (e.kind === 'stitch') mm += half * stitchParam(params, graph.nodes[e.node].countsAs ?? graph.nodes[e.node].type).width;
    else mm += half * stitchParam(params, 'ch').width;
  });
  return mm;
}

/** Flatness of a project; `single` analyses one single-piece graph (core/flatness analyzeFlatness). */
export function projectFlatness(graph: Graph, params: ParamSet, opts: FlatnessOptions, single: (g: Graph, p: ParamSet, o: FlatnessOptions) => FlatnessReport): ProjectFlatness & FlatnessReport {
  const pieces = piecesOf(graph);
  const per: PieceFlatness[] = [];
  const rounds: RoundFlatness[] = [];
  for (const P of pieces) {
    if (P.role !== 'piece') continue;
    const g = pieceGraph(graph, P.id);
    const report = single(g, params, opts);
    per.push({ piece: P.id, name: P.name, report });
    for (const rf of report.rounds) rounds.push({ ...rf, round: rf.round + P.firstRound, label: `${P.name}, ${rf.label}`, message: `${P.name}: ${rf.message}` });
  }
  const repOf = (id: number) => per.find((x) => x.piece === id)?.report;
  // join fits
  const joinFit: JoinFit[] = [];
  for (const P of pieces) for (const j of P.joins ?? []) {
    if (j.point !== undefined) continue;
    const A = sidesOf(graph, j.piece), B = sidesOf(graph, j.to);
    const sa = A.sides[j.side - 1], sb = B.sides[j.toSide - 1];
    if (!sa || !sb) continue;
    // like with like: two polygons of the same kind by their apothems, otherwise both by the widths
    // along the sides (a triangle's apothem track and a hexagon's are not alike: 3.6.3.6 sides of the
    // same stitches read 13 % apart by apothem)
    const nominal = A.shape !== 'polygon' || B.shape !== 'polygon' || A.n !== B.n;
    const a = sideLengthMm(graph, A, sa, repOf(j.piece), params, nominal), b = sideLengthMm(graph, B, sb, repOf(j.to), params, nominal);
    const { verdict, diff } = fitVerdict(a, b);
    const na = `side ${j.side} of ${pieces[j.piece].name}`, nb = `side ${j.toSide} of ${pieces[j.to].name}`;
    const message = verdict === 'fit'
      ? `${na} and ${nb}: ${cm(a)} and ${cm(b)} — they fit.`
      : verdict === 'ease'
        ? `${na} is ${cm(a)}, ${nb} ${cm(b)} (${Math.round(diff * 100)} % apart): ease the longer one in while joining.`
        : `${na} is ${cm(a)}, ${nb} ${cm(b)} (${Math.round(diff * 100)} % apart): the seam will pucker — re-solve one motif so its side matches.`;
    joinFit.push({ a: { piece: j.piece, side: j.side, mm: a }, b: { piece: j.to, side: j.toSide, mm: b }, method: j.method, diff, verdict, message });
  }
  // the border's first round
  let border: BorderFit | undefined;
  const B = pieces.find((p) => p.role === 'border');
  if (B && B.firstNode >= 0) {
    const per0 = assemblyPerimeter(graph);
    const R = graph.rounds[B.firstRound];
    const at = new Map(per0.entries.map((e, i) => [anchorId(entryAnchor(e)), i] as [string, number]));
    const worked = new Map<number, number[]>(); // entry index → border nodes in it
    for (let id = R.first; id >= 0 && id <= R.last; id++) {
      const n = graph.nodes[id];
      if (n.type === 'slst' || n.type === 'ch' || !n.into.length) continue;
      const k = at.get(anchorId(n.into[0]));
      if (k !== undefined) (worked.get(k) ?? worked.set(k, []).get(k)!).push(id);
    }
    const st = graph.nodes[R.first + 1] ?? graph.nodes[R.first];
    const w = stitchParam(params, st?.type === 'ch' || st?.type === 'slst' ? 'sc' : st.type).width;
    const h = stitchParam(params, st?.type === 'ch' || st?.type === 'slst' ? 'sc' : st.type).height;
    const flagged = per0.entries.map((e, i) => (e.corner ? i : -1)).filter((i) => i >= 0);
    const runs: EdgeFit[] = [];
    const corners: BorderCornerFit[] = [];
    const L = per0.entries.length;
    // each free side's length counts for the run its middle lies in
    const entryMm = new Float64Array(L);
    for (const fs of per0.sides) {
      const S = sidesOf(graph, fs.piece);
      const side = S.sides[fs.side - 1];
      entryMm[Math.floor((fs.from + fs.to) / 2) % L] += sideLengthMm(graph, S, side, repOf(fs.piece), params);
    }
    flagged.forEach((c, k) => {
      const next = flagged[(k + 1) % flagged.length];
      let placed = 0, mm = 0;
      for (let i = (c + 1) % L; i !== next; i = (i + 1) % L) { placed += worked.get(i)?.length ?? 0; mm += entryMm[i]; }
      runs.push(edgeFit(`run ${k + 1} (between corners ${k + 1} and ${(k + 1) % flagged.length + 1})`, placed, Math.max(mm, 1e-6), w, 'the border\'s first round'));
      const e = per0.entries[c];
      const v = per0.vertices.find((x) => x.at === c);
      const angle = v?.angle ?? 90;
      const theta = Math.abs(180 - angle) * (Math.PI / 180);
      const growth = 2 * h * Math.tan(theta / 2);
      const stitches = worked.get(c)?.length ?? 0;
      const inner = !!e.inner;
      const need = inner ? Math.max(0, 1 - growth / w) : 1 + growth / w;
      const message = inner
        ? `inward corner ${k + 1} (${Math.round(angle)}°): the edge is ${(growth / 10).toFixed(1)} cm shorter there each round — work a decrease over it (e.g. "sc2tog over inner corner" or sc3tog over the corner spaces and the join); ${stitches > 1 ? `${stitches} sts there will ruffle` : 'fine'}.`
        : `outward corner ${k + 1} (${Math.round(angle)}°): needs about ${need.toFixed(1)} sts in the corner group (it has ${stitches})${Math.abs(stitches - need) > 1 ? ' — adjust the corner group' : ''}.`;
      corners.push({ at: c, kind: inner ? 'inner' : 'corner', angle, stitches, need, message });
    });
    border = { piece: B.id, runs, corners };
  }
  const classed = rounds.filter((r) => r.class !== 'n/a');
  const worst = classed.filter((r) => r.class !== 'flat').sort((a, b) => Math.abs(b.e) - Math.abs(a.e))[0] ?? null;
  return {
    rounds, final: classed.length ? classed[classed.length - 1].class : 'n/a', worst, applicable: classed.length > 0,
    polygon: per[0]?.report.polygon ?? null, rule: per[0]?.report.rule ?? { shape: 'circle', name: 'circle', source: 'default' },
    pieces: per, joinFit, ...(border ? { border } : {}),
  };
}
