/**
 * The second set of ideas, first part: figures on a web (chart.ts). A web of thin spokes, flowers and diamonds set in it, pictures in
 * a belt, firs, ribs with drops, a chessboard. Every form and every picture was drawn for this designer.
 */
import { paramSetById } from '../params';
import { Build, range } from './build';
import { block, Chart, span, type Line, type RowAt } from './chart';
import type { Draft } from './ideas';
import { BallError, type BallDesign } from './types';

/** Uprights stand at least so many stitches apart where a new one comes in between. */
const ALONE = 3.2;
/** A repeat so many stitches wide has loops of more than nine chains between two uprights: then there are four. */
const FAR = 14.4;
/** An upright that is there wherever a repeat is at least so many stitches wide. */
const post = (x: number, room: number, bead?: Line['bead']): Line => ({ x, at: (r) => (r.room >= room ? [0] : []), ...(bead ? { bead } : {}) });
const spoke: Line = { x: 0, at: () => [0] };

interface Whole { ease?: number; clear?: number; sharp?: boolean; /** rounds of tr near the end, to come out at the size wanted */ talls: number }
/** A whole ball in rounds of dc, one after another until the other pole. */
function whole(b: Build, lines: readonly Line[], o: Whole): Chart {
  const c = new Chart(b, lines, o.ease, o.clear, o.sharp);
  c.start('tr');
  for (let k = 0, t = o.talls; k < 60 && c.left > 6.4; k++) { const tall = t > 0 && c.left < 0.25 * b.end; if (tall) t--; c.next(tall ? 'tr' : 'dc'); }
  c.shut();
  return c;
}

/* ------------------------------------------------------------------ web */

/** Thin spokes from pole to pole and straight threads between them, like a spider's web; or with puffs on the spokes, like dew. */
export function web(d: BallDesign): Draft[] {
  const out: Draft[] = [], dew = d.form === 1;
  for (const ease of [1.04, 1.1, 1.16]) for (const talls of [0, 1, 2]) for (const room of [ALONE, 4, 5]) for (const every of dew ? [2, 3] : [0]) out.push({ cost: every === 2 ? 1 : 0, make: (b) => {
    // where the spokes would stand more than nine chains apart, others come in between
    const { dc, ch } = b.g.params.stitches, third = 2 * ((9.4 * ch.width) / ease / dc.width + 1), bead = every ? (r: RowAt) => r.k % every === 0 && r.lat > 0.1 && r.lat < 0.9 : undefined;
    whole(b, [{ ...spoke, ...(bead ? { bead } : {}) }, post(0.5, 2 * room, bead), post(0.25, third, bead), post(0.75, third, bead)], { ease, talls });
    if (d.second) b.tint((k) => b.rounds[k].ops.some((o) => o.k === 'into' && o.items.some((x) => x.k === 'st' && x.s.t === 'puff')));
  } });
  return out;
}

/* ------------------------------------------------------------------ lotus */

/** Two flowers, one from each pole. Their petals reach past the middle and stand between one another. */
export function lotus(d: BallDesign): Draft[] {
  const out: Draft[] = [], slim = d.form === 1;
  for (const most of slim ? [0.5, 0.58] : [0.72, 0.8]) for (const tip of slim ? [0.72, 0.78] : [0.62, 0.65, 0.7]) for (const talls of [0, 1, 2]) for (const ease of [1.04, 1.1]) out.push({ make: (b) => {
    // widest a third of the way down, then to a point; the other flower's tips begin where the first petals are widest
    const petal = (l: number, room: number) => (l > tip ? 1 : room * most * Math.min(0.55 + 1.5 * l, (tip - l) / (tip - 0.3)));
    whole(b, [{ x: 0, at: (r) => span(petal(r.lat, r.room)) }, { x: 0.5, at: (r) => (r.lat < 0.28 || r.room < 2 * ALONE ? [] : span(petal(1 - r.lat, r.room))) }], { ease, talls });
  } });
  return out;
}

