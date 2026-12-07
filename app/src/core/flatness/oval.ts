/**
 * Ovals worked round both sides of a foundation chain (spec/flatness.md "Ovals", v0.4.3, issue F3).
 *
 * A stadium of straight length L and end radius ρ has perimeter 2L + 2πρ: a round of height h adds
 * 2πh, all of it at the two ends; the straight sides move outward without growing. The circle rule
 * already judges the total exactly (docs/flatness_recalibration.md "F3"). What it cannot see is
 * where the stitches went: increases on the straight sides make them wave (and leave the ends short,
 * so they cup), decreases there pull the sides in. This file labels every stitch by the part of the
 * oval it stands over — a side or an end — from round 1 up.
 */
import type { Graph } from '../graph';
import { stitchCounting } from '../graph/queries';
import { detectStadium, detectStadiumRectangle } from './corners';

export type OvalPart = 'side' | 'end';

/**
 * Side / end label of every stitch-counting node of rounds 1…, or null when the piece is not an oval
 * (not worked round both sides of a foundation chain, or a rectangle in the round with four corner
 * groups — judged by the polygon rule). Round 1: a stitch is on an end when its foundation chain takes
 * three or more stitches of round 1 (the turn round the chain's end), else on a side. Later rounds:
 * the label of the stitch worked into (first anchor); stitches worked into a chain space, a chain or a
 * slip stitch get no label.
 */
export function ovalParts(g: Graph): Map<number, OvalPart> | null {
  if (!detectStadium(g) || detectStadiumRectangle(g)) return null;
  const R1 = g.rounds[1];
  const perChain = new Map<number, number>();
  const chainOf = (id: number): number | undefined => {
    const a = g.nodes[id].into[0];
    if (!a || !('node' in a)) return undefined;
    const t = g.nodes[a.node];
    return t && t.round === 0 && t.type === 'ch' ? t.id : undefined;
  };
  for (let id = R1.first; id <= R1.last; id++) {
    if (!stitchCounting(g.nodes[id])) continue;
    const c = chainOf(id);
    if (c !== undefined) perChain.set(c, (perChain.get(c) ?? 0) + 1);
  }
  const out = new Map<number, OvalPart>();
  for (let id = R1.first; id <= R1.last; id++) {
    if (!stitchCounting(g.nodes[id])) continue;
    const c = chainOf(id);
    if (c !== undefined) out.set(id, (perChain.get(c) ?? 0) >= 3 ? 'end' : 'side');
  }
  for (let k = 2; k < g.rounds.length; k++) {
    const R = g.rounds[k];
    if (R.kind !== 'round' || R.first < 0) continue;
    for (let id = R.first; id <= R.last; id++) {
      const n = g.nodes[id];
      if (!stitchCounting(n)) continue;
      const a = n.into[0];
      if (!a || !('node' in a)) continue;
      const p = out.get(a.node);
      if (p) out.set(id, p);
    }
  }
  return out;
}
