/** The ideas a ball can carry through, each worked from the pole out. Every form is an original combination. */
import type { Item, Op } from '../generate/types';
import { paramSetById } from '../params';
import { Build, both, loopCost, range, uneven } from './build';
import { berries, ropes } from './beads';
import { argyle, belt, chequers, firs, lotus, ribsWithDrops, web } from './figures';
import { misfit, nearest, type Tier } from './model';
import { stripes } from './stripes';
import { BallError, type BallDesign } from './types';
import { ch, chs, cluster, each, inRing, inSp, inSt, knob, of, PUFF, shapeOf, skSp, skSt, st, tog, weave, type Block, type Sides } from './weave';

/** One way to work a design out. The plan takes the one that comes nearest the size asked, least `cost` first. */
export interface Draft { /** may give a cost of its own, for what only the finished draft shows */ make: (b: Build) => void | number; cost?: number }

const spots = (b: Build) => b.tier.spots;
const lens = (b: Build) => spots(b).flatMap((x) => (x.e.kind === 'sp' ? [x.e.len] : []));

/* ------------------------------------------------------------------ ends */

/** The last round of a half: loops with an odd number of chains, so that they can be joined in the middle. */
function lastLoops(b: Build, make?: (c: number) => Op[]) {
  // the two halves pull at each other here: the loops need room to hang
  const want = b.ease(1.3), long = [3, 5, 7, 9], made: Op[][] = [];
  if (make) made.push(...long.map(make));
  // where the loops alone would be too tight, the middles of the shells carry some too, or every loop carries two
  else for (const c of long) made.push(anchored(b, c, false), anchored(b, c, true), lens(b).flatMap((l) => [inSp(l, st('sc'), chs(c), st('sc')), ch(c)]));
  b.least(made, (t) => misfit(t, want), (k) => loopCost(make ? long[k] : long[Math.floor(k / 3)], 5));
  if (b.s > b.end * 1.01 || b.s < b.end * 0.8) throw new BallError('The last round is too far from the equator.');
}
/** An sc in every loop, and in stitches of long blocks as far apart as the loops are. */
function anchored(b: Build, c: number, more: boolean): Op[] {
  const t = b.tier, { blocks } = shapeOf(t), wide = b.g.params.stitches.dc.width, long = c * b.g.params.stitches.ch.width;
  if (!(more && blocks.some((n) => n > 2)) && !blocks.some((n) => n * wide > 0.95 * long)) return weave(t, { blocks: blocks.map((): Block => 'cap'), loop: c, side: c });
  const out: Op[] = []; let run = 0;
  const flush = () => {
    const n = Math.max(run * wide > 0.95 * long || (more && run > 2) ? 1 : 0, Math.round((run * wide) / (long / 1.15 + wide)) - 1); let at = 0;
    for (let k = 1; k <= n; k++) { const i = Math.round((k * run) / (n + 1) - 0.5); if (i > at) out.push(skSt(i - at)); out.push(inSt(st('sc')), ch(c)); at = i + 1; }
    if (run > at) out.push(skSt(run - at));
    run = 0;
  };
  for (const x of t.spots) if (x.e.kind === 'st') run++; else { flush(); out.push(inSp(x.e.len, st('sc')), ch(c)); }
  flush();
  return out;
}

/** The last round of a whole ball: the stitches of each repeat taken together, ready to be drawn up. */
function drawUp(b: Build) {
  const n = spots(b).filter((x) => x.e.kind === 'st').length;
  if (n > 4 || b.loops > 1) throw new BallError('The far end does not close.');
  b.put(n === 1 ? lens(b).length ? [each('dc', 1), skSp(lens(b)[0])] : [each('dc', 1)] : [tog('dc', n)]);
  if (Math.abs(b.left - 1.5) > 5) throw new BallError('The rounds do not come out at the far end.');
}

