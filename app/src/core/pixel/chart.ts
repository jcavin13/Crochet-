/**
 * Pixel grid chart SVG renderer (rectangular and round).
 *
 * Separate from the symbol chart (`core/chart/`): draws coloured, filled/open, or relief-marked
 * cells with row/round numbers, working-direction cues, a marked round seam, and repeat markers.
 * Pure TypeScript, zero React, zero DOM.
 */
import { copyIn } from '../notation/copyTerms';
import type { ParamSet } from '../params';
import {
  normalizeSeamSpoke,
  cellKey,
  rectCellAspect,
  type CellValue,
  type PixelGrid,
  type PixelStitchKind,
  type RectGrid,
  type RoundGrid,
} from './types';
import { isDropStitch } from './mosaic';
import { rectReliefRowMap } from './writers';

export interface GridChartOptions {
  /** Parameter set for true physical cell aspect ratio (rectangular) and scale. */
  params?: ParamSet;
  /** Render rectangular cells at their nominal physical aspect ratio (default true). */
  trueAspect?: boolean;
  /** Show row/column or round numbers (default true). */
  showNumbers?: boolean;
  /** Show a legend below the chart (default true). */
  showLegend?: boolean;
  /** Highlight a horizontal column repeat `[startCol, endCol]` (0-based, inclusive) on rect grids. */
  repeatCols?: [number, number];
  /** Override rotational repeat order on round grids (defaults to `grid.symmetryOrder`). */
  symmetryOrder?: number;
  /** Terms of the legend's stitch names: the pattern's own terms ('US' | 'UK', default 'US'); the legend says which. */
  terms?: 'US' | 'UK';
  /** Chart title (rendered in SVG `<title>`). */
  title?: string;
  /**
   * Neutral colours of the chart (background, grid lines, numbers, legend text, neutral fills):
   * `PIXEL_CHART_THEME` on screen (app CSS tokens, follows light/dark), `PIXEL_CHART_PRINT` for a
   * standalone file (default). Yarn colours always come from the palette.
   */
  colors?: PixelChartColors;
}

/** Neutral colours of a pixel chart. Yarn colours are never here: they come from the palette. */
export interface PixelChartColors {
  /** chart background */
  bg: string;
  /** legend text, round numbers */
  text: string;
  /** row / column numbers, direction caption */
  textMuted: string;
  /** round-number badge fill and edge */
  badge: string;
  badgeLine: string;
  /** cell edges, 5-cell major grid lines, ring circles */
  cellLine: string;
  gridLine: string;
  ringLine: string;
  /** filet: filled block (when the ring has no yarn colour) and open mesh */
  filetFilled: string;
  filetOpen: string;
  /** relief cell fills by stitch kind, and the marks drawn on them */
  relief: Record<PixelStitchKind, string>;
  mark: string;
  /** legend swatch edge */
  swatchLine: string;
  /** repeat bracket, seam ray, repeat wedge */
  repeat: string;
  seam: string;
  wedge: string;
}

/** Standalone / printable chart: fixed light colours, legible outside the app. */
export const PIXEL_CHART_PRINT: PixelChartColors = {
  bg: '#ffffff',
  text: '#2c333a',
  textMuted: '#4b5563',
  badge: '#ffffff',
  badgeLine: 'rgba(0,0,0,0.18)',
  cellLine: 'rgba(25,25,25,0.22)',
  gridLine: 'rgba(20,25,35,0.45)',
  ringLine: 'rgba(25,30,40,0.6)',
  filetFilled: '#2b3a4a',
  filetOpen: '#fbfaf7',
  relief: {
    plain: '#f4f1ea',
    fp: '#b7cbe2',
    bp: '#e6c3b3',
    blo: '#dcecdf',
    flo: '#f2e8cf',
    bobble: '#f5d0c5',
    popcorn: '#f3c19d',
    puff: '#e9d8a6',
    short: '#dde2e5',
    tall: '#cfe0dc',
  },
  mark: '#222831',
  swatchLine: '#555555',
  repeat: '#b54728',
  seam: '#c53030',
  wedge: '#2b6cb0',
};

const tok = (name: string, fallback: string) => `var(${name}, ${fallback})`;
// Lines between cells sit on yarn colours of any lightness, so they use the theme's mid ink (--ink-3)
// rather than full ink: visible on cream and on dark yarn in both themes.
const inkMix = (pct: number) => `color-mix(in srgb, var(--ink-3, #7a6e5f) ${pct}%, transparent)`;
// Post-stitch fills: a theme hue mixed into the surface, so front post and back post differ clearly
// from plain cells and from each other in light and dark while the ink marks on them stay legible.
const hueMix = (hue: string, fallback: string, pct: number) =>
  `color-mix(in srgb, var(${hue}, ${fallback}) ${pct}%, var(--surface, #fffcf5))`;

