/**
 * The design as crocheted fabric, in true stitch proportions, redrawn while painting: the piece on the page, if one likes it better in
 * yarn than in squares, and beside the grid (or in its place) in the painting room.
 */
import { useEffect, useMemo, useRef, useState } from 'react';
import type { Pattern } from '@/core/graph';
import type { ParamSet } from '@/core/params';
import type { PixelGrid, RoundRingPlan } from '@/core/pixel';
import { categoryKey, diameterFor } from '@/core/yarn';
import { SQUEEZE } from '@/features/sim/yarnFrames';
import { usePersistentState } from '@/store';
import { yarnLayout } from './layout';
import { PREVIEW_IS_A_DRAWING, previewLimits, previewPoints } from './notes';
import { YarnPainter } from './painter';
import './yarnPreview.css';

/** The yarn of a design without colours: the same plain yarn as in the 3D view, light and dark. */
const PLAIN = { light: '#8cb0c7', dark: '#deccb3' };
const WIDE = '(min-width: 900px)';
/** Most pixels the drawing may take. */
const MAX_PIXELS = 3_000_000;

export function useMedia(query: string, before: boolean): boolean {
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

/** `side`: the piece in yarn on a wide screen, `under`: on a small one, `room`: beside the grid in the painting room. */
type OpenViews = { side?: boolean; under?: boolean; room?: boolean };

/** The stored settings; anything unknown counts as not set. */
export function readOpenViews(v: unknown): OpenViews {
  const o = (v && typeof v === 'object' ? v : {}) as Record<string, unknown>;
  const flag = (x: unknown) => (typeof x === 'boolean' ? x : undefined);
  return { side: flag(o.side), under: flag(o.under), room: flag(o.room) };
}

/** Whether the piece, and the painting room beside the grid, show the yarn. Kept apart for wide and small screens. */
export function useYarnViews() {
  const wide = useMedia(WIDE, true), place = wide ? 'side' as const : 'under' as const;
  const [open, setOpen] = usePersistentState<OpenViews>('pixel:yarn-view', {}), views = readOpenViews(open);
  const set = (key: keyof OpenViews, on: boolean) => setOpen((o) => ({ ...readOpenViews(o), [key]: on }));
  return { piece: views[place] ?? wide, setPiece: (on: boolean) => set(place, on), room: views.room ?? true, setRoom: (on: boolean) => set('room', on) };
}

export interface YarnViewProps {
  grid: PixelGrid;
  params: ParamSet;
  pattern?: Pattern;
  effectivePlan?: readonly RoundRingPlan[];
}
export type YarnLayout = ReturnType<typeof yarnLayout>;

/** Where every stitch lies; only while somebody looks at it (`on`). */
export function useYarnLayout({ grid, params, pattern, effectivePlan }: YarnViewProps, on: boolean): YarnLayout | undefined {
  const dark = useDark();
  return useMemo(() => (on ? yarnLayout({ grid, params, pattern, effectivePlan, plain: dark ? PLAIN.dark : PLAIN.light }) : undefined), [on, grid, params, pattern, effectivePlan, dark]);
}

/** The drawing itself. It fills its place, whole. */
export function YarnPicture({ layout, params, title }: { layout: YarnLayout; params: ParamSet; title: string }) {
  const stage = useRef<HTMLDivElement | null>(null);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const [box, setBox] = useState({ w: 0, h: 0 });
  const painter = useMemo(() => new YarnPainter(0.5 * SQUEEZE * diameterFor(categoryKey(params.yarn_weight))), [params]);

  useEffect(() => {
    const el = stage.current;
    if (!el) return;
    const measure = () => {
      const css = getComputedStyle(el), n = (v: string) => parseFloat(v) || 0;
      const w = el.clientWidth - n(css.paddingLeft) - n(css.paddingRight), h = el.clientHeight - n(css.paddingTop) - n(css.paddingBottom);
      setBox((b) => (b.w === w && b.h === h ? b : { w, h }));
    };
    measure();
    const seen = new ResizeObserver(measure);
    seen.observe(el);
    return () => seen.disconnect();
  }, []);

  useEffect(() => {
    // one drawing per frame, however fast the strokes come in
    const frame = requestAnimationFrame(() => {
      const el = canvas.current;
      if (!el || box.w <= 0 || box.h <= 0) return;
      const t0 = performance.now();
      const w = layout.x1 - layout.x0;
      const h = layout.y1 - layout.y0;
      const css = Math.min(box.w / w, box.h / h);
      const scale = Math.min(css * Math.min(3, window.devicePixelRatio || 1), Math.sqrt(MAX_PIXELS / (w * h)));
      const { drawn } = painter.paint(el, layout, scale);
      el.style.width = `${(w * css).toFixed(1)}px`;
      el.style.height = `${(h * css).toFixed(1)}px`;
      el.dataset.drawn = String(drawn);
      el.dataset.ms = (performance.now() - t0).toFixed(1);
    });
    return () => cancelAnimationFrame(frame);
  }, [layout, box, painter]);

  return (
    <div ref={stage} className="px-yarnview__stage">
      <canvas ref={canvas} role="img" aria-label={`${title}, drawn as crocheted fabric`} />
    </div>
  );
}

/** What the drawing shows of this design, and on request what it leaves out. */
export function YarnWords({ grid, params, layout }: { grid: PixelGrid; params: ParamSet; layout: YarnLayout }) {
  const points = previewPoints(grid, params, layout.driftCells);
  return (
    <details className="px-yarnview__more">
      <summary><span>{PREVIEW_IS_A_DRAWING} {points.length > 0 && <span className="px-yarnview__points">{points.join(' ')} </span>}<span className="ds-more">What it leaves out</span></span></summary>
      <ul>{previewLimits(grid).map((t) => <li key={t}>{t}</li>)}</ul>
    </details>
  );
}
