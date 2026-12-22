/**
 * The zone grammar of round ornament (docs/mandala_design_notes.md §3) as designer layers. A round
 * ornament is read centre-out as zones — hub, petal ring, ray or star ring, net ground, solid or
 * patterned band, station ring, border, edge — each with its own count, the counts rising outward by
 * ×2 or ×1.5 (`RoundSpec.regroup`, generate.ts) and dividing the stitch count of their round. Every
 * zone here is a rule with free parameters solved flat like every other layer; the books are evidence
 * of the structure, nothing is copied from them.
 *
 *   hub        the centre: solid disc, ring with picots, ring in ring with beads, a small rosette,
 *              a 3- or 4-part hub, or a whorl that turns one way (rotation only)
 *   petalring  one round of petals: rounded, pointed, ogee, parallel-sided or three-lobed, optionally
 *              broad and narrow alternating (A B A B); the back row behind is the `rose` layer
 *   rays       narrow rays: a tall stitch (or two) carried round after round with chain bars growing
 *   wings      woven wedges on the spokes: narrowing with decreases or in steps (stepped pyramids)
 *              while the chain bars grow; leaning both ways (a point), in mirrored pairs (an arch) or
 *              all one way (leaning wings, rotation only)
 *   trellis    the Teneriffe knot rings: each loop splits in two, the next round's knots between them,
 *              so the knots make diamonds; knots of popcorns or puffs give the dotted trellis
 *   chequer    filet-like blocks in the round: blocks over bars and bars over blocks (chequer), or one
 *              round of blocks and bars (stepped squares)
 *   waveband   a band whose stitch heights rise and fall (wave, zig-zag) or rise one way (a ramp,
 *              rotation only), with a complementary round that levels it
 *   stations   a station ring: a large popcorn disc at each station (4, 8, 12 … round the piece),
 *              optionally flanked by two small satellites, in a plain round
 *   tatring    the tatting ring round: a ring closed on its stitch and covered at once with sc and
 *              picots (notation 3.13, `… in last ch-8 sp`), rings of alternating sizes, chain arcs;
 *              `form: 'ring'` (version 2, asked for explicitly) writes a ring made mid-round
 *              (notation 3.4/3.5, `… to form ring, … in ring just made`), optionally joined picot to
 *              picot within a repeat (`sl st in last picot of 2nd last ring`)
 *   flames     a border of flames that all lean one way: sc rising to tr with a picot at the tip
 *
 * Flatness: the designers' rule (v0.3, issue F1); a tatting ring is judged by its anchor and arc.
 */
import type { Entry, Height, Item, Op, ParamValue, RoundParams, Stitch } from '../types';
import {
  P, allowedHeights, anchorAll, anchorOps, incPositions, mirrored, num, range, spaceSlots, spread, st, stAxes, stitchCount, symBlocks, symIncs,
  type Candidate, type Motif, type MotifCtx,
} from '../motifkit';
import { MOTIFS } from '../motifs';
import { petalItems } from './rounds';

export const AFTER_ORNAMENT = 'after traditional round ornament';
export const AFTER_TENERIFFE = 'after Teneriffe Lace, Designs and Instructions (1904)';
export const AFTER_TATTING = 'after The Priscilla Tatting Book No. 2 (1915)';
export const AFTER_RUNDALL = 'after The Rundall Book (1915)';
export const AFTER_MALTESE = 'after The New Maltese Crochet Designs (1915)';

const stepOf = (ctx: MotifCtx) => ctx.step ?? 0;
const vals = (fixed: RoundParams, key: string, auto: ParamValue[]) => (key in fixed ? [fixed[key]] : auto);
const H4: Height[] = ['sc', 'hdc', 'dc', 'tr'];
const S = (t: Height): Stitch => ({ t });
const fmtCh = (v: ParamValue) => `ch ${v}`;

/** Merge consecutive `each` ops of the same stitch. */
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
/** Ops working `hs[i]` into stitch i (two of it where `inc` has i). */
function heightOps(hs: Height[], inc: Set<number>): Op[] {
  const ops: Op[] = [];
  hs.forEach((h, i) => {
    if (inc.has(i)) ops.push({ k: 'into', place: { to: 'st' }, items: [st(S(h), 2)] });
    else pushEach(ops, S(h));
  });
  return ops;
}

/* ================================================================== hub (compound) */

type Step = [keyof typeof MOTIFS, RoundParams];
/** The rounds each hub is made of: existing layers with their character pinned. */
const HUB_FORMS: Record<string, Step[]> = {
  disc: [['centre', { style: 'solid' }], ['solid', {}]],
  picots: [['centre', { style: 'solid' }], ['picot', {}]],
  ringring: [['centre', { style: 'solid' }], ['ridge', { st: 'sc' }], ['popcorns', { kind: 'pc' }]],
  rosette: [['centre', { style: 'solid' }], ['scallops', { form: 'round' }]],
  parts: [['centre', { style: 'solid', st: 'dc' }], ['shells', { gap: 0, alt: 0, ch: 1 }]],
  whorl: [['centre', { style: 'solid', st: 'dc' }], ['waveband', { form: 'ramp', rounds: 1 }], ['waveband', { form: 'ramp', rounds: 1 }]],
};
const HUB_WORDS: Record<string, string> = {
  disc: 'solid disc', picots: 'ring with picots', ringring: 'ring in a ring of beads', rosette: 'small rosette', parts: 'hub of separate parts', whorl: 'whorl turning one way',
};
const HUB_KEYS = new Set(['form']);

const hub: Motif = {
  id: 'hub', label: 'Hub', texture: 'solid', accepts: ['ring'], zone: 'Hub', after: AFTER_ORNAMENT,
  blurb: 'The centre zone: a solid disc; a ring with picots; a ring inside a ring of popcorn beads; a small rosette of one-round petals; a hub of separate parts (one shell per repeat — set 3 or 4 repeats for a 3- or 4-part hub); or a whorl whose stitches rise one way (rotation only).',
  params: [
    { key: 'form', label: 'Hub', values: Object.keys(HUB_FORMS), format: (v) => HUB_WORDS[String(v)] ?? String(v) },
  ],
  span: (f) => HUB_FORMS[String(f.form ?? 'disc')]?.length ?? 2,
  candidates(ctx, fixed) {
    const step = stepOf(ctx), span = ctx.span ?? 2;
    const first = step ? ctx.history?.[ctx.index - step] : undefined;
    const forms = first ? [String(first.params.form)] : (vals(fixed, 'form', Object.keys(HUB_FORMS)) as string[])
      .filter((f) => HUB_FORMS[f] && HUB_FORMS[f].length === span && (f !== 'whorl' || ctx.mirror === false || 'form' in fixed));
    const out: Candidate[] = [];
    const pass: RoundParams = {};
    for (const [k, v] of Object.entries(fixed)) if (!HUB_KEYS.has(k)) pass[k] = v;
    for (const form of forms) {
      const seq = HUB_FORMS[form];
      if (!seq?.[step]) continue;
      const [mid, pin0] = seq[step];
      // engine 5, 11 repeats and more: a round grows by whole repeats (11 – 15 stitches) while an sc
      // or hdc round off the centre wants about 6 – 9 more, so the disc's second round is dc (whose
      // rise wants about a repeat more: 15 dc → 30, 24 dc → 36); engine ≤ 4 kept
      const wide = (ctx.engine ?? 0) >= 5 && ctx.repeats >= 11 && form === 'disc' && step === 1 && !('st' in fixed);
      const pin: RoundParams = wide ? { ...pin0, st: 'dc' } : { ...pin0 };
      // engine 9: a pinned height that was turned off goes back to auto
      if (ctx.only && typeof pin.st === 'string' && !ctx.only.includes(pin.st as Height)) delete pin.st;
      const sub = { ...ctx, step: undefined, span: undefined, history: ctx.history };
      for (const c of MOTIFS[mid].candidates(sub, { ...pin, ...(step === 0 ? pass : {}) })) {
        out.push({ ...c, params: { form, ...c.params } });
      }
    }
    return out;
  },
  predict(ctx, cand, entries, state, ps) {
    const step = stepOf(ctx);
    const form = String(cand.params.form ?? ctx.history?.[ctx.index - step]?.params.form ?? 'disc');
    const mid = HUB_FORMS[form]?.[step]?.[0];
    if (!mid) return undefined;
    const m = MOTIFS[mid];
    const sub = { ...ctx, step: undefined, span: undefined };
    return m.predict?.(sub, cand, entries, state, ps);
  },
  sentence: (p) => `${HUB_WORDS[String(p.form)] ?? 'hub'}`,
};