/** Go on with one block and its net along a line of solidity, to the end. */
function flow(b: Build, o: { share: (lat: number) => number; moves: readonly Sides[]; ease: number; loop: number; until?: number }) {
  for (let k = 0; k < 40; k++) {
    if (b.whole ? b.left < 8.5 : b.left < (o.until ?? 7)) return;
    // towards the other pole the loops have to go
    const closing = b.whole && b.left < 32;
    b.toward({
      share: o.share(b.lat(b.s + 4.6)), moves: closing ? [...o.moves, both(-1), { start: -2, end: 0 }, both(0)] : o.moves, want: b.ease(o.ease),
      loop: Math.max(2, Math.min(o.loop, b.arc(b.s + 4) / 4)), ...(closing ? { nets: b.loops > 1 || b.left < 15 ? ['shrink'] as const : ['hold', 'shrink'] as const } : {}),
    });
  }
}

/* ------------------------------------------------------------------ star */

/** A star at the pole: blocks that widen, then run out into points while a net opens between them. */
function starPole(b: Build, most: number) {
  b.centre(2);
  b.plain(both(0), 'hold', 1.05);
  while (b.blocks[0] < most) b.plain(both('widen'), 'hold', 1.05);
  while (b.blocks[0] > 2) b.plain(both(-1), 'grow', b.ease(1.14));
}
/** A block of three dc at x: 0.5 is over the star's points, 0 between them. In a loop, or in the sc if one stands there. */
const begin = (b: Build, x: number) => ({ at: nearest(b.tier, x), n: 3 });
/** Blocks between the star's points. */
function opposite(b: Build, widest: number, tip: number) {
  b.plain('cap', 'grow', b.ease(1.14), begin(b, 0));
  while (b.blocks[0] + 4 <= widest && b.loops > 2) b.plain(both(2), 'grow', b.ease(1.14));
  while (b.blocks[0] > tip) b.plain(both(-1), 'grow', b.ease(1.14));
}
/** Star, blocks between the points round the equator, and the star again, worked from its points to its middle. */
function twoStars(): Draft[] {
  const out: Draft[] = [];
  for (const most of [4, 6, 8]) for (const wide of [7, 11, 15]) for (const tip of [3, 5]) for (const before of [0, 1, 2]) for (const after of [0, 1, 2]) for (const last of [1, 3]) {
    out.push({ cost: 0.1 * (before + after) + 0.15 * Math.abs(before - after), make: (b) => {
      starPole(b, most); b.net(before); opposite(b, wide, tip); b.net(after);
      b.plain('cap', 'grow', b.ease(1.14), begin(b, 0.5));
      while (b.loops > 1) b.plain(both(1), 'grow', b.ease(1.14));
      while (b.blocks[0] > last + 2) b.plain(both(-1), 'hold', 1.05);
      b.plain(both(b.blocks[0] > 3 ? -1 : 0), 'hold', 1.05);
      drawUp(b);
    } });
  }
  return out;
}
function star(d: BallDesign): Draft[] {
  if (d.construction === 'one-piece') return twoStars();
  const out: Draft[] = [];
  for (const most of [4, 6, 8]) for (const wide of [7, 11, 15]) for (const tip of [3, 5, 7, 11]) for (const nets of [0, 1]) for (const between of [0, 1]) for (const ease of [1.12, 1.2, 1.3]) {
    if (tip > wide) continue;
    out.push({ cost: 0.3 * nets + 0.1 * between, make: (b) => { starPole(b, most); b.net(between); opposite(b, wide, tip); b.net(nets, ease); lastLoops(b); } });
  }
  return out;
}

/* ------------------------------------------------------------------ leaves */

const EVEN: readonly Sides[] = [both(-1), both(0), both('widen'), both(1), both(2)];
/** Bands from pole to pole: one block to a repeat, a net between. */
function leaves(d: BallDesign): Draft[] {
  const out: Draft[] = [], whole = d.construction === 'one-piece';
  for (const base of whole ? [0.42, 0.48, 0.54] : [0.44, 0.52]) for (const ease of [1.1, 1.18]) for (const loop of [3, 5]) for (const per of [1, 2]) for (const until of whole ? [0] : [5, 7, 9, 11]) {
    const share = (lat: number) => (d.form === 1 ? base * (0.6 + 0.6 * Math.sin(Math.PI * lat)) : base);
    out.push({ make: (b) => { b.centre(per); b.plain(both(0), 'hold', 1.05); flow(b, { share, moves: EVEN, ease, loop, until }); if (whole) drawUp(b); else lastLoops(b); } });
  }
  return out;
}

