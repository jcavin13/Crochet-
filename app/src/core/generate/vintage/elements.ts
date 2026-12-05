/**
 * Design elements, round two: techniques of the 1847–1915 corpus that the designer did not make
 * (docs/technique_mining.md, "not made by the designer"), as motif rules with interfaces, free
 * parameters and flatness-aware candidates like every other layer. The vintage pieces are the
 * evidence that the technique exists and what its numbers are; the rounds are made by these rules,
 * never copied from a piece.
 *
 *   picotarch  picot scallops: each loop worked over with sc, studded with picots (Beeton's flower,
 *              D'Oyley No. 6, patterns No. 3 and 4), optionally an sc on the stitch between with bars
 *   fringe     loop fringe: `(sc, ch 5, sc)` in every stitch / loop (the 1888 tea-cosy rosette)
 *   shellloop  shell & loop: open fans `(tr, ch 1, tr, ch 1, tr)` in each loop with long chains
 *              between, then a V `(2 tr, ch 5, 2 tr)` on the middle of each fan and `(sc, ch 3, sc)` in
 *              each chain (Beeton D'Oyley No. 8, pattern No. 2; UK `(dc, ch 3, dc)`); closed `3 tr in next st, ch 2` too
 *   wheel      long-spoke wheel: tr / dtr / trtr spokes with chain bars, optionally worked between
 *              the stitches (notation 3.13), then the bars covered with sc (Clark's coaster doily)
 *   chainmesh  mesh into the chains: `dc in 1st ch of next ch-6 sp, ch 2, dc in 3rd ch of same sp…`
 *              (the 1888 Mat No. 21) — a fine ground over a round of loops
 *   crab       crab-stitch edge: a last round of reverse sc (notation 3.14), worked backwards
 *
 * Flatness: the rounds are solved with the designers' rule (v0.3, issue F1). The fringe's loops stand
 * out of the round like picots, so it is judged as a pointed round (by its sc and bars).
 */
import type { Entry, Height, Item, Op, ParamValue, Plain, RoundParams, Stitch } from '../types';
import {
  FILLS, allowedHeights, anchorOps, bandOps, incPositions, incRange, num, range, spaceSlots, spread, st, stitchCount,
  type Candidate, type Motif, type MotifCtx,
} from '../motifkit';

const S = (t: Plain): Stitch => ({ t });
const fmtCh = (v: ParamValue) => `ch ${v}`;
const yesNo = (yes: string, no: string) => (v: ParamValue) => (num(v) ? yes : no);
const stepOf = (ctx: MotifCtx) => ctx.step ?? 0;
const vals = (fixed: RoundParams, key: string, auto: ParamValue[]) => (key in fixed ? [fixed[key]] : auto);
const anchorRange = (a: number, maxSkip: number, hi = a) => range(Math.max(1, Math.ceil(a / (maxSkip + 1))), Math.min(a, hi));

