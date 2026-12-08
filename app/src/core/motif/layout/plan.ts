/**
 * planLayout(spec, designs, params, yarn?) — the whole project from a layout spec: slots and
 * which sides meet, design + colourway per slot, compatibility of the edges that meet, counts,
 * finished size, yarn per colour (as a YarnEstimate the YarnPanel accepts), time, joining plan
 * with assembly order, and a border estimate. Pure and deterministic.
 */
import { stitchParam, type ParamSet } from '../../params';
import { resolveYarn, yarnAmount, type YarnEstimate, type YarnSpec } from '../../yarn';
import { SIDES_OF, type MotifColor, type MotifDesign, type MotifShapeKind } from '../types';
import { paletteKeyOf, resolveColors } from './colorways';
import { checkCompat, type CompatReport } from './compat';
import { findContacts, freeSegments, apothemOf, outlineLoops, type Contact, type Pt } from './geometry';
import { assemblyPlan, edgeWords, JOIN_BY_ID, joinCost, jaygLastRound, NOTATION_NOTE, POINT_TEXT, seamLineCount, seamText, type AssemblyPlan, type JoinCost, type JoinMethodDef } from './join';
import type { LayoutContact, Placement, Slot } from './model';
import { alikePairs, assignColorways, assignDesigns, type PlaceSlot } from './placement';
import { planBorder, type BorderPlan } from './border';
import type { KindAssign, LayoutSpec } from './spec';
import { joinUnitOf } from './emit';
import { buildPieces, extentOf, finishPieces, fitCounts, kindDef, TILING_BY_ID, type Region, type SlotKindDef, type TilingDef } from './tilings';

export interface CountRow {
  /** stable id for the checklist: design|colourway|part */
  id: string;
  design: string;
  designTitle: string;
  colorway?: string;
  colorwayName: string;
  part: Slot['part'];
  partLabel: string;
  count: number;
  fraction: number;
  /** colour per design key under this colourway */
  colors: Record<string, MotifColor>;
  metersEach: number;
  stitchesEach: number;
}

export interface Totals {
  /** pieces to make (all copies) */
  pieces: number;
  /** full-motif equivalents */
  motifEquivalents: number;
  rows: CountRow[];
  stitches: number;
  minutes: { motifs: number; joins: number; border: number; total: number };
  meters: { motifs: number; joins: number; border: number; total: number };
}

export interface JoinPlan {
  method: JoinMethodDef;
  seams: number;
  seamMm: number;
  pointJoins: number;
  seamLines: number;
  cost: JoinCost;
  perSeam: { label: string; count: number; text: string }[];
  assembly: AssemblyPlan;
  jaygRounds: { design: string; title: string; sides: number; text: string }[];
  notes: string[];
}

export interface LayoutPlan {
  spec: LayoutSpec;
  tiling: TilingDef;
  kinds: (SlotKindDef & { count: number })[];
  mainKind: string;
  shape: MotifShapeKind;
  sideMm: number;
  region: Exclude<Region, { kind: 'size' }>;
  slots: Slot[];
  contacts: LayoutContact[];
  nbrs: number[][];
  /** per slot id (undefined for switched-off slots) */
  placements: (Placement | undefined)[];
  compat: CompatReport;
  alike: [number, number][];
  totals: Totals;
  yarn: YarnEstimate;
  joining: JoinPlan;
  border: BorderPlan;
  size: { widthMm: number; heightMm: number; piecesWidthMm: number; piecesHeightMm: number; borderMm: number; gapMm: number; targetMm?: { w: number; h: number } };
  /** drawing bounds (all slots, before the border), mm */
  view: { w: number; h: number };
  /** outline loops of the assembled piece in drawn coordinates (for the border drawing) */
  outline: Pt[][];
  colors: Record<string, MotifColor>;
  warnings: string[];
  notes: string[];
  designs: Record<string, MotifDesign>;
}

const SQ = new Set(['square-grid', 'square-brick', 'oct-square', 'circle-square']);

/** Side length the tiling is built from: polygons' side, circles' diameter. */
export function tilingSide(d: MotifDesign | undefined): number {
  if (!d) return 100;
  if (d.shape === 'circle' || d.edge.sides === 0) return 2 * (d.edge.circumradiusMm || d.edge.apothemMm || 50);
  return d.edge.sideMm || 100;
}

