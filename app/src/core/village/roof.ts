/** Gables, roofs in two slopes, pyramids: rows and rounds in words, with the measures they need. */
import { stitchParam, type ParamSet } from '../params';
import type { SnowKind, TileKind } from './types';
import { phrase, sts, type Line } from './words';

export const H = (p: ParamSet, s: 'sc' | 'hdc' | 'dc' | 'ch') => stitchParam(p, s).height;
export const W = (p: ParamSet) => stitchParam(p, 'sc').width;

/* ------------------------------------------------------------------ gables */

/** Stitches of every row of a gable over n stitches: fewer at both ends of so many of its rows (`share`), down to one. */
export function gableCounts(n: number, share: number): number[] {
  const out = [n];
  for (let k = 1; out[out.length - 1] > 1; k++) out.push(Math.max(1, n - 2 * Math.round(k * share)));
  return out;
}
/** How high two slopes meet that lie on such a gable (mm). */
export const gableRise = (n: number, share: number, row: number) => ((n + 1) / 2 / share) * row;
/** Rows of sc over a side, between its corners. `first`: the words that lead to the first stitch. `attic`: a small window. */
export function gableLines(n: number, share: number, first: string, colour: string, attic: boolean): { lines: Line[]; rows: number } {
  const c = gableCounts(n, share), out: Line[] = [{ word: 'Row', text: `${first}, turn`, count: n, colour }];
  // the window: three chains wide, two rows high, where eleven stitches or more are left
  const at = attic ? c.findIndex((x, k) => k > 1 && x <= Math.max(11, n - 4) && x >= 9) : -1;
  for (let k = 1; k < c.length; k++) {
    const less = c[k] < c[k - 1], end = k === c.length - 1 ? 'fasten off' : 'turn', m = c[k - 1], hole = at > 0 && k >= at && k <= at + 2 ? k - at : -1;
    if (hole >= 0) {
      const arm = (m - 3) / 2 - (less ? 2 : 0), wing = (a: string[]) => a;
      const mid = hole === 0 ? ['ch 3', 'sk 3 sts'] : hole === 1 ? ['ch 3'] : ['3 sc in next ch-3 sp'];
      const left = wing(less ? ['sc2tog', `sc in next ${sts(arm)}`] : [`sc in next ${sts(arm)}`]), right = less ? [`sc in next ${sts(arm)}`, 'sc2tog'] : [`sc in next ${sts(arm)}`];
      out.push({ word: 'Row', text: ['ch 1', ...left, ...mid, ...right, end].join(', '), count: c[k] - (hole < 2 ? 3 : 0) });
      continue;
    }
    const body = !less ? ['sc in each st across'] : m === 3 ? ['sc3tog'] : m === 2 ? ['sc2tog'] : ['sc2tog', ...(m > 4 ? [`sc in next ${sts(m - 4)}`] : []), 'sc2tog'];
    out.push({ word: 'Row', text: ['ch 1', ...body, end].join(', '), count: c[k] });
  }
  return { lines: out, rows: c.length };
}
/** A gable in steps: every two rows, `step` stitches fewer at both ends. */
export function steppedLines(n: number, first: string, colour: string): { lines: Line[]; rows: number; step: number } {
  // (a step is two rows, so every row that would come to the stitches left behind is itself a new step)
  const step = 2, out: Line[] = [{ word: 'Row', text: `${first}, turn`, count: n, colour }, { word: 'Row', text: 'ch 1, sc in each st across, turn', count: n }];
  for (let m = n - 2 * step; m >= 2; m -= 2 * step) {
    out.push({ word: 'Row', text: `sl st in next ${sts(step)}, ch 1, sc in next ${sts(m)}, leave rem sts unworked, turn`, count: m });
    out.push({ word: 'Row', text: `ch 1, sc in next ${sts(m)}, ${m - 2 * step < 2 ? 'fasten off' : 'turn'}`, count: m });
  }
  return { lines: out, rows: out.length, step };
}

/* ------------------------------------------------------------------ two slopes */

/** A ch-5 loop over three stitches stands this high (a flat arch as long as its chains). */
export const arch = (gap: number, long: number) => Math.sqrt(Math.max(0, 0.375 * gap * (long - gap)));
/** Stitches a roof may have: tiles come in whole repeats. */
export const tileWidth = (t: TileKind, atLeast: number): number => { const [k, one] = t === 'scales' ? [6, 1] : t === 'loops' ? [3, 1] : [2, 1]; return k * Math.ceil((atLeast - one) / k) + one; };
/** Height of a row of tiles, on average (mm). */
export function tilePitch(t: TileKind, p: ParamSet): number {
  if (t === 'scales') return (H(p, 'dc') + H(p, 'sc')) / 2;
  if (t === 'loops') return arch(3 * W(p), 5.5 * stitchParam(p, 'ch').width) + 0.8 * H(p, 'sc');
  return t === 'ribs' ? H(p, 'hdc') : H(p, 'sc');
}

