/**
 * The motif library. Each motif is a rule: given the previous round's interface (one sector's
 * ordered stitches and chain spaces) and a parameter assignment, it emits the ops of one sector.
 * `candidates()` enumerates the motif's small discrete parameter space (fixed params pin a value),
 * and the solver in generate.ts scores every candidate with the flatness predictor.
 *
 * Two engines do the work:
 *   anchors  — groups worked into chosen targets, chains between: mesh, spokes, clusters, puffs,
 *              V-stitches, shells, petals, fans, picot edge on spaces. On lace the targets are the
 *              chain spaces (one, two or zero groups per space); on solid fabric they are stitches
 *              spaced out with `sk`.
 *   bands    — one action per previous target: solid bands with spread increases, popcorn/puff
 *              accents, filler rounds that pack stitches into every space.
 */
import { stitchParam } from '../params';
import type { Height, Item, MotifId, MotifInfo, Op, RoundParams, Stitch } from './types';
import {
  FILLS, HEIGHTS, P, allowedHeights, anchorAll, anchorMotif, anchorOps, bandCandidates, chDef, fmtSt, grid, heightDef, lacyCost, num, perDef, range,
  spaceSlots, spread, st, stitchCount, type Candidate, type Motif, type MotifCtx,
} from './motifkit';

import { MANDALA_MOTIFS } from './mandala/rounds';
import { VINTAGE_MOTIFS, VINTAGE_ORDER as VINTAGE_BASE } from './vintage/layers';
import { EARLIER_MOTIFS } from './vintage/earlier';
import { ELEMENT_MOTIFS, ELEMENT_ORDER } from './vintage/elements';
import { ELEMENT3_MOTIFS, ELEMENT3_ORDER } from './vintage/elements3';
import { BATCH7_MOTIFS, BATCH7_ORDER } from './vintage/batch7';
import { PINEAPPLE_MOTIFS } from './vintage/pineapple';
import { BATCH8_MOTIFS } from './vintage/batch8';
import { CATALOGUE3_MOTIFS, CATALOGUE3_ORDER } from './vintage/catalogue3';
import { WEDGEWHEEL_MOTIFS } from './vintage/wedgewheel';
import { BATCH9_MOTIFS } from './vintage/batch9';
import { ZONE_MOTIFS } from './mandala/zones';

/** The vintage layers in the order the designer offers them (the 3.13 ones: leaves, layered petals, picot join). */
export const VINTAGE_ORDER = [...VINTAGE_BASE, 'leaves', 'rose', 'picotjoin', ...ELEMENT_ORDER, ...ELEMENT3_ORDER, ...BATCH7_ORDER] as const;
/** Vintage rounds of docs/round_catalogue.md not transcribed into the corpus yet (credited to the book, no corpus file). */
export const CATALOGUE_ORDER = ['pineapple', 'exchange', 'crownpoint'] as const;
/**
 * Round catalogue #4, #5, #6, #9 (designers round 3), offered by the layer list and the suggestions; kept
 * apart from CATALOGUE_ORDER, which the corpus coverage (core/mine) reads, so its numbers stay as they were.
 */
export const CATALOGUE3_LAYERS = CATALOGUE3_ORDER;

export { anchorOps, bandOps, spaceSlots, spread } from './motifkit';
export type { Candidate, Motif, MotifCtx } from './motifkit';

/* ------------------------------------------------------------------ motifs */

const TEXTBOOK: Record<Height, number> = { sc: 6, hdc: 8, dc: 12, tr: 18 };

/** Stitches that fill a magic ring flat, by height (the usual 8 sc, 12 hdc, 16 dc, 22 tr). */
const MAGIC_RING: Record<Height, number> = { sc: 8, hdc: 12, dc: 16, tr: 22 };

