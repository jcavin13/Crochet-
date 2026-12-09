// Analytic "3D-ish" preview: the realised profile revolved about the axis and drawn in an oblique
// view as an SVG lathe — the surface in small facets, one parallel per round (coloured inc/dec/even)
// and a few meridians. No physics: this is the shape the stitch counts ask for.
//
// Depth order (audit 2026-12-08): everything is drawn back to front (the painter's algorithm), so a
// mushroom's cap hides the stem and the underside behind it, and an open piece shows its inside.
import { useMemo } from 'react';
import type { RevolveResult } from '@/core/amigurumi';
import { KIND_COLOR } from './ProfileEditor';

const TILT = (22 * Math.PI) / 180;
const S = Math.sin(TILT), C = Math.cos(TILT);
const SEG = 36;
/** Light direction (x right, y towards the viewer, z up), normalised. */
const LIGHT = (() => { const l = [-0.45, 0.55, 0.7]; const n = Math.hypot(...l); return l.map((x) => x / n); })();

type Pt = { r: number; z: number };
export interface LatheItem {
  /** Distance towards the viewer (larger = nearer); items are drawn in increasing depth. */
  depth: number;
  d: string;
  kind: 'face' | 'line';
  fill?: string;
  stroke?: string;
  width?: number;
  opacity?: number;
}

/** Screen position of (r, z) at angle θ (θ = π/2 faces the viewer, lower on screen). */
const X = (r: number, th: number) => r * Math.cos(th);
const Y = (z: number, r: number, th: number) => -z * C + r * Math.sin(th) * S;
/** Towards the viewer. */
const depthOf = (z: number, r: number, th: number) => r * Math.sin(th) * C + z * S;

/**
 * The facets and lines of a surface of revolution through `pts`, with their depths. `tone` picks
 * the fill colour; `edge(j)` the colour of the parallel at pts[j] (null: none).
 */
export function latheItems(pts: Pt[], tone: 'body' | 'part', edge: (j: number) => string | null, sw: number, meridians = true): LatheItem[] {
  const out: LatheItem[] = [];
  const th = (i: number) => (2 * Math.PI * i) / SEG;
  for (let j = 0; j + 1 < pts.length; j++) {
    const a = pts[j], b = pts[j + 1];
    if (a.r < 1e-9 && b.r < 1e-9) continue;
    for (let i = 0; i < SEG; i++) {
      const t0 = th(i), t1 = th(i + 1), tm = (t0 + t1) / 2;
      const q = [[a, t0], [a, t1], [b, t1], [b, t0]] as const;
      const d = q.map(([p, t], k) => `${k ? 'L' : 'M'}${X(p.r, t).toFixed(2)},${Y(p.z, p.r, t).toFixed(2)}`).join('') + 'Z';
      // facet normal (two-sided: a fabric has no preferred side here) for a simple diffuse shade
      const P = q.map(([p, t]) => [p.r * Math.cos(t), p.r * Math.sin(t), p.z]);
      const u = [P[2][0] - P[0][0], P[2][1] - P[0][1], P[2][2] - P[0][2]];
      const v = [P[3][0] - P[1][0], P[3][1] - P[1][1], P[3][2] - P[1][2]];
      const n = [u[1] * v[2] - u[2] * v[1], u[2] * v[0] - u[0] * v[2], u[0] * v[1] - u[1] * v[0]];
      const nl = Math.hypot(...n) || 1;
      const lam = Math.abs((n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2]) / nl);
      const base = tone === 'part' ? 'var(--indigo)' : 'var(--accent-soft)';
      const fill = `color-mix(in srgb, ${base} ${Math.round(80 - 60 * lam)}%, var(--surface))`;
      const dep = (depthOf(a.z, a.r, tm) + depthOf(b.z, b.r, tm)) / 2;
      out.push({ depth: dep, d, kind: 'face', fill, stroke: fill, width: sw * 0.4 });
      // the parallel of round j+1 along this facet's top edge, just in front of the facet
      const col = edge(j + 1);
      if (col) out.push({ depth: dep + 1e-6, d: `M${X(b.r, t0).toFixed(2)},${Y(b.z, b.r, t0).toFixed(2)}L${X(b.r, t1).toFixed(2)},${Y(b.z, b.r, t1).toFixed(2)}`, kind: 'line', stroke: col, width: sw * 1.1 });
      if (meridians && i % (SEG / 6) === 0) {
        out.push({ depth: dep + 2e-6, d: `M${X(a.r, t0).toFixed(2)},${Y(a.z, a.r, t0).toFixed(2)}L${X(b.r, t0).toFixed(2)},${Y(b.z, b.r, t0).toFixed(2)}`, kind: 'line', stroke: 'var(--ink-3)', width: sw * 0.5, opacity: 0.6 });
      }
    }
  }
  return out;
}

export function LathePreview({ result, height = 260 }: { result: RevolveResult; height?: number }) {
  const pts = result.realised;
  const rounds = result.rounds;
  let rMax = 1, zMin = Infinity, zMax = -Infinity;
  for (const p of [...pts, ...result.parts.flatMap((q) => q.realised)]) { rMax = Math.max(rMax, p.r); zMin = Math.min(zMin, p.z); zMax = Math.max(zMax, p.z); }
  const pad = rMax * 0.12 + 4;
  const x0 = -rMax - pad, w = 2 * (rMax + pad);
  const y0 = -zMax * C - rMax * S - pad, h = (zMax - zMin) * C + 2 * rMax * S + 2 * pad;
  const sw = Math.max(w, h) / 260;
  const items = useMemo(() => {
    const all = latheItems(pts, 'body', (j) => (rounds[j - 1] ? KIND_COLOR[rounds[j - 1].kind] : null), sw);
    for (const q of result.parts) all.push(...latheItems(q.realised, 'part', (j) => (j > 0 ? 'var(--indigo)' : null), sw, false));
    return all.sort((a, b) => a.depth - b.depth);
  }, [pts, rounds, result.parts, sw]);

  return (
    <svg className="ami-lathe" viewBox={`${x0} ${y0} ${w} ${h}`} style={{ height }} role="img"
      aria-label={`Preview of the revolved shape: ${(result.dims.heightMm / 10).toFixed(1)} cm tall, ${(result.dims.diameterMm / 10).toFixed(1)} cm wide.`}>
      {items.map((it, k) => it.kind === 'face'
        ? <path key={k} d={it.d} fill={it.fill} stroke={it.stroke} strokeWidth={it.width} strokeLinejoin="round" />
        : <path key={k} d={it.d} fill="none" stroke={it.stroke} strokeWidth={it.width} strokeLinecap="round" opacity={it.opacity} />)}
    </svg>
  );
}
