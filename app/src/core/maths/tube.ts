/** Stuffed tubes: laid along a closed line, their ends sewn to each other; and the shaped ring, worked round and round its hole. */
import type { SimConfig } from '../params';
import type { Network } from '../sim/network';
import { same } from '../sim/detmath';
import { fabricOf, type Fabric } from './fabric';
import type { P3 } from './measure';
import { Rounds, type Rnd } from './rounds';
import { bodyOf } from './inflate';
import { Apart, neighbourhood, settle, KEPT, springsFor, stretchOf, type MathSprings } from './solve';
import { ropeLine, type KnotId } from './curves';

type V = [number, number, number];
const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a: P3, b: P3): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], unit = (v: P3): V => { const l = Math.hypot(...v) || 1; return [v[0] / l, v[1] / l, v[2] / l]; };

/** One tube of `n` stitches round and `rows` rounds, closed on itself by a round worked through both ends. */
export function tubeRounds(n: number, rows: number): Rnd[] {
  const p = new Rounds();
  p.chain(n).say('The tube. Stuff it as it grows, evenly and not hard: it has to bend. Leave the last bit empty until the ends meet.').even(rows - 2);
  return [...p.list, { text: closing(n), count: n, before: ['Bring the end to the beginning, without twisting the tube, and close it: every stitch goes through a stitch of the last round and through the empty side of a chain of the first.', 'Two or three stitches before the end, fill the last gap with stuffing.'] }];
}
export const closing = (n: number): string => `*sc2tog (in next st, in other side of next ch of Rnd 1)* x${n}`;

export interface TubeShape { x: Float64Array; ok: boolean; fabric: Fabric; axes: P3[][]; stretch: number }
/** The rounds of every piece in order, chains of the first ring left out. */
function roundsOf(net: Network, f: Fabric, from: number, to: number): number[][] {
  const g = net.graph; return g.rounds.filter((r) => r.index >= from && r.index <= to).map((r) => f.course.filter((i) => g.nodes[i].round === r.index)).filter((l) => l.length);
}
const middleOf = (x: ArrayLike<number>, ids: number[]): P3 => [0, 1, 2].map((d) => ids.reduce((s, i) => s + x[3 * i + d], 0) / ids.length) as unknown as P3;

/**
 * Packed stuffing holds a tube round where it bends (physics.md 7.5: it carries shear, which air does not): weak chords across every round of a narrow
 * tube, from each stitch to the one opposite, there and a round further on, and weak struts along it, so that a bend is shared out and does not fold.
 */
function packed(net: Network, f: Fabric, s: MathSprings, stretch: number): MathSprings {
  const g = net.graph, I: number[] = [], J: number[] = [], L: number[] = [], k: number[] = [], add = (a: number, b: number, l: number, q: number) => { I.push(a); J.push(b); L.push(l); k.push(q); };
  const pieceOf = (r: number) => g.pieces?.findIndex((p) => r >= p.firstRound && r <= p.lastRound) ?? 0, rounds = g.rounds.map((r) => ({ r: r.index, ids: f.course.filter((i) => g.nodes[i].round === r.index) })).filter((q) => q.ids.length >= 6 && q.ids.length <= TUBE);
  for (let a = 0; a < rounds.length;) {
    let b = a; while (b + 1 < rounds.length && rounds[b + 1].ids.length === rounds[a].ids.length && pieceOf(rounds[b + 1].r) === pieceOf(rounds[a].r)) b++;
    const run = rounds.slice(a, b + 1), m = run.length, n = run[0].ids.length, w = net.width[run[0].ids[0]], h = net.height[run[0].ids[0]], d = ((1 + stretch) * n * w) / Math.PI;
    // closed on itself: the last round is worked into the chain the first stands on
    const last = run[m - 1].ids, shut = m > 6 && f.legs[last[0]].length === 2 && f.legs[run[0].ids[0]]?.[0] === f.legs[last[0]][1]; a = b + 1;
    run.forEach((q, r) => {
      // (an open end is worked round a slit, and lies as flat as the slit does)
      if (!shut && (r < FLAT || r >= m - FLAT)) return;
      for (let v = 0; v < n; v++) {
        if (v < n / 2) add(q.ids[v], q.ids[(v + (n >> 1)) % n], d, CHORD);
        const at = (s: number) => (r + s < m ? run[r + s] : shut ? run[(r + s) % m] : undefined)?.ids;
        const one = at(1), far = at(4);
        if (one) add(q.ids[v], one[(v + (n >> 1)) % n], Math.hypot(d, h), CHORD);
        if (far && m > 8) add(q.ids[v], far[v], 4 * h * (1 + stretch) + (r + 4 >= m ? h : 0), STRUT);
      }
    });
  }
  const m = s.m + I.length, grow = (a: Float64Array, b: number[]) => { const o = new Float64Array(m); o.set(a); o.set(b, a.length); return o; };
  return { ...s, m, I: Int32Array.from([...s.I, ...I]), J: Int32Array.from([...s.J, ...J]), L: grow(s.L, L), kL: grow(s.kL, L.map((l, q) => k[q] / l)), slack: new Uint8Array(m) };
}
/** rounds of up to so many stitches count as a tube; the chords' stiffness beside k_course = 1 */
const TUBE = 16, CHORD = 0.25, STRUT = 0.08, FLAT = 3;

