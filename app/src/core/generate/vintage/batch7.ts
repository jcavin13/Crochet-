/**
 * Round types of corpus batch 7 (docs/corpus_batch7.md, "Round types and design principles seen"):
 *
 *   wedgestar  the solid wedge star of Priscilla Fig. 80 (1915), Rnds 2–21: sc wedges with a chain
 *              corner between them, each wedge growing by 2 sc a round (a flat k-gon of sc), then
 *              the wedge-to-mesh trade — a wedge loses 2 sc a round while one chain loop is added
 *              beside it, until the solid star stands in an even net.
 *   gaps       the gap round (Beeton's wheel No. 1/8, Rnd 2; Clark No. 4): stitches worked between
 *              the stitches of the round below, never on them — the classic cap on a round of tall
 *              stitches; 2 in every gap doubles the count.
 *   pairmesh   the treble-pair mesh with chain windows (Fig. 80, Rnd 28; Fig. 76): a pair of tall
 *              stitches, a short chain, a stitch passed over.
 */
import type { Entry, Height, Op, ParamValue, RoundParams } from '../types';
import { P, allowedHeights, num, range, st, stitchCount, type Candidate, type Motif, type MotifCtx } from '../motifkit';

const fmtCh = (v: ParamValue) => `ch ${v}`;
const stepOf = (ctx: MotifCtx) => ctx.step ?? 0;
const vals = (fixed: RoundParams, key: string, auto: ParamValue[]) => (key in fixed ? [fixed[key]] : auto);

const FIG80 = {
  book: 'The Priscilla Crochet Book: Centrepieces and Doilies', year: 1915, piece: 'Doily, Figure 80', slug: 'vintage-priscilla-star-mesh-doily-5',
};

/**
 * One repeat of a wedge round read as: a lead run of stitches, then spaces with single anchors
 * between them, then a trailing run (the left end of the next repeat's wedge). Null when the repeat
 * is not of that shape.
 */
function wedgeShape(prev: Entry[]): { lead: number; sps: number[]; trail: number } | null {
  let i = 0, lead = 0;
  while (i < prev.length && prev[i].kind === 'st') { lead++; i++; }
  const sps: number[] = [];
  while (i < prev.length && prev[i].kind === 'sp') {
    sps.push((prev[i] as { len: number }).len);
    i++;
    if (i < prev.length && prev[i].kind === 'st' && i + 1 < prev.length && prev[i + 1].kind === 'sp') i++;
  }
  let trail = 0;
  while (i < prev.length && prev[i].kind === 'st') { trail++; i++; }
  if (i !== prev.length || !sps.length || lead + trail < 1) return null;
  return { lead, sps, trail };
}

/* ================================================================== wedge star (Fig. 80) */

