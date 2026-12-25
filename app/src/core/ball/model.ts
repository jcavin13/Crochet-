/**
 * Lace laid on a ball, worked out with a pencil: how far from the pole each round reaches and how wide it lies.
 *
 * A place of a round (a stitch top or a chain space) has a distance `s` from the pole, measured along the ball, and a
 * width. A round at s has 2πR·sin(s/R) to go round, not the 2πs of a flat piece. Stitches take their own width, chains
 * the room that is left; a chain longer than its room hangs down, and the next round starts from its lowest point. That
 * is how open lace fits a ball. Checked against lace settled on a ball by the app's springs (docs/audit/2026-12-24-lace-ball).
 */
import { entryOf } from '../generate/emit';
import type { Entry, Item, Op, Stitch } from '../generate/types';
import type { ParamSet } from '../params';

export interface Spot { e: Entry; /** mm from the pole along the ball: a stitch's top, a chain's ends */ s: number; /** own width, a chain laid straight */ w: number; /** where it lies along the repeat, 0 to 1 */ x: number; /** a stitch: where it is worked, for the drawing */ foot?: { x: number; s: number } }
export interface Tier {
  /** one repeat, in working order */
  spots: Spot[];
  /** middle distance of the stitch tops from the pole */
  s: number;
  /** width of a repeat laid straight, and the arc it has at s */
  width: number; arc: number;
  /** How much too wide its widest fan is: stitches in one place can spread over a half circle, not further. 0: none is. */
  crowd: number;
}

export interface Stage { R: number; order: number; params: ParamSet; /** another body than a ball: how far it is round at s (core/form) */ round?: (s: number) => number }

/** Round the ball at s from the pole, mm; what there is for one repeat. */
export const around = (R: number, s: number) => 2 * Math.PI * R * Math.sin(Math.min(Math.PI, Math.max(0, s / R)));
export const arcAt = (g: Stage, s: number) => (g.round ? g.round(s) : around(g.R, s)) / g.order;

const typeOf = (s: Stitch) => (s.t === 'cl' ? s.base : s.t === 'pc' ? 'popcorn' : s.t);
export const heightOf = (g: Stage, s: Stitch) => g.params.stitches[typeOf(s)].height;
export const widthOf = (g: Stage, s: Stitch) => g.params.stitches[typeOf(s)].width;
export const chain = (g: Stage) => g.params.stitches.ch.width;

/** The room a chain space has, when the stitches of its round keep their width. */
export function roomOf(t: Tier, x: Spot): number {
  const sts = t.spots.reduce((n, p) => n + (p.e.kind === 'st' ? p.w : 0), 0), chs = t.width - sts;
  return chs > 0 ? Math.max(0.05 * x.w, ((t.arc - sts) * x.w) / chs) : 0;
}

/**
 * How much of its width a fan fills: stitches from one place end on a curve, and the round goes straighter than that. Halfway
 * between the curve and the straight line across it. `base`: how wide the feet stand.
 */
export function fanned(width: number, height: number, base: number): number {
  const turn = Math.min(Math.PI, Math.max(0, width - base) / height);
  return turn > 0 ? (1 + (2 * Math.sin(turn / 2)) / turn) / 2 : 1;
}

/** How far a chain `length` long hangs below its ends `room` apart when `k` stitches are worked into it. */
export function dip(length: number, room: number, k: number): number {
  const foot = Math.min(room, (length * (k - 1)) / k);
  return Math.sqrt(Math.max(0, ((length - foot) / 2) ** 2 - ((room - foot) / 2) ** 2));
}

/**
 * How badly a round fits: 0 where it is as wide as wanted. Too narrow is worse than too wide, which only hangs; and the
 * closer the round, the less it may be either: chains give, stitches do not.
 */
export function misfit(t: Tier, want: number): number {
  const loose = t.spots.reduce((x, p) => x + (p.e.kind === 'sp' ? p.w : 0), 0) / t.width, ratio = t.width / t.arc, d = ratio - (1.03 + (want - 1.03) * Math.min(1, loose / 0.35));
  return (d < 0 ? 30 : 9) * d * d + (ratio < 0.87 ? 3 : 0) + 12 * Math.max(0, ratio - 1.12 - 0.7 * loose);
}

/** How far apart two places of a repeat are, round the repeat: 0 to 0.5. */
export const apart = (a: number, b: number) => Math.abs(a - b - Math.round(a - b));
/** The place of a tier nearest to x. */
export const nearest = (t: Tier, x: number, ok: (p: Spot) => boolean = () => true): number => { let at = -1; t.spots.forEach((p, i) => { if (ok(p) && (at < 0 || apart(p.x, x) < apart(t.spots[at].x, x) - 1e-9)) at = i; }); return at; };
/**
 * The mirror of a design: a stitch at x has its twin at the returned number less x. Found by trying: the one that lays
 * every round best onto itself.
 */
export function mirrorOf(tiers: readonly Tier[]): number {
  let best = 0, least = Infinity;
  for (let k = 0; k < 48; k++) {
    const m = k / 48; let off = 0;
    for (const t of tiers) { const own = t.spots.filter((p) => p.e.kind === 'st'); for (const p of own) off += own.reduce((d, q) => (q.e.kind === 'st' && p.e.kind === 'st' && q.e.type === p.e.type ? Math.min(d, apart(q.x, m - p.x)) : d), 0.5) / own.length; }
    if (off < least - 1e-9) { least = off; best = m; }
  }
  return best;
}

