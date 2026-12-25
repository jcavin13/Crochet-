/**
 * A tree of middle lines cut into parts to crochet: one trunk, and limbs that are sewn to it, and limbs of those. The trunk is the
 * way through the tree that holds most of the shape and does not choose between two limbs that are alike: where two legs part, it
 * ends, and both are sewn on; a star has only its middle. Works for trees in the plane and in space. Pure.
 */
import { same } from '../sim/detmath';
import type { Skin } from './skinmesh';

export type P3 = [number, number, number];
export interface Ball { p: P3; r: number }
/** A tree in space (or in the plane y = 0). `tip`: the end of the shape beyond the last ball of a loose end. */
export interface Tree3 { nodes: (Ball & { tip?: P3 })[]; limbs: { a: number; b: number; line: Ball[] }[] }

export const sub = (a: P3, b: P3): P3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const add = (a: P3, b: P3, k = 1): P3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
export const dot = (a: P3, b: P3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: P3, b: P3): P3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: P3) => Math.sqrt(dot(a, a));
export const unit = (a: P3): P3 => { const l = len(a) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };

/* ------------------------------------------------------------------ tidying */

export const limbsAt = (t: Tree3, n: number) => t.limbs.flatMap((l, k) => (l.a === n || l.b === n ? [k] : []));
export const otherEnd = (t: Tree3, k: number, n: number) => (t.limbs[k].a === n ? t.limbs[k].b : t.limbs[k].a);
const lineFrom = (t: Tree3, k: number, n: number): Ball[] => (t.limbs[k].a === n ? t.limbs[k].line : [...t.limbs[k].line].reverse());
export const lengthOf = (l: readonly Ball[]) => { let s = 0; for (let k = 1; k < l.length; k++) s += len(sub(l[k].p, l[k - 1].p)); return s; };
/** How far a loose end sticks out of the ball it grows from. */
export function sticksOut(t: Tree3, k: number, from: number): number { const e = t.nodes[otherEnd(t, k, from)], j = t.nodes[from]; return len(sub(e.tip ?? e.p, j.p)) - j.r; }

/** Does a loose end run to a point, short and wide, as the corner of a box does? */
function corner(t: Tree3, k: number, from: number, slim: number): boolean {
  const N = t.nodes[from], L = lineFrom(t, k, from), out = L.find((b) => len(sub(b.p, N.p)) > N.r), end = L[L.length - 1];
  return !out || (sticksOut(t, k, from) < slim * out.r && out.r > 0.6 * len(sub(t.nodes[otherEnd(t, k, from)].tip ?? end.p, out.p)));
}
/** Limbs shorter than `least` go, the shortest first; balls that lie in one another become one place; what then runs on is one limb. */
export function tidied(t0: Tree3, least: number, /** corners of something angular are no limbs: a loose end must be this many times as long as it is thick where it leaves */ slim = 0): { tree: Tree3; dropped: { p: P3; out: number }[] } {
  const t: Tree3 = { nodes: t0.nodes.map((n) => ({ ...n })), limbs: t0.limbs.map((l) => ({ ...l, line: [...l.line] })) }, dropped: { p: P3; out: number }[] = [];
  const joinUp = () => {
    for (let n = 0; n < t.nodes.length; n++) {
      const at = limbsAt(t, n);
      if (at.length !== 2 || at[0] === at[1]) continue;
      // a thick middle between two thin limbs stays a place of its own: the body of a teapot
      if (at.every((k) => { const L = lineFrom(t, k, n), out = L.filter((b) => len(sub(b.p, t.nodes[n].p)) > t.nodes[n].r); return out.length > 2 && t.nodes[n].r > 1.7 * [...out].sort((x, y) => x.r - y.r)[out.length >> 1].r; })) continue;
      const [a, b] = at.map((k) => t.limbs[k]), one = { a: otherEnd(t, at[0], n), b: otherEnd(t, at[1], n), line: [...lineFrom(t, at[0], n).reverse(), ...lineFrom(t, at[1], n).slice(1)] };
      t.limbs = t.limbs.filter((l) => l !== a && l !== b); t.limbs.push(one); n = -1;
    }
  };
  joinUp();
  for (;;) {
    let worst = -1, end = -1, short = least;
    t.limbs.forEach((l, k) => { for (const [from, e] of [[l.a, l.b], [l.b, l.a]]) if (limbsAt(t, e).length === 1 && limbsAt(t, from).length > 2) { const s = sticksOut(t, k, from) * (slim && corner(t, k, from, slim) ? 0.001 : 1); if (s < short) { short = s; worst = k; end = e; } } });
    if (worst < 0) break;
    dropped.push({ p: t.nodes[end].tip ?? t.nodes[end].p, out: short });
    t.limbs.splice(worst, 1); joinUp();
  }
  // places whose balls overlap by more than half: one place
  for (;;) {
    const k = t.limbs.findIndex((l) => limbsAt(t, l.a).length > 2 && limbsAt(t, l.b).length > 2 && l.a !== l.b && lengthOf(l.line) < 0.75 * Math.max(t.nodes[l.a].r, t.nodes[l.b].r));
    if (k < 0) break;
    const l = t.limbs[k], A = t.nodes[l.a], B = t.nodes[l.b], keep = A.r >= B.r ? l.a : l.b, gone = keep === l.a ? l.b : l.a, C = t.nodes[keep];
    t.limbs.splice(k, 1);
    // of two as large, the middle between them
    if (Math.abs(A.r - B.r) < 0.12 * C.r) C.p = [0, 1, 2].map((d) => (A.p[d] + B.p[d]) / 2) as P3;
    for (const m of t.limbs) { if (m.a === gone) { m.a = keep; m.line[0] = { p: C.p, r: C.r }; } if (m.b === gone) { m.b = keep; m.line[m.line.length - 1] = { p: C.p, r: C.r }; } }
    joinUp();
  }
  return { tree: t, dropped };
}

