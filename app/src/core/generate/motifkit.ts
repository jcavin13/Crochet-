/**
 * The motif engines shared by the doily motif library (motifs.ts) and the mandala round library
 * (mandala/rounds.ts): the candidate / context types, the anchors engine (groups worked into chosen
 * targets with chains between), the bands engine (one action per previous target), parameter
 * helpers, the solid-band candidate generator and the generic anchor motif.
 */
import type { ParamSet } from '../params';
import { predictRound, type FlatState, type Prediction } from './predict';
import { symSpreads } from './mirror';
import type {
  Engine,
  Entry, Height, Iface, Item, MotifId, MotifInfo, Op, ParamDef, ParamValue, RoundParams, Stitch,
} from './types';

/**
 * A round already planned (for layers that work into earlier rounds, notation 3.13): its motif,
 * parameters, one repeat's ops and entries, repeats, and the predicted stitch-top radius `rho` and
 * radius `r` it handed on.
 */
export interface Hist {
  motif: MotifId;
  params: RoundParams;
  ops: Op[];
  entries: Entry[];
  reps: number;
  rho: number;
  r: number;
  step?: number;
}

export interface MotifCtx {
  prev: Iface;
  repeats: number;
  /** 0-based index of the round being made. */
  index: number;
  heights: Height[];
  lacy: number;
  /** Previous round's motif and parameters (for continuity preferences). */
  prevMotif?: MotifId;
  prevParams?: RoundParams;
  /** Stitch sizes (only the centre uses them, to narrow its ring sizes). */
  params?: ParamSet;
  /**
   * Mandala mode: the radius handed to this round (mm; flat target only). Solid bands then try
   * only the increase counts near the ones a flat round needs (`incRange`) — large mandalas have
   * 50+ stitches per repeat, and every count from 0 is not worth scoring.
   */
  r?: number;
  mandala?: boolean;
  /** Multi-round layers: which of the layer's rounds is being made (0-based; absent = 0). */
  step?: number;
  /** Multi-round layers: how many rounds the layer has. */
  span?: number;
  /** The rounds planned so far, 0 … index − 1 (layers that work into earlier rounds read them). */
  history?: Hist[];
  /** The design's mirror intent (DoilySpec.mirror): false lets zones lean one way when on auto. */
  mirror?: boolean;
  /** DoilySpec.engine: generator fixes opted into (2: a spoked centre writes `per` spokes per repeat). */
  engine?: Engine;
  /** Engine 9: the only heights the round may be made of (StyleSpec.only). */
  only?: Height[];
}

export interface Candidate {
  params: RoundParams;
  ops: Op[];
  /** Centre only: chains of the starting ring (0 = magic ring). */
  ringChains?: number;
  /** Style cost ≥ 0 (preferences, not correctness). */
  cost: number;
  /**
   * How the round is written (absent = the ordinary joined round): `turn` — a turned joined round
   * (`turn, ch 1, …, join`, notation 3.5), its ops already in the order it walks the round below
   * (backwards); `noJoin` — the round ends where its last repeat ends (points worked back from the
   * hook and fastened into a scallop: a join would go to the tip of the first point).
   */
  round?: { turn?: boolean; noJoin?: boolean };
  /**
   * The round's entries when the motif already has them (exactly `sectorEntries(ops)`; shared between
   * candidates that leave the same entries). A wrapper that changes `ops` must drop it.
   */
  sector?: Entry[];
}

export interface Motif extends MotifInfo {
  candidates(ctx: MotifCtx, fixed: RoundParams): Candidate[];
  /** Multi-round layers: the number of rounds the layer makes with these (fixed) parameters. */
  span?(fixed: RoundParams): number;
  /**
   * Multi-round pointed layers: which of the layer's rounds are pointed (absent = all of them, as
   * `judge` says). The other rounds are judged as ordinary rounds (the real check of the compiled pattern).
   */
  judgeStep?(step: number): boolean;
  /** Pointed rounds (`judge: 'pointed'`): the entries the solver judges flatness by. */
  flatEntries?(entries: Entry[], ops: Op[]): Entry[];
  /**
   * Rounds the sector-entries predictor (v0.3) cannot see (worked into earlier rounds, leaves,
   * petals in loops): the motif's own prediction (v0.4-lite, spec/flatness.md R1–R5). Absent or
   * undefined = the ordinary predictor.
   */
  predict?(ctx: MotifCtx, cand: Candidate, entries: Entry[], state: FlatState, params: ParamSet): Prediction | undefined;
  /**
   * Rounds whose chain loops are long by design (loops worked behind petals so the next tier stands
   * clear; chains from leaf tip to leaf tip): "flat (loose loops)" is what they are meant to be, so
   * the designer does not warn about it.
   */
  looseOk?(step: number, params: RoundParams): boolean;
  /** One sentence about the round's numbers (explain.ts `plainSentence`), for layers it does not list. */
  sentence?(prm: RoundParams, reps: number): string;
}

