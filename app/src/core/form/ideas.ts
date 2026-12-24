/**
 * What the lace on a form carries through. Ideas of the balls are taken over as they are (core/ball/ideas.ts); the others were drawn for
 * these forms. Every one is an original combination of plain technique. An idea fills the form from where the lace begins to its foot;
 * the edge that follows is edges.ts.
 */
import type { Build } from '../ball/build';
import { block, Chart, span, type Line, type RowAt } from '../ball/chart';
import { drafts as ballDrafts, type Draft } from '../ball/ideas';
import { misfit } from '../ball/model';
import { dyed } from '../ball/ink';
import { BallError, type BallDesign, type Ink } from '../ball/types';
import { both, ch, chs, each, inRing, inSp, inSt, of, PUFF, range, skSt, st, tidy, weave, type Edge as Side, type Sides } from '../ball/weave';
import type { Op } from '../generate/types';
import { paramSetById } from '../params';
import { roundKey, type FormBuild } from './build';
import type { FormDesign, FormIdea } from './types';

/** How an idea is worked: where the lace begins is a ring, or the first round of a sleeve is there already. */
export interface Where { sleeve: boolean; /** what is on the design's mind beside the idea */ design: FormDesign }

const OVER: readonly FormIdea[] = ['star', 'leaves', 'fans', 'scales', 'puffs', 'wheel', 'pineapple', 'swirl', 'berries'];

export const fromBalls = (idea: FormIdea): boolean => OVER.includes(idea);

/** Uprights stand at least so many stitches apart where a new one comes in between. */
const ALONE = 3.2;
const spoke: Line = { x: 0, at: () => [0] };
const post = (x: number, room: number, bead?: Line['bead']): Line => ({ x, at: (r) => (r.room >= room ? [0] : []), ...(bead ? { bead } : {}) });
/** Uprights wherever there is room for one more between two: the net behind every figure. `gap`: stitches between two of them. */
const net = (gap: number, bead?: Line['bead']): Line[] => [{ ...spoke, ...(bead ? { bead } : {}) }, ...[2, 4, 8].flatMap((n) => range(0, n - 1).filter((k) => k % 2 === 1).map((k) => post(k / n, n * gap, bead)))];
/** How far down the form: 0 where the lace begins, 1 at the foot. */
const down = (r: RowAt) => 2 * r.lat;

type Low = 'dc' | 'hdc' | 'sc';
/** A close round: a stitch in every stitch, and as many in the loops as make it just as wide as the form is there. It is held at the foot, or holds a belt, and does not give. */
function close(b: Build, t: Low = 'dc') {
  const s = b.tier.spots, w = b.g.params.stitches[t].width, arc = b.arc(b.s + b.g.params.stitches[t].height), sp = s.flatMap((x, i) => (x.e.kind === 'sp' ? [i] : [])), own = s.length - sp.length, all = sp.reduce((n, i) => n + s[i].w, 0);
  if (!sp.length) { b.put([each(t, own)]); return; }
  // the same in every loop where that comes near enough; else shared out evenly round the repeat, by how long the loops are
  const need = (((b as FormBuild).hem ?? 1.03) * arc) / w - own, just = sp.map((i) => (need * s[i].w) / all), alike = just.map((n) => Math.max(1, Math.round(n)));
  let best = alike;
  if (Math.abs(alike.reduce((n, x) => n + x, 0) - need) > 0.02 * (need + own)) { let at = 0, done = 0; best = just.map((n) => { at += n; const m = Math.max(1, Math.round(at - 1e-9) - done); done += m; return m; }); }
  b.put(tidy(s.map((x, i): Op => (x.e.kind === 'sp' ? inSp(x.e.len, st(t, best[sp.indexOf(i)])) : each(t, 1)))));
}