/** Merge consecutive `each` ops of the same stitch ("rsc in next 3 sts"). */
function pushEach(ops: Op[], s: Stitch, n = 1) {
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

/**
 * The stitch runs between the loops of a lace sector, cyclically: run j is the stitches after loop j
 * (the last one wraps into the next repeat's leading stitches). Null when a run is empty.
 */
function cyclicRuns(entries: Entry[]): number[] | null {
  const { slots, trailing, leading } = spaceSlots(entries);
  if (!slots.length) return null;
  const runs = slots.map((_, j) => (j + 1 < slots.length ? slots[j + 1].lead : trailing + leading));
  return runs.some((r) => r < 1) ? null : runs;
}

/* ================================================================== picot scallops (Beeton D'Oyley No. 6) */

/** (n sc, picot, n sc, picot, …, n sc): k picots, the middle one `mid` chains when given. */
function picotCover(k: number, n: number, p: number, mid: number): Item[] {
  const items: Item[] = [st(S('sc'), n)];
  for (let i = 0; i < k; i++) {
    const big = mid > 0 && k % 2 === 1 && i === (k - 1) / 2;
    items.push({ k: 'picot', n: big ? mid : p }, st(S('sc'), n));
  }
  return items;
}

const picotarch: Motif = {
  id: 'picotarch', label: 'Picot scallops', texture: 'edge', accepts: ['lace'],
  blurb: 'Every loop worked over with sc and studded with picots — `(3 sc, picot, 3 sc, picot, 3 sc, picot, 3 sc)` — firm scallops with a crown of picots; optionally a bigger middle picot and an sc between the scallops on short bars.',
  params: [
    { key: 'picots', label: 'Picots per scallop', values: [1, 2, 3, 4] },
    { key: 'fill', label: 'sc between picots', values: range(2, 6), format: (v) => `${v} sc` },
    { key: 'picot', label: 'Picot', values: [3, 4, 5, 6], format: (v) => `ch-${v}` },
    { key: 'mid', label: 'Middle picot', values: [0, 5, 6, 7, 8], format: (v) => (num(v) ? `ch-${v} (bigger, odd picot counts)` : 'same as the others') },
    { key: 'bar', label: 'Between the scallops', values: [0, 1, 2, 3], format: (v) => (num(v) ? `sc on a stitch, ch ${v} each side` : 'nothing — scallops side by side') },
  ],
  credit: {
    book: "Beeton's Book of Needlework", year: 1870, piece: "D'Oyley No. 6, pattern No. 3 (four-petal picot flower)", slug: 'vintage-beeton-doyley-flower-4', rounds: 'Rnd 2',
    also: ['vintage-beeton-doyley-picot-rosette-6'],
  },
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const { slots } = spaceSlots(ctx.prev.entries);
    if (!slots.length) return out;
    // a scallop needs a loop to work over: every space of the round below at least ch 3
    if (slots.some((s) => s.len < 3)) return out;
    const L = Math.max(...slots.map((s) => s.len));
    const runs = cyclicRuns(ctx.prev.entries);
    for (const k of vals(fixed, 'picots', [1, 2, 3, 4]).map(Number)) {
      for (const n of vals(fixed, 'fill', range(2, 6)).map(Number)) {
        for (const p of vals(fixed, 'picot', [3, 4, 5, 6]).map(Number)) {
          for (const mid of vals(fixed, 'mid', k % 2 === 1 && k > 1 ? [0, p + 2] : [0]).map(Number)) {
            if (mid && (k % 2 === 0 || k < 3)) continue;
            const cover = picotCover(k, n, p, mid);
            for (const b of vals(fixed, 'bar', [0, 1, 2, 3]).map(Number)) {
              let ops: Op[];
              if (!b) {
                const r = anchorOps(ctx.prev, { m: slots.length, group: () => cover, chain: 0 });
                if (!r) continue;
                ops = r.ops;
              } else {
                // an sc on the middle stitch of each run between the loops, bars either side
                if (!runs) continue;
                ops = [];
                // which stitch of its (cyclic) run each stitch entry is
                const { leading } = spaceSlots(ctx.prev.entries);
                const lastRun = runs[runs.length - 1];
                let j = -1, pos = lastRun - leading; // leading stitches belong to the last run
                for (const e of ctx.prev.entries) {
                  if (e.kind === 'sp') {
                    ops.push({ k: 'into', place: { to: 'sp', len: e.len }, items: cover }, { k: 'ch', n: b });
                    j++; pos = 0;
                    continue;
                  }
                  const run = j < 0 ? lastRun : runs[j];
                  if (pos === Math.floor(run / 2)) ops.push({ k: 'into', place: { to: 'st' }, items: [st(S('sc'))] }, { k: 'ch', n: b });
                  else pushSkip(ops, 1);
                  pos++;
                }
              }
              // a ch-L loop takes about L + 1 … L + 4 sc (the corpus' covered loops)
              const sc = n * (k + 1);
              const cost = 0.03 * Math.max(0, Math.abs(sc - (L + 2)) - 2) + 0.03 * Math.abs(k - 3) + (p === 5 ? 0 : 0.02) + (mid ? 0.03 : 0) + 0.02 * b;
              out.push({ params: { picots: k, fill: n, picot: p, mid, bar: b }, ops, cost });
            }
          }
        }
      }
    }
    return out;
  },
};

/* ================================================================== loop fringe (1888 tea-cosy rosette) */