/** Fills whatever closes in the net, from a given start. */
export async function fillFrom(net: Network, f: Fabric, cfg: SimConfig, start: Float64Array, stretch: number, o: { pause?: () => Promise<boolean>; told?: (s: number) => void; bend?: number; /** held weakly where it was laid */ held?: number } = {}): Promise<{ x: Float64Array; ok: boolean; stretch: number } | null> {
  const s = packed(net, f, springsFor(net, f, cfg, { bend: o.bend }), stretch), w = f.course.reduce((v, i) => v + Math.min(net.width[i], net.height[i]), 0) / f.course.length, apart = new Apart(KEPT * w, neighbourhood(f, 2), f.used, 1), body = bodyOf(f, start);
  let x = start, had: [number, number] | null = null, now = 0, ok = true; body.V0 *= 1.1;
  for (let k = 0; k < 6; k++) {
    const r = await settle({ springs: s, apart, filled: [body], ...(o.held ? { tie: { to: start, k: new Float64Array(net.nParticles).fill(o.held) } } : {}) }, x, { gtol: k > 2 ? 1e-3 : 4e-3, maxIter: 2500, pause: o.pause });
    if (!r) return null; x = r.x; ok = r.ok; now = stretchOf(s, x, s.yarn); o.told?.((k + 1) / 6);
    if (Math.abs(now - stretch) < 0.004 && k > 0) break;
    const u = Math.log(body.V0), slope = had && Math.abs(u - had[0]) > 1e-6 ? Math.max(0.05, Math.min(1, (now - had[1]) / (u - had[0]))) : 1 / 3;
    had = [u, now]; body.V0 = same(Math.exp(u + Math.max(-0.4, Math.min(0.4, (stretch - now) / slope))));
  }
  return { x, ok, stretch: now };
}

/** Tubes along a knot or link: the line first (curves.ts), the stitches laid round it, then the whole filled and come to rest. */
export async function knotShape(net: Network, cfg: SimConfig, id: KnotId, o: { pause?: () => Promise<boolean>; told?: (s: number) => void } = {}): Promise<TubeShape | null> {
  const f = fabricOf(net), g = net.graph, pieces = g.pieces?.length ? g.pieces : [{ firstRound: 0, lastRound: g.rounds.length - 1 }], x = new Float64Array(3 * net.nParticles);
  const all = pieces.map((p) => roundsOf(net, f, p.firstRound, p.lastRound)), n = all[0][0].length, rows = all[0].length, w = net.width[all[0][0][0]], h = net.height[all[0][0][0]], R = (n * w) / (2 * Math.PI);
  const lines = await ropeLine(id, rows, rows * h, 2 * R + KEPT * h, { pause: o.pause }); if (!lines) return null; o.told?.(0.25);
  lines.forEach((line, k) => {
    const T = line.map((_, i) => unit([0, 1, 2].map((d) => line[(i + 1) % rows][d] - line[(i + rows - 1) % rows][d]) as unknown as P3));
    // a frame carried along without turning; what is missing when it comes round is shared out over all rounds
    const A: V[] = []; let a = unit(cross(T[0], Math.abs(T[0][2]) < 0.9 ? [0, 0, 1] : [1, 0, 0]));
    for (let i = 0; i < rows; i++) { const c = dot(a, T[i]); a = unit([a[0] - c * T[i][0], a[1] - c * T[i][1], a[2] - c * T[i][2]]); A.push(a); }
    const c0 = dot(a, T[0]), e = unit([a[0] - c0 * T[0][0], a[1] - c0 * T[0][1], a[2] - c0 * T[0][2]]), miss = Math.atan2(dot(cross(A[0], e), T[0]), dot(A[0], e));
    all[k].forEach((ids, i) => { const B = cross(T[i], A[i]); ids.forEach((q, m) => { const t = (2 * Math.PI * m) / n - (miss * i) / rows; for (let d = 0; d < 3; d++) x[3 * q + d] = line[i][d] + R * (Math.cos(t) * A[i][d] + Math.sin(t) * B[d]); }); });
    // the first ring of chains lies half way between the last round and the first
    for (let m = 0; m < n; m++) { const p = f.legs[all[k][0][m]][0], q = all[k][rows - 1][m]; for (let d = 0; d < 3; d++) x[3 * p + d] = (x[3 * all[k][0][m] + d] + x[3 * q + d]) / 2; }
  });
  const r = await fillFrom(net, f, cfg, x, 0.04, { pause: o.pause, told: (s) => o.told?.(0.25 + 0.75 * s), ...(id === 'unknot' ? { held: 0.01 } : {}) }); if (!r) return null;
  rest(net, f, r.x);
  return { ...r, fabric: f, axes: all.map((q) => q.map((ids) => middleOf(r.x, ids))) };
}
/** What is no part of the fabric lies on its neighbours. */
export function rest(net: Network, f: Fabric, x: Float64Array): void {
  for (let i = 0; i < net.nNodes; i++) if (!f.used[i]) { const l = net.anchors[i], a = l[0] ?? Math.max(0, i - 1), b = f.used[Math.max(0, i - 1)] ? i - 1 : a; for (let d = 0; d < 3; d++) x[3 * i + d] = (x[3 * a + d] + x[3 * b + d]) / 2; }
}

