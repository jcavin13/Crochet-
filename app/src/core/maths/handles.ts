/**
 * Closed bodies with holes through them: a stuffed ring with one or two bars across it (genus 2 and 3), and a mug whose handle is the ring's hole.
 * A bar or handle is a tube worked round a slit of the body and joined all round a second slit. Coming from outside to the second slit, its last
 * round runs the other way round it than its first ran round the first; joined the same way round, the piece would have one side only.
 */
import type { SimConfig } from '../params';
import type { Network } from '../sim/network';
import { fabricOf, type Fabric } from './fabric';
import type { P3 } from './measure';
import { Rounds, type Rnd } from './rounds';
import { closing, fillFrom, rest } from './tube';

export interface Slit { /** the round whose stitches are left out (1-based); the chains are in the next */ round: number; count: number; before: number; wide: number }
export interface Handle { name: string; rounds: Rnd[]; from: Slit; to: Slit }
export interface HandlePlan { kind: 'double' | 'triple' | 'mug'; body: { name: string; rounds: Rnd[] }; handles: Handle[] }

/** Leaves a slit in the round being worked, and closes the round over it. */
function slit(p: Rounds, wide: number, say: string): Slit {
  const n = p.count, before = Math.floor((n - wide) / 2), after = n - wide - before, st = p.stitch, s = { round: p.rounds, count: n, before, wide };
  p.say(say).add(`${st} in next ${before} sts, ch ${wide}, sk next ${wide} sts, ${st} in next ${after} sts`, n - wide);
  p.add(`${st} in next ${before} sts, ${st} in each of next ${wide} ch, ${st} in next ${after} sts`, n);
  return s;
}
/** A tube from one slit to another, `rows` rounds long, both ends counted. */
function handle(name: string, body: string, from: Slit, to: Slit, rows: number, last: string): Handle {
  const p = new Rounds(), k = from.wide, n = 2 * k;
  p.say('Work round the slit: along the stitches left out, then back along the underside of the chains.')
    .add(`sk next ${from.before} sts of Rnd ${from.round} of ${body}, sc in next ${k} sts of Rnd ${from.round} of ${body}, ${k} sc in next ch-${k} sp of Rnd ${from.round + 1} of ${body}`, n)
    .even(rows - 2).say(...last.split('\n'))
    .add(`*sc2tog (in next st, in first ch-${k} sp of Rnd ${to.round + 1} of ${body})* x${k}, sk ${to.count - to.before - to.wide + 1} corresponding sts of Rnd ${to.round} of ${body}, *sc2tog (in next st, in corresponding st of Rnd ${to.round} of ${body})* x${k}`, n);
  return { name, rounds: p.list, from, to };
}

/** A ring with bars: `n` stitches round the tube, a hole wide enough for the bars. */
export function barPlan(bars: 1 | 2, w: number, h: number, size = 2): HandlePlan {
  const n = 6 + 3 * size + (size % 2), k = size === 1 ? 3 : size === 2 ? 4 : 5, r = (n * w) / (2 * Math.PI), R = r * (bars === 1 ? 4.1 : 4.3), rows = 2 * Math.round((Math.PI * R) / h), p = new Rounds(), a = bars === 1 ? 0 : 0.62;
  // the ring begins at the bottom; its slits look at the hole
  const at = (bars === 1 ? [0, Math.PI] : [-a, a, Math.PI - a, Math.PI + a]).map((t) => Math.round(((t + Math.PI / 2) / (2 * Math.PI)) * rows));
  p.chain(n); const slits: Slit[] = [];
  at.forEach((q, i) => { p.even(q - p.rounds - 1); slits.push(slit(p, k, i ? 'Another slit, over the first.' : `A slit: ${k} chains over ${k} stitches left out.`)); });
  p.even(rows - 1 - p.rounds);
  const len = 2 * (R - r) - (bars === 1 ? 0 : 2 * R * (1 - Math.cos(a))), bar = Math.max(4, Math.round((len - 0.5 * r) / h));
  const last = 'Stuff the ring through the slits, then this bar.\nJoin it round the slit across the hole: along the chains first, then back along the stitches left out.';
  const hs = bars === 1 ? [handle('Bar', 'Ring', slits[0], slits[1], bar, last)] : [handle('Bar one', 'Ring', slits[1], slits[2], bar, last), handle('Bar two', 'Ring', slits[0], slits[3], bar, last)];
  return { kind: bars === 1 ? 'double' : 'triple', body: { name: 'Ring', rounds: [...p.list, { text: closing(n), count: n, before: ['Bring the end round to the beginning, the slits all on the inside of the ring, and close it: every stitch goes through a stitch of the last round and through the empty side of a chain of the first.'] }] }, handles: hs };
}
/** A mug: lining and outside in one piece, with something soft between them, and a handle. */
export function mugPlan(size: number, w: number, h: number): HandlePlan {
  const p = new Rounds(), inner = 24 + 6 * size, outer = inner + 12, tall = Math.round((0.95 * inner * w) / Math.PI / h); void w;
  p.say('The inside of the mug, from the middle of its floor.').ring(6); for (let c = 12; c <= inner; c += 6) p.to(c);
  p.say('Up the inside.').even(tall - 1).say('Over the rim.').to(inner + 6).to(outer).say('Down the outside.').even(1);
  const up = Math.max(2, Math.round(tall * 0.12)); p.even(up); const a = slit(p, 4, 'A slit for the top of the handle: 4 chains over 4 stitches left out.');
  p.even(Math.max(3, Math.round(tall * 0.42))); const b = slit(p, 4, 'And one for its foot, right below.');
  while (p.rounds < b.round + up + 3) p.even(1);
  p.say('The bottom. Put a thin layer of stuffing between the walls as you go, or a strip of felt: they should not bulge.');
  for (let c = outer - 6; c >= 6; c -= 6) p.to(c);
  const span = (b.round - a.round) * h, bar = Math.round((Math.PI * 0.62 * span + 0.35 * span) / h);
  return { kind: 'mug', body: { name: 'Mug', rounds: p.list }, handles: [handle('Handle', 'Mug', a, b, Math.max(8, bar), 'Stuff the handle.\nBend it down and join it round the lower slit: along the chains first, then back along the stitches left out.')] };
}

