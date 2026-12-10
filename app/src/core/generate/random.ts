/**
 * "Surprise me": a seeded sampler over a small Markov grammar of round motifs
 *
 *   centre → (spokes | mesh | solid | clusters | …) → body motifs → edging (picot | fans [+ picot])
 *
 * Transition weights are tilted by the lacy↔solid slider. Some motifs get a "character" parameter
 * pinned (shell form, cluster height, picot size…) so designs differ in look, not only in counts;
 * everything else is left to the flatness solver. With a diameter constraint the sampler draws up
 * to 24 designs from the same seeded stream and keeps the first that fits (or the closest).
 * Deterministic: the same seed and constraints always give the same spec.
 */
import { paramSetById, paramsFile, type ParamSet } from '../params';
import { generateDoily, planDoily, plansMade, realMissesOf } from './generate';
import type { DoilySpec, Height, MotifId, RoundParams, RoundSpec, ShapeTarget } from './types';
import { MOTIFS } from './motifs';
import { composeVintage, composeZones, type Growth } from './mandala/grammar';
import { cutToSize } from './size';

/** mulberry32: small, fast, good enough for design sampling. */
export function prng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export interface RandomConstraints {
  /** Fixed symmetry, or a [min, max] range to sample from (default [5, 16]). */
  symmetry?: number | [number, number];
  /** Total rounds [min, max] (default [6, 10]). */
  rounds?: [number, number];
  /** Wanted finished diameter in cm [min, max] (needs `params`). */
  diameterCm?: [number, number];
  /** 0 solid … 1 lacy (default 0.6). */
  lacy?: number;
  heights?: Height[];
  target?: ShapeTarget;
  terms?: 'US' | 'UK';
  /** Parameter set used to check flatness and the diameter constraint (default: the default set). */
  params?: ParamSet;
  /**
   * Sampler version. 1 (default): the original grammar, kept so every saved seed gives the same
   * design. 2: the grammar also draws the design elements of round two (long-spoke wheels, shell &
   * loop fans, mesh into the chains) and finishes with picot scallops, a loop fringe or a crab edge.
   * 3: version 2 plus round three's elements (popcorn rings, raised clusters, turned ridges,
   * shell-tier star points) and graduated points as an edge. Versions 1 and 2 are unchanged.
   * 4: the zone grammar of round ornament (mandala/grammar.ts): hub, petal rings, open and solid
   * zones alternating and graded, one count change by ×2 or ×1.5, an edge. Versions 1–3 unchanged.
   */
  version?: 1 | 2 | 3 | 4 | 5 | 6 | 7;
  /**
   * Version 7: the finished diameter wanted, cm. The design is cut where its planned radius, with the
   * tail and edge, lands closest to it (size.ts). Absent: the layer count decides, as before.
   */
  sizeCm?: number;
  /** Version 4: false = rotation only (leaning zones allowed); default drawn (mostly mirrored). */
  mirror?: boolean;
  /**
   * Version 5: the growth style. 'vintage' (docs/design_principles.md P1, P2): the count held, the
   * chains lengthening, one late ×3 – ×6 re-cut onto a solid band before a fine net; 'double': the
   * zone grammar of version 4 (one ×2 or ×1.5 step). Absent: drawn, vintage growth about two times in
   * three. Version 5 designs use engine 5 (sc-heavy covering ratios) and odd orders 7, 11, 15 too.
   */
  growth?: Growth;
}

