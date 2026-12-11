/**
 * Vintage layers: techniques mined from the 1847–1915 corpus (core/mine, docs/technique_mining.md)
 * that the designer did not have, as motif rules with interfaces, free parameters and flatness-
 * aware candidates like every other motif. Several are multi-round layers (`span`): one layer emits
 * k rounds, each solved on top of the one before; `ctx.step` says which round is being made and
 * `key@j` parameters pin a value for round j only (generate.ts `stepParams`).
 *
 * Each layer's vintage parameters are one point of its space; vintage.test.ts checks that with
 * them it reproduces the source rounds' signatures exactly.
 */
import type { Entry, Height, Item, Op, ParamValue, RoundParams } from '../types';
import {
  P, allowedHeights, anchorAll, anchorOps, bandOps, grid, mirrored, num, range, spaceSlots, spread, st, stAxes, stitchCount, symBlocks,
  type Candidate, type Motif, type MotifCtx,
} from '../motifkit';
import { sectorEntries } from '../emit';
import { symWedges } from './batch8';

const fmtCh = (v: ParamValue) => `ch ${v}`;
const yesNo = (yes: string, no: string) => (v: ParamValue) => (num(v) ? yes : no);
const H = (v: ParamValue) => v as Height;
const stepOf = (ctx: MotifCtx) => ctx.step ?? 0;
/** Values of a key: the fixed one, or the given auto range. */
const vals = (fixed: RoundParams, key: string, auto: ParamValue[]) => (key in fixed ? [fixed[key]] : auto);
const loopsOf = (prev: Entry[]) => spaceSlots(prev).slots;
const firstSpLen = (prev: Entry[]) => (prev.find((e) => e.kind === 'sp') as { len: number } | undefined)?.len ?? 0;
const leadRun = (prev: Entry[]) => { let n = 0; for (const e of prev) { if (e.kind !== 'st') break; n++; } return n; };
/** Anchor counts per repeat on `a` stitches with at most `maxSkip` skipped between. */
const anchorRange = (a: number, maxSkip: number, hi = a) => range(Math.max(1, Math.ceil(a / (maxSkip + 1))), Math.min(a, hi));
/**
 * Engine 7: the anchors of a loop round placed by the mirror axes of the round below, every symmetric
 * arrangement (anchorAll), where the round below has axes; else (or when no arrangement is symmetric)
 * the one ordinary arrangement.
 * Before engine 7 these layers never read the axes, the first round to lose a planned mirror in a
 * third of the doilies that lost it (docs/generators_v7_plan.md (i)).
 */
function anchorsOf(ctx: MotifCtx, o: Parameters<typeof anchorOps>[1]): { ops: Op[]; cost: number }[] {
  if ((ctx.engine ?? 0) >= 7 && mirrored(ctx.prev)) { const all = anchorAll(ctx.prev, o); if (all.length) return all; }
  const r = anchorOps(ctx.prev, o);
  return r ? [r] : [];
}

/**
 * Engine 8: loops anchored by `sc in next 2 sts` centred on a mirror axis of the round below that
 * falls between two stitches (after a doubling round every axis does, and a single anchor can sit
 * only on an axis through a stitch): every symmetric arrangement of `m` such pairs on `a` stitches,
 * when the single anchors have none (issues G10).
 */
function pairAnchors(ctx: MotifCtx, a: number, m: number, L: number, maxSkip: number): { ops: Op[]; cost: number }[] {
  if ((ctx.engine ?? 0) < 8 || !mirrored(ctx.prev) || ctx.prev.kind !== 'solid' || 2 * m > a) return [];
  if (anchorAll(ctx.prev, { m, group: () => [st(P('sc'))], chain: L, maxSkip }).length) return [];
  return symBlocks(a, m, 2, stAxes(ctx.prev)).map((xs) => {
    const ops: Op[] = [];
    if (xs[0] > 0) ops.push({ k: 'skipSt', n: xs[0] });
    xs.forEach((x, k) => {
      ops.push({ k: 'each', s: P('sc'), count: 2 }, { k: 'ch', n: L });
      const gap = (k + 1 < xs.length ? xs[k + 1] : a) - x - 2;
      if (gap > 0) ops.push({ k: 'skipSt', n: gap });
    });
    return { ops, cost: 0.1 };
  });
}

/* ================================================================== covered arches (Beeton) */

/**
 * Covered arches: a round of chain loops, then each loop worked over solidly ("17 double crochet
 * into the 13 chain"), optionally a third round of sc with a picot on the crest of each scallop.
 * Works into the ring too (Beeton's six-loop rosette starts this way).
 */