/** Where a thick part goes over into a thin one round a corner, as from a mug to its handle, the thin one is a limb of its own. */
export function elbows(t0: Tree3): Tree3 {
  const t: Tree3 = { nodes: [...t0.nodes], limbs: [] };
  for (const l of t0.limbs) {
    const L = l.line, wide = Math.max(...L.map((b) => b.r)), thick = L.findIndex((b) => b.r === wide); let cut = -1;
    for (const way of [1, -1]) {
      let k = thick, last = thick; while (k >= 0 && k < L.length && L[k].r > 0.5 * wide) { if (L[k].r > 0.92 * wide) last = k; k += way; }
      const tip = way > 0 ? L.length - 1 : 0; if (k < 0 || k >= L.length || lengthOf(way > 0 ? L.slice(k) : L.slice(0, k + 1)) < 0.8 * wide || last < 2 || last > L.length - 3) continue;
      const first = way > 0 ? L.findIndex((b) => b.r > 0.92 * wide) : L.length - 1 - [...L].reverse().findIndex((b) => b.r > 0.92 * wide), body = sub(L[last].p, L[first].p), limb = sub(L[Math.round((k + tip) / 2)].p, L[last].p);
      if (len(body) > 0.3 * wide && dot(unit(body), unit(limb)) < 0.62) cut = last;
    }
    if (cut < 0) t.limbs.push(l); else { const n = t.nodes.length; t.nodes.push({ ...L[cut] }); t.limbs.push({ a: l.a, b: n, line: L.slice(0, cut + 1) }, { a: n, b: l.b, line: L.slice(cut) }); }
  }
  return t;
}

/** A part before its rounds are worked out: a line of balls from its first end to its last. */
export interface Cut {
  line: Ball[];
  /** the ends of the shape beyond the first and the last ball; none where the line stops at a fork */
  first?: P3; last?: P3;
  /** the form it is to have, where that is known better than from its balls */
  form?: Form;
  /** its surface, closed, for a part that is not turned round a straight line; of a limb it goes on into what it is sewn to */
  skin?: Skin;
  /** which part it is sewn to, -1 for the trunk */
  on: number;
}

const at = limbsAt;
/** volume of a line of balls */
const bulk = (l: readonly Ball[]) => { let v = 0; for (let k = 1; k < l.length; k++) v += Math.PI * ((l[k - 1].r + l[k].r) / 2) ** 2 * len(sub(l[k].p, l[k - 1].p)); return v; };

