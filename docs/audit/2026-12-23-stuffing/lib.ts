// Shared helpers of the stuffing audit. Run any script here with:
//   cd app && npx tsx ../docs/audit/2026-12-23-stuffing/<script>.ts
import { file, compile, counts, buildNetwork, paramsFor, simConfig, simulate, f, root, type Network } from '../2026-12-22-physics/P1/lib';
import { revolve, presetProfile, sampleProfile, type RevolveResult } from '../../../app/src/core/amigurumi/index';
import { axisOf, closedSurface, selfCrossings, type ClosedSurface } from '../../../app/src/core/sim/closedSurface';
import { closedParts, Filling, setupStuffing, STUFFED_STRETCH, type StuffJob } from '../../../app/src/core/sim/stuff';
import { formOf } from '../../../app/src/core/sim/formStart';
export { file, compile, counts, buildNetwork, paramsFor, simConfig, simulate, f, root, revolve, presetProfile, sampleProfile, closedSurface, closedParts, Filling, setupStuffing, STUFFED_STRETCH, selfCrossings, formOf, axisOf };
export type { Network, ClosedSurface, StuffJob, RevolveResult };

export interface P2 { r: number; z: number }
export const PRESETS = ['bead', 'sphere', 'egg', 'pear', 'headbody', 'cone', 'cylinder', 'mushroom'];
const P0 = paramsFor(file('data/presets/amigurumi/sphere.cro'));
export const worsted = P0;
/** the textbook ball: +6 to 30, five even rounds, −6 */
export const BALL = counts([6, 12, 18, 24, 30, 30, 30, 30, 30, 30, 24, 18, 12, 6]);
const prof = (points: P2[], extra: object = {}) => ({ points, ...extra });
/** shapes drawn for this audit, through the designer's own generator */
export const DESIGNED: [string, object][] = [
  ['snowman', prof([{ r: 0, z: 0 }, { r: 30, z: 6 }, { r: 38, z: 35 }, { r: 28, z: 62 }, { r: 14, z: 70 }, { r: 24, z: 80 }, { r: 29, z: 96 }, { r: 20, z: 114 }, { r: 9, z: 120 }, { r: 17, z: 128 }, { r: 20, z: 140 }, { r: 14, z: 152 }, { r: 0, z: 158 }])],
  ['hourglass', prof([{ r: 0, z: 0 }, { r: 35, z: 5 }, { r: 35, z: 30 }, { r: 7, z: 60 }, { r: 35, z: 90 }, { r: 35, z: 115 }, { r: 0, z: 120 }])],
  ['toadstool', prof([{ r: 0, z: 0 }, { r: 14, z: 0 }, { r: 12, z: 40 }, { r: 45, z: 38 }, { r: 46, z: 46 }, { r: 30, z: 72 }, { r: 0, z: 80 }])],
  ['drum', prof([{ r: 0, z: 0 }, { r: 30, z: 0 }, { r: 30, z: 60 }, { r: 0, z: 60 }], { smooth: false })],
  ['double cone', prof([{ r: 0, z: 0 }, { r: 40, z: 40 }, { r: 0, z: 80 }], { smooth: false })],
  ['arm', prof([{ r: 0, z: 0 }, { r: 9, z: 2 }, { r: 8, z: 60 }, { r: 0, z: 64 }])],
  ['carrot', prof([{ r: 0, z: 0 }, { r: 25, z: 100 }, { r: 18, z: 112 }, { r: 0, z: 115 }])],
];
export const designed = (profile: unknown): RevolveResult => revolve({ profile: profile as never, params: P0 });

export interface Piece { name: string; text: string; target: P2[] | null }
export function pieces(): Piece[] {
  const { readFileSync } = require('node:fs') as typeof import('node:fs');
  const out: Piece[] = PRESETS.map((n) => ({ name: n, text: readFileSync(`${root}data/presets/amigurumi/${n}.cro`, 'utf8'), target: revolve({ profile: presetProfile(n), params: P0 }).target }));
  out.push({ name: 'textbook ball', text: BALL, target: null });
  for (const [n, p] of DESIGNED) { const r = designed(p); out.push({ name: n, text: r.text, target: r.target }); }
  return out;
}

/** why the app does not show this piece stuffed, or null (it is then shown, closed or as if sewn on) */
export const leftOut = (net: Network): string | null => { const c = closedParts(net, true); return c.ok ? null : c.reason; };

export interface Outline { line: P2[]; width: number; height: number; rough: number; roughMax: number; bend: number }
/**
 * The outline of a stuffed piece: mean distance from the axis and mean height of each round, the middles of
 * the two ends added. `rough`, `roughMax`: how far its stitches lie from that surface of revolution (root mean
 * square, worst), `bend`: how far the rounds' middles stray from the axis; all three as a share of the width.
 */
