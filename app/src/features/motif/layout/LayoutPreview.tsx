// The whole project drawn to scale from the placements: one <g> per (design, colourway) in
// <defs> and a <use> per slot; part slots (half hexagons, setting triangles, quarter squares) drawn
// as the part they are — the part design's own rows when one is assigned, else the main motif's
// rounds cut along the slot's straight edge — with the cut edge as a finished row-end edge; the
// joining colour showing through the seams, the border as layered strokes of the outline, and
// overlays (assembly order, JAYG arrows, seams, clashes). Textures follow the on-screen size
// (level of detail: full texture when a motif is large, the signature hatch when small, flat
// colour when tiny); the defs are rebuilt only when the level or the √2-quantised scale changes.
// Pan / zoom with pointer, wheel or pinch; tap a motif (or near one) for onSlot, long-press for
// the quick action; a tap on motifs smaller than 32 px zooms in on the motif (autoZoom).
import { forwardRef, useEffect, useId, useImperativeHandle, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { SIDES_OF } from '@/core/motif/types';
import { baseAngle, resolveColors, type LayoutPlan, type Pt } from '@/core/motif/layout';
import { MotifDrawing, drawBands } from '../draw/MotifDrawing';
import type { Lod } from '../draw/texture';

export interface Overlay { order: boolean; arrows: boolean; seams: boolean; clashes: boolean }

export interface PreviewHandle { svg(): SVGSVGElement | null; reset(): void; focus(slot: number): void }

const pts = (p: Pt[]) => p.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
const loopPath = (loops: Pt[][]) => loops.filter((l) => l.length > 2).map((l) => `M${l.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`).join('');

interface VB { x: number; y: number; w: number; h: number }

/** Across of one main motif, mm (corner to corner). */
export function motifAcrossMm(plan: LayoutPlan): number {
  const s = plan.slots.find((x) => !x.off && x.part === 'full') ?? plan.slots[0];
  if (!s) return plan.sideMm;
  const n = SIDES_OF[s.shape];
  return n ? s.size / Math.sin(Math.PI / n) : 2 * s.size;
}

/** Level of detail for motifs `px` pixels across in a layout. */
export function layoutLod(px: number): Lod { return px >= 120 ? 'full' : px >= 26 ? 'hatch' : 'flat'; }

const centreOf = (s: LayoutPlan['slots'][number]) => (s.part === 'full' || !s.outline.length ? { x: s.x, y: s.y } : { x: s.outline.reduce((a, p) => a + p[0], 0) / s.outline.length, y: s.outline.reduce((a, p) => a + p[1], 0) / s.outline.length });

export const LayoutPreview = forwardRef<PreviewHandle, {
  plan: LayoutPlan; overlay: Overlay; photo?: boolean; selected?: number; showOff?: boolean; className?: string; label?: string;
  onSlot?: (slot: number, long: boolean) => void; interactive?: boolean;
  /** whole and still: a motif can be tapped, but the drawing is not moved or zoomed (the piece on the page) */
  still?: boolean;
  /** zoom in on a motif tapped while motifs are under 32 px on screen */
  autoZoom?: boolean;
  /** fixed level of detail (the project sheet and exports) */
  lod?: Lod;
  /** briefly ring this slot (paint / shape feedback) */
  flash?: number;
  /** join fit per joined pair "a|b" (slots, a < b) from the compiled project: seam lines coloured fit / ease / pucker / not checked */
  fit?: Map<string, 'fit' | 'ease' | 'pucker' | 'words' | 'error'>;
}>(function LayoutPreview({ plan, overlay, photo, selected, showOff, className, label, onSlot, interactive = true, still, autoZoom, lod: fixedLod, flash, fit }, ref) {
  const svgRef = useRef<SVGSVGElement>(null);
  // svg ids unique per preview (two previews on one page must not share filters / markers)
  const uid = useId().replace(/[^A-Za-z0-9_-]/g, '');
  const bw = plan.border.enabled ? plan.border.widthMm : 0;
  const pad = Math.max(plan.view.w, plan.view.h) * (plan.tiling.id === 'bunting' ? 0.06 : 0.025) + bw;
  const full: VB = useMemo(() => ({ x: -pad, y: -pad, w: plan.view.w + 2 * pad, h: plan.view.h + 2 * pad }), [pad, plan.view.w, plan.view.h]);
  const [vb, setVb] = useState<VB>(full);
  const fullKey = `${full.w.toFixed(0)}x${full.h.toFixed(0)}`;
  useEffect(() => { setVb(full); }, [fullKey]); // eslint-disable-line react-hooks/exhaustive-deps
  const zoomed = vb.w < full.w * 0.98;

  // on-screen scale → level of detail
  const [box, setBox] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const read = () => { const r = el.getBoundingClientRect(); setBox((b) => (Math.abs(b.w - r.width) > 1 || Math.abs(b.h - r.height) > 1 ? { w: r.width, h: r.height } : b)); };
    read();
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(read) : undefined;
    ro?.observe(el);
    return () => ro?.disconnect();
  }, []);
  const pxPerMm = box.w ? Math.min(box.w / vb.w, box.h / vb.h) : 600 / full.w;
  const acrossMm = useMemo(() => motifAcrossMm(plan), [plan]);
  const motifPx = acrossMm * pxPerMm;
  const lod = fixedLod ?? layoutLod(motifPx);
  // quantised scale (steps of √2) so zooming rebuilds the defs only now and then
  const q = Math.pow(2, Math.round(Math.log2(Math.max(1e-3, pxPerMm)) * 2) / 2);
  const minW = 1 / q;

  const centreOn = (x: number, y: number, w: number) => setVb((v) => { const h = v.h * (w / v.w); return { x: x - w / 2, y: y - h / 2, w, h }; });
  const focus = (slot: number) => {
    const s = plan.slots[slot];
    if (!s) return;
    const c = centreOf(s);
    const r = svgRef.current?.getBoundingClientRect();
    const pw = r?.width || 360;
    // the motif about 110 px across
    centreOn(c.x, c.y, Math.min(full.w, Math.max(full.w / 12, (acrossMm * pw) / 110)));
  };
  useImperativeHandle(ref, () => ({ svg: () => svgRef.current, reset: () => setVb(full), focus }), [full, plan, acrossMm]); // eslint-disable-line react-hooks/exhaustive-deps

  // gestures
  const g = useRef<{ pts: Map<number, { x: number; y: number }>; start?: { vb: VB; d?: number; cx?: number; cy?: number }; moved: boolean; timer?: number; long: boolean; slot?: number }>({ pts: new Map(), moved: false, long: false });
  const toUser = (clientX: number, clientY: number, v: VB) => {
    const r = svgRef.current!.getBoundingClientRect();
    const s = Math.max(v.w / r.width, v.h / r.height);
    const ox = (r.width * s - v.w) / 2, oy = (r.height * s - v.h) / 2;
    return { x: v.x - ox + (clientX - r.left) * s, y: v.y - oy + (clientY - r.top) * s, s };
  };
  const zoomAt = (factor: number, cx?: number, cy?: number) => setVb((v) => {
    const w = Math.min(full.w * 1.2, Math.max(full.w / 12, v.w * factor));
    const k = w / v.w;
    const px = cx ?? v.x + v.w / 2, py = cy ?? v.y + v.h / 2;
    return { x: px - (px - v.x) * k, y: py - (py - v.y) * k, w, h: v.h * k };
  });
  // Live gestures move the drawing with a CSS transform (the compositor reuses the rasterised
  // layer: no SVG repaint per frame on a phone); the viewBox — and with it the level of detail —
  // is committed when the gesture ends.
  const live = useRef({ tx: 0, ty: 0, s: 1, timer: 0 });
  const applyLive = () => {
    const el = svgRef.current, L = live.current;
    if (!el) return;
    const idle = L.s === 1 && L.tx === 0 && L.ty === 0;
    el.style.transform = idle ? '' : `translate(${L.tx}px, ${L.ty}px) scale(${L.s})`;
    el.style.willChange = idle ? '' : 'transform';
  };
  const commitLive = () => {
    const L = live.current, el = svgRef.current;
    window.clearTimeout(L.timer);
    if (!el || (L.s === 1 && L.tx === 0 && L.ty === 0)) return;
    const { tx, ty, s: sc } = L;
    live.current = { tx: 0, ty: 0, s: 1, timer: 0 };
    const r = el.getBoundingClientRect();
    // the box measured while transformed: undo the transform to get the layout size
    const W = r.width / sc, H = r.height / sc;
    setVb((v) => {
      const k = Math.max(v.w / W, v.h / H);
      const ox = (W * k - v.w) / 2, oy = (H * k - v.h) / 2;
      return { x: v.x - ox - (tx * k) / sc + ox / sc, y: v.y - oy - (ty * k) / sc + oy / sc, w: v.w / sc, h: v.h / sc };
    });
    // clear the transform in the same frame as the new viewBox paints
    requestAnimationFrame(applyLive);
  };
  /** Scale the live view by f about box point (qx, qy), within the zoom limits. */
  const liveZoom = (f: number, qx: number, qy: number) => {
    const L = live.current;
    const w = vb.w / (L.s * f);
    if (w < full.w / 12) f = vb.w / (full.w / 12) / L.s;
    else if (w > full.w * 1.2) f = vb.w / (full.w * 1.2) / L.s;
    const cx = (qx - L.tx) / L.s, cy = (qy - L.ty) / L.s;
    L.s *= f; L.tx = qx - L.s * cx; L.ty = qy - L.s * cy;
    applyLive();
  };
  useEffect(() => {
    const el = svgRef.current;
    if (!el || !interactive || still) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      const box0 = el.parentElement!.getBoundingClientRect();
      liveZoom(Math.exp(-e.deltaY * 0.0015), e.clientX - box0.left, e.clientY - box0.top);
      window.clearTimeout(live.current.timer);
      live.current.timer = window.setTimeout(commitLive, 160);
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }); // re-bound each render: it reads the current vb

  const slotOf = (t: EventTarget | null) => {
    const el = (t as Element | null)?.closest?.('[data-slot]');
    return el ? Number(el.getAttribute('data-slot')) : undefined;
  };
  /** The motif nearest a point (a tap in a seam or on a tiny motif), within one motif of it. */
  const nearest = (clientX: number, clientY: number) => {
    const u = toUser(clientX, clientY, vb);
    let best: number | undefined, bd = Infinity;
    for (const s of plan.slots) {
      if (s.off && !showOff) continue;
      const c = centreOf(s);
      const d = Math.hypot(c.x - u.x, c.y - u.y);
      if (d < bd) { bd = d; best = s.id; }
    }
    return bd < acrossMm * 0.75 ? best : undefined;
  };
  const onDown = (e: React.PointerEvent) => {
    if (!interactive) return;
    const s = g.current;
    if (still) s.pts.clear();
    s.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    s.moved = false; s.long = false;
    s.slot = slotOf(e.target) ?? nearest(e.clientX, e.clientY);
    if (s.pts.size === 1) {
      s.start = { vb };
      window.clearTimeout(s.timer);
      if (s.slot !== undefined) s.timer = window.setTimeout(() => { if (!s.moved && s.slot !== undefined) { s.long = true; onSlot?.(s.slot, true); } }, 520);
    } else if (s.pts.size === 2) {
      const [a, b] = [...s.pts.values()];
      const box0 = svgRef.current!.parentElement!.getBoundingClientRect();
      s.start = { vb, d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2 - box0.left, cy: (a.y + b.y) / 2 - box0.top };
      window.clearTimeout(s.timer);
    }
    if (zoomed || s.pts.size > 1) (e.currentTarget as Element).setPointerCapture?.(e.pointerId);
  };
  const onMove = (e: React.PointerEvent) => {
    const s = g.current;
    const p0 = s.pts.get(e.pointerId);
    if (!p0 || !s.start) return;
    const p = { x: e.clientX, y: e.clientY };
    s.pts.set(e.pointerId, p);
    if (s.pts.size === 1) {
      const dx = p.x - p0.x, dy = p.y - p0.y;
      if (!s.moved && Math.hypot(dx, dy) < 6) { s.pts.set(e.pointerId, p0); return; }
      s.moved = true;
      window.clearTimeout(s.timer);
      if (still || (!zoomed && live.current.s === 1)) return;
      live.current.tx += dx; live.current.ty += dy;
      applyLive();
    } else if (s.pts.size === 2 && s.start.d) {
      s.moved = true;
      const [a, b] = [...s.pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const box0 = svgRef.current!.parentElement!.getBoundingClientRect();
      const mx = (a.x + b.x) / 2 - box0.left, my = (a.y + b.y) / 2 - box0.top;
      // keep the pinch midpoint's content under the fingers
      const L = live.current;
      const prev = s.start;
      liveZoom(d / Math.max(1, prev.d!), prev.cx!, prev.cy!);
      L.tx += mx - prev.cx!; L.ty += my - prev.cy!;
      applyLive();
      s.start = { vb, d, cx: mx, cy: my };
    }
  };
  const onUp = (e: React.PointerEvent) => {
    const s = g.current;
    window.clearTimeout(s.timer);
    const wasOne = s.pts.size === 1;
    s.pts.delete(e.pointerId);
    if (wasOne && !s.moved && !s.long && s.slot !== undefined) {
      const slot = s.slot;
      if (autoZoom && !still && motifPx < 32) focus(slot);
      onSlot?.(slot, false);
    }
    if (s.pts.size === 0) { s.start = undefined; commitLive(); }
    else s.start = { vb };
  };

  const content = useMemo(() => drawPlan(plan, overlay, !!showOff, selected, lod, minW, fit, uid), [plan, overlay, showOff, selected, lod, minW, fit, uid]);
  const scale = Math.max(plan.view.w, plan.view.h);
  return (
    <div className={`ml-preview ${className ?? ''}`} data-zoomed={zoomed || undefined} data-lod={lod}>
      <svg
        ref={svgRef} className="ml-preview__svg" xmlns="http://www.w3.org/2000/svg" viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        role="img" aria-label={label ?? `Layout preview, ${(plan.size.widthMm / 10).toFixed(0)} by ${(plan.size.heightMm / 10).toFixed(0)} cm`}
        preserveAspectRatio="xMidYMid meet" style={{ touchAction: zoomed ? 'none' : 'pan-x pan-y', aspectRatio: String(Math.max(0.62, Math.min(2.6, full.w / full.h))) }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      >
        <defs>
          {content.defs}
          <filter id={`ml-shadow${uid}`} x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0" dy={scale * 0.003} stdDeviation={scale * 0.004} floodOpacity="0.22" /></filter>
          {photo && (
            <filter id={`ml-photo${uid}`} x="0" y="0" width="100%" height="100%" filterUnits="objectBoundingBox">
              <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="3" result="noise" />
              <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.9 0.62" result="grain" />
              <feComposite in="grain" in2="SourceGraphic" operator="in" result="g2" />
              <feMerge><feMergeNode in="SourceGraphic" /><feMergeNode in="g2" /></feMerge>
            </filter>
          )}
        </defs>
        {/* the drop shadow costs a full-size filter pass on every frame: only when not zoomed in */}
        <g filter={zoomed ? undefined : `url(#ml-shadow${uid})`}>
          {content.border}
          <g filter={photo ? `url(#ml-photo${uid})` : undefined}>{content.motifs}</g>
        </g>
        {content.overlays}
        {flash !== undefined && plan.slots[flash] && (() => {
          const f = plan.slots[flash];
          return f.outline.length
            ? <polygon key={`fl${flash}`} points={pts(f.outline)} className="ml-ov-flash" strokeWidth={plan.sideMm * 0.07} />
            : <circle key={`fl${flash}`} cx={f.x} cy={f.y} r={f.size} className="ml-ov-flash" strokeWidth={plan.sideMm * 0.07} />;
        })()}
      </svg>
      {interactive && !still && (
        <div className="ml-preview__zoom" role="group" aria-label="Zoom">
          <button type="button" className="ml-zoombtn" aria-label="Zoom in" title="Zoom in" onClick={() => zoomAt(0.6)}>+</button>
          <button type="button" className="ml-zoombtn" aria-label="Zoom out" title="Zoom out" disabled={!zoomed} onClick={() => zoomAt(1 / 0.6)}>−</button>
          <button type="button" className="ml-zoombtn" aria-label="Fit the whole piece" title="Fit" disabled={!zoomed} onClick={() => setVb(full)}>
            <svg viewBox="0 0 20 20" width="18" height="18" aria-hidden="true"><path d="M3 8V3h5M17 8V3h-5M3 12v5h5M17 12v5h-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" /></svg>
          </button>
        </div>
      )}
    </div>
  );
});

function drawPlan(plan: LayoutPlan, overlay: Overlay, showOff: boolean, selected: number | undefined, lod: Lod, minW: number, fit?: Map<string, 'fit' | 'ease' | 'pucker' | 'words' | 'error'>, uid = '') {
  const defs: React.ReactNode[] = [];
  const ids = new Map<string, string>();
  const colorsOf = (design: string, cw: string | undefined) => {
    const d = plan.designs[design];
    const use = Object.values(plan.spec.kinds).flatMap((a) => a.designs).find((u) => u.id === design);
    return resolveColors(d, use?.colorways.find((c) => c.id === cw), plan.spec.palette);
  };
  /** A whole motif, or (with `clip`, in the motif's own frame) a part piece of it. */
  const symOf = (design: string, cw: string | undefined, k: number, clip?: Pt[]) => {
    const ck = clip ? clip.map((p) => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ') : '';
    const key = `${design}|${cw ?? ''}|${ck}`;
    let id = ids.get(key);
    if (id) return id;
    id = `ml-m${ids.size}`;
    ids.set(key, id);
    const d = plan.designs[design];
    const n = SIDES_OF[d.shape];
    // a half / quarter design: its own rows; a whole design in a part slot: its rounds cut along the
    // slot's straight edge (derived from the parent's bands — the part has no design of its own)
    defs.push(<g key={id} id={id}><MotifDrawing bands={drawBands(d, colorsOf(design, cw))} n={n} lod={lod} minW={minW / k} clip={clip} /></g>);
    return id;
  };
  const joinHex = plan.colors[plan.spec.join.color]?.hex ?? '#ddd';
  const motifs: React.ReactNode[] = [];
  const ghosts: React.ReactNode[] = [];
  const sizeRef = plan.sideMm;
  for (const s of plan.slots) {
    if (s.off) {
      if (showOff) ghosts.push(s.outline.length ? <polygon key={s.id} data-slot={s.id} points={pts(s.outline)} className="ml-ov-off" /> : <circle key={s.id} data-slot={s.id} cx={s.x} cy={s.y} r={s.size} className="ml-ov-off" />);
      continue;
    }
    const pl = plan.placements[s.id];
    const d = pl?.design ? plan.designs[pl.design] : undefined;
    if (!d) {
      motifs.push(s.outline.length ? <polygon key={s.id} data-slot={s.id} points={pts(s.outline)} className="ml-empty" /> : <circle key={s.id} data-slot={s.id} cx={s.x} cy={s.y} r={s.size} className="ml-empty" />);
      continue;
    }
    const n = SIDES_OF[s.shape];
    const rot = n ? s.a0 - baseAngle(n) : 0;
    // scale the design to the slot's motif size (a part design's geometry is its parent's)
    const target = n ? s.size / (2 * Math.tan(Math.PI / n)) : s.size;
    const own = d.edge.apothemMm || target;
    const k = target / own;
    const tf = `translate(${s.x.toFixed(2)} ${s.y.toFixed(2)}) rotate(${rot.toFixed(2)})${Math.abs(k - 1) > 1e-3 ? ` scale(${k.toFixed(4)})` : ''}`;
    let clip: Pt[] | undefined;
    if (s.part !== 'full' && s.outline.length) {
      // the slot's piece in the motif's own frame
      const c = Math.cos((-rot * Math.PI) / 180), sn = Math.sin((-rot * Math.PI) / 180);
      clip = s.outline.map(([x, y]) => { const dx = x - s.x, dy = y - s.y; return [(dx * c - dy * sn) / k, (dx * sn + dy * c) / k] as Pt; });
    }
    motifs.push(<use key={s.id} href={`#${symOf(d.id!, pl?.colorway, k, clip)}`} data-slot={s.id} transform={tf} />);
  }
  // border: the outline stroked, outermost round first; the joining colour fills the seams
  const border: React.ReactNode[] = [];
  const path = loopPath(plan.outline);
  if (path) {
    if (plan.border.enabled) {
      let acc = plan.border.rounds.reduce((a, r) => a + r.heightMm, 0);
      for (let i = plan.border.rounds.length - 1; i >= 0; i--) {
        const r = plan.border.rounds[i];
        border.push(<path key={`b${i}`} d={path} fill="none" stroke={plan.colors[r.color]?.hex ?? '#ccc'} strokeWidth={2 * acc} strokeLinejoin="round" />);
        acc -= r.heightMm;
      }
    }
    border.push(<path key="seams" d={path} fill={joinHex} fillRule="evenodd" />);
  }
  // bunting: the chain cord with a tie at each end
  if (plan.tiling.id === 'bunting') {
    const act = plan.slots.filter((s) => !s.off);
    if (act.length) {
      const x0 = Math.min(...act.map((s) => s.x)) - sizeRef * 0.9, x1 = Math.max(...act.map((s) => s.x)) + sizeRef * 0.9;
      border.push(<path key="cord" d={`M${x0} ${-sizeRef * 0.08}Q${(x0 + x1) / 2} ${sizeRef * 0.06} ${x1} ${-sizeRef * 0.08}`} fill="none" stroke={joinHex} strokeWidth={sizeRef * 0.035} strokeLinecap="round" />);
    }
  }
  // overlays
  const overlays: React.ReactNode[] = [];
  const fs = Math.max(6, sizeRef * 0.28);
  if (overlay.seams) {
    for (const c of plan.contacts) {
      if (plan.slots[c.a].off || plan.slots[c.b].off) continue;
      if (c.type === 'side') overlays.push(<line key={`s${c.a}-${c.b}-${c.sideA}`} x1={c.p[0]} y1={c.p[1]} x2={c.q[0]} y2={c.q[1]} className="ml-ov-seam" strokeWidth={sizeRef * 0.04} />);
      else if (c.type === 'point') overlays.push(<circle key={`p${c.a}-${c.b}`} cx={c.p[0]} cy={c.p[1]} r={sizeRef * 0.05} className="ml-ov-point" />);
    }
  }
  if (fit && fit.size) {
    // the compiled project's join fit, on the planner's own seams
    for (const c of plan.contacts) {
      if (plan.slots[c.a].off || plan.slots[c.b].off) continue;
      const v = fit.get(`${Math.min(c.a, c.b)}|${Math.max(c.a, c.b)}`);
      if (!v) continue;
      if (c.type === 'point') overlays.push(<circle key={`fp${c.a}-${c.b}`} cx={c.p[0]} cy={c.p[1]} r={sizeRef * 0.06} className={`ml-ov-fit is-${v}`} />);
      else overlays.push(<line key={`f${c.a}-${c.b}-${c.sideA}`} x1={c.p[0]} y1={c.p[1]} x2={c.q[0]} y2={c.q[1]} className={`ml-ov-fit is-${v}`} strokeWidth={sizeRef * (v === 'fit' ? 0.035 : 0.06)} />);
    }
  }
  if (overlay.clashes) {
    const bad = new Set(plan.compat.pairs.filter((p) => p.verdict === 'mismatch' || p.verdict === 'ease').map((p) => `${p.a}|${p.b}`));
    for (const c of plan.contacts) {
      const da = plan.placements[c.a]?.design, db = plan.placements[c.b]?.design;
      if (c.type === 'side' && da && db && (bad.has(`${da}|${db}`) || bad.has(`${db}|${da}`))) overlays.push(<line key={`m${c.a}-${c.b}-${c.sideA}`} x1={c.p[0]} y1={c.p[1]} x2={c.q[0]} y2={c.q[1]} className="ml-ov-mismatch" strokeWidth={sizeRef * 0.06} />);
    }
    for (const [a, b] of plan.alike) {
      const A = plan.slots[a], B = plan.slots[b];
      overlays.push(<line key={`a${a}-${b}`} x1={A.x} y1={A.y} x2={B.x} y2={B.y} className="ml-ov-alike" strokeWidth={sizeRef * 0.05} />);
    }
  }
  if (overlay.arrows && plan.joining.assembly.arrows.length) {
    overlays.push(<defs key="arrdefs"><marker id={`ml-arrow${uid}`} viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" className="ml-ov-arrowhead" /></marker></defs>);
    for (const a of plan.joining.assembly.arrows) {
      const A = plan.slots[a.from], B = plan.slots[a.to];
      const x1 = A.x + (B.x - A.x) * 0.28, y1 = A.y + (B.y - A.y) * 0.28, x2 = A.x + (B.x - A.x) * 0.72, y2 = A.y + (B.y - A.y) * 0.72;
      overlays.push(<line key={`ar${a.from}-${a.to}`} x1={x1} y1={y1} x2={x2} y2={y2} className="ml-ov-arrow" strokeWidth={sizeRef * 0.035} markerEnd={`url(#ml-arrow${uid})`} />);
    }
  }
  if (overlay.order) {
    const r = Math.min(fs * 0.75, sizeRef * 0.2);
    for (const s of plan.slots) {
      const n = plan.joining.assembly.order[s.id];
      if (!n || s.off) continue;
      const cx = s.part === 'full' ? s.x : s.outline.reduce((a, p) => a + p[0], 0) / s.outline.length;
      const cy = s.part === 'full' ? s.y : s.outline.reduce((a, p) => a + p[1], 0) / s.outline.length;
      overlays.push(
        <g key={`o${s.id}`} className="ml-ov-num" transform={`translate(${cx.toFixed(1)} ${cy.toFixed(1)})`}>
          <circle r={r * (String(n).length > 2 ? 1.25 : 1)} />
          <text dy={r * 0.36} fontSize={r * (String(n).length > 2 ? 0.85 : 1.05)} textAnchor="middle">{n}</text>
        </g>,
      );
    }
  }
  if (selected !== undefined && plan.slots[selected]) {
    const s = plan.slots[selected];
    overlays.push(s.outline.length ? <polygon key="sel" points={pts(s.outline)} className="ml-ov-sel" strokeWidth={sizeRef * 0.09} /> : <circle key="sel" cx={s.x} cy={s.y} r={s.size} className="ml-ov-sel" strokeWidth={sizeRef * 0.09} />);
  }
  return { defs, border, motifs: [...ghosts, ...motifs], overlays };
}

/** Standalone SVG text of the preview (computed overlay styles inlined). */
export function exportSvg(svg: SVGSVGElement, plan: LayoutPlan): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  // (the numbers have no class of their own, only the group they are in)
  const styled = '[class], .ml-ov-num *', src = svg.querySelectorAll(styled), dst = clone.querySelectorAll(styled);
  src.forEach((el, i) => {
    const cs = getComputedStyle(el);
    const d = dst[i] as SVGElement;
    for (const p of ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity', 'font-family', 'font-weight', 'fill-opacity', 'stroke-opacity']) {
      const v = cs.getPropertyValue(p);
      if (v) d.style.setProperty(p, v);
    }
  });
  const bw = plan.border.enabled ? plan.border.widthMm : 0;
  const pad = Math.max(plan.view.w, plan.view.h) * 0.025 + bw;
  clone.setAttribute('viewBox', `${-pad} ${-pad} ${plan.view.w + 2 * pad} ${plan.view.h + 2 * pad}`);
  clone.setAttribute('width', `${((plan.view.w + 2 * pad) / 10).toFixed(1)}cm`);
  clone.setAttribute('height', `${((plan.view.h + 2 * pad) / 10).toFixed(1)}cm`);
  clone.removeAttribute('style');
  return `<?xml version="1.0" encoding="UTF-8"?>\n${new XMLSerializer().serializeToString(clone)}`;
}

export async function exportPng(svg: SVGSVGElement, plan: LayoutPlan, px = 2400): Promise<Blob | null> {
  const text = exportSvg(svg, plan);
  const img = new Image();
  const url = URL.createObjectURL(new Blob([text], { type: 'image/svg+xml' }));
  try {
    await new Promise<void>((res, rej) => { img.onload = () => res(); img.onerror = () => rej(new Error('render failed')); img.src = url; });
    const bw = plan.border.enabled ? plan.border.widthMm : 0;
    const pad = Math.max(plan.view.w, plan.view.h) * 0.025 + bw;
    const W = plan.view.w + 2 * pad, H = plan.view.h + 2 * pad;
    const k = px / Math.max(W, H);
    const c = document.createElement('canvas');
    c.width = Math.round(W * k); c.height = Math.round(H * k);
    const ctx = c.getContext('2d')!;
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, c.width, c.height);
    ctx.drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((res) => c.toBlob(res, 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}
