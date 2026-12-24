/** From a design to a pattern: as many rows as the width asks for, the border, the measures, the yarn; and the trial on the blocking board. */
import { compilePattern } from '../notation';
import type { Graph, Pattern } from '../graph';
import { simConfig } from '../params';
import { blockFlat, type FlatBlockResult } from '../sim/blockflat';
import { blockingConfig } from '../sim/embedding';
import { planShawlChart, measuresOf } from '../chart/shawl';
import { buildNetwork } from '../sim/network';
import { shawlPins, type Shawl, type ShawlPins } from '../sim/shawl';
import { estimateYarn } from '../yarn';
import { borderRows, BORDERS } from './border';
import { edgeColor, fillRows } from './fill';
import { TURN } from './front';
import type { RowText } from './rows';
import { paramsOf, shawlText } from './text';
import { FORMS, LEAST_CM, MOST_CM, ShawlError, SPAN_CM, type Board, type Idea, type Measures, type Shape, type ShawlDesign, type ShawlPlan, type ShawlSheet } from './types';

/** The width asked for, cm. */
export const widthOf = (d: Pick<ShawlDesign, 'shape' | 'size' | 'cm'>): number => d.cm ?? SPAN_CM[d.shape][d.size];

interface Draft { rows: RowText[]; borderRows: number; pattern: Pattern; layout: Shawl; pins: ShawlPins; /** the share of chain in its rows */ open: number }

const HEAD = (d: ShawlDesign) => `title: ${d.title}\nterms: US\nnotation: 2\nparams: ${paramsOf(d).id}\ncolors: ${d.colors.map((c, k) => `${'ABC'[k]} ${c.name} ${c.hex}`).join('; ')}\n\n`;

/** The rows of a design, `count` of them before the border, and how they lie. `turn`: how far a crescent bends. */
export function draftShawl(d: ShawlDesign, count: number, turn?: number): Draft {
  const { border } = d, body = fillRows(d, count, border, turn), edge = borderRows(border, body.below), color = edgeColor(d), rows = [...body.rows, ...edge.map((r) => (color ? { ...r, color } : r))];
  // (one yarn: said once, in Row 1)
  if (d.colors.length === 1) rows[0] = { ...rows[0], color: 'A' };
  const text = HEAD(d) + rows.map((r, k) => `Row ${k + 1}${r.color ? ` (${r.color})` : ''}: ${r.text}.`).join('\n') + '\n';
  const c = compilePattern(text), bad = c.diagnostics.find((x) => x.severity !== 'info');
  if (!c.pattern || bad) throw new ShawlError(`The rows do not add up: ${bad?.message ?? 'no pattern'}`);
  // (the drawing alone: the springs are made when it is tried on the board, and come to the same drawing)
  const g = c.pattern.graph, set = paramsOf(d), m = measuresOf(g, set), layout = planShawlChart(g, set, m);
  if (!layout || layout.kind !== d.shape) throw new ShawlError(`The rows do not make a ${d.shape}${layout ? ` but a ${layout.kind}` : ''}.`);
  const pins = shawlPins(layout, { g, ...m }, rows.length - 1, blockingConfig(simConfig).pin_spacing);
  return { rows, borderRows: edge.length, pattern: c.pattern, layout, pins, open: openness(g, m) };
}

/** Its measures, cm, from where its stitches lie; `ends`: the stitches at the ends of every row, the first row's first. */
export function measure(d: Pick<ShawlDesign, 'shape'>, X: ArrayLike<number>, stride: number, n: number, ends: readonly (readonly [number, number])[]): Measures {
  let lo = Infinity;
  for (let i = 0; i < n; i++) { const y = X[stride * i + 1]; if (!Number.isNaN(y)) lo = Math.min(lo, y); }
  const [a, b] = ends[ends.length - 1];
  const y = (r: number) => 0.5 * (X[stride * ends[r][0] + 1] + X[stride * ends[r][1] + 1]), tip = y(ends.length - 1), bent = d.shape === 'crescent', neck = bent ? y(0) : tip;
  return { span: (X[stride * b] - X[stride * a]) / 10, depth: (neck - lo) / 10, rise: bent ? (tip - neck) / 10 : 0, neck: bent ? (neck - Math.min(...ends.map((_, r) => y(r)))) / 10 : 0 };
}

