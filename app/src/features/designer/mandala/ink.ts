// Text on a yarn-colour swatch (a11y pass 2026-12-11): whichever of the dark and light inks has
// the higher contrast with the swatch. `isLight` (a luminance cut at 0.36) put light ink on mid
// greens and terracottas, at 2.5:1.
export const DARK_INK = '#1d1a16';
export const LIGHT_INK = '#fffaf2';

function luminance(hex: string): number | undefined {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return undefined;
  const v = parseInt(m[1], 16);
  const [r, g, b] = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export const contrast = (a: string, b: string): number => {
  const x = luminance(a) ?? 1, y = luminance(b) ?? 1;
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
};

export const inkOn = (hex: string): string => (contrast(hex, DARK_INK) >= contrast(hex, LIGHT_INK) ? DARK_INK : LIGHT_INK);
