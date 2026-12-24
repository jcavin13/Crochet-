/**
 * What lies on a head already, and how much room there is left. The planner puts nothing on a face without asking here: a part goes to the
 * nearest place with room, or is made smaller, or is left out with a reason. Distances run along the curve of the head (mm).
 */
import { same } from '../sim/detmath';
import type { Maker, Site } from './maker';

type P3 = readonly [number, number, number];
/** `what`: as it is called in a sentence; `at`: places it covers, `reach`: how far it goes round each of them. */
export interface Thing { what: string; at: P3[]; reach: number }

export class Room {
  readonly things: Thing[] = [];
  private readonly R: number;
  constructor(private readonly m: Maker, private readonly s: Site, width: number) { this.R = width / 2; }

  /** A place on the head by its angle from the front, or by its stitch. */
  at(round: number, angle: number): P3 { return this.m.point(this.s, round, angle); }
  st(round: number, st: number): P3 { return this.at(round, this.m.angleOf(this.s, round, st)); }

  /** A patch laid on, `r` mm from its middle to the tops of its last round. */
  disc(what: string, at: P3, r: number): Thing { return { what, at: [at], reach: r + 0.5 * this.m.w }; }
  /** A part sewn on by an open edge `r` mm wide from its middle. */
  seam(what: string, at: P3, r: number): Thing { return this.disc(what, at, this.R * Math.asin(Math.min(1, r / this.R))); }
  /** Embroidery from place to place. */
  line(what: string, ...lines: P3[][]): Thing {
    const at: P3[] = [];
    for (const l of lines) l.forEach((p, k) => { const q = l[k - 1]; if (q) for (const t of [0.25, 0.5, 0.75]) at.push([0, 1, 2].map((i) => q[i] + t * (p[i] - q[i])) as unknown as P3); at.push(p); });
    return { what, at, reach: 0.13 * this.m.w };
  }

  between(a: Thing, b: Thing): number {
    let best = Infinity;
    for (const p of a.at) for (const q of b.at) best = Math.min(best, (p[0] - q[0]) ** 2 + (p[1] - q[1]) ** 2 + (p[2] - q[2]) ** 2);
    return same(2 * this.R * Math.asin(Math.min(1, Math.sqrt(best) / 2 / this.R)) - a.reach - b.reach);
  }
  /** How far a part, or the nearer one of a pair, is from everything there is; a pair also from each other. */
  free(...t: Thing[]): number {
    let out = t.length > 1 ? this.between(t[0], t[1]) : Infinity;
    for (const a of t) for (const b of this.things) out = Math.min(out, this.between(a, b));
    return out;
  }
  /** What is nearer to it than `room`. */
  crowding(room: number, ...t: Thing[]): string[] { return [...new Set(this.things.filter((b) => t.some((a) => this.between(a, b) < room)).map((b) => b.what))]; }
  put(...t: Thing[]) { this.things.push(...t); }
}

/** A way to place something: `way` says how far that is from where it belongs. */
export interface Try<T> { way: number; make: () => T }
/** The nearest one with room for it, or else the one with the most. */
export function nearest<T>(tries: Try<T>[], free: (t: T) => number, room: number): { got: T; free: number } {
  let best: { got: T; free: number } | undefined;
  for (const { make } of tries.map((t, k) => ({ ...t, k })).sort((a, b) => a.way - b.way || a.k - b.k)) {
    const got = make(), f = free(got);
    if (f >= room) return { got, free: f };
    if (!best || f > best.free) best = { got, free: f };
  }
  return best!;
}
/** Steps in two directions, in degrees, by how far they lead away; `side`: how much worse it is to go out than up (eyes far apart look startled). */
export const steps = <T>(ups: readonly number[], outs: readonly number[], make: (up: number, out: number) => T, more = 0, side = 1): Try<T>[] => ups.flatMap((up) => outs.map((out) => ({ way: up * up + side * out * out + more, make: () => make(up, out) })));
export const upTo = (to: number, step = 3): number[] => Array.from({ length: Math.floor(Math.abs(to) / step) + 1 }, (_, k) => Math.sign(to) * k * step + 0);

/** Why something is not there: `what` and the words in `by` are plurals, but for the parts there is one of. */
export const noRoom = (what: string, by: readonly string[]) => {
  const list = by.map((x) => `the ${x}`), all = !list.length ? 'a head this small' : list.length > 1 ? `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}` : list[0], one = by.length < 2 && !(by[0] ?? '').endsWith('s');
  return `${all[0].toUpperCase()}${all.slice(1)} ${one ? 'leaves' : 'leave'} no room for ${what}, so they are left out.`;
};
