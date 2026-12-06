/**
 * Design elements, round three: techniques that corpus batch 5 (1870–1915: Beeton, Kerzman, Clark,
 * Dillmont, The Lady's Crochet-Book) brought into the corpus, as motif rules with free parameters and
 * flatness-aware candidates like every other layer. The vintage pieces are evidence that the
 * technique exists and what its numbers are; the rounds are made by these rules, never copied.
 *
 *   bumps       popcorn / puff / bobble ring: `pc, ch 1` all round (Clark's popcorn belt, Dillmont's
 *               cluster stitch) — the mandala round, offered to the doily designer with its source
 *   raised      raised clusters: a plain round, then a round of sc with a cluster worked two rounds
 *               down every few stitches (`3-dc cl in next st 2 rnds below`); a second tier offset
 *               between the first (Kerzman's No. XII Shell Stitch)
 *   ridges      turned back-loop ridge rounds: `turn, ch 1, sc blo …, join`, round after round, so
 *               the ridges show on both sides (Kerzman's No. I Square, Dillmont's hexagon)
 *   gradpoints  graduated points: chain scallops, then a point on each worked back from the hook,
 *               short to tall (`ch 5, sc in 2nd ch from hook, dc …, tr …`), fastened into the
 *               middle chain of the next scallop (Beeton's rosette No. 280)
 *   startier    star points in tiers of shells: `(sc, 2 dc, ch 3, 2 dc, sc)` in each loop, then
 *               loops round each point with a shell on its tip, tier on tier (the Lady's
 *               Crochet-Book five-point star)
 *
 * Flatness: solved with the designers' rule (v0.3, issue F1); raised clusters stand on the round
 * below the last and are predicted by their course (v0.4-lite, as the spike stitches); graduated
 * points are a pointed round, judged by the scallops they stand on.
 */
import { stitchParam } from '../../params';
import type { Entry, Height, Item, Op, ParamValue, Plain, RoundParams, Stitch } from '../types';
import {
  allowedHeights, anchorOps, incPositions, num, range, spaceSlots, spread, st, stitchCount,
  type Candidate, type Motif, type MotifCtx,
} from '../motifkit';
import { MANDALA_MOTIFS } from '../mandala/rounds';
import { lite, type LiteIn } from './earlier';

const S = (t: Plain, loop?: 'blo'): Stitch => (loop ? { t, loop } : { t });
const fmtCh = (v: ParamValue) => `ch ${v}`;
const stepOf = (ctx: MotifCtx) => ctx.step ?? 0;
const vals = (fixed: RoundParams, key: string, auto: ParamValue[]) => (key in fixed ? [fixed[key]] : auto);
const anchorRange = (a: number, maxSkip: number, hi = a) => range(Math.max(1, Math.ceil(a / (maxSkip + 1))), Math.min(a, hi));

/** Merge consecutive `each` ops of the same stitch. */
function pushEach(ops: Op[], s: Stitch, n = 1) {
  const last = ops[ops.length - 1];
  if (last?.k === 'each' && JSON.stringify(last.s) === JSON.stringify(s)) last.count += n;
  else ops.push({ k: 'each', s, count: n });
}

/* ================================================================== popcorn / puff ring (Clark No. 237) */

const ring = MANDALA_MOTIFS.popcorns;
const bumps: Motif = {
  ...ring,
  id: 'bumps', label: 'Popcorn / puff ring',
  blurb: 'A ring of round bumps — popcorns, bobbles (5-dc clusters) or puffs — with a chain or two between, worked into the stitches or the loops of the round below.',
  credit: {
    book: "Clark's Crochet Book", year: 1915, piece: 'No. 237, Belt', slug: 'vintage-clark-popcorn-belt', rounds: 'Rows 2, 6, 10',
    also: ['vintage-dillmont-cluster-stitch'],
  },
  candidates(ctx, fixed) { return ring.candidates(ctx, fixed); },
};

/* ================================================================== raised clusters (Kerzman No. XII) */

