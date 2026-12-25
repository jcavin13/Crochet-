/**
 * A doily as a small picture: every stitch of its chart, drawn as thread on dark cloth, each round in the colour of the parent it comes from. The chart
 * places the stitches; only the stroke is thicker than a chart's.
 */
import { layoutChart } from '@/core/chart';
import { glyph, scFeet } from '@/core/chart/symbols';
import type { Pattern } from '@/core/graph';
import type { ParamSet } from '@/core/params';
import type { Giver } from '@/core/breed';

export const CLOTH = '#33475b';
/** The threads: of the first parent, of the second, of both, and of what is new. */
export const THREADS: Readonly<Record<Giver, string>> = { a: '#fbf3e2', b: '#f4b79f', both: '#fbf3e2', new: '#bfe0a8' };

export function laceSvg(pattern: Pattern, params: ParamSet, givers: readonly Giver[]): string {
  const L = layoutChart(pattern.graph, params), b = L.bounds, w = b.maxX - b.minX, h = b.maxY - b.minY, side = 1.06 * Math.max(w, h), x = (b.minX + b.maxX) / 2 - side / 2, y = (b.minY + b.maxY) / 2 - side / 2, o = { feet: scFeet(L.nodes) };
  const by = new Map<Giver, { d: string; f: string }>();
  for (const n of L.nodes) { const g = glyph(n, o), who = givers[n.round] ?? givers[givers.length - 1] ?? 'both', q = by.get(who) ?? { d: '', f: '' }; q.d += g.stroke; q.f += g.fill; by.set(who, q); }
  const all = [...by], round = (d: string) => d.replace(/-?\d+\.\d{3,}/g, (v) => (+v).toFixed(2));
  const lines = all.map(([who, q]) => { const d = round(q.d), f = round(q.f); return `<path d="${d}" stroke="${THREADS[who]}"/>${f ? `<path d="${f}" fill="${THREADS[who]}" stroke="none"/>` : ''}`; });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${x.toFixed(2)} ${y.toFixed(2)} ${side.toFixed(2)} ${side.toFixed(2)}" width="600" height="600"><rect x="${x.toFixed(2)}" y="${y.toFixed(2)}" width="${side.toFixed(2)}" height="${side.toFixed(2)}" fill="${CLOTH}"/>`
    + `<g fill="none" stroke-width="${(Math.max(0.16, side / 260)).toFixed(3)}" stroke-linecap="round" stroke-linejoin="round">${lines.join('')}</g></svg>`;
}
/** The same picture in the thread of one parent: what a parent looks like beside the litter. */
export const inThread = (url: string, who: 'a' | 'b'): string => (url.startsWith('data:image/svg') ? url.replace(/%23(?:fbf3e2|f4b79f|bfe0a8)/g, `%23${THREADS[who].slice(1)}`) : url);
export const svgUrl = (svg: string) => `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