const centre: Motif = {
  id: 'centre', label: 'Centre', texture: 'solid', accepts: ['ring'],
  blurb: 'Stitches into a magic ring or chain ring — solid, spoked with chains between, or granny groups (`3 dc in ring, ch 2` round the ring).',
  params: [
    // 'granny' (groups into the ring with chains between, the granny start) only when asked for
    { key: 'style', label: 'Style', values: ['solid', 'spoked', 'granny'], format: (v) => (v === 'granny' ? 'granny groups' : String(v)) },
    heightDef(),
    { key: 'per', label: 'Stitches per repeat', values: range(1, 6) },
    { key: 'ch', label: 'Spoke chains', values: [1, 2, 3], format: (v) => `ch ${v}` },
    { key: 'ring', label: 'Ring', values: ['mr', 'chain'], format: (v) => (v === 'mr' ? 'magic ring' : 'chain ring') },
  ],
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const n = ctx.repeats;
    for (const g of grid(this.params, fixed)) {
      const style = g.style as string, h = g.st as Height, per = num(g.per), ring = g.ring as string;
      if (style === 'granny' && fixed.style !== 'granny') continue;
      if (style === 'granny' && (per < 2 || ((h === 'sc' || h === 'hdc') && !('st' in fixed)))) continue;
      if (!(('st' in fixed) || allowedHeights(ctx, HEIGHTS).includes(h))) continue;
      if (style === 'spoked' && (h === 'sc' || h === 'hdc') && !('st' in fixed)) continue;
      if (style === 'solid' && 'ch' in g && g.ch !== 1 && !('ch' in fixed)) continue; // ch irrelevant: one copy
      const S = n * per;
      // more than 36 only when asked for exactly (a big chain ring, as Beeton's 44 dc in a ch-22 ring)
      if (S < 4 || (S > 36 && !(ring === 'chain' && 'per' in fixed && 'ringCh' in fixed))) continue;
      const k = num(g.ch, 1);
      // engine 2: a spoked centre writes the S = n·per spokes it counts; before it, one spoke per
      // repeat whatever per was solved to (kept for every earlier preset and seed)
      const spokes = style === 'spoked' && (ctx.engine ?? 0) >= 2 ? per : 1;
      const ops: Op[] = style === 'granny'
        ? [{ k: 'into', place: { to: 'ring' }, items: [st(P(h), per)] }, { k: 'ch', n: k }]
        : style === 'spoked'
        ? Array.from({ length: spokes }, (): Op[] => [{ k: 'into', place: { to: 'ring' }, items: [st(P(h))] }, { k: 'ch', n: k }]).flat()
        : [{ k: 'into', place: { to: 'ring' }, items: [st(P(h), per)] }];
      const T = TEXTBOOK[h] * (style === 'spoked' ? 1 : 1);
      const base = 0.35 * Math.abs(Math.log(S / T)) + (style === 'spoked' ? 0.1 : 0);
      const params: RoundParams = { style, st: h, per, ring, ...(style !== 'solid' ? { ch: k } : {}) };
      if (ring === 'mr') {
        // engine 9: more than half as many again as lie flat cannot be drawn up round a magic ring
        // (33 sc once were, when sc was the only height allowed): those stand round a chain ring
        if ((ctx.engine ?? 0) >= 9 && S > 1.5 * MAGIC_RING[h] && !('ring' in fixed && 'per' in fixed)) continue;
        out.push({ params, ops, ringChains: 0, cost: base + (S > 1.6 * T ? 0.4 : 0) });
      } else {
        // ring sizes near the one that makes round 1 exactly flat: N·w_ch/2π + h = C/2π
        let lo = 4, hi = 30;
        if (ctx.params) {
          const w = (t: string) => stitchParam(ctx.params!, t as Height).width;
          const C = S * w(h) + (style === 'spoked' ? S * k * w('ch') * 0.85 : style === 'granny' ? n * k * w('ch') * 0.85 : 0);
          const ideal = Math.round((C / (2 * Math.PI) - stitchParam(ctx.params, h).height) * 2 * Math.PI / w('ch'));
          lo = Math.max(4, ideal - 3); hi = Math.min(30, Math.max(lo, ideal + 3));
          // engine 4: a granny start's groups stand on their bases packed in the ring (12 dc in a
          // ch-6 ring, 44 dc in a ch-22 ring: about two stitches a chain), not spread along it — the
          // circle rule above made the ring far too large (ch 16 for 4 × 4 dc: the corners cup) or,
          // past ch 30, left no chain ring at all (8 × 4 dc, ch 3)
          if (style === 'granny' && (ctx.engine ?? 0) >= 4) {
            const packed = Math.max(4, Math.round(S / 2));
            lo = Math.max(4, packed - 2); hi = Math.min(30, packed + 2);
          }
        }
        const ringFixed = 'ringCh' in fixed ? [num(fixed.ringCh)] : range(lo, hi);
        for (const c of ringFixed) out.push({ params: { ...params, ringCh: c }, ops, ringChains: c, cost: base + (S <= 1.2 * T ? 0.25 : 0) + 0.01 * c });
      }
    }
    return out;
  },
};

