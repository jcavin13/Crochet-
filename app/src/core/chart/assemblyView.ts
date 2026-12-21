/**
 * Views of an assembled chart (multi-piece pattern, assembly.ts) and its standalone SVG export.
 * Pure; no DOM.
 *
 *  - whole assembly: every piece; at low zoom a view draws each piece as its rounds' outlines
 *    (`pieceGlyphs`), close up the symbols;
 *  - one piece (`pieceFocus`): that piece's chart with its join stitches, the neighbours' touching
 *    edges ghosted ("the motif you are making and where it attaches");
 *  - join detail (`joinSpots`, `spotBounds`): one seam or one meeting of corners, enlarged.
 */
import type { Terms } from '../graph';
import { bandPath, scaleTexts, svgId } from './svg';
import { placeTransform } from './assembly';
import { cordRuns, cordSvg } from './cords';
import { glyph, legendEntries, magicRingGlyph, sampleGlyph, scFeet, type SymbolOptions } from './symbols';
import { DEFAULT_COLORS, yarnHalos, YARN_FALLBACK, type ChartColors, type YarnColors } from './svg';
import type { Bounds, ChartLayout, ChartPiece, Pt } from './types';

export type AssemblyView =
  | { kind: 'all' }
  | { kind: 'piece'; piece: number }
  | { kind: 'join'; at: Pt; r?: number; label?: string };

/** Join fit verdict per joined side pair, keyed `seamKey(a, sideA, b, sideB)`. */
export type SeamFit = Map<string, 'fit' | 'ease' | 'pucker'>;
export const seamKey = (a: number, sa: number, b: number, sb: number) => (a < b ? `${a}:${sa}|${b}:${sb}` : `${b}:${sb}|${a}:${sa}`);

const f = (v: number) => String(Math.round(v * 1000) / 1000);
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function distToSeg(p: Pt, a: Pt, b: Pt): number {
  const dx = b.x - a.x, dy = b.y - a.y, L2 = dx * dx + dy * dy;
  const t = L2 < 1e-12 ? 0 : Math.max(0, Math.min(1, ((p.x - a.x) * dx + (p.y - a.y) * dy) / L2));
  return Math.hypot(a.x + dx * t - p.x, a.y + dy * t - p.y);
}
function distToOutline(p: Pt, V: Pt[]): number {
  let d = Infinity;
  for (let i = 0; i < V.length; i++) d = Math.min(d, distToSeg(p, V[i], V[(i + 1) % V.length]));
  return d;
}
/** Point inside a polygon (any winding). */
export function insidePolygon(p: Pt, V: Pt[]): boolean {
  let c = false;
  for (let i = 0, j = V.length - 1; i < V.length; j = i++) {
    if ((V[i].y > p.y) !== (V[j].y > p.y) && p.x < ((V[j].x - V[i].x) * (p.y - V[i].y)) / (V[j].y - V[i].y) + V[i].x) c = !c;
  }
  return c;
}

/** The piece (role 'piece') whose outline contains the point, or −1. */
export function pieceAt(layout: ChartLayout, p: Pt): number {
  const A = layout.project;
  if (!A) return -1;
  for (const P of A.pieces) if (P.role === 'piece' && P.outline.length > 2 && insidePolygon(p, P.outline)) return P.id;
  return -1;
}

/** The piece a node belongs to (global round → piece). */
export function pieceOfChartNode(layout: ChartLayout, id: number): number {
  const A = layout.project;
  const n = layout.nodes[id];
  if (!A || !n) return 0;
  for (const P of A.pieces) if (n.round >= P.firstRound && n.round <= P.lastRound) return P.id;
  return 0;
}

/**
 * One piece in focus: levels per node (2 = the piece and its join stitches, 1 = the neighbours'
 * stitches near its outline and the seams on it — ghosted, 0 = hidden) and the bounds to fit.
 */
