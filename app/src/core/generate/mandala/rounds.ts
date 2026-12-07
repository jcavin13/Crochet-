/**
 * The mandala round library: the rounds the doily motif library does not have. Each is a rule on
 * the same interface model (the previous round's per-repeat targets) and is solved flat by the same
 * solver (generate.ts) — a mandala is a doily with a different surface: dense textured rounds, a
 * colour per round, heavier yarn.
 *
 *   ridge     back-loop ridge round (`sc blo` …) with spread, staggered increases
 *   crunch    alternating heights (`sc, dc` …): the crunch / griddle texture
 *   moss      linen / moss stitch in the round (`sc, ch 1, sk 1`, then `sc in ch-1 sp, ch 1`)
 *   relief    front-post spokes (`fpdc around next st` between plain stitches); on a relief round
 *             each post stitch goes round the post stitch below, so the ribs carry outward
 *   popcorns  a ring of popcorns, bobbles or puffs with spacing chains
 *   scallops  petals in one round: `(sc, hdc, 3 dc, hdc, sc)` or pointed `(dc, tr, picot, tr, dc)`
 *   granny    granny clusters (`3 dc, ch 1`) in the spaces or into stitches, doubled to increase
 *   rim       plain sc edging (crab-free)
 *
 * Rounds reused from the doily library: centre, solid (sc/hdc/dc/tr bands), accent (popcorns set
 * into a solid band), filler (straightening), vstitch and shells (into stitches or spaces),
 * clusters, puffs, spokes, mesh (the breather), fans (shell edging) and picot (edging).
 */
import type { Entry, Height, Item, Loop, Op, ParamValue, RoundParams, Stitch } from '../types';
import {
  P, allowedHeights, anchorMotif, bandCandidates, bandOps, chDef, grid, incRange, mirrored, num, perDef, range, spaceSlots, st, stAxes, stitchCount, symIncs,
  type Candidate, type Motif, type MotifCtx,
} from '../motifkit';

const fmtSt = (v: ParamValue) => String(v);
/** Mean width and height of some stitches in the context's parameter set (0 when unknown). */
function size(ctx: MotifCtx, ts: string[]): [number, number] {
  const ps = ts.map((t) => ctx.params?.stitches[t]).filter(Boolean) as { width: number; height: number }[];
  if (!ps.length) return [0, 0];
  return [ps.reduce((x, p) => x + p.width, 0) / ps.length, ps.reduce((x, p) => x + p.height, 0) / ps.length];
}
const incDef = { key: 'inc', label: 'Increases per repeat', values: range(0, 16), hint: 'spread evenly, staggered round to round' };

/** Which of the plain-stitch slots get an increase: spread, staggered on odd rounds. */
function incAt(a: number, inc: number, stagger: boolean): Set<number> {
  const out = new Set<number>();
  if (inc <= 0 || a <= 0) return out;
  const parts = Math.min(inc, a);
  let pos = 0;
  for (let i = 0; i < parts; i++) {
    const len = Math.ceil(((i + 1) * a) / parts) - Math.ceil((i * a) / parts);
    out.add(pos + (stagger ? Math.floor((len - 1) / 2) : len - 1));
    pos += len;
  }
  return out;
}

/* ------------------------------------------------------------------ ridge */

const ridge: Motif = {
  id: 'ridge', label: 'Back-loop ridge', texture: 'solid', accepts: ['solid'],
  blurb: 'Every stitch in the back loop only: the front loops left behind make a raised ridge line between colour bands.',
  params: [
    { key: 'st', label: 'Stitch', values: ['sc', 'hdc', 'dc'], format: fmtSt },
    incDef,
  ],
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const a = stitchCount(ctx.prev.entries);
    if (ctx.prev.kind !== 'solid' || !a) return out;
    for (const g of grid(this.params, fixed, ['st'])) {
      const h = g.st as Height;
      if (!('st' in fixed) && !allowedHeights(ctx, ['sc', 'hdc', 'dc']).includes(h)) continue;
      const s: Stitch = { t: h, loop: 'blo' };
      for (const inc of 'inc' in fixed ? [num(fixed.inc)] : incRange(ctx, a, ...size(ctx, [h]))) {
        if (inc < 0 || inc > a) continue;
        // engine 4 with mirror axes: every arrangement symmetric about an axis
        for (const at of mirrored(ctx.prev) ? symIncs(a, inc, stAxes(ctx.prev)) : [incAt(a, inc, ctx.index % 2 === 1)]) {
          const ops = bandOps(ctx.prev, (i) => [st(s, at.has(i) ? 2 : 1)], () => []);
          out.push({ params: { st: h, inc }, ops, cost: h === 'sc' ? 0 : h === 'hdc' ? 0.05 : 0.1 });
        }
      }
    }
    return out;
  },
};

