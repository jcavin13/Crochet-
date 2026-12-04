/**
 * Mandala colour: ready palettes (as data) and colour planners — a colour key per round, centre
 * out. The pattern carries them as real colour changes (notation.md 3.10): a `colors:` header in
 * the blanket studio's / motif designer's form (`A Sand #e8d8b8; B Terracotta #c46a4a`) and the
 * colour on the label of every round where it changes (`Rnd 3 (B):`).
 */
import { prng } from '../random';
import type { ColorPlanKind, MandalaColor, MandalaColorPlan, MandalaRound } from './types';

export const KEYS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');

export interface MandalaPalette {
  id: string;
  name: string;
  /** What kind of palette (for the picker's grouping). */
  kind: 'muted' | 'bright' | 'rainbow' | 'mono' | 'two';
  colors: { name: string; hex: string }[];
}

export const MANDALA_PALETTES: MandalaPalette[] = [
  { id: 'desert', name: 'Desert', kind: 'muted', colors: [
    { name: 'Sand', hex: '#e8d8b8' }, { name: 'Terracotta', hex: '#c46a4a' }, { name: 'Mustard', hex: '#d9a441' },
    { name: 'Sage', hex: '#8fa685' }, { name: 'Dusty rose', hex: '#c99a9e' }, { name: 'Slate', hex: '#4f5d6b' }] },
  { id: 'boho', name: 'Boho', kind: 'muted', colors: [
    { name: 'Cream', hex: '#f3ead8' }, { name: 'Blush', hex: '#e3b5a4' }, { name: 'Rust', hex: '#b5562f' },
    { name: 'Olive', hex: '#7a7d3c' }, { name: 'Teal', hex: '#2f6f6a' }, { name: 'Plum', hex: '#5d3a52' }] },
  { id: 'bright', name: 'Bright', kind: 'bright', colors: [
    { name: 'Hot pink', hex: '#e83f8a' }, { name: 'Tangerine', hex: '#f58a2b' }, { name: 'Sunshine', hex: '#f7d038' },
    { name: 'Lime', hex: '#8cc63f' }, { name: 'Turquoise', hex: '#1fb5c4' }, { name: 'Royal', hex: '#3b4cc0' }] },
  { id: 'rainbow', name: 'Rainbow', kind: 'rainbow', colors: [
    { name: 'Red', hex: '#d93b3b' }, { name: 'Orange', hex: '#f08a2c' }, { name: 'Yellow', hex: '#f4d03f' },
    { name: 'Green', hex: '#4caf50' }, { name: 'Blue', hex: '#3f7fd1' }, { name: 'Indigo', hex: '#4b3fa8' }, { name: 'Violet', hex: '#8e4fb0' }] },
  { id: 'ocean', name: 'Ocean ramp', kind: 'mono', colors: [
    { name: 'Ice', hex: '#e3f1f6' }, { name: 'Sky', hex: '#a9d3e3' }, { name: 'Sea', hex: '#5aa5c0' },
    { name: 'Ocean', hex: '#2a7097' }, { name: 'Deep', hex: '#1a4a6b' }, { name: 'Ink', hex: '#0f2a40' }] },
  { id: 'rose', name: 'Rose ramp', kind: 'mono', colors: [
    { name: 'Shell', hex: '#fbe6ea' }, { name: 'Petal', hex: '#f3b9c4' }, { name: 'Rose', hex: '#e07a90' },
    { name: 'Raspberry', hex: '#b84463' }, { name: 'Wine', hex: '#7a2440' }] },
  { id: 'navy-cream', name: 'Navy & cream', kind: 'two', colors: [{ name: 'Navy', hex: '#1f2a4d' }, { name: 'Cream', hex: '#f2ead8' }] },
  { id: 'red-white', name: 'Red & white', kind: 'two', colors: [{ name: 'Scarlet', hex: '#c62f2f' }, { name: 'White', hex: '#f7f5f0' }] },
];

export function paletteOf(colors: { name: string; hex: string }[]): MandalaColor[] {
  return colors.slice(0, KEYS.length).map((c, i) => ({ key: KEYS[i], name: c.name, hex: c.hex.toLowerCase() }));
}
export const paletteById = (id: string) => MANDALA_PALETTES.find((p) => p.id === id);
export const DEFAULT_MANDALA_PALETTE = paletteOf(MANDALA_PALETTES[0].colors);

