/**
 * "Surprise me" for motifs: a seeded sampler over shapes, centres, shaping rounds, body layers and
 * edges, tilted by the lacy ↔ solid slider. Everything numeric is left to the flatness solver.
 * Deterministic: the same seed and constraints always give the same spec.
 */
import { prng } from '../generate/random';
import { paramSetById, type ParamSet } from '../params';
import { designMotif } from './design';
import { MOTIF_PALETTES } from './colors';
import { LAYERS } from './layers';
import type { ColorPlanKind, LayerKind, MotifLayer, MotifSpec } from './spec';
import { SIDES_OF, type MotifShapeKind } from './types';

export interface MotifConstraints {
  shape?: MotifShapeKind | MotifShapeKind[];
  /** Total rounds [min, max] (default [4, 7]). */
  rounds?: [number, number];
  /** 0 solid … 1 lacy (default 0.5). */
  lacy?: number;
  /** Number of colours [min, max] (default [2, 5]). */
  colors?: [number, number];
  /** Wanted size across, cm (solved by the target solver). */
  acrossCm?: number;
  /**
   * Sampler version: 1 (default) the original draws, kept so saved seeds give the same motif; 2 can
   * also finish with a crab-stitch edge; 3 adds the round-three elements (a tall-stitch cross start,
   * turned ridge rounds, mesh borders, popcorn rows, loop-fringe and picot-scallop edges); 4 draws
   * exactly as 3 and makes the motif with generator 2 (`MotifSpec.gen`: octagon grannies worked like a
   * real granny, issue M10); 5 adds flower centres (popcorns, clusters, puffs or bobbles in the
   * ring) to the polygon starts, also with generator 2; 6 adds the round-four elements (spoke wheels,
   * circle to square with bridged corners, blocks and bars with a deep fan border, lacy corners),
   * makes the motif with generator 3 (planner lookahead) and looks ahead itself: a draw whose plan
   * cannot lie flat is drawn again (up to three times, from the same seeded stream).
   */
  version?: 1 | 2 | 3 | 4 | 5 | 6;
  /** Version 6: the yarn the look-ahead plans with (default worsted, 5 mm). */
  params?: ParamSet;
}

const SHAPES: MotifShapeKind[] = ['square', 'square', 'hexagon', 'hexagon', 'triangle', 'octagon', 'circle', 'pentagon'];

type W = Partial<Record<LayerKind, number>>;
function pick<T extends string>(rnd: () => number, w: Partial<Record<T, number>>): T {
  const e = Object.entries(w).filter(([, v]) => (v as number) > 0) as [T, number][];
  const total = e.reduce((a, [, v]) => a + v, 0);
  let x = rnd() * total;
  for (const [k, v] of e) { x -= v; if (x <= 0) return k; }
  return e[e.length - 1][0];
}
const int = (rnd: () => number, lo: number, hi: number) => lo + Math.floor(rnd() * (hi - lo + 1));

export function randomMotif(seed: number, c: MotifConstraints = {}): MotifSpec {
  const rnd = prng(seed * 7 + 3);
  let spec = drawSpec(rnd, seed, c);
  if (c.version === 6) {
    // look ahead: a plan with a round that cannot lie flat is drawn again (issue M14)
    const P = c.params ?? paramSetById('worsted-4_5.0mm')!;
    for (let k = 0; k < 3 && !planFlat(spec, P); k++) spec = drawSpec(rnd, seed, c);
  }
  return spec;
}

/** The made motif lies flat (the checker's verdict, corners included) and is seen as its polygon, with its
 * corners in at least half its polygon rounds (the planner's generator-3 declaration, M12). */
function planFlat(spec: MotifSpec, P: ParamSet): boolean {
  try {
    const d = designMotif(spec, P);
    return d.flat && (spec.shape === 'circle' || (!!d.extras.flatness?.polygon && !!d.extras.plan.guided));
  } catch { return false; }
}

