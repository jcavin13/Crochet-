// Shared bits of the Vintage collection and the Techniques view: the catalogue hook, a lazily
// rendered chart thumbnail (cached per pattern), and a technique's drawn example.
import { memo, useEffect, useRef, useState } from 'react';
import { compilePattern } from '@/app/coreApi';
import { paramsFor } from '@/core/params';
import { assemblyToSvg, chartToSvg, layoutChart, layoutProject } from '@/core/chart';
import { loadCatalogue } from '@/core/mine/load';
import type { Catalogue, CatTechnique } from '@/core/mine/catalogue';
import { RoundGlyph } from '@/features/designer/Thumbs';
import '@/features/designer/designer.css';

export function useCatalogue(): Catalogue | null {
  const [cat, setCat] = useState<Catalogue | null>(null);
  useEffect(() => { let live = true; void loadCatalogue().then((c) => { if (live) setCat(c); }); return () => { live = false; }; }, []);
  return cat;
}

const thumbs = new Map<string, string>();

/** SVG chart of a pattern as an image (layout + symbols, no labels or legend); assembled for projects. */
export function chartImage(text: string): string | undefined {
  const c = compilePattern(text);
  const p = c.pattern;
  if (!p) return undefined;
  const params = paramsFor(p);
  const svg = p.graph.pieces?.length
    ? assemblyToSvg(layoutProject(p.graph, params), { legend: false, showLabels: false, showNames: false, showFlatness: false, scale: 6, mono: true })
    : chartToSvg(layoutChart(p.graph, params), { legend: false, showLabels: false, showFlatness: false, scale: 6, mono: true });
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

/** Chart thumbnail rendered when it scrolls into view (and kept for the session). */
export const ChartThumb = memo(function ChartThumb({ id, text, size = 120, label }: { id: string; text: string; size?: number; label: string }) {
  const ref = useRef<HTMLDivElement>(null);
  const [src, setSrc] = useState<string | undefined>(() => thumbs.get(id));
  useEffect(() => {
    if (src || !ref.current) return;
    const el = ref.current;
    let done = false;
    const render = () => {
      if (done) return;
      done = true;
      // let the page paint first; one chart per idle slot
      const run = () => { const s = chartImage(text); if (s) { thumbs.set(id, s); setSrc(s); } };
      const ric = (window as unknown as { requestIdleCallback?: (cb: () => void) => number }).requestIdleCallback;
      if (ric) ric(run); else setTimeout(run, 0);
    };
    if (typeof IntersectionObserver === 'undefined') { render(); return; }
    const io = new IntersectionObserver((es) => { if (es.some((e) => e.isIntersecting)) { io.disconnect(); render(); } }, { rootMargin: '300px' });
    io.observe(el);
    return () => io.disconnect();
  }, [id, text, src]);
  return (
    <div ref={ref} className="vin-thumb" style={{ width: size, height: size }}>
      {src ? <img src={src} alt={`Chart of ${label}`} width={size} height={size} /> : <span className="vin-thumb__wait" aria-hidden="true" />}
    </div>
  );
});

/** A technique's repeat drawn as a wedge (stitches as strokes, chain loops as arcs), with picots noted. */
export function TechniqueGlyph({ t, size = 72 }: { t: CatTechnique; size?: number }) {
  return (
    <span className="vin-glyph" title={t.example.words}>
      <RoundGlyph entries={t.example.entries} repeats={t.example.repeats} size={size} />
      {t.example.picots > 0 && <span className="vin-glyph__p" aria-hidden="true">{'•'.repeat(Math.min(4, t.example.picots))}</span>}
    </span>
  );
}

export const STATUS_WORDS = {
  yes: 'In the designer',
  partly: 'Partly in the designer',
  layer: 'New vintage layer',
  no: 'Not in the designer yet',
} as const;

/** "Beeton's Book of Needlework" → "Beeton" style short book names for chips. */
export function shortBook(book?: string): string {
  if (!book) return 'Other';
  if (/beeton/i.test(book)) return 'Beeton';
  if (/priscilla/i.test(book)) return 'Priscilla';
  if (/lambert/i.test(book)) return 'Lambert';
  if (/kerzman/i.test(book)) return 'Kerzman';
  if (/dillmont/i.test(book)) return 'Dillmont';
  return book.split(/[,(]/)[0].trim().split(' ').slice(0, 3).join(' ');
}
