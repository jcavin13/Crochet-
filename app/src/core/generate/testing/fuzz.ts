/**
 * Random layer stacks for testing the planner — not a designer.
 *
 * Generators v7 removed the first "surprise me" samplers from the app (seed contract, decision 65).
 * Their draws were also the tests' broadest source of engine-0 designs (no `engine` field: the
 * planner as saved designs and the older presets use it), so the draw functions live on here,
 * unchanged, as test inputs: `grammarDoily` is doily "surprise me" versions 1–3 (the Markov round
 * grammar and its round-two and round-three weights), `bandMandala` mandala version 1 (the band
 * grammar). The same seed and constraints give the same spec they gave in the app before v7. Not
 * exported from the package index, not reachable from any page.
 */
import { paramSetById, paramsFile, type ParamSet } from '../../params';
import { halveEntries, planDoily, type Plan } from '../generate';
import { MOTIFS } from '../motifs';
import { GRAMMAR, prng } from '../random';
import type { DoilySpec, Height, MotifId, RoundParams, RoundSpec, ShapeTarget } from '../types';
import { MANDALA_PALETTES, paletteOf, recolourPlan } from '../mandala/colors';
import { planMandala } from '../mandala/generate';
import { plain, textureBand } from '../mandala/random';
import type { MandalaColorPlan, MandalaRound, MandalaSpec } from '../mandala/types';

type W = Partial<Record<MotifId, number>>;

export interface GrammarConstraints {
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
  /** 1 (default): the original grammar; 2: round two's elements too; 3: round three's too. */
  version?: 1 | 2 | 3;
}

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

function sampleOnce(rnd: () => number, c: GrammarConstraints): DoilySpec {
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

const DEFAULT_PARAMS = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];

/**
 * Doily "surprise me" versions 1–3 as they were: draws from the grammar and keeps the first design
 * whose planned rounds all hit their aim and whose diameter fits; after 24 draws the best one seen.
 * `raw: true` returns the first draw unfiltered (measures the planner on its own).
 */
export function grammarDoily(seed: number, constraints: GrammarConstraints = {}, opts: { raw?: boolean } = {}): DoilySpec {
  const rnd = prng(seed);
  const params = constraints.params ?? DEFAULT_PARAMS;
  const want = constraints.diameterCm;
  let best: { spec: DoilySpec; bad: number; miss: number } | null = null;
  for (let attempt = 0; attempt < (opts.raw ? 1 : 24); attempt++) {
    const spec = sampleOnce(rnd, constraints);
    spec.seed = seed;
    if (opts.raw) return spec;
    const plan = planDoily(spec, params);
    const bad = plan.planned.filter((p) => p.pred.cls !== (p.aim === 'cup' ? 'cup' : p.aim)).length;
    const last = plan.planned[plan.planned.length - 1];
    const cm = last ? (2 * last.pred.r) / 10 : 0;
    const miss = !want ? 0 : cm < want[0] ? want[0] - cm : cm > want[1] ? cm - want[1] : 0;
    if (!best || bad < best.bad || (bad === best.bad && miss < best.miss)) best = { spec, bad, miss };
    if (bad === 0 && miss === 0) break;
  }
  return best!.spec;
}

/* ------------------------------------------------------------------ mandala: the band grammar */

export interface BandConstraints {
  /** Fixed symmetry, or the orders to choose from (default 6, 8, 8, 12). */
  symmetry?: number | number[];
  /** Wanted diameter, cm (default 30). */
  sizeCm?: number;
  /** Yarn and hook the size is planned for (default worsted). */
  params?: ParamSet;
  paletteId?: string;
  colorPlan?: MandalaColorPlan;
  /** Double the repeats part-way out: 'auto' (seeded), 'never', 'always' (where possible). */
  double?: 'auto' | 'never' | 'always';
  target?: ShapeTarget;
  terms?: 'US' | 'UK';
}
type MandalaConstraints = BandConstraints;

