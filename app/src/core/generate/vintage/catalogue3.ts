/**
 * Round types of the round catalogue (docs/round_catalogue.md) built in designers round 3:
 *
 *   lily        lily fan between narrowing solid blocks (#4; Clark 1915 No. 240 Lily Doily, rows
 *               3–6): a block of tall stitches narrows by a stitch each side every round while the gore
 *               beside it grows: a long spoke between two loops, three loops over it, then a fan of
 *               tall stitches with ch 1 between in the middle loop (the lily), and clusters on the fan.
 *   starlattice star wedges with picot-lattice gores (#5; Clark 1915 No. 210 Star Centerpiece, rows
 *               1–3 "and continue in like manner"): a wedge of tr narrows two stitches a round while the
 *               gore grows a lattice of dtr columns with picot bars between them, the new columns made
 *               as a (dtr, ch 2, dtr) V in the middle. Adapted: worked on a solid band, not into a
 *               306-chain foundation ring.
 *   insertion   radial insertion columns with growing diamonds (#6; C&D 1915 Fig. 13, rounds 4–8): a
 *               column of `3 dc, ch 3, (2 dc, ch 3, 2 dc), ch 3, 3 dc` carried unchanged round after round
 *               (each group in the space below it), the ground between the columns ch loops either side
 *               of an sc block that grows 1 → 3 → 5 and shrinks again: diamonds in the net.
 *   spikegather widening tall block gathered into a spike (#9; Rundall 1915 Fig. 14, Rnds 3–4): a block
 *               of tr widened by a stitch at each edge, then `sc in next st, ch 4, trNtog over the rest of
 *               the block, ch L, sc in next sp, ch L`: a solid wheel turned into spikes.
 */
import type { Entry, Height, Op, ParamValue, RoundParams, Stitch } from '../types';
import { P, mirrored, num, range, spread, st, stitchCount, type Candidate, type Motif, type MotifCtx } from '../motifkit';

const fmtCh = (v: ParamValue) => `ch ${v}`;
const stepOf = (ctx: MotifCtx) => ctx.step ?? 0;
const vals = (fixed: RoundParams, key: string, auto: ParamValue[]) => (key in fixed ? [fixed[key]] : auto);
const S = (t: Height | 'dtr'): Stitch => ({ t });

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
/** Skip the next entries of the round below (stitches and spaces, in order). */
function skipEntries(ops: Op[], es: Entry[]) {
  for (const e of es) {
    if (e.kind === 'st') pushSkip(ops, 1);
    else ops.push({ k: 'skipSp', len: e.len });
  }
}
const solidBelow = (ctx: MotifCtx) => !ctx.prev.entries.some((e) => e.kind !== 'st');
/** The first round of the layer (its params say what the later rounds continue). */
const firstOf = (ctx: MotifCtx) => ctx.history?.[ctx.index - stepOf(ctx)];

/**
 * Engine 4 and later, mirror axes on the round below: each candidate again with t of its trailing
 * skipped stitches moved to the front (the round travels across them, emit's "sl st in next t + 1
 * sts"), t = 1 … all — its block slides along the round below to sit on an axis. The round made
 * still starts with the block, so the later rounds of the layer read it as before.
 */
function withTravel(ctx: MotifCtx, cands: Candidate[]): Candidate[] {
  if (!mirrored(ctx.prev)) return cands;
  const out = [...cands];
  for (const c of cands) {
    const last = c.ops[c.ops.length - 1];
    if (last?.k !== 'skipSt' || last.rnd !== undefined) continue;
    for (let t = 1; t <= last.n; t++) {
      const ops: Op[] = [{ k: 'skipSt', n: t }, ...c.ops.slice(0, -1)];
      if (last.n - t > 0) ops.push({ k: 'skipSt', n: last.n - t });
      out.push({ ...c, ops, cost: c.cost + 0.01 * t });
    }
  }
  return out;
}