function drawSpec(rnd: () => number, seed: number, c: MotifConstraints): MotifSpec {
  const shapes = Array.isArray(c.shape) ? c.shape : c.shape ? [c.shape] : SHAPES;
  const shape = shapes[int(rnd, 0, shapes.length - 1)];
  const n = SIDES_OF[shape];
  const lacy = c.lacy ?? 0.5;
  const v6 = c.version === 6;
  const v5 = c.version === 5 || v6;
  const v4 = c.version === 4 || v5;
  const v3 = c.version === 3 || v4;
  const v2 = c.version === 2 || v3;
  const [rLo, rHi] = c.rounds ?? [4, 7];
  const R = Math.max(2, int(rnd, Math.max(2, rLo), Math.max(rLo, rHi)));
  // layers that cannot be made flat on this polygon (LayerInfo.sides) are left out
  const fits = (k: LayerKind) => !n || !LAYERS[k].sides || LAYERS[k].sides!.includes(n);
  const tilt = (w: W, lacyKinds: LayerKind[]): W => Object.fromEntries(Object.entries(w).map(([k, v]) => [k, fits(k as LayerKind) ? (v as number) * (lacyKinds.includes(k as LayerKind) ? 0.3 + 1.4 * lacy : 0.3 + 1.4 * (1 - lacy)) : 0])) as W;
  const layers: MotifLayer[] = [];
  let m: number;
  if (!n) {
    m = [6, 8, 12][int(rnd, 0, 2)];
    layers.push({ kind: 'ring', params: { st: rnd() < 0.7 ? 'dc' : 'hdc' } });
    while (layers.length < R - 1) layers.push({ kind: pick(rnd, tilt({ band: 3, spokes: 1, clusters: 1, puffs: 0.7, loops: 1, popcorns: 0.5, wheel: 0.5 }, ['spokes', 'loops', 'wheel', 'clusters', 'puffs'])) });
    if (R > 1) {
      const lacyLast = ['loops', 'spokes', 'wheel', 'clusters', 'puffs', 'popcorns'].includes(layers[layers.length - 1].kind);
      layers.push({ kind: pick(rnd, { edge: 3, 'edge-picot': 1, 'edge-shell': 0.7, ...(v2 ? { 'edge-crab': 0.8 } : {}), ...(v3 ? { 'edge-fringe': 0.6, 'edge-scallop': lacyLast ? 0.8 : 0 } : {}) }) });
    }
  } else {
    const ks = [1, 2, 3, 4].filter((k) => k * n <= 16);
    m = n * ks[int(rnd, 0, ks.length - 1)];
    // (the motif declares its shape, so the checker sees a 2- or 3-round granny square's corners too)
    const cross = v3 && n <= 6 ? 1.2 : 0;
    // version 5: a flower centre of popcorns, clusters, puffs or bobbles (generator 2's vocabulary, round 3)
    const flower = v5 ? { flower: 1.5 } : {};
    // version 6: a wheel of tall spokes (squared in one round by bridged corners when it has the spaces)
    const wheel = v6 ? { wheel: 1.4 } : {};
    const path = R <= 3 ? pick(rnd, { granny: fits('granny') ? 3 : 0, solid: 2.5, cross, ...flower, ...wheel } as Record<string, number>) : pick(rnd, { granny: fits('granny') ? 3 : 0, solid: 2.5, centre: 3, cross, ...flower, ...wheel } as Record<string, number>);
    if (path === 'granny') layers.push({ kind: 'granny-start' });
    else if (path === 'flower') layers.push({ kind: 'flower-start', params: { st: (['pc', 'cl', 'puff', 'bobble'] as const)[int(rnd, 0, 3)] } });
    else if (path === 'wheel') {
      const per = n === 4 ? [2, 3, 4, 4][int(rnd, 0, 3)] : n <= 6 ? [2, 3][int(rnd, 0, 1)] : 2;
      layers.push({ kind: 'wheel-start', params: { per } });
      if (per >= 3 && R >= 3 && rnd() < 0.7) layers.push({ kind: 'bridge' });
    } else if (path === 'cross') { layers.push({ kind: 'cross-start' }); layers.push({ kind: 'solid', params: { st: 'sc' } }); }
    else if (path === 'solid') layers.push({ kind: 'solid-start' });
    else {
      layers.push({ kind: 'ring', params: { st: 'dc' } });
      const centres = R >= 6 ? int(rnd, 0, 2) : R >= 5 ? int(rnd, 0, 1) : 0;
      for (let i = 0; i < centres; i++) layers.push({ kind: pick(rnd, tilt({ band: 2, spokes: 1, starburst: 1, clusters: 1, popcorns: 0.6, puffs: 0.6, wheel: 0.6 }, ['spokes', 'starburst', 'clusters', 'wheel', 'puffs'])) });
      layers.push({ kind: pick(rnd, tilt({ 'shape-granny': 2, 'shape-graded': 1.5, 'shape-pins': 1.5, 'shape-clusters': 0.7 }, ['shape-granny', 'shape-clusters'])) });
    }
    const bodyW: W = path === 'granny' || path === 'flower' || path === 'wheel'
      ? { granny: 4, solid: 1, lace: 0.5, 'cluster-row': 0.5, mesh: 0.5 }
      : { solid: 3, granny: 1.5, ridge: 1, crunch: 1, moss: 1, mesh: 0.8, 'cluster-row': 0.7, 'puff-row': 0.5, 'bobble-row': 0.5, lace: 0.6, shells: 0.5, vstitch: 0.4 };
    const lacyKinds: LayerKind[] = ['granny', 'lace', 'mesh', 'moss', 'cluster-row', 'puff-row', 'shells', 'vstitch', 'mesh-border', 'popcorn-row'];
    // version 3: turned ridges only straight after a solid round (they need stitches below)
    const SOLIDISH: LayerKind[] = ['solid-start', 'solid', 'ridge', 'turned', 'crunch'];
    // version 6: blocks and bars after a solid round, in the round before the edge (a fan border follows)
    const bodyOf = (): W => (v3 ? { ...bodyW, 'mesh-border': 0.5, 'popcorn-row': 0.6, turned: SOLIDISH.includes(layers[layers.length - 1].kind) ? 1.2 : 0, ...(v6 ? { 'block-bar': SOLIDISH.includes(layers[layers.length - 1].kind) && layers.length === R - 2 ? 2.5 : 0 } : {}) } : bodyW);
    while (layers.length < R - 1) {
      const kind = pick(rnd, tilt(bodyOf(), lacyKinds));
      // version 6: lacy corners (three loops round the point) on some lace and mesh-border rounds
      layers.push(v6 && (kind === 'lace' || kind === 'mesh-border') && rnd() < 0.4 ? { kind, params: { corner: 'lp-2-3' } } : { kind });
    }
    const spaced = ['lace', 'mesh', 'moss', 'mesh-border', 'popcorn-row', 'cluster-row', 'puff-row'].includes(layers[layers.length - 1].kind);
    if (layers.length < R) layers.push({ kind: pick(rnd, { edge: 4, 'edge-granny': fits('edge-granny') && layers.some((l) => l.kind === 'granny') ? 1.5 : 0, 'edge-picot': fits('edge-picot') ? 0.6 : 0, 'edge-shell': 0.4, ...(v2 ? { 'edge-crab': 0.8 } : {}), ...(v3 ? { 'edge-fringe': 0.5, 'edge-scallop': spaced ? 0.6 : 0 } : {}), ...(v6 ? { 'edge-fans': layers[layers.length - 1].kind === 'block-bar' ? 8 : 0 } : {}) }) });
  }
  const [cLo, cHi] = c.colors ?? [2, 5];
  const pal = MOTIF_PALETTES[int(rnd, 0, MOTIF_PALETTES.length - 1)];
  const k = Math.min(pal.colors.length, int(rnd, cLo, cHi));
  const plan = pick(rnd, { each: 2, 'centre-rings-edge': 2, random: 1, gradient: 1, single: 0.5 } as Record<ColorPlanKind, number>);
  return {
    v: 1, shape, repeats: m, layers, lacy, seed, palette: pal.colors.slice(0, k), colorPlan: { kind: plan, seed }, ...(v6 ? { gen: 3 as const } : v4 ? { gen: 2 as const } : {}),
    ...(c.acrossCm ? { target: { acrossMm: c.acrossCm * 10 } } : {}),
  };
}
