/**
 * Motif families: motifs made to be joined to another motif stitch for stitch.
 *
 *   matchEdge(design, target, P)   re-solve a motif so its edge has the target's stitches per side
 *                                  (and comes as close as it can to its side length)
 *   fillerFor(design, P)           the small square between octagons, the triangle between
 *                                  hexagons (stars) — solved against the motif's edge
 *   partialMotif(design, part, P)  half / quarter motifs worked in ROWS for straightening a layout's
 *                                  edges: half-hexagon, half-square triangle (diagonal half), quarter
 *                                  square. Each row follows a round of the whole motif with a cut
 *                                  group at both ends; the full edges end with the parent's stitches
 *                                  per side.
 */
import { compilePattern } from '../notation';
import { estimateYarn } from '../yarn';
import { paramSetById, stitchParam, type ParamSet } from '../params';
import { targetsOfRound } from '../graph/queries';
import { colorName, colorRuns, colorsHeader } from '../blanket/colors';
import { toUK } from '../blanket';
import { hookLabel } from '../amigurumi/rounds';
import { DEFAULT_PALETTE, planColors } from './colors';
import { MotifRound, type EngineRound, type Tok } from './engine';
import { flowerPetal, polygonCandidates, type Cand, type Ctx } from './layers';
import { designMotif, planMotif, solveTarget, type DesignResult, type TargetResult } from './design';
import { presetById } from './presets';
import type { MotifEdge, MotifRoundInfo } from './types';
import type { EdgeTarget, LayerKind, LayerParams, MotifLayer, MotifSpec } from './spec';
import { isRingStart, isSpaceStart } from './spec';
import { SIDES_OF, type MotifBand, type MotifDesign, type MotifShapeKind } from './types';

const specOf = (d: MotifDesign): MotifSpec | undefined => (d.spec && typeof d.spec === 'object' && (d.spec as MotifSpec).v === 1 ? (d.spec as MotifSpec) : undefined);

/** Re-solve `design` so its edge meets `target` (stitches per side exactly when it says so). */
export function matchEdge(design: MotifDesign, target: EdgeTarget, P: ParamSet): DesignResult & { target: TargetResult } {
  const spec = specOf(design);
  if (!spec) throw new Error('matchEdge: the design has no generator spec (it was not made by the motif designer)');
  return solveTarget({ ...spec, target }, P);
}

/** What fills the gaps when this shape tiles: octagon → small square, hexagon → triangle (stars), else none. */
export function fillerShape(shape: MotifShapeKind): MotifShapeKind | null {
  return shape === 'octagon' ? 'square' : shape === 'hexagon' ? 'triangle' : null;
}

/** The small motif between octagons (a square) or hexagons (a triangle), solved against `design`'s edge. */
export function fillerFor(design: MotifDesign, P: ParamSet, base?: MotifSpec): (DesignResult & { target: TargetResult }) | null {
  const shape = fillerShape(design.shape);
  if (!shape) return null;
  const parent = specOf(design);
  const palette = parent?.palette;
  const spec: MotifSpec = base ?? (shape === 'square'
    ? { ...presetById('octagon-square')!.spec }
    : { v: 1, shape: 'triangle', title: 'Triangle for hexagons', colorPlan: { kind: 'single' }, layers: [{ kind: 'solid-start', params: { per: 3 } }, { kind: 'solid' }, { kind: 'edge' }] });
  // the same edge stitch and corner as the motif, so the two edges read alike
  const layers: MotifLayer[] = spec.layers.map((l, i) => (i === spec.layers.length - 1 && l.kind === 'edge' ? { ...l, params: { ...(l.params ?? {}), st: design.edge.stitch === 'hdc' || design.edge.stitch === 'dc' ? design.edge.stitch : 'sc', ...(design.edge.cornerKind === 'ch-sp' && design.edge.cornerChains ? { cornerCh: design.edge.cornerChains } : {}) } } : l));
  return solveTarget({ ...spec, layers, palette: palette ?? spec.palette, title: spec.title, target: { stitchesPerSide: design.edge.stitchesPerSide, sideMm: design.edge.sideMm } }, P);
}