const covered: Motif = {
  id: 'covered', label: 'Covered arches', texture: 'lacy', accepts: ['ring', 'solid', 'lace'],
  blurb: 'Big chain loops, then every loop worked over solidly with sc — a ring of firm scallops; optionally a picot on each crest. Two or three rounds.',
  params: [
    { key: 'ch', label: 'Loop length', values: range(3, 17), format: fmtCh },
    { key: 'fill', label: 'Stitches over each loop', values: range(3, 24), format: (v) => `${v} sts` },
    { key: 'st', label: 'Covered with', values: ['sc', 'dc'] },
    { key: 'form', label: 'Cover', values: ['solid', 'fan'], format: (v) => (v === 'fan' ? 'a fan: sc at the ends, dc in the middle' : 'one stitch all over') },
    { key: 'ends', label: 'sc at each end of a fan', values: [1, 2, 3] },
    { key: 'anchor', label: 'Anchor stitch', values: [0, 1], format: yesNo('worked over too', 'skipped') },
    { key: 'crest', label: 'Picot crest', values: [0, 1], format: yesNo('a third round with a picot on each crest', 'no crest round') },
    { key: 'picot', label: 'Picot', values: [3, 4, 5], format: (v) => `ch-${v}` },
    { key: 'per', label: 'Loops per repeat', values: range(1, 8) },
  ],
  credit: {
    book: "Beeton's Book of Needlework", year: 1870, piece: "D'Oyley No. 5, Pattern No. 1", slug: 'vintage-beeton-doyley-rosette-6', rounds: 'Rnds 1–6',
    also: ['vintage-beeton-doyley-rosette-8', 'vintage-beeton-doyley-rosette-4', 'vintage-beeton-doyley-star-16', 'vintage-beeton-doyley-trefoil-3', 'vintage-priscilla-star-medallion-8', 'vintage-priscilla-irish-doily-16'],
  },
  span: (f) => 2 + (num(f.crest) ? 1 : 0),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx);
    if (step === 0) {
      for (const L of vals(fixed, 'ch', range(3, 17)).map(Number)) {
        const lcost = 0.02 * Math.max(0, 5 - L) + 0.01 * Math.max(0, L - 13);
        if (ctx.prev.kind === 'ring') {
          for (const per of vals(fixed, 'per', [1, 2, 3]).map(Number)) {
            const ops: Op[] = [];
            for (let k = 0; k < per; k++) ops.push({ k: 'into', place: { to: 'ring' }, items: [st(P('sc'))] }, { k: 'ch', n: L });
            const rings = 'ringCh' in fixed ? [num(fixed.ringCh)] : range(4, 16);
            for (const c of rings) out.push({ params: { ch: L, per, ringCh: c }, ops, ringChains: c, cost: lcost + 0.01 * c });
          }
        } else if (ctx.prev.kind === 'solid') {
          const a = stitchCount(ctx.prev.entries);
          for (const per of vals(fixed, 'per', anchorRange(a, 20, Math.max(1, Math.floor(a / 2)))).map(Number)) {
            for (const r of anchorsOf(ctx, { m: per, group: () => [st(P('sc'))], chain: L, maxSkip: 20 })) out.push({ params: { ch: L, per }, ops: r.ops, cost: lcost + r.cost });
            for (const r of pairAnchors(ctx, a, per, L, 20)) out.push({ params: { ch: L, per }, ops: r.ops, cost: lcost + r.cost });
          }
        } else {
          // on lace: an anchor in every loop, or only in the longest loops of each repeat
          const slots = loopsOf(ctx.prev.entries);
          const top = Math.max(...slots.map((x) => x.len));
          const longest = slots.filter((x) => x.len === top).length;
          for (const m of vals(fixed, 'per', [...new Set([slots.length, longest])]).map(Number)) {
            if (m === slots.length) {
              for (const r of anchorsOf(ctx, { m, group: () => [st(P('sc'))], chain: L })) out.push({ params: { ch: L, per: m }, ops: r.ops, cost: lcost + r.cost });
            } else if (m === longest) {
              const ops: Op[] = [];
              for (const sl of slots) {
                if (sl.len === top) ops.push({ k: 'into', place: { to: 'sp', len: sl.len }, items: [st(P('sc'))] }, { k: 'ch', n: L });
                else ops.push({ k: 'skipSp', len: sl.len });
              }
              const { trailing } = spaceSlots(ctx.prev.entries);
              if (trailing > 0 && ops[ops.length - 1].k !== 'ch') ops.push({ k: 'skipSt', n: trailing });
              out.push({ params: { ch: L, per: m }, ops, cost: lcost + 0.2 });
            }
          }
        }
      }
      return out;
    }
    if (step === 1) {
      const L = firstSpLen(ctx.prev.entries);
      if (!L) return out;
      for (const form of vals(fixed, 'form', ['solid', 'fan'])) {
        for (const h of vals(fixed, 'st', form === 'fan' ? ['dc'] : allowedHeights(ctx, ['sc', 'dc'])).map(H)) {
          for (const e of form === 'fan' ? vals(fixed, 'ends', [1, 2, 3]).map(Number) : [0]) {
            for (const anchor of vals(fixed, 'anchor', [0, 1]).map(Number)) {
              for (const q of vals(fixed, 'fill', range(Math.max(2, Math.ceil(L / 2)), L + 7)).map(Number)) {
                if (form === 'fan' && q - 2 * e < 1) continue;
                // engine 5: a loop is not covered with fewer than 1.2 stitches a chain — one sc a chain
                // was "flat" to the planner's circle rule but blocks only with the cover stretched
                // 13 – 18 % (doily v5 seeds 15, 20, 40: firm pinning); the corpus median is 1.4 (P4). Doily
                // (thread lace) only: in a mandala the floor cost flat rounds (seeds 40, 48)
                if ((ctx.engine ?? 0) >= 5 && !ctx.mandala && form === 'solid' && !('fill' in fixed) && q + anchor < Math.round(1.2 * L)) continue;
                const cover: Item[] = form === 'fan' ? [st(P('sc'), e), st(P(h), q - 2 * e), st(P('sc'), e)] : [st(P(h), q)];
                const ops = bandOps(ctx.prev, () => (anchor ? [st(P(h === 'dc' && form === 'fan' ? 'sc' : h))] : 'skip'), () => cover);
                // the corpus covers a ch-L loop with about L + 4 sc (Beeton) — preferred among flat choices;
                // engine 5: the measured medians of the whole corpus (P4), round(1.4 L) sc over a loop and
                // round(1.3 L) stitches in a fan, and a stronger lean to sc (P5)
                const v5 = (ctx.engine ?? 0) >= 5;
                const aim = v5 ? Math.round((form === 'fan' ? 1.3 : 1.4) * L) : L + 4;
                out.push({
                  params: { st: h, form, ...(form === 'fan' ? { ends: e } : {}), anchor, fill: q }, ops,
                  cost: 0.03 * Math.abs(q + anchor - aim) + (h === 'sc' ? 0 : v5 ? 0.12 : 0.05) + (form === 'fan' ? 0.08 : 0),
                });
              }
            }
          }
        }
      }
      return out;
    }
    // step 2: the crest — sc in every stitch, a picot at the middle of each scallop
    const a = stitchCount(ctx.prev.entries);
    const pp = ctx.prevParams ?? {};
    const Q = num(pp.fill) + num(pp.anchor);
    if (!Q || a % Q) return out;
    for (const p of vals(fixed, 'picot', [3, 4, 5]).map(Number)) {
      const ops: Op[] = [];
      for (let k = 0; k < a / Q; k++) {
        const lo = Math.floor(Q / 2);
        if (lo) ops.push({ k: 'each', s: P('sc'), count: lo });
        ops.push({ k: 'picot', n: p });
        ops.push({ k: 'each', s: P('sc'), count: Q - lo });
      }
      out.push({ params: { picot: p }, ops, cost: p === 5 ? 0 : 0.02 });
    }
    return out;
  },
};

