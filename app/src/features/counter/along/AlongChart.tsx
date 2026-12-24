// The chart that goes along with the counter: what is made in the yarn's colour, the stitches to
// make now, where the hook goes in, what follows pale; always turned so that the work is in the same
// spot (core/along view.ts). Drag, pinch and tap; the next tap on "Done" brings the view back.
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import type { Graph } from '@/core/graph';
import type { ChartLayout } from '@/core/chart';
import { seatAt, type Hand, type Place, type Range, type Seat } from '@/core/along';
import { between, drawGround, drawMarks, drawStitches, follow, overall, readColors, Sheet, stitchAt, type Camera, type Scene } from './draw';

/** How long the view takes to follow a tap, and to turn the work over (ms). */
const FOLLOW_MS = 240, TURN_MS = 520;

const same = (a: Camera, b: Camera) => a.x === b.x && a.y === b.y && a.a === b.a && a.m === b.m && a.s === b.s && a.px === b.px && a.py === b.py;

export interface AlongChartProps {
  graph: Graph;
  layout: ChartLayout;
  place: Place;
  hand: Hand;
  /** yarn colour (hex) of a stitch; undefined: the plain yarn */
  colorOf: (id: number) => string | undefined;
  overview: boolean;
  /** the person moved the view, or it follows again */
  onFree?: (free: boolean) => void;
  /** change to follow again */
  followKey?: number;
  look?: ReadonlySet<number>;
  /** look at these stitches instead of the place of work */
  lookAt?: Range;
  picked?: number;
  onPick?: (id: number) => void;
  reduced?: boolean;
  /** changes with the theme */
  theme: string;
  label: string;
  /** no stitch is being made: stay at this one */
  seatFrom?: number;
}

