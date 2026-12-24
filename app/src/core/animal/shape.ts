/**
 * Shapes of single parts → stitch counts → rounds in words. Solid parts are surfaces of revolution (core/amigurumi);
 * flat parts are worked in the round and pressed flat, so their counts come from the outline of the pressed sheet. Sizes in mm.
 */
import { compressUnits, revolve, spreadEvenly, type Profile, type ProfilePoint } from '../amigurumi';
import type { ParamSet } from '../params';
import { stitchParam } from '../params';
import { same } from '../sim/detmath';
import { STUFFED_STRETCH } from '../sim/stuff';
import type { PieceRound, Role } from './types';

/** Stuffed fabric is this much larger than the gauge says (the Stuffed view's firm filling, assumed). */
export const GROWS = 1 + STUFFED_STRETCH.firm;
const TAU = 2 * Math.PI;

/** Stitches of the start ring: six, as in most toy patterns. */
const RING = 6;

/** Rounds in words from their counts, the increases of one round between those of the last. `wool`: a round of bobbles between plain stitches. */
export function roundsOf(counts: readonly number[], role: (k: number) => Role, wool?: (k: number) => boolean): PieceRound[] {
  const history: number[][] = [];
  let flip = 0;
  return counts.map((count, k) => {
    if (!k) return { count, text: `mr, ${count} sc in ring`, role: role(k) };
    if (count === counts[k - 1]) {
      if (wool?.(k) && count % 2 === 0) return { count, text: flip++ % 2 ? `*sc, bobble* x${count / 2}` : `*bobble, sc* x${count / 2}`, role: role(k) };
      return { count, text: 'sc in each st around', role: role(k) };
    }
    const d = count - counts[k - 1], n = counts[k - 1] / Math.max(1, d) - 1;
    if (wool?.(k) && d > 0 && Number.isInteger(n) && n > 0) return { count, text: `*${Array.from({ length: n }, (_, i) => ((n - i) % 2 ? 'bobble' : 'sc')).join(', ')}, inc* x${d}`, role: role(k) };
    const s = spreadEvenly(counts[k - 1], count, { stagger: true, history });
    if (s.angles.length) history.unshift(s.angles);
    return { count, text: compressUnits(s.units, 'sc'), role: role(k) };
  });
}

export interface SolidOptions {
  /** the last round has this many stitches */
  end?: number;
  /** a part closed at its end */
  closed?: boolean;
  ring?: number;
}

/** Counts worked out before: an animal is built several times until it is as tall as asked, and most changes leave most parts as they are. */
const COUNTS = new Map<string, readonly number[]>();
/** Counts of a solid part, from its profile stuffed (mm, first point where the work starts). */
export function solidCounts(points: ProfilePoint[], params: ParamSet, o: SolidOptions = {}): number[] {
  const { width: w, height: h } = stitchParam(params, 'sc'), P: Profile = { points: points.map((p) => ({ ...p, r: same(p.r / GROWS), z: same(p.z / GROWS) })) };
  const widest = (TAU * Math.max(...P.points.map((p) => p.r))) / w, repeat = widest >= 21 ? 6 : widest >= 13.5 ? 3 : widest >= 8 ? 2 : 1;
  const ring = o.ring ?? (widest < 5.5 ? Math.max(5, Math.round(widest)) : RING);
  // a tail as thin as that stays as it began
  if (widest < 5.5 && !o.end) return Array(Math.max(2, Math.round((P.points[P.points.length - 1].z - P.points[0].z) / stitchParam(params, 'sc').height))).fill(ring);
  const key = `${params.id} ${w} ${h} ${repeat} ${ring} ${P.points.map((p) => `${p.r},${p.z}${p.corner ? '!' : ''}`).join(' ')}`;
  let known = COUNTS.get(key);
  if (!known) { if (COUNTS.size > 2000) COUNTS.clear(); COUNTS.set(key, known = revolve({ profile: P, params, repeat, startCount: ring, crispCorners: false, sectionComments: false, endMax: 6 }).rounds.map((r) => r.count)); }
  const counts = [...known];
  if (o.end) meet(counts, o.end);
  return counts;
}

/** Brings the last rounds to a count, at most six stitches a round. */
function meet(counts: number[], end: number) {
  // rounds that went past it are dropped: back to it, or to the last one before it
  const near = [1, 2, 3].find((k) => counts[counts.length - 1 - k] === end || (counts[counts.length - 1 - k] - end) * (counts[counts.length - k] - end) < 0);
  if (counts[counts.length - 1] !== end && near && counts.length > near + 3) counts.length -= near;
  while (counts[counts.length - 1] !== end) {
    const last = counts[counts.length - 1], step = Math.min(6, Math.abs(end - last)), next = end > last ? Math.min(2 * last, last + step) : Math.max(Math.ceil(last / 2), last - step);
    if (counts.length > 2 && counts[counts.length - 2] === last && Math.abs(end - last) <= 6) counts[counts.length - 1] = next; else counts.push(next);
  }
}