interface Fill { ease?: number; clear?: number; sharp?: boolean; talls?: number; sleeve: boolean; /** the close round at the end */ hem?: Low; }
/** Rounds of dc from where the lace begins to the foot, and a close round for a hem. */
function fill(b: Build, lines: readonly Line[], o: Fill): Chart {
  const c = new Chart(b, lines, o.ease, o.clear, o.sharp), h = b.g.params.stitches, hem = h[o.hem ?? 'dc'].height;
  if (o.sleeve) c.over(); else c.start(ringOf(b));
  for (let k = 0, t = o.talls ?? 0; k < 80; k++) {
    const left = b.left - hem;
    if (left < 0.6 * h.dc.height) break;
    // (tr here and there make up for a length that dc do not divide)
    const tall = t > 0 && down({ lat: b.lat() } as RowAt) > 0.3; if (tall) t--;
    c.next(tall ? 'tr' : 'dc');
  }
  close(b, o.hem);
  return c;
}
/** Stitches of the first round: tr where dc in the ring would have to stand further apart than they are wide, but leave no room for a chain. */
const ringOf = (b: Build): 'dc' | 'tr' => { const n = b.arc(b.g.params.stitches.dc.height) / b.g.params.stitches.dc.width; return n > 1.15 && n < 1.55 ? 'tr' : 'dc'; };
const eases = [1.03, 1.08];
/** Rounds of tr here and there, and a hem of lower stitches, to come out at the foot of the form. */
const lengths: readonly { talls: number; hem: Low }[] = [0, 1, 2].flatMap((talls) => (['dc', 'hdc', 'sc'] as const).map((hem) => ({ talls, hem })));

/* ------------------------------------------------------------------ boughs */

/**
 * Rows of fans like the boughs of a fir, each fan on the sc between two of the row above. Where the form has grown wide enough, the fans
 * of one row are caught down in two places each, and from then on there are twice as many. `form` 1: rows take turns in two colours.
 */
const boughs = (d: FormDesign, w: Where): Draft[] => [22, 25, 28].flatMap((wide) => [1.04, 1.1, 1.16].flatMap((ease) => [2.5, 4.5].map((until): Draft => ({ make: (b_) => {
  const b = b_ as FormBuild;
  if (!w.sleeve) b.centre(1);
  let m = 0, low = false;
  for (let k = 0; k < 60 && b.left > until; k++) {
    const s = b.tier.spots, dc = b.arc(b.s + 4.5);
    if (!m) {
      // one stitch to a repeat: a fan beside an sc needs two
      const n = s.filter((x) => x.e.kind === 'st').length;
      if (n < 2) { b.best([1, 2, 3], (q) => [inSt(st('dc', q))], 1.05); continue; }
      const mid = Math.floor(n / 2);
      b.best([1, 2, 3, 5, 7].flatMap((f) => [0, 1, 2].map((a) => [f, a] as const)), ([f, a]) => [inSt(st('sc')), ...(a ? [ch(a)] : []), ...(mid > 1 ? [skSt(mid - 1)] : []), inSt(st('dc', f)), ...(a ? [ch(a)] : []), ...(n - mid > 1 ? [skSt(n - mid - 1)] : [])], ease, 0.6); m = 1; continue;
    }
    // the row below: an sc and a fan, m times
    const fans: number[] = []; let run = 0; for (const x of s) if (x.e.kind === 'st' && x.e.type !== 'sc') run++; else if (run && x.e.kind === 'st') { fans.push(run); run = 0; } if (run) fans.push(run);
    const f0 = fans[0], split = !low && dc / m > wide && f0 >= 7 && f0 % 2 === 1, tried: Op[][] = [], extra: number[] = [];
    for (const f of [1, 3, 5, 7, 9]) for (const a of [0, 1, 2, 3]) for (const open of f >= 5 ? [false, true] : [false]) {
      const fan = open ? range(1, f).flatMap((i) => (i > 1 ? [chs(1), st('dc')] : [st('dc')])) : [st(f > 7 ? 'tr' : 'dc', f)], link = a ? [ch(a)] : [], h = (f0 - 1) / 2;
      const two = split ? [skSt(1), inSt(st('sc')), ...link, ...(h > 2 ? [skSt(h - 2)] : []), inSt(...fan), ...link, ...(h > 2 ? [skSt(h - 2)] : []), inSt(st('sc')), ...link, skSt(1)] : [...(h ? [skSt(h)] : []), inSt(st('sc')), ...link, ...(h ? [skSt(h)] : [])];
      tried.push(range(1, m).flatMap(() => (s[0].e.kind === 'st' && s[0].e.type === 'sc' ? [inSt(...fan), ...link, ...two] : [...two, inSt(...fan), ...link]))); extra.push(0.02 * a + (f === 1 ? 0.2 : 0) + (open ? 0.03 : 0) + (split && f > 5 ? 0.3 : 0));
    }
    // (fans side by side without a chain between them do not give: a twentieth too wide is as much as they take)
    b.least(tried, (t) => misfit(t, ease) + 4 * t.crowd + 12 * Math.max(0, t.spots.reduce((s, x) => s + (x.e.kind === 'st' ? x.w : 0), 0) / t.arc - 1.05), (q) => extra[q] + (b.avoid.has(roundKey(b.rounds.length, tidy(tried[q]))) ? 0.4 : 0));
    if (split) { m *= 2; low = true; }
  }
  if (d.second) b.tint((k) => k > 2 && k % 3 === 0);
} }))));

