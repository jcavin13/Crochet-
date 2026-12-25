// Finished sizes in words, shared by the blanket studio and the motif layout.
export type Units = 'cm' | 'in';
export interface SizeCm { widthCm: number; heightCm: number }

/** A length in the units shown, without its unit. */
export const inUnits = (cm: number, u: Units, digits = 0) => String(+(u === 'cm' ? cm : cm / 2.54).toFixed(digits));
/** "128 × 153" */
export const sizeBy = (s: SizeCm, u: Units) => `${inUnits(s.widthCm, u)} × ${inUnits(s.heightCm, u)}`;
/** Share by which the worse side misses the size asked for. */
export const missShare = (now: SizeCm, wish: SizeCm) => Math.max(Math.abs(now.widthCm - wish.widthCm) / wish.widthCm, Math.abs(now.heightCm - wish.heightCm) / wish.heightCm);

/** "5 cm wider and 12 cm shorter": the sides that miss by more than `near` (a share). */
export function missWords(now: SizeCm, wish: SizeCm, u: Units, near: number): string {
  const part = (a: number, b: number, more: string, less: string) => {
    const d = Number(inUnits(Math.abs(a - b), u, u === 'in' ? 1 : 0));
    return Math.abs(a - b) / b > near && d > 0 ? `${d} ${u} ${a > b ? more : less}` : '';
  };
  return [part(now.widthCm, wish.widthCm, 'wider', 'narrower'), part(now.heightCm, wish.heightCm, 'longer', 'shorter')].filter(Boolean).join(' and ');
}