/** The solver's prediction of a candidate: the motif's own, or the v0.3 predictor on its (judged) entries. */
export function predictCandidate(motif: Motif, ctx: MotifCtx, cand: Candidate, entries: Entry[], state: FlatState, params: ParamSet): Prediction {
  const own = motif.predict?.(ctx, cand, entries, state, params);
  if (own) return own;
  const judged = motif.flatEntries ? motif.flatEntries(entries, cand.ops) : entries;
  return predictRound(judged, ctx.repeats, state, params);
}

/* ------------------------------------------------------------------ helpers */

export const st = (s: Stitch, n = 1): Item => ({ k: 'st', s, n });
export const P = (t: Height | 'dtr'): Stitch => ({ t });
export const range = (a: number, b: number): number[] => {
  // a plain loop: Array.from({ length }, fn) was a measurable share of a plan (issues G8)
  const out: number[] = [];
  for (let x = a; x <= b; x++) out.push(x);
  return out;
};

/** Split `total` into `parts` near-equal integers, the larger ones first-spread (ceil form). */
export function spread(total: number, parts: number): number[] {
  return range(0, parts - 1).map((i) => Math.ceil(((i + 1) * total) / parts) - Math.ceil((i * total) / parts));
}

/** All assignments of the param defs, with fixed keys pinned (a fixed value outside the list is kept). */
export function grid(defs: ParamDef[], fixed: RoundParams, only?: string[]): RoundParams[] {
  let out: RoundParams[] = [{}];
  for (const d of defs) {
    if (only && !only.includes(d.key)) continue;
    const vals = d.key in fixed ? [fixed[d.key]] : d.values;
    const next: RoundParams[] = [];
    for (const o of out) for (const v of vals) next.push({ ...o, [d.key]: v });
    out = next;
  }
  return out;
}

export const num = (v: ParamValue | undefined, dflt = 0) => (typeof v === 'number' ? v : v === undefined ? dflt : Number(v));

export interface Slot { len: number; lead: number }
/** The chain spaces of a lace sector, with the number of stitches before each. */
export function spaceSlots(entries: Entry[]): { slots: Slot[]; trailing: number; leading: number } {
  const slots: Slot[] = [];
  let lead = 0;
  for (const e of entries) {
    if (e.kind === 'st') lead++;
    else { slots.push({ len: e.len, lead }); lead = 0; }
  }
  return { slots, trailing: lead, leading: slots[0]?.lead ?? lead };
}
export const stitchCount = (entries: Entry[]) => entries.filter((e) => e.kind === 'st').length;

/** Chain fraction of a sector's course (for the lacy↔solid preference). */
export function chainFrac(ops: Op[]): number {
  let ch = 0, sts = 0;
  const items = (its: Item[]) => { for (const i of its) if (i.k === 'ch') ch += i.n; else if (i.k === 'st') sts += i.n; };
  for (const o of ops) {
    if (o.k === 'ch') ch += o.n;
    else if (o.k === 'into') items(o.items);
    else if (o.k === 'each') sts += o.count;
  }
  return (ch * 0.7) / Math.max(1e-9, ch * 0.7 + sts);
}
/** Cost of a chain fraction against the density slider: lacy wants more chain, solid less. */
export function lacyCost(ops: Op[], lacy: number, texture: 'lacy' | 'solid' | 'edge'): number {
  if (texture !== 'lacy') return 0;
  const want = 0.25 + 0.4 * lacy;
  return Math.abs(chainFrac(ops) - want);
}

/* ------------------------------------------------------------------ anchors engine */