export function AlongChart({ graph, layout, place, hand, colorOf, overview, onFree, followKey, look, lookAt, picked, onPick, reduced, theme, label, seatFrom }: AlongChartProps) {
  const box = useRef<HTMLDivElement>(null);
  // three layers: the ground under what is made now, the stitches, the marks over them
  const ground = useRef<HTMLCanvasElement>(null), stitches = useRef<HTMLCanvasElement>(null), marks = useRef<HTMLCanvasElement>(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const sheet = useMemo(() => new Sheet(layout, graph, colorOf), [layout, graph, colorOf]);
  const colors = useMemo(() => (typeof document === 'undefined' ? null : readColors()), [theme]); // eslint-disable-line react-hooks/exhaustive-deps
  const cam = useRef<Camera | null>(null);
  const tween = useRef<{ from: Camera; to: Camera; t0: number; ms: number } | null>(null);
  const raf = useRef(0);
  const free = useRef(false);
  const scene = useRef<Scene | null>(null);

  useLayoutEffect(() => {
    const el = box.current;
    if (!el) return;
    const read = () => setSize((s) => (s.w === el.clientWidth && s.h === el.clientHeight ? s : { w: el.clientWidth, h: el.clientHeight }));
    read();
    if (typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(read);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  /** what the layer of stitches shows now: painted over while the view rests, drawn anew when it moves */
  const shown = useRef<{ sheet: Sheet; colors: Scene['colors']; cam: Camera; done: number } | null>(null);
  const paint = useCallback(() => {
    raf.current = 0;
    const sc = scene.current, A = ground.current, B = stitches.current, C = marks.current;
    if (!sc || !cam.current || !A || !B || !C) return;
    const t0 = performance.now();
    const dpr = Math.min(2, window.devicePixelRatio || 1), W = Math.round(size.w * dpr), H = Math.round(size.h * dpr);
    if (A.width !== W || A.height !== H) { for (const c of [A, B, C]) { c.width = W; c.height = H; } shown.current = null; }
    const tw = tween.current;
    if (tw) {
      const t = Math.min(1, (t0 - tw.t0) / tw.ms);
      cam.current = between(tw.from, tw.to, t);
      if (t >= 1) { cam.current = tw.to; tween.current = null; }
    }
    const a = A.getContext('2d'), b = B.getContext('2d'), c = C.getContext('2d'), at = cam.current;
    if (!a || !b || !c) return;
    const was = shown.current, { done } = sc.place;
    const over = was && was.sheet === sc.sheet && was.colors === sc.colors && was.cam === at && done >= was.done && done - was.done < 200;
    // the same view, a few stitches more: only those are painted
    if (!over || done !== was.done) drawStitches(b, size.w, size.h, dpr, at, sc, over ? was.done : undefined);
    shown.current = { sheet: sc.sheet, colors: sc.colors, cam: at, done };
    drawGround(a, size.w, size.h, dpr, at, sc);
    drawMarks(c, size.w, size.h, dpr, at, sc);
    C.dataset.ms = (performance.now() - t0).toFixed(1);
    if (tween.current) raf.current = requestAnimationFrame(paint);
  }, [size]);
  const ask = useCallback(() => { if (!raf.current) raf.current = requestAnimationFrame(paint); }, [paint]);
  useEffect(() => () => { cancelAnimationFrame(raf.current); raf.current = 0; }, [paint]);

  // where the work is: at the end of the piece, its last stitches
  const at = useMemo(() => {
    const last = Math.max(0, seatFrom ?? graph.nodes.length - 1);
    return seatAt(layout, graph, lookAt ?? place.now ?? { first: last, last }, hand);
  }, [layout, graph, place.now?.first, place.now?.last, hand, seatFrom, lookAt]); // eslint-disable-line react-hooks/exhaustive-deps
  // the whole piece lies still while the work goes round it a little way
  const lies = useRef<Seat | null>(null);
  const target = useMemo(() => {
    if (!size.w || !size.h) return null;
    if (!overview && !(place.finished && !lookAt)) { lies.current = null; return follow(at, size.w, size.h); }
    const l = lies.current;
    if (!l || l.over !== at.over || l.ux * at.ux + l.uy * at.uy < 0.7) lies.current = at;
    return overall(layout, lies.current!, size.w, size.h);
  }, [at, size, overview, layout, place.finished, lookAt]);

  // the marks change at once; the view glides after them
  useLayoutEffect(() => {
    if (!colors) return;
    scene.current = { sheet, place, colors, look, picked, hand };
    if (cam.current) paint();
  }, [sheet, place, colors, look, picked, hand, paint]);

  useLayoutEffect(() => {
    if (!target) return;
    if (free.current) { free.current = false; onFree?.(false); }
    const from = cam.current;
    if (from && !tween.current && same(from, target)) return;
    if (!from || reduced) { cam.current = target; tween.current = null; paint(); return; }
    const turned = Math.sign(from.m) !== Math.sign(target.m);
    tween.current = { from, to: target, t0: performance.now(), ms: turned ? TURN_MS : FOLLOW_MS };
    ask();
  }, [target, followKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useLayoutEffect(() => { if (cam.current) paint(); }, [paint]);

  // ---- the person looks round: drag, pinch, wheel; a tap picks a stitch
  const pts = useRef(new Map<number, { x: number; y: number }>());
  const ges = useRef({ moved: false, x: 0, y: 0, d: 0, t: 0 });
  const local = (e: { clientX: number; clientY: number }) => { const r = box.current!.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const freed = () => { tween.current = null; if (!free.current) { free.current = true; onFree?.(true); } };
  const zoom = (x: number, y: number, f: number) => {
    const c = cam.current;
    if (!c) return;
    const s = Math.max(1.5, Math.min(90, c.s * f)), k = s / c.s;
    cam.current = { ...c, s, px: x - (x - c.px) * k, py: y - (y - c.py) * k };
    freed(); ask();
  };
  useEffect(() => {
    const el = box.current;
    if (!el) return;
    const on = (e: WheelEvent) => { e.preventDefault(); const p = local(e); zoom(p.x, p.y, Math.exp(-(e.deltaMode === 1 ? 16 : 1) * e.deltaY * 0.0018)); };
    el.addEventListener('wheel', on, { passive: false });
    return () => el.removeEventListener('wheel', on);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const down = (e: React.PointerEvent) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    const p = local(e);
    pts.current.set(e.pointerId, p);
    try { (e.currentTarget as Element).setPointerCapture(e.pointerId); } catch { /* not capturable */ }
    const g = ges.current;
    if (pts.current.size === 1) { g.moved = false; g.x = p.x; g.y = p.y; g.t = performance.now(); } else { g.moved = true; const [a, b] = [...pts.current.values()]; g.d = Math.hypot(a.x - b.x, a.y - b.y); }
  };
  const move = (e: React.PointerEvent) => {
    const was = pts.current.get(e.pointerId), c = cam.current;
    if (!was || !c) return;
    const p = local(e), g = ges.current;
    if (pts.current.size === 1) {
      if (!g.moved && Math.hypot(p.x - g.x, p.y - g.y) < 8) return;
      g.moved = true;
      cam.current = { ...c, px: c.px + p.x - was.x, py: c.py + p.y - was.y };
      freed(); ask();
    } else {
      const o = [...pts.current.entries()].find(([id]) => id !== e.pointerId)![1], d = Math.hypot(p.x - o.x, p.y - o.y);
      cam.current = { ...c, px: c.px + (p.x - was.x) / 2, py: c.py + (p.y - was.y) / 2 };
      if (g.d > 0) zoom((p.x + o.x) / 2, (p.y + o.y) / 2, d / g.d);
      g.d = d;
    }
    pts.current.set(e.pointerId, p);
  };
  const up = (e: React.PointerEvent) => {
    if (!pts.current.delete(e.pointerId)) return;
    if (pts.current.size || ges.current.moved || performance.now() - ges.current.t > 900) return;
    const p = local(e), c = cam.current;
    if (!c || !onPick) return;
    const id = stitchAt(sheet, c, p.x, p.y);
    if (id >= 0) onPick(id);
  };

  return (
    <div
      ref={box}
      className="al-chart"
      data-over={at.over || undefined}
      onPointerDown={down} onPointerMove={move} onPointerUp={up}
      onPointerCancel={(e) => { pts.current.delete(e.pointerId); }}
    >
      <canvas ref={ground} aria-hidden="true" />
      <canvas ref={stitches} aria-hidden="true" />
      <canvas ref={marks} role="img" aria-label={label} data-testid="along-chart" />
    </div>
  );
}