/** One slope from the ridge down: `rows` rows after the first one. Row k is snow for `ridge` rows at the top and for the last one. */
function slope(t: TileKind, n: number, rows: number, ink: (k: number) => string, icicles: boolean): Line[] {
  const out: Line[] = [];
  for (let k = 1; k <= rows; k++) {
    const end = k === rows, icy = end && icicles, turn = end ? '' : ', turn', colour = ink(k);
    if (t === 'scales') {
      const m = (n - 1) / 6, shell = icy ? '(3 dc, picot, 2 dc) in next st' : '5 dc in next st';
      out.push(k % 2 ? { word: 'Row', text: `ch 1, sc in next st, *sk 2 sts, ${shell}, sk 2 sts, sc in next st* x${m}${turn}`, count: n, colour }
        : { word: 'Row', text: `ch 3 (counts as dc), 2 dc in same st, ${m > 1 ? `*sk 2 sts, sc in next st, sk 2 sts, ${shell}* x${m - 1}, ` : ''}sk 2 sts, sc in next st, sk 2 sts, 3 dc in next st${turn}`, count: n, colour });
    } else if (t === 'loops') {
      const m = (n - 1) / 3;
      out.push(k === 1 ? { word: 'Row', text: `ch 1, sc in next st, *ch 5, sk 2 sts, sc in next st* x${m}${turn}`, count: m + 1, colour }
        : k % 2 === 0 ? { word: 'Row', text: `ch 5 (counts as dc, ch 2), sc in next ch-5 sp, *ch 5, sc in next ch-5 sp* x${m - 1}, ch 2, dc in next st${turn}`, count: m + 2, colour }
          : { word: 'Row', text: `ch 1, sc in next st, *ch 5, sc in next ch-5 sp* x${m - 1}, ch 5, sk next st, sc in next st${turn}`, count: m + 1, colour });
    } else if (t === 'ribs') {
      out.push(icy ? { word: 'Row', text: `ch 1, sc in next st, *picot, sc in next ${sts(2)}* x${(n - 1) / 2}`, count: n, colour }
        : { word: 'Row', text: `ch 2 (does not count as st), hdc blo in each st across${turn}`, count: n, colour });
    } else {
      const m = (n - 1) / 2, bob = k % 4 === 2 ? `*sc in next st, bobble in next st* x${m}, sc in next st` : k % 4 === 0 ? `sc in next 2 sts, *bobble in next st, sc in next st* x${m - 1}, sc in next st` : 'sc in each st across';
      out.push(icy ? { word: 'Row', text: `ch 1, sc in next st, *picot, sc in next ${sts(2)}* x${m}`, count: n, colour } : { word: 'Row', text: `ch 1, ${bob}${turn}`, count: n, colour });
    }
  }
  return out;
}

/** A roof in two slopes, worked from the ridge down on both sides of one chain. */
export function roofLines(t: TileKind, n: number, rows: number, snow: SnowKind, roof: string, tile: string, white: string): { lines: Line[]; second: number } {
  const top = snow === 'ridge' || snow === 'both' ? Math.max(1, Math.round(rows * 0.28)) : 0, low = snow === 'eaves' || snow === 'both';
  const ink = (k: number) => (k <= top || (low && k === rows) ? white : k % 2 ? roof : tile), first = top ? white : roof;
  const a = slope(t, n, rows, ink, low), b = slope(t, n, rows, ink, low);
  return {
    lines: [
      { word: 'Row', text: `ch ${n + 1}, sc in 2nd ch from hook and each ch across, turn`, count: n, colour: first }, ...a,
      { word: 'Row', text: `sc in other side of next ${n} ch of Row 1, turn`, count: n, colour: first, before: 'The other slope: fasten off. With the same side facing you as in Row 1, join the yarn where Row 1 ended, and work along the other side of the chain.' }, ...b.slice(0, -1), { ...b[b.length - 1], text: `${b[b.length - 1].text}, fasten off` },
    ], second: rows + 1,
  };
}

/* ------------------------------------------------------------------ pyramids */

/** Stitches of one side of a square pyramid in every round, corners shared out: `end` in the last, one or two more at a time. */
export function pyramidCounts(end: number, rounds: number): number[] {
  const out = [1];
  for (let k = 1; k < rounds; k++) out.push(Math.max(out[k - 1], Math.min(out[k - 1] + 2, Math.round(1 + ((end - 1) * k) / (rounds - 1)))));
  return out;
}
/** Rounds of sc in the back loops from the tip down, every increase at a corner. */
export function pyramidLines(c: readonly number[], ink: (k: number) => string, edge: boolean): Line[] {
  const out: Line[] = c.map((m, k): Line => {
    if (!k) return { word: 'Rnd', text: 'mr, 4 sc in ring', count: 4, colour: ink(0) };
    const last = c[k - 1], up = m - last, plain = last - 1;
    const body = !up ? 'sc blo in each st around' : phrase(Array.from({ length: 4 }, () => [...(plain ? [`sc blo in next ${sts(plain)}`] : []), `${up + 1} sc blo in next st`]).flat());
    return { word: 'Rnd', text: body, count: 4 * m, colour: ink(k) };
  });
  const m = c[c.length - 1];
  if (edge) out.push({ word: 'Rnd', text: `*sc in next 2 sts, picot* x${2 * m}`, count: 4 * m, colour: ink(c.length) });
  const z = out[out.length - 1];
  z.text += ', join, fasten off';
  return out;
}