type W = Partial<Record<MotifId, number>>;
export const GRAMMAR: Record<MotifId, W> = {
  centre: { solid: 2, spokes: 3, mesh: 2, clusters: 1.5, puffs: 1, vstitch: 1, accent: 0.7 },
  solid: { solid: 1.5, accent: 1.2, spokes: 2, mesh: 2, clusters: 1, puffs: 1, shells: 1, vstitch: 1 },
  accent: { solid: 2, spokes: 1.5, mesh: 1.5, clusters: 0.5 },
  spokes: { shells: 3, vstitch: 2, mesh: 2, clusters: 1, puffs: 1, solid: 1 },
  mesh: { arches: 2, shells: 3, petals: 1.5, vstitch: 1.5, clusters: 1, puffs: 1, mesh: 1, fans: 0.5 },
  arches: { arches: 1, shells: 2.5, petals: 1.5, mesh: 1, vstitch: 1, fans: 0.5 },
  clusters: { mesh: 2.5, shells: 1.5, petals: 1, vstitch: 1, spokes: 1 },
  puffs: { mesh: 2, shells: 1.5, vstitch: 1, filler: 1 },
  vstitch: { shells: 2.5, vstitch: 1, mesh: 2, puffs: 1, clusters: 1 },
  shells: { mesh: 3, vstitch: 1.5, shells: 1, arches: 0.5, petals: 1, fans: 0.5, filler: 0.7 },
  petals: { mesh: 3, arches: 1.5, shells: 1, vstitch: 1 },
  fans: { mesh: 2, solid: 1, filler: 0.5, spokes: 1 },
  filler: { mesh: 2, spokes: 1.5, shells: 1, solid: 1, accent: 1 },
  picot: { mesh: 1 },
  // mandala rounds: the doily sampler never draws them (mandala/random.ts has its own grammar)
  ridge: {}, crunch: {}, moss: {}, relief: {}, popcorns: {}, scallops: {}, granny: {}, rim: {},
  // vintage layers: drawn only by the vintage sampler (core/mine/vintage.ts)
  covered: {}, net: {}, wedges: {}, widen: {}, picotloops: {}, trefoil: {}, points: {}, gathered: {}, webarches: {}, pointmesh: {},
  leaves: {}, rose: {}, picotjoin: {}, spikes: {},
  picotarch: {}, fringe: {}, shellloop: {}, wheel: {}, chainmesh: {}, crab: {},
  bumps: {}, raised: {}, ridges: {}, gradpoints: {}, startier: {}, corners: {},
  // zone grammar: drawn only by the zone samplers (version 4 here, version 2 of the mandala sampler)
  hub: {}, petalring: {}, rays: {}, wings: {}, trellis: {}, chequer: {}, waveband: {}, stations: {}, tatring: {}, flames: {},
  // corpus batch 7: drawn by no sampler yet
  wedgestar: {}, gaps: {}, gapshells: {}, pairmesh: {}, pineapple: {}, exchange: {}, crownpoint: {},
  // Corticelli No. 449 (vintage/wedgewheel.ts): drawn by no sampler (the reconstruction and the layer list only)
  stackspokes: {}, wedgefan: {},
  // corpus batch 9 (vintage/batch9.ts): drawn by no sampler (the reconstruction only)
  pinwheel: {}, widefan: {}, meshstar: {},
  // round catalogue, designers round 3: drawn by the newer samplers' feature tier only (grammar.ts)
  lily: {}, starlattice: {}, insertion: {}, spikegather: {},
};

/** Version 2 of the grammar: the round-two design elements, added to the version 1 weights. */
const GRAMMAR_V2_EXTRA: Partial<Record<MotifId, W>> = {
  centre: { wheel: 0.8 },
  solid: { wheel: 1.2, shellloop: 0.6 },
  accent: { wheel: 0.6 },
  spokes: { shellloop: 1.2 },
  mesh: { shellloop: 1.2, chainmesh: 1 },
  arches: { chainmesh: 0.8, shellloop: 0.8 },
  shells: { chainmesh: 0.4 },
  wheel: { mesh: 2, shells: 1.5, shellloop: 1, solid: 1 },
  shellloop: { mesh: 3, arches: 1 },
  chainmesh: { mesh: 2, shells: 1.5, arches: 1, vstitch: 1 },
};
export const GRAMMAR_V2: Record<MotifId, W> = Object.fromEntries(
  (Object.keys(GRAMMAR) as MotifId[]).map((k) => [k, { ...GRAMMAR[k], ...(GRAMMAR_V2_EXTRA[k] ?? {}) }]),
) as Record<MotifId, W>;

