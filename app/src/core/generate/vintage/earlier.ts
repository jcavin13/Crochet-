/**
 * Layers worked somewhere other than the next entry of the round just finished (notation 3.13):
 * into earlier rounds (`sc in next st of Rnd 2`), along the other side of a leaf's chain
 * (`dc in other side of next 8 ch`), into picots (`sc in next picot`) and spikes
 * (`sc in next st 2 rnds below`).
 *
 *   leaves     two-sided leaves: a chain worked back along, finished up its other side in the next
 *              round (Kerzman's Rosette No. VI, 1883; the 1888 Mat No. 21), one or two rings of
 *              them, the tips joined into an outer round
 *   rose       layered petals (Irish-rose / Beeton's layered rose): tiers of loops worked behind the
 *              petals into an earlier round, a larger tier of petals in each
 *   picotjoin  a round worked into the picots of the round below (the "white wheel" join)
 *   spikes     a spike-stitch round: every few stitches one worked down into the round below that
 *
 * Their rounds are judged by the v0.4.1 circle rule (spec/flatness.md R1–R5): leaves are points
 * (radial, flat by construction), petals in loops are scallops, and the loops behind petals stand
 * out from the petals they pass behind. The v0.3 predictor sees none of that, so each layer has its
 * own prediction (`predict`, "v0.4-lite": the same quantities from the planned history).
 */
import { simConfig, stitchParam, type ParamSet } from '../../params';
import { arcLength, loopRise, loopTurn } from '../../flatness';
import type { Entry, Height, Item, Op, ParamValue, RoundParams, Stitch } from '../types';
import type { FlatState, Prediction } from '../predict';
import {
  P, allowedHeights, anchorOps, incPositions, mirrored, num, range, spaceSlots, st, stitchCount,
  type Candidate, type Hist, type Motif, type MotifCtx,
} from '../motifkit';

const TAU = 2 * Math.PI;
const fmtCh = (v: ParamValue) => `ch ${v}`;
const yesNo = (yes: string, no: string) => (v: ParamValue) => (num(v) ? yes : no);
const stepOf = (ctx: MotifCtx) => ctx.step ?? 0;
const vals = (fixed: RoundParams, key: string, auto: ParamValue[]) => (key in fixed ? [fixed[key]] : auto);
const W = (ps: ParamSet, t: string) => stitchParam(ps, t as never).width;
const Hh = (ps: ParamSet, t: string) => stitchParam(ps, t as never).height;

/* ------------------------------------------------------------------ v0.4-lite */

export interface LiteIn {
  reps: number;
  /** Per repeat: the course stitches (width, height) and the radius each is worked at (R1). */
  sts: { w: number; h: number; base: number; pack?: boolean }[];
  /** Per repeat: the round's own chain spaces (chains). */
  loops: number[];
  /** Per repeat: fans of ≥ 3 stitches in one place (R4): stitch width sum, mean height, the loop they are in (mm). */
  fans?: { w: number; h: number; L?: number; d?: number; ch?: number }[];
  /** A round of points (R5): flat by construction. */
  points?: boolean;
}

/** The v0.4.1 circle rule on a round described by its parts (spec/flatness.md R1, R3, R4, R5, R6). */
export function lite(ps: ParamSet, x: LiteIn, state: FlatState): Prediction {
  const { tol, chain_slack_min: slack, chain_nominal: nominal, pack_min: pack, block_tol: tolB } = simConfig.flatness;
  const wch = W(ps, 'ch');
  const n = x.reps;
  const sumW = n * x.sts.reduce((a, s) => a + s.w, 0);
  const packW = n * x.sts.reduce((a, s) => a + (s.pack ? s.w : 0), 0);
  const h = x.sts.length ? x.sts.reduce((a, s) => a + s.h, 0) / x.sts.length : 0;
  const base = x.sts.length ? x.sts.reduce((a, s) => a + s.base, 0) / x.sts.length : state.r;
  const rho = base + h;
  const need = TAU * rho;
  const nSp = n * x.loops.length;
  const nCh = n * x.loops.reduce((a, b) => a + b, 0);
  const d = nSp ? Math.max(0, need - sumW) / nSp : 0;
  const cMax = sumW + nCh * wch, c = sumW + nCh * wch * nominal;
  const cMin = sumW + n * x.loops.reduce((a, L) => a + Math.min(slack * L * wch, d), 0) - (1 - pack) * packW;
  let needMax = need;
  if (x.fans && x.fans.length >= 1 && n * x.fans.length >= 2) {
    const G = n * x.fans.reduce((a, f) => a + f.w + (f.ch ?? 0) * wch * nominal, 0);
    const other = c - G;
    const chord = Math.max(0, need - other) / (n * x.fans.length);
    let cap = 0;
    for (const f of x.fans) {
      let g = arcLength(chord, Math.min(chord / 2, f.h));
      if (f.L !== undefined && f.d !== undefined && f.L > f.d) g = Math.max(g, f.L + f.h * loopTurn(f.L, f.d));
      cap += n * g;
    }
    needMax = Math.max(need, other + cap);
  }
  const L = x.loops.length ? (x.loops.reduce((a, b) => a + b, 0) / x.loops.length) * wch : 0;
  const r = rho + (L > d ? 0.5 * Math.sqrt(L * L - d * d) : 0);
  const next = { k: state.k + 1, r };
  if (x.points) return { e: 0, eMin: 0, eMax: 0, cls: 'flat', rho, r, next };
  const eMax = cMax / need - 1, eMin = cMin / needMax - 1;
  const e = c < need ? c / need - 1 : c > needMax ? c / needMax - 1 : 0;
  const cls = eMax < -tol ? 'cup' : eMin > tolB ? 'ruffle' : 'flat';
  return { e, eMin, eMax, cls, rho, r, next };
}