/* ================================================================== deep loop net (Priscilla Fig. 42) */

const net: Motif = {
  id: 'net', label: 'Deep loop net', texture: 'lacy', accepts: ['solid', 'lace'],
  blurb: 'Several rounds of chain loops on loops — sc in each loop, ch k — the loops keeping their length or growing a chain or two per round. A deep, airy border.',
  params: [
    { key: 'ch', label: 'First loop length', values: range(3, 14), format: fmtCh },
    { key: 'grow', label: 'Growth per round', values: [-2, -1, 0, 1, 2], format: (v) => (num(v) === 0 ? 'same length' : `${num(v) > 0 ? '+' : '−'}${Math.abs(num(v))} ch per round`) },
    { key: 'rounds', label: 'Rounds', values: [2, 3, 4, 5, 6] },
    { key: 'per', label: 'Loops per repeat', values: range(1, 12) },
  ],
  credit: { book: 'The Priscilla Crochet Book: Centrepieces and Doilies', year: 1915, piece: 'Plate Doily, Fig. 42', slug: 'vintage-priscilla-plate-doily-15', rounds: 'Rnds 15–20', also: ['vintage-beeton-doyley-wheel-10'] },
  span: (f) => num(f.rounds, 3),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx);
    if (step === 0) {
      for (const L of vals(fixed, 'ch', range(3, 14)).map(Number)) {
        const lcost = 0.02 * Math.abs(L - 7);
        if (ctx.prev.kind === 'solid') {
          const a = stitchCount(ctx.prev.entries);
          for (const per of vals(fixed, 'per', anchorRange(a, 6)).map(Number)) {
            for (const r of anchorsOf(ctx, { m: per, group: () => [st(P('sc'))], chain: L, maxSkip: 6 })) out.push({ params: { ch: L, per }, ops: r.ops, cost: lcost + r.cost });
            for (const r of pairAnchors(ctx, a, per, L, 6)) out.push({ params: { ch: L, per }, ops: r.ops, cost: lcost + r.cost });
          }
        } else {
          const p = loopsOf(ctx.prev.entries).length;
          for (const m of vals(fixed, 'per', [p, 2 * p]).map(Number)) {
            for (const r of anchorsOf(ctx, { m, group: () => [st(P('sc'))], chain: L, double: true })) out.push({ params: { ch: L, per: m }, ops: r.ops, cost: lcost + r.cost });
          }
        }
      }
      return out;
    }
    const prevL = firstSpLen(ctx.prev.entries);
    const m = loopsOf(ctx.prev.entries).length;
    for (const g of vals(fixed, 'grow', [-2, -1, 0, 1, 2]).map(Number)) {
      const L = prevL + g;
      if (L < 2 || L > 20) continue;
      const r = anchorOps(ctx.prev, { m, group: () => [st(P('sc'))], chain: L });
      if (r) out.push({ params: { grow: g }, ops: r.ops, cost: 0.02 * Math.abs(g - 1) });
    }
    return out;
  },
};

/* ================================================================== star-point wedges (Priscilla Fig. 88) */

