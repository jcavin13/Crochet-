/**
 * The layout planner's project, compiled (spec/project.md): emit the notation (emit.ts), compile
 * it into one stitch graph with real join stitches, seams and a border, and build the planner's
 * results on it — joins checked, stitches and yarn per colour / definition / seams / border from
 * the graph, the join fit per seam, the border's flatness.
 *
 * Scale. A project under FULL_BUDGET nodes compiles whole. Above it (the compiler's cap is
 * 50 000 nodes) three small projects are compiled instead, and the totals stay exact:
 *  - the measurement patch: the shortest prefix of the make order that holds one motif of every
 *    situation (definition × the sides it joins as it goes) and one seam of every kind — a prefix
 *    is closed under "the earlier neighbours it joins", so each representative is made exactly as
 *    in the whole project; totals = Σ over the project's motifs of their situation's stitches and
 *    yarn (per definition colour key, remapped through each motif's colourway) + Σ seams;
 *  - the frame: the motifs with a free side, and the border round them — a border depends only on
 *    the outline, whose vertices touch only those motifs, so it is the whole project's border;
 *  - the view patch: the 9 or so motifs nearest the first (a corner), with the border when it
 *    closes, for the chart, 3D and counter preview.
 * `scaleCheck` (tests) compares both ways on projects small enough to compile whole.
 */
import type { Diagnostic, Graph, Pattern } from '../../graph/types';
import { compilePattern } from '../../notation';
import { nodeCounts } from '../../graph/targets';
import { analyzeFlatness, sideLengthMm, type BorderFit, type JoinFit } from '../../flatness';
import { stitchParam, type ParamSet } from '../../params';
import { assemblyPerimeter, joinsOf, piecesOf, sidesOf, type Perimeter } from '../../project';
import { projectNodeMeters, resolveYarn } from '../../yarn';
import { buildSteps } from '../../counter';
import { numberRanges } from './join';
import { BORDER_BY_KIND } from './border';
import { emitProject, type EmitOptions, type EmitResult } from './emit';
import type { LayoutPlan } from './plan';
import type { BorderRoundKind } from './spec';

/** Compile the whole project up to this many nodes (estimated); above, patches. */
export const FULL_BUDGET = 30000;
/** Views (chart, 3D, counter) of a whole project up to this many nodes; above, the view patch. */
export const VIEW_BUDGET = 7000;

export type RunPolicy = 'st' | 'st-sp';

export interface ProjectMismatch {
  /** slots of the two motifs (the later one first) */
  a?: number; b?: number;
  designA?: string; designB?: string;
  message: string;
  piece?: string;
}

export interface PieceStats { nodes: number; stitches: number; joinNodes: number; meters: number; byColor: Record<string, number> }

export interface ProjectTotals {
  /** every node (stitches, chains, slip stitches, join and seam stitches, border) */
  nodes: number;
  /** stitch-counting nodes */
  stitches: number;
  /** join-as-you-go slip stitches + seam stitches */
  joinStitches: number;
  /** pairs of joined motifs (seams of either kind, touch points) */
  joins: number;
  /** separate seam pieces */
  seams: number;
  pieces: number;
  meters: { motifs: number; seams: number; border: number; total: number };
  /** per palette key (main = no colour), metres */
  byColor: Record<string, number>;
  /** per definition: copies and metres */
  byDef: Record<string, { count: number; meters: number; design: string }>;
}

export interface ProjectCheck {
  emit: EmitResult;
  /** the full project text (border included when it compiles) */
  text: string;
  status: 'ok' | 'mismatch' | 'error' | 'empty';
  /** diagnostics of the (full or patch) compile */
  diagnostics: Diagnostic[];
  errors: Diagnostic[];
  mismatches: ProjectMismatch[];
  /** totals of the whole project (scaled from patches when `scaled`) */
  totals?: ProjectTotals;
  scaled: boolean;
  /** the compiled pattern to view (whole project, or the view patch when `viewPatch`) */
  view?: Pattern;
  viewPatch: boolean;
  viewSlots?: number[];
  /** join fit per joined side pair, by slot */
  joinFit: { a: number; b: number; verdict: JoinFit['verdict']; message: string; diff: number }[];
  border: { compiled: boolean; why?: string; lines: string[]; words: string[]; fit?: BorderFit; policy?: RunPolicy[] };
  /** how each motif joins, by situation, with the real last round from the compiled project */
  guide: JoinSituation[];
  ms: { emit: number; compile: number; analyse: number; total: number };
}

export interface JoinSituation {
  /** "Motif 1, the first motif" / "Joined on one side" … */
  label: string;
  count: number;
  /** "Motifs 2–3, 6, 9" */
  names: string;
  /** joined sides (as you go) */
  sides: number;
  /** the motif the text is taken from */
  example: string;
  /** the last round as worked by `example` (counter step text, joins named) */
  text: string;
}

const now = () => (typeof performance !== 'undefined' ? performance.now() : Date.now());

/* ------------------------------------------------------------------ border */

const ST: Record<'sc' | 'hdc' | 'dc', string> = { sc: 'sc', hdc: 'hdc', dc: 'dc' };
const START: Record<'sc' | 'hdc' | 'dc', string> = { sc: 'ch 1', hdc: 'ch 2 (does not count as st)', dc: 'ch 3 (does not count as st)' };

/** Stitches a corner group needs: one, plus 2·h·tan(θ/2) of edge in stitch widths (θ = the turn). */
export function cornerStitches(angle: number, st: 'sc' | 'hdc' | 'dc', P: ParamSet): number {
  const sp = stitchParam(P, st);
  const theta = Math.max(0, 180 - angle) * (Math.PI / 180);
  return Math.max(1, Math.round(1 + (2 * sp.height * Math.tan(Math.min(theta, 170 * Math.PI / 180) / 2)) / sp.width));
}

/**
 * An inner (inward) corner of the border: a decrease over it (spec/project.md 3) of 2·h·tan(θ/2)
 * per round (θ = the turn). Round 1 works the assembly's edge, whose inner corner is the join
 * stitch between two pieces: `sc2tog over inner corner` (the last stitch of one side and the
 * first of the next, the join skipped) takes ~1 stitch width in. Later rounds: `X3tog over inner
 * corner` (before, corner, after: 2 fewer) when two or more widths must go, else one stitch in the
 * inner corner.
 */