export function pieceFocus(layout: ChartLayout, pieceId: number, reach = 2.4): { level: Uint8Array; bounds: Bounds } {
  const A = layout.project!;
  const P = A.pieces[pieceId];
  const level = new Uint8Array(layout.nodes.length);
  const b: Bounds = { ...P.bounds };
  const near = (p: Pt) => P.outline.length > 2 && (insidePolygon(p, P.outline) || distToOutline(p, P.outline) < reach);
  for (const n of layout.nodes) {
    if (n.round >= P.firstRound && n.round <= P.lastRound) { level[n.id] = 2; continue; }
    if (near({ x: n.cx, y: n.cy })) level[n.id] = 1;
  }
  // its seams (a separate seam on one of its sides) in full
  for (const s of A.seams) {
    if (s.a !== pieceId && s.b !== pieceId) continue;
    for (const id of s.nodes) level[id] = Math.max(level[id], s.seam !== undefined ? 2 : level[id]);
  }
  const pad = reach * 0.75;
  return { level, bounds: { minX: b.minX - pad, minY: b.minY - pad, maxX: b.maxX + pad, maxY: b.maxY + pad } };
}

/** Places worth a join detail: meetings of three or more pieces (corners), then the middle of each seam. */
export function joinSpots(layout: ChartLayout): { at: Pt; pieces: number[]; kind: 'corner' | 'seam'; label: string; short: string }[] {
  const A = layout.project;
  if (!A) return [];
  const pts: { at: Pt; pieces: Set<number> }[] = [];
  for (const s of A.seams) for (const p of [s.p0, s.p1]) {
    let hit = pts.find((q) => Math.hypot(q.at.x - p.x, q.at.y - p.y) < 0.6);
    if (!hit) { hit = { at: { ...p }, pieces: new Set() }; pts.push(hit); }
    hit.pieces.add(s.a); hit.pieces.add(s.b);
  }
  const name = (id: number) => A.pieces[id]?.name ?? '';
  const num = (id: number) => /(\d+)\s*$/.exec(name(id))?.[1] ?? name(id);
  const corners = pts.filter((q) => q.pieces.size >= 3).map((q) => ({
    at: q.at, pieces: [...q.pieces].sort((a, b) => a - b), kind: 'corner' as const,
    label: `Corner where ${[...q.pieces].sort((a, b) => a - b).map(name).join(', ')} meet`,
    short: `Corner ${[...q.pieces].sort((a, b) => a - b).map(num).join('·')}`,
  }));
  corners.sort((a, b) => b.pieces.length - a.pieces.length);
  const seams = A.seams.map((s) => ({
    at: { x: (s.p0.x + s.p1.x) / 2, y: (s.p0.y + s.p1.y) / 2 }, pieces: [s.a, s.b], kind: 'seam' as const,
    label: `${name(s.a)} side ${s.sideA} – ${name(s.b)} side ${s.sideB} (${s.method})`,
    short: `Seam ${num(s.a)}–${num(s.b)}`,
  }));
  return [...corners, ...seams];
}

/** Square bounds of radius r round a point. */
export function spotBounds(at: Pt, r = 4.5): Bounds {
  return { minX: at.x - r, minY: at.y - r, maxX: at.x + r, maxY: at.y + r };
}

/** Bounds of a view of an assembled chart. */
export function assemblyViewBounds(layout: ChartLayout, view: AssemblyView, upto?: number): Bounds {
  if (view.kind === 'piece') return pieceFocus(layout, view.piece).bounds;
  if (view.kind === 'join') return spotBounds(view.at, view.r);
  const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const R of layout.rounds) if (R.first >= 0 && (upto === undefined || R.index <= upto)) {
    b.minX = Math.min(b.minX, R.bounds.minX); b.minY = Math.min(b.minY, R.bounds.minY); b.maxX = Math.max(b.maxX, R.bounds.maxX); b.maxY = Math.max(b.maxY, R.bounds.maxY);
  }
  if (!Number.isFinite(b.minX)) return { ...layout.bounds };
  return { minX: b.minX - 0.8, minY: b.minY - 0.8, maxX: b.maxX + 0.8, maxY: b.maxY + 0.8 };
}

/** "12 × Square — same chart; joins differ" notes: the definitions made more than once. */
export function copiesNote(layout: ChartLayout): { def: string; count: number; text: string }[] {
  const A = layout.project;
  if (!A) return [];
  const m = new Map<string, number>();
  for (const P of A.pieces) if (P.role === 'piece' && P.def) m.set(P.def, (m.get(P.def) ?? 0) + 1);
  return [...m].filter(([, n]) => n > 1).map(([def, count]) => ({ def, count, text: `${count} × ${def} — same chart; joins differ` }));
}

