/** From a design to a pattern: as many rows as the width asks for, the border, the measures, the yarn; and the trial on the blocking board. */
import { compilePattern } from '../notation';
import type { Pattern } from '../graph';
import { simConfig } from '../params';
import { blockFlat, type FlatBlockResult } from '../sim/blockflat';
import { blockingConfig } from '../sim/embedding';
import { buildNetwork, countsAsStitch, type Network } from '../sim/network';
import { shawlPins, type Shawl, type ShawlPins } from '../sim/shawl';
import { estimateYarn } from '../yarn';
import { borderRows } from './border';
import { edgeColor, fillRows } from './fill';
import { TURN } from './front';
import type { RowText } from './rows';
import { paramsOf, shawlText } from './text';
import { FORMS, LEAST_CM, MOST_CM, ShawlError, SPAN_CM, type Measures, type ShawlDesign, type ShawlPlan } from './types';

/** The width asked for, cm. */
export const widthOf = (d: Pick<ShawlDesign, 'shape' | 'size' | 'cm'>): number => d.cm ?? SPAN_CM[d.shape][d.size];

interface Draft { rows: RowText[]; borderRows: number; pattern: Pattern; net: Network; layout: Shawl; pins: ShawlPins }

const HEAD = (d: ShawlDesign) => `title: ${d.title}\nterms: US\nnotation: 2\nparams: ${paramsOf(d).id}\ncolors: ${d.colors.map((c, k) => `${'ABC'[k]} ${c.name} ${c.hex}`).join('; ')}\n\n`;

/** The rows of a design, `count` of them before the border, and how they lie. `turn`: how far a crescent bends. */
export function draftShawl(d: ShawlDesign, count: number, turn?: number): Draft {
  const { border } = d, body = fillRows(d, count, border, turn), edge = borderRows(border, body.below), color = edgeColor(d), rows = [...body.rows, ...edge.map((r) => (color ? { ...r, color } : r))];
  // (one yarn: said once, in Row 1)
  if (d.colors.length === 1) rows[0] = { ...rows[0], color: 'A' };
  const text = HEAD(d) + rows.map((r, k) => `Row ${k + 1}${r.color ? ` (${r.color})` : ''}: ${r.text}.`).join('\n') + '\n';
  const c = compilePattern(text), bad = c.diagnostics.find((x) => x.severity !== 'info');
  if (!c.pattern || bad) throw new ShawlError(`The rows do not add up: ${bad?.message ?? 'no pattern'}`);
  const net = buildNetwork(c.pattern, paramsOf(d)), layout = net.shawl;
  if (!layout || layout.kind !== d.shape) throw new ShawlError(`The rows do not make a ${d.shape}${layout ? ` but a ${layout.kind}` : ''}.`);
  const pins = shawlPins(layout, { g: net.graph, w: net.width, h: net.height, counting: net.graph.nodes.map(countsAsStitch) }, rows.length - 1, blockingConfig(simConfig).pin_spacing);
  return { rows, borderRows: edge.length, pattern: c.pattern, net, layout, pins };
}

/** Its measures, cm, from where its stitches lie; `ends`: the stitches at the ends of every row, the first row's first. */
export function measure(d: Pick<ShawlDesign, 'shape'>, X: ArrayLike<number>, stride: number, n: number, ends: readonly (readonly [number, number])[]): Measures {
  let lo = Infinity;
  for (let i = 0; i < n; i++) { const y = X[stride * i + 1]; if (!Number.isNaN(y)) lo = Math.min(lo, y); }
  const [a, b] = ends[ends.length - 1];
  const y = (r: number) => 0.5 * (X[stride * ends[r][0] + 1] + X[stride * ends[r][1] + 1]), tip = y(ends.length - 1), bent = d.shape === 'crescent', neck = bent ? y(0) : tip;
  return { span: (X[stride * b] - X[stride * a]) / 10, depth: (neck - lo) / 10, rise: bent ? (tip - neck) / 10 : 0, neck: bent ? (neck - Math.min(...ends.map((_, r) => y(r)))) / 10 : 0 };
}

