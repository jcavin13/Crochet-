/**
 * The blocking plan: the shawl from above on a board ruled in squares of 10 cm, the wire along its long edge, a pin in every point,
 * and what to measure. Drawn from the same places as the app's Blocked view, at the size the pattern gives.
 */
import { boardScale } from './plan';
import { cm, halfCm } from './text';
import type { ShawlSheet } from './types';

const INK = '#3b3a36', SOFT = '#8d877b', WIRE = '#3f6f8f', PIN = '#b4532a', CLOTH = '#efe7d6', PAPER = '#fffdf8', RULE = '#e9e3d6';
const f = (x: number) => (Math.round(x * 100) / 100).toString();
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

/** What stands beside the drawing: the wire, the pins, and how to read it. */
export function planWords(p: ShawlSheet): { wire: string; pins: string; square: string; lines: string } {
  const spine = p.design.shape === 'triangle' ? 1 : 0, points = p.points - 2 - spine;
  return {
    wire: `Wire through the row ends${p.design.shape !== 'crescent' ? '' : p.size.neck >= 0.5 ? `; the middle of the neck ${cm(p.size.neck)} cm above its lowest places` : ', in one even curve'}`,
    pins: `${p.points} pins: both tips, ${spine ? 'the end of the spine, ' : ''}${p.pointed ? `${points} points` : `${points} along the edge`}`, square: 'One square is 10 cm', lines: 'Thin lines: how the rows lie',
  };
}

/**
 * `narrow`: for a phone. The whole shawl with large lettering and stronger lines, no margins for words: they stand below it as text
 * (`planWords`). `mark`: the name of the arrowhead, where several plans stand on one page.
 */