/** A lace round's loops as the rule sees them: its stitch tops, mean loop length and the gap each spans. */
function loopsOfHist(ps: ParamSet, h: Hist): { top: number; L: number; d: number; n: number } {
  let sumW = 0, nCh = 0, nSp = 0;
  for (const e of h.entries) {
    if (e.kind === 'sp') { nCh += e.len; nSp++; } else sumW += W(ps, e.type);
  }
  const wch = W(ps, 'ch');
  const need = TAU * h.rho;
  const d = nSp ? Math.max(0, need - sumW * h.reps) / (nSp * h.reps) : 0;
  return { top: h.rho, L: nSp ? (nCh / nSp) * wch : 0, d, n: nSp };
}

/**
 * The solver's view of a round whose loops are long by design (behind petals): flat when its loops
 * can take up the slack — too long is no fault, too short (taut) still is.
 */
function looseOk(p: Prediction): Prediction {
  const { tol } = simConfig.flatness;
  if ((p.cls === 'flat' || (p.cls === 'ruffle' && p.eMin <= tol)) && p.e > 0) return { ...p, cls: 'flat', e: 0 };
  return p;
}

/* ------------------------------------------------------------------ targets of a round */

type Target = { to: 'st' } | { to: 'sp'; len: number };
/** The places a layer anchors into on a round: its chain spaces (lace) or its stitches (solid). */
function targetsOf(entries: Entry[]): { targets: Target[]; trailing: number } {
  if (entries.some((e) => e.kind === 'sp')) {
    const { slots, trailing } = spaceSlots(entries);
    return { targets: slots.map((s) => ({ to: 'sp', len: s.len })), trailing };
  }
  return { targets: entries.map(() => ({ to: 'st' })), trailing: 0 };
}
const intoT = (t: Target, items: Item[], rnd?: number): Op => ({
  k: 'into', place: t.to === 'sp' ? { to: 'sp', len: t.len, ...(rnd !== undefined ? { rnd } : {}) } : { to: 'st', ...(rnd !== undefined ? { rnd } : {}) }, items,
});
const skipT = (t: Target, rnd?: number): Op => (t.to === 'sp' ? { k: 'skipSp', len: t.len, ...(rnd !== undefined ? { rnd } : {}) } : { k: 'skipSt', n: 1, ...(rnd !== undefined ? { rnd } : {}) });

/* ================================================================== leaves (Kerzman 1883, 1888 Mat No. 21) */

/** The leaf's chain worked back from the hook: its first side (L − 1 stitches, tip first). */
function leafChain(L: number, shape: string): Op[] {
  if (shape === 'even') return [{ k: 'ch', n: L }, { k: 'hook', s: P('dc'), nth: 2 }, ...(L > 2 ? [{ k: 'along', s: P('dc'), count: L - 2 } as Op] : [])];
  const ops: Op[] = [{ k: 'ch', n: L }, { k: 'hook', s: P('sc'), nth: 2 }, { k: 'along', s: P('hdc'), count: 1 }];
  if (L > 3) ops.push({ k: 'along', s: P('dc'), count: L - 3 });
  return ops;
}
/** The other side of the leaf, base to tip (L − 1 chains below the stitches): the first side mirrored. */
function leafOther(L: number, shape: string, rnd?: number): Op[] {
  const R = rnd !== undefined ? { rnd } : {};
  if (shape === 'even') return [{ k: 'other', s: P('dc'), count: L - 1, ...R }];
  const ops: Op[] = [];
  if (L > 3) ops.push({ k: 'other', s: P('dc'), count: L - 3, ...R });
  ops.push({ k: 'other', s: P('hdc'), count: 1, ...R }, { k: 'other', s: P('sc'), count: 1, ...R });
  return ops;
}
/** Heights of a leaf's stitches (first side), for its width. */
const leafWidth = (ps: ParamSet, shape: string) => 2 * Hh(ps, shape === 'even' ? 'dc' : 'dc');

const LEAF_RANGE = range(6, 16);