/* ================================================================== petal ring */

const sc1 = () => st(S('sc'));
const tr = (n = 1) => st(S('tr'), n);
const dc = (n = 1) => st(S('dc'), n);
const hdc = (n = 1) => st(S('hdc'), n);
const pic: Item = { k: 'picot', n: 3 };
/** One petal of a form, in one place. */
const PETALS: Record<string, () => Item[]> = {
  rounded: () => petalItems('round', 7)!,
  pointed: () => petalItems('pointed', 6)!,
  ogee: () => [hdc(), dc(2), pic, dc(2), hdc()],
  trilobe: () => [hdc(), dc(), pic, dc(), tr(), pic, tr(), dc(), pic, dc(), hdc()],
};
/** The narrow petal between broad ones (A B A B): a spear. */
const SPEAR = () => [dc(), tr(), pic, tr(), dc()];
const PETAL_WORDS: Record<string, string> = {
  rounded: 'rounded (sc, hdc, 3 dc, hdc, sc)', pointed: 'pointed (… tr, picot, tr …)', ogee: 'ogee (hdc, 2 dc, picot, 2 dc, hdc)',
  parallel: 'parallel-sided, over two stitches', trilobe: 'three-lobed (three picots)',
};

const petalring: Motif = {
  id: 'petalring', label: 'Petal ring', texture: 'solid', accepts: ['solid', 'lace'], zone: 'Petal ring', after: AFTER_ORNAMENT,
  blurb: 'One round of petals round the piece — rounded, pointed, ogee-tipped, parallel-sided (worked over two stitches) or three-lobed — with an sc between petals on solid fabric, one petal in each loop on lace. "Broad and narrow" alternates the petal with a narrow spear (A B A B). For a back row showing between the petals, follow it with Layered petals.',
  params: [
    { key: 'form', label: 'Petal', values: ['rounded', 'pointed', 'ogee', 'parallel', 'trilobe'], format: (v) => PETAL_WORDS[String(v)] ?? String(v) },
    { key: 'alt', label: 'Alternation', values: ['none', 'broadnarrow'], format: (v) => (v === 'broadnarrow' ? 'broad and narrow (A B A B)' : 'all alike') },
    { key: 'ch', label: 'Chains between', values: [0, 1, 2], format: (v) => (num(v) ? `ch ${v}` : 'none') },
    { key: 'per', label: 'Petals per repeat', values: range(1, 8) },
  ],
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const lace = ctx.prev.kind === 'lace';
    const a = stitchCount(ctx.prev.entries);
    const p = spaceSlots(ctx.prev.entries).slots.length;
    for (const form of vals(fixed, 'form', ['rounded', 'pointed', 'ogee', 'parallel', 'trilobe']).map(String)) {
      for (const alt of vals(fixed, 'alt', ['none', 'broadnarrow']).map(String)) {
        const stride = alt === 'broadnarrow' ? 2 : 1;
        for (const c of vals(fixed, 'ch', [0, 1, 2]).map(Number)) {
          const petal = (j: number) => (alt === 'broadnarrow' && j % 2 === 1 ? SPEAR() : PETALS[form]?.() ?? []);
          if (form === 'parallel') {
            if (lace || alt !== 'none') continue;
            // two bases per petal: (dc, tr) in next st, (tr, dc) in next st — two columns side by side, sc in the rest
            const pers = 'per' in fixed ? [num(fixed.per)] : range(Math.max(1, Math.ceil(a / 10)), Math.floor(a / 3));
            for (const m of pers) {
              if (m < 1 || 3 * m > a) continue;
              const ops: Op[] = [];
              for (const len of spread(a, m)) {
                ops.push({ k: 'into', place: { to: 'st' }, items: [dc(), tr()] }, { k: 'into', place: { to: 'st' }, items: [tr(), dc()] });
                if (c) ops.push({ k: 'ch', n: c });
                pushEach(ops, S('sc'), len - 2);
              }
              out.push({ params: { form, alt, ch: c, per: m }, ops, cost: 0.05 * Math.abs(a / m - 4) + 0.1 * c + (new Set(spread(a, m)).size > 1 ? 0.1 : 0) });
              // engine 8, mirror axes on the round below: the petals (each a pair of bases) also centred
              // on every axis between two stitches; with no chain after them a petal is its own mirror
              // image (issues G10)
              if (c === 0 && (ctx.engine ?? 0) >= 8 && mirrored(ctx.prev)) {
                for (const xs of symBlocks(a, m, 2, stAxes(ctx.prev))) {
                  const gaps = xs.map((x, k) => (k + 1 < xs.length ? xs[k + 1] : a + xs[0]) - x - 2);
                  if (gaps.some((g) => g < 1)) continue;
                  const so: Op[] = [];
                  pushEach(so, S('sc'), xs[0]);
                  xs.forEach((x, k) => {
                    so.push({ k: 'into', place: { to: 'st' }, items: [dc(), tr()] }, { k: 'into', place: { to: 'st' }, items: [tr(), dc()] });
                    pushEach(so, S('sc'), (k + 1 < xs.length ? xs[k + 1] : a) - x - 2);
                  });
                  out.push({ params: { form, alt, ch: c, per: m }, ops: so, cost: 0.05 * Math.abs(a / m - 4) + (new Set(gaps).size > 1 ? 0.1 : 0) + 0.02 });
                }
              }
            }
            continue;
          }
          // solid: petal, sc, petal, sc… (two anchors per petal); lace: a petal in each loop
          const unit = lace ? stride : 2 * stride;
          const ms = 'per' in fixed ? [num(fixed.per) * unit] : lace ? [p].filter((m) => m % stride === 0) : range(Math.ceil(a / 4), a).filter((m) => m % unit === 0);
          for (const m of ms) {
            for (const r of anchorAll(ctx.prev, {
              m, chain: c, maxSkip: 3,
              group: (j) => (lace ? petal(j) : j % 2 === 1 ? [sc1()] : petal(j / 2)),
            })) {
              out.push({ params: { form, alt, ch: c, per: m / unit }, ops: r.ops, cost: r.cost + 0.1 * c + (lace ? 0 : 0.05 * Math.abs(a / m - 2)) + (alt === 'none' ? 0 : 0.05) });
            }
          }
          // engine 4, mirror axes between stitches (an even repeat after increases at the crests):
          // petal, sc, petal, sc cannot mirror about a gap, petal, 2 sc, petal, 2 sc can (the axes
          // fall between the two sc and between the petal's neighbours)
          if (!lace && alt === 'none' && mirrored(ctx.prev)) {
            const ms3 = ('per' in fixed ? [num(fixed.per) * 3] : range(Math.ceil(a / 5), a).filter((m) => m % 3 === 0));
            for (const m of ms3) {
              for (const r of anchorAll(ctx.prev, { m, chain: c, maxSkip: 3, group: (j) => (j % 3 === 0 ? petal(j / 3) : [sc1()]) })) {
                out.push({ params: { form, alt, ch: c, per: m / 3 }, ops: r.ops, cost: r.cost + 0.1 * c + 0.05 * Math.abs(a / m - 2) + 0.05 });
              }
            }
          }
        }
      }
    }
    return out;
  },
  sentence: (p, reps) => `${num(p.per) * reps} ${String(p.form)} petals${p.alt === 'broadnarrow' ? ' alternating with spears' : ''}`,
};