export function innerGroup(angle: number, st: 'sc' | 'hdc' | 'dc', first: boolean, P: ParamSet): string {
  const sp = stitchParam(P, st);
  const theta = Math.max(0, angle - 180) * (Math.PI / 180);
  const d = Math.round((2 * sp.height * Math.tan(Math.min(theta, 170 * Math.PI / 180) / 2)) / sp.width);
  if (first) return d >= 1 ? `${ST[st]}2tog over inner corner` : `${ST[st]} in inner corner`;
  return d >= 2 ? `${ST[st]}3tog over inner corner` : `${ST[st]} in inner corner`;
}

interface Vertex { at: number; kind: 'corner' | 'inner'; angle: number }

/** Corrections from the edge fit: row ends per row end, and stitches more / fewer, per run (run k follows corner k). */
export interface BorderAdjust { rates?: Map<number, number>; extra?: Map<number, number> }

/** The perimeter's flagged corners, in entry order. */
function cornersOf(per: Perimeter): Vertex[] {
  return per.vertices.filter((v) => v.kind !== 'straight').map((v) => ({ at: v.at, kind: v.kind as 'corner' | 'inner', angle: v.angle })).sort((a, b) => a.at - b.at);
}

/** Compress a list of items into `*…* xN` when it is one repeat said N times. */
function compress(items: string[]): string {
  const n = items.length;
  for (let p = 1; p <= n / 2; p++) {
    if (n % p) continue;
    let ok = true;
    for (let i = p; i < n && ok; i++) if (items[i] !== items[i % p]) ok = false;
    if (ok) return `*${items.slice(0, p).join(', ')}* x${n / p}`;
  }
  return items.join(', ');
}

/**
 * The border's rounds over a compiled assembly's perimeter: round 1 works the outline (corner
 * groups by the corner rule, a stitch in each inner corner, the straight runs by `policy`),
 * later sc / hdc / dc rounds work the round before with their own corner groups. Shell and
 * picot rounds have no "across to corner" form: they go in words here, and `edgingRounds` then
 * writes them stitch by stitch over the compiled round before (checkProject).
 */
export function borderLines(per: Perimeter, rounds: { kind: BorderRoundKind; color: string }[], P: ParamSet, policy: RunPolicy | RunPolicy[], graph?: Graph, adjust?: BorderAdjust): { lines: string[]; words: string[]; head: string; rowEnds: Map<number, { n: number; r: number }>; explicitRuns: Set<number> } {
  const rowEnds = new Map<number, { n: number; r: number }>();
  const explicitRuns = new Set<number>();
  const corners = cornersOf(per);
  const L = per.entries.length;
  const pol = (k: number): RunPolicy => (Array.isArray(policy) ? policy[(k + corners.length) % Math.max(1, corners.length)] ?? 'st' : policy);
  const last = corners.length - 1;
  /**
   * A run counted explicitly: along row ends (a half motif's cut edge, by the rows' height) or
   * when the edge fit asked for `extra` stitches more (+) or fewer (−), spread evenly.
   */
  const explicit = (k: number): string | undefined => {
    if (!graph || !corners.length) return undefined;
    const key = k < 0 ? last : k;
    let from = k < 0 ? 0 : corners[k].at + 1;
    let to = k < 0 ? corners[0].at : k + 1 < corners.length ? corners[k + 1].at : L;
    // a decrease over an inner corner takes the last target before it and the first after it
    const tog = (v: Vertex | undefined) => !!v && v.kind === 'inner' && innerGroup(v.angle, 'sc', true, P).includes('tog');
    if (k >= 0 && tog(corners[k])) from++;
    const endV = k < 0 ? corners[0] : k + 1 < corners.length ? corners[k + 1] : undefined;
    if (tog(endV)) to--;
    const es = per.entries.slice(from, Math.max(from, to));
    // the cyclic run split round the start: the extra goes on the longer part
    const otherLen = k < 0 ? L - corners[last].at - 1 : k === last && corners[0].at > 0 ? corners[0].at : -1;
    const extra = otherLen >= 0 && otherLen > es.length ? 0 : adjust?.extra?.get(key) ?? 0;
    const hasRowEnds = es.some((e) => e.kind === 'rowEnd');
    if (!hasRowEnds && !extra) return undefined;
    explicitRuns.add(key);
    const w = stitchParam(P, 'sc').width;
    const sp = pol(key) === 'st-sp' ? 1 : 0;
    const counts: number[] = es.map((e) => (e.kind === 'stitch' || e.kind === 'base' ? 1 : e.kind === 'rowEnd' ? -1 : sp));
    // row ends: r stitches each on average, whole numbers spread evenly (2, 1, 2, 1 … for 1.5)
    const reIdx = es.map((e, i) => (e.kind === 'rowEnd' ? i : -1)).filter((i) => i >= 0);
    if (reIdx.length) {
      const nd = graph.nodes[(es[reIdx[0]] as { node: number }).node];
      const r = Math.max(0.5, adjust?.rates?.get(key) ?? stitchParam(P, (nd?.countsAs ?? nd?.type ?? 'sc') as 'sc').height / w);
      const re = rowEnds.get(key) ?? { n: 0, r };
      re.n += reIdx.length;
      rowEnds.set(key, re);
      reIdx.forEach((i, q) => { counts[i] = Math.round((q + 1) * r) - Math.round(q * r); });
    }
    // extra stitches: on stitch entries, evenly spread
    const stIdx = es.map((e, i) => (e.kind === 'stitch' || e.kind === 'base' ? i : -1)).filter((i) => i >= 0);
    if (extra && stIdx.length) {
      const m = Math.min(Math.abs(extra), stIdx.length);
      for (let q = 0; q < m; q++) counts[stIdx[Math.floor(((q + 0.5) * stIdx.length) / m)]] += Math.sign(extra);
    }
    const unit = (e: (typeof es)[number]) => (e.kind === 'base' ? 'st' : e.kind === 'stitch' ? 'st' : e.kind === 'space' ? 'sp' : e.kind === 'join' ? 'join' : 'row end');
    const items: string[] = [];
    let i = 0;
    while (i < es.length) {
      const u = unit(es[i]), c = counts[i];
      let j = i;
      while (j < es.length && unit(es[j]) === u && counts[j] === c) j++;
      const n = j - i;
      const pl = (x: string) => (x === 'row end' ? 'row ends' : `${x}s`);
      if (c === 0) items.push(n === 1 ? `sk next ${u}` : `sk next ${n} ${pl(u)}`);
      else if (c === 1) items.push(n === 1 ? `sc in next ${u}` : u === 'st' ? `sc in next ${n} sts` : `sc in each of next ${n} ${pl(u)}`);
      else items.push(n === 1 ? `${c} sc in next ${u}` : `${c} sc in each of next ${n} ${pl(u)}`);
      i = j;
    }
    return compress(items);
  };
  const lines: string[] = [];
  const words: string[] = [];
  const first = rounds[0]?.color;
  // the corners and their runs said once as a repeat — unless a run is a repeat itself (a solved
  // run of row ends or spread stitches, `*…* xN`): repeats do not nest, so it is written out (the
  // nested form did not compile and the solved counts were lost: the triangle-grid pucker, M1)
  const outer = (items: string[]) => (items.some((x) => x.includes('*')) ? items.join(', ') : compress(items));
  rounds.forEach((r, i) => {
    const def = BORDER_BY_KIND[r.kind];
    if (r.kind === 'shell' || r.kind === 'picot' || !def) {
      words.push(`Rnd ${i + 1} (${def?.name.toLowerCase() ?? r.kind}, colour ${r.color}): ${def?.blurb ?? ''} Not compiled: a ${r.kind} round needs its repeat to fit each side, which "across to corner" cannot say — work it as written round the edge, adjusting at the corners.`);
      return;
    }
    if (words.length) return; // nothing compiled after a round in words
    const st = def.st as 'sc' | 'hdc' | 'dc';
    const label = `Rnd ${i + 1}${i > 0 && r.color !== first ? ` (${r.color})` : ''}`;
    const run = (k: number) => (i === 0 ? explicit(k) ?? (pol(k) === 'st' ? `sc in each st across to corner` : `sc in each st and sp across to corner`) : `${ST[st]} in each st across to corner`);
    const group = (v: Vertex) => {
      if (v.kind === 'inner') return innerGroup(v.angle, i === 0 ? 'sc' : st, i === 0, P);
      const n = cornerStitches(v.angle, i === 0 ? 'sc' : st, P);
      return n === 1 ? `${ST[i === 0 ? 'sc' : st]} in corner` : `${n} ${ST[i === 0 ? 'sc' : st]} in corner`;
    };
    let body: string;
    if (i === 0 && corners.length && corners[0].at === 0) {
      body = outer(corners.map((v, k) => `${group(v)}, ${run(k)}`));
    } else {
      // a run up to the first corner (the end of the last run), then each corner and the run after it
      const lead = i === 0 ? explicit(-1) ?? run(-1) : run(-1);
      body = [lead, outer(corners.map((v, k) => `${group(v)}, ${run(k)}`))].filter(Boolean).join(', ');
    }
    // notation 2 (3.3): the hook sits on the join stitch of the round below — work it first
    const start = i === 0 ? '' : `${START[st]}, ${ST[st]} in same st, `;
    lines.push(`${label}: ${start}${body}, join.${i === rounds.length - 1 ? ' Fasten off.' : ''}`);
  });
  return { lines, words, head: `border (${first ?? 'A'}):`, rowEnds, explicitRuns };
}