/* ------------------------------------------------------------------ petals */

/** A flower whose petals hang from the top; or two rounds of petals, the second between the first. */
const petals = (d: FormDesign, w: Where): Draft[] => [0.62, 0.7, 0.78].flatMap((most) => eases.flatMap((ease) => lengths.map((t): Draft => ({ make: (b) => {
  const petal = (l: number, room: number, top: number, wide: number, tip: number) => (l < top || l > tip ? 0 : room * most * Math.min(1, 0.35 + (0.65 * (l - top)) / (wide - top), (tip - l) / (tip - wide)));
  const one = (r: RowAt) => { const n = petal(down(r), r.room, -0.2, d.form === 1 ? 0.36 : 0.5, d.form === 1 ? 0.62 : 0.86); return n < 1 ? [0] : span(n); };
  const two = (r: RowAt) => { const n = petal(down(r), r.room, 0.36, 0.7, 0.96); return n < 1 ? (r.room > 2 * ALONE ? [0] : []) : span(n); };
  fill(b, [{ x: 0, at: one }, ...(d.form === 1 ? [{ x: 0.5, at: two }] : [post(0.5, 2 * ALONE)]), post(0.25, 13), post(0.75, 13)], { ease, ...t, sleeve: w.sleeve });
} }))));

/* ------------------------------------------------------------------ web and garland */

/** Uprights and threads across; `form` 1: with puffs on them like dew. */
const web = (d: FormDesign, w: Where): Draft[] => [3.4, 4.2, 5].flatMap((gap) => eases.flatMap((ease) => lengths.map((t): Draft => ({ cost: 0.1 * Math.abs(gap - 4.2), make: (b) => {
  const bead = d.form ? (r: RowAt) => r.k % 3 === 2 && down(r) > 0.12 && down(r) < 0.95 : undefined;
  fill(b, net(gap, bead), { ease, ...t, sleeve: w.sleeve });
  if (d.second) b.tint((k) => b.rounds[k].ops.some(puffy));
} }))));
const puffy = (o: Op) => o.k === 'into' && o.items.some((x) => x.k === 'st' && x.s.t === 'puff');

/** A close net with garlands of puffs round it, one below the other. */
const garland = (d: FormDesign, w: Where): Draft[] => [2.1, 2.4, 2.8].flatMap((gap) => [4, 5].flatMap((every) => eases.flatMap((ease) => lengths.map((t): Draft => ({ cost: 0.05 * Math.abs(every - 4), make: (b) => {
  fill(b, net(gap, (r) => r.k % every === every - 1 && down(r) < 0.93), { ease, ...t, sleeve: w.sleeve, clear: 0 });
  if (d.second) b.tint((k) => b.rounds[k].ops.some(puffy));
} })))));

/* ------------------------------------------------------------------ diamonds, chequers */