/** On-screen chart: the app's theme tokens (ui/theme.css), so it follows light and dark mode. */
export const PIXEL_CHART_THEME: PixelChartColors = {
  bg: tok('--surface', '#fffcf5'),
  text: tok('--ink', '#2a241d'),
  textMuted: tok('--ink-2', '#554b3f'),
  badge: tok('--surface', '#fffcf5'),
  badgeLine: tok('--border-strong', '#c3b59c'),
  cellLine: inkMix(55),
  gridLine: tok('--ink-2', '#554b3f'),
  ringLine: tok('--ink-2', '#554b3f'),
  filetFilled: tok('--ink', '#2a241d'),
  filetOpen: tok('--surface-2', '#f9f4ea'),
  relief: {
    plain: tok('--surface-2', '#f9f4ea'),
    fp: hueMix('--info', '#2f4f78', 32),
    bp: hueMix('--accent', '#a3412a', 30),
    blo: tok('--shape-flat-soft', '#d4ede4'),
    flo: tok('--shape-ruffle-soft', '#f7e0cf'),
    bobble: tok('--shape-cup-soft', '#d6e6f3'),
    popcorn: tok('--warning-soft', '#f6e7c4'),
    puff: tok('--ok-soft', '#dcebdc'),
    short: tok('--bg-sunk', '#ebe4d5'),
    tall: tok('--error-soft', '#f8dcd8'),
  },
  mark: tok('--ink', '#2a241d'),
  swatchLine: tok('--ink-3', '#7a6e5f'),
  repeat: tok('--accent', '#a3412a'),
  seam: tok('--error', '#b3261e'),
  wedge: tok('--indigo', '#2f4f78'),
};

const RELIEF_META: Record<PixelStitchKind, { label: string; mark: string }> = {
  plain: { label: 'Plain stitch', mark: '' },
  fp: { label: 'Front post (fpdc)', mark: 'vbar' },
  bp: { label: 'Back post (bpdc)', mark: 'vbar-dash' },
  blo: { label: 'Back loop (blo)', mark: 'hbar-top' },
  flo: { label: 'Front loop (flo)', mark: 'hbar-bot' },
  bobble: { label: 'Bobble', mark: 'dot' },
  popcorn: { label: 'Popcorn', mark: 'ring' },
  puff: { label: 'Puff stitch', mark: 'diamond' },
  short: { label: 'Short stitch (sc)', mark: 'minus' },
  tall: { label: 'Tall stitch (tr)', mark: 'plus' },
};

