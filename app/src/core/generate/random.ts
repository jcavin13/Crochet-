/**
 * "Surprise me" for doilies: a seeded composition by the zone grammar (mandala/grammar.ts) — vintage
 * growth (the count held, one late re-cut onto a solid band before a fine net) about two times in
 * three, else the zone grammar's ×2 / ×1.5 doubling — on engine 9, cut to the size or the rounds asked
 * (size.ts) and judged by the displayed flatness rule (v0.4.4) on the compiled pattern.
 *
 * Deterministic: the same seed and constraints give the same spec within one version of the app
 * (seed contract, decision 65). The earlier samplers (versions 1–6: the Markov round grammar, its
 * round-two and round-three weights, the first zone draws) were removed in generators v7; GRAMMAR
 * stays, as the "what comes next" weights the layer suggestions read (suggest.ts).
 */
import { paramSetById, paramsFile, type ParamSet } from '../params';
import { drawStarted, generateDoily, handOffResult, planDoily, plansMade, realMissesOf } from './generate';
import type { DoilySpec, GenerateResult, Height, MotifId, RoundSpec, ShapeTarget } from './types';
import { composeVintage, composeZones, type Growth } from './mandala/grammar';
import { cutToRounds, cutToSize } from './size';
import { onlyHeights } from './heights';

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
  /** Fixed symmetry, or a [min, max] range to sample from (default [4, 16]). */
  symmetry?: number | [number, number];
  /** Finished rounds [min, max], counted as the pattern numbers them, when no size is asked (default [12, 18]). */
  rounds?: [number, number];
  /** 0 solid … 1 lacy (default 0.6): the share of dense and of open rounds drawn, and the chain lengths among equals. */
  lacy?: number;
  /** The stitch heights the design may use; fewer than all four is a limit on every round (heights.ts). */
  heights?: Height[];
  target?: ShapeTarget;
  terms?: 'US' | 'UK';
  /** Parameter set used to check flatness and the size (default: the default set). */
  params?: ParamSet;
  /**
   * Sampler version: 9 (2026-12-22) is the only one left. Kept in the constraints so a caller can say
   * which draw it means; it changes nothing.
   */
  version?: 9;
  /**
   * The finished diameter wanted, cm. The design is cut where its planned radius, with the tail and
   * edge, lands closest to it (size.ts). Absent: the layer count decides.
   */
  sizeCm?: number;
  /** false = rotation only (leaning zones allowed); default drawn once per seed (three in four mirrored). */
  mirror?: boolean;
  /**
   * The growth style. 'vintage' (docs/design_principles.md P1, P2): the count held, the chains
   * lengthening, one late ×3 – ×6 re-cut onto a solid band before a fine net; 'double': one ×2 or ×1.5
   * step. Absent: drawn, vintage growth about two times in three. Odd orders 5, 7, 11, 15 are drawn too.
   */
  growth?: Growth;
}

type W = Partial<Record<MotifId, number>>;
/**
 * "What comes next" weights between round motifs (the first sampler's Markov grammar). No sampler
 * draws from it now; the layer suggestions rank their candidates with it (suggest.ts).
 */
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

const int = (rnd: () => number, lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));

/** Orders "let the seed choose" draws (P16: odd orders as freely as even ones). */
export const V5_ORDERS = [4, 5, 6, 7, 8, 8, 10, 11, 12, 15] as const;

/** Default parameter set for the sampler's own checks when none is given. */
const DEFAULT_PARAMS = paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];

/**
 * A plausible random design for `seed` under the constraints (version 9). `raw: true` returns the
 * first draw unjudged (used by the tests to measure the planner on its own).
 */
export function randomSpec(seed: number, constraints: RandomConstraints = {}, opts: { raw?: boolean } = {}): DoilySpec {
  return randomSpecV9(seed, constraints, opts);
}