const raised: Motif = {
  id: 'raised', label: 'Raised clusters', texture: 'solid', accepts: ['solid'],
  blurb: 'A plain round of sc, then a round of sc with a cluster worked down into the round below the last every few stitches — raised bumps standing on the fabric; with two tiers the second sits between the first.',
  params: [
    { key: 'legs', label: 'Cluster', values: [3, 4, 5], format: (v) => `${v}-dc cluster${num(v) === 5 ? ' (bobble)' : ''}` },
    { key: 'per', label: 'Clusters per repeat', values: range(1, 6) },
    { key: 'tiers', label: 'Tiers', values: [1, 2], format: (v) => (num(v) === 2 ? 'two (the second offset between the first)' : 'one') },
    { key: 'inc', label: 'Increases per repeat', values: range(0, 24) },
  ],
  credit: {
    book: 'Kerzman, Crochet Series No. 1', year: 1883, piece: 'No. XII, Shell Stitch', slug: 'vintage-kerzman-shell-stitch', rounds: 'Rows 3–7',
  },
  span: (f) => 2 * num(f.tiers, 1),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx);
    const a = stitchCount(ctx.prev.entries);
    if (ctx.prev.kind !== 'solid' || !a) return out;
    const spike = step % 2 === 1;
    const first = step ? ctx.history?.[ctx.index - step] : undefined;
    const legsV = first ? [num(first.params.legs)] : vals(fixed, 'legs', [3, 4, 5]).map(Number);
    // the clusters of a tier: `per` per repeat, at least 3 stitches apart (Kerzman: every 6th)
    const perV = spike ? (step === 3 && ctx.history?.[ctx.index - 2] ? [num(ctx.history[ctx.index - 2].params.per)] : vals(fixed, 'per', range(1, Math.max(1, Math.floor(a / 3)))).map(Number)) : [0];
    for (const legs of legsV) {
      for (const per of perV) {
        if (spike && (per < 1 || per * 3 > a)) continue;
        // tier 1: a cluster ends each run; tier 2 sits in the middle of the run, between them
        const clAt = new Set<number>();
        let pos = 0;
        if (spike) for (const len of spread(a, per)) { clAt.add(pos + (step === 3 ? Math.floor((len - 1) / 2) : len - 1)); pos += len; }
        for (const inc of vals(fixed, 'inc', range(0, a)).map(Number)) {
          if (inc > a) continue;
          // an increase never falls on a cluster: it moves to the stitch before
          const incAt = new Set([...incPositions(a, inc, ctx.index % 2 === 1)].map((i) => (clAt.has(i) ? (i + a - 1) % a : i)));
          if (incAt.size < inc || [...clAt].some((i) => incAt.has(i))) continue;
          const ops: Op[] = [];
          for (let i = 0; i < a; i++) {
            if (clAt.has(i)) ops.push({ k: 'into', place: { to: 'st', below: 2 }, items: [st({ t: 'cl', base: 'dc', legs })] });
            else if (incAt.has(i)) ops.push({ k: 'into', place: { to: 'st' }, items: [st(S('sc'), 2)] });
            else pushEach(ops, S('sc'));
          }
          const p: RoundParams = { legs, tiers: num(ctx.span, 2) / 2, inc, ...(spike ? { per } : {}) };
          out.push({ params: p, ops, cost: spike ? 0.02 * Math.abs(a / per - 6) + (legs === 3 ? 0 : 0.03) : 0 });
        }
      }
    }
    return out;
  },
  predict(ctx, cand, _entries, state, ps) {
    // a raised cluster is worked into a stitch two rounds down and leaves one top in the round: the
    // round's course is that of a plain sc round standing on the round below (v0.4-lite, R1)
    if (stepOf(ctx) % 2 !== 1) return undefined;
    const below = ctx.history?.[ctx.index - 1];
    if (!below) return undefined;
    const w = stitchParam(ps, 'sc').width, h = stitchParam(ps, 'sc').height;
    const sts: LiteIn['sts'] = [];
    for (const o of cand.ops) {
      if (o.k === 'each') for (let i = 0; i < o.count; i++) sts.push({ w, h, base: below.rho });
      else if (o.k === 'into') for (const it of o.items) if (it.k === 'st') for (let i = 0; i < it.n; i++) sts.push({ w, h, base: below.rho });
    }
    return lite(ps, { reps: ctx.repeats, sts, loops: [] }, state);
  },
};