/**
 * (M14) How far a circle's picots stand beyond its stitch tops, in mm: circles joined picot to picot
 * (`fillerJoins: 'picots'`) are held apart by their picots, so each piece reaches its circumradius
 * plus this. A picot of k chains (`ch-k picot`; 3 by default) folds in half: its height is the
 * parameter set's picot height (a 3-chain picot) · k / 3. The largest picot of the last round
 * counts; 0 for a design that does not join at picots (`joinUnitOf`).
 */
export function picotReachMm(d: MotifDesign | undefined, params: ParamSet): number {
  if (!d?.pattern || joinUnitOf(d) !== 'picots') return 0;
  const g = d.pattern.graph, last = g.rounds.length - 1;
  let ch = 0;
  for (const n of g.nodes) if (n.round === last && n.type === 'picot') ch = Math.max(ch, n.chains ?? 3);
  return ch ? (stitchParam(params, 'picot').height * ch) / 3 : 0;
}

/** Defaults for kinds without an assignment: the first design of the right shape. */
export function defaultAssign(def: SlotKindDef, designs: MotifDesign[], mainShape?: MotifShapeKind, refSideMm?: number): KindAssign | undefined {
  const want = def.shape === 'any' ? mainShape : def.shape;
  const fits = designs.filter((x) => !want || x.shape === want);
  // fillers: the design whose side comes closest to the main motif's
  const d = (refSideMm && def.role === 'filler' && fits.length > 1 ? fits.slice().sort((a, b) => Math.abs(a.edge.sideMm - refSideMm) - Math.abs(b.edge.sideMm - refSideMm))[0] : fits[0]) ?? (def.shape === 'any' ? designs[0] : undefined);
  return d?.id ? { designs: [{ id: d.id, weight: 1, colorways: [] }], blocks: 'checkerboard' } : undefined;
}