const solid: Motif = {
  id: 'solid', label: 'Solid band', texture: 'solid', accepts: ['solid', 'lace'],
  blurb: 'A closed round of sc/hdc/dc/tr with the increases spread evenly (or packed into the spaces).',
  params: [
    heightDef(),
    { key: 'inc', label: 'Increases per repeat', values: range(0, 12), hint: 'on solid fabric' },
    { key: 'fill', label: 'Stitches per chain', values: FILLS, hint: 'over chain spaces', format: (v) => `${v}×` },
  ],
  candidates(ctx, fixed) { return bandCandidates(this, ctx, fixed, HEIGHTS); },
};

const filler: Motif = {
  id: 'filler', label: 'Straightening round', texture: 'solid', accepts: ['lace', 'solid'],
  blurb: 'sc (or hdc) in every stitch and a few in every space — evens out an edge before the next motif.',
  params: [
    heightDef(['sc', 'hdc']),
    { key: 'fill', label: 'Stitches per chain', values: FILLS, format: (v) => `${v}×` },
    { key: 'inc', label: 'Increases per repeat', values: range(0, 12), hint: 'on solid fabric' },
  ],
  candidates(ctx, fixed) {
    // engine 9: with neither sc nor hdc among the heights allowed, straightened in the ones that are
    if (ctx.only && !ctx.only.includes('sc') && !ctx.only.includes('hdc')) return bandCandidates({ ...this, params: [heightDef(), ...this.params.slice(1)] }, ctx, fixed, ctx.only);
    return bandCandidates(this, ctx, fixed, ['sc', 'hdc']);
  },
};

const ACCENTS: Record<string, Stitch> = {
  pc: { t: 'pc', legs: 5 },
  puff: { t: 'puff' },
  bobble: { t: 'cl', base: 'dc', legs: 5 },
};
const accent: Motif = {
  id: 'accent', label: 'Popcorn / puff accent', texture: 'solid', accepts: ['solid'],
  blurb: 'A solid band with popcorns, puffs or bobbles set evenly into it.',
  params: [
    { key: 'kind', label: 'Accent', values: ['pc', 'puff', 'bobble'], format: (v) => ({ pc: 'popcorn', puff: 'puff', bobble: 'bobble' }[String(v)] ?? String(v)) },
    heightDef(['hdc', 'dc']),
    { key: 'per', label: 'Accents per repeat', values: [1, 2] },
    { key: 'inc', label: 'Increases per repeat', values: range(0, 12) },
  ],
  candidates(ctx, fixed) {
    const kinds = 'kind' in fixed ? [String(fixed.kind)] : ['pc', 'puff', 'bobble'];
    return kinds.flatMap((k) => bandCandidates(this, ctx, fixed, ['hdc', 'dc'], ACCENTS[k] ?? ACCENTS.pc)
      .map((c) => ({ ...c, params: { kind: k, ...c.params }, cost: c.cost + (k === 'pc' ? 0 : 0.05) })));
  },
};

const prevChain = (ctx: MotifCtx) => {
  const lens = spaceSlots(ctx.prev.entries).slots.map((s) => s.len);
  return lens.length ? Math.max(...lens) : 0;
};

const mesh = anchorMotif({
  id: 'mesh', label: 'Chain-loop mesh', texture: 'lacy', accepts: ['solid', 'lace'],
  blurb: '`sc in next sp, ch k` — the open net that carries most lace doilies.',
  params: [chDef(1, 8), perDef('Loops per repeat')],
  group: () => [st(P('sc'))],
  chain: (g) => num(g.ch),
  double: () => true,
  idealSkip: 2,
  extraCost: (g) => 0.03 * Math.abs(num(g.ch) - 5) + (num(g.ch) < 3 ? 0.1 : 0),
});

