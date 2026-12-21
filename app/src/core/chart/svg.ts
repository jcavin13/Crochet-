/**
 * Standalone SVG export of a chart layout: embedded styles, resolved colours, one element per
 * symbol (`data-sym="<key>"`, `data-node="<id>"`), round labels, the flatness band and a legend.
 * Pure string building — renders the same outside the app.
 */
import type { Graph, Pattern, Terms } from '../graph';
import { colorOf, hasColors } from '../graph/queries';
import { cordRuns, cordSvg } from './cords';
import { framePath } from './frames';
import { NOTE_LH, noteLines } from './closing';
import { boundsUpto } from './layout';
import { glyph, legendEntries, magicRingGlyph, paddingRingGlyph, sampleGlyph, scFeet, type SymbolOptions } from './symbols';
import type { ChartLayout, ChartNode, ChartRound, Pt } from './types';
import type { WedgeView } from './wedge';
import { chartTiers, levelBounds, tierLevels } from './tiers';

const TAU = Math.PI * 2;

/** What the chart says about a pointed round instead of flat / cup / ruffle. */
export const POINTED_NOTE = 'pointed round — judged by blocking';
/** Legend text of a pointed round's dashed outline. */
export const POINTED_KEY = 'pointed round: pin the tips and valleys out to the dashed star — judged by blocking, not by the flatness rule';

/** "One repeat of 6 — work it 6 times" (one-arm / one-repeat view). */
export function wedgeNote(w: Pick<WedgeView, 'kind' | 'order'>): string {
  if (w.kind === 'corner') return 'Corner detail — all four corners are worked alike';
  return `${w.kind === 'arm' ? 'One arm' : 'One repeat'} of ${w.order} — work it ×${w.order}`;
}

/** What the chart says about border rounds (worked round a body in rows): the rules their band shows. */
export const BORDER_NOTE = 'border rounds — judged by the edge fit (each side) and the corner rule (each corner)';

export interface ChartColors {
  bg: string;
  ink: string;
  ink2: string;
  ink3: string;
  alt: string;
  band: string;
  flat: string; cup: string; ruffle: string;
  flatSoft: string; cupSoft: string; ruffleSoft: string;
}

/** Light-theme token values (ui/theme.css). The app passes the live, resolved tokens. */
export const DEFAULT_COLORS: ChartColors = {
  bg: '#fffcf5', ink: '#2a241d', ink2: '#554b3f', ink3: '#7a6e5f', alt: '#2f4f78', band: '#f4efe4',
  flat: '#007a5a', cup: '#0067a3', ruffle: '#c25400',
  flatSoft: '#d4ede4', cupSoft: '#d6e6f3', ruffleSoft: '#f7e0cf',
};

/**
 * Yarn colours of a chart (notation.md 3.10): every symbol gets a soft halo in the colour it is
 * worked in, under its ink stroke (the symbol stays legible on any yarn colour, in light and dark
 * themes and in print), and the legend lists the colours.
 */
export interface YarnColors {
  colorOf: (nodeId: number) => string | undefined;
  palette: { key: string; name: string; hex?: string }[];
}

/** Halo colour of a palette entry without a hex value. */
export const YARN_FALLBACK = '#b9b2a6';

/** The yarn colours of a pattern, or undefined when it records no colour change. */
export function yarnColorsOf(p: Pick<Pattern, 'graph' | 'meta'>): YarnColors | undefined {
  const g: Graph = p.graph;
  if (!hasColors(g)) return undefined;
  const palette = p.meta.palette ?? [];
  const keys = new Set<string>();
  for (const n of g.nodes) if (n.color !== undefined) keys.add(n.color);
  const pal = [...palette.filter((e) => keys.has(e.key)), ...[...keys].filter((k) => !palette.some((e) => e.key === k)).map((k) => ({ key: k, name: k }))];
  return { colorOf: (id) => colorOf(g, id), palette: pal };
}

/**
 * Corner-to-corner tiles (layout.c2c): a square per tile in its yarn colour, one path per colour
 * (tiles of rows 0..upto), filled faintly under the symbols so the colour blocks read as squares.
 */
export function c2cTileFills(layout: ChartLayout, yarn: YarnColors, upto = Infinity): { key: string; hex: string; d: string }[] {
  const c = layout.c2c;
  if (!c?.tiles?.length) return [];
  const by = new Map<string, string[]>();
  const f = (v: number) => String(Math.round(v * 1000) / 1000);
  for (const t of c.tiles) {
    if ((layout.nodes[t.node]?.round ?? 0) > upto) continue;
    const k = yarn.colorOf(t.node);
    if (k === undefined) continue;
    const d = `M${f(t.x + 0.04)} ${f(t.y - 0.04)}h${f(c.cell - 0.08)}v${f(-(c.cell - 0.08))}h${f(-(c.cell - 0.08))}Z`;
    const l = by.get(k);
    if (l) l.push(d); else by.set(k, [d]);
  }
  return [...by].map(([key, ds]) => ({ key, hex: yarn.palette.find((e) => e.key === key)?.hex ?? YARN_FALLBACK, d: ds.join('') }));
}