/** Solid diamonds in rows, each row over the gaps of the one before. */
const diamonds = (d: FormDesign, w: Where): Draft[] => range(2, 9).flatMap((rows) => [0.68, 0.8].flatMap((share) => eases.flatMap((ease) => lengths.map((t): Draft => ({ make: (b) => {
  const step = 1 / rows, high = 2 * step * b.end, wide = share * b.arc(0.6 * b.end);
  if (high < 21 || high / wide > 2 || high / wide < 0.95) throw new BallError('No diamonds fit here.');
  const row = (q: 0 | 1) => (l: number) => { let most = 0; for (let k = 1 - q; k <= rows; k += 2) most = Math.max(most, 1 - Math.abs(l - k * step) / step); return most * share; };
  const at = (q: 0 | 1) => (r: RowAt) => { const n = row(q)(down(r)) * r.room; return n < 1 ? (r.room > 2 * ALONE || !q ? [0] : []) : span(n); };
  fill(b, [{ x: 0, at: at(0) }, { x: 0.5, at: at(1) }, ...(d.form ? [post(0.25, 14), post(0.75, 14)] : [])], { ease, ...t, sleeve: w.sleeve });
} })))));

/** Blocks and holes like a chessboard. */
const chequers = (_d: FormDesign, w: Where): Draft[] => range(3, 12).flatMap((rows) => [0.46, 0.5].flatMap((share) => eases.flatMap((ease) => lengths.map((t): Draft => ({ make: (b) => {
  const high = b.end / rows, wide = share * b.arc(0.6 * b.end);
  if (high < 8.5 || high / wide > 1.4 || high / wide < 0.7) throw new BallError('No chequers fit here.');
  const band = (r: RowAt) => Math.min(rows - 1, Math.floor(down(r) * rows - 0.15)), square = (r: RowAt) => { const n = share * r.room; return n < 2 ? [0] : span(n + 0.4); };
  fill(b, [{ x: 0, at: (r) => (band(r) % 2 ? [0] : square(r)) }, { x: 0.5, at: (r) => (r.room < 2 * ALONE ? [] : band(r) % 2 ? square(r) : [0]) }], { ease, ...t, sleeve: w.sleeve, sharp: false });
} })))));

/* ------------------------------------------------------------------ belt */

type Rows = readonly string[];
/** Pictures: one place is a stitch wide and a round high, so about half as wide as high; the top row is worked first. */
const HOUSE: Rows = ['      x      ', '    xxxxx    ', '  xxxxxxxxx  ', 'xxxxxxxxxxxxx', 'xxxxxxxxxxxxx', 'xx   xxx   xx', 'xx   xxx   xx', 'xxxxxxxxxxxxx', 'xxxxx   xxxxx', 'xxxxx   xxxxx'];
const FIR: Rows = ['    x    ', '   xxx   ', '  xxxxx  ', '   xxx   ', '  xxxxx  ', ' xxxxxxx ', '  xxxxx  ', ' xxxxxxx ', 'xxxxxxxxx', '    x    '];
const STAR: Rows = ['      x      ', '     xxx     ', '     xxx     ', 'xxxxxxxxxxxxx', '  xxxxxxxxx  ', '   xxxxxxx   ', '  xxxxxxxxx  ', '  xxx   xxx  ', ' xx       xx '];
const TULIP: Rows = [' x   x   x ', 'xxx xxx xxx', 'xxxxxxxxxxx', ' xxxxxxxxx ', '   xxxxx   ', '     x     ', 'xx   x   xx', ' xxx x xxx ', '   xxxxx   ', '     x     '];
export const PICTURES = { house: HOUSE, fir: FIR, star: STAR, tulip: TULIP } as const;
const columns = (row: string): number[] => { const h = (row.length - 1) / 2; return [...row].flatMap((x, i) => (x === 'x' ? [Math.round(i - h)] : [])); };