/** A repeat of the round below cut into `per` equal parts (null when they differ). */
function parts(entries: Entry[], per: number): Entry[][] | null {
  if (entries.length % per) return null;
  const L = entries.length / per;
  const out: Entry[][] = [];
  for (let b = 0; b < per; b++) out.push(entries.slice(b * L, (b + 1) * L));
  return JSON.stringify(out.map((p) => p.map((e) => e.kind + (e.kind === 'sp' ? e.len : '')))) === JSON.stringify(out.map(() => out[0].map((e) => e.kind + (e.kind === 'sp' ? e.len : '')))) ? out : null;
}

/* ================================================================== spike gather (#9) */

const spikegather: Motif = {
  id: 'spikegather', label: 'Gathered spikes', texture: 'lacy', accepts: ['solid'],
  blurb: 'A block of trebles widened by a stitch at each edge with a chain loop between blocks; then an sc on the first stitch, ch 4 and the rest of the block gathered into one cluster, with long loops either side caught in the loop below — a solid wheel turned into spikes.',
  params: [
    { key: 'st', label: 'Stitch', values: ['tr', 'dc'] },
    { key: 'per', label: 'Spikes per repeat', values: [1, 2] },
    { key: 'ch', label: 'Loop between blocks', values: range(2, 7), format: fmtCh },
    { key: 'loop', label: 'Loops either side of a spike', values: range(4, 10), format: fmtCh },
    { key: 'upright', label: 'Spike', values: [0, 1], format: (v) => (v ? 'upright (sc either side)' : 'leaning (as the book)') },
    { key: 'rounds', label: 'Rounds', values: [2] },
  ],
  credit: { book: 'The Rundall Book', year: 1915, piece: 'Point medallion, Fig. 14', slug: 'vintage-rundall-point-medallion-8', rounds: 'Rnds 3–4' },
  span: () => 2,
  candidates(ctx, fixed) {
    const step = stepOf(ctx);
    const out: Candidate[] = [];
    if (step === 0) {
      if (!solidBelow(ctx)) return out;
      const a = stitchCount(ctx.prev.entries);
      for (const h of vals(fixed, 'st', ['tr', 'dc']).map(String) as ('tr' | 'dc')[]) {
        for (const per of vals(fixed, 'per', [1, 2]).map(Number)) {
          const seg = spread(a, per);
          if (seg.some((x) => x !== seg[0])) continue;
          const len = seg[0];
          // the block covers the part's stitches, less a skip of 0 – 2 under the loop; 4 – 9 stitches
          for (const g of [0, 1, 2]) {
            const B = len - g;
            if (B < 4 || B > 9) continue;
            for (const c of vals(fixed, 'ch', range(2, 7)).map(Number)) {
              const ops: Op[] = [];
              for (let b = 0; b < per; b++) {
                ops.push({ k: 'into', place: { to: 'st' }, items: [st(S(h), 2)] });
                pushEach(ops, S(h), B - 2);
                ops.push({ k: 'into', place: { to: 'st' }, items: [st(S(h), 2)] });
                ops.push({ k: 'ch', n: c });
                pushSkip(ops, g);
              }
              out.push({ params: { st: h, per, ch: c, rounds: 2 }, ops, cost: 0.03 * g + 0.02 * Math.abs(c - 5) + (h === 'tr' ? 0 : 0.05) });
            }
          }
        }
      }
      return withTravel(ctx, out);
    }
    const first = firstOf(ctx);
    if (!first) return out;
    const h = String(first.params.st ?? 'tr') as 'tr' | 'dc';
    const per = num(first.params.per, 1);
    const ps = parts(ctx.prev.entries, per);
    if (!ps) return out;
    const p = ps[0];
    // [block of B + 2 stitches, one loop]
    const B = p.filter((e) => e.kind === 'st').length;
    if (p.length !== B + 1 || p[B].kind !== 'sp') return out;
    const legs = B - 1;
    if (legs < 3) return out;
    const spLen = (p[B] as { len: number }).len;
    for (const L of vals(fixed, 'loop', range(4, 10)).map(Number)) {
      // as the book: sc on the first stitch, ch 4, the rest gathered (the spike leans off the sc)
      const ups = vals(fixed, 'upright', [0, 1]).map(Number);
      const ops: Op[] = [];
      for (let b = 0; b < per && ups.includes(0); b++) {
        ops.push({ k: 'into', place: { to: 'st' }, items: [st(P('sc'))] });
        ops.push({ k: 'ch', n: 4 });
        ops.push({ k: 'tog', s: h, legs });
        ops.push({ k: 'ch', n: L });
        ops.push({ k: 'into', place: { to: 'sp', len: spLen }, items: [st(P('sc'))] });
        ops.push({ k: 'ch', n: L });
      }
      if (ops.length) out.push({ params: { loop: L, upright: 0 }, ops, cost: 0.02 * Math.abs(L - 7) });
      // upright: an sc on each edge stitch, ch 4 either side of the spike (mirror-symmetric)
      if (B - 2 >= 3 && ups.includes(1)) {
        const sym: Op[] = [];
        for (let b = 0; b < per; b++) {
          sym.push({ k: 'into', place: { to: 'st' }, items: [st(P('sc'))] }, { k: 'ch', n: 4 }, { k: 'tog', s: h, legs: B - 2 }, { k: 'ch', n: 4 });
          sym.push({ k: 'into', place: { to: 'st' }, items: [st(P('sc'))] }, { k: 'ch', n: L });
          sym.push({ k: 'into', place: { to: 'sp', len: spLen }, items: [st(P('sc'))] }, { k: 'ch', n: L });
        }
        out.push({ params: { loop: L, upright: 1 }, ops: sym, cost: 0.02 * Math.abs(L - 7) + 0.01 });
      }
    }
    return out;
  },
};