/* ------------------------------------------------------------------ half and quarter motifs */

export type Part = 'half' | 'quarter';

/** Which partial motifs a shape has: half (cut through two opposite corners) and, for squares, quarter. */
export function partsFor(shape: MotifShapeKind): Part[] {
  const n = SIDES_OF[shape];
  if (!n || n % 2) return [];
  return n === 4 ? ['half', 'quarter'] : ['half'];
}

const PART_NAME: Record<string, string> = { 'square-half': 'Half-square triangle', 'square-quarter': 'Quarter square', 'hexagon-half': 'Half hexagon', 'octagon-half': 'Half octagon' };

interface RowPlan { kind: LayerKind; params: LayerParams; cand: Cand; next: Tok[] }

/**
 * A half or quarter motif in rows. Row 1 starts in a magic ring; then one row per polygon round of
 * the whole motif (centre rounds are replaced by solid rows — a row cannot go round a centre); the
 * last rows and the edge row are solved so the full edges get the parent's stitches per side.
 */
export function partialMotif(design: MotifDesign, part: Part, P: ParamSet): DesignResult | null {
  const spec = specOf(design);
  const n = SIDES_OF[design.shape];
  if (!spec || !n || n % 2 || (part === 'quarter' && n !== 4)) return null;
  const s = part === 'half' ? n / 2 : n / 4; // full sides
  const want = design.edge.stitchesPerSide;
  const plan = planMotif(spec, P);
  const notes: string[] = [];
  const polyRounds = plan.rounds.filter((r) => r.stage !== 'centre' && !isRingStart(r.kind));
  const start = plan.rounds[0];
  const centreRounds = plan.rounds.filter((r) => r.stage === 'centre').length;
  if (centreRounds) notes.push(`The whole motif's centre (${centreRounds} round${centreRounds > 1 ? 's' : ''}) is worked all round a ring, which rows cannot do: the ${part} starts with solid rows instead.`);
  // row 1: sides of the start round, the corners between them, a cut stitch at each end
  const granny = !!start && isSpaceStart(start.kind);
  const g = Number(start?.params.size ?? 3), cc = Number(start?.params.ch ?? 2), per = Number(start?.params.per ?? 2);
  const h = (start?.params.st as 'dc' | 'hdc' | 'tr' | 'sc') ?? 'dc';
  const row1 = (): EngineRound => {
    const R = new MotifRound([], P);
    R.ring(0);
    if (start?.kind === 'flower-start') {
      // half a flower, like a granny start's half: a dc at each cut end, the petals between with
      // their chains; the spaces between petals that were corners stay corners
      const fper = Number(start.params.per ?? 1), fch = Number(start.params.ch ?? 3), petal = flowerPetal(String(start.params.st ?? 'pc'));
      R.tchCounts('dc');
      for (let j = 0; j < s * fper; j++) { if (j) R.chain(fch); R.into('ring', [{ st: petal, n: 1 }]); }
      R.into('ring', [{ st: { t: 'dc' }, n: 1 }]);
      const out = R.finish();
      let k = 0;
      out.next.forEach((t) => { if (t.kind === 'sp') { if ((k + 1) % fper === 0) t.corner = true; k++; } });
      return out;
    }
    if (start?.kind === 'wheel-start') {
      // half a wheel: a spoke at each cut end and s·per − 1 spaces between (per − 1 along each full
      // side, as in the whole wheel), the s − 1 corners where the whole wheel's sides meet
      const wper = Number(start.params.per ?? 2), wch = Number(start.params.ch ?? 2), sh = (start.params.st as 'dc' | 'tr') ?? 'tr';
      R.tchCounts(sh);
      for (let j = 0; j < s * wper - 1; j++) { R.chain(wch); R.into('ring', [{ st: { t: sh }, n: 1 }]); }
      const out = R.finish();
      let k = 0;
      out.next.forEach((t) => { if (t.kind === 'sp') { if ((k + 1) % wper === 0) t.corner = true; k++; } });
      return out;
    }
    const tallH = h === 'sc' ? 'dc' : h;
    R.tchCounts(tallH);
    const sideN = granny ? g : Math.max(1, per - 1);
    const items: (Tok & { corner?: boolean })[] = [];
    if (granny) {
      R.same([{ st: { t: tallH }, n: g }]);
      for (let j = 1; j < s; j++) { R.chain(cc); R.into('ring', [{ st: { t: tallH }, n: g }]); }
      R.into('ring', [{ st: { t: tallH }, n: 1 }]);
    } else {
      const total = 1 + s * sideN + (s - 1) + 1;
      R.same([{ st: { t: tallH }, n: total - 1 }]);
    }
    const out = R.finish();
    if (!granny) {
      // corners: one stitch after each side's stitches
      let k = 1;
      for (let j = 1; j < s; j++) { k += sideN; out.next[k].corner = true; k += 1; }
    } else out.next.forEach((t) => { if (t.kind === 'sp') t.corner = true; });
    void items;
    return out;
  };
  // rows from the parent's polygon rounds, V-stitch rows included (they were solid rows until
  // 2026-12, issue M4: a V-stitch round worked as a row is ordinary crochet); the edge row last
  const asRow = (k: LayerKind): LayerKind => k;
  const body = polyRounds.slice(0, -1).map((r) => ({ kind: asRow(r.kind), params: r.params }));
  const last = polyRounds[polyRounds.length - 1];
  const edge = last ? { kind: asRow(last.kind), params: last.params } : { kind: 'edge' as LayerKind, params: {} };
  // (the generator version goes along for the rows' own choices: generator 3's lacy corners)
  const ctxBase = (prev: Tok[], index: number): Ctx => ({ prev, n, m: plan.m, P, heights: ['sc', 'hdc', 'dc', 'tr'], lacy: 0.5, index, rows: true, ...(spec.gen ? { gen: spec.gen } : {}) });
  const perSide = (list: Tok[]) => {
    // full sides of a row: between the row ends (outermost stitches excluded) and the corners
    const inner = list.slice(1, -1);
    const out: number[] = [];
    let c = 0;
    for (const t of inner) { if (t.corner) { out.push(c); c = 0; } else if (t.kind === 'st') c++; }
    out.push(c);
    return out;
  };
  const place = (rows: RowPlan[], step: { kind: LayerKind; params: LayerParams }, relax: string[] = []): RowPlan | null => {
    const prev = rows.length ? rows[rows.length - 1].next : row1().next;
    const fixed: LayerParams = { ...step.params };
    for (const k of relax) delete fixed[k];
    const cands = polygonCandidates(step.kind, ctxBase(prev, rows.length + 1), fixed);
    if (!cands.length) return null;
    const c = cands.sort((x, y) => x.cost - y.cost)[0];
    return { kind: step.kind, params: c.params, cand: c, next: c.round.next };
  };
  // try: body rows as in the parent (dropping the first ones or repeating the last), then the edge
  // row with its adjustment free, until the full sides have the parent's count
  let best: { rows: RowPlan[]; miss: number } | null = null;
  const tries: { kind: LayerKind; params: LayerParams }[][] = [];
  for (let drop = 0; drop <= body.length; drop++) tries.push(body.slice(drop));
  for (let extra = 1; extra <= 4; extra++) tries.push([...body, ...Array.from({ length: extra }, () => body[body.length - 1] ?? { kind: 'solid' as LayerKind, params: {} })]);
  for (const seq of tries) {
    const rows: RowPlan[] = [];
    let ok = true;
    for (const st of seq) { const r = place(rows, st); if (!r) { ok = false; break; } rows.push(r); }
    if (!ok) continue;
    const variants: LayerParams[] = [edge.params];
    if (edge.kind === 'edge') for (const adj of [-2, -1, 0, 1, 2]) for (const corner of [edge.params.corner, '1-2', '2-2', '1-1', '2-1']) variants.push({ ...edge.params, adj, corner: corner ?? '1-2' });
    for (const v of variants) {
      const r = place(rows, { kind: edge.kind, params: v });
      if (!r) continue;
      const ps = perSide(r.next);
      const miss = ps.reduce((a, x) => a + Math.abs(x - want), 0) + (new Set(ps).size > 1 ? 5 : 0);
      if (!best || miss < best.miss) best = { rows: [...rows, r], miss };
      if (miss === 0) break;
    }
    if (best?.miss === 0) break;
  }
  if (!best) return null;
  if (best.miss) notes.push(`The full edges come out at ${perSide(best.rows[best.rows.length - 1].next).join('/')} stitches, not ${want} — the closest these rows get.`);

  // ---- text
  const palette = spec.palette?.length ? spec.palette : DEFAULT_PALETTE;
  const rowsAll: EngineRound[] = [row1(), ...best.rows.map((r) => r.cand.round)];
  const stages = rowsAll.map((_r, i) => (i === rowsAll.length - 1 ? 'edge' as const : i === 0 ? 'shape' as const : 'body' as const));
  const parentColors = design.bands.map((b) => b.colorKey);
  const colorOf = rowsAll.map((_r, i) => parentColors[parentColors.length - rowsAll.length + i] ?? planColors(spec.colorPlan, stages, palette)[i]);
  const used = new Set(colorOf);
  const name = PART_NAME[`${design.shape}-${part}`] ?? `${part} ${design.shape}`;
  const title = `${name} for ${design.title}`;
  const lines = ['# Generated by the motif designer. Edit freely: it is ordinary notation.', `title: ${title}`, 'terms: US', `yarn: ${P.yarn_weight}`, `hook: ${hookLabel(P.hook_mm)}`];
  if (paramSetById(P.id)) lines.push(`params: ${P.id}`);
  lines.push(`source: generated by the motif designer (${part} of ${design.title})`, 'license: CC0-1.0');
  const ch = colorsHeader(palette, used);
  if (ch && used.size > 1) lines.push(`colors: ${ch}`);
  lines.push(`notes: A ${part} motif worked in rows, for straightening the edge of a layout of "${design.title}". Its full edges have ${want} stitches like the whole motif; the straight edge is the row ends.`);
  lines.push('notation: 2'); // rows read the same in both notations (notation.md 3.3)
  lines.push('');
  // colour changes in the graph (notation.md 3.10): "Row 3 (B):" where a colour starts
  const starts = new Set(used.size > 1 ? colorRuns(colorOf).map((r) => r.from) : []);
  rowsAll.forEach((r, i) => {
    lines.push(`Row ${i + 1}${starts.has(i) ? ` (${colorOf[i]})` : ''}: ${r.text}${i === rowsAll.length - 1 ? ', fasten off' : ''}. ${r.count}`);
  });
  let text = lines.join('\n') + '\n';
  const compiled = compilePattern(text);
  const warnings = [...notes];
  for (const d of compiled.diagnostics) if (d.severity !== 'info') warnings.push(`Compiler ${d.severity}: ${d.message}`);
  const pattern = compiled.pattern;

  // ---- edge, from the compiled graph: the last row split at its corner spaces / stitches
  let parts: NonNullable<MotifEdge['parts']> = [];
  let full = perSide(best.rows[best.rows.length - 1].next);
  if (pattern) {
    const g = pattern.graph;
    const r = g.rounds.length - 1;
    const tg = targetsOfRound(g, r);
    const lastNodes = best.rows[best.rows.length - 1].cand.round.nodes;
    // corner chain spaces of the last row in working order (engine and graph make the same spaces)
    const cornerSp = new Set<number>();
    lastNodes.forEach((nd, i) => { if (nd.kind === 'ch' && nd.chain && nd.group !== undefined) cornerSp.add(nd.sp ?? -1); void i; });
    const spaces = tg.filter((e) => e.kind === 'space');
    const counts: number[] = [];
    let c = 0, spIdx = -1;
    const sts = tg.filter((e) => e.kind === 'stitch').length;
    for (const e of tg) {
      if (e.kind === 'space') { spIdx++; if (cornerSp.has(spIdx)) { counts.push(c); c = 0; } continue; }
      c++;
    }
    counts.push(c);
    void spaces; void sts;
    if (counts.length === s) full = counts.map((x, i) => x - (i === 0 ? 1 : 0) - (i === counts.length - 1 ? 1 : 0));
  }
  const side = design.edge.sideMm;
  const R = design.edge.circumradiusMm;
  const nRows = rowsAll.length;
  for (const x of full) parts.push({ kind: 'full', stitches: x, lengthMm: side * (x / Math.max(1, want)) });
  if (part === 'half') parts.push({ kind: 'cut', stitches: 2 * nRows, lengthMm: 2 * R });
  else parts = [{ kind: 'cut', stitches: nRows, lengthMm: R }, ...parts, { kind: 'cut', stitches: nRows, lengthMm: R }];
  if (full.some((x) => x !== want)) warnings.push(`Full edges: ${full.join(', ')} stitches (the whole motif has ${want}).`);
  warnings.push('Rows are not judged by the flatness rule (it has no centre to measure from); the full sides follow the whole motif\'s counts round by round.');

  const rowKinds: string[] = [start?.kind ?? 'solid-start', ...best.rows.map((r) => r.kind)];
  const bands: MotifBand[] = rowsAll.map((_r, i) => design.bands[design.bands.length - nRows + i] ?? design.bands[0]).map((b, i) => ({
    ...b, round: i, label: `Row ${i + 1}`, colorKey: colorOf[i], kind: rowKinds[i] ?? b.kind,
    stitches: pattern?.graph.rounds[i]?.stitchCount ?? rowsAll[i]?.stitches,
  }));
  // directions of the outline's sides (layout convention, see MotifEdge.parts)
  const vDeg = (k: number) => 90 + 180 / n + (360 * k) / n;
  if (part === 'half') parts.forEach((p, i) => { p.angleDeg = p.kind === 'full' ? vDeg(i) + 180 / n : vDeg(0) - 90; });
  else if (parts.length === 3) { parts[0].angleDeg = vDeg(0) - 90; parts[1].angleDeg = vDeg(0) + 180 / n; parts[2].angleDeg = vDeg(1) + 90; }
  // per-row info, as for whole motifs
  const rounds: MotifRoundInfo[] = rowsAll.map((r, i) => ({
    index: i, kind: rowKinds[i] ?? 'solid', stage: i === 0 ? 'shape' : i === rowsAll.length - 1 ? 'edge' : 'body', source: -1, params: (i ? best.rows[i - 1].params : {}) as Record<string, number | string>,
    colorKey: colorOf[i], text: lines.find((l) => l.startsWith(`Row ${i + 1}:`) || l.startsWith(`Row ${i + 1} (`)) ?? '', class: 'n/a', e: 0, loose: false,
    message: 'Rows are not judged by the flatness rule.', shape: 'polygon', stitches: pattern?.graph.rounds[i]?.stitchCount ?? r.stitches, acrossMm: 2 * bands[i].rOuter, perSide: [],
  }));
  let yarnByColor: Record<string, number> = {};
  if (pattern) {
    const est = estimateYarn(pattern, P, used.size > 1 ? {} : { colorOfRound: () => colorOf[0] });
    yarnByColor = Object.fromEntries(Object.entries(est.byColor ?? {}).map(([k, a]) => [k, a.meters]));
  }
  if (spec.terms === 'UK') text = toUK(text);
  void stitchParam;
  const result: DesignResult = {
    title, shape: design.shape, text, pattern,
    edge: { ...design.edge, stitchesPerSide: full[0] ?? 0, parts, lastRoundText: lines.filter((l) => /^Row \d+( \([A-Z][A-Z0-9]*\))?:/.test(l)).pop() },
    bands, colors: palette.filter((c) => used.has(c.key)), yarnByColor,
    stitches: pattern ? pattern.graph.nodes.filter((x) => x.type !== 'slst').length : 0,
    flat: design.flat, warnings, paramsId: P.id, spec: { ...spec, part } as unknown, part, parentTitle: design.title, rounds,
    extras: { plan, diagnostics: compiled.diagnostics.filter((d) => d.severity !== 'info').map((d) => ({ severity: d.severity, code: d.code, message: d.message })), perSide: full },
  };
  return result;
}

/** A design's spec, or the design re-made from it (for saved motifs that lost their pattern). */
export function regenerate(design: MotifDesign, P: ParamSet): DesignResult | null {
  const spec = specOf(design);
  return spec ? designMotif(spec, P) : null;
}
