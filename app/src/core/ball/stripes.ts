/** The second set of ideas, second part: stripes from pole to pole in two colours, with a line of holes between them. */
import type { Op } from '../generate/types';
import { Build } from './build';
import type { Draft } from './ideas';
import { dyed } from './ink';
import { misfit, type Tier } from './model';
import { BallError, type BallDesign, type Ink } from './types';
import { blocksOf, ch, chs, inRing, st, tog, weave, type Edge, type Sides } from './weave';

const other = (ink: Ink): Ink => (ink === 'A' ? 'B' : 'A');
/** The two stripes of a repeat in their colours: `from` for the one the round begins with; it changes after every chain between them. */
function inks(ops: readonly Op[], from: Ink = 'A'): Op[] {
  let ink = from;
  // where both stripes grow into one loop, the chain between them stands in the middle of a group: that is taken apart
  const apart = ops.flatMap((o): Op[] => { if (o.k !== 'into' || o.items.length < 3) return [o]; const [a, c, z] = o.items; return [{ ...o, items: [a] }, ch((c as { n: number }).n), { k: 'into', place: { to: 'same' }, items: [z] }]; });
  return apart.map((o) => { const p = dyed(o, ink); if (o.k === 'ch') ink = other(ink); return p; });
}
/**
 * The colour the next round begins with, when this one began with `ink`: that of the stripe its first stitch belongs to (a stripe that leans over the
 * start of the repeat hands it on to the next one). In a loop that is the stripe before it if that one goes on to its end (`on`), else the one after it.
 */
function begins(t: Tier, ops: readonly Op[], ink: Ink, on: boolean): Ink {
  const at = ops.findIndex((o) => o.k !== 'skipSt' && o.k !== 'skipSp'), first = ops[at], loop = first.k === 'into' && first.place.to === 'sp';
  let left = ops.slice(0, at).reduce((n, o) => n + (o.k === 'skipSt' ? o.n : 0), 0);
  for (const x of t.spots) { if (x.e.kind === 'st') { if (!left && !loop) return ink; left--; } else { if (loop && left <= 0) return on ? ink : other(ink); ink = other(ink); } }
  return ink;
}

const EDGES: readonly Edge[] = [-3, -2, -1, 0, 1, 2, 3, 'widen'], sizeOf = (e: Edge) => (e === 'widen' ? 1 : e);
/** What a stripe can do at its two sides, and by how many stitches its middle moves along. */
const MOVES: readonly { sides: Sides; by: number }[] = EDGES.flatMap((start) => EDGES.map((end) => ({ sides: { start, end }, by: (sizeOf(end) - sizeOf(start)) / 2 })))
  .filter((m) => Math.abs(sizeOf(m.sides.start) + sizeOf(m.sides.end)) <= 2 && (m.sides.start !== 'widen' || m.sides.end === 'widen' || m.sides.end === 0) && (m.sides.end !== 'widen' || m.sides.start === 'widen' || m.sides.start === 0));

/** Two stripes to a repeat that wind round the ball, go straight, or zigzag. */
export function stripes(d: BallDesign): Draft[] {
  const out: Draft[] = [], form = d.form ?? 0;
  for (const ease of [1.02, 1.05, 1.08]) for (const lean of form === 1 ? [0] : form === 2 ? [1.5, 2] : [0.8, 1, 1.4]) for (const turn of form === 2 ? [4, 5, 6] : [99]) for (const swing of form === 2 ? [0.5, 0] : [0]) out.push({ cost: form === 2 ? 0.8 * (2 - lean) + 0.4 * Math.abs(turn - 4) : 0, make: (b) => {
    b.put(d.second ? inks([inRing(st('dc')), ch(1), inRing(st('dc')), ch(1)]) : [inRing(st('dc'), chs(1), st('dc'), chs(1))]);
    let ink: Ink = 'A';
    for (let k = 1; k < 60 && b.left > 6; k++) {
      const from: Ink[] = [], way = Math.floor(k / turn + swing) % 2 ? -1 : 1, tried: Op[][] = [], extra: number[] = [], n = blocksOf(b.tier).filter((x) => x === 0).length;
      // a line of holes wide enough to be seen between the broad stripes of the middle
      const hole = n < 3 ? 1 : n < 6 ? 2 : 3;
      for (const m of MOVES) for (const c of [1, 2, 3]) {
        let ops: Op[]; try { ops = weave(b.tier, { blocks: [m.sides, m.sides], net: 'hold', loop: c, side: c }); } catch { continue; }
        if (ops.every((o) => o.k === 'skipSt' || o.k === 'skipSp')) continue; // nothing is left of the stripes
        // (the first and last rounds are too narrow for anything but what fits)
        from.push(begins(b.tier, ops, ink, sizeOf(m.sides.end) > 0)); tried.push(d.second ? inks(ops, from[from.length - 1]) : ops); extra.push((n > 2 ? 0.14 : 0.02) * Math.abs(m.by - lean * way) + 0.03 * Math.abs(c - hole));
      }
      ink = from[b.least(tried, (t) => 4 * misfit(t, ease) + t.crowd, (q) => extra[q])];
    }
    const n = b.tier.spots.filter((x) => x.e.kind === 'st').length;
    if (n > 4) throw new BallError('The far end does not close.');
    b.put([tog('dc', n)]);
    if (Math.abs(b.left - 1.5) > 5) throw new BallError('The rounds do not come out at the far end.');
  } });
  return out;
}