const arches = anchorMotif({
  id: 'arches', label: 'Growing arches', texture: 'lacy', accepts: ['lace'],
  blurb: 'Loops on loops: one sc in each loop, each new loop a chain or two longer.',
  params: [chDef(3, 10)],
  group: () => [st(P('sc'))],
  chain: (g) => num(g.ch),
  valid: (g, ctx) => ctx.prev.kind === 'lace' && num(g.ch) >= Math.max(3, Math.min(prevChain(ctx), 8)),
  extraCost: (g, ctx) => 0.04 * Math.abs(num(g.ch) - prevChain(ctx) - 1),
});
arches.candidates = ((orig) => (ctx: MotifCtx, fixed: RoundParams) => orig(ctx, { ...fixed, per: spaceSlots(ctx.prev.entries).slots.length || 1 })
  .map((c) => { const { per: _p, ...rest } = c.params; return { ...c, params: rest }; }))(arches.candidates.bind(arches));

const spokes = anchorMotif({
  id: 'spokes', label: 'Spokes', texture: 'lacy', accepts: ['solid', 'lace'],
  blurb: '`dc, ch k` all round — the wheel round that opens a solid centre.',
  params: [heightDef(['dc', 'tr']), chDef(1, 5), perDef('Spokes per repeat')],
  group: (g) => [st(P(g.st as Height))],
  chain: (g) => num(g.ch),
  double: () => true,
  idealSkip: 0,
  valid: (g, ctx) => allowedHeights(ctx, ['dc', 'tr']).includes(g.st as Height),
});
/**
 * Spokes over fans (Priscilla's pair wheel, Rnd 4: `*dc in next st, ch 1* x41` over 6 fans of 7 dc
 * with ch 1 between): on lace whose spaces are short (ch 1 – 2) between runs of 3 or more stitches,
 * one spoke on each stitch and the spaces passed over. Offered on engine 5, or when the spokes per
 * repeat are fixed at the stitch count and no other way works (a reconstruction); earlier designs
 * kept.
 */
spokes.candidates = ((orig) => (ctx: MotifCtx, fixed: RoundParams) => {
  const out = orig(ctx, fixed);
  if (ctx.prev.kind !== 'lace') return out;
  const { slots, trailing, leading } = spaceSlots(ctx.prev.entries);
  const a = stitchCount(ctx.prev.entries);
  const runs = [...slots.slice(1).map((s) => s.lead), trailing + leading];
  if (!slots.length || slots.some((s) => s.len > 2) || runs.some((r) => r < 3)) return out;
  const asked = 'per' in fixed && num(fixed.per) === a && !out.some((c) => num(c.params.per) === a);
  if ((ctx.engine ?? 0) < 5 && !asked) return out;
  for (const g of grid(spokes.params, fixed, spokes.params.map((d) => d.key).filter((k) => k !== 'per'))) {
    if (!allowedHeights(ctx, ['dc', 'tr']).includes(g.st as Height) && !('st' in fixed)) continue;
    const ops: Op[] = [];
    for (const e of ctx.prev.entries) {
      if (e.kind === 'sp') ops.push({ k: 'skipSp', len: e.len });
      else ops.push({ k: 'into', place: { to: 'st' }, items: [st(P(g.st as Height))] }, ...(num(g.ch) > 0 ? [{ k: 'ch', n: num(g.ch) } as Op] : []));
    }
    out.push({ params: { ...g, per: a }, ops, cost: 0.1 + lacyCost(ops, ctx.lacy, 'lacy') });
  }
  return out;
})(spokes.candidates.bind(spokes));

const clusters = anchorMotif({
  id: 'clusters', label: 'Clusters', texture: 'lacy', accepts: ['solid', 'lace'],
  blurb: '`3-dc cl, ch k` — a ring of gathered clusters (bobbles with 5 legs).',
  params: [
    { key: 'base', label: 'Cluster of', values: ['dc', 'tr'], format: (v) => `${v} clusters` },
    { key: 'legs', label: 'Legs', values: [3, 4, 5], format: (v) => `${v} legs` },
    chDef(1, 5), perDef('Clusters per repeat'),
  ],
  group: (g) => [st({ t: 'cl', base: g.base as 'dc' | 'tr', legs: num(g.legs) })],
  chain: (g) => num(g.ch),
  double: () => true,
  valid: (g, ctx) => allowedHeights(ctx, ['dc', 'tr']).includes(g.base as Height),
  extraCost: (g) => (num(g.legs) === 3 ? 0 : 0.05),
});

