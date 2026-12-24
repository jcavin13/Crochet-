/**
 * How the chart lies while one crochets along: turned so that the place of work is always in the
 * same spot, as in the hand. "Up" is the way the stitches of the round stand there; the stitches
 * already made lie on the right and those to come on the left for a right-handed person (the other
 * way round for a left-handed one), so a row or round worked the other way shows the back of the
 * piece, as the hand does after a turn. Pure geometry over a chart layout.
 */
import type { Graph } from '../graph/types';
import type { ChartLayout, ChartNode } from '../chart/types';
import type { Range } from './place';

export type Hand = 'right' | 'left';

export interface Seat {
  /** the spot looked at, chart units */
  x: number;
  y: number;
  /** the way up there: a unit vector in chart coordinates (y down) */
  ux: number;
  uy: number;
  /** seen from the back: the picture is mirrored */
  over: boolean;
  /** half the width and height of what is made now, in the turned frame (chart units) */
  w: number;
  h: number;
}

interface RoundSeat {
  /** smoothed way up per node of the round (2 numbers each) */
  up: Float64Array;
  /** +1: the round runs to the right when "up" is up, −1: to the left */
  flow: 1 | -1;
}

const cache = new WeakMap<ChartLayout, Map<number, RoundSeat>>();

/** How far the way up is evened out along the round (chart units): a corner turns over its stitches, not at one. */
const EVEN = 2.2;

function rawUp(n: ChartNode): [number, number, number] {
  if (n.kind !== 'stitch' || !n.legs.length || n.arm) return [0, 0, 0];
  let bx = 0, by = 0;
  for (const p of n.legs) { bx += p.x; by += p.y; }
  const x = n.x - bx / n.legs.length, y = n.y - by / n.legs.length, d = Math.hypot(x, y);
  // a stitch that hardly stands, or one drawn right across the piece (the two halves of a closed form), says little
  if (!(d > 0.25) || d > 9) return [0, 0, 0];
  return [x / d, y / d, n.spike ? 0.4 : 1];
}

function roundSeat(layout: ChartLayout, r: number): RoundSeat {
  let m = cache.get(layout);
  if (!m) cache.set(layout, (m = new Map()));
  const hit = m.get(r);
  if (hit) return hit;
  const R = layout.rounds[r], first = R.first, k = R.last - R.first + 1;
  const N = layout.nodes;
  // where the round says nothing itself: out from its centre, or up the page
  const c = R.center ?? { x: 0, y: 0 };
  const P = layout.project?.pieces.find((p) => r >= p.firstRound && r <= p.lastRound);
  const local = P?.local ?? layout, mid = P ? P.center : c;
  // (the rows of a shawl bend round the place it begins at, and stand away from there: core/chart/shawl.ts)
  const radial = local.mode === 'radial' || !!R.lobed;
  const inward = !!R.center && R.r < R.r0;
  const fall = (n: ChartNode): [number, number] => {
    if (!radial) return P ? [Math.sin(P.place.rot), -Math.cos(P.place.rot)] : [0, -1];
    const x = n.cx - mid.x, y = n.cy - mid.y, d = Math.hypot(x, y);
    return d > 1e-6 ? [(inward ? -x : x) / d, (inward ? -y : y) / d] : [0, -1];
  };
  const arms = new Map<number, [number, number]>();
  if (!P) for (const a of R.arms ?? []) for (let i = a.first; i <= a.last; i++) arms.set(i, [Math.cos(a.s), -Math.sin(a.s)]);
  const rx = new Float64Array(k), ry = new Float64Array(k), at = new Float64Array(k + 1);
  for (let i = 0; i < k; i++) {
    const n = N[first + i], a = arms.get(first + i);
    const [x, y, w] = a ? [a[0], a[1], 0.6] : rawUp(n), f = fall(n);
    // (a little of the fallback everywhere, so that a round of loops has a way up)
    rx[i] = x * w + f[0] * 0.08; ry[i] = y * w + f[1] * 0.08;
    const q = N[first + i + 1];
    at[i + 1] = at[i] + (i + 1 < k ? Math.min(4, Math.hypot(q.cx - n.cx, q.cy - n.cy)) : 0);
  }
  // rows stand straight on the page, however their stitches lean
  const straight = !radial && !R.frame && !R.side && !layout.wave && !layout.mitre && R.kind !== 'round';
  if (straight) for (let i = 0; i < k; i++) { const f = fall(N[first + i]); rx[i] = f[0]; ry[i] = f[1]; }
  const closed = R.kind === 'round' && k > 3;
  const total = at[k - 1] + 1;
  const up = new Float64Array(2 * k);
  for (let i = 0; i < k; i++) {
    let x = 0, y = 0;
    for (const dir of [1, -1]) for (let s = dir === 1 ? 0 : 1; s < k; s++) {
      let j = i + dir * s, lap = 0;
      if (j < 0 || j >= k) { if (!closed || s >= k) break; lap = total; j = (j + k) % k; }
      const d = Math.abs(j >= i === (dir === 1) ? at[j] - at[i] : lap - Math.abs(at[j] - at[i]));
      if (d > 3 * EVEN) break;
      const g = Math.exp(-(d * d) / (2 * EVEN * EVEN));
      x += g * rx[j]; y += g * ry[j];
    }
    const d = Math.hypot(x, y);
    if (d > 1e-6) { up[2 * i] = x / d; up[2 * i + 1] = y / d; } else { const f = fall(N[first + i]); up[2 * i] = f[0]; up[2 * i + 1] = f[1]; }
  }
  let run = 0;
  for (let i = 0; i + 1 < k; i++) {
    const a = N[first + i], b = N[first + i + 1];
    if (!a.course || !b.course) continue;
    const dx = b.cx - a.cx, dy = b.cy - a.cy;
    if (Math.hypot(dx, dy) > 5) continue;
    run += dx * -up[2 * i + 1] + dy * up[2 * i];
  }
  // too short to tell (one stitch): as the layout says
  const flow: 1 | -1 = Math.abs(run) > 0.2 ? (run > 0 ? 1 : -1) : radial ? (R.dir === 1 ? -1 : 1) : R.dir;
  const out = { up, flow };
  m.set(r, out);
  return out;
}

