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
import { add, cross, cutUp, dot, elbows, isBent, len, lengthOf, sub, tidied, turnTo, unit, type Ball, type Cut, type Form, type P3 } from './cut';
import { ShapeError } from './outline';
import { planParts, type AnyPlan, type Held, type Making } from './plan';
import type { Soup } from './readmesh';
import { pointAt, skinFrom, skinOf, type Skin } from './skinmesh';
import { cutOpen, middleTree, oneAxis, mirroredTree, mirrorOf, softened, solidOf, type Solid } from './solid';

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
  let solid = solidOf(T, Math.max(56, Math.min(104, Math.round((making.sizeCm * 10) / (0.42 * w)))));
  const whole = skinOf(solid, 2); seen(whole);
  say('Finding its body and limbs…');
  // (corners less edges plus faces: two for a closed skin without a hole, two less for every hole)
  const edges = new Set<number>(), V = whole.X.length / 3; for (let t = 0; t < whole.T.length; t++) { const a = whole.T[t], b = whole.T[t % 3 === 2 ? t - 2 : t + 1]; edges.add(Math.min(a, b) * V + Math.max(a, b)); }
  const holes = Math.max(0, Math.round((2 - (V - edges.size + whole.T.length / 3)) / 2));
  if (holes) solid = cutOpen(solid);
  const got = tidied(middleTree(solid), Math.max(1.7 * h, 2 * solid.h), 1.7), { dropped } = got, plane = mirrorOf(solid), one = holes ? null : oneAxis(solid), cuts = one ? [straightThrough(solid, one.a, one.b)] : cutUp(elbows(plane ? tidied(mirroredTree(got.tree, solid, plane), 0).tree : got.tree)), notes = [...solid.notes];
  const small = one ? 0 : dropped.filter((d) => d.out > 0.05 * making.sizeCm * 10).length;
  if (small) notes.push(`${small === 1 ? 'A small part' : `${small} small parts`} of the model ${small === 1 ? 'is' : 'are'} smaller than two rounds and left out.`);

  if (holes) notes.push(`This model has ${holes === 1 ? 'a hole or a handle' : `${holes} holes or handles`}. Rounds cannot close a ring: it is cut open on its far side; sew the ends together there, or the loose end to what is near it.`);

  /* how the trunk is held */
  const B = cuts[0], a = B.first ?? B.line[0].p, b = B.last ?? B.line[B.line.length - 1].p, hub = B.line.length < 3 || (cuts.length > 1 && lengthOf(B.line) < 0.7 * B.line[0].r), d = hub ? ([0, 0, 1] as P3) : unit(sub(b, a));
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
  // of a limb, the line from where it leaves what it is sewn to
  const visible = (c: Cut): Cut => { if (c.on < 0) return c; const on = cuts[c.on].line, k = c.line.findIndex((b) => on.every((q) => len(sub(b.p, q.p)) > q.r)); return k < 0 ? c : { ...c, line: c.line.slice(Math.min(k, c.line.length - 2)) }; };
  // a long limb with a slight bend, such as a spout, is worked bent too: a straight one would only lean
  const curved = (c: Cut) => { if (c.on < 0) return false; const l = visible(c).line; return lengthOf(l) > 4.5 * l[l.length >> 1].r && isBent(l, w, [0.35, 0.7]); };
  cuts.forEach((c, i) => { const s = S[i], form = s && !curved(c) && turnedForm(s.cells, solid.h, visible(c), hub && !i ? d : null, w, h); if (form) c.form = form; });
  if (one && !cuts[0].form && S[0]) cuts[0].form = turnedForm(S[0].cells, solid.h, cuts[0], null, w, h, true)!;
  cuts.forEach((c, i) => {
    const s = S[i]; if (!s || c.form) return;
    // of two that mirror each other neither is bent if one of them can be straight
    const tip = c.last ?? c.line[c.line.length - 1].p, twin = plane && c.on >= 0 && cuts.some((q, j) => { const t: P3 = [...(q.last ?? q.line[q.line.length - 1].p)]; t[plane.d] = 2 * plane.at - t[plane.d]; return j !== i && !!q.form && len(sub(t, tip)) < 3 * solid.h; });
    const form = twin ? turnedForm(s.cells, solid.h, visible(c), null, w, h, true) : null;
    if (form) c.form = form; else c.skin = s.skin;
  });
  const all = cuts.map((c): Cut => ({ ...c, line: c.line.map((x): Ball => ({ p: put(x.p), r: x.r })), ...(c.first ? { first: put(c.first) } : {}), ...(c.last ? { last: put(c.last) } : {}), ...(c.skin ? { skin: turnedSkin(c.skin, put) } : {}) }));
  const plan = planParts(all, held, making, { notes, source: 'generated (from a 3D model)', what: 'Worked out from a 3D model, cut into parts that can be worked in rounds.', tube: true });
  const place = (p: P3): P3 => (plan.turned ? plan.turned(put(p)) : put(p));
  return { plan, wish: turnedSkin(whole, place), back: [place([1, 0, 0]), place([0, 1, 0]), place([0, 0, 1])] };
}
/** One straight line of balls through a solid that is worked in one piece. */
function straightThrough(s: Solid, a: P3, b: P3): Cut { const n = 12, r = 0.5 * s.deep.reduce((x, y) => Math.max(x, y), 0) * s.h; return { on: -1, first: a, last: b, line: Array.from({ length: n + 1 }, (_, k) => { const t = 0.08 + (0.84 * k) / n; return { p: [0, 1, 2].map((d) => a[d] + t * (b[d] - a[d])) as P3, r }; }) }; }
const turnedSkin = (s: Skin, f: (p: P3) => P3): Skin => { const X = new Float64Array(s.X.length); for (let i = 0; i < X.length / 3; i++) X.set(f(pointAt(s, i)), 3 * i); return skinFrom(X, s.T); };