export interface AnchorOpts {
  /** The group worked at anchor j (0-based within the sector) into a slot of length `len` (0 = stitch). */
  group: (j: number, len: number) => Item[];
  /** Chains after each group. */
  chain: number | ((j: number) => number);
  /** Number of anchors per sector. */
  m: number;
  /** Allow two groups in one space. */
  double?: boolean;
  /** Max stitches skipped between anchors on solid fabric. */
  maxSkip?: number;
}

/* ------------------------------------------------------------------ mirror axes (engine 4) */

/**
 * The mirror axes of an interface (Iface.axes, entry centres) restricted to the entries `keep` picks
 * — the stitches, or the chain spaces — as centres in that subsequence's own indices. Entries map
 * to entries of their own kind under a reflection, so the subsequence keeps the axes.
 */
export function subAxes(prev: Iface, keep: (e: Entry) => boolean): number[] {
  const ax = prev.axes;
  if (!ax?.length) return [];
  const E = prev.entries, P = E.length;
  const idx: number[] = [];
  const at = new Map<number, number>();
  E.forEach((e, i) => { if (keep(e)) { at.set(i, idx.length); idx.push(i); } });
  if (!idx.length) return [];
  const out = new Set<number>();
  for (const c of ax) {
    const j = at.get(((c - idx[0]) % P + P) % P);
    if (j !== undefined) out.add(j % idx.length);
  }
  return [...out].sort((a, b) => a - b);
}
/** The mirror axes of an interface in its stitches (solid fabric: every entry). */
export const stAxes = (prev: Iface) => subAxes(prev, (e) => e.kind === 'st');
/** The mirror axes of a lace interface in its chain spaces. */
export const spAxes = (prev: Iface) => subAxes(prev, (e) => e.kind === 'sp');
/** Engine 4: the interface carries mirror axes to place by. */
export const mirrored = (prev: Iface) => !!prev.axes?.length;

/**
 * Starts of `m` blocks of `w` stitches on `a` stitches, symmetric about an axis the interface
 * keeps (a block [s, s + w − 1] mirrors [c − s − w + 1, c − s]), none crossing the sector's end;
 * every distinct arrangement (each axis, an item on the axis or the axis between two).
 */
export function symBlocks(a: number, m: number, w: number, axes: number[]): number[][] {
  return symSpreads(a, m, axes.map((c) => c - (w - 1))).filter((xs) => {
    for (let k = 0; k < xs.length; k++) if (xs[k] + w > (k + 1 < xs.length ? xs[k + 1] : a)) return false;
    return true;
  });
}

/**
 * Engine 4 (mirror axes on the interface): every arrangement of the anchors that is symmetric about
 * an axis — on solid fabric the groups at symmetric stitches, on lace one or two groups in the
 * spaces of a symmetric pattern — so the planner can keep the one whose axes the next round needs.
 * Without axes: the one ordinary arrangement (`anchorOps`).
 */