/** Version 3: round three's elements (corpus batch 5), added to the version 2 weights. */
const GRAMMAR_V3_EXTRA: Partial<Record<MotifId, W>> = {
  centre: { bumps: 0.6, ridges: 0.5 },
  solid: { bumps: 1, raised: 0.8, ridges: 0.8 },
  accent: { ridges: 0.5, raised: 0.5 },
  mesh: { startier: 0.8, bumps: 0.6 },
  arches: { startier: 0.8 },
  spokes: { bumps: 0.8 },
  bumps: { mesh: 2, solid: 1.5, shells: 1, vstitch: 1 },
  raised: { solid: 1.5, mesh: 2, spokes: 1 },
  ridges: { solid: 1, raised: 0.6, mesh: 2, spokes: 1.5 },
  startier: { mesh: 2, arches: 1 },
};
export const GRAMMAR_V3: Record<MotifId, W> = Object.fromEntries(
  (Object.keys(GRAMMAR_V2) as MotifId[]).map((k) => [k, { ...GRAMMAR_V2[k], ...(GRAMMAR_V3_EXTRA[k] ?? {}) }]),
) as Record<MotifId, W>;

function pick<T extends string>(rnd: () => number, w: Partial<Record<T, number>>): T {
  const entries = Object.entries(w).filter(([, v]) => (v as number) > 0) as [T, number][];
  const total = entries.reduce((a, [, v]) => a + v, 0);
  let x = rnd() * total;
  for (const [k, v] of entries) { x -= v; if (x <= 0) return k; }
  return entries[entries.length - 1][0];
}
const int = (rnd: () => number, lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));

/** Pinned "character" params that change the look of a motif. */
function character(rnd: () => number, m: MotifId, heights: Height[]): RoundParams | undefined {
  const tall = heights.includes('tr');
  switch (m) {
    case 'centre': return rnd() < 0.3 ? { style: 'spoked' } : undefined;
    case 'shells': return rnd() < 0.4 ? { alt: 1 } : rnd() < 0.5 ? { alt: 0 } : undefined;
    case 'clusters': return tall && rnd() < 0.4 ? { base: 'tr' } : undefined;
    case 'petals': return tall && rnd() < 0.6 ? { base: 'tr' } : { base: 'dc' };
    case 'fans': return { form: rnd() < 0.5 ? 'scallop' : 'shell' };
    case 'picot': return rnd() < 0.3 ? { picot: 4 } : undefined;
    case 'puffs': return rnd() < 0.4 ? { pair: 2 } : undefined;
    case 'accent': return { kind: (['pc', 'puff', 'bobble'] as const)[int(rnd, 0, 2)] };
    // version 2 only (the version 1 grammar never draws them)
    case 'wheel': return { st: (['tr', 'dtr', 'trtr'] as const)[int(rnd, tall ? 0 : 1, 2)], cover: rnd() < 0.5 ? 1 : 0 };
    case 'shellloop': return { crown: rnd() < 0.5 ? 1 : 0 };
    case 'picotarch': return rnd() < 0.5 ? { picots: 3 } : undefined;
    // version 3 only
    case 'bumps': return { kind: (['pc', 'bobble', 'puff'] as const)[int(rnd, 0, 2)] };
    case 'ridges': return rnd() < 0.3 ? { loop: 'both' } : undefined;
    case 'raised': return rnd() < 0.4 ? { tiers: 2 } : undefined;
    default: return undefined;
  }
}