/** Colour of a join fit verdict (the chart's flatness colours). */
export function fitColor(v: 'fit' | 'ease' | 'pucker' | undefined, C: ChartColors): string {
  return v === 'pucker' ? C.ruffle : v === 'ease' ? C.cup : v === 'fit' ? C.flat : C.ink3;
}

export interface AssemblySvgOptions {
  colors?: ChartColors;
  symbols?: SymbolOptions;
  showFlatness?: boolean;
  showLabels?: boolean;
  /** piece names at their centres (whole view). Default true. */
  showNames?: boolean;
  /** assembly order numbers (1, 2, 3… in working order). Default false. */
  showOrder?: boolean;
  uptoRound?: number;
  scale?: number;
  title?: string;
  legend?: boolean;
  terms?: Terms;
  mono?: boolean;
  yarn?: YarnColors;
  view?: AssemblyView;
  fit?: SeamFit;
}

/** Bands of a piece's own rounds, in its local frame (flatness classes, or alternate rounds tinted). */
export function pieceBands(P: ChartPiece, upto: number): { round: number; d: string; cls: string; message: string }[] {
  const L = P.local;
  if (!L || L.mode !== 'radial') return [];
  const out: { round: number; d: string; cls: string; message: string }[] = [];
  for (const r of L.rounds) {
    const g = P.firstRound + r.index;
    if (r.first < 0 || g > upto || r.pointed || r.r <= r.r0) continue;
    out.push({ round: g, d: bandPath(L, r.index), cls: r.flat?.class ?? 'n/a', message: r.flat?.message ?? '' });
  }
  return out;
}