/**
 * Halo paths, one per colour: the glyph outlines of the nodes worked in that colour (rounds
 * 0..upto; `inside` filters a wedge view), to be stroked wide in the yarn colour under the symbols.
 */
export function yarnHalos(layout: ChartLayout, yarn: YarnColors, glyphOf: (id: number) => { stroke: string; fill: string }, upto = Infinity, inside?: ArrayLike<number>): { key: string; hex: string; d: string; edge?: string }[] {
  const by = new Map<string, string[]>();
  for (const n of layout.nodes) {
    if (n.round > upto || (inside && inside[n.id] === 0)) continue;
    const k = yarn.colorOf(n.id);
    if (k === undefined) continue;
    const g = glyphOf(n.id);
    const d = `${g.stroke}${g.fill}`;
    if (!d) continue;
    let l = by.get(k);
    if (!l) { l = []; by.set(k, l); }
    l.push(d);
  }
  return [...by].map(([key, ds]) => {
    const hex = yarn.palette.find((e) => e.key === key)?.hex ?? YARN_FALLBACK;
    const edge = haloEdge(hex);
    return { key, hex, d: ds.join(''), ...(edge ? { edge } : {}) };
  });
}

/**
 * The edge drawn round a halo whose colour is nearly the paper's (a cream or white accent band on a
 * navy or red piece): a darker shade of that colour, so the accent still reads as a colour of its own.
 * Undefined for colours that show by themselves.
 */