function sampleOnce(rnd: () => number, c: RandomConstraints): DoilySpec {
  const lacy = c.lacy ?? 0.6;
  const heights = c.heights?.length ? c.heights : (['sc', 'hdc', 'dc', 'tr'] as Height[]);
  let n: number;
  if (typeof c.symmetry === 'number') n = c.symmetry;
  else {
    const [lo, hi] = c.symmetry ?? [5, 16];
    const common = [6, 8, 10, 12, 16].filter((x) => x >= lo && x <= hi);
    n = common.length && rnd() < 0.6 ? common[int(rnd, 0, common.length - 1)] : int(rnd, lo, hi);
  }
  const [rLo, rHi] = c.rounds ?? [6, 10];
  const R = Math.max(2, int(rnd, Math.max(2, rLo), Math.max(rLo, rHi)));
  const tilt = (w: W): W => {
    const out: W = {};
    for (const [k, v] of Object.entries(w) as [MotifId, number][]) {
      const t = MOTIFS[k].texture;
      out[k] = v * (t === 'lacy' ? 0.25 + 1.5 * lacy : t === 'solid' ? 0.25 + 1.5 * (1 - lacy) : 1);
    }
    return out;
  };
  const seq: MotifId[] = ['centre'];
  // edging: picot, fans, or fans then picot
  const v2 = c.version === 2, v3 = c.version === 3;
  const edge: MotifId[] = R >= 5 && rnd() < 0.35 ? ['fans', 'picot']
    : v3 ? [pick<MotifId>(rnd, { picot: 0.35, fans: 0.15, picotarch: 0.15, fringe: 0.1, crab: 0.1, gradpoints: 0.15 })]
    : v2 ? [pick<MotifId>(rnd, { picot: 0.4, fans: 0.2, picotarch: 0.2, fringe: 0.1, crab: 0.1 })]
    : rnd() < 0.65 ? ['picot'] : ['fans'];
  const grammar = v3 ? GRAMMAR_V3 : v2 ? GRAMMAR_V2 : GRAMMAR;
  while (seq.length < R - edge.length) {
    const prev = seq[seq.length - 1];
    const w = tilt({ ...grammar[prev] });
    if (seq.length >= 2 && seq[seq.length - 2] === prev) delete w[prev]; // no motif three times running
    seq.push(pick(rnd, w));
  }
  seq.push(...edge.slice(0, Math.max(0, R - seq.length)));
  const rounds: RoundSpec[] = seq.map((m) => {
    const params = character(rnd, m, heights);
    return params ? { motif: m, prefer: params } : { motif: m };
  });
  return {
    symmetry: n, rounds, seed: undefined, terms: c.terms ?? 'US', target: c.target ?? { shape: 'flat' },
    style: { lacy, heights },
  };
}

/** Version 4: the zone grammar, cut at a zone boundary near the wanted number of layers. */
function sampleZones(rnd: () => number, c: RandomConstraints): DoilySpec {
  const lacy = c.lacy ?? 0.6;
  const heights = c.heights?.length ? c.heights : (['sc', 'hdc', 'dc', 'tr'] as Height[]);
  let n: number;
  if (typeof c.symmetry === 'number') n = c.symmetry;
  else {
    const [lo, hi] = c.symmetry ?? [4, 16];
    const common = [4, 5, 6, 8, 10, 12].filter((x) => x >= lo && x <= hi);
    n = common.length ? common[int(rnd, 0, common.length - 1)] : int(rnd, lo, hi);
  }
  const mirror = c.mirror ?? rnd() < 0.75;
  const { blocks, edge } = composeZones(rnd, { n, mirror, mode: 'doily', accent: false });
  // zones are several rounds each: the layer count asked for, plus a few
  const [rLo, rHi] = c.rounds ?? [6, 10];
  const want = int(rnd, Math.max(4, rLo), Math.max(rLo, rHi)) + 2;
  const rounds: RoundSpec[] = [];
  for (const b of blocks) { if (rounds.length + edge.length >= want) break; rounds.push(...b); }
  rounds.push(...edge);
  return {
    symmetry: n, rounds, seed: undefined, terms: c.terms ?? 'US', target: c.target ?? { shape: 'flat' },
    style: { lacy, heights }, mirror, engine: 2,   // as on main: saved seeds keep their text; mirror tracking (engine 4) is only in the newer versions
  };
}

/** Orders "let the seed choose" draws in version 5 (P16: odd orders as freely as even ones). */
export const V5_ORDERS = [4, 5, 6, 7, 8, 8, 10, 11, 12, 15] as const;

/**
 * Version 5: vintage growth (drawn often) or the zone grammar's doubling, on engine 5. Vintage growth
 * keeps the count of the centre through the body (blocks taken until the layer count is reached),
 * then the late re-cut and its fine net, then the edge; dc is the tallest stitch.
 */
