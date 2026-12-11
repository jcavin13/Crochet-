/**
 * Round types of the round catalogue (docs/round_catalogue.md) built after corpus batch 7:
 *
 *   exchange   counterchange wedges (#3, #32; Priscilla plate doily Rnds 10–13, C&D Figs. 57–58):
 *              a solid wedge on a band narrows by one stitch each side a round while a new block
 *              grows in its gore by a stitch each side (one stitch in each bar space beside it), the
 *              bars either side lengthening — after a few rounds the solid blocks have moved half a
 *              repeat round: a diamond band without colour.
 *   crownpoint wedge points crowned by a tall fan (#7; C&D Fig. 72 Rnds 13–18): dc wedges narrowed
 *              by one stitch each side a round between chain bars anchored by an sc in the middle of
 *              each gore (`sc in next sc`), the bars one chain longer a round; on the last round the
 *              point (a pair of dc with ch 2 between) carries a fan of tall stitches with ch 1
 *              between — the point turns into a scallop.
 */
import type { Entry, Height, Op, ParamValue, RoundParams, Stitch } from '../types';
import { P, allowedHeights, mirrored, num, range, spread, st, stAxes, stitchCount, symBlocks, type Candidate, type Motif, type MotifCtx } from '../motifkit';

const fmtCh = (v: ParamValue) => `ch ${v}`;
const stepOf = (ctx: MotifCtx) => ctx.step ?? 0;
const vals = (fixed: RoundParams, key: string, auto: ParamValue[]) => (key in fixed ? [fixed[key]] : auto);
const S = (t: Height): Stitch => ({ t });

function pushEach(ops: Op[], s: Stitch, n = 1) {
  if (n <= 0) return;
  const last = ops[ops.length - 1];
  if (last?.k === 'each' && JSON.stringify(last.s) === JSON.stringify(s)) last.count += n;
  else ops.push({ k: 'each', s, count: n });
}
function pushSkip(ops: Op[], n: number) {
  if (n <= 0) return;
  const last = ops[ops.length - 1];
  if (last?.k === 'skipSt' && last.rnd === undefined) last.n += n;
  else ops.push({ k: 'skipSt', n });
}

/** One repeat read as runs of stitches each followed by one space: [{ run, sp }], or null. */
function runs(prev: Entry[]): { run: number; sp: number }[] | null {
  const out: { run: number; sp: number }[] = [];
  let run = 0;
  for (const e of prev) {
    if (e.kind === 'st') run++;
    else { out.push({ run, sp: e.len }); run = 0; }
  }
  return run === 0 && out.length ? out : null;
}

/**
 * Engine 8: the starts of `per` wedges of `W` stitches on `a` stitches symmetric about a mirror axis
 * of the band below, with 1 – 3 stitches skipped after each wedge (the last gap runs on into the
 * leading skip of the next repeat).
 */
export function symWedges(ctx: MotifCtx, a: number, per: number, W: number, gaps: [number, number] = [1, 3]): number[][] {
  if ((ctx.engine ?? 0) < 8 || !mirrored(ctx.prev)) return [];
  return symBlocks(a, per, W, stAxes(ctx.prev)).filter((xs) => xs.every((x, k) => {
    const g = (k + 1 < xs.length ? xs[k + 1] : a + xs[0]) - x - W;
    return g >= gaps[0] && g <= gaps[1];
  }));
}