/* ------------------------------------------------------------------ shell and picot rounds (M1) */

/** A stitch of a compiled border round, as the next round sees it: a plain stitch, or a corner (outer or inner). */
type EdgeSlot = { kind: 'st' } | { kind: 'corner'; inner: boolean };

/**
 * The stitches of the last round of a compiled text, in working order, each a plain stitch or the
 * corner the next round finds there (notation.md 3.9: each corner group of the round marks a corner
 * — its chain space, else its middle stitch, the later middle one of an even group). Corner groups
 * are told by the instruction that made them (`… in corner`, `… inner corner`, read from the
 * node's source column) and by their shared anchor. Null when the round cannot be read so.
 */
export function edgeSlots(graph: Graph, text: string): EdgeSlot[] | null {
  const last = graph.nodes[graph.nodes.length - 1];
  if (!last) return null;
  const nodes = graph.nodes.filter((n) => n.round === last.round && n.type !== 'ch' && n.type !== 'slst' && n.type !== 'picot');
  if (!nodes.length || nodes.some((n) => !n.src)) return null;
  const lines = text.split('\n');
  const itemAt = (line: number, col: number): string => {
    const l = lines[line - 1] ?? '';
    let a = Math.min(Math.max(0, col - 1), l.length), b = a, depth = 0;
    while (a > 0) { const ch = l[a - 1]; if (ch === ')') depth++; else if (ch === '(') { if (!depth) break; depth--; } else if (!depth && (ch === ',' || ch === '*' || ch === ':')) break; a--; }
    depth = 0;
    while (b < l.length) { const ch = l[b]; if (ch === '(') depth++; else if (ch === ')') { if (!depth) break; depth--; } else if (!depth && (ch === ',' || ch === '*')) break; b++; }
    return l.slice(a, b);
  };
  const out: EdgeSlot[] = [];
  let i = 0;
  while (i < nodes.length) {
    const it = itemAt(nodes[i].src!.line, nodes[i].src!.col);
    if (!/\b(in|over) (inner )?corner\.?$/.test(it.trim())) { out.push({ kind: 'st' }); i++; continue; }
    const inner = /inner corner/.test(it);
    const key = JSON.stringify(nodes[i].into);
    let j = i + 1;
    while (j < nodes.length && JSON.stringify(nodes[j].into) === key && itemAt(nodes[j].src!.line, nodes[j].src!.col) === it) j++;
    const n = j - i, mid = Math.floor(n / 2);
    for (let q = 0; q < n; q++) out.push(q === mid ? { kind: 'corner', inner } : { kind: 'st' });
    i = j;
  }
  return out.some((x) => x.kind === 'corner') ? out : null;
}

/** "sc in next 3 sts" / "sc in next st" / "sk next 2 sts". */
const nextSts = (what: string, n: number) => (n === 1 ? `${what} next st` : `${what} next ${n} sts`);

/** Merge runs of the same single-stitch item: ["sc in next st" ×3] → "sc in next 3 sts". */
function mergeItems(items: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < items.length) {
    const m = /^(sc in|sk) next st$/.exec(items[i]);
    if (!m) { out.push(items[i++]); continue; }
    let j = i;
    while (j < items.length && items[j] === items[i]) j++;
    out.push(nextSts(m[1], j - i));
    i = j;
  }
  return out;
}

/** Say a stretch of the same 2–4 items repeated three times or more once, as `*…* xN`. */
function repeatItems(items: string[]): string[] {
  const out: string[] = [];
  let i = 0;
  while (i < items.length) {
    let done = false;
    for (let p = 2; p <= 4 && !done; p++) {
      let n = 1;
      while (i + (n + 1) * p <= items.length && items.slice(i + n * p, i + (n + 1) * p).join('\u0000') === items.slice(i, i + p).join('\u0000')) n++;
      if (n >= 3) { out.push(`*${items.slice(i, i + p).join(', ')}* x${n}`); i += n * p; done = true; }
    }
    if (!done) out.push(items[i++]);
  }
  return out;
}