function sampleV5(rnd: () => number, c: RandomConstraints, catalogue3 = false): DoilySpec {
  const lacy = c.lacy ?? 0.6;
  let n: number;
  if (typeof c.symmetry === 'number') n = c.symmetry;
  else {
    const [lo, hi] = c.symmetry ?? [4, 16];
    const common = V5_ORDERS.filter((x) => x >= lo && x <= hi);
    n = common.length ? common[int(rnd, 0, common.length - 1)] : int(rnd, lo, hi);
  }
  const mirror = c.mirror ?? rnd() < 0.75;
  const growth: Growth = c.growth ?? (rnd() < 0.65 ? 'vintage' : 'double');
  const [rLo, rHi] = c.rounds ?? [6, 10];
  const want = int(rnd, Math.max(4, rLo), Math.max(rLo, rHi)) + 2;
  const rounds: RoundSpec[] = [];
  if (growth === 'vintage') {
    const heights = (c.heights?.length ? c.heights : (['sc', 'hdc', 'dc', 'tr'] as Height[])).filter((h) => h !== 'tr');
    const { blocks, tail, edge } = composeVintage(rnd, { n, mirror, mode: 'doily', accent: false, ...(catalogue3 ? { catalogue3 } : {}) });
    for (const b of blocks) { if (rounds.length + tail.length + edge.length >= want) break; rounds.push(...b); }
    rounds.push(...tail, ...edge);
    return {
      symmetry: n, rounds, seed: undefined, terms: c.terms ?? 'US', target: c.target ?? { shape: 'flat' },
      style: { lacy, heights: heights.length ? heights : ['sc', 'dc'] }, mirror, engine: 5,
    };
  }
  const heights = c.heights?.length ? c.heights : (['sc', 'hdc', 'dc', 'tr'] as Height[]);
  const { blocks, edge } = composeZones(rnd, { n, mirror, mode: 'doily', accent: false });
  for (const b of blocks) { if (rounds.length + edge.length >= want) break; rounds.push(...b); }
  rounds.push(...edge);
  return {
    symmetry: n, rounds, seed: undefined, terms: c.terms ?? 'US', target: c.target ?? { shape: 'flat' },
    style: { lacy, heights }, mirror, engine: 5,
  };
}

/** Default parameter set for the sampler's own checks when none is given. */
const DEFAULT_PARAMS = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];

/**
 * A plausible random design for `seed` under the constraints. The sampler draws from the grammar
 * and keeps the first design whose planned rounds all hit their aim (flat, or the ruffle/bowl
 * target) and whose diameter fits; after 24 draws it keeps the best one seen. `raw: true` returns
 * the first draw unfiltered (used by the tests to measure the solver on its own).
 */
export function randomSpec(seed: number, constraints: RandomConstraints = {}, opts: { raw?: boolean } = {}): DoilySpec {
  if (constraints.version === 7) return randomSpecV7(seed, constraints, opts);
  if (constraints.version === 6) return randomSpecV6(seed, constraints, opts);
  const rnd = prng(seed);
  const params = constraints.params ?? DEFAULT_PARAMS;
  const want = constraints.diameterCm;
  let best: { spec: DoilySpec; bad: number; miss: number } | null = null;
  const v4 = constraints.version === 4, v5 = constraints.version === 5;
  const start = plansMade();
  // version 5: draws set aside unsearched (their first plan missed more than HOPELESS rounds)
  const later: { spec: DoilySpec; q: number }[] = [];
  for (let attempt = 0; attempt < (opts.raw ? 1 : v5 ? 4 : v4 ? 6 : 24); attempt++) {
    // version 5: no further draw for size alone once a flat draw is in hand and this sample has cost SAMPLE_PLANS plans ("Surprise me" on a phone)
    if (v5 && best && best.bad === 0 && plansMade() - start >= SAMPLE_PLANS) break;
    const spec = v5 ? sampleV5(rnd, constraints) : v4 ? sampleZones(rnd, constraints) : sampleOnce(rnd, constraints);
    spec.seed = seed;
    if (opts.raw) return spec;
    const misses = (pl: ReturnType<typeof planDoily>) => pl.planned.filter((p) => p.pred.cls !== (p.aim === 'cup' ? 'cup' : p.aim)).length;
    // version 5: a draw whose first plan misses more than two rounds is judged by that plan (the
    // search mends one or two misses; a full search of a hopeless draw only costs time)
    const quick = v5 ? planDoily(spec, params, { backtrack: false }) : null;
    if (quick && misses(quick) > HOPELESS) { later.push({ spec, q: misses(quick) }); if (!best) best = { spec, bad: misses(quick), miss: Infinity }; continue; }
    const plan = planDoily(spec, params);
    const bad = misses(plan);
    const last = plan.planned[plan.planned.length - 1];
    const cm = last ? (2 * last.pred.r) / 10 : 0;
    const miss = !want ? 0 : cm < want[0] ? want[0] - cm : cm > want[1] ? cm - want[1] : 0;
    if (!best || bad < best.bad || (bad === best.bad && miss < best.miss)) best = { spec, bad, miss };
    if (bad === 0 && miss === 0) break;
  }
  // flatness first: when no searched draw came out flat, search the set-aside ones too (fewest first
  // misses first) until one does
  if (best && best.bad > 0) {
    for (const { spec } of later.sort((a, b) => a.q - b.q)) {
      if (plansMade() - start >= RESCUE_PLANS) break;
      const plan = planDoily(spec, params);
      const bad = plan.planned.filter((p) => p.pred.cls !== (p.aim === 'cup' ? 'cup' : p.aim)).length;
      const last = plan.planned[plan.planned.length - 1];
      const cm = last ? (2 * last.pred.r) / 10 : 0;
      const miss = !want ? 0 : cm < want[0] ? want[0] - cm : cm > want[1] ? cm - want[1] : 0;
      if (bad < best.bad || (bad === best.bad && miss < best.miss)) best = { spec, bad, miss };
      if (bad === 0) break;
    }
  }
  return best!.spec;
}

