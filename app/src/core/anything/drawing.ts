/**
 * From a drawing: the outline is taken for the middle section of a soft body. Its middle line says what is body and what is limb
 * (middle.ts, cut.ts), and every part is as thick as it is wide. A shape that is the same on both sides and as fat as a mushroom can
 * be worked in one piece instead, turned round its own axis. mm; the drawing's x runs to the right, y up. Pure.
 */
import { stitchParam } from '../params';
import { hatYarn } from '../hat/yarns';
import { paramsFromGauge } from '../amigurumi';
import { same } from '../sim/detmath';
import { add, cutUp, dot, len, lengthOf, limbsAt, sticksOut, sub, tidied, type Cut, type Form, type P3, type Tree3 } from './cut';
import { inSpace, middleOf } from './middle';
import { readOutline, type Outline, type P2 } from './outline';
import { planParts, type AnyPlan, type Held, type Making } from './plan';

/** `parts`: a body with limbs sewn on; `turned`: one piece round an axis; `auto`: whichever suits the drawing. */
export type Build = 'auto' | 'parts' | 'turned';
export interface DrawnPlan {
  plan: AnyPlan;
  outline: Outline;
  build: 'parts' | 'turned';
  /** the drawing could be worked in one turned piece as well */
  both: boolean;
  /** cells of the grid → mm in the picture as the piece is held: [x to the right, y up] */
  toView(p: P2): P2;
  /** how far the held piece has to be turned in the picture to lie as it was drawn (radians, anticlockwise) */
  roll: number;
  /** how the drawing was cut: for every part its place in the plan's list and its circles, in the drawing's own units */
  seen: { kind: number; line: { x: number; y: number; r: number }[] }[];
  /** from which side the held piece looks like the drawing */
  view: 'front' | 'left';
}

/** How alike the two sides of the outline are when folded along a line through its middle at `angle`, 0 to 1. */
function mirrored(o: Outline, c: P2, angle: number): number {
  const ca = Math.cos(2 * angle), sa = Math.sin(2 * angle);
  let both = 0, one = 0;
  for (let y = 0; y < o.h; y += 2) for (let x = 0; x < o.w; x += 2) if (o.mask[y * o.w + x]) {
    const X = x + 0.5 - c[0], Y = y + 0.5 - c[1], u = Math.floor(c[0] + ca * X + sa * Y), v = Math.floor(c[1] + sa * X - ca * Y);
    one++; if (u >= 0 && v >= 0 && u < o.w && v < o.h && o.mask[v * o.w + u]) both++;
  }
  return same(both / one);
}

interface Turned { line: P2[]; angle: number; /** half width at even steps from the start to the end */ half: number[]; start: P2; long: number; /** how much of the turned piece the drawing does not have */ filled: number }
/** The outline cut into slices across an axis at `angle`: the piece one gets by turning it. */
function sliced(o: Outline, c: P2, angle: number): Turned {
  const a: P2 = [Math.cos(angle), Math.sin(angle)], b: P2 = [-a[1], a[0]], N = 110, ts = o.line.map((p) => (p[0] - c[0]) * a[0] + (p[1] - c[1]) * a[1]), lo = Math.min(...ts), hi = Math.max(...ts), half: number[] = [];
  let holes = 0, all = 0;
  for (let k = 0; k <= N; k++) {
    const t = lo + ((k === 0 ? 0.15 : k === N ? N - 0.15 : k) / N) * (hi - lo), cut: number[] = [];
    o.line.forEach((p, i) => { const q = o.line[(i + 1) % o.line.length], u = ts[i] - t, v = ts[(i + 1) % ts.length] - t; if (u <= 0 !== v <= 0) { const f = u / (u - v); cut.push((p[0] + f * (q[0] - p[0]) - c[0]) * b[0] + (p[1] + f * (q[1] - p[1]) - c[1]) * b[1]); } });
    cut.sort((x, y) => x - y);
    let inside = 0; for (let i = 0; i + 1 < cut.length; i += 2) inside += cut[i + 1] - cut[i];
    // as wide on both sides: the mean of the two
    const l = cut.length ? -cut[0] : 0, r = cut.length ? cut[cut.length - 1] : 0;
    half.push(Math.max(0, (l + r) / 2)); holes += Math.max(0, l + r - inside); all += l + r;
  }
  return { line: [], angle, half, start: [c[0] + lo * a[0], c[1] + lo * a[1]], long: hi - lo, filled: same(holes / Math.max(1, all)) };
}