/* ------------------------------------------------------------------ swirl */

/** How a leaning band goes on: so many stitches left behind it, so many worked into the loop before it. */
const LEANS: readonly Sides[] = [0, -1, -2, -3].flatMap((start) => [0, 1, 2, 3].map((end) => ({ start, end })));
/** Stitches the middle of a band steps on by in a round. */
const stepOf = (m: Sides) => ((m.end as number) - (m.start as number)) / 2;
/**
 * How well the one band of a repeat leans, round by round, with the pencil: the slope of its middle line against a line from
 * pole to pole (1: 45 degrees), between the first few rounds and the last few.
 */
export function leanOf(rounds: readonly { tier: Tier }[], R: number): { lat: number; slope: number }[] {
  const at = rounds.map(({ tier: t }) => {
    const own = t.spots.filter((x) => x.e.kind === 'st' && x.e.type !== 'sc'); if (!own.length) return null;
    // (the band may run over the start of the repeat)
    const first = own[0].x, x = own.reduce((n, p) => n + p.x + (p.x - first > 0.5 ? -1 : p.x - first < -0.5 ? 1 : 0), 0) / own.length;
    return { x, s: own.reduce((n, p) => n + p.s, 0) / own.length, arc: t.arc };
  });
  return at.flatMap((q, k) => { const p = at[k - 1]; if (!q || !p) return []; const d = q.x - p.x; return [{ lat: (q.s + p.s) / 2 / (Math.PI * R), slope: ((d - Math.round(d)) * (q.arc + p.arc)) / 2 / Math.max(1, q.s - p.s) }]; });
}
/**
 * Bands that step on by about two stitches every round, with more open net than band between them, so that they are seen to
 * slant from one pole to the other. Where the ball gets narrow they get narrower, and still lean.
 */
function swirl(d: BallDesign): Draft[] {
  const out: Draft[] = [], whole = d.construction === 'one-piece', dear = LEANS.map((m) => 0.35 * Math.max(0, 2 - stepOf(m)) + 0.03 * Math.max(0, stepOf(m) - 2));
  for (const share of d.form === 1 ? [0.44, 0.5] : [0.28, 0.34, 0.4]) for (const extra of [false, true]) for (const ease of [1.1, 1.16, 1.22]) for (const loop of [3, 5]) for (const per of [1, 2]) for (const until of whole ? [0] : [5, 7, 9, 11]) {
    out.push({ make: (b) => {
      b.centre(per); b.plain(both(0), 'hold', 1.05);
      if (extra) { b.toward({ share, moves: LEANS, dear, want: 1.05, loop: 3, nets: ['hold'] }); b.plain({ start: -1, end: 0 }, 'grow', 1.1); }
      for (let k = 0; k < 40 && (whole ? b.left >= 8.5 : b.left >= until); k++) {
        const closing = whole && b.left < 32, end = whole && b.left < 14;
        b.toward({
          share, moves: end ? [...LEANS, both(-1), { start: -2, end: 0 }] : LEANS, dear: end ? [...dear, 0.6, 0.3] : dear, want: b.ease(ease),
          loop: Math.max(2, Math.min(loop, b.arc(b.s + 4) / 4)), nets: closing ? (b.loops > 1 || b.left < 15 ? ['shrink', 'hold'] : ['grow', 'hold', 'shrink']) : ['grow'],
        });
      }
      if (whole) drawUp(b); else lastLoops(b);
      // a round where the band stands still is seen
      const lean = leanOf(b.rounds, b.g.R).filter((x) => x.lat > 0.13 && x.lat < (whole ? 0.87 : 0.47));
      return (8 * lean.reduce((n, x) => n + Math.max(0, 0.9 - x.slope) ** 2, 0)) / Math.max(1, lean.length);
    } });
  }
  return out;
}

