/** What the page says about how near the piece comes to the wish. */
import type { Likeness } from '@/core/anything';

const pc = (v: number) => { const p = 100 * v; return p < 9.95 ? `${p.toFixed(1).replace(/\.0$/, '')}\u00a0%` : `${Math.round(p)}\u00a0%`; };
/** In a few words, and what follows from it. */
export function verdict(l: Likeness): { tone: 'ok' | 'info' | 'warning'; short: string; more?: string } {
  if (l.mean < 0.022 && l.worst < 0.12) return { tone: 'ok', short: 'Very like it' };
  if (l.mean < 0.04 && l.worst < 0.24) return { tone: 'ok', short: 'Quite like it', ...(l.worst > 0.14 ? { more: 'One place is further off: lay your wish over it to see where.' } : {}) };
  if (l.mean < 0.07) return { tone: 'info', short: 'Only roughly like it', more: 'Sharp bends and thin or flat parts get lost in stuffed rounds. A larger size, a thinner yarn or a simpler shape may help.' };
  return { tone: 'warning', short: 'Not much like it', more: 'This shape does not suit stuffed rounds well. Try the other way of making it, or a simpler shape.' };
}
export const numbers = (l: Likeness, what: string) => `Laid over ${what}, it lies ${pc(l.mean)} of the longest side away from it on average, and ${pc(l.worst)} at the worst place.`;
export const sizeWords = (l: Likeness) => (Math.abs(l.size - 1) < 0.035 ? '' : ` It comes out about ${Math.round(100 * Math.abs(l.size - 1))} % ${l.size > 1 ? 'larger' : 'smaller'} than asked.`);
