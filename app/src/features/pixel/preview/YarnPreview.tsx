/**
 * The design as crocheted fabric, in true stitch proportions, redrawn while painting.
 * On a wide screen it stands beside the grid; on a phone it opens under the grid.
 */
import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { Pattern } from '@/core/graph';
import type { ParamSet } from '@/core/params';
import type { PixelGrid, RoundRingPlan } from '@/core/pixel';
import { categoryKey, diameterFor } from '@/core/yarn';
import { SQUEEZE } from '@/features/sim/yarnFrames';
import { usePersistentState } from '@/store';
import { Button, Card } from '@/ui';
import { yarnLayout } from './layout';
import { PREVIEW_IS_A_DRAWING, previewLimits, previewPoints } from './notes';
import { YarnPainter } from './painter';
import './yarnPreview.css';

/** The yarn of a design without colours: the same plain yarn as in the 3D view, light and dark. */
const PLAIN = { light: '#8cb0c7', dark: '#deccb3' };
const WIDE = '(min-width: 900px)';
/** Most pixels the drawing may take. */
const MAX_PIXELS = 3_000_000;

export interface YarnPreviewProps {
  grid: PixelGrid;
  params: ParamSet;
  pattern?: Pattern;
  effectivePlan?: readonly RoundRingPlan[];
  /** `side`: in the column beside the grid, on wide screens. `under`: under the grid, on small ones. */
  place: 'side' | 'under';
  /** `under` only: the buttons of the open tool. They stay next to the drawing, over the yarn view. */
  children?: ReactNode;
}

function useMedia(query: string, before: boolean): boolean {
  const [v, setV] = useState(() => (typeof window === 'undefined' ? before : window.matchMedia?.(query).matches ?? before));
  useEffect(() => {
    const m = window.matchMedia?.(query);
    if (!m) return;
    const on = () => setV(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, [query]);
  return v;
}

/** Whether the page is shown dark, by the app's own switch or the device's. */
function useDark(): boolean {
  const device = useMedia('(prefers-color-scheme: dark)', false);
  const [theme, setTheme] = useState<string | undefined>(() => (typeof document === 'undefined' ? undefined : document.documentElement.dataset.theme));
  useEffect(() => {
    const root = document.documentElement;
    const seen = new MutationObserver(() => setTheme(root.dataset.theme));
    seen.observe(root, { attributes: true, attributeFilter: ['data-theme'] });
    return () => seen.disconnect();
  }, []);
  return theme ? theme === 'dark' : device;
}

type OpenViews = { side?: boolean; under?: boolean };

/** The stored open / closed settings; anything unknown counts as not set. */
export function readOpenViews(v: unknown): OpenViews {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const flag = (x: unknown) => (typeof x === 'boolean' ? x : undefined);
  return { side: flag(o.side), under: flag(o.under) };
}

export function YarnPreview(props: YarnPreviewProps) {
  const { place, children } = props;
  const wide = useMedia(WIDE, true);
  const [open, setOpen] = usePersistentState<OpenViews>('pixel:yarn-view', {});
  if (wide !== (place === 'side')) return children ?? null;
  const shown = readOpenViews(open)[place] ?? place === 'side';
  const toggle = () => setOpen((o) => ({ ...readOpenViews(o), [place]: !shown }));
  const button = (
    <Button size="sm" variant={place === 'side' ? 'ghost' : undefined} icon="hook" aria-expanded={shown} onClick={toggle}>
      {shown ? 'Hide yarn view' : 'Show in yarn'}
    </Button>
  );
  if (place === 'under') {
    return (
      <>
        <div className="px-yarnview__open">{button}</div>
        {children}
        {shown && <div className="px-yarnview px-yarnview--under"><Fabric {...props} /></div>}
      </>
    );
  }
  return (
    <Card className="px-canvas-card px-yarnview">
      <div className="px-toolbar">
        <strong>In yarn</strong>
        <span className="px-toolbar__spacer" />
        {button}
      </div>
      {shown && <Fabric {...props} />}
    </Card>
  );
}

function Fabric({ grid, params, pattern, effectivePlan }: YarnPreviewProps) {
  const dark = useDark();
  const stage = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [width, setWidth] = useState(0);
  const painter = useMemo(() => new YarnPainter(0.5 * SQUEEZE * diameterFor(categoryKey(params.yarn_weight))), [params]);
  const layout = useMemo(
    () => yarnLayout({ grid, params, pattern, effectivePlan, plain: dark ? PLAIN.dark : PLAIN.light }),
    [grid, params, pattern, effectivePlan, dark],
  );

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => setWidth(el.clientWidth);
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    // one drawing per frame, however fast the strokes come in
    const frame = requestAnimationFrame(() => {
      const el = canvas.current;
      if (!el || !width) return;
      const t0 = performance.now();
      const w = layout.x1 - layout.x0;
      const h = layout.y1 - layout.y0;
      const tall = Math.min(560, 0.62 * window.innerHeight);
      const css = Math.min(width / w, tall / h);
      const scale = Math.min(css * Math.min(3, window.devicePixelRatio || 1), Math.sqrt(MAX_PIXELS / (w * h)));
      const { drawn } = painter.paint(el, layout, scale);
      el.style.width = `${(w * css).toFixed(1)}px`;
      el.style.height = `${(h * css).toFixed(1)}px`;
      el.dataset.drawn = String(drawn);
      el.dataset.ms = (performance.now() - t0).toFixed(1);
    });
    return () => cancelAnimationFrame(frame);
  }, [layout, width, painter]);

  const points = previewPoints(grid, params, layout.driftCells);
  return (
    <>
      <div ref={stage} className="px-yarnview__stage">
        <canvas ref={canvas} role="img" aria-label={`${grid.title ?? 'Your design'}, drawn as crocheted fabric`} />
      </div>
      <p className="small muted px-yarnview__note">{[PREVIEW_IS_A_DRAWING, ...points].join(' ')}</p>
      <details className="px-yarnview__more">
        <summary className="small">What the drawing leaves out</summary>
        <ul className="small muted">{previewLimits(grid).map((t) => <li key={t}>{t}</li>)}</ul>
      </details>
    </>
  );
}