const fringe: Motif = {
  id: 'fringe', label: 'Loop fringe', texture: 'edge', accepts: ['solid', 'lace'], judge: 'pointed',
  blurb: 'A loop on every stitch — `(sc, ch 5, sc) in next st` — or on every loop of the round below, with sc between: a soft fringe of chain loops (the loops stand out like picots and are pinned out when blocking).',
  params: [
    { key: 'ch', label: 'Loop', values: range(3, 12), format: fmtCh },
    { key: 'every', label: 'A loop on', values: [1, 2, 3], format: (v) => (num(v) === 1 ? 'every stitch / space' : num(v) === 2 ? 'every 2nd stitch' : 'every 3rd stitch') },
    { key: 'bar', label: 'Chains between', values: [0, 1, 2, 3], format: (v) => (num(v) ? `ch ${v}` : 'none — sc between') },
  ],
  credit: {
    book: 'Instructions for Crochet Work (White)', year: 1888, piece: 'Rosette from the Crochet Teapot-Cosy No. 17', slug: 'vintage-white-cosy-rosette-8', rounds: 'Rnds 2–4',
  },
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const loop = (L: number): Item[] => [st(S('sc')), { k: 'ch', n: L }, st(S('sc'))];
    for (const L of vals(fixed, 'ch', range(3, 12)).map(Number)) {
      for (const b of vals(fixed, 'bar', [0, 1, 2, 3]).map(Number)) {
        const lcost = 0.02 * Math.abs(L - 5) + 0.02 * b;
        if (ctx.prev.kind === 'solid') {
          const a = stitchCount(ctx.prev.entries);
          for (const every of vals(fixed, 'every', [1, 2, 3]).map(Number)) {
            if (a % every) continue;
            const ops: Op[] = [];
            for (let q = 0; q < a / every; q++) {
              ops.push({ k: 'into', place: { to: 'st' }, items: loop(L) });
              if (b) { ops.push({ k: 'ch', n: b }); pushSkip(ops, every - 1); } else if (every > 1) pushEach(ops, S('sc'), every - 1);
            }
            out.push({ params: { ch: L, every, bar: b }, ops, cost: lcost + 0.03 * (every - 1) });
          }
        } else if (ctx.prev.kind === 'lace') {
          // sc on every stitch, a loop in every space (chains between both when barred)
          if ('every' in fixed && num(fixed.every) !== 1) continue;
          const ops: Op[] = [];
          for (const e of ctx.prev.entries) {
            if (e.kind === 'sp') ops.push({ k: 'into', place: { to: 'sp', len: e.len }, items: loop(L) });
            else if (b) ops.push({ k: 'into', place: { to: 'st' }, items: [st(S('sc'))] });
            else pushEach(ops, S('sc'));
            if (b) ops.push({ k: 'ch', n: b });
          }
          out.push({ params: { ch: L, every: 1, bar: b }, ops, cost: lcost });
        }
      }
    }
    return out;
  },
  flatEntries(_entries, ops) {
    // judged by its sc and the bars between: the loops stand out of the round, as picots do
    const out: Entry[] = [];
    for (const o of ops) {
      if (o.k === 'each') for (let i = 0; i < o.count; i++) out.push({ kind: 'st', type: 'sc' });
      else if (o.k === 'into') for (const it of o.items) if (it.k === 'st') for (let i = 0; i < it.n; i++) out.push({ kind: 'st', type: 'sc' });
      if (o.k === 'ch') out.push({ kind: 'sp', len: o.n });
    }
    return out;
  },
};

/* ================================================================== shell & loop (Beeton D'Oyley No. 8, No. 2) */

function fanItems(h: Height, size: number, open: number): Item[] {
  if (!open) return [st(S(h), size)];
  const items: Item[] = [st(S(h))];
  for (let i = 1; i < size; i++) items.push({ k: 'ch', n: open }, st(S(h)));
  return items;
}