/**
 * Version 6 (docs/issues.md G6, G7): the draws of version 5 on engine 6 (the symmetry declared is the
 * symmetry the stitches have), judged by the real check of the finished pattern, not by the plan's
 * prediction alone. Draws are taken in turn — a draw whose first plan misses more than HOPELESS rounds
 * is set aside — until one is flat round by round by `analyzeFlatness` and keeps the order it was
 * drawn with; within the plan budget the closest to the size wins among those. When no draw is flat
 * in the budget, the set-aside draws are searched, then the draw with fewest unflat rounds is kept.
 */
function randomSpecV6(seed: number, c: RandomConstraints, opts: { raw?: boolean }): DoilySpec {
  const rnd = prng((seed * 2654435761 + 61) >>> 0);
  const params = c.params ?? DEFAULT_PARAMS;
  const want = c.diameterCm;
  const start = plansMade();
  const draw = () => { const s = { ...sampleV5(rnd, { ...c, version: 5 }, true), engine: 6 as const }; s.seed = seed; return s; };
  if (opts.raw) return draw();
  const judge = (spec: DoilySpec) => {
    const r = generateDoily(spec, params);
    const bad = r.rounds.filter((x) => x.class !== (x.aim === 'cup' ? 'cup' : x.aim) && x.class !== 'n/a').length + (r.diagnostics.length ? 10 : 0);
    const cm = r.stats.diameterMm / 10;
    const miss = !want ? 0 : cm < want[0] ? want[0] - cm : cm > want[1] ? cm - want[1] : 0;
    // the order drawn: a design whose stitches repeat fewer times round than drawn is a defect, not a choice
    const order = /^[CD](\d+)/.exec(r.text.match(/^symmetry: (.*)$/m)?.[1] ?? '')?.[1];
    const lower = order !== undefined && Number(order) % spec.symmetry !== 0 ? 5 : 0;
    return { spec, bad: bad + lower, miss };
  };
  let best: { spec: DoilySpec; bad: number; miss: number } | null = null;
  const later: { spec: DoilySpec; q: number }[] = [];
  const misses = (pl: ReturnType<typeof planDoily>) => pl.planned.filter((p) => p.pred.cls !== (p.aim === 'cup' ? 'cup' : p.aim)).length;
  for (let attempt = 0; attempt < V6_DRAWS; attempt++) {
    if (best && best.bad === 0 && (best.miss === 0 || plansMade() - start >= SAMPLE_PLANS)) break;
    if (plansMade() - start >= RESCUE_PLANS) break;
    const spec = draw();
    const quick = planDoily(spec, params, { backtrack: false });
    if (misses(quick) > HOPELESS) { later.push({ spec, q: misses(quick) }); continue; }
    const j = judge(spec);
    if (!best || j.bad < best.bad || (j.bad === best.bad && j.miss < best.miss)) best = j;
  }
  if (!best || best.bad > 0) {
    for (const { spec } of later.sort((a, b) => a.q - b.q)) {
      if (best && plansMade() - start >= RESCUE_PLANS) break;
      const j = judge(spec);
      if (!best || j.bad < best.bad || (j.bad === best.bad && j.miss < best.miss)) best = j;
      if (best.bad === 0) break;
    }
  }
  return best!.spec;
}
/** Version 6: the most draws one sample takes. */
const V6_DRAWS = 8;