/** What the blocking plan is drawn from. */
function boardOf(s: Shawl, pins: ShawlPins, rows: number, borderRows: number): Board {
  const last = rows - 1, T = pins.targets, at = (i: number): [number, number] => [s.qx[i], s.qy[i]], below = s.ends.slice(0, last), step = Math.max(3, Math.round(rows / 9)), some: [number, number][][] = [], gaps: number[] = [];
  const tips = Array.from({ length: pins.points }, (_, k): [number, number] => [T[2 * k], T[2 * k + 1]]);
  for (let r = step - 1; r < rows - borderRows; r += step) some.push(Array.from({ length: 81 }, (_, q) => s.at(r, q / 80, s.d[r])));
  for (let k = 1; k < tips.length; k++) { const x = tips[k][0] - tips[k - 1][0], y = tips[k][1] - tips[k - 1][1]; gaps.push(Math.sqrt(x * x + y * y)); }
  return { wire: [...below.map((e) => at(e[0])).reverse(), ...below.map((e) => at(e[1]))], tips, rows: some, span: s.qx[s.ends[last][1]] - s.qx[s.ends[last][0]], gap: gaps.sort((p, q) => p - q)[gaps.length >> 1] };
}
/** How much larger than its drawing the shawl is pinned out: cm for every mm of the drawing. The blocking plan is drawn at this scale. */
export const boardScale = (p: Pick<ShawlSheet, 'size' | 'board'>): number => p.size.span / p.board.span;

/** The share of the rows' length that is chain. */
function openness(g: Graph, { w, counting }: ReturnType<typeof measuresOf>): number {
  let ch = 0, all = 0;
  g.nodes.forEach((n, i) => { all += w[i]; if (!counting[i] && n.type === 'ch') ch += w[i]; });
  return all ? ch / all : 0;
}
const scale = (m: Measures, k: number): Measures => ({ span: m.span * k, depth: m.depth * k, rise: m.rise * k, neck: m.neck * k });

/**
 * How much wider than its drawing a shawl comes off the board, so that the width asked for is the width it is pinned out to, and the numbers
 * hardly change once it has been tried. By filling, variant and border (in the order of BORDERS), read off the trials of small shawls in
 * worsted; larger ones give a little more (2026-12-24, 130 trials). The trial itself does not use these.
 */
const GIVE: Readonly<Record<Shape, Readonly<Partial<Record<Idea, readonly (readonly number[])[]>>>>> = {
  triangle: { net: [[1.15, 1.15, 1.05, 1.14]], clusters: [[1.05, 1.08, 0.99, 1.05]], bands: [[0.99, 1.01, 0.95, 0.99], [1.05, 1.08, 0.97, 1.05]], diamonds: [[1.01, 1.04, 0.97, 1.04], [1.01, 1.04, 0.96, 1.02]], leaves: [[1.01, 1.04, 0.96, 1.02]], steps: [[1.02, 1.05, 0.97, 1.04], [1.02, 1.05, 0.97, 1.04]], star: [[1.02, 1.06, 0.97, 1.05]] },
  'half circle': { net: [[1.02, 1.05, 0.99, 1.02]], clusters: [[1.06, 1.09, 1.04, 1.06]], bands: [[1.02, 1.05, 1, 1.02], [1.04, 1.05, 1.01, 1.02]], diamonds: [[1.04, 1.06, 1.01, 1.04], [1.02, 1.06, 0.98, 1.02]], pineapples: [[0.99, 1.01, 0.97, 0.99]] },
  crescent: { net: [[1.02, 1.04, 0.96, 1.04]], clusters: [[1, 1.01, 0.96, 1.01]], bands: [[1, 1.03, 0.96, 1], [1.01, 1.05, 0.97, 1.01]], diamonds: [[0.95, 0.98, 0.95, 0.96], [1.04, 1.06, 0.99, 1.04]] },
};
export const expected = (d: Pick<ShawlDesign, 'shape' | 'idea' | 'form' | 'border'>, rows: number): number => (GIVE[d.shape][d.idea]?.[d.form]?.[BORDERS.indexOf(d.border)] ?? 1) + (rows > 38 ? 0.018 : 0);

/** How much higher than the middle of its neck a crescent's tips lie, as a share of its width. */
const RISE = 0.15;

