// The piece as it will be turned out: what the stitch counts make, revolved about the axis and drawn from a little above as an SVG. The
// surface stands in small facets, and on them every stitch of every round as the small V it shows on the right side. No physics: this is
// the shape the counts ask for. In the colours of the rounds (`kinds`) it says which rounds add and which take away.
//
// Depth order (audit 2026-12-08): everything is drawn back to front (the painter's algorithm), so a
// mushroom's cap hides the stem and the underside behind it, and an open piece shows its inside.
import { memo, useId, useMemo } from 'react';
import type { RevolveResult, RoundKind } from '@/core/amigurumi';

const TILT = (22 * Math.PI) / 180;
const S = Math.sin(TILT), C = Math.cos(TILT);
const SEG = 48;
/** Light direction (x right, y towards the viewer, z up), normalised. */
const LIGHT = (() => { const l = [-0.45, 0.55, 0.7]; const n = Math.hypot(...l); return l.map((x) => x / n); })();

type Rgb = readonly [number, number, number];
/** The yarn of the body and of a part worked onto it; and the colours of the rounds (those of KIND_COLOR, in the middle between the light and the dark theme). */
const YARN: Record<'body' | 'part', Rgb> = { body: [221, 146, 114], part: [118, 150, 186] };
const KINDS: Record<RoundKind, Rgb> = { start: [128, 114, 98], inc: [198, 84, 56], dec: [74, 112, 166], even: [176, 162, 142] };
const LIT: Rgb = [255, 240, 200];
const inLight = (c: Rgb, k: number) => `rgb(${c.map((v) => Math.round(k <= 1 ? v * k : v + (255 - v) * (k - 1))).join(' ')})`;

type Pt = { r: number; z: number };
export interface LatheItem {
  /** Distance towards the viewer (larger = nearer); items are drawn in increasing depth. */
  depth: number;
  d: string;
  kind: 'face' | 'line';
  fill?: string;
  stroke?: string;
  width?: number;
}

/** Screen position of (r, z) at angle θ (θ = π/2 faces the viewer, lower on screen). */
const X = (r: number, th: number) => r * Math.cos(th);
const Y = (z: number, r: number, th: number) => -z * C + r * Math.sin(th) * S;
/** Towards the viewer. */
const depthOf = (z: number, r: number, th: number) => r * Math.sin(th) * C + z * S;
/** +1 if the outline is worked from the bottom up, -1 from the top down: which side of it is the outside. */
const sideOf = (pts: Pt[]) => { const f = pts[0], l = pts[pts.length - 1], ring = [...pts, { r: 0, z: l.z }, { r: 0, z: f.z }]; return ring.reduce((a, p, i) => { const q = ring[(i + 1) % ring.length]; return a + p.r * q.z - q.r * p.z; }, 0) < 0 ? -1 : 1; };

/** Of the band between two points of the outline, at an angle: how much of its right side is turned to the viewer (below 0: the inside is seen), and the light on what is seen. */
function look(a: Pt, b: Pt, th: number, side: number) {
  const L = Math.hypot(b.r - a.r, b.z - a.z) || 1, nr = (side * (b.z - a.z)) / L, nz = (-side * (b.r - a.r)) / L;
  const n = [nr * Math.cos(th), nr * Math.sin(th), nz], facing = n[1] * C + n[2] * S, f = facing < 0 ? -1 : 1;
  return { facing, light: Math.max(0, f * (n[0] * LIGHT[0] + n[1] * LIGHT[1] + n[2] * LIGHT[2])) };
}

/**
 * The facets of a surface of revolution through `pts`, with their depths, and what is drawn on them: `edge(j)` the colour of the line at
 * the end of the band that leads to pts[j] (null: none), `rounds` the stitches of each band. `hollow`: false where the inside is never seen.
 */
