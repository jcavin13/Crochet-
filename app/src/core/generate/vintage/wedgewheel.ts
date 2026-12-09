/**
 * The open star of Corticelli's Ornamental Doily No. 449 (Corticelli Lessons in Crochet, Book No. 5,
 * 1919; corpus vintage-corticelli-1919-wedge-wheel-8, rows 1–12): eight spokes whose chain bars
 * lengthen, then solid wedges that grow on the spokes while the bars between them shorten.
 *
 *   stackspokes  stacked spokes (Rnds 3–6): each spoke worked into the spoke below (`dc in next st,
 *                ch k`), the bar passing over the bar below — the spokes stand in one line from the
 *                centre out. The ordinary spokes layer puts each spoke in a space and keeps its
 *                bars to ch 5; here the bars run to ch 15.
 *   wedgefan     widening wedges (Rnds 7–12): a fan of dc on each spoke, then every round 2 dc in
 *                each of the first two and the last two stitches of each wedge (the first time:
 *                in each of its stitches), dc in the rest, the bars between the wedges shortening;
 *                optionally a last round that opens a ch-2 hole in the middle of each wedge.
 *
 * Neither is drawn by any sampler (random.ts GRAMMAR: no weights), offered by a layer list, or counted
 * by the corpus coverage (core/mine reads VINTAGE_ORDER and CATALOGUE_ORDER only): for now they
 * rebuild the piece ("after …", core/mine/reconstruct.ts), so no seed's design changes. The scan is the Antique Pattern Library's (structure only: nothing of it is
 * copied; the round structure is from the public-domain 1919 text).
 */
import type { Entry, Height, Op, ParamValue, RoundParams } from '../types';
import { P, allowedHeights, num, range, st, type Candidate, type Motif, type MotifCtx } from '../motifkit';

const fmtCh = (v: ParamValue) => `ch ${v}`;
const vals = (fixed: RoundParams, key: string, auto: ParamValue[]) => (key in fixed ? [fixed[key]] : auto);
const BOOK = 'Corticelli Lessons in Crochet, Book No. 5';
const PIECE = 'Ornamental Doily with Open Star Center No. 449';
const SLUG = 'vintage-corticelli-1919-wedge-wheel-8';

/** One repeat as runs of stitches each followed by one space, starting on a stitch: [{ run, sp }], or null. */
function runsOf(prev: Entry[]): { run: number; sp: number }[] | null {
  const k = prev.findIndex((e) => e.kind === 'st');
  if (k < 0) return null;
  const rot = [...prev.slice(k), ...prev.slice(0, k)];
  const out: { run: number; sp: number }[] = [];
  let run = 0;
  for (const e of rot) {
    if (e.kind === 'st') run++;
    else { if (!run) return null; out.push({ run, sp: e.len }); run = 0; }
  }
  return run === 0 && out.length ? out : null;
}
/** Lone spokes: every stitch of the round below stands alone between two spaces. */
const loneSpokes = (ctx: MotifCtx) => ctx.prev.kind === 'lace' && !!runsOf(ctx.prev.entries)?.every((r) => r.run === 1);
const longest = (ctx: MotifCtx) => Math.max(0, ...ctx.prev.entries.map((e) => (e.kind === 'sp' ? e.len : 0)));

/** The ops of one repeat: `work(stitches)` for each run, then ch L over its space (in the order of the round below). */
function overRuns(prev: Entry[], L: number, work: (run: number) => Op[] | null): Op[] | null {
  const ops: Op[] = [];
  let run = 0;
  const k = prev.findIndex((e) => e.kind === 'st');
  const rot = [...prev.slice(k), ...prev.slice(0, k)];
  for (const e of rot) {
    if (e.kind === 'st') { run++; continue; }
    const w = work(run);
    if (!w) return null;
    ops.push(...w, { k: 'ch', n: L }, { k: 'skipSp', len: e.len });
    run = 0;
  }
  return ops;
}

/* ================================================================== stacked spokes */