/* ------------------------------------------------------------------ crunch */

const crunch: Motif = {
  id: 'crunch', label: 'Crunch texture', texture: 'solid', accepts: ['solid'],
  blurb: 'sc and a taller stitch alternating all round (`sc, dc, sc, dc…`), each sc over a tall stitch and each tall one over an sc — a bumpy, griddle texture.',
  params: [
    { key: 'tall', label: 'Tall stitch', values: ['hdc', 'dc'], format: fmtSt },
    incDef,
  ],
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const a = stitchCount(ctx.prev.entries);
    if (ctx.prev.kind !== 'solid' || !a) return out;
    const first = ctx.prev.entries.find((e) => e.kind === 'st') as Extract<Entry, { kind: 'st' }> | undefined;
    // stack the texture: start with the tall stitch over an sc, with sc over anything taller
    const phase = first && first.type === 'sc' ? 1 : 0;
    for (const g of grid(this.params, fixed, ['tall'])) {
      const tall = g.tall as Height;
      if (!('tall' in fixed) && !allowedHeights(ctx, ['hdc', 'dc']).includes(tall)) continue;
      for (const inc of 'inc' in fixed ? [num(fixed.inc)] : incRange(ctx, a, ...size(ctx, ['sc', tall]))) {
        if (inc < 0 || inc > a) continue;
        const at = incAt(a, inc, ctx.index % 2 === 1);
        let k = phase;
        const ops = bandOps(ctx.prev, (i) => {
          const n = at.has(i) ? 2 : 1;
          const items: Item[] = [];
          for (let q = 0; q < n; q++) items.push(st(P(k++ % 2 === 0 ? 'sc' : tall)));
          return items;
        }, () => []);
        // an odd count per repeat puts two alike side by side where the repeats meet
        const odd = (a + inc) % 2 === 1;
        out.push({ params: { tall, inc }, ops, cost: (odd ? 0.4 : 0) + (tall === 'dc' ? 0 : 0.05) });
      }
    }
    return out;
  },
};

/* ------------------------------------------------------------------ moss */

const moss = anchorMotif({
  id: 'moss', label: 'Moss (linen) stitch', texture: 'solid', accepts: ['solid', 'lace'],
  blurb: '`sc, ch 1, sk 1` on stitches, then `sc in ch-1 sp, ch 1` round after round — a flat, woven-looking texture; `(sc, ch 1) twice` in a space increases.',
  params: [chDef(1, 2, 'Chains between'), perDef('Stitches per repeat', 24)],
  group: () => [st(P('sc'))],
  chain: (g) => num(g.ch),
  double: () => true,
  maxSkip: 1,
  idealSkip: 1,
  extraCost: (g) => (num(g.ch) === 1 ? 0 : 0.3),
});

/* ------------------------------------------------------------------ relief */

const POSTS = ['dc', 'tr'] as const;

/**
 * Front-post ribs: plain stitches with a post stitch every so often. On a round that already has
 * post stitches each new one goes round a post stitch below, so the ribs run outward as raised
 * spokes; otherwise `per` posts per repeat are spread evenly (never first, so the round starts
 * with an ordinary stitch). Increases go into the plain stitches.
 */