export function planLayout(spec: LayoutSpec, designs: MotifDesign[], params: ParamSet, yarn?: YarnSpec): LayoutPlan {
  const tiling = TILING_BY_ID[spec.tiling] ?? TILING_BY_ID['square-grid'];
  const byId: Record<string, MotifDesign> = {};
  for (const d of designs) if (d.id) byId[d.id] = d;
  const warnings: string[] = [];
  const notes: string[] = [];
  const mainDef = tiling.kinds.find((k) => k.role === 'main') ?? tiling.kinds[0];
  // assignments (with defaults)
  const kindsA: Record<string, KindAssign | undefined> = {};
  const firstOf = (a?: KindAssign) => a?.designs.map((x) => byId[x.id]).find(Boolean);
  const mainAssign = spec.kinds[mainDef.id]?.designs.some((x) => byId[x.id]) ? spec.kinds[mainDef.id] : defaultAssign(mainDef, designs);
  kindsA[mainDef.id] = mainAssign;
  const mainDesign = firstOf(mainAssign);
  const shape: MotifShapeKind = mainDef.shape === 'any' ? mainDesign?.shape ?? 'square' : mainDef.shape;
  for (const k of tiling.kinds) {
    if (k.id === mainDef.id) continue;
    kindsA[k.id] = spec.kinds[k.id]?.designs.some((x) => byId[x.id]) ? spec.kinds[k.id] : defaultAssign(k, designs, shape, mainDesign?.edge.sideMm);
  }
  const P = params;
  const method = JOIN_BY_ID[spec.join.method] ?? JOIN_BY_ID['sc-ridge'];
  // (M14) circles joined at picots are spaced by their picots' reach too (one per piece and contact:
  // the fillers' gap is sized from the same spacing; see `picotReachMm`)
  const picotSpacing = spec.options.fillerJoins === 'picots' && tiling.family === 'circle' && method.kind === 'jayg';
  const s = tilingSide(mainDesign) + (picotSpacing ? 2 * picotReachMm(mainDesign, P) : 0);
  const wsc = stitchParam(P, 'sc').width;
  const gapMm = tiling.id === 'bunting' ? 0 : method.gapW * wsc;

  // region
  let region: Exclude<Region, { kind: 'size' }>;
  let targetMm: { w: number; h: number } | undefined;
  if (spec.region.kind === 'size') {
    targetMm = { w: spec.region.widthCm * 10, h: spec.region.heightCm * 10 };
    const borderGuess = spec.border.enabled ? spec.border.rounds.length * stitchParam(P, 'hdc').height : 0;
    const pitch = pitchOf(shape, s);
    const f = 1 + gapMm / pitch;
    const fit = fitCounts(tiling.id, s * f, shape, targetMm.w - 2 * borderGuess, targetMm.h - 2 * borderGuess, spec.options);
    region = { kind: 'rect', cols: fit.cols, rows: fit.rows };
  } else if ((spec.region.kind === 'hex' || spec.region.kind === 'diamond') && !tiling.regions.includes(spec.region.kind)) {
    region = { kind: 'rect', cols: spec.region.n, rows: spec.region.n };
  } else region = spec.region;
  if (region.kind === 'rect') region = { kind: 'rect', cols: clampN(region.cols), rows: tiling.id === 'bunting' ? 1 : clampN(region.rows) };
  else region = { ...region, n: Math.max(1, Math.min(30, Math.round(region.n))) };

  // pieces
  const raw = buildPieces(tiling.id, { s, shape, region, opts: spec.options });
  const pieces = finishPieces(raw);
  const mask = new Set(spec.mask);
  // normalise to the origin
  let x0 = Infinity, y0 = Infinity;
  for (const p of pieces) {
    if (p.poly.length) for (const [x, y] of p.poly) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); }
    else { x0 = Math.min(x0, p.cx - p.size); y0 = Math.min(y0, p.cy - p.size); }
  }
  if (!Number.isFinite(x0)) { x0 = 0; y0 = 0; }
  const slots: Slot[] = pieces.map((p, id) => {
    const poly = p.poly.map(([x, y]) => [x - x0, y - y0] as Pt);
    return { ...p, cx: p.cx - x0, cy: p.cy - y0, poly, id, off: mask.has(p.key), ring: 0, x: 0, y: 0, outline: [] };
  });
  const active = (i: number) => !slots[i].off;

  // contacts
  const contacts0: Contact[] = findContacts(slots, 0.5, active);
  const contacts: LayoutContact[] = contacts0.map((c) => ({ ...c, type: 'side' as const }));
  const circles = slots.some((x) => x.shape === 'circle');
  if (circles) contacts.push(...circleContacts(slots));
  if (tiling.wrap) contacts.push(...wrapContacts(slots));
  const nbrs: number[][] = slots.map(() => []);
  for (const c of contacts) { if (!nbrs[c.a].includes(c.b)) nbrs[c.a].push(c.b); if (!nbrs[c.b].includes(c.a)) nbrs[c.b].push(c.a); }

  const wrapSides = new Set(contacts.filter((c) => c.type === 'wrap').flatMap((c) => [`${c.a}:${c.sideA}`, `${c.b}:${c.sideB}`]));
  const free = circles && slots.every((x) => x.shape === 'circle') ? [] : freeSegments(slots, method.kind === 'none' ? [] : contacts0, active).filter((f) => !wrapSides.has(`${f.slot}:${f.side}`));
  // rings from the centre
  const act = slots.filter((x) => !x.off);
  const pitch = pitchOf(shape, s);
  computeRings(act, nbrs, slots, SQ.has(tiling.id), pitch);

  // designs and colourways
  // part kinds use their own assignment when one is given (a half / quarter motif design), else their base kind's
  for (const k of new Set(act.filter((x) => x.part !== 'full').map((x) => x.kind))) {
    if (spec.kinds[k]?.designs.some((x) => byId[x.id])) kindsA[k] = spec.kinds[k];
  }
  const ps: PlaceSlot[] = act.map((x) => ({ id: x.id, key: x.key, kind: x.kind, base: x.part !== 'full' && kindsA[x.kind] ? x.kind : x.base, cx: x.cx, cy: x.cy, row: x.row, col: x.col, ring: x.ring }));
  const designOfSlot = assignDesigns(ps, nbrs, kindsA, spec.placement.seed, pitch);
  const useOf = (designId: string) => {
    for (const a of Object.values(kindsA)) { const u = a?.designs.find((x) => x.id === designId); if (u) return u; }
    return undefined;
  };
  // paint: design overrides first (colourways depend on the design)
  for (const x of act) {
    const p = spec.paint[x.key];
    if (p?.design && byId[p.design]) designOfSlot.set(x.id, p.design);
  }
  const cwRes = assignColorways(ps, nbrs, designOfSlot, (d) => (useOf(d)?.colorways ?? []).map((c) => c.id), spec.placement.rule, spec.placement.seed, pitch, spec.placement.dither ?? true);
  const painted = new Set<number>();
  for (const x of act) {
    const p = spec.paint[x.key];
    if (!p) continue;
    const d = designOfSlot.get(x.id);
    if (p.design && byId[p.design]) painted.add(x.id);
    if (p.colorway && d && (useOf(d)?.colorways ?? []).some((c) => c.id === p.colorway)) { cwRes.cw.set(x.id, p.colorway); painted.add(x.id); }
  }
  const placements: (Placement | undefined)[] = slots.map((x) => (x.off ? undefined : { slot: x.id, design: designOfSlot.get(x.id), colorway: cwRes.cw.get(x.id), painted: painted.has(x.id) || undefined }));
  const designOf = (slot: number) => byId[placements[slot]?.design ?? ''];
  const alike = alikePairs(nbrs, designOfSlot, cwRes.cw);
  if (spec.placement.rule === 'no-adjacent') {
    for (const sh of cwRes.short) warnings.push(`${byId[sh.design]?.title ?? sh.design}: no two neighbours alike is not possible with ${sh.have} colourways here — it needs at least ${sh.need}. ${alike.length} neighbouring pair${alike.length === 1 ? '' : 's'} still match.`);
  }

  // compatibility
  const kindShape = (k: string) => kindDef(tiling, k).shape;
  const compat = checkCompat(slots, contacts, designOf, kindShape, method, mainDef.id);
  for (const sh of compat.shapes) warnings.push(sh.message);
  for (const p of compat.pairs) if (p.verdict === 'mismatch') warnings.push(p.message);

  // spacing for the join allowance, then the drawn geometry
  const f = 1 + gapMm / pitch;
  for (const x of slots) {
    x.x = x.cx * f; x.y = x.cy * f;
    const dx = x.x - x.cx, dy = x.y - x.cy;
    x.outline = x.poly.map(([a, b]) => [a + dx, b + dy] as Pt);
  }
  for (const c of contacts) {
    const sa = slots[c.a], sb = slots[c.b];
    const dx = (sa.x - sa.cx + sb.x - sb.cx) / 2, dy = (sa.y - sa.cy + sb.y - sb.cy) / 2;
    c.p = [c.p[0] + dx, c.p[1] + dy]; c.q = [c.q[0] + dx, c.q[1] + dy];
  }
  const ext = extentOfSlots(slots, true);
  const all = extentOfSlots(slots, false);

  // joining
  const joinContacts = method.kind === 'none' || tiling.id === 'bunting' ? [] : contacts.filter((c) => !slots[c.a].off && !slots[c.b].off);
  const seamLines = seamLineCount(joinContacts);
  const cost = joinCost(method, joinContacts, designOf, P, seamLines, { gapMm: spec.options.gapMm, pennants: act.length });
  const style: 'grid' | 'strips' | 'spiral' = Object.values(kindsA).some((a) => a?.blocks === 'medallion' && a.designs.length > 1) || region.kind === 'hex' ? 'spiral' : tiling.family === 'hexagon' || tiling.family === 'triangle' ? 'strips' : 'grid';
  const assembly = assemblyPlan(method, slots, joinContacts, style);
  const perSeam = seamGroups(joinContacts, slots, designOf, method);
  const jaygRounds: JoinPlan['jaygRounds'] = [];
  if (method.kind === 'jayg' && assembly.jayg) {
    const seen = new Set<string>();
    for (const e of assembly.jayg) {
      const d = designOf(e.slot);
      const n = new Set(e.joins.map((j) => j.side)).size;
      if (!d || n === 0 || seen.has(`${d.id}|${n}`)) continue;
      seen.add(`${d.id}|${n}`);
      jaygRounds.push({ design: d.id!, title: d.title, sides: n, text: jaygLastRound(d, n) });
    }
    jaygRounds.sort((a, b) => a.title.localeCompare(b.title) || a.sides - b.sides);
  }
  const joinNotes = [NOTATION_NOTE, `Suits: ${method.suits}. Avoid: ${method.avoid}.`];
  if (tiling.pointJoins) joinNotes.push(POINT_TEXT);
  if (act.some((x) => designOf(x.id)?.bands.at(-1)?.texture === 'petal' || /picot/i.test(designOf(x.id)?.text.split('\n').filter((l) => /^rnd/i.test(l)).at(-1) ?? ''))) joinNotes.push('Picot or shell edges are awkward to join: there is no level row of stitches to work through. Join at the picot tips (JAYG or a few sewn stitches), or add a plain round first.');
  if (gapMm > 0) joinNotes.push(`${method.name} adds about ${(gapMm / 10).toFixed(1)} cm between motifs (counted in the size).`);
  const seamMm = joinContacts.reduce((a, c) => a + c.length, 0);
  const joining: JoinPlan = {
    method, seams: joinContacts.filter((c) => c.type !== 'point').length, seamMm, pointJoins: joinContacts.filter((c) => c.type === 'point').length,
    seamLines, cost, perSeam, assembly, jaygRounds, notes: joinNotes,
  };

  // border (free outline computed on the analysis geometry, before spacing)
  const outline: Pt[][] = free.length
    ? outlineLoops(free).map((L) => L.segs.map((g) => { const x = slots[g.slot]; return [g.p[0] + x.x - x.cx, g.p[1] + x.y - x.cy] as Pt; }))
    : circles ? [circleHull(slots)] : [];
  const border = planBorder(spec.border.rounds, spec.border.enabled, slots, free, designOf, P, circles && !slots.some((x) => x.shape !== 'circle'));

  // colours
  const colors: Record<string, MotifColor> = {};
  for (const c of spec.palette) colors[c.key] = c;
  // totals
  const copies = Math.max(1, Math.round(spec.copies || 1));
  const rowsMap = new Map<string, CountRow>();
  let motifM = 0, motifSts = 0, equiv = 0;
  const byColor: Record<string, number> = {};
  const addColor = (k: string, m: number) => { byColor[k] = (byColor[k] ?? 0) + m; };
  for (const x of act) {
    const pl = placements[x.id]!;
    const d = designOf(x.id);
    if (!d) continue;
    const use = useOf(d.id!);
    const cw = use?.colorways.find((c) => c.id === pl.colorway);
    const id = `${d.id}|${cw?.id ?? 'design'}|${x.part}`;
    // a half / quarter design carries its own yarn; a whole design on a part slot counts as that fraction
    const fr = d.part && d.part !== 'whole' ? 1 : x.fraction;
    let row = rowsMap.get(id);
    if (!row) {
      let metersEach = 0;
      for (const m of Object.values(d.yarnByColor)) metersEach += m * fr;
      row = {
        id, design: d.id!, designTitle: d.title, colorway: cw?.id, colorwayName: cw?.name ?? 'As designed', part: x.part,
        partLabel: x.part === 'full' ? '' : kindDef(tiling, x.kind).label, count: 0, fraction: x.fraction,
        colors: resolveColors(d, cw, spec.palette), metersEach, stitchesEach: Math.round(d.stitches * fr),
      };
      rowsMap.set(id, row);
    }
    row.count += copies;
    equiv += x.fraction * copies;
    for (const [k, m] of Object.entries(d.yarnByColor)) {
      const pk = paletteKeyOf(d, cw, spec.palette, k);
      if (!colors[pk]) { const own = d.colors.find((c) => c.key === k); colors[pk] = { key: pk, name: own?.name ?? pk, hex: own?.hex ?? '#cccccc' }; }
      const mm = m * fr * copies;
      addColor(pk, mm);
      motifM += mm;
    }
    motifSts += d.stitches * fr * copies;
  }
  const joinColor = spec.join.color;
  const joinM = cost.meters * copies;
  if (joinM > 0) addColor(joinColor, joinM);
  let borderM = 0;
  for (const [k, m] of Object.entries(border.byColor)) { addColor(k, m * copies); borderM += m * copies; }
  for (const k of Object.keys(byColor)) if (!colors[k]) colors[k] = { key: k, name: k, hex: k.startsWith('#') ? k : '#cccccc' };
  const rows = [...rowsMap.values()].sort((a, b) => (a.part === 'full' ? 0 : 1) - (b.part === 'full' ? 0 : 1) || a.designTitle.localeCompare(b.designTitle) || a.colorwayName.localeCompare(b.colorwayName, undefined, { numeric: true }));
  const pace = Math.max(1, spec.pace || 20);
  const joinSts = cost.stitches * copies;
  const minutes = { motifs: motifSts / pace, joins: method.kind === 'sewn' ? (joinSts * 2) / pace : joinSts / pace, border: (border.stitches * copies) / pace, total: 0 };
  minutes.total = minutes.motifs + minutes.joins + minutes.border;
  const net = motifM + joinM + borderM;
  const totals: Totals = {
    pieces: rows.reduce((a, r) => a + r.count, 0), motifEquivalents: equiv, rows,
    stitches: Math.round(motifSts + joinSts + border.stitches * copies), minutes,
    meters: { motifs: motifM, joins: joinM, border: borderM, total: net },
  };

  // yarn estimate (YarnPanel `estimate`)
  const ry = resolveYarn(P, yarn);
  const yarnEst: YarnEstimate = {
    total: yarnAmount(net * (1 + ry.allowance), ry), net: yarnAmount(net, ry), perRound: [],
    byStitch: Object.fromEntries(Object.entries({ motifs: motifM, joins: joinM, border: borderM }).filter(([, m]) => m > 0)),
    byColor: Object.fromEntries(Object.entries(byColor).map(([k, m]) => [k, yarnAmount(m, ry)])),
    notes: [
      ry.status === 'nominal' ? 'Nominal estimate from the motifs\' own yarn figures (stitch sizes and a model of each stitch) — not checked against real yarn; your tension can move it by 20 %. Weigh a swatch to calibrate.' : 'Calibrated with your swatch.',
      `Allowance of ${Math.round(ry.allowance * 100)} % on top for tails, the gauge swatch and tension drift.`,
      'Estimated from counts: motifs × their per-colour yarn, plus joins and border.',
      method.kind === 'sewn' ? `Sewn seams: ${method.lengthFactor} × the seam length, plus tails.` : '',
    ].filter(Boolean),
    status: ry.status, yarn: ry, stitches: totals.stitches,
  };

  // size
  const bw = border.enabled ? border.widthMm : 0;
  const size = { widthMm: ext.w + 2 * bw, heightMm: ext.h + 2 * bw, piecesWidthMm: ext.w, piecesHeightMm: ext.h, borderMm: bw, gapMm, targetMm };

  // kinds present
  const counts = new Map<string, number>();
  for (const x of act) counts.set(x.kind, (counts.get(x.kind) ?? 0) + 1);
  const roleRank = { main: 0, filler: 1, part: 2 } as const;
  const kinds = [...new Set(slots.map((x) => x.kind))].map((k) => ({ ...kindDef(tiling, k), count: counts.get(k) ?? 0 }))
    .sort((a, b) => roleRank[a.role] - roleRank[b.role] || (a.part === 'half' ? 0 : 1) - (b.part === 'half' ? 0 : 1));

  // warnings and notes
  const parts = rows.filter((r) => r.part !== 'full' && !(byId[r.design]?.part && byId[r.design]?.part !== 'whole'));
  if (parts.length) {
    const n = parts.reduce((a, r) => a + r.count, 0);
    notes.push(`${n} part motif${n === 1 ? '' : 's'} (${[...new Set(parts.map((r) => r.partLabel.toLowerCase()))].join(', ')}) fill the edges. They are not designed here: work them as the full motif cut along the edge — usually in rows from the cut side (a half hexagon, a half-square triangle). Their yarn is estimated as that fraction of the full motif.`);
  }
  for (const k of tiling.kinds) if (!kindsA[k.id] && slots.some((x) => x.base === k.id && !x.off)) warnings.push(`No ${k.shape === 'any' ? '' : `${k.shape} `}motif for "${k.label}" yet: add one in the Design tab or pick a sample.`);
  const pids = new Set(act.map((x) => designOf(x.id)?.paramsId).filter(Boolean));
  if (pids.size > 1) warnings.push(`The motifs were designed for different yarns (${[...pids].join(', ')}): their sizes only match in the yarn each was designed for.`);
  if (tiling.id === 'circle-square' && !spec.options.fillers) notes.push('Circles in a square grid leave star-shaped gaps (about 21 % of the area). Turn on the gap fillers, or join at the touch points and leave them open.');
  if (tiling.id === 'circle-hex') notes.push('Circles in offset rows leave small triangular gaps (about 9 % of the area): too small for fillers; they stay open.');
  if ((tiling.id === 'hex-pointy' || tiling.id === 'hex-flat' || tiling.id === 'triangle-grid') && region.kind === 'rect' && !(spec.options.straighten ?? tiling.straightenDefault)) {
    notes.push(`Jagged edges. Turn on "${tiling.straighten}" for a straight edge${tiling.family === 'hexagon' ? ` on two sides (the other two stay zig-zag: the border evens them with decreases in the notches)` : ''}.`);
  }
  if (tiling.wrap) notes.push('Drawn opened out: the last motif in each row joins back to the first.');
  if (copies > 1) notes.push(`${copies} identical panels (counts, yarn and joins include all of them).`);
  if (!mainDesign) warnings.push('No motif yet: design one in the Design tab, or pick a sample.');

  return {
    spec, tiling, kinds, mainKind: mainDef.id, shape, sideMm: s, region, slots, contacts, nbrs, placements, compat, alike,
    totals, yarn: yarnEst, joining, border, size, view: { w: all.w, h: all.h }, outline, colors, warnings, notes, designs: byId,
  };
}

