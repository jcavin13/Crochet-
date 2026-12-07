/**
 * Mirror axes through the round interfaces (engine 4; docs/issues.md N12).
 *
 * The symmetry check (core/symmetry) reads every round as a cyclic sequence of elements — each
 * stitch with its anchors, each chain space, each picot — and calls the piece mirror-symmetric when
 * some reflection i → c − i maps every round onto itself, element for element (a stitch's legs
 * reversed, a chain offset mirrored), with the anchors reflected about a centre the round below
 * itself is symmetric about (one of its own valid centres). What a round worked in one direction
 * writes but the fabric does not have is left out of that reading: the slip stitches that travel to
 * where a round starts, the join, a turning chain that does not count (one that counts is the
 * stitch it stands for, on its own base), the chains of the starting ring.
 *
 * This module models that reading from the planner's own ops, without compiling: every planned
 * round becomes its full element sequence (all repeats), each leg pointing at an element of the
 * round it is worked into, and the set of reflection centres of the piece up to that round (as the
 * checker keeps it: residues modulo one period of the piece's rotation). A candidate round keeps the
 * mirror when that set is not empty. The interface a round leaves (`Iface.axes`) carries the
 * centres in the next round's own terms — a centre c in sector entries means entry i mirrors entry
 * c − i (mod the sector's entry count): an even c is an axis through entry c/2 (and c/2 + P/2), an
 * odd c an axis between two entries — so that a layer can place its groups, increases and skips
 * symmetrically about an axis the piece really has.
 *
 * Ops the model does not follow (hook-addressed chains, the other side of chains, spikes, picot
 * targets, turned or crab rounds, rings made mid-round) make the model unknown (`V: null`): the
 * planner then stops steering by it and the real check decides.
 */
import type { Item, Op, Plain, Stitch } from './types';

/** One leg of a modelled element: round q (−1: the centre ring), element position, chain offset. */
export interface MLeg { q: number; pos: number; sub: number; size: number }

/** A round as the symmetry check reads it. */
export interface MirrorModel {
  /** Elements in the whole round. */
  L: number;
  /** Interned label and mirror label of every element. */
  lab: Int32Array;
  mir: Int32Array;
  /** The legs of element i are legStart[i] … legStart[i + 1] − 1: the round worked into (−1: the ring) and the element there. */
  legStart: Int32Array;
  legQ: Int32Array;
  legPos: Int32Array;
  /** Element index of every target the round leaves (its entries, all repeats, in order). */
  entries: Int32Array;
  /** Element → entry index (−1: not an entry: a picot, a slip stitch, a covered ring). */
  entryOf: Int32Array;
  /** Rotation order of the piece up to this round (the period the centres are kept modulo is L / g). */
  g: number;
  /**
   * Reflection centres of the piece up to this round, modulo L / g, in element positions
   * (empty: the mirror is lost; null: the model could not follow the round).
   */
  V: number[] | null;
}

const mod = (a: number, m: number) => ((a % m) + m) % m;
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

/**
 * Element labels as ids: a trie over the label's tokens (the base, then each leg's target base and,
 * for a leg into a chain, its chain number). Two labels share an id exactly when their tokens agree,
 * as the written-out labels `base|target@sub,…` did (no base contains `|`, `,` or `@`, and a chain
 * number, a number, is never taken for a base). Ids are only ever compared.
 */