/** The first round of both layers: wedges of W stitches on a solid band, `ch L` over a short skip (plate doily Rnd 10). */
function wedgeRound(ctx: MotifCtx, fixed: RoundParams, hs: Height[], minW: (span: number) => number, extra: (W: number, L: number, g: number) => number, params: (h: Height, W: number, per: number, L: number) => RoundParams): Candidate[] {
  const out: Candidate[] = [];
  if (ctx.prev.entries.some((e) => e.kind !== 'st')) return out;
  const a = stitchCount(ctx.prev.entries);
  const span = ctx.span ?? 3;
  for (const h of vals(fixed, 'st', allowedHeights(ctx, hs)).map(String) as Height[]) {
    for (const per of vals(fixed, 'per', [1, 2]).map(Number)) {
      const seg = spread(a, per);
      for (const W of vals(fixed, 'width', range(3, 16)).map(Number)) {
        if (W < minW(span) && !('width' in fixed)) continue;
        if (seg.some((len) => len - W < 1 || len - W > 3)) continue;
        for (const L of vals(fixed, 'ch', range(3, 9)).map(Number)) {
          const ops: Op[] = [];
          for (const len of seg) { pushEach(ops, S(h), W); ops.push({ k: 'ch', n: L }); pushSkip(ops, len - W); }
          out.push({ params: params(h, W, per, L), ops, cost: extra(W, L, seg[0] - W) });
          // engine 8, mirror axes on the band: the wedges also centred on every axis (a leading skip;
          // the later rounds narrow each wedge evenly both sides, so they keep it) — issues G10
          for (const xs of symWedges(ctx, a, per, W)) {
            if (xs[0] === 0) continue;
            const so: Op[] = [];
            pushSkip(so, xs[0]);
            xs.forEach((x, k) => { pushEach(so, S(h), W); so.push({ k: 'ch', n: L }); pushSkip(so, (k + 1 < xs.length ? xs[k + 1] : a) - x - W); });
            out.push({ params: params(h, W, per, L), ops: so, cost: extra(W, L, seg[0] - W) + 0.02 });
          }
        }
      }
    }
  }
  return out;
}

/* ================================================================== counterchange (#3, #32) */

const exchange: Motif = {
  id: 'exchange', label: 'Counterchange wedges', texture: 'lacy', accepts: ['solid'],
  blurb: 'Solid wedges with a chain bar between them on the first round; then each wedge narrows by a stitch each side while a new block grows in its gore — one stitch in each bar space beside it — and the bars lengthen, until the solid blocks have moved half a repeat round: a diamond band without colour.',
  params: [
    { key: 'st', label: 'Stitch', values: ['dc', 'sc'] },
    { key: 'width', label: 'First wedge', values: range(3, 16), format: (v) => `${v} sts` },
    { key: 'per', label: 'Wedges per repeat', values: [1, 2] },
    { key: 'ch', label: 'Bar length', values: range(3, 9), format: fmtCh },
    { key: 'rounds', label: 'Rounds', values: [2, 3, 4, 5] },
  ],
  credit: { book: 'The Priscilla Crochet Book: Centrepieces and Doilies', year: 1915, piece: 'Plate doily, Figure 49', slug: 'vintage-priscilla-plate-doily-15', rounds: 'Rnds 10–13' },
  span: (f) => num(f.rounds, 4),
  candidates(ctx, fixed) {
    const step = stepOf(ctx);
    // the old wedge keeps at least one stitch to the last round: W − 2·(span − 2) ≥ 1
    if (step === 0) {
      return wedgeRound(ctx, fixed, ['dc', 'sc'], (span) => Math.max(3, 2 * (span - 2) + 1),
        (W, L, g) => 0.03 * Math.abs(g - 2) + 0.02 * Math.abs(L - 5) + 0.01 * W,
        (h, W, per, L) => ({ st: h, width: W, per, ch: L, rounds: ctx.span ?? 4 }));
    }
    const first = ctx.history?.[ctx.index - step];
    if (!first) return [];
    const h = String(first.params.st ?? 'dc') as Height;
    const per = num(first.params.per, 1);
    const rs = runs(ctx.prev.entries);
    // step 1: per × [wedge, bar]; later: per × [wedge, bar, block, bar]
    if (!rs || rs.length !== per * (step === 1 ? 1 : 2)) return [];
    const prevL = Math.max(...rs.map((r) => r.sp));
    const out: Candidate[] = [];
    for (const L of vals(fixed, 'ch', range(3, 9)).map(Number)) {
      const ops: Op[] = [];
      for (let b = 0; b < per; b++) {
        const w = step === 1 ? rs[b] : rs[2 * b], blk = step === 1 ? undefined : rs[2 * b + 1];
        // the old wedge: a stitch off each side (two left: one; one left: it stays, a spoke)
        if (w.run >= 3) { pushSkip(ops, 1); pushEach(ops, S(h), w.run - 2); pushSkip(ops, 1); }
        else if (w.run === 2) { pushSkip(ops, 1); pushEach(ops, S(h), 1); }
        else pushEach(ops, S(h), w.run);
        ops.push({ k: 'ch', n: L });
        // the new block: a stitch in the bar space each side of it, a stitch on each of its stitches
        ops.push({ k: 'into', place: { to: 'sp', len: w.sp }, items: [st(P(h))] });
        if (blk) {
          pushEach(ops, S(h), blk.run);
          ops.push({ k: 'into', place: { to: 'sp', len: blk.sp }, items: [st(P(h))] });
        }
        ops.push({ k: 'ch', n: L });
      }
      out.push({ params: { ch: L }, ops, cost: 0.03 * Math.abs(L - prevL - 1) });
    }
    return out;
  },
};

