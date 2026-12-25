/** The card form of a house, laid out flat at true size (mm, y down), seen from outside: walls with their windows and gables, the roof. */
import type { CutPart, HouseDesign } from './types';
import { WINDOW, type Side, type Window } from './walls';

export interface CutSpec { wide: number; deep: number; walls: number; rise: number; half: number; gables: readonly Side[]; windows: readonly Window[]; /** length of the roof along its ridge */ roof: number; tower: { wide: number; deep: number; walls: number; windows: readonly Window[]; spire: number } | null; hip: number; w: number; hd: number }
const n = (v: number) => (Math.round(v * 100) / 100).toString(), FLAP = 8;
type P = [number, number];
const poly = (q: readonly P[]) => `M${q.map(([x, y]) => `${n(x)} ${n(y)}`).join('L')}Z`, line = (a: P, b: P) => `M${n(a[0])} ${n(a[1])}L${n(b[0])} ${n(b[1])}`;

/** Several walls in one strip with a flap for the glue at its right end. */
function strip(name: string, count: number, sides: readonly Side[], s: { size: Record<Side, number>; walls: number; rise: number; gables: readonly Side[]; windows: readonly Window[]; w: number; hd: number }): CutPart {
  const top = sides.some((x) => s.gables.includes(x)) ? s.rise : 0, H = top + s.walls, up: P[] = [], folds: string[] = [], holes: string[] = [], words: CutPart['words'] = []; let x = 0;
  for (const side of sides) {
    const W = s.size[side], gable = s.gables.includes(side);
    up.push([x, top], ...(gable ? [[x + W / 2, 0] as P] : []), [x + W, top]);
    if (x) folds.push(line([x, top], [x, H]));
    for (const q of s.windows) if (q.side === side) { const wide = WINDOW[q.kind].wide, a = x + W - (q.at + wide) * s.w + 0.6, b = x + W - (q.at + 1) * s.w - 0.6, y0 = H - (q.from + q.rounds) * s.hd + 0.6, y1 = H - q.from * s.hd - 0.6; holes.push(poly([[a, y0], [b, y0], [b, y1], [a, y1]])); }
    words.push({ x: x + W / 2, y: top + 6, text: side }); x += W;
  }
  folds.push(line([x, top], [x, H]));
  // (points on one line are taken once)
  const edge = [...up, [x + FLAP, top + 4] as P, [x + FLAP, H - 4] as P, [x, H] as P, [0, H] as P].filter((p, k, a) => !k || p[0] !== a[k - 1][0] || p[1] !== a[k - 1][1]);
  words.push({ x: x + FLAP / 2, y: top + s.walls / 2, text: 'glue' });
  return { name, count, cut: poly(edge), folds, holes, wide: x + FLAP, high: H, words };
}
/** Four sides round a tip, side by side, with a flap. */
function pyramid(name: string, a: number, b: number, tall: number): CutPart {
  const e = Math.sqrt(a * a + b * b + tall * tall), turn = [2 * a, 2 * b, 2 * a, 2 * b].map((c) => 2 * Math.asin(c / 2 / e)), all = turn.reduce((s, t) => s + t, 0), at = (r: number, t: number): P => [r * Math.sin(t), r * Math.cos(t)];
  let t = -all / 2; const pts: P[] = [at(e, t)], folds: string[] = [];
  for (const k of turn) { t += k; pts.push(at(e, t)); folds.push(line([0, 0], at(e, t))); }
  const f = FLAP / e, flap: P[] = [at(e * 0.94, t + f * 0.8), at(e * 0.12, t + f * 2)], q: P[] = [[0, 0], ...pts, ...flap], x0 = Math.min(...q.map((p) => p[0])), y0 = Math.min(...q.map((p) => p[1])), x1 = Math.max(...q.map((p) => p[0])), y1 = Math.max(...q.map((p) => p[1]));
  const move = (d: string) => d.replace(/(-?[\d.]+) (-?[\d.]+)/g, (_, x, y) => `${n(+x - x0)} ${n(+y - y0)}`);
  return { name, count: 1, cut: move(poly(q)), folds: folds.map(move), holes: [], wide: x1 - x0, high: y1 - y0, words: [{ x: -x0, y: -y0 + 0.62 * e, text: name.toLowerCase() }] };
}

export function cutHouse(d: HouseDesign, s: CutSpec): CutPart[] {
  const out: CutPart[] = [], size: Record<Side, number> = { front: s.wide, back: s.wide, left: s.deep, right: s.deep }, base = { size, walls: s.walls, rise: s.rise, gables: s.gables, windows: s.windows, w: s.w, hd: s.hd };
  // two and two walls together where that goes on a sheet, else each by itself
  if (s.wide + s.deep + FLAP <= 250) out.push(strip('Front and left side', 1, ['left', 'front'], base), strip('Back and right side', 1, ['right', 'back'], base));
  else for (const side of ['front', 'back', 'left', 'right'] as const) out.push(strip(`Wall: ${side}`, 1, [side], base));
  if (d.roof === 'hip') out.push(pyramid('Roof', s.wide / 2 + 4.5, s.deep / 2 + 4.5, s.hip));
  else { const down = Math.sqrt(s.half * s.half + s.rise * s.rise) + 3, H = 2 * down; out.push({ name: 'Roof', count: 1, cut: poly([[0, 0], [s.roof, 0], [s.roof, H], [0, H]]), folds: [line([0, down], [s.roof, down])], holes: [], wide: s.roof, high: H, words: [{ x: s.roof / 2, y: down - 4, text: 'fold here: the ridge' }] }); }
  if (s.tower) {
    const t = s.tower, z: Record<Side, number> = { front: t.wide, back: t.wide, left: t.deep, right: t.deep };
    out.push(strip('Tower', 1, ['left', 'front', 'right', 'back'], { size: z, walls: t.walls, rise: 0, gables: [], windows: t.windows, w: s.w, hd: s.hd }), pyramid('Spire', t.wide / 2 + 4.5, t.deep / 2 + 4.5, t.spire));
  }
  return out;
}