const leaves: Motif = {
  id: 'leaves', label: 'Two-sided leaves', texture: 'edge', accepts: ['solid', 'lace'],
  blurb: 'A chain worked back along from the hook, then finished up its other side in the next round — a ring of real leaves; optionally a second ring between them, worked into the same round behind, and the tips joined with chains.',
  params: [
    { key: 'ch', label: 'Leaf length', values: LEAF_RANGE, format: fmtCh },
    { key: 'shape', label: 'Leaf', values: ['graded', 'even'], format: (v) => (v === 'even' ? 'dc all along' : 'sc, hdc, then dc (pointed tip)') },
    { key: 'finish', label: 'Second side', values: ['sc', 'slst'], format: (v) => (v === 'slst' ? 'ch 1 at the tip, sl st down the back loops' : 'sc back down the first side') },
    { key: 'tiers', label: 'Rings of leaves', values: [1, 2], format: (v) => (num(v) === 2 ? 'two: a second ring between the first, into the same round' : 'one') },
    { key: 'join', label: 'Join the tips', values: [0, 1], format: yesNo('an outer round of chains from tip to tip', 'no — the leaves stay free') },
    { key: 'every', label: 'Leaf on every', values: [1, 2, 3], format: (v) => (num(v) === 1 ? 'place' : num(v) === 2 ? 'second place' : 'third place') },
    { key: 'cj', label: 'Chains between tips', values: range(2, 20), format: fmtCh },
  ],
  credit: {
    book: 'Crochet Series No. 3 (Kerzman)', year: 1883, piece: 'Rosette No. VI', slug: 'vintage-kerzman-leaf-rosette-8', rounds: 'Rnds 4–8',
    also: ['vintage-white-mat-leaves-8'],
  },
  span: (f) => 2 * num(f.tiers, 1) + num(f.join, 1),
  // the tips joined through the ch 1 at each tip: the flatness model places that ch-1 space at the
  // finishing round's course, not out at the tip, and reads the join "loose" (as it reads the 1888 mat)
  looseOk: (step, p) => step === 2 * num(p.tiers, 1) && p.finish === 'slst',
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx), span = ctx.span ?? 3;
    const hist = ctx.history ?? [];
    const B = ctx.index - step - 1;
    const tiersOf = (j: number) => (j >= 0 && hist[j] ? num(hist[j].params.tiers, 1) : 1);
    if (step === 0) {
      const { targets, trailing } = targetsOf(ctx.prev.entries);
      if (!targets.length) return out;
      const base = ctx.prev.kind === 'lace' ? (hist[ctx.index - 1]?.r ?? 0) : (hist[ctx.index - 1]?.rho ?? 0);
      const ps = ctx.params;
      for (const tiers of vals(fixed, 'tiers', [1, 2]).map(Number)) {
        if (span !== 2 * tiers + (span % 2)) continue;
        for (const every of vals(fixed, 'every', tiers === 2 ? [2] : [1, 2, 3]).map(Number)) {
          if (targets.length % every) continue;
          if (tiers === 2 && every !== 2) continue;
          const per = targets.length / every;
          for (const L of vals(fixed, 'ch', LEAF_RANGE).map(Number)) {
            for (const shape of vals(fixed, 'shape', ['graded', 'even']).map(String)) {
              for (const finish of vals(fixed, 'finish', ['sc', 'slst']).map(String)) {
                const ops: Op[] = [];
                for (let q = 0; q < per; q++) {
                  const t = targets[q * every];
                  ops.push(intoT(t, [st(P('sc'))]), ...leafChain(L, shape));
                  for (let k = 1; k < every; k++) ops.push(skipT(targets[q * every + k]));
                }
                if (trailing > 0) ops.push({ k: 'skipSt', n: trailing });
                // how close the leaves sit: their spacing at the base against their width (two dc tall)
                let cost = 0.02 * Math.abs(L - 10) + (shape === 'graded' ? 0 : 0.02) + (finish === 'sc' ? 0 : 0.01) + (tiers === 1 ? 0 : 0.02);
                if (ps) {
                  const n = ctx.repeats * per * tiers;
                  const gap = (TAU * (base + Hh(ps, 'sc'))) / n / leafWidth(ps, shape);
                  cost += Math.abs(Math.log(gap / (tiers === 2 ? 0.75 : 1.1)));
                }
                out.push({ params: { ch: L, shape, finish, tiers, join: span % 2, every, per }, ops, cost });
              }
            }
          }
        }
      }
      return out;
    }
    // the later rounds take the layer's first round's choices
    const first = hist[ctx.index - step];
    if (!first) return out;
    const p0 = first.params;
    const L = num(p0.ch), shape = String(p0.shape), finish = String(p0.finish), tiers = num(p0.tiers, 1), every = num(p0.every, 1);
    const per = num(p0.per);
    const keep = { ch: L, shape, finish, tiers, join: span % 2, every, per };
    if (step % 2 === 1 && step < 2 * tiers) {
      // finish the leaves of the round just finished up their other side
      const ops: Op[] = [];
      const leafRound = hist[ctx.index - 1];
      // the leaf round's ops per leaf: [skip before (tier 2)] anchor, chain; trailing skips
      for (let q = 0; q < per; q++) {
        ops.push({ k: 'skipSt', n: 1 }, ...leafOther(L, shape));
        if (finish === 'slst') ops.push({ k: 'ch', n: 1 }, { k: 'skipOther', n: 1 }, { k: 'slip', count: L - 1, lp: 'blo' });
        else ops.push({ k: 'other', s: { t: 'slst' }, count: 1 }, { k: 'each', s: P('sc'), count: L - 1 });
      }
      void leafRound;
      out.push({ params: keep, ops, cost: 0 });
      return out;
    }
    if (step === 2 && tiers === 2) {
      // the second ring: into the places of round B the first ring skipped (round B's own cursor)
      const Bh = hist[B];
      if (!Bh) return out;
      const { targets } = targetsOf(Bh.entries);
      const ops: Op[] = [];
      for (let q = 0; q < per; q++) {
        ops.push(skipT(targets[2 * q], B), intoT(targets[2 * q + 1], [st(P('sc'))], B), ...leafChain(L, shape));
      }
      out.push({ params: keep, ops, cost: 0 });
      return out;
    }
    // the tips joined: one stitch into each tip, chains between
    const leafRounds = tiers === 2 ? [B + 1, B + 3] : [B + 1];
    void tiersOf;
    for (const cj of vals(fixed, 'cj', range(2, 20)).map(Number)) {
      const ops: Op[] = [];
      for (let q = 0; q < per; q++) {
        for (const A of leafRounds) {
          if (finish === 'slst') ops.push({ k: 'into', place: { to: 'sp', len: 1, rnd: A + 1 }, items: [st(P('sc'))] });
          else ops.push({ k: 'skipOther', n: L - 1, rnd: A }, { k: 'other', s: P('sc'), count: 1, rnd: A });
          ops.push({ k: 'ch', n: cj });
        }
      }
      out.push({ params: { ...keep, cj }, ops, cost: 0.01 * Math.abs(cj - 7) });
    }
    return out;
  },
  predict(ctx, cand, _entries, state, ps) {
    const step = stepOf(ctx), span = ctx.span ?? 3;
    const hist = ctx.history ?? [];
    const p = cand.params;
    const L = num(p.ch), tiers = num(p.tiers, 1);
    const B = ctx.index - step - 1;
    const Bh = hist[B];
    if (!Bh) return undefined;
    const wch = W(ps, 'ch'), hsc = Hh(ps, 'sc');
    // the anchors sit on round B (its loops when lace, its stitch tops when solid)
    const lace = Bh.entries.some((e) => e.kind === 'sp');
    const baseB = lace ? Bh.r : Bh.rho;
    const per = num(p.per);
    const tipR = baseB + hsc + (L - 0.5) * wch;
    if (step < 2 * tiers) {
      const pr = lite(ps, { reps: ctx.repeats, sts: Array.from({ length: per }, () => ({ w: W(ps, 'sc'), h: hsc, base: baseB })), loops: [], points: true }, state);
      // hands on the tips (the round after the leaves is the join round, or a following layer)
      return { ...pr, r: tipR, next: { k: state.k + 1, r: tipR } };
    }
    void span;
    const cj = num(p.cj);
    const k = tiers;
    const sts = Array.from({ length: per * k }, () => ({ w: W(ps, 'sc'), h: hsc, base: tipR }));
    return lite(ps, { reps: ctx.repeats, sts, loops: Array.from({ length: per * k }, () => cj) }, state);
  },
};