/* ================================================================== crowned points (#7) */

const crownpoint: Motif = {
  id: 'crownpoint', label: 'Crowned points', texture: 'lacy', accepts: ['solid'],
  blurb: 'Solid dc wedges narrowed by a stitch each side every round between chain bars anchored by an sc in the middle of each gore, the bars a chain longer a round; on the last round each point carries a fan of tall stitches with ch 1 between — the point turns into a scallop.',
  params: [
    { key: 'width', label: 'First wedge', values: range(4, 14), format: (v) => `${v} dc` },
    { key: 'per', label: 'Points per repeat', values: [1, 2] },
    { key: 'ch', label: 'Bar length', values: range(3, 9), format: fmtCh },
    { key: 'fan', label: 'Stitches in the crown', values: range(5, 13), format: (v) => `${v} tall sts` },
    { key: 'tall', label: 'Crown stitch', values: ['tr', 'dtr'] },
    { key: 'rounds', label: 'Rounds', values: [3, 4, 5, 6] },
  ],
  credit: { book: 'The Priscilla Crochet Book: Centrepieces and Doilies', year: 1915, piece: 'Centrepiece with Coronation Cord, Figure 72', slug: '', rounds: 'Rnds 13–18' },
  span: (f) => num(f.rounds, 4),
  candidates(ctx, fixed) {
    const step = stepOf(ctx), span = ctx.span ?? 4;
    // the first round: dc wedges, ch L, sk g, sc in next st, ch L, sk g' (the gore anchor)
    if (step === 0) {
      const out: Candidate[] = [];
      if (ctx.prev.entries.some((e) => e.kind !== 'st')) return out;
      const a = stitchCount(ctx.prev.entries);
      for (const per of vals(fixed, 'per', [1, 2]).map(Number)) {
        const seg = spread(a, per);
        for (const W of vals(fixed, 'width', range(4, 14)).map(Number)) {
          // narrowed 2 a round (rounds 1 … span − 3) to 3 or 4, the point round's `sk 1, dc, ch 2, dc`
          if (W - 2 * (span - 3) !== 3 && W - 2 * (span - 3) !== 4 && !('width' in fixed)) continue;
          for (const len of [seg[0]]) {
            const g = len - W - 1;
            if (g < 2 || g > 8 || seg.some((x) => x !== len)) continue;
            const gl = Math.floor(g / 2), gr = g - gl;
            for (const L of vals(fixed, 'ch', range(3, 9)).map(Number)) {
              const ops: Op[] = [];
              for (let b = 0; b < per; b++) {
                pushEach(ops, S('dc'), W); ops.push({ k: 'ch', n: L }); pushSkip(ops, gl);
                pushEach(ops, S('sc'), 1); ops.push({ k: 'ch', n: L }); pushSkip(ops, gr);
              }
              out.push({ params: { width: W, per, ch: L, rounds: span }, ops, cost: 0.03 * Math.abs(gl - 3) + 0.02 * Math.abs(L - 3) });
            }
          }
        }
      }
      return out;
    }
    const first = ctx.history?.[ctx.index - step];
    if (!first) return [];
    const per = num(first.params.per, 1);
    const rs = runs(ctx.prev.entries);
    // per × [wedge, bar, sc, bar] (the point round: [dc, ch 2, dc] reads as two runs of one)
    if (!rs) return [];
    const out: Candidate[] = [];
    const last = step === span - 1, point = step === span - 2;
    if (last) {
      // the crown: per × [dc, sp 2, dc, sp, sc, sp]
      if (rs.length !== 3 * per) return [];
      for (const tall of vals(fixed, 'tall', ['tr', 'dtr']).map(String) as ('tr' | 'dtr')[]) {
        for (const F of vals(fixed, 'fan', range(5, 13)).map(Number)) {
          for (const L of vals(fixed, 'ch', range(3, 9)).map(Number)) {
            const ops: Op[] = [];
            for (let b = 0; b < per; b++) {
              const pt = rs[3 * b], gap = rs[3 * b + 1];
              pushSkip(ops, pt.run);
              const items = [];
              for (let j = 0; j < F; j++) { items.push(st({ t: tall })); if (j + 1 < F) items.push({ k: 'ch' as const, n: 1 }); }
              ops.push({ k: 'into', place: { to: 'sp', len: pt.sp }, items });
              pushSkip(ops, gap.run);
              ops.push({ k: 'ch', n: L }, { k: 'skipSp', len: gap.sp }, { k: 'into', place: { to: 'st' }, items: [st(P('sc'))] }, { k: 'ch', n: L }, { k: 'skipSp', len: rs[3 * b + 2].sp });
            }
            out.push({ params: { tall, fan: F, ch: L }, ops, cost: 0.02 * Math.abs(F - 13) + 0.02 * Math.abs(L - 5) + (tall === 'dtr' ? 0 : 0.05) });
          }
        }
      }
      return out;
    }
    if (rs.length !== 2 * per) return [];
    const prevL = Math.max(...rs.map((r) => r.sp));
    for (const L of vals(fixed, 'ch', range(3, 9)).map(Number)) {
      const ops: Op[] = [];
      let ok = true;
      for (let b = 0; b < per; b++) {
        const w = rs[2 * b], anchor = rs[2 * b + 1];
        if (anchor.run !== 1) { ok = false; break; }
        if (point) {
          // the point round: `sk 1, dc in next st, ch 2, dc in next st` over the last 3 – 4 wedge stitches
          if (w.run < 3 || w.run > 4) { ok = false; break; }
          pushSkip(ops, 1); pushEach(ops, S('dc'), 1); ops.push({ k: 'ch', n: 2 });
          if (w.run === 4) pushSkip(ops, 1);
          pushEach(ops, S('dc'), 1);
        } else {
          if (w.run < 5) { ok = false; break; }
          pushSkip(ops, 1); pushEach(ops, S('dc'), w.run - 2); pushSkip(ops, 1);
        }
        ops.push({ k: 'ch', n: L }, { k: 'skipSp', len: w.sp }, { k: 'into', place: { to: 'st' }, items: [st(P('sc'))] }, { k: 'ch', n: L }, { k: 'skipSp', len: anchor.sp });
      }
      if (!ok) continue;
      out.push({ params: { ch: L }, ops, cost: 0.03 * Math.abs(L - prevL - 1) });
    }
    return out;
  },
};

export const BATCH8_MOTIFS = { exchange, crownpoint };
export const BATCH8_ORDER = ['exchange', 'crownpoint'] as const;