export function haloEdge(hex: string): string | undefined {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return undefined;
  const v = parseInt(m[1], 16);
  const ch = [(v >> 16) & 255, (v >> 8) & 255, v & 255];
  const lin = ch.map((c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  const L = 0.2126 * lin[0] + 0.7152 * lin[1] + 0.0722 * lin[2];
  if (L < 0.72) return undefined;
  const dk = ch.map((c) => Math.round(c * 0.62));
  return '#' + dk.map((c) => c.toString(16).padStart(2, '0')).join('');
}

export interface SvgOptions {
  colors?: ChartColors;
  symbols?: SymbolOptions;
  showFlatness?: boolean;
  showLabels?: boolean;
  uptoRound?: number;
  /** Pixels per chart unit for width/height attributes. Default 28. */
  scale?: number;
  title?: string;
  /** Add a legend (and flatness key) below the chart. Default true. */
  legend?: boolean;
  terms?: Terms;
  /** Black-on-white, no tints (print). */
  mono?: boolean;
  /** Draw one repeat wedge enlarged (`wedgeView`) instead of the whole piece. */
  wedge?: WedgeView | null;
  /** In the wedge view: draw the rest faintly (default) or leave it out (default in mono). */
  ghost?: boolean;
  /** Yarn colours (`yarnColorsOf(pattern)`): a halo per symbol in its colour and a colour legend. */
  yarn?: YarnColors;
  /** Draw the layers behind (rounds worked behind, tiers behind the one in front). Default true. */
  behind?: boolean;
  /** A layered piece: draw tier `tier` (1-based, `chartTiers`) alone, the tier in front of it ghosted. */
  tier?: number;
}

/** "Tier 2 of 6 (Rnds 3–4) — the tier in front ghosted" (tier view of a layered piece). */
export function tierNote(label: string, n: number, k: number): string {
  return `${label.replace(/^Tier (\d+)/, `Tier $1 of ${n}`)}${k > 1 ? ' — the tier in front ghosted' : ''}`;
}

/** Path data of the chain loops of the rounds worked behind (rounds 0..upto), '' if none. */
export function behindLoopPaths(layout: ChartLayout, upto = Infinity, keep?: (round: number) => boolean): string {
  if (!layout.rounds.some((r) => r.behind)) return '';
  let d = '';
  for (const sp of layout.spaces) if (sp.kind === 'chsp' && sp.round <= upto && layout.rounds[sp.round]?.behind && (!keep || keep(sp.round))) d += sp.d;
  return d;
}

/** A node of a round worked behind whose glyph has a stem (drawn dashed; chains, dots and a plain sc's cross are only drawn lighter). */
export function behindDashed(n: ChartNode): boolean {
  return n.kind === 'stitch' && !(n.symbol.base === 'sc' && n.symbol.legs === 1 && !n.fan);
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const f = (v: number) => String(Math.round(v * 1000) / 1000);

const ringPath = (r: number) => `M${f(-r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;

/** Annulus (r0 < r1) centred on the origin, fill-rule evenodd. */
export function roundBandPath(r0: number, r1: number, c: { x: number; y: number } = { x: 0, y: 0 }): string {
  const ring = (r: number) => `M${f(c.x - r)} ${f(c.y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
  return r0 > 1e-6 ? ring(r1) + ring(r0) : ring(r1);
}

/** Blocking outline of a pointed round (through the arm tips and the valley pins), closed; '' if none. */
export function hullPath(r: ChartRound): string {
  const h = r.hull ?? [];
  if (h.length < 3) return '';
  return `M${h.map((p) => `${f(p.x)} ${f(p.y)}`).join('L')}Z`;
}

/** One-repeat view (layout rotated, arm up): the outline next to the arm only, open. */
export function wedgeHullPath(r: ChartRound, half: number): string {
  const near = (p: { x: number; y: number }) => Math.abs(Math.atan2(-p.y, p.x) - Math.PI / 2) <= half * 1.15 + 1e-6;
  const pts = (r.hull ?? []).filter(near).sort((a, b) => Math.atan2(-b.y, b.x) - Math.atan2(-a.y, a.x));
  if (pts.length < 2) return '';
  return `M${pts.map((p) => `${f(p.x)} ${f(p.y)}`).join('L')}`;
}

/** Outline of a pointed round (its arms' star hull), closed. */
export function outlinePath(r: ChartRound): string {
  const o = r.outline ?? [];
  if (!o.length) return roundBandPath(0, r.rOuter);
  const pts = o.map((rr, i) => { const t = (TAU * i) / o.length; return `${f(rr * Math.cos(t))} ${f(-rr * Math.sin(t))}`; });
  return `M${pts.join('L')}Z`;
}

/** Band of round `k` (between the previous round's edge and its own), as a closed path; a pointed round's is its outline. */
export function bandPath(layout: ChartLayout, k: number): string {
  const r = layout.rounds[k];
  if (r.pointed) {
    let prev: ChartRound | undefined;
    for (let j = k - 1; j >= 0; j--) if (layout.rounds[j].first >= 0) { prev = layout.rounds[j]; break; }
    return outlinePath(r) + (prev && !prev.pointed ? ringPath(prev.r) : '');
  }
  // the closing disc of a closed 3-D piece: between the round before (outside) and its own (inside)
  if (r.center) return roundBandPath(Math.min(r.r, r.r0), Math.max(r.r, r.r0), r.center);
  // a border round (round a body in rows): between its own and the round below's offset of the body's rectangle
  if (r.border && r.frame) return framePath(r.frame, r.r) + framePath(r.frame, Math.max(0, r.r0));
  let prev: ChartRound | undefined;
  for (let j = k - 1; j >= 0; j--) if (layout.rounds[j].first >= 0) { prev = layout.rounds[j]; break; }
  if (r.frame || prev?.frame) {
    // a polygon / stadium round: its band has the round's shape
    const outer = r.frame ? framePath(r.frame, r.r) : ringPath(r.r);
    const inner = !prev || prev.r <= 1e-6 ? '' : prev.frame ? framePath(prev.frame, prev.r) : ringPath(prev.r);
    return outer + inner;
  }
  return roundBandPath(prev ? prev.r : 0, r.r);
}

/** The top edge of a round. */
export function edgePath(r: ChartRound): string {
  if (r.center) return roundBandPath(0, r.r, r.center);
  if (r.frame) return framePath(r.frame, r.r);
  return roundBandPath(0, r.r);
}

/**
 * The start mark of a round worked on without a join (ChartRound `continuous`): a small arrowhead
 * in the gap between the round's last stitch and its first — where the round ends and the next
 * begins — pointing the way it is worked, along the course across that gap. (Drawn behind the first
 * stitch along the chord to the second, it sat on the last stitch of a packed round and tilted off
 * the course where the round opens with an increase; a round of one stitch had none.) A round whose
 * last and first stitch are not neighbours, or of one stitch: just before its first stitch, along
 * the course there.
 */
export function startMarkPath(layout: ChartLayout, r: ChartRound): string {
  if (!r.continuous || r.first < 0) return '';
  const tops: ChartNode[] = [];
  for (let id = r.first; id <= r.last; id++) {
    const n = layout.nodes[id];
    if (n && n.round === r.index && (n.kind === 'stitch' || n.kind === 'tch')) tops.push(n);
  }
  if (!tops.length) return '';
  const p0 = tops[0];
  let last: ChartNode | undefined;
  for (let i = tops.length - 1; i > 0 && !last; i--) if (Math.hypot(tops[i].x - p0.x, tops[i].y - p0.y) > 0.05) last = tops[i];
  let M: Pt, u: Pt;
  const gap = last ? Math.hypot(p0.x - last.x, p0.y - last.y) : Infinity;
  if (last && gap < 1.5) {
    // across the seam: from the last stitch's top to the first's, centred between them
    M = { x: (p0.x + last.x) / 2, y: (p0.y + last.y) / 2 };
    u = { x: (p0.x - last.x) / gap, y: (p0.y - last.y) / gap };
  } else {
    // along the course at the first stitch: square to its stem, the way the round runs
    // (radial: s is the counter-clockwise angle; a row or a stadium: along s)
    let t = { x: -Math.sin(p0.rot), y: Math.cos(p0.rot) };
    const dir = r.dir || 1;
    // (lobes, lobes.ts: the way to the round's next stitch)
    const p1 = r.lobed ? tops.find((q) => Math.hypot(q.x - p0.x, q.y - p0.y) > 0.05) : undefined;
    const w = p1 ? { x: p1.x - p0.x, y: p1.y - p0.y }
      : layout.mode === 'radial' && Math.hypot(p0.x, p0.y) > 1e-6 && !r.frame
      ? { x: -Math.sin(p0.s) * dir, y: -Math.cos(p0.s) * dir }
      : { x: dir, y: 0 };
    if (t.x * w.x + t.y * w.y < 0) t = { x: -t.x, y: -t.y };
    u = t;
    M = { x: p0.x - u.x * 0.47, y: p0.y - u.y * 0.47 };
  }
  const tip = { x: M.x + u.x * 0.15, y: M.y + u.y * 0.15 }, back = { x: M.x - u.x * 0.15, y: M.y - u.y * 0.15 };
  const w = 0.13;
  return `M${f(tip.x)} ${f(tip.y)}L${f(back.x - u.y * w)} ${f(back.y + u.x * w)}L${f(back.x + u.y * w)} ${f(back.y - u.x * w)}Z`;
}

/**
 * Text is set at 100× its size and scaled down round its own anchor (`transform`), so no font size
 * is below 1px: a chart unit is a fraction of a pixel, and browsers' and PDF tools' minimum font
 * size (a user setting in Chrome, Safari and Firefox) blew 0.42px labels up to several units. The
 * anchor (`x`, `y`) stays where it was; offsets inside the text (`dx`, `dy`) and `font-size`
 * attributes are in the scaled-up units.
 */
export const TEXT_SCALE = 0.01;

/**
 * An id for a `<defs>` entry of one chart: the same chart gives the same id (the export is
 * deterministic), different charts different ones — several charts in one page (a gallery, the
 * project view) each keep their own pattern, where a fixed id let the first chart's win.
 */
export function svgId(prefix: string, seed: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < seed.length; i++) { h ^= seed.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return `${prefix}-${h.toString(36)}`;
}
export function scaleTexts(svg: string): string {
  const k = 1 / TEXT_SCALE;
  const up = (v: string) => f(+v * k);
  return svg
    // the style sheet: font sizes and the label halos' stroke widths
    .replace(/<style>[\s\S]*?<\/style>/, (css) => css.replace(/(font:(?:\d+ )?)(\d*\.?\d+)px/g, (_m, a: string, v: string) => `${a}${up(v)}px`)
      .replace(/(\.(?:lbl|pname)\{[^}]*stroke-width:)(\d*\.?\d+)px/g, (_m, a: string, v: string) => `${a}${up(v)}px`))
    .replace(/<text\b([^>]*?) x="(-?[\d.]+)" y="(-?[\d.]+)"([^>]*)>([\s\S]*?)<\/text>/g, (_m, a: string, x: string, y: string, b: string, inner: string) => {
      const tf = ` transform="matrix(${TEXT_SCALE} 0 0 ${TEXT_SCALE} ${f(+x * (1 - TEXT_SCALE))} ${f(+y * (1 - TEXT_SCALE))})"`;
      const b2 = b.replace(/font-size="(-?[\d.]+)"/, (_q, v: string) => `font-size="${up(v)}"`);
      const in2 = inner.replace(/ (dx|dy)="(-?[\d.]+)"/g, (_q, n: string, v: string) => ` ${n}="${up(v)}"`);
      return `<text${a} x="${x}" y="${y}"${tf}${b2}>${in2}</text>`;
    });
}

function wrapWords(text: string, perLine: number): string[] {
  const lines: string[] = [];
  let cur = '';
  for (const w of text.split(' ')) { if ((cur + ' ' + w).trim().length > perLine) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  if (cur) lines.push(cur);
  return lines;
}

export function chartToSvg(full: ChartLayout, o: SvgOptions = {}): string {
  const C = o.mono ? { ...DEFAULT_COLORS, bg: '#ffffff', ink: '#000000', ink2: '#333333', ink3: '#777777', alt: '#000000' } : (o.colors ?? DEFAULT_COLORS);
  const W8 = o.wedge ?? null;
  const layout = W8 ? W8.layout : full;
  const ghost = W8 ? (o.ghost ?? !o.mono) : false;
  const upto = o.uptoRound ?? layout.rounds.length - 1;
  const scale = o.scale ?? 28;
  // (a piece laid out as lobes has no flatness bands: the circle rule does not describe it)
  const showFlat = (o.showFlatness ?? true) && !o.mono && (layout.mode === 'radial' || layout.rounds.some((r) => r.border && r.flat && r.flat.class !== 'n/a'))
    && !layout.rounds.some((r) => r.lobed);
  const showLabels = o.showLabels ?? true;
  const terms = o.terms ?? 'US';
  // tier view: one tier, the tier in front ghosted
  const tiers = o.tier ? chartTiers(full) : [];
  const tierK = tiers.length && o.tier ? Math.max(1, Math.min(tiers.length, o.tier)) : 0;
  const tLevel = tierK ? tierLevels(layout, tiers, tierK) : null;
  const tierRounds = tierK ? new Set(tiers[tierK - 1].rounds) : null;
  const tierB = tLevel ? levelBounds(layout, tLevel, W8 ? W8.inside : undefined, 0.8) : null;
  const b = tierB ?? (W8 ? { ...W8.bounds } : boundsUpto(layout, upto, 0.8));
  const tierLine = tierK ? tierNote(tiers[tierK - 1].label, tiers.length, tierK) : '';
  const entries = o.legend === false ? [] : legendEntries(layout, terms, upto);
  // legend columns sized to the longest entry (≈0.23 units per character at 0.42 font size)
  const entryW = entries.reduce((m, e) => Math.max(m, 1.2 + (e.abbr.length + e.name.length + 1) * 0.22), 4);
  {
    // room for the title, the notes and one legend column, however small the chart (a narrow wedge,
    // a first round alone): the text ran out of the picture, cut off at the viewBox
    const yarnW = o.yarn && !o.mono ? o.yarn.palette.reduce((m, e) => Math.max(m, 1.4 + (e.key.length + e.name.length + 1) * 0.22), 0) : 0;
    const need = Math.max(
      o.title ? o.title.length * 0.36 + 1.4 : 0,
      W8 ? Math.max(wedgeNote(W8).length * 0.23 + 1.4, 9) : 0,
      tierK ? tierLine.length * 0.23 + 1.4 : 0,
      entries.length ? Math.max(entryW, yarnW) + 0.6 : 0,
    );
    const w0 = b.maxX - b.minX;
    if (w0 < need) { b.minX -= (need - w0) / 2; b.maxX += (need - w0) / 2; }
  }
  const chartW = b.maxX - b.minX, chartH = b.maxY - b.minY;
  const cols = Math.max(1, Math.floor(chartW / entryW));
  const rowsN = Math.ceil(entries.length / cols);
  const looseKey = showFlat && layout.rounds.some((r) => r.flat?.slackOnly && !r.pointed && r.index <= upto);
  const anyPointed = layout.mode === 'radial' && layout.rounds.some((r) => r.pointed && r.first >= 0 && r.index <= upto);
  const flatRows = showFlat ? (chartW >= 15 ? 1 : 2.4 + (looseKey ? 0.6 : 0)) : 0;
  const keyLines = anyPointed ? wrapWords(POINTED_KEY, Math.max(20, Math.floor((chartW - 2) / 0.22))) : [];
  const anyBorder = layout.rounds.some((r) => r.border && r.first >= 0 && r.index <= upto);
  const borderLines = anyBorder && entries.length ? wrapWords(`R1, R2… ${BORDER_NOTE}`, Math.max(20, Math.floor((chartW - 2) / 0.22))) : [];
  const pointedRows = (entries.length ? keyLines.length + 0.4 : 0) + (borderLines.length ? borderLines.length + 0.3 : 0);
  const titleH = (o.title ? 1.4 : 0) + (W8 ? 0.9 : 0) + (tierK ? 0.9 : 0);
  const yarn = o.yarn && !o.mono ? o.yarn : undefined;
  const yarnCols = Math.max(1, Math.floor(chartW / 4.5));
  const yarnRows = yarn && entries.length ? Math.ceil(yarn.palette.length / yarnCols) : 0;
  const legendH = entries.length ? 1.0 + rowsN * 1.5 + flatRows * 1.2 + pointedRows * 0.7 + yarnRows * 0.8 + (yarnRows ? 0.3 : 0) : 0;
  const W = chartW, Hh = chartH + titleH + legendH;
  const x0 = b.minX, y0 = b.minY - titleH;
  const out: string[] = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(x0)} ${f(y0)} ${f(W)} ${f(Hh)}" width="${Math.round(W * scale)}" height="${Math.round(Hh * scale)}" role="img" aria-label="${esc(o.title ?? 'Crochet chart')}">`);
  out.push(`<style>
.sym path{fill:none;stroke:${C.ink};stroke-width:0.065;stroke-linecap:round;stroke-linejoin:round}
.sym path.f{fill:${C.ink};stroke:none}
.alt path{stroke:${C.alt}}.alt path.f{fill:${C.alt};stroke:none}
.bh{opacity:0.5}.bh.dash path{stroke-dasharray:0.14 0.09}
.lbl{font:600 0.42px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;fill:${C.ink2};text-anchor:middle;dominant-baseline:central;paint-order:stroke;stroke:${C.bg};stroke-width:0.14px}
.ttl{font:600 0.7px Georgia,serif;fill:${C.ink}}
.lg{font:0.42px system-ui,-apple-system,"Segoe UI",Roboto,Arial,sans-serif;fill:${C.ink}}
.lg .n{fill:${C.ink2}}
</style>`);
  out.push(`<rect x="${f(x0)}" y="${f(y0)}" width="${f(W)}" height="${f(Hh)}" fill="${C.bg}"/>`);
  if (o.title) out.push(`<text class="ttl" x="${f(x0 + 0.6)}" y="${f(y0 + 0.95)}">${esc(o.title)}</text>`);
  if (W8) out.push(`<text class="lg" data-wedge="${W8.order}" x="${f(x0 + 0.6)}" y="${f(y0 + (o.title ? 1.4 : 0) + 0.6)}"><tspan font-weight="600">${esc(wedgeNote(W8))}</tspan></text>`);
  if (tierK) out.push(`<text class="lg" data-tier="${tierK}" x="${f(x0 + 0.6)}" y="${f(y0 + (o.title ? 1.4 : 0) + (W8 ? 0.9 : 0) + 0.6)}"><tspan font-weight="600">${esc(tierLine)}</tspan></text>`);

  // bands ("flat (loose loops)" rounds get a hatch over the flat tint)
  const anyLoose = looseKey;
  const looseId = svgId('loose', `${C.flat}|${f(x0)}|${f(y0)}|${f(W)}|${f(Hh)}|${layout.nodes.length}|${upto}|${W8 ? W8.order : 0}|${tierK}`);
  if (anyLoose) {
    out.push(`<defs><pattern id="${looseId}" patternUnits="userSpaceOnUse" width="0.32" height="0.32" patternTransform="rotate(45)"><line x1="0" y1="0" x2="0" y2="0.32" stroke="${C.flat}" stroke-width="0.07" stroke-opacity="0.55"/></pattern></defs>`);
  }
  if (layout.mode === 'rows' && showFlat) {
    // a body in rows with a border: the border rounds' bands, round the body's rectangle
    for (const r of layout.rounds) {
      if (!r.border || !r.frame || r.first < 0 || r.index > upto) continue;
      const cls = r.flat?.class;
      if (!cls || cls === 'n/a') continue;
      const fill = cls === 'flat' ? C.flatSoft : cls === 'cup' ? C.cupSoft : C.ruffleSoft;
      const edge = cls === 'flat' ? C.flat : cls === 'cup' ? C.cup : C.ruffle;
      out.push(`<path data-band="${r.index}" d="${bandPath(layout, r.index)}" fill="${fill}" fill-rule="evenodd" fill-opacity="${r.index % 2 ? 0.55 : 0.9}"><title>${esc(r.flat!.message)}</title></path>`);
      if (cls !== 'flat') out.push(`<path d="${framePath(r.frame, r.r)}" fill="none" stroke="${edge}" stroke-width="0.06" stroke-dasharray="${cls === 'cup' ? '0.45 0.3' : '0.1 0.2'}" stroke-linecap="round"/>`);
    }
  }
  if (layout.mode === 'radial') {
    for (const r of layout.rounds) {
      if (r.first < 0 || r.index > upto || (tierRounds && !tierRounds.has(r.index))) continue;
      // (lobes: drawn by their symbols alone, lobes.ts)
      if (r.lobed) continue;
      if (r.pointed) {
        // judged by blocking, not by the circle rule: no tint (a filled star reads as a flower), only
        // the faint dashed outline it is pinned out to — through the arm tips and the valley pins
        const d = W8 ? wedgeHullPath(r, W8.half) : hullPath(r);
        if (d) out.push(`<path data-hull="${r.index}" d="${d}" fill="none" stroke="${C.ink3}" stroke-opacity="0.55" stroke-width="0.035" stroke-dasharray="0.26 0.2" stroke-linecap="round" stroke-linejoin="round"><title>${esc(`${r.label}: ${POINTED_NOTE}`)}</title></path>`);
        continue;
      }
      if (r.r <= r.r0 && !r.center) continue;
      const cls = r.flat?.class;
      if (showFlat && cls && cls !== 'n/a') {
        const fill = cls === 'flat' ? C.flatSoft : cls === 'cup' ? C.cupSoft : C.ruffleSoft;
        const edge = cls === 'flat' ? C.flat : cls === 'cup' ? C.cup : C.ruffle;
        out.push(`<path d="${bandPath(layout, r.index)}" fill="${fill}" fill-rule="evenodd" fill-opacity="${r.index % 2 ? 0.55 : 0.9}"><title>${esc(r.flat!.message)}</title></path>`);
        if (cls === 'flat' && r.flat!.slackOnly) out.push(`<path d="${bandPath(layout, r.index)}" fill="url(#${looseId})" fill-rule="evenodd"/>`);
        if (cls !== 'flat') out.push(`<path d="${edgePath(r)}" fill="none" stroke="${edge}" stroke-width="0.06" stroke-dasharray="${cls === 'cup' ? '0.45 0.3' : '0.1 0.2'}" stroke-linecap="round"/>`);
      } else if (!o.mono && r.index % 2 === 1) {
        out.push(`<path d="${bandPath(layout, r.index)}" fill="${C.band}" fill-rule="evenodd"/>`);
      }
    }
  }
  if (layout.closed) {
    // a closed 3-D piece: the note, and the closing disc's reference ring (the widest round)
    const cl = layout.closed;
    const lines = noteLines(cl.note, layout.bounds.maxX - layout.bounds.minX);
    out.push(`<text class="lg" data-closed="1" x="${f(cl.noteAt.x)}" y="${f(cl.noteAt.y)}">${lines.map((l, i) => `<tspan x="${f(cl.noteAt.x)}" dy="${i ? NOTE_LH : 0}">${esc(l)}</tspan>`).join('')}</text>`);
    const pf = cl.profile;
    if (pf) {
      // the side view of a piece that closes and widens again: a bar per round, as wide as its count
      out.push(`<g data-profile="1"><text class="lg" x="${f(pf.titleAt.x)}" y="${f(pf.titleAt.y)}"><tspan font-weight="600">${esc(pf.title)}</tspan></text>`);
      const right = Math.max(...pf.rows.map((q) => q.half)) + 0.3;
      for (const q of pf.rows) {
        if (q.round > upto) continue;
        out.push(`<rect data-profile-row="${q.round}" x="${f(pf.cx - q.half)}" y="${f(q.y + 0.04)}" width="${f(2 * q.half)}" height="${f(pf.h - 0.08)}" rx="0.06" fill="${q.round % 2 ? C.alt : C.ink}" fill-opacity="0.35" stroke="none"/>`);
        out.push(`<text class="lg" x="${f(pf.cx + right)}" y="${f(q.y + pf.h * 0.5 + 0.14)}" font-size="0.36">${esc(`${q.label}: ${q.count}`)}</text>`);
      }
      out.push(`</g>`);
    }
    const d = cl.disc;
    if (d && layout.rounds[d.from] && layout.rounds[d.from].index <= upto) {
      out.push(`<path data-closing-ring="${d.widest}" d="${roundBandPath(0, d.r, d.center)}" fill="none" stroke="${C.ink3}" stroke-width="0.05" stroke-dasharray="0.3 0.2"/>`);
      out.push(`<text class="lg" x="${f(d.center.x)}" y="${f(d.center.y - d.r - 0.25)}" text-anchor="middle">${esc(`Rnd ${layout.rounds[d.widest].short} (widest)`)}</text>`);
    }
  }
  if (layout.ring?.kind === 'magic') {
    const g = magicRingGlyph(layout.ring.r);
    out.push(`<g class="sym" data-sym="mr"><path d="${g.stroke}"/></g>`);
  }
  if (layout.ring?.kind === 'padding') {
    const g = paddingRingGlyph(layout.ring.r, layout.ring.wraps);
    out.push(`<g class="sym" data-sym="pr"><path d="${g.stroke}"/></g>`);
  }
  // (stems standing on a single crochet start at its cross)
  const symO: SymbolOptions = { ...o.symbols, feet: scFeet(layout.nodes, o.symbols) };
  if (yarn) {
    // yarn colours: a soft halo under every symbol, one path per colour
    const byId = new Map(layout.nodes.map((n) => [n.id, n] as [number, typeof n]));
    for (const t of c2cTileFills(layout, yarn, upto)) out.push(`<path data-tiles="${esc(t.key)}" d="${t.d}" fill="${t.hex}" fill-opacity="0.45" stroke="none"/>`);
    for (const h of yarnHalos(layout, yarn, (id) => glyph(byId.get(id)!, symO), upto, W8 && !ghost ? W8.inside : undefined)) {
      // (a colour close to the paper's: edged in a darker shade of itself, so it still shows)
      if (h.edge) out.push(`<path data-color-edge="${esc(h.key)}" d="${h.d}" fill="none" stroke="${h.edge}" stroke-width="0.46" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.9"/>`);
      out.push(`<path data-color="${esc(h.key)}" d="${h.d}" fill="none" stroke="${h.hex}" stroke-width="0.34" stroke-linecap="round" stroke-linejoin="round" stroke-opacity="0.9"/>`);
    }
  }
  // the chain loops of a round worked behind: their course drawn faintly, so a loop that passes
  // behind the front layer reads as one loop
  const showBehind = o.behind ?? true;
  const behindLoops = showBehind ? behindLoopPaths(layout, upto, tLevel ? (k) => !!tierRounds?.has(k) : undefined) : '';
  if (behindLoops) out.push(`<path data-behind="1" d="${behindLoops}" fill="none" stroke="${C.ink3}" stroke-opacity="0.45" stroke-width="0.03" stroke-dasharray="0.1 0.1" stroke-linecap="round"/>`);
  // (a layer behind is drawn first, under the rest)
  const anyBehind = layout.nodes.some((n) => n.behind);
  // (one repeat of a layered piece, every tier at once — a star of petals in tiers: the other
  // repeats are left out, not ghosted; ghosted, every tier's neighbouring petals crossed the wedge, too busy to read on a phone)
  const layeredRepeat = !!W8 && W8.kind !== 'corner' && anyBehind && !tLevel && chartTiers(full).length > 0;
  const order = anyBehind ? [...(showBehind ? layout.nodes.filter((n) => n.behind) : []), ...layout.nodes.filter((n) => !n.behind)] : layout.nodes;
  // the cord or ring stitches are worked over (notation.md 3.17): a line under them
  const cords = cordSvg(cordRuns(layout, upto, (n) => (showBehind || !n.behind) && (!W8 || W8.inside[n.id] > 0) && (!tLevel || tLevel[n.id] > 1)), C.ink3);
  if (cords) out.push(cords);
  for (const n of order) {
    if (n.round > upto) continue;
    if (tLevel && !tLevel[n.id]) continue;
    const lvl = Math.min(W8 ? W8.inside[n.id] : 2, tLevel ? (tLevel[n.id] === 1 ? 1 : 2) : 2);
    if (lvl === 0 && (!ghost || layeredRepeat)) continue;
    const g = glyph(n, symO);
    const alt = !o.mono && n.round % 2 === 1 ? ' alt' : '';
    // a round worked behind (notation.md 3.13): a layer behind — lighter, its stems dashed
    const bh = n.behind ? (behindDashed(n) ? ' bh dash' : ' bh') : '';
    out.push(`<g class="sym${alt}${bh}" data-sym="${esc(n.symbol.key)}" data-node="${n.id}"${lvl === 2 ? '' : ` opacity="${lvl === 1 ? 0.4 : 0.12}"`}>${g.stroke ? `<path d="${g.stroke}"/>` : ''}${g.fill ? `<path class="f" d="${g.fill}"/>` : ''}</g>`);
  }
  if (showLabels) {
    if (W8) {
      for (const l of W8.labels) if (!tierRounds || [...tierRounds].some((k) => layout.rounds[k]?.short === l.text)) out.push(`<text class="lbl" x="${f(l.x)}" y="${f(l.y)}">${esc(l.text)}</text>`);
    } else {
      for (const r of layout.rounds) {
        if (r.first < 0 || r.index > upto || (tierRounds && !tierRounds.has(r.index))) continue;
        out.push(`<text class="lbl" x="${f(r.labelAt.x)}" y="${f(r.labelAt.y)}">${esc(r.short)}</text>`);
      }
    }
    // rounds worked on without a join: where each starts, and which way it runs
    for (const r of layout.rounds) {
      if (r.index > upto || (tierRounds && !tierRounds.has(r.index))) continue;
      if (W8 && !(W8.inside[r.first] > 0)) continue;
      const m = startMarkPath(layout, r);
      if (m) out.push(`<path class="start" d="${m}" fill="${C.ink2}" stroke="none"/>`);
    }
  }
  // legend
  if (entries.length) {
    // (one-repeat / corner views: the rest of the piece, ghosted, does not run on under the legend)
    if (W8) out.push(`<rect x="${f(x0)}" y="${f(b.maxY)}" width="${f(W)}" height="${f(y0 + Hh - b.maxY)}" fill="${C.bg}"/>`);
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
    if (showFlat) {
      const keys: [string, string, string][] = [['flat', C.flatSoft, 'lies flat'], ['cup', C.cupSoft, 'cups (too few stitches)'], ['ruffle', C.ruffleSoft, 'ruffles (too many)']];
      if (anyLoose) keys.splice(1, 0, ['loose', C.flatSoft, 'flat (loose loops)']);
      keys.forEach(([key, fill, label], i) => {
        const x = x0 + 0.6 + (W >= 15 ? i * (W / keys.length) : 0);
        if (W < 15 && i > 0) y += 0.7;
        out.push(`<rect x="${f(x)}" y="${f(y)}" width="0.6" height="0.45" fill="${fill}" stroke="${C.ink3}" stroke-width="0.03"/>`);
        if (key === 'loose') out.push(`<rect x="${f(x)}" y="${f(y)}" width="0.6" height="0.45" fill="url(#${looseId})"/>`);
        out.push(`<text class="lg" x="${f(x + 0.8)}" y="${f(y + 0.35)}">${esc(label)}</text>`);
      });
      y += 0.7;
    }
    if (anyPointed) {
      // the dashed outline of a pointed round, wrapped to the chart's width
      const lines = keyLines;
      const x = x0 + 0.6;
      out.push(`<path d="M${f(x)} ${f(y + 0.22)}h0.6" stroke="${C.ink3}" stroke-width="0.05" stroke-dasharray="0.16 0.1"/>`);
      lines.forEach((l, i) => out.push(`<text class="lg" x="${f(x + 0.8)}" y="${f(y + 0.35 + i * 0.6)}">${esc(l)}</text>`));
      y += lines.length * 0.6 + 0.3;
    }
    if (borderLines.length) {
      borderLines.forEach((l, i) => out.push(`<text class="lg" data-border-note="1" x="${f(x0 + 0.6)}" y="${f(y + 0.35 + i * 0.6)}">${esc(l)}</text>`));
    }
  }
  out.push('</svg>');
  return scaleTexts(out.join('\n'));
}