/* ================================================================== insertion columns (#6) */

/** The column: `3 dc, ch 3, (2 dc, ch 3, 2 dc), ch 3, 3 dc` as entries. */
const COLUMN_KEY = 'st,st,st,sp3,st,st,sp3,st,st,sp3,st,st,st';
const keyOf = (es: Entry[]) => es.map((e) => (e.kind === 'st' ? 'st' : `sp${e.len}`)).join(',');

const insertion: Motif = {
  id: 'insertion', label: 'Insertion columns', texture: 'lacy', accepts: ['solid'],
  blurb: 'A radial column of `3 dc, ch 3, (2 dc, ch 3, 2 dc), ch 3, 3 dc` carried round after round, each group in the space below it, with chain loops either side of an sc block between the columns that grows by a stitch each side and shrinks again — little diamonds in the net.',
  params: [
    { key: 'per', label: 'Columns per repeat', values: [1] },
    { key: 'ch', label: 'Ground loops', values: range(3, 9), format: fmtCh },
    { key: 'rounds', label: 'Rounds', values: [3, 4, 5] },
  ],
  credit: { book: 'The Priscilla Crochet Book: Centrepieces and Doilies', year: 1915, piece: 'Doily, Fig. 13', slug: '', rounds: 'rounds 4–8' },
  span: (f) => num(f.rounds, 3),
  candidates(ctx, fixed) {
    const step = stepOf(ctx), span = ctx.span ?? 3;
    // the sc block of the diamond this round: 1, 3, 5 … up to the middle, then back down
    const block = (k: number) => 1 + 2 * Math.min(k, span - 1 - k);
    const out: Candidate[] = [];
    if (step === 0) {
      if (!solidBelow(ctx)) return out;
      const a = stitchCount(ctx.prev.entries);
      // the column takes 9 stitches (3 dc, sk 1, shell in next, sk 1, 3 dc), the ground the rest: ch L, sk x, sc, ch L, sk y
      const rest = a - 9;
      if (rest < 3) return out;
      const x = Math.floor((rest - 1) / 2), y = rest - 1 - x;
      if (x !== y && !('ch' in fixed)) { /* an odd ground is kept; the sc sits one off the middle */ }
      for (const L of vals(fixed, 'ch', range(3, 9)).map(Number)) {
        const ops: Op[] = [];
        pushEach(ops, S('dc'), 3);
        ops.push({ k: 'ch', n: 3 });
        pushSkip(ops, 1);
        ops.push({ k: 'into', place: { to: 'st' }, items: [st(S('dc'), 2), { k: 'ch', n: 3 }, st(S('dc'), 2)] });
        ops.push({ k: 'ch', n: 3 });
        pushSkip(ops, 1);
        pushEach(ops, S('dc'), 3);
        ops.push({ k: 'ch', n: L });
        pushSkip(ops, x);
        ops.push({ k: 'into', place: { to: 'st' }, items: [st(P('sc'))] });
        ops.push({ k: 'ch', n: L });
        pushSkip(ops, y);
        out.push({ params: { per: 1, ch: L, rounds: span }, ops, cost: 0.02 * Math.abs(L - 5) + (x !== y ? 0.05 : 0) });
      }
      return withTravel(ctx, out);
    }
    const E = ctx.prev.entries;
    // [column (13 entries), sp, block of b sc, sp]
    if (E.length < 16 || keyOf(E.slice(0, 13)) !== COLUMN_KEY) return out;
    const g = E.slice(13);
    const b = g.length - 2;
    if (g[0].kind !== 'sp' || g[g.length - 1].kind !== 'sp' || g.slice(1, -1).some((e) => e.kind !== 'st') || b !== block(step - 1)) return out;
    const want = block(step);
    for (const L of vals(fixed, 'ch', range(3, 11)).map(Number)) {
      const ops: Op[] = [];
      // the column, each group in the space below it
      pushSkip(ops, 3);
      ops.push({ k: 'into', place: { to: 'sp', len: 3 }, items: [st(S('dc'), 3)] });
      ops.push({ k: 'ch', n: 3 });
      pushSkip(ops, 2);
      ops.push({ k: 'into', place: { to: 'sp', len: 3 }, items: [st(S('dc'), 2), { k: 'ch', n: 3 }, st(S('dc'), 2)] });
      ops.push({ k: 'ch', n: 3 });
      pushSkip(ops, 2);
      ops.push({ k: 'into', place: { to: 'sp', len: 3 }, items: [st(S('dc'), 3)] });
      pushSkip(ops, 3);
      // the ground: ch L, the block grown (an sc in each loop's end) or shrunk (a stitch off each side)
      ops.push({ k: 'ch', n: L });
      const gl = (g[0] as { len: number }).len, gr = (g[g.length - 1] as { len: number }).len;
      if (want > b) {
        ops.push({ k: 'into', place: { to: 'sp', len: gl }, items: [st(P('sc'))] });
        pushEach(ops, P('sc'), b);
        ops.push({ k: 'into', place: { to: 'sp', len: gr }, items: [st(P('sc'))] });
      } else {
        ops.push({ k: 'skipSp', len: gl });
        pushSkip(ops, 1);
        pushEach(ops, P('sc'), b - 2);
        pushSkip(ops, 1);
        ops.push({ k: 'skipSp', len: gr });
      }
      ops.push({ k: 'ch', n: L });
      const prevL = Math.max(gl, gr);
      out.push({ params: { ch: L }, ops, cost: 0.02 * Math.abs(L - prevL - 1) });
    }
    return out;
  },
};