const relief: Motif = {
  id: 'relief', label: 'Front-post ribs', texture: 'solid', accepts: ['solid'],
  blurb: '`fpdc around next st` between plain stitches: raised spokes. Worked over another rib round, each post stitch goes round the post stitch below, so the ribs carry outward.',
  params: [
    { key: 'st', label: 'Plain stitch', values: ['sc', 'hdc', 'dc'], format: fmtSt },
    { key: 'post', label: 'Post stitch', values: ['dc', 'tr'], format: (v) => `fp${v}` },
    { key: 'per', label: 'Ribs per repeat', values: [1, 2, 3, 4] },
    incDef,
  ],
  candidates(ctx, fixed) {
    const out: Candidate[] = [];
    const e = ctx.prev.entries;
    const a = stitchCount(e);
    if (ctx.prev.kind !== 'solid' || a < 2) return out;
    const below = e.map((x, i) => (x.kind === 'st' && (x.loop === 'fp' || x.loop === 'bp') ? i : -1)).filter((i) => i >= 0);
    const carry = below.length > 0 && below.every((i) => i > 0);
    const pers = carry ? [below.length] : 'per' in fixed ? [num(fixed.per)] : [1, 2, 3, 4];
    for (const g of grid(this.params, fixed, ['st', 'post'])) {
      const h = g.st as Height;
      const post = g.post as (typeof POSTS)[number];
      if (!('st' in fixed) && !allowedHeights(ctx, ['sc', 'hdc', 'dc']).includes(h)) continue;
      if (!('post' in fixed) && !allowedHeights(ctx, ['dc', 'tr']).includes(post)) continue;
      for (const per of pers) {
        if (per < 1 || 2 * per > a) continue;
        let posts: number[];
        if (carry) posts = below;
        else {
          posts = range(0, per - 1).map((q) => Math.floor(((q + 0.5) * a) / per));
          if (posts[0] === 0 || posts.some((p) => (e[p] as Extract<Entry, { kind: 'st' }>).type === 'puff' || (e[p] as Extract<Entry, { kind: 'st' }>).type === 'popcorn' || (e[p] as Extract<Entry, { kind: 'st' }>).cluster)) continue;
        }
        const isPost = new Set(posts);
        const plain = a - posts.length;
        const ps: Stitch = { t: post, loop: 'fp' };
        const [w0, h0] = size(ctx, [h]);
        const [, hp] = size(ctx, [post]);
        // a post stitch is as wide as a plain one: the window is on the whole round's count
        const window = incRange(ctx, a, w0, (h0 * plain + hp * posts.length) / a).filter((x) => x <= plain);
        for (const inc of 'inc' in fixed ? [num(fixed.inc)] : window.length ? window : range(0, plain)) {
          if (inc < 0 || inc > plain) continue;
          const at = incAt(plain, inc, ctx.index % 2 === 1);
          let k = 0;
          const ops = bandOps(ctx.prev, (i) => {
            if (isPost.has(i)) return [st(ps)];
            return [st(P(h), at.has(k++) ? 2 : 1)];
          }, () => []);
          const cost = (h === 'dc' ? 0 : h === 'hdc' ? 0.05 : 0.15) + (post === 'dc' ? 0 : 0.1) + (carry ? 0 : 0.05 * Math.abs(per - 2));
          out.push({ params: { st: h, post, per, inc }, ops, cost });
        }
      }
    }
    return out;
  },
};

/* ------------------------------------------------------------------ popcorn / bobble ring */

const RING_ST: Record<string, Stitch> = {
  pc: { t: 'pc', legs: 5 },
  bobble: { t: 'cl', base: 'dc', legs: 5 },
  puff: { t: 'puff' },
};
const popcorns = anchorMotif({
  id: 'popcorns', label: 'Popcorn ring', texture: 'solid', accepts: ['solid', 'lace'],
  blurb: '`pc, ch 1` (or bobbles, or puffs) all round: a ring of round bumps with spacing chains, worked into stitches or spaces.',
  params: [
    { key: 'kind', label: 'Bump', values: ['pc', 'bobble', 'puff'], format: (v) => ({ pc: 'popcorns', bobble: 'bobbles', puff: 'puffs' }[String(v)] ?? String(v)) },
    chDef(1, 3, 'Chains between'),
    perDef('Bumps per repeat', 16),
  ],
  group: (g) => [st(RING_ST[String(g.kind)] ?? RING_ST.pc)],
  chain: (g) => num(g.ch),
  double: () => true,
  maxSkip: 2,
  idealSkip: 1,
  extraCost: (g) => 0.1 * (num(g.ch) - 1) + (g.kind === 'pc' ? 0 : 0.03),
});

/* ------------------------------------------------------------------ petal scallops */

/** One petal's items. Round: graduated `(sc, hdc, k dc, hdc, sc)`; pointed: `(…, tr, picot, tr, …)`. */
export function petalItems(form: string, size: number): Item[] | null {
  if (form === 'pointed') {
    if (size === 4) return [st(P('dc')), st(P('tr')), { k: 'picot', n: 3 }, st(P('tr')), st(P('dc'))];
    if (size === 6) return [st(P('hdc')), st(P('dc')), st(P('tr')), { k: 'picot', n: 3 }, st(P('tr')), st(P('dc')), st(P('hdc'))];
    if (size === 8) return [st(P('sc')), st(P('hdc')), st(P('dc')), st(P('tr')), { k: 'picot', n: 3 }, st(P('tr')), st(P('dc')), st(P('hdc')), st(P('sc'))];
    return null;
  }
  if (size < 5) return null;
  if (size <= 6) return [st(P('hdc')), st(P('dc'), size - 2), st(P('hdc'))];
  return [st(P('sc')), st(P('hdc')), st(P('dc'), size - 4), st(P('hdc')), st(P('sc'))];
}

