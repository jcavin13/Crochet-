// Colours of the yarn look: the pattern's own yarns, or a plain yarn that reads on the page.
import { mix, type ColorInputs, type Palette, type RGB } from './topology';

/** The yarn of a pattern that names no colours. */
export const plainYarn = (p: Pick<Palette, 'dark'>): RGB => (p.dark ? [0.87, 0.80, 0.70] : [0.44, 0.60, 0.62]);

const LINEAR = Uint8Array.from({ length: 256 }, (_, v) => { const c = v / 255; return Math.round(255 * (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)); });
const byte = (v: number) => LINEAR[Math.max(0, Math.min(255, Math.round(v * 255)))];

/** Linear colour bytes per stitch, with the marked stitch and a tapped join picked out. */
export function yarnColors(n: number, c: ColorInputs, highlight?: number): Uint8Array {
  const out = new Uint8Array(3 * n), plain = plainYarn(c.palette);
  for (let i = 0; i < n; i++) {
    let col: RGB = c.yarn?.[i] ?? plain;
    if (c.focus) col = c.focus.has(i) ? mix(col, c.palette.highlight, 0.75) : mix(col, c.palette.bg, 0.6);
    if (i === highlight) col = mix(col, c.palette.highlight, 0.9);
    out[3 * i] = byte(col[0]); out[3 * i + 1] = byte(col[1]); out[3 * i + 2] = byte(col[2]);
  }
  return out;
}
