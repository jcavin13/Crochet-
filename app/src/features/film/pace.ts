// The time-lapse, step 1: how far the piece is made at every moment of the film. Pure.
// A film takes about as long for a coaster as for a tablecloth: it begins slowly enough to see single stitches made, gathers speed,
// passes quickly over runs of equal stitches and over rounds like the one before, and slows down for the last ones.
import type { Graph } from '@/core/graph';

/** A stretch of the pattern worked without a pause: a whole piece, or one part of an animal. */
export interface Stretch { first: number; last: number; /** when it begins and ends (s) */ from: number; to: number }
export interface Pace {
  /** seconds the making takes */
  grow: number;
  /** seconds in which the parts come together after it (0: nothing to put together) */
  join: number;
  /** seconds the finished piece is shown at the end */
  rest: number;
  total: number;
  stretches: Stretch[];
  /** stitches made at time t; between two whole numbers part of a stitch is there */
  made(t: number): number;
}

const JOIN = 2.6, REST = 3.2, PAUSE = 0.3;
/** Stitches a second at the very beginning. */
const FIRST = 5;

/** Seconds the making of n stitches takes: 8 for a few, 24 from about 40,000. */
export const growSeconds = (n: number) => Math.max(8, Math.min(24, 8 + 5.8 * (Math.log10(Math.max(1, n)) - 1.8)));

/** How much time each stitch asks for against the others: tall ones more, the tenth equal one in a row less, a round like the last one less. */
export function weights(g: Graph): Float32Array {
  const TALL: Record<string, number> = { ch: 0.55, slst: 0.55, sc: 1, hdc: 1.15, dc: 1.35, tr: 1.6, dtr: 1.8, trtr: 2, qtr: 2.2, picot: 1.4 };
  const w = new Float32Array(g.nodes.length);
  let before = '';
  for (const r of g.rounds) {
    if (r.first < 0) continue;
    let run = 0, last = '';
    const said: string[] = [];
    for (let i = r.first; i <= r.last; i++) {
      const n = g.nodes[i], kind = `${n.type}${n.tag ?? ''}${n.color ?? ''}`;
      run = kind === last ? run + 1 : 0; last = kind;
      if (said.length < 80) said.push(n.type);
      w[i] = (TALL[n.type] ?? 1.5) * Math.max(0.4, Math.pow(0.95, run));
    }
    const now = said.join(' ');
    if (now === before) for (let i = r.first; i <= r.last; i++) w[i] *= 0.7;
    before = now;
  }
  return w;
}

const STEPS = 400;
/** The part of the work done (0…1) after the part j / STEPS of the time: `first` of the work in the first second at most, then faster and faster, then slower for the last tenth. */
function curve(work: number, seconds: number, first: number, power: number): Float32Array {
  const slow = (x: number) => (x < 0.86 ? 1 : 0.12 + 0.88 * (0.5 + 0.5 * Math.cos((Math.PI * (x - 0.86)) / 0.14)));
  const at = (x: number, a: number) => (Math.min(first, work / seconds) + a * Math.pow(x, power)) * slow(x);
  const sum = (a: number) => { let s = 0; for (let j = 0; j < STEPS; j++) s += at((j + 0.5) / STEPS, a); return (s * seconds) / STEPS; };
  // the sum is a straight line in a
  const s0 = sum(0), s1 = sum(1) - s0, a = Math.max(0, (work - s0) / s1), out = new Float32Array(STEPS + 1);
  let s = 0;
  for (let j = 0; j < STEPS; j++) { s += at((j + 0.5) / STEPS, a); out[j + 1] = s; }
  for (let j = 0; j <= STEPS; j++) out[j] /= s || 1;
  return out;
}

/** `parts`: the pieces that are made one by one and put together at the end (node ranges in working order). */
export function paceOf(g: Graph, parts: readonly { first: number; last: number; like?: number }[] | null = null): Pace {
  const n = g.nodes.length, w = weights(g), sum = new Float64Array(n + 1);
  for (let i = 0; i < n; i++) sum[i + 1] = sum[i] + w[i];
  const grow = growSeconds(n), list = parts?.length ? parts : [{ first: 0, last: n - 1 }];
  const work = (p: { first: number; last: number }) => sum[p.last + 1] - sum[p.first];
  // small parts get more than their share; the second of two equal ones is known already
  const share = list.map((p, k) => Math.pow(Math.max(1, work(p)), 0.62) * ('like' in p && p.like !== undefined && k > 0 ? 0.5 : 1)), all = share.reduce((a, b) => a + b, 0);
  const busy = grow - PAUSE * (list.length - 1) * Math.min(1, 6 / list.length);
  const pause = list.length > 1 ? (grow - busy) / (list.length - 1) : 0;
  let t = 0;
  const curves: Float32Array[] = [];
  const stretches = list.map((p, k): Stretch => {
    const d = (busy * share[k]) / all, s = { first: p.first, last: p.last, from: t, to: t + d };
    curves.push(curve(Math.max(1e-6, work(p)), d, FIRST * (1 + 3 * Math.min(1, k)), list.length > 1 ? (k ? 0.8 : 1.4) : 2));
    t += d + pause;
    return s;
  });
  const made = (at: number): number => {
    if (at <= 0) return 0;
    let k = 0;
    while (k + 1 < stretches.length && at >= stretches[k + 1].from) k++;
    const s = stretches[k];
    if (at >= s.to) return s.last + 1;
    const x = (STEPS * (at - s.from)) / (s.to - s.from), j = Math.min(STEPS - 1, Math.floor(x)), c = curves[k];
    const want = sum[s.first] + work(s) * (c[j] + (c[j + 1] - c[j]) * (x - j));
    let lo = s.first, hi = s.last;
    while (lo < hi) { const m = (lo + hi) >> 1; if (sum[m + 1] <= want) lo = m + 1; else hi = m; }
    return Math.min(s.last + 1, lo + (want - sum[lo]) / Math.max(1e-6, w[lo]));
  };
  const join = parts?.length ? JOIN : 0;
  return { grow, join, rest: REST, total: grow + join + REST, stretches, made };
}