/** Standalone SVG of an assembled chart (whole, one piece, or a join detail). */
export function assemblyToSvg(layout: ChartLayout, o: AssemblySvgOptions = {}): string {
  const A = layout.project!;
  const C = o.mono ? { ...DEFAULT_COLORS, bg: '#ffffff', ink: '#000000', ink2: '#333333', ink3: '#777777', alt: '#000000' } : (o.colors ?? DEFAULT_COLORS);
  const view = o.view ?? { kind: 'all' };
  const upto = o.uptoRound ?? layout.rounds.length - 1;
  const scale = o.scale ?? 28;
  const showFlat = (o.showFlatness ?? true) && !o.mono;
  const showLabels = o.showLabels ?? true;
  const terms = o.terms ?? 'US';
  const focus = view.kind === 'piece' ? pieceFocus(layout, view.piece) : null;
  const level = focus?.level;
  const b = assemblyViewBounds(layout, view, upto);
  const chartW = b.maxX - b.minX, chartH = b.maxY - b.minY;
  const inView = (p: Pt, pad = 1) => p.x >= b.minX - pad && p.x <= b.maxX + pad && p.y >= b.minY - pad && p.y <= b.maxY + pad;
  const entries = o.legend === false ? [] : legendEntries(layout, terms, upto).filter((e) => {
    if (!level) return true;
    return layout.nodes.some((n) => level[n.id] === 2 && (e.spec.over ? n.over === e.spec.over : n.symbol.key === e.key) && n.round <= upto);
  });
  const entryW = entries.reduce((m, e) => Math.max(m, 1.2 + (e.abbr.length + e.name.length + 1) * 0.22), 4);
  const cols = Math.max(1, Math.floor(chartW / entryW));
  const rowsN = Math.ceil(entries.length / cols);
  const yarn = o.yarn && !o.mono ? o.yarn : undefined;
  const yarnCols = Math.max(1, Math.floor(chartW / 4.5));
  const yarnRows = yarn && entries.length ? Math.ceil(yarn.palette.length / yarnCols) : 0;
  const notes = entries.length ? [
    'Join stitches (sl st dots) sit on the seam line, tied to the stitch or space they work into.',
    ...(A.border ? ['B1, B2… border rounds worked round the assembled outline.'] : []),
  ] : [];
  const titleH = (o.title ? 1.4 : 0) + (view.kind !== 'all' ? 0.9 : 0);
  const legendH = entries.length ? 1.0 + rowsN * 1.5 + yarnRows * 0.8 + (yarnRows ? 0.3 : 0) + notes.length * 0.7 + 0.3 : 0;
  const W = chartW, Hh = chartH + titleH + legendH;
  const x0 = b.minX, y0 = b.minY - titleH;
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(x0)} ${f(y0)} ${f(W)} ${f(Hh)}" width="${Math.round(W * scale)}" height="${Math.round(Hh * scale)}" role="img" aria-label="${esc(o.title ?? 'Crochet chart')}">`);
  out.push(`<style>
.sym path{fill:none;stroke:${C.ink};stroke-width:0.065;stroke-linecap:round;stroke-linejoin:round}
.sym path.f{fill:${C.ink};stroke:none}
.alt path{stroke:${C.alt}}.alt path.f{fill:${C.alt};stroke:none}
.ghost{opacity:0.28}
.lbl{font:600 0.42px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;fill:${C.ink2};text-anchor:middle;dominant-baseline:central;paint-order:stroke;stroke:${C.bg};stroke-width:0.14px}
.pname{font:600 0.8px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;fill:${C.ink};text-anchor:middle;dominant-baseline:central;paint-order:stroke;stroke:${C.bg};stroke-width:0.22px;opacity:0.85}
.ttl{font:600 0.7px Georgia,serif;fill:${C.ink}}
.lg{font:0.42px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;fill:${C.ink}}
.lg .n{fill:${C.ink2}}
</style>`);
  out.push(`<rect x="${f(x0)}" y="${f(y0)}" width="${f(W)}" height="${f(Hh)}" fill="${C.bg}"/>`);
  const vbId = svgId('vb', `${f(b.minX)}|${f(b.minY)}|${f(chartW)}|${f(chartH)}|${layout.nodes.length}|${o.title ?? ''}`);
  out.push(`<defs><clipPath id="${vbId}"><rect x="${f(b.minX)}" y="${f(b.minY)}" width="${f(chartW)}" height="${f(chartH)}"/></clipPath></defs>`);
  if (o.title) out.push(`<text class="ttl" x="${f(x0 + 0.6)}" y="${f(y0 + 0.95)}">${esc(o.title)}</text>`);
  if (view.kind !== 'all') {
    const t = view.kind === 'piece' ? `${A.pieces[view.piece].name} — its joins in full, the neighbours' edges ghosted` : view.label ?? 'Join detail';
    out.push(`<text class="lg" x="${f(x0 + 0.6)}" y="${f(y0 + (o.title ? 1.4 : 0) + 0.6)}"><tspan font-weight="600">${esc(t)}</tspan></text>`);
  }
  out.push(`<g clip-path="url(#${vbId})">`);
  // pieces: bands (flatness or alternate rounds) in each piece's own frame, outline
  for (const P of A.pieces) {
    if (P.role !== 'piece' || !P.local || P.firstRound > upto) continue;
    if (!P.outline.some((p) => inView(p, 4))) continue;
    const ghost = level && P.id !== (view as { piece: number }).piece;
    const parts: string[] = [];
    for (const band of pieceBands(P, upto)) {
      const cls = band.cls;
      if (showFlat && cls !== 'n/a') {
        const fill = cls === 'flat' ? C.flatSoft : cls === 'cup' ? C.cupSoft : C.ruffleSoft;
        parts.push(`<path d="${band.d}" fill="${fill}" fill-rule="evenodd" fill-opacity="${(band.round - P.firstRound) % 2 ? 0.55 : 0.9}"/>`);
      } else if (!o.mono && (band.round - P.firstRound) % 2 === 1) parts.push(`<path d="${band.d}" fill="${C.band}" fill-rule="evenodd"/>`);
    }
    if (P.local.ring?.kind === 'magic') parts.push(`<g class="sym"><path d="${magicRingGlyph(P.local.ring.r).stroke}"/></g>`);
    out.push(`<g data-piece="${P.id}" transform="${placeTransform(P.place)}"${ghost ? ' class="ghost"' : ''}>${parts.join('')}</g>`);
    out.push(`<path d="M${P.outline.map((p) => `${f(p.x)} ${f(p.y)}`).join('L')}Z" fill="none" stroke="${C.ink3}" stroke-width="0.03" stroke-opacity="0.45" stroke-dasharray="0.12 0.12"/>`);
  }
  // border courses
  for (const c of A.border?.rounds ?? []) if (c.round <= upto) out.push(`<path d="${c.d}" fill="none" stroke="${C.ink3}" stroke-width="0.03" stroke-opacity="0.35"/>`);
  // seam lines, coloured by the join fit
  for (const s of A.seams) {
    if (Math.max(...s.nodes.map((id) => layout.nodes[id]?.round ?? 0), -1) > upto && s.nodes.every((id) => (layout.nodes[id]?.round ?? 0) > upto)) continue;
    const v = o.fit?.get(seamKey(s.a, s.sideA, s.b, s.sideB));
    const col = showFlat && v ? fitColor(v, C) : C.ink3;
    out.push(`<path data-seam="${s.a}:${s.sideA}-${s.b}:${s.sideB}" d="M${f(s.p0.x)} ${f(s.p0.y)}L${f(s.p1.x)} ${f(s.p1.y)}" stroke="${col}" stroke-width="${showFlat && v ? 0.09 : 0.04}" stroke-opacity="${showFlat && v ? 0.7 : 0.5}" stroke-linecap="round"${s.seam === undefined ? ' stroke-dasharray="0.2 0.14"' : ''}/>`);
  }
  // (stems standing on a single crochet start at its cross)
  const symO: SymbolOptions = { ...o.symbols, feet: scFeet(layout.nodes, o.symbols) };
  if (yarn) {
    const halos = yarnHalos(layout, yarn, (id) => glyph(layout.nodes[id], symO), upto, level ? Uint8Array.from(level, (l) => (l === 2 ? 1 : 0)) : undefined);
    for (const h of halos) out.push(`<path data-color="${esc(h.key)}" d="${h.d}" fill="none" stroke="${h.hex}" stroke-width="0.34" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.9"/>`);
  }
  // ties: join stitch → what it works into
  const ties: string[] = [];
  for (const J of A.joins) {
    const n = layout.nodes[J.id];
    if (!n || n.round > upto || (level && !level[J.id])) continue;
    ties.push(`M${f(J.at.x)} ${f(J.at.y)}L${f(J.target.x)} ${f(J.target.y)}`);
  }
  if (ties.length) out.push(`<path data-ties="1" d="${ties.join('')}" stroke="${C.ink}" stroke-width="0.055" stroke-opacity="0.9" fill="none" stroke-linecap="round"/>`);
  // the cord or ring stitches are worked over (notation.md 3.17): a line under them
  const cords = cordSvg(cordRuns(layout, upto, (n) => !level || level[n.id] === 2), C.ink3);
  if (cords) out.push(cords);
  for (const n of layout.nodes) {
    if (n.round > upto) continue;
    const lvl = level ? level[n.id] : 2;
    if (lvl === 0) continue;
    if (!inView({ x: n.cx, y: n.cy }, 1.5)) continue;
    const g = glyph(n, symO);
    const pr = A.pieces.find((P) => n.round >= P.firstRound && n.round <= P.lastRound);
    const alt = !o.mono && pr && (n.round - pr.firstRound) % 2 === 1 ? ' alt' : '';
    out.push(`<g class="sym${alt}${lvl === 1 ? ' ghost' : ''}" data-sym="${esc(n.symbol.key)}" data-node="${n.id}">${g.stroke ? `<path d="${g.stroke}"/>` : ''}${g.fill ? `<path class="f" d="${g.fill}"/>` : ''}</g>`);
  }
  if (showLabels) {
    for (const r of layout.rounds) {
      if (r.first < 0 || r.index > upto || !r.short) continue;
      if (level && !level[r.first]) continue;
      if (level && level[r.first] === 1) continue;
      if (!inView(r.labelAt, 0.5)) continue;
      out.push(`<text class="lbl" x="${f(r.labelAt.x)}" y="${f(r.labelAt.y)}">${esc(r.short)}</text>`);
    }
  }
  if ((o.showNames ?? true) && view.kind !== 'join') {
    for (const P of A.pieces) {
      if (P.role !== 'piece' || P.firstRound > upto || !inView(P.center, 0)) continue;
      if (level && level[P.firstNode] !== 2) continue;
      const lab = o.showOrder ? `${P.order}` : P.name;
      out.push(`<text class="pname" x="${f(P.center.x)}" y="${f(P.center.y)}">${esc(lab)}</text>`);
    }
  }
  out.push('</g>');
  // legend
  if (entries.length) {
    let y = b.maxY + 0.6;
    const colW = W / cols;
    entries.forEach((e, i) => {
      const cx = x0 + (i % cols) * colW + 0.8;
      const cy = y + Math.floor(i / cols) * 1.5 + 0.7;
      const g = sampleGlyph(e.spec, o.symbols);
      const s = 0.45;
      out.push(`<g class="sym" transform="translate(${f(cx)} ${f(cy)}) scale(${s})">${g.cord ? cordSvg([g.cord], C.ink3, s) : ''}${g.stroke ? `<path d="${g.stroke}" style="stroke-width:${f(0.065 / s)}"/>` : ''}${g.fill ? `<path class="f" d="${g.fill}"/>` : ''}</g>`);
      out.push(`<text class="lg" x="${f(cx + 0.7)}" y="${f(cy + 0.15)}"><tspan font-weight="600">${esc(e.abbr)}</tspan><tspan class="n" dx="0.25">${esc(e.name)}</tspan></text>`);
    });
    y += rowsN * 1.5 + 0.6;
    if (yarn) {
      const colW2 = W / yarnCols;
      yarn.palette.forEach((e, i) => {
        const x = x0 + 0.6 + (i % yarnCols) * colW2;
        const yy = y + Math.floor(i / yarnCols) * 0.8;
        out.push(`<rect data-yarn="${esc(e.key)}" x="${f(x)}" y="${f(yy)}" width="0.6" height="0.45" rx="0.08" fill="${e.hex ?? YARN_FALLBACK}" stroke="${C.ink3}" stroke-width="0.03"/>`);
        out.push(`<text class="lg" x="${f(x + 0.8)}" y="${f(yy + 0.35)}"><tspan font-weight="600">${esc(e.key)}</tspan><tspan class="n" dx="0.25">${esc(e.name)}</tspan></text>`);
      });
      y += yarnRows * 0.8 + 0.3;
    }
    notes.forEach((t, i) => out.push(`<text class="lg" x="${f(x0 + 0.6)}" y="${f(y + 0.35 + i * 0.7)}">${esc(t)}</text>`));
  }
  out.push('</svg>');
  return scaleTexts(out.join('\n'));
}