/* ================================================================== layered petals (Irish rose, Beeton) */

type PetalForm = 'fan' | 'tall' | 'irish' | 'loops';
function petalItems(form: PetalForm, k: number, a: number): Item[] {
  if (form === 'irish') return [st(P('sc')), st(P('hdc')), st(P('dc'), k), st(P('hdc')), st(P('sc'))];
  if (form === 'loops') {
    const items: Item[] = [st(P('sc'))];
    for (let i = 0; i < k; i++) items.push({ k: 'ch', n: a }, st(P('sc')));
    return items;
  }
  if (form === 'tall') return [st(P('dc')), st(P('tr'), k), st(P('dc'))];
  return [st(P('sc')), st(P('dc'), k), st(P('sc'))];
}
const petalStitches = (form: PetalForm, k: number): Stitch[] =>
  form === 'irish' ? [P('sc'), P('hdc'), ...Array.from({ length: k }, () => P('dc')), P('hdc'), P('sc')]
    : form === 'loops' ? Array.from({ length: k + 1 }, () => P('sc'))
      : form === 'tall' ? [P('dc'), ...Array.from({ length: k }, () => P('tr')), P('dc')]
        : [P('sc'), ...Array.from({ length: k }, () => P('dc')), P('sc')];
const behindSt = (form: PetalForm): Height => (form === 'tall' ? 'dc' : 'sc');

/** The stitch runs of a lace round (one behind-loop anchors on the first stitch of each run). */
function runsOf(entries: Entry[]): number[] | null {
  const { slots, trailing } = spaceSlots(entries);
  if (!slots.length || trailing || slots.some((s) => s.lead < 1)) return null;
  return slots.map((s) => s.lead);
}