/** The surface of every part: the cells that lie nearest to its line, and of a limb a little of what it grows from. */
function partSkins(s: Solid, cuts: readonly Cut[]): ({ skin: Skin; cells: P3[] } | null)[] {
  const { n, o, h, inside } = s, N = inside.length, of = new Int16Array(N).fill(-1), balls: { p: P3; r: number; id: number }[] = [];
  // of a limb only what lies outside the balls it grows from counts, or it would take a bite out of them
  cuts.forEach((c, id) => c.line.forEach((b, k) => { if (k % 2 && c.line.length > 6) return; if (id && cuts[c.on].line.some((q) => len(sub(b.p, q.p)) < q.r)) return; balls.push({ ...b, id }); }));
  const at = (q: number): P3 => [o[0] + h * (q % n[0]), o[1] + h * (Math.floor(q / n[0]) % n[1]), o[2] + h * Math.floor(q / (n[0] * n[1]))];
  for (let q = 0; q < N; q++) if (inside[q]) { const p = at(q); let best = Infinity; for (const b of balls) { const v = (p[0] - b.p[0]) ** 2 + (p[1] - b.p[1]) ** 2 + (p[2] - b.p[2]) ** 2 - b.r * b.r; if (v < best) { best = v; of[q] = b.id; } } }
  return cuts.map((c, id) => {
    const mine = new Uint8Array(N), cells: P3[] = []; let any = 0;
    const out = id ? c.line.findIndex((b) => cuts[c.on].line.every((q) => len(sub(b.p, q.p)) >= q.r)) : -1, root = id ? c.line[Math.max(0, out)] : null;
    if (id && out < 0) return null;
    for (let q = 0; q < N; q++) if (of[q] === id || (root && of[q] === c.on && len(sub(at(q), root.p)) < 1.15 * root.r)) { mine[q] = 1; any++; }
    if (any < 30) return null;
    for (let q = 0; q < N; q++) if (of[q] === id) cells.push(at(q));
    const f = softened(mine, n, 1); for (let q = 0; q < N; q++) f[q] -= 0.5;
    return { skin: largest(skinOf({ n, o, h, f }, 5)), cells };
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
 * The outline of a part that is straight, or null for one that bends. Sliced across its length, every slice counts as a circle of the
 * same area: stuffing makes it round, whatever it was. A limb is open where it meets what it is sewn to. `axis`: for a middle without a line.
 */
function turnedForm(cells: readonly P3[], cell: number, c: Cut, axis: P3 | null, w: number, h: number, straight = false): Form | null {
  const l = c.line, limb = c.on >= 0, a = axis ? l[0].p : limb ? l[l.length - 1].p : l[0].p, b = axis ? l[0].p : limb ? l[0].p : l[l.length - 1].p, tipA = limb ? c.last : c.first, tipB = limb ? undefined : c.last;
  let d = axis ?? unit(sub(tipB ?? b, tipA ?? a));
  const thick = Math.max(0.6 * h, 1.7 * cell);
  const slice = () => {
    const t = cells.map((p) => dot(sub(p, a), d)), lo = Math.min(...minmax(t)), hi = Math.max(...minmax(t)), n = Math.max(4, Math.round((hi - lo) / thick)), S = Array.from({ length: n }, () => ({ n: 0, c: [0, 0, 0] as P3 }));
    // (a cell between two slices belongs to both, by how near it is: else a slanting part comes out in ripples)
    cells.forEach((p, i) => { const u = ((t[i] - lo) / (hi - lo || 1)) * n - 0.5, a0 = Math.floor(u); for (const [j, q] of [[a0, 1 - u + a0], [a0 + 1, u - a0]]) { const s = S[Math.max(0, Math.min(n - 1, j))]; s.n += q; for (let k = 0; k < 3; k++) s.c[k] += q * p[k]; } });
    const step = (hi - lo) / n;
    return { lo: lo - 0.5 * cell, hi: hi + 0.5 * cell, step, S: S.map((s, i) => ({ z: lo + (i + 0.5) * step, r: Math.sqrt((s.n * cell ** 3) / step / Math.PI), c: s.c.map((v) => v / Math.max(1e-6, s.n)) as P3 })) };
  };
  let X = slice();
  /* straight? the middles of the slices against the line through them, where the part has any thickness */
  const wide = () => Math.max(...X.S.map((s) => s.r)), thickOnes = () => { const all = X.S.filter((s) => s.r > 0.4 * wide()), free = limb ? all.filter((s) => s.z < X.hi - 1.2 * l[0].r) : all; return free.length > 2 ? free : all; };
  if (!axis) {
    const K = thickOnes(), mid = K.reduce<P3>((t, s) => add(t, s.c, 1 / K.length), [0, 0, 0]), ends = sub(K[K.length - 1].c, K[0].c);
    if (len(ends) > 2.5 * cell) { let v = unit(ends); for (let t = 0; t < 8; t++) { let q: P3 = [0, 0, 0]; for (const s of K) { const e = sub(s.c, mid); q = add(q, e, dot(e, v)); } if (len(q) > 1e-9) v = unit(q); } if (dot(v, d) > 0.75) { d = v; X = slice(); } }
    const M = thickOnes(), m2 = M.reduce<P3>((t, s) => add(t, s.c, 1 / M.length), [0, 0, 0]), mean = M.reduce((t, s) => t + s.r, 0) / M.length, off = Math.max(...M.map((s) => len(cross(sub(s.c, m2), d))));
    if (!straight && same(off) > Math.max(0.5 * mean, 1.2 * w)) return null;
    // a ring that is cut open has its middles on the line and nothing round them
    if (!limb && !straight) { let far = 0; for (const p of cells) { const v = sub(p, m2), t = dot(v, d), s = X.S[Math.max(0, Math.min(X.S.length - 1, Math.floor((dot(sub(p, a), d) - X.S[0].z) / X.step + 0.5)))]; if (Math.sqrt(Math.max(0, dot(v, v) - t * t)) > 1.6 * s.r + 0.5 * w) far++; } if (far > 0.12 * cells.length) return null; }
  }
  let smooth = X.S.map((s) => s.r);
  for (let i = 0; i < 3; i++) smooth = smooth.map((r, k, S) => (k && k < S.length - 1 ? (S[k - 1] + 2 * r + S[k + 1]) / 4 : r));
  const end = limb ? Math.min(X.hi, Math.max(dot(sub(b, a), d), X.lo + 2.2 * h)) : X.hi, long = end - X.lo;
  if (limb) {
    // the last slices are cut off by the round side of what it is sewn to: it goes on as wide as before; and it is not much thicker there than its balls
    const from = X.S.findIndex((s) => s.z > end - 0.6 * l[0].r), k0 = from < 0 ? smooth.length - 1 : Math.max(0, from - 1);
    for (let k = k0; k < smooth.length; k++) smooth[k] = Math.max(smooth[k0], Math.min(smooth[k], 1.25 * l[0].r));
    X.S.forEach((s, k) => { let near = l[0], v = Infinity; for (const x of l) { const e = Math.abs(dot(sub(x.p, a), d) - s.z); if (e < v) { v = e; near = x; } } smooth[k] = Math.min(smooth[k], 1.45 * near.r + 0.4 * w); });
  }
  // as many points as every other form has, closer together at the ends, so that limbs can be compared
  const at = (z: number) => { const u = (z - X.S[0].z) / X.step, i = Math.max(0, Math.min(smooth.length - 2, Math.floor(u))), f = Math.max(0, Math.min(1, u - i)); return smooth[i] + f * (smooth[i + 1] - smooth[i]); };
  const pts = Array.from({ length: 41 }, (_, k) => { const z = (0.5 - 0.5 * Math.cos((Math.PI * k) / 40)) * long, e = Math.min(z, limb ? Infinity : long - z), r = at(X.lo + z); return { r: k === 0 || (k === 40 && !limb) ? 0 : same(Math.min(r, Math.sqrt(Math.max(0, 2 * e * wide() - (e < wide() ? e * e : wide() ** 2))) + 0.15 * w)), z: same(z) }; });
  return { pts, s: [], long: same(long) };
}
const minmax = (a: readonly number[]): [number, number] => { let lo = Infinity, hi = -Infinity; for (const v of a) { if (v < lo) lo = v; if (v > hi) hi = v; } return [lo, hi]; };
