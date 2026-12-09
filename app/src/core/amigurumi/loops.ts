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

import type { SampledProfile } from './profile';

export type LoopChoice = 'blo' | 'flo';
export type LoopUse = 'fold' | 'ridge' | 'texture';

/**
 * A place on the drawn outline: a control point of the profile (by index; a corner, say), or a
 * fraction `t` of the outline's length from its start (0) to its end (1). A loop round placed on the
 * outline follows it when the outline, the size or the gauge changes; a round number would not.
 */
export type OutlineAnchor = { point: number } | { t: number };

/**
 * A part crocheted later into the free loops a ridge leaves (parts.ts). Only `skirt` for now: a
 * straight or flared tube, or a flat disc (a brim), worked out from the ridge.
 */
export interface PartSpec {
  kind: 'skirt';
  /** Length along the fabric from the ridge to the edge (mm). */
  lengthMm: number;
  /** Angle from the axis: 0 hangs straight along the body, 90 sticks straight out (a brim). */
  flareDeg: number;
  /** Which way it points in the drawing: down (towards smaller z) or up. */
  down: boolean;
  /** Last round: plain, or a round of reverse sc (a corded edge). */
  edge: 'plain' | 'rsc';
}

export const SKIRT0: PartSpec = { kind: 'skirt', lengthMm: 30, flareDeg: 30, down: true, edge: 'plain' };

/**
 * One or more rounds worked through one loop. Placed either by round number (`from`/`to`: the
 * first form, kept for designs saved with it) or on the outline (`at`/`until`), which new designs
 * use. When `at` is given it wins and `from`/`to` are ignored.
 */
export interface LoopMark {
  /** First round (1-based). Round 1 is worked into the ring or chain and cannot take a loop. */
  from?: number;
  /** Last round (inclusive); default `from`. */
  to?: number;
  /** Where on the outline: a fold or ridge at this place; a texture band from here … */
  at?: OutlineAnchor;
  /** … to here (texture bands; default `at`). */
  until?: OutlineAnchor;
  loop: LoopChoice;
  use: LoopUse;
  /** Ridges: what will be crocheted into the free loops ("skirt", "brim"). */
  for?: string;
  /** Ridges: generate that part (a skirt or brim) as its own piece of the pattern. */
  part?: PartSpec;
}

/** Nominal height of a one-loop round relative to a round through both loops: no adjustment. */
export const LOOP_HEIGHT_NOMINAL = 1;

export interface RoundLoop { loop: LoopChoice; use: LoopUse; for?: string; part?: PartSpec; mark: number }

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
  (marks ?? []).forEach((m, mi) => {
    if (m.from === undefined) return;
    const a = Math.round(Math.min(m.from, m.to ?? m.from)), b = Math.round(Math.max(m.from, m.to ?? m.from));
    if (!Number.isFinite(a) || !Number.isFinite(b)) return;
    if (a <= 1 && b >= 1) ignored.push('Rnd 1 is worked into the ring or chain, so it cannot be worked in one loop.');
    if (b > rounds) ignored.push(`${a > rounds ? (a === b ? `Rnd ${a} is` : `Rnds ${a}–${b} are`) : `Rnds ${rounds + 1}–${b} are`} past the last round (${rounds}); ${a > rounds ? 'that mark is' : 'those rounds are'} ignored.`);
    for (let n = Math.max(2, a); n <= Math.min(b, rounds); n++) {
      byRound.set(n, { loop: m.loop, use: m.use, mark: mi, ...(m.use === 'ridge' ? { for: partName(m.for) } : {}), ...(m.use === 'ridge' && m.part && n === Math.max(2, a) ? { part: m.part } : {}) });
    }
  });
  return { byRound, ignored };
}

/** Rounds (1-based) a list of marks touches, before the shape is known (for the round heights). */
export function markedRounds(marks: LoopMark[] | undefined): Set<number> {
  const out = new Set<number>();
  for (const m of marks ?? []) {
    if (m.from === undefined) continue;
    const a = Math.round(Math.min(m.from, m.to ?? m.from)), b = Math.round(Math.max(m.from, m.to ?? m.from));
    if (!Number.isFinite(a) || !Number.isFinite(b) || b - a > 10000) continue;
    for (let n = Math.max(2, a); n <= b; n++) out.add(n);
  }
  return out;
}

/** Arc length (mm) of an anchor on a sampled outline, or null if the anchor names no point. */
export function anchorS(a: OutlineAnchor, sp: SampledProfile): number | null {
  if ('point' in a) {
    const s = sp.pointS?.[a.point];
    return Number.isInteger(a.point) && s !== undefined ? s : null;
  }
  return Number.isFinite(a.t) ? Math.max(0, Math.min(1, a.t)) * sp.length : null;
}

/**
 * Round whose BOTTOM edge lies nearest the arc length `s`: a one-loop round there puts its fold
 * (or its free loops) at that place. `tops[k]` is the arc length of round k+1's stitch tops; round
 * 1 is excluded (it is worked into the ring or chain). Null with fewer than two rounds.
 */
export function roundAtS(s: number, tops: number[]): number | null {
  let best = -1, bd = Infinity;
  for (let j = 0; j + 1 < tops.length; j++) {
    const d = Math.abs(tops[j] - s);
    if (d < bd - 1e-9) { bd = d; best = j; }
  }
  return best < 0 ? null : best + 2;
}

/**
 * Marks placed on the outline → the same marks with `from`/`to` filled in for this outline and
 * gauge (round-number marks pass through unchanged; with none on the outline the array itself is
 * returned). A fold or ridge goes on the round whose bottom edge is nearest its place; a texture
 * band covers the rounds from there to the round whose top is nearest its end.
 */
export function anchorLoopMarks(marks: LoopMark[] | undefined, tops: number[], sp: SampledProfile): { marks: LoopMark[] | undefined; ignored: string[] } {
  if (!marks?.some((m) => m.at)) return { marks, ignored: [] };
  const ignored: string[] = [];
  const out: LoopMark[] = marks.map((m) => {
    if (!m.at) return m;
    const sa = anchorS(m.at, sp), sb = m.until ? anchorS(m.until, sp) : sa;
    if (sa === null || sb === null) { ignored.push('A loop round was placed on a point the outline no longer has; it is ignored.'); return { ...m, from: undefined, to: undefined }; }
    const lo = Math.min(sa, sb), hi = Math.max(sa, sb);
    const from = roundAtS(lo, tops);
    if (from === null) { ignored.push('The piece is too short for a loop round.'); return { ...m, from: undefined, to: undefined }; }
    if (m.use !== 'texture' || hi - lo < 1e-9) return { ...m, from, to: undefined };
    let top = 1, bd = Infinity;
    tops.forEach((t, k) => { const d = Math.abs(t - hi); if (d < bd - 1e-9) { bd = d; top = k + 1; } });
    return { ...m, from, to: Math.max(from, top) };
  });
  return { marks: out, ignored };
}