const MANDALA_PARAMS = paramSetById('worsted-4_5.0mm') ?? paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];
type R = () => number;
const mint = (r: R, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const choose = <T>(r: R, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const L = (motif: MandalaRound['motif'], prefer?: RoundParams, params?: RoundParams): MandalaRound =>
  ({ motif, ...(prefer ? { prefer } : {}), ...(params ? { params } : {}) });

function petalBand(r: R): MandalaRound[] {
  return r() < 0.55
    ? [L('scallops', { form: 'round' }), L('filler', { st: 'sc' }), plain(r)]
    : [L('shells', { alt: 1, gap: 0 }), L('filler', { st: 'hdc' })];
}
function reliefBand(r: R): MandalaRound[] {
  if (r() < 0.55) {
    const st = choose(r, ['hdc', 'dc', 'dc'] as const);
    const per = choose(r, [1, 2, 2] as const);
    const n = mint(r, 2, 3);
    return [L('relief', { st, post: 'dc', per }), ...Array.from({ length: n - 1 }, () => L('relief', { st, post: 'dc' })), plain(r)];
  }
  return r() < 0.5
    ? [L('clusters', { legs: 3, ch: 1 }), L('filler', { st: 'hdc' })]
    : [L('popcorns', { kind: 'pc', ch: 1 }), L('filler', { st: 'sc' })];
}
function edging(r: R): MandalaRound[] {
  const k = r();
  if (k < 0.3) return [L('picot', { picot: 3 })];
  if (k < 0.55) return [L('fans', { form: 'shell' })];
  if (k < 0.8) return [L('scallops', { form: 'pointed' })];
  return [L('rim'), ...(r() < 0.5 ? [L('picot', { picot: 3 })] : [])];
}

/** Body blocks, in grammar order, long enough for any size. */
function bodyBlocks(r: R): MandalaRound[][] {
  const out: MandalaRound[][] = [[plain(r)]];
  for (let cycle = 0; cycle < 6; cycle++) {
    const nTex = mint(r, 2, 4);
    for (let i = 0; i < nTex; i++) out.push(textureBand(r));
    out.push(petalBand(r));
    out.push(reliefBand(r));
  }
  return out;
}

const diameterCm = (plan: Plan, upto = plan.planned.length - 1) => (2 * (plan.planned[upto]?.pred.r ?? 0)) / 10;

/** Index (into layers) of the first layer of each planned round's source, by layer. */
function lastPlannedOfLayer(plan: Plan, layer: number): number {
  let k = -1;
  plan.planned.forEach((p, i) => { if (p.source === layer) k = i; });
  return k;
}

const misses = (plan: Plan) => plan.planned.filter((p) => p.pred.cls !== (p.aim === 'cup' ? 'cup' : p.aim)).length;

function sampleOnce_(r: R, seed: number, c: MandalaConstraints, params: ParamSet): { spec: MandalaSpec; plan: Plan } {
  const syms = typeof c.symmetry === 'number' ? [c.symmetry] : c.symmetry?.length ? c.symmetry : [6, 8, 8, 12];
  const n = choose(r, syms);
  const want = Math.max(8, c.sizeCm ?? 30);
  const pal = c.paletteId ? MANDALA_PALETTES.find((p) => p.id === c.paletteId) ?? MANDALA_PALETTES[0] : choose(r, MANDALA_PALETTES);
  const palette = paletteOf(pal.colors);
  const colorPlan = c.colorPlan ?? recolourPlan(mint(r, 1, 1e6), palette.length).plan;
  const centreSt = choose(r, ['dc', 'dc', 'hdc'] as const);
  const centre: MandalaRound = { motif: 'centre', params: { style: 'solid', st: centreSt } };
  const blocks = bodyBlocks(r);
  const edge = edging(r);
  const base: Omit<MandalaSpec, 'rounds'> = {
    symmetry: n, palette, colorPlan, seed, terms: c.terms ?? 'US', target: c.target ?? { shape: 'flat' },
    style: { lacy: 0.15, heights: ['sc', 'hdc', 'dc', 'tr'] },
  };
  // rough number of rounds: a mean round adds about one hdc height of radius
  const hdc = params.stitches.hdc?.height ?? 8;
  const roughRounds = Math.ceil((want * 10) / 2 / (hdc * 1.1));
  let body: MandalaRound[] = [];
  for (const b of blocks) { if (body.length >= roughRounds + 3) break; body.push(...b); }
  let layers = [centre, ...body];
  // the long draft is only measured (where the size is reached, where repeats can double): no backtracking
  let plan = planMandala({ ...base, rounds: layers }, params, { backtrack: false });

  // double the repeats once, on a plain round, where the round below splits in two
  const dbl = c.double ?? 'auto';
  if (dbl !== 'never' && n <= 8 && (dbl === 'always' || r() < 0.6)) {
    for (let j = 2; j < layers.length; j++) {
      const m = layers[j].motif;
      if (m !== 'solid' && m !== 'ridge') continue;
      const below = lastPlannedOfLayer(plan, j - 1);
      const p = plan.planned[below];
      if (!p || p.reps !== n) continue;
      const perRep = p.entries.filter((e) => e.kind === 'st').length;
      if (perRep < 10 || !halveEntries(p.entries)) continue;
      // the draft's diameters barely change with doubled repeats: no re-plan needed for the cut
      layers = layers.map((ly, k) => (k === j ? { ...ly, double: true } : ly));
      break;
    }
  }

  // cut where the size is reached (less about two rounds of edging), at a band boundary; a draft
  // too short for the size is extended once
  const edgeMm = 2 * 2 * (params.stitches.dc?.height ?? 12);
  if (diameterCm(plan) * 10 < want * 10 - edgeMm) {
    const more: MandalaRound[] = [];
    for (const b of blocks.slice(blocks.findIndex((_, i) => blocks.slice(0, i + 1).flat().length > body.length))) { if (more.length > roughRounds / 2) break; more.push(...b); }
    layers = [...layers, ...more];
    plan = planMandala({ ...base, rounds: layers }, params, { backtrack: false });
  }
  let cut = layers.length;
  for (let j = 1; j < layers.length; j++) {
    const k = lastPlannedOfLayer(plan, j);
    if (k >= 0 && diameterCm(plan, k) * 10 >= want * 10 - edgeMm) { cut = j + 1; break; }
  }
  // finish the band the cut falls in: stop after a plain / ridge / straightening round
  while (cut < layers.length && !['solid', 'ridge', 'filler'].includes(layers[cut - 1].motif)) cut++;
  layers = [...layers.slice(0, cut), ...edge];
  const spec: MandalaSpec = { ...base, rounds: layers };
  return { spec, plan: planMandala(spec, params) };
}

/**
 * Mandala "surprise me" version 1 as it was: up to four draws of the band grammar, the first flat one
 * within 12 % of the size kept. `raw: true` returns the first draw (measures the planner on its own).
 */
export function bandMandala(seed: number, c: BandConstraints = {}, opts: { raw?: boolean } = {}): MandalaSpec {
  const params = c.params ?? MANDALA_PARAMS;
  let best: { spec: MandalaSpec; bad: number; miss: number } | null = null;
  const rnd = prng((seed * 2246822519 + 7) >>> 0);
  const want = c.sizeCm ?? 30;
  for (let attempt = 0; attempt < (opts.raw ? 1 : 4); attempt++) {
    const { spec, plan } = sampleOnce_(rnd, seed, c, params);
    const bad = misses(plan);
    const miss = Math.abs(diameterCm(plan) - want) / want;
    if (!best || bad < best.bad || (bad === best.bad && miss < best.miss - 0.02)) best = { spec, bad, miss };
    if (bad === 0 && miss < 0.12) break;
  }
  return best!.spec;
}
