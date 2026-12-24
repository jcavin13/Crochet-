/** The second set of ideas, third part: puffs side by side all over the ball, or in slanting lines through a net. */
import { Build, range } from './build';
import type { Draft } from './ideas';
import { BallError, type BallDesign } from './types';
import { both, ch, chs, cluster, each, inSp, inSt, of, PUFF, skSp, skSt, st, tog, weave } from './weave';

const lens = (b: Build) => b.tier.spots.flatMap((x) => (x.e.kind === 'sp' ? [x.e.len] : []));
/** The last round of a half: an sc in every loop, and loops with a middle to be joined in. */
function edge(b: Build) {
  const L = lens(b);
  b.best([3, 5, 7, 9], (c) => L.flatMap((n) => [inSp(n, st('sc')), ch(c)]), b.ease(1.3));
  if (b.s > b.end * 1.01 || b.s < b.end * 0.8) throw new BallError('The last round is too far from the equator.');
}

/** Puffs (or clusters) side by side, each round over the gaps of the one before. */
export function berries(d: BallDesign): Draft[] {
  const out: Draft[] = [], knot = d.form === 1 ? cluster(3) : PUFF;
  for (const plump of [4, 4.4, 4.8, 5.4]) for (const ease of [1.04, 1.1, 1.16]) for (const until of [3, 5, 7, 9]) out.push({ cost: 0.5 * Math.max(0, plump - 4.4), make: (b) => {
    b.centre(1);
    if (!b.loops) b.best([1, 2, 3], (c) => [inSt(of(knot)), ch(c)], 1.05);
    for (let k = 0; k < 40 && b.left > until; k++) {
      // twice as many where there is room for them, or half as many again
      const L = lens(b), m = L.length, q = b.arc(b.s + 4) / plump, two = q > 1.5 * m ? () => true : q > 1.3 * m && m % 4 === 0 ? (i: number) => i % 2 === 1 : () => false;
      b.best([1, 2, 3, 4], (c) => L.flatMap((l, i) => [two(i) ? inSp(l, of(knot), chs(Math.max(c, 2)), of(knot)) : inSp(l, of(knot)), ch(c)]), ease);
    }
    edge(b);
    if (d.second) b.tint((k, all) => k % 2 === 1 && k < all - 1);
  } });
  return out;
}


/** Ropes of puffs, two side by side, that wind over bare chains from pole to pole; or go to and fro. */
export function ropes(d: BallDesign): Draft[] {
  const out: Draft[] = [], zigzag = d.form === 1;
  for (const ease of [1.04, 1.1, 1.16]) for (const wide of [3.4, 3.8, 4.4]) for (const turn of zigzag ? [5, 6, 7] : [99]) for (const last of [5.5, 6.5]) out.push({ cost: 0.5 * (wide - 3.4), make: (b) => {
    const w = b.g.params.stitches.puff.width, c1 = b.g.params.stitches.ch.width; let m = 1;
    b.centre(1);
    for (let k = 1; k < 80 && b.left > last; k++) {
      const t = b.tier, L = lens(b), room = b.arc(Math.min(b.end - 0.5, b.s + 3.4)), n = (t.spots.length - L.length) / m, way = Math.floor(k / turn) % 2 ? -1 : 1;
      if (!L.length) { b.best([1, 2, 3], (c) => [inSt(of(PUFF)), ch(c)], ease); continue; }
      // a second rope to every repeat as soon as there is room for it, and one fewer towards the other pole
      if (m === 1 && b.lat() < 0.5 && room > wide * (w + c1)) { b.best(range(1, 5), (c) => [inSt(of(PUFF)), ...(n > 1 ? [skSt(n - 1)] : []), ch(c), inSp(L[0], of(PUFF)), ch(c)], ease); m = 2; continue; }
      if (m === 2 && b.lat() > 0.5 && room < wide * (w + c1)) { b.best(range(1, 7), (c) => [inSt(of(PUFF)), ch(c), ...(n > 1 ? [skSt(n - 1)] : []), skSp(L[0]), skSt(n), skSp(L[1])], ease); m = 1; continue; }
      const two = room / m > 2 * w + c1, on = way > 0 ? { start: two || n > 1 ? 1 - n : 0, end: two ? 1 : 0 } : { start: two ? 1 : 0, end: two || n > 1 ? 1 - n : 0 };
      b.best(range(1, 13), (c) => weave(t, { blocks: range(1, m).map(() => (n === 1 && !two ? both(0) : on)), net: 'hold', loop: c, side: c, tall: 'puff' }), ease);
    }
    const L = lens(b), n = b.tier.spots.length - L.length;
    if (m !== 1 || n > 2) throw new BallError('The far end does not close.');
    b.put(n === 1 ? [each('dc', 1), skSp(L[0])] : [tog('dc', n)]);
    if (Math.abs(b.left - 1.5) > 5) throw new BallError('The rounds do not come out at the far end.');
  } });
  return out;
}