const rose: Motif = {
  id: 'rose', label: 'Layered petals', texture: 'solid', accepts: ['solid', 'lace'],
  blurb: 'Irish-rose petals: a petal in every loop, then a round of loops worked behind them into the round below, a larger petal in each — tier on tier, each standing out behind the last.',
  params: [
    { key: 'tiers', label: 'Tiers of petals', values: [2, 3, 4, 5, 6] },
    { key: 'petal', label: 'Petal', values: ['fan', 'tall', 'irish', 'loops'], format: (v) => (v === 'irish' ? 'sc, hdc, dc…, hdc, sc' : v === 'loops' ? 'sc with chain loops (open petal)' : v === 'tall' ? 'dc, tr…, dc' : 'sc, dc…, sc') },
    { key: 'fill', label: 'Petal size', values: range(2, 16), format: (v) => `${v}`, hint: 'tall stitches (or loops) in the middle of a petal' },
    { key: 'ch', label: 'Loops behind', values: range(3, 18), format: fmtCh },
    { key: 'a', label: 'Chains in an open petal', values: [2, 3, 4, 5], format: fmtCh },
    { key: 'gap', label: 'Petals on solid fabric', values: [1, 2, 3], format: (v) => (num(v) === 1 ? 'one in every stitch (front loop)' : `one in every ${num(v) === 2 ? '2nd' : '3rd'} stitch (front loop)`) },
    { key: 'back', label: 'Loops behind the last tier', values: [0, 1], format: yesNo('yes — the next round works into loops', 'no — the next round works into the petals') },
  ],
  credit: {
    book: "Beeton's Book of Needlework", year: 1870, piece: "D'Oyley No. 1, pattern No. 2 (layered rose)", slug: 'vintage-beeton-doyley-layered-rose-6', rounds: 'Rnds 1–13',
    also: ['vintage-beeton-doyley-loop-rose-5', 'vintage-beeton-doyley-star-petals-8'],
  },
  span: (f) => 2 * num(f.tiers, 3) - 1 + num(f.back, 1),
  looseOk: (step) => step % 2 === 1,
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx), span = ctx.span ?? 6;
    const hist = ctx.history ?? [];
    const ps = ctx.params;
    const first = step === 0 ? undefined : hist[ctx.index - step];
    const form = (first ? first.params.petal : undefined) as PetalForm | undefined;
    const forms = form ? [form] : (vals(fixed, 'petal', ['fan', 'tall', 'irish', 'loops']) as PetalForm[]);
    if (step % 2 === 0) {
      // a petal in every loop of the round below — or, on solid fabric, in the front loop of every
      // `gap`-th stitch (the loops behind go into the back loops of the same stitches)
      const solid = step === 0 && ctx.prev.kind === 'solid';
      const { slots, trailing } = spaceSlots(ctx.prev.entries);
      const a = stitchCount(ctx.prev.entries);
      if (!solid && !slots.length) return out;
      if (step === 0 && !solid && !runsOf(ctx.prev.entries)) return out;
      const gaps = solid ? vals(fixed, 'gap', [1, 2, 3]).map(Number).filter((g) => a % g === 0) : [0];
      const back = first ? num(first.params.back, 1) : span % 2 === 0 ? 1 : 0;
      const tiers = first ? num(first.params.tiers) : (span + 1 - back) / 2;
      for (const f of forms) {
        const prevFill = step >= 2 ? num(hist[ctx.index - 2]?.params.fill) : 0;
        const aVals = f === 'loops' ? vals(fixed, 'a', first ? [num(first.params.a, 3)] : [2, 3, 4, 5]).map(Number) : [0];
        const fills = vals(fixed, 'fill', f === 'loops' ? range(2, 8) : range(f === 'irish' ? 1 : 2, 16)).map(Number);
        for (const ach of aVals) {
          for (const k of fills) {
            if (step >= 2 && !('fill' in fixed) && k < prevFill) continue; // each tier at least as large
            for (const gap of gaps) {
              const ops: Op[] = [];
              if (solid) {
                for (let q = 0; q < a / gap; q++) {
                  ops.push({ k: 'into', place: { to: 'st', lp: 'flo' }, items: petalItems(f, k, ach) });
                  if (gap > 1) ops.push({ k: 'skipSt', n: gap - 1 });
                }
              } else {
                for (const sl of slots) ops.push({ k: 'into', place: { to: 'sp', len: sl.len }, items: petalItems(f, k, ach) });
                if (trailing) ops.push({ k: 'skipSt', n: trailing });
              }
              const p: RoundParams = { tiers, petal: f, fill: k, back };
              if (f === 'loops') p.a = ach;
              if (gap) p.gap = gap;
              else if (first?.params.gap !== undefined) p.gap = first.params.gap;
              const spacing = solid && ps ? Math.abs(Math.log((TAU * ((hist[ctx.index - 1]?.rho ?? 0) + Hh(ps, 'dc')) / (ctx.repeats * a / gap)) / (1.5 * Hh(ps, 'dc')))) : 0;
              out.push({ params: p, ops, cost: (f === 'fan' ? 0 : 0.02) + (ach ? 0.01 * Math.abs(ach - 3) : 0) + (prevFill ? 0.02 * Math.abs(k - prevFill - 2) : 0) + 0.3 * spacing });
            }
          }
        }
      }
      return out;
    }
    // loops behind the petals: into the stitches of the round under the petals (round A)
    const A = ctx.index - 2;
    const Ah = hist[A];
    if (!Ah || !first) return out;
    const f = first.params.petal as PetalForm;
    const hs = behindSt(f);
    // into the back loops of the stitches the first petals stand in (petals on solid fabric), or the
    // stitch runs between the loops (lace)
    const onSolid = step === 1 && !Ah.entries.some((e) => e.kind === 'sp');
    const gap = num(first.params.gap, 1);
    const runs = onSolid ? Array.from({ length: stitchCount(Ah.entries) / gap }, () => gap) : runsOf(Ah.entries);
    if (!runs) return out;
    for (const L of vals(fixed, 'ch', range(3, 18)).map(Number)) {
      const ops: Op[] = [];
      for (const run of runs) {
        ops.push({ k: 'into', place: { to: 'st', rnd: A, ...(onSolid ? { lp: 'blo' as const } : {}) }, items: [st(P(hs))] });
        if (run > 1) ops.push({ k: 'skipSt', n: run - 1, rnd: A });
        ops.push({ k: 'ch', n: L });
      }
      // the loops should carry the next petals clear of the ones they pass behind: the next tier's
      // base (on these loops) near the tops of the petals just made
      let cost = 0.002 * L;
      const petals = hist[ctx.index - 1];
      if (ps && petals) {
        const wch = W(ps, 'ch');
        const rho = Ah.rho + Hh(ps, hs);
        const nL = runs.length * ctx.repeats;
        const d = Math.max(0, TAU * rho - nL * W(ps, hs)) / nL;
        const pst = petalStitches(f, num(petals.params.fill));
        const hP = pst.reduce((a2, x) => a2 + Hh(ps, x.t as string), 0) / pst.length;
        const baseNext = rho + loopRise(L * wch, d, pst.length);
        // as Beeton's rose does it: the next tier stands a quarter of a petal below the last one's tops
        cost += Math.abs(baseNext - (petals.rho - 0.25 * hP)) / Hh(ps, 'tr');
      }
      const params = { tiers: num(first.params.tiers), petal: f, back: num(first.params.back, 1), ch: L, ...(f === 'loops' ? { a: num(first.params.a, 3) } : {}), ...(first.params.gap !== undefined ? { gap } : {}) };
      out.push({ params, ops, cost });
      // engine 4, mirror axes: anchored on the first stitch of each run the loops lean off the axis
      // through the petals; into the space between the petals of round A (on an axis whatever the
      // run's length) they keep the mirror
      if (!onSolid && mirrored(ctx.prev)) {
        const { slots } = spaceSlots(Ah.entries);
        const o: Op[] = [];
        for (const sl of slots) {
          o.push({ k: 'skipSt', n: sl.lead, rnd: A });
          o.push({ k: 'into', place: { to: 'sp', len: sl.len, rnd: A }, items: [st(P(hs))] }, { k: 'ch', n: L });
        }
        out.push({ params, ops: o, cost: cost + 0.01 });
      }
    }
    return out;
  },
  predict(ctx, cand, _entries, state, ps) {
    const step = stepOf(ctx);
    const hist = ctx.history ?? [];
    const below = hist[ctx.index - 1];
    if (!below) return undefined;
    const p = cand.params;
    const f = p.petal as PetalForm;
    if (step % 2 === 0) {
      const sts = petalStitches(f, num(p.fill));
      const m = sts.length;
      const onSolid = !below.entries.some((e) => e.kind === 'sp');
      const g = onSolid ? { top: below.rho, L: 0, d: 0, n: 0 } : loopsOfHist(ps, below);
      const base = onSolid ? below.rho : g.top + loopRise(g.L, g.d, m);
      const slots = onSolid ? cand.ops.filter((o) => o.k === 'into').length : spaceSlots(below.entries).slots.length;
      const per: LiteIn['sts'] = [];
      const fans: NonNullable<LiteIn['fans']> = [];
      for (let i = 0; i < slots; i++) {
        let w = 0, hsum = 0;
        for (const s of sts) { const t = s.t as string; per.push({ w: W(ps, t), h: Hh(ps, t), base, pack: true }); w += W(ps, t); hsum += Hh(ps, t); }
        const ch = f === 'loops' ? num(p.fill) * num(p.a, 3) : 0;
        fans.push(onSolid ? { w, h: hsum / m, ch } : { w, h: hsum / m, L: g.L, d: g.d, ch });
      }
      const loops = f === 'loops' ? Array.from({ length: slots * num(p.fill) }, () => num(p.a, 3)) : [];
      const pr = lite(ps, { reps: ctx.repeats, sts: per, loops, fans }, state);
      // a petal round hands on its stitch tops (the loops behind the next tier are worked into an
      // earlier round; a following layer works on these tops)
      return { ...pr, r: pr.rho, next: { k: state.k + 1, r: pr.rho } };
    }
    const A = hist[ctx.index - 2];
    if (!A) return undefined;
    const hs = behindSt(f);
    const nRuns = cand.ops.filter((o) => o.k === 'into').length;
    const sts = Array.from({ length: nRuns }, () => ({ w: W(ps, hs), h: Hh(ps, hs), base: A.rho }));
    return looseOk(lite(ps, { reps: ctx.repeats, sts, loops: Array.from({ length: nRuns }, () => num(p.ch)) }, state));
  },
};