export function outline(s: ClosedSurface, X: ArrayLike<number>): Outline {
  const ax = axisOf(s, X), all = s.rounds.flat(), n = all.length;
  const mid = (ids: number[]) => [0, 1, 2].map((d) => ids.reduce((a, i) => a + X[3 * i + d], 0) / ids.length);
  const cen = s.rounds.map(mid), o = [0, 1, 2].map((d) => cen.reduce((a, c, r) => a + c[d] * s.rounds[r].length, 0) / n);
  const rz = (p: ArrayLike<number>): P2 => { const v = [0, 1, 2].map((d) => p[d] - o[d]), t = v[0] * ax[0] + v[1] * ax[1] + v[2] * ax[2]; return { r: Math.sqrt(Math.max(0, v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - t * t)), z: t }; };
  const at = (i: number) => rz([X[3 * i], X[3 * i + 1], X[3 * i + 2]]);
  const pts = s.rounds.map((ids) => ids.map(at)), mean = (p: P2[]) => ({ r: p.reduce((a, q) => a + q.r, 0) / p.length, z: p.reduce((a, q) => a + q.z, 0) / p.length });
  const own = new Set(all), pole = [...new Set(s.tri)].find((i) => !own.has(i));
  const line = [{ r: 0, z: pole === undefined ? mean(s.lids[0].rim.map(at)).z : at(pole).z }, ...pts.map(mean), { r: 0, z: mean(pts[pts.length - 1]).z }];
  const ds = pts.flat().map((p) => toLine(line, p)), W = 2 * Math.max(...line.map((p) => p.r)), lo = Math.min(...line.map((p) => p.z)), hi = Math.max(...line.map((p) => p.z));
  const bend = Math.max(...cen.map((c, r) => (line[r + 1].r < 0.2 * W ? 0 : rz(c).r)));
  return { line: line.map((p) => ({ r: p.r, z: p.z - lo })), width: W, height: hi - lo, rough: rms(ds) / W, roughMax: Math.max(...ds) / W, bend: bend / W };
}
export const rms = (v: number[]) => Math.sqrt(v.reduce((a, b) => a + b * b, 0) / v.length);
export function toLine(L: P2[], p: P2): number {
  let b = Infinity;
  for (let k = 0; k + 1 < L.length; k++) { const ur = L[k + 1].r - L[k].r, uz = L[k + 1].z - L[k].z, t = Math.max(0, Math.min(1, ((p.r - L[k].r) * ur + (p.z - L[k].z) * uz) / (ur * ur + uz * uz || 1))); b = Math.min(b, Math.hypot(p.r - L[k].r - t * ur, p.z - L[k].z - t * uz)); }
  return b;
}
/** points along a line, about 1 mm apart */
export function dense(L: P2[]): P2[] { const o: P2[] = []; for (let k = 0; k + 1 < L.length; k++) { const n = Math.max(1, Math.ceil(Math.hypot(L[k + 1].r - L[k].r, L[k + 1].z - L[k].z))); for (let j = 0; j < n; j++) o.push({ r: L[k].r + (j / n) * (L[k + 1].r - L[k].r), z: L[k].z + (j / n) * (L[k + 1].z - L[k].z) }); } return o; }
/** the drawn line in the direction the piece is worked, its lowest point at 0 */
export function drawn(t: P2[]): P2[] { const up = t[t.length - 1].z >= t[0].z ? 1 : -1, lo = Math.min(...t.map((p) => up * p.z)); return t.map((p) => ({ r: p.r, z: up * p.z - lo })); }
/**
 * How far the stuffed line `a` and the drawn line `b` lie apart: root mean square distance, measured from each
 * to the other, at the best height, and at the best size as well.
 */
export function apart(a: P2[], b: P2[]): { asIs: number; sized: number; scale: number } {
  // an open piece has no fabric where its lid is
  const L = b[b.length - 1].r > 1 ? a.slice(0, -1) : a, thin = (p: P2[]) => dense(p).filter((_, i) => i % 2 === 0), A = thin(L), B = thin(b);
  const at = (s: number, dz: number) => Math.sqrt((rms(A.map((p) => toLine(b, { r: p.r * s, z: p.z * s + dz }))) ** 2 + rms(B.map((p) => s * toLine(L, { r: p.r / s, z: (p.z - dz) / s }))) ** 2) / 2);
  const best = (s: number) => { let lo = -30, hi = 30; for (let k = 0; k < 14; k++) { const m = lo + (hi - lo) / 3, n = hi - (hi - lo) / 3; if (at(s, m) < at(s, n)) hi = n; else lo = m; } return at(s, (lo + hi) / 2); };
  let v = Infinity, sc = 1; for (let s = 0.7; s <= 1.2001; s += 0.02) { const d = best(s); if (d < v) { v = d; sc = s; } }
  return { asIs: best(1), sized: v, scale: sc };
}
export const stuffed = (net: Network, stretch: number, sewn = true) => { const t0 = performance.now(), j = setupStuffing(net, simConfig, { stretch, sewn, ring: true }); j.run(Infinity); return { j, X: j.positions(), ms: performance.now() - t0 }; };