interface Reach { out: number; r: number; dir: P3 }
/** How a limb that leaves node n looks from there: how far its farthest end lies out, how thick it is, where it points. */
function reach(t: Tree3, k: number, n: number): Reach {
  let out = 0, dir: P3 = [0, 0, 0], v = 0, l = 0;
  const go = (q: number, from: number) => {
    const L = lineFrom(t, q, from), e = otherEnd(t, q, from), N = t.nodes[e], end = N.tip ?? N.p, d = len(sub(end, t.nodes[n].p)) - t.nodes[n].r;
    if (d > out) { out = d; dir = unit(sub(end, t.nodes[n].p)); }
    // (what lies inside the ball it grows from says nothing about the limb)
    for (let i = 1; i < L.length; i++) if (len(sub(L[i].p, t.nodes[n].p)) > t.nodes[n].r) { const s = len(sub(L[i].p, L[i - 1].p)); v += s * L[i].r; l += s; }
    for (const m of at(t, e)) if (m !== q) go(m, e);
  };
  go(k, n);
  return { out, r: l ? v / l : t.nodes[n].r, dir };
}
const ratio = (a: number, b: number) => Math.max(a, b) / Math.max(1e-6, Math.min(a, b));
/** 0 to 1: how much two limbs of one place are a pair. A thin fork has no middle worth a piece of its own, there one goes on. */
function alike(t: Tree3, n: number, a: number, b: number): number {
  const A = reach(t, a, n), B = reach(t, b, n), fit = (q: number, full: number, none: number) => Math.max(0, Math.min(1, (none - q) / (none - full)));
  const hub = Math.max(0, Math.min(1, (t.nodes[n].r / Math.max(A.r, B.r, 1e-6) - 1.12) / 0.3));
  return hub * fit(ratio(A.out, B.out), 1.25, 1.7) * fit(ratio(A.r, B.r), 1.25, 1.6);
}

interface Way { nodes: number[]; limbs: number[] }
function ways(t: Tree3, start: number, first?: number): Way[] {
  const out: Way[] = [];
  const go = (w: Way) => { out.push(w); const n = w.nodes[w.nodes.length - 1]; for (const k of at(t, n)) if (!w.limbs.includes(k) && (first === undefined || w.limbs.length || k === first)) go({ nodes: [...w.nodes, otherEnd(t, k, n)], limbs: [...w.limbs, k] }); };
  go({ nodes: [start], limbs: [] });
  return first === undefined ? out : out.slice(1);
}
/** What a way is worth: its share of the whole, less for every pair it parts and for every sharp turn. */
function worth(t: Tree3, w: Way, all: number, done: ReadonlySet<number>, root: number): number {
  let s = 0;
  for (const k of w.limbs) s += bulk(t.limbs[k].line);
  const e = [w.nodes[0], w.nodes[w.nodes.length - 1]];
  // (an end is a half ball; a way of one place is a whole one)
  for (const n of e) if (n !== root) s += (2 / 3) * Math.PI * t.nodes[n].r ** 3;
  s /= all;
  w.nodes.forEach((n, i) => {
    const mine = [w.limbs[i - 1], w.limbs[i]].filter((k) => k !== undefined), rest = at(t, n).filter((k) => !mine.includes(k) && !done.has(k));
    for (const u of mine) { if (n === root) continue; let most = 0; for (const v of rest) most = Math.max(most, alike(t, n, u, v)); s -= 0.4 * most; }
    if (mine.length === 2) { const c = dot(reach(t, mine[0], n).dir, reach(t, mine[1], n).dir); s -= 0.25 * Math.max(0, c + 0.7); }
  });
  return same(s);
}

/** The parts, the trunk first; a part comes after the one it is sewn to. */
export function cutUp(t: Tree3): Cut[] {
  const all = Math.max(1e-6, t.limbs.reduce((s, l) => s + bulk(l.line), 0) + t.nodes.reduce((s, n, k) => s + (at(t, k).length < 2 ? (2 / 3) * Math.PI * n.r ** 3 : 0), 0));
  const out: Cut[] = [], done = new Set<number>();
  const take = (w: Way, on: number) => {
    const id = out.length, line: Ball[] = [{ p: t.nodes[w.nodes[0]].p, r: t.nodes[w.nodes[0]].r }];
    w.limbs.forEach((k, i) => { done.add(k); line.push(...lineFrom(t, k, w.nodes[i]).slice(1)); });
    const a = t.nodes[w.nodes[0]], b = t.nodes[w.nodes[w.nodes.length - 1]];
    out.push({ line, on, ...(on < 0 && w.limbs.length && a.tip ? { first: a.tip } : {}), ...(w.limbs.length && b.tip ? { last: b.tip } : {}) });
    // (what else grows where a limb begins belongs to what the limb is sewn to)
    w.nodes.forEach((n, i) => { if (on >= 0 && !i) return; for (const k of at(t, n)) if (!done.has(k)) take(best(ways(t, n, k), n), id); });
  };
  const best = (W: Way[], root: number) => { let b = W[0], v = -Infinity; for (const w of W) { const s = worth(t, w, all, done, root); if (s > v + 1e-6) { v = s; b = w; } } return b; };
  // (every way once: from its lower to its higher node)
  take(best(t.nodes.flatMap((_, n) => (t.limbs.length && !at(t, n).length ? [] : ways(t, n)).filter((w) => w.nodes[0] <= w.nodes[w.nodes.length - 1])), -1), -1);
  return out;
}