/* ================================================================== rays */

const rays: Motif = {
  id: 'rays', label: 'Narrow rays', texture: 'lacy', accepts: ['solid', 'lace'], zone: 'Ray or star ring', after: AFTER_TENERIFFE,
  blurb: 'Narrow rays: one or two tall stitches with a chain bar between, then round after round a tall stitch on each ray while the bars grow longer — long thin spokes, as the radial threads of a Teneriffe wheel.',
  params: [
    { key: 'st', label: 'Ray stitch', values: ['dc', 'tr'] },
    { key: 'w', label: 'Ray width', values: [1, 2], format: (v) => `${v} st${num(v) > 1 ? 's' : ''}` },
    { key: 'ch', label: 'Bar', values: range(1, 12), format: fmtCh },
    { key: 'rounds', label: 'Rounds', values: [2, 3, 4] },
    { key: 'per', label: 'Rays per repeat', values: range(1, 8) },
  ],
  span: (f) => num(f.rounds, 2),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx);
    const first = step ? ctx.history?.[ctx.index - step] : undefined;
    const hs = first ? [String(first.params.st)] : vals(fixed, 'st', allowedHeights(ctx, ['dc', 'tr'])).map(String);
    if (step === 0) {
      const a = stitchCount(ctx.prev.entries);
      const p = spaceSlots(ctx.prev.entries).slots.length;
      for (const h of hs as Height[]) {
        for (const w of vals(fixed, 'w', [1, 2]).map(Number)) {
          for (const L of vals(fixed, 'ch', range(1, 8)).map(Number)) {
            if (ctx.prev.kind === 'lace') {
              for (const r of anchorAll(ctx.prev, { m: p, group: () => [st(S(h), w)], chain: L })) out.push({ params: { st: h, w, ch: L, per: p, rounds: ctx.span ?? 2 }, ops: r.ops, cost: r.cost + 0.02 * Math.abs(L - 3) });
              continue;
            }
            // engine 8, mirror axes on the round below: rays may stand side by side (no stitch skipped
            // between). After a doubling round ("2 dc in each st") every axis falls between two
            // stitches, where a one-stitch ray with a skip beside it can never sit; a ray of two
            // stitches over the pair, or a ray on every stitch, can (issues G10: the commonest loss)
            const close = (ctx.engine ?? 0) >= 8 && mirrored(ctx.prev);
            const pers = 'per' in fixed ? [num(fixed.per)] : range(Math.max(1, Math.ceil(a / (w + 4))), Math.floor(a / (close ? w : w + 1)));
            for (const m of pers) {
              if (m < 1 || m * (close ? w : w + 1) > a) continue;
              const tight = m * (w + 1) > a;
              const ops: Op[] = [];
              for (const len of spread(a, m)) { pushEach(ops, S(h), w); ops.push({ k: 'ch', n: L }); pushSkip(ops, len - w); }
              const cost = 0.02 * Math.abs(L - 3) + 0.05 * Math.abs(a / m - w - 2);
              // engine 7, mirror axes on the round below: the rays also at every symmetric spacing
              // (a ray of w stitches mirrors a ray), so a ray ring no longer loses the mirror the hub
              // and the petals kept (docs/generators_v7_plan.md (i))
              const sym = (ctx.engine ?? 0) >= 7 && mirrored(ctx.prev) ? symBlocks(a, m, w, stAxes(ctx.prev)) : [];
              if (tight && !sym.length) continue;
              for (const xs of sym) {
                const so: Op[] = [];
                pushSkip(so, xs[0]);
                xs.forEach((x, k) => { pushEach(so, S(h), w); so.push({ k: 'ch', n: L }); pushSkip(so, (k + 1 < xs.length ? xs[k + 1] : a) - x - w); });
                out.push({ params: { st: h, w, ch: L, per: m, rounds: ctx.span ?? 2 }, ops: so, cost: cost + (new Set(xs.map((x, k) => (k + 1 < xs.length ? xs[k + 1] : xs[0] + a) - x)).size > 1 ? 0.05 : 0) });
              }
              if (!sym.length) out.push({ params: { st: h, w, ch: L, per: m, rounds: ctx.span ?? 2 }, ops, cost });
            }
          }
        }
      }
      return out;
    }
    const prevL = num(ctx.history?.[ctx.index - 1]?.params.ch, 3);
    const h = hs[0] as Height;
    for (const L of vals(fixed, 'ch', range(prevL, prevL + 5)).map(Number)) {
      const ops: Op[] = [];
      for (const e of ctx.prev.entries) {
        if (e.kind === 'st') pushEach(ops, S(h));
        else ops.push({ k: 'ch', n: L }, { k: 'skipSp', len: e.len });
      }
      if (ops[0]?.k !== 'each') return out;
      out.push({ params: { st: h, ch: L }, ops, cost: 0.03 * (L - prevL) });
    }
    return out;
  },
  sentence: (p, reps) => ('per' in p ? `${num(p.per) * reps} rays of ${p.w} ${p.st}, ch ${p.ch} bars` : `rays carried on, bars of ch ${p.ch}`),
};

/* ================================================================== wedges and wings */

const LEANS: Record<string, string> = {
  both: 'both sides (a point)', pair: 'in mirrored pairs (two lean together: an arch)', oneway: 'all one way (leaning wings — rotation only)',
};

/** A wedge round's blocks: per block a wedge of `w` stitches and `k` loops with an sc between them. */
function wedgeBlocks(entries: Entry[], per: number, k: number): number[] | null {
  const ws: number[] = [];
  let i = 0;
  for (let b = 0; b < per; b++) {
    let w = 0;
    while (entries[i]?.kind === 'st') { w++; i++; }
    if (!w) return null;
    for (let q = 0; q < k; q++) {
      if (q > 0) { if (entries[i]?.kind !== 'st') return null; i++; }
      if (entries[i]?.kind !== 'sp') return null;
      i++;
    }
    ws.push(w);
  }
  return i === entries.length ? ws : null;
}