const wedges: Motif = {
  id: 'wedges', label: 'Star-point wedges', texture: 'lacy', accepts: ['solid'],
  blurb: 'Solid wedges that narrow round by round while a net of loops grows between them — the wedges become the points of a star. Three to five rounds.',
  params: [
    { key: 'st', label: 'Wedge stitch', values: ['sc', 'dc'] },
    { key: 'width', label: 'First wedge', values: range(3, 16), format: (v) => `${v} sts` },
    { key: 'ch', label: 'Loop length', values: range(3, 8), format: fmtCh },
    { key: 'taper', label: 'Narrowing per round', values: [0, 1, 2, 4], format: (v) => (num(v) ? `${v} fewer per round` : 'none') },
    { key: 'rounds', label: 'Rounds', values: [1, 2, 3, 4, 5], format: (v) => (num(v) === 1 ? '1 (blocks and bars only)' : String(v)) },
  ],
  credit: { book: 'The Priscilla Crochet Book: Centrepieces and Doilies', year: 1915, piece: 'Star medallion from Doily Fig. 88', slug: 'vintage-priscilla-star-medallion-8', rounds: 'Rnds 6–10', also: ['vintage-priscilla-irish-doily-16'] },
  span: (f) => num(f.rounds, 3),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx), span = ctx.span ?? 3;
    if (step === 0) {
      const a = stitchCount(ctx.prev.entries);
      for (const h of vals(fixed, 'st', allowedHeights(ctx, ['sc', 'dc'])).map(H)) {
        for (const W of vals(fixed, 'width', range(3, Math.min(16, a - 1))).map(Number)) {
          const g = a - W;
          if (g < 0 || g > 8 || (g === 0 && !('width' in fixed))) continue;
          // room to narrow over the rounds still to come
          if (W < 2 && !('taper' in fixed)) continue;
          if ('taper' in fixed && W - num(fixed.taper) * (span - 1) < 1) continue;
          for (const L of vals(fixed, 'ch', range(3, 8)).map(Number)) {
            const ops: Op[] = [{ k: 'each', s: P(h), count: W }, { k: 'ch', n: L }, ...(g ? [{ k: 'skipSt' as const, n: g }] : [])];
            out.push({ params: { st: h, width: W, ch: L }, ops, cost: 0.03 * Math.abs(g - 3) + 0.02 * Math.abs(L - 5) });
            // engine 8, mirror axes on the round below: the wedge also centred on every axis (issues G10)
            for (const [x] of g > 0 ? symWedges(ctx, a, 1, W, [g, g]) : []) {
              if (x === 0) continue;
              out.push({ params: { st: h, width: W, ch: L }, ops: [{ k: 'skipSt', n: x }, { k: 'each', s: P(h), count: W }, { k: 'ch', n: L }, ...(g > x ? [{ k: 'skipSt' as const, n: g - x }] : [])], cost: 0.03 * Math.abs(g - 3) + 0.02 * Math.abs(L - 5) + 0.02 });
            }
          }
        }
      }
      return out;
    }
    const prev = ctx.prev.entries;
    const W = leadRun(prev), L = firstSpLen(prev), loops = loopsOf(prev).length;
    const first = prev[0];
    if (!W || !L || first?.kind !== 'st') return out;
    const h = (first.type === 'sc' || first.type === 'dc' ? first.type : 'dc') as Height;
    for (const t of vals(fixed, 'taper', [0, 1, 2, 4]).map(Number)) {
      const Wj = W - t;
      if (Wj < 1) continue;
      const sl = Math.floor(t / 2), sr = t - sl;
      const ops: Op[] = [];
      if (sl) ops.push({ k: 'skipSt', n: sl });
      ops.push({ k: 'each', s: P(h), count: Wj });
      if (sr) ops.push({ k: 'skipSt', n: sr });
      ops.push({ k: 'ch', n: L });
      for (let k = 0; k < loops; k++) {
        if (k > 0) ops.push({ k: 'skipSt', n: 1 });
        ops.push({ k: 'into', place: { to: 'sp', len: L }, items: [st(P('sc'))] }, { k: 'ch', n: L });
      }
      out.push({ params: { taper: t }, ops, cost: 0.03 * Math.abs(t - 2) });
    }
    return out;
  },
};

/* ================================================================== widening wedges (Priscilla Fig. 42) */