/**
 * Counts of a flat part `long` mm from its tip, where the first ring lies, to the edge that is sewn on. `width(t)`: how
 * wide the sheet is at the share t of the way. A round is an arc round the first ring, half of it on each side.
 */
export function flatCounts(long: number, width: (t: number) => number, params: ParamSet, edge?: number): number[] {
  const { width: w, height: h } = stitchParam(params, 'sc'), n = Math.max(2, Math.round(long / h)), out: number[] = [];
  for (let k = 1; k <= n; k++) {
    const want = Math.max(2, Math.round(same(width(k / n) / w))) * 2, last = out[k - 2];
    out.push(k === 1 ? Math.max(4, Math.min(8, want)) : Math.max(Math.ceil(last / 2), Math.min(2 * last, last + 8, want)));
    // an even count on both sides
    if (out[k - 1] % 2) out[k - 1]++;
  }
  if (edge) { out[n - 1] = edge; if (n > 1 && edge > 2 * out[n - 2]) out[n - 2] = Math.ceil(edge / 2); }
  return out;
}
/** Counts of a pressed triangle, from its point: as pointed as a ring of four allows, then wider by the same step every round. */
export function pointCounts(long: number, wide: number, params: ParamSet): number[] {
  const { width: w, height: h } = stitchParam(params, 'sc'), n = Math.max(2, Math.round(long / h)), end = Math.max(6, 2 * Math.round(wide / w));
  return Array.from({ length: n }, (_, k) => 2 * Math.round((4 + ((end - 4) * k) / (n - 1)) / 2));
}
/** The arc of radius s round a point on the edge of a disc that lies inside it: the outline of a round ear. */
export const discWidth = (across: number, long: number) => (t: number): number => { const s = Math.min(0.999, (t * long) / across); return 2 * t * long * Math.acos(s); };

/** Counts of a flat disc, a round at a time, `r` mm from the middle to the edge. */
export const discCounts = (r: number, params: ParamSet): number[] => Array.from({ length: Math.max(1, Math.round(r / stitchParam(params, 'sc').height)) }, (_, k) => 6 * (k + 1));

/* ------------------------------------------------------------------ profiles */

const pts = (list: [r: number, z: number][]): ProfilePoint[] => list.map(([r, z]) => ({ r, z }));
/** An egg from its top down: half width a, height b, `low` > 0.5: widest below the middle; it ends at radius `cut` in a short neck. */
export function eggDown(a: number, b: number, cut: number, low = 0.5): ProfilePoint[] {
  const out: [number, number][] = [], n = 10;
  // the angle from the top at which it is as narrow as the neck
  const end = Math.PI - Math.asin(Math.min(1, cut / a));
  for (let k = 0; k <= n; k++) { const t = (k / n) * end; out.push([k === n ? cut : a * Math.sin(t), t < Math.PI / 2 ? low * b * (1 - Math.cos(t)) : low * b + (1 - low) * b * -Math.cos(t)]); }
  const top = out[out.length - 1][1];
  return pts(out.map(([r, z]) => [r, top - z]));
}
/** A body from its seat up: height b, widest radius a, neck radius `neck`. */
export const bodyUp = (a: number, b: number, neck: number, full = 0.34): ProfilePoint[] => pts([
  [0, 0], [0.6 * a, 0.012 * b], [0.9 * a, 0.11 * b], [a, full * b], [0.93 * a, (full + 0.2) * b], [neck + 0.6 * (a - neck), (full + 0.4) * b], [neck + 0.16 * (a - neck), 0.92 * b], [neck, b],
]);
/** A tube closed at the start: `tip` its widest near the closed end, `end` where it is sewn on. */
export const limb = (tip: number, end: number, long: number, foot = 0.3): ProfilePoint[] => pts([
  [0, 0], [0.7 * tip, 0.12 * tip], [tip, Math.min(0.9 * tip, 0.25 * long)], [tip, foot * long], [end + 0.35 * (tip - end), (foot + 0.18) * long], [end, 0.72 * long], [end, long],
]);
/** From a point to its widest end. */
export const horn = (end: number, long: number, fat = 0.62): ProfilePoint[] => pts([[0, 0], [fat * end * 0.75, 0.25 * long], [end * 0.86, 0.6 * long], [end, long]]);
/** A dome worked from its middle out to its open edge. */
export const dome = (edge: number, deep: number, full = 1.04): ProfilePoint[] => pts([[0, 0], [0.62 * edge, 0.12 * deep], [0.95 * edge, 0.42 * deep], [full * edge, 0.75 * deep], [edge, deep]]);
/** A ball with an opening. */
export const ball = (r: number, cut: number): ProfilePoint[] => eggDown(r, 2 * r, cut).map((p) => p);