const scallops = anchorMotif({
  id: 'scallops', label: 'Petal scallops', texture: 'solid', accepts: ['solid', 'lace'],
  blurb: 'Petals made in one round: `(sc, hdc, 3 dc, hdc, sc)` in one stitch with an sc between petals, or pointed `(dc, tr, picot, tr, dc)`; in a space each.',
  params: [
    { key: 'form', label: 'Petal', values: ['round', 'pointed'], format: (v) => (v === 'pointed' ? 'pointed (tr + picot)' : 'rounded (graduated)') },
    { key: 'size', label: 'Stitches per petal', values: [4, 5, 6, 7, 8, 9], format: (v) => `${v} sts` },
    chDef(0, 1, 'Chains between'),
    perDef('Petals per repeat', 8),
  ],
  // on stitches: petal, sc, petal, sc… (two anchors per petal); in spaces: one petal per space
  group: (g, j, len) => (len === 0 && j % 2 === 1 ? [st(P('sc'))] : petalItems(String(g.form), num(g.size)) ?? []),
  chain: (g) => num(g.ch),
  stride: () => 2,
  maxSkip: 3,
  valid: (g) => petalItems(String(g.form), num(g.size)) !== null,
  extraCost: (g) => 0.03 * Math.abs(num(g.size) - (g.form === 'pointed' ? 6 : 7)) + 0.1 * num(g.ch),
});
// in spaces every anchor is a petal (no sc between): the stride is 1 there
scallops.candidates = ((orig) => (ctx: MotifCtx, fixed: RoundParams) => {
  if (ctx.prev.kind !== 'lace') return orig(ctx, fixed);
  const out: Candidate[] = [];
  const p = spaceSlots(ctx.prev.entries).slots.length;
  for (const c of lacePetals(ctx, fixed, p)) out.push(c);
  return out;
})(scallops.candidates.bind(scallops));

function lacePetals(ctx: MotifCtx, fixed: RoundParams, p: number): Candidate[] {
  const out: Candidate[] = [];
  for (const g of grid(scallops.params, fixed, ['form', 'size', 'ch'])) {
    const items = petalItems(String(g.form), num(g.size));
    if (!items) continue;
    for (const m of 'per' in fixed ? [num(fixed.per)] : [p, 2 * p]) {
      if (m !== p && m !== 2 * p) continue;
      const ops: Op[] = [];
      const { slots, trailing } = spaceSlots(ctx.prev.entries);
      slots.forEach((s) => {
        for (let t = 0; t < m / p; t++) {
          ops.push({ k: 'into', place: t === 0 ? { to: 'sp', len: s.len } : { to: 'same' }, items });
          if (num(g.ch) > 0) ops.push({ k: 'ch', n: num(g.ch) });
        }
      });
      if (trailing > 0 && ops[ops.length - 1].k !== 'ch') ops.push({ k: 'skipSt', n: trailing });
      out.push({ params: { ...g, per: m }, ops, cost: (m === p ? 0 : 0.2) + 0.03 * Math.abs(num(g.size) - 7) + 0.1 * num(g.ch) });
    }
  }
  return out;
}

/* ------------------------------------------------------------------ granny clusters */

const granny = anchorMotif({
  id: 'granny', label: 'Granny clusters', texture: 'solid', accepts: ['solid', 'lace'],
  blurb: '`3 dc, ch 1` groups in the spaces (or into every few stitches): the granny round; two groups in one space increase.',
  params: [
    { key: 'size', label: 'dc per group', values: [2, 3, 4], format: (v) => `${v} dc` },
    chDef(0, 2, 'Chains between'),
    perDef('Groups per repeat', 16),
  ],
  group: (g) => [st(P('dc'), num(g.size))],
  chain: (g) => num(g.ch),
  double: (g) => num(g.ch) > 0,
  maxSkip: 3,
  idealSkip: 2,
  extraCost: (g) => 0.05 * Math.abs(num(g.ch) - 1) + 0.05 * Math.abs(num(g.size) - 3),
});

/* ------------------------------------------------------------------ rim */

const rim: Motif = {
  id: 'rim', label: 'Plain sc edging', texture: 'edge', accepts: ['solid', 'lace'],
  blurb: 'A last round of sc (with the increases spread, or packed into the spaces): a clean, firm edge.',
  params: [
    { key: 'st', label: 'Stitch', values: ['sc'], format: fmtSt },
    { ...incDef, hint: 'on solid fabric' },
    { key: 'fill', label: 'Stitches per chain', values: [0.5, 0.6, 0.75, 0.9, 1, 1.25, 1.5, 1.75, 2, 2.5, 3], hint: 'over chain spaces', format: (v) => `${v}×` },
  ],
  candidates(ctx, fixed) { return bandCandidates(this, { ...ctx, heights: ['sc'] }, { ...fixed, st: 'sc' }, ['sc']); },
};

export const MANDALA_MOTIFS = { ridge, crunch, moss, relief, popcorns, scallops, granny, rim };

/** Loops a stitch is worked in, for plain words. */
export const LOOP_WORD: Record<Loop, string> = { fp: 'front post', bp: 'back post', blo: 'back loop' };
