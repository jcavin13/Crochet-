/**
 * The quick drawing of a ball: every stitch as a line from its foot to its top, every chain loop as a hanging line, laid on the ball
 * where the pencil puts them (core/ball/model.ts) and seen from the side. No springs, so it is there at once. Pure.
 */
import { tautOver, type BallPlan } from '@/core/ball';

export interface Lines {
  /** Lines nearer the middle of the picture, and those near the edge, which are drawn fainter. */
  near: string; rim: string;
  /** Close stitches, puffs and clusters: the same two, drawn a little thicker. */
  thick: string; thickRim: string;
}
export interface Drawing {
  /** The balloon's radius in the picture's units; its middle is at 0, 0. */
  r: number;
  /** Width of the thread. */
  w: number;
  /** The lines of each thread, by its letter in the pattern. */
  threads: { mark: 'A' | 'B'; lines: Lines }[];
}
const TILT = (20 * Math.PI) / 180, BULKY = new Set(['puff', 'popcorn', 'cl', 'cluster']);

/** `R` is 50 units, whatever the ball's size. */
export function drawBall(p: BallPlan): Drawing {
  const R = (5 * p.finishedCm) / tautOver(p.design.idea), k0 = 50, order = p.design.construction === 'spiral' ? 1 : p.design.order, halves = p.design.construction === 'halves';
  const end = p.rounds[p.rounds.length - 1].tier.s, whole = halves ? Math.max(end, 0.5 * Math.PI * R * 0.98) : Math.PI * R, ct = Math.cos(TILT), stl = Math.sin(TILT);
  const empty = () => ({ near: [] as string[], rim: [] as string[], thick: [] as string[], thickRim: [] as string[] }), all = { A: empty(), B: empty() };
  // colatitude and azimuth to the picture; z towards the eye
  const see = (s: number, x: number, low: boolean) => {
    const a = ((halves ? (0.5 * Math.PI * s) / whole : (Math.PI * s) / whole)), t = low ? Math.PI - a : a, u = 2 * Math.PI * x, X = Math.sin(t) * Math.sin(u), Y = Math.cos(t), Z = Math.sin(t) * Math.cos(u);
    return { x: k0 * X, y: -k0 * (Y * ct - Z * stl), z: Y * stl + Z * ct };
  };
  const f = (v: number) => (Math.round(v * 10) / 10).toString();
  for (const low of halves ? [false, true] : [false]) p.rounds.forEach((r) => {
    // (a round says which thread it is worked with, in a ball that has two)
    const n = r.tier.spots.length, out = all[(r as { ink?: 'A' | 'B' }).ink ?? 'A'];
    for (let rep = 0; rep < order; rep++) r.tier.spots.forEach((q, i) => {
      const at = (x: number) => (rep + x) / order;
      if (q.e.kind === 'st') {
        const foot = q.foot ?? { x: q.x, s: Math.max(0, q.s - 2) }, dx = foot.x - q.x, a = see(foot.s, at(q.x + dx - Math.round(dx)), low), b = see(q.s, at(q.x), low), z = (a.z + b.z) / 2;
        if (z < 0.02) return;
        (BULKY.has(q.e.type) ? (z > 0.35 ? out.thick : out.thickRim) : z > 0.35 ? out.near : out.rim).push(`M${f(a.x)} ${f(a.y)}L${f(b.x)} ${f(b.y)}`);
      } else {
        const A = r.tier.spots[(i + n - 1) % n], B = r.tier.spots[(i + 1) % n], xa = A.x - (i === 0 ? 1 : 0), xb = B.x + (i === n - 1 ? 1 : 0), room = Math.max(0.01, ((xb - xa) * r.tier.arc) / 1), sag = Math.sqrt(Math.max(0, q.w * q.w - room * room)) / 2;
        const a = see(A.s, at(xa), low), b = see(B.s, at(xb), low), m = see(Math.min(whole, (A.s + B.s) / 2 + 1.4 * sag), at((xa + xb) / 2), low);
        if (m.z < 0.02) return;
        (m.z > 0.35 ? out.near : out.rim).push(`M${f(a.x)} ${f(a.y)}Q${f(2 * m.x - (a.x + b.x) / 2)} ${f(2 * m.y - (a.y + b.y) / 2)} ${f(b.x)} ${f(b.y)}`);
      }
    });
  });
  const lines = (o: ReturnType<typeof empty>): Lines => ({ near: o.near.join(''), rim: o.rim.join(''), thick: o.thick.join(''), thickRim: o.thickRim.join('') });
  return { r: k0, w: (0.55 * k0) / R, threads: (['A', 'B'] as const).filter((m) => m === 'A' || Object.values(all[m]).some((x) => x.length)).map((mark) => ({ mark, lines: lines(all[mark]) })) };
}