const widen: Motif = {
  id: 'widen', label: 'Widening wedges', texture: 'solid', accepts: ['lace'],
  blurb: 'Groups of tall stitches in the loops, then worked over and widened with a V in every gap, then closed into a solid band — petal wedges that grow together. Two to four rounds.',
  params: [
    { key: 'st', label: 'Stitch', values: ['dc', 'tr'] },
    { key: 'size', label: 'Stitches per group', values: range(3, 8), format: (v) => `${v} sts` },
    { key: 'ch', label: 'Chains between', values: range(1, 4), format: fmtCh },
    { key: 'gap', label: 'Middle rounds over the gaps', values: ['v', 'bar'], format: (v) => (v === 'v' ? 'a V in each gap (widens)' : 'a chain bar (keeps the width)') },
    { key: 'close', label: 'Closing stitches in each gap', values: [1, 2, 3, 4] },
    { key: 'rounds', label: 'Rounds', values: [2, 3, 4] },
    { key: 'per', label: 'Groups per repeat', values: range(1, 12) },
  ],
  credit: { book: 'The Priscilla Crochet Book: Centrepieces and Doilies', year: 1915, piece: 'Plate Doily, Fig. 42', slug: 'vintage-priscilla-plate-doily-15', rounds: 'Rnds 6–8' },
  span: (f) => num(f.rounds, 3),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx), span = ctx.span ?? 3;
    if (step === 0) {
      const p = loopsOf(ctx.prev.entries).length;
      for (const h of vals(fixed, 'st', allowedHeights(ctx, ['dc', 'tr'])).map(H)) {
        for (const W of vals(fixed, 'size', range(3, 8)).map(Number)) {
          for (const c of vals(fixed, 'ch', range(1, 4)).map(Number)) {
            for (const m of vals(fixed, 'per', [...new Set([p, Math.ceil(p / 2)])]).map(Number)) {
              const r = anchorOps(ctx.prev, { m, group: () => [st(P(h), W)], chain: c });
              if (r) out.push({ params: { st: h, size: W, ch: c, per: m }, ops: r.ops, cost: r.cost + 0.02 * Math.abs(W - 5) + 0.02 * Math.abs(c - 3) + (h === 'dc' ? 0 : 0.05) });
            }
          }
        }
      }
      return out;
    }
    const first = ctx.prev.entries.find((e) => e.kind === 'st') as Extract<Entry, { kind: 'st' }> | undefined;
    const h = (first?.type === 'tr' ? 'tr' : 'dc') as Height;
    if (step < span - 1) {
      for (const gap of vals(fixed, 'gap', ['v', 'bar'])) {
        if (gap === 'v') {
          // widen: a stitch in every stitch, a V over every gap
          out.push({ params: { gap }, ops: bandOps(ctx.prev, () => [st(P(h))], (len) => [st(P(h)), { k: 'ch', n: len }, st(P(h))]), cost: 0 });
        } else {
          // keep the width: a stitch in every stitch, a chain bar over every gap
          const ops: Op[] = [];
          for (const e of ctx.prev.entries) {
            const last = ops[ops.length - 1];
            if (e.kind === 'st') { if (last?.k === 'each') last.count++; else ops.push({ k: 'each', s: P(h), count: 1 }); }
            else ops.push({ k: 'ch', n: e.len }, { k: 'skipSp', len: e.len });
          }
          if (ops[0]?.k !== 'each') continue;
          out.push({ params: { gap }, ops, cost: 0.1 });
        }
      }
      return out;
    }
    for (const k of vals(fixed, 'close', [1, 2, 3, 4]).map(Number)) {
      const ops = bandOps(ctx.prev, () => [st(P(h))], () => [st(P(h), k)]);
      out.push({ params: { close: k }, ops, cost: 0.02 * Math.abs(k - 2) });
    }
    return out;
  },
};

/* ================================================================== picot-studded loops (Priscilla Fig. 3) */

/** A candidate whose ops are built when first read (then kept). */
/**
 * A candidate whose ops are written out when first read (then kept), with its entries given. The
 * planner reads the ops of the few candidates it models or keeps; the entries of all. Not to be
 * spread into a new object (`ops` is a getter): no wrapper takes picot-loop candidates.
 */
