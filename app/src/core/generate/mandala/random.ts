/**
 * "Surprise me" for mandalas: a seeded round grammar, sized to a target diameter.
 *
 *   centre → plain round → 2–4 textured bands, each closed by a plain or ridge round
 *          → a petal or shell band → a relief or cluster band → (more bands until the size is
 *            reached) → edging
 *
 * Two heavy-texture rounds never touch: every textured round is followed by a plain or ridge
 * round (a straightening round first when the texture left chain spaces). The number of rounds
 * follows from the size: the sampler draws a long sequence, plans it, cuts it at the band where
 * the planned diameter reaches the target (less the edging) and adds the edging. Repeats double
 * once part-way out where a plain round allows it (8 → 16, 6 → 12). Deterministic per seed.
 */
import { paramSetById, paramsFile, type ParamSet } from '../../params';
import { halveEntries, plansMade, realMissesOf, type Plan } from '../generate';
import { MOTIFS } from '../motifs';
import { HOPELESS, RESCUE_PLANS, SAMPLE_PLANS, badOf, judgeDraws, prng } from '../random';
import { cutToSize } from '../size';
import type { RoundParams, ShapeTarget } from '../types';
import { MANDALA_PALETTES, paletteOf, recolourPlan } from './colors';
import { engineSpec, generateMandala, planMandala } from './generate';
import { composeVintage, composeZones, type Growth } from './grammar';
import type { MandalaColorPlan, MandalaRound, MandalaSpec } from './types';

export interface MandalaConstraints {
  /** Fixed symmetry, or the orders to choose from (default 6, 8, 12). */
  symmetry?: number | number[];
  /** Wanted diameter, cm (default 30). */
  sizeCm?: number;
  /** Yarn and hook the size is planned for (default worsted). */
  params?: ParamSet;
  /** Palette (default: drawn from the ready palettes). */
  paletteId?: string;
  /** Colour plan (default: drawn). */
  colorPlan?: MandalaColorPlan;
  /** Double the repeats part-way out: 'auto' (seeded), 'never', 'always' (where possible). */
  double?: 'auto' | 'never' | 'always';
  target?: ShapeTarget;
  terms?: 'US' | 'UK';
  /**
   * Sampler version. 1 (default): the original band grammar, kept so every saved seed gives the
   * same design. 2: the zone grammar (grammar.ts): hub, petal rings, open and solid zones
   * alternating, one count change by ×2 or ×1.5, an edge; one colour with an accent unless a colour
   * plan is given.
   */
  version?: 1 | 2 | 3 | 4 | 5;
  /** Version 2: false = rotation only (leaning zones allowed); default drawn (mostly mirrored). */
  mirror?: boolean;
  /**
   * Version 3: the growth style. 'vintage' (docs/design_principles.md P1, P2): the count held, one
   * late ×3 – ×6 re-cut onto a solid band before a fine net; 'double': the zone grammar of version 2.
   * Absent: drawn, vintage growth about two times in three. Version 3 designs use engine 5 and draw
   * odd orders 5, 7, 11 and 15 too.
   */
  growth?: Growth;
}

const DEFAULT_PARAMS = paramSetById('worsted-4_5.0mm') ?? paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];