/** Pictures in a belt between two close rounds, nets above and below. `form` 0: a house and a fir by turns; 1: stars; 2: tulips. */
const belt = (d: FormDesign, w: Where): Draft[] => {
  const set: { p: Rows; x: number }[] = d.form === 1 ? [{ p: STAR, x: 0.5 }] : d.form === 2 ? [{ p: TULIP, x: 0.5 }] : [{ p: HOUSE, x: 0.33 }, { p: FIR, x: 0.8 }], high = Math.max(...set.map((s) => s.p.length));
  return range(1, 12).flatMap((before) => [0, 1].flatMap((air) => eases.flatMap((ease) => (['dc', 'hdc', 'sc'] as const).map((hem): Draft => ({ make: (b) => {
    const h = b.g.params.stitches.dc, rows = Math.round(b.left / h.height), after = rows - before - high - air - 1;
    if (after < 1 || Math.abs(after - before) > 2) throw new BallError('No belt fits here.');
    const from = before + 1 + air, gap = 3.6;
    const picture = (s: { p: Rows; x: number }): Line => ({ x: s.x, at: (r) => { const q = r.k - from - (high - s.p.length); return q >= 0 && q < s.p.length ? columns(s.p[q]) : []; } });
    // above and below the belt a net of its own, close enough to carry the edges
    const beyond = (r: RowAt) => r.k < from || r.k > rows - after;
    const c = new Chart(b, [spoke, ...set.map(picture), ...net(gap).slice(1).map((q): Line => ({ ...q, at: (r) => (beyond(r) ? q.at(r) : []) }))], ease, 3.6, false, true);
    if (w.sleeve) c.over(); else c.start(ringOf(b));
    for (let k = 1; k <= rows; k++) if (k === before || k === rows - after || k === rows) { close(b, k === rows ? hem : 'dc'); c.over(); } else c.next();
  } })))));
};

/* ------------------------------------------------------------------ arches */

/** Tall windows with pointed arches and a bar in the middle; close work between them. */
const arches = (_d: FormDesign, w: Where): Draft[] => [0.6, 0.68, 0.75].flatMap((most) => [0.12, 0.17].flatMap((top) => eases.flatMap((ease) => lengths.map((t): Draft => ({ make: (b) => {
  const open = (l: number) => (l < top || l > 0.9 ? 0 : most * Math.min(1, Math.sqrt((l - top) / 0.34)));
  const wall = (r: RowAt) => { const o = open(down(r)); return o ? block(Math.max(1, r.room * (1 - o))) : null; };
  const c = new Chart(b, [{ x: 0, at: (r) => wall(r) ?? [0] }, { x: 0.5, at: (r) => (wall(r) ? [0] : []) }, { x: 0.25, at: (r) => (open(down(r)) * r.room > 13 ? [0] : []) }, { x: 0.75, at: (r) => (open(down(r)) * r.room > 13 ? [0] : []) }], ease, 1.5), h = b.g.params.stitches.dc.height;
  if (w.sleeve) c.over(); else c.start(ringOf(b));
  let tr = t.talls;
  for (let k = 0; k < 60 && b.left > 0.6 * h; k++) {
    const l = (b.s + h / 2) / b.end;
    if (l < top || l > 0.9) { close(b, b.left < 1.7 * h ? t.hem : 'dc'); c.over(); continue; }
    c.next(tr-- > 0 ? 'tr' : 'dc');
  }
} })))));

/* ------------------------------------------------------------------ twist */