/**
 * Version 7 (generators v7, docs/generators_v7_plan.md): the compositions of version 6 on engine 7.
 *
 * - The mirror is chosen once per seed (three in four ask for one), not per draw, so the share of
 *   designs that are mirror-symmetric is what the seed asked for, as far as the stitches allow.
 * - With a size asked, each draw is cut where its finished radius lands closest to it (size.ts).
 * - Every draw is judged by the displayed flatness rule (v0.4.4) on its compiled pattern, then by
 *   size (within 10 %), then by whether it kept the mirror it asked for, then by how close it lands.
 *   A draw that keeps its mirror, lies flat and fits ends the search.
 */
function randomSpecV7(seed: number, c: RandomConstraints, opts: { raw?: boolean }): DoilySpec {
  const rnd = prng((seed * 2654435761 + 71) >>> 0);
  const params = c.params ?? DEFAULT_PARAMS;
  const target = c.sizeCm && c.sizeCm > 0 ? c.sizeCm : undefined;
  const mirror = c.mirror ?? rnd() < 0.75;
  const start = plansMade();
  const draw = (): DoilySpec => {
    const spec = { ...sampleV7(rnd, { ...c, mirror }, params, target), engine: 7 as const };
    spec.seed = seed;
    return spec;
  };
  if (opts.raw) return draw();
  return judgeDraws(draw, (spec) => {
    const r = generateDoily(spec, params);
    return { bad: badOf(r), cm: r.stats.diameterMm / 10, text: r.text, spec };
  }, { target, mirror, start, symmetry: (s) => s.symmetry, quick: (s) => realMissesOf(s, params, planDoily(s, params, { backtrack: false })).length });
}

/** A judged draw (version 7 doily, version 5 mandala). */
export interface Judged<S> { spec: S; bad: number; cm: number; text: string }
/** Rounds off their aim (as the generator reports them), 10 for a pattern with diagnostics, 5 for a lower order than drawn. */
export function badOf(r: { rounds: { class: string; aim: string }[]; diagnostics: unknown[] }): number {
  return r.rounds.filter((x) => x.class !== (x.aim === 'cup' ? 'cup' : x.aim) && x.class !== 'n/a').length + (r.diagnostics.length ? 10 : 0);
}

/**
 * The draw loop of the v7 samplers: draws in turn (a draw whose quick plan misses more than HOPELESS
 * rounds as the real check reads it is set aside), each judged; the best by (unflat rounds, outside
 * ±10 % of the size, lost its mirror, distance to the size) is kept. Stops at a draw that is flat, fits
 * and keeps its mirror; at one that is flat and fits once the sample has cost SAMPLE_PLANS plans; or
 * when RESCUE_PLANS are spent. When no judged draw is flat, the set-aside ones are judged too.
 */
export function judgeDraws<S>(draw: () => S, judge: (s: S) => Judged<S>, o: { target?: number; mirror: boolean; start: number; symmetry: (s: S) => number; quick?: (s: S) => number; draws?: number }): S {
  const key = (j: Judged<S>) => {
    const order = /^[CD](\d+)/.exec(j.text.match(/^symmetry: (.*)$/m)?.[1] ?? '')?.[1];
    const lower = order !== undefined && Number(order) % o.symmetry(j.spec) !== 0 ? 5 : 0;
    const lost = o.mirror && /^symmetry: C/m.test(j.text) ? 1 : 0;
    const miss = o.target ? Math.abs(j.cm - o.target) / o.target : 0;
    return [j.bad + lower, miss > 0.1 ? 1 : 0, lost, miss];
  };
  const less = (a: number[], b: number[]) => { for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return a[i] < b[i]; return false; };
  let best: { s: S; k: number[] } | null = null;
  const take = (s: S) => { const k = key(judge(s)); if (!best || less(k, best.k)) best = { s, k }; };
  const spent = () => plansMade() - o.start;
  const later: { s: S; q: number }[] = [];
  for (let attempt = 0; attempt < (o.draws ?? 8); attempt++) {
    if (best) {
      const b = best as { k: number[] };
      // flat, fits and keeps its mirror: done; flat and fits: done once the sample has cost SAMPLE_PLANS
      if (b.k[0] === 0 && b.k[1] === 0 && (b.k[2] === 0 || spent() >= SAMPLE_PLANS)) break;
      if (spent() >= RESCUE_PLANS) break;
    }
    const s = draw();
    // a draw whose quick plan misses more than HOPELESS rounds is set aside (the search mends one or two)
    const q = o.quick ? o.quick(s) : 0;
    if (q > HOPELESS) { later.push({ s, q }); continue; }
    take(s);
  }
  if (!best || (best as { k: number[] }).k[0] > 0) {
    for (const { s } of later.sort((a, b) => a.q - b.q)) {
      if (best && spent() >= RESCUE_PLANS) break;
      take(s);
      if ((best as unknown as { k: number[] }).k[0] === 0) break;
    }
  }
  return (best as unknown as { s: S }).s;
}