function circleHull(slots: Slot[]): Pt[] {
  const pts: Pt[] = [];
  for (const s of slots) if (!s.off) for (let k = 0; k < 36; k++) pts.push([s.x + s.size * Math.cos((k * Math.PI) / 18), s.y + s.size * Math.sin((k * Math.PI) / 18)]);
  if (pts.length < 3) return pts;
  const p = pts.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cr = (o: Pt, a: Pt, b: Pt) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lo: Pt[] = [], up: Pt[] = [];
  for (const q of p) { while (lo.length >= 2 && cr(lo[lo.length - 2], lo[lo.length - 1], q) <= 0) lo.pop(); lo.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (up.length >= 2 && cr(up[up.length - 2], up[up.length - 1], q) <= 0) up.pop(); up.push(q); }
  return lo.slice(0, -1).concat(up.slice(0, -1));
}

const clampN = (n: number) => Math.max(1, Math.min(60, Math.round(n || 1)));

/** Centre-to-centre distance across a side (circles: the diameter). */
export function pitchOf(shape: MotifShapeKind, s: number): number {
  const n = SIDES_OF[shape];
  return n === 0 ? s : 2 * apothemOf(n, s);
}

function extentOfSlots(slots: Slot[], activeOnly: boolean): { w: number; h: number } {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const s of slots) {
    if (activeOnly && s.off) continue;
    if (s.outline.length) for (const [x, y] of s.outline) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
    else { x0 = Math.min(x0, s.x - s.size); x1 = Math.max(x1, s.x + s.size); y0 = Math.min(y0, s.y - s.size); y1 = Math.max(y1, s.y + s.size); }
  }
  return Number.isFinite(x0) ? { w: x1 - x0, h: y1 - y0 } : { w: 0, h: 0 };
}