class LazyCandidate {
  #ops: Op[] | undefined;
  constructor(readonly params: RoundParams, readonly cost: number, private readonly anchors: Op[], private readonly bridge: Op[], readonly sector: Entry[]) {}
  get ops(): Op[] { return (this.#ops ??= withBridge(this.anchors, this.bridge)); }
}
/** The anchor ops with the bridge after each anchor stitch. */
function withBridge(anchors: Op[], bridge: Op[]): Op[] {
  const ops: Op[] = [];
  for (const o of anchors) { ops.push(o); if (o.k === 'into') ops.push(...bridge); }
  return ops;
}

/**
 * What `sectorEntries` reads of ops: skips leave no entry, work into a place only its items, a picot
 * only interrupts a chain run (its size does not count).
 */
const entrySig = (ops: Op[]) => ops.map((o) => (o.k === 'skipSt' || o.k === 'skipSp' ? '' : o.k === 'picot' ? 'p' : o.k === 'into' ? `i${JSON.stringify(o.items)}` : JSON.stringify(o))).join(';');

/**
 * Picot-loop candidates by what they read (the round below, the fixed params, the engine): the
 * planner asks for the same edge over the same round many times (every plan of a draw, every
 * lookahead), and the candidates are never changed once made. Bounded.
 */
const PICOTLOOPS = new Map<string, Candidate[]>();

function picotBridge(k: number, a: number, mid: number, p: number): Op[] {
  const ops: Op[] = [];
  if (!mid) {
    ops.push({ k: 'ch', n: a });
    for (let i = 0; i < k; i++) ops.push({ k: 'picot', n: p }, { k: 'ch', n: a });
    return ops;
  }
  const half = Math.floor(k / 2);
  for (let i = 0; i < half; i++) ops.push({ k: 'ch', n: a }, { k: 'picot', n: p });
  ops.push({ k: 'ch', n: mid });
  for (let i = half; i < k; i++) ops.push({ k: 'picot', n: p }, { k: 'ch', n: a });
  return ops;
}

const picotloops: Motif = {
  id: 'picotloops', label: 'Picot-studded loops', texture: 'edge', accepts: ['solid', 'lace'],
  blurb: 'Chain loops with picots strung along them — `sc, ch 3, picot, ch 3` — the light Irish-crochet edge.',
  params: [
    { key: 'picots', label: 'Picots per loop', values: [1, 2, 3, 4] },
    { key: 'ch', label: 'Chains between picots', values: range(1, 5), format: fmtCh },
    { key: 'mid', label: 'Middle chain', values: [0, 3, 4, 5, 6, 7, 8, 9], format: (v) => (num(v) ? `ch ${v} in the middle` : 'none') },
    { key: 'picot', label: 'Picot', values: [3, 4, 5, 6], format: (v) => `ch-${v}` },
    { key: 'per', label: 'Loops per repeat', values: range(1, 12) },
  ],
  credit: { book: 'The Priscilla Crochet Book: Centrepieces and Doilies', year: 1915, piece: 'Irish Crochet Doily, Fig. 3', slug: 'vintage-priscilla-irish-doily-16', rounds: 'Rnds 6 and 13' },
  candidates(ctx, fixed) {
    const key = `${ctx.engine ?? 0}|${JSON.stringify(fixed)}|${JSON.stringify(ctx.prev)}`;
    const known = PICOTLOOPS.get(key);
    if (known) return known;
    if (PICOTLOOPS.size >= 64) PICOTLOOPS.clear();
    const out: Candidate[] = [];
    PICOTLOOPS.set(key, out);
    const counts = ctx.prev.kind === 'solid'
      ? anchorRange(stitchCount(ctx.prev.entries), 8)
      : [loopsOf(ctx.prev.entries).length];
    // the anchor arrangements depend only on the count: worked out once, not once per bridge (the same
    // candidates in the same order; the edge of a large piece had 600 bridges × every count)
    const arrangements = new Map<number, { ops: Op[]; cost: number; sig: string }[]>();
    const anchorsFor = (m: number) => {
      let r = arrangements.get(m);
      if (!r) { r = anchorAll(ctx.prev, { m, group: () => [st(P('sc'))], chain: 0, maxSkip: 8 }).map((x) => ({ ...x, sig: entrySig(x.ops) })); arrangements.set(m, r); }
      return r;
    };
    // the entries of a candidate follow from its bridge and what its arrangement leaves (not where it
    // skips): worked out once per pair and shared, where every candidate's own took most of a plan
    const sectors = new Map<string, Entry[]>();
    for (const g of grid(this.params, fixed, ['picots', 'ch', 'mid', 'picot'])) {
      const k = num(g.picots), a = num(g.ch), mid = num(g.mid), p = num(g.picot);
      if (mid && (k < 2 || mid <= a)) continue;
      // engine 5: the picot is ch 5 unless asked (the others only cost more, and the edge of a large
      // piece made 2.5 million candidates, a minute of the page's time)
      if ((ctx.engine ?? 0) >= 5 && !('picot' in fixed) && p !== 5) continue;
      const bridge = picotBridge(k, a, mid, p);
      const bkey = entrySig(bridge);
      for (const m of vals(fixed, 'per', counts).map(Number)) {
        const params = { ...g, per: m };
        for (const r of anchorsFor(m)) {
          const cost = r.cost + 0.03 * Math.abs(k - 1) + (p === 5 ? 0 : 0.02) + (mid ? 0.05 : 0);
          const sk = `${bkey}|${r.sig}`;
          let sector = sectors.get(sk);
          if (!sector) { sector = sectorEntries(withBridge(r.ops, bridge)); sectors.set(sk, sector); }
          // the ops are written out only for the candidates the planner models or keeps, and the
          // params and entries are shared: the same candidates, a fraction of the memory and time
          out.push(new LazyCandidate(params, cost, r.ops, bridge, sector) as unknown as Candidate);
        }
      }
    }
    return out;
  },
};

/* ================================================================== trefoil crown (Kerzman) */

const trefoil: Motif = {
  id: 'trefoil', label: 'Trefoil crown', texture: 'edge', accepts: ['lace'],
  blurb: 'A tall stitch in every loop crowned with three picots in a cluster, short chains and an sc on each stitch between — little three-leaved points.',
  params: [
    { key: 'st', label: 'Stitch', values: ['dc', 'tr'] },
    { key: 'picots', label: 'Picots in the crown', values: [1, 2, 3] },
    { key: 'picot', label: 'Picot', values: [3, 4, 5, 6], format: (v) => `ch-${v}` },
    { key: 'ch', label: 'Chains each side', values: range(1, 5), format: fmtCh },
  ],
  credit: { book: 'Crochet Series No. 3 (Kerzman)', year: 1883, piece: 'Rosette from the Square for Bedspread, Nos. XI–XII', slug: 'vintage-kerzman-rosette-8', rounds: 'Rnd 4' },
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const { slots } = spaceSlots(ctx.prev.entries);
    if (!slots.length || slots.some((s) => s.lead < 1)) return out;
    for (const g of grid(this.params, fixed)) {
      const h = H(g.st);
      if (!('st' in fixed) && !allowedHeights(ctx, ['dc', 'tr']).includes(h)) continue;
      const a = num(g.ch), k = num(g.picots), p = num(g.picot);
      const ops: Op[] = [];
      for (const s of slots) {
        if (s.lead > 1) ops.push({ k: 'skipSt', n: s.lead - 1 });
        ops.push({ k: 'into', place: { to: 'st' }, items: [st(P('sc'))] }, { k: 'ch', n: a });
        ops.push({ k: 'into', place: { to: 'sp', len: s.len }, items: [st(P(h))] });
        for (let i = 0; i < k; i++) ops.push({ k: 'picot', n: p });
        ops.push({ k: 'ch', n: a });
      }
      out.push({ params: g, ops, cost: 0.03 * (3 - k) + (p === 5 ? 0 : 0.02) + 0.02 * Math.abs(a - 3) + (h === 'dc' ? 0 : 0.05) });
    }
    return out;
  },
};

/* ================================================================== points built on chains (Beeton star) */

function pointItems(L: number, tall: 'dc' | 'tr'): Op[] {
  // a chain of L, then back along it: sc in the 2nd ch from the hook, the rest graduated
  const rest = L - 2;
  const lo = Math.floor(rest / 2), hi = rest - lo;
  const [a, b] = tall === 'tr' ? ['dc', 'tr'] as const : ['hdc', 'dc'] as const;
  const ops: Op[] = [{ k: 'ch', n: L }, { k: 'hook', s: P('sc'), nth: 2 }];
  if (lo) ops.push({ k: 'along', s: P(a), count: lo });
  if (hi) ops.push({ k: 'along', s: P(b), count: hi });
  return ops;
}

const points: Motif = {
  id: 'points', label: 'Chain points', texture: 'edge', accepts: ['solid'], judge: 'pointed',
  blurb: 'A chain worked back along from short to tall stitches, then anchored a few stitches on — a ring of sharp points (a star edge). Pinned out when blocking.',
  params: [
    { key: 'ch', label: 'Point length', values: range(4, 10), format: (v) => `ch ${v}` },
    { key: 'tall', label: 'Tallest stitch', values: ['dc', 'tr'] },
    { key: 'per', label: 'Points per repeat', values: range(1, 6) },
  ],
  credit: { book: "Beeton's Book of Needlework", year: 1870, piece: "D'Oyley No. 6, Pattern No. 1", slug: 'vintage-beeton-doyley-star-16', rounds: 'Rnd 10' },
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const a = stitchCount(ctx.prev.entries);
    for (const L of vals(fixed, 'ch', range(4, 10)).map(Number)) {
      for (const tall of vals(fixed, 'tall', ['dc', 'tr']) as ('dc' | 'tr')[]) {
        if (!('tall' in fixed) && !allowedHeights(ctx, ['dc', 'tr']).includes(tall)) continue;
        for (const per of vals(fixed, 'per', anchorRange(a, L, Math.floor(a / 2))).map(Number)) {
          const seg = spread(a, per);
          if (seg.some((s) => s < 2)) continue;
          const ops: Op[] = [];
          for (const len of seg) {
            ops.push({ k: 'into', place: { to: 'st' }, items: [st(P('sc'))] }, ...pointItems(L, tall));
            if (len > 1) ops.push({ k: 'skipSt', n: len - 1 });
          }
          out.push({ params: { ch: L, tall, per }, ops, cost: 0.05 * Math.abs(a / per - 1 - (L - 2)) + (new Set(seg).size > 1 ? 0.2 : 0) });
        }
      }
    }
    return out;
  },
  flatEntries(_entries, ops) {
    // judged by the anchors and the chain each point stands on (its base), not by the point stitches
    const out: Entry[] = [];
    for (let i = 0; i < ops.length; i++) {
      const o = ops[i];
      if (o.k === 'into') out.push({ kind: 'st', type: 'sc' });
      if (o.k === 'ch' && ops[i + 1]?.k === 'hook') out.push({ kind: 'sp', len: Math.max(1, o.n - 1) });
    }
    return out;
  },
};