/* ------------------------------------------------------------------ fans */

/** One round of shells, each worked into the middle of the shell below, with loops between the columns. */
function shell(b: Build, share: number, ease: number, loop: number, mids: readonly number[]) {
  const s = spots(b), k0 = s.findIndex((x) => x.e.kind === 'sp'), mid = s[k0].e as { kind: 'sp'; len: number }, nets = s.slice(2 * k0 + 1), loops = nets.filter((x) => x.e.kind === 'sp').length;
  const want = b.ease(ease), tried: Op[][] = [], extra: number[] = [];
  for (const k of range(1, 7)) for (const m of mids) for (const net of ['grow', 'hold', 'shrink'] as const) for (const c of [0, 1, 2, 3, 5, 7, 9]) {
    // (an even loop has no middle chain for an sc)
    if (c === 0 && (loops > 1 || net !== 'hold') || (c === 2 && (loops > 1 || net === 'grow'))) continue;
    const ops: Op[] = [inSp(mid.len, st('dc', k), chs(m), st('dc', k))], own = k0; let n = 0;
    if (c) {
      ops.push(ch(c));
      for (const x of nets) {
        if (x.e.kind === 'sp') { const edge = n === 0 || n === loops - 1; n++; if (net === 'grow' || (net === 'shrink' && !edge)) ops.push(inSp(x.e.len, st('sc')), ch(c)); else ops.push(skSp(x.e.len)); } else if (net === 'hold') ops.push(inSt(st('sc')), ch(c));
      }
    }
    if (!c) ops.push(skSt(own)); // no loop to go over the rest of the shell below
    tried.push(ops); extra.push((c ? loopCost(c, loop) : 0) + 0.01 * m);
  }
  b.least(tried, (t) => { const solid = t.spots.reduce((x, p) => x + (p.e.kind === 'st' && p.e.type !== 'sc' ? p.w : 0), 0) / t.arc; return misfit(t, want) + 4 * (solid - share) ** 2 + uneven(t); }, (k) => extra[k]);
}
/** Columns of shells from the pole. */
function fans(d: BallDesign): Draft[] {
  const out: Draft[] = [], whole = d.construction === 'one-piece', mids = d.form === 1 ? [3] : [1, 2];
  for (const share of [0.5, 0.6, 0.7]) for (const ease of [1.1, 1.16, 1.22]) for (const loop of [3, 5]) for (const until of whole ? [0] : [4, 6, 8, 10]) {
    out.push({ make: (b) => {
      b.centre(1);
      const [c0] = lens(b);
      b.best([1, 2, 3].flatMap((k) => [1, 2].map((m) => [k, m] as const)), ([k, m]) => [c0 ? inSp(c0, st('dc', k), chs(m), st('dc', k)) : inSt(st('dc', k), chs(m), st('dc', k))], 1.05);
      while (whole ? b.left > 9 : b.left > until) shell(b, share, ease, loop, whole && b.left < 24 ? [1] : mids);
      if (whole) { const [m] = lens(b); if (b.loops > 2) throw new BallError('The far end does not close.'); b.put([inSp(m, st('dc')), skSt(spots(b).findIndex((x) => x.e.kind === 'sp'))]); if (Math.abs(b.left - 1.5) > 5) throw new BallError('The rounds do not come out at the far end.'); } else lastLoops(b);
    } });
  }
  return out;
}

/* ------------------------------------------------------------------ scales */

