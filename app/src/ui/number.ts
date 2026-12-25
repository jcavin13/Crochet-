/** Reading typed numbers kindly (used by NumberField): commas, a stray unit, nothing at all, nonsense, extremes. */
export interface NumberRules { min?: number; max?: number; integer?: boolean; unit?: string }

/** The number at the start of a text ("120", "12,5", "120 cm"), or undefined. */
export function readNumber(text: string): number | undefined {
  const m = /^\s*([-+]?(?:\d+(?:[.,]\d*)?|[.,]\d+))/.exec(text);
  const v = m ? Number(m[1].replace(',', '.')) : NaN;
  return Number.isFinite(v) ? v : undefined;
}

/** What a typed text comes to when the field is left: a value inside the limits, and a word when it is not what was typed. */
export function settleNumber(text: string, was: string, { min = -Infinity, max = Infinity, integer, unit }: NumberRules = {}): { value?: number; note?: string } {
  if (!text.trim()) return {};
  const raw = readNumber(text);
  const u = unit ? ` ${unit}` : '';
  if (raw === undefined) return { note: was ? `That is not a number, so ${was}${u} stays.` : 'That is not a number.' };
  const v = integer ? Math.round(raw) : raw;
  if (v < min) return { value: min, note: `${min}${u} is the least here.` };
  if (v > max) return { value: max, note: `${max}${u} is the most here.` };
  return { value: v };
}