const puffs = anchorMotif({
  id: 'puffs', label: 'Puffs', texture: 'lacy', accepts: ['solid', 'lace'],
  blurb: '`puff, ch k` — soft puffs, singly or in pairs `(puff, ch 1, puff)`.',
  params: [
    { key: 'pair', label: 'Puffs per group', values: [1, 2], format: (v) => (v === 2 ? 'puff pairs' : 'single puffs') },
    chDef(1, 4), perDef('Groups per repeat'),
  ],
  group: (g) => (num(g.pair) === 2 ? [st({ t: 'puff' }), { k: 'ch', n: 1 }, st({ t: 'puff' })] : [st({ t: 'puff' })]),
  chain: (g) => num(g.ch),
  double: (g) => num(g.pair) === 1,
});

const vstitch = anchorMotif({
  id: 'vstitch', label: 'V-stitches', texture: 'lacy', accepts: ['solid', 'lace'],
  blurb: '`(dc, ch v, dc)` in each space with chains between — light and even.',
  params: [
    { key: 'gap', label: 'Chains inside the V', values: [1, 2, 3], format: (v) => `ch ${v} inside` },
    chDef(0, 4, 'Chains between'), perDef('V-sts per repeat'),
  ],
  group: (g) => [st(P('dc')), { k: 'ch', n: num(g.gap) }, st(P('dc'))],
  chain: (g) => num(g.ch),
  double: (g) => num(g.ch) > 0,
  idealSkip: 1,
});

/** Shell items: `size` dc, opened by `gap` chains in the middle when gap > 0. */
function shellItems(size: number, gap: number, h: Height = 'dc'): Item[] {
  if (gap <= 0) return [st(P(h), size)];
  const a = Math.floor(size / 2);
  return [st(P(h), a), { k: 'ch', n: gap }, st(P(h), size - a)];
}

const SHELLS_DEF: Parameters<typeof anchorMotif>[0] = {
  id: 'shells', label: 'Shells', texture: 'lacy', accepts: ['solid', 'lace'],
  blurb: '`(a dc, ch b, a dc)` or `5 dc` in a space, optionally with `sc` between shells.',
  params: [
    { key: 'size', label: 'dc per shell', values: [2, 3, 4, 5, 6, 7], format: (v) => `${v} dc` },
    { key: 'gap', label: 'Chains in the shell', values: [0, 1, 2, 3], format: (v) => (v ? `ch ${v} inside` : 'closed') },
    chDef(0, 3, 'Chains between'),
    { key: 'alt', label: 'sc between shells', values: [0, 1], format: (v) => (v ? 'yes' : 'no') },
    perDef('Shells per repeat'),
  ],
  group: (g, j) => (num(g.alt) && j % 2 === 1 ? [st(P('sc'))] : shellItems(num(g.size), num(g.gap))),
  chain: (g) => num(g.ch),
  stride: (g) => (num(g.alt) ? 2 : 1),
  maxSkip: 2,
  valid: (g) => !(num(g.gap) > 0 && num(g.size) % 2 === 1) && !(num(g.gap) === 0 && num(g.size) < 3),
  extraCost: (g) => 0.03 * Math.abs(num(g.size) - 5) + (num(g.gap) > 2 ? 0.05 : 0),
};
const shells = anchorMotif(SHELLS_DEF);
/**
 * A closed pair (`2 dc in next ch-1 sp`, Priscilla's pair wheel Rnd 5) only when asked for exactly:
 * the sampler never draws it (two dc read as a V, not a shell), so earlier designs are unchanged.
 */
const pairs = anchorMotif({ ...SHELLS_DEF, valid: (g) => num(g.size) === 2 && num(g.gap) === 0 });
shells.candidates = ((orig) => (ctx: MotifCtx, fixed: RoundParams) =>
  'size' in fixed && num(fixed.size) === 2 && num(fixed.gap ?? 0) === 0 ? [...orig(ctx, fixed), ...pairs.candidates(ctx, fixed)] : orig(ctx, fixed))(shells.candidates.bind(shells));

