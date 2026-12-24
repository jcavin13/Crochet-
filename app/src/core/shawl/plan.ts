/** From a design to a pattern: as many rows as the width asks for, the border, the measures, the yarn; and the trial on the blocking board. */
import { compilePattern } from '../notation';
import type { Pattern } from '../graph';
import { simConfig } from '../params';
import { blockFlat, type FlatBlockResult } from '../sim/blockflat';
import { blockingConfig } from '../sim/embedding';
import { buildNetwork, countsAsStitch, type Network } from '../sim/network';
import { shawlPins, type Shawl, type ShawlPins } from '../sim/shawl';
import { estimateYarn } from '../yarn';
import { borderRows, type Border } from './border';
import { edgeColor, fillRows } from './fill';
import type { RowText } from './rows';
import { paramsOf, shawlText } from './text';
import { FORMS, LEAST_CM, MOST_CM, ShawlError, SPAN_CM, type Measures, type ShawlDesign, type ShawlPlan } from './types';

/** The width asked for, cm. */
export const widthOf = (d: Pick<ShawlDesign, 'shape' | 'size' | 'cm'>): number => d.cm ?? SPAN_CM[d.shape][d.size];

interface Draft { rows: RowText[]; borderRows: number; pattern: Pattern; net: Network; layout: Shawl; pins: ShawlPins }

const HEAD = (d: ShawlDesign) => `title: ${d.title}\nterms: US\nnotation: 2\nparams: ${paramsOf(d).id}\ncolors: ${d.colors.map((c, k) => `${'ABC'[k]} ${c.name} ${c.hex}`).join('; ')}\n\n`;

/** The rows of a design, `count` of them before the border, and how they lie. */
export function draftShawl(d: ShawlDesign, count: number, border: Border = d.border): Draft {
  const body = fillRows(d, count, border), edge = borderRows(border, body.below), color = edgeColor(d), rows = [...body.rows, ...edge.map((r) => (color ? { ...r, color } : r))];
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

/** Its measures, cm, from where its stitches lie. */
export function measure(d: ShawlDesign, X: ArrayLike<number>, stride: number, n: number, ends: readonly [number, number], first: readonly [number, number]): Measures {
  let lo = Infinity, a = Infinity, b = -Infinity;
  for (let i = 0; i < n; i++) { const x = X[stride * i], y = X[stride * i + 1]; if (Number.isNaN(x)) continue; lo = Math.min(lo, y); a = Math.min(a, x); b = Math.max(b, x); }
  const y = (i: number) => X[stride * i + 1], neck = d.shape === 'crescent' ? 0.5 * (y(first[0]) + y(first[1])) : 0.5 * (y(ends[0]) + y(ends[1])), tip = 0.5 * (y(ends[0]) + y(ends[1]));
  return { span: (b - a) / 10, depth: (neck - lo) / 10, rise: d.shape === 'crescent' ? (tip - neck) / 10 : 0 };
}

/** The share of the yarn's way along the rows that is chain: how open the lace is. */
function openness(net: Network): number {
  let ch = 0, all = 0;
  for (let i = 0; i < net.nNodes; i++) { const w = net.width[i]; all += w; if (!countsAsStitch(net.graph.nodes[i]) && net.graph.nodes[i].type === 'ch') ch += w; }
  return all ? ch / all : 0;
}
const scale = (m: Measures, k: number): Measures => ({ span: m.span * k, depth: m.depth * k, rise: m.rise * k });

export function planShawl(d: ShawlDesign): ShawlPlan {
  if (!FORMS[d.idea]?.[d.shape]) throw new ShawlError(`There is no ${d.idea} ${d.shape}.`);
  const want = widthOf(d);
  if (!(want >= LEAST_CM && want <= MOST_CM)) throw new ShawlError(`A shawl is ${LEAST_CM} to ${MOST_CM} cm wide.`);
  // about as many rows as the shape needs at this yarn's height; then twice nearer
  const h = paramsOf(d).stitches.dc.height / 10, per = d.shape === 'triangle' ? 2.95 * h : d.shape === 'half circle' ? 2.5 * h : 3.9 * h;
  let count = Math.max(8, Math.round(want / per) - 3), best: { m: Measures; f: Draft; count: number } | null = null;
  const tried = new Set<number>(), off = (m: Measures) => Math.abs(m.span - want) / want;
  const look = (n: number) => {
    if (n < 8 || tried.has(n)) return;
    tried.add(n);
    const f = draftShawl(d, n), last = f.rows.length - 1, m = measure(d, interleave(f.layout), 2, f.net.nNodes, f.layout.ends[last], f.layout.ends[0]);
    if (!best || off(m) < off(best.m) - 1e-9) best = { m, f, count: n };
    count = Math.max(8, Math.round(f.rows.length - f.borderRows + ((want - m.span) / m.span) * f.rows.length));
  };
  for (let k = 0; k < 3; k++) look(count);
  // a border that fits only some numbers of spaces moves the end by a few rows: one more look on either side
  for (const n of [-1, 1, -2, 2]) if (off(best!.m) > 0.04) look(best!.count + n);
  return finish(d, best!.f, best!.m);
}
const interleave = (s: Shawl) => { const X = new Float64Array(2 * s.qx.length); for (let i = 0; i < s.qx.length; i++) { X[2 * i] = s.qx[i]; X[2 * i + 1] = s.qy[i]; } return X; };

function finish(d: ShawlDesign, f: Draft, size: Measures, verdict?: ShawlPlan['verdict']): ShawlPlan {
  const yarn = estimateYarn(f.pattern, paramsOf(d)), loose = scale(size, 0.94 - 0.2 * openness(f.net)), five = (x: number, to: number) => Math.ceil(x / to) * to;
  const text = shawlText({ design: d, rows: f.rows, borderRows: f.borderRows, counts: f.pattern.graph.rounds.map((r) => r.stitchCount), size, loose, metres: five(yarn.total.meters, 10), grams: five(yarn.total.grams ?? 0, 5), points: f.pins.points, pointed: f.pins.pointed });
  const c = compilePattern(text), bad = c.diagnostics.find((x) => x.severity !== 'info');
  if (!c.pattern || bad) throw new ShawlError(`The written pattern does not work out: ${bad?.message ?? 'no pattern'}`);
  // told in repeats it has to come to the very stitches the rows were planned with
  const same = (p: Pattern) => JSON.stringify(p.graph.nodes.map((n) => [n.type, n.round, n.into, n.color]));
  if (same(c.pattern) !== same(f.pattern)) throw new ShawlError('The written pattern makes other stitches than its rows.');
  return { design: d, text, pattern: c.pattern, rows: f.rows.length, borderRows: f.borderRows, stitches: f.pattern.graph.nodes.length, layout: f.layout, pins: f.pins, written: f.rows, net: f.net, size, loose, yarn, ...(verdict ? { verdict } : {}) };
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
  const f: Draft = { rows: [...p.written], borderRows: p.borderRows, pattern: p.pattern, net: p.net, layout: p.layout, pins: p.pins }, b = blockFlat(f.net), s = f.layout, last = f.rows.length - 1;
  const size = measure(p.design, b.positions, 3, f.net.nNodes, s.ends[last], s.ends[0]);
  return { plan: finish(p.design, f, size, { verdict: b.verdict, words: verdictWords(b, size, f.pattern.graph.rounds), stretch: b.needed }), blocked: b };
}
