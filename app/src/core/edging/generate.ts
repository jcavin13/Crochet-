/**
 * generateEdging(spec, params): plan the rows, solve the repeat, write every row onto the row below
 * (emit.ts), compile the text with the real compiler and judge it on the compiled graph (check.ts).
 *
 * Rows: Row 1 is the heading, worked into the foundation chain (sc, dc or open mesh); then the body
 * layers in order (a filet motif works as many rows as the motif is tall); an insertion works its
 * body again in reverse after the middle layer (unless `mirror: false`) and closes with a row like
 * its heading, so both its long sides are straight; an edging ends with its finishing row along the
 * free side. A popcorn row needs stitches to stand on: over a row with chain spaces the planner
 * inserts a solid sc row first (an "added" row, as the doily designer adds transition rounds).
 */
import { compilePattern } from '../notation';
import { estimateYarn } from '../yarn';
import { stitchParam, type ParamSet } from '../params';
import type { Terms } from '../graph';
import { LAYERS } from './layers';
import { countText, inTerms, skipWord, word, writeRow } from './emit';
import { columnsFor, repeatsFor, solveRepeat } from './solve';
import { classify, DEPTH_MAX, measureRows } from './check';
import type { EdgingResult, EdgingRow, EdgingSpec, Entry, HeadingKind, Layer, LayerKind, LayerParams } from './types';

export const HEADINGS: { id: HeadingKind; label: string; blurb: string }[] = [
  { id: 'sc', label: 'sc', blurb: 'A firm row of sc on the foundation chain: the edge you sew on.' },
  { id: 'dc', label: 'dc', blurb: 'A row of dc: taller, quick, still firm.' },
  { id: 'mesh', label: 'Mesh', blurb: 'An open mesh heading (dc, ch 2): light, and easy to sew through or thread a ribbon.' },
  { id: 'arches', label: 'Arches', blurb: 'A heading of chain bars (sc, ch 3, skip 3): the lightest, as on old borders begun with chain scallops.' },
];

/** The closing row of an insertion: a row like its heading. */
export function closingLayer(h: HeadingKind): Layer {
  if (h === 'arches') return { kind: 'arches', params: { size: 3 } };
  return h === 'mesh' ? { kind: 'mesh', params: { st: 'dc' } } : { kind: 'solid', params: { st: h } };
}

interface PlanRow { layer: number; step: number; role: EdgingRow['role'] }

/** The layers the spec works (body, then edge or closing) and the order of rows over them. */
export function planRows(spec: EdgingSpec): { layers: Layer[]; rows: PlanRow[] } {
  const layers: Layer[] = [...spec.body];
  const rows: PlanRow[] = [];
  const body = spec.body.map((_, i) => i);
  const order = spec.kind === 'insertion' && spec.mirror !== false ? [...body, ...body.slice(0, -1).reverse()] : body;
  for (const i of order) rows.push({ layer: i, step: 0, role: 'body' });
  if (spec.kind === 'edging' && spec.edge) { layers.push(spec.edge); rows.push({ layer: layers.length - 1, step: 0, role: 'edge' }); }
  if (spec.kind === 'insertion') { layers.push(closingLayer(spec.heading)); rows.push({ layer: layers.length - 1, step: 0, role: 'closing' }); }
  return { layers, rows };
}

export function defaultTitle(spec: EdgingSpec): string {
  if (spec.kind === 'edging') {
    const e = spec.edge ? LAYERS[spec.edge.kind].label : 'Straight';
    return `${e} edging`;
  }
  const main = spec.body.find((l) => l.kind !== 'solid') ?? spec.body[0];
  return `${main ? LAYERS[main.kind].label : 'Plain'} insertion`;
}