/* ================================================================== picot join (white wheel, antimacassar) */

/** The picots of one repeat of a round, in clusters (picots with no stitch between), in working order. */
function picotClusters(ops: Op[]): number[] {
  const out: number[] = [];
  let cur = 0;
  const close = () => { if (cur) out.push(cur); cur = 0; };
  const items = (its: Item[]) => {
    for (const it of its) {
      if (it.k === 'picot') cur++;
      else if (it.k === 'st' || it.k === 'hook' || it.k === 'along') close();
    }
  };
  for (const o of ops) {
    if (o.k === 'picot') cur++;
    else if (o.k === 'into') items(o.items);
    else if (o.k === 'each' || o.k === 'tog' || o.k === 'hook' || o.k === 'along' || o.k === 'other') close();
  }
  // a cluster that runs on into the next repeat's start belongs to this one (written per repeat)
  close();
  return out;
}

const picotjoin: Motif = {
  id: 'picotjoin', label: 'Picot crown & join', texture: 'lacy', accepts: ['solid', 'lace'],
  blurb: 'A crown of picots on a tall stitch, then a round worked into the picots — `sk next picot, sc in next picot, sk next picot, ch 7` — the points held by a ring of chains. Without the crown it joins the picots of the round below.',
  params: [
    { key: 'crown', label: 'Picot crown first', values: [0, 1], format: yesNo('yes — a round of picot crowns, then the join', 'no — join the picots of the round below') },
    { key: 'tall', label: 'Crown stitch', values: ['dc', 'tr'] },
    { key: 'picots', label: 'Picots in a crown', values: [1, 2, 3, 4] },
    { key: 'picot', label: 'Picot', values: [3, 4, 5], format: (v) => `ch-${v}` },
    { key: 'a', label: 'Chains each side of a crown', values: [1, 2, 3, 4], format: fmtCh },
    { key: 'per', label: 'Crowns per repeat', values: range(1, 8) },
    { key: 'st', label: 'Join stitch', values: ['sc', 'dc', 'tr'] },
    { key: 'ch', label: 'Chains between picots', values: range(2, 16), format: fmtCh },
  ],
  credit: {
    book: 'Instructions for Crochet Work (White)', year: 1888, piece: 'Wheel from the tidy No. 19', slug: 'vintage-white-wheel-12', rounds: 'Rnds 3–4',
    also: ['vintage-beeton-antimacassar-circle-8'],
  },
  span: (f) => 1 + num(f.crown, 1),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx), span = ctx.span ?? 2;
    if (span === 2 && step === 0) {
      // the crown: (tall stitch, picots) in one place, ch a, sc in the next, ch a
      const counts = ctx.prev.kind === 'lace' ? [spaceSlots(ctx.prev.entries).slots.length] : range(2, stitchCount(ctx.prev.entries)).filter((m) => m % 2 === 0);
      for (const tall of vals(fixed, 'tall', allowedHeights(ctx, ['dc', 'tr'])).map(String) as Height[]) {
        for (const k of vals(fixed, 'picots', [1, 2, 3, 4]).map(Number)) {
          for (const p of vals(fixed, 'picot', [3, 4, 5]).map(Number)) {
            for (const a of vals(fixed, 'a', [1, 2, 3, 4]).map(Number)) {
              for (const m of ('per' in fixed ? [2 * num(fixed.per)] : counts)) {
                if (m % 2) continue;
                const r = anchorOps(ctx.prev, { m, group: (j) => [st(P(j % 2 ? 'sc' : tall))], chain: a, maxSkip: 3 });
                if (!r) continue;
                const ops: Op[] = [];
                let j = 0;
                for (const o of r.ops) {
                  ops.push(o);
                  if (o.k === 'into') { if (j % 2 === 0) for (let i = 0; i < k; i++) ops.push({ k: 'picot', n: p }); j++; }
                }
                // keep the picots before the chain: (tall, picots, ch a)
                const fixedOps: Op[] = [];
                for (let i = 0; i < ops.length; i++) fixedOps.push(ops[i]);
                out.push({ params: { crown: 1, tall, picots: k, picot: p, a, per: m / 2 }, ops: fixedOps, cost: r.cost + 0.03 * Math.abs(k - 3) + 0.02 * Math.abs(a - 2) + (p === 4 ? 0 : 0.01) + (tall === 'dc' ? 0 : 0.02) });
              }
            }
          }
        }
      }
      return out;
    }
    const prev = ctx.history?.[ctx.index - 1];
    if (!prev) return out;
    const clusters = picotClusters(prev.ops);
    if (!clusters.length) return out;
    const keep = span === 2 ? { crown: 1, tall: prev.params.tall, picots: prev.params.picots, picot: prev.params.picot, a: prev.params.a, per: prev.params.per } : { crown: 0 };
    for (const h of vals(fixed, 'st', allowedHeights(ctx, ['sc', 'dc', 'tr'])).map(String)) {
      for (const c of vals(fixed, 'ch', range(2, 16)).map(Number)) {
        const ops: Op[] = [];
        for (const q of clusters) {
          const mid = Math.floor((q - 1) / 2);
          if (mid) ops.push({ k: 'skipPicot', n: mid });
          ops.push({ k: 'into', place: { to: 'picot' }, items: [st(P(h as Height))] });
          if (q - 1 - mid) ops.push({ k: 'skipPicot', n: q - 1 - mid });
          ops.push({ k: 'ch', n: c });
        }
        out.push({ params: { ...keep, st: h, ch: c } as RoundParams, ops, cost: (h === 'sc' ? 0 : 0.03) });
      }
    }
    return out;
  },
  predict(ctx, cand, _entries, state, ps) {
    if ((ctx.span ?? 2) === 2 && stepOf(ctx) === 0) return undefined;
    const prev = ctx.history?.[ctx.index - 1];
    if (!prev) return undefined;
    const h = String(cand.params.st);
    const n = cand.ops.filter((o) => o.k === 'into').length;
    const sts = Array.from({ length: n }, () => ({ w: W(ps, h), h: Hh(ps, h), base: prev.rho }));
    return lite(ps, { reps: ctx.repeats, sts, loops: Array.from({ length: n }, () => num(cand.params.ch)) }, state);
  },
};

