/**
 * From a 3D model: the solid is cut into a trunk and limbs along its middle lines, every part gets its own surface, and the rounds
 * are laid over it. A part that is round about a straight line becomes a plain turned one, with even increases; a bent or lopsided one
 * keeps the rounds its surface asks for. mm. Pure.
 */
import { paramsFromGauge } from '../amigurumi';
import { GROWS } from '../animal/shape';
import { hatYarn } from '../hat/yarns';
import { stitchParam } from '../params';
import { same } from '../sim/detmath';
import { add, cross, cutUp, dot, len, sub, tidied, turnTo, unit, type Ball, type Cut, type Form, type P3 } from './cut';
import { ShapeError } from './outline';
import { planParts, type AnyPlan, type Held, type Making } from './plan';
import type { Soup } from './readmesh';
import { distancesFrom, linesAt, middleOfRing, nearestTo, pointAt, ringLength, skinFrom, skinOf, type Skin } from './skinmesh';
import { middleTree, mirroredTree, mirrorOf, softened, solidOf, type Solid } from './solid';

/** How the model is stood up before it is cut: which way of the file is up, and quarter turns to its left. */
export interface Stood { up: 'y' | 'z' | 'x'; flip?: boolean; turn: 0 | 1 | 2 | 3 }
export interface ModelPlan {
  plan: AnyPlan;
  /** the model as it is wished for, in the frame the piece is held in (mm) */
  wish: Skin;
  /** a direction of the picture (x right, y away, z up) in the held frame, as rows: to show the piece as the model stood */
  back: P3[];
}

/** The triangles stood up and made as large as asked. */
export function stoodUp(s: Soup, st: Stood, sizeCm: number): Float64Array {
  const T = new Float64Array(s.T.length), f = st.flip ? -1 : 1;
  for (let k = 0; k < T.length; k += 3) {
    const [x, y, z] = [s.T[k], s.T[k + 1], s.T[k + 2]];
    // (files with y up look towards +z)
    let p: P3 = st.up === 'z' ? [x, y, z] : st.up === 'y' ? [x, -z, y] : [-z, y, x];
    if (f < 0) p = [p[0], -p[1], -p[2]];
    for (let i = 0; i < st.turn; i++) p = [-p[1], p[0], p[2]];
    T[k] = p[0]; T[k + 1] = p[1]; T[k + 2] = p[2];
  }
  const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let k = 0; k < T.length; k++) { lo[k % 3] = Math.min(lo[k % 3], T[k]); hi[k % 3] = Math.max(hi[k % 3], T[k]); }
  const c = (sizeCm * 10) / Math.max(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]);
  if (!Number.isFinite(c)) throw new ShapeError('This model has no size.');
  for (let k = 0; k < T.length; k++) T[k] = same((T[k] - (lo[k % 3] + hi[k % 3]) / 2) * c);
  return T;
}