function headingRow(h: HeadingKind, N: number, terms: Terms): { text: string; out: Entry[]; chains: number } {
  const sk = skipWord(terms);
  if (h === 'sc') {
    return { text: `ch ${N + 1}, ${word('sc', terms)} in 2nd ch from hook, ${word('sc', terms)} in each ch across`, out: Array.from({ length: N }, () => ({ kind: 'st', st: 'sc' })), chains: N + 1 };
  }
  if (h === 'dc') {
    const w = word('dc', terms);
    return { text: `ch ${N + 2}, ${w} in 4th ch from hook (skipped ch count as ${w}), ${w} in each ch across`, out: Array.from({ length: N }, () => ({ kind: 'st', st: 'dc' })), chains: N + 2 };
  }
  if (h === 'arches') {
    const k = (N - 1) / 4, s = word('sc', terms);
    const rep = `ch 3, ${sk} next 3 ch, ${s} in next ch`;
    const out: Entry[] = [{ kind: 'st', st: 'sc' }];
    for (let i = 0; i < k; i++) out.push({ kind: 'sp', len: 3 }, { kind: 'st', st: 'sc' });
    return { text: `ch ${N + 1}, ${s} in 2nd ch from hook, ${k > 1 ? `*${rep}* x${k}` : rep}`, out, chains: N + 1 };
  }
  const k = (N - 1) / 3, w = word('dc', terms);
  const more = k - 1;
  const rep = `ch 2, ${sk} next 2 ch, ${w} in next ch`;
  const text = `ch ${N + 4}, ${w} in 8th ch from hook (skipped ch count as ${w}, ch 2)${more > 1 ? `, *${rep}* x${more}` : more === 1 ? `, ${rep}` : ''}`;
  const out: Entry[] = [{ kind: 'st', st: 'dc' }];
  for (let i = 0; i < k; i++) out.push({ kind: 'sp', len: 2 }, { kind: 'st', st: 'dc' });
  return { text, out, chains: N + 4 };
}

interface Built {
  text: string;
  rows: (Omit<EdgingRow, 'e' | 'class' | 'heightMm'> & { scallops: boolean })[];
  warnings: string[];
  chains: number;
  N: number;
  width: number;
  repeats: number;
  perSide?: number;
  capped: boolean;
  chosen: EdgingResult['chosen'];
}