/** How much larger than its drawing the shawl is pinned out: cm for every mm of the drawing. The blocking plan is drawn at this scale. */
export function boardScale(s: Shawl, size: Measures): number { const [a, b] = s.ends[s.ends.length - 1]; return size.span / (s.qx[b] - s.qx[a]); }
/** From one pin of the lower edge to the next: the middle one of all the distances, cm. */
function pinGap(pins: ShawlPins, scale: number): number {
  const gaps: number[] = [], T = pins.targets;
  for (let k = 1; k < pins.points; k++) { const x = T[2 * k] - T[2 * k - 2], y = T[2 * k + 1] - T[2 * k - 1]; gaps.push(Math.sqrt(x * x + y * y)); }
  return gaps.sort((p, q) => p - q)[gaps.length >> 1] * scale;
}

/** The share of the yarn's way along the rows that is chain: how open the lace is. */
function openness(net: Network): number {
  let ch = 0, all = 0;
  for (let i = 0; i < net.nNodes; i++) { const w = net.width[i]; all += w; if (!countsAsStitch(net.graph.nodes[i]) && net.graph.nodes[i].type === 'ch') ch += w; }
  return all ? ch / all : 0;
}
const scale = (m: Measures, k: number): Measures => ({ span: m.span * k, depth: m.depth * k, rise: m.rise * k, neck: m.neck * k });

/** How much higher than the middle of its neck a crescent's tips lie, as a share of its width. */
const RISE = 0.15;

export function planShawl(d: ShawlDesign): ShawlPlan {
  if (!FORMS[d.idea]?.[d.shape]) throw new ShawlError(`There is no ${d.idea} ${d.shape}.`);
  const want = widthOf(d);
  if (!(want >= LEAST_CM && want <= MOST_CM)) throw new ShawlError(`A shawl is ${LEAST_CM} to ${MOST_CM} cm wide.`);
  // about as many rows as the shape needs at this yarn's height; then twice nearer
  const h = paramsOf(d).stitches.dc.height / 10, per = d.shape === 'triangle' ? 2.95 * h : d.shape === 'half circle' ? 2.5 * h : 3.9 * h;
  let count = Math.max(8, Math.round(want / per) - 3), turn = TURN, failed: ShawlError | null = null, best: { m: Measures; f: Draft; count: number; turn: number } | null = null;
  // (how a crescent bends hangs on where its few increases happen to fall: it is brought to the same proportion each time)
  const bent = d.shape === 'crescent', tried = new Set<string>(), off = (m: Measures) => Math.abs(m.span - want) / want + (bent ? 0.6 * Math.abs(m.rise / m.span - RISE) : 0);
  const look = (n: number) => {
    if (n < 8 || tried.has(`${n} ${turn}`)) return;
    tried.add(`${n} ${turn}`);
    let f: Draft;
    // (rows that bend too little are no crescent: not this one, then)
    try { f = draftShawl(d, n, turn); } catch (e) { if (!(e instanceof ShawlError) || !bent) throw e; failed = e; return; }
    const m = measure(d, interleave(f.layout), 2, f.net.nNodes, f.layout.ends);
    if (!best || off(m) < off(best.m) - 1e-9) best = { m, f, count: n, turn };
    if (bent) turn = Math.round(64 * Math.max(1.6, Math.min(3.2, turn + 2.5 * (RISE - m.rise / m.span)))) / 64;
    count = Math.max(8, Math.round(f.rows.length - f.borderRows + ((want - m.span) / m.span) * f.rows.length));
  };
  for (let k = 0; k < (bent ? 5 : 3); k++) look(count);
  const now = () => best as { m: Measures; f: Draft; count: number; turn: number } | null;
  if (bent) {
    // of few rows a crescent bends by leaps, now more, now less than asked: some more tries round the best so far, until one is near enough
    for (const [n, t] of [[-1, 0], [1, 0], [-2, 0], [2, 0], [0, 0.125], [0, -0.125], [1, 0.125], [-1, -0.125], [1, -0.25], [-1, 0.25], [3, 0], [-3, 0]]) {
      const b = now();
      if (b && off(b.m) <= 0.04) break;
      turn = (b?.turn ?? TURN) + t; look((b?.count ?? count) + n);
    }
    if (!now()) throw failed ?? new ShawlError('The rows do not make a crescent.');
  // a border that fits only some numbers of spaces moves the end by a few rows: one more look on either side
  } else for (const n of [-1, 1, -2, 2]) if (off(now()!.m) > 0.04) look(now()!.count + n);
  return finish(d, now()!.f, now()!.m);
}
const interleave = (s: Shawl) => { const X = new Float64Array(2 * s.qx.length); for (let i = 0; i < s.qx.length; i++) { X[2 * i] = s.qx[i]; X[2 * i + 1] = s.qy[i]; } return X; };

