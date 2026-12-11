/**
 * "Surprise me" for mandalas: a seeded composition by the zone grammar (grammar.ts), cut to a target
 * diameter, on engine 8 (version 6, issues G10). Deterministic per seed within one version of the app (seed
 * contract, decision 65); the earlier samplers (versions 1–4: the band grammar, the zone grammar's
 * first three draws) were removed in generators v7. Also the layer-stack helpers "make it bigger /
 * smaller", which draw a textured band of their own.
 */
import { paramSetById, paramsFile, type ParamSet } from '../../params';
import { plansMade, realMissesOf } from '../generate';
import { MOTIFS } from '../motifs';
import { badOf, judgeDraws, prng } from '../random';
import { cutToSize } from '../size';
import type { RoundParams, ShapeTarget } from '../types';
import { MANDALA_PALETTES, paletteOf } from './colors';
import { engineSpec, generateMandala, planMandala } from './generate';
import { composeVintage, composeZones, type Growth } from './grammar';
import type { MandalaColorPlan, MandalaRound, MandalaSpec } from './types';

export interface MandalaConstraints {
  /** Fixed symmetry, or the orders to choose from (default ORDERS). */
  symmetry?: number | number[];
  /** Wanted diameter, cm (default 30). */
  sizeCm?: number;
  /** Yarn and hook the size is planned for (default worsted). */
  params?: ParamSet;
  /** Palette (default: drawn from the ready palettes). */
  paletteId?: string;
  /** Colour plan (default: one colour with the accent on one band or the hub). */
  colorPlan?: MandalaColorPlan;
  target?: ShapeTarget;
  terms?: 'US' | 'UK';
  /**
   * Sampler version: 6 is the only one left (version 5's draws on engine 8, issues G10). Kept in the
   * constraints so a caller can say which draw it means; any other value draws version 6.
   */
  version?: 6;
  /** false = rotation only (leaning zones allowed); default drawn once per seed (three in four mirrored). */
  mirror?: boolean;
  /**
   * The growth style. 'vintage' (docs/design_principles.md P1, P2): the count held, one late ×3 – ×6
   * re-cut onto a solid band before a fine net; 'double': one ×2 or ×1.5 step. Absent: drawn, vintage
   * growth about two times in three. Odd orders 5, 7, 11 and 15 are drawn too.
   */
  growth?: Growth;
}

const DEFAULT_PARAMS = paramSetById('worsted-4_5.0mm') ?? paramSetById(paramsFile.default_set) ?? paramsFile.sets[0];

type R = () => number;
const choose = <T>(r: R, xs: readonly T[]): T => xs[Math.floor(r() * xs.length)];
const L = (motif: MandalaRound['motif'], prefer?: RoundParams, params?: RoundParams): MandalaRound =>
  ({ motif, ...(prefer ? { prefer } : {}), ...(params ? { params } : {}) });

/** Rounds that leave chain spaces (a solid-only round after them needs a straightening round). */
const LEAVES_SPACES = new Set(['moss', 'popcorns', 'granny', 'vstitch', 'clusters', 'puffs', 'shells', 'mesh', 'spokes']);
/** Heavy textures: never two in a row. */
export const HEAVY = new Set(['crunch', 'moss', 'popcorns', 'accent', 'granny', 'vstitch', 'clusters', 'puffs', 'relief', 'scallops', 'shells']);
/**
 * Edging rounds: the band grammar's edgings (picot, fans, rim: in saved designs and presets), and
 * every motif whose texture is an edge (picot loops, graduated points, flames…). Read only by "make it
 * bigger / smaller" (edgeStart); with the band grammar's list alone those appended rounds after a
 * zone edging and took the edging off (audit 2 §4.3).
 */
export const EDGES = new Set<string>(['picot', 'fans', 'rim', ...Object.values(MOTIFS).filter((m) => m.texture === 'edge').map((m) => m.id)]);

export const plain = (r: R): MandalaRound => (r() < 0.3 ? L('ridge', { st: choose(r, ['sc', 'hdc'] as const) }) : L('solid', { st: choose(r, ['sc', 'hdc', 'hdc', 'dc', 'dc'] as const) }));

/** One textured band: the texture round(s), then what closes it. */
export function textureBand(r: R): MandalaRound[] {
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
export interface SampleOptions {
  /** One draw, no retry on a round that misses flat (the tests measure the solver with it). */
  raw?: boolean;
}

/**
 * A random mandala for `seed` under the constraints, deterministic within one version of the app.
 * Version 6 (2026-12-11, issues G10): version 5's draws and judge on engine 8. Version 5 (generators
 * v7, docs/generators_v7_plan.md), on engine 7: the mirror is chosen once per
 * seed (three in four ask for one); each draw is cut where its finished radius, tail and edge
 * included, lands closest to the size asked (size.ts); draws are judged by the displayed flatness
 * rule (v0.4.4), then size (within 10 %), then whether they kept their mirror (judgeDraws).
 */
export function randomMandala(seed: number, c: MandalaConstraints = {}, opts: SampleOptions = {}): MandalaSpec {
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
  }, { target: want, mirror, start, draws: DRAWS, symmetry: (s) => s.symmetry, quick: (s) => realMissesOf(engineSpec(s), params, planMandala(s, params, { backtrack: false })).length });
}

/**
 * One draw: vintage growth (about two times in three) or the zone grammar's doubling, the
 * round-catalogue figures in the feature tier, cut to the size.
 */
function sampleV5(r: R, seed: number, c: MandalaConstraints, params: ParamSet, want: number): MandalaSpec {
  const syms = typeof c.symmetry === 'number' ? [c.symmetry] : c.symmetry?.length ? c.symmetry : ORDERS;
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
    style: { lacy: 0.15, heights: vintage ? ['sc', 'hdc', 'dc'] : ['sc', 'hdc', 'dc', 'tr'] }, mirror, engine: 8,
  };
  const { rounds: _r, ...es } = engineSpec({ ...base, rounds: [] });
  const sized = cutToSize(es, z.blocks, [...z.tail, ...z.edge], (want * 10) / 2, params);
  return { ...base, rounds: sized.rounds };
}

/** The most draws one sample takes. */
const DRAWS = 10;

/** Orders drawn when the seed chooses (P16: odd orders as freely as even ones). */
export const ORDERS = [5, 6, 7, 8, 8, 10, 11, 12, 15];

/* ------------------------------------------------------------------ bigger / smaller */

/** Index of the first edging layer (the trailing run of edging rounds), or rounds.length. */
export function edgeStart(rounds: MandalaRound[]): number {
  let k = rounds.length;
  // a last round of scallops is the edging: pointed (the band grammar of the first sampler, still in
  // saved designs and presets) or round (the zone grammar)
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