const petals = anchorMotif({
  id: 'petals', label: 'Cluster petals', texture: 'lacy', accepts: ['lace'],
  blurb: '`(3-tr cl, ch b, 3-tr cl)` in a space — pairs of clusters that read as petals.',
  params: [
    { key: 'base', label: 'Cluster of', values: ['dc', 'tr'], format: fmtSt },
    { key: 'gap', label: 'Chains in the petal', values: [2, 3, 4, 5], format: (v) => `ch ${v} inside` },
    chDef(1, 5, 'Chains between'), perDef('Petals per repeat'),
  ],
  group: (g) => { const c = st({ t: 'cl', base: g.base as 'dc' | 'tr', legs: 3 }); return [c, { k: 'ch', n: num(g.gap) }, c]; },
  chain: (g) => num(g.ch),
  valid: (g, ctx) => allowedHeights(ctx, ['dc', 'tr']).includes(g.base as Height),
});

/** Scallop items: graduated (sc, hdc, k dc, hdc, sc), or a plain dc shell. */
function scallop(form: string, size: number): Item[] {
  if (form === 'shell') return [st(P('dc'), size)];
  const mid = size - 4;
  if (mid <= 0) return [st(P('sc')), st(P('hdc'), 1), st(P('sc'))];
  return [st(P('sc')), st(P('hdc')), st(P('dc'), mid), st(P('hdc')), st(P('sc'))];
}
const fans = anchorMotif({
  id: 'fans', label: 'Fans & scallops', texture: 'edge', accepts: ['solid', 'lace'],
  blurb: '`(sc, hdc, 3 dc, hdc, sc)` in each space, or `sc, 5 dc` shells — a scalloped edge.',
  params: [
    { key: 'form', label: 'Form', values: ['scallop', 'shell'], format: (v) => (v === 'shell' ? 'sc + dc shell' : 'graduated scallop') },
    { key: 'size', label: 'Stitches per fan', values: [3, 4, 5, 6, 7, 8, 9, 10, 11], format: (v) => `${v} sts` },
    chDef(0, 2, 'Chains between'),
    perDef('Fans per repeat'),
  ],
  group: (g, j) => (g.form === 'shell' ? (j % 2 === 1 ? [st(P('sc'))] : scallop('shell', num(g.size))) : scallop('scallop', num(g.size))),
  chain: (g) => num(g.ch),
  stride: (g) => (g.form === 'shell' ? 2 : 1),
  maxSkip: 3,
  valid: (g, ctx) => (g.form === 'shell' ? num(g.size) >= 3 : ctx.prev.kind === 'lace' && num(g.size) >= 5),
  // engine 5: a fan in a loop holds about 1.3 stitches per chain of the loop (P4)
  extraCost: (g, ctx) => {
    const L = (ctx.engine ?? 0) >= 5 && g.form !== 'shell' ? prevChain(ctx) : 0;
    return 0.03 * Math.abs(num(g.size) - (L ? Math.round(1.3 * L) : 7)) + 0.15 * num(g.ch);
  },
});
/**
 * Engine 5: a scallop in every loop of a lace round, none passed over (unless the fans per repeat
 * are asked for). A fan in every other loop was flat to the planner's circle rule but left the
 * passed loops to carry the edge: doily v5 seed 41 would not block flat (the edge cups 22 %).
 */
fans.candidates = ((orig) => (ctx: MotifCtx, fixed: RoundParams) => {
  const out = orig(ctx, fixed);
  if ((ctx.engine ?? 0) < 5 || ctx.prev.kind !== 'lace' || 'per' in fixed) return out;
  const every = out.filter((c) => !c.ops.some((o) => o.k === 'skipSp'));
  return every.length ? every : out;
})(fans.candidates.bind(fans));

