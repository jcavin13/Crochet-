// The outline to draw: drag control points (mouse or touch), tap the curve to add a point, select a point to remove it or make it a
// corner. Shows the mirror axis and the mirrored silhouette, a 1 cm grid, dimensions, and the realised profile with one tick per round.
//
// With a finger it has to share the page with scrolling: only a point that is held keeps the page still (its place to hold is as large as a
// fingertip, however small the drawing); a finger that moves anywhere else, also across the curve, scrolls and changes nothing.
import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type PointerEvent } from 'react';
import type { Profile, ProfilePoint, RevolveResult, RoundKind } from '@/core/amigurumi';
import { AXIS_MM, sampleProfile } from '@/core/amigurumi';

export const KIND_COLOR: Record<RoundKind, string> = {
  start: 'var(--ink-2)', inc: 'var(--accent)', dec: 'var(--indigo)', even: 'var(--ink-3)',
};

interface Props {
  points: ProfilePoint[];
  smooth: boolean;
  ends?: Profile['ends'];
  /** Extra realised profiles drawn faintly (e.g. the same counts at ±10 % h/w). */
  bands?: { r: number; z: number }[][];
  onChange: (pts: ProfilePoint[]) => void;
  result?: RevolveResult;
  snap: boolean;
  selected: number | null;
  onSelect: (i: number | null) => void;
  /** a point is taken hold of, or let go */
  onHold?: (held: boolean) => void;
  highlightRound?: number | null;
}

/** How far a pointer may wander, in CSS px, and still have tapped. */
const TAP_PX = 8, HOLD_PX = { touch: 5, other: 2 };
/** How far from a point it can still be taken hold of, in CSS px. */
const REACH_PX = { touch: 24, other: 13 };
type At = { r: number; z: number };
/** The point nearest to where the finger came down, if one is within reach (two that stand close together: the nearer one, not the one drawn last). */
export function pointAt(points: readonly At[], at: At, reach: number): number | null {
  let best: number | null = null, d = reach;
  points.forEach((p, i) => { const x = Math.hypot(p.r - at.r, p.z - at.z); if (x <= d) { d = x; best = i; } });
  return best;
}
/** Where a point goes. With Snap on, onto the 2.5 mm grid (and anything within 2 mm of the axis goes onto it); with Snap off, only a point within AXIS_MM of the axis is put on it, the one threshold the designer uses. */
export function snapped({ r, z }: At, snap: boolean): At {
  if (snap) { r = Math.round(r / 2.5) * 2.5; z = Math.round(z / 2.5) * 2.5; if (r < 2) r = 0; } else if (r <= AXIS_MM) r = 0;
  return { r: Math.max(0, +r.toFixed(1)), z: +z.toFixed(1) };
}

const pathOf = (pts: { r: number; z: number }[], mirror = false) =>
  pts.map((p, i) => `${i ? 'L' : 'M'}${(mirror ? -p.r : p.r).toFixed(2)},${(-p.z).toFixed(2)}`).join('');

