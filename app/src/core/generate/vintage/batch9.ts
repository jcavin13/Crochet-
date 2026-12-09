/**
 * Layers for corpus batch 9 pieces the reconstruction could not rebuild (core/mine/reconstruct.ts).
 *
 *   pinwheel   solid arms between chain spaces that curve round the centre (Home Needlework
 *              Magazine, January 1915, Pin-Wheel Centrepiece No. 151-36, Rnds 7–43). A solid band
 *              is opened into arms (an increase at the arm's start, `ch L, sk g` after it); then
 *              each round works sc on the arm's stitches and some sc into the space, and opens a new
 *              space. Three phases, in this order:
 *                grow   sc in each st of the arm, 2 sc in the space: the arm gains 2;
 *                shift  sk the arm's first st, sc in the rest, 1 sc in the space: the arm keeps its
 *                       width and moves one stitch round;
 *                lean   sk the first st, sc in the rest, 2 sc in the space: it moves and gains 1.
 *              Every arm moves the same way, so the piece has rotations only (C n, no mirror).
 *   widefan    fans that widen into the chain gaps beside them (Cornelia Mee, Crochet Explained and
 *              Illustrated, Second Series, 1846, Fifth Doily, Rnds 2–5): a group of tall stitches
 *              in the middle chain of each loop, ch g between; then each round a tall stitch on each
 *              stitch of the fan and one "beyond" on each side — in the first and the last chain of
 *              the gap — with a new ch g between, so each fan gains 2 without an increase inside
 *              it; optionally a closing plain round, a short stitch in every stitch and every chain.
 *   meshstar   a solid star eaten by net (Anne Orr, Center Pieces and Lunch Sets in Crochet Work,
 *              1915, Plate No. 10, Star Lunch Set, Small Piece, Rows 2–12): sc wedges between ch
 *              gaps grow by 2 a round (2 sc in the first and the last stitch); then each round the
 *              wedge gives up its two end stitches to the net — the first time one post sc on the
 *              wedge's last stitch (the one before it passed over), after that a post sc on each of
 *              the two end stitches and on every post below — with ch c between posts, so the
 *              stitches stay the same and each gap gains two meshes a round.
 *
 * None is drawn by any sampler (random.ts GRAMMAR: no weights), offered by a layer list, or counted
 * by the corpus coverage (core/mine reads VINTAGE_ORDER and CATALOGUE_ORDER only), so no seed's
 * design changes.
 */
import type { Entry, Height, Op, ParamValue, RoundParams } from '../types';
import { P, allowedHeights, num, range, spread, st, stitchCount, type Candidate, type Motif } from '../motifkit';

const fmtCh = (v: ParamValue) => `ch ${v}`;
const vals = (fixed: RoundParams, key: string, auto: ParamValue[]) => (key in fixed ? [fixed[key]] : auto);