/** Works a model out. `say`: what is being done, for the page. */
export function planModel(T: Float64Array, making: Making, say: (what: string) => void = () => {}, seen: (wish: Skin) => void = () => {}): ModelPlan {
  const base = hatYarn(making.yarnId);
  if (!base) throw new ShapeError('Choose a yarn first.');
  const params = making.gauge ? paramsFromGauge(making.gauge, 'sc', base, making.hookMm) : base, sc = stitchParam(params, 'sc'), w = sc.width * GROWS, h = sc.height * GROWS;
  say('Finding what is inside…');
  const solid = solidOf(T, Math.max(56, Math.min(104, Math.round((making.sizeCm * 10) / (0.42 * w)))));
  const whole = skinOf(solid, 2); seen(whole);
  say('Finding its body and limbs…');
  const got = tidied(middleTree(solid), Math.max(1.7 * h, 2 * solid.h)), { dropped } = got, plane = mirrorOf(solid), cuts = cutUp(plane ? mirroredTree(got.tree, solid, plane) : got.tree), notes = [...solid.notes];
  const small = dropped.filter((d) => d.out > 0.05 * making.sizeCm * 10).length;
  if (small) notes.push(`${small === 1 ? 'A small part' : `${small} small parts`} of the model ${small === 1 ? 'is' : 'are'} smaller than two rounds and left out.`);

  /* how the trunk is held */
  const B = cuts[0], a = B.first ?? B.line[0].p, b = B.last ?? B.line[B.line.length - 1].p, long = len(sub(b, a)), hub = B.line.length < 3 || (cuts.length > 1 && long < 0.7 * B.line[0].r), d = hub ? ([0, 0, 1] as P3) : unit(sub(b, a));
  if (hub) { B.line = [B.line.reduce((x, y) => (y.r > x.r ? y : x))]; delete B.first; delete B.last; }
  let held: Held = { first: 'bottom', side: 'front' }, quarter: ((p: P3) => P3) | null = null, dir = d;
  if (Math.abs(d[2]) < 0.6) {
    held = { first: 'front', side: 'top' };
    // a trunk from left to right is turned to lie from front to back: the lines say so in words
    if (Math.abs(d[0]) > Math.abs(d[1])) { quarter = (p) => [-p[1], p[0], p[2]]; dir = quarter(d); }
  }
  const back = held.first === 'bottom' ? dir[2] < 0 : dir[1] < 0;
  if (back && !hub) { B.line.reverse(); const f = B.first; B.first = B.last; B.last = f; if (!B.first) delete B.first; if (!B.last) delete B.last; dir = [-dir[0], -dir[1], -dir[2]]; }
  const level = turnTo(dir, held.first === 'bottom' ? [0, 0, 1] : [0, 1, 0]), put = (p: P3): P3 => level(quarter ? quarter(p) : p);

  say('Laying rounds over every part…');
  const S = partSkins(solid, cuts);
  cuts.forEach((c, i) => {
    const s = S[i]; if (!s) return;
    const tip = c.on < 0 ? c.first ?? (hub ? add(c.line[0].p, d, -c.line[0].r) : add(c.line[0].p, unit(sub(c.line[0].p, c.line[Math.min(c.line.length - 1, 3)].p)), c.line[0].r)) : c.last ?? c.line[c.line.length - 1].p;
    const on = c.on < 0 ? null : cuts[c.on].line, form = turnedForm(s, nearestTo(s, tip), on, c.line, w, h);
    if (form) c.form = form; else c.skin = s;
  });
  const all = cuts.map((c): Cut => ({ ...c, line: c.line.map((x): Ball => ({ p: put(x.p), r: x.r })), ...(c.first ? { first: put(c.first) } : {}), ...(c.last ? { last: put(c.last) } : {}), ...(c.skin ? { skin: turnedSkin(c.skin, put) } : {}) }));
  const plan = planParts(all, held, making, { notes, source: 'generated (from a 3D model)', what: 'Worked out from a 3D model, cut into parts that can be worked in rounds.', tube: true });
  const place = (p: P3): P3 => (plan.turned ? plan.turned(put(p)) : put(p));
  return { plan, wish: turnedSkin(whole, place), back: [place([1, 0, 0]), place([0, 1, 0]), place([0, 0, 1])] };
}
const turnedSkin = (s: Skin, f: (p: P3) => P3): Skin => { const X = new Float64Array(s.X.length); for (let i = 0; i < X.length / 3; i++) X.set(f(pointAt(s, i)), 3 * i); return skinFrom(X, s.T); };

/** The surface of every part: the cells that lie nearest to its line, and of a limb a little of what it grows from. */
function partSkins(s: Solid, cuts: readonly Cut[]): (Skin | null)[] {
  const { n, o, h, inside } = s, N = inside.length, of = new Int16Array(N).fill(-1), balls: { p: P3; r: number; id: number }[] = [];
  // of a limb only what lies outside the balls it grows from counts, or it would take a bite out of them
  cuts.forEach((c, id) => c.line.forEach((b, k) => { if (k % 2 && c.line.length > 6) return; if (id && cuts[c.on].line.some((q) => len(sub(b.p, q.p)) < q.r)) return; balls.push({ ...b, id }); }));
  const at = (q: number): P3 => [o[0] + h * (q % n[0]), o[1] + h * (Math.floor(q / n[0]) % n[1]), o[2] + h * Math.floor(q / (n[0] * n[1]))];
  for (let q = 0; q < N; q++) if (inside[q]) { const p = at(q); let best = Infinity; for (const b of balls) { const v = (p[0] - b.p[0]) ** 2 + (p[1] - b.p[1]) ** 2 + (p[2] - b.p[2]) ** 2 - b.r * b.r; if (v < best) { best = v; of[q] = b.id; } } }
  return cuts.map((c, id) => {
    const mine = new Uint8Array(N); let any = 0;
    const out = id ? c.line.findIndex((b) => cuts[c.on].line.every((q) => len(sub(b.p, q.p)) >= q.r)) : -1, root = id ? c.line[Math.max(0, out)] : null;
    if (id && out < 0) return null;
    for (let q = 0; q < N; q++) if (of[q] === id || (root && of[q] === c.on && len(sub(at(q), root.p)) < 1.15 * root.r)) { mine[q] = 1; any++; }
    if (any < 30) return null;
    const f = softened(mine, n, 1); for (let q = 0; q < N; q++) f[q] -= 0.5;
    return largest(skinOf({ n, o, h, f }, 5));
  });
}
/** Of several closed surfaces the largest one. */
function largest(s: Skin): Skin {
  const N = s.X.length / 3, of = new Int32Array(N).fill(-1), size: number[] = [];
  for (let i = 0; i < N; i++) { if (of[i] >= 0) continue; const id = size.length, stack = [i]; let c = 0; of[i] = id; while (stack.length) { const q = stack.pop()!; c++; for (const t of s.round[q]) for (let k = 0; k < 3; k++) { const j = s.T[3 * t + k]; if (of[j] < 0) { of[j] = id; stack.push(j); } } } size.push(c); }
  if (size.length < 2) return s;
  const big = size.indexOf(Math.max(...size)), to = new Int32Array(N).fill(-1), X: number[] = [], T: number[] = [];
  for (let i = 0; i < N; i++) if (of[i] === big) { to[i] = X.length / 3; X.push(...pointAt(s, i)); }
  for (let t = 0; t < s.T.length; t += 3) if (of[s.T[t]] === big) T.push(to[s.T[t]], to[s.T[t + 1]], to[s.T[t + 2]]);
  return skinFrom(Float64Array.from(X), Int32Array.from(T));
}