/** Fans in rows, each standing between two of the row below, with an sc in the middle of the fan under it. */
function scales(d: BallDesign): Draft[] {
  const out: Draft[] = [], whole = d.construction === 'one-piece', m = d.order < 9 ? 2 : 1;
  // seven stitches in one place need the height of tr to lie flat side by side
  const fan = (f: number, gap: boolean) => { const t = f > 5 || (gap && f > 3) ? 'tr' : 'dc'; return gap ? Array.from({ length: f }, (_, i) => (i ? [chs(1), st(t)] : [st(t)])).flat() : [st(t, f)]; };
  for (const ease of [1.04, 1.1, 1.16]) for (const open of d.form === 1 ? [true] : [false]) for (const start of [8, 12, 17]) for (const until of whole ? [6, 8, 10] : [3, 5, 7, 9]) {
    out.push({ make: (b) => {
      b.centre(m);
      while (b.s < start) {
        const ls = lens(b);
        // pairs of dc where they fit: a pole of few stitches is pulled long by the close fans round the middle
        const ways = [[1, 0], [1, 1], [1, 2], [2, 0], [2, 1]] as const;
        b.least(ways.map(([n, c]) => (ls.length ? ls : range(1, m).map(() => 0)).flatMap((l) => { const it = n === 2 ? [st('dc'), chs(1), st('dc')] : [st('dc')]; return [l ? inSp(l, ...it) : inSt(...it), ...(c ? [ch(c)] : [])]; })), (t) => misfit(t, 1.1), (k) => (ways[k][0] === 1 ? 0.25 : 0));
      }
      // fans over the sc, an sc in the middle of every fan; the first time, on the stitches there are, turn about
      let first = true;
      const row = (f: number, gap: boolean, a: number): Op[] => {
        const ops: Op[] = [], link = a ? [ch(a)] : [], s = spots(b); let run = 0;
        if (first) { const ts = s.filter((x) => x.e.kind === 'st'); if (ts.length % (2 * m)) throw new BallError('No fans fit here.'); const each = ts.length / (2 * m); for (let k = 0; k < 2 * m; k++) { if (each > 1) ops.push(skSt(each - 1)); ops.push(k % 2 ? inSt(...fan(f, gap)) : inSt(st('sc')), ...link); } return ops; }
        const flush = () => { if (!run) return; const h = (run - 1) / 2; if (h) ops.push(skSt(h)); ops.push(inSt(st('sc')), ...link); if (h) ops.push(skSt(h)); run = 0; };
        for (const x of s) if (x.e.kind === 'st') { if (x.e.type === 'sc') { flush(); ops.push(inSt(...fan(f, gap)), ...link); } else run++; }
        flush();
        return ops;
      };
      for (let k = 0; k < 40 && b.left > until; k++) {
        const tried: Op[][] = [], extra: number[] = [], want = b.ease(ease);
        for (const f of [1, 3, 5, 7]) for (const a of [0, 1, 2, 3]) for (const gap of f >= 5 && open ? [true, false] : [false]) { tried.push(row(f, gap, a)); extra.push(0.01 * a + (f === 1 ? 0.1 : 0) + (gap ? 0 : open && f >= 5 ? 0.1 : 0)); }
        b.least(tried, (t) => misfit(t, want) + 4 * t.crowd, (q) => extra[q]);
        first = false;
      }
      if (first) throw new BallError('No fans fit here.');
      if (d.second) b.tint((k) => k % 2 === 1);
      if (whole) { drawUp(b); return; }
      // the last loops are the only part of a close half that gives, so there are as many as fit: evenly round each fan and the sc beside it
      const all = spots(b), sts = all.map((x, i) => ({ x, i })).filter(({ x }) => x.e.kind === 'st'), N = sts.length / m, made: Op[][] = [], long: number[] = [];
      const tall = sts.findIndex(({ x }) => x.e.kind === 'st' && x.e.type !== 'sc'), mid = tall + (N - 1 - 1) / 2;
      for (const c of [3, 5, 7]) for (const q of [2, 3, 4, 5, 6]) {
        const at = new Set<number>();
        for (let u = 0; u < m; u++) for (let j = 0; j < q; j++) { const k = Math.min(j, q - j), w = Math.round((k * N) / q); at.add(((mid + u * N + (k === j ? w : -w)) % sts.length + sts.length) % sts.length); }
        if (at.size !== q * m || (q % 2 === 0 && N % 2)) { made.push([]); long.push(c); continue; }
        const ops: Op[] = []; let run = 0;
        sts.forEach((_, i) => { if (!at.has(i)) { run++; return; } if (run) ops.push(skSt(run)); run = 0; ops.push(inSt(st('sc')), ch(c)); });
        if (run) ops.push(skSt(run));
        made.push(ops); long.push(c);
      }
      const want = b.ease(1.35);
      b.least(made.map((x) => (x.length ? x : null)), (t) => misfit(t, want), (k) => 0.05 * (long[k] - 3));
      if (b.s > b.end * 1.01 || b.s < b.end * 0.8) throw new BallError('The last round is too far from the equator.');
    } });
  }
  return out;
}

