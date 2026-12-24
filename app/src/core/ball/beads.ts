/** The second set of ideas, third part: puffs side by side all over the ball, or in slanting lines through a net. */
import { Build, range } from './build';
import type { Draft } from './ideas';
import { BallError, type BallDesign } from './types';
import { ch, chs, cluster, inSp, inSt, of, PUFF, st } from './weave';

const lens = (b: Build) => b.tier.spots.flatMap((x) => (x.e.kind === 'sp' ? [x.e.len] : []));
/** The last round of a half: an sc (or a puff) in every loop, and loops with a middle to be joined in. */
function edge(b: Build, puffs: (i: number) => boolean = () => false) {
  const L = lens(b);
  b.best([3, 5, 7, 9], (c) => L.flatMap((n, i) => [inSp(n, puffs(i) ? of(PUFF) : st('sc')), ch(c)]), b.ease(1.3));
  if (b.s > b.end * 1.01 || b.s < b.end * 0.8) throw new BallError('The last round is too far from the equator.');
}

/** Puffs (or clusters) side by side, each round over the gaps of the one before. */
export function berries(d: BallDesign): Draft[] {
  const out: Draft[] = [], knot = d.form === 1 ? cluster(3) : PUFF;
  for (const plump of [4.4, 5, 5.6, 6.2]) for (const ease of [1.04, 1.1, 1.16]) for (const until of [3, 5, 7, 9]) out.push({ make: (b) => {
    b.centre(1);
    if (!b.loops) b.best([1, 2, 3], (c) => [inSt(of(knot)), ch(c)], 1.05);
    for (let k = 0; k < 40 && b.left > until; k++) {
      // twice as many where there is room for them, or half as many again
      const L = lens(b), m = L.length, q = b.arc(b.s + 4) / plump, two = q > 1.6 * m ? () => true : q > 1.35 * m && m % 2 === 0 ? (i: number) => i % 2 === 1 : () => false;
      b.best([1, 2, 3, 4], (c) => L.flatMap((l, i) => [two(i) ? inSp(l, of(knot), chs(Math.max(c, 2)), of(knot)) : inSp(l, of(knot)), ch(c)]), ease);
    }
    edge(b);
    if (d.second) b.tint((k, all) => k % 2 === 1 && k < all - 1);
  } });
  return out;
}


/** Puffs in slanting lines through a close net: two side by side that wind one way, or single ones both ways, so that they cross. */
export function trellis(d: BallDesign): Draft[] {
  const out: Draft[] = [], cross = d.form === 1;
  for (const L of [3, 4, 5, 6]) for (const rounds of range(6, 20)) for (const ease of [1.1, 1.16, 1.24]) for (const phase of range(0, cross ? L - 1 : 0)) out.push({ cost: 0.1 * Math.abs(L - 4), make: (b) => {
    // close enough for the puffs to make a line: a loop to every 6 to 9 mm round the middle
    const wide = b.arc(b.end) / L;
    if (wide < 6 || wide > 9.5) throw new BallError('No net fits here.');
    b.centre(1);
    if (!b.loops) b.best([1, 2, 3], (c) => [inSt(of(PUFF)), ch(c)], 1.05);
    let m = 1, l = phase, on = 0;
    const puff = (i: number) => (m === L ? i === 0 || i === (cross ? l : 1) : i === 0);
    for (let k = 0; k < rounds; k++) {
      const all = lens(b), more = m > 1 || L % 2 ? L : 2, by = more / m;
      // one loop to a repeat at first; as many as the lines need as soon as they have room
      if (m < L && b.arc(b.s + 4) / more > 3.9) { b.best([1, 2, 3], (c) => all.flatMap((n) => [inSp(n, ...range(1, by).flatMap((q) => (q > 1 ? [chs(Math.max(2, c)), st('sc')] : [of(PUFF)]))), ch(c)]), b.ease(ease)); m = more; continue; }
      b.best([1, 2, 3, 5], (c) => all.flatMap((n, i) => [inSp(n, puff(i) ? of(PUFF) : st('sc')), ch(c)]), b.ease(ease));
      // each round stands half a loop further on: the same loop again leans one way, the loop before it the other
      if (m === L) { l = (l + L - 1) % L; on++; }
    }
    if (m < L || on < L) throw new BallError('No net fits here.');
    edge(b, puff);
  } });
  return out;
}