/* ================================================================== turned ridge rounds (Kerzman No. I Square) */

const ridges: Motif = {
  id: 'ridges', label: 'Turned ridges', texture: 'solid', accepts: ['solid'],
  blurb: 'Rounds worked to and fro — `turn, ch 1, sc blo in each st …, join` — in the back loop only, so a ridge shows on both sides of the fabric; an even number of rounds brings the right side back.',
  params: [
    { key: 'st', label: 'Stitch', values: ['sc', 'hdc'] },
    { key: 'rounds', label: 'Ridged rounds', values: [2, 4], format: (v) => `${v} rounds (${num(v) / 2} ridge${num(v) === 2 ? '' : 's'} each side)` },
    { key: 'loop', label: 'Worked into', values: ['blo', 'both'], format: (v) => (v === 'both' ? 'both loops (turned plain rounds)' : 'the back loop (ridges)') },
    { key: 'inc', label: 'Increases per repeat', values: range(0, 24) },
  ],
  credit: {
    book: 'Kerzman, Crochet Series No. 3', year: 1883, piece: 'No. I, Square', slug: 'vintage-kerzman-ridged-square-4', rounds: 'Rnds 3–4, 8–11',
    also: ['vintage-dillmont-hexagon-6'],
  },
  span: (f) => num(f.rounds, 2),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx);
    const a = stitchCount(ctx.prev.entries);
    if (ctx.prev.kind !== 'solid' || !a) return out;
    const first = step ? ctx.history?.[ctx.index - step] : undefined;
    const hs = first ? [String(first.params.st)] : vals(fixed, 'st', allowedHeights(ctx, ['sc', 'hdc'])).map(String);
    const loops = first ? [String(first.params.loop)] : vals(fixed, 'loop', ['blo', 'both']).map(String);
    for (const h of hs as Height[]) {
      for (const lp of loops) {
        const s = S(h, lp === 'blo' ? 'blo' : undefined);
        for (const inc of vals(fixed, 'inc', range(0, a)).map(Number)) {
          if (inc > a) continue;
          // the round walks the round below backwards (turned): the ops are in that order
          const incAt = incPositions(a, inc, ctx.index % 2 === 1);
          const ops: Op[] = [];
          for (let i = 0; i < a; i++) {
            if (incAt.has(i)) ops.push({ k: 'into', place: { to: 'st' }, items: [st(s, 2)] });
            else pushEach(ops, s);
          }
          out.push({ params: { st: h, rounds: num(ctx.span, 2), loop: lp, inc }, ops, cost: (h === 'sc' ? 0 : 0.03) + (lp === 'blo' ? 0 : 0.05), round: { turn: true } });
        }
      }
    }
    return out;
  },
};

/* ================================================================== graduated points (Beeton No. 280) */

// hdc left out: the corpus points step sc, dc, tr, dtr (Beeton's "double, treble, long treble, double long treble")
const LADDER: Plain[] = ['sc', 'dc', 'tr', 'dtr'];
/** The stitches of a point worked back from the hook: k stitches from sc at the tip to `top` at the base. */
export function pointLadder(k: number, top: Plain): Plain[] {
  const hi = LADDER.indexOf(top);
  if (k <= 1) return [top];
  return Array.from({ length: k }, (_, i) => LADDER[Math.round((i * hi) / (k - 1))]);
}
function pointOps(P: number, top: Plain): Op[] {
  const lad = pointLadder(P - 1, top);
  const ops: Op[] = [{ k: 'ch', n: P }, { k: 'hook', s: S(lad[0]), nth: 2 }];
  for (const t of lad.slice(1)) {
    const last = ops[ops.length - 1];
    if (last.k === 'along' && last.s.t === t) last.count++;
    else ops.push({ k: 'along', s: S(t), count: 1 });
  }
  return ops;
}