/**
 * The pieces' poses on the chart (centre in chart units, orientation in degrees clockwise on the
 * page: 0 = side 1 facing down for a polygon, the axis vertical for a half / quarter motif), for
 * the arrangement symmetry (`analyzeSymmetry(graph, { poses })`).
 */
export function assemblyPoses(layout: ChartLayout): Map<number, { x: number; y: number; phi: number }> {
  const out = new Map<number, { x: number; y: number; phi: number }>();
  for (const P of layout.project?.pieces ?? []) {
    if (P.role !== 'piece') continue;
    let phi = (P.place.rot * 180) / Math.PI;
    const s1 = P.sides.find((s) => s.index === 1);
    if (P.shape === 'polygon' && s1) {
      const m = { x: (s1.a.x + s1.b.x) / 2 - P.center.x, y: (s1.a.y + s1.b.y) / 2 - P.center.y };
      phi = (Math.atan2(m.y, m.x) * 180) / Math.PI - 90;
    } else if (P.shape === 'fan') {
      // the fan's axis: from its ring (the local origin) through its centre, pointing up at phi 0
      const d = { x: P.center.x - P.place.x, y: P.center.y - P.place.y };
      phi = (Math.atan2(d.y, d.x) * 180) / Math.PI + 90;
    }
    out.set(P.id, { x: P.center.x, y: P.center.y, phi: ((phi % 360) + 360) % 360 });
  }
  return out;
}