const shellloop: Motif = {
  id: 'shellloop', label: 'Shell & loop', texture: 'lacy', accepts: ['solid', 'lace'],
  blurb: 'Fans of tall stitches — open `(tr, ch 1, tr, ch 1, tr)` or closed `3 tr` — with long chain loops between; optionally a second round that crowns each fan with a V `(2 tr, ch 5, 2 tr)` and ties each loop with `(sc, ch 3, sc)` — the start of a pineapple-like fan.',
  params: [
    { key: 'st', label: 'Stitch', values: ['dc', 'tr'] },
    { key: 'size', label: 'Stitches in a fan', values: [3, 5, 7] },
    { key: 'open', label: 'Inside a fan', values: [0, 1, 2], format: (v) => (num(v) ? `ch ${v} between its stitches` : 'closed (side by side)') },
    { key: 'ch', label: 'Loop between fans', values: range(2, 9), format: fmtCh },
    { key: 'crown', label: 'Crown round', values: [0, 1], format: yesNo('yes — a V on each fan, a tie in each loop', 'no') },
    { key: 'vch', label: 'Chains in the V', values: [2, 3, 4, 5, 6], format: fmtCh },
    { key: 'tie', label: 'Tie in each loop', values: [1, 2, 3, 4, 5], format: (v) => `(sc, ch ${v}, sc)` },
    { key: 'bar', label: 'Chains each side of a tie', values: [2, 3, 4, 5, 6, 7], format: fmtCh },
  ],
  credit: {
    book: "Beeton's Book of Needlework", year: 1870, piece: "D'Oyley No. 8, pattern No. 2 (six-fan rosette)", slug: 'vintage-beeton-doyley-fan-rosette-6', rounds: 'Rnds 3–4',
    also: ['vintage-beeton-antimacassar-circle-8'],
  },
  span: (f) => 1 + num(f.crown, 0),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx), span = ctx.span ?? 1;
    const crown = span - 1;
    if (step === 0) {
      const counts = ctx.prev.kind === 'lace' ? [spaceSlots(ctx.prev.entries).slots.length] : anchorRange(stitchCount(ctx.prev.entries), 3, Math.floor(stitchCount(ctx.prev.entries)));
      for (const h of vals(fixed, 'st', allowedHeights(ctx, ['dc', 'tr'])).map(String) as Height[]) {
        for (const size of vals(fixed, 'size', [3, 5, 7]).map(Number)) {
          for (const open of vals(fixed, 'open', [0, 1, 2]).map(Number)) {
            for (const L of vals(fixed, 'ch', range(2, 9)).map(Number)) {
              // the crown ties each loop and works into the middle of each fan: the fan's chains must
              // differ from the loop's, and the loop must be long enough to tie
              if (crown && (open >= L || L < 4)) continue;
              for (const m of counts) {
                const r = anchorOps(ctx.prev, { m, group: () => fanItems(h, size, open), chain: L, maxSkip: 3 });
                if (!r) continue;
                const cost = r.cost + 0.02 * Math.abs(L - 6) + 0.03 * Math.abs(size - 3) + (h === 'tr' ? 0 : 0.02) + (open === 1 ? 0 : 0.02);
                out.push({ params: { st: h, size, open, ch: L, crown, per: m }, ops: r.ops, cost });
              }
            }
          }
        }
      }
      return out;
    }
    // the crown: a V on the middle stitch of each fan, a tie in each loop, bars between
    const first = ctx.history?.[ctx.index - 1];
    if (!first) return out;
    const h = String(first.params.st) as Height, size = num(first.params.size), L = num(first.params.ch);
    const fans = ctx.prev.entries.filter((e) => e.kind === 'sp' && e.len === L).length;
    if (!fans || ctx.prev.entries[0]?.kind !== 'st') return out;
    const half = (size - 1) / 2;
    for (const c of vals(fixed, 'vch', [2, 3, 4, 5, 6]).map(Number)) {
      for (const t of vals(fixed, 'tie', [1, 2, 3, 4, 5]).map(Number)) {
        for (const b of vals(fixed, 'bar', range(2, 7)).map(Number)) {
          const ops: Op[] = [];
          for (let q = 0; q < fans; q++) {
            pushSkip(ops, half);
            ops.push({ k: 'into', place: { to: 'st' }, items: [st(S(h), 2), { k: 'ch', n: c }, st(S(h), 2)] }, { k: 'ch', n: b });
            pushSkip(ops, half);
            ops.push({ k: 'into', place: { to: 'sp', len: L }, items: [st(S('sc')), { k: 'ch', n: t }, st(S('sc'))] }, { k: 'ch', n: b });
          }
          out.push({ params: { st: h, size, open: first.params.open, ch: L, crown: 1, vch: c, tie: t, bar: b }, ops, cost: 0.02 * Math.abs(c - 5) + 0.02 * Math.abs(t - 3) + 0.02 * Math.abs(b - 5) });
        }
      }
    }
    return out;
  },
};

/* ================================================================== long-spoke wheel (Clark's coaster, Beeton's wheels) */

