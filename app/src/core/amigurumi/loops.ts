/**
 * Front-loop-only / back-loop-only rounds for the surface-of-revolution generator. Pure; no DOM.
 *
 * A round worked through one loop of each stitch below leaves the other loop free:
 *
 *   - back loops only (`blo`): the front loops of the round below stay free on the outside (the
 *     side facing you in a spiral worked right side out). The fabric folds away from you along that
 *     line — the crisp edge at the base of a cup or a flat foot — and the free loops form a ridge a
 *     later part (skirt, brim, hair) can be crocheted into;
 *   - front loops only (`flo`): the back loops stay free on the inside; the fold goes the other way.
 *
 * Three uses, all written into the pattern in notation (`sc blo in each st around`, `inc blo x3`):
 *   - `fold`    an edge: a crease where the outline turns a corner;
 *   - `ridge`   leave the loops free for an attached part (named by `for`), noted in the pattern;
 *   - `texture` a band of rounds worked in one loop for horizontal ridges.
 *
 * Geometry. A round worked in one loop is said to come out a little taller and looser than one
 * worked through both loops. There is no measured figure in this project, so the height of a
 * marked round is h × `loopHeight`, a NOMINAL parameter whose default is 1 (no adjustment). Change
 * it only from your own swatch.
 */

export type LoopChoice = 'blo' | 'flo';
export type LoopUse = 'fold' | 'ridge' | 'texture';

export interface LoopMark {
  /** First round (1-based). Round 1 is worked into the ring or chain and cannot take a loop. */
  from: number;
  /** Last round (inclusive); default `from`. */
  to?: number;
  loop: LoopChoice;
  use: LoopUse;
  /** Ridges: what will be crocheted into the free loops ("skirt", "brim"). */
  for?: string;
}

/** Nominal height of a one-loop round relative to a round through both loops: no adjustment. */
export const LOOP_HEIGHT_NOMINAL = 1;

export interface RoundLoop { loop: LoopChoice; use: LoopUse; for?: string }

export const loopOnly = (l: LoopChoice) => (l === 'flo' ? 'front loops only' : 'back loops only');
export const loopShort = (l: LoopChoice) => (l === 'flo' ? 'FLO' : 'BLO');

/** Plain-text label of a ridge's part, safe for a `#` comment line. */
export function partName(s?: string): string {
  const t = (s ?? '').replace(/[\r\n\t#]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40);
  return t || 'a later part';
}

/**
 * Marks → the loop of each round (1-based, `rounds` rounds). Later marks win where they overlap.
 * Returns what was ignored (round 1, past the end) in plain words.
 */
export function resolveLoopMarks(marks: LoopMark[] | undefined, rounds: number): { byRound: Map<number, RoundLoop>; ignored: string[] } {
  const byRound = new Map<number, RoundLoop>();
  const ignored: string[] = [];
  for (const m of marks ?? []) {
    const a = Math.round(Math.min(m.from, m.to ?? m.from)), b = Math.round(Math.max(m.from, m.to ?? m.from));
    if (!Number.isFinite(a) || !Number.isFinite(b)) continue;
    if (a <= 1 && b >= 1) ignored.push('Rnd 1 is worked into the ring or chain, so it cannot be worked in one loop.');
    if (b > rounds) ignored.push(`${a > rounds ? (a === b ? `Rnd ${a} is` : `Rnds ${a}–${b} are`) : `Rnds ${rounds + 1}–${b} are`} past the last round (${rounds}); ${a > rounds ? 'that mark is' : 'those rounds are'} ignored.`);
    for (let n = Math.max(2, a); n <= Math.min(b, rounds); n++) byRound.set(n, { loop: m.loop, use: m.use, ...(m.use === 'ridge' ? { for: partName(m.for) } : {}) });
  }
  return { byRound, ignored };
}

/** Rounds (1-based) a list of marks touches, before the shape is known (for the round heights). */
export function markedRounds(marks: LoopMark[] | undefined): Set<number> {
  const out = new Set<number>();
  for (const m of marks ?? []) {
    const a = Math.round(Math.min(m.from, m.to ?? m.from)), b = Math.round(Math.max(m.from, m.to ?? m.from));
    if (!Number.isFinite(a) || !Number.isFinite(b) || b - a > 10000) continue;
    for (let n = Math.max(2, a); n <= b; n++) out.add(n);
  }
  return out;
}
