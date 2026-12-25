/**
 * The alphabet of the name snowflakes: every letter is one pair of side branches on the arm, and the bare stitches of the spine before it.
 * Vowels are loops, consonants twigs, plain or with a picot at the end. Read from the middle outwards, the arm spells the name, and it can be
 * read back (`spell`): two names that read differently never give the same snowflake.
 */
import type { ArmTwig } from '../generate/snowflake';
import { keyOf, type Letter } from './read';

/** Released 2026-12-25 and fixed for good: the snowflake of a name never changes (release.test.ts). */
export const NAME_VERSION = 1;

/**
 * [form, size, seldom]. Thirteen pairs of branches for 26 letters: each is shared by a common letter and a seldom one, and before the seldom one
 * the arm has two more bare stitches. (No twig of one stitch with a picot: that is a loop of four chains.) The two that share are letters that do not stand in for each other in names (not a and o, not s and z).
 */
export const ALPHABET: Readonly<Record<string, readonly [ArmTwig['form'], number, 0 | 1]>> = {
  e: ['loop', 4, 0], u: ['loop', 4, 1], a: ['loop', 6, 0], y: ['loop', 6, 1], i: ['loop', 8, 0], o: ['loop', 8, 1],
  c: ['twig', 2, 0], b: ['twig', 2, 1], r: ['twig', 3, 0], p: ['twig', 3, 1], h: ['twig', 4, 0], v: ['twig', 4, 1],
  l: ['twig', 5, 0], x: ['twig', 5, 1], t: ['twig', 6, 0], z: ['twig', 6, 1],
  d: ['leaf', 2, 0], f: ['leaf', 2, 1], n: ['leaf', 3, 0], q: ['leaf', 3, 1],
  s: ['leaf', 4, 0], j: ['leaf', 4, 1], m: ['leaf', 5, 0], w: ['leaf', 5, 1], k: ['leaf', 6, 0], g: ['leaf', 6, 1],
};
/** Bare stitches before a letter; more of them before one with an accent, a seldom one, and one that begins a new word. */
export const GAP = 3, ACCENT_GAP = 1, SELDOM_GAP = 2, WORD_GAP = 4;

export const twigOf = (l: Letter): ArmTwig => {
  const [form, size, seldom] = ALPHABET[l.ch];
  return { form, size, gap: GAP + (l.accent ? ACCENT_GAP : 0) + seldom * SELDOM_GAP + (l.word ? WORD_GAP : 0) };
};

const BACK = new Map(Object.entries(ALPHABET).map(([ch, a]) => [a.join(), ch]));
/** The letters an arm spells: the inverse of `twigOf`. */
export function spell(twigs: readonly ArmTwig[]): Omit<Letter, 'from'>[] {
  return twigs.map((t) => {
    const more = t.gap - GAP, ch = BACK.get([t.form, t.size, (more & SELDOM_GAP) / SELDOM_GAP].join());
    if (!ch || more < 0 || more > 7) throw new Error('This arm spells no letter.');
    return { ch, ...(more & ACCENT_GAP ? { accent: true as const } : {}), ...(more & WORD_GAP ? { word: true as const } : {}) };
  });
}

/** Letters one arm holds, and letters up to which every arm spells the whole name. */
export const ARM_HOLDS = 12, ONE_ARM = 6, UNEVEN = 4;

/**
 * Which letters stand on which arm. A short word stands on all six. A name of several words is divided at the space nearest its middle where
 * both parts are about as long, any other in its middle: the first part on every second arm, the rest on the arms between. Undefined: longer than a snowflake can hold.
 */
export function divide(l: readonly Letter[]): [Letter[]] | [Letter[], Letter[]] | undefined {
  const n = l.length, at = l.flatMap((x, i) => (x.word ? [i] : [])), fits = (i: number) => i <= ARM_HOLDS && n - i <= ARM_HOLDS;
  if (!at.length && n <= ONE_ARM) return [l.slice()];
  const best = at.filter((k) => fits(k) && Math.abs(n - 2 * k) <= UNEVEN).sort((a, b) => Math.abs(2 * a - n) - Math.abs(2 * b - n) || a - b)[0];
  let i = best ?? Math.ceil(n / 2);
  // (a word that is the same half twice: divided elsewhere, or it would look like the half alone)
  const twice = keyOf(l.slice(0, i)) === keyOf(l.slice(i));
  if (twice) i++;
  return twice || fits(i) ? [l.slice(0, i), l.slice(i)] : undefined;
}