/* ================================================================== lily (#4) */

const lily: Motif = {
  id: 'lily', label: 'Lily fans', texture: 'lacy', accepts: ['solid'],
  blurb: 'Blocks of trebles that narrow by a stitch each side every round while the gore beside them grows: a long spoke between two loops, three loops over it, then a fan of tall stitches with ch 1 between in the middle loop — the lily — and a cluster on every space of the fan.',
  params: [
    { key: 'width', label: 'First block', values: range(7, 16), format: (v) => `${v} tr` },
    { key: 'per', label: 'Lilies per repeat', values: [1, 2] },
    { key: 'ch', label: 'Loops', values: range(4, 10), format: fmtCh },
    { key: 'fan', label: 'Stitches in the lily', values: range(5, 9), format: (v) => `${v} dtr` },
    { key: 'rounds', label: 'Rounds', values: [3, 4] },
  ],
  credit: { book: "Clark's Crochet Book", year: 1915, piece: 'Lily Doily, No. 240', slug: '', rounds: 'rows 3–6' },
  span: (f) => num(f.rounds, 4),
  candidates(ctx, fixed) {
    const step = stepOf(ctx), span = ctx.span ?? 4;
    const out: Candidate[] = [];
    if (step === 0) {
      // tr in next W sts, ch c, sk g, dtr in next st (the spoke), ch c, sk g
      if (!solidBelow(ctx)) return out;
      const a = stitchCount(ctx.prev.entries);
      for (const per of vals(fixed, 'per', [1, 2]).map(Number)) {
        const seg = spread(a, per);
        if (seg.some((x) => x !== seg[0])) continue;
        for (const W of vals(fixed, 'width', range(7, 16)).map(Number)) {
          // the block keeps at least one stitch: W − 2·(span − 1) ≥ 1
          if (W - 2 * (span - 1) < 1 && !('width' in fixed)) continue;
          // the spoke: one dtr (an odd block, its middle a stitch) or two side by side (an even block,
          // its middle between two stitches) — so the block can sit on an axis of either kind
          const sp = W % 2 ? 1 : 2;
          const g2 = seg[0] - W - sp;
          if (g2 < 2 || g2 > 6 || g2 % 2) continue;
          for (const c of vals(fixed, 'ch', range(4, 10)).map(Number)) {
            const ops: Op[] = [];
            for (let b = 0; b < per; b++) {
              pushEach(ops, S('tr'), W); ops.push({ k: 'ch', n: c }); pushSkip(ops, g2 / 2);
              if (sp === 1) ops.push({ k: 'into', place: { to: 'st' }, items: [st(S('dtr'))] });
              else pushEach(ops, S('dtr'), 2);
              ops.push({ k: 'ch', n: c }); pushSkip(ops, g2 / 2);
            }
            out.push({ params: { width: W, per, ch: c, rounds: span }, ops, cost: 0.02 * Math.abs(c - 7) + 0.01 * Math.abs(g2 - 4) + (sp === 2 ? 0.02 : 0) });
          }
        }
      }
      return withTravel(ctx, out);
    }
    const first = firstOf(ctx);
    if (!first) return out;
    const per = num(first.params.per, 1);
    const ps = parts(ctx.prev.entries, per);
    if (!ps) return out;
    const p = ps[0];
    const W = p.findIndex((e) => e.kind !== 'st');
    if (W < 3) return out;
    const gore = p.slice(W);
    const narrow = (ops: Op[]) => { pushSkip(ops, 1); pushEach(ops, S('tr'), W - 2); pushSkip(ops, 1); };
    const F = vals(fixed, 'fan', range(5, 9)).map(Number);
    if (step === 1) {
      // gore below: sp, dtr (or two), sp → ch c, sc in next sp, ch c, sc in next sp, ch c (three loops, the middle one over the spoke)
      const gk = keyOf(gore).replace(/sp\d+/g, 'sp');
      if (gk !== 'sp,st,sp' && gk !== 'sp,st,st,sp') return out;
      const spoke = gore.length - 2;
      for (const c of vals(fixed, 'ch', range(4, 10)).map(Number)) {
        const ops: Op[] = [];
        for (let b = 0; b < per; b++) {
          narrow(ops);
          ops.push({ k: 'ch', n: c }, { k: 'into', place: { to: 'sp', len: (gore[0] as { len: number }).len }, items: [st(P('sc'))] });
          pushSkip(ops, spoke);
          ops.push({ k: 'ch', n: c }, { k: 'into', place: { to: 'sp', len: (gore[spoke + 1] as { len: number }).len }, items: [st(P('sc'))] }, { k: 'ch', n: c });
        }
        out.push({ params: { ch: c }, ops, cost: 0.02 * Math.abs(c - 7) });
      }
      return out;
    }
    if (step === 2) {
      // gore below: sp, sc, sp, sc, sp → ch c, sk sp, sk sc, the lily in the middle loop, sk sc, ch c, sk sp
      if (keyOf(gore).replace(/sp\d+/g, 'sp') !== 'sp,st,sp,st,sp') return out;
      for (const f of F) {
        for (const c of vals(fixed, 'ch', range(3, 9)).map(Number)) {
          const ops: Op[] = [];
          for (let b = 0; b < per; b++) {
            narrow(ops);
            ops.push({ k: 'ch', n: c });
            skipEntries(ops, gore.slice(0, 2));
            const items = [];
            for (let j = 0; j < f; j++) { items.push(st(S('dtr'))); if (j + 1 < f) items.push({ k: 'ch' as const, n: 1 }); }
            ops.push({ k: 'into', place: { to: 'sp', len: (gore[2] as { len: number }).len }, items });
            ops.push({ k: 'ch', n: c });
            skipEntries(ops, gore.slice(3));
          }
          out.push({ params: { fan: f, ch: c }, ops, cost: 0.03 * Math.abs(f - 8) + 0.02 * Math.abs(c - 5) });
        }
      }
      return out;
    }
    // step 3: a tr3 cluster in each ch-1 sp of the lily with ch k between, the loops either side
    const fanStart = gore.findIndex((e) => e.kind === 'st');
    const fan = gore.slice(fanStart, gore.length - 1);
    const sps = fan.filter((e) => e.kind === 'sp').length;
    if (fanStart !== 1 || gore[gore.length - 1].kind !== 'sp' || sps < 3 || fan.some((e) => e.kind === 'sp' && e.len !== 1)) return out;
    for (const k of vals(fixed, 'tie', [2, 3, 4]).map(Number)) {
      for (const c of vals(fixed, 'ch', range(3, 9)).map(Number)) {
        const ops: Op[] = [];
        for (let b = 0; b < per; b++) {
          if (W >= 3) narrow(ops); else pushEach(ops, S('tr'), W);
          ops.push({ k: 'ch', n: c }, { k: 'skipSp', len: (gore[0] as { len: number }).len }, { k: 'skipSt', n: 1 });
          for (let j = 0; j < sps; j++) {
            ops.push({ k: 'into', place: { to: 'sp', len: 1 }, items: [st({ t: 'cl', base: 'tr', legs: 3 })] });
            if (j + 1 < sps) ops.push({ k: 'ch', n: k });
            pushSkip(ops, 1);
          }
          ops.push({ k: 'ch', n: c }, { k: 'skipSp', len: (gore[gore.length - 1] as { len: number }).len });
        }
        out.push({ params: { tie: k, ch: c }, ops, cost: 0.02 * Math.abs(c - 5) + 0.02 * Math.abs(k - 3) });
      }
    }
    return out;
  },
};