/* ------------------------------------------------------------------ argyle */

/** Solid diamonds in rows, each row over the gaps of the one before. */
export function argyle(d: BallDesign): Draft[] {
  const out: Draft[] = [], close = d.form === 1;
  for (const rows of range(4, 10)) for (const share of close ? [0.76, 0.82] : [0.6, 0.66]) for (const talls of [0, 1, 2]) for (const ease of [1.04, 1.1]) out.push({ cost: 0.06 * Math.abs(rows - 1.1 * d.order), make: (b) => {
    const step = 1 / rows;
    if (step * b.end < 15) throw new BallError('No diamonds fit here.');
    const row = (q: 0 | 1) => (l: number) => { let most = 0; for (let k = q; k <= rows; k += 2) most = Math.max(most, 1 - Math.abs(l - k * step) / step); return most * share; };
    whole(b, [{ x: 0, at: (r) => span(row(0)(r.lat) * r.room) }, { x: 0.5, at: (r) => (r.room < 2 * ALONE ? [] : span(row(1)(r.lat) * r.room)) }], { ease, talls });
  } });
  return out;
}

/* ------------------------------------------------------------------ chequers */

/** Blocks and holes like a chessboard: every few rounds they change places. */
export function chequers(_d: BallDesign): Draft[] {
  const out: Draft[] = [];
  for (const rows of range(5, 12)) for (const talls of [0, 1, 2]) for (const share of [0.44, 0.5]) for (const ease of [1.04, 1.1]) out.push({ make: (b) => {
    // (as high as wide at the equator, a little more is allowed; some come out at the limit exactly, and count as inside)
    const high = b.end / rows, wide = share * b.arc(b.end / 2), hair = 1e-9;
    if (high < 8 - hair || high / wide > 1.35 + hair || high / wide < 0.75 - hair) throw new BallError('No chequers fit here.');
    const band = (r: RowAt) => Math.min(rows - 1, Math.floor(r.lat * rows + 1e-9)), square = (r: RowAt) => { const n = share * r.room; return n < 2 ? [0] : span(n + 0.5); };
    whole(b, [{ x: 0, at: (r) => (band(r) % 2 === 0 ? square(r) : [0]) }, { x: 0.5, at: (r) => (r.room < 2 * ALONE ? [] : band(r) % 2 ? square(r) : [0]) }], { ease, talls, sharp: false });
  } });
  return out;
}

/* ------------------------------------------------------------------ firs */

/** Firs all round: shells one below the other, wider and wider, each in the middle of the one above; their feet in lines of snow. */
export function firs(d: BallDesign): Draft[] {
  const out: Draft[] = [], { dc } = paramSetById(d.threadId)!.stitches;
  for (const top of [0.12, 0.16, 0.2, 0.24]) for (const high of range(6, 13)) for (const wide of [5, 7, 9]) for (const trunk of [1, 2]) for (const snow of [1, 2]) for (const talls of [0, 1]) for (const ease of [1.04, 1.1]) out.push({
    // (a fir a little more than half as wide as it is high)
    cost: 4 * Math.abs((0.85 * dc.width * wide) / (1.1 * dc.height * high) - 0.5) - 0.1 * wide, make: (b) => {
    if (b.arc(b.end / 2) / b.g.params.stitches.dc.width < wide + (wide < 7 ? 1.7 : 3)) throw new BallError('No firs fit here.');
    // the boughs: 3 dc at the top, `wide` at the foot
    const bough = (q: number) => span(q >= high ? 1 : 3 + ((wide - 3) * q) / (high - 1) + 0.7); let from = -1;
    const c = new Chart(b, [spoke, { x: 0.5, shell: true, at: (r) => { if (from < 0 && r.lat > top) from = r.k; return from < 0 ? (r.room > 2 * ALONE ? [0] : []) : bough(r.k - from); } }, post(0.25, FAR), post(0.75, FAR)], ease);
    c.start('tr');
    for (let k = 1; k < 60 && (from < 0 || k < from + high + trunk); k++) c.next(from >= 0 && k < from + high && bough(k - from).length > 6 ? 'tr' : 'dc');
    const ground = b.rounds.length;
    if (b.lat() < 0.56 || b.lat() > 0.76) throw new BallError('The firs do not stand right.');
    // snow: a close round, an open one, and so on
    for (let k = 0; k < snow; k++) { c.hoop(); if (c.left > 7) c.next(); }
    for (let k = 0, t = talls; k < 30 && c.left > 6.4; k++) { const tall = t > 0; if (tall) t--; c.next(tall ? 'tr' : 'dc'); }
    c.shut();
    if (d.second) b.tint((k) => k < ground);
  } });
  return out;
}