/** Works a drawing out. */
export function planDrawing(drawn: readonly P2[], making: Making, want: Build = 'auto', o1: { names?: readonly string[]; /** a turned piece worked this much taller, for stuffing pulls the steps of its outline together */ taller?: number } = {}): DrawnPlan {
  const o = readOutline(drawn), base = hatYarn(making.yarnId)!, params = making.gauge ? paramsFromGauge(making.gauge, 'sc', base, making.hookMm) : base, sc = stitchParam(params, 'sc'), mm = (making.sizeCm * 10) / o.long, st = (1.08 * sc.width) / mm, row = (1.08 * sc.height) / mm;
  const perimeter = o.step * o.line.length;
  const { tree, dropped } = tidied(inSpace(middleOf(o, Math.max(0.045 * perimeter, 3 * st))), Math.max(1.6 * row, 0.02 * o.long));
  const notes = [...o.notes];
  const big = dropped.filter((d) => d.out > 0.06 * o.long).length;
  if (big) notes.push(`${big === 1 ? 'A small bump of your drawing is' : `${big} small bumps of your drawing are`} smaller than two rounds and left out.`);

  /* one turned piece? */
  let cx = 0, cy = 0, n = 0;
  for (let q = 0; q < o.mask.length; q++) if (o.mask[q]) { cx += (q % o.w) + 0.5; cy += Math.floor(q / o.w) + 0.5; n++; }
  const c: P2 = [cx / n, cy / n];
  let axis: Turned | null = null, best = 0, sym: { c: P2; angle: number } | null = null, even = 0.93;
  // upright first: another axis has to be plainly better
  for (let k = 0; k < 24; k++) { const angle = Math.PI / 2 + (k * Math.PI) / 24, v = mirrored(o, c, angle) - (k ? 0.02 : 0); if (v > even) { even = v; sym = { c, angle }; } if (v < 0.86 || v <= best) continue; const s = sliced(o, c, angle); if (s.filled < 0.07) { best = v; axis = s; } }
  const build = want === 'turned' && axis ? 'turned' : want === 'parts' ? 'parts' : axis && stout(tidied(inSpace(middleOf(o, 0.045 * perimeter)), 0.05 * o.long).tree, axis, c, 0.1 * o.long) ? 'turned' : 'parts';

  if (build === 'turned' && axis) {
    const lying = Math.abs(Math.cos(axis.angle)) > 0.75, flip = lying ? Math.cos(axis.angle) < 0 : Math.sin(axis.angle) < 0, half = flip ? [...axis.half].reverse() : axis.half, long = axis.long * mm;
    const line = half.map((r, k): { p: P3; r: number } => ({ p: [0, 0, same((k / (half.length - 1)) * long)], r: same(r * mm) }));
    const N = line.length - 1, up = o1.taller ?? 1, pts = line.map((b, k) => ({ r: k && k < N ? b.r : 0, z: same((k / N) * long * up) })), form: Form = { pts, s: pts.map((p) => p.z), long: same(long * up) };
    const plan = planTurned(line, form, { first: 'bottom', side: 'front' }, making, notes);
    const a = axis.angle + (flip ? Math.PI : 0), s: P2 = flip ? [axis.start[0] + axis.long * Math.cos(axis.angle), axis.start[1] + axis.long * Math.sin(axis.angle)] : axis.start, ca = Math.cos(a), sa = Math.sin(a);
    // along the axis, and across it to the left of it
    return { plan, outline: o, build, both: true, seen: [], view: 'front', roll: same(a - Math.PI / 2), toView: (p) => { const x = p[0] - s[0], y = p[1] - s[1], t = (ca * x + sa * y) * mm, u = (-sa * x + ca * y) * mm; return [-u, t]; } };
  }

  const cuts = evened(cutUp(tree), axis && best > 0.93 ? { c, angle: axis.angle } : sym, o.long), T = cuts[0], A = T.first ?? T.line[0].p, B = T.last ?? T.line[T.line.length - 1].p, chord = sub(B, A), hub = T.line.length < 2 || (cuts.length > 3 && lengthOf(T.line) < 0.7 * T.line[0].r);
  if (hub && T.line.length > 1) { T.line = [T.line.reduce((x, y) => (y.r > x.r ? y : x))]; delete T.first; delete T.last; }
  // turned in the plane until the trunk stands or lies
  const phi = hub ? 0 : Math.atan2(chord[2], chord[0]), up = Math.abs(Math.sin(phi)) >= 0.7071, down = up ? Math.sin(phi) < 0 : Math.cos(phi) < 0;
  const by = hub ? 0 : (up ? Math.PI / 2 : 0) - (down ? phi + Math.PI : phi), ca = Math.cos(by), sa = Math.sin(by), O = T.line[0].p;
  if (down) { T.line.reverse(); const f = T.first; T.first = T.last; T.last = f; if (!T.first) delete T.first; if (!T.last) delete T.last; }
  const plane = (x: number, y: number): P2 => [same((ca * (x - O[0]) - sa * (y - O[2])) * mm), same((sa * (x - O[0]) + ca * (y - O[2])) * mm)], lying = !hub && !up;
  const place = (p: P3): P3 => { const [x, y] = plane(p[0], p[2]); return lying ? [0, x, y] : [x, 0, y]; };
  const put = (k: Cut): Cut => ({ on: k.on, line: k.line.map((b) => ({ p: place(b.p), r: same(b.r * mm) })), ...(k.first ? { first: place(k.first) } : {}), ...(k.last ? { last: place(k.last) } : {}) });
  const held: Held = hub ? { first: 'front', side: 'top' } : lying ? { first: 'front', side: 'top' } : { first: 'bottom', side: 'front' };
  const raw = cuts.map((c) => (c.on < 0 ? [...(c.first ? [{ p: c.first, r: 0.2 * c.line[0].r }] : []), ...c.line, ...(c.last ? [{ p: c.last, r: 0.2 * c.line[c.line.length - 1].r }] : [])] : [...c.line.filter((b) => cuts[c.on].line.every((q) => len(sub(b.p, q.p)) > 0.8 * q.r)), ...(c.last ? [{ p: c.last, r: 0.25 * c.line[c.line.length - 1].r }] : [])]));
  const plan = planParts(cuts.map(put), held, making, { names: o1.names, notes, source: 'generated (from a drawing)', what: 'Worked out from a drawn outline: every part is as thick as it is wide.', plane: lying ? 0 : 1 });
  // (a bent trunk was turned once more, in the plane)
  const f = plan.turned, e = f?.(lying ? [0, 1, 0] : [1, 0, 0]), more = e ? (lying ? [e[1], e[2]] : [e[0], e[2]]) : [1, 0];
  const seen = plan.parts.map((p) => ({ kind: p.kind, line: raw[p.cut].map((b) => ({ x: b.p[0] / o.scale + o.x0, y: b.p[2] / o.scale + o.y0, r: b.r / o.scale })) }));
  return { plan, outline: o, build: 'parts', both: !!axis, seen, view: lying ? 'left' : 'front', roll: same(-by - Math.atan2(more[1], more[0])), toView: (p) => { const [x, y] = plane(p[0], p[1]); return [more[0] * x - more[1] * y, more[1] * x + more[0] * y]; } };
}
/** A drawing that is the same on both sides, but for the hand that drew it, becomes exactly so. */
function evened(cuts: Cut[], sym: { c: P2; angle: number } | null, long: number): Cut[] {
  if (!sym) return cuts;
  const a: P3 = [Math.cos(sym.angle), 0, Math.sin(sym.angle)], c: P3 = [sym.c[0], 0, sym.c[1]], on = (p: P3): P3 => add(c, a, dot(sub(p, c), a)), flip = (p: P3): P3 => { const q = on(p); return [2 * q[0] - p[0], 0, 2 * q[2] - p[2]]; }, off = (p: P3) => len(sub(p, on(p)));
  const each = (k: Cut, f: (p: P3) => P3): Cut => ({ ...k, line: k.line.map((b) => ({ p: f(b.p), r: b.r })), ...(k.first ? { first: f(k.first) } : {}), ...(k.last ? { last: f(k.last) } : {}) });
  const T = cuts[0];
  if (T.line.some((b) => off(b.p) > 0.06 * long)) return cuts;
  const out = [...cuts], done = new Set<number>(), end = (k: Cut) => k.last ?? k.line[k.line.length - 1].p, leaf = (id: number) => !cuts.some((k) => k.on === id);
  out[0] = each(T, on);
  cuts.forEach((k, i) => {
    if (!i || done.has(i) || k.on !== 0) return;
    if (k.line.every((b) => off(b.p) < 0.05 * long)) { out[i] = each(k, on); return; }
    let j = -1, near = 0.12 * long;
    cuts.forEach((q, n) => { if (n > i && q.on === 0 && !done.has(n)) { const d = len(sub(flip(end(k)), end(q))); if (d < near) { near = d; j = n; } } });
    if (j > 0 && leaf(i) && leaf(j)) { out[j] = { ...each(k, flip), on: 0 }; done.add(j); }
  });
  return out;
}
/** One piece whose rounds are the slices of a drawing. */
function planTurned(line: { p: P3; r: number }[], form: Form, held: Held, making: Making, notes: string[]): AnyPlan {
  return planParts([{ line, form, on: -1 }], held, making, { notes, source: 'generated (from a drawing)', what: 'Worked out from a drawn outline, in one piece, turned round its own axis.' });
}