export function anchorAll(prev: Iface, o: AnchorOpts): { ops: Op[]; cost: number }[] {
  if (!mirrored(prev)) { const r = anchorOps(prev, o); return r ? [r] : []; }
  const chainOf = (j: number) => (typeof o.chain === 'number' ? o.chain : o.chain(j));
  const out: { ops: Op[]; cost: number }[] = [];
  if (prev.kind === 'lace') {
    const { slots, trailing } = spaceSlots(prev.entries);
    const p = slots.length;
    if (o.m < Math.ceil(p / 2) || o.m > (o.double ? 2 * p : p)) return out;
    const ax = spAxes(prev);
    // which slots get a group (m ≤ p) or two (m > p)
    const sets = o.m === p || o.m === 2 * p ? [range(0, p - 1)] : symSpreads(p, o.m > p ? o.m - p : o.m, ax);
    for (const set of sets) {
      const has = new Set(set);
      const mult = range(0, p - 1).map((i) => (o.m === 2 * p ? 2 : o.m > p ? (has.has(i) ? 2 : 1) : has.has(i) ? 1 : 0));
      if (mult.some((x) => x > 1) && !o.double) continue;
      const ops: Op[] = [];
      let j = 0;
      slots.forEach((s, i) => {
        if (mult[i] === 0) { ops.push({ k: 'skipSp', len: s.len }); return; }
        for (let t = 0; t < mult[i]; t++) {
          ops.push({ k: 'into', place: t === 0 ? { to: 'sp', len: s.len } : { to: 'same' }, items: o.group(j, s.len) });
          const c = chainOf(j);
          if (c > 0) ops.push({ k: 'ch', n: c });
          j++;
        }
      });
      const last = ops[ops.length - 1];
      if (trailing > 0 && last.k !== 'ch') ops.push({ k: 'skipSt', n: trailing });
      out.push({ ops, cost: mult.some((x) => x !== 1) ? 0.15 : 0 });
    }
    return out;
  }
  if (prev.kind === 'solid') {
    const a = stitchCount(prev.entries);
    if (o.m > a || o.m < 1) return out;
    const maxSkip = o.maxSkip ?? 3;
    for (const xs of symSpreads(a, o.m, stAxes(prev))) {
      const gaps = xs.map((x, k) => (k + 1 < xs.length ? xs[k + 1] : xs[0] + a) - x);
      if (gaps.some((g) => g - 1 > maxSkip)) continue;
      const ops: Op[] = [];
      if (xs[0] > 0) ops.push({ k: 'skipSt', n: xs[0] });
      xs.forEach((x, j) => {
        ops.push({ k: 'into', place: { to: 'st' }, items: o.group(j, 0) });
        const c = chainOf(j);
        if (c > 0) ops.push({ k: 'ch', n: c });
        const to = j + 1 < xs.length ? xs[j + 1] : a;
        if (to - x > 1) ops.push({ k: 'skipSt', n: to - x - 1 });
      });
      out.push({ ops, cost: new Set(gaps).size > 1 ? 0.1 : 0 });
    }
    return out;
  }
  return out;
}

/** Ops of one sector for an anchor motif, or null if `m` does not fit the interface. */
export function anchorOps(prev: Iface, o: AnchorOpts): { ops: Op[]; cost: number } | null {
  const chainOf = (j: number) => (typeof o.chain === 'number' ? o.chain : o.chain(j));
  const ops: Op[] = [];
  let cost = 0;
  if (prev.kind === 'lace') {
    const { slots, trailing } = spaceSlots(prev.entries);
    const p = slots.length;
    if (o.m < Math.ceil(p / 2) || o.m > (o.double ? 2 * p : p)) return null;
    const mult = spread(o.m, p);
    if (mult.some((x) => x > 1) && !o.double) return null;
    let j = 0;
    slots.forEach((s, i) => {
      if (mult[i] === 0) { ops.push({ k: 'skipSp', len: s.len }); return; }
      for (let t = 0; t < mult[i]; t++) {
        ops.push({ k: 'into', place: t === 0 ? { to: 'sp', len: s.len } : { to: 'same' }, items: o.group(j, s.len) });
        const c = chainOf(j);
        if (c > 0) ops.push({ k: 'ch', n: c });
        j++;
      }
    });
    if (mult.some((x) => x !== 1)) cost += 0.15;
    const last = ops[ops.length - 1];
    if (trailing > 0 && last.k !== 'ch') ops.push({ k: 'skipSt', n: trailing });
    return { ops, cost };
  }
  if (prev.kind === 'solid') {
    const a = stitchCount(prev.entries);
    if (o.m > a || o.m < 1) return null;
    const seg = spread(a, o.m);
    const maxSkip = o.maxSkip ?? 3;
    if (seg.some((s) => s - 1 > maxSkip)) return null;
    seg.forEach((len, j) => {
      ops.push({ k: 'into', place: { to: 'st' }, items: o.group(j, 0) });
      const c = chainOf(j);
      if (c > 0) ops.push({ k: 'ch', n: c });
      if (len > 1) ops.push({ k: 'skipSt', n: len - 1 });
    });
    if (new Set(seg).size > 1) cost += 0.1;
    return { ops, cost };
  }
  return null;
}

/** Candidate anchor counts for an interface. */
export function anchorCounts(prev: Iface, double: boolean, maxSkip = 3, step = 1): number[] {
  if (prev.kind === 'lace') {
    const p = spaceSlots(prev.entries).slots.length;
    return range(Math.ceil(p / 2), double ? 2 * p : p).filter((m) => m % step === 0);
  }
  const a = stitchCount(prev.entries);
  return range(Math.ceil(a / (maxSkip + 1)), a).filter((m) => m % step === 0);
}

