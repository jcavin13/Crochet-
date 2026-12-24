/**
 * The form to print at true size: the card of a cone, laid out on sheets of paper, and a ring to try a ball or an egg in. Everything is in
 * millimetres from the top left corner of the part of the sheet that is printed. That part is the same for A4 and Letter (both leave it
 * inside margins of 12 mm), so nobody has to say which paper is in the printer. Pure; drawn by features/ornaments/FormSheets.tsx.
 */
import { cardOf, outline, type FormSpec } from './shape';
import { fitted } from './text';
import type { FormPlan } from './types';

export const SHEET = { wide: 186, high: 254, margin: 12 } as const;
/** The bars that show whether the printer has kept the size, with a line of words over them. */
export const BARS = { wide: 62, high: 36 } as const;

export interface Point { x: number; y: number }
/** A piece of the card: a part of a ring, cut out along `cut`, with a flap for the glue along one side. */
export interface CardSheet {
  kind: 'card';
  /** which piece this is, of how many alike */
  n: number; of: number;
  /** the edge to cut along, the flap included; where the flap begins; where the lace ends (paths) */
  cut: string; fold: string; foot: string;
  /** Short lines across both straight edges, at the same distances: they meet when the edges do. */
  ticks: string;
  /** Where words go: beside the middle of the piece, on the flap, along the foot line; `turn` in degrees. */
  title: Point & { turn: number }; glue: Point & { turn: number }; ends: Point & { turn: number };
  bars: Point;
  /** for tests and for the words: where the point is that the arcs are drawn from, and the way the piece looks from there (radians, down is 0) */
  apex: Point; way: number; inner: number; outer: number; angle: number;
}
/** A ring to push a ball or an egg through, and the outline of an egg to lay it on. */
export interface RingSheet { kind: 'ring'; ball: number; ring: string; egg?: { path: string; top: Point }; middle: Point; bars: Point }
export type Sheet = CardSheet | RingSheet;

const FLAP = 10, SPARE = 10, R2D = 180 / Math.PI, f = (v: number) => (Math.round(v * 1000) / 1000).toString();
/** From the apex: `a` radians from straight down, to the right. */
const at = (o: Point, r: number, a: number): Point => ({ x: o.x + r * Math.sin(a), y: o.y + r * Math.cos(a) });
const p = (q: Point) => `${f(q.x)} ${f(q.y)}`;

/** The corners of a piece with its flap, and points along its arcs: for the space it takes. */
function edgeOf(inner: number, outer: number, half: number, way: number): Point[] {
  const o = { x: 0, y: 0 }, out: Point[] = [];
  for (let k = 0; k <= 60; k++) { const a = way - half + (2 * half * k) / 60; out.push(at(o, outer, a), at(o, inner, a)); }
  return [...out, ...flapOf(o, inner, outer, way + half)];
}
/** The flap: as long as the edge, narrower at its ends so that it does not look out. */
function flapOf(o: Point, inner: number, outer: number, a: number): Point[] {
  const n = { x: Math.cos(a), y: -Math.sin(a) }, out = (r: number, d: number): Point => { const q = at(o, r, a); return { x: q.x + d * n.x, y: q.y + d * n.y }; }, slim = Math.min(5, (outer - inner) / 6);
  return [out(inner, 0), out(inner + slim, FLAP), out(outer - slim, FLAP), out(outer, 0)];
}
const clear = 3;
/** Whether a point lies on the piece or closer to it than 3 mm. */
function on(q: Point, s: Pick<CardSheet, 'apex' | 'way' | 'inner' | 'outer'> & { half: number }): boolean {
  const x = q.x - s.apex.x, y = q.y - s.apex.y, r = Math.hypot(x, y); if (r < s.inner - clear || r > s.outer + clear) return false;
  let a = Math.atan2(x, y) - s.way; a = Math.atan2(Math.sin(a), Math.cos(a));
  const past = Math.abs(a) - s.half; return past <= 0 || (past < Math.PI / 2 && r * Math.sin(past) < clear + (a > 0 ? FLAP : 0));
}