function build(spec: EdgingSpec, P: ParamSet, extraRepeats = 0): Built {
  const terms: Terms = spec.terms ?? 'US';
  const { layers, rows: plan } = planRows(spec);
  const solved = solveRepeat(spec.heading, layers, plan.map((r) => r.layer));
  const headSt = spec.heading === 'sc' || spec.heading === 'arches' ? 'sc' : 'dc';
  const stitchMm = stitchParam(P, headSt).width;
  const reps = repeatsFor(spec.length, solved.width, stitchMm);
  const repeats = reps.repeats + extraRepeats;
  const N = columnsFor(solved.width, repeats);
  const warnings: string[] = [];

  const head = headingRow(spec.heading, N, terms);
  const rows: Built['rows'] = [{
    number: 1, layer: 'heading', role: 'heading', label: 'Row 1', text: '', stitches: head.out.filter((e) => e.kind === 'st').length,
    spaces: head.out.filter((e) => e.kind === 'sp').length, explain: '', summary: inTerms(`${spec.heading} heading`, terms), scallops: false,
  }];
  const lines: string[] = [`Row 1: ${head.text}. ${countText(head.out)}`];
  rows[0].text = lines[0];
  rows[0].explain = `Row 1 — heading: ${HEADINGS.find((h) => h.id === spec.heading)!.blurb} ${N} stitches${spec.heading === 'mesh' ? ` (${(N - 1) / 3} meshes)` : spec.heading === 'arches' ? ` (${(N - 1) / 4} arches)` : ''} on a chain of ${head.chains}.`;
  rows[0].explain = inTerms(rows[0].explain, terms);

  let prev = head.out;
  let forward = true;
  const pushRow = (kind: LayerKind, params: LayerParams, period: number, step: number, role: EdgingRow['role'], auto = false) => {
    const def = LAYERS[kind];
    forward = !forward;
    const input = prev.slice().reverse();
    const ops = def.ops({ N, params, period, step, forward });
    const w = writeRow(input, ops, terms, { uniform: def.uniform });
    const n = rows.length + 1;
    const line = `Row ${n}: ${def.noTurn ? 'do not turn, ' : ''}${w.body}. ${countText(w.out)}`;
    lines.push(line);
    const stitches = w.out.filter((e) => e.kind === 'st').length;
    const spaces = w.out.filter((e) => e.kind === 'sp').length;
    const name = def.rows && def.rows(params) > 1 ? `${def.label} (row ${step + 1} of ${def.rows(params)})` : def.label;
    rows.push({
      number: n, layer: kind, role, label: `Row ${n}`, text: line, stitches, spaces, auto: auto || undefined,
      explain: `Row ${n} — ${name}${auto ? ' (added)' : ''}: ${auto ? 'a popcorn row needs stitches to stand on, so the chain spaces below are filled first with ' : ''}${def.explain(params)}`,
      summary: inTerms(def.summary(params), terms), scallops: !!def.scallops,
    });
    rows[rows.length - 1].explain = inTerms(rows[rows.length - 1].explain, terms);
    prev = w.out;
  };

  for (const pr of plan) {
    const layer = layers[pr.layer];
    const { params, period } = solved.layers[pr.layer];
    const def = LAYERS[layer.kind];
    if (def.needsSolid && prev.some((e) => e.kind === 'sp')) pushRow('solid', { st: 'sc' }, 1, 0, 'body', true);
    const n = def.rows ? def.rows(params) : 1;
    for (let s = 0; s < n; s++) pushRow(layer.kind, params, period, s, pr.role);
  }
  if (reps.capped) warnings.push(`Kept to ${reps.repeats} repeats (${N} stitches) so the chart and the counter stay usable; work more repeats the same way for a longer strip.`);

  const title = spec.title?.trim() || defaultTitle(spec);
  const credits = [...new Set(layers.map((l) => LAYERS[l.kind].credit).filter(Boolean))];
  const lengthWord = spec.length.mode === 'square'
    ? ` Round a square: ${reps.perSide} repeats a side and one eased in at each corner, ends joined.`
    : '';
  const header = [
    '# Generated by the edging designer. Edit freely: it is ordinary notation.',
    `title: ${title}`,
    `terms: ${terms}`,
    `hook: ${P.hook_mm}mm`,
    `params: ${P.id}`,
    `source: generated by the edging designer (${spec.seed !== undefined ? `seed ${spec.seed}` : 'guided'})`,
    'license: CC0-1.0',
    `notes: ${spec.kind === 'edging' ? 'An edging' : 'An insertion'} worked lengthwise: Row 1 into the foundation chain, then rows along it, ${repeats} repeats of ${solved.width} stitches. Layers: ${rows.slice(1).map((r) => r.summary).filter((s, i, a) => a.indexOf(s) === i).join(', ')}.${lengthWord}${credits.length ? ` Techniques seen in ${credits.join('; ')}.` : ''}`,
    'notation: 2',
    '',
  ];
  const text = [...header, ...lines, 'Fasten off.', ''].join('\n');
  const chosen = plan.map((pr) => ({ kind: layers[pr.layer].kind, params: solved.layers[pr.layer].params, period: solved.layers[pr.layer].period }));
  return { text, rows, warnings, chains: head.chains, N, width: solved.width, repeats, perSide: reps.perSide, capped: reps.capped, chosen };
}