const stackspokes: Motif = {
  id: 'stackspokes', label: 'Stacked spokes', texture: 'lacy', accepts: ['lace'],
  blurb: 'Each spoke worked into the spoke below (`dc in next st, ch k`), the bar passing over the bar below, so the spokes run in one line from the centre; the bars may be long (ch 3–15).',
  params: [
    { key: 'st', label: 'Spoke', values: ['dc', 'tr'] },
    { key: 'ch', label: 'Bar length', values: range(3, 15), format: fmtCh },
  ],
  credit: { book: BOOK, year: 1919, piece: PIECE, slug: SLUG, rounds: 'Rnds 3–6' },
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    if (!loneSpokes(ctx)) return out;
    const prevL = longest(ctx);
    for (const h of vals(fixed, 'st', allowedHeights(ctx, ['dc', 'tr'])).map(String) as Height[]) {
      for (const L of vals(fixed, 'ch', range(3, 15)).map(Number)) {
        const ops = overRuns(ctx.prev.entries, L, () => [{ k: 'into', place: { to: 'st' }, items: [st(P(h))] }]);
        if (ops) out.push({ params: { st: h, ch: L }, ops, cost: 0.02 * Math.abs(L - prevL - 2) });
      }
    }
    return out;
  },
};

/* ================================================================== widening wedges */

const wedgefan: Motif = {
  id: 'wedgefan', label: 'Widening wedges', texture: 'lacy', accepts: ['lace'],
  blurb: 'A fan of dc on each spoke, then each round 2 dc in each of the first two and last two stitches of every wedge and dc in the rest, the chain bars between the wedges shortening; optionally a last round with a ch-2 hole in the middle of each wedge.',
  params: [
    { key: 'fan', label: 'First fan', values: range(2, 6), format: (v) => `${v} dc` },
    { key: 'ch', label: 'Bar length', values: range(2, 15), format: fmtCh },
    { key: 'hole', label: 'Hole in the last round', values: [0, 1], format: (v) => (Number(v) ? 'yes' : 'no') },
    { key: 'rounds', label: 'Rounds', values: range(2, 7) },
  ],
  credit: { book: BOOK, year: 1919, piece: PIECE, slug: SLUG, rounds: 'Rnds 7–12' },
  span: (f) => num(f.rounds, 4),
  candidates(ctx, fixed) {
    const step = ctx.step ?? 0, span = ctx.span ?? 4;
    const out: Candidate[] = [];
    const prevL = longest(ctx);
    // the bars shorten: a chain or two less than the bar below (the first round keeps it)
    const want = step === 0 ? prevL : prevL - 2;
    if (step === 0) {
      if (!loneSpokes(ctx)) return out;
      for (const F of vals(fixed, 'fan', range(2, 6)).map(Number)) {
        for (const L of vals(fixed, 'ch', range(2, 15)).map(Number)) {
          const ops = overRuns(ctx.prev.entries, L, () => [{ k: 'into', place: { to: 'st' }, items: [st(P('dc'), F)] }]);
          if (ops) out.push({ params: { fan: F, ch: L, rounds: span }, ops, cost: 0.02 * Math.abs(L - want) + 0.02 * Math.abs(F - 4) });
        }
      }
      return out;
    }
    const rs = ctx.prev.kind === 'lace' ? runsOf(ctx.prev.entries) : null;
    if (!rs || rs.some((r) => r.run < 2)) return out;
    const hole = step === span - 1 && num(fixed.hole, 0) === 1;
    const two = (): Op => ({ k: 'into', place: { to: 'st' }, items: [st(P('dc'), 2)] });
    for (const L of vals(fixed, 'ch', range(2, 15)).map(Number)) {
      const ops = overRuns(ctx.prev.entries, L, (W) => {
        // 2 dc in each of the first two and the last two (a wedge of 2 or 3: in each stitch), dc in the rest
        const ends = Math.min(2, Math.floor(W / 2)), mid = W - 2 * ends;
        const w: Op[] = Array.from({ length: ends }, two);
        if (hole) {
          // the middle split by `ch 2, sk 2`: an even number either side
          if (mid < 4 || mid % 2) return null;
          const a = (mid - 2) / 2;
          w.push({ k: 'each', s: P('dc'), count: a }, { k: 'ch', n: 2 }, { k: 'skipSt', n: 2 }, { k: 'each', s: P('dc'), count: a });
        } else if (mid > 0) w.push({ k: 'each', s: P('dc'), count: mid });
        w.push(...Array.from({ length: ends }, two));
        return w;
      });
      if (ops) out.push({ params: { ch: L, ...(hole ? { hole: 1 } : {}) }, ops, cost: 0.02 * Math.abs(L - want) });
    }
    return out;
  },
};

export const WEDGEWHEEL_MOTIFS = { stackspokes, wedgefan };