/** Is the piece seen from the back while round `r` is worked? */
export function turnsOver(layout: ChartLayout, graph: Graph, r: number, hand: Hand): boolean {
  const R = layout.rounds[r];
  if (!R || R.first < 0) return false;
  // right-handed people work towards the left; a round of crab stitch goes backwards without turning
  const want = (hand === 'right' ? -1 : 1) * (graph.rounds[r]?.reversed ? -1 : 1);
  return roundSeat(layout, r).flow !== want;
}

/** Every node's way up in its round (tests; the drawing asks for one place at a time). */
export function seatsOf(layout: ChartLayout, r: number): { up: Float64Array; flow: 1 | -1 } {
  return roundSeat(layout, r);
}

/** Longest stretch looked at at once: a long run is followed from its first stitches. */
const STRETCH = 9;

/** How the chart lies while the nodes of `now` are made. */
export function seatAt(layout: ChartLayout, graph: Graph, now: Range, hand: Hand): Seat {
  const N = layout.nodes, r = N[now.first].round, S = roundSeat(layout, r), first = layout.rounds[r].first;
  let last = now.first, len = 0;
  while (last < now.last && N[last + 1].round === r) {
    len += Math.hypot(N[last + 1].cx - N[last].cx, N[last + 1].cy - N[last].cy);
    if (len > STRETCH) break;
    last++;
  }
  let ux = 0, uy = 0;
  for (let i = now.first; i <= last; i++) { ux += S.up[2 * (i - first)]; uy += S.up[2 * (i - first) + 1]; }
  let d = Math.hypot(ux, uy);
  if (d < 1e-6) { ux = S.up[2 * (now.first - first)]; uy = S.up[2 * (now.first - first) + 1]; d = Math.hypot(ux, uy) || 1; }
  ux /= d; uy /= d;
  // the box of what is made now, in the turned frame (right = (−uy, ux))
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const add = (x: number, y: number) => {
    const p = x * -uy + y * ux, q = -(x * ux + y * uy);
    x0 = Math.min(x0, p); x1 = Math.max(x1, p); y0 = Math.min(y0, q); y1 = Math.max(y1, q);
  };
  for (let i = now.first; i <= last; i++) {
    const n = N[i];
    add(n.cx, n.cy); add(n.x, n.y);
    for (const l of n.legs) if (Math.hypot(l.x - n.x, l.y - n.y) < 6) add(l.x, l.y);
  }
  const p = (x0 + x1) / 2, q = (y0 + y1) / 2;
  return {
    // back from the turned frame: right·p + down·q, down = (−ux, −uy)
    x: -uy * p - ux * q, y: ux * p - uy * q, ux, uy,
    over: turnsOver(layout, graph, r, hand), w: (x1 - x0) / 2, h: (y1 - y0) / 2,
  };
}
