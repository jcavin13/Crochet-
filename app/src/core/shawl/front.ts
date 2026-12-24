/**
 * Half circles and crescents on the lattice. Every row has one unit more than the last by itself; what the shape needs beyond
 * that is put in where one band ends and the next begins, evenly along the row, so that the figures inside a band stay whole.
 * A crescent also takes a second unit into the first space of most rows, which draws its wings out.
 */
import { evenNet, evenRow, frontNet, frontRow, type Below, type Cell, type EdgeStitch, type Even } from './lattice';
import { PINEAPPLE_ROWS, PINEAPPLE_SPACES, pineapples } from './pineapples';
import type { RowText } from './rows';

/** How a band is filled: the unit at row `q` of the band and column `x` (units stand two columns apart, the middle of the row at 0). */
export type Fill = (q: number, x: number) => Cell;
export interface Band { rows: number; /** a net of long loops instead of units */ net?: boolean; /** a round of pineapples (half circle only; `rows` are theirs) */ pineapples?: boolean; fill?: Fill; /** how many units one repeat of the figure has */ period?: number; color?: string; note?: string }

export const plain = (rows: number, c: Cell, color?: string): Band => ({ rows, fill: () => c, period: 1, ...(color ? { color } : {}) });
export const net = (rows: number, color?: string): Band => ({ rows, net: true, ...(color ? { color } : {}) });
/** A round of pineapples. */
export const pines = (color?: string): Band => ({ rows: PINEAPPLE_ROWS, pineapples: true, ...(color ? { color } : {}) });
/** Diamonds side by side, `wide` units across at the middle, with an odd number `every` of units from one to the next. */
export const diamonds = (wide: number, every: number, inside: Cell = 'solid', ground: Cell = 'post', heart?: Cell, color?: string): Band => ({
  rows: 2 * wide - 1, period: every, ...(color ? { color } : {}),
  fill: (q, x) => {
    const w = Math.min(q, 2 * wide - 2 - q), at = (((x + every) % (2 * every)) + 2 * every) % (2 * every) - every, off = Math.abs((x - q) % 2 === 0 ? at : every - Math.abs(at));
    return off <= w ? (heart && q === wide - 1 && off <= (wide % 2 ? 0 : 1) ? heart : inside) : ground;
  },
});

/**
 * How deep the rows are and how wide a unit lies, in stitch widths: a treble is 1.9 high, a chain 0.7 wide. Three trebles in a space
 * lean apart and are a little lower than one; a loop that is longer than its place hangs down, and the next row starts there.
 */
const HIGH = 1.9, CHAIN = 0.7;
const unitWidth = (cloth: number, netted: boolean) => (netted ? 3.7 : 3.7 * cloth + 3.8 * (1 - cloth));
const rise = (cloth: number, netted: boolean) => (netted ? 0.5 * HIGH : HIGH * (1 - 0.08 * cloth));
const sag = (cloth: number, wide: number) => (1 - cloth) * 0.45 * Math.sqrt(Math.max(0, (5 * CHAIN + 1) ** 2 - wide * wide));

export interface Front { rows: RowText[]; /** the spaces the border meets, all of them alike */ below: Below; /** the bands as worked, for the notes */ from: { band: Band; first: number; last: number }[] }

/** The units of a row from the end where it starts. */
function line(lo: number, hi: number, dir: 1 | -1, band: Band, q: number): Cell[] {
  const out: Cell[] = [];
  for (let x = lo; x <= hi; x += 2) out.push((band.fill ?? (() => 'post'))(q, x));
  return dir > 0 ? out : out.reverse();
}
/** A row is a little longer than its place: lace that has to stretch along its rows pulls the start together. */
const EASE = 1.08;
/** How far a crescent's last row goes round, in radians, when nothing else is said: a little over two fifths of a whole turn. */
export const TURN = 2.5;
/**
 * `more` places among `room`, evenly and the same from either end. Where there is a choice they are the same number apart, so that the
 * row can be told in a few words; in a long row one more or fewer will do for that.
 */
function spread(more: number, room: number, from = 0, exact = room <= 24): number[] {
  if (more <= 0) return [];
  for (const m of exact ? [more] : room > 48 ? [more, more + 1, more - 1, more + 2, more - 2] : [more, more + 1, more - 1]) {
    const step = Math.floor(room / m), left = room - 1 - step * (m - 1);
    if (m > 1 && left % 2 === 0 && left / 2 <= step) return Array.from({ length: m }, (_, k) => from + left / 2 + k * step);
  }
  const half = Array.from({ length: more >> 1 }, (_, k) => Math.floor(((k + 0.5) * room) / more));
  return [...half, ...(more % 2 ? [room >> 1] : []), ...half.map((k) => room - 1 - k).reverse()].map((k) => from + k);
}

/**
 * The same for a crescent, whose wings grow by themselves: `more` places that divide the row into like parts, so that it is told in one
 * repeat, "*so many, two in the next* so many times, and on to the end". What is left over at the end is less than two groups or half a part;
 * where no number near `more` comes out so, as above. `exact`: `more` of them and no other number.
 */