type R = () => number;
const int = (r: R, lo: number, hi: number) => lo + Math.floor(r() * (hi - lo + 1));
const choose = <T>(r: R, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const L = (motif: MandalaRound['motif'], prefer?: RoundParams, params?: RoundParams): MandalaRound =>
  ({ motif, ...(prefer ? { prefer } : {}), ...(params ? { params } : {}) });

/** Rounds that leave chain spaces (a solid-only round after them needs a straightening round). */
const LEAVES_SPACES = new Set(['moss', 'popcorns', 'granny', 'vstitch', 'clusters', 'puffs', 'shells', 'mesh', 'spokes']);
/** Heavy textures: never two in a row. */
export const HEAVY = new Set(['crunch', 'moss', 'popcorns', 'accent', 'granny', 'vstitch', 'clusters', 'puffs', 'relief', 'scallops', 'shells']);
/**
 * Edging rounds: the version 1 edgings, and every motif whose texture is an edge (the edgings of
 * versions 2 – 4: picot loops, graduated points, flames…). Read only by "make it bigger / smaller"
 * (edgeStart); with the version 1 list alone those appended rounds after a later version's edging
 * and took the edging off (audit 2 §4.3).
 */
export const EDGES = new Set<string>(['picot', 'fans', 'rim', ...Object.values(MOTIFS).filter((m) => m.texture === 'edge').map((m) => m.id)]);

const plain = (r: R): MandalaRound => (r() < 0.3 ? L('ridge', { st: choose(r, ['sc', 'hdc'] as const) }) : L('solid', { st: choose(r, ['sc', 'hdc', 'hdc', 'dc', 'dc'] as const) }));

/** One textured band: the texture round(s), then what closes it. */
function textureBand(r: R): MandalaRound[] {
  const k = choose(r, ['crunch', 'moss', 'popcorns', 'accent', 'granny', 'vstitch', 'crunch', 'clusters', 'puffs'] as const);
  switch (k) {
    case 'crunch': return [L('crunch', { tall: choose(r, ['hdc', 'dc'] as const) }), plain(r)];
    case 'moss': return [L('moss', { ch: 1 }), L('moss', { ch: 1 }), L('filler', { st: 'sc' }), plain(r)].slice(0, r() < 0.5 ? 3 : 4);
    case 'popcorns': return [L('popcorns', { kind: choose(r, ['pc', 'bobble', 'puff'] as const), ch: 1 }), L('filler', { st: choose(r, ['sc', 'hdc'] as const) })];
    case 'accent': return [L('accent', { kind: choose(r, ['pc', 'puff', 'bobble'] as const) }), plain(r)];
    case 'granny': return [L('granny', { size: 3, ch: 1 }), ...(r() < 0.5 ? [L('granny', { size: 3, ch: 1 })] : []), L('filler', { st: 'hdc' })];
    case 'vstitch': return [L('vstitch', { gap: 1 }), L('filler', { st: choose(r, ['sc', 'hdc'] as const) })];
    case 'clusters': return [L('clusters', { legs: 3, ch: 1 }), L('filler', { st: 'hdc' })];
    case 'puffs': return [L('puffs', { ch: 1 }), L('filler', { st: 'sc' })];
  }
}
function petalBand(r: R): MandalaRound[] {
  return r() < 0.55
    ? [L('scallops', { form: 'round' }), L('filler', { st: 'sc' }), plain(r)]
    : [L('shells', { alt: 1, gap: 0 }), L('filler', { st: 'hdc' })];
}
function reliefBand(r: R): MandalaRound[] {
  if (r() < 0.55) {
    const st = choose(r, ['hdc', 'dc', 'dc'] as const);
    const per = choose(r, [1, 2, 2] as const);
    const n = int(r, 2, 3);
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
    const nTex = int(r, 2, 4);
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

export interface SampleOptions {
  /** One draw, no retry on a round that misses flat (the tests measure the solver with it). */
  raw?: boolean;
}

/** A random mandala for `seed` under the constraints (deterministic). */
export function randomMandala(seed: number, c: MandalaConstraints = {}, opts: SampleOptions = {}): MandalaSpec {
  if (c.version === 5) return randomMandalaV5(seed, c, opts);
  if (c.version === 4) return randomMandalaV4(seed, c, opts);
  const params = c.params ?? DEFAULT_PARAMS;
  let best: { spec: MandalaSpec; bad: number; miss: number } | null = null;
  const v2 = c.version === 2, v3 = c.version === 3;
  const rnd = v3 ? prng((seed * 2654435761 + 23) >>> 0) : v2 ? prng((seed * 3266489917 + 11) >>> 0) : prng((seed * 2246822519 + 7) >>> 0);
  const start = plansMade();
  const want = c.sizeCm ?? 30;
  // version 3: draws set aside unsearched (their first plan missed more than HOPELESS rounds)
  const later: { spec: MandalaSpec; q: number }[] = [];
  for (let attempt = 0; attempt < (opts.raw ? 1 : v3 ? 3 : 4); attempt++) {
    // version 3: no further draw for size alone once a flat draw is in hand and this sample has cost SAMPLE_PLANS plans ("Surprise me" on a phone)
    if (v3 && best && best.bad === 0 && plansMade() - start >= SAMPLE_PLANS) break;
    const { spec, plan, quick }: { spec: MandalaSpec; plan: Plan; quick?: boolean } = v3 ? sampleV3(rnd, seed, c, params) : v2 ? sampleZones(rnd, seed, c, params) : sampleOnce(rnd, seed, c, params);
    const bad = misses(plan);
    if (quick) { later.push({ spec, q: bad }); if (!best) best = { spec, bad, miss: Infinity }; continue; }
    const miss = Math.abs(diameterCm(plan) - want) / want;
    if (!best || bad < best.bad || (bad === best.bad && miss < best.miss - 0.02)) best = { spec, bad, miss };
    if (bad === 0 && miss < 0.12) break;
  }
  // flatness first: when no searched draw came out flat, search the set-aside ones too (fewest first
  // misses first) until one does
  if (best && best.bad > 0) {
    for (const { spec } of later.sort((a, b) => a.q - b.q)) {
      if (plansMade() - start >= RESCUE_PLANS) break;
      const plan = planMandala(spec, params);
      const bad = misses(plan);
      const miss = Math.abs(diameterCm(plan) - want) / want;
      if (bad < best.bad || (bad === best.bad && miss < best.miss - 0.02)) best = { spec, bad, miss };
      if (bad === 0) break;
    }
  }
  return best!.spec;
}

/**
 * Version 4 (docs/issues.md G6, G7): the draws of version 3 on engine 6 (the symmetry declared is the
 * symmetry the stitches have), judged by the real check of the finished pattern rather than the
 * plan's prediction: draws in turn until one is flat round by round and keeps its order, the closest
 * to the size among the flat ones within the plan budget; set-aside draws are searched when none is.
 */
function randomMandalaV4(seed: number, c: MandalaConstraints, opts: SampleOptions): MandalaSpec {
  const params = c.params ?? DEFAULT_PARAMS;
  const rnd = prng((seed * 2654435761 + 67) >>> 0);
  const start = plansMade();
  const want = c.sizeCm ?? 30;
  const draw = () => sampleV3(rnd, seed, { ...c, version: 3 }, params, 6);
  if (opts.raw) return draw().spec;
  const judge = (spec: MandalaSpec) => {
    const r = generateMandala(spec, params);
    const bad = r.rounds.filter((x) => x.class !== (x.aim === 'cup' ? 'cup' : x.aim) && x.class !== 'n/a').length + (r.diagnostics.length ? 10 : 0);
    const order = /^[CD](\d+)/.exec(r.text.match(/^symmetry: (.*)$/m)?.[1] ?? '')?.[1];
    const lower = order !== undefined && Number(order) % spec.symmetry !== 0 ? 5 : 0;
    return { spec, bad: bad + lower, miss: Math.abs(r.stats.diameterMm / 10 - want) / want };
  };
  let best: { spec: MandalaSpec; bad: number; miss: number } | null = null;
  const later: { spec: MandalaSpec; q: number }[] = [];
  for (let attempt = 0; attempt < V4_DRAWS; attempt++) {
    if (best && best.bad === 0 && (best.miss < 0.12 || plansMade() - start >= SAMPLE_PLANS)) break;
    if (plansMade() - start >= V4_PLANS) break;
    const { spec, plan, quick } = draw();
    if (quick) { later.push({ spec, q: misses(plan) }); continue; }
    const j = judge(spec);
    if (!best || j.bad < best.bad || (j.bad === best.bad && j.miss < best.miss - 0.02)) best = j;
  }
  if (!best || best.bad > 0) {
    for (const { spec } of later.sort((a, b) => a.q - b.q)) {
      if (best && plansMade() - start >= V4_PLANS) break;
      const j = judge(spec);
      if (!best || j.bad < best.bad || (j.bad === best.bad && j.miss < best.miss - 0.02)) best = j;
      if (best.bad === 0) break;
    }
  }
  return best!.spec;
}
/**
 * Version 5 (generators v7, docs/generators_v7_plan.md): the compositions of version 4 on engine 7.
 * The mirror is chosen once per seed (three in four ask for one); each draw is cut where its finished
 * radius, tail and edge included, lands closest to the size asked (size.ts), instead of at the first
 * zone end past the size less a fixed edging allowance; draws are judged by the displayed flatness
 * rule (v0.4.4), then size (within 10 %), then whether they kept their mirror (judgeDraws).
 */
function randomMandalaV5(seed: number, c: MandalaConstraints, opts: SampleOptions): MandalaSpec {
  const params = c.params ?? DEFAULT_PARAMS;
  const rnd = prng((seed * 2654435761 + 73) >>> 0);
  const start = plansMade();
  const want = Math.max(8, c.sizeCm ?? 30);
  const mirror = c.mirror ?? rnd() < 0.75;
  const draw = () => sampleV5(rnd, seed, { ...c, mirror }, params, want);
  if (opts.raw) return draw();
  return judgeDraws(draw, (spec) => {
    const r = generateMandala(spec, params);
    return { spec, bad: badOf(r), cm: r.stats.diameterMm / 10, text: r.text };
  }, { target: want, mirror, start, draws: V4_DRAWS, symmetry: (s) => s.symmetry, quick: (s) => realMissesOf(engineSpec(s), params, planMandala(s, params, { backtrack: false })).length });
}

/** Version 5's draw: version 4's compositions (round-catalogue figures included), cut to the size. */
function sampleV5(r: R, seed: number, c: MandalaConstraints, params: ParamSet, want: number): MandalaSpec {
  const syms = typeof c.symmetry === 'number' ? [c.symmetry] : c.symmetry?.length ? c.symmetry : V3_ORDERS;
  const n = choose(r, syms);
  const mirror = c.mirror ?? true;
  const growth: Growth = c.growth ?? (r() < 0.65 ? 'vintage' : 'double');
  const pal = c.paletteId ? MANDALA_PALETTES.find((p) => p.id === c.paletteId) ?? MANDALA_PALETTES[0] : choose(r, MANDALA_PALETTES);
  const palette = paletteOf(pal.colors);
  const colorPlan: MandalaColorPlan = c.colorPlan ?? { kind: 'single' };
  const accent = colorPlan.kind === 'single' && palette.length > 1;
  const vintage = growth === 'vintage';
  const cycles = 10;
  const z = vintage
    ? composeVintage(r, { n, mirror, mode: 'mandala', accent, catalogue3: true, cycles })
    : { ...composeZones(r, { n, mirror, mode: 'mandala', accent, cycles }), tail: [] as MandalaRound[] };
  const base: Omit<MandalaSpec, 'rounds'> = {
    symmetry: n, palette, colorPlan, seed, terms: c.terms ?? 'US', target: c.target ?? { shape: 'flat' },
    style: { lacy: 0.15, heights: vintage ? ['sc', 'hdc', 'dc'] : ['sc', 'hdc', 'dc', 'tr'] }, mirror, engine: 7,
  };
  const { rounds: _r, ...es } = engineSpec({ ...base, rounds: [] });
  const sized = cutToSize(es, z.blocks, [...z.tail, ...z.edge], (want * 10) / 2, params);
  return { ...base, rounds: sized.rounds };
}

/** Version 4: the most draws one sample takes. */
const V4_DRAWS = 10;
/**
 * Version 4: the plans one sample may cost while no flat draw is in hand. A mandala's full plan costs
 * some 50 plans, so RESCUE_PLANS stopped after two draws (seeds 13 and 38 kept an unflat draw).
 */
const V4_PLANS = 8 * SAMPLE_PLANS;

const misses = (plan: Plan) => plan.planned.filter((p) => p.pred.cls !== (p.aim === 'cup' ? 'cup' : p.aim)).length;

function sampleOnce(r: R, seed: number, c: MandalaConstraints, params: ParamSet): { spec: MandalaSpec; plan: Plan } {
  const syms = typeof c.symmetry === 'number' ? [c.symmetry] : c.symmetry?.length ? c.symmetry : [6, 8, 8, 12];
  const n = choose(r, syms);
  const want = Math.max(8, c.sizeCm ?? 30);
  const pal = c.paletteId ? MANDALA_PALETTES.find((p) => p.id === c.paletteId) ?? MANDALA_PALETTES[0] : choose(r, MANDALA_PALETTES);
  const palette = paletteOf(pal.colors);
  const colorPlan = c.colorPlan ?? recolourPlan(int(r, 1, 1e6), palette.length).plan;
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

/** Version 2: the zone grammar, cut at a zone boundary where the size is reached. */
function sampleZones(r: R, seed: number, c: MandalaConstraints, params: ParamSet): { spec: MandalaSpec; plan: Plan } {
  const syms = typeof c.symmetry === 'number' ? [c.symmetry] : c.symmetry?.length ? c.symmetry : [4, 5, 6, 8, 8, 10, 12];
  const n = choose(r, syms);
  const mirror = c.mirror ?? r() < 0.75;
  const want = Math.max(8, c.sizeCm ?? 30);
  const pal = c.paletteId ? MANDALA_PALETTES.find((p) => p.id === c.paletteId) ?? MANDALA_PALETTES[0] : choose(r, MANDALA_PALETTES);
  const palette = paletteOf(pal.colors);
  const colorPlan: MandalaColorPlan = c.colorPlan ?? { kind: 'single' };
  const { blocks, edge } = composeZones(r, { n, mirror, mode: 'mandala', accent: colorPlan.kind === 'single' && palette.length > 1 });
  const base: Omit<MandalaSpec, 'rounds'> = {
    symmetry: n, palette, colorPlan, seed, terms: c.terms ?? 'US', target: c.target ?? { shape: 'flat' },
    style: { lacy: 0.15, heights: ['sc', 'hdc', 'dc', 'tr'] }, mirror, engine: 2,   // as on main: saved seeds keep their text; mirror tracking (engine 4) is only in the newer versions
  };
  const hdc = params.stitches.hdc?.height ?? 8;
  const roughRounds = Math.ceil((want * 10) / 2 / (hdc * 1.1));
  const ends: number[] = [];
  const draft: MandalaRound[] = [];
  for (const b of blocks) { if (draft.length >= roughRounds + 4) break; draft.push(...b); ends.push(draft.length); }
  const plan = planMandala({ ...base, rounds: draft }, params, { backtrack: false });
  const edgeMm = 2 * 2 * (params.stitches.dc?.height ?? 12);
  let cut = draft.length;
  for (const e of ends) {
    const k = lastPlannedOfLayer(plan, e - 1);
    if (e >= 3 && k >= 0 && diameterCm(plan, k) * 10 >= want * 10 - edgeMm) { cut = e; break; }
  }
  const spec: MandalaSpec = { ...base, rounds: [...draft.slice(0, cut), ...edge] };
  return { spec, plan: planMandala(spec, params) };
}

/** Orders version 3 draws when the seed chooses (P16: odd orders as freely as even ones). */
export const V3_ORDERS = [5, 6, 7, 8, 8, 10, 11, 12, 15];

/**
 * Version 3: vintage growth (drawn often) or the zone grammar's doubling, on engine 5. Vintage growth
 * cuts the held-count body where the size less the re-cut tail and the edge is reached, then adds the
 * tail (a solid sc band, the fine net on ×3 – ×6 the count) and the edge.
 */
function sampleV3(r: R, seed: number, c: MandalaConstraints, params: ParamSet, engine: 5 | 6 = 5): { spec: MandalaSpec; plan: Plan; quick?: boolean } {
  const syms = typeof c.symmetry === 'number' ? [c.symmetry] : c.symmetry?.length ? c.symmetry : V3_ORDERS;
  const n = choose(r, syms);
  const mirror = c.mirror ?? r() < 0.75;
  const growth: Growth = c.growth ?? (r() < 0.65 ? 'vintage' : 'double');
  const want = Math.max(8, c.sizeCm ?? 30);
  const pal = c.paletteId ? MANDALA_PALETTES.find((p) => p.id === c.paletteId) ?? MANDALA_PALETTES[0] : choose(r, MANDALA_PALETTES);
  const palette = paletteOf(pal.colors);
  const colorPlan: MandalaColorPlan = c.colorPlan ?? { kind: 'single' };
  const accent = colorPlan.kind === 'single' && palette.length > 1;
  const vintage = growth === 'vintage';
  const z = vintage ? composeVintage(r, { n, mirror, mode: 'mandala', accent, ...(engine >= 6 ? { catalogue3: true } : {}) }) : { ...composeZones(r, { n, mirror, mode: 'mandala', accent }), tail: [] as MandalaRound[] };
  const base: Omit<MandalaSpec, 'rounds'> = {
    symmetry: n, palette, colorPlan, seed, terms: c.terms ?? 'US', target: c.target ?? { shape: 'flat' },
    style: { lacy: 0.15, heights: vintage ? ['sc', 'hdc', 'dc'] : ['sc', 'hdc', 'dc', 'tr'] }, mirror, engine,
  };
  const hdc = params.stitches.hdc?.height ?? 8;
  const roughRounds = Math.ceil((want * 10) / 2 / (hdc * 1.1));
  const ends: number[] = [];
  const draft: MandalaRound[] = [];
  for (const b of z.blocks) { if (draft.length >= roughRounds + 4) break; draft.push(...b); ends.push(draft.length); }
  const plan = planMandala({ ...base, rounds: draft }, params, { backtrack: false });
  const edgeMm = (2 + z.tail.length) * 2 * (params.stitches.dc?.height ?? 12);
  let cut = draft.length;
  for (const e of ends) {
    const k = lastPlannedOfLayer(plan, e - 1);
    if (e >= 3 && k >= 0 && diameterCm(plan, k) * 10 >= want * 10 - edgeMm) { cut = e; break; }
  }
  const spec: MandalaSpec = { ...base, rounds: [...draft.slice(0, cut), ...z.tail, ...z.edge] };
  // a draw whose first plan misses more than two rounds is judged by that plan: the search mends one
  // or two misses, and a full search of a hopeless draw only costs time ("Surprise me" on a phone)
  const quick = planMandala(spec, params, { backtrack: false });
  return misses(quick) > HOPELESS ? { spec, plan: quick, quick: true } : { spec, plan: planMandala(spec, params) };
}

/* ------------------------------------------------------------------ bigger / smaller */

/** Index of the first edging layer (the trailing run of edging rounds), or rounds.length. */
export function edgeStart(rounds: MandalaRound[]): number {
  let k = rounds.length;
  // a last round of scallops is the edging: pointed (version 1, drawn as a preference) or round (the
  // zone grammars, versions 2 – 4)
  while (k > 1 && (EDGES.has(rounds[k - 1].motif) || (k === rounds.length && rounds[k - 1].motif === 'scallops' && ['pointed', 'round'].includes(String(rounds[k - 1].params?.form ?? rounds[k - 1].prefer?.form))))) k--;
  return k;
}

/** "Make it bigger": one more band before the edging (seeded), keeping the edging. */
export function biggerMandala(spec: MandalaSpec, seed: number): MandalaSpec {
  const r = prng((seed * 40503 + 17) >>> 0);
  const k = edgeStart(spec.rounds);
  const before = spec.rounds[k - 1]?.motif;
  const band = (HEAVY.has(before ?? '') ? [plain(r), ...textureBand(r)] : textureBand(r)).slice(0, 3);
  // a solid-only texture needs stitches: after a round that left spaces, straighten first
  const add = LEAVES_SPACES.has(before ?? '') && !['moss', 'granny', 'popcorns', 'vstitch', 'clusters', 'puffs', 'shells', 'filler'].includes(band[0].motif)
    ? [L('filler', { st: 'sc' }), ...band] : band;
  const fresh = add.map(({ prefer, ...x }) => ({ ...x, params: { ...(prefer ?? {}), ...(x.params ?? {}) } }));
  return { ...spec, rounds: [...spec.rounds.slice(0, k), ...fresh, ...spec.rounds.slice(k)] };
}

/** "Make it smaller": take the outermost band (up to two rounds) off before the edging. */
export function smallerMandala(spec: MandalaSpec): MandalaSpec {
  const k = edgeStart(spec.rounds);
  const body = k - 1; // rounds after the centre
  if (body <= 1) return spec;
  const take = Math.min(body - 1, HEAVY.has(spec.rounds[k - 2]?.motif ?? '') || spec.rounds[k - 1]?.motif === 'filler' ? 2 : 1);
  if (take <= 0) return spec;
  return { ...spec, rounds: [...spec.rounds.slice(0, k - take), ...spec.rounds.slice(k)] };
}