/** One repeat as runs of stitches each followed by one space, starting on a stitch: [{ run, sp }], or null. */
export function runsOf(prev: Entry[]): { run: number; sp: number }[] | null {
  // from the first stitch; when the repeat ends on stitches (a run cut by the repeat's edge), from
  // the first stitch after a space
  const k0 = prev.findIndex((e) => e.kind === 'st');
  if (k0 < 0) return null;
  const k = prev[prev.length - 1].kind === 'st' ? prev.findIndex((e, i) => e.kind === 'st' && i > 0 && prev[i - 1].kind === 'sp') : k0;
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

/* ================================================================== pinwheel */

/** Which phase round `step` (≥ 1) of the pinwheel is in. */
export function pinwheelPhase(step: number, grow: number, shift: number): 'grow' | 'shift' | 'lean' {
  return step <= grow ? 'grow' : step <= grow + shift ? 'shift' : 'lean';
}

const pinwheel: Motif = {
  id: 'pinwheel', label: 'Pinwheel arms', texture: 'solid', accepts: ['solid'],
  blurb: 'A solid band opened into arms between chain spaces; each round the arms take stitches from the space beside them — first growing by 2, then moving a stitch round (the first stitch passed over), then moving and growing by 1 — so they curve round the centre, all leaning one way.',
  params: [
    heightOf(),
    { key: 'width', label: 'Stitches under each new arm', values: range(1, 8), format: (v) => `${v} sts` },
    { key: 'ch', label: 'Space', values: range(2, 8), format: fmtCh },
    { key: 'grow', label: 'Rounds growing by 2', values: range(0, 12) },
    { key: 'shift', label: 'Rounds moving round', values: range(0, 12) },
    { key: 'rounds', label: 'Rounds', values: range(2, 40) },
  ],
  credit: { book: 'Home Needlework Magazine, Vol. XVII No. 1', year: 1915, piece: 'Pin-Wheel Centrepiece No. 151-36 (Mrs. A. O. L. Wertman)', slug: 'vintage-hnm-1915-pinwheel-centrepiece-8', rounds: 'Rnds 7–43' },
  span: (f) => num(f.rounds, 8),
  candidates(ctx, fixed) {
    const step = ctx.step ?? 0, span = ctx.span ?? 8;
    const out: Candidate[] = [];
    const hs = vals(fixed, 'st', allowedHeights(ctx, ['sc', 'hdc', 'dc'])).map(String) as Height[];
    if (step === 0) {
      // open the band: `2 st in next st, st in next w − 1 sts, ch L, sk g` on each arm's share
      if (ctx.prev.kind !== 'solid' || ctx.prev.entries.some((e) => e.kind !== 'st')) return out;
      const a = stitchCount(ctx.prev.entries);
      const per = 1;
      const seg = spread(a, per);
      for (const h of hs) {
        for (const w of vals(fixed, 'width', range(1, 8)).map(Number)) {
          const g = seg[0] - w;
          if (g < 2 || g > 8 || seg.some((x) => x !== seg[0])) continue;
          for (const L of vals(fixed, 'ch', range(2, 8)).map(Number)) {
            const ops: Op[] = [{ k: 'into', place: { to: 'st' }, items: [st(P(h), 2)] }];
            if (w > 1) ops.push({ k: 'each', s: P(h), count: w - 1 });
            ops.push({ k: 'ch', n: L }, { k: 'skipSt', n: g });
            out.push({ params: { st: h, width: w, ch: L, rounds: span }, ops, cost: 0.03 * Math.abs(g - L) + 0.02 * Math.abs(L - 4) });
          }
        }
      }
      return out;
    }
    const rs = ctx.prev.kind === 'lace' ? runsOf(ctx.prev.entries) : null;
    if (!rs) return out;
    const phase = pinwheelPhase(step, num(fixed.grow, span - 1), num(fixed.shift, 0));
    const pass = phase === 'grow' ? 0 : 1, inSp = phase === 'shift' ? 1 : 2;
    if (rs.some((r) => r.run <= pass)) return out;
    const h0 = (ctx.history?.[ctx.index - step]?.params.st as Height | undefined) ?? hs[0];
    for (const L of vals(fixed, 'ch', range(2, 8)).map(Number)) {
      const ops: Op[] = [];
      for (const r of rs) {
        if (pass) ops.push({ k: 'skipSt', n: pass });
        ops.push({ k: 'each', s: P(h0), count: r.run - pass });
        ops.push({ k: 'into', place: { to: 'sp', len: r.sp }, items: [st(P(h0), inSp)] }, { k: 'ch', n: L });
      }
      out.push({ params: { ch: L }, ops, cost: 0.03 * Math.abs(L - Math.max(...rs.map((r) => r.sp))) });
    }
    return out;
  },
};

/* ================================================================== widening fans */

/** The ops of one repeat in the order of the round below: `onSts(n)` for each run of n stitches, `onSp(len)` for each space. */
function inOrder(prev: Entry[], onSts: (n: number) => Op[], onSp: (len: number) => Op[]): Op[] {
  const ops: Op[] = [];
  let run = 0;
  for (const e of prev) {
    if (e.kind === 'st') { run++; continue; }
    if (run) ops.push(...onSts(run));
    run = 0;
    ops.push(...onSp(e.len));
  }
  if (run) ops.push(...onSts(run));
  return ops;
}

/** `st in 1st ch of next sp, …, st in kth ch of same sp`: one stitch into each of the given chains of a space. */
function intoChains(len: number, nths: number[], s: Height): Op[] {
  return nths.map((nth, i) => ({ k: 'into' as const, place: { to: 'chain' as const, nth, len, ...(i ? { same: true } : {}) }, items: [st(P(s))] }));
}

const widefan: Motif = {
  id: 'widefan', label: 'Fans widening into the gaps', texture: 'lacy', accepts: ['lace'],
  blurb: 'A group of tall stitches in the middle chain of each loop, chains between; each round a tall stitch on every stitch of the fan and one more in the first and last chain of the gap either side, so the fans widen into the gaps; optionally closed by a plain round worked into every stitch and chain.',
  params: [
    { key: 'st', label: 'Stitch', values: ['dc', 'tr'] },
    { key: 'fan', label: 'First group', values: range(2, 5), format: (v) => `${v} sts` },
    { key: 'ch', label: 'Gap', values: [3, 4, 5], format: fmtCh },
    { key: 'close', label: 'Closing plain round', values: [0, 1], format: (v) => (Number(v) ? 'yes' : 'no') },
    { key: 'rounds', label: 'Rounds', values: range(2, 6) },
  ],
  credit: { book: 'Crochet Explained and Illustrated, Second Series (Cornelia Mee)', year: 1846, piece: 'Fifth Doily', slug: 'vintage-mee-doily-fan-wheel-8', rounds: 'Rnds 2–5' },
  span: (f) => num(f.rounds, 3),
  candidates(ctx, fixed) {
    const step = ctx.step ?? 0, span = ctx.span ?? 3;
    const out: Candidate[] = [];
    const rs = ctx.prev.kind === 'lace' ? runsOf(ctx.prev.entries) : null;
    if (!rs) return out;
    const first = ctx.history?.[ctx.index - step];
    const h = (step === 0 ? undefined : first?.params.st as Height | undefined);
    const close = step > 0 && step === span - 1 && num(fixed.close, 0) === 1;
    if (step === 0) {
      // a group in the middle chain of each loop; the stitches between the loops passed over
      if (rs.some((r) => r.sp < 3)) return out;
      for (const s of vals(fixed, 'st', allowedHeights(ctx, ['dc', 'tr'])).map(String) as Height[]) {
        for (const F of vals(fixed, 'fan', range(2, 5)).map(Number)) {
          for (const G of vals(fixed, 'ch', [3, 4, 5]).map(Number)) {
            const ops = inOrder(ctx.prev.entries, (n) => [{ k: 'skipSt', n }], (len) => [{ k: 'into', place: { to: 'chain', nth: Math.ceil(len / 2), len }, items: [st(P(s), F)] }, { k: 'ch', n: G }]);
            out.push({ params: { st: s, fan: F, ch: G, rounds: span }, ops, cost: 0.02 * Math.abs(F - 3) + 0.02 * Math.abs(G - 3) });
          }
        }
      }
      return out;
    }
    if (!h || rs.some((r) => r.sp < 2)) return out;
    if (close) {
      // the plain round: a short stitch in every stitch and every chain
      const ops = inOrder(ctx.prev.entries, (n) => [{ k: 'each', s: P('sc'), count: n }], (len) => intoChains(len, range(1, len), 'sc'));
      out.push({ params: { close: 1 }, ops, cost: 0 });
      return out;
    }
    for (const G of vals(fixed, 'ch', [3, 4, 5]).map(Number)) {
      // on the fan, then one beyond on each side: the first chain of the gap ends this fan, its last
      // chain starts the next one, the new chain passes over the chains between
      const ops = inOrder(ctx.prev.entries, (n) => [{ k: 'each', s: P(h), count: n }], (len) => {
        const [a, z] = intoChains(len, [1, len], h);
        return [a, { k: 'ch', n: G }, z];
      });
      out.push({ params: { ch: G }, ops, cost: 0.02 * Math.abs(G - 3) });
    }
    return out;
  },
};

/* ================================================================== star eaten by net */

const meshstar: Motif = {
  id: 'meshstar', label: 'Star into net', texture: 'lacy', accepts: ['lace'],
  blurb: 'Solid sc wedges between chain gaps grow by 2 a round; then each round each wedge gives its two end stitches to a growing net of single-sc posts with chains between, until only the points are left.',
  params: [
    { key: 'ch', label: 'Mesh', values: range(1, 5), format: fmtCh },
    { key: 'grow', label: 'Rounds growing', values: range(0, 10) },
    { key: 'rounds', label: 'Rounds', values: range(2, 20) },
  ],
  credit: { book: 'Center Pieces and Lunch Sets in Crochet Work (Anne Orr)', year: 1915, piece: 'Plate No. 10, Star Lunch Set, Small Piece', slug: 'vintage-orr-1915-star-doily-10', rounds: 'Rows 2–12' },
  span: (f) => num(f.rounds, 6),
  candidates(ctx, fixed) {
    const step = ctx.step ?? 0, span = ctx.span ?? 6;
    const out: Candidate[] = [];
    if (ctx.prev.kind !== 'lace') return out;
    const grow = num(fixed.grow, Math.ceil(span / 2));
    const e = ctx.prev.entries;
    const k = e.findIndex((x) => x.kind === 'st');
    if (k < 0) return out;
    // one repeat read from its wedge: W stitches, then spaces with one post between each two
    const rot = [...e.slice(k), ...e.slice(0, k)];
    let W = 0;
    while (W < rot.length && rot[W].kind === 'st') W++;
    const rest = rot.slice(W);
    if (!rest.length || rest.some((x, i) => (i % 2 === 0) !== (x.kind === 'sp')) || rest[rest.length - 1].kind !== 'sp') return out;
    if (k !== 0 && e[e.length - 1].kind !== 'sp') return out;
    const sps = rest.filter((x): x is Extract<Entry, { kind: 'sp' }> => x.kind === 'sp').map((x) => x.len);
    const into: Op = { k: 'into', place: { to: 'st' }, items: [st(P('sc'))] };
    for (const C of vals(fixed, 'ch', range(1, 5)).map(Number)) {
      const ops: Op[] = [];
      if (step < grow) {
        // the wedge grows: 2 sc in its first and last stitch, sc between, ch c over the gap
        if (sps.length !== 1 || W < 2) return out;
        ops.push({ k: 'into', place: { to: 'st' }, items: [st(P('sc'), 2)] });
        if (W > 2) ops.push({ k: 'each', s: P('sc'), count: W - 2 });
        ops.push({ k: 'into', place: { to: 'st' }, items: [st(P('sc'), 2)] }, { k: 'ch', n: C }, { k: 'skipSp', len: sps[0] });
      } else if (step === grow) {
        // the first trade: a post on the wedge's last stitch, the one before it passed over
        if (sps.length !== 1 || W < 3) return out;
        ops.push({ k: 'each', s: P('sc'), count: W - 2 }, { k: 'skipSt', n: 1 }, { k: 'ch', n: C }, into, { k: 'ch', n: C }, { k: 'skipSp', len: sps[0] });
      } else {
        // later trades: a post on each of the wedge's two end stitches and on every post below
        if (W < 3) return out;
        ops.push({ k: 'each', s: P('sc'), count: W - 2 }, { k: 'ch', n: C }, into, { k: 'ch', n: C }, into);
        for (let j = 0; j < sps.length - 1; j++) ops.push({ k: 'skipSp', len: sps[j] }, { k: 'ch', n: C }, into);
        ops.push({ k: 'skipSp', len: sps[sps.length - 1] }, { k: 'ch', n: C });
      }
      // in the order of the round below: the repeat may begin inside the spaces
      out.push({ params: step === 0 ? { ch: C, grow, rounds: span } : { ch: C }, ops: k === 0 ? ops : [], cost: 0.03 * Math.abs(C - Math.max(...sps)) });
    }
    return out.filter((c) => c.ops.length);
  },
};

function heightOf() {
  return { key: 'st', label: 'Stitch', values: ['sc', 'hdc', 'dc'] };
}

export const BATCH9_MOTIFS = { pinwheel, widefan, meshstar };