/** Is everything that stands out to the sides of the axis short and thick, like the cap of a mushroom? */
function stout(t: Tree3, axis: { angle: number }, c: P2, near: number): boolean {
  const off = (p: P3) => Math.abs(-Math.sin(axis.angle) * (p[0] - c[0]) + Math.cos(axis.angle) * (p[2] - c[1]));
  return t.limbs.every((l, k) => [l.a, l.b].every((n) => {
    const e = n === l.a ? l.b : l.a;
    if (limbsAt(t, e).length !== 1 || limbsAt(t, n).length < 2 || off(t.nodes[e].p) < near) return true;
    const thick = [...l.line].sort((a, b) => a.r - b.r)[Math.floor(l.line.length / 2)].r;
    return sticksOut(t, k, n) < 2.3 * thick;
  }));
}

/** How much taller a turned piece should be worked, from how tall it came out: 1 when it is right already. `made`: its outline, `wish`: the drawing's, both in the picture. */
export function tallerBy(wish: readonly P2[], made: readonly P2[]): number {
  const high = (P: readonly P2[]) => { let a = Infinity, b = -Infinity; for (const p of P) { a = Math.min(a, p[1]); b = Math.max(b, p[1]); } return b - a; }, f = high(wish) / high(made);
  return Math.abs(f - 1) < 0.045 ? 1 : same(Math.max(0.8, Math.min(1.35, 1 + 1.1 * (f - 1))));
}
