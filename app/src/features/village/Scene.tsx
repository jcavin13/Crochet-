/** The village in 3D with what goes over it: falling snow, the buttons for looking, and a word while pieces are still being worked out. */
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { planPiece, type PieceDesign, type Village } from '@/core/village';
import { webglAvailable } from '@/features/sim/SimView';
import { Icon } from '@/ui';
import { inksOf, keyOf } from './build';
import { Stage, type Inks } from './stage';
import type { Workbench } from './useBuilt';

export interface SceneHandle { picture(): HTMLCanvasElement | null; look(id?: string): void }
const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;

const texts = new Map<string, string>();
/** A design's text in its own colours (what is worked out in the background may have come from another set of colours). */
export function textFor(d: PieceDesign): string {
  const k = JSON.stringify(d); let t = texts.get(k);
  if (t === undefined) { t = planPiece(d).text; texts.set(k, t); if (texts.size > 200) texts.delete(texts.keys().next().value!); }
  return t;
}
const modelKey = (d: PieceDesign) => `${keyOf(d)}|${JSON.stringify(inksOf(textFor(d)))}`;
const hexes = (d: PieceDesign): Inks => Object.fromEntries(Object.entries(inksOf(textFor(d))).map(([k, c]) => [k, c.hex]));

/** The flakes as they are at a moment, drawn on a flat sheet over the scene, so that the scene itself need not be drawn again. */
function flakes(g: CanvasRenderingContext2D, w: number, h: number, t: number, many: number) {
  g.clearRect(0, 0, w, h); g.fillStyle = '#fff';
  for (let k = 0; k < many; k++) {
    const near = 0.35 + 0.65 * ((k * 0.618034) % 1), fall = (0.035 + 0.05 * near) * t, x = ((k * 0.754877 + 0.012 * Math.sin(0.9 * t + 1.7 * k)) % 1) * w, y = ((k * 0.569841 + fall) % 1) * h * 1.04 - 0.02 * h;
    g.globalAlpha = 0.3 + 0.55 * near; g.beginPath(); g.arc(x, y, (0.0016 + 0.0024 * near) * Math.max(w, 1.1 * h), 0, 2 * Math.PI); g.fill();
  }
  g.globalAlpha = 1;
}
const MANY = 110;