/**
 * Version 9 (2026-12-22): the settings mean what they say. The rounds asked for are the finished
 * pattern's (size.ts `cutToRounds`; before, layers, to which the planner added rounds); the texture
 * decides how many dense and open zones are drawn (grammar.ts `lacy`; before, only ties between chain
 * lengths); the stitch heights bind every round (engine 9). What a draw cannot meet is said in the
 * design's notes. The draws, the size cut and the judge are otherwise version 8's.
 *
 * Version 8 (issues G10, 2026-12-11): version 7's draws and judge on engine 8, whose rays, loop
 * anchors, wedges and parallel petals can also sit on mirror axes that fall between two stitches (the
 * commonest place a v7 doily with a size lost its mirror). Version 7 (generators v7,
 * docs/generators_v7_plan.md) was the compositions of version 6 on engine 7:
 *
 * - The mirror is chosen once per seed (three in four ask for one), not per draw, so the share of
 *   designs that are mirror-symmetric is what the seed asked for, as far as the stitches allow.
 * - With a size asked, each draw is cut where its finished radius lands closest to it (size.ts).
 * - Every draw is judged by the displayed flatness rule (v0.4.4) on its compiled pattern, then by
 *   size (within 10 %), then by whether it kept the mirror it asked for, then by how close it lands.
 *   A draw that keeps its mirror, lies flat and fits ends the search.
 */
function randomSpecV9(seed: number, c: RandomConstraints, opts: { raw?: boolean }): DoilySpec {
  const rnd = prng((seed * 2654435761 + 71) >>> 0);
  const params = c.params ?? DEFAULT_PARAMS;
  const target = c.sizeCm && c.sizeCm > 0 ? c.sizeCm : undefined;
  const mirror = c.mirror ?? rnd() < 0.75;
  const start = plansMade();
  const draw = (): DoilySpec => {
    const spec = { ...sampleV9(rnd, { ...c, mirror }, params, target), engine: 9 as const };
    spec.seed = seed;
    return spec;
  };
  if (opts.raw) return draw();
  // the rounds asked for, when no size decides them
  const range: [number, number] = target ? [0, Infinity] : roundsRange(c.rounds);
  const outside = (n: number) => (n < range[0] ? range[0] - n : n > range[1] ? n - range[1] : 0);
  const judged = new Map<DoilySpec, { r: GenerateResult; plans: number }>();
  const won = judgeDraws(draw, (spec) => {
    const p0 = plansMade();
    const r = generateDoily(spec, params);
    judged.set(spec, { r, plans: plansMade() - p0 });
    return { bad: badOf(r), cm: r.stats.diameterMm / 10, text: r.text, spec, off: outside(r.rounds.length) };
  }, { target, mirror, start, fitPlans: FIT_PLANS, symmetry: (s) => s.symmetry, quick: (s) => realMissesOf(s, params, planDoily(s, params, { backtrack: false })).length });
  // the page generates the design it is handed next: it gets the judge's result (issues G8)
  const j = judged.get(won);
  const n = j?.r.rounds.length ?? 0;
  if (j && outside(n)) {
    // no draw met the rounds asked for: the design says so (the notes change a header line only, and
    // the plan is kept, so writing it again costs next to nothing)
    return { ...won, notes: `${range[0] === range[1] ? range[0] : `${range[0]} to ${range[1]}`} rounds were asked for; this one takes ${n}.` };
  }
  if (j) handOffResult(won, params, j.r, j.plans);
  return won;
}

/** Rounds range (finished rounds), put in order and kept where the grammar can reach. */
export const ROUNDS_MIN = 3, ROUNDS_MAX = 30;
export function roundsRange(r: [number, number] | undefined): [number, number] {
  const [a, b] = r ?? [12, 18];
  const at = (x: number) => Math.min(ROUNDS_MAX, Math.max(ROUNDS_MIN, Math.round(x)));
  return [at(Math.min(a, b)), at(Math.max(a, b))];
}

/** A judged draw. `off`: rounds more or fewer than asked for (when no size is asked). */
export interface Judged<S> { spec: S; bad: number; cm: number; text: string; off?: number }
/** Rounds off their aim (as the generator reports them), 10 for a pattern with diagnostics, 5 for a lower order than drawn. */
export function badOf(r: { rounds: { class: string; aim: string }[]; diagnostics: unknown[] }): number {
  return r.rounds.filter((x) => x.class !== (x.aim === 'cup' ? 'cup' : x.aim) && x.class !== 'n/a').length + (r.diagnostics.length ? 10 : 0);
}

/**
 * The draw loop of the v7 samplers: draws in turn (a draw whose quick plan misses more than HOPELESS
 * rounds as the real check reads it is set aside), each judged; the best by (unflat rounds, outside
 * ±10 % of the size, lost its mirror, distance to the size) is kept. Stops at a draw that is flat, fits
 * and keeps its mirror; at one that is flat and fits once the sample has cost SAMPLE_PLANS plans; or
 * when RESCUE_PLANS are spent (`fitPlans`, when given: while the best draw is flat but misses the size or the
 * rounds, drawing goes on until that many). When no judged draw is flat, the set-aside ones are judged too.
 */