const EDGES: readonly Side[] = [-2, -1, 0, 1, 2, 'widen'], sizeOf = (e: Side) => (e === 'widen' ? 1 : e);
const MOVES: readonly { sides: Sides; by: number }[] = EDGES.flatMap((start) => EDGES.map((end) => ({ sides: { start, end }, by: (sizeOf(end) - sizeOf(start)) / 2 }))).filter((m) => Math.abs(sizeOf(m.sides.start) + sizeOf(m.sides.end)) <= 2 && !(m.sides.start === 'widen' && m.sides.end !== 'widen' && m.sides.end !== 0));
/** Close bands that wind round and round, a line of holes between them; in two colours the bands take turns. */
const twist = (d: FormDesign): Draft[] => [1.02, 1.05, 1.08].flatMap((ease) => [1, 1.5, 2].flatMap((lean) => (['dc', 'hdc', 'sc'] as const).map((hem): Draft => ({ cost: 0.2 * Math.abs(lean - 1.5), make: (b) => {
  const until = b.g.params.stitches[hem].height + 2.3;
  const bands = d.second ? 2 : 1, dye = (ops: readonly Op[], from: Ink): Op[] => { if (!d.second) return [...ops]; let ink = from; return ops.flatMap((o): Op[] => (o.k === 'into' && o.items.length > 2 ? [{ ...o, items: [o.items[0]] }, ch((o.items[1] as { n: number }).n), { k: 'into', place: { to: 'same' }, items: [o.items[2]] }] : [o])).map((o) => { const p = dyed(o, ink); if (o.k === 'ch') ink = ink === 'A' ? 'B' : 'A'; return p; }); };
  b.put(dye(range(1, bands).flatMap(() => [inRing(st('dc')), ch(1)]), 'A'));
  let ink: Ink = 'A';
  for (let k = 1; k < 80 && b.left > until; k++) {
    const tried: Op[][] = [], extra: number[] = [], from: Ink[] = [], n = b.blocks[0];
    for (const m of MOVES) for (const c of [1, 2, 3]) {
      let ops: Op[]; try { ops = weave(b.tier, { blocks: range(1, bands).map(() => m.sides), net: 'hold', loop: c, side: c }); } catch { continue; }
      if (ops.every((o) => o.k === 'skipSt' || o.k === 'skipSp')) continue;
      const i = begins(b, ops, ink, sizeOf(m.sides.end) > 0); from.push(i); tried.push(dye(ops, i)); extra.push(0.12 * Math.abs(m.by - Math.min(lean, 0.5 + n / 3)) + 0.03 * Math.abs(c - (n < 3 ? 1 : 2)));
    }
    ink = from[b.least(tried, (t) => 4 * misfit(t, ease) + t.crowd, (q) => extra[q])];
  }
  close(b, hem);
} }))));
/** The colour the next round begins with: that of the band its first stitch belongs to. */
function begins(b: Build, ops: readonly Op[], ink: Ink, on: boolean): Ink {
  const other = (x: Ink): Ink => (x === 'A' ? 'B' : 'A'), at = ops.findIndex((o) => o.k !== 'skipSt' && o.k !== 'skipSp'), first = ops[at], loop = first.k === 'into' && first.place.to === 'sp';
  let left = ops.slice(0, at).reduce((n, o) => n + (o.k === 'skipSt' ? o.n : 0), 0);
  for (const x of b.tier.spots) { if (x.e.kind === 'st') { if (!left && !loop) return ink; left--; } else { if (loop && left <= 0) return on ? ink : other(ink); ink = other(ink); } }
  return ink;
}

/* ------------------------------------------------------------------ tiers */

/** A plain net with a close round every few rounds; from the free front loops of those a flounce hangs (`flounce` in plan.ts), and one from the hem. */
const tiers = (_d: FormDesign, w: Where): Draft[] => [2.6, 3].flatMap((gap) => [4, 5].flatMap((every) => [1, 2, 3].flatMap((first) => eases.flatMap((ease) => lengths.map((t): Draft => ({ cost: 0.1 * Math.abs(every - 4), make: (b) => {
  const c = new Chart(b, net(gap), ease, 0), h = b.g.params.stitches, hem = h[t.hem].height, on = b as FormBuild; let tall = t.talls;
  if (w.sleeve) c.over(); else c.start(ringOf(b));
  for (let k = 0; k < 60 && b.left - hem > 0.6 * h.dc.height; k++) {
    if (k >= first + 2 && (k - first - 2) % (every + 1) === 0 && b.left - hem > (every - 1) * h.dc.height) { hoopOf(b, 3); c.over(); on.tiers.push(b.rounds.length); continue; }
    c.next(tall > 0 && down({ lat: b.lat() } as RowAt) > 0.3 ? (tall--, 'tr') : 'dc');
  }
  hoopOf(b, 3, t.hem);
} }))))));
/** A close round whose stitches in a repeat divide by `by`. */
function hoopOf(b: Build, by: number, t: Low = 'sc') {
  const s = b.tier.spots, sp = s.flatMap((x, i) => (x.e.kind === 'sp' ? [i] : [])), own = s.length - sp.length, all = sp.reduce((n, i) => n + s[i].w, 0), n = by * Math.max(1, Math.ceil(own / by), Math.round((1.03 * b.arc(b.s + b.g.params.stitches[t].height)) / b.g.params.stitches[t].width / by)) - own;
  if (n < sp.length) throw new BallError('No close round fits here.');
  let at = 0, done = 0; const best = sp.map((i) => { at += (n * s[i].w) / all; const m = Math.max(1, Math.round(at - 1e-9) - done); done += m; return m; });
  if (done !== n) throw new BallError('No close round fits here.');
  b.put(tidy(s.map((x, i): Op => (x.e.kind === 'sp' ? inSp(x.e.len, st(t, best[sp.indexOf(i)])) : each(t, 1)))));
}