export const COLOR_PLANS: { kind: ColorPlanKind; name: string; blurb: string }[] = [
  { kind: 'cycle', name: 'Every round new', blurb: 'Each round in the next colour, cycling through the palette.' },
  { kind: 'bands', name: 'Bands', blurb: 'Two or three rounds per colour: wider rings.' },
  { kind: 'gradient', name: 'Gradient', blurb: 'From the first colour at the centre to the last at the edge.' },
  { kind: 'mirror', name: 'Mirrored', blurb: 'Out through the palette and back again: A B C D C B A …' },
  { kind: 'random', name: 'Random', blurb: 'Seeded random colours, never the same in two rounds side by side.' },
  { kind: 'single', name: 'One colour', blurb: 'The whole mandala in colour A — the texture alone.' },
];

/** The colour plan's key for each of `n` rounds, centre out. */
export function planRoundColors(plan: MandalaColorPlan, n: number, keys: string[]): string[] {
  const K = keys.length;
  if (!K) return Array.from({ length: n }, () => 'A');
  const off = Math.max(0, Math.round(plan.offset ?? 0));
  const at = (i: number) => keys[((i % K) + K) % K];
  switch (plan.kind) {
    case 'single': return Array.from({ length: n }, () => keys[0]);
    case 'cycle': return Array.from({ length: n }, (_, i) => at(i + off));
    case 'bands': {
      const b = Math.min(4, Math.max(2, Math.round(plan.band ?? 2)));
      return Array.from({ length: n }, (_, i) => at(Math.floor(i / b) + off));
    }
    case 'gradient': return Array.from({ length: n }, (_, i) => keys[Math.min(K - 1, Math.floor((i * K) / Math.max(1, n)))]);
    case 'mirror': {
      if (K === 1) return Array.from({ length: n }, () => keys[0]);
      const per = 2 * K - 2;
      return Array.from({ length: n }, (_, i) => { const x = (i + off) % per; return keys[x < K ? x : per - x]; });
    }
    case 'random': {
      const rnd = prng(((plan.seed ?? 1) * 2654435761) >>> 0);
      let prev = -1;
      return Array.from({ length: n }, () => {
        let c = Math.floor(rnd() * K);
        if (K > 1 && c === prev) c = (c + 1 + Math.floor(rnd() * (K - 1))) % K;
        prev = c;
        return keys[c];
      });
    }
  }
}

/**
 * Colour of every planned round: the plan, then each layer's hand-tapped colour on the rounds made
 * for that layer (its own round and any round added for it). `sources[i]` = the layer index of
 * planned round i.
 */
export function roundColorsOf(plan: MandalaColorPlan, sources: number[], layers: MandalaRound[], palette: MandalaColor[]): string[] {
  const keys = palette.map((c) => c.key);
  const planned = planRoundColors(plan, sources.length, keys);
  return sources.map((src, i) => {
    const own = layers[src]?.color;
    return own && keys.includes(own) ? own : planned[i];
  });
}

/** "A Sand #e8d8b8; B Terracotta #c46a4a" — the colors: header, used keys only, palette order. */
export function colorsHeader(palette: MandalaColor[], used: Set<string>): string {
  return palette.filter((c) => used.has(c.key)).map((c) => `${c.key} ${c.name} ${c.hex}`).join('; ');
}

/** A new colour plan for "recolour": keeps the palette, changes the plan and its seed. */
export function recolourPlan(seed: number, keys: number): { plan: MandalaColorPlan; rotate: number } {
  const r = prng((seed * 7919 + 101) >>> 0);
  const kinds: ColorPlanKind[] = keys > 2 ? ['cycle', 'bands', 'gradient', 'mirror', 'random', 'random'] : ['cycle', 'bands', 'random'];
  const kind = kinds[Math.floor(r() * kinds.length)];
  const plan: MandalaColorPlan = { kind };
  if (kind === 'bands') plan.band = r() < 0.6 ? 2 : 3;
  if (kind === 'random') plan.seed = 1 + Math.floor(r() * 1e6);
  if (kind === 'cycle' || kind === 'bands' || kind === 'mirror') plan.offset = Math.floor(r() * Math.max(1, keys));
  return { plan, rotate: Math.floor(r() * Math.max(1, keys)) };
}

/** Is a hex colour light (for ink on a swatch)? */
export function isLight(hex: string): boolean {
  const m = /^#?([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return true;
  const v = parseInt(m[1], 16);
  const [r, g, b] = [(v >> 16) & 255, (v >> 8) & 255, v & 255].map((c) => { const x = c / 255; return x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b > 0.36;
}