export function generateEdging(spec: EdgingSpec, P: ParamSet, opts: { yarnPerRepeat?: boolean } = {}): EdgingResult {
  let b: Built;
  const warnings: string[] = [];
  try { b = build(spec, P); } catch (e) {
    warnings.push(`This combination could not be written (${(e as Error).message}).`);
    return {
      spec, text: '', rows: [], warnings, notes: [], diagnostics: [], chosen: [],
      stats: { repeatWidth: 0, repeats: 0, foundation: 0, chains: 0, rows: 0, lengthMm: 0, depthMm: 0, repeatMm: 0, yarnM: 0, yarnG: 0, yarnPerRepeatM: 0 },
    };
  }
  warnings.push(...b.warnings);
  const compiled = compilePattern(b.text);
  const diagnostics = compiled.diagnostics.filter((d) => d.severity !== 'info').map((d) => ({ severity: d.severity, code: d.code, message: d.message }));
  for (const d of diagnostics) warnings.push(`Compiler ${d.severity}: ${d.message}`);
  const pattern = compiled.pattern;
  const measures = pattern ? measureRows(pattern.graph, P) : [];

  const rows: EdgingRow[] = b.rows.map((r, i) => {
    const m = measures[i];
    const e = m?.e ?? 0;
    const scallopEdge = r.role === 'edge' && r.scallops;
    const cls = classify(e, scallopEdge);
    const pct = `${e >= 0 ? '+' : '−'}${Math.abs(Math.round(e * 100))} %`;
    const verdict = cls === 'flat'
      ? (scallopEdge && e > 0.1 ? ` Length ${pct}: the extra goes into the scallops.` : ` Length ${pct}: keeps the strip's length.`)
      : cls === 'ruffle' ? ` Length ${pct}: longer than the strip — it will wave.` : ` Length ${pct}: shorter than the strip — it will pull in.`;
    const { scallops: _s, ...rest } = r;
    return { ...rest, explain: r.explain + (i ? verdict : ''), e, class: cls, heightMm: (m?.heightMm ?? 0) + (r.role === 'edge' ? m?.picotMm ?? 0 : 0) };
  });
  for (const r of rows) if (r.class !== 'flat') warnings.push(`${r.label} (${r.summary}) ${r.class === 'ruffle' ? 'is longer than the strip and will wave' : 'is shorter than the strip and will pull it in'} (${Math.round(r.e * 100)} %).`);

  const edgeRows = rows.filter((r) => r.role === 'edge');
  const edge = edgeRows[0];
  const edgeMm = edgeRows.reduce((s, r) => s + r.heightMm, 0);
  const headingMm = rows.filter((r) => r.role !== 'edge').reduce((s, r) => s + r.heightMm, 0);
  if (edge && edgeMm > DEPTH_MAX * headingMm + 1e-9) {
    warnings.push(`The ${edge.summary} edge (${(edgeMm / 10).toFixed(1)} cm deep) is deeper than ${DEPTH_MAX} × the rows that carry it (${(headingMm / 10).toFixed(1)} cm): it will flop over. Add a body row or use a smaller edge.`);
  }

  const notes: string[] = [];
  if (spec.length.mode === 'square') {
    notes.push(`Corners are not turned: a strip worked lengthwise is eased round a square — ${b.perSide} repeats along each side and one more gathered in at each corner, the two ends sewn together. A mitred corner needs short rows, which this designer does not write.`);
  }
  if (spec.kind === 'insertion') notes.push('An insertion has two straight sides: sew or crochet it between two pieces of fabric.');

  const headSt = spec.heading === 'sc' || spec.heading === 'arches' ? 'sc' : 'dc';
  const w = stitchParam(P, headSt).width;
  let yarnM = 0, yarnG = 0, perRep = 0;
  if (pattern) {
    try {
      const est = estimateYarn(pattern, P);
      yarnM = est.net.meters; yarnG = est.net.grams ?? 0;
      if (opts.yarnPerRepeat !== false) {
        const more = compilePattern(build(spec, P, 1).text).pattern;
        if (more) perRep = estimateYarn(more, P).net.meters - yarnM;
      }
    } catch { /* no estimate */ }
  }
  const stats = {
    repeatWidth: b.width, repeats: b.repeats, foundation: b.N, chains: b.chains, rows: rows.length,
    lengthMm: b.N * w, depthMm: rows.reduce((s, r) => s + r.heightMm, 0), repeatMm: b.width * w,
    yarnM, yarnG, yarnPerRepeatM: perRep, ...(b.perSide !== undefined ? { perSide: b.perSide } : {}),
  };
  return { spec, text: b.text, pattern, rows, warnings, notes, stats, diagnostics, chosen: b.chosen };
}
