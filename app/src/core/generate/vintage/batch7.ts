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
 * One repeat of a wedge round read as: a lead run of stitches, then groups of spaces (single anchor
 * stitches between them) each followed by a run — a whole wedge, or for the last group the trailing
 * run (the left end of the next repeat's wedge, 0 when there is none). A repeat of the first round
 * over several loops holds several wedges. Null when the repeat is not of that shape.
 */
function wedgeShape(prev: Entry[]): { lead: number; segs: { sps: number[]; run: number }[] } | null {
  let i = 0, lead = 0;
  while (i < prev.length && prev[i].kind === 'st') { lead++; i++; }
  const segs: { sps: number[]; run: number }[] = [];
  while (i < prev.length && prev[i].kind === 'sp') {
    const sps: number[] = [];
    while (i < prev.length && prev[i].kind === 'sp') {
      sps.push((prev[i] as { len: number }).len);
      i++;
      if (i < prev.length && prev[i].kind === 'st' && i + 1 < prev.length && prev[i + 1].kind === 'sp') i++;
    }
    let run = 0;
    while (i < prev.length && prev[i].kind === 'st') { run++; i++; }
    segs.push({ sps, run });
  }
  if (i !== prev.length || !segs.length || lead + segs[segs.length - 1].run < 1) return null;
  return { lead, segs };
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
          // a point on every loop of a repeat makes a star of many points that grows fast: the planner
          // prefers one point a repeat (below) when both are flat
          const many = prev.filter((e) => e.kind === 'sp').length > 1;
          if (ok && ops.some((o) => o.k === 'into')) out.push({ params: { q, c }, ops, cost: cost + (many ? 0.15 : 0) });
        }
        // over several loops a repeat: one wedge in the first loop and a chain across the rest (a
        // star of n points rather than a point on every loop)
        const loops = prev.filter((e) => e.kind === 'sp');
        const f = prev.findIndex((e) => e.kind === 'sp');
        if (loops.length > 1 && prev.every((e) => e.kind === 'sp' || e.kind === 'st')) {
          const across = prev.slice(f + 1).reduce((a, e) => a + (e.kind === 'sp' ? e.len : 1), 0) + f;
          for (const c of 'c' in fixed ? [num(fixed.c)] : [across - 1, across, across + 1, across + 2].filter((x) => x >= 3)) {
            const ops: Op[] = [];
            // (the anchors between the loops go unsaid: `ch 18, sk next 4 ch-3 sps`)
            ops.push({ k: 'into', place: { to: 'sp', len: (prev[f] as { len: number }).len }, items: [st(P('sc'), q)] }, { k: 'ch', n: c });
            for (const e of prev.slice(f + 1)) {
              if (e.kind !== 'sp') continue;
              const last = ops[ops.length - 1];
              if (last.k === 'skipSp' && last.len === e.len) last.n = (last.n ?? 1) + 1;
              else ops.push({ k: 'skipSp', len: e.len });
            }
            out.push({ params: { q, c }, ops, cost: 0.02 * Math.abs(q - 3) + 0.02 * Math.abs(c - across) + 0.02 });
          }
        }
      }
      return out;
    }
    const shape = wedgeShape(prev);
    if (!shape) return out;
    const { lead, segs } = shape;
    const trail = segs[segs.length - 1].run;
    const mids = segs.slice(0, -1).map((g) => g.run);
    if (step < grow) {
      // a star round: every wedge stitch worked, each corner widened by 2
      if (segs.some((g) => g.sps.length !== 1) || mids.some((w) => w < 1)) return out;
      const c0 = segs[0].sps[0];
      for (const form of vals(fixed, 'form', ['centred', 'spiral'])) {
        for (const c of vals(fixed, 'c', [c0]).map(Number)) {
          const ops: Op[] = [];
          if (form === 'spiral') {
            // sk 1, sc in the rest, 3 sc in the corner, ch c (Fig. 80: the points turn a stitch a round)
            if (trail || lead < 1) continue; // a spiral round follows a spiral or a first round (no trailing run)
            segs.forEach((g, k) => {
              const w = k === 0 ? lead : segs[k - 1].run;
              ops.push({ k: 'skipSt', n: 1 });
              if (w > 1) ops.push({ k: 'each', s: P('sc'), count: w - 1 });
              ops.push({ k: 'into', place: { to: 'sp', len: g.sps[0] }, items: [st(P('sc'), 3)] }, { k: 'ch', n: c });
            });
          } else {
            // sc in each st, (sc, ch c, sc) in the corner: each wedge grows by one at each end
            if (lead) ops.push({ k: 'each', s: P('sc'), count: lead });
            for (const g of segs) {
              ops.push({ k: 'into', place: { to: 'sp', len: g.sps[0] }, items: [st(P('sc')), { k: 'ch', n: c }, st(P('sc'))] });
              if (g.run) ops.push({ k: 'each', s: P('sc'), count: g.run });
            }
          }
          out.push({ params: { form, c }, ops, cost: form === 'spiral' ? 0.02 : 0 });
        }
      }
      return out;
    }
    // a taper round: each wedge loses one stitch at each end, a loop is added beside it, every space
    // below gets an sc and a loop
    const W = lead + trail;
    if (W < 3 || mids.some((w) => w < 3)) return out;
    const L0 = Math.max(...segs.flatMap((g) => g.sps));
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
      segs.forEach((g, k) => {
        // (the sc between two loops below is passed unsaid: `ch 5, sc in next ch-5 sp`)
        for (const len of g.sps) ops.push({ k: 'into', place: { to: 'sp', len }, items: [st(P('sc'))] }, { k: 'ch', n: L });
        if (k < segs.length - 1) {
          // a whole wedge inside the repeat
          ops.push({ k: 'skipSt', n: 1 }, { k: 'each', s: P('sc'), count: g.run - 2 }, { k: 'ch', n: L }, { k: 'skipSt', n: 1 });
        }
      });
      if (trail) { ops.push({ k: 'skipSt', n: 1 }); if (trail - 1 > 0) ops.push({ k: 'each', s: P('sc'), count: trail - 1 }); }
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

