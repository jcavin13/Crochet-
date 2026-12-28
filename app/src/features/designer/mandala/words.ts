// What the page says about a mandala in a few words.
import type { MandalaResult } from '@/core/generate/mandala';
import type { ParamSet } from '@/core/params';
import type { MandalaState } from './state';

export const cm = (mm: number): string => `${(mm / 10).toFixed(1)} cm`;
export const many = (n: number, one: string, more = `${one}s`): string => `${n} ${n === 1 ? one : more}`;

/** Rounds that do not do what they were meant to: lie flat, or draw in for a bowl. */
export const offRounds = (r: MandalaResult) => r.rounds.filter((x) => x.class !== 'n/a' && x.class !== x.aim);
/** How it lies, for the line under the picture; `bad` when it does not lie as it should. */
export function liesHow(r: MandalaResult, bowl: boolean): { words?: string; bad?: string } {
  if (offRounds(r).length) return { bad: bowl ? 'not quite a bowl' : 'does not lie flat' };
  if (bowl) return { words: 'Flat base, sides rise' };
  if (r.rounds.some((x) => x.class === 'flat' && x.afterBlocking)) return { words: 'Flat after blocking' };
  if (r.rounds.some((x) => x.class === 'flat' && x.slackOnly)) return { words: 'Flat with loose loops' };
  return { words: 'Lies flat' };
}
/** "Lies flat, 21.6 cm" and ", 13 rounds": the second part is left out where there is no room for it. */
export const inShort = (r: MandalaResult, bowl: boolean): [string, string] => [[liesHow(r, bowl).words, cm(r.stats.diameterMm)].filter(Boolean).join(', '), `, ${many(r.stats.rounds, 'round')}`];

/** The notes of the generator: what is wrong, or what a chosen round did not do; and what is only good to know. */
export function notesOf(r: MandalaResult, mode: MandalaState['mode']): { trouble: string[]; know: string[] } {
  const off = new Set(offRounds(r).map((x) => x.number)), trouble: string[] = [], know: string[] = [];
  for (const w of r.warnings) {
    const n = Number(/^Rnd (\d+)\b/.exec(w)?.[1] ?? 0);
    // (a draw leaves out what does not fit by itself; a round somebody chose is missed)
    (off.has(n) || /^Compiler (error|warning)/.test(w) || (mode !== 'random' && /skipped|cannot be doubled|repeats stay|at most|the layer stops/.test(w)) ? trouble : know).push(w);
  }
  return { trouble, know };
}
/** "2 rounds lie flat after blocking, 1 with loose loops" */
export function careWords(r: MandalaResult): string {
  const flat = r.rounds.filter((x) => x.class === 'flat'), b = flat.filter((x) => x.afterBlocking).length, l = flat.filter((x) => !x.afterBlocking && x.slackOnly).length;
  return [b ? `${many(b, 'round lies', 'rounds lie')} flat after blocking` : '', l ? (b ? `${l} with loose loops` : `${many(l, 'round lies', 'rounds lie')} flat with loose loops`) : ''].filter(Boolean).join(', ');
}
/** "Worsted (CYC 4), 5.0 mm hook" with what is unusual about it. */
export const yarnLabel = (p: Pick<ParamSet, 'id' | 'label'>): string => `${p.label}${/worsted|dk/i.test(p.id) ? '' : ' (finer than usual for a mandala)'}`;