export function planShawl(d: ShawlDesign): ShawlPlan {
  if (!FORMS[d.idea]?.[d.shape]) throw new ShawlError(`There is no ${d.idea} ${d.shape}.`);
  const want = widthOf(d);
  if (!(want >= LEAST_CM && want <= MOST_CM)) throw new ShawlError(`A shawl is ${LEAST_CM} to ${MOST_CM} cm wide.`);
  // about as many rows as the shape needs at this yarn's height; then twice nearer
  const h = paramsOf(d).stitches.dc.height / 10, per = d.shape === 'triangle' ? 2.95 * h : d.shape === 'half circle' ? 2.5 * h : 3.9 * h;
  let count = Math.max(8, Math.round(want / per) - 3), turn = TURN, failed: ShawlError | null = null, best: { m: Measures; drawn: Measures; f: Draft; count: number; turn: number } | null = null;
  // (how a crescent bends hangs on where its few increases happen to fall: it is brought to the same proportion each time)
  const bent = d.shape === 'crescent', tried = new Set<string>(), off = (m: Measures) => Math.abs(m.span - want) / want + (bent ? 0.6 * Math.abs(m.rise / m.span - RISE) : 0);
  const look = (n: number) => {
    if (n < 8 || tried.has(`${n} ${turn}`)) return;
    tried.add(`${n} ${turn}`);
    let f: Draft;
    // (rows that bend too little are no crescent: not this one, then)
    try { f = draftShawl(d, n, turn); } catch (e) { if (!(e instanceof ShawlError) || !bent) throw e; failed = e; return; }
    const drawn = measure(d, interleave(f.layout), 2, f.layout.qx.length, f.layout.ends), m = scale(drawn, expected(d, f.rows.length));
    if (!best || off(m) < off(best.m) - 1e-9) best = { m, drawn, f, count: n, turn };
    if (bent) turn = Math.round(64 * Math.max(1.6, Math.min(3.2, turn + 2.5 * (RISE - m.rise / m.span)))) / 64;
    count = Math.max(8, Math.round(f.rows.length - f.borderRows + ((want - m.span) / m.span) * f.rows.length));
  };
  for (let k = 0; k < (bent ? 5 : 3); k++) look(count);
  const now = () => best as { m: Measures; drawn: Measures; f: Draft; count: number; turn: number } | null;
  if (bent) {
    // of few rows a crescent bends by leaps, now more, now less than asked: some more tries round the best so far, until one is near enough
    for (const [n, t] of [[-1, 0], [1, 0], [-2, 0], [2, 0], [0, 0.125], [0, -0.125], [1, 0.125], [-1, -0.125], [1, -0.25], [-1, 0.25], [3, 0], [-3, 0]]) {
      const b = now();
      if (b && off(b.m) <= 0.04) break;
      turn = (b?.turn ?? TURN) + t; look((b?.count ?? count) + n);
    }
    if (!now()) throw failed ?? new ShawlError('The rows do not make a crescent.');
  // a border that fits only some numbers of spaces moves the end by a few rows: one more look on either side
  } else {
    for (const n of [-1, 1, -2, 2]) if (off(now()!.m) > 0.04) look(now()!.count + n);
    // (where a whole band has to come round, the next number of rows that goes may be a good deal less)
    const b = now()!;
    if (b.m.span > want && off(b.m) > 0.04) for (let n = b.f.rows.length - b.f.borderRows - 1; n >= 8; n--) if (fillRows(d, n, d.border).rows.length < b.f.rows.length - b.f.borderRows) { look(n); break; }
  }
  return finish(d, now()!.f, now()!.drawn);
}

/**
 * The widths a design can be made in, cm, from the smallest to the largest: only some numbers of rows end with a whole border and a whole
 * figure. A crescent can be bent a little more or less for nearly every width, so it goes by fives and comes out within a few cm of each.
 */
export function shawlSteps(d: ShawlDesign): number[] {
  if (d.shape === 'crescent') return Array.from({ length: (MOST_CM - LEAST_CM) / 5 + 1 }, (_, k) => LEAST_CM + 5 * k);
  const rows = new Set<number>(), out: number[] = [], most = 40 + (MOST_CM * 10) / paramsOf(d).stitches.dc.height / 2.2;
  for (let n = 8; n < most; n++) { try { rows.add(fillRows(d, n, d.border).rows.length); } catch { /* too few rows for this one */ } }
  for (const n of [...rows].sort((a, b) => a - b)) {
    const f = draftShawl(d, n), cm = Math.round(10 * expected(d, f.rows.length) * measure(d, interleave(f.layout), 2, f.layout.qx.length, f.layout.ends).span) / 10;
    if (cm > MOST_CM) break;
    if (cm >= LEAST_CM && cm > (out[out.length - 1] ?? 0) + 1.5) out.push(cm);
  }
  return out;
}
const interleave = (s: Shawl) => { const X = new Float64Array(2 * s.qx.length); for (let i = 0; i < s.qx.length; i++) { X[2 * i] = s.qx[i]; X[2 * i + 1] = s.qy[i]; } return X; };

