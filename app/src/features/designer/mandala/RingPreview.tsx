// The mandala's hero thumbnail: a schematic colour-ring preview (not the symbol chart). Every round
// is a filled ring in its yarn colour whose outer edge follows its stitch heights (petals and
// scallops bulge, popcorns bump, chain spaces dip), with its texture drawn on top in a shade of
// the same colour: stitch columns, back-loop ridge lines, raised front-post ribs, bobbles, holes.
// Self-contained: it reads only the planned rounds (entries, repeats, radii) and the colours.
import { memo, useMemo, type ReactNode } from 'react';
import type { Entry } from '@/core/generate';
import { isLight } from '@/core/generate/mandala';

export interface RingRound {
  entries: Entry[];
  reps: number;
  rho: number;
  r: number;
  hex: string;
}

/** Stitch heights relative to dc (the same for every yarn set in stitch_params.json). */
const H: Record<string, number> = { sc: 0.5, hdc: 0.68, dc: 1, tr: 1.47, dtr: 1.9, puff: 0.74, popcorn: 1 };

function mix(hex: string, to: [number, number, number], t: number): string {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  const v = m ? parseInt(m[1], 16) : 0x999999;
  const c = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((x, i) => Math.round(x + (to[i] - x) * t));
  return `#${c.map((x) => x.toString(16).padStart(2, '0')).join('')}`;
}
/** Texture ink on a colour: darker on light yarn, lighter on dark yarn. */
const shade = (hex: string) => (isLight(hex) ? mix(hex, [30, 20, 10], 0.42) : mix(hex, [255, 250, 240], 0.45));
const light = (hex: string) => (isLight(hex) ? mix(hex, [255, 255, 255], 0.55) : mix(hex, [255, 250, 240], 0.25));

const f = (x: number) => x.toFixed(2);

interface Drawn { fill: string; outline: string; cols: string; ridge: string; posts: string; bumps: string; holes: string; hex: string; ink: string; hi: string; w: number }

function drawRound(rd: RingRound, r0: number, tPrev: number, k: number, detail: boolean): Drawn {
  const t = Math.max(1e-6, rd.rho - r0);
  const sts = rd.entries.filter((e) => e.kind === 'st') as Extract<Entry, { kind: 'st' }>[];
  const meanH = sts.length ? sts.reduce((a, e) => a + (H[e.type] ?? 1), 0) / sts.length : 1;
  const E = Math.max(1, rd.entries.length);
  const N = E * rd.reps;
  const pts: [number, number][] = [];
  const ink = shade(rd.hex), hi = light(rd.hex);
  let cols = '', posts = '', bumps = '', holes = '';
  const P = (a: number, r: number) => `${f(k * r * Math.cos(a))} ${f(k * r * Math.sin(a))}`;
  const spacing = (2 * Math.PI * (r0 + t / 2)) / N; // arc per entry, mm
  for (let q = 0; q < rd.reps; q++) {
    rd.entries.forEach((e, j) => {
      const a = (2 * Math.PI * (q * E + j + 0.5)) / N - Math.PI / 2;
      if (e.kind === 'sp') {
        pts.push([a, r0 + t * 0.5]);
        if (detail || e.len > 1) {
          const rr = Math.max(0.25, Math.min(t * 0.22, spacing * 0.35 * Math.min(2, e.len)));
          holes += `M${P(a, r0 + t * 0.45)}m${f(-k * rr)} 0a${f(k * rr)} ${f(k * rr)} 0 1 0 ${f(2 * k * rr)} 0a${f(k * rr)} ${f(k * rr)} 0 1 0 ${f(-2 * k * rr)} 0`;
        }
        return;
      }
      const fr = Math.min(1.7, Math.max(0.35, (H[e.type] ?? 1) / meanH));
      const top = r0 + t * fr;
      pts.push([a, top]);
      if (e.loop === 'fp' || e.loop === 'bp') {
        posts += `M${P(a, r0 - 0.55 * tPrev)}L${P(a, top - 0.05 * t)}`;
      } else if (e.cluster || e.type === 'puff' || e.type === 'popcorn') {
        const rr = Math.max(0.3, Math.min(t * 0.32 * fr, spacing * 0.48));
        bumps += `M${P(a, r0 + t * 0.52 * fr)}m${f(-k * rr)} 0a${f(k * rr)} ${f(k * rr)} 0 1 0 ${f(2 * k * rr)} 0a${f(k * rr)} ${f(k * rr)} 0 1 0 ${f(-2 * k * rr)} 0`;
      } else if (detail) {
        cols += `M${P(a, r0 + t * 0.14)}L${P(a, top - t * 0.12)}`;
      }
    });
  }
  // soften stitch-to-stitch alternation (crunch reads as a bumpy edge, not a saw), keep group shapes
  const sm = pts.map(([a, r], i) => {
    const p0 = pts[(i - 1 + pts.length) % pts.length][1], p2 = pts[(i + 1) % pts.length][1];
    return [a, 0.25 * p0 + 0.5 * r + 0.25 * p2] as [number, number];
  });
  // smooth closed outline through the tops (midpoint quadratic curves)
  let d = '';
  const xy = sm.map(([a, r]) => [k * r * Math.cos(a), k * r * Math.sin(a)] as const);
  if (xy.length >= 3) {
    const mid = (i: number) => { const p = xy[i % xy.length], q = xy[(i + 1) % xy.length]; return [(p[0] + q[0]) / 2, (p[1] + q[1]) / 2] as const; };
    const m0 = mid(xy.length - 1);
    d = `M${f(m0[0])} ${f(m0[1])}`;
    for (let i = 0; i < xy.length; i++) { const m = mid(i); d += `Q${f(xy[i][0])} ${f(xy[i][1])} ${f(m[0])} ${f(m[1])}`; }
    d += 'Z';
  } else {
    const R = k * rd.rho;
    d = `M${f(-R)} 0a${f(R)} ${f(R)} 0 1 0 ${f(2 * R)} 0a${f(R)} ${f(R)} 0 1 0 ${f(-2 * R)} 0Z`;
  }
  const blo = sts.length > 0 && sts.filter((e) => e.loop === 'blo').length >= sts.length / 2;
  const rr = k * (r0 + t * 0.07);
  const ridge = blo && r0 > 0 ? `M${f(-rr)} 0a${f(rr)} ${f(rr)} 0 1 0 ${f(2 * rr)} 0a${f(rr)} ${f(rr)} 0 1 0 ${f(-2 * rr)} 0` : '';
  return { fill: d, outline: d, cols, ridge, posts, bumps, holes, hex: rd.hex, ink, hi, w: Math.max(0.25, Math.min(1.4, k * t * 0.09)) };
}

