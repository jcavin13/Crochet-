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
import { columnsFor, framePlan, repeatsFor, solveRepeat } from './solve';
import { generateCrosswise } from './crosswise';
import { cornerStitch, frameHeading, frameRow, frameSegments, type Seg } from './frame';
import { classify, DEPTH_MAX, measureRows } from './check';
import type { EdgingResult, EdgingRow, EdgingSpec, Entry, HeadingKind, Layer, LayerKind, LayerParams, StitchWord } from './types';

/** The generator version new designs are made with (EdgingSpec.gen; absent = 1). Version 2:
 *  round 5's mitred and crosswise frames (frame.ts, crosswise.ts); every other design is the same.
 *  Version 3 (generators v7): a cornered crosswise frame's last row writes `2 sc in each of next 8 row
 *  ends` (no W_COUNT_PLACE warning; the same stitches); every other design is the same as version 2. */
export const GEN_LATEST = 3;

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

export function headingRow(h: HeadingKind, N: number, terms: Terms, period = h === 'arches' ? 4 : 1): { text: string; out: Entry[]; chains: number } {
  const sk = skipWord(terms);
  if (h === 'sc') {
    return { text: `ch ${N + 1}, ${word('sc', terms)} in 2nd ch from hook, ${word('sc', terms)} in each ch across`, out: Array.from({ length: N }, () => ({ kind: 'st', st: 'sc' })), chains: N + 1 };
  }
  if (h === 'dc') {
    const w = word('dc', terms);
    return { text: `ch ${N + 2}, ${w} in 4th ch from hook (skipped ch count as ${w}), ${w} in each ch across`, out: Array.from({ length: N }, () => ({ kind: 'st', st: 'dc' })), chains: N + 2 };
  }
  if (h === 'arches') {
    const L = period - 1, k = (N - 1) / period, s = word('sc', terms);
    const rep = `ch ${L}, ${sk} next ${L} ch, ${s} in next ch`;
    const out: Entry[] = [{ kind: 'st', st: 'sc' }];
    for (let i = 0; i < k; i++) out.push({ kind: 'sp', len: L }, { kind: 'st', st: 'sc' });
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
  sides?: [number, number];
  headPeriod: number;
  capped: boolean;
  chosen: EdgingResult['chosen'];
}

function build(spec: EdgingSpec, P: ParamSet, extraRepeats = 0): Built {
  const terms: Terms = spec.terms ?? 'US';
  const { layers, rows: plan } = planRows(spec);
  const solved = solveRepeat(spec.heading, layers, plan.map((r) => r.layer), spec.kind === 'insertion');
  const headSt = spec.heading === 'sc' || spec.heading === 'arches' ? 'sc' : 'dc';
  const stitchMm = stitchParam(P, headSt).width;
  const stitchMmSc = stitchParam(P, 'sc').width;
  const reps = repeatsFor(spec.length, solved.width, stitchMm);
  const fp = spec.length.mode === 'frame' ? framePlan(spec.length, solved.width, stitchMm) : undefined;
  const sides: [number, number] | undefined = fp ? [fp.sides[0] + extraRepeats, fp.sides[1]] : undefined;
  const repeats = sides ? 2 * (sides[0] + sides[1]) : reps.repeats + extraRepeats;
  const N = columnsFor(solved.width, repeats);
  const warnings: string[] = [];

  // generator 2: a frame's Row 1 turns the corners too (frame.ts, frameHeading)
  const gen2 = (spec.gen ?? 1) >= 2 && !!sides;
  const hOf = (w: StitchWord) => stitchParam(P, w === 'tr' || w === 'hdc' ? w : w === 'sc' || w === 'rsc' ? 'sc' : 'dc').height;
  const wOf = (w: StitchWord) => stitchParam(P, w === 'tr' || w === 'hdc' ? w : w === 'sc' || w === 'rsc' ? 'sc' : 'dc').width;
  const chMm = stitchParam(P, 'ch').width;
  let top = hOf(headSt), gained = 0;
  const arms1 = Math.max(1, Math.round(hOf(headSt) / wOf(headSt)));
  let head = headingRow(spec.heading, N, terms, solved.headPeriod);
  let frameSegs0: Seg[] | undefined;
  if (gen2) {
    const fh = frameHeading(spec.heading, head.out, solved.width, sides!, arms1, terms);
    head = { text: fh.text, out: fh.out, chains: fh.chains };
    frameSegs0 = fh.segs;
    gained = 2 * arms1 * wOf(headSt);
  }
  const rows: Built['rows'] = [{
    number: 1, layer: 'heading', role: 'heading', label: 'Row 1', text: '', stitches: head.out.filter((e) => e.kind === 'st').length,
    spaces: head.out.filter((e) => e.kind === 'sp').length, explain: '', summary: inTerms(`${spec.heading} heading`, terms), scallops: false,
  }];
  const lines: string[] = [`Row 1: ${head.text}. ${countText(head.out)}`];
  rows[0].text = lines[0];
  rows[0].explain = `Row 1 — heading: ${HEADINGS.find((h) => h.id === spec.heading)!.blurb} ${N} stitches${spec.heading === 'mesh' ? ` (${(N - 1) / 3} meshes)` : spec.heading === 'arches' ? ` (${(N - 1) / solved.headPeriod} ch-${solved.headPeriod - 1} arches${solved.headPeriod !== 4 ? `: ch-${solved.headPeriod - 1} rather than ch-3, so the heading's arches fit the repeat of the row above` : ''})` : ''} on a chain of ${head.chains}.`;
  if (gen2) rows[0].explain += ` Round the frame Row 1 turns the corners too: ${2 * arms1 + 1} ${headSt} in each corner chain and ${arms1 + 1} in the first and the last chain (${rows[0].stitches} stitches), so the inner corners are sharp.`;
  rows[0].explain = inTerms(rows[0].explain, terms);

  let prev = head.out;
  let forward = true;
  let segs: Seg[] | undefined = frameSegs0 ?? (sides ? frameSegments(head.out, solved.width, sides) : undefined);
  const corners: EdgingRow['corner'][] = [gen2 ? { st: headSt, arms: arms1 } : undefined];
  // the running distance of each row's centre from Row 1's, and the increases made so far
  let prevH = hOf(headSt), dist = 0, made = 0;
  const pushRow = (kind: LayerKind, params: LayerParams, period: number, step: number, role: EdgingRow['role'], auto = false) => {
    const def = LAYERS[kind];
    forward = !forward;
    let w: { body: string; out: Entry[] };
    if (segs) {
      const cs = cornerStitch(kind, params, step);
      let arms: number;
      if (gen2) {
        // the corner's gain so far against 2 × the height of this row's top above the foundation
        top += hOf(cs);
        const w = wOf(cs), first = corners.length === 1;
        arms = Math.max(1, Math.round((2 * top - gained + (first ? w - chMm : 0)) / (2 * w)));
        gained += first ? (2 * arms - 1) * w + chMm : 2 * arms * w;
      } else {
        dist += (prevH + hOf(cs)) / 2;
        prevH = hOf(cs);
        arms = Math.max(1, Math.round(dist / stitchMmSc) - made);
        made += arms;
      }
      const f = frameRow(segs, kind, params, period, step, forward, solved.width, terms, arms, stitchMmSc);
      segs = f.segs;
      w = f;
      corners.push({ st: cs, arms });
    } else {
      const input = prev.slice().reverse();
      const ops = def.ops({ N, params, period, step, forward, stitchMm: stitchMmSc });
      w = writeRow(input, ops, terms, { uniform: def.uniform });
    }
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
    const below = segs ? segs.filter((g) => g.kind === 'side').flatMap((g) => g.entries) : prev;
    if (def.needsSolid && below.some((e) => e.kind === 'sp')) pushRow('solid', { st: 'sc' }, 1, 0, 'body', true);
    const n = def.rows ? def.rows(params) : 1;
    for (let s = 0; s < n; s++) pushRow(layer.kind, params, period, s, pr.role);
  }
  if (fp?.capped) warnings.push(`Kept to ${sides![0]} × ${sides![1]} repeats a side (${N} stitches) so the chart and the counter stay usable: the frame fits a smaller rectangle than asked.`);
  else if (reps.capped && !fp) warnings.push(`Kept to ${reps.repeats} repeats (${N} stitches) so the chart and the counter stay usable; work more repeats the same way for a longer strip.`);

  const title = spec.title?.trim() || defaultTitle(spec);
  const credits = [...new Set(layers.map((l) => LAYERS[l.kind].credit).filter(Boolean))];
  const lengthWord = spec.length.mode === 'square'
    ? ` Round a square: ${reps.perSide} repeats a side and one eased in at each corner, ends joined.`
    : sides ? ` Mitred round a rectangle: ${sides[0]} repeats along each long side and ${sides[1]} along each short one (as the inner edge runs: ${sides[0]}, ${sides[1]}, ${sides[0]}, ${sides[1]}); the corners increase in every row${gen2 ? ', Row 1 included' : ' after Row 1'}, and the two ends of the strip meet at the fourth corner — sew them together.`
      : '';
  const header = [
    '# Generated by the edging designer. Edit freely: it is ordinary notation.',
    `title: ${title}`,
    `terms: ${terms}`,
    `hook: ${P.hook_mm}mm`,
    `params: ${P.id}`,
    `source: generated by the edging designer (${spec.seed !== undefined ? `seed ${spec.seed}${spec.seedVersion && spec.seedVersion > 1 ? `, surprise v${spec.seedVersion}` : ''}` : 'guided'})`,
    'license: CC0-1.0',
    `notes: ${spec.kind === 'edging' ? 'An edging' : 'An insertion'} worked lengthwise: Row 1 into the foundation chain, then rows along it, ${repeats} repeats of ${solved.width} stitches. Layers: ${rows.slice(1).map((r) => r.summary).filter((s, i, a) => a.indexOf(s) === i).join(', ')}.${lengthWord}${credits.length ? ` Techniques seen in ${credits.join('; ')}.` : ''}`,
    'notation: 2',
    '',
  ];
  const text = [...header, ...lines, 'Fasten off.', ''].join('\n');
  const chosen = plan.map((pr) => ({ kind: layers[pr.layer].kind, params: solved.layers[pr.layer].params, period: solved.layers[pr.layer].period }));
  rows.forEach((r, i) => { if (corners[i]) r.corner = corners[i]; });
  return { text, rows, warnings, chains: head.chains, N, width: solved.width, repeats, perSide: reps.perSide, sides, headPeriod: solved.headPeriod, capped: (fp ?? reps).capped, chosen };
}

export function generateEdging(spec: EdgingSpec, P: ParamSet, opts: { yarnPerRepeat?: boolean } = {}): EdgingResult {
  if (spec.crosswise) return generateCrosswise(spec, P, opts);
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

  // a mitred frame: row j must be longer than Row 1 by 2·d at each corner (8·d in all), d its
  // centre's distance from Row 1's centre
  const w0 = stitchParam(P, 'sc').width;
  let dist = 0;
  const gen2 = (spec.gen ?? 1) >= 2 && !!b.sides;
  const headW = stitchParam(P, spec.heading === 'sc' || spec.heading === 'arches' ? 'sc' : 'dc').width;
  const chMm = stitchParam(P, 'ch').width;
  let top = 0;
  const rows: EdgingRow[] = b.rows.map((r, i) => {
    const m = measures[i];
    if (i > 0) dist += ((measures[i - 1]?.heightMm ?? 0) + (m?.heightMm ?? 0)) / 2;
    let e = b.sides && m && measures[0] ? m.course / (measures[0].course + (8 * dist) / w0) - 1 : m?.e ?? 0;
    if (gen2 && m) {
      // generator 2: row j's top stands Y above the foundation and needs 8·Y more than the foundation's
      // straight length; the three corner chains (from Row 2) are a chain's width each, not a stitch's
      top += m.heightMm;
      const corr = i > 0 ? 3 * (1 - chMm / w0) : 0;
      e = (m.course - corr) / ((b.N * headW) / w0 + (8 * top) / w0) - 1;
    }
    const scallopEdge = r.role === 'edge' && r.scallops;
    const cls = classify(e, scallopEdge);
    const pct = `${e >= 0 ? '+' : '−'}${Math.abs(Math.round(e * 100))} %`;
    const verdict = cls === 'flat'
      ? (scallopEdge && e > 0.1 ? ` Length ${pct}: the extra goes into the scallops.` : ` Length ${pct}: keeps the strip's length.`)
      : cls === 'ruffle' ? ` Length ${pct}: longer than the strip — it will wave.` : ` Length ${pct}: shorter than the strip — it will pull in.`;
    const { scallops: _s, ...rest } = r;
    const corner = r.corner && gen2 ? (i === 0 ? '' : ` Corners: (${r.corner.arms > 1 ? `${r.corner.arms} ` : ''}${r.corner.st}, ch 1, ${r.corner.arms > 1 ? `${r.corner.arms} ` : ''}${r.corner.st}) in ${i === 1 ? 'the centre stitch of each corner' : 'each corner chain'}, ${r.corner.st} in each stitch either side of it, ${r.corner.arms} more in the end stitches.`)
      : r.corner ? ` Corners: (${r.corner.arms > 1 ? `${r.corner.arms} ` : ''}${r.corner.st}, ch 1, ${r.corner.arms > 1 ? `${r.corner.arms} ` : ''}${r.corner.st}) in each corner, ${r.corner.st} in each stitch either side of it, ${r.corner.arms} more in the end stitches.` : '';
    return { ...rest, explain: r.explain + (i ? verdict : '') + inTerms(corner, spec.terms ?? 'US'), e, class: cls, heightMm: (m?.heightMm ?? 0) + (r.role === 'edge' ? m?.picotMm ?? 0 : 0) };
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
    notes.push(`Corners are not turned: a strip worked lengthwise is eased round a square — ${b.perSide} repeats along each side and one more gathered in at each corner, the two ends sewn together. For corners turned in every row, choose a mitred frame.`);
  }
  if (b.sides) {
    notes.push(`Mitred corners: ${b.sides[0]} repeats along each long side, ${b.sides[1]} along each short side of the inner edge. Every row${gen2 ? ', Row 1 included,' : ' after Row 1'} increases at the three corners in the middle of the strip and at both of its ends; the two ends meet at the fourth corner — sew them together edge to edge.`);
  }
  if (spec.heading === 'arches' && b.headPeriod !== 4) {
    notes.push(`Arch heading: ch-${b.headPeriod - 1} arches (sc, ch ${b.headPeriod - 1}, skip ${b.headPeriod - 1}) instead of ch-3, the nearest arch whose repeat of ${b.headPeriod} fits the rows above.`);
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
        // a frame grows two repeats at a time (one more on each long side)
        if (more) perRep = (estimateYarn(more, P).net.meters - yarnM) / (b.sides ? 2 : 1);
      }
    } catch { /* no estimate */ }
  }
  const stats = {
    repeatWidth: b.width, repeats: b.repeats, foundation: b.N, chains: b.chains, rows: rows.length,
    lengthMm: b.N * w, depthMm: rows.reduce((s, r) => s + r.heightMm, 0), repeatMm: b.width * w,
    yarnM, yarnG, yarnPerRepeatM: perRep, ...(b.perSide !== undefined ? { perSide: b.perSide } : {}), ...(b.sides ? { sides: b.sides } : {}), ...(spec.heading === 'arches' ? { headingPeriod: b.headPeriod } : {}),
  };
  return { spec, text: b.text, pattern, rows, warnings, notes, stats, diagnostics, chosen: b.chosen };
}