type V = [number, number, number];
const sub = (a: P3, b: P3): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: P3, b: P3): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v: P3): V => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

export interface HandleShape { x: Float64Array; ok: boolean; fabric: Fabric; stretch: number }
export async function handleShape(net: Network, cfg: SimConfig, p: HandlePlan, o: { pause?: () => Promise<boolean>; told?: (s: number) => void } = {}): Promise<HandleShape | null> {
  const f = fabricOf(net), g = net.graph, pieces = g.pieces!, body = pieces[0], x = new Float64Array(3 * net.nParticles), w = net.width[f.course[0]], h = net.height[f.course[0]], at = (i: number): V => [x[3 * i], x[3 * i + 1], x[3 * i + 2]];
  const ids = (r: number) => { const R = g.rounds[r], out: number[] = []; for (let i = R.first; i <= R.last; i++) if (f.used[i] && !(g.nodes[i].type === 'ch' && r === body.firstRound)) out.push(i); return out; };
  const all = Array.from({ length: body.lastRound - body.firstRound + 1 }, (_, r) => ids(body.firstRound + r));
  if (p.kind === 'mug') {
    // turned about its axis: the counts give the radii, the heights of the stitches the rest; up inside, down outside
    let z = 0, was = 0, dir = 1; const turn = new Float64Array(net.nParticles), top = all.findIndex((l, k) => k > 3 && l.length > all[k - 1].length && all[k - 1].length === all[k - 2].length);
    const inner = all[top - 1].length; void inner;
    all.forEach((l, k) => {
      const R = (l.length + (l.length < inner && k > top ? 0 : 0)) * w / (2 * Math.PI) * (l.length < all[top + 1].length && k > top + 2 && k <= top + 40 && all[k + 1]?.length === all[k - 1]?.length ? 1 : 1), n = l.length, full = k > top && k + 1 < all.length && all[k + 1].length > n ? all[k + 1].length : n, rr = (full * w) / (2 * Math.PI);
      const dr = k ? rr - was : 0, floor = k > 0 && k < top && l.length > all[k - 1].length; if (k >= top + 2) dir = -1;
      if (k) z += floor ? 0 : dir * Math.sqrt(Math.max((k >= top && k < top + 2 ? 0.4 * h : 0.15 * h) ** 2, h * h - dr * dr)); was = rr; void R;
      let c = 0, s = 0; l.forEach((i, m) => { const q = f.legs[i][0]; if (q === undefined || q >= net.nNodes) return; const t = turn[q] - (2 * Math.PI * m) / n; c += Math.cos(t); s += Math.sin(t); });
      const t0 = k ? Math.atan2(s, c) : 0; l.forEach((i, m) => { const t = t0 + (2 * Math.PI * m) / n; turn[i] = t; x[3 * i] = rr * Math.cos(t); x[3 * i + 1] = rr * Math.sin(t); x[3 * i + 2] = z; });
    });
  } else {
    const n = all[0].length, rows = all.length, r = (n * w) / (2 * Math.PI), R = (rows * h) / (2 * Math.PI), s = p.handles[0].from;
    all.forEach((l, q) => { const a = (2 * Math.PI * (q + 1)) / rows - Math.PI / 2; l.forEach((i, m) => { const t = Math.PI + (2 * Math.PI * (m + 0.5 - s.before - s.wide / 2)) / n; x[3 * i] = (R + r * Math.cos(t)) * Math.cos(a); x[3 * i + 1] = (R + r * Math.cos(t)) * Math.sin(a); x[3 * i + 2] = r * Math.sin(t); }); });
    all[0].forEach((i, m) => { const q = f.legs[i][0], b = all[rows - 1][m]; for (let d = 0; d < 3; d++) x[3 * q + d] = (x[3 * i + d] + x[3 * b + d]) / 2; });
  }
  // the bars, each along its line between the middles of its two slits
  const mid = (q: number[]): V => q.reduce<V>((v, i) => [v[0] + x[3 * i] / q.length, v[1] + x[3 * i + 1] / q.length, v[2] + x[3 * i + 2] / q.length], [0, 0, 0]);
  p.handles.forEach((q, b) => {
    const P = pieces[1 + b], rounds = Array.from({ length: P.lastRound - P.firstRound + 1 }, (_, r) => ids(P.firstRound + r)), rows = rounds.length, A = mid(rounds[0].map((i) => f.legs[i][0])), B = mid(rounds[rows - 1].map((i) => f.legs[i][1])), r = (rounds[0].length * w) / (2 * Math.PI);
    const line: V[] = [], tan: V[] = [], out: V = unit([A[0], A[1], 0]), far = p.kind === 'mug' ? 0.62 * Math.abs(A[2] - B[2]) + 4 : 0;
    // a bar leaves the ring straight from its wall, and only then turns to the other side
    const wide = 0.7 * Math.hypot(...sub(A, B)), oa = unit([-A[0], -A[1], 0]), ob = unit([-B[0], -B[1], 0]), bar = (t: number): V => { const u = 1 - t, q = [u * u * (1 + 2 * t), u * u * t * wide, t * t * (3 - 2 * t), t * t * u * wide]; return [0, 1, 2].map((d) => q[0] * A[d] + q[1] * oa[d] + q[2] * B[d] + q[3] * ob[d]) as V; };
    for (let i = 0; i < rows; i++) { const t = (i + 0.7) / (rows + 0.4), a = Math.PI * t; line.push(p.kind === 'mug' ? [A[0] + 1.25 * far * Math.sin(a) * out[0], A[1] + 1.25 * far * Math.sin(a) * out[1], (A[2] + B[2]) / 2 + ((A[2] - B[2]) / 2) * Math.cos(a) * (1 + 0.25 * Math.sin(a))] : bar(t)); }
    for (let i = 0; i < rows; i++) tan.push(unit(sub(line[Math.min(rows - 1, i + 1)], line[Math.max(0, i - 1)])));
    let a = unit(cross(tan[0], Math.abs(tan[0][2]) < 0.9 ? [0, 0, 1] : [1, 0, 0])); const F: V[] = tan.map((t) => { const c = dot(a, t); return (a = unit([a[0] - c * t[0], a[1] - c * t[1], a[2] - c * t[2]])); });
    // the turn that brings a round nearest to the lips it is worked into, and which way round it goes
    const best = (i: number, legs: number[]) => { const T = tan[i], U = F[i], Q = cross(T, U), n = legs.length, C = mid(legs); let out2 = { t: 0, s: 1, v: -Infinity }; for (const s of [1, -1]) { let c = 0, d = 0; legs.forEach((l, m) => { const v = sub(at(l), C), t = Math.atan2(dot(v, Q), dot(v, U)) - (s * 2 * Math.PI * m) / n, e = Math.hypot(...v); c += e * Math.cos(t); d += e * Math.sin(t); }); const v = Math.hypot(c, d); if (v > out2.v) out2 = { t: Math.atan2(d, c), s, v }; } return out2; };
    const s0 = best(0, rounds[0].map((i) => f.legs[i][0])), s1 = best(rows - 1, rounds[rows - 1].map((i) => f.legs[i][1])), miss = Math.atan2(Math.sin(s1.t - s0.t), Math.cos(s1.t - s0.t));
    rounds.forEach((l, i) => { const U = F[i], Q = cross(tan[i], U), n = l.length; l.forEach((j, m) => { const t = s0.t + (miss * i) / (rows - 1) + (s0.s * 2 * Math.PI * m) / n; for (let d = 0; d < 3; d++) x[3 * j + d] = line[i][d] + r * (Math.cos(t) * U[d] + Math.sin(t) * Q[d]); }); });
  });
  const q = await fillFrom(net, f, cfg, x, p.kind === 'mug' ? 0.004 : 0.04, { ...o, bend: p.kind === 'mug' ? 3 : 1 }); if (!q) return null;
  rest(net, f, q.x);
  return { ...q, fabric: f };
}