const gradpoints: Motif = {
  id: 'gradpoints', label: 'Graduated points', texture: 'edge', accepts: ['solid', 'lace'], judge: 'pointed',
  // only the points are pinned out; the scallops they stand on are an ordinary round
  judgeStep: (step) => step === 1,
  blurb: 'Chain scallops, then on each a point worked back from the hook, short to tall — `ch 5, sc in 2nd ch from hook, dc in next ch, tr in next ch, dtr in next ch` — fastened with a slip stitch into the middle of the next scallop: a ring of sharp, leaning points. Pinned out when blocking.',
  params: [
    { key: 'ch', label: 'Scallop', values: range(3, 11), format: fmtCh },
    { key: 'point', label: 'Point', values: range(3, 7), format: (v) => `ch ${v} (${num(v) - 1} stitches back)` },
    { key: 'top', label: 'Tallest stitch (at the base)', values: ['dc', 'tr', 'dtr'] },
    { key: 'per', label: 'Points per repeat', values: range(1, 8) },
  ],
  credit: {
    book: "Beeton's Book of Needlework", year: 1870, piece: 'No. 280, Crochet Rosette', slug: 'vintage-beeton-point-rosette-11', rounds: 'Rnds 2–3',
  },
  span: () => 2,
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx);
    if (step === 0) {
      const counts = ctx.prev.kind === 'lace' ? [spaceSlots(ctx.prev.entries).slots.length] : anchorRange(stitchCount(ctx.prev.entries), 5, Math.floor(stitchCount(ctx.prev.entries) / 2));
      for (const L of vals(fixed, 'ch', range(3, 11)).map(Number)) {
        for (const m of 'per' in fixed && ctx.prev.kind !== 'lace' ? [num(fixed.per)] : counts) {
          const r = anchorOps(ctx.prev, { m, group: () => [st(S('sc'))], chain: L, maxSkip: 5 });
          if (!r) continue;
          out.push({ params: { ch: L, per: m }, ops: r.ops, cost: r.cost + 0.02 * Math.abs(L - 7) });
        }
      }
      return out;
    }
    const first = ctx.history?.[ctx.index - 1];
    const { slots, trailing } = spaceSlots(ctx.prev.entries);
    if (!first || !slots.length) return out;
    const L = Math.max(...slots.map((s) => s.len));
    if (slots.some((s) => s.len !== L)) return out;
    for (const P of vals(fixed, 'point', range(3, 7)).map(Number)) {
      for (const top of vals(fixed, 'top', allowedHeights(ctx, ['dc', 'tr']).concat(['dtr'] as never)).map(String) as Plain[]) {
        if (LADDER.indexOf(top) < 0) continue;
        const ops: Op[] = [];
        for (let j = 0; j < slots.length; j++) ops.push({ k: 'slip', count: 1, chain: { nth: Math.floor(L / 2) + 1, len: L } }, ...pointOps(P, top));
        if (trailing) ops.push({ k: 'skipSt', n: trailing });
        // a point about as long as half the scallop leans neatly onto the next one
        out.push({ params: { ch: L, per: first.params.per, point: P, top }, ops, cost: 0.03 * Math.abs(P - 1 - L / 2) + (top === 'tr' ? 0 : 0.02), round: { noJoin: true } });
      }
    }
    return out;
  },
  flatEntries(entries, ops) {
    if (!ops.some((o) => o.k === 'hook')) return entries;
    // judged by the anchors and the chain each point stands on, as the chain points are
    const out: Entry[] = [];
    for (let i = 0; i < ops.length; i++) {
      const o = ops[i];
      if (o.k === 'slip') out.push({ kind: 'st', type: 'sc' });
      if (o.k === 'ch' && ops[i + 1]?.k === 'hook') out.push({ kind: 'sp', len: Math.max(1, o.n - 1) });
    }
    return out;
  },
};

/* ================================================================== star points in tiers of shells (Lady's Crochet-Book) */

const shell = (h: Height, t: number, c: number): Item[] => [st(S(h), t), { k: 'ch', n: c }, st(S(h), t)];