function esc(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmt(n: number): string {
  return Number(n.toFixed(2)).toString();
}

function colorForCell(grid: PixelGrid, cell: CellValue, C: PixelChartColors, ringIdx?: number): { fill: string; stroke: string; relief?: PixelStitchKind } {
  if (cell.kind === 'color') {
    const p = grid.palette.find((x) => x.key === cell.key);
    return { fill: p?.hex ?? '#cccccc', stroke: C.cellLine };
  }
  if (cell.kind === 'filet') {
    if (cell.filled) {
      let fill = C.filetFilled;
      if (grid.shape === 'round' && grid.ringColors && ringIdx !== undefined) {
        const key = grid.ringColors[ringIdx];
        const p = grid.palette.find((x) => x.key === key);
        if (p) fill = p.hex;
      }
      return { fill, stroke: C.cellLine };
    }
    return { fill: C.filetOpen, stroke: C.cellLine };
  }
  return { fill: C.relief[cell.stitch], stroke: C.cellLine, relief: cell.stitch };
}

function reliefMarkSvg(kind: PixelStitchKind, cx: number, cy: number, size: number, C: PixelChartColors): string {
  const m = RELIEF_META[kind].mark;
  if (!m) return '';
  const r = size * 0.28;
  const stroke = C.mark;
  switch (m) {
    case 'vbar': {
      // front post: a bold solid bar
      const h = size * 0.34;
      return `<line x1="${fmt(cx)}" y1="${fmt(cy - h)}" x2="${fmt(cx)}" y2="${fmt(cy + h)}" stroke="${stroke}" stroke-width="${fmt(Math.max(2, size * 0.2))}" stroke-linecap="round"/>`;
    }
    case 'vbar-dash': {
      // back post: an open bar (outline), as tall as the front-post bar and as easy to see
      const h = size * 0.34;
      const w = Math.max(3, size * 0.24);
      return `<rect x="${fmt(cx - w / 2)}" y="${fmt(cy - h)}" width="${fmt(w)}" height="${fmt(2 * h)}" rx="${fmt(w / 2)}" fill="none" stroke="${stroke}" stroke-width="${fmt(Math.max(1.3, size * 0.09))}"/>`;
    }
    case 'hbar-top':
      return `<line x1="${fmt(cx - r)}" y1="${fmt(cy - r * 0.55)}" x2="${fmt(cx + r)}" y2="${fmt(cy - r * 0.55)}" stroke="${stroke}" stroke-width="${fmt(Math.max(1.3, size * 0.12))}" stroke-linecap="round"/>`;
    case 'hbar-bot':
      return `<line x1="${fmt(cx - r)}" y1="${fmt(cy + r * 0.55)}" x2="${fmt(cx + r)}" y2="${fmt(cy + r * 0.55)}" stroke="${stroke}" stroke-width="${fmt(Math.max(1.3, size * 0.12))}" stroke-linecap="round"/>`;
    case 'dot':
      return `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r * 0.82)}" fill="${stroke}"/>`;
    case 'ring':
      return `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r * 0.85)}" fill="none" stroke="${stroke}" stroke-width="${fmt(Math.max(1.3, size * 0.12))}"/><circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(r * 0.3)}" fill="${stroke}"/>`;
    case 'diamond':
      return `<polygon points="${fmt(cx)},${fmt(cy - r)} ${fmt(cx + r * 0.8)},${fmt(cy)} ${fmt(cx)},${fmt(cy + r)} ${fmt(cx - r * 0.8)},${fmt(cy)}" fill="none" stroke="${stroke}" stroke-width="${fmt(Math.max(1.2, size * 0.11))}"/>`;
    case 'minus':
      return `<line x1="${fmt(cx - r * 0.7)}" y1="${fmt(cy)}" x2="${fmt(cx + r * 0.7)}" y2="${fmt(cy)}" stroke="${stroke}" stroke-width="${fmt(Math.max(1.2, size * 0.11))}" stroke-linecap="round"/>`;
    case 'plus':
      return `<path d="M${fmt(cx)} ${fmt(cy - r)}v${fmt(2 * r)}M${fmt(cx - r * 0.75)} ${fmt(cy)}h${fmt(1.5 * r)}" stroke="${stroke}" stroke-width="${fmt(Math.max(1.2, size * 0.11))}" stroke-linecap="round"/>`;
    default:
      return '';
  }
}

/** Black or white, whichever shows better on a yarn colour. */
function inkOn(hex: string): string {
  const v = parseInt(hex.replace('#', ''), 16) || 0;
  const [r, g, b] = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => { const x = c / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.18 ? '#1d1813' : '#ffffff';
}

/**
 * The mark of a mosaic drop-down dc: the chart sign of a dc, as long as the stitch. It stands in the
 * square where the dc is worked and runs down over the square below, which it covers.
 */
function dropMarkSvg(cx: number, top: number, bottom: number, size: number, hex: string): string {
  const w = Math.max(1.2, size * 0.1);
  const [y0, y1] = [top + 0.2 * size, bottom - 0.16 * size];
  const yb = top + 0.62 * size;
  return `<path class="px-drop" d="M${fmt(cx)} ${fmt(y0)}V${fmt(y1)}M${fmt(cx - 0.24 * size)} ${fmt(y0)}h${fmt(0.48 * size)}M${fmt(cx - 0.17 * size)} ${fmt(yb + 0.08 * size)}l${fmt(0.34 * size)} ${fmt(-0.16 * size)}" fill="none" stroke="${inkOn(hex)}" stroke-width="${fmt(w)}" stroke-linecap="round" opacity="0.85"/>`;
}

/** SVG annular-sector wedge path for round cell `(ringIdx, sectorIdx)` in standard chart coords. */
export function roundCellPath(
  cx: number,
  cy: number,
  rIn: number,
  rOut: number,
  a0: number,
  a1: number,
): string {
  // Angle 0 points right (3 o'clock), increasing counter-clockwise (SVG y goes down, so y = cy - r*sin(a))
  const large = a1 - a0 > Math.PI ? 1 : 0;
  const x0o = cx + rOut * Math.cos(a0);
  const y0o = cy - rOut * Math.sin(a0);
  const x1o = cx + rOut * Math.cos(a1);
  const y1o = cy - rOut * Math.sin(a1);
  if (rIn <= 0.01) {
    return `M${fmt(cx)} ${fmt(cy)} L${fmt(x0o)} ${fmt(y0o)} A${fmt(rOut)} ${fmt(rOut)} 0 ${large} 0 ${fmt(x1o)} ${fmt(y1o)} Z`;
  }
  const x1i = cx + rIn * Math.cos(a1);
  const y1i = cy - rIn * Math.sin(a1);
  const x0i = cx + rIn * Math.cos(a0);
  const y0i = cy - rIn * Math.sin(a0);
  return (
    `M${fmt(x0o)} ${fmt(y0o)} ` +
    `A${fmt(rOut)} ${fmt(rOut)} 0 ${large} 0 ${fmt(x1o)} ${fmt(y1o)} ` +
    `L${fmt(x1i)} ${fmt(y1i)} ` +
    `A${fmt(rIn)} ${fmt(rIn)} 0 ${large} 1 ${fmt(x0i)} ${fmt(y0i)} Z`
  );
}

/** Auto-detect a clean repeating horizontal period (2..W/2) on a rect grid for repeat markers. */
function detectRectRepeat(grid: RectGrid): [number, number] | undefined {
  const W = grid.width;
  if (grid.mosaic) {
    // the plain edge stitches stand outside the repeat, and the last repeat may stop early (for a mirrored edge)
    const n = W - 2;
    for (let p = 2; p <= Math.floor(n / 2); p++) {
      if (grid.cells.every((row) => row.every((c, i) => i < p + 1 || i > n || cellKey(c) === cellKey(row[i - p])))) return [n - p + 1, n];
    }
    return undefined;
  }
  if (W < 6) return undefined;
  for (let p = 2; p <= Math.floor(W / 2); p++) {
    if (W % p !== 0) continue;
    let ok = true;
    for (let r = 0; r < grid.height && ok; r++) {
      for (let c = p; c < W; c++) {
        const a = grid.cells[r][c];
        const b = grid.cells[r][c % p];
        if (JSON.stringify(a) !== JSON.stringify(b)) {
          ok = false;
          break;
        }
      }
    }
    if (ok) return [0, p - 1];
  }
  return undefined;
}

function buildLegendEntries(grid: PixelGrid, terms: 'US' | 'UK', C: PixelChartColors): { fill: string; label: string; relief?: PixelStitchKind; drop?: boolean }[] {
  if (grid.mode === 'color') {
    const used = new Set<string>();
    for (const row of grid.cells) {
      for (const c of row) if (c.kind === 'color') used.add(c.key);
    }
    const entries = grid.palette
      .filter((p) => used.has(p.key))
      .map((p): { fill: string; label: string; drop?: boolean } => ({ fill: p.hex, label: `${p.key}: ${p.name}` }));
    if (grid.shape === 'rect' && grid.mosaic && grid.cells.some((row, r) => row.some((_, c) => isDropStitch(grid, r, c)))) {
      entries.push({ fill: C.filetOpen, label: copyIn('Drop-down dc: covers the square below', terms), drop: true });
    }
    return entries;
  }
  if (grid.mode === 'filet') {
    const entries: { fill: string; label: string }[] = [
      { fill: C.filetFilled, label: copyIn(`Filled (${grid.baseStitch})`, terms) },
      { fill: C.filetOpen, label: copyIn('Open (ch space)', terms) },
    ];
    if (grid.shape === 'round' && grid.ringColors?.length) {
      const used = new Set(grid.ringColors);
      for (const p of grid.palette) {
        if (used.has(p.key)) entries.push({ fill: p.hex, label: `Ring ${p.key}: ${p.name}` });
      }
    }
    return entries;
  }
  const usedKinds = new Set<PixelStitchKind>();
  for (const row of grid.cells) {
    for (const c of row) if (c.kind === 'stitch') usedKinds.add(c.stitch);
  }
  return Array.from(usedKinds).map((k) => ({
    fill: C.relief[k],
    label: copyIn(RELIEF_META[k].label, terms),
    relief: k,
  }));
}

function renderLegendSvg(
  entries: { fill: string; label: string; relief?: PixelStitchKind; drop?: boolean }[],
  x0: number,
  y0: number,
  maxWidth: number,
  terms: 'US' | 'UK',
  C: PixelChartColors,
): { svg: string; height: number } {
  if (!entries.length) return { svg: '', height: 0 };
  // each column is wide enough for its longest label (about 6.2 px per character at 11 px) so labels never run into the next swatch
  const longest = Math.max(...entries.map((e) => e.label.length));
  const itemW = Math.min(Math.max(150, maxWidth), Math.max(105, 30 + longest * 6.2, Math.min(150, maxWidth / Math.min(entries.length, 4))));
  const cols = Math.max(1, Math.floor(maxWidth / itemW));
  const rowH = 22;
  const headH = 18;
  const parts: string[] = [`<g class="px-legend" font-family="system-ui, -apple-system, sans-serif" font-size="11" fill="${C.text}">`];
  // The legend names the pattern's stitches in the terms it is drawn with: say which
  parts.push(`<text class="px-legend__terms" x="${fmt(x0)}" y="${fmt(y0 + 11)}" font-weight="600">Key (${terms} terms)</text>`);
  entries.forEach((e, idx) => {
    const col = idx % cols;
    const row = Math.floor(idx / cols);
    const x = x0 + col * itemW;
    const y = y0 + headH + row * rowH;
    parts.push(`<rect x="${fmt(x)}" y="${fmt(y)}" width="14" height="14" rx="2" fill="${esc(e.fill)}" stroke="${C.swatchLine}" stroke-width="0.8"/>`);
    if (e.relief) parts.push(reliefMarkSvg(e.relief, x + 7, y + 7, 14, C));
    if (e.drop) parts.push(`<path d="M${fmt(x + 7)} ${fmt(y + 2.5)}v9M${fmt(x + 4)} ${fmt(y + 2.5)}h6M${fmt(x + 5)} ${fmt(y + 7)}l4 -2" fill="none" stroke="${C.mark}" stroke-width="1.4" stroke-linecap="round"/>`);
    parts.push(`<text x="${fmt(x + 20)}" y="${fmt(y + 11)}">${esc(e.label)}</text>`);
  });
  parts.push('</g>');
  const rows = Math.ceil(entries.length / cols);
  return { svg: parts.join('\n'), height: headH + rows * rowH + 8 };
}

/** Working-direction caption lines (seen from the right side, right-handed). */
function directionCaption(grid: PixelGrid): string[] {
  if (grid.shape === 'rect') {
    if (grid.mosaic) return ['Every row is a right-side row, worked the same way:', 'start at the right edge ←, cut the yarn at the left edge.'];
    if (grid.c2c) return ['Seen from the right side: Row 1 starts bottom-left.', 'Odd rows are worked ↖, even rows ↘.'];
    return ['Row 1 (RS) starts at the right edge.', 'Odd (RS) rows ← right to left, even (WS) →.'];
  }
  if (grid.mode === 'color' && (grid.leanRemedy ?? 'turn') === 'turn') {
    return ['Seen from the right side: odd rounds ↺ from the seam,', 'even rounds turned and worked ↻.'];
  }
  return ['Seen from the right side: rounds are worked ↺', '(counter-clockwise) from the seam.'];
}

function renderCaptionSvg(lines: string[], x0: number, y0: number, C: PixelChartColors): { svg: string; height: number } {
  const lineH = 13;
  const parts = [`<g class="px-direction" font-family="system-ui, -apple-system, sans-serif" font-size="10" fill="${C.textMuted}">`];
  lines.forEach((l, i) => parts.push(`<text x="${fmt(x0)}" y="${fmt(y0 + 10 + i * lineH)}">${esc(l)}</text>`));
  parts.push('</g>');
  return { svg: parts.join('\n'), height: lines.length * lineH + 4 };
}

function renderRectChartSvg(grid: RectGrid, opts: GridChartOptions): string {
  const showNums = opts.showNumbers ?? true;
  const showLegend = opts.showLegend ?? true;
  const terms = opts.terms ?? 'US';
  const aspect = (opts.trueAspect ?? true) && opts.params ? rectCellAspect(grid, opts.params) : 1;

  // Target nice cell pixel size so SVG stays crisp around ~360–560 px wide
  const baseCellH = Math.max(10, Math.min(26, Math.round(360 / Math.max(grid.width * aspect, grid.height))));
  const cellW = Math.max(8, baseCellH * aspect);
  const cellH = baseCellH;

  const padL = showNums ? 34 : 12;
  const padR = showNums ? 34 : 12;
  const padT = 24;
  const padB = showNums ? 28 : 12;

  const gridW = grid.width * cellW;
  const gridH = grid.height * cellH;
  const C = opts.colors ?? PIXEL_CHART_PRINT;
  const caption = renderCaptionSvg(directionCaption(grid), padL, padT + gridH + padB, C);
  const legendEntries = showLegend ? buildLegendEntries(grid, terms, C) : [];
  const legend = showLegend
    ? renderLegendSvg(legendEntries, padL, padT + gridH + padB + caption.height + 4, Math.max(240, gridW), terms, C)
    : { svg: '', height: 0 };

  const svgW = Math.max(290, padL + gridW + padR);
  const svgH = padT + gridH + padB + caption.height + legend.height + 6;
  const repeat = opts.repeatCols ?? detectRectRepeat(grid);

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fmt(svgW)} ${fmt(svgH)}" width="${Math.round(svgW)}" height="${Math.round(svgH)}" role="img">`,
    `<title>${esc(opts.title ?? grid.title ?? 'Rectangular pixel grid chart')}</title>`,
    `<rect class="px-bg" width="${fmt(svgW)}" height="${fmt(svgH)}" fill="${C.bg}"/>`,
    `<g class="px-cells">`,
  ];

  // Draw cells (row 0 = bottom, row height-1 = top)
  for (let r = 0; r < grid.height; r++) {
    const y = padT + (grid.height - 1 - r) * cellH;
    for (let c = 0; c < grid.width; c++) {
      const x = padL + c * cellW;
      const style = colorForCell(grid, grid.cells[r][c], C);
      parts.push(
        `<rect x="${fmt(x)}" y="${fmt(y)}" width="${fmt(cellW)}" height="${fmt(cellH)}" fill="${esc(style.fill)}" stroke="${esc(style.stroke)}" stroke-width="0.7"/>`,
      );
      if (style.relief) {
        parts.push(reliefMarkSvg(style.relief, x + cellW / 2, y + cellH / 2, Math.min(cellW, cellH), C));
      }
    }
  }
  parts.push('</g>');
  if (grid.mosaic) {
    parts.push('<g class="px-drops">');
    for (let r = 2; r < grid.height; r++) {
      const y = padT + (grid.height - 1 - r) * cellH;
      for (let c = 0; c < grid.width; c++) {
        if (isDropStitch(grid, r, c)) parts.push(dropMarkSvg(padL + (c + 0.5) * cellW, y, y + 2 * cellH, Math.min(cellW, cellH), colorForCell(grid, grid.cells[r - 1][c], C).fill));
      }
    }
    parts.push('</g>');
  }

  // Crisp 5-cell major gridlines
  parts.push(`<g class="px-major" stroke="${C.gridLine}" stroke-width="1.1" fill="none">`);
  parts.push(`<rect x="${fmt(padL)}" y="${fmt(padT)}" width="${fmt(gridW)}" height="${fmt(gridH)}"/>`);
  for (let c = 5; c < grid.width; c += 5) {
    const x = padL + (grid.mosaic ? grid.width - c : c) * cellW;
    parts.push(`<line x1="${fmt(x)}" y1="${fmt(padT)}" x2="${fmt(x)}" y2="${fmt(padT + gridH)}"/>`);
  }
  for (let r = 5; r < grid.height; r += 5) {
    const y = padT + (grid.height - r) * cellH;
    parts.push(`<line x1="${fmt(padL)}" y1="${fmt(y)}" x2="${fmt(padL + gridW)}" y2="${fmt(y)}"/>`);
  }
  parts.push('</g>');

  // Repeat bracket marker (top of chart)
  if (repeat && repeat[1] >= repeat[0] && repeat[1] < grid.width) {
    const rx0 = padL + repeat[0] * cellW;
    const rx1 = padL + (repeat[1] + 1) * cellW;
    const ry = padT - 6;
    parts.push(
      `<g class="px-repeat" stroke="${C.repeat}" stroke-width="1.6" fill="none">`,
      `<path d="M${fmt(rx0)} ${fmt(ry + 4)} V${fmt(ry)} H${fmt(rx1)} V${fmt(ry + 4)}"/>`,
      `<text x="${fmt((rx0 + rx1) / 2)}" y="${fmt(ry - 4)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" fill="${C.repeat}" stroke="none">repeat (${repeat[1] - repeat[0] + 1})</text>`,
      `</g>`,
    );
  }

  // Row and column numbers (matching the written pattern's exact row numbers for relief & C2C, E10)
  if (showNums) {
    parts.push(`<g class="px-nums" font-family="system-ui, -apple-system, sans-serif" font-size="10" fill="${C.textMuted}">`);
    if (grid.c2c) {
      // C2C diagonal row numbers 1..W+H-1 along bottom edge (cols 0..W-1 -> Rows 1..W)
      // and right edge (rows 1..H-1 -> Rows W+1..W+H-1)
      const colStep = grid.width > 25 ? 5 : grid.width > 12 ? 2 : 1;
      for (let c = 0; c < grid.width; c++) {
        const diagNum = c + 1;
        if (diagNum === 1 || diagNum === grid.width || diagNum % colStep === 0) {
          const x = padL + (c + 0.5) * cellW;
          parts.push(`<text x="${fmt(x)}" y="${fmt(padT + gridH + 15)}" text-anchor="middle">R${diagNum}</text>`);
        }
      }
      const rowStep = grid.height > 25 ? 5 : grid.height > 12 ? 2 : 1;
      for (let r = 1; r < grid.height; r++) {
        const diagNum = grid.width + r;
        if (r === grid.height - 1 || r % rowStep === 0) {
          const y = padT + (grid.height - 1 - r) * cellH + cellH * 0.68;
          parts.push(`<text x="${fmt(padL + gridW + 6)}" y="${fmt(y)}" text-anchor="start">R${diagNum}</text>`);
        }
      }
      // Row 1 starts in the bottom-left corner (seen from the right side, as c2c.ts lays tiles out)
      parts.push(`<text x="${fmt(padL - 6)}" y="${fmt(padT + (grid.height - 1) * cellH + cellH * 0.68)}" text-anchor="end">start</text>`);
    } else {
      const rowStep = grid.height > 28 ? 2 : 1; // from Row 1, so mosaic's odd rows
      const reliefRows = grid.mode === 'stitch' ? rectReliefRowMap(grid).visualToPatternRow : null;
      const twoRowsPerSquare =
        grid.mode === 'stitch' && (grid.reliefRowsPerCell ?? (grid.baseStitch === 'sc' ? 2 : 1)) === 2;
      for (let r = 0; r < grid.height; r += rowStep) {
        const rowNum = reliefRows ? reliefRows[r] : r + 1;
        // Bobble charts: each square is two rows (the bobble row and the plain row back), so the
        // label names both and the last square ends on the pattern's last row.
        const label = twoRowsPerSquare ? `${rowNum}-${rowNum + 1}` : `${rowNum}`;
        const y = padT + (grid.height - 1 - r) * cellH + cellH * 0.68;
        if (rowNum % 2 === 1 || grid.mosaic) {
          // Odd (RS) rows are worked right to left: the number marks the start, on the right edge
          parts.push(`<text x="${fmt(padL + gridW + 6)}" y="${fmt(y)}" text-anchor="start">${label}</text>`);
        } else {
          // Even (WS) rows are worked left to right as seen on the chart: number on the left edge
          parts.push(`<text x="${fmt(padL - 6)}" y="${fmt(y)}" text-anchor="end">${label}</text>`);
        }
      }
      const colStep = grid.width > 25 ? 5 : grid.width > 12 ? 2 : 1;
      for (let c = 0; c < grid.width; c++) {
        const colNum = c + 1;
        if (grid.mosaic && colNum !== grid.width && grid.width - colNum < colStep / 2) continue;
        if (colNum === 1 || colNum === grid.width || colNum % colStep === 0) {
          // mosaic: stitch 1 is at the right edge, where every row starts
          const x = padL + ((grid.mosaic ? grid.width - 1 - c : c) + 0.5) * cellW;
          parts.push(`<text x="${fmt(x)}" y="${fmt(padT + gridH + 15)}" text-anchor="middle">${colNum}</text>`);
        }
      }
    }
    parts.push('</g>');
  }

  parts.push(caption.svg);
  if (legend.svg) parts.push(legend.svg);
  parts.push('</svg>');
  return parts.join('\n');
}