/** The shaped ring: `hole` stitches round its hole, `thick` rounds once through it. */
export function torusRounds(inner: number, rows: number, w: number, h: number): { rounds: Rnd[]; counts: number[] } {
  const p = new Rounds(), r = (rows * h) / (2 * Math.PI), R = (inner * w) / (2 * Math.PI) + r, count = (k: number) => Math.round((2 * Math.PI * (R - r * Math.cos((2 * Math.PI * k) / rows))) / w);
  p.chain(inner); const counts = [inner];
  p.say('Outwards, over the top.');
  for (let k = 2; k < rows; k++) { if (k === Math.floor(rows / 2) + 1) p.say('Inwards again, underneath. Begin to stuff once the tube curls over.'); p.to(k === rows - 1 ? Math.max(inner, Math.min(2 * inner, count(k))) : count(k)); counts.push(p.count); }
  if (p.count !== inner) { p.to(inner); counts.push(inner); }
  return { rounds: [...p.list, { text: closing(inner), count: inner, before: ['Finish the stuffing and close the ring: every stitch goes through a stitch of the last round and through the empty side of a chain of the first.'] }], counts };
}
export async function torusShape(net: Network, cfg: SimConfig, o: { pause?: () => Promise<boolean>; told?: (s: number) => void } = {}): Promise<TubeShape | null> {
  const f = fabricOf(net), g = net.graph, all = roundsOf(net, f, 0, g.rounds.length - 1), rows = all.length, h = net.height[all[0][0]], w = net.width[all[0][0]], x = new Float64Array(3 * net.nParticles), r = (rows * h) / (2 * Math.PI);
  const shift = new Float64Array(net.nParticles);
  all.forEach((ids, k) => {
    const R = (ids.length * w) / (2 * Math.PI), a = (2 * Math.PI * (k + 1)) / rows, z = r * Math.sin(a); let c = 0, s = 0;
    if (k) ids.forEach((i, m) => { const t = shift[f.legs[i][0]] - (2 * Math.PI * m) / ids.length; c += Math.cos(t); s += Math.sin(t); });
    const t0 = k ? Math.atan2(s, c) : 0;
    ids.forEach((i, m) => { const t = t0 + (2 * Math.PI * m) / ids.length; shift[i] = t; x[3 * i] = R * Math.cos(t); x[3 * i + 1] = R * Math.sin(t); x[3 * i + 2] = z; });
  });
  for (const i of all[0]) { const p = f.legs[i][0]; x[3 * p] = x[3 * i]; x[3 * p + 1] = x[3 * i + 1]; x[3 * p + 2] = 0.5 * x[3 * i + 2]; }
  const q = await fillFrom(net, f, cfg, x, 0.04, o); if (!q) return null;
  rest(net, f, q.x);
  return { ...q, fabric: f, axes: [Array.from({ length: all[0].length }, (_, m) => middleOf(q.x, all.map((ids) => ids[Math.floor((m * ids.length) / all[0].length)])))] };
}