export const Scene = forwardRef<SceneHandle, { village: Village; bench: Workbench; evening: boolean; snowing: boolean; chosen: string | null; onChoose: (id: string | null) => void; onMove: (id: string, x: number, z: number) => void; onKey: (e: React.KeyboardEvent) => void }>(function Scene({ village, bench, evening, snowing, chosen, onChoose, onMove, onKey }, ref) {
  const canvas = useRef<HTMLCanvasElement>(null), snow = useRef<HTMLCanvasElement>(null), box = useRef<HTMLDivElement>(null), stage = useRef<Stage | null>(null), [failed, setFailed] = useState(false), [ready, setReady] = useState(0), clock = useRef(20), first = useRef('');
  const now = useRef({ onChoose, onMove }); now.current = { onChoose, onMove };
  useEffect(() => {
    if (!webglAvailable()) { setFailed(true); return; }
    let s: Stage;
    try { s = new Stage(canvas.current!, { touch: matchMedia('(pointer: coarse)').matches, still: still(), onTap: (id) => now.current.onChoose(id), onMove: (id, x, z, done) => { if (done) now.current.onMove(id, x, z); } }); } catch { setFailed(true); return; }
    stage.current = s; first.current = ''; const cv = canvas.current!, lost = (e: Event) => { e.preventDefault(); setFailed(true); }; cv.addEventListener('webglcontextlost', lost);
    const fit = () => { if (!box.current || !snow.current) return; const r = box.current.getBoundingClientRect(); s.size(r.width, r.height); const c = snow.current!; c.width = Math.round(r.width); c.height = Math.round(r.height); flakes(c.getContext('2d')!, c.width, c.height, clock.current, MANY); };
    fit(); const o = new ResizeObserver(fit); o.observe(box.current!); setReady((n) => n + 1);
    return () => { o.disconnect(); cv.removeEventListener('webglcontextlost', lost); s.dispose(); stage.current = null; };
  }, []);

  /* what stands there */
  const keys = useMemo(() => village.pieces.map((d) => { try { return modelKey(d); } catch { return ''; } }), [village.pieces]);
  const size = `${village.title} ${village.seed ?? ''} ${village.stands.length}`;
  useEffect(() => {
    const s = stage.current; if (!s) return;
    village.pieces.forEach((d, k) => { const a = bench.made.get(keyOf(d)); if (a?.ok && keys[k] && !s.has(keys[k])) s.add(keys[k], a.built, hexes(d)); });
    const mat = village.pieces.some((d) => d.what === 'ground');
    s.stand(village.stands.map((p) => ({ id: p.id, model: keys[p.piece], x: p.x, z: p.z, turn: p.turn, up: mat && village.pieces[p.piece].what !== 'ground' ? 2.2 : 0 })));
    // another village: seen as a whole; while its pieces are still coming, the view is fitted again
    if (first.current !== size) { s.look(undefined, 14); if (!bench.waiting) first.current = size; }
  }, [village, keys, bench.made, bench.waiting, ready, size]);
  useEffect(() => { stage.current?.time(evening); }, [evening, ready]);
  useEffect(() => { stage.current?.mark(chosen); }, [chosen, ready, village, bench.waiting]);

  /* snow */
  useEffect(() => {
    const c = snow.current; if (!c || !snowing) { c?.getContext('2d')?.clearRect(0, 0, c.width, c.height); return; }
    const g = c.getContext('2d')!; flakes(g, c.width, c.height, clock.current, MANY);
    if (still()) return;
    let on = true, last = performance.now(), id = 0, seen = true;
    const eye = new IntersectionObserver(([e]) => { seen = e.isIntersecting; }); eye.observe(c);
    const go = (t: number) => { if (!on) return; const d = t - last; if (d > 32) { last = t; if (seen && !document.hidden) { clock.current += Math.min(d, 100) / 1000; flakes(g, c.width, c.height, clock.current, MANY); } } id = requestAnimationFrame(go); };
    id = requestAnimationFrame(go);
    return () => { on = false; cancelAnimationFrame(id); eye.disconnect(); };
  }, [snowing, ready]);

  useImperativeHandle(ref, () => ({
    picture: () => stage.current?.picture((g, w, h) => { if (!snowing) return; const c = document.createElement('canvas'); c.width = w; c.height = h; flakes(c.getContext('2d')!, w, h, clock.current, MANY); g.drawImage(c, 0, 0); }) ?? null,
    look: (id) => { if (id) stage.current?.look(id, 20, 14, 1.15); else stage.current?.look(undefined, 14); },
  }), [snowing]);

  if (failed) return <div className="vi-scene vi-scene--none" role="note"><p>This browser cannot draw in 3D. The patterns below are complete.</p></div>;
  return (
    <div ref={box} className="vi-scene" data-evening={evening || undefined} data-state={bench.waiting ? 'busy' : 'ready'} tabIndex={0} role="application" aria-label="Your village in 3D. Drag to look around. Choose a piece below, then move it with the arrow keys and turn it with comma and full stop." onKeyDown={onKey}>
      <canvas ref={canvas} className="vi-scene__3d" />
      <canvas ref={snow} className="vi-scene__snow" aria-hidden="true" />
      {bench.waiting > 0 && <p className="an-stage__busy" role="status"><span className="sim-busy__spin" aria-hidden="true" /> {bench.waiting === 1 ? 'One piece still to come…' : `${bench.waiting} pieces still to come…`}</p>}
      <button type="button" className="an-round an-reset" aria-label="See the whole village" title="See the whole village" onClick={() => stage.current?.look(undefined, 14)}><Icon name="cube" size={18} /></button>
    </div>
  );
});
