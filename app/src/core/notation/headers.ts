/**
 * Structured header values (notation.md 1, 3.10, 3.11): the `colors:` palette and the `shape:` /
 * `shape-from:` declaration. Pure helpers shared by the parser, the compiler and the tools.
 */
import type { PaletteEntry } from './ast';

/** A palette key: an upper-case letter, then up to three letters or digits (A, B, MC, CC1). */
export const COLOR_KEY_RE = /^[A-Z][A-Z0-9]{0,3}$/;

/**
 * The `colors:` header as a palette, or undefined when it is free text. Entries are separated by
 * `;` (or `,` when there is no `;`); each is `KEY name [#hex]`, the key optionally followed by `=`
 * or `:` — "A Oatmeal #e9dfcc; B Sage #a3b18a" (the blanket studio's form), "A=Oatmeal #E8DCC8,
 * B=Sage #9CAF88", "MC: cream". Keys are case-sensitive as written; a repeated key keeps its first
 * definition.
 */
export function parsePalette(value: string): PaletteEntry[] | undefined {
  const v = value.trim();
  if (!v) return undefined;
  const parts = (v.includes(';') ? v.split(';') : v.split(',')).map((x) => x.trim()).filter(Boolean);
  const out: PaletteEntry[] = [];
  for (const part of parts) {
    const m = /^([A-Za-z][A-Za-z0-9]{0,3})\s*(?:=|:|\s)\s*(.*?)\s*(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})?\s*$/.exec(part)
      ?? /^([A-Za-z][A-Za-z0-9]{0,3})\s*(#[0-9a-fA-F]{6}|#[0-9a-fA-F]{3})?\s*$/.exec(part);
    if (!m) return undefined;
    const key = m[1];
    if (!COLOR_KEY_RE.test(key)) return undefined;
    const hasName = m.length === 4;
    const name = hasName ? m[2].trim() : '';
    const hex = (hasName ? m[3] : m[2])?.toLowerCase();
    if (out.some((e) => e.key === key)) continue; // a repeated key: the first definition stands
    out.push({ key, name: name || key, ...(hex ? { hex: hex.length === 4 ? `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}` : hex } : {}) });
  }
  return out.length ? out : undefined;
}

/** Palette key as the palette spells it (case-insensitive match), or undefined. */
export function paletteKey(palette: PaletteEntry[] | undefined, key: string): string | undefined {
  if (!palette) return undefined;
  const k = key.toLowerCase();
  return palette.find((e) => e.key.toLowerCase() === k)?.key;
}

/** "colour B (Sage)" */
export function colorLabel(palette: PaletteEntry[] | undefined, key: string): string {
  const e = palette?.find((p) => p.key === key);
  return e && e.name && e.name !== key ? `${key} (${e.name})` : key;
}

/** Declared outline of a piece (notation.md 3.11). n = 0: circle; rect: a rectangle (corners not evenly spaced). */
export interface ShapeDecl { n: number; rect?: boolean; name: string }

export const SHAPE_SIDES: Record<string, number> = { circle: 0, triangle: 3, square: 4, pentagon: 5, hexagon: 6, heptagon: 7, octagon: 8, rectangle: 4 };

/** `shape:` value → declaration, or undefined when it is not one of the shapes. */
export function parseShape(value: string): ShapeDecl | undefined {
  const v = value.trim().toLowerCase().replace(/\s+/g, ' ');
  if (v in SHAPE_SIDES) return { n: SHAPE_SIDES[v], name: v, ...(v === 'rectangle' ? { rect: true } : {}) };
  const m = /^(?:polygon|n-?gon) ?(\d+)$/.exec(v) ?? /^(\d+)-?gon$/.exec(v);
  if (m) {
    const n = parseInt(m[1], 10);
    if (n >= 3 && n <= 12) return { n, name: shapeWord(n) };
  }
  return undefined;
}

const WORDS: Record<number, string> = { 3: 'triangle', 4: 'square', 5: 'pentagon', 6: 'hexagon', 7: 'heptagon', 8: 'octagon' };
/** "square", "hexagon", "10-gon" */
export const shapeWord = (n: number) => WORDS[n] ?? `${n}-gon`;

/** `shape-from:` value → round number (the N of "Rnd N"), or undefined. */
export function parseShapeFrom(value: string): number | undefined {
  const m = /^\s*(?:(?:rnds?|rounds?|r)\s*)?(\d+)\s*$/i.exec(value);
  return m ? parseInt(m[1], 10) : undefined;
}
