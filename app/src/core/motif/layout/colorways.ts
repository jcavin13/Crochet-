/**
 * Colourways: the same design in different colours. A project colourway maps each of the
 * design's colour keys (centre outward) to a key of the project palette. Generators are seeded
 * and deterministic.
 */
import { prng } from '../../generate/random';
import type { MotifColor, MotifColorway, MotifDesign } from '../types';
import type { ProjectColorway } from './spec';

export type ColorwayGenKind = 'rotate' | 'shuffle' | 'fixed-centre' | 'gradient' | 'scrappy';

export interface ColorwayGen {
  kind: ColorwayGenKind;
  count: number;
  seed: number;
  /** palette key kept for the last (joining) round of every colourway; omit to vary it too */
  outer?: string;
  /** palette keys to draw from (default: the whole palette minus `outer`) */
  colors?: string[];
}

export const COLORWAY_GENS: { kind: ColorwayGenKind; name: string; blurb: string }[] = [
  { kind: 'rotate', name: 'Rotate', blurb: 'Shift the palette one step through the rounds for each colourway.' },
  { kind: 'shuffle', name: 'Shuffle', blurb: 'The palette in an order by chance for each colourway.' },
  { kind: 'fixed-centre', name: 'Fixed centre', blurb: 'Same centre everywhere; the rings vary.' },
  { kind: 'gradient', name: 'Gradient', blurb: 'Neighbouring colourways are similar: use with a gradient placement.' },
  { kind: 'scrappy', name: 'Scrappy', blurb: 'Random colours from the palette, one constant joining colour.' },
];

/** The design's colour keys, centre outward (bands first, then any colour without a band). */
export function designKeys(d: Pick<MotifDesign, 'bands' | 'colors'>): string[] {
  const out: string[] = [];
  for (const b of d.bands) if (!out.includes(b.colorKey)) out.push(b.colorKey);
  for (const c of d.colors) if (!out.includes(c.key)) out.push(c.key);
  return out.length ? out : ['A'];
}

const norm = (hex: string) => hex.trim().toLowerCase();

/** Map a design's own colours into the palette (adding missing ones). */
export function adoptDesignColors(palette: MotifColor[], d: Pick<MotifDesign, 'bands' | 'colors'>): { palette: MotifColor[]; map: Record<string, string> } {
  const pal = palette.slice();
  const map: Record<string, string> = {};
  for (const k of designKeys(d)) {
    const c = d.colors.find((x) => x.key === k);
    if (!c) { map[k] = pal[0]?.key ?? 'A'; continue; }
    let p = pal.find((x) => norm(x.hex) === norm(c.hex));
    if (!p) {
      p = { key: nextKey(pal), name: c.name, hex: c.hex };
      pal.push(p);
    }
    map[k] = p.key;
  }
  return { palette: pal, map };
}

export function nextKey(pal: MotifColor[]): string {
  const used = new Set(pal.map((p) => p.key));
  for (const k of 'ABCDEFGHIJKLMNOPQRSTUVWXYZ') if (!used.has(k)) return k;
  let i = 1;
  while (used.has(`Z${i}`)) i++;
  return `Z${i}`;
}