const wings: Motif = {
  id: 'wings', label: 'Woven wedges & wings', texture: 'lacy', accepts: ['solid'], zone: 'Ray or star ring', after: AFTER_TENERIFFE,
  blurb: 'Solid wedges on the stitches of a band, narrowed every round — by a decrease at the side (dc2tog) or in steps (stepped pyramids) — while the chain bars between them grow by one loop a round. Narrowed on both sides they are points; in mirrored pairs two wedges lean together into an arch; all on one side they are leaning wings (rotation only, no mirror).',
  params: [
    { key: 'st', label: 'Wedge stitch', values: ['dc', 'sc'] },
    { key: 'width', label: 'First wedge', values: range(3, 16), format: (v) => `${v} sts` },
    { key: 'per', label: 'Wedges per repeat', values: [1, 2] },
    { key: 'lean', label: 'Narrowed on', values: ['both', 'pair', 'oneway'], format: (v) => LEANS[String(v)] ?? String(v) },
    { key: 'shape', label: 'Narrowing', values: ['taper', 'steps'], format: (v) => (v === 'steps' ? 'in steps (sk 2 each round: stepped pyramids)' : 'by decreases (dc2tog)') },
    { key: 'ch', label: 'Loop length', values: range(3, 9), format: fmtCh },
    { key: 'rounds', label: 'Rounds', values: [2, 3, 4, 5] },
  ],
  span: (f) => num(f.rounds, 3),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx), span = ctx.span ?? 3;
    const first = step ? ctx.history?.[ctx.index - step] : undefined;
    if (step === 0) {
      const a = stitchCount(ctx.prev.entries);
      const leansAuto = ctx.mirror === false ? ['oneway', 'both', 'pair'] : ['both', 'pair'];
      for (const h of vals(fixed, 'st', allowedHeights(ctx, ['dc', 'sc'])).map(String) as Height[]) {
        for (const lean of vals(fixed, 'lean', leansAuto).map(String)) {
          for (const shape of vals(fixed, 'shape', h === 'dc' ? ['taper', 'steps'] : ['steps']).map(String)) {
            if (shape === 'taper' && h !== 'dc') continue;
            // narrowing per round: 2 stitches (1 each side, or 2 on one side); steps take 4
            const t = shape === 'steps' ? 4 : 2;
            for (const per of vals(fixed, 'per', lean === 'pair' ? [2] : [1, 2]).map(Number)) {
              if (lean === 'pair' && per !== 2) continue;
              const seg = spread(a, per);
              for (const W of vals(fixed, 'width', range(3, 16)).map(Number)) {
                if (W - t * (span - 1) < 1 && !('width' in fixed)) continue;
                // every later round must still have room for its decreases (dc2tog takes two stitches a side)
                const need = shape === 'taper' ? (lean === 'both' ? 4 : 3) : 1;
                let w = W, room = true;
                for (let s = 1; s < span; s++) { if (w < need) room = false; w = Math.max(1, w - t); }
                if (!room && !('width' in fixed)) continue;
                if (seg.some((len) => len - W < 0 || len - W > 8)) continue;
                for (const L of vals(fixed, 'ch', range(3, 9)).map(Number)) {
                  const ops: Op[] = [];
                  for (const len of seg) { pushEach(ops, S(h), W); ops.push({ k: 'ch', n: L }); pushSkip(ops, len - W); }
                  const g = seg[0] - W;
                  out.push({ params: { st: h, width: W, per, lean, shape, ch: L, rounds: span }, ops, cost: 0.03 * Math.abs(g - 2) + 0.02 * Math.abs(L - 5) + (lean === 'oneway' ? 0 : 0.01) });
                  // engine 4, mirror axes: the wedges centred symmetrically about an axis (a leading skip
                  // moves the first wedge off the sector's start), so the next rounds keep the mirror
                  if (mirrored(ctx.prev) && lean !== 'oneway') {
                    for (const xs of symBlocks(a, per, W, stAxes(ctx.prev))) {
                      if (xs[0] === 0) continue; // the ordinary arrangement above
                      const gaps = xs.map((x, k) => (k + 1 < xs.length ? xs[k + 1] : a + xs[0]) - x - W);
                      if (gaps.some((x) => x < 0 || x > 8)) continue;
                      const o: Op[] = [];
                      pushSkip(o, xs[0]);
                      xs.forEach((x, k) => { pushEach(o, S(h), W); o.push({ k: 'ch', n: L }); pushSkip(o, (k + 1 < xs.length ? xs[k + 1] : a) - x - W); });
                      out.push({ params: { st: h, width: W, per, lean, shape, ch: L, rounds: span }, ops: o, cost: 0.03 * Math.abs(gaps[0] - 2) + 0.02 * Math.abs(L - 5) + 0.01 + 0.005 });
                    }
                  }
                }
              }
            }
          }
        }
      }
      return out;
    }
    if (!first) return out;
    const per = num(first.params.per, 1), lean = String(first.params.lean), shape = String(first.params.shape);
    const h = String(first.params.st) as Height;
    const ws = wedgeBlocks(ctx.prev.entries, per, step);
    if (!ws) return out;
    const t = shape === 'steps' ? 4 : 2;
    for (const L of vals(fixed, 'ch', range(3, 9)).map(Number)) {
      const ops: Op[] = [];
      let ok = true;
      ws.forEach((w, b) => {
        let dl = t / 2, dr = t / 2;
        if (lean === 'oneway' || (lean === 'pair' && b % 2 === 0)) { dl = t; dr = 0; }
        else if (lean === 'pair') { dl = 0; dr = t; }
        // a wedge narrowed to a point keeps one stitch
        if (w - dl - dr < 1) { const cut = dl + dr - (w - 1); if (dl >= dr) dl -= Math.min(dl, cut); else dr -= Math.min(dr, cut); }
        if (w - dl - dr < 1) { ok = false; return; }
        if (shape === 'taper') {
          const mid = w - (dl ? dl + 1 : 0) - (dr ? dr + 1 : 0);
          if (mid < 0) { ok = false; return; }
          if (dl) ops.push({ k: 'tog', s: 'dc', legs: dl + 1 });
          pushEach(ops, S(h), mid);
          if (dr) ops.push({ k: 'tog', s: 'dc', legs: dr + 1 });
        } else {
          pushSkip(ops, dl);
          pushEach(ops, S(h), w - dl - dr);
          pushSkip(ops, dr);
        }
        ops.push({ k: 'ch', n: L });
        for (let q = 0; q < step; q++) {
          if (q > 0) pushSkip(ops, 1);
          ops.push({ k: 'into', place: { to: 'sp', len: num(ctx.history?.[ctx.index - 1]?.params.ch, L) }, items: [sc1()] }, { k: 'ch', n: L });
        }
      });
      if (!ok) continue;
      out.push({ params: { ch: L }, ops: fixSpLens(ops, ctx.prev.entries), cost: 0.02 * Math.abs(L - 5) });
    }
    return out;
  },
  sentence: (p, reps) => ('width' in p ? `${num(p.per) * reps} wedges of ${p.width} ${p.st}, narrowed ${LEANS[String(p.lean)] ?? ''}` : `wedges narrowed, one more ch ${p.ch} loop between`),
};

/** Replace the space lengths of `into sp` ops by the lengths the round below really has, in order. */
function fixSpLens(ops: Op[], entries: Entry[]): Op[] {
  const lens = entries.filter((e): e is Extract<Entry, { kind: 'sp' }> => e.kind === 'sp').map((e) => e.len);
  let k = 0;
  return ops.map((o) => (o.k === 'into' && o.place.to === 'sp' ? { ...o, place: { ...o.place, len: lens[k++] ?? o.place.len } } : o));
}

/* ================================================================== doubling trellis / dotted trellis */

