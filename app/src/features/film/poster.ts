// The picture of a film around the piece itself: ground, a thin line that shows how far it is, the pattern's name at the end.
import type { Palette, RGB } from '@/features/sim/topology';

export interface Frills { line: boolean; name: string | null }
/** The ground, its middle and its edge: light and dark. */
export const GROUND: [[RGB, RGB], [RGB, RGB]] = [[[1, 0.988, 0.965], [0.905, 0.87, 0.8]], [[0.2, 0.18, 0.16], [0.1, 0.09, 0.08]]];
const css = (c: RGB) => `rgb(${c.map((v) => Math.round(255 * v)).join(' ')})`;

/** `t`: seconds shown so far; `making`: part of the work done 0…1; `card` 0…1: how far the name has come up. */
export function paintPoster(g: CanvasRenderingContext2D, piece: CanvasImageSource, w: number, h: number, palette: Pick<Palette, 'dark'>, f: Frills, making: number, card: number) {
  const ground = g.createRadialGradient(w / 2, 0.42 * h, 0, w / 2, 0.42 * h, 0.75 * Math.max(w, h));
  const [a, b] = GROUND[palette.dark ? 1 : 0];
  ground.addColorStop(0, css(a)); ground.addColorStop(1, css(b));
  g.globalAlpha = 1;
  g.fillStyle = ground; g.fillRect(0, 0, w, h);
  g.drawImage(piece, 0, 0, w, h);
  const ink = palette.dark ? '#f4efe4' : '#2a241d', u = Math.min(w, h) / 1080;
  if (f.line) {
    const x = 60 * u, y = h - 40 * u, long = w - 2 * x;
    g.lineCap = 'round'; g.lineWidth = 6 * u;
    g.globalAlpha = 0.16; g.strokeStyle = ink; g.beginPath(); g.moveTo(x, y); g.lineTo(x + long, y); g.stroke();
    g.globalAlpha = 1; g.strokeStyle = palette.dark ? '#e08a6d' : '#a3412a'; g.beginPath(); g.moveTo(x, y); g.lineTo(x + long * Math.max(1e-3, making), y); g.stroke();
  }
  if (f.name && card > 0) {
    let size = 58 * u;
    const font = (s: number) => `600 ${s}px "Iowan Old Style", "Palatino Linotype", Palatino, Georgia, serif`;
    g.font = font(size);
    let text = f.name;
    const room = w - 120 * u;
    while (g.measureText(text).width > room && size > 34 * u) { size -= 2 * u; g.font = font(size); }
    while (g.measureText(text).width > room && text.length > 4) text = `${text.slice(0, -2).trimEnd()}…`;
    g.globalAlpha = card; g.fillStyle = ink; g.textAlign = 'center'; g.textBaseline = 'alphabetic';
    g.fillText(text, w / 2, h - 78 * u + 14 * u * (1 - card));
  }
  g.globalAlpha = 1;
}