/**
 * A picot round over the round before, counted stitch by stitch: sc in every stitch, a picot after
 * every 3rd along each side (none on the stitch next to a corner), (sc, picot, sc) in each outer
 * corner, sc in each inner one.
 */
function picotItems(slots: EdgeSlot[]): string[] {
  const items: string[] = [];
  // sides: the runs of plain stitches between corners (cyclically; slot 0 is worked by "sc in same st")
  const run: number[] = [];
  const flush = () => {
    const m = run.length;
    run.forEach((_, k) => { items.push('sc in next st'); if (k % 3 === 1 && k < m - 1) items.push('picot'); });
    run.length = 0;
  };
  slots.forEach((s, k) => {
    if (k === 0) return;
    if (s.kind === 'st') { run.push(k); return; }
    flush();
    items.push(s.inner ? 'sc in inner corner' : '(sc, picot, sc) in corner');
  });
  flush();
  return mergeItems(items);
}

/**
 * The gaps of one stretch of a shell round: between two anchors (a shell, or an sc) `d` stitches
 * apart, anchors every ~3 stitches alternating shell and sc. Returns the gap lengths (2–4 where
 * they can be, i.e. skip 1–3; 1 or 5 only on a stretch too short or long for that), or null.
 */
function shellGaps(d: number, sameType: boolean): number[] | null {
  let best: number[] | null = null, bestCost = Infinity;
  for (let k = sameType ? 2 : 1; k <= d; k++) {
    if ((k % 2 === 0) !== sameType) continue;
    if (k > d || 5 * k < d) continue;
    const base = Math.floor(d / k), extra = d - base * k;
    // spread the longer gaps evenly
    const g = Array.from({ length: k }, (_, q) => base + (Math.floor(((q + 1) * extra) / k) - Math.floor((q * extra) / k)));
    // skip 2 is the rule; skip 1 or 3 an adjustment; no skip or skip 4 only where nothing else fits
    const cost = g.reduce((a, x) => a + (x === 3 ? 0 : x === 2 || x === 4 ? 1 : 4), 0);
    if (cost < bestCost) { best = g; bestCost = cost; }
  }
  return best;
}

/**
 * A shell round over the round before: 5 dc in each outer corner, sc in each inner one and in the
 * stitch the round starts on; between them shells (5 dc in a stitch) and sc alternate about 3
 * stitches apart, skipping 1–3 stitches each time so every side ends where its corner is.
 */
function shellItems(slots: EdgeSlot[]): string[] | null {
  const anchors: { at: number; shell: boolean; corner: boolean }[] = [{ at: 0, shell: false, corner: false }];
  slots.forEach((s, k) => { if (k > 0 && s.kind === 'corner') anchors.push({ at: k, shell: !s.inner, corner: true }); });
  const items: string[] = [];
  for (let a = 0; a < anchors.length; a++) {
    const A = anchors[a], B = anchors[a + 1] ?? { at: slots.length, shell: false, corner: false };
    const gaps = shellGaps(B.at - A.at, A.shell === B.shell);
    if (!gaps) return null;
    let shell = A.shell;
    gaps.forEach((g, q) => {
      shell = !shell;
      const isEnd = q === gaps.length - 1;
      if (g > 1) items.push(nextSts('sk', g - 1));
      if (isEnd) { if (B.corner) items.push(B.shell ? '5 dc in corner' : 'sc in inner corner'); }
      else items.push(shell ? '5 dc in next st' : 'sc in next st');
    });
  }
  // the last gap ends on the stitch the round started on: its skip stays (every stitch is worked or skipped), the join closes the round
  return mergeItems(items);
}

/**
 * Shell and picot rounds after the compiled ones (issue M1): each is written stitch by stitch over
 * the compiled round before it, so it fits every side exactly; the result is kept only when it
 * compiles without errors or unworked stitches.
 */
export function edgingRounds(text: string, graph: Graph, rounds: { kind: BorderRoundKind; color: string }[], from: number, first: string): { text: string; lines: string[]; graph: Graph } | null {
  let t = text, g = graph;
  const lines: string[] = [];
  for (let i = from; i < rounds.length; i++) {
    const r = rounds[i];
    if (r.kind !== 'shell' && r.kind !== 'picot') return null;
    const slots = edgeSlots(g, t);
    if (!slots) return null;
    const items = r.kind === 'picot' ? picotItems(slots) : shellItems(slots);
    if (!items) return null;
    const body = repeatItems(items);
    const label = `Rnd ${i + 1}${r.color !== first ? ` (${r.color})` : ''}`;
    const line = `${label}: ch 1, sc in same st, ${body.join(', ')}, join.${i === rounds.length - 1 ? ' Fasten off.' : ''}`;
    const nt = `${t.replace(/ Fasten off\.\n?$/, '\n').replace(/\n*$/, '\n')}${line}\n`;
    const c = compile(nt);
    if (!c.pattern || c.diagnostics.some((d) => d.severity === 'error' || d.code === 'W_UNWORKED')) return null;
    t = nt; g = c.pattern.graph;
    lines.push(line);
  }
  return { text: t, lines, graph: g };
}

/** Estimated stitches off (signed) per run of the first border round under a policy (nominal widths); run k follows corner k. */
export function runOffs(graph: Graph, per: Perimeter, policy: RunPolicy, P: ParamSet): number[] {
  const w = stitchParam(P, 'sc').width;
  const flagged = per.entries.map((e, i) => (e.corner ? i : -1)).filter((i) => i >= 0);
  const L = per.entries.length;
  const mm = new Float64Array(L);
  for (const fs of per.sides) {
    const S = sidesOf(graph, fs.piece);
    mm[Math.floor((fs.from + fs.to) / 2) % L] += sideLengthMm(graph, S, S.sides[fs.side - 1], undefined, P, true);
  }
  return flagged.map((c, k) => {
    const next = flagged[(k + 1) % flagged.length];
    let placed = 0, len = 0;
    for (let i = (c + 1) % L; i !== next; i = (i + 1) % L) {
      const e = per.entries[i];
      if (policy === 'st-sp' || e.kind === 'stitch' || e.kind === 'base') placed++;
      len += mm[i];
    }
    return placed - len / w;
  });
}

/** The better policy per run (smaller |off|). */
export function runPolicies(graph: Graph, per: Perimeter, P: ParamSet): RunPolicy[] {
  const a = runOffs(graph, per, 'st', P), b = runOffs(graph, per, 'st-sp', P);
  return a.map((x, k) => (Math.abs(x) <= Math.abs(b[k]) + 1e-9 ? 'st' : 'st-sp'));
}