const KNOTS: Record<string, Stitch> = { sc: S('sc'), pc: { t: 'pc', legs: 5 }, puff: { t: 'puff' } };
const trellis: Motif = {
  id: 'trellis', label: 'Doubling trellis', texture: 'lacy', accepts: ['solid', 'lace'], zone: 'Net ground', after: AFTER_TENERIFFE,
  blurb: 'The knot rings of a Teneriffe wheel: each loop of one round carries two loops in the next — `(sc, ch k, sc) in each loop`, ch k between — and the round after puts one knot in every loop, half a loop on, so the knots make a diamond trellis whose count doubles outward. With popcorn or puff knots it is the dotted trellis.',
  params: [
    { key: 'knot', label: 'Knots between', values: ['sc', 'pc', 'puff'], format: (v) => (v === 'pc' ? 'popcorns (dotted trellis)' : v === 'puff' ? 'puffs (dotted trellis)' : 'sc') },
    { key: 'ch', label: 'Loop length', values: range(2, 10), format: fmtCh },
    { key: 'rounds', label: 'Rounds', values: [2, 3, 4] },
  ],
  span: (f) => num(f.rounds, 2),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx);
    const first = step ? ctx.history?.[ctx.index - step] : undefined;
    const knots = first ? [String(first.params.knot)] : vals(fixed, 'knot', ['sc', 'pc', 'puff']).map(String);
    const p = spaceSlots(ctx.prev.entries).slots.length;
    const a = stitchCount(ctx.prev.entries);
    // even steps split every loop in two; odd steps knot into each loop (offset half a loop)
    const split = step % 2 === 0;
    for (const knot of knots) {
      for (const L of vals(fixed, 'ch', range(2, 10)).map(Number)) {
        let ms: number[];
        if (ctx.prev.kind === 'lace') ms = split ? [2 * p] : [p];
        else ms = range(Math.ceil(a / 4), Math.floor(a / 2));
        for (const m of ms) {
          const k = split ? KNOTS.sc : KNOTS[knot];
          for (const r of anchorAll(ctx.prev, { m, group: () => [st(k)], chain: L, double: true, maxSkip: 3 })) {
            out.push({ params: { knot, ch: L, rounds: ctx.span ?? 2 }, ops: r.ops, cost: r.cost + 0.02 * Math.abs(L - 5) + (knot === 'sc' ? 0 : 0.02) + (ctx.prev.kind === 'solid' ? 0.05 * Math.abs(a / m - 3) : 0) });
          }
        }
      }
    }
    return out;
  },
  sentence: (p) => `ch ${p.ch} loops${p.knot !== 'sc' ? `, ${p.knot === 'pc' ? 'popcorn' : 'puff'} knots` : ''}`,
};

/* ================================================================== chequer / stepped squares */

const chequer: Motif = {
  id: 'chequer', label: 'Chequer blocks', texture: 'solid', accepts: ['solid'], zone: 'Patterned band', after: AFTER_TENERIFFE,
  blurb: 'Filet-like blocks in the round: dc blocks with chain bars between, then blocks over the bars and bars over the blocks, round after round — a chequered band. One round alone is the stepped-square band (blocks and gaps).',
  params: [
    { key: 'block', label: 'Block', values: [2, 3, 4, 5], format: (v) => `${v} dc` },
    { key: 'per', label: 'Blocks per repeat', values: range(1, 12) },
    { key: 'rounds', label: 'Rounds', values: [1, 2, 3] },
  ],
  span: (f) => num(f.rounds, 2),
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx);
    if (step === 0) {
      const a = stitchCount(ctx.prev.entries);
      for (const b of vals(fixed, 'block', [2, 3, 4, 5]).map(Number)) {
        const pers = 'per' in fixed ? [num(fixed.per)] : range(1, Math.floor(a / (2 * b - 1)));
        for (const k of pers) {
          if (k < 1) continue;
          const seg = spread(a, 2 * k);
          // the filled cells take `b` stitches (2 dc in the last one when the cell is longer); the bars span the rest
          for (const inc of [0, 1]) {
            const ops: Op[] = [];
            let bad = false;
            seg.forEach((len, j) => {
              if (j % 2 === 0) {
                if (len < b - inc) { bad = true; return; }
                pushEach(ops, S('dc'), len - 1);
                if (inc) ops.push({ k: 'into', place: { to: 'st' }, items: [dc(2)] }); else pushEach(ops, S('dc'));
              } else {
                ops.push({ k: 'ch', n: b });
                pushSkip(ops, len);
              }
            });
            if (bad) continue;
            const cost = 0.05 * Math.abs(seg[0] - b) + 0.05 * Math.abs(seg[1] - b) + 0.05 * inc + (new Set(seg).size > 1 ? 0.1 : 0);
            out.push({ params: { block: b, per: k, rounds: ctx.span ?? 2 }, ops, cost });
          }
          // engine 4, mirror axes: blocks of x and bars of y = a/k − x stitches (an odd block or bar
          // can centre on an axis through a stitch), the increase in the middle of each block (both
          // middle stitches of an even one: one would lean), turned round the repeat so that a block
          // or a bar sits on each axis
          if (mirrored(ctx.prev) && a % k === 0) {
            const p = a / k;
            for (let x = Math.max(1, b - 1); x <= Math.min(p - 1, b + 2); x++) {
              const y = p - x;
              for (const inc of [0, 1]) {
                const role: number[] = [], endsBlock: boolean[] = [];
                for (let j = 0; j < k; j++) {
                  for (let i = 0; i < x; i++) { role.push(inc && Math.abs(i - (x - 1) / 2) < 1 ? 2 : 1); endsBlock.push(i === x - 1); }
                  for (let i = 0; i < y; i++) { role.push(0); endsBlock.push(false); }
                }
                for (let o = 0; o < p; o++) {
                  if (o === 0 && x === y && !inc) continue; // the ordinary arrangement
                  const ro: Op[] = [];
                  for (let i = 0; i < a; i++) {
                    const at = (i - o + a) % a;
                    if (role[at] === 0) pushSkip(ro, 1);
                    else if (role[at] === 2) ro.push({ k: 'into', place: { to: 'st' }, items: [dc(2)] });
                    else pushEach(ro, S('dc'));
                    if (endsBlock[at]) ro.push({ k: 'ch', n: b });
                  }
                  out.push({ params: { block: b, per: k, rounds: ctx.span ?? 2 }, ops: ro, cost: 0.05 * Math.abs(x - b) + 0.05 * Math.abs(y - b) + 0.05 * inc + 0.005 });
                }
              }
            }
          }
        }
      }
      return out;
    }
    const first = ctx.history?.[ctx.index - step];
    const b = num(first?.params.block, 3);
    // blocks over the bars (b or more dc in each bar), bars over the blocks
    for (const q of [b, b + 1, b + 2]) {
      for (const c of [b - 1, b, b + 1, b + 2].filter((x) => x >= 1)) {
        for (const r of anchorAll(ctx.prev, { m: spaceSlots(ctx.prev.entries).slots.length, group: () => [dc(q)], chain: c })) out.push({ params: { ch: c, fill: q }, ops: r.ops, cost: r.cost + 0.05 * (q - b) + 0.05 * Math.abs(c - b) });
      }
    }
    return out;
  },
  sentence: (p, reps) => ('block' in p ? `${num(p.per) * reps} blocks of ${p.block} dc with ch ${p.block} bars` : `${p.fill} dc over each bar, ch ${p.ch} over each block`),
};

/* ================================================================== wave / zig-zag / ramp band */

const WAVE_WORDS: Record<string, string> = {
  wave: 'wave (sc up to tr and down)', zigzag: 'zig-zag (sc, dc, tr: sharp)', ramp: 'ramp (rises one way, rotation only)',
};
/** Heights of one segment of a wave band. */
export function waveHeights(form: string, len: number): Height[] {
  if (len <= 1) return [form === 'ramp' ? 'tr' : 'sc'];
  return Array.from({ length: len }, (_, i) => {
    if (form === 'ramp') return H4[Math.round((i * 3) / (len - 1))];
    const d = Math.abs(i - (len - 1) / 2) / ((len - 1) / 2);
    const lv = Math.round((1 - d) * 3);
    return form === 'zigzag' ? (['sc', 'dc', 'dc', 'tr'] as Height[])[lv] : H4[lv];
  });
}
/** Mirror-symmetric (or, for a ramp, tallest-first) increase positions in one segment. */
function waveIncs(form: string, len: number, k: number): number[] | null {
  if (k === 0) return [];
  if (form === 'ramp') return k === 1 ? [len - 1] : k === 2 && len >= 2 ? [len - 2, len - 1] : null;
  if (k === 1) return len % 2 === 1 ? [(len - 1) / 2] : null;
  if (k === 2) return len % 2 === 0 ? [len / 2 - 1, len / 2] : len >= 3 ? [0, len - 1] : null;
  return null;
}
const comp = (h: Height): Height => H4[3 - H4.indexOf(h)];