function circleContacts(slots: Slot[]): LayoutContact[] {
  const out: LayoutContact[] = [];
  const cs = slots.filter((s) => s.shape === 'circle' && !s.off);
  const cell = Math.max(1, ...cs.map((s) => 2 * s.size));
  const grid = new Map<string, Slot[]>();
  const k = (x: number, y: number) => `${Math.floor(x / cell)},${Math.floor(y / cell)}`;
  for (const s of cs) { const key = k(s.cx, s.cy); const l = grid.get(key); if (l) l.push(s); else grid.set(key, [s]); }
  for (const s of cs) {
    const gx = Math.floor(s.cx / cell), gy = Math.floor(s.cy / cell);
    for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) {
      for (const t of grid.get(`${gx + dx},${gy + dy}`) ?? []) {
        if (t.id <= s.id) continue;
        const d = Math.hypot(t.cx - s.cx, t.cy - s.cy);
        if (Math.abs(d - (s.size + t.size)) < 0.01 * (s.size + t.size)) {
          const p: Pt = [s.cx + ((t.cx - s.cx) * s.size) / d, s.cy + ((t.cy - s.cy) * s.size) / d];
          out.push({ a: s.id, b: t.id, sideA: -1, sideB: -1, length: 0, type: 'point', p, q: p });
        }
      }
    }
  }
  return out;
}