function finish(d: ShawlDesign, f: Draft, size: Measures, verdict?: ShawlPlan['verdict']): ShawlPlan {
  const yarn = estimateYarn(f.pattern, paramsOf(d)), loose = scale(size, 0.94 - 0.2 * openness(f.net)), five = (x: number, to: number) => Math.ceil(x / to) * to, apart = pinGap(f.pins, boardScale(f.layout, size));
  const text = shawlText({ design: d, rows: f.rows, borderRows: f.borderRows, counts: f.pattern.graph.rounds.map((r) => r.stitchCount), size, loose, metres: five(yarn.total.meters, 10), grams: five(yarn.total.grams ?? 0, 5), points: f.pins.points, pointed: f.pins.pointed, apart });
  const c = compilePattern(text), bad = c.diagnostics.find((x) => x.severity !== 'info');
  if (!c.pattern || bad) throw new ShawlError(`The written pattern does not work out: ${bad?.message ?? 'no pattern'}`);
  // told in repeats it has to come to the very stitches the rows were planned with
  const same = (p: Pattern) => JSON.stringify(p.graph.nodes.map((n) => [n.type, n.round, n.into, n.color]));
  if (same(c.pattern) !== same(f.pattern)) throw new ShawlError('The written pattern makes other stitches than its rows.');
  return { design: d, text, pattern: c.pattern, rows: f.rows.length, borderRows: f.borderRows, stitches: f.pattern.graph.nodes.length, layout: f.layout, pins: f.pins, apart, written: f.rows, net: f.net, size, loose, yarn, ...(verdict ? { verdict } : {}) };
}

/** The verdict in plain words. */
export function verdictWords(b: FlatBlockResult, size: Measures, rows: readonly { label: string }[]): string {
  const at = rows[b.neededRound ?? -1]?.label ?? '', p = Math.round(b.needed * 100);
  if (b.verdict === 'blocks flat') return `Lies flat when it is pinned to ${Math.round(size.span)} cm.`;
  if (b.verdict === 'firm pinning') return `Lies flat when it is pinned firmly to ${Math.round(size.span)} cm: ${at || 'the edge'} has to stretch about ${p} %.`;
  if (b.verdict === 'not judged') return 'It could not be tried out.';
  return b.reason === 'ruffle' ? `Would not lie flat: ${at || 'a row'} is too full and would ruffle.` : `Would not lie flat: ${at || 'a row'} is too tight and pulls the shawl together.`;
}

/** The shawl pinned out as the app's Blocked view does it: its measures then, and the verdict. Takes some seconds. */
export function tryOut(p: ShawlPlan): { plan: ShawlPlan; blocked: FlatBlockResult } {
  const f: Draft = { rows: [...p.written], borderRows: p.borderRows, pattern: p.pattern, net: p.net, layout: p.layout, pins: p.pins }, b = blockFlat(f.net), s = f.layout;
  const size = measure(p.design, b.positions, 3, f.net.nNodes, s.ends);
  return { plan: finish(p.design, f, size, { verdict: b.verdict, words: verdictWords(b, size, f.pattern.graph.rounds), stretch: b.needed }), blocked: b };
}
