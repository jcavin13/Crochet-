/** Corals: frills whose rate of increase changes from round to round, tubes and cups, and a little reef of them on a stuffed rock. */
import { prng } from '../generate/random';
import { circleStitches } from './laws';
import { Rounds, type Rnd } from './rounds';

export type CoralForm = 'lettuce' | 'brain' | 'cup' | 'plate' | 'finger';
export const CORAL_FORMS: readonly CoralForm[] = ['lettuce', 'brain', 'cup', 'plate', 'finger'];

export interface CoralPiece { form: CoralForm; rounds: Rnd[]; /** closed at its tip and stuffed; sewn on by its open end */ stuffed: boolean }

/** One coral. `size` 1 to 5, `curl` 1 (calm) to 3 (tight). `ratio`: stitch height over width. */
export function coralPiece(form: CoralForm, size: number, curl: number, w: number, h: number): CoralPiece {
  const p = new Rounds();
  switch (form) {
    case 'lettuce': {
      p.ring(6).even(1 + size);
      p.say('The stalk is done; the frill begins.').rule(curl > 1 ? 1 : 2, 2);
      if (size > 1) p.rule(1, size > 3 ? 2 : 1);
      p.rule(curl > 2 ? 0 : 1, 1).rule(curl > 1 ? 0 : 1, 1);
      break;
    }
    case 'brain': {
      const every = 4 - curl, n = (curl === 3 ? 4 : curl === 2 ? 5 : 7) + size;
      p.ring(6);
      for (let r = 2; r <= n; r++) p.to(Math.round(circleStitches(every, r, w, h)));
      break;
    }
    case 'cup': {
      p.ring(6).to(12); if (size > 2) p.to(18);
      p.even(2 + size);
      p.say('Now the rim.').rule(2, 1).rule(1, 1).rule(curl > 1 ? 0 : 1, 1); if (curl > 2) p.rule(1, 1);
      break;
    }
    case 'plate': {
      p.ring(6); for (let k = 2; k <= 2 + size; k++) p.to(6 * k);
      p.say('Flat so far. The edge gets twice as many stitches, and has to wave.').rule(0, 1).even(1); if (curl > 1) p.rule(curl > 2 ? 0 : 1, 1);
      break;
    }
    case 'finger': {
      p.ring(5).to(7).even(1 + 2 * size).to(9).even(2 + size);
      break;
    }
  }
  return { form, rounds: p.list, stuffed: form === 'finger' };
}

/** The rock: a stuffed pebble of `m` times six stitches round its middle. */
export function rock(m: number): Rnd[] {
  const p = new Rounds();
  p.ring(6); for (let k = 2; k <= m; k++) p.to(6 * k);
  p.even(1);
  for (let k = m - 1; k >= 1; k--) { if (k === 3) p.say('Stuff it now, loosely, so that it sits flat; then close it.'); p.to(6 * k); }
  return p.list;
}

/** yarns of a reef beside the rock's */
export const CORAL_COLOURS = 5;
export interface ReefPart { name: string; def: string; form: CoralForm; colour: number; /** direction from the middle of the rock: from the top down, and round it (turns) */ down: number; round: number; seed: number }
export interface ReefPlan { rock: { m: number; rounds: Rnd[] }; defs: { name: string; piece: CoralPiece; colour: number }[]; parts: ReefPart[] }

const NAMES: Record<CoralForm, string> = { lettuce: 'Frill', brain: 'Brain', cup: 'Cup', plate: 'Plate', finger: 'Finger' };

/** A reef from a number: a large coral on top, others round it, and fingers in between. */
export function reefPlan(size: number, curl: number, seed: number, w: number, h: number): ReefPlan {
  const r = prng((seed ^ 0x5eaf) >>> 0), one = <T>(a: readonly T[]) => a[Math.floor(r() * a.length)], m = 8 + size, defs: ReefPlan['defs'] = [], parts: ReefPart[] = [];
  const def = (form: CoralForm, s: number, c: number, colour: number): string => {
    const piece = coralPiece(form, s, c, w, h), key = JSON.stringify(piece.rounds), had = defs.find((d) => JSON.stringify(d.piece.rounds) === key && d.colour === colour);
    if (had) return had.name;
    const k = defs.filter((d) => d.piece.form === form).length, name = k ? `${NAMES[form]} ${'ABCDEFG'[k]}` : NAMES[form];
    defs.push({ name, piece, colour }); return name;
  };
  const place = (d: string, form: CoralForm, colour: number, down: number, round: number) => { const k = parts.filter((p) => p.form === form).length + 1; parts.push({ name: `${NAMES[form]} no ${k}`, def: d, form, colour, down, round, seed: 1 + Math.floor(r() * 9999) }); };
  const top = one(['lettuce', 'brain', 'cup', 'lettuce'] as const), start = r(), hue = Math.floor(r() * CORAL_COLOURS), tint = (k: number) => 1 + ((hue + k) % CORAL_COLOURS);
  place(def(top, top === 'brain' ? size : Math.min(4, 2 + size), curl, tint(0)), top, tint(0), 0.08 * r(), r());
  // frills and clumps of fingers in turn, so that something tall stands between things that spread
  const ring = 3 + size, clumps = size > 2 ? 2 : Math.min(2, Math.floor(ring / 2)), bag: CoralForm[] = []; let open = 0;
  for (let k = 0; k < ring; k++) {
    const at = (start + (k + 0.3 * (r() - 0.5)) / ring) % 1, down = 0.3 + 0.05 * r();
    if (k % 2 === 0 && k / 2 < clumps && !(ring % 2 && k === ring - 1)) {
      const c = tint(1 + k), a = def('finger', 1, curl, c), b = def('finger', 3, curl, c), m1 = def('finger', 2, curl, c);
      // like organ pipes, one longer than the other
      const way = r() < 0.5 ? 1 : -1; place(b, 'finger', c, down - 0.05, at + way * 0.06); place(m1, 'finger', c, down + 0.02, at - way * 0.025); place(a, 'finger', c, down + 0.07, at - way * 0.1);
      if (size > 1 && r() < 0.6) place(m1, 'finger', c, down - 0.13, at - way * 0.07);
    } else {
      if (!bag.length) bag.push(...(top === 'brain' ? ['lettuce', 'cup', 'plate'] : top === 'cup' ? ['brain', 'lettuce', 'plate'] : ['brain', 'cup', 'plate']) as CoralForm[]);
      const form = bag.splice(Math.floor(r() * bag.length), 1)[0], c = tint(2 + 2 * open); open++;
      place(def(form, 1 + Math.floor(r() * 2), curl, c), form, c, down + 0.04, at);
    }
  }
  return { rock: { m, rounds: rock(m) }, defs, parts };
}