const wheel: Motif = {
  id: 'wheel', label: 'Long-spoke wheel', texture: 'lacy', accepts: ['solid'],
  blurb: 'Long spokes — tr, dtr or triple treble (trtr) — with chain bars between, worked into the stitches or between them; optionally a second round covering every bar with sc: a wheel with a firm rim.',
  params: [
    { key: 'st', label: 'Spoke', values: ['dc', 'tr', 'dtr', 'trtr'], format: (v) => (v === 'trtr' ? 'trtr (triple treble)' : String(v)) },
    { key: 'ch', label: 'Bar', values: range(2, 9), format: fmtCh },
    { key: 'between', label: 'Spokes worked', values: [0, 1], format: yesNo('between two stitches', 'into a stitch') },
    { key: 'cover', label: 'Cover the bars', values: [0, 1], format: yesNo('yes — a round of sc over the bars', 'no') },
    { key: 'fill', label: 'sc over each bar', values: range(1, 24), format: (v) => `${v} sc` },
    { key: 'spoke', label: 'On each spoke', values: [0, 1], format: yesNo('an sc too', 'nothing (the cover skips it)') },
    { key: 'per', label: 'Spokes per repeat', values: range(1, 8) },
  ],
  credit: {
    book: "Clark's Crochet Book", year: 1915, piece: 'No. 221, Coaster Doily', slug: 'vintage-clark-coaster-doily-11', rounds: 'Rnds 2–5',
    also: ['vintage-beeton-doyley-wheel-24'],
  },
  span: (f) => 1 + num(f.cover, 0),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx), span = ctx.span ?? 1;
    if (step === 0) {
      const a = stitchCount(ctx.prev.entries);
      if (ctx.prev.kind !== 'solid' || !a) return out;
      const tall: Height[] = allowedHeights(ctx, ['tr']).includes('tr') ? ['tr'] : [];
      const hs = 'st' in fixed ? [String(fixed.st)] : [...tall, 'dtr', 'trtr'];
      for (const h of hs) {
        for (const L of vals(fixed, 'ch', range(2, 9)).map(Number)) {
          for (const btw of vals(fixed, 'between', [0, 1]).map(Number)) {
            for (const m of vals(fixed, 'per', anchorRange(a, 4, Math.max(1, Math.floor(a / 2)))).map(Number)) {
              const seg = spread(a, m);
              if (seg.some((s) => s - 1 > 4)) continue;
              const ops: Op[] = [];
              for (const len of seg) {
                ops.push({ k: 'into', place: btw ? { to: 'st', between: true } : { to: 'st' }, items: [st(S(h as Plain))] }, { k: 'ch', n: L });
                pushSkip(ops, len - 1);
              }
              const cost = 0.02 * Math.abs(L - 4) + (new Set(seg).size > 1 ? 0.15 : 0) + 0.05 * Math.abs(a / m - 2) + (btw ? 0.02 : 0) + (h === 'tr' ? 0.02 : 0);
              out.push({ params: { st: h, ch: L, between: btw, cover: span - 1, per: m }, ops, cost });
            }
          }
        }
      }
      return out;
    }
    // cover the bars: `fill` sc in each bar, an sc on each spoke or the spoke skipped (Clark's coaster)
    const L = Math.max(0, ...spaceSlots(ctx.prev.entries).slots.map((s) => s.len));
    if (!L) return out;
    for (const on of vals(fixed, 'spoke', [1, 0]).map(Number)) {
      for (const q of vals(fixed, 'fill', range(Math.max(1, L - 2), 2 * L + 4)).map(Number)) {
        const ops = bandOps(ctx.prev, () => (on ? [st(S('sc'))] : 'skip'), () => [st(S('sc'), q)]);
        out.push({ params: { fill: q, spoke: on }, ops, cost: 0.03 * Math.abs(q - (L + on)) + (on ? 0 : 0.02) });
      }
    }
    return out;
  },
};

/* ================================================================== mesh into the chains (1888 Mat No. 21) */

