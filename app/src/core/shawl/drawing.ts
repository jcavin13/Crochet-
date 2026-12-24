/**
 * The blocking plan: the shawl from above on a board ruled in squares of 10 cm, the wire along its long edge, a pin in every point,
 * and what to measure. Drawn from the same places as the app's Blocked view, at the size the pattern gives.
 */
import { boardScale } from './plan';
import { cm, halfCm } from './text';
import type { ShawlPlan } from './types';

const INK = '#3b3a36', SOFT = '#8d877b', WIRE = '#3f6f8f', PIN = '#b4532a', CLOTH = '#efe7d6', PAPER = '#fffdf8', RULE = '#e9e3d6';
const f = (x: number) => (Math.round(x * 100) / 100).toString();
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;');

export function blockingPlan(p: ShawlPlan): string {
  const s = p.layout, last = p.rows - 1, k = boardScale(s, p.size);
  // cm, x to the right and y down, the middle of the long edge (or the neck) at 0
  const at = (x: number, y: number): [number, number] => [x * k, -y * k], node = (i: number) => at(s.qx[i], s.qy[i]);
  const tips = Array.from({ length: p.pins.points }, (_, q) => at(p.pins.targets[2 * q], p.pins.targets[2 * q + 1]));
  const wire = [...s.ends.slice(0, last).map((e) => node(e[0])).reverse(), ...s.ends.slice(0, last).map((e) => node(e[1]))];
  const whole = [tips[0], ...wire, tips[tips.length - 1]], line = (pts: readonly [number, number][]) => pts.map(([x, y], q) => `${q ? 'L' : 'M'}${f(x)} ${f(y)}`).join('');
  const edge = (r: number, out = s.d[r]) => Array.from({ length: 81 }, (_, q) => at(...s.at(r, q / 80, out)));
  const low = Math.max(...tips.map((t) => t[1])), high = Math.min(...whole.map((t) => t[1])), left = tips[0][0], right = tips[tips.length - 1][0], half = Math.max(-left, right);
  const pad = p.size.rise >= 0.5 ? 19 : 12, x0 = -half - pad, y0 = high - 14, w = 2 * (half + pad), h = low - y0 + 20, fs = w / 52, out: string[] = [];
  const text = (x: number, y: number, t: string, o: { anchor?: string; size?: number; color?: string; bold?: boolean } = {}) => out.push(`<text x="${f(x)}" y="${f(y)}" font-size="${f(fs * (o.size ?? 1))}" text-anchor="${o.anchor ?? 'middle'}" fill="${o.color ?? INK}"${o.bold ? ' font-weight="600"' : ''}>${esc(t)}</text>`);
  const arrow = (xa: number, ya: number, xb: number, yb: number) => out.push(`<path d="M${f(xa)} ${f(ya)}L${f(xb)} ${f(yb)}" stroke="${INK}" stroke-width="0.25" marker-start="url(#sp-a)" marker-end="url(#sp-a)"/>`);
  out.push(`<rect x="${f(x0)}" y="${f(y0)}" width="${f(w)}" height="${f(h)}" fill="${PAPER}"/>`);
  let rule = '';
  for (let x = Math.ceil(x0 / 10) * 10; x <= x0 + w; x += 10) rule += `M${x} ${f(y0)}V${f(y0 + h)}`;
  for (let y = Math.ceil(y0 / 10) * 10; y <= y0 + h; y += 10) rule += `M${f(x0)} ${y}H${f(x0 + w)}`;
  out.push(`<path d="${rule}" stroke="${RULE}" stroke-width="0.2" fill="none"/>`);
  out.push(`<path d="${line(whole)}${line(tips.slice().reverse()).replace('M', 'L')}Z" fill="${CLOTH}"/>`);
  // how the rows lie, every few of them
  const step = Math.max(3, Math.round(p.rows / 9));
  let rows = '';
  for (let r = step - 1; r < p.rows - p.borderRows; r += step) rows += line(edge(r));
  out.push(`<path d="${rows}" stroke="${SOFT}" stroke-opacity="0.5" stroke-width="0.2" fill="none"/>`);
  out.push(`<path d="${line(tips)}" stroke="${SOFT}" stroke-width="0.3" fill="none"/>`);
  if (p.design.shape === 'triangle') out.push(`<path d="M0 0V${f(low)}" stroke="${SOFT}" stroke-width="0.3" stroke-dasharray="1.2 1"/>`);
  out.push(`<path d="${line(whole)}" stroke="${WIRE}" stroke-width="0.7" fill="none" stroke-linecap="round" stroke-linejoin="round"/>`);
  out.push(...tips.map(([x, y]) => `<circle cx="${f(x)}" cy="${f(y)}" r="0.75" fill="${PIN}"/>`));
  // the measures
  const top = high - 5, mid = p.size.depth, neck = Math.min(wire[wire.length >> 1][1], 0);
  arrow(left, top, right, top); text(0, top - 1.2, `${cm(p.size.span)} cm from tip to tip`, { bold: true });
  out.push(`<path d="M${f(left)} ${f(top - 1)}V${f(tips[0][1])}M${f(right)} ${f(top - 1)}V${f(tips[tips.length - 1][1])}" stroke="${INK}" stroke-width="0.12"/>`);
  const inside = p.design.shape === 'triangle' ? 2.2 : 0;
  arrow(inside, neck + 1, inside, neck + mid - 1); text(inside + 1.4, neck + mid * 0.52, `${cm(mid)} cm`, { anchor: 'start', bold: true });
  if (p.size.rise >= 0.5) { const x = right + 4; arrow(x, tips[tips.length - 1][1], x, neck); text(x + 1, 0.5 * (tips[tips.length - 1][1] + neck), `${cm(p.size.rise)} cm`, { anchor: 'start', size: 0.9 }); }
  // two neighbouring points on the left wing
  const q = Math.max(1, Math.round((p.pins.points - 1) * 0.22)), [px, py] = tips[q], [rx, ry] = tips[q + 1], gap = Math.hypot(rx - px, ry - py), nx = -(ry - py) / gap, ny = (rx - px) / gap;
  arrow(px + 3 * nx, py + 3 * ny, rx + 3 * nx, ry + 3 * ny); text(0.5 * (px + rx) + 4 * nx, 0.5 * (py + ry) + 4 * ny + fs * 0.8, `${halfCm(p.apart)} cm`, { anchor: 'end', size: 0.9 });
  const y = low + 7, spine = p.design.shape === 'triangle' ? 1 : 0, points = p.pins.points - 2 - spine;
  text(x0 + 3, y, `Wire through the row ends${p.design.shape !== 'crescent' ? '' : p.size.neck >= 0.5 ? `; the middle of the neck ${cm(p.size.neck)} cm above its lowest places` : ', in one even curve'}`, { anchor: 'start', color: WIRE });
  text(x0 + 3, y + fs * 1.5, `${p.pins.points} pins: both tips, ${spine ? 'the end of the spine, ' : ''}${p.pins.pointed ? `${points} points` : `${points} along the edge`}`, { anchor: 'start', color: PIN });
  text(x0 + w - 3, y, 'One square is 10 cm', { anchor: 'end', color: SOFT }); text(x0 + w - 3, y + fs * 1.5, 'Thin lines: how the rows lie', { anchor: 'end', color: SOFT });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f(x0)} ${f(y0)} ${f(w)} ${f(h)}" font-family="Inter, system-ui, sans-serif" role="img" aria-label="${esc(`Blocking plan for ${p.design.title}`)}"><defs><marker id="sp-a" viewBox="0 0 6 6" refX="5.4" refY="3" markerWidth="7" markerHeight="7" orient="auto-start-reverse"><path d="M0.6 0.8L5.4 3L0.6 5.2" fill="none" stroke="${INK}" stroke-width="0.9"/></marker></defs>${out.join('')}</svg>`;
}