/* ------------------------------------------------------------------ pineapple */

/** Pineapples: a fan of tr becomes loops, one fewer each round, between a column of shells that grows from one to two. */
function pineapple(d: BallDesign): Draft[] {
  const out: Draft[] = [];
  const shell = (k: number, m = 1) => [st('dc', k), chs(m), st('dc', k)];
  for (const most of [2, 4, 6]) for (const nets of [0, 1, 2]) for (const f of range(5, 9)) for (const split of [2, 3, 4, 9]) for (const after of [0, 1, 2]) {
    out.push({ cost: (f < 7 ? 1.2 : 0.1) * Math.abs(f - 7) + 0.8 * after + 0.5 * nets + (split === 9 ? 0 : 0.1), make: (b) => {
      starPole(b, most); b.net(1 + nets);
      const M = b.loops, row = spots(b), len = (i: number) => (row[i].e as { len: number }).len;
      if (M < 2) throw new BallError('No pineapple fits here.');
      const fan = [st(f > 5 ? 'tr' : 'dc', f)];
      // the shell goes over the star's point, the pineapple between two points; each into a loop, or into the sc if one stands there
      const mid = nearest(b.tier, 0), over = nearest(b.tier, 0.5), into = (i: number, ...it: Item[]) => (row[i].e.kind === 'sp' ? inSp(len(i), ...it) : inSt(...it));
      if (mid >= over) throw new BallError('No pineapple fits here.');
      // the bars beside the pineapple: one loop, or two when the long bar is caught in the middle by an sc
      let bar = b.best(range(1, 7), (c) => {
        const ops: Op[] = [];
        const pass = (from: number, to: number) => { for (let i = from; i < to; i++) ops.push(row[i].e.kind === 'sp' ? skSp(len(i)) : skSt(1)); };
        pass(0, mid); ops.push(into(mid, ...fan), ch(c)); pass(mid + 1, over); ops.push(into(over, ...shell(2)), ch(c)); pass(over + 1, row.length);
        return ops;
      }, b.ease(1.16), 0.8);
      // the fan opened out: a chain between every two stitches
      bar = b.best(range(1, 7), (c) => [...range(1, f).flatMap((i) => [...(i > 1 ? [ch(1)] : []), each('dc', 1)]), ch(c), ...(bar === 1 ? [skSp(1)] : []), inSp(1, ...shell(2)), ch(c), ...(bar === 1 ? [skSp(1)] : [])], b.ease(1.16), 0.8);
      let shells = 1, gap = 0, bars = [bar];
      for (let p = f - 1, round = 1, mesh = 1; p > 0; p--, round++) {
        const tried: Op[][] = [], next: { bars: number[]; shells: number; gap: number }[] = [], extra: number[] = [], over = mesh, sh = shells, g0 = gap, old = bars;
        // a loop beside the pineapple is passed over; or it is caught by an sc, which makes two of it
        const clash = (l: number) => l === 1 || l === over, pass = old.filter(clash).map((l) => skSp(l));
        for (const c of [2, 3, 4, 5, 6, 7, 8, 9]) for (const caught of [false, true]) for (const g of sh === 1 ? [0] : [1, 2, 3, 5]) for (const k of [2, 3]) {
          if (caught && (c % 2 === 0 || old[0] < 5)) continue;
          const two = sh === 1 && round === split, side: Op[] = caught ? (old.length > 1 ? [ch(c), ...pass.slice(0, 1), inSt(st('sc')), ch(c), ...pass.slice(1)] : [ch(c), inSp(old[0], st('sc')), ch(c)]) : [ch(c), ...pass];
          const column: Op[] = two ? [inSp(1, ...shell(2), chs(1), st('dc', 2))]
            : sh === 1 ? [inSp(1, ...shell(k))] : [inSp(1, ...shell(k)), ch(g), ...(g0 === 1 ? [skSp(1)] : []), inSp(1, ...shell(k))];
          tried.push([...range(1, p).flatMap((i) => [...(i > 1 ? [ch(3)] : []), inSp(over, st('sc'))]), ...side, ...column, ...side]);
          next.push({ bars: caught ? [c, c] : [c], shells: two ? 2 : sh, gap: two ? 0 : g }); extra.push(0.05 * Math.abs(Math.log(c / 4)) + 0.05 * (k - 2) + 0.04 * Math.abs(g - 2) + (caught ? 0.06 : 0));
        }
        const want = b.ease(1.2), at = b.least(tried, (t) => misfit(t, want) + uneven(t), (k) => extra[k]);
        ({ bars, shells, gap } = next[at]); mesh = 3;
      }
      b.net(after); lastLoops(b);
    } });
  }
  return out;
}