const wedgestar: Motif = {
  id: 'wedgestar', label: 'Wedge star', texture: 'solid', accepts: ['lace', 'ring'],
  blurb: 'Solid sc wedges with a chain corner between them, each wedge 2 sc wider every round — a flat star of k points; then, if you like, each wedge loses 2 sc a round while a chain loop grows beside it, until the star stands in an even net.',
  params: [
    { key: 'grow', label: 'Star rounds', values: range(1, 12) },
    { key: 'taper', label: 'Rounds trading wedge for mesh', values: range(0, 12), format: (v) => (num(v) ? String(v) : 'none') },
    { key: 'form', label: 'Corner', values: ['centred', 'spiral'], format: (v) => (v === 'spiral' ? 'sk 1, 3 sc in the corner (the points turn a little)' : '(sc, ch, sc) in the corner (straight points)') },
    { key: 'q', label: 'sc in each corner loop (first round)', values: [2, 3, 4, 5] },
    { key: 'c', label: 'Corner chain', values: range(2, 5), format: fmtCh },
    { key: 'ch', label: 'Mesh loop', values: range(3, 8), format: fmtCh },
  ],
  credit: { ...FIG80, rounds: 'Rnds 2–21' },
  span: (f) => Math.max(1, num(f.grow, 4) + num(f.taper, 0)),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx);
    const grow = num(fixed.grow, Math.max(1, (ctx.span ?? 4) - num(fixed.taper, 0)));
    const prev = ctx.prev.entries;
    if (step === 0) {
      // the first round: q sc in each loop of the round below (or in the ring), ch c
      for (const q of vals(fixed, 'q', [2, 3, 4, 5]).map(Number)) {
        for (const c of vals(fixed, 'c', range(2, 5)).map(Number)) {
          const cost = 0.02 * Math.abs(q - 3) + 0.02 * Math.abs(c - 3);
          if (ctx.prev.kind === 'ring') {
            const ops: Op[] = [{ k: 'into', place: { to: 'ring' }, items: [st(P('sc'), q)] }, { k: 'ch', n: c }];
            for (const rc of 'ringCh' in fixed ? [num(fixed.ringCh)] : range(4, 10)) out.push({ params: { q, c, ringCh: rc }, ops, ringChains: rc, cost: cost + 0.01 * rc });
            continue;
          }
          const ops: Op[] = [];
          let ok = true;
          for (const e of prev) {
            if (e.kind === 'sp') ops.push({ k: 'into', place: { to: 'sp', len: e.len }, items: [st(P('sc'), q)] }, { k: 'ch', n: c });
            else if (e.kind === 'st') ops.push({ k: 'skipSt', n: 1 });
            else ok = false;
          }
          if (ok && ops.some((o) => o.k === 'into')) out.push({ params: { q, c }, ops, cost });
        }
      }
      return out;
    }
    const shape = wedgeShape(prev);
    if (!shape) return out;
    const { lead, sps, trail } = shape;
    if (step < grow) {
      // a star round: every wedge stitch worked, the corner widened by 2
      if (sps.length !== 1) return out;
      const c0 = sps[0];
      for (const form of vals(fixed, 'form', ['centred', 'spiral'])) {
        for (const c of vals(fixed, 'c', [c0]).map(Number)) {
          const ops: Op[] = [];
          if (form === 'spiral') {
            // sk 1, sc in the rest, 3 sc in the corner, ch c (Fig. 80: the points turn a stitch a round)
            if (trail) continue; // a spiral round follows a spiral or a first round (no trailing run)
            ops.push({ k: 'skipSt', n: 1 });
            if (lead > 1) ops.push({ k: 'each', s: P('sc'), count: lead - 1 });
            ops.push({ k: 'into', place: { to: 'sp', len: c0 }, items: [st(P('sc'), 3)] }, { k: 'ch', n: c });
          } else {
            // sc in each st, (sc, ch c, sc) in the corner: the wedge grows by one at each end
            if (lead) ops.push({ k: 'each', s: P('sc'), count: lead });
            ops.push({ k: 'into', place: { to: 'sp', len: c0 }, items: [st(P('sc')), { k: 'ch', n: c }, st(P('sc'))] });
            if (trail) ops.push({ k: 'each', s: P('sc'), count: trail });
          }
          out.push({ params: { form, c }, ops, cost: form === 'spiral' ? 0.02 : 0 });
        }
      }
      return out;
    }
    // a taper round: the wedge loses one stitch at each end, a loop is added beside it, every space
    // below gets an sc and a loop
    const W = lead + trail;
    if (W < 3) return out;
    const L0 = Math.max(...sps);
    for (const L of vals(fixed, 'ch', range(Math.max(3, L0 - 1), Math.min(8, L0 + 3))).map(Number)) {
      const ops: Op[] = [];
      // `sc in next 17 sts, ch 5, sk next st, sc in next ch-5 sp` (Fig. 80's order: the chain first)
      if (trail) {
        if (lead - 1 > 0) ops.push({ k: 'each', s: P('sc'), count: lead - 1 });
      } else {
        ops.push({ k: 'skipSt', n: 1 });
        if (lead - 2 > 0) ops.push({ k: 'each', s: P('sc'), count: lead - 2 });
      }
      ops.push({ k: 'ch', n: L }, { k: 'skipSt', n: 1 });
      sps.forEach((len, k) => {
        if (k > 0) ops.push({ k: 'skipSt', n: 1 });
        ops.push({ k: 'into', place: { to: 'sp', len }, items: [st(P('sc'))] }, { k: 'ch', n: L });
      });
      if (trail) { ops.push({ k: 'skipSt', n: 1 }); if (trail - 1 > 0) ops.push({ k: 'each', s: P('sc'), count: trail - 1 }); }
      // a wedge left with no stitch is not a wedge: the planner keeps at least one
      if (W - 2 < 1) continue;
      out.push({ params: { ch: L }, ops, cost: 0.02 * Math.abs(L - 5) });
    }
    return out;
  },
};