/* ================================================================== gathered clusters (Priscilla Fig. 88) */

const gathered: Motif = {
  id: 'gathered', label: 'Gathered clusters', texture: 'lacy', accepts: ['solid'],
  blurb: '`tr3tog, ch 6` — each cluster gathers three stitches of the round below into one point, with a chain bridge to the next.',
  params: [
    { key: 'base', label: 'Cluster of', values: ['dc', 'tr'] },
    { key: 'legs', label: 'Stitches gathered', values: [2, 3, 4] },
    { key: 'ch', label: 'Chain bridge', values: range(2, 7), format: fmtCh },
    { key: 'per', label: 'Clusters per repeat', values: range(1, 12) },
  ],
  credit: { book: 'The Priscilla Crochet Book: Centrepieces and Doilies', year: 1915, piece: 'Star medallion from Doily Fig. 88', slug: 'vintage-priscilla-star-medallion-8', rounds: 'Rnd 4' },
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const a = stitchCount(ctx.prev.entries);
    for (const g of grid(this.params, fixed, ['base', 'legs', 'ch'])) {
      const base = g.base as 'dc' | 'tr', legs = num(g.legs), c = num(g.ch);
      if (!('base' in fixed) && !allowedHeights(ctx, ['dc', 'tr']).includes(base)) continue;
      for (const per of vals(fixed, 'per', range(1, Math.floor(a / legs))).map(Number)) {
        const seg = spread(a, per);
        if (seg.some((s) => s < legs || s - legs > 3)) continue;
        const ops: Op[] = [];
        for (const len of seg) {
          ops.push({ k: 'tog', s: base, legs }, { k: 'ch', n: c });
          if (len > legs) ops.push({ k: 'skipSt', n: len - legs });
        }
        out.push({ params: { base, legs, ch: c, per }, ops, cost: (new Set(seg).size > 1 ? 0.15 : 0) + 0.03 * Math.abs(legs - 3) + (base === 'tr' ? 0 : 0.03) });
      }
    }
    return out;
  },
};

