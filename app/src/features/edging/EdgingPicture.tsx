/** The edging as the page shows it: the chart of a few repeats, whole and still, the side one sews on below; and the same on the cards. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { chartToSvg, DEFAULT_COLORS, layoutChart, type ChartColors, type ChartLayout } from '@/core/chart';
import { generateEdging, type EdgingResult, type EdgingSpec } from '@/core/edging';
import type { ParamSet } from '@/core/params';
import { getChartLayout } from '@/features/chart/ChartView';
import { readChartColors } from '@/features/chart/export';
import { swatchOf } from './swatch';

/** A line is at least this part of the picture's longer side: at the size of a card it would be thinner than a dot of the screen. */
const THIN = { piece: 1 / 420, card: 1 / 170 };
/** What chartToSvg leaves free round the chart, and what is left of it here. */
const FREE = 0.8, KEPT = 0.35;

/** Where the rows with these numbers stand, as a band across the strip (a frame has its rows on four sides: none). */
function band(layout: ChartLayout, rows: readonly number[], x: number, w: number): string {
  if (!rows.length) return '';
  const wanted = new Set(rows.map((n) => n - 1)), span = new Map<number, [number, number]>();
  for (const n of layout.nodes) if (wanted.has(n.round)) { const ys = [n.y, n.cy, ...n.legs.map((l) => l.y)], s = span.get(n.round) ?? [Infinity, -Infinity]; span.set(n.round, [Math.min(s[0], ...ys), Math.max(s[1], ...ys)]); }
  return [...span.values()].map(([a, b]) => `<rect x="${x}" y="${(a - 0.12).toFixed(2)}" width="${w}" height="${(b - a + 0.24).toFixed(2)}" fill="var-row"/>`).join('');
}
/** The chart without its key, its numbers and its colours, on nothing. `across`: an edging of short rows is turned, so that it lies along the cloth like the others. */
export function stripChart(layout: ChartLayout, colors: ChartColors, thin: number, { across, rows = [], tint = '#a5432f' }: { across?: boolean; rows?: readonly number[]; tint?: string } = {}): string {
  const svg = chartToSvg(layout, { legend: false, showLabels: false, showFlatness: false, scale: 6, colors: { ...colors, bg: 'none' } });
  const cut = FREE - KEPT, [x, y, w, h] = /viewBox="([^"]+)"/.exec(svg)![1].split(' ').map(Number).map((v, i) => v + (i < 2 ? cut : -2 * cut));
  const [vx, vy, vw, vh] = across ? [y, -(x + w), h, w] : [x, y, w, h], line = Math.max(vw, vh) * thin;
  const inside = band(layout, rows, x, w).replace(/fill="var-row"/g, `fill="${tint}" fill-opacity="0.2"`) + svg.slice(svg.indexOf('>') + 1, svg.lastIndexOf('</svg>'));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${[vx, vy, vw, vh].map((v) => v.toFixed(3)).join(' ')}" width="${Math.round(vw * 6)}" height="${Math.round(vh * 6)}">${across ? `<g transform="rotate(-90)">${inside}</g>` : inside}</svg>`
    .replace('stroke-width:0.065', `stroke-width:${Math.min(Math.max(line, 0.065), 0.2).toFixed(3)}`);
}
const uri = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;

/** Counts up when the page turns light or dark: a picture has no styles of the page, so it is made anew. */
function useScheme(): number {
  const [n, setN] = useState(0);
  useEffect(() => {
    const on = () => setN((x) => x + 1), mq = window.matchMedia?.('(prefers-color-scheme: dark)'), seen = new MutationObserver(on);
    seen.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] }); mq?.addEventListener?.('change', on);
    return () => { seen.disconnect(); mq?.removeEventListener?.('change', on); };
  }, []);
  return n;
}
const accent = () => (typeof document === 'undefined' ? '' : getComputedStyle(document.documentElement).getPropertyValue('--accent').trim()) || '#a5432f';

/** `rows`: those that are being looked at among the settings, tinted. */
export function EdgingPicture({ swatch, params, label, rows }: { swatch: EdgingResult; params: ParamSet; label: string; rows?: readonly number[] }) {
  const scheme = useScheme(), { pattern, spec } = swatch, key = rows?.join() ?? '';
  const layout = useMemo(() => { try { return pattern ? getChartLayout(pattern, params) : null; } catch { return null; } }, [pattern, params]);
  const src = useMemo(() => (layout ? uri(stripChart(layout, readChartColors(), THIN.piece, { across: !!spec.crosswise, rows: key && !swatch.stats.sides ? key.split(',').map(Number) : [], tint: accent() })) : ''), [layout, spec.crosswise, swatch.stats.sides, key, scheme]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!layout) return <p className="ds-small">There is no chart to show for these rows. What is wrong stands below.</p>;
  return <img src={src} alt={label} decoding="async" />;
}
/** The same in black, for paper. */
export function printPicture({ pattern, spec }: EdgingResult, params: ParamSet): string {
  try { const ink = '#000000'; return pattern ? uri(stripChart(getChartLayout(pattern, params), { ...DEFAULT_COLORS, ink, alt: ink, band: 'none' }, THIN.piece, { across: !!spec.crosswise })) : ''; } catch { return ''; }
}

/* ---- on the cards ---- */
interface Wish { wanted: () => boolean; draw: () => void }
const drawn = new Map<string, string | null>(), queue: Wish[] = [];
let busy = false;
/** One after the other, the last that came into sight first, each when the page has nothing else to do. */
function next() {
  let w = queue.pop(); while (w && !w.wanted()) w = queue.pop();
  busy = !!w; if (!w) return;
  const run = () => { if (w.wanted()) w.draw(); next(); }, idle = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(run, { timeout: 400 }); else setTimeout(run, 0);
}
/** The small chart of a premade design, drawn once its card is in sight, always on paper. */
export function CardChart({ id, spec, params }: { id: string; spec: EdgingSpec; params: ParamSet }) {
  const [src, setSrc] = useState(() => drawn.get(id)), at = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (src !== undefined || !at.current || typeof IntersectionObserver === 'undefined') return undefined;
    let on = true;
    const draw = () => {
      if (!drawn.has(id)) {
        let s: string | null = null;
        try { const r = swatchOf(spec, generateEdging(spec, params, { yarnPerRepeat: false }).stats, params); if (r.pattern) s = uri(stripChart(layoutChart(r.pattern.graph, params), DEFAULT_COLORS, THIN.card, { across: !!spec.crosswise })); } catch { /* no picture, then */ }
        drawn.set(id, s);
      }
      setSrc(drawn.get(id));
    };
    const seen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { seen.disconnect(); queue.push({ wanted: () => on, draw }); if (!busy) next(); } }, { rootMargin: '120px' });
    seen.observe(at.current);
    return () => { on = false; seen.disconnect(); };
  }, [id, spec, params, src]);
  return <span ref={at} className="eg-card">{src && <img src={src} alt="" />}</span>;
}