const waveband: Motif = {
  id: 'waveband', label: 'Wave band', texture: 'solid', accepts: ['solid'], zone: 'Patterned band', after: AFTER_ORNAMENT,
  blurb: 'A band whose stitch heights rise and fall — sc, hdc, dc, tr and down again (wave), or sc, dc, tr (zig-zag) — then a round of the opposite heights, tr over sc, that levels it. A ramp rises one way only (rotation only). Increases sit at the crests, so the waves stay symmetric.',
  params: [
    { key: 'form', label: 'Band', values: ['wave', 'zigzag', 'ramp'], format: (v) => WAVE_WORDS[String(v)] ?? String(v) },
    { key: 'per', label: 'Waves per repeat', values: range(1, 8) },
    { key: 'inc', label: 'Increases per wave', values: [0, 1, 2] },
    { key: 'rounds', label: 'Rounds', values: [1, 2], format: (v) => (num(v) === 1 ? '1 (the edge stays wavy)' : '2 (levelled)') },
  ],
  span: (f) => num(f.rounds, 2),
  leans: false,
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const step = stepOf(ctx);
    const a = stitchCount(ctx.prev.entries);
    if (ctx.prev.kind !== 'solid' || !a) return out;
    const first = step ? ctx.history?.[ctx.index - step] : undefined;
    const forms = first ? [String(first.params.form)] : vals(fixed, 'form', ctx.mirror === false ? ['wave', 'zigzag', 'ramp'] : ['wave', 'zigzag']).map(String);
    const pers = first ? [num(first.params.per)] : 'per' in fixed ? [num(fixed.per)] : range(1, Math.floor(a / 4));
    for (const form of forms) {
      for (const per of pers) {
        if (per < 1 || a < per * (step ? 1 : 4)) continue;
        const seg = spread(a, per);
        for (const k of vals(fixed, 'inc', [0, 1, 2]).map(Number)) {
          const hs: Height[] = [];
          const inc = new Set<number>();
          let pos = 0, ok = true;
          for (const len of seg) {
            const where = waveIncs(form, len, k);
            if (!where) { ok = false; break; }
            const base = step === 0 ? waveHeights(form, len) : ctx.prev.entries.filter((e) => e.kind === 'st').slice(pos, pos + len).map((e) => comp((e as { type: Height }).type));
            hs.push(...base);
            for (const w of where) inc.add(pos + w);
            pos += len;
          }
          if (!ok || hs.some((h) => !H4.includes(h))) continue;
          const cost = (new Set(seg).size > 1 ? 0.1 : 0) + (step ? 0 : 0.03 * Math.abs(a / per - 7));
          out.push({ params: { form, per, inc: k, rounds: ctx.span ?? 2 }, ops: heightOps(hs, inc), cost });
          // engine 4, mirror axes: the waves turned round the repeat (crests and troughs on the axes
          // the piece keeps); the levelling round turns its increases with the waves it reads
          if (mirrored(ctx.prev)) {
            for (let o = 1; o < Math.max(...seg); o++) {
              const rh = step === 0 ? hs.map((_, i) => hs[(i - o + a) % a]) : hs;
              const ri = new Set([...inc].map((i) => (i + o) % a));
              out.push({ params: { form, per, inc: k, rounds: ctx.span ?? 2 }, ops: heightOps(rh, ri), cost: cost + 0.005 });
            }
          }
        }
      }
    }
    return out;
  },
  sentence: (p, reps) => `${num(p.per) * reps} ${String(p.form)}s, ${p.inc} increase${num(p.inc) === 1 ? '' : 's'} per wave`,
};

/* ================================================================== station ring */

const STATION: Record<string, Stitch> = { pc7: { t: 'pc', legs: 7 }, pc5: { t: 'pc', legs: 5 }, bobble: { t: 'cl', base: 'dc', legs: 5 } };
const stations: Motif = {
  id: 'stations', label: 'Station ring', texture: 'solid', accepts: ['solid'], zone: 'Station ring', after: AFTER_ORNAMENT,
  blurb: 'Stations set at equal intervals round a plain round: a large popcorn disc at each (one per repeat: 4, 8 or 12 round the piece), optionally flanked by two small puff satellites — as far as one piece in the round can show separate small wheels.',
  params: [
    { key: 'kind', label: 'Station', values: ['pc7', 'pc5', 'bobble'], format: (v) => (v === 'pc7' ? 'large popcorn (7 dc)' : v === 'pc5' ? 'popcorn (5 dc)' : 'bobble (5-dc cluster)') },
    { key: 'sat', label: 'Satellites', values: [0, 1], format: (v) => (num(v) ? 'a puff either side' : 'none') },
    { key: 'st', label: 'Plain stitch', values: ['sc', 'hdc', 'dc'] },
    { key: 'inc', label: 'Increases per repeat', values: range(0, 16) },
  ],
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const a = stitchCount(ctx.prev.entries);
    if (ctx.prev.kind !== 'solid' || a < 3) return out;
    for (const kind of vals(fixed, 'kind', ['pc7', 'pc5', 'bobble']).map(String)) {
      for (const sat of vals(fixed, 'sat', [0, 1]).map(Number)) {
        if (sat && a < 7) continue;
        for (const h of vals(fixed, 'st', allowedHeights(ctx, ['sc', 'hdc', 'dc'])).map(String) as Height[]) {
          // the station in the middle of the repeat; increases in mirrored pairs about it (one opposite when odd)
          const c = Math.floor(a / 2);
          const special = new Set([c, ...(sat ? [c - 2, c + 2] : [])]);
          const incsAuto = range(0, Math.min(16, a - special.size));
          for (const inc of vals(fixed, 'inc', incsAuto).map(Number)) {
            const at = new Set<number>();
            const pairs = Math.floor(inc / 2);
            const free = range(0, a - 1).filter((i) => !special.has(i) && i !== c);
            // spread pairs symmetric about c: distances d and the stitch at c − d / c + d
            const ds = spread(Math.max(1, c - (sat ? 3 : 1)), Math.max(1, pairs)).map((_, q) => Math.round(((q + 1) * (c - (sat ? 2 : 0))) / (pairs + 1)) + (sat ? 2 : 0));
            for (let q = 0; q < pairs; q++) { const d = ds[q]; if (c - d >= 0) at.add(c - d); if (c + d < a) at.add(c + d); }
            if (inc % 2 === 1) at.add(a % 2 === 0 ? 0 : a - 1);
            if (at.size !== inc || [...at].some((i) => special.has(i)) || !free.length) continue;
            const ops: Op[] = [];
            for (let i = 0; i < a; i++) {
              if (i === c) ops.push({ k: 'into', place: { to: 'st' }, items: [st(STATION[kind])] });
              else if (sat && special.has(i)) ops.push({ k: 'into', place: { to: 'st' }, items: [st({ t: 'puff' })] });
              else if (at.has(i)) ops.push({ k: 'into', place: { to: 'st' }, items: [st(S(h), 2)] });
              else pushEach(ops, S(h));
            }
            if (ops[0]?.k === 'into' && ops[0].items.some((it) => it.k === 'st' && it.s.t !== h)) continue;
            out.push({ params: { kind, sat, st: h, inc }, ops, cost: (h === 'sc' ? 0 : 0.03) + (kind === 'pc7' ? 0 : 0.02) });
          }
          // engine 4, mirror axes: the station on a stitch an axis passes through, the increases
          // symmetric about the same axis (an odd one on the axis opposite)
          if (mirrored(ctx.prev)) {
            const seen = new Set<string>();
            // an axis c also passes through c + a (half a repeat round, doubled units)
            for (const cc of stAxes(ctx.prev).flatMap((c) => [c, c + a])) {
              if (((cc % 2) + 2) % 2 !== 0) continue;
              const c0 = (((cc / 2) % a) + a) % a;
              const sp = new Set([c0, ...(sat ? [(c0 + a - 2) % a, (c0 + 2) % a] : [])]);
              if (sp.size !== (sat ? 3 : 1)) continue;
              for (const inc of vals(fixed, 'inc', range(0, Math.min(16, a - sp.size))).map(Number)) {
                for (const at of symIncs(a, inc, [cc])) {
                  if (at.size !== inc || [...at].some((i) => sp.has(i))) continue;
                  const key = `${c0}|${[...at].sort((x, y) => x - y).join(',')}`;
                  if (seen.has(key + inc)) continue;
                  seen.add(key + inc);
                  const ops: Op[] = [];
                  for (let i = 0; i < a; i++) {
                    if (i === c0) ops.push({ k: 'into', place: { to: 'st' }, items: [st(STATION[kind])] });
                    else if (sp.has(i)) ops.push({ k: 'into', place: { to: 'st' }, items: [st({ t: 'puff' })] });
                    else if (at.has(i)) ops.push({ k: 'into', place: { to: 'st' }, items: [st(S(h), 2)] });
                    else pushEach(ops, S(h));
                  }
                  if (ops[0]?.k === 'into' && ops[0].items.some((it) => it.k === 'st' && it.s.t !== h)) continue;
                  out.push({ params: { kind, sat, st: h, inc }, ops, cost: (h === 'sc' ? 0 : 0.03) + (kind === 'pc7' ? 0 : 0.02) + 0.005 });
                }
              }
            }
          }
        }
      }
    }
    return out;
  },
  sentence: (p, reps) => `${reps} ${p.kind === 'bobble' ? 'bobble' : 'popcorn'} stations${num(p.sat) ? ' with satellites' : ''} in ${p.st}, ${p.inc} increases per repeat`,
};