/** One repeat of `ops` worked into the tier below (null: into the ring). Throws when the places run out. */
export function lay(g: Stage, below: Tier | null, ops: Op[]): Tier {
  const spots: Spot[] = [];
  let at = 0, foot = 0, fx = 0, crowd = 0, last: { n: number; i: number } | undefined;
  const seek = (ok: (e: Entry) => boolean): number => {
    if (!below) return -1;
    for (let k = at; k < below.spots.length; k++) if (ok(below.spots[k].e)) { at = k + 1; return k; }
    throw new Error('the round below has no such place left');
  };
  const st = (s: Stitch, base: number) => { spots.push({ e: entryOf(s), s: base + heightOf(g, s), w: widthOf(g, s), x: fx, foot: { x: fx, s: base } }); };
  const ch = (n: number) => { const p = spots[spots.length - 1]; if (p?.e.kind === 'sp') { p.e = { kind: 'sp', len: p.e.len + n }; p.w += n * chain(g); } else spots.push({ e: { kind: 'sp', len: n }, s: NaN, w: n * chain(g), x: NaN }); };
  const items = (xs: Item[], base: number) => { for (const x of xs) { if (x.k === 'st') for (let k = 0; k < x.n; k++) st(x.s, base); else if (x.k === 'ch') ch(x.n); } };
  const count = (xs: Item[]) => Math.max(1, xs.reduce((n, x) => n + (x.k === 'st' ? x.n : 0), 0));
  for (const o of ops) {
    if (o.k === 'ch') ch(o.n);
    else if (o.k === 'skipSt') for (let k = 0; k < o.n; k++) seek((e) => e.kind === 'st');
    else if (o.k === 'skipSp') for (let k = 0; k < (o.n ?? 1); k++) seek((e) => e.kind === 'sp' && e.len === o.len);
    else if (o.k === 'each') for (let k = 0; k < o.count; k++) { const p = below!.spots[seek((e) => e.kind === 'st')]; fx = p.x; st(o.s, p.s); }
    else if (o.k === 'tog') { let b = 0, x = 0; for (let k = 0; k < o.legs; k++) { const p = below!.spots[seek((e) => e.kind === 'st')]; b += p.s; x += p.x; } fx = x / o.legs; st({ t: o.s }, b / o.legs); }
    else if (o.k === 'into') {
      const p = o.place;
      if (p.to === 'ring') foot = 0;
      else if (p.to === 'st') { const q = below!.spots[seek((e) => e.kind === 'st')]; foot = q.s; fx = q.x; }
      else if (p.to === 'sp') { const i = seek((e) => e.kind === 'sp' && e.len === p.len), x = below!.spots[i], n = count(o.items); last = { n, i }; fx = x.x; foot = x.s + dip(x.w, roomOf(below!, x), n); }
      else if (p.to !== 'same' || !last && !below) throw new Error('not a place of a ball');
      const from = spots.length;
      items(o.items, foot);
      // stitches in one place spread out side by side
      const own = spots.slice(from), n = count(o.items);
      if (n > 1 && p.to !== 'ring') {
        const wide = own.reduce((x, y) => x + y.w, 0), high = Math.max(...o.items.flatMap((x) => (x.k === 'st' ? [heightOf(g, x.s)] : []))), base = p.to === 'sp' ? p.len * chain(g) * ((n - 1) / n) : 0, k = fanned(wide, high, base);
        crowd = Math.max(crowd, wide / (Math.PI * high + base) - 1);
        for (const y of own) if (y.e.kind === 'st') y.w *= k; // (a chain keeps its length)
      }
      const all = own.reduce((x, y) => x + y.w, 0), arc = arcAt(g, Math.max(foot, ...own.map((y) => (Number.isNaN(y.s) ? 0 : y.s))));
      let along = -all / 2; for (const y of own) { y.x = fx + (along + y.w / 2) / arc; along += y.w; }
    } else throw new Error(`a ball has no "${o.k}"`);
  }
  // a chain hangs from the stitches on either side of it, across the start of the repeat too
  const n = spots.length;
  spots.forEach((p, i) => { if (p.e.kind === 'sp' && Number.isNaN(p.s)) { let a = i, b = i; do a = (a + n - 1) % n; while (spots[a].e.kind === 'sp' && a !== i); do b = (b + 1) % n; while (spots[b].e.kind === 'sp' && b !== i); p.s = (spots[a].s + spots[b].s) / 2; const A = spots[a].x - (a > i ? 1 : 0), B = spots[b].x + (b < i ? 1 : 0); p.x = (A + B) / 2; } });
  if (!below) spots.forEach((p, i) => { p.x = (i + 0.5) / n; if (p.foot) p.foot.x = p.x; });
  // close stitches all round lie evenly, wherever their feet are
  else if (spots.every((p) => p.e.kind === 'st')) { const from = spots.reduce((x, p, i) => x + p.x - i / n, 0) / n; spots.forEach((p, i) => { p.x = from + i / n; }); }
  const sts = spots.filter((p) => p.e.kind === 'st'), s = sts.reduce((x, p) => x + p.s, 0) / Math.max(1, sts.length);
  return { spots, s, width: spots.reduce((x, p) => x + p.w, 0), arc: arcAt(g, s), crowd };
}