/* ------------------------------------------------------------------ measuring */

/** Per piece: nodes, stitches, join nodes, metres in all and per colour (the colour each node is worked in; 'main' without one). */
export function measurePieces(graph: Graph, P: ParamSet): PieceStats[] {
  const yarn = resolveYarn(P);
  const out: PieceStats[] = [];
  for (const piece of piecesOf(graph)) {
    const s: PieceStats = { nodes: 0, stitches: 0, joinNodes: 0, meters: 0, byColor: {} };
    let cur: string | undefined;
    if (piece.firstNode >= 0) for (let id = piece.firstNode; id <= piece.lastNode; id++) {
      const n = graph.nodes[id];
      if (n.color !== undefined) cur = n.color;
      const m = projectNodeMeters(graph, id, P, yarn);
      s.nodes++;
      if (nodeCounts(n)) s.stitches++;
      s.meters += m;
      const k = cur ?? 'main';
      s.byColor[k] = (s.byColor[k] ?? 0) + m;
    }
    out.push(s);
  }
  const ps = piecesOf(graph);
  for (const g of joinsOf(graph)) {
    if (ps[g.a]?.role === 'border' || ps[g.b]?.role === 'border') continue; // the border works into the motifs: not a join
    for (const id of g.nodes) { const p = graph.rounds[graph.nodes[id].round]?.piece; if (p !== undefined && ps[p]?.role !== 'border') out[p].joinNodes++; }
  }
  return out;
}

function totalsOf(graph: Graph, P: ParamSet, emit: EmitResult): ProjectTotals {
  const stats = measurePieces(graph, P);
  const pieces = piecesOf(graph);
  const t: ProjectTotals = { nodes: graph.nodes.length, stitches: 0, joinStitches: 0, joins: joinsOf(graph).filter((g) => pieces[g.a]?.role === 'piece' && pieces[g.b]?.role === 'piece').length, seams: 0, pieces: 0, meters: { motifs: 0, seams: 0, border: 0, total: 0 }, byColor: {}, byDef: {} };
  const designOfDef = new Map(emit.defs.map((d) => [d.name, d.design]));
  pieces.forEach((p, i) => {
    const s = stats[i];
    t.stitches += s.stitches;
    t.joinStitches += s.joinNodes;
    for (const [k, m] of Object.entries(s.byColor)) t.byColor[k] = (t.byColor[k] ?? 0) + m;
    if (p.role === 'seam') { t.seams++; t.meters.seams += s.meters; }
    else if (p.role === 'border') t.meters.border += s.meters;
    else {
      t.pieces++;
      t.meters.motifs += s.meters;
      const d = p.def ?? p.name;
      const e = t.byDef[d] ?? (t.byDef[d] = { count: 0, meters: 0, design: designOfDef.get(d) ?? '' });
      e.count++; e.meters += s.meters;
    }
  });
  t.meters.total = t.meters.motifs + t.meters.seams + t.meters.border;
  return t;
}

/* ------------------------------------------------------------------ patches */

/** Situation of a motif: its definition and the sides it joins as it goes. */
export function situationOf(emit: EmitResult, slot: number): string {
  const js = emit.joins.filter((j) => j.a === slot && (j.kind === 'jayg' || j.kind === 'point')).map((j) => `${j.kind === 'point' ? 'p' : 's'}${j.sideA}>${emit.defOf[j.b]}:${j.sideB}`).sort();
  return `${emit.defOf[slot]}|${js.join(',')}`;
}
const seamKey = (emit: EmitResult, j: EmitResult['joins'][number]) => `${emit.defOf[j.a]}:${j.sideA}|${emit.defOf[j.b]}:${j.sideB}|${j.method}`;

/** The shortest make-order prefix that holds every motif situation and every kind of seam. */
export function measurePatch(emit: EmitResult): number[] {
  const need = new Set<string>();
  for (const s of emit.order) need.add(`p:${situationOf(emit, s)}`);
  const seams = emit.joins.filter((j) => j.kind === 'seam');
  for (const j of seams) need.add(`s:${seamKey(emit, j)}`);
  const pos = new Map(emit.order.map((s, i) => [s, i]));
  // a seam needs both its motifs: it is covered once the later of the two is in the prefix
  const seamAt = new Map<number, string[]>();
  for (const j of seams) { const k = Math.max(pos.get(j.a)!, pos.get(j.b)!); (seamAt.get(k) ?? seamAt.set(k, []).get(k)!).push(`s:${seamKey(emit, j)}`); }
  const have = new Set<string>();
  let k = 0;
  for (; k < emit.order.length && have.size < need.size; k++) {
    have.add(`p:${situationOf(emit, emit.order[k])}`);
    for (const s of seamAt.get(k) ?? []) have.add(s);
  }
  return emit.order.slice(0, Math.max(k, Math.min(emit.order.length, 4)));
}

/**
 * The frame a border is worked round: every motif with a corner on the outline (a motif that
 * touches it only at a vertex counts too: the perimeter walk turns through it), plus the first
 * motif's neighbours (the walk starts at the first motif's first free side, which must stay an
 * outer one).
 */
export function framePatch(plan: LayoutPlan, emit: EmitResult): number[] {
  const pts = new Set<string>();
  const key = (x: number, y: number) => `${Math.round(x)},${Math.round(y)}`;
  for (const loop of plan.outline) for (const [x, y] of loop) for (const dx of [-1, 0, 1]) for (const dy of [-1, 0, 1]) pts.add(key(x + dx * 0.6, y + dy * 0.6));
  const inText = new Set(emit.order);
  const keep = new Set<number>();
  for (const s of emit.order) {
    const sl = plan.slots[s];
    if (!sl.outline.length || sl.outline.some(([x, y]) => pts.has(key(x, y)))) keep.add(s);
  }
  const first = emit.order[0];
  for (const c of plan.contacts) {
    if (c.a === first && inText.has(c.b)) keep.add(c.b);
    if (c.b === first && inText.has(c.a)) keep.add(c.a);
  }
  return emit.order.filter((s) => keep.has(s));
}