export function latheItems(pts: Pt[], tone: 'body' | 'part', edge: (j: number) => string | null, sw: number, hollow = true, rounds?: { count: number; color?: Rgb }[]): LatheItem[] {
  const out: LatheItem[] = [], side = sideOf(pts);
  const th = (i: number) => (2 * Math.PI * i) / SEG;
  for (let j = 0; j + 1 < pts.length; j++) {
    const a = pts[j], b = pts[j + 1], round = rounds?.[j], color = round?.color ?? YARN[tone];
    if (a.r < 1e-9 && b.r < 1e-9) continue;
    const stitches = new Map<number, string>();
    if (round) for (let k = 0; k < round.count; k++) {
      // (each round half a stitch on from the one before, as the stitches sit in a spiral)
      const w = (2 * Math.PI) / round.count, t = (((k + (j % 2) / 2 + 0.25) * w) % (2 * Math.PI)), at = (u: number, v: number) => { const r = a.r + (b.r - a.r) * u, z = a.z + (b.z - a.z) * u; return `${X(r, t + v * w).toFixed(2)},${Y(z, r, t + v * w).toFixed(2)}`; };
      const i = Math.min(SEG - 1, Math.floor((t / (2 * Math.PI)) * SEG));
      stitches.set(i, `${stitches.get(i) ?? ''}M${at(0.98, -0.3)}L${at(0.12, 0)}L${at(0.98, 0.3)}`);
    }
    for (let i = 0; i < SEG; i++) {
      const t0 = th(i), t1 = th(i + 1), tm = (t0 + t1) / 2, { facing, light } = look(a, b, tm, side);
      if (!hollow && facing < -0.02) continue;
      const q = [[a, t0], [a, t1], [b, t1], [b, t0]] as const;
      const d = q.map(([p, t], k) => `${k ? 'L' : 'M'}${X(p.r, t).toFixed(2)},${Y(p.z, p.r, t).toFixed(2)}`).join('') + 'Z';
      const fill = inLight(color, facing < 0 ? 0.42 + 0.22 * light : round ? 0.52 + 0.3 * light : 0.62 + 0.5 * light);
      const dep = (depthOf(a.z, a.r, tm) + depthOf(b.z, b.r, tm)) / 2;
      out.push({ depth: dep, d, kind: 'face', fill, stroke: fill, width: sw * 0.9 });
      // the line at the far edge of this facet, just in front of it
      const col = edge(j + 1);
      if (col) out.push({ depth: dep + 1e-6, d: `M${X(b.r, t0).toFixed(2)},${Y(b.z, b.r, t0).toFixed(2)}L${X(b.r, t1).toFixed(2)},${Y(b.z, b.r, t1).toFixed(2)}`, kind: 'line', stroke: col, width: sw * 1.1 });
      const v = stitches.get(i);
      if (v && facing > 0.04) {
        // clear of the facets beside it, which would else cover half of a stitch that reaches over their edge
        const near = 0.7 * Math.max(Math.hypot(b.r - a.r, b.z - a.z), (Math.PI * (a.r + b.r)) / SEG), wide = (Math.PI * (a.r + b.r)) / round!.count;
        out.push({ depth: dep + near, d: v, kind: 'line', stroke: inLight(color, 0.72 + 0.46 * light), width: 0.36 * wide * Math.max(0.26, facing) });
      }
    }
  }
  return out;
}

const ends = (r: RevolveResult) => { const p = r.realised, z = p[p.length - 1]; return r.closedEnd && z.r > 0 ? [...p, { r: 0, z: z.z }] : p; };

/** `label`: for whoever has it read out; without one it is a picture beside words that say the same. */
export const LathePreview = memo(function LathePreview({ result, kinds, lit, label, className }: { result: RevolveResult; /** in the colours of the rounds */ kinds?: boolean; /** the round that is pointed at */ lit?: number | null; label?: string; className?: string }) {
  const id = useId().replace(/[^\w-]/g, ''), pts = useMemo(() => ends(result), [result]);
  let rMax = 1, zMin = Infinity, zMax = -Infinity, foot = 0, top = Infinity, low = -Infinity;
  const every = [...pts, ...result.parts.flatMap((q) => q.realised)];
  for (const p of every) { rMax = Math.max(rMax, p.r); zMin = Math.min(zMin, p.z); zMax = Math.max(zMax, p.z); top = Math.min(top, -p.z * C - p.r * S); low = Math.max(low, -p.z * C + p.r * S); }
  for (const p of every) if (p.z < zMin + 0.12 * (zMax - zMin) + 1) foot = Math.max(foot, p.r);
  const pad = 2 + 0.02 * Math.max(rMax, zMax - zMin);
  const x0 = -rMax - pad, w = 2 * (rMax + pad);
  const y0 = top - pad, h = low - top + 2 * pad;
  const sw = Math.max(w, h) / 260;
  const items = useMemo(() => {
    const body = result.rounds.map((r) => ({ count: r.count, color: lit === r.n ? LIT : kinds ? KINDS[r.kind] : undefined }));
    const all = latheItems(pts, 'body', () => null, sw, !(result.closedStart && result.closedEnd), body);
    for (const q of result.parts) all.push(...latheItems(q.realised, 'part', () => null, sw, true, q.rounds.map((r) => ({ count: r.count }))));
    return all.sort((a, b) => a.depth - b.depth);
  }, [pts, result, sw, kinds, lit]);

  return (
    <svg className={['ami-lathe', className].filter(Boolean).join(' ')} viewBox={`${x0.toFixed(1)} ${y0.toFixed(1)} ${w.toFixed(1)} ${h.toFixed(1)}`} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      <radialGradient id={id}><stop offset="0.35" stopColor="#1a1410" stopOpacity="0.34" /><stop offset="1" stopColor="#1a1410" stopOpacity="0" /></radialGradient>
      <ellipse cx={0} cy={-zMin * C + 1} rx={foot * 1.16 + 2} ry={(foot * 1.16 + 2) * S * 1.1} fill={`url(#${id})`} />
      {items.map((it, k) => it.kind === 'face'
        ? <path key={k} d={it.d} fill={it.fill} stroke={it.stroke} strokeWidth={it.width} strokeLinejoin="round" />
        : <path key={k} d={it.d} fill="none" stroke={it.stroke} strokeWidth={it.width} strokeLinecap="round" strokeLinejoin="round" />)}
    </svg>
  );
});
