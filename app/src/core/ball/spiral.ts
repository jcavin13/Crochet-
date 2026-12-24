/**
 * A ball in one unbroken spiral: no joins, no first and last stitch of a round. A turn is written out as one line because
 * the notation counts rounds; the maker goes round and round. Loops change their length one at a time along the way, not
 * all at the marker, so that no turn can be seen.
 */
import type { Item, Op } from '../generate/types';
import { Build } from './build';
import { BallError, type BallDesign } from './types';
import { ch, inRing, inSp, inSt, range, st, tog } from './weave';

export interface SpiralDraft { make: (b: Build) => void | number; cost?: number }

export const LOOPS_IN_TURN = { least: 14, most: 20 };
/** Turns that hold two to four bands with one loop over: these wind well. */
export const RIBBON_TURNS: readonly number[] = [15, 16, 17, 19];
/**
 * After how many loops the band comes again. A turn is one loop longer than a whole number of repeats, so each turn the
 * band comes a loop earlier. The net itself leans the other way by half a loop, so that every group stands in the loop
 * right beside the group below: the band is unbroken and winds steeply.
 */
export const bandEvery = (loops: number): number => { for (const arms of [4, 3, 2]) if ((loops - 1) % arms === 0) return (loops - 1) / arms; throw new BallError(`A band winds well in turns of ${RIBBON_TURNS.join(', ')} loops.`); };

/** The step at the start of the first turn is taken up by stitches that grow: sc, hdc, dc, tr. */
export function opening(n: number): Op[] {
  const tall = n > 14 ? 'tr' : 'dc', ramp: Item[] = tall === 'tr' ? [st('sc', 1), st('hdc', 1), st('dc', 2)] : [st('sc', 1), st('hdc', 2)];
  return [inRing(...ramp, st(tall, n - ramp.reduce((s, x) => s + (x.k === 'st' ? x.n : 0), 0)))];
}
/** The last turn takes two stitches together all round, and gets lower to its end. */
export function closing(n: number): Op[] {
  const pairs = Math.floor(n / 2), low = Math.min(2, pairs - 2);
  return [...range(1, pairs - low).map(() => tog('dc', 2)), ...(low > 0 ? [tog('hdc', 2)] : []), ...(low > 1 ? [tog('sc', 2)] : []), ...(n % 2 ? [inSt(st('sc'))] : [])];
}

/**
 * How many dc a group of the band has at a latitude (0 one pole, 1 the other), `most` in the middle. Near a pole there is no room
 * for a full one: the band grows out of the net with 2 dc, then one more after the other, and ends the same way.
 */
export const groupAt = (lat: number, most: number): number => { const x = Math.min(lat, 1 - lat), n = 2 + Math.floor((x - BAND_FROM) / 0.05 + 1e-9); return x < BAND_FROM ? 0 : Math.min(most, n); };
const BAND_FROM = 0.115;

export function spirals(d: BallDesign): SpiralDraft[] {
  const n = d.order, band = d.idea === 'ribbon', p = band ? bandEvery(n) : n, most = d.form === 1 ? 5 : 3;
  return range(0, 24).map((q) => ({ make: (b: Build) => {
    const ease = 1.08 + 0.018 * q, sc = b.g.params.stitches.sc.width, w = b.g.params.stitches.ch.width;
    b.put(opening(n));
    let step = 4, seen = 0, held = 0;
    for (let k = 0; k < 60; k++) {
      const s0 = b.s;
      if (b.end - s0 < 11.5 && k > 2) break;
      const ops: Op[] = [], sps = b.tier.spots.flatMap((x) => (x.e.kind === 'sp' ? [x.e.len] : []));
      for (let i = 0; i < n; i++, seen++) {
        // the way the thread has come in this turn
        const s = s0 + step * ((i + 0.5) / n + 0.5), room = b.arc(Math.min(s, b.end - 1)) / n, full = 1.02 + (ease - 1.02) * Math.min(1, 1.6 * Math.sin(Math.PI * b.lat(s)));
        const group = band ? groupAt(b.lat(s), most) : 0, set = group > 0 && seen % p === 0, next = band && (seen + 1) % p === 0;
        // where there is a band the chains change only at its groups, so that a group and the loops after it are all alike
        const due = Math.max(1, Math.round((room * full - sc) / w));
        // longer and longer to the middle, then shorter and shorter, never back; and no change within three loops of the marker
        if (!held) held = due; else if (group ? set : i > 2 && i < n - 3) held = b.lat(s) < 0.5 ? Math.max(held, due) : Math.min(held, due);
        const c = Math.max(1, held - (group && (set || next) ? Math.round((((group - 1) * sc) / w) * 0.5) : 0));
        const it = set ? st('dc', group) : st('sc');
        ops.push(sps.length ? inSp(sps[i], it) : inSt(it), ch(c));
      }
      b.put(ops); step = Math.max(2.3, b.s - s0);
    }
    // the other pole: an sc in every loop, then two together
    const sps = b.tier.spots.flatMap((x) => (x.e.kind === 'sp' ? [x.e.len] : []));
    b.put(sps.map((l) => inSp(l, st('sc'))));
    b.put(closing(b.tier.spots.length));
    if (Math.abs(b.left - 1.5) > 6) throw new BallError('The rounds do not come out at the far end.');
  } }));
}

/* ------------------------------------------------------------------ the text */

/** One place worked, and the chains after it: `sc in next loop, ch 5`. */
type Step = string;
const word = (steps: Step[]): string => steps.join(', ');

/** Steps written short: a step again and again as `*…* x5`, and a group of steps that comes again in the same way. */
export function short(steps: Step[], inner = false): string {
  const star = (body: string, n: number) => (n === 1 ? body : inner ? `[${body}] x${n}` : `*${body}* x${n}`);
  const runs = (xs: Step[], within: boolean) => { const out: string[] = []; for (let i = 0; i < xs.length;) { let j = i; while (xs[j] === xs[i]) j++; const n = j - i; out.push(n === 1 ? xs[i] : within ? `[${xs[i]}] x${n}` : `*${xs[i]}* x${n}`); i = j; } return word(out); };
  // the longest stretch that is one group over and over
  let best = { from: 0, len: 0, times: 0, saved: 0, seen: 0 };
  const seen = (x: Step) => steps.filter((y) => y === x).length;
  for (let len = 2; len <= steps.length / 2; len++) for (let from = 0; from + 2 * len <= steps.length; from++) {
    if (new Set(steps.slice(from, from + len)).size === 1) continue;
    let times = 1; while (from + (times + 1) * len <= steps.length && steps.slice(from + times * len, from + (times + 1) * len).every((x, i) => x === steps[from + i])) times++;
    const saved = (times - 1) * len; // (of equal ones the one that begins with the stitch that is out of the ordinary)
    if (times > 1 && (saved > best.saved || (saved === best.saved && seen(steps[from]) < best.seen))) best = { from, len, times, saved, seen: seen(steps[from]) };
  }
  if (!best.times || inner) return runs(steps, inner);
  const a = steps.slice(0, best.from), m = steps.slice(best.from, best.from + best.len), z = steps.slice(best.from + best.len * best.times);
  return word([...(a.length ? [short(a)] : []), star(runs(m, true), best.times), ...(z.length ? [short(z)] : [])]);
}