/* ================================================================== spike stitches */

const ORD = ['', '', 'every 2nd stitch', 'every 3rd stitch', 'every 4th stitch'];
const spikes: Motif = {
  id: 'spikes', label: 'Spike stitches', texture: 'solid', accepts: ['solid'],
  blurb: 'A plain round, then a round where every few stitches one is worked down into the round below the last — long spikes that stripe the fabric (best in a new colour).',
  params: [
    { key: 'st', label: 'Stitch', values: ['sc', 'hdc', 'dc'] },
    { key: 'every', label: 'Spike on', values: [2, 3, 4], format: (v) => ORD[num(v)] },
    { key: 'depth', label: 'Spike depth', values: [2, 3], format: (v) => `${v} rounds down (${num(v) - 1} plain round${num(v) > 2 ? 's' : ''} first)` },
    { key: 'inc', label: 'Increases', values: range(0, 24) },
  ],
  // the spikes go down through plain rounds of the layer's own (a spike cannot go down through a
  // stitch worked into a chain space: there is nothing under it)
  span: (f) => num(f.depth, 2),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx), span = ctx.span ?? 2;
    const a = stitchCount(ctx.prev.entries);
    if (ctx.prev.kind !== 'solid' || !a) return out;
    const spike = step === span - 1;
    const first = step ? ctx.history?.[ctx.index - step] : undefined;
    const hs = first ? [first.params.st as Height] : (vals(fixed, 'st', allowedHeights(ctx, ['sc', 'hdc', 'dc'])).map(String) as Height[]);
    for (const h of hs) {
      for (const every of (spike ? vals(fixed, 'every', [2, 3, 4]).map(Number) : [0])) {
        for (const inc of vals(fixed, 'inc', range(0, a)).map(Number)) {
          if (inc > a) continue;
          const incAt = incPositions(a, inc, ctx.index % 2 === 1);
          const ops: Op[] = [];
          for (let i = 0; i < a; i++) {
            const last = ops[ops.length - 1];
            if (incAt.has(i)) { ops.push({ k: 'into', place: { to: 'st' }, items: [st(P(h), 2)] }); continue; }
            if (every && i % every === every - 1) { ops.push({ k: 'into', place: { to: 'st', below: span }, items: [st(P(h))] }); continue; }
            if (last?.k === 'each' && last.s.t === h) last.count++;
            else ops.push({ k: 'each', s: P(h), count: 1 });
          }
          if (every && !ops.some((o) => o.k === 'into' && o.place.to === 'st' && o.place.below)) continue;
          const p: RoundParams = { st: h, depth: span, inc };
          if (every) p.every = every;
          out.push({ params: p, ops, cost: (span === 2 ? 0 : 0.03) + (every ? 0.02 * Math.abs(every - 3) : 0) + (h === 'sc' ? 0 : 0.03) });
        }
      }
    }
    return out;
  },
  predict(ctx, cand, _entries, state, ps) {
    // a spike is worked into a stitch rounds down: it stands on that round's tops (R1), so the round's
    // mean base is lower than its stitches' tops below
    const span = ctx.span ?? 2;
    if (stepOf(ctx) !== span - 1) return undefined;
    const hist = ctx.history ?? [];
    const below = hist[ctx.index - 1], deep = hist[ctx.index - span];
    if (!below || !deep) return undefined;
    const h = String(cand.params.st);
    const sts: LiteIn['sts'] = [];
    for (const o of cand.ops) {
      const one = { w: W(ps, h), h: Hh(ps, h), base: below.rho };
      if (o.k === 'each') for (let i = 0; i < o.count; i++) sts.push(one);
      else if (o.k === 'into' && o.place.to === 'st' && o.place.below) sts.push({ ...one, base: deep.rho });
      else if (o.k === 'into') for (const it of o.items) if (it.k === 'st') for (let i = 0; i < it.n; i++) sts.push(one);
    }
    return lite(ps, { reps: ctx.repeats, sts, loops: [] }, state);
  },
};

export const EARLIER_MOTIFS = { leaves, rose, picotjoin, spikes };