/* ------------------------------------------------------------------ a line of balls as a turned form */

/** A line evened out along itself, its ends kept. */
export function smoothed(l: readonly Ball[], times: number): Ball[] {
  let a = l.map((b) => ({ p: [...b.p] as P3, r: b.r }));
  for (let k = 0; k < times; k++) a = a.map((b, i) => (i && i < a.length - 1 ? { p: [0, 1, 2].map((d) => same((a[i - 1].p[d] + 2 * b.p[d] + a[i + 1].p[d]) / 4)) as P3, r: same((a[i - 1].r + 2 * b.r + a[i + 1].r) / 4) } : b));
  return a;
}
/** Radius along a straightened line of balls: the outline of all of them laid on one axis. `z` 0 is the first point of the form. */
export interface Form { pts: { r: number; z: number }[]; /** where the line's balls lie on it */ s: number[]; long: number }
export function formOf(l: readonly Ball[], o: { first?: P3; last?: P3; /** the form is open at its last ball */ open?: boolean } = {}, n = 40): Form {
  const s = [0]; for (let k = 1; k < l.length; k++) s.push(s[k - 1] + len(sub(l[k].p, l[k - 1].p)));
  const B = l.map((b, k) => ({ z: s[k], r: b.r }));
  // a point that sticks out of the last ball: smaller and smaller balls towards it
  const point = (tip: P3 | undefined, k: number, way: 1 | -1) => { if (!tip) return; const d = len(sub(tip, l[k].p)), r = l[k].r; if (d > 1.08 * r) for (let i = 1; i <= 12; i++) { const t = i / 12; B.push({ z: s[k] + way * t * (d - 0.15 * r), r: r * (1 - t) + 0.15 * r * t }); } };
  point(o.first, 0, -1); if (!o.open) point(o.last, l.length - 1, 1);
  const lo = Math.min(...B.map((b) => b.z - b.r)), hi = o.open ? s[s.length - 1] : Math.max(...B.map((b) => b.z + b.r)), pts: Form['pts'] = [];
  for (let k = 0; k <= n; k++) {
    // closer together at the ends, where the form turns
    const u = 0.5 - 0.5 * Math.cos((Math.PI * k) / n), z = lo + u * (hi - lo);
    let r = 0; for (const b of B) { const q = b.r * b.r - (z - b.z) * (z - b.z); if (q > r * r) r = Math.sqrt(q); }
    pts.push({ r: same(k === 0 || (k === n && !o.open) ? 0 : r), z: same(z - lo) });
  }
  return { pts, s: s.map((v) => same(v - lo)), long: same(hi - lo) };
}

/** Is a line of balls so bent that a straight part would not do? `much`: how far off the straight line it may go, in radii and in stitches. */
export function isBent(l: readonly Ball[], w: number, much: readonly [number, number] = [0.6, 1.4]): boolean {
  if (l.length < 4) return false;
  const a = l[0].p, b = l[l.length - 1].p, d = unit(sub(b, a)), r = l.reduce((s, x) => s + x.r, 0) / l.length;
  let off = 0; for (const x of l) { const v = sub(x.p, a); off = Math.max(off, len(add(v, d, -dot(v, d)))); }
  return same(off) > Math.max(much[0] * r, much[1] * w);
}
/** The turn that takes the direction a to the direction b, the short way round. */
export function turnTo(a: P3, b: P3): (p: P3) => P3 {
  const v = cross(a, b), c = dot(a, b);
  if (c < -0.9999) { const k = unit(cross(a, Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0])); return (p) => { const q = add([-p[0], -p[1], -p[2]], k, 2 * dot(p, k)); return q; }; }
  const f = 1 / (1 + c);
  return (p) => { const x = cross(v, p), y = cross(v, x); return [same(p[0] + x[0] + f * y[0]), same(p[1] + x[1] + f * y[1]), same(p[2] + x[2] + f * y[2])]; };
}