/** About `n` motifs nearest the first one made (a corner), for the chart, 3D and counter preview. */
export function viewPatch(plan: LayoutPlan, emit: EmitResult, n = 9): number[] {
  const first = emit.order[0];
  if (first === undefined) return [];
  const inText = new Set(emit.order);
  const nb = new Map<number, number[]>();
  for (const c of plan.contacts) { if (!inText.has(c.a) || !inText.has(c.b)) continue; (nb.get(c.a) ?? nb.set(c.a, []).get(c.a)!).push(c.b); (nb.get(c.b) ?? nb.set(c.b, []).get(c.b)!).push(c.a); }
  const f = plan.slots[first];
  const d = (s: number) => Math.hypot(plan.slots[s].cx - f.cx, plan.slots[s].cy - f.cy);
  const seen = new Set([first]);
  const out = [first];
  while (out.length < n) {
    const cand = [...new Set(out.flatMap((s) => nb.get(s) ?? []))].filter((s) => !seen.has(s)).sort((a, b) => d(a) - d(b) || a - b);
    if (!cand.length) break;
    seen.add(cand[0]); out.push(cand[0]);
  }
  return out;
}

/* ------------------------------------------------------------------ the check */

export interface CheckOptions {
  params: ParamSet;
  easing?: boolean;
  /** force patches (tests) or the whole project */
  mode?: 'auto' | 'full' | 'patch';
  /** skip the flatness analysis (faster; joinFit and border fit left empty) */
  noFlatness?: boolean;
  /** do not correct the border counts from the edge fit (one compile less) */
  noSolve?: boolean;
  /** border round-1 policy (default: the better estimate per run) */
  policy?: RunPolicy;
}

function compile(text: string): { pattern?: Pattern; diagnostics: Diagnostic[] } {
  try { const r = compilePattern(text); return { pattern: r.pattern, diagnostics: r.diagnostics }; } catch (e) {
    return { diagnostics: [{ severity: 'error', code: 'E_SYNTAX', message: `the project could not be compiled: ${(e as Error).message}`, line: 1, col: 1, endLine: 1, endCol: 1 }] };
  }
}

/** Mismatches from E_JOIN_MISMATCH diagnostics, mapped to slots and designs. */
function mismatchesOf(plan: LayoutPlan, emit: EmitResult, errors: Diagnostic[]): ProjectMismatch[] {
  const slotOf = new Map(emit.names.map((n, i) => [n, i] as [string | undefined, number]));
  return errors.filter((d) => d.code === 'E_JOIN_MISMATCH').map((d) => {
    // "Motif 5, joining side 3 to side 2 of Motif 3: …" or "Seam 2 (side 6 of Motif 1 to side 3 of Motif 4): …"
    const head = d.message.split(': ')[0];
    const named = [...head.matchAll(/Motif \d+/g)].map((x) => x[0]);
    const who = [...new Set([...(d.piece && slotOf.has(d.piece) ? [d.piece] : []), ...named])];
    const a = who[0] ? slotOf.get(who[0]) : undefined, b = who[1] ? slotOf.get(who[1]) : undefined;
    const m: ProjectMismatch = { message: d.message, ...(d.piece ? { piece: d.piece } : {}) };
    if (a !== undefined) { m.a = a; m.designA = plan.placements[a]?.design; }
    if (b !== undefined) { m.b = b; m.designB = plan.placements[b]?.design; }
    return m;
  });
}

/** Append the border to a text, solved over its compiled outline. */
function withBorder(plan: LayoutPlan, text: string, graph: Graph, P: ParamSet, policy?: RunPolicy | RunPolicy[], adjust?: BorderAdjust): { text: string; lines: string[]; words: string[]; policy: RunPolicy[]; why?: string; rowEnds?: Map<number, { n: number; r: number }> } {
  const per = assemblyPerimeter(graph);
  if (per.problems.length) return { text, lines: [], words: [], policy: [], why: per.problems.join(' ') };
  const pol: RunPolicy[] = Array.isArray(policy) ? policy : policy ? cornersOf(per).map(() => policy) : runPolicies(graph, per, P);
  const b = borderLines(per, plan.spec.border.rounds, P, pol, graph, adjust);
  if (!b.lines.length) return { text, lines: [], words: b.words, policy: pol, why: 'the border rounds have no compiled form' };
  return { text: `${text}\n${b.head}\n${b.lines.join('\n')}\n`, lines: b.lines, words: b.words, policy: pol, rowEnds: b.rowEnds };
}