/* ================================================================== gap round (Beeton, Clark) */

const gaps: Motif = {
  id: 'gaps', label: 'Gap round', texture: 'solid', accepts: ['solid'],
  blurb: 'Stitches worked between the stitches of the round below, never into them — 2 dc in every gap doubles the count; the classic cap on a round of tall stitches.',
  params: [
    { key: 'st', label: 'Stitch', values: ['sc', 'hdc', 'dc'] },
    { key: 'k', label: 'Stitches in each gap', values: [1, 2, 3] },
    { key: 'every', label: 'Gaps used', values: [1, 2, 3], format: (v) => (num(v) === 1 ? 'every gap' : `every ${num(v) === 2 ? '2nd' : '3rd'} gap`) },
  ],
  credit: { book: "Beeton's Book of Needlework", year: 1870, piece: 'Wheel No. 1/8', slug: 'vintage-beeton-doyley-gap-wheel-28', rounds: 'Rnd 2' },
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const a = stitchCount(ctx.prev.entries);
    if (a < 1 || ctx.prev.entries.some((e) => e.kind !== 'st')) return out;
    for (const h of vals(fixed, 'st', allowedHeights(ctx, ['sc', 'hdc', 'dc'])).map((v) => v as Height)) {
      for (const k of vals(fixed, 'k', [1, 2, 3]).map(Number)) {
        for (const every of vals(fixed, 'every', [1, 2, 3]).map(Number)) {
          if (a % every) continue;
          const ops: Op[] = [];
          for (let j = 0; j < a / every; j++) {
            if (every > 1) ops.push({ k: 'skipSt', n: every - 1 });
            ops.push({ k: 'into', place: { to: 'st', between: true }, items: [st(P(h), k)] });
          }
          out.push({ params: { st: h, k, every }, ops, cost: 0.03 * (every - 1) + (k === 2 ? 0 : 0.02) });
        }
      }
    }
    return out;
  },
};

/* ================================================================== treble-pair mesh (Fig. 80, Fig. 76) */

const pairmesh: Motif = {
  id: 'pairmesh', label: 'Pair mesh', texture: 'lacy', accepts: ['solid'],
  blurb: 'A pair of tall stitches, a short chain window, a stitch passed over — an even mesh of pairs; a round of dc into every stitch and chain closes it again.',
  params: [
    { key: 'st', label: 'Stitch', values: ['dc', 'tr'] },
    { key: 'ch', label: 'Window', values: [1, 2, 3], format: fmtCh },
    { key: 'skip', label: 'Passed over', values: [1, 2], format: (v) => `${v} st` },
  ],
  credit: { ...FIG80, rounds: 'Rnd 28', also: ['vintage-priscilla-pair-wheel-6'] },
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const a = stitchCount(ctx.prev.entries);
    if (ctx.prev.entries.some((e) => e.kind !== 'st')) return out;
    for (const h of vals(fixed, 'st', allowedHeights(ctx, ['dc', 'tr'])).map((v) => v as Height)) {
      for (const s of vals(fixed, 'skip', [1, 2]).map(Number)) {
        if (a % (2 + s)) continue;
        for (const c of vals(fixed, 'ch', [1, 2, 3]).map(Number)) {
          const ops: Op[] = [];
          for (let j = 0; j < a / (2 + s); j++) ops.push({ k: 'each', s: P(h), count: 2 }, { k: 'ch', n: c }, { k: 'skipSt', n: s });
          out.push({ params: { st: h, ch: c, skip: s }, ops, cost: 0.02 * Math.abs(c - 2) + 0.02 * (s - 1) });
        }
      }
    }
    return out;
  },
};

export const BATCH7_MOTIFS = { wedgestar, gaps, pairmesh };
export const BATCH7_ORDER = ['wedgestar', 'gaps', 'pairmesh'] as const;
