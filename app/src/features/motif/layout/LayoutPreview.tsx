// The whole project drawn to scale from the placements: one <g> per (design, colourway) in
// <defs> and a <use> per slot, part motifs clipped to their cut outline, the joining colour
// showing through the seams, the border as layered strokes of the outline, and overlays
// (assembly order, JAYG arrows, seams, clashes). Pan / zoom with pointer, wheel or pinch;
// tap a motif (onSlot), long-press for the quick action.
import { forwardRef, useEffect, useImperativeHandle, useMemo, useRef, useState } from 'react';
import { SIDES_OF } from '@/core/motif/types';
import { baseAngle, resolveColors, type LayoutPlan, type Pt } from '@/core/motif/layout';
import { MotifShapes } from './MotifGlyph';

export interface Overlay { order: boolean; arrows: boolean; seams: boolean; clashes: boolean }

export interface PreviewHandle { svg(): SVGSVGElement | null; reset(): void }

const pts = (p: Pt[]) => p.map(([x, y]) => `${x.toFixed(2)},${y.toFixed(2)}`).join(' ');
const loopPath = (loops: Pt[][]) => loops.filter((l) => l.length > 2).map((l) => `M${l.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}Z`).join('');

interface VB { x: number; y: number; w: number; h: number }

export const LayoutPreview = forwardRef<PreviewHandle, {
  plan: LayoutPlan; overlay: Overlay; photo?: boolean; selected?: number; showOff?: boolean; className?: string; label?: string;
  onSlot?: (slot: number, long: boolean) => void; interactive?: boolean;
}>(function LayoutPreview({ plan, overlay, photo, selected, showOff, className, label, onSlot, interactive = true }, ref) {
  const svgRef = useRef<SVGSVGElement>(null);
  const bw = plan.border.enabled ? plan.border.widthMm : 0;
  const pad = Math.max(plan.view.w, plan.view.h) * (plan.tiling.id === 'bunting' ? 0.06 : 0.025) + bw;
  const full: VB = useMemo(() => ({ x: -pad, y: -pad, w: plan.view.w + 2 * pad, h: plan.view.h + 2 * pad }), [pad, plan.view.w, plan.view.h]);
  const [vb, setVb] = useState<VB>(full);
  const fullKey = `${full.w.toFixed(0)}x${full.h.toFixed(0)}`;
  useEffect(() => { setVb(full); }, [fullKey]); // eslint-disable-line react-hooks/exhaustive-deps
  useImperativeHandle(ref, () => ({ svg: () => svgRef.current, reset: () => setVb(full) }), [full]);
  const zoomed = vb.w < full.w * 0.98;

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
  useEffect(() => {
    const el = svgRef.current;
    if (!el || !interactive) return;
    const onWheel = (e: WheelEvent) => {
      e.preventDefault();
      setVb((v) => {
        const u = toUser(e.clientX, e.clientY, v);
        const f = Math.exp(e.deltaY * 0.0015);
        const w = Math.min(full.w * 1.2, Math.max(full.w / 12, v.w * f));
        const k = w / v.w;
        return { x: u.x - (u.x - v.x) * k, y: u.y - (u.y - v.y) * k, w, h: v.h * k };
      });
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, [full, interactive]); // eslint-disable-line react-hooks/exhaustive-deps

  const slotOf = (t: EventTarget | null) => {
    const el = (t as Element | null)?.closest?.('[data-slot]');
    return el ? Number(el.getAttribute('data-slot')) : undefined;
  };
  const onDown = (e: React.PointerEvent) => {
    if (!interactive) return;
    const s = g.current;
    s.pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
    s.moved = false; s.long = false;
    s.slot = slotOf(e.target);
    if (s.pts.size === 1) {
      s.start = { vb };
      window.clearTimeout(s.timer);
      if (s.slot !== undefined) s.timer = window.setTimeout(() => { if (!s.moved && s.slot !== undefined) { s.long = true; onSlot?.(s.slot, true); } }, 520);
    } else if (s.pts.size === 2) {
      const [a, b] = [...s.pts.values()];
      const u = toUser((a.x + b.x) / 2, (a.y + b.y) / 2, vb);
      s.start = { vb, d: Math.hypot(a.x - b.x, a.y - b.y), cx: u.x, cy: u.y };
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
      const first = s.start;
      const dx = p.x - p0.x, dy = p.y - p0.y;
      if (!s.moved && Math.hypot(dx, dy) < 5) { s.pts.set(e.pointerId, p0); return; }
      s.moved = true;
      window.clearTimeout(s.timer);
      if (!zoomed) return;
      const r = svgRef.current!.getBoundingClientRect();
      const k = Math.max(first.vb.w / r.width, first.vb.h / r.height);
      setVb((v) => ({ ...v, x: v.x - dx * k, y: v.y - dy * k }));
    } else if (s.pts.size === 2 && s.start.d) {
      s.moved = true;
      const [a, b] = [...s.pts.values()];
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const v0 = s.start.vb;
      const w = Math.min(full.w * 1.2, Math.max(full.w / 12, (v0.w * s.start.d) / Math.max(1, d)));
      const k = w / v0.w;
      setVb({ x: s.start.cx! - (s.start.cx! - v0.x) * k, y: s.start.cy! - (s.start.cy! - v0.y) * k, w, h: v0.h * k });
    }
  };
  const onUp = (e: React.PointerEvent) => {
    const s = g.current;
    window.clearTimeout(s.timer);
    const wasOne = s.pts.size === 1;
    s.pts.delete(e.pointerId);
    if (wasOne && !s.moved && !s.long && s.slot !== undefined && s.slot === slotOf(e.target)) onSlot?.(s.slot, false);
    if (s.pts.size === 0) s.start = undefined;
    else s.start = { vb };
  };

  const content = useMemo(() => drawPlan(plan, overlay, !!showOff, selected), [plan, overlay, showOff, selected]);
  const scale = Math.max(plan.view.w, plan.view.h);
  return (
    <div className={`ml-preview ${className ?? ''}`} data-zoomed={zoomed || undefined}>
      <svg
        ref={svgRef} className="ml-preview__svg" xmlns="http://www.w3.org/2000/svg" viewBox={`${vb.x} ${vb.y} ${vb.w} ${vb.h}`}
        role="img" aria-label={label ?? `Layout preview, ${(plan.size.widthMm / 10).toFixed(0)} by ${(plan.size.heightMm / 10).toFixed(0)} cm`}
        preserveAspectRatio="xMidYMid meet" style={{ touchAction: zoomed ? 'none' : 'pan-x pan-y', aspectRatio: String(Math.max(0.62, Math.min(2.6, full.w / full.h))) }}
        onPointerDown={onDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={onUp}
      >
        <defs>
          {content.defs}
          <filter id="ml-shadow" x="-5%" y="-5%" width="110%" height="110%"><feDropShadow dx="0" dy={scale * 0.003} stdDeviation={scale * 0.004} floodOpacity="0.22" /></filter>
          {photo && (
            <filter id="ml-photo" x="0" y="0" width="100%" height="100%" filterUnits="objectBoundingBox">
              <feTurbulence type="fractalNoise" baseFrequency="0.55" numOctaves="2" seed="3" result="noise" />
              <feColorMatrix in="noise" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  0 0 0 -0.9 0.62" result="grain" />
              <feComposite in="grain" in2="SourceGraphic" operator="in" result="g2" />
              <feMerge><feMergeNode in="SourceGraphic" /><feMergeNode in="g2" /></feMerge>
            </filter>
          )}
        </defs>
        <g filter="url(#ml-shadow)">
          {content.border}
          <g filter={photo ? 'url(#ml-photo)' : undefined}>{content.motifs}</g>
        </g>
        {content.overlays}
      </svg>
      {interactive && (
        <div className="ml-preview__zoom">
          <button type="button" className="ml-zoombtn" aria-label="Zoom in" title="Zoom in" onClick={() => zoomAt(0.7)}>+</button>
          <button type="button" className="ml-zoombtn" aria-label="Zoom out" title="Zoom out" onClick={() => zoomAt(1 / 0.7)}>−</button>
          {zoomed && <button type="button" className="ml-zoombtn" aria-label="Fit the whole piece" title="Fit" onClick={() => setVb(full)}>⤢</button>}
        </div>
      )}
    </div>
  );
});

function drawPlan(plan: LayoutPlan, overlay: Overlay, showOff: boolean, selected?: number) {
  const defs: React.ReactNode[] = [];
  const ids = new Map<string, string>();
  const symOf = (design: string, cw: string | undefined) => {
    const k = `${design}|${cw ?? ''}`;
    let id = ids.get(k);
    if (id) return id;
    id = `ml-m${ids.size}`;
    ids.set(k, id);
    const d = plan.designs[design];
    const use = Object.values(plan.spec.kinds).flatMap((a) => a.designs).find((u) => u.id === design);
    const colors = resolveColors(d, use?.colorways.find((c) => c.id === cw), plan.spec.palette);
    defs.push(<g key={id} id={id}><MotifShapes design={d} colors={colors} /></g>);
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
    // a whole design in a part slot: scale to the slot's motif size; a part design: its own geometry is the parent's
    const target = n ? s.size / (2 * Math.tan(Math.PI / n)) : s.size;
    const own = d.edge.apothemMm || target;
    const k = target / own;
    const use = <use key={s.id} href={`#${symOf(d.id!, pl?.colorway)}`} data-slot={s.id} transform={`translate(${s.x.toFixed(2)} ${s.y.toFixed(2)}) rotate(${rot.toFixed(2)})${Math.abs(k - 1) > 1e-3 ? ` scale(${k.toFixed(4)})` : ''}`} />;
    if (s.part !== 'full') {
      const cid = `ml-c${s.id}`;
      defs.push(<clipPath key={cid} id={cid}><polygon points={pts(s.outline)} /></clipPath>);
      motifs.push(<g key={s.id} clipPath={`url(#${cid})`} data-slot={s.id}>{use}<polygon points={pts(s.outline)} className="ml-part" /></g>);
    } else motifs.push(use);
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
    overlays.push(<defs key="arrdefs"><marker id="ml-arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="4" markerHeight="4" orient="auto-start-reverse"><path d="M0 0L10 5L0 10z" className="ml-ov-arrowhead" /></marker></defs>);
    for (const a of plan.joining.assembly.arrows) {
      const A = plan.slots[a.from], B = plan.slots[a.to];
      const x1 = A.x + (B.x - A.x) * 0.28, y1 = A.y + (B.y - A.y) * 0.28, x2 = A.x + (B.x - A.x) * 0.72, y2 = A.y + (B.y - A.y) * 0.72;
      overlays.push(<line key={`ar${a.from}-${a.to}`} x1={x1} y1={y1} x2={x2} y2={y2} className="ml-ov-arrow" strokeWidth={sizeRef * 0.035} markerEnd="url(#ml-arrow)" />);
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
    overlays.push(s.outline.length ? <polygon key="sel" points={pts(s.outline)} className="ml-ov-sel" strokeWidth={sizeRef * 0.05} /> : <circle key="sel" cx={s.x} cy={s.y} r={s.size} className="ml-ov-sel" strokeWidth={sizeRef * 0.05} />);
  }
  return { defs, border, motifs: [...ghosts, ...motifs], overlays };
}

/** Standalone SVG text of the preview (computed overlay styles inlined). */
export function exportSvg(svg: SVGSVGElement, plan: LayoutPlan): string {
  const clone = svg.cloneNode(true) as SVGSVGElement;
  const src = svg.querySelectorAll('[class]');
  const dst = clone.querySelectorAll('[class]');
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