/* ================================================================== star lattice (#5) */

const starlattice: Motif = {
  id: 'starlattice', label: 'Star lattice', texture: 'lacy', accepts: ['solid'],
  blurb: 'Wedges of trebles that lose a stitch each side every round while the gore between them grows a lattice of double-treble columns with picot bars between: one column, then a V of two, then a new V in the middle space each round — the star of a large centrepiece.',
  params: [
    { key: 'width', label: 'First wedge', values: range(5, 17), format: (v) => `${v} tr` },
    { key: 'picot', label: 'Picot', values: [3, 4, 5], format: (v) => `ch-${v} picot` },
    { key: 'rounds', label: 'Rounds', values: [3, 4, 5] },
  ],
  credit: { book: "Clark's Crochet Book", year: 1915, piece: 'Star Centerpiece, No. 210', slug: '', rounds: 'rows 1–3' },
  span: (f) => num(f.rounds, 4),
  candidates(ctx, fixed) {
    const step = stepOf(ctx), span = ctx.span ?? 4;
    const out: Candidate[] = [];
    const bar = (ops: Op[] | unknown[], pc: number) => (ops as Op[]).push({ k: 'ch', n: 1 }, { k: 'picot', n: pc }, { k: 'ch', n: 1 });
    if (step === 0) {
      // tr in next W sts, bar, sk 1, dtr in next st, bar, sk the rest
      if (!solidBelow(ctx)) return out;
      const a = stitchCount(ctx.prev.entries);
      for (const W of vals(fixed, 'width', range(5, 17)).map(Number)) {
        if (W - 2 * (span - 1) < 1 && !('width' in fixed)) continue;
        // the first column: one dtr (an odd wedge) or two side by side (an even wedge), so the wedge
        // can sit on an axis through a stitch or between two
        const cols = W % 2 ? 1 : 2;
        const rest = a - W - cols;
        if (rest < 2 || rest > 4) continue;
        const l = Math.floor(rest / 2), r = rest - l;
        for (const pc of vals(fixed, 'picot', [3, 4, 5]).map(Number)) {
          const ops: Op[] = [];
          pushEach(ops, S('tr'), W); bar(ops, pc); pushSkip(ops, l);
          if (cols === 1) ops.push({ k: 'into', place: { to: 'st' }, items: [st(S('dtr'))] });
          else pushEach(ops, S('dtr'), 2);
          bar(ops, pc); pushSkip(ops, r);
          out.push({ params: { width: W, picot: pc, rounds: span }, ops, cost: 0.02 * Math.abs(pc - 4) + (l !== r ? 0.05 : 0) + (cols === 2 ? 0.02 : 0) });
        }
      }
      return withTravel(ctx, out);
    }
    const first = firstOf(ctx);
    if (!first) return out;
    const pc = num(first.params.picot, 4);
    const E = ctx.prev.entries;
    const W = E.findIndex((e) => e.kind !== 'st');
    if (W < 3) return out;
    const gore = E.slice(W);
    // the gore read as columns: dtr, separated by bars (two ch-1 sps) or by the V's ch-2 sp
    const ops: Op[] = [];
    pushSkip(ops, 1); pushEach(ops, S('tr'), W - 2); pushSkip(ops, 1);
    // leading bar
    if (gore[0]?.kind !== 'sp' || gore[1]?.kind !== 'sp') return out;
    ops.push({ k: 'skipSp', len: 1 }, { k: 'skipSp', len: 1 });
    bar(ops, pc);
    let i = 2;
    const body = gore.slice(2, gore.length - 2);
    if (gore[gore.length - 1]?.kind !== 'sp' || gore[gore.length - 2]?.kind !== 'sp') return out;
    let made = false;
    for (i = 0; i < body.length; i++) {
      const e = body[i];
      if (e.kind === 'st') {
        // two columns side by side (round 1 of an even wedge): a V from one to the other
        if (body.length === 2 && body[1].kind === 'st') {
          ops.push({ k: 'into', place: { to: 'st' }, items: [st(S('dtr'))] }, { k: 'ch', n: 2 }, { k: 'into', place: { to: 'st' }, items: [st(S('dtr'))] });
          made = true; i++; continue;
        }
        // a single column (round 1): split into a V; otherwise carried up
        if (body.length === 1) { ops.push({ k: 'into', place: { to: 'st' }, items: [st(S('dtr')), { k: 'ch', n: 2 }, st(S('dtr'))] }); made = true; }
        else ops.push({ k: 'into', place: { to: 'st' }, items: [st(S('dtr'))] });
      } else if (e.len === 2) {
        // the V's middle space: a new V, bars either side of it
        bar(ops, pc);
        ops.push({ k: 'into', place: { to: 'sp', len: 2 }, items: [st(S('dtr')), { k: 'ch', n: 2 }, st(S('dtr'))] });
        bar(ops, pc);
        made = true;
      } else if (e.len === 1 && body[i + 1]?.kind === 'sp' && (body[i + 1] as { len: number }).len === 1) {
        // a bar between columns, carried up
        ops.push({ k: 'skipSp', len: 1 }, { k: 'skipSp', len: 1 });
        bar(ops, pc);
        i++;
      } else return out;
      if (e.kind === 'st' || e.len === 2) {
        // stitches are consumed one by one; a skipped space is passed with skipSp
      }
    }
    if (!made) return out;
    ops.push({ k: 'skipSp', len: 1 }, { k: 'skipSp', len: 1 });
    bar(ops, pc);
    out.push({ params: {}, ops, cost: 0 });
    return out;
  },
};

export const CATALOGUE3_MOTIFS = { lily, starlattice, insertion, spikegather };
export const CATALOGUE3_ORDER = ['lily', 'starlattice', 'insertion', 'spikegather'] as const;