function renderRoundChartSvg(grid: RoundGrid, opts: GridChartOptions): string {
  const showNums = opts.showNumbers ?? true;
  const showLegend = opts.showLegend ?? true;
  const terms = opts.terms ?? 'US';
  const maxRmm = grid.plan[grid.plan.length - 1]?.radiusMm || 1;
  const outerPx = 190;
  const scale = outerPx / maxRmm;
  const pad = 34;
  const cx = outerPx + pad;
  const cy = outerPx + pad;
  const chartSize = 2 * (outerPx + pad);

  const C = opts.colors ?? PIXEL_CHART_PRINT;
  const caption = renderCaptionSvg(directionCaption(grid), 18, chartSize, C);
  const legendEntries = showLegend ? buildLegendEntries(grid, terms, C) : [];
  const legend = showLegend
    ? renderLegendSvg(legendEntries, 18, chartSize + caption.height + 4, chartSize - 36, terms, C)
    : { svg: '', height: 0 };

  const svgW = chartSize;
  const svgH = chartSize + caption.height + legend.height + 6;
  const outerS = grid.plan[grid.plan.length - 1]?.sectors ?? 1;
  const seamSpoke = normalizeSeamSpoke(grid.plan, grid.seamSpoke);
  const seamAngle = (seamSpoke / outerS) * 2 * Math.PI;
  const symOrder = opts.symmetryOrder ?? grid.symmetryOrder;

  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${fmt(svgW)} ${fmt(svgH)}" width="${Math.round(svgW)}" height="${Math.round(svgH)}" role="img">`,
    `<title>${esc(opts.title ?? grid.title ?? 'Round pixel grid chart')}</title>`,
    `<rect class="px-bg" width="${fmt(svgW)}" height="${fmt(svgH)}" fill="${C.bg}"/>`,
    `<g class="px-round-cells">`,
  ];

  // Draw each ring's annular sectors
  for (let r = 0; r < grid.rings; r++) {
    const p = grid.plan[r];
    const rIn = p.innerRadiusMm * scale;
    const rOut = p.radiusMm * scale;
    const dTheta = (2 * Math.PI) / p.sectors;

    for (let s = 0; s < p.sectors; s++) {
      const a0 = s * dTheta;
      const a1 = (s + 1) * dTheta;
      const style = colorForCell(grid, grid.cells[r][s], C, r);
      const d = roundCellPath(cx, cy, rIn, rOut, a0, a1);
      parts.push(`<path d="${d}" fill="${esc(style.fill)}" stroke="${esc(style.stroke)}" stroke-width="0.75"/>`);
      if (style.relief) {
        const midR = 0.5 * (rIn + rOut);
        const midA = 0.5 * (a0 + a1);
        const mx = cx + midR * Math.cos(midA);
        const my = cy - midR * Math.sin(midA);
        const arcW = midR * dTheta;
        parts.push(reliefMarkSvg(style.relief, mx, my, Math.min(rOut - rIn, arcW) * 0.9, C));
      }
    }
  }
  parts.push('</g>');

  // Highlight ring boundaries where spokes double (radial filet)
  parts.push('<g class="px-rings" fill="none">');
  for (let r = 0; r < grid.rings; r++) {
    const p = grid.plan[r];
    if (p.splitFromPrev) {
      parts.push(
        `<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(p.innerRadiusMm * scale)}" stroke="${C.ringLine}" stroke-width="1.2"/>`,
      );
    }
  }
  parts.push(`<circle cx="${fmt(cx)}" cy="${fmt(cy)}" r="${fmt(outerPx)}" stroke="${C.ringLine}" stroke-width="1.3"/>`);
  parts.push('</g>');

  // Repeat sector marker (symmetry wedge)
  if (symOrder && symOrder >= 2 && symOrder <= outerS) {
    const repA0 = seamAngle;
    const repA1 = seamAngle + (2 * Math.PI) / symOrder;
    const x1 = cx + (outerPx + 10) * Math.cos(repA1);
    const y1 = cy - (outerPx + 10) * Math.sin(repA1);
    const midA = 0.5 * (repA0 + repA1);
    const lx = cx + (outerPx + 18) * Math.cos(midA);
    const ly = cy - (outerPx + 18) * Math.sin(midA);
    parts.push(
      `<g class="px-repeat-wedge">`,
      `<line x1="${fmt(cx)}" y1="${fmt(cy)}" x2="${fmt(x1)}" y2="${fmt(y1)}" stroke="${C.wedge}" stroke-width="1.8" stroke-dasharray="5 3"/>`,
      `<text x="${fmt(lx)}" y="${fmt(ly + 3)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="${C.wedge}">one repeat</text>`,
      `</g>`,
    );
  }

  // Seam ray marker (at seamAngle)
  {
    const sx = cx + (outerPx + 12) * Math.cos(seamAngle);
    const sy = cy - (outerPx + 12) * Math.sin(seamAngle);
    const tx = cx + (outerPx + 22) * Math.cos(seamAngle);
    const ty = cy - (outerPx + 22) * Math.sin(seamAngle);
    parts.push(
      `<g class="px-seam">`,
      `<line x1="${fmt(cx)}" y1="${fmt(cy)}" x2="${fmt(sx)}" y2="${fmt(sy)}" stroke="${C.seam}" stroke-width="2" stroke-dasharray="4 3"/>`,
      `<text x="${fmt(tx)}" y="${fmt(ty + 3)}" text-anchor="middle" font-family="system-ui, sans-serif" font-size="10" font-weight="600" fill="${C.seam}">seam</text>`,
      `</g>`,
    );
  }

  // Round numbers along a clean axis slightly offset from the seam
  if (showNums) {
    const numAngle = seamAngle - 0.14;
    const step = grid.rings > 14 ? 2 : 1;
    parts.push(`<g class="px-round-nums" font-family="system-ui, sans-serif" font-size="9.5" fill="${C.text}">`);
    for (let r = 0; r < grid.rings; r += step) {
      const p = grid.plan[r];
      const midR = 0.5 * (p.innerRadiusMm + p.radiusMm) * scale;
      const nx = cx + midR * Math.cos(numAngle);
      const ny = cy - midR * Math.sin(numAngle);
      parts.push(
        `<circle cx="${fmt(nx)}" cy="${fmt(ny)}" r="6.5" fill="${C.badge}" fill-opacity="0.85" stroke="${C.badgeLine}" stroke-width="0.6"/>`,
        `<text x="${fmt(nx)}" y="${fmt(ny + 3.2)}" text-anchor="middle">${p.ring}</text>`,
      );
    }
    parts.push('</g>');
  }

  parts.push(caption.svg);
  if (legend.svg) parts.push(legend.svg);
  parts.push('</svg>');
  return parts.join('\n');
}

/** Render any rectangular or round pixel grid as a standalone SVG grid chart. */
export function pixelChartToSvg(grid: PixelGrid, opts: GridChartOptions = {}): string {
  return grid.shape === 'rect' ? renderRectChartSvg(grid, opts) : renderRoundChartSvg(grid, opts);
}