/* ------------------------------------------------------------------ puffs */

/** Puffs (or clusters) set in a net, every other round, each over the gap between two below. */
function puffs(d: BallDesign): Draft[] {
  const out: Draft[] = [], knot = d.form === 1 ? cluster(3) : PUFF, m = d.order < 9 ? 2 : 1;
  for (const first of [0, 1]) for (const split of [2, 3, 4, 5]) for (const rounds of range(4, 14)) for (const ease of [1.14, 1.22, 1.3, 1.38]) {
    if (split >= rounds) continue;
    out.push({ make: (b) => {
      b.centre(m);
      if (!b.loops) b.best([1, 2, 3], (c) => range(1, m).flatMap(() => [inSt(of(knot)), ch(c)]), 1.05);
      for (let k = 0; k < rounds; k++) {
        const set = k % 2 === first;
        if (k === split) b.best(range(1, 7), (c) => lens(b).flatMap((l) => [inSp(l, of(knot), chs(3), of(knot)), ch(c)]), b.ease(ease));
        else b.best([1, 2, 3, 5, 7], (c) => lens(b).flatMap((l) => [inSp(l, ...(set && k !== split + 1 && k !== split - 1 ? [of(knot)] : knob(b.picots))), ch(c)]), b.ease(ease));
      }
      lastLoops(b);
    } });
  }
  return out;
}

/* ------------------------------------------------------------------ wheel */