/* ------------------------------------------------------------------ ribs with drops */

/** A close cap that runs out into ribs, long and short, each with a drop at its tip, over a web. */
export function ribsWithDrops(_d: BallDesign): Draft[] {
  const out: Draft[] = [];
  for (const cap of [0.26, 0.3, 0.34]) for (const long of [0.72, 0.78, 0.84]) for (const short of [0.5, 0.56]) for (const talls of [0, 1, 2]) for (const ease of [1.04, 1.1]) out.push({ make: (b) => {
    const at = b.arc(cap * b.end) / b.g.params.stitches.dc.width, rib = (tip: number) => (r: RowAt) => { const n = 0.5 * Math.min(r.room, at) - 0.6; return block(r.lat > tip ? 1 : r.lat < cap ? n : Math.max(1, (n * (tip - r.lat)) / (tip - cap))); };
    // a drop at the tip: the first round below the rib
    const drop = (tip: number) => { let at = -1; return (r: RowAt) => { if (r.lat > tip && at < 0) at = r.k; return r.k === at; }; };
    whole(b, [{ x: 0, at: rib(long), bead: drop(long) }, { x: 0.5, at: (r) => (r.room < ALONE ? [] : rib(short)(r)), bead: drop(short) }], { ease, talls, clear: 0 });
  } });
  return out;
}

/* ------------------------------------------------------------------ belt */