const picot = anchorMotif({
  id: 'picot', label: 'Picot edging', texture: 'edge', accepts: ['solid', 'lace'],
  blurb: '`(sc, picot, sc)` in each space with chains between — the classic finishing round.',
  params: [
    { key: 'picot', label: 'Picot', values: [3, 4, 5], format: (v) => `ch-${v}` },
    { key: 'fill', label: 'sc each side', values: [1, 2, 3], format: (v) => `${v} sc each side` },
    chDef(0, 5, 'Chains between'),
    perDef('Picots per repeat'),
  ],
  group: (g, _j, len) => {
    const x = num(g.fill);
    if (len === 0) return [st(P('sc'), x), { k: 'picot', n: num(g.picot) }];
    return [st(P('sc'), x), { k: 'picot', n: num(g.picot) }, st(P('sc'), x)];
  },
  chain: (g) => num(g.ch),
  maxSkip: 3,
  idealSkip: 1,
  extraCost: (g) => (num(g.picot) === 3 ? 0 : 0.04) + 0.05 * (num(g.fill) - 1),
});

/** Picot edge on solid fabric: sc in every stitch, a picot (and chains) every few stitches. */
const picotOnSolid = (ctx: MotifCtx, fixed: RoundParams): Candidate[] => {
  const a = stitchCount(ctx.prev.entries);
  const out: Candidate[] = [];
  for (const g of grid(picot.params, fixed, ['picot', 'ch'])) {
    const pers = 'per' in fixed ? [num(fixed.per)] : range(1, a);
    for (const per of pers) {
      if (per < 1 || per > a) continue;
      const seg = spread(a, per);
      const ops: Op[] = [];
      for (const len of seg) {
        ops.push({ k: 'each', s: P('sc'), count: len });
        ops.push({ k: 'picot', n: num(g.picot) });
        if (num(g.ch) > 0) ops.push({ k: 'ch', n: num(g.ch) });
      }
      const avg = a / per;
      out.push({ params: { ...g, fill: 1, per }, ops, cost: 0.05 * Math.abs(avg - 3) + (new Set(seg).size > 1 ? 0.1 : 0) + 0.03 * num(g.ch) });
    }
    // (sc, picot, sc) in one stitch, then skip a stitch or two (fewer stitches than the round below)
    for (const per of range(Math.ceil(a / 4), a)) {
      if ('per' in fixed && num(fixed.per) !== per) continue;
      for (const r of anchorAll(ctx.prev, { m: per, group: () => [st(P('sc')), { k: 'picot', n: num(g.picot) }, st(P('sc'))], chain: num(g.ch), maxSkip: 3 })) out.push({ params: { ...g, fill: 1, per, form: 'group' }, ops: r.ops, cost: 0.15 + r.cost + 0.05 * Math.abs(a / per - 2) });
    }
  }
  return out;
};
/**
 * Engine 4: a picot edge on lace that is mostly stitches (granny corners: long solid sides, one
 * corner space a repeat). Working only into the spaces skips the sides and cups the edge; this works
 * sc in every stitch with picots spaced along each run of stitches (symmetric within the run, so
 * about the middle of each side), and `(x sc, picot, x sc)` in each space.
 */
const picotOnSides = (ctx: MotifCtx, fixed: RoundParams): Candidate[] => {
  const es = ctx.prev.entries, E = es.length;
  const sps = es.map((e, i) => (e.kind === 'sp' ? i : -1)).filter((i) => i >= 0);
  if (!sps.length || es.some((e) => e.kind !== 'st' && e.kind !== 'sp')) return [];
  const a = E - sps.length;
  if (a < 3 * sps.length) return [];
  // position of each stitch in its run (1-based) and the run's length, read cyclically from the space before it
  const pos: number[] = new Array(E).fill(0), run: number[] = new Array(E).fill(0);
  for (const s0 of sps) {
    const ids: number[] = [];
    for (let k = 1; k < E && es[(s0 + k) % E].kind === 'st'; k++) ids.push((s0 + k) % E);
    ids.forEach((i, k) => { pos[i] = k + 1; run[i] = ids.length; });
  }
  const runs = [...new Set(run.filter((r) => r > 0))];
  const out: Candidate[] = [];
  for (const g of grid(picot.params, fixed, ['picot', 'fill'])) {
    const x = num(g.fill);
    for (const gapSt of [2, 3, 4, 5]) {
      // picots after stitch round(i·R/(k+1)), k picots in a run of R: mirror-true when the set is
      let ok = true;
      const after = new Map<number, Set<number>>();
      for (const R of runs) {
        const k = Math.max(0, Math.round(R / gapSt) - 1);
        const ps = new Set(Array.from({ length: k }, (_, i) => Math.round(((i + 1) * R) / (k + 1))));
        if ([...ps].some((p) => p < 1 || p >= R || !ps.has(R - p))) ok = false;
        after.set(R, ps);
      }
      if (!ok) continue;
      const ops: Op[] = [];
      let picots = 0;
      for (let i = 0; i < E; i++) {
        const e = es[i];
        if (e.kind === 'sp') {
          ops.push({ k: 'into', place: { to: 'sp', len: e.len }, items: [st(P('sc'), x), { k: 'picot', n: num(g.picot) }, st(P('sc'), x)] });
          continue;
        }
        const last = ops[ops.length - 1];
        if (last?.k === 'each') last.count++;
        else ops.push({ k: 'each', s: P('sc'), count: 1 });
        if (after.get(run[i])!.has(pos[i])) { ops.push({ k: 'picot', n: num(g.picot) }); picots++; }
      }
      const avg = a / Math.max(1, picots);
      out.push({ params: { ...g, per: picots + sps.length, form: 'sides' }, ops, cost: 0.05 * Math.abs(avg - 3) + 0.04 * Math.abs(x - 2) + (num(g.picot) === 3 ? 0 : 0.04) });
    }
  }
  return out;
};
picot.candidates = ((orig) => (ctx: MotifCtx, fixed: RoundParams) => (ctx.prev.kind === 'solid' ? picotOnSolid(ctx, fixed)
  : (ctx.engine ?? 0) >= 4 && !('per' in fixed) ? [...orig(ctx, fixed), ...picotOnSides(ctx, fixed)] : orig(ctx, fixed)))(picot.candidates.bind(picot));

