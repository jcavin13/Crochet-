/** The second set of ideas, second part: stripes from pole to pole in two colours, with a line of holes between them. */
import type { Op } from '../generate/types';
import { Build } from './build';
import type { Draft } from './ideas';
import { dyed } from './ink';
import { misfit } from './model';
import { BallError, type BallDesign, type Ink } from './types';
import { blocksOf, ch, chs, inRing, st, tog, weave, type Edge, type Sides } from './weave';

/** The first half of a repeat in one colour, the second in the other: the colour changes after the chain between them. */
function inks(ops: Op[]): Op[] { let ink: Ink = 'A'; return ops.map((o) => { const p = dyed(o, ink); if (o.k === 'ch') ink = ink === 'A' ? 'B' : 'A'; return p; }); }

const EDGES: readonly Edge[] = [-3, -2, -1, 0, 1, 2, 3, 'widen'], sizeOf = (e: Edge) => (e === 'widen' ? 1 : e);
/** What a stripe can do at its two sides, and by how many stitches its middle moves along. */
const MOVES: readonly { sides: Sides; by: number }[] = EDGES.flatMap((start) => EDGES.map((end) => ({ sides: { start, end }, by: (sizeOf(end) - sizeOf(start)) / 2 })))
  .filter((m) => Math.abs(sizeOf(m.sides.start) + sizeOf(m.sides.end)) <= 2 && (m.sides.start !== 'widen' || m.sides.end === 'widen' || m.sides.end === 0) && (m.sides.end !== 'widen' || m.sides.start === 'widen' || m.sides.start === 0));

/** Two stripes to a repeat that wind round the ball, go straight, or zigzag. */
export function stripes(d: BallDesign): Draft[] {
  const out: Draft[] = [], form = d.form ?? 0;
  for (const ease of [1.02, 1.05, 1.08]) for (const lean of form === 1 ? [0] : form === 2 ? [1.5, 2] : [0.8, 1, 1.4]) for (const turn of form === 2 ? [4, 5, 6, 7] : [99]) for (const swing of form === 2 ? [0.5, 0] : [0]) out.push({ make: (b) => {
    b.put(d.second ? inks([inRing(st('dc')), ch(1), inRing(st('dc')), ch(1)]) : [inRing(st('dc'), chs(1), st('dc'), chs(1))]);
    for (let k = 1; k < 60 && b.left > 6; k++) {
      const way = Math.floor(k / turn + swing) % 2 ? -1 : 1, tried: Op[][] = [], extra: number[] = [], n = blocksOf(b.tier).filter((x) => x === 0).length;
      // a line of holes wide enough to be seen between the broad stripes of the middle
      const hole = n < 3 ? 1 : n < 6 ? 2 : 3;
      for (const m of MOVES) for (const c of [1, 2, 3]) {
        let ops: Op[]; try { ops = weave(b.tier, { blocks: [m.sides, m.sides], net: 'hold', loop: c, side: c }); } catch { continue; }
        // (the first and last rounds are too narrow for anything but what fits)
        tried.push(d.second ? inks(ops) : ops); extra.push((n > 2 ? 0.14 : 0.02) * Math.abs(m.by - lean * way) + 0.03 * Math.abs(c - hole));
      }
      b.least(tried, (t) => 4 * misfit(t, ease) + t.crowd, (q) => extra[q]);
    }
    const n = b.tier.spots.filter((x) => x.e.kind === 'st').length;
    if (n > 4) throw new BallError('The other pole does not close.');
    b.put([tog('dc', n)]);
    if (Math.abs(b.left - 1.5) > 5) throw new BallError('The other pole is not met.');
  } });
  return out;
}