/* ================================================================== web and picot arches (Beeton D'Oyley No. 4) */

const webarches: Motif = {
  id: 'webarches', label: 'Web & picot arches', texture: 'lacy', accepts: ['solid', 'lace'],
  blurb: 'A web of tall stitches with long chains, then (n sc, picot, n sc) over every chain — twice over for a deeper border. Two or four rounds.',
  params: [
    { key: 'st', label: 'Spoke stitch', values: ['dc', 'tr'] },
    { key: 'ch', label: 'Spoke chains', values: range(3, 9), format: fmtCh },
    { key: 'fill', label: 'sc each side of the picot', values: [2, 3, 4, 5] },
    { key: 'picot', label: 'Picot', values: [3, 4, 5], format: (v) => `ch-${v}` },
    { key: 'bar', label: 'Chains between arches', values: range(1, 6), format: fmtCh },
    { key: 'pairs', label: 'Web + arch pairs', values: [1, 2] },
    { key: 'per', label: 'Spokes per repeat', values: range(1, 12) },
  ],
  credit: { book: "Beeton's Book of Needlework", year: 1870, piece: "D'Oyley No. 4, pattern No. 6", slug: 'vintage-beeton-doyley-rosette-11', rounds: 'Rnds 4–7' },
  span: (f) => 2 * num(f.pairs, 1),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx);
    if (step % 2 === 0) {
      for (const h of vals(fixed, 'st', allowedHeights(ctx, ['dc', 'tr'])).map(H)) {
        for (const L of vals(fixed, 'ch', range(3, 9)).map(Number)) {
          const counts = ctx.prev.kind === 'solid' ? anchorRange(stitchCount(ctx.prev.entries), 4) : [loopsOf(ctx.prev.entries).length];
          for (const m of vals(fixed, 'per', counts).map(Number)) {
            for (const r of anchorAll(ctx.prev, { m, group: () => [st(P(h))], chain: L, maxSkip: 4 })) out.push({ params: { st: h, ch: L, per: m }, ops: r.ops, cost: r.cost + 0.02 * Math.abs(L - 6) + (h === 'dc' ? 0 : 0.03) });
          }
        }
      }
      return out;
    }
    const m = loopsOf(ctx.prev.entries).length;
    for (const g of grid(this.params, fixed, ['fill', 'picot', 'bar'])) {
      const n = num(g.fill);
      const items: Item[] = [st(P('sc'), n), { k: 'picot', n: num(g.picot) }, st(P('sc'), n)];
      for (const r of anchorAll(ctx.prev, { m, group: () => items, chain: num(g.bar) })) out.push({ params: g, ops: r.ops, cost: r.cost + 0.02 * Math.abs(num(g.bar) - 4) + (num(g.picot) === 3 ? 0 : 0.02) });
    }
    return out;
  },
};

/* ================================================================== pointed mesh (Beeton D'Oyley No. 5, No. 3) */

const pointmesh: Motif = {
  id: 'pointmesh', label: 'Pointed mesh', texture: 'edge', accepts: ['lace'],
  blurb: 'sc in every loop with short bars, and a long chain point `(sc, ch 5, sc)` in every second (or third) loop — a light pointed edge.',
  params: [
    { key: 'point', label: 'Point chain', values: range(3, 8), format: fmtCh },
    { key: 'bar', label: 'Bars', values: range(1, 4), format: fmtCh },
    { key: 'every', label: 'Point in every', values: [2, 3], format: (v) => (num(v) === 2 ? 'second loop' : 'third loop') },
  ],
  credit: { book: "Beeton's Book of Needlework", year: 1870, piece: "D'Oyley No. 5, pattern No. 3", slug: 'vintage-beeton-doyley-rosette-4', rounds: 'Rnd 6' },
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const { slots, trailing } = spaceSlots(ctx.prev.entries);
    for (const g of grid(this.params, fixed)) {
      const every = num(g.every);
      if (!slots.length || slots.length % every) continue;
      const ops: Op[] = [];
      slots.forEach((s, i) => {
        const pt = i % every === every - 1;
        ops.push({ k: 'into', place: { to: 'sp', len: s.len }, items: pt ? [st(P('sc')), { k: 'ch', n: num(g.point) }, st(P('sc'))] : [st(P('sc'))] }, { k: 'ch', n: num(g.bar) });
      });
      if (trailing > 0) ops.push({ k: 'skipSt', n: trailing });
      out.push({ params: g, ops, cost: 0.02 * Math.abs(num(g.point) - 5) + 0.02 * Math.abs(num(g.bar) - 1) + (every === 2 ? 0 : 0.03) });
    }
    return out;
  },
};

export const VINTAGE_MOTIFS = { covered, net, wedges, widen, picotloops, trefoil, points, gathered, webarches, pointmesh };
/** The vintage layers in the order the designer offers them. */
export const VINTAGE_ORDER = ['covered', 'webarches', 'net', 'wedges', 'widen', 'gathered', 'picotloops', 'trefoil', 'pointmesh', 'points'] as const;
