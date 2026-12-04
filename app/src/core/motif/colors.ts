/**
 * Colours of a motif: palettes (the blanket studio's, as data) and round-colour planners. The
 * notation has no colour changes (notation.md 5): colours are written as a `colors:` header and
 * `# Rnd 3: colour B (Sage)` comments — the blanket studio's format exactly — and handed to the
 * yarn estimate per colour.
 */
import { PALETTES, paletteFrom, KEYS } from '../blanket';
import { prng } from '../generate/random';
import type { ColorPlan, ColorPlanKind, Stage } from './spec';
import type { MotifColor } from './types';

export const MOTIF_PALETTES: { id: string; name: string; colors: MotifColor[] }[] = PALETTES.map((p) => ({ id: p.id, name: p.name, colors: paletteFrom(p.colors) }));

export const DEFAULT_PALETTE: MotifColor[] = MOTIF_PALETTES[0].colors.slice(0, 4);

export const COLOR_PLANS: { kind: ColorPlanKind; name: string; blurb: string }[] = [
  { kind: 'single', name: 'One colour', blurb: 'The whole motif in colour A.' },
  { kind: 'each', name: 'Every round new', blurb: 'Each round in the next colour of the palette.' },
  { kind: 'centre-rings-edge', name: 'Centre, rings, edge', blurb: 'Centre in A, the body rounds through the middle colours, the edge in the last colour — the joining colour.' },
  { kind: 'random', name: 'Random', blurb: 'Seeded random colours, never the same twice in a row.' },
  { kind: 'gradient', name: 'Gradient', blurb: 'Fades from the first colour to the last, centre outward.' },
];

/** Colour key per round, centre outward. `stages` = the stage of each round. */
export function planColors(plan: ColorPlan | undefined, stages: Stage[], palette: MotifColor[]): string[] {
  const keys = palette.length ? palette.map((c) => c.key) : ['A'];
  const N = stages.length;
  const kind = plan?.kind ?? 'each';
  switch (kind) {
    case 'single': return stages.map(() => keys[0]);
    case 'each': return stages.map((_s, i) => keys[i % keys.length]);
    case 'centre-rings-edge': {
      if (keys.length === 1) return stages.map(() => keys[0]);
      const edgeKey = keys[keys.length - 1];
      const mid = keys.length > 2 ? keys.slice(1, -1) : [keys[0]];
      let b = 0;
      return stages.map((s, i) => {
        if (i === N - 1 && N > 1) return edgeKey;
        if (s === 'centre' || (i === 0)) return keys[0];
        return mid[b++ % mid.length];
      });
    }
    case 'random': {
      const rnd = prng((plan?.seed ?? 1) * 2654435761);
      let prev = -1;
      return stages.map(() => {
        let c = Math.floor(rnd() * keys.length);
        if (keys.length > 1 && c === prev) c = (c + 1 + Math.floor(rnd() * (keys.length - 1))) % keys.length;
        prev = c;
        return keys[c];
      });
    }
    case 'gradient':
      return stages.map((_s, i) => keys[Math.min(keys.length - 1, Math.floor((i * keys.length) / Math.max(1, N)))]);
  }
}

export { KEYS };