/* ================================================================== tatting ring round */

/** The covering of one ring: sc with picots between, about as many sc as the ring has chains. */
export function ringCover(ch: number, picots: number): Item[] {
  const n = ch + 2;
  const parts = spread(n, picots + 1);
  const items: Item[] = [];
  parts.forEach((k, i) => { items.push(st(S('sc'), k)); if (i < picots) items.push(pic); });
  return items;
}
/**
 * Rings made mid-round crowd when they cannot stand side by side: m rings a repeat, each about
 * (ring chains + 2)/π sc across, against the chord of a repeat at the ring centres — the round below's
 * course (from its stitch widths and chains) plus half a ring further out.
 */
function ringsCrowd(ctx: MotifCtx, m: number, big: number, small: number): boolean {
  const sc = ctx.params?.stitches.sc?.width ?? 1;
  const ch = ctx.params?.stitches.ch?.width ?? sc;
  const wOf = (t: string) => (ctx.params?.stitches as Record<string, { width: number } | undefined> | undefined)?.[t]?.width ?? sc;
  const course = ctx.prev.entries.reduce((a, e) => a + (e.kind === 'st' ? wOf(e.type) : e.len * ch), 0);
  const n = ctx.repeats;
  const d = (k: number) => ((k + 2) / Math.PI) * sc;
  const need = (m / 2) * (d(big) + d(small));
  const D = need / m;
  const top = (course * n) / (2 * Math.PI);
  const have = m * 2 * (top + D / 2) * Math.sin(Math.PI / (n * m));
  return need > have;
}
/** A candidate whose ops are written out when first read, then kept (copying the candidate reads them). */
function lazyOps(write: () => Op[], rest: Omit<Candidate, 'ops'>): Candidate {
  let ops: Op[] | undefined;
  return { ...rest, get ops() { return (ops ??= write()); } };
}
const tatring: Motif = {
  id: 'tatring', label: 'Tatting ring round', texture: 'lacy', accepts: ['solid', 'lace'], zone: 'Ring round', after: AFTER_TATTING,
  blurb: 'The ring-and-chain round of tatting, in crochet: an sc, a chain ring closed on it and covered at once with sc and picots (`ch 8, sl st in same st, (3 sc, picot, 4 sc, picot, 3 sc) in last ch-8 sp`), then a chain arc to the next ring. Rings may alternate large and small. Written as a ring made mid-round (`ch 8, sl st in 8th ch from hook to form ring, (…) in ring just made`), the rings of a repeat can be joined picot to picot (`sl st in last picot of 2nd last ring`).',
  params: [
    { key: 'ring', label: 'Ring', values: range(5, 12), format: (v) => `ch-${v} ring` },
    { key: 'picots', label: 'Picots on a ring', values: [1, 2, 3] },
    { key: 'alt', label: 'Ring sizes', values: [0, 1], format: (v) => (num(v) ? 'large and small alternating' : 'all alike') },
    { key: 'arc', label: 'Arc', values: range(2, 10), format: fmtCh },
    { key: 'per', label: 'Rings per repeat', values: range(1, 8) },
    // version 2 of the layer, chosen explicitly (absent = the original form, so every saved design
    // and seed is unchanged): the ring made mid-round with identity (notation 3.4/3.5)
    { key: 'form', label: 'Ring written as', values: ['closed', 'ring'], format: (v) => (v === 'ring' ? 'ring made mid-round (… to form ring, in ring just made)' : 'chain closed on its stitch (… in last ch-N sp)') },
    { key: 'join', label: 'Rings of a repeat', values: [0, 1], format: (v) => (num(v) ? 'joined picot to picot' : 'free'), hint: 'ring made mid-round, 2 picots or more, 2 rings per repeat or more' },
  ],
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const hookForm = fixed.form === 'ring';
    const joins = hookForm ? (vals(fixed, 'join', [0]).map(Number)) : [0];
    const lace = ctx.prev.kind === 'lace';
    const a = stitchCount(ctx.prev.entries);
    const p = spaceSlots(ctx.prev.entries).slots.length;
    const lens = new Set(spaceSlots(ctx.prev.entries).slots.map((s) => s.len));
    // where the rings can stand depends on their number alone: worked out once per number, and a
    // candidate's ops are written out when first read (a large round offers thousands of candidates,
    // of which the planner reads the few hundred cheapest)
    const spots = new Map<number, ReturnType<typeof anchorAll>>();
    const spotsFor = (m: number) => {
      let x = spots.get(m);
      if (!x) spots.set(m, (x = anchorAll(ctx.prev, { m, group: () => [sc1()], chain: 0, maxSkip: 3 })));
      return x;
    };
    for (const R of vals(fixed, 'ring', range(5, 12)).map(Number)) {
      for (const pc of vals(fixed, 'picots', [1, 2, 3]).map(Number)) {
        for (const alt of vals(fixed, 'alt', [0, 1]).map(Number)) for (const join of joins) {
          // a joined ring gives up its first picot to the join and keeps its last free for the next
          if (join && pc < 2) continue;
          const small = Math.max(4, R - 3);
          for (const arc of vals(fixed, 'arc', range(2, 10)).map(Number)) {
            // the ring and the arc must differ in length (the next round finds the arcs by their length)
            if (arc === R || (alt && arc === small)) continue;
            const ms = 'per' in fixed ? [num(fixed.per) * (alt ? 2 : 1)] : lace ? [p] : range(Math.ceil(a / 4), Math.floor(a / 2));
            for (const m of ms) {
              if (alt && m % 2) continue;
              // joins are made between the rings of one repeat: two or more of them
              if (join && m < 2) continue;
              // (the next round finds a space by its length: no ring as long as a space of this one)
              if (lens.has(R) || (alt && lens.has(small))) continue;
              // rings made mid-round must stand side by side on the round: m covered rings, each
              // about its outline's diameter across, against the course they stand on
              if (hookForm && ringsCrowd(ctx, m, R, alt ? small : R)) continue;
              for (const r of spotsFor(m)) {
              // after each anchor: the ring, then the arc
              const write = (): Op[] => {
              const ops: Op[] = [];
              let j = 0;
              for (const o of r.ops) {
                ops.push(o);
                if (o.k === 'into') {
                  const ch = alt && j % 2 === 1 ? small : R;
                  ops.push(hookForm
                    ? { k: 'ring', ch, items: ringCover(ch, pc), form: 'hook', ...(join && j > 0 ? { join: true } : {}) }
                    : { k: 'ring', ch, items: ringCover(ch, pc) }, { k: 'ch', n: arc });
                  j++;
                }
              }
              return ops;
              };
              out.push(lazyOps(write, { params: { ring: R, picots: pc, alt, arc, per: m / (alt ? 2 : 1), ...(hookForm ? { form: 'ring', join } : {}) }, cost: r.cost + 0.03 * Math.abs(R - 8) + 0.02 * Math.abs(arc - 5) + (lace ? 0 : 0.05 * Math.abs(a / m - 2)) }));
              }
            }
          }
        }
      }
    }
    return out;
  },
  // a ring stands off the round like a point: judged by its anchor and the arc. The ring closed on
  // its stitch adds a little of its foot along the edge; a ring made mid-round (form 'hook') hangs
  // from one point and adds nothing — the arcs between rings span the round by themselves (its
  // width only limits how many rings stand side by side: ringsCrowd)
  flatEntries(entries, ops) {
    if (!ops.some((o) => o.k === 'ring')) return entries;
    const out: Entry[] = [];
    for (const o of ops) {
      if (o.k === 'into') out.push({ kind: 'st', type: 'sc' });
      else if (o.k === 'ring' && o.form === 'hook') continue;
      else if (o.k === 'ring') out.push({ kind: 'sp', len: Math.max(2, Math.round(o.ch / 3)) });
      else if (o.k === 'ch') {
        const last = out[out.length - 1];
        if (last?.kind === 'sp') last.len += o.n; else out.push({ kind: 'sp', len: o.n });
      }
    }
    return out;
  },
  sentence: (p, reps) => `${num(p.per) * reps * (num(p.alt) ? 2 : 1)} ch-${p.ring} rings ${p.form === 'ring' ? 'made mid-round, ' : ''}covered with sc and ${p.picots} picot${num(p.picots) === 1 ? '' : 's'}${p.form === 'ring' && num(p.join) ? ', the rings of each repeat joined picot to picot' : ''}, ch ${p.arc} arcs`,
};