/** Preference for one group per space / even spacing on solid fabric. */
export function densityCost(prev: Iface, m: number, idealSkip = 1): number {
  if (prev.kind === 'lace') {
    const p = spaceSlots(prev.entries).slots.length;
    return m === p ? 0 : 0.1 + 0.05 * Math.abs(m - p);
  }
  const a = stitchCount(prev.entries);
  return 0.08 * Math.abs(a / m - 1 - idealSkip);
}

/* ------------------------------------------------------------------ bands engine */

export type Action = Item[] | 'skip';

/** Ops from one action per previous stitch (and per space: the items worked into it). */
export function bandOps(prev: Iface, stAction: (i: number, e: Entry) => Action, spN: (len: number, i: number) => Item[]): Op[] {
  const ops: Op[] = [];
  let si = 0, pi = 0;
  for (const e of prev.entries) {
    if (e.kind === 'sp') {
      ops.push({ k: 'into', place: { to: 'sp', len: e.len }, items: spN(e.len, pi++) });
      continue;
    }
    const a = stAction(si++, e);
    const last = ops[ops.length - 1];
    if (a === 'skip') {
      if (last?.k === 'skipSt') last.n++;
      else ops.push({ k: 'skipSt', n: 1 });
      continue;
    }
    const one = a.length === 1 && a[0].k === 'st' && a[0].n === 1 ? a[0].s : undefined;
    if (one && (one.t === 'sc' || one.t === 'hdc' || one.t === 'dc' || one.t === 'tr' || one.t === 'dtr')) {
      if (last?.k === 'each' && JSON.stringify(last.s) === JSON.stringify(one)) last.count++;
      else ops.push({ k: 'each', s: one, count: 1 });
    } else {
      ops.push({ k: 'into', place: { to: 'st' }, items: a });
    }
  }
  return ops;
}

/**
 * Engine 4: the arrangements of `inc` increases on `a` stitches symmetric about one of the axes
 * (an increase, two stitches in one, is its own mirror image, so it may sit on an axis through a
 * stitch).
 */
export function symIncs(a: number, inc: number, axes: number[]): Set<number>[] {
  if (inc <= 0) return [new Set()];
  if (inc >= a) return [new Set(range(0, a - 1))];
  return symSpreads(a, inc, axes).map((xs) => new Set(xs));
}

/** Which of `a` stitches get an increase: `inc` of them, spread, at the end (or middle) of each chunk. */
export function incPositions(a: number, inc: number, stagger: boolean): Set<number> {
  const out = new Set<number>();
  if (inc <= 0) return out;
  let pos = 0;
  for (const len of spread(a, inc)) {
    out.add(pos + (stagger ? Math.floor((len - 1) / 2) : len - 1));
    pos += len;
  }
  return out;
}

/* ------------------------------------------------------------------ param defs */

export const fmtSt = (v: ParamValue) => String(v);
export const HEIGHTS: Height[] = ['sc', 'hdc', 'dc', 'tr'];
export const heightDef = (values: Height[] = HEIGHTS, label = 'Stitch'): ParamDef => ({ key: 'st', label, values, format: fmtSt });
export const chDef = (lo: number, hi: number, label = 'Chain length'): ParamDef => ({
  key: 'ch', label, values: range(lo, hi),
  format: label === 'Chains between' ? (v) => (v ? `ch ${v} between` : 'no chains between') : (v) => `ch ${v}`,
});
export const perDef = (label = 'Groups per repeat', hi = 12): ParamDef => ({ key: 'per', label, values: range(1, hi) });

export const allowedHeights = (ctx: MotifCtx, among: Height[]) => {
  if (ctx.only) {
    // engine 9: the layer worked in a height chosen, even one it does not usually take (rays in hdc)
    const mine = among.filter((h) => ctx.only!.includes(h));
    return mine.length ? mine : ctx.only;
  }
  const ok = among.filter((h) => ctx.heights.includes(h));
  return ok.length ? ok : [among.includes('dc') ? 'dc' : among[0]];
};


export const FILLS = [0.5, 0.6, 0.75, 0.9, 1, 1.25, 1.5, 1.75, 2, 2.5, 3];