/** Generate colourways for a design from the palette. */
export function generateColorways(d: Pick<MotifDesign, 'bands' | 'colors'>, palette: MotifColor[], gen: ColorwayGen): ProjectColorway[] {
  const keys = designKeys(d);
  const K = keys.length;
  const outer = gen.outer && palette.some((p) => p.key === gen.outer) ? gen.outer : undefined;
  let cols = (gen.colors?.length ? gen.colors : palette.map((p) => p.key)).filter((k) => palette.some((p) => p.key === k) && k !== outer);
  if (!cols.length) cols = palette.map((p) => p.key).slice(0, 1);
  const m = cols.length;
  const n = Math.max(1, Math.min(48, Math.round(gen.count)));
  const inner = outer && K > 1 ? K - 1 : K;
  const out: ProjectColorway[] = [];
  const rnd = prng(gen.seed * 7919 + 13);
  for (let i = 0; i < n; i++) {
    const pick: string[] = [];
    switch (gen.kind) {
      case 'rotate':
        for (let j = 0; j < inner; j++) pick.push(cols[(i + j) % m]);
        break;
      case 'fixed-centre': {
        const rest = m > 1 ? cols.slice(1) : cols;
        pick.push(cols[0]);
        for (let j = 1; j < inner; j++) pick.push(rest[(i + j - 1) % rest.length]);
        break;
      }
      case 'gradient': {
        const start = n > 1 ? Math.round((i * Math.max(0, m - Math.min(m, inner))) / (n - 1)) : 0;
        for (let j = 0; j < inner; j++) pick.push(cols[(start + j) % m]);
        break;
      }
      case 'shuffle': {
        const perm = cols.slice();
        for (let a = perm.length - 1; a > 0; a--) { const b = Math.floor(rnd() * (a + 1)); [perm[a], perm[b]] = [perm[b], perm[a]]; }
        for (let j = 0; j < inner; j++) pick.push(perm[j % m]);
        break;
      }
      case 'scrappy':
        for (let j = 0; j < inner; j++) {
          let c = cols[Math.floor(rnd() * m)];
          for (let t = 0; t < 6 && m > 1 && c === pick[j - 1]; t++) c = cols[Math.floor(rnd() * m)];
          pick.push(c);
        }
        break;
    }
    if (outer && K > 1) pick.push(outer);
    const map: Record<string, string> = {};
    keys.forEach((k, j) => { map[k] = pick[j] ?? pick[pick.length - 1]; });
    out.push({ id: `cw${i + 1}`, name: `Colourway ${i + 1}`, map });
  }
  // drop exact duplicates (small palettes), keeping ids dense
  const seen = new Set<string>();
  return out.filter((c) => { const k = keys.map((x) => c.map[x]).join(','); if (seen.has(k)) return false; seen.add(k); return true; })
    .map((c, i) => ({ ...c, id: `cw${i + 1}`, name: `Colourway ${i + 1}` }));
}

/** A design's own colours as a colourway (palette keys found by colour). */
export function designedColorway(d: Pick<MotifDesign, 'bands' | 'colors'>, palette: MotifColor[]): ProjectColorway {
  return { id: 'design', name: 'As designed', map: adoptDesignColors(palette, d).map };
}

/** Colour (name, hex) of each design colour key under a colourway; unknown keys fall back to the design's own colour. */
export function resolveColors(d: Pick<MotifDesign, 'colors'>, cw: ProjectColorway | undefined, palette: MotifColor[]): Record<string, MotifColor> {
  const out: Record<string, MotifColor> = {};
  for (const c of d.colors) out[c.key] = c;
  if (cw) for (const [k, pk] of Object.entries(cw.map)) { const p = palette.find((x) => x.key === pk); if (p) out[k] = p; }
  return out;
}

/** Palette key a design colour ends up in (for yarn); the design's hex when not in the palette. */
export function paletteKeyOf(d: Pick<MotifDesign, 'colors'>, cw: ProjectColorway | undefined, palette: MotifColor[], designKey: string): string {
  const pk = cw?.map[designKey];
  if (pk && palette.some((p) => p.key === pk)) return pk;
  const own = d.colors.find((c) => c.key === designKey);
  const hit = own && palette.find((p) => norm(p.hex) === norm(own.hex));
  return hit ? hit.key : own ? norm(own.hex) : (palette[0]?.key ?? 'A');
}

/** The contract's MotifColorway for a project colourway. */
export function toMotifColorway(d: Pick<MotifDesign, 'colors'>, cw: ProjectColorway, palette: MotifColor[]): MotifColorway {
  return { id: cw.id, name: cw.name, colors: resolveColors(d, cw, palette) };
}