const startier: Motif = {
  id: 'startier', label: 'Shell-tier star points', texture: 'lacy', accepts: ['lace'],
  blurb: 'A point in every loop — `(sc, 2 dc, ch 3, 2 dc, sc)` — then tiers of shells, each on the tip of the one below with a chain loop either side: loops slip-stitched between the points, then tied with sc. The points of a star, standing out further each tier.',
  params: [
    { key: 'st', label: 'Stitch', values: ['dc', 'tr'] },
    { key: 'half', label: 'First point', values: [1, 2, 3], format: (v) => `(sc, ${v} dc, ch c, ${v} dc, sc)` },
    { key: 'tier', label: 'Shell of a tier', values: [2, 3, 4], format: (v) => `(${v} dc, ch c, ${v} dc)` },
    { key: 'c', label: 'Chains at the tip', values: [2, 3, 4], format: fmtCh },
    { key: 'ch', label: 'Loops either side', values: range(3, 8), format: fmtCh },
    { key: 'gap', label: 'Between the points (tie rounds)', values: [0, 1, 2, 3], format: (v) => (num(v) ? `ch ${v}` : 'nothing — the sc side by side') },
    { key: 'rounds', label: 'Rounds', values: [2, 3, 4, 5], format: (v) => `${v} (the point and ${num(v) - 1} tier round${num(v) === 2 ? '' : 's'})` },
  ],
  credit: {
    book: "The Lady's Crochet-Book", year: 1879, piece: 'Antimacassar, five-point star', slug: 'vintage-lady-star-5', rounds: 'Rnds 2–5',
  },
  span: (f) => num(f.rounds, 3),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx), span = ctx.span ?? 3;
    const hs = vals(fixed, 'st', allowedHeights(ctx, ['dc', 'tr'])).map(String) as Height[];
    if (step === 0) {
      const { slots } = spaceSlots(ctx.prev.entries);
      if (!slots.length || slots.some((s) => s.len < 2)) return out;
      // a point in every loop (the star's own build); on many short loops, in every other loop or so
      // (the loops between are skipped), so that the points are not crowded
      const ms = [slots.length, ...range(Math.ceil(slots.length / 2), slots.length - 1).reverse()];
      for (const h of hs) {
        for (const half of vals(fixed, 'half', [1, 2, 3]).map(Number)) {
          for (const c of vals(fixed, 'c', [2, 3, 4]).map(Number)) {
            // the tier rounds find the tips by their chain length: the round below's loops must differ
            if (slots.some((s) => s.len === c)) continue;
            for (const m of ms) {
              const r = anchorOps(ctx.prev, { m, group: () => [st(S('sc')), ...shell(h, half, c), st(S('sc'))], chain: 0 });
              if (!r) continue;
              out.push({ params: { st: h, half, c, rounds: span }, ops: r.ops, cost: 0.03 * Math.abs(half - 2) + 0.02 * Math.abs(c - 3) + (h === 'dc' ? 0 : 0.02) + 0.1 * (slots.length - m) / slots.length + r.cost });
            }
          }
        }
      }
      return out;
    }
    const first = ctx.history?.[ctx.index - step];
    if (!first) return out;
    const h = String(first.params.st) as Height, c = num(first.params.c);
    const below = step === 1 ? num(first.params.half) : num(ctx.history?.[ctx.index - 1]?.params.tier);
    const fixedTier = step >= 2 ? [num(ctx.history?.[ctx.index - 1]?.params.tier)] : vals(fixed, 'tier', [2, 3, 4]).map(Number);
    const points = ctx.prev.entries.filter((e) => e.kind === 'sp' && e.len === c).length;
    if (!points) return out;
    for (const tier of fixedTier) {
      for (const L of vals(fixed, 'ch', range(3, 8)).map(Number)) {
        if (L === c) continue;
        if (step % 2 === 1) {
          // loops round each point: ch L, a shell on its tip, ch L, sl st on the sc at its foot
          if (step === 1 && ctx.prev.entries[0]?.kind !== 'st') continue;
          for (const gap of step === 1 ? [num(fixed.gap, 0)] : [num(ctx.history?.[ctx.index - 1]?.params.gap)]) {
            const ops: Op[] = [];
            for (let q = 0; q < points; q++) {
              ops.push({ k: 'ch', n: L }, { k: 'into', place: { to: 'sp', len: c }, items: shell(h, tier, c) }, { k: 'ch', n: L }, { k: 'skipSt', n: below }, { k: 'slip', count: 1 });
            }
            out.push({ params: { st: h, c, tier, ch: L, gap }, ops, cost: 0.02 * Math.abs(L - 5) + 0.02 * Math.abs(tier - 3) });
          }
        } else {
          // tie each loop with an sc, a shell on the tip, the sc of neighbouring points side by side (or ch gap)
          const Lb = num(ctx.history?.[ctx.index - 1]?.params.ch);
          for (const gap of vals(fixed, 'gap', [0, 1, 2, 3]).map(Number)) {
            if (gap === c || gap === L) continue;
            const ops: Op[] = [];
            for (let q = 0; q < points; q++) {
              ops.push({ k: 'into', place: { to: 'sp', len: Lb }, items: [st(S('sc'))] }, { k: 'ch', n: L }, { k: 'into', place: { to: 'sp', len: c }, items: shell(h, tier, c) }, { k: 'ch', n: L },
                { k: 'into', place: { to: 'sp', len: Lb }, items: [st(S('sc'))] });
              if (gap) ops.push({ k: 'ch', n: gap });
            }
            out.push({ params: { st: h, c, tier, ch: L, gap }, ops, cost: 0.02 * Math.abs(L - 5) + 0.02 * Math.abs(gap - 2) });
          }
        }
      }
    }
    return out;
  },
};