/** Solid band: from solid with spread increases; from lace by filling every space. */
/**
 * Increase counts worth trying on `a` stitches per repeat: every count (doily), or in mandala
 * mode with a known radius the window of ±`slack` around the count a flat round of stitches of
 * mean size (w, h) needs.
 */
export function incRange(ctx: MotifCtx, a: number, w: number, h: number, slack = 4): number[] {
  if (!ctx.mandala || ctx.r === undefined || !(w > 0)) return range(0, a);
  const need = (2 * Math.PI * (ctx.r + h)) / w / ctx.repeats - a;
  const c = Math.round(need);
  const lo = Math.max(0, Math.min(a - 2 * slack, c - slack)), hi = Math.min(a, Math.max(2 * slack, c + slack));
  return range(lo, Math.max(lo, hi));
}

export function bandCandidates(motif: Motif, ctx: MotifCtx, fixed: RoundParams, among: Height[], accent?: Stitch): Candidate[] {
  const out: Candidate[] = [];
  const prevH = ctx.prevParams?.st as Height | undefined;
  for (const g of grid(motif.params, fixed, ['st'])) {
    const h = g.st as Height;
    if (!('st' in fixed) && !allowedHeights(ctx, among).includes(h)) continue;
    const s = P(h);
    const hCost = prevH && prevH !== h ? 0.15 : 0;
    if (ctx.prev.kind === 'solid') {
      const a = stitchCount(ctx.prev.entries);
      const sp = ctx.params?.stitches[h];
      const incs = 'inc' in fixed ? [num(fixed.inc)] : incRange(ctx, a, sp?.width ?? 0, sp?.height ?? 0);
      const pers = accent ? ('per' in fixed ? [num(fixed.per)] : [1, 2]) : [0];
      const sym = mirrored(ctx.prev) ? stAxes(ctx.prev) : null;
      for (const inc of incs) {
        if (inc < 0 || inc > a) continue;
        for (const per of pers) {
          // engine 4 with mirror axes: the increases (and accents, never on an increase) at every
          // arrangement symmetric about an axis; else spread, staggered on odd rounds
          const incSets = sym ? symIncs(a, inc, sym) : [incPositions(a, inc, ctx.index % 2 === 1)];
          for (const incAt of incSets) {
            // accents spread evenly; an accent on an increase stitch is worked as (dc, pc) in it
            const accSets: Set<number>[] = [];
            if (accent && sym) {
              if (per > a) continue;
              for (const xs of symSpreads(a, per, sym)) if (!xs.some((x) => incAt.has(x))) accSets.push(new Set(xs));
            } else {
              const accAt = new Set<number>();
              if (accent) {
                if (per > a) continue;
                for (let q = 0; q < per; q++) accAt.add(Math.floor(((q + 0.5) * a) / per));
              }
              accSets.push(accAt);
            }
            for (const accAt of accSets) {
              const ops = bandOps(ctx.prev, (i) => {
                const inc = incAt.has(i);
                if (accAt.has(i)) return inc ? [st(s), st(accent!)] : [st(accent!)];
                return [st(s, inc ? 2 : 1)];
              }, () => []);
              out.push({ params: { ...g, inc, ...(accent ? { per } : {}) }, ops, cost: hCost });
            }
          }
        }
      }
    } else if (ctx.prev.kind === 'lace') {
      const fills = 'fill' in fixed ? [num(fixed.fill)] : FILLS;
      const lens = spaceSlots(ctx.prev.entries).slots.map((x) => x.len);
      const cum = lens.reduce<number[]>((acc, l) => [...acc, acc[acc.length - 1] + l], [0]);
      const sym = mirrored(ctx.prev);
      for (const f of fills) {
        // stitches per space, spread so the sector total is round(f × chains) (Bresenham)
        const q = lens.map((_, i) => Math.round(f * cum[i + 1]) - Math.round(f * cum[i]));
        // engine 4 with mirror axes: also as many in each space as its own length asks (alike spaces
        // alike, so the round stays symmetric wherever the spaces are)
        const qs = sym ? [q, lens.map((l) => Math.round(f * l)), lens.map((l) => Math.floor(f * l)), lens.map((l) => Math.ceil(f * l))] : [q];
        const seen = new Set<string>();
        for (const qq of qs) {
          if (qq.some((x) => x < 1) || seen.has(qq.join(','))) continue;
          seen.add(qq.join(','));
          const ops = bandOps(ctx.prev, () => [st(s)], (_len, i) => [st(s, qq[i])]);
          out.push({ params: { ...g, fill: f }, ops, cost: hCost + 0.05 * Math.abs(f - 1) });
        }
      }
    }
  }
  return out;
}