const five = (x: number, to: number) => Math.ceil(x / to) * to;
/** The same shawl at this size, its words written anew. */
function sized<P extends Omit<ShawlSheet, 'text' | 'size' | 'loose' | 'apart'>>(p: P, size: Measures): P & Pick<ShawlSheet, 'text' | 'size' | 'loose' | 'apart'> {
  const loose = scale(size, 0.94 - 0.2 * p.open), apart = p.board.gap * boardScale({ size, board: p.board });
  return { ...p, size, loose, apart, text: shawlText({ design: p.design, rows: p.written, borderRows: p.borderRows, counts: p.counts, size, loose, metres: five(p.yarn.total.meters, 10), grams: five(p.yarn.total.grams ?? 0, 5), points: p.points, pointed: p.pointed, apart }) };
}
function finish(d: ShawlDesign, f: Draft, drawn: Measures): ShawlPlan {
  const { graph } = f.pattern, p = sized({
    design: d, pattern: f.pattern, rows: f.rows.length, borderRows: f.borderRows, stitches: graph.nodes.length, written: f.rows, counts: graph.rounds.map((r) => r.stitchCount), layout: f.layout, pins: f.pins, board: boardOf(f.layout, f.pins, f.rows.length, f.borderRows),
    points: f.pins.points, pointed: f.pins.pointed, drawn, open: f.open, yarn: estimateYarn(f.pattern, paramsOf(d)),
  }, scale(drawn, expected(d, f.rows.length)));
  const c = compilePattern(p.text), bad = c.diagnostics.find((x) => x.severity !== 'info');
  if (!c.pattern || bad) throw new ShawlError(`The written pattern does not work out: ${bad?.message ?? 'no pattern'}`);
  // told in repeats it has to come to the very stitches the rows were planned with
  const same = (q: Pattern) => JSON.stringify(q.graph.nodes.map((n) => [n.type, n.round, n.into, n.color]));
  if (same(c.pattern) !== same(f.pattern)) throw new ShawlError('The written pattern makes other stitches than its rows.');
  return { ...p, pattern: c.pattern };
}

/** What the trial on the board has to say, as far as it is needed here (core/sim blockFlat, or the summary its view passes on). */
export type Tried = Pick<FlatBlockResult, 'verdict' | 'reason' | 'needed' | 'neededRound' | 'shownS'>;

/** The verdict in plain words. */
export function verdictWords(b: Tried, size: Measures, rows: number): string {
  const r = b.neededRound ?? -1, at = r >= 0 && r < rows ? `Row ${r + 1}` : '', p = Math.round(b.needed * 100);
  if (b.verdict === 'blocks flat') return `Lies flat when it is pinned to ${Math.round(size.span)} cm.`;
  if (b.verdict === 'firm pinning') return `Lies flat when it is pinned firmly to ${Math.round(size.span)} cm: ${at || 'the edge'} has to stretch about ${p} %.`;
  if (b.verdict === 'not judged') return 'It could not be tried out.';
  return b.reason === 'ruffle' ? `Would not lie flat: ${at || 'a row'} is too full and would ruffle.` : `Would not lie flat: ${at || 'a row'} is too tight and pulls the shawl together.`;
}

/** The shawl as it came out of the trial: every pin stands at its place in the drawing times the size found there, so its measures are the drawing's times that. */
export function settled<P extends ShawlSheet>(p: P, b: Tried): P {
  const size = scale(p.drawn, b.shownS);
  return { ...sized(p, size), verdict: { verdict: b.verdict, words: verdictWords(b, size, p.rows), stretch: b.needed } };
}
/** The shawl pinned out as the app's Blocked view does it: its measures then, and the verdict. Takes some seconds. */
export function tryOut(p: ShawlPlan): { plan: ShawlPlan; blocked: FlatBlockResult } {
  const blocked = blockFlat(buildNetwork(p.pattern, paramsOf(p.design)));
  return { plan: settled(p, blocked), blocked };
}
/** What of it is plain data: for a worker to send. */
export function sheetOf({ pattern: _p, layout: _l, pins: _q, ...sheet }: ShawlPlan): ShawlSheet { return sheet; }
