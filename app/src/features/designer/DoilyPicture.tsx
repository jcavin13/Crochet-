/** The doily as the page shows it: its own chart, whole and still, in the place the shell gives it; and the small charts on the cards. */
import { useEffect, useMemo, useRef, useState } from 'react';
import { compilePattern } from '@/app/coreApi';
import { bandPath, chartToSvg, DEFAULT_COLORS, layoutChart, type ChartColors, type ChartLayout } from '@/core/chart';
import type { Pattern } from '@/core/graph';
import { paramsFor, type ParamSet } from '@/core/params';
import { getChartLayout, MAX_CHART_NODES } from '@/features/chart/ChartView';
import { readChartColors } from '@/features/chart/export';

/** A line of the chart is at least this part of its width: at the size of a card it would be thinner than a dot of the screen. */
const THIN = { piece: 1 / 420, card: 1 / 190 };
/** The chart without its key, its numbers and its colours for flatness, on nothing. */
export function plainChart(layout: ChartLayout, colors: ChartColors, thin: number): string {
  const svg = chartToSvg(layout, { legend: false, showLabels: false, showFlatness: false, scale: 6, colors: { ...colors, bg: 'none' } });
  const w = Number(/viewBox="[-\d.]+ [-\d.]+ ([\d.]+)/.exec(svg)?.[1] ?? 0) * thin;
  return w > 0.065 ? svg.replace('stroke-width:0.065', `stroke-width:${Math.min(w, 0.2).toFixed(3)}`) : svg;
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

/** `round`: the one that is being looked at among the settings, tinted. */
export function DoilyPicture({ pattern, params, label, round }: { pattern: Pattern; params: ParamSet; label: string; round?: number }) {
  const scheme = useScheme();
  const layout = useMemo(() => { try { return pattern.graph.nodes.length > MAX_CHART_NODES ? null : getChartLayout(pattern, params); } catch { return null; } }, [pattern, params]);
  const svg = useMemo(() => (layout ? plainChart(layout, readChartColors(), THIN.piece) : ''), [layout, scheme]); // eslint-disable-line react-hooks/exhaustive-deps
  const src = useMemo(() => uri(svg), [svg]), at = round === undefined ? undefined : layout?.rounds[round];
  if (!layout) return <p className="dl-stage__none ds-small">This doily has too many stitches to draw here. Its pattern is under “Pattern”.</p>;
  return (<>
    <img src={src} alt={label} decoding="async" />
    {at && at.first >= 0 && <svg className="dl-stage__round" viewBox={/viewBox="([^"]+)"/.exec(svg)?.[1]} aria-hidden="true"><path d={bandPath(layout, at.index)} fillRule="evenodd" /></svg>}
  </>);
}

/** The same in black, for paper. */
export function printPicture(pattern: Pattern, params: ParamSet): string {
  try { const ink = '#000000'; return uri(plainChart(getChartLayout(pattern, params), { ...DEFAULT_COLORS, ink, alt: ink, band: 'none' }, THIN.piece)); } catch { return ''; }
}

/* ---- on the cards ---- */
interface Wish { wanted: () => boolean; draw: () => void }
const drawn = new Map<string, string | null>(), queue: Wish[] = [];
let busy = false;
/** One after the other, the last that came into sight first, each when the page has nothing else to do: a hundred of them take a few seconds together. */
function next() {
  let w = queue.pop(); while (w && !w.wanted()) w = queue.pop();
  busy = !!w; if (!w) return;
  const run = () => { if (w.wanted()) w.draw(); next(); }, idle = (window as unknown as { requestIdleCallback?: (f: () => void, o?: { timeout: number }) => number }).requestIdleCallback;
  if (idle) idle(run, { timeout: 400 }); else setTimeout(run, 0);
}
/** The small chart of a premade design, drawn from its own text once its card is in sight. */
export function CardChart({ id, text }: { id: string; text: string | undefined }) {
  const [src, setSrc] = useState(() => drawn.get(id)), at = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (src !== undefined || !text || !at.current || typeof IntersectionObserver === 'undefined') return undefined;
    let on = true;
    const draw = () => {
      if (!drawn.has(id)) {
        let s: string | null = null;
        // (always on paper, like the charts on the other cards of the app)
        try { const p = compilePattern(text).pattern; if (p) s = uri(plainChart(layoutChart(p.graph, paramsFor(p)), DEFAULT_COLORS, THIN.card)); } catch { /* no picture, then */ }
        drawn.set(id, s);
      }
      setSrc(drawn.get(id));
    };
    const seen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { seen.disconnect(); queue.push({ wanted: () => on, draw }); if (!busy) next(); } }, { rootMargin: '120px' });
    seen.observe(at.current);
    return () => { on = false; seen.disconnect(); };
  }, [id, text, src]);
  return <span ref={at} className="dl-card">{src && <img src={src} alt="" />}</span>;
}