/** Ring: the last motif of each row joins the first. */
function wrapContacts(slots: Slot[]): LayoutContact[] {
  const out: LayoutContact[] = [];
  const rows = new Map<number, Slot[]>();
  for (const s of slots) if (!s.off) { const l = rows.get(s.row); if (l) l.push(s); else rows.set(s.row, [s]); }
  const sideFacing = (s: Slot, dir: 1 | -1) => {
    if (!s.poly.length) return -1;
    let best = 0, bv = -Infinity;
    s.poly.forEach((p, i) => { const q = s.poly[(i + 1) % s.poly.length]; const v = dir * ((p[0] + q[0]) / 2 - s.cx); if (v > bv) { bv = v; best = i; } });
    return best;
  };
  for (const l of rows.values()) {
    if (l.length < 3) continue;
    l.sort((a, b) => a.cx - b.cx);
    const a = l[0], b = l[l.length - 1];
    const sa = sideFacing(a, -1), sb = sideFacing(b, 1);
    const len = a.poly.length ? Math.hypot(a.poly[(sa + 1) % a.poly.length][0] - a.poly[sa][0], a.poly[(sa + 1) % a.poly.length][1] - a.poly[sa][1]) : 0;
    out.push({ a: a.id, b: b.id, sideA: sa, sideB: sb, length: len, type: a.shape === 'circle' ? 'point' : 'wrap', p: [a.cx, a.cy], q: [b.cx, b.cy] });
  }
  return out;
}

