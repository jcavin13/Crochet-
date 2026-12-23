/**
 * The crown: a flat circle worked out from the middle, then a short taper into the sides. Its rate of
 * increase is the stitch's own, 2π · height / width (as `hat()` in amigurumi/gauge.ts). Pure; no DOM.
 */
import { specialAngles, spreadEvenly, type Unit } from '../amigurumi';
import type { CrownKind } from './types';

/** Up to this far off the flat rate the crown keeps one number of increases a round (a circle lies flat within 10 %, spec/flatness.md). */
const EVEN_RATE = 0.05;
/** Lines of increases need one number throughout: up to this much under the rate, or EVEN_RATE over it. */
const LINE_RATE = 0.095;

/** Stitches left over after equal groups may stand together, up to this share of a group. */
const LUMP = 0.35;

export interface CrownRound { count: number; units: Unit[]; flat: boolean }

/**
 * The number of increases a crown keeps in every round, or null: it follows the rate and changes. A crown that
 * is to be a `dome` (a hat pulled on) may stay a little under the rate; a flat top may not.
 */
export function steadyRate(rate: number, kind: CrownKind, dome = false): number | null {
  const n = Math.max(3, Math.round(rate));
  if (Math.abs(n / rate - 1) <= EVEN_RATE) return n;
  const under = Math.max(3, Math.floor(rate)), near = 1 - under / rate <= LINE_RATE;
  if (kind === 'round') return dome && near ? under : null;
  return near ? under : n;
}

/**
 * Stitch counts of the crown up to `N`. Flat until the last `taper` share of the stitches, which goes in
 * with a round without increases after every round of them.
 */
export function crownCounts(rate: number, N: number, kind: CrownKind, taper: number): { counts: number[]; flat: boolean[] } {
  const steady = steadyRate(rate, kind, taper > 0);
  const first = steady ?? Math.max(3, Math.round(rate));
  // (a round can at most double the one before: 5 then 10, though the rate says 11)
  const at = (k: number) => (steady ? steady * k : k === 2 ? Math.min(2 * first, Math.round(2 * rate)) : Math.max(first, Math.round(rate * k)));
  const counts: number[] = [], flat: boolean[] = [];
  const add = (n: number, f: boolean) => { counts.push(n); flat.push(f); };
  let k = 1;
  // a round that may go straight to N and still lie flat does: two stitches left over are no round of their own
  // (unless that spoils a round that would come out even)
  const flatTo = (n: number) => taper === 0 && n / (rate * k) <= 1 + EVEN_RATE && (!steady || fiddly([counts[k - 2], n]) === 0 || n - at(k) < 3);
  for (; at(k) <= N * (1 - taper) || k === 1; k++) {
    if (k > 1 && flatTo(N)) { add(N, true); break; }
    add(Math.min(N, at(k)), true);
  }
  const step = steady ?? Math.round(rate);
  let left = N - counts[counts.length - 1];
  if (!left) return { counts, flat };
  // without a taper one more round goes straight to N; with one, rounds of increases take turns with plain ones.
  // A crown with one number of increases keeps it, and what is left over goes into its last round
  const rounds = Math.max(1, steady ? Math.ceil(left / step - 1e-9) : Math.round(left / step + 0.2));
  for (let r = 0; r < rounds; r++) {
    const prev = counts[counts.length - 1];
    const more = steady ? Math.min(left, step) : Math.round(left / (rounds - r));
    if (r || (taper > 0 && k > 3)) add(prev, false);
    const n = Math.min(2 * prev, prev + more);
    // a few stitches left over for the last round of a flat top: it turns the edge down a little sooner
    add(n, taper === 0 && Math.abs(n / (rate * (counts.length + 1)) - 1) <= 0.09);
    left -= more;
  }
  return { counts, flat };
}

/** How many of these rounds do not come out even: their increases stand in groups of more than one length. */
export function fiddly(counts: readonly number[]): number {
  let n = 0;
  for (let k = 1; k < counts.length; k++) { const d = counts[k] - counts[k - 1]; if (d && Math.min(counts[k], counts[k - 1]) % Math.abs(d)) n++; }
  return n;
}

/**
 * A round that grows, its increases as far as can be from those of the rounds before (`history`, the latest
 * first). Where the groups do not come out even, the few stitches left over stand together, so that the round reads
 * as one repeat ("9 sc, inc, *23 sc, inc* x5, 15 sc") and not as groups of two lengths mixed.
 */
export function growUnits(prev: number, next: number, history: number[][]): { units: Unit[]; angles: number[] } {
  const d = next - prev, k = Math.floor(prev / d), rest = prev - k * d;
  if (d < 2 || !rest || rest > LUMP * k) return spreadEvenly(prev, next, { stagger: true, history });
  const apart = (a: number, b: number) => { const x = Math.abs(a - b) % 1; return Math.min(x, 1 - x); };
  const nearest = (as: number[], h?: number[]) => (h?.length ? Math.min(...as.flatMap((a) => h.map((b) => apart(a, b)))) : 0);
  let best: { units: Unit[]; angles: number[]; score: number } | undefined;
  for (let first = 1; first < k + rest; first++) {
    const units = Array<Unit>(prev).fill('st');
    for (let i = 0; i < d; i++) units[first + i * k] = 'inc';
    const angles = specialAngles(units, next), score = nearest(angles, history[0]) + 0.5 * nearest(angles, history[1]);
    if (!best || score > best.score + 1e-9) best = { units, angles, score };
  }
  return best!;
}

/** Lines of increases: every round adds a stitch at the same `lines` places, straight out or `lean` stitches further on. */
function lineUnits(prev: number, next: number, lines: number, angle: number): Unit[] {
  const units = Array<Unit>(prev).fill('st'), d = next - prev;
  for (let s = 0; s < d; s++) {
    // fewer increases than lines (the last round): on lines spread round
    const line = d === lines ? s : Math.floor(((s + 0.5) * lines) / d);
    const a = (((angle + line / lines) % 1) + 1) % 1;
    let j = Math.min(prev - 1, Math.floor(a * prev + 1e-9));
    while (units[j] === 'inc') j = (j + 1) % prev;
    units[j] = 'inc';
  }
  return units;
}

/** Stitch by stitch: what each round of the crown does to the round before (the first round is the ring). */
export function crownRounds(rate: number, N: number, kind: CrownKind, taper: number): CrownRound[] {
  const { counts, flat } = crownCounts(rate, N, kind, taper);
  const lines = counts[0], history: number[][] = [];
  let angle = 0.5 / lines;
  return counts.map((count, k) => {
    if (!k) return { count, units: [], flat: flat[0] };
    const prev = counts[k - 1];
    if (count === prev) return { count, units: Array<Unit>(count).fill('st'), flat: flat[k] };
    if (kind === 'round' || count - prev > lines) {
      const sp = growUnits(prev, count, history);
      if (sp.angles.length) history.unshift(sp.angles);
      return { count, units: sp.units, flat: flat[k] };
    }
    if (kind === 'spiral' && k > 1) angle += 1 / count;
    return { count, units: lineUnits(prev, count, lines, angle), flat: flat[k] };
  });
}