/* ------------------------------------------------------------------ ropes, ribs */

/** Ropes of puffs that wind over bare chains. */
const ropes = (d: FormDesign): Draft[] => [1.03, 1.08, 1.14].flatMap((ease) => (['dc', 'hdc', 'sc'] as const).map((hem): Draft => ({ make: (b) => {
  const until = b.g.params.stitches[hem].height + 1.7;
  const w = b.g.params.stitches.puff.width;
  b.centre(1); b.best([1, 2, 3], (c) => [inSt(of(PUFF)), ch(c)], ease, 0.6);
  for (let k = 0; k < 80 && b.left > until; k++) {
    const L = b.tier.spots.flatMap((x) => (x.e.kind === 'sp' ? [x.e.len] : [])), n = b.tier.spots.length - L.length, room = b.arc(b.s + 3.4), want = d.form === 1 ? 1 : room > 3 * w ? 2 : 1;
    // one puff on in the loop before it, those behind it left: the rope moves along by one place a round
    b.best(range(1, 13), (c) => (want > n ? [inSt(of(PUFF)), chs1(1), inSp(L[0], of(PUFF)), ch(c)] : [...(n > 1 ? [skSt(1), ...range(2, n).flatMap(() => [inSt(of(PUFF)), chs1(1)])] : [skSt(1)]), inSp(L[L.length - 1], of(PUFF)), ch(c)]), ease, 0.6);
  }
  close(b, hem);
} })));
const chs1 = (n: number): Op => ch(n);

/** Ribs, broad at the wide end and thin towards the tip, with drops on the threads between them. */
const ribs = (d: FormDesign, w: Where): Draft[] => [0.4, 0.5].flatMap((share) => [3, 4].flatMap((every) => eases.flatMap((ease) => lengths.map((t): Draft => ({ make: (b) => {
  fill(b, [{ x: 0, at: (r) => span(Math.max(1, share * r.room)) }, { x: 0.5, at: (r) => (r.room > 2 * ALONE ? [0] : []), bead: (r) => r.k % every === 1 }], { ease, ...t, sleeve: w.sleeve, clear: 0 });
  if (d.second) b.tint(() => false);
} })))));

/** The idea worked out on a form, in all the ways that could fit. */
export function draftsOn(d: FormDesign, w: Where, end: number): Draft[] {
  if (OVER.includes(d.idea)) {
    // as on the half of a ball that is as far from pole to equator
    const as: BallDesign = { title: d.title, threadId: d.threadId, diameterCm: (1.04 * end) / (2.5 * Math.PI), order: d.order, construction: 'halves', idea: d.idea as BallDesign['idea'], ...(d.form ? { form: d.form } : {}), color: d.color, ...(d.second ? { second: d.second } : {}) };
    return ballDrafts(as);
  }
  switch (d.idea) {
    case 'boughs': return boughs(d, w);
    case 'petals': return petals(d, w);
    case 'web': return web(d, w);
    case 'garland': return garland(d, w);
    case 'diamonds': return diamonds(d, w);
    case 'chequers': return chequers(d, w);
    case 'belt': return belt(d, w);
    case 'arches': return arches(d, w);
    case 'tiers': return tiers(d, w);
    case 'twist': return twist(d);
    case 'ropes': return ropes(d);
    case 'ribs': return ribs(d, w);
    default: return [];
  }
}
export { both, each, paramSetById };