/** Emit, compile and check a planned project. */
export function checkProject(plan: LayoutPlan, opts: CheckOptions): ProjectCheck {
  const t0 = now();
  const P = opts.params;
  const eo: EmitOptions = { easing: opts.easing ?? plan.spec.join.easing };
  const emit = emitProject(plan, eo);
  const tEmit = now() - t0;
  const res: ProjectCheck = {
    emit, text: emit.text, status: 'empty', diagnostics: [], errors: [], mismatches: [], scaled: false, viewPatch: false, joinFit: [],
    border: { compiled: false, why: emit.borderWhy, lines: [], words: [] }, guide: [], ms: { emit: tEmit, compile: 0, analyse: 0, total: 0 },
  };
  if (!emit.order.length) { res.ms.total = now() - t0; return res; }
  // estimated size: definitions compiled alone (cached) × copies
  const est = estimateNodes(plan, emit);
  const full = opts.mode === 'full' || (opts.mode !== 'patch' && est <= FULL_BUDGET);
  const tc = now();
  let base: { pattern?: Pattern; diagnostics: Diagnostic[] };
  let measureText = emit.text;
  if (full) base = compile(emit.text);
  else {
    const pre = emitProject(plan, { ...eo, only: new Set(measurePatch(emit)), noColorways: true });
    measureText = pre.text;
    base = compile(pre.text);
  }
  res.diagnostics = base.diagnostics;
  res.errors = base.diagnostics.filter((d) => d.severity === 'error');
  res.mismatches = mismatchesOf(plan, emit, res.errors);
  if (!base.pattern || res.errors.length) {
    // a patch may miss a mismatch elsewhere only if its situations do not cover it: they do (every definition pair joined)
    res.status = res.mismatches.length ? 'mismatch' : 'error';
    res.ms.compile = now() - tc; res.ms.total = now() - t0;
    return res;
  }
  res.status = 'ok';
  // border
  let borderGraph: Graph | undefined;
  let finalPattern: Pattern | undefined = full ? base.pattern : undefined;
  if (!emit.borderWhy) {
    let g = base.pattern.graph, text = emit.text;
    if (!full) {
      const frame = emitProject(plan, { ...eo, only: new Set(framePatch(plan, emit)) });
      const fr = compile(frame.text);
      if (fr.pattern) { g = fr.pattern.graph; text = frame.text; } else res.border.why = 'the frame of edge motifs did not compile';
    }
    if (!res.border.why) {
      let b = withBorder(plan, text, g, P, opts.policy);
      let c0: ReturnType<typeof compile> | undefined;
      if (!b.why && !opts.noSolve) {
        // solve the counts: one correction from the edge fit of each run of the first round
        c0 = compile(b.text);
        const fit = c0.pattern && !c0.diagnostics.some((d) => d.severity === 'error') ? analyzeFlatness(c0.pattern.graph, P).border : undefined;
        if (fit) {
          const rates = new Map<number, number>(), extra = new Map<number, number>();
          fit.runs.forEach((run, k) => {
            if (Math.abs(run.off) < 1 || run.class === 'ok') return;
            const re = b.rowEnds?.get(k);
            if (re?.n) rates.set(k, re.r - run.off / re.n);
            else extra.set(k, -Math.round(run.off));
          });
          if (rates.size || extra.size) {
            const b2 = withBorder(plan, text, g, P, b.policy, { rates, extra });
            const c2 = b2.why ? undefined : compile(b2.text);
            if (c2?.pattern && !c2.diagnostics.some((d) => d.severity === 'error')) { b = b2; c0 = c2; }
          }
        }
      }
      if (b.why) res.border.why = b.why;
      else {
        const c = c0 ?? compile(b.text);
        const errs = c.diagnostics.filter((d) => d.severity === 'error');
        if (c.pattern && !errs.length) {
          res.border = { compiled: true, lines: b.lines, words: b.words, policy: b.policy };
          borderGraph = c.pattern.graph;
          if (full) finalPattern = c.pattern;
          // shell and picot rounds: written stitch by stitch over the compiled round before (M1)
          const rounds = plan.spec.border.rounds;
          if (b.words.length && b.lines.length < rounds.length) {
            const ex = edgingRounds(b.text, c.pattern.graph, rounds, b.lines.length, rounds[0]?.color ?? 'A');
            if (ex) {
              b = { ...b, text: ex.text, lines: [...b.lines, ...ex.lines], words: [] };
              res.border = { compiled: true, lines: b.lines, words: [], policy: b.policy };
              borderGraph = ex.graph;
              if (full) finalPattern = compile(ex.text).pattern ?? finalPattern;
            }
          }
          res.text = `${emit.text}\n${b.text.slice(text.length).trimStart()}`;
        } else res.border = { compiled: false, why: `the border did not compile: ${errs[0]?.message ?? 'no pattern'}`, lines: b.lines, words: b.words };
      }
    }
  }
  if (!res.border.compiled && plan.spec.border.enabled) res.border.words = plan.border.text.slice();
  res.ms.compile = now() - tc;
  // totals
  const ta = now();
  if (full) res.totals = totalsOf(finalPattern!.graph, P, emit);
  else {
    res.scaled = true;
    res.totals = scaleTotals(plan, emit, base.pattern.graph, measureText, borderGraph, P);
  }
  res.guide = joinGuide(emit, full ? finalPattern! : base.pattern);
  // views
  if (full && finalPattern!.graph.nodes.length <= VIEW_BUDGET) { res.view = finalPattern; }
  else {
    const vs = viewPatch(plan, emit);
    const ve = emitProject(plan, { ...eo, only: new Set(vs) });
    let vc = compile(ve.text);
    if (vc.pattern && !emit.borderWhy) {
      const b = withBorder(plan, ve.text, vc.pattern.graph, P);
      if (!b.why) { const c = compile(b.text); if (c.pattern && !c.diagnostics.some((d) => d.severity === 'error')) vc = c; }
    }
    if (vc.pattern) { res.view = vc.pattern; res.viewPatch = true; res.viewSlots = vs; }
  }
  // flatness: join fit per joined side pair — it depends only on the two definitions and sides,
  // so a verdict found on the analysed graph holds for every join of the same kind
  if (!opts.noFlatness) {
    const slotOf = new Map(emit.names.map((n, i) => [n, i] as [string | undefined, number]));
    const fg = full ? finalPattern!.graph : res.view?.graph;
    if (fg) {
      const rep = analyzeFlatness(fg, P);
      const ps = piecesOf(fg);
      const kind = (a: number, sa: number, b: number, sb: number) => { const x = `${emit.defOf[a]}:${sa}`, y = `${emit.defOf[b]}:${sb}`; return x < y ? `${x}|${y}` : `${y}|${x}`; };
      const byKind = new Map<string, { verdict: JoinFit['verdict']; message: string; diff: number }>();
      for (const j of rep.joinFit ?? []) {
        const a = slotOf.get(ps[j.a.piece]?.name), b = slotOf.get(ps[j.b.piece]?.name);
        if (a === undefined || b === undefined) continue;
        const k = kind(a, j.a.side, b, j.b.side);
        if (!byKind.has(k)) byKind.set(k, { verdict: j.verdict, message: j.message, diff: j.diff });
      }
      for (const j of emit.joins) {
        if (j.kind === 'words' || j.kind === 'point') continue;
        const v = byKind.get(kind(j.a, j.sideA, j.b, j.sideB));
        if (v) res.joinFit.push({ a: j.a, b: j.b, ...v });
      }
      if (res.border.compiled && full) res.border.fit = rep.border;
    }
    if (res.border.compiled && !full && borderGraph) res.border.fit = analyzeFlatness(borderGraph, P).border;
  }
  res.ms.analyse = now() - ta;
  res.ms.total = now() - t0;
  return res;
}

/** Estimated node count of the whole project (definitions compiled alone × copies, + seams). */
export function estimateNodes(plan: LayoutPlan, emit: EmitResult): number {
  let n = 0;
  const nodes = new Map(emit.defs.map((d) => [d.name, d.nodes]));
  for (const s of emit.order) n += nodes.get(emit.defOf[s] ?? '') ?? Math.round((plan.designs[plan.placements[s]?.design ?? '']?.stitches ?? 100) * 1.1);
  return n + emit.joins.filter((j) => j.kind === 'seam').length * 40;
}