export const MOTIFS: Record<MotifId, Motif> = {
  centre, solid, accent, filler, spokes, mesh, arches, clusters, puffs, vstitch, shells, petals, fans, picot,
  // the mandala round library (dense, textured rounds; the doily designer does not offer them)
  ...MANDALA_MOTIFS,
  // vintage layers mined from the 1847–1915 corpus (not drawn by the standard sampler)
  ...VINTAGE_MOTIFS,
  // layers worked into earlier rounds, picots and the other side of chains (notation 3.13)
  ...EARLIER_MOTIFS,
  // design elements, round two: picot scallops, loop fringe, shell & loop, long-spoke wheel, mesh into chains, crab edge
  ...ELEMENT_MOTIFS,
  // design elements, round three (corpus batch 5): popcorn ring, raised clusters, turned ridges, graduated points, shell-tier stars
  ...ELEMENT3_MOTIFS,
  // the zone grammar of round ornament (mandala/zones.ts): hubs, petal rings, rays, wedges and wings, trellis, bands, stations, ring rounds, flames
  ...ZONE_MOTIFS,
  // corpus batch 7: the wedge star (and its trade into mesh), the gap round, the pair mesh
  ...BATCH7_MOTIFS,
  // the pineapple panel with a multiplying shell column (round catalogue #1, #2)
  ...PINEAPPLE_MOTIFS,
  ...BATCH8_MOTIFS,
  // round catalogue #4, #5, #6, #9: lily fans, star lattice, insertion columns, gathered spikes
  ...CATALOGUE3_MOTIFS,
  // Corticelli No. 449's open star: stacked spokes, widening wedges (no sampler draws them)
  ...WEDGEWHEEL_MOTIFS,
  // corpus batch 9: the pinwheel, Mee's widening fans, Orr's star into net (no sampler draws them)
  ...BATCH9_MOTIFS,
};
/** The zone layers in the order the designers offer them. */
export const ZONE_ORDER: MotifId[] = ['hub', 'petalring', 'rays', 'wings', 'trellis', 'chequer', 'waveband', 'stations', 'tatring', 'flames'];
export const MOTIF_ORDER: MotifId[] = [
  'centre', 'solid', 'accent', 'spikes', 'spokes', 'mesh', 'arches', 'clusters', 'puffs', 'vstitch', 'shells', 'petals', 'fans', 'filler', 'picot', 'crab',
];

/** Plain info (no functions besides formatters) for the UI. */
export function motifInfo(id: MotifId): MotifInfo {
  const { candidates: _c, span: _s, flatEntries: _f, predict: _p, looseOk: _l, judgeStep: _j, sentence: _t, ...info } = MOTIFS[id];
  return info;
}