/**
 * Version 7's draw: version 6's compositions (vintage growth about two times in three, else the zone
 * grammar's doubling; the round-catalogue figures in the feature tier), cut to the size asked or, with
 * none, at the layer count as before.
 */
function sampleV7(rnd: () => number, c: RandomConstraints, params: ParamSet, target?: number): DoilySpec {
  const lacy = c.lacy ?? 0.6;
  let n: number;
  if (typeof c.symmetry === 'number') n = c.symmetry;
  else {
    const [lo, hi] = c.symmetry ?? [4, 16];
    const common = V5_ORDERS.filter((x) => x >= lo && x <= hi);
    n = common.length ? common[int(rnd, 0, common.length - 1)] : int(rnd, lo, hi);
  }
  const mirror = c.mirror ?? true;
  const growth: Growth = c.growth ?? (rnd() < 0.65 ? 'vintage' : 'double');
  const [rLo, rHi] = c.rounds ?? [6, 10];
  const want = int(rnd, Math.max(4, rLo), Math.max(rLo, rHi)) + 2;
  const vintage = growth === 'vintage';
  const heightsAll = c.heights?.length ? c.heights : (['sc', 'hdc', 'dc', 'tr'] as Height[]);
  const vh = heightsAll.filter((h) => h !== 'tr');
  const heights = vintage ? (vh.length ? vh : (['sc', 'dc'] as Height[])) : heightsAll;
  const cycles = target ? 10 : 6;
  const z = vintage
    ? composeVintage(rnd, { n, mirror, mode: 'doily', accent: false, catalogue3: true, cycles })
    : { ...composeZones(rnd, { n, mirror, mode: 'doily', accent: false, cycles }), tail: [] as RoundSpec[] };
  const base: Omit<DoilySpec, 'rounds'> = {
    symmetry: n, seed: undefined, terms: c.terms ?? 'US', target: c.target ?? { shape: 'flat' },
    style: { lacy, heights }, mirror, engine: 7,
  };
  if (target) {
    const sized = cutToSize(base, z.blocks, [...z.tail, ...z.edge], (target * 10) / 2, params);
    return { ...base, rounds: sized.rounds };
  }
  const rounds: RoundSpec[] = [];
  for (const b of z.blocks) { if (rounds.length + z.tail.length + z.edge.length >= want) break; rounds.push(...b); }
  rounds.push(...z.tail, ...z.edge);
  return { ...base, rounds };
}

/** Version 5 (and mandala version 3): misses in a draw's first plan beyond which it is not searched. */
export const HOPELESS = 2;
/** Version 5 (and mandala version 3): the plans one sample may cost before it stops drawing. */
export const SAMPLE_PLANS = 30;
/**
 * The rescue of set-aside draws stops once the sample has cost this many plans: when every draw is
 * unflat the best of them is kept rather than every one searched in full (mandala v3 seed 32 took
 * 151 s before the bound).
 */
export const RESCUE_PLANS = 3 * SAMPLE_PLANS;

/** Convenience: sample and generate in one go. */
export function surprise(seed: number, constraints: RandomConstraints, params: ParamSet) {
  const spec = randomSpec(seed, { ...constraints, params });
  return { spec, result: generateDoily(spec, params) };
}