/* ================================================================== flame border */

const flames: Motif = {
  id: 'flames', label: 'Flame border', texture: 'edge', accepts: ['solid', 'lace'], zone: 'Edge', after: AFTER_ORNAMENT, leans: true,
  blurb: 'A border of flames that all lean the same way: each rises sc, hdc, dc, tr into a picot at its tall end and drops straight back to the next — a one-way edge with rotation but no mirror.',
  params: [
    { key: 'size', label: 'Flame', values: [3, 4, 5], format: (v) => `${v} stitches` },
    { key: 'tip', label: 'Tip', values: ['picot', 'plain'], format: (v) => (v === 'picot' ? 'a picot at the tall end' : 'plain') },
    { key: 'per', label: 'Flames per repeat', values: range(1, 16) },
    { key: 'inc', label: 'Increase', values: [0, 1], format: (v) => (num(v) ? '2 sc at the foot of each flame' : 'none') },
  ],
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const lace = ctx.prev.kind === 'lace';
    const a = stitchCount(ctx.prev.entries);
    const p = spaceSlots(ctx.prev.entries).slots.length;
    for (const size of vals(fixed, 'size', [3, 4, 5]).map(Number)) {
      const ramp = waveHeights('ramp', size);
      for (const tip of vals(fixed, 'tip', ['picot', 'plain']).map(String)) for (const inc of vals(fixed, 'inc', lace ? [0] : [0, 1]).map(Number)) {
        if (lace) {
          const items: Item[] = ramp.map((h) => st(S(h)));
          if (tip === 'picot') items.push(pic);
          const r = anchorOps(ctx.prev, { m: p, group: () => items, chain: 0 });
          if (r) out.push({ params: { size, tip, inc: 0, per: p }, ops: r.ops, cost: r.cost + 0.03 * Math.abs(size - 4) });
          continue;
        }
        const pers = 'per' in fixed ? [num(fixed.per)] : range(Math.max(1, Math.ceil(a / (size + 3))), Math.floor(a / size));
        for (const m of pers) {
          if (m < 1 || m * size > a) continue;
          const ops: Op[] = [];
          if (inc && spread(a, m).some((len) => len - size < 1)) continue;
          for (const len of spread(a, m)) {
            if (inc) { ops.push({ k: 'into', place: { to: 'st' }, items: [st(S('sc'), 2)] }); pushEach(ops, S('sc'), len - size - 1); } else pushEach(ops, S('sc'), len - size);
            ramp.forEach((h, i) => {
              if (i === size - 1) ops.push({ k: 'into', place: { to: 'st' }, items: tip === 'picot' ? [st(S(h)), pic] : [st(S(h), 2)] });
              else pushEach(ops, S(h));
            });
          }
          out.push({ params: { size, tip, inc, per: m }, ops, cost: 0.03 * inc + 0.03 * Math.abs(size - 4) + 0.05 * Math.abs(a / m - size - 1) });
        }
      }
    }
    return out;
  },
  sentence: (p, reps) => `${num(p.per) * reps} flames of ${p.size} stitches leaning one way`,
};

export const ZONE_MOTIFS = { hub, petalring, rays, wings, trellis, chequer, waveband, stations, tatring, flames };

/**
 * The zone cards of the designers: the zone types of the grammar (docs/mandala_design_notes.md
 * §3.2) and the layers that render each, new ones and existing ones, in menu order. `leans`: a
 * layer only offered with mirror symmetry off.
 */
export const ZONE_GROUPS: { zone: string; why: string; motifs: string[] }[] = [
  { zone: 'Hub', why: 'the centre: disc, ring with picots, ring in ring, rosette, parts, whorl', motifs: ['hub', 'centre'] },
  { zone: 'Petal ring', why: 'petals round the hub; up to three rings, the back row behind', motifs: ['petalring', 'scallops', 'rose'] },
  { zone: 'Ray or star ring', why: 'rays, woven wedges, arches, leaning wings, stepped pyramids', motifs: ['rays', 'wings', 'wedges', 'webarches'] },
  { zone: 'Net ground', why: 'open zones between bands: trellis, dotted trellis, loops', motifs: ['trellis', 'mesh', 'chainmesh'] },
  { zone: 'Solid band', why: 'a plain ring, in the accent colour if any', motifs: ['solid', 'ridge'] },
  { zone: 'Patterned band', why: 'bead chain, wave, zig-zag, chequer, stepped squares', motifs: ['popcorns', 'waveband', 'chequer', 'crunch'] },
  { zone: 'Station ring', why: 'small discs at 4, 8, 12 positions', motifs: ['stations'] },
  { zone: 'Ring round', why: 'the tatting ring-and-chain round', motifs: ['tatring'] },
  { zone: 'Edge', why: 'loops, picots, points, shell scallops, flames', motifs: ['picot', 'picotloops', 'gradpoints', 'fans', 'flames'] },
];