export function judgeDraws<S>(draw: () => S, judge: (s: S) => Judged<S>, o: { target?: number; mirror: boolean; start: number; symmetry: (s: S) => number; quick?: (s: S) => number; draws?: number; fitPlans?: number }): S {
  const key = (j: Judged<S>) => {
    const order = /^[CD](\d+)/.exec(j.text.match(/^symmetry: (.*)$/m)?.[1] ?? '')?.[1];
    const lower = order !== undefined && Number(order) % o.symmetry(j.spec) !== 0 ? 5 : 0;
    const lost = o.mirror && /^symmetry: C/m.test(j.text) ? 1 : 0;
    const miss = o.target ? Math.abs(j.cm - o.target) / o.target : j.off ?? 0;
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
      // a flat draw outside ±10 % of the size: drawing goes on to FIT_PLANS (doily version 8), else to RESCUE_PLANS
      if (spent() >= (o.fitPlans && b.k[0] === 0 && b.k[1] === 1 ? o.fitPlans : RESCUE_PLANS)) break;
    }
    drawStarted();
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
 * Version 7's draw (version 9 cuts it to finished rounds and weighs the zones by the texture):
 * vintage growth about two times in three, else the zone grammar's doubling; the round-catalogue
 * figures in the feature tier; cut to the size asked or, with none, to the rounds.
 */
function sampleV9(rnd: () => number, c: RandomConstraints, params: ParamSet, target?: number): DoilySpec {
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
  const range = roundsRange(c.rounds);
  const want = int(rnd, range[0], range[1]);
  const vintage = growth === 'vintage';
  const heightsAll = c.heights?.length ? c.heights : (['sc', 'hdc', 'dc', 'tr'] as Height[]);
  const vh = heightsAll.filter((h) => h !== 'tr');
  // fewer than all four heights is a limit on the whole design; vintage growth on its own only prefers
  // no tr where a layer leaves it open
  const only = onlyHeights(heightsAll);
  const heights = only ?? (vintage ? (vh.length ? vh : (['sc', 'dc'] as Height[])) : heightsAll);
  const cycles = 10;
  const zone = { n, mirror, mode: 'doily' as const, accent: false, cycles, lacy, ...(only ? { only } : {}) };
  const z = vintage
    ? composeVintage(rnd, { ...zone, catalogue3: true })
    : { ...composeZones(rnd, zone), tail: [] as RoundSpec[] };
  const base: Omit<DoilySpec, 'rounds'> = {
    symmetry: n, seed: undefined, terms: c.terms ?? 'US', target: c.target ?? { shape: 'flat' },
    style: { lacy, heights, ...(only ? { only } : {}) }, mirror, engine: 9,
  };
  if (target) {
    const sized = cutToSize(base, z.blocks, [...z.tail, ...z.edge], (target * 10) / 2, params);
    return { ...base, rounds: sized.rounds };
  }
  const afters = z.tail.length ? [[...z.tail, ...z.edge], z.edge] : [z.edge];
  return { ...base, rounds: cutToRounds(base, z.blocks, afters, want, range, params).rounds };
}

/** Rounds a draw's quick plan may miss (as the real check reads them) before it is set aside. */
export const HOPELESS = 2;
/**
 * Doily version 8: while the best draw is flat but lands outside ±10 % of the size asked, the sample
 * may cost this many plans (else RESCUE_PLANS) — engine 8's mirror placements can move a draw's cut
 * past 10 % (worsted, 18 cm, seed 9: 16.3 → 19.8 cm), and a later draw usually fits.
 */
export const FIT_PLANS = 150;
/** The plans one sample may cost before a flat, fitting draw ends it even if it lost its mirror. */
export const SAMPLE_PLANS = 30;
/**
 * The sample stops once it has cost this many plans: when every draw is unflat the best of them is
 * kept rather than every one searched in full (a mandala seed took 151 s before such a bound).
 */
export const RESCUE_PLANS = 3 * SAMPLE_PLANS;

/** Convenience: sample and generate in one go. */
export function surprise(seed: number, constraints: RandomConstraints, params: ParamSet) {
  const spec = randomSpec(seed, { ...constraints, params });
  return { spec, result: generateDoily(spec, params) };
}
