/**
 * Head sizes and ease for the hat designer. The measurements and where they come from:
 * docs/hats/principles.md. Pure; no DOM.
 */
import type { BrimKind } from './types';

export const SIZE_IDS = ['preemie', 'newborn', 'baby', 'baby-big', 'toddler', 'child', 'adult-s', 'adult-m', 'adult-l', 'adult-xl'] as const;
export type SizeId = (typeof SIZE_IDS)[number];

export interface HeadSize {
  id: SizeId;
  label: string;
  /** The head the pattern is worked out for (cm around, above the ears). */
  headCm: number;
  /** Heads usually sold under this name (cm). */
  range: [number, number];
  /** Centre of the crown to the lower edge of a hat that covers the ears, along the fabric (cm). */
  lengthCm: number;
  /** For a baby: the pattern carries the safety line. */
  baby?: boolean;
}

export const HEAD_SIZES: readonly HeadSize[] = [
  { id: 'preemie', label: 'Preemie', headCm: 28, range: [23, 30.5], lengthCm: 11, baby: true },
  { id: 'newborn', label: 'Newborn (0 to 3 months)', headCm: 36, range: [33, 38], lengthCm: 14, baby: true },
  { id: 'baby', label: 'Baby (3 to 6 months)', headCm: 41, range: [38, 43], lengthCm: 16, baby: true },
  { id: 'baby-big', label: 'Baby (6 to 12 months)', headCm: 45, range: [42, 46], lengthCm: 17, baby: true },
  { id: 'toddler', label: 'Toddler (1 to 3 years)', headCm: 48, range: [45, 50], lengthCm: 18.5 },
  { id: 'child', label: 'Child (3 to 10 years)', headCm: 51, range: [48, 53], lengthCm: 20 },
  { id: 'adult-s', label: 'Teen, adult S', headCm: 54, range: [52, 55], lengthCm: 21.5 },
  { id: 'adult-m', label: 'Adult M', headCm: 56, range: [54, 58], lengthCm: 22.5 },
  { id: 'adult-l', label: 'Adult L', headCm: 59, range: [57, 60], lengthCm: 23 },
  { id: 'adult-xl', label: 'Adult XL', headCm: 62, range: [60, 64], lengthCm: 24 },
];

export const headSize = (id: SizeId): HeadSize => HEAD_SIZES.find((s) => s.id === id)!;

/** Length for a head measured by the person: read between the sizes on either side, beyond them in proportion. */
export function lengthForHead(headCm: number): number {
  const S = HEAD_SIZES, last = S[S.length - 1];
  if (headCm <= S[0].headCm) return (S[0].lengthCm * headCm) / S[0].headCm;
  if (headCm >= last.headCm) return (last.lengthCm * headCm) / last.headCm;
  const k = S.findIndex((s) => s.headCm >= headCm), a = S[k - 1], b = S[k];
  return a.lengthCm + ((b.lengthCm - a.lengthCm) * (headCm - a.headCm)) / (b.headCm - a.headCm);
}

export type Fit = 'snug' | 'regular' | 'slouchy';

/** A brimmed hat is set on the head; every other one is pulled on and holds by its stretch. */
export const isSetOn = (brim: BrimKind): boolean => brim === 'bucket' || brim === 'sun';

/** How much smaller than the head the hat is made, in percent (negative: larger). */
export const EASE: Readonly<Record<'pulledOn' | 'setOn', Readonly<Record<Fit, number>>>> = {
  pulledOn: { snug: 10, regular: 6, slouchy: 5 },
  setOn: { snug: 3, regular: 0, slouchy: -3 },
};
export const easeFor = (fit: Fit, brim: BrimKind): number => EASE[isSetOn(brim) ? 'setOn' : 'pulledOn'][fit];

export type HeadFit = 'too tight' | 'snug' | 'comfortable' | 'loose' | 'too loose';

/** How a hat of this circumference sits on each named head: the ease it would have there. */
export function onHeads(circumferenceCm: number, brim: BrimKind): { size: HeadSize; easePct: number; fit: HeadFit }[] {
  const set = isSetOn(brim);
  return HEAD_SIZES.map((size) => {
    const e = 100 * (1 - circumferenceCm / size.headCm);
    const [tight, snug, good, loose] = set ? [6, 2, -3, -7] : [15, 9, 3, -1];
    const fit: HeadFit = e > tight ? 'too tight' : e > snug ? 'snug' : e >= good ? 'comfortable' : e >= loose ? 'loose' : 'too loose';
    return { size, easePct: e, fit };
  });
}