export function blockingPlan(p: ShawlSheet, { narrow = false, mark = 'sp-a' }: { narrow?: boolean; mark?: string } = {}): string {
  const k = boardScale(p);
  // cm, x to the right and y down, the middle of the long edge (or the neck) at 0
  const place = ([x, y]: readonly [number, number]): [number, number] => [x * k, -y * k];
  const tips = p.board.tips.map(place), wire = p.board.wire.map(place);
  const whole = [tips[0], ...wire, tips[tips.length - 1]], line = (pts: readonly [number, number][]) => pts.map(([x, y], q) => `${q ? 'L' : 'M'}${f(x)} ${f(y)}`).join('');
  const low = Math.max(...tips.map((t) => t[1])), high = Math.min(...whole.map((t) => t[1])), left = tips[0][0], right = tips[tips.length - 1][0], half = Math.max(-left, right);
  const rises = p.size.rise >= 0.5, pad = narrow ? 4 : rises ? 19 : 12, x0 = -half - pad, w = 2 * (half + pad), fs = w / (narrow ? 22 : 52), y0 = narrow ? high - 6 - 1.5 * fs : high - 14, h = low - y0 + (narrow ? 4 : 20), out: string[] = [], thick = (x: number) => f(narrow ? 1.8 * x : x);
  const text = (x: number, y: number, t: string, o: { anchor?: string; size?: number; color?: string; bold?: boolean } = {}) => out.push(`<text x="${f(x)}" y="${f(y)}" font-size="${f(fs * (o.size ?? 1))}" text-anchor="${o.anchor ?? 'middle'}" fill="${o.color ?? INK}"${o.bold ? ' font-weight="600"' : ''}>${esc(t)}</text>`);
  const arrow = (xa: number, ya: number, xb: number, yb: number) => out.push(`<path d="M${f(xa)} ${f(ya)}L${f(xb)} ${f(yb)}" stroke="${INK}" stroke-width="${thick(0.25)}" marker-start="url(#${mark})" marker-end="url(#${mark})"/>`);
  out.push(`<rect x="${f(x0)}" y="${f(y0)}" width="${f(w)}" height="${f(h)}" fill="${PAPER}"/>`);
  let rule = '';
  for (let x = Math.ceil(x0 / 10) * 10; x <= x0 + w; x += 10) rule += `M${x} ${f(y0)}V${f(y0 + h)}`;
  for (let y = Math.ceil(y0 / 10) * 10; y <= y0 + h; y += 10) rule += `M${f(x0)} ${y}H${f(x0 + w)}`;
  out.push(`<path d="${rule}" stroke="${RULE}" stroke-width="${thick(0.2)}" fill="none"/>`);
  out.push(`<path d="${line(whole)}${line(tips.slice().reverse()).replace('M', 'L')}Z" fill="${CLOTH}"/>`);
  // how the rows lie, every few of them
  const rows = p.board.rows.map((r) => line(r.map(place))).join('');
  out.push(`<path d="${rows}" stroke="${SOFT}" stroke-opacity="0.5" stroke-width="${thick(0.2)}" fill="none"/>`);
  out.push(`<path d="${line(tips)}" stroke="${SOFT}" stroke-width="${thick(0.3)}" fill="none"/>`);
  if (p.design.shape === 'triangle') out.push(`<path d="M0 0V${f(low)}" stroke="${SOFT}" stroke-width="${thick(0.3)}" stroke-dasharray="${narrow ? '2.4 2' : '1.2 1'}"/>`);
  out.push(`<path d="${line(whole)}" stroke="${WIRE}" stroke-width="${thick(0.7)}" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`);
  out.push(...tips.map(([x, y]) => `<circle cx="${f(x)}" cy="${f(y)}" r="${narrow ? f(Math.min(1.35, 0.36 * p.apart)) : 0.75}" fill="${PIN}"/>`));
  // the measures
  const top = high - 5, mid = p.size.depth, neck = Math.min(wire[wire.length >> 1][1], 0);
  arrow(left, top, right, top); text(0, top - (narrow ? 0.38 * fs : 1.2), `${cm(p.size.span)} cm from tip to tip`, { bold: true });
  out.push(`<path d="M${f(left)} ${f(top - 1)}V${f(tips[0][1])}M${f(right)} ${f(top - 1)}V${f(tips[tips.length - 1][1])}" stroke="${INK}" stroke-width="0.12"/>`);
  const inside = p.design.shape === 'triangle' ? 2.2 : 0;
  arrow(inside, neck + 1, inside, neck + mid - 1); text(inside + (narrow ? 2.4 : 1.4), neck + mid * 0.52, `${cm(mid)} cm`, { anchor: 'start', bold: true });
  // (on a phone there is no room beside the shawl: a crescent's tips are measured over its neck, from a line between them)
  if (rises && narrow) {
    const level = tips[tips.length - 1][1];
    out.push(`<path d="M${f(left)} ${f(level)}H${f(right)}" stroke="${SOFT}" stroke-width="${thick(0.2)}" stroke-dasharray="2.4 2"/>`);
    arrow(0, level + 1, 0, neck - 1); text(2.4, 0.5 * (level + neck) + 0.35 * fs, `${cm(p.size.rise)} cm`, { anchor: 'start', bold: true });
  } else if (rises) { const x = right + 4; arrow(x, tips[tips.length - 1][1], x, neck); text(x + 1, 0.5 * (tips[tips.length - 1][1] + neck), `${cm(p.size.rise)} cm`, { anchor: 'start', size: 0.9 }); }
  // two neighbouring points on the left wing
  const q = Math.max(1, Math.round((p.points - 1) * (narrow && p.design.shape !== 'triangle' ? 0.33 : 0.22))), [px, py] = tips[q], [rx, ry] = tips[q + 1], gap = Math.hypot(rx - px, ry - py), nx = -(ry - py) / gap, ny = (rx - px) / gap;
  // (small, two arrowheads would run into one another: a bracket over the two pins)
  if (narrow) out.push(`<path d="M${f(px + 2 * nx)} ${f(py + 2 * ny)}L${f(px + 3.8 * nx)} ${f(py + 3.8 * ny)}L${f(rx + 3.8 * nx)} ${f(ry + 3.8 * ny)}L${f(rx + 2 * nx)} ${f(ry + 2 * ny)}" stroke="${INK}" stroke-width="${thick(0.3)}" fill="none" stroke-linejoin="round"/>`);
  else arrow(px + 3 * nx, py + 3 * ny, rx + 3 * nx, ry + 3 * ny);
  text(0.5 * (px + rx) + (narrow ? 5 : 4) * nx, 0.5 * (py + ry) + (narrow ? 5 : 4) * ny + fs * (narrow ? 0.6 : 0.8), `${halfCm(p.apart)} cm`, { anchor: 'end', size: 0.9 });
  if (!narrow) {
    const y = low + 7, say = planWords(p);
    text(x0 + 3, y, say.wire, { anchor: 'start', color: WIRE }); text(x0 + 3, y + fs * 1.5, say.pins, { anchor: 'start', color: PIN });
    text(x0 + w - 3, y, say.square, { anchor: 'end', color: SOFT }); text(x0 + w - 3, y + fs * 1.5, say.lines, { anchor: 'end', color: SOFT });
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(x0)} ${f(y0)} ${f(w)} ${f(h)}" font-family="Inter, system-ui, sans-serif" role="img" aria-label="${esc(`Blocking plan for ${p.design.title}`)}"><defs><marker id="${mark}" viewBox="0 0 6 6" refX="5.4" refY="3" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0.6 0.8L5.4 3L0.6 5.2" fill="none" stroke="${INK}" stroke-width="0.9"/></marker></defs>${out.join('')}</svg>`;
}
