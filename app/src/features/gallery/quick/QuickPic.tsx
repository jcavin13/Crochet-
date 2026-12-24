/** The quick drawing of a pattern on a card (shape.ts; a shawl as its designer draws it), or its small symbol chart where that shows more. Worked out when the card is in sight and the page is idle, once. */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { compilePattern } from '@/app/coreApi';
import { planShawlChart } from '@/core/chart/shawl';
import type { Pattern } from '@/core/graph';
import { paramsFor, stitchParam } from '@/core/params';
import { sketchOf, sketchSvg } from '@/core/shawl/sketch';
import type { PatternRecord } from '@/store/types';
import { chartImage } from '../vintage/shared';
import { quickShape, type Quick } from './shape';

/** Over about this many stitches a small chart is a grey disc, and takes a while to draw. */
const CHARTED = 1600;
type Got = { chart: string } | { shawl: string } | { quick: Quick; colors: Map<string, string> } | null;
const kept = new Map<string, Got>();

/** A shawl on a card is so small that its yarn at its true width is thinner than a dot of the screen, and its colours turn grey. */
const THICK = 1.9;
/** A shawl, saved from its designer, pasted or typed: every stitch in its yarn, where it lies pinned out. */
export function shawlImage(p: Pattern): string | undefined {
  const params = paramsFor(p), layout = planShawlChart(p.graph, params);
  if (!layout) return undefined;
  const s = sketchOf({ pattern: p, layout }, THICK * stitchParam(params, 'sc').width), hex = new Map((p.meta.palette ?? []).map((c) => [c.key, c.hex])), first = [...hex.values()].find(Boolean) ?? PLAIN;
  return `data:image/svg+xml,${encodeURIComponent(sketchSvg(s, Object.fromEntries(s.inks.map((q) => [q.mark, hex.get(q.mark) ?? first]))))}`;
}

function work(r: PatternRecord): Got {
  const p = r.graph ?? compilePattern(r.text).pattern;
  if (!p) return null;
  const shawl = shawlImage(p);
  if (shawl) return { shawl };
  const q = quickShape(p), colors = new Map((p.meta.palette ?? []).flatMap((c) => (c.hex ? [[c.key, c.hex] as const] : [])));
  // a mandala is its colours: rings of yarn say more than a chart in black
  if (q?.kind === 'side' || (q && (p.graph.nodes.length > CHARTED || (r.design?.generator === 'mandala' && colors.size > 1)))) return { quick: q, colors };
  const chart = !r.graph && p.graph.nodes.length <= 2 * CHARTED ? chartImage(r.text) : undefined;
  return chart ? { chart } : q ? { quick: q, colors } : null;
}

export function QuickPic({ r, fallback }: { r: PatternRecord; fallback: ReactNode }) {
  const key = `${r.id}:${r.updatedAt}`, [got, setGot] = useState<Got | undefined>(() => kept.get(key)), at = useRef<HTMLSpanElement>(null);
  useEffect(() => {
    if (kept.has(key)) { setGot(kept.get(key)); return; }
    let on = true, seen: IntersectionObserver | undefined;
    const run = () => { if (!on) return; let g: Got = null; try { g = work(r); } catch { /* the rosette, then */ } kept.set(key, g); setGot(g); };
    const soon = () => { const ric = (window as unknown as { requestIdleCallback?: (f: () => void) => number }).requestIdleCallback; if (ric) ric(run); else setTimeout(run, 0); };
    if (typeof IntersectionObserver === 'undefined' || !at.current) soon();
    else { seen = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { seen!.disconnect(); soon(); } }, { rootMargin: '200px' }); seen.observe(at.current); }
    return () => { on = false; seen?.disconnect(); };
  }, [key]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <span ref={at} className="pic-quick" data-kind={got ? ('chart' in got ? 'chart' : 'shawl' in got ? 'shawl' : got.quick.kind) : got === null ? 'none' : 'wait'}>
      {got === null ? fallback : got && ('chart' in got || 'shawl' in got ? <img src={'chart' in got ? got.chart : got.shawl} alt="" /> : <QuickDrawing q={got.quick} colors={got.colors} />)}
    </span>
  );
}

/** Yarn for a pattern that names no colour. */
const PLAIN = '#b9ac98';
export function QuickDrawing({ q, colors }: { q: Quick; colors: Map<string, string> }) {
  const id = useId().replace(/[^\w-]/g, ''), [x, y, w, h] = q.box, m = Math.max(w, h) * 0.08, first = [...colors.values()][0] ?? PLAIN, fill = (c?: string) => (c && colors.get(c)) || first;
  return (
    <svg viewBox={`${x - m} ${y - m} ${w + 2 * m} ${h + 2 * m}`} preserveAspectRatio="xMidYMid meet" aria-hidden="true">
      {q.kind === 'side' && <defs><linearGradient id={id}><stop offset="0" stopColor="#1a1410" stopOpacity="0.34" /><stop offset="0.22" stopColor="#1a1410" stopOpacity="0.08" /><stop offset="0.42" stopColor="#fff" stopOpacity="0.14" /><stop offset="0.72" stopColor="#1a1410" stopOpacity="0.05" /><stop offset="1" stopColor="#1a1410" stopOpacity="0.4" /></linearGradient></defs>}
      {q.bands.map((b, i) => <g key={i}><path d={b.d} fill={fill(b.color)} />{q.kind === 'side' && <path d={b.d} fill={`url(#${id})`} />}</g>)}
      <path d={q.lines} fill="none" stroke="#1a1410" strokeOpacity={q.kind === 'side' ? 0.2 : 0.14} strokeWidth={Math.max(w, h) / 260} />
      {q.mouth && <path d={q.mouth} fill="#1a1410" fillOpacity="0.45" />}
    </svg>
  );
}