function computeRings(act: Slot[], nbrs: number[][], slots: Slot[], square: boolean, pitch: number) {
  if (!act.length) return;
  const cx = act.reduce((a, s) => a + s.cx, 0) / act.length, cy = act.reduce((a, s) => a + s.cy, 0) / act.length;
  if (square) {
    for (const s of act) s.ring = Math.round(Math.max(Math.abs(s.cx - cx), Math.abs(s.cy - cy)) / pitch);
    const m = Math.min(...act.map((s) => s.ring));
    for (const s of act) s.ring -= m;
    return;
  }
  // hop distance from the most central slot (exact rings on hexagons)
  let c0 = act[0], best = Infinity;
  for (const s of act) { const d = Math.hypot(s.cx - cx, s.cy - cy); if (d < best) { best = d; c0 = s; } }
  const dist = new Map<number, number>([[c0.id, 0]]);
  const q = [c0.id];
  while (q.length) {
    const i = q.shift()!;
    for (const j of nbrs[i]) if (!dist.has(j) && !slots[j].off) { dist.set(j, dist.get(i)! + 1); q.push(j); }
  }
  for (const s of act) s.ring = dist.get(s.id) ?? Math.round(Math.hypot(s.cx - cx, s.cy - cy) / pitch);
}

function seamGroups(contacts: LayoutContact[], slots: Slot[], designOf: (i: number) => MotifDesign | undefined, method: JoinMethodDef): JoinPlan['perSeam'] {
  const g = new Map<string, { label: string; count: number; text: string }>();
  for (const c of contacts) {
    const A = designOf(c.a), B = designOf(c.b);
    if (!A || !B) continue;
    if (c.type === 'point') {
      const k = 'points';
      const e = g.get(k);
      if (e) e.count++; else g.set(k, { label: 'Touch points', count: 1, text: POINT_TEXT });
      continue;
    }
    const full = slots[c.a].poly.length ? c.length / Math.max(1, A.edge.sideMm) : 1;
    const partial = c.type === 'side' && full < 0.9 && slots[c.a].part === 'full' && slots[c.b].part === 'full';
    const [X, Y] = A.title <= B.title ? [A, B] : [B, A];
    const k = `${X.id}|${Y.id}|${partial}`;
    const e = g.get(k);
    if (e) { e.count++; continue; }
    const label = `${X.id === Y.id ? `${X.title} to ${X.title}` : `${X.title} to ${Y.title}`}${partial ? ' (half sides)' : ''}`;
    g.set(k, { label, count: 1, text: `${seamText(method, X, Y, partial)} Edges: ${edgeWords(X.edge)}.` });
  }
  return [...g.values()];
}

export { extentOf };