/* ================================================================== granny corners (White's tidy, 1888) */

/**
 * The solid granny round with corners: a tall stitch in every stitch along the sides and a corner
 * shell `(3 dc, ch 3, 3 dc)` in the one space of each repeat — round on round a solid polygon with
 * one corner per repeat (Mrs. White's tidy of four squares, 1888, Rnds 2–7). Starts on a granny
 * centre (`4 dc in ring, ch 3`) or on itself; the corner space is the only space of a repeat.
 */
const corners: Motif = {
  id: 'corners', label: 'Granny corners', texture: 'solid', accepts: ['lace'],
  blurb: 'A solid polygon round: dc in every stitch along the sides and `(3 dc, ch 3, 3 dc)` in the corner space of each repeat — one corner per repeat, round after round (a granny square for 4 repeats, a hexagon for 6). Works on a granny centre or on itself.',
  params: [
    { key: 'st', label: 'Stitch', values: ['dc', 'tr'], format: (v) => String(v) },
    { key: 'size', label: 'Stitches each side of the corner', values: [2, 3, 4], format: (v) => `${v} each side` },
    { key: 'corner', label: 'Corner chain', values: [1, 2, 3, 4, 5], format: fmtCh },
  ],
  credit: {
    book: 'Instructions for Crochet Work', year: 1888, piece: 'No. 19x, Tidy of four squares', slug: 'vintage-white-tidy-four-squares', rounds: 'Rnds 2–7',
  },
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    if (ctx.prev.kind !== 'lace') return out;
    const slots = spaceSlots(ctx.prev.entries).slots;
    // one space a repeat (the corner), every other entry a stitch
    if (slots.length !== 1) return out;
    for (const h of vals(fixed, 'st', allowedHeights(ctx, ['dc', 'tr']))) {
      for (const size of vals(fixed, 'size', [2, 3, 4]).map(Number)) {
        for (const c of vals(fixed, 'corner', [1, 2, 3, 4, 5]).map(Number)) {
          const ops: Op[] = [];
          for (const e of ctx.prev.entries) {
            if (e.kind === 'sp') ops.push({ k: 'into', place: { to: 'sp', len: e.len }, items: [st(S(h as Plain), size), { k: 'ch', n: c }, st(S(h as Plain), size)] });
            else {
              const last = ops[ops.length - 1];
              if (last?.k === 'each') last.count++;
              else ops.push({ k: 'each', s: S(h as Plain), count: 1 });
            }
          }
          out.push({ params: { st: h, size, corner: c }, ops, cost: 0.03 * Math.abs(size - 3) + 0.03 * Math.abs(c - 3) });
        }
      }
    }
    return out;
  },
  sentence: (p, reps) => `${p.st} along the sides, (${p.size} ${p.st}, ch ${p.corner}, ${p.size} ${p.st}) in each of the ${reps} corners`,
};

export const ELEMENT3_MOTIFS = { bumps, raised, ridges, gradpoints, startier, corners };
/** Round three's elements in the order the designer offers them. */
export const ELEMENT3_ORDER = ['bumps', 'raised', 'ridges', 'gradpoints', 'startier', 'corners'] as const;