class LabelNode {
  #next = new Map<string | number, LabelNode>();
  #id = -1;
  step(t: string | number): LabelNode {
    let n = this.#next.get(t);
    if (!n) { n = new LabelNode(); this.#next.set(t, n); }
    return n;
  }
  id(): number { return this.#id >= 0 ? this.#id : (this.#id = labelCount++); }
}
let labelCount = 0;
const LABELS = new LabelNode();

function stitchBase(s: Stitch | { t: 'slst' }): string {
  switch (s.t) {
    case 'cl': return `${s.base}${s.legs}cl`;
    case 'puff': return 'puff3';
    case 'pc': return `pc${s.legs}`;
    case 'slst': return 'slst';
    default: return `${s.t}${'loop' in s && s.loop ? `:${s.loop}` : ''}`;
  }
}

interface Raw {
  base: string;
  /** chain space length (a space element; its label is computed when the run is complete) */
  sp?: number;
  /** the space of a covered ring (not an entry) */
  ringSp?: boolean;
  legs: { q: number; entry: number; sub: number; size: number; own?: boolean }[];
  entry: boolean;
}

/**
 * The element sequence of a whole round from one repeat's ops, or null where the model cannot
 * follow it. `below` / `history`: the models of the rounds planned so far (`history[q]` is round q).
 */
export function buildModel(ops: Op[], reps: number, hist: readonly (MirrorModel | null | undefined)[], opts: { turn?: boolean; crab?: boolean; g?: number } = {}): MirrorModel | null {
  if (opts.turn || opts.crab) return null;
  if (hist.some((m) => !m || m.V === null)) return null;
  // the same round on the same rounds below gives the same model: kept, keyed on the round below's
  // model (itself kept, so one object per piece below) and the round's ops. A sampler plans one draw
  // many times over and every plan's lookahead models the same rounds again; models are never changed
  // once built, so sharing them changes nothing
  const key = `${reps}|${opts.g ?? ''}|${JSON.stringify(ops)}`;
  const below = hist.length ? (hist[hist.length - 1] as MirrorModel) : null;
  let memo = below ? MODELS.get(below) : FIRST;
  if (memo?.has(key)) return memo.get(key)!;
  const model = buildModelOf(ops, reps, hist as MirrorModel[], opts);
  // bounded: past MEMO_MAX kept models the first rounds are let go, and with them (weakly held) every
  // model on them that no plan still holds
  if (++memoCount > MEMO_MAX) { FIRST.clear(); memoCount = 0; if (!below) memo = FIRST; }
  if (!memo) { memo = new Map(); if (below) MODELS.set(below, memo); }
  memo.set(key, model);
  return model;
}
const MODELS = new WeakMap<MirrorModel, Map<string, MirrorModel | null>>();
const FIRST = new Map<string, MirrorModel | null>();
const MEMO_MAX = 20_000;
let memoCount = 0;

function buildModelOf(ops: Op[], reps: number, hist: readonly MirrorModel[], opts: { g?: number }): MirrorModel | null {
  const history = hist as MirrorModel[];
  const r = history.length;
  const below = history[r - 1];
  if (r > 0 && (!below || below.V === null)) return null;
  const raw: Raw[] = [];
  // cursors into the entries of the round below (and of earlier rounds worked into: `rnd`)
  const cursors = new Map<number, number>();
  const isSp = (q: number, e: number) => spLen[q][e] > 0;
  const next = (q: number, want: 'st' | 'sp', len?: number): number | null => {
    const m = history[q];
    if (!m || !m.entries.length) return null;
    const n = m.entries.length;
    let c = cursors.get(q) ?? 0;
    // a space of the length asked for, if the round has one before it comes round again
    for (let pass = 0; pass < 2; pass++) {
      for (let k = 0; k < n; k++) {
        const e = mod(c + k, n);
        const sp = isSp(q, e);
        if ((want === 'sp') !== sp) continue;
        if (want === 'sp' && pass === 0 && len !== undefined && spLen[q][e] !== len) continue;
        cursors.set(q, c + k + 1);
        return e;
      }
    }
    return null;
  };
  let chainRun = false;
  type Target = { q: number; entry: number; sub: number; size: number } | { ring: true } | null;
  let last = null as Target;
  let fail = false;
  const pushSt = (s: Stitch | { t: 'slst' }, target: Target, extraLegs?: Raw['legs']) => {
    const legs: Raw['legs'] = [];
    if (target && !('ring' in target)) legs.push({ ...target });
    else if (target && 'ring' in target) legs.push({ q: -1, entry: -1, sub: -1, size: 0 });
    if (extraLegs) legs.push(...extraLegs);
    raw.push({ base: stitchBase(s), legs, entry: s.t !== 'slst' });
    chainRun = false;
  };
  const pushCh = (n: number) => {
    const prev = raw[raw.length - 1];
    if (chainRun && prev?.sp !== undefined && !prev.ringSp) prev.sp += n;
    else raw.push({ base: 'sp', sp: n, legs: [], entry: true });
    chainRun = true;
  };
  const pushPicot = (n: number) => { raw.push({ base: `picot${n}`, legs: [], entry: false }); chainRun = false; };
  const items = (its: Item[], target: Target) => {
    for (const it of its) {
      if (it.k === 'st') for (let i = 0; i < it.n; i++) pushSt(it.s, target);
      else if (it.k === 'ch') pushCh(it.n);
      else if (it.k === 'picot') pushPicot(it.n);
      else { fail = true; return; }
    }
  };
  const q0 = r - 1;
  const spLen: number[][] = history.map(spLensOf);
  for (let rep = 0; rep < reps && !fail; rep++) {
    for (const o of ops) {
      if (fail) break;
      switch (o.k) {
        case 'into': {
          const p = o.place;
          let t: Target = null;
          if (p.to === 'ring') t = { ring: true };
          else if (p.to === 'same') t = last;
          else if (p.to === 'st' || p.to === 'sp') {
            if ((p.to === 'st' && (p.below !== undefined || p.between)) || r === 0) { fail = true; break; }
            const q = p.rnd ?? q0;
            if (!history[q]) { fail = true; break; }
            const e = next(q, p.to, p.to === 'sp' ? p.len : undefined);
            if (e === null) { fail = true; break; }
            t = { q, entry: e, sub: -1, size: 0 };
          } else if (p.to === 'chain') {
            if (p.same && last && !('ring' in last)) t = { ...last, sub: p.nth - 1, size: p.len };
            else {
              const e = next(q0, 'sp', p.len);
              if (e === null) { fail = true; break; }
              t = { q: q0, entry: e, sub: p.nth - 1, size: p.len };
            }
          } else { fail = true; break; }
          if (!t) { fail = true; break; }
          last = t;
          items(o.items, t);
          break;
        }
        case 'each': {
          for (let i = 0; i < o.count; i++) {
            const e = next(q0, 'st');
            if (e === null) { fail = true; break; }
            last = { q: q0, entry: e, sub: -1, size: 0 };
            pushSt(o.s, last);
          }
          break;
        }
        case 'ch': pushCh(o.n); break;
        case 'picot': pushPicot(o.n); break;
        case 'skipSt': {
          const q = o.rnd ?? q0;
          for (let i = 0; i < o.n; i++) if (next(q, 'st') === null) fail = true;
          break;
        }
        case 'skipSp': for (let k = 0; k < (o.n ?? 1); k++) if (next(o.rnd ?? q0, 'sp', o.len) === null) fail = true; break;
        case 'tog': {
          const legs: Raw['legs'] = [];
          for (let i = 0; i < o.legs; i++) {
            const e = next(q0, 'st');
            if (e === null) { fail = true; break; }
            legs.push({ q: q0, entry: e, sub: -1, size: 0 });
          }
          last = legs[legs.length - 1] ?? last;
          raw.push({ base: `${o.s}${o.legs}tog`, legs, entry: true });
          chainRun = false;
          break;
        }
        case 'slip': {
          // a slip stitch between two stitches: not modelled (as `dc between next 2 sts` above)
          if (o.between) { fail = true; break; }
          if (o.chain) {
            const e = next(q0, 'sp', o.chain.len);
            if (e === null) { fail = true; break; }
            last = { q: q0, entry: e, sub: o.chain.nth - 1, size: o.chain.len };
            pushSt({ t: 'slst' }, last);
          } else {
            for (let i = 0; i < o.count; i++) {
              const e = next(q0, 'st');
              if (e === null) { fail = true; break; }
              last = { q: q0, entry: e, sub: -1, size: 0 };
              pushSt({ t: 'slst' }, last);
            }
          }
          break;
        }
        case 'ring': {
          if (o.form === 'hook' || !last || 'ring' in last) { fail = true; break; }
          // `ch R, sl st in same st, (…) in last ch-R sp`: the ring's space (this round's), the slip
          // stitch closing it on the place worked last, the covering stitches in the ring
          const at = raw.length;
          raw.push({ base: `sp${o.ch}`, sp: o.ch, ringSp: true, legs: [], entry: false });
          chainRun = false;
          pushSt({ t: 'slst' }, last);
          for (const it of o.items) {
            if (it.k === 'st') for (let i = 0; i < it.n; i++) raw.push({ base: stitchBase(it.s), legs: [{ q: r, entry: at, sub: -1, size: 0, own: true }], entry: true });
            else if (it.k === 'picot') pushPicot(it.n);
            else if (it.k === 'ch') pushCh(it.n);
            else { fail = true; break; }
            chainRun = false;
          }
          break;
        }
        default: fail = true;
      }
    }
  }
  if (fail) return null;
  // spaces: labels from their final length
  for (const x of raw) if (x.sp !== undefined && !x.ringSp) x.base = `sp${x.sp}`;
  const L = raw.length;
  if (!L) return null;
  const entries: number[] = [];
  const entryOf = new Int32Array(L).fill(-1);
  raw.forEach((x, i) => { if (x.entry) { entryOf[i] = entries.length; entries.push(i); } });
  // the legs, flat: the round each goes into and the element there (a covered ring's own legs go
  // into this round's ring space)
  let nLegs = 0;
  for (const x of raw) nLegs += x.legs.length;
  const legStart = new Int32Array(L + 1), legQ = new Int32Array(nLegs), legPos = new Int32Array(nLegs);
  const legSub = new Int32Array(nLegs), legSize = new Int32Array(nLegs);
  let at = 0;
  for (let i = 0; i < L; i++) {
    legStart[i] = at;
    for (const l of raw[i].legs) {
      if (l.q < 0) { legQ[at] = -1; legPos[at] = -1; legSub[at] = -1; legSize[at] = 0; }
      else { legQ[at] = l.q; legPos[at] = l.own ? l.entry : history[l.q].entries[l.entry]; legSub[at] = l.sub; legSize[at] = l.size; }
      at++;
    }
  }
  legStart[L] = at;
  // target labels: the base of the element a leg goes into
  const tl = (k: number) => { const q = legQ[k]; return q < 0 ? 'ring' : q === r ? raw[legPos[k]].base : baseOf(history[q], legPos[k]); };
  const lab = new Int32Array(L), mir = new Int32Array(L);
  for (let i = 0; i < L; i++) {
    const s0 = legStart[i], n = legStart[i + 1] - s0;
    // the label `base|target[@sub],…` (and its mirror image: the legs reversed, each sub counted from
    // the other end) as an id, walked token by token instead of written out
    let a = LABELS.step(raw[i].base), b = a;
    for (let k = 0; k < n; k++) {
      const l = s0 + k, m = s0 + n - 1 - k;
      a = a.step(tl(l)); if (legSub[l] >= 0) a = a.step(legSub[l]);
      b = b.step(tl(m)); if (legSub[m] >= 0) b = b.step(legSize[m] - 1 - legSub[m]);
    }
    lab[i] = a.id();
    mir[i] = b.id();
  }
  const g = gcd(opts.g ?? reps, below ? below.g : opts.g ?? reps);
  const model: MirrorModel = { L, lab, mir, legStart, legQ, legPos, entries: Int32Array.from(entries), entryOf, g: L % g === 0 ? g : 1, V: null };
  BASES.set(model, raw.map((x) => x.base));
  model.V = centres(model, history);
  return model;
}

const BASES = new WeakMap<MirrorModel, string[]>();
/** The space lengths of a model's entries (0 for a stitch), worked out once per model. */
const SP_LENS = new WeakMap<MirrorModel, number[]>();
function spLensOf(m: MirrorModel): number[] {
  let v = SP_LENS.get(m);
  if (!v) { v = Array.from(m.entries, (el) => spLenOf(m, el)); SP_LENS.set(m, v); }
  return v;
}
const baseOf = (m: MirrorModel, el: number) => BASES.get(m)?.[el] ?? '?';
function spLenOf(m: MirrorModel, el: number): number {
  const b = baseOf(m, el);
  return b.startsWith('sp') ? Number(b.slice(2)) || 0 : 0;
}

/**
 * The reflection centres of the piece up to round `m` (residues modulo L / g), as the symmetry check
 * finds them: element c − i is the mirror image of element i, and the anchors in every round q are
 * reflected about one centre that is one of q's own; null when a round worked into is not modelled.
 */
function centres(m: MirrorModel, history: MirrorModel[]): number[] | null {
  const r = history.length;
  const { L, lab, mir, legStart, legQ, legPos } = m;
  const p = L / m.g;
  const out: number[] = [];
  for (const c of labelCentres(lab, mir, p)) {
    let ok = true;
    const C = new Map<number, number>();
    for (let i = 0; i < L && ok; i++) {
      const j = mod(c - i, L);
      if (lab[j] !== mir[i]) { ok = false; break; }
      const a0 = legStart[i], n = legStart[i + 1] - a0, b0 = legStart[j];
      if (n !== legStart[j + 1] - b0) { ok = false; break; }
      for (let k = 0; k < n; k++) {
        const ak = a0 + k, bk = b0 + n - 1 - k;
        const q = legQ[ak];
        if (q < 0) continue;
        if (legQ[bk] !== q) { ok = false; break; }
        const Lq = q === r ? L : history[q].L;
        const cq = mod(legPos[ak] + legPos[bk], Lq);
        const known = C.get(q);
        if (known === undefined) C.set(q, cq);
        else if (known !== cq) { ok = false; break; }
      }
    }
    if (!ok) continue;
    for (const [q, cq] of C) {
      if (q === r) continue;
      const hq = history[q];
      if (hq.V === null) return null;
      if (!hq.V.includes(mod(cq, hq.L / hq.g))) { ok = false; break; }
    }
    if (ok) out.push(c);
  }
  return out;
}

/**
 * The c in [0, p) with lab[c − i] = mir[i] for every i (mod L): the labels alone, the necessary part
 * of the check in centres. With R[k] = lab[−k], that is mir = R turned by c, so the c are where mir
 * occurs in R R (Knuth–Morris–Pratt, linear; trying every c was quadratic, and most of a plan's time
 * on a large lacy round). The same centres, in the same (ascending) order.
 */
function labelCentres(lab: Int32Array, mir: Int32Array, p: number): number[] {
  const L = lab.length;
  const fail = new Int32Array(L);
  for (let i = 1, k = 0; i < L; i++) {
    while (k > 0 && mir[i] !== mir[k]) k = fail[k - 1];
    if (mir[i] === mir[k]) k++;
    fail[i] = k;
  }
  const out: number[] = [];
  // text T[t] = R[t mod L] = lab[−t mod L], t < 2L − 1; a match starting at t means mir[i] = R[t + i] = lab[−t − i], c = −t
  for (let t = 0, k = 0; t < 2 * L - 1; t++) {
    const x = lab[mod(-t, L)];
    while (k > 0 && x !== mir[k]) k = fail[k - 1];
    if (x === mir[k]) k++;
    if (k === L) {
      const c = mod(-(t - L + 1), L);
      if (c < p) out.push(c);
      k = fail[k - 1];
    }
  }
  return out.sort((x, y) => x - y);
}

/**
 * The centre (ring) round: every stitch into the ring. Its sequence is mirror-symmetric about any
 * element when all its elements are alike (and between any two); otherwise as modelled.
 */
export function startModel(ops: Op[], reps: number): MirrorModel | null {
  return buildModel(ops, reps, [], { g: reps });
}

/**
 * The mirror axes of a round's interface in one repeat's entries (the round below as the next round
 * sees it, `P` entries a repeat — regrouped or halved where the next round changes the repeats):
 * c such that entry i mirrors entry c − i (mod P). Empty when the mirror is lost, null when unknown.
 */
export function sectorAxes(m: MirrorModel | null | undefined, P: number): number[] | null {
  if (!m || m.V === null) return null;
  const n = m.entries.length;
  if (!n || !P || n % P) return null;
  const out = new Set<number>();
  for (const v of m.V) {
    const e0 = m.entries[0];
    const f = mod(v - e0, m.L);
    const j = m.entryOf[f];
    if (j < 0) continue;
    out.add(mod(j, P));
  }
  return [...out].sort((a, b) => a - b);
}

/** A model's mirror status: 'kept', 'lost', or 'unknown'. */
export const mirrorStatus = (m: MirrorModel | null | undefined): 'kept' | 'lost' | 'unknown' =>
  !m || m.V === null ? 'unknown' : m.V.length ? 'kept' : 'lost';

/* ------------------------------------------------------------------ symmetric placement */

/**
 * `m` positions on a cycle of `P` slots, as evenly spread as they go and symmetric about the axis
 * of centre `c` (slot i ↔ slot c − i): offsets (j + φ)·P/m from the axis point c/2, rounded away
 * from the axis so that mirrored items stay mirrored. φ = 0 puts an item on the axis (needs a slot
 * there: c even), φ = ½ puts the axis between two items. Null when it cannot (an item would sit on
 * an axis between two slots, or two items on one slot).
 */
export function symSpread(P: number, m: number, c: number, phase: 0 | 0.5): number[] | null {
  if (m < 1 || m > P) return null;
  const a2 = mod(c, 2 * P); // the axis point, doubled (c/2 in slot units)
  const out: number[] = [];
  for (let j = 0; j < m; j++) {
    // signed offset from the axis in half-slots, in (−P, P]
    let u2 = (2 * (j + phase) * P) / m;
    if (u2 > P) u2 -= 2 * P;
    // round to a slot: x2 = a2 + u2 must be even (a slot); round |u2| to the nearest value that
    // makes it so, ties away from the axis
    const s = u2 < 0 ? -1 : 1;
    const au = Math.abs(u2);
    const par = mod(a2, 2); // a2 + s·w even ⇔ w ≡ a2 (mod 2); ties away from the axis
    const w = Math.max(par, par + 2 * Math.round((au - par) / 2 + 1e-9));
    const x2 = a2 + s * w;
    if (mod(x2, 2) !== 0) return null;
    out.push(mod(x2 / 2, P));
  }
  const set = new Set(out);
  if (set.size !== m) return null;
  // symmetric under the reflection (rounding can break it at the antipode)
  for (const x of out) if (!set.has(mod(c - x, P))) return null;
  return [...set].sort((x, y) => x - y);
}

const SPREADS = new Map<string, number[][]>();
/** All distinct symmetric spreads of m items on P slots about the given axes (both phases). */
export function symSpreads(P: number, m: number, axes: number[]): number[][] {
  const key = `${P},${m},${axes.join(' ')}`;
  const hit = SPREADS.get(key);
  if (hit) return hit;
  const res = symSpreadsOf(P, m, axes);
  if (SPREADS.size > 20000) SPREADS.clear();
  SPREADS.set(key, res);
  return res;
}
function symSpreadsOf(P: number, m: number, axes: number[]): number[][] {
  const seen = new Set<string>();
  const out: number[][] = [];
  for (const c of axes) {
    for (const ph of [0, 0.5] as const) {
      const xs = symSpread(P, m, c, ph);
      if (!xs) continue;
      const k = xs.join(',');
      if (seen.has(k)) continue;
      seen.add(k);
      out.push(xs);
    }
  }
  return out;
}

/** Plain stitches only (for labels of model-built rounds in tests). */
export const plainBase = (t: Plain) => t;