type Tall = 'dc' | 'tr' | 'dtr';
/** Rings of long spokes between hoops of sc. */
function wheel(d: BallDesign): Draft[] {
  const out: Draft[] = [], legs = 1 + (d.form ?? 0), pairs = legs > 1, some: readonly Tall[] = ['dc', 'tr', 'dtr'];
  // The rows come in steps of a tall stitch and a hoop. Of all rows that could be, those that reach just to the equator (the ring in
  // the middle takes about 6 mm, the last loops 5): too short or too long would only be thrown away.
  const params = paramSetById(d.threadId)!, tall = (h: Tall) => params.stitches[h].height + params.stitches.sc.height, end = (2.5 * Math.PI * d.diameterCm) / 1.04;
  let rows: Tall[][] = [[]]; const seqs: { seq: Tall[]; off: number }[] = [];
  for (let n = 1; n <= 7; n++) {
    rows = rows.flatMap((r) => some.map((h) => [...r, h]));
    // no more than two heights of dc and tr in one wheel once there are many rows, or there is no end of them
    if (n > 4) rows = rows.filter((r) => new Set(r.slice(1, -1)).size < 2);
    for (const seq of rows) { const off = (11 + seq.reduce((x, h) => x + tall(h), 0)) / end - 1; if (n > 1 && Math.abs(off) < 0.09) seqs.push({ seq, off: Math.abs(off) }); }
  }
  const near = seqs.sort((a, b) => a.off + 0.02 * a.seq.length - b.off - 0.02 * b.seq.length).slice(0, 60).map((x) => x.seq);
  for (const seq of near) for (const nets of [0, 1]) for (const gap of [5, 6, 8]) {
    out.push({ cost: 0.05 * nets + 0.05 * seq.filter((x) => x === 'dc').length + 0.12 * (gap - 5), make: (b) => {
      b.best([1, 2].flatMap((n) => (['dc', 'tr'] as const).map((t) => [n, t] as const)), ([n, t]) => [inRing(st(t, n))], 1.03);
      // one stitch carries the first spokes that slant, two or three from one place: the mirror goes through it
      const mirror = pairs ? 2 * spots(b)[spots(b).length - 1].x : 1;
      seq.forEach((h, k) => {
        // spokes on the stitches, alone or in twos and threes, far enough apart to be seen
        const row = spots(b), n = row.length, reach = b.g.params.stitches[h].height, tried: [number, number][] = [];
        for (const q of range(1, n)) for (const c of range(1, 5)) { const w = b.arc(b.s + reach) / q; if ((!k && q === 1) || (pairs ? w > (0.5 + 0.4 * legs) * gap && w < (1.2 + 0.6 * legs) * gap : w > 0.55 * gap && w < 1.4 * gap)) tried.push([q, c]); }
        b.best(tried, ([q, c]) => {
          // evenly round the repeat, and the same on both sides of its mirror
          const ops: Op[] = [], twin = (i: number) => nearest(b.tier, mirror - row[i].x), own = new Set<number>(); let at = 0;
          for (let j = 0; j < Math.ceil(q / 2); j++) { const i = nearest(b.tier, mirror / 2 + (j + 0.5) / q); own.add(i).add(twin(i)); }
          if (own.size !== q) throw new Error('no such place'); // two spokes on one stitch
          for (const i of [...own].sort((x, y) => x - y)) { if (i > at) ops.push(skSt(i - at)); ops.push(...(pairs ? [inSt(...range(1, legs).flatMap((i) => (i > 1 ? [chs(c), st(h)] : [st(h)]))), ch(1)] : [inSt(st(h)), ch(c)])); at = i + 1; }
          if (n > at) ops.push(skSt(n - at));
          return ops;
        }, 1.06);
        // a hoop: an sc in every spoke, a few in every space
        const over = spots(b);
        if (k < seq.length - 1 || nets) b.best(range(1, 5), (c) => over.map((x) => (x.e.kind === 'sp' ? inSp(x.e.len, st('sc', x.e.len > 1 ? c : 1)) : inSt(st('sc')))), 1.05);
      });
      // slanting spokes: the loops hang between the spokes of one place only
      const row = spots(b), mids = pairs && row.some((x) => x.e.kind === 'sp' && x.e.len > 1);
      lastLoops(b, mids ? (c) => row.flatMap((x) => (x.e.kind !== 'sp' ? [] : x.e.len === 1 ? [] : [inSp(x.e.len, st('sc')), ch(c)])) : undefined);
    } });
  }
  return out;
}

export function drafts(d: BallDesign): Draft[] {
  switch (d.idea) {
    case 'star': return star(d);
    case 'leaves': return leaves(d);
    case 'swirl': return swirl(d);
    case 'fans': return fans(d);
    case 'scales': return scales(d);
    case 'pineapple': return pineapple(d);
    case 'puffs': return puffs(d);
    case 'wheel': return wheel(d);
    case 'web': return web(d);
    case 'lotus': return lotus(d);
    case 'argyle': return argyle(d);
    case 'chequers': return chequers(d);
    case 'belt': return belt(d);
    case 'firs': return firs(d);
    case 'drops': return ribsWithDrops(d);
    case 'stripes': return stripes(d);
    case 'berries': return berries(d);
    case 'ropes': return ropes(d);
    default: return []; // the ideas of a spiral are worked out turn by turn (spiral.ts)
  }
}
export { skSp };