/** The pieces of a card, one to a sheet; null where this form needs none. As few as fit, all alike. */
export function cardSheets(spec: FormSpec): CardSheet[] | null {
  const c = cardOf(spec, SPARE);
  if (!c) return null;
  const whole = c.angle / R2D;
  for (let of = Math.max(1, Math.ceil(whole / 3)); of <= 12; of++) {
    const half = whole / of / 2;
    for (const way of [0, Math.PI / 2, ...Array.from({ length: 17 }, (_, k) => ((k + 1) * Math.PI) / 36)]) {
      const e = edgeOf(c.inner, c.outer, half, way), x0 = Math.min(...e.map((q) => q.x)), x1 = Math.max(...e.map((q) => q.x)), y0 = Math.min(...e.map((q) => q.y)), y1 = Math.max(...e.map((q) => q.y));
      if (x1 - x0 > SHEET.wide || y1 - y0 > SHEET.high) continue;
      for (const [u, v] of [[0.5, 0], [0, 0], [1, 0], [0.5, 1], [0, 1], [1, 1]]) {
        const apex = { x: u * (SHEET.wide - (x1 - x0)) - x0, y: v * (SHEET.high - (y1 - y0)) - y0 }, place = { apex, way, inner: c.inner, outer: c.outer, half }, bars = room(place);
        if (bars) return Array.from({ length: of }, (_, k) => piece(place, bars, k + 1, of, c.angle / of));
      }
    }
  }
  return null;
}
/** A free corner for the bars. */
function room(s: Parameters<typeof on>[1]): Point | null {
  for (let y = 0; y <= SHEET.high - BARS.high; y += 2) for (const x of [0, SHEET.wide - BARS.wide, ...Array.from({ length: 30 }, (_, k) => 4 * (k + 1))]) {
    let free = true;
    for (let u = 0; free && u <= BARS.wide; u += 3.1) for (let v = 0; free && v <= BARS.high; v += 3) if (on({ x: x + u, y: y + v }, s)) free = false;
    if (free) return { x, y };
  }
  return null;
}
function piece(s: Parameters<typeof on>[1], bars: Point, n: number, of: number, angle: number): CardSheet {
  const { apex: o, way, inner, outer, half } = s, a = way - half, b = way + half, flap = flapOf(o, inner, outer, b), big = 2 * half > Math.PI ? 1 : 0, foot = outer - SPARE;
  // (y goes down, so from a to b an arc runs against the clock)
  const arc = (r: number, to: number, sweep: 0 | 1) => `A${f(r)} ${f(r)} 0 ${big} ${sweep} ${p(at(o, r, to))}`;
  const ticks = [0.2, 0.4, 0.6, 0.8].flatMap((k) => { const r = inner + k * (foot - inner), d = 2.5 / r; return [a, b].map((x) => `M${p(at(o, r, x === a ? x : x - d))}L${p(at(o, r, x === a ? x + d : x + d))}`); }).join('');
  const mid = (inner + foot) / 2, right = (x: number) => { let t = -x * R2D; while (t > 90) t -= 180; while (t <= -90) t += 180; return t; };
  // (words go across the piece, down the length of a slim one)
  const glue = at(o, mid, b), across = 2 * half * mid > 48, away = { x: Math.cos(b), y: -Math.sin(b) };
  // along the line where the lace ends, clear of it: the line bends away from the ends of the words, and their tops may be on its side
  const turn = right(way), t = turn / R2D, tops = Math.sin(t) * Math.sin(way) - Math.cos(t) * Math.cos(way) > 0, clearOf = foot - (18 * 18) / (2 * foot) - (tops ? 4 : 1.6);
  return {
    kind: 'card', n, of, apex: o, way, inner, outer, angle,
    cut: `M${p(at(o, inner, a))}L${p(at(o, outer, a))}${arc(outer, b, 0)}L${p(flap[2])}L${p(flap[1])}L${p(flap[0])}${arc(inner, a, 1)}Z`,
    fold: `M${p(at(o, inner, b))}L${p(at(o, outer, b))}`, foot: `M${p(at(o, foot, a))}${arc(foot, b, 0)}`, ticks,
    title: { ...at(o, mid, way), turn: right(across ? way : way - Math.PI / 2) }, glue: { x: glue.x + 5.6 * away.x, y: glue.y + 5.6 * away.y, turn: right(b - Math.PI / 2) }, ends: { ...at(o, clearOf, way), turn }, bars,
  };
}

/** The ring for the ball of a bell or an angel's head, or for an egg with its outline; null where there is nothing to try. */
export function ringSheet(spec: FormSpec, whole?: { wide: number; high: number }): RingSheet | null {
  const ball = spec.kind === 'egg' ? spec.wide! : spec.ball;
  if (!ball) return null;
  const r = ball / 2, m = { x: (BARS.wide + SHEET.wide) / 2, y: 12 + r }, ring = `M${f(m.x - r)} ${f(m.y)}a${f(r)} ${f(r)} 0 1 0 ${f(ball)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-ball)} 0Z`;
  if (!whole) return { kind: 'ring', ball, ring, middle: m, bars: { x: 0, y: 0 } };
  // the egg lying on the sheet, its two ends put together where it is widest
  const [blunt, pointed] = (['blunt', 'pointed'] as const).map((end) => outline({ kind: 'egg', ...whole, end }, 60)), mid = SHEET.wide / 2, top = Math.max(m.y + r, BARS.high) + 18, seam = top - blunt[blunt.length - 1][1], side = [...blunt.map(([w, z]) => ({ x: w, y: top - z })), ...[...pointed].reverse().map(([w, z]) => ({ x: w, y: seam - pointed[pointed.length - 1][1] + z }))];
  const egg = `M${[...side, ...[...side].reverse().map((q) => ({ x: -q.x, y: q.y }))].map((q) => p({ x: q.x + mid, y: q.y })).join('L')}Z`;
  return { kind: 'ring', ball, ring, egg: { path: egg, top: { x: mid, y: top } }, middle: m, bars: { x: 0, y: 0 } };
}

/** All there is to print for a design: the card of its cone, and a ring for the ball or the egg that is bought. Nothing for a jar. */
export function sheetsOf(p: Pick<FormPlan, 'design' | 'pieces'>): Sheet[] {
  const { shape, size } = p.design, own = (x: Sheet | null) => (x ? [x] : []);
  if (shape === 'lantern') return [];
  if (shape === 'egg') return own(ringSheet({ kind: 'egg', wide: size.wide }, { wide: size.wide!, high: size.high! }));
  return [...(cardSheets(fitted(p.pieces[0])) ?? []), ...(size.ball ? own(ringSheet({ kind: 'bell', ball: size.ball })) : [])];
}