/** Totals of the whole project from the measurement patch (piece and seam situations) and the frame (border). */
export function scaleTotals(plan: LayoutPlan, emit: EmitResult, patch: Graph, _text: string, border: Graph | undefined, P: ParamSet): ProjectTotals {
  const stats = measurePieces(patch, P);
  const ps = piecesOf(patch);
  const slotOf = new Map(emit.names.map((n, i) => [n, i] as [string | undefined, number]));
  const bySit = new Map<string, PieceStats>();
  const bySeam = new Map<string, PieceStats>();
  ps.forEach((p, i) => {
    if (p.role === 'piece') {
      const s = slotOf.get(p.name);
      if (s !== undefined) { const k = situationOf(emit, s); if (!bySit.has(k)) bySit.set(k, stats[i]); }
    } else if (p.role === 'seam') {
      const j = p.joins?.[0];
      if (!j) return;
      const a = slotOf.get(ps[j.piece].name), b = slotOf.get(ps[j.to].name);
      const e = emit.joins.find((x) => x.kind === 'seam' && x.a === a && x.b === b);
      if (e) { const k = seamKey(emit, e); if (!bySeam.has(k)) bySeam.set(k, stats[i]); }
    }
  });
  const t: ProjectTotals = { nodes: 0, stitches: 0, joinStitches: 0, joins: 0, seams: 0, pieces: 0, meters: { motifs: 0, seams: 0, border: 0, total: 0 }, byColor: {}, byDef: {} };
  const add = (k: string, m: number) => { t.byColor[k] = (t.byColor[k] ?? 0) + m; };
  for (const s of emit.order) {
    const st = bySit.get(situationOf(emit, s));
    if (!st) continue;
    t.pieces++;
    t.nodes += st.nodes; t.stitches += st.stitches; t.joinStitches += st.joinNodes; t.meters.motifs += st.meters;
    const map = emit.remap[s] ?? {};
    for (const [k, m] of Object.entries(st.byColor)) add(map[k] ?? k, m);
    const d = emit.defOf[s]!;
    const e = t.byDef[d] ?? (t.byDef[d] = { count: 0, meters: 0, design: emit.defs.find((x) => x.name === d)?.design ?? '' });
    e.count++; e.meters += st.meters;
  }
  const pairs = new Set<string>();
  for (const j of emit.joins) {
    if (j.kind === 'words') continue;
    pairs.add(`${Math.min(j.a, j.b)}|${Math.max(j.a, j.b)}`);
    if (j.kind !== 'seam') continue;
    const st = bySeam.get(seamKey(emit, j));
    if (!st) continue;
    t.seams++;
    t.nodes += st.nodes; t.stitches += st.stitches; t.joinStitches += st.joinNodes; t.meters.seams += st.meters;
    for (const [k, m] of Object.entries(st.byColor)) add(k, m);
  }
  t.joins = pairs.size;
  if (border) {
    const bs = measurePieces(border, P);
    piecesOf(border).forEach((p, i) => {
      if (p.role !== 'border') return;
      const st = bs[i];
      t.nodes += st.nodes; t.stitches += st.stitches; t.meters.border += st.meters;
      for (const [k, m] of Object.entries(st.byColor)) add(k, m);
    });
  }
  t.meters.total = t.meters.motifs + t.meters.seams + t.meters.border;
  return t;
}

/** Motifs grouped by how they join (as you go: the sides joined), each with its real last round. */
export function joinGuide(emit: EmitResult, pattern: Pattern): JoinSituation[] {
  const g = pattern.graph;
  const ps = piecesOf(g);
  const idOf = new Map(ps.map((p) => [p.name, p.id] as [string, number]));
  const groups = new Map<string, { sides: number; slots: number[] }>();
  for (const s of emit.order) {
    const own = emit.joins.filter((j) => j.a === s && (j.kind === 'jayg' || j.kind === 'point')).length;
    const k = `${emit.defOf[s]}|${own}`;
    (groups.get(k) ?? groups.set(k, { sides: own, slots: [] }).get(k)!).slots.push(s);
  }
  let steps: ReturnType<typeof buildSteps> | undefined;
  const lastRound = (name: string): string => {
    const id = idOf.get(name);
    if (id === undefined) return '';
    try { steps = steps ?? buildSteps(pattern, { granularity: 'group' }); } catch { return ''; }
    const r = ps[id].lastRound;
    const label = g.rounds[r]?.label ?? 'Last round';
    const parts = steps.steps.filter((st) => st.round === r).map((st) => st.text);
    return `${label}: ${parts.join(', ')}.`;
  };
  const defs = new Set(emit.defs.map((d) => d.name));
  const many = defs.size > 1;
  const num = (s: number) => Number(/\d+/.exec(emit.names[s] ?? '')?.[0] ?? 0);
  const words = ['work it as written', 'join one side on the last round', 'join two sides on the last round', 'join three sides on the last round', 'join four sides on the last round'];
  return [...groups.entries()].sort((a, b) => a[1].sides - b[1].sides || emit.order.indexOf(a[1].slots[0]) - emit.order.indexOf(b[1].slots[0])).map(([k, v]) => {
    const def = k.split('|')[0];
    const ex = v.slots[v.slots.length > 1 && v.sides === 0 ? 0 : 0];
    const first = emit.order[0] === ex && v.slots.length === 1;
    const who = first ? `${emit.names[ex]}, the first motif` : `${many ? `${def}: ` : ''}${v.slots.length === 1 ? emit.names[ex] : `${v.slots.length} motifs`}`;
    const what = v.sides <= 4 ? words[v.sides] : `join ${v.sides} sides on the last round`;
    return {
      label: `${who}${many && first ? ` (${def})` : ''}: ${what}`, count: v.slots.length, sides: v.sides, example: emit.names[ex]!,
      names: `Motif${v.slots.length > 1 ? 's' : ''} ${numberRanges(v.slots.map(num))}`,
      text: v.sides ? lastRound(emit.names[ex]!) : '',
    };
  });
}

/** A short verdict for a check ("Joins checked: 31 seams, 465 join stitches — all sides match"). */
export function checkBadge(c: ProjectCheck): { tone: 'ok' | 'warning' | 'error'; text: string } {
  if (c.status === 'empty') return { tone: 'warning', text: 'Nothing to compile yet' };
  if (c.status === 'mismatch') return { tone: 'error', text: `Joins checked: ${c.mismatches.length} side${c.mismatches.length === 1 ? '' : 's'} do not match` };
  if (c.status === 'error') return { tone: 'error', text: `The project does not compile: ${c.errors[0]?.message ?? 'unknown error'}` };
  const t = c.totals!;
  const words = c.emit.joins.filter((j) => j.kind === 'words').length;
  const what = `${t.joins} join${t.joins === 1 ? '' : 's'}${t.seams ? ` (${t.seams} seam${t.seams === 1 ? '' : 's'})` : ''}, ${t.joinStitches.toLocaleString('en')} join stitches`;
  return words
    ? { tone: 'warning', text: `Joins checked: ${what} — all sides match; ${words} join${words === 1 ? '' : 's'} in words, not checked` }
    : { tone: 'ok', text: `Joins checked: ${what} — all sides match` };
}

export type { EmitResult };