/** Units of the drawing (100 wide) for a millimetre. */
export const ringScale = (rounds: readonly RingRound[]): number => 48 / Math.max(1e-6, ...rounds.map((x, i) => Math.max(x.r, x.rho * 1.15, i ? 0 : x.rho)));

/** Concentric textured rings in the round colours. `upto` draws rounds 0..upto (scale kept); `mark`: first and last of the rounds to outline (those being changed). */
export const RingPreview = memo(function RingPreview({ rounds, size = 280, upto, label, detail = true, mark, children }: { rounds: RingRound[]; size?: number; upto?: number; label?: string; detail?: boolean; mark?: readonly [number, number]; /** drawn over it */ children?: ReactNode }) {
  const drawn = useMemo(() => {
    const k = ringScale(rounds);
    const out: Drawn[] = [];
    let r0 = 0, tPrev = 0;
    rounds.forEach((rd) => {
      out.push(drawRound(rd, r0, tPrev, k, detail));
      tPrev = Math.max(0, rd.rho - r0);
      r0 = rd.r;
    });
    return out;
  }, [rounds, detail]);
  const shown = upto === undefined ? drawn : drawn.slice(0, upto + 1);
  return (
    <svg className="mz-rings" viewBox="-50 -50 100 100" width={size} height={size} role={label ? 'img' : undefined} aria-label={label} aria-hidden={label ? undefined : true}>
      {/* outer rounds first: each inner round's bumps lie over the base of the round outside it */}
      {shown.map((d, i) => ({ d, i })).reverse().map(({ d, i }) => (
        <g key={i} className="mz-ring">
          <path d={d.fill} fill={d.hex} stroke={d.ink} strokeWidth={0.35} strokeOpacity={0.55} />
          {d.cols && <path d={d.cols} stroke={d.ink} strokeWidth={d.w} strokeOpacity={0.38} strokeLinecap="round" fill="none" />}
          {d.ridge && <path d={d.ridge} stroke={d.ink} strokeWidth={Math.max(0.5, d.w * 1.6)} strokeOpacity={0.8} fill="none" />}
          {d.holes && <path d={d.holes} fill={d.ink} fillOpacity={0.55} />}
          {d.bumps && <path d={d.bumps} fill={d.hi} stroke={d.ink} strokeWidth={Math.max(0.25, d.w)} strokeOpacity={0.7} />}
          {d.posts && <path d={d.posts} stroke={d.ink} strokeWidth={Math.max(1.3, d.w * 4.2)} strokeLinecap="round" fill="none" />}
          {d.posts && <path d={d.posts} stroke={d.hi} strokeWidth={Math.max(0.6, d.w * 2)} strokeLinecap="round" fill="none" />}
        </g>
      ))}
      {mark && [mark[0] - 1, mark[1]].map((i) => shown[i] && <g key={`m${i}`} fill="none"><path d={shown[i].outline} stroke="#fffaf2" strokeWidth={0.95} /><path d={shown[i].outline} stroke="#1d1a16" strokeWidth={0.5} strokeDasharray="1.8 1.2" /></g>)}
      {children}
    </svg>
  );
});

/** The colour sequence, one swatch per round (centre first). */
export function ColorStrip({ hexes, names }: { hexes: string[]; names?: string[] }) {
  return (
    <ol className="mz-strip" aria-label="Colour of each round, centre first">
      {hexes.map((h, i) => <li key={i} style={{ background: h }} title={`Rnd ${i + 1}${names?.[i] ? `: ${names[i]}` : ''}`} />)}
    </ol>
  );
}