type Rows = readonly string[];
/** The pictures, small and large. One place is a stitch wide and a round high, so about half as wide as high; `x`: a dc, a gap: chains. The top row is worked first. */
const HEART: readonly Rows[] = [
  ['xx xx', 'xxxxx', ' xxx ', '  x  '],
  [' x   x ', 'xxx xxx', 'xxxxxxx', ' xxxxx ', '  xxx  ', '   x   '],
  [' x     x ', 'xxxx xxxx', 'xxxxxxxxx', ' xxxxxxx ', '   xxx   ', '    x    '],
  ['  x     x  ', 'xxxxx xxxxx', 'xxxxxxxxxxx', ' xxxxxxxxx ', '   xxxxx   ', '     x     '],
  ['   x       x   ', ' xxxxx   xxxxx ', 'xxxxxxx xxxxxxx', 'xxxxxxxxxxxxxxx', ' xxxxxxxxxxxxx ', '   xxxxxxxxx   ', '     xxxxx     ', '       x       '],
  ['    x       x    ', '  xxxxx   xxxxx  ', 'xxxxxxxx xxxxxxxx', 'xxxxxxxxxxxxxxxxx', 'xxxxxxxxxxxxxxxxx', '  xxxxxxxxxxxxx  ', '    xxxxxxxxx    ', '      xxxxx      ', '        x        '],
];
const BELL: readonly Rows[] = [
  [' xxx ', ' xxx ', 'xxxxx', '  x  '],
  ['  xxx  ', ' xxxxx ', ' xxxxx ', 'xxxxxxx', '   x   '],
  ['   xxx   ', '  xxxxx  ', '  xxxxx  ', ' xxxxxxx ', 'xxxxxxxxx', '   xxx   '],
  ['    xxx    ', '   xxxxx   ', '  xxxxxxx  ', '  xxxxxxx  ', '  xxxxxxx  ', 'xxxxxxxxxxx', '    xxx    '],
  ['      xxx      ', '    xxxxxxx    ', '   xxxxxxxxx   ', '   xxxxxxxxx   ', '   xxxxxxxxx   ', ' xxxxxxxxxxxxx ', 'xxxxxxxxxxxxxxx', '      xxx      '],
];
const BAUBLE: readonly Rows[] = [
  ['  x  ', ' xxx ', 'xxxxx', ' xxx '],
  ['   x   ', '  xxx  ', ' xxxxx ', 'xxxxxxx', ' xxxxx ', '  xxx  '],
  ['    x    ', '   xxx   ', ' xxxxxxx ', 'xxxxxxxxx', 'xxxxxxxxx', ' xxxxxxx ', '   xxx   '],
  ['     x     ', '    xxx    ', '  xxxxxxx  ', 'xxxxxxxxxxx', 'xxxxxxxxxxx', 'xxxxxxxxxxx', '  xxxxxxx  ', '    xxx    '],
  ['      x      ', '      x      ', '    xxxxx    ', '  xxxxxxxxx  ', 'xxxxxxxxxxxxx', 'xxxxxxxxxxxxx', 'xxxxxxxxxxxxx', '  xxxxxxxxx  ', '    xxxxx    '],
];
export const PICTURES: readonly (readonly Rows[])[] = [HEART, BELL, BAUBLE];
/** The stitches of a row of a picture, counted from its middle. */
const stitchesOf = (row: string): number[] => { const h = (row.length - 1) / 2; return [...row].flatMap((x, i) => (x === 'x' ? [i - h] : [])); };

/** A belt of pictures round the middle, between two hoops; webs to the poles. */
export function belt(d: BallDesign): Draft[] {
  // stitches there are for one repeat round the middle
  const out: Draft[] = [], place = (Math.PI * 10 * d.diameterCm) / 1.04 / d.order / paramSetById(d.threadId)!.stitches.dc.width;
  for (const pic of PICTURES[d.form ?? 0]) for (const before of range(3, 17)) for (const after of range(3, 17)) for (const air of [0, 1]) for (const talls of [0, 1, 2]) for (const ease of [1.04, 1.1]) {
    if (Math.abs(before - after) > 2) continue;
    // a picture that fills about two thirds of its place stands clear of the next one
    out.push({ cost: 0.1 * Math.abs(before - after) + 0.05 * air + 2 * Math.abs(pic[0].length / place - 0.7), make: (b) => {
      const h = b.g.params.stitches, rows = before + after + pic.length + 2 * air + 2, off = ((rows * h.dc.height + talls * (h.tr.height - h.dc.height) + 1.5) / b.end) - 1;
      if (Math.abs(off) > 0.045) throw new BallError('No belt fits here.');
      const room = b.arc(b.end / 2) / h.dc.width, from = before + 1 + air, to = from + pic.length;
      if (room < pic[0].length + 1.8 || room > pic[0].length + 12) throw new BallError('No picture fits here.');
      const c = new Chart(b, [spoke, { x: 0.5, at: (r) => (r.k >= from && r.k < to ? stitchesOf(pic[r.k - from]) : r.room >= 2 * ALONE ? [0] : []) }, post(0.25, FAR), post(0.75, FAR)], ease);
      c.start(talls ? 'tr' : 'dc');
      for (let k = 1; k < rows; k++) if (k === before || k === rows - after) c.hoop(); else c.next(talls > 1 && k === rows - 1 ? 'tr' : 'dc');
      c.shut();
      if (d.second) b.tint((k) => k >= before && k <= rows - after);
    } });
  }
  return out;
}