const chainmesh: Motif = {
  id: 'chainmesh', label: 'Mesh into the chains', texture: 'lacy', accepts: ['lace'],
  blurb: 'A fine ground over a round of loops: tall stitches worked into single chains of each loop — `dc in 1st ch of next ch-6 sp, ch 2, dc in 3rd ch of same sp, ch 2, dc in 5th ch of same sp, ch 2`.',
  params: [
    { key: 'st', label: 'Stitch', values: ['dc', 'tr'] },
    { key: 'k', label: 'Stitches into each loop', values: [1, 2, 3, 4, 5] },
    { key: 'ch', label: 'Chains between', values: [1, 2, 3], format: fmtCh },
  ],
  credit: {
    book: 'Instructions for Crochet Work (White)', year: 1888, piece: 'Crochet Mat No. 21', slug: 'vintage-white-mat-leaves-8', rounds: 'Rnd 8',
    also: ['vintage-kerzman-leaf-rosette-8'],
  },
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const { slots, trailing } = spaceSlots(ctx.prev.entries);
    if (!slots.length || slots.some((s) => s.len < 2)) return out;
    for (const h of vals(fixed, 'st', allowedHeights(ctx, ['dc', 'tr'])).map(String) as Height[]) {
      for (const k of vals(fixed, 'k', [1, 2, 3, 4, 5]).map(Number)) {
        if (slots.some((s) => k > s.len)) continue;
        for (const a of vals(fixed, 'ch', [1, 2, 3]).map(Number)) {
          const ops: Op[] = [];
          for (const s of slots) {
            for (let i = 0; i < k; i++) {
              const nth = 1 + Math.floor((i * s.len) / k);
              ops.push({ k: 'into', place: { to: 'chain', nth, len: s.len, ...(i ? { same: true } : {}) }, items: [st(S(h))] }, { k: 'ch', n: a });
            }
          }
          if (trailing) ops.push({ k: 'skipSt', n: trailing });
          out.push({ params: { st: h, k, ch: a }, ops, cost: 0.02 * Math.abs(a - 2) + (h === 'dc' ? 0 : 0.03) });
        }
      }
    }
    return out;
  },
};

/* ================================================================== crab-stitch edge (notation 3.14) */

/**
 * Reverse sc worked backwards round the piece: the round walks the round below from the stitch next
 * to the join, so the sector's ops are its entries in reverse order. Always the last round.
 */
const crab: Motif = {
  id: 'crab', label: 'Crab-stitch edge', texture: 'edge', accepts: ['solid', 'lace'],
  blurb: 'A last round of reverse sc (crab stitch), worked from left to right without turning: a firm, corded edge. Nothing can be worked onto it, so it is always the final round.',
  params: [
    { key: 'inc', label: 'Increases per repeat', values: range(0, 24) },
    { key: 'fill', label: 'rsc per chain', values: FILLS, format: (v) => `${v} per chain` },
  ],
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const rev = ctx.prev.entries.slice().reverse();
    const R = S('rsc');
    if (ctx.prev.kind === 'solid') {
      const a = rev.length;
      const sp = ctx.params?.stitches.rsc;
      for (const inc of ('inc' in fixed ? [num(fixed.inc)] : incRange(ctx, a, sp?.width ?? 0, sp?.height ?? 0))) {
        if (inc < 0 || inc > a) continue;
        const at = incPositions(a, inc, false);
        const ops: Op[] = [];
        for (let i = 0; i < a; i++) {
          if (at.has(i)) ops.push({ k: 'into', place: { to: 'st' }, items: [st(R, 2)] });
          else pushEach(ops, R);
        }
        out.push({ params: { inc }, ops, cost: 0 });
      }
    } else if (ctx.prev.kind === 'lace') {
      const lens = rev.filter((e) => e.kind === 'sp').map((e) => (e as { len: number }).len);
      const cum = lens.reduce<number[]>((acc, l) => [...acc, acc[acc.length - 1] + l], [0]);
      for (const f of 'fill' in fixed ? [num(fixed.fill)] : FILLS) {
        const q = lens.map((_, i) => Math.round(f * cum[i + 1]) - Math.round(f * cum[i]));
        if (q.some((x) => x < 1)) continue;
        const ops: Op[] = [];
        let i = 0;
        for (const e of rev) {
          if (e.kind === 'sp') ops.push({ k: 'into', place: { to: 'sp', len: e.len }, items: [st(R, q[i++])] });
          else pushEach(ops, R);
        }
        out.push({ params: { fill: f }, ops, cost: 0.05 * Math.abs(f - 1) });
      }
    }
    return out;
  },
};

export const ELEMENT_MOTIFS = { picotarch, fringe, shellloop, wheel, chainmesh, crab };
/** The new vintage elements in the order the designer offers them (crab is a doily motif: no vintage source). */
export const ELEMENT_ORDER = ['picotarch', 'fringe', 'shellloop', 'wheel', 'chainmesh'] as const;