/* ================================================================== gap shells (Priscilla Fig. 67) */

/**
 * Shells set in the gaps (Priscilla Fig. 67, Rnd 4: `*12 dc between 3rd and 4th sts, sl st between
 * 3rd and 4th sts* x6` over 6 groups of 6 dc): each group of the solid round below takes a shell in
 * the gap at its middle and a slip stitch in the gap after it, so the shell doubles the group and
 * sits centred on it without using any of its stitches.
 */
const gapshells: Motif = {
  id: 'gapshells', label: 'Gap shells', texture: 'solid', accepts: ['solid'],
  blurb: 'A shell in the gap at the middle of each group of the round below and a slip stitch in the gap between groups — the shell sits centred on its group without using any of its stitches (a rosette of round petals).',
  params: [
    { key: 'st', label: 'Stitch', values: ['dc', 'tr'] },
    { key: 'size', label: 'Stitches in each shell', values: [7, 8, 9, 10, 11, 12] },
    { key: 'per', label: 'Shells per repeat', values: [1, 2, 3] },
  ],
  credit: { book: 'The Priscilla Crochet Book: Centrepieces and Doilies', year: 1915, piece: 'Figure 67, doily', slug: 'vintage-priscilla-gap-shell-rosette-6', rounds: 'Rnd 4' },
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const a = stitchCount(ctx.prev.entries);
    if (a < 4 || ctx.prev.entries.some((e) => e.kind !== 'st')) return out;
    for (const h of vals(fixed, 'st', allowedHeights(ctx, ['dc', 'tr'])).map((v) => v as Height)) {
      for (const per of vals(fixed, 'per', [1, 2, 3]).map(Number)) {
        if (a % per) continue;
        const g = a / per;
        // a group of 4 – 8 stitches, the shell gap at its middle (an even group: the shell centred)
        if (g < 4 || g > 8) continue;
        const left = Math.floor(g / 2), right = g - left;
        for (const size of vals(fixed, 'size', [7, 8, 9, 10, 11, 12]).map(Number)) {
          if (size < g) continue;
          const ops: Op[] = [];
          for (let j = 0; j < per; j++) {
            if (left > 1) ops.push({ k: 'skipSt', n: left - 1 });
            ops.push({ k: 'into', place: { to: 'st', between: true }, items: [st(P(h), size)] });
            if (right > 1) ops.push({ k: 'skipSt', n: right - 1 });
            ops.push({ k: 'slip', count: 1, between: true });
          }
          out.push({ params: { st: h, size, per }, ops, cost: 0.02 * Math.abs(size - 2 * g) + (g % 2 ? 0.1 : 0) });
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
        // g pairs a repeat, each passing over s stitches; a repeat that does not divide passes over
        // one stitch more after some pairs (only the remainder), spread evenly (the cost says so)
        for (const g of [Math.floor(a / (2 + s))]) {
          const extra = a - g * (2 + s);
          if (g < 1 || extra > g) continue;
          for (const c of vals(fixed, 'ch', [1, 2, 3]).map(Number)) {
            const ops: Op[] = [];
            for (let j = 0; j < g; j++) {
              const more = extra && Math.floor(((j + 1) * extra) / g) > Math.floor((j * extra) / g) ? 1 : 0;
              ops.push({ k: 'each', s: P(h), count: 2 }, { k: 'ch', n: c }, { k: 'skipSt', n: s + more });
            }
            out.push({ params: { st: h, ch: c, skip: s }, ops, cost: 0.02 * Math.abs(c - 2) + 0.02 * (s - 1) + (extra ? 0.05 + 0.02 * extra : 0) });
          }
        }
      }
    }
    return out;
  },
};

export const BATCH7_MOTIFS = { wedgestar, gaps, gapshells, pairmesh };
export const BATCH7_ORDER = ['wedgestar', 'gaps', 'gapshells', 'pairmesh'] as const;