export function ProfileEditor({ points, smooth, ends, bands, onChange, result, snap, selected, onSelect, onHold, highlightRound }: Props) {
  const svg = useRef<SVGSVGElement>(null);
  const drag = useRef<{ i: number; id: number; moved: boolean; x: number; y: number; from: At; point: At; hold: number } | null>(null);
  const tap = useRef<{ id: number; x: number; y: number; curve: boolean } | null>(null);
  const [hover, setHover] = useState<number | null>(null), [, letGo] = useState(0);
  // how large the drawing stands on the page, and the size of the type there: its words and what is taken hold of keep their size, however small it is
  const [page, setPage] = useState<{ w: number; h: number; type: number } | null>(null);
  useEffect(() => {
    const el = svg.current; if (!el || typeof ResizeObserver === 'undefined') return;
    const o = new ResizeObserver(() => { const b = el.getBoundingClientRect(); if (b.width && b.height) setPage({ w: b.width, h: b.height, type: parseFloat(getComputedStyle(el).fontSize) || 12 }); });
    o.observe(el); return () => o.disconnect();
  }, []);
  // while a point is held the page stays where it is (`touch-action` on a part of a drawing is not enough: Chromium scrolls all the same, and takes the point away)
  useEffect(() => {
    const el = svg.current; if (!el) return;
    const hold = (e: TouchEvent) => { if (drag.current && e.cancelable) e.preventDefault(); };
    el.addEventListener('touchstart', hold, { passive: false }); el.addEventListener('touchmove', hold, { passive: false });
    return () => { el.removeEventListener('touchstart', hold); el.removeEventListener('touchmove', hold); };
  }, []);

  // frame: fixed while dragging so the view does not swim under the finger
  const frameFrom = (pts: { r: number; z: number }[]) => {
    let rMax = 10, zMin = 0, zMax = 10;
    for (const p of pts) { rMax = Math.max(rMax, p.r); zMin = Math.min(zMin, p.z); zMax = Math.max(zMax, p.z); }
    const pad = Math.max(8, 0.12 * Math.max(rMax * 2, zMax - zMin));
    return { x0: -rMax - pad * 1.6, x1: rMax + pad * 1.6, z0: zMin - pad * 1.25, z1: zMax + pad };
  };
  const liveFrame = frameFrom([...points, ...(result?.realised ?? []), ...(result?.parts ?? []).flatMap((p) => [...p.target, ...p.realised])]);
  const frozen = useRef(liveFrame);
  if (!drag.current) frozen.current = liveFrame;
  const f = frozen.current;
  const W = f.x1 - f.x0, H = f.z1 - f.z0;
  const unit = Math.max(W, H) / 100; // ~1% of the view, for stroke widths
  /** one CSS px, in the units of the drawing */
  const px = page ? Math.max(W / page.w, H / page.h) : unit / 3.6;

  const target = useMemo(() => sampleProfile({ points, smooth, ends }).pts, [points, smooth, ends]);

  const toData = (e: { clientX: number; clientY: number }) => {
    const el = svg.current!;
    const pt = el.createSVGPoint();
    pt.x = e.clientX; pt.y = e.clientY;
    const m = el.getScreenCTM();
    const p = m ? pt.matrixTransform(m.inverse()) : pt;
    return { r: p.x, z: -p.y };
  };
  const move = (i: number, p: At) => onChange(points.map((q, j) => (j === i ? { ...q, ...snapped(p, snap) } : q)));

  const onDown = (e: PointerEvent) => {
    const touch = e.pointerType === 'touch', at = toData(e), i = pointAt(points, at, px * (touch ? REACH_PX.touch : REACH_PX.other));
    if (i === null) return; // (beside every point: the curve or the ground takes it)
    e.stopPropagation(); tap.current = null;
    svg.current?.setPointerCapture?.(e.pointerId);
    drag.current = { i, id: e.pointerId, moved: false, x: e.clientX, y: e.clientY, from: at, point: points[i], hold: touch ? HOLD_PX.touch : HOLD_PX.other };
    onSelect(i); onHold?.(true);
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    // a tap that trembles takes hold of the point and leaves it where it is
    if (!d.moved && Math.hypot(e.clientX - d.x, e.clientY - d.y) < d.hold) return;
    d.moved = true;
    // the point moves as the finger does, from where it was: it does not jump under the finger
    const p = toData(e); move(d.i, { r: d.point.r + p.r - d.from.r, z: d.point.z + p.z - d.from.z });
  };
  /** Down on the curve or on the ground: a tap, unless the page is scrolled with it (then the browser takes the pointer away) or it moves on. */
  const onPress = (curve: boolean) => (e: PointerEvent) => { if (curve) e.stopPropagation(); tap.current = { id: e.pointerId, x: e.clientX, y: e.clientY, curve }; };
  const onUp = (e: PointerEvent) => {
    if (drag.current?.id === e.pointerId) { drag.current = null; letGo((n) => n + 1); onHold?.(false); return; }
    const t = tap.current; tap.current = null;
    if (!t || t.id !== e.pointerId || Math.hypot(e.clientX - t.x, e.clientY - t.y) > TAP_PX) return;
    if (t.curve) addAt(toData(e)); else onSelect(null);
  };
  const onCancel = (e: PointerEvent) => { tap.current = null; if (drag.current?.id === e.pointerId) { drag.current = null; letGo((n) => n + 1); onHold?.(false); } };
  const addAt = (at: At) => {
    const p = snapped(at, snap);
    // insert between the pair of neighbouring control points whose chord is closest
    let best = 0, bd = Infinity;
    for (let i = 0; i + 1 < points.length; i++) {
      const a = points[i], b = points[i + 1];
      const dr = b.r - a.r, dz = b.z - a.z, L2 = dr * dr + dz * dz || 1;
      const u = Math.min(1, Math.max(0, ((p.r - a.r) * dr + (p.z - a.z) * dz) / L2));
      const d = Math.hypot(p.r - (a.r + u * dr), p.z - (a.z + u * dz));
      if (d < bd) { bd = d; best = i; }
    }
    onChange([...points.slice(0, best + 1), p, ...points.slice(best + 1)]);
    onSelect(best + 1);
  };
  const onKey = (e: KeyboardEvent) => {
    if (selected === null) return;
    const step = e.shiftKey ? 5 : 1;
    const d = { ArrowLeft: [-step, 0], ArrowRight: [step, 0], ArrowUp: [0, step], ArrowDown: [0, -step] }[e.key];
    if (d) {
      e.preventDefault();
      const p = points[selected];
      onChange(points.map((q, j) => (j === selected ? { ...q, r: Math.max(0, +(p.r + d[0]).toFixed(1)), z: +(p.z + d[1]).toFixed(1) } : q)));
    } else if ((e.key === 'Delete' || e.key === 'Backspace') && points.length > 2) {
      e.preventDefault();
      onChange(points.filter((_, j) => j !== selected));
      onSelect(null);
    } else if (e.key === 'Escape') onSelect(null);
  };

  const tb = target.reduce((a, p) => ({ rMax: Math.max(a.rMax, p.r), zMin: Math.min(a.zMin, p.z), zMax: Math.max(a.zMax, p.z) }), { rMax: 0, zMin: Infinity, zMax: -Infinity });
  // grid every 1 cm (2 cm when large), labels in cm
  const step = Math.max(W, H) > 220 ? 20 : 10;
  const gx: number[] = [], gz: number[] = [];
  // (it goes on beyond the frame: the place on the page is seldom of the same form)
  for (let x = Math.ceil((f.x0 - W) / step) * step; x <= f.x1 + W; x += step) gx.push(x);
  for (let z = Math.ceil((f.z0 - H) / step) * step; z <= f.z1 + H; z += step) gz.push(z);
  const fs = page ? Math.min(px * page.type, unit * 5.5) : unit * 3.4;

  const realised = result?.realised ?? [];

  return (
    <svg
      ref={svg}
      className="ami-editor"
      viewBox={`${f.x0} ${-f.z1} ${W} ${H}`}
      preserveAspectRatio="xMidYMid meet"
      role="application"
      aria-label="The outline: drag the points; tap the line to add a point; select a point and press Delete to remove it, arrow keys to nudge it."
      tabIndex={0}
      onKeyDown={onKey}
      onPointerMove={onMove}
      onPointerUp={onUp}
      onPointerCancel={onCancel}
      onPointerDown={onPress(false)}
    >
      <g className="ami-grid">
        {gx.map((x) => <line key={`x${x}`} x1={x} x2={x} y1={-f.z1 - H} y2={-f.z0 + H} strokeWidth={unit * 0.15} />)}
        {gz.map((z) => <line key={`z${z}`} y1={-z} y2={-z} x1={f.x0 - W} x2={f.x1 + W} strokeWidth={unit * 0.15} />)}
        {gz.filter((z) => z >= Math.min(0, tb.zMin) && z <= f.z1 - fs * 1.4).map((z) => <text key={`tz${z}`} x={f.x1 - unit} y={-z - unit * 0.8} fontSize={fs} textAnchor="end">{z / 10} cm</text>)}
      </g>
      {/* mirrored silhouette and the axis of revolution */}
      <path d={pathOf(target, true)} className="ami-mirror" strokeWidth={unit * 0.5} />
      <line className="ami-axis" x1={0} x2={0} y1={-f.z1} y2={-f.z0} strokeWidth={unit * 0.35} strokeDasharray={`${unit * 2} ${unit * 1.2}`} />
      <text className="ami-axis-label" x={-unit} y={-f.z1 + fs * 1.4} fontSize={fs} textAnchor="end">middle</text>

      {/* dimensions of the target */}
      {isFinite(tb.zMax) && (
        <g className="ami-dim" fontSize={fs}>
          <line x1={-tb.rMax} x2={tb.rMax} y1={-f.z0 - unit * 2} y2={-f.z0 - unit * 2} strokeWidth={unit * 0.25} />
          <text x={-unit} y={-f.z0 - unit * 3} textAnchor="end">{(tb.rMax / 5).toFixed(1)} cm wide</text>
          <line x1={f.x0 + unit * 2} x2={f.x0 + unit * 2} y1={-tb.zMax} y2={-tb.zMin} strokeWidth={unit * 0.25} />
          <text x={f.x0 + unit * 3.4} y={-(tb.zMax + tb.zMin) / 2 - fs * 0.5}>{((tb.zMax - tb.zMin) / 10).toFixed(1)} cm<tspan x={f.x0 + unit * 3.4} dy="1.15em">tall</tspan></text>
        </g>
      )}

      {bands?.map((bp, j) => <path key={`band${j}`} d={pathOf(bp)} className="ami-band" strokeWidth={unit * 0.45} strokeDasharray={`${unit * 1.4} ${unit * 1}`} />)}
      {/* realised profile with a tick per round */}
      {realised.length > 1 && (
        <g>
          {/* wide and translucent under the drawn line, so both stay visible where they coincide */}
          <path d={pathOf(realised)} className="ami-realised" strokeWidth={unit * 2.2} />
          {result!.rounds.map((r) => (
            <circle
              key={r.n}
              cx={r.realised.r}
              cy={-r.realised.z}
              r={unit * (highlightRound === r.n ? 1.6 : 0.9)}
              fill={KIND_COLOR[r.kind]}
              stroke={highlightRound === r.n ? 'var(--ink)' : 'none'}
              strokeWidth={unit * 0.3}
            >
              <title>{`Rnd ${r.n}: ${r.count} sts (${r.change >= 0 && r.n > 1 ? '+' : ''}${r.n > 1 ? r.change : 'start'})`}</title>
            </circle>
          ))}
        </g>
      )}

      {/* parts worked into a ridge's free loops (a skirt): drawn line dashed, what the counts make wide */}
      {result?.parts.map((p) => (
        <g key={`part${p.ridge}`} className="ami-part-draw">
          <path d={pathOf(p.target, true)} className="ami-mirror" strokeWidth={unit * 0.4} strokeDasharray={`${unit * 1.2} ${unit * 0.8}`} />
          <path d={pathOf(p.realised)} className="ami-realised ami-realised--part" strokeWidth={unit * 2.2} />
          <path d={pathOf(p.target)} className="ami-target" strokeWidth={unit * 0.35} strokeDasharray={`${unit * 1.2} ${unit * 0.8}`} />
          <text x={p.realised[p.realised.length - 1].r + unit * 2} y={-p.realised[p.realised.length - 1].z} fontSize={fs} className="ami-spot__label" dominantBaseline="middle">{p.name}</text>
        </g>
      ))}
      {/* rounds worked in one loop: a bar across the outline where the fold / free loops are */}
      {result && result.realised.length > 1 && result.rounds.filter((r) => r.loopUse).map((r) => {
        const a = result.realised[r.n - 1], b = result.realised[r.n] ?? a;
        const dr = b.r - a.r, dz = b.z - a.z, L = Math.hypot(dr, dz) || 1;
        const nx = -dz / L, nz = dr / L, len = unit * 3;
        const use = r.loopUse === 'corner' ? 'fold' : r.loopUse!;
        return (
          <g key={`spot${r.n}`} className={`ami-spot ami-spot--${use}`}>
            {use === 'texture'
              ? <path d={pathOf([a, b])} strokeWidth={unit * 1.6} />
              : <line x1={a.r - nx * len} y1={-(a.z - nz * len)} x2={a.r + nx * len} y2={-(a.z + nz * len)} strokeWidth={unit * (use === 'ridge' ? 1.1 : 0.8)} />}
            <title>{`Rnd ${r.n}: ${r.loop === 'flo' ? 'front' : 'back'} loops only (${use === 'fold' ? 'edge fold' : use === 'ridge' ? `loops left for ${r.ridgeFor ?? 'a later part'}` : 'texture'})`}</title>
          </g>
        );
      })}

      {/* target curve: wide invisible stroke to tap-to-add */}
      <path d={pathOf(target)} className="ami-target-hit" strokeWidth={Math.max(unit * 5, px * 26)} onPointerDown={onPress(true)} />
      <path d={pathOf(target)} className="ami-target" strokeWidth={unit * 0.45} />

      {/* control points */}
      {points.map((p, i) => {
        const dot = Math.min(px * 8, unit * 2.6), left = p.r > f.x1 * 0.3, at = `${(p.r / 10).toFixed(1)} out, ${(p.z / 10).toFixed(1)} up`;
        return (
          <g key={i} className="ami-handle" data-selected={selected === i || undefined} onPointerDown={onDown} onPointerEnter={() => setHover(i)} onPointerLeave={() => setHover(null)}>
            <circle cx={p.r} cy={-p.z} r={px * REACH_PX.other} className="ami-handle__hit" data-reach="fine" />
            <circle cx={p.r} cy={-p.z} r={px * REACH_PX.touch} className="ami-handle__hit" data-reach="finger" />
            {p.corner || !smooth
              ? <rect x={p.r - dot * 0.9} y={-p.z - dot * 0.9} width={dot * 1.8} height={dot * 1.8} className="ami-handle__dot" strokeWidth={unit * 0.6} />
              : <circle cx={p.r} cy={-p.z} r={dot} className="ami-handle__dot" strokeWidth={unit * 0.6} />}
            {(hover === i || selected === i) && <text x={left ? p.r - dot * 1.7 : p.r + dot * 1.7} y={-p.z - dot * 1.5} fontSize={fs} textAnchor={left ? 'end' : 'start'} strokeWidth={fs * 0.4} className="ami-handle__label">{at}</text>}
          </g>
        );
      })}
    </svg>
  );
}