/** Mean width / height of an item list's stitches and its course (chains at nominal length). */
function itemsCourse(ps: ParamSet, items: Item[]): { course: number; h: number; n: number } {
  let course = 0, h = 0, n = 0;
  const wch = ps.stitches.ch?.width ?? 0;
  for (const it of items) {
    if (it.k === 'ch') course += it.n * wch * 0.85;
    else if (it.k === 'st') {
      const t = it.s.t === 'cl' ? it.s.base : it.s.t === 'pc' ? 'popcorn' : it.s.t;
      const sp = ps.stitches[t];
      if (!sp) continue;
      course += it.n * sp.width; h += it.n * sp.height; n += it.n;
    }
  }
  return { course, h: n ? h / n : 0, n };
}
/** The number of anchors per repeat a flat round of these groups needs (undefined when unknown). */
function flatAnchors(ctx: MotifCtx, group: (j: number) => Item[], chain: number | ((j: number) => number), stride: number): number | undefined {
  if (ctx.r === undefined || !ctx.params) return undefined;
  const wch = ctx.params.stitches.ch?.width ?? 0;
  let course = 0, h = 0, n = 0;
  for (let j = 0; j < stride; j++) {
    const c = itemsCourse(ctx.params, group(j));
    course += c.course + (typeof chain === 'number' ? chain : chain(j)) * wch * 0.85;
    h += c.h * c.n; n += c.n;
  }
  if (!(course > 0) || !n) return undefined;
  return (stride * (2 * Math.PI * (ctx.r + h / n))) / ctx.repeats / course;
}

/** Generic anchor motif: group(params) at every anchor, chain between. */
export function anchorMotif(def: Omit<Motif, 'candidates'> & {
  group: (g: RoundParams, j: number, len: number) => Item[];
  chain: (g: RoundParams) => number | ((j: number) => number);
  double?: (g: RoundParams) => boolean;
  /** anchors per "per" unit (alternating motifs use two anchors per group). */
  stride?: (g: RoundParams) => number;
  maxSkip?: number;
  idealSkip?: number;
  valid?: (g: RoundParams, ctx: MotifCtx) => boolean;
  extraCost?: (g: RoundParams, ctx: MotifCtx) => number;
  /** keys enumerated in the grid (default: all except per) */
}): Motif {
  return {
    ...def,
    candidates(ctx, fixed) {
      const out: Candidate[] = [];
      for (const g of grid(def.params, fixed, def.params.map((d) => d.key).filter((k) => k !== 'per'))) {
        if (def.valid && !def.valid(g, ctx)) continue;
        const dbl = def.double ? def.double(g) : false;
        const stride = def.stride ? def.stride(g) : 1;
        let ms = 'per' in fixed ? [num(fixed.per) * stride] : anchorCounts(ctx.prev, dbl, def.maxSkip ?? 3, stride);
        if (!('per' in fixed) && ctx.mandala) {
          // mandala mode: only the anchor counts near what a flat round needs (see incRange)
          const want = flatAnchors(ctx, (j) => def.group(g, j, ctx.prev.kind === 'lace' ? 1 : 0), def.chain(g), stride);
          if (want) { const near = ms.filter((m) => m >= 0.7 * want - 2 * stride && m <= 1.3 * want + 2 * stride); if (near.length) ms = near; }
        }
        for (const m of ms) {
          // engine 4 with mirror axes: every symmetric arrangement (anchorAll); else the one
          for (const r of anchorAll(ctx.prev, { m, group: (j, len) => def.group(g, j, len), chain: def.chain(g), double: dbl, maxSkip: def.maxSkip })) {
            const cost = r.cost + densityCost(ctx.prev, m, def.idealSkip ?? 1) + lacyCost(r.ops, ctx.lacy, def.texture) + (def.extraCost?.(g, ctx) ?? 0);
            out.push({ params: { ...g, per: m / stride }, ops: r.ops, cost });
          }
        }
      }
      return out;
    },
  };
}

