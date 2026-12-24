/** Colour words of yarn, with a colour to draw them in, and the palette a pasted pattern uses. */
import { COLOR_KEY_RE } from '../notation/headers';
import { isP, isW, type Tok } from './words';

export const COLOURS: Record<string, string> = {
  white: '#fbfaf5', cream: '#f2ead8', ivory: '#f4efdf', ecru: '#e8dfc8', oatmeal: '#e9dfcc', beige: '#dccbb0', tan: '#c9a77c', sand: '#dcc9a3', natural: '#ece2cc', vanilla: '#f3e5b5',
  black: '#2b2b2b', grey: '#9a9a98', gray: '#9a9a98', charcoal: '#4a4a48', silver: '#c4c6c8',
  red: '#c0392b', crimson: '#a9202c', burgundy: '#6d1f2f', wine: '#6e2436', maroon: '#6b2230', scarlet: '#c8202c', cherry: '#a81c33', cranberry: '#9c2740', raspberry: '#b3315f',
  pink: '#e8a5b8', rose: '#d98a9b', blush: '#eec6c4', coral: '#e76f51', salmon: '#e8907c', peach: '#f3b48f', magenta: '#b8337f', fuchsia: '#c2348a',
  orange: '#e67e22', rust: '#a5512a', terracotta: '#b9603f', copper: '#a8623d', apricot: '#f0aa74', pumpkin: '#d9691e',
  yellow: '#f2c744', mustard: '#c99a2e', gold: '#d4a53a', lemon: '#f3e066', butter: '#f6d98b', straw: '#e3cc82',
  green: '#4f8a4c', sage: '#a3b18a', moss: '#588157', olive: '#7b7a3a', mint: '#a9d8bf', lime: '#a6c63c', emerald: '#1f7a55', forest: '#2f5d3a', leaf: '#5f9a48',
  blue: '#3c6fa8', navy: '#22355b', denim: '#4a6485', sky: '#94c1e0', turquoise: '#39a9a4', teal: '#2a7b7b', aqua: '#6cc5c1', indigo: '#3b3b78', royal: '#2f4fa2',
  purple: '#76448a', lavender: '#b7a3d0', lilac: '#c0a2cc', violet: '#7a55a0', plum: '#6d3357', mauve: '#b08aa3', aubergine: '#4b2a45',
  brown: '#7a5230', chocolate: '#4e3222', coffee: '#5d4431', caramel: '#b97a3d', cinnamon: '#a25b32', walnut: '#6b4f3a', camel: '#bd9360', chestnut: '#7d4327',
};
const SHADE = new Set(['light', 'dark', 'pale', 'bright', 'deep', 'soft', 'dusty', 'baby', 'hot', 'dusky', 'warm', 'cool', 'leaf', 'sky', 'royal', 'navy', 'forest', 'mint', 'olive', 'mustard', 'burnt', 'off', 'powder']);

export interface PaletteEntry { key: string; name: string; hex?: string; /** the words it goes by, lower case */ words: string[] }

export class Palette {
  readonly entries: PaletteEntry[] = [];

  /** A colour the pattern defines or mentions; returns its key. */
  add(name: string, wanted?: string): string {
    const words = name.toLowerCase().trim();
    const found = this.entries.find((e) => (wanted && e.key === wanted) || (words && e.words.includes(words)));
    if (found) { if (words && !found.words.includes(words)) { found.words.push(words); if (found.name === found.key) found.name = name.trim(); this.colour(found); } return found.key; }
    let key = wanted && COLOR_KEY_RE.test(wanted) && !/^(RS|WS)$/.test(wanted) ? wanted : '';
    if (!key || this.entries.some((e) => e.key === key)) key = [...'ABCDEFGHIJKLMNOPQRSTUVWXYZ'].find((k) => !this.entries.some((e) => e.key === k)) ?? `C${this.entries.length}`;
    const e: PaletteEntry = { key, name: name.trim() || key, words: words ? [words] : [] };
    if (wanted && wanted !== key) e.words.push(wanted.toLowerCase());
    this.colour(e);
    this.entries.push(e);
    return key;
  }

  private colour(e: PaletteEntry): void {
    if (e.hex) return;
    for (const w of e.name.toLowerCase().split(/[^a-z]+/).reverse()) if (Object.hasOwn(COLOURS, w)) { e.hex = COLOURS[w]; return; }
  }

  /** `A coral #e76f51; B leaf green #5f9a48` */
  header(): string { return this.entries.map((e) => `${e.key} ${e.name.replace(/[;,#]/g, ' ').trim()}${e.hex ? ` ${e.hex}` : ''}`).join('; '); }
}

/** A colour name at this word: "red", "leaf green", "light blue". */
export function colourName(t: Tok[], i: number): { name: string; len: number } | undefined {
  const a = t[i], b = t[i + 1];
  if (!a || a.k !== 'word') return undefined;
  const low = a.raw.toLowerCase();
  const bl = b?.k === 'word' ? b.raw.toLowerCase() : '';
  if (SHADE.has(low) && Object.hasOwn(COLOURS, bl)) return { name: `${a.raw} ${b!.raw}`, len: 2 };
  if (low === 'off' && isP(b, '-') && t[i + 2]?.raw.toLowerCase() === 'white') return { name: 'off white', len: 3 };
  if (Object.hasOwn(COLOURS, low)) return { name: a.raw, len: 1 };
  return undefined;
}

/**
 * The colour named at word `i`: a key of the palette ("B", "MC", "color 2"), a name it holds, or —
 * `free` — any colour word, which then joins the palette.
 */
export function colourAt(p: Palette, t: Tok[], i: number, free = true): { key: string; len: number } | undefined {
  let k = i;
  while (isW(t[k], 'color', 'yarn', 'the') && k < i + 3) k++;
  const a = t[k];
  if (!a || a.k === 'p') return undefined;
  const after = k - i;
  const named = isW(t[k - 1], 'color', 'yarn') && k > i;
  // "color A", "B", "MC", "color 2"
  const raw = a.raw;
  if (/^[A-Z][A-Z0-9]{0,2}$/.test(raw) || (named && (/^[a-z]$/i.test(raw) || a.k === 'num'))) {
    const e = p.entries.find((x) => x.key === raw.toUpperCase() || x.words.includes(raw.toLowerCase()) || x.words.includes(`color ${raw.toLowerCase()}`));
    if (e) return { key: e.key, len: after + 1 };
    if (named && a.k !== 'num') return { key: p.add('', raw.toUpperCase()), len: after + 1 };
    if (named && a.k === 'num') return { key: p.add(`color ${raw}`), len: after + 1 };
    return undefined;
  }
  const n = colourName(t, k);
  // a name the palette holds, up to three words
  for (let len = 3; len >= 1; len--) {
    const words = t.slice(k, k + len);
    if (words.length < len || words.some((x) => x.k === 'p')) continue;
    const s = words.map((x) => x.raw.toLowerCase()).join(' ');
    const e = p.entries.find((x) => x.words.includes(s));
    if (e) return { key: e.key, len: after + len };
  }
  if (n && free) return { key: p.add(n.name), len: after + n.len };
  return undefined;
}