/**
 * The outline of a part that is round about a straight line, or null for one that is not. A round is as long as the way round the
 * part there, whatever its section: stuffing makes it a circle. `on`: what it is sewn to; it ends where it meets that, open.
 */
function turnedForm(s: Skin, from: number, on: readonly Ball[] | null, line: readonly Ball[], w: number, h: number): Form | null {
  const D = distancesFrom(s, from), end0 = Math.max(...D), step = h / 2; let end = end0;
  if (on) { let t = 0, n = 0; for (let i = 0; i < D.length; i++) { const p = pointAt(s, i), v = Math.min(...on.map((b) => len(sub(p, b.p)) - b.r)); if (Math.abs(v) < 0.6 * w) { t += D[i]; n++; } } if (n > 4) end = t / n; }
  const C: { c: P3; r: number }[] = [];
  for (let d = step; d < end - 0.2 * step; d += step) { const L = linesAt(s, D, d); if (!L.length) break; const R = L.reduce((x, y) => (ringLength(y) > ringLength(x) ? y : x)); C.push({ c: middleOfRing(R), r: ringLength(R) / (2 * Math.PI) }); }
  if (C.length < 4) return null;
  /* straight? the middles of the rounds against the line through them, where the part has any thickness */
  const wide = Math.max(...C.map((c) => c.r)), K = C.filter((c) => c.r > 0.35 * wide), mid = K.reduce<P3>((t, c) => add(t, c.c, 1 / K.length), [0, 0, 0]);
  let axis = unit(sub(K[K.length - 1].c, K[0].c));
  for (let t = 0; t < 8; t++) { let v: P3 = [0, 0, 0]; for (const c of K) { const e = sub(c.c, mid); v = add(v, e, dot(e, axis)); } if (len(v) > 1e-9) axis = unit(v); }
  const mean = K.reduce((t, c) => t + c.r, 0) / K.length, off = Math.max(...K.map((c) => len(cross(sub(c.c, mid), axis))));
  if (same(off) > Math.max(0.42 * mean, 0.9 * w)) return null;
  // the way along the surface, as far out as it goes and the rest up
  const pts: { r: number; z: number }[] = [{ r: 0, z: 0 }];
  let z = 0, last = 0; // (what lies between a limb and the body it is pressed against belongs to neither: a limb is not much thicker than the largest ball in it)
  if (on) for (const c of C) { let near = line[0], v = Infinity; for (const b of line) { const e = len(sub(b.p, c.c)); if (e < v) { v = e; near = b; } } c.r = Math.min(c.r, 1.3 * near.r + 0.5 * w); }
  const smooth = C.map((c, k) => (k && k < C.length - 1 ? (C[k - 1].r + 2 * c.r + C[k + 1].r) / 4 : c.r));
  for (const r of smooth) { z += Math.sqrt(Math.max(0, step * step - (r - last) ** 2)); last = r; pts.push({ r: same(r), z: same(z) }); }
  if (!on) { const rest = end0 - C.length * step; z += Math.sqrt(Math.max(0, rest * rest - last * last)); pts.push({ r: 0, z: same(Math.max(z, pts[pts.length - 1].z + 0.05)) }); }
  const long = pts[pts.length - 1].z;
  // as many points as every other form has, so that limbs can be compared
  const even = Array.from({ length: 41 }, (_, k) => { const t = (k / 40) * long; let i = 1; while (i < pts.length - 1 && pts[i].z < t) i++; const a = pts[i - 1], b = pts[i], u = Math.max(0, Math.min(1, (t - a.z) / (b.z - a.z || 1))); return { r: same(a.r + u * (b.r - a.r)), z: same(t) }; });
  return { pts: even, s: [], long: same(long) };
}