function parted(more: number, room: number, from: number, exact = false): number[] {
  if (more <= 0) return [];
  let best: { m: number; step: number; over: number } | null = null;
  for (const m of exact || more < 3 ? [more] : more < 6 ? [more, more + 1, more - 1] : [more, more + 1, more - 1, more + 2, more - 2]) {
    const step = Math.floor((room + 1) / (m + 1)), over = room - m * step - (step - 1);
    if (step > 1 && over <= Math.max(1, step / 2) && (!best || over < best.over)) best = { m, step, over };
  }
  return best ? Array.from({ length: best.m }, (_, k) => from + (k + 1) * best!.step - 1) : spread(more, room, from, exact || undefined);
}

/**
 * The rows: `bands` in turn, over and over, until there are `count` of them. `last(n)`: does the border fit n spaces? The rows
 * end where it does (a few later, if need be); a figure is always finished.
 */
export function workFront(shape: 'half circle' | 'crescent', bands: readonly Band[], count: number, edge: EdgeStitch, last: (spaces: number) => boolean, turn = TURN): Front {
  const rows: RowText[] = [], from: Front['from'] = [], round = shape === 'half circle';
  let below: Even | null = null, lo = 0, hi = 0;
  // how far down the work is, and what the last row was like; the units the middle of a crescent has gained and not yet been given
  let d = 0, cloth = 1, wide = 3.7, owed = 0;
  // whether the last row has taken the increases of the figures that come now
  let fed = false;
  // a crescent bends about a point above the neck, so far above it that its last row goes through `turn`: its wings gain 1.67 units in
  // every row, and a row that is W long at distance d from the start needs W / (R0 + d) more for the next step down
  // (rounded: exp() may differ in its last digit from one browser to the next)
  const whole = bands.flatMap((x) => Array.from({ length: x.rows }, (_, q) => { const c = clothOf(x, q); return [rise(c, !!x.net) + sag(c, 4), unitWidth(c, !!x.net)]; })), mean = (k: number) => whole.reduce((t, x) => t + x[k], 0) / whole.length;
  const deep = count * mean(0), R0 = Math.round((deep * 1024) / (Math.exp((turn * mean(0)) / (1.67 * mean(1))) - 1)) / 1024;
  /** A row of `n` units (half ones at the ends counted) has been made. */
  const made = (n: number, c: number, netted: boolean) => {
    const H = rise(c, netted) + (rows.length > 1 ? sag(cloth, wide) : 0);
    d += H; cloth = netted ? 0 : c; wide = round ? (Math.PI * d) / n : unitWidth(c, netted);
    if (!round) owed += (n * H) / (R0 + d);
  };
  const done = () => rows.length >= count && last(below!.spaces) && !(round && !below!.half);
  for (let b = 0; !below || !done(); b++) {
    if (rows.length > count + 12) throw new Error('the border fits none of these rows');
    // long enough, but not a number of spaces that the border goes on: open rows, the last with so many units more that it does
    if (below && rows.length >= count) {
      const S = round && below.half ? below.spaces - 2 : below.spaces, color = rows[rows.length - 1].color;
      const free = !round || !below.half ? [0, 1, 2, 3, 4, 5, 6, 7].find((m) => m <= S && last(S + m + 1)) ?? 0 : Math.max(0, Math.round((EASE * Math.PI * (d + HIGH)) / unitWidth(0, false)) - S - 1);
      const twice = round ? spread(Math.min(S, free), S, 0, true) : parted(Math.min(S - 1, free), S - 1, 1, true), cells = Array<Cell>(S + twice.length).fill('post'), x: { text: string; next: Below | Even } = round ? evenRow(below, cells, 'post', 1, twice) : frontRow(below, cells, edge, 1, twice);
      rows.push({ text: x.text, ...(color ? { color } : {}) }); below = { half: true, ...x.next }; made(below.half ? below.spaces - 1 : below.spaces, 0, false);
      continue;
    }
    const band = bands[b % bands.length], first = rows.length;
    if (band.pineapples) {
      // one or two open rows before them bring the spaces to 6 n + 1, as near to what the shape has there as can be
      const color = band.color ? { color: band.color } : {};
      if (!round || !below) throw new Error('pineapples need a half circle that has begun');
      for (;;) {
        const S = below.half ? below.spaces - 2 : below.spaces, ready = !below.half && below.spaces % PINEAPPLE_SPACES === 1;
        if (ready) break;
        const n = below.half ? Math.max(3, Math.round(((EASE * Math.PI * (d + 2 * HIGH)) / unitWidth(0, false) - 1) / PINEAPPLE_SPACES)) * PINEAPPLE_SPACES + 1 - 1 : Math.max(S, Math.round((EASE * Math.PI * (d + HIGH)) / unitWidth(0, false)));
        const more = Math.min(S, Math.max(0, n - S)), cells = Array<Cell>(S + more).fill('post'), x: { text: string; next: Even } = evenRow(below, cells, 'post', 1, spread(more, S, 0, true));
        rows.push({ text: x.text, ...color }); below = x.next; made(below.half ? below.spaces - 1 : below.spaces, 0, false);
      }
      const start = d, x: { rows: RowText[]; next: Even } = pineapples(below, (r) => (Math.PI * (start + (r + 1) * HIGH)) / ((below!.spaces - 1) / PINEAPPLE_SPACES), CHAIN);
      rows.push(...x.rows.map((y, k) => ({ ...y, ...color, ...(k || !band.note ? {} : { note: band.note }) }))); below = x.next; d += x.rows.length * HIGH; cloth = 0; wide = (Math.PI * d) / below.spaces;
      from.push({ band, first, last: rows.length - 1 });
      continue;
    }
    for (let q = 0; q < band.rows; q++) {
      if (below && done() && !(band.period! > 1)) break;
      const r = rows.length, say = (text: string) => rows.push({ text, ...(band.color ? { color: band.color } : {}), ...(q === 0 && band.note ? { note: band.note } : {}) });
      if (!below) {
        const n = round ? 2 : 3;
        lo = -(n - 1); hi = n - 1;
        const x: { text: string; next: Below | Even } = round ? evenRow(null, line(lo, hi, 1, band, q), 'solid', 1) : frontRow(null, line(lo, hi, 1, band, q), edge, 1);
        say(x.text); below = { half: true, ...x.next }; made(n, clothOf(band, q), false);
        continue;
      }
      // the spaces that take units, and how far the row reaches by itself: one unit more, or between straight edges one less and one more in turn
      const S = round && below.half ? below.spaces - 2 : below.spaces, grow = round && below.half ? -1 : 1, twice: number[] = [];
      // the wing at which this row starts
      if (!round && r % 6 < 4) twice.push(0);
      // where a band begins, in every fourth row of one without a figure, and in every row near the start: as many more as the
      // shape has gained since
      // … but not in a row of figures, which would then not repeat: the row before them takes theirs too (once the piece is so deep that
      // this is no more than two fifths of what it has)
      const period = Math.max(1, band.period ?? 1), then = bands[(b + 1) % bands.length], ahead = period === 1 && q + 4 >= band.rows && (then.period ?? 1) > 1 && then.rows * HIGH < 0.4 * d ? then.rows : 0, feeds = r >= 6 && period === 1 && q % 4 === 0;
      if (r < 6 || feeds || (q === 0 && !fed)) {
        // (as many as the middle of the stretch until the next such row needs: too few and the rows draw the start together)
        const on = r < 6 ? 1 : 0.5 * (period === 1 ? Math.min(4, band.rows - q) + ahead : band.rows), c = clothOf(band, q), H = rise(c, !!band.net) + sag(c, 4);
        const lack = round ? Math.round((EASE * Math.PI * (d + on * H)) / unitWidth(c, !!band.net) - (below.half ? S + 1 : S)) : Math.round(owed + ((S + 1) * on * H) / (R0 + d)), room = S - twice.length;
        // (in a crescent the first unit of a row is told by itself, doubled or not; the count begins after it)
        const places = round ? spread(Math.max(0, Math.min(lack, room)), room) : parted(Math.max(0, Math.min(lack, room - 1)), room - 1 + twice.length, 1);
        twice.push(...places);
        if (!round) owed -= places.length;
      }
      if (feeds || period > 1) fed = feeds && ahead > 0;
      const n = S + twice.length, side = r % 2 ? -1 : 1;
      if (q === 0 || twice.some((s) => s || round)) { lo = -(n - 1); hi = n - 1; } else { lo -= grow; hi += grow; if (twice.length) { if (side > 0) lo -= 2; else hi += 2; } }
      if (band.net) { const x: { text: string; next: Below | Even } = round ? evenNet(below, twice) : frontNet(below, edge, twice); say(x.text); below = { half: true, ...x.next }; made(below.half ? below.spaces - 1 : below.spaces, 0, true); continue; }
      const cells = line(lo, hi, side as 1 | -1, band, q);
      const x: { text: string; next: Below | Even } = round ? evenRow(below, cells, band.fill!(q, hi + 2), period, twice) : frontRow(below, cells, edge, period, twice);
      say(x.text); below = { half: true, ...x.next }; made(below.half ? below.spaces - 1 : below.spaces, clothOf(band, q), false);
    }
    if (rows.length > first) from.push({ band, first, last: rows.length - 1 });
  }
  return { rows, below: { spaces: below.spaces }, from };

  /** The share of cloth among the units of row q of a band. */
  function clothOf(band: Band, q: number): number { if (band.net || !band.fill) return 0; const m = 2 * Math.max(1, band.period ?? 1); let s = 0; for (let x = q % 2; x < q % 2 + 2 * m; x += 2) if (band.fill(q, x) === 'solid') s++; return s / m; }
}
