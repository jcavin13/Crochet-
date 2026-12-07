/**
 * "Surprise me": a seeded edging or insertion. A small grammar: a heading, one to three body layers
 * (a firm row is likely next to a lacy one), and for an edging a finishing row; parameters drawn
 * from each layer's options. Deterministic in the seed; a draw whose repeat comes out wider than
 * MAX_WIDTH stitches is drawn again from the same stream.
 */
import { LAYERS, BODY_ORDER_V1, EDGE_ORDER_V1 } from './layers';
import { solveRepeat } from './solve';
import { DEPTH_MAX } from './check';
import type { EdgingSpec, HeadingKind, Layer, LayerKind } from './types';

/** mulberry32 */
export function rng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const MAX_WIDTH = 24;

// rough row heights in sc heights (the stitch tables' ratios), for the scallop-depth rule
const H: Record<string, number> = { sc: 1, hdc: 1.37, dc: 2, tr: 2.95, dtr: 3.9, puff: 1.47, picot: 0.95 };
const HEAD_H: Record<HeadingKind, number> = { sc: 1, dc: 2, mesh: 2 };
function bodyHeight(l: Layer): number {
  const p = l.params ?? {};
  switch (l.kind) {
    case 'solid': return H[p.st ?? 'dc'];
    case 'mesh': case 'vstitch': return H[p.st === 'tr' ? 'tr' : 'dc'];
    case 'filet': return H.dc * (LAYERS.filet.rows?.(p) ?? 1);
    case 'clusters': return p.cluster === 'cl' ? H.dc : H.puff;
    default: return H.dc;
  }
}
function edgeHeight(l: Layer): number {
  const p = l.params ?? {};
  switch (l.kind) {
    case 'picot-scallops': return H.dc + H.picot;
    case 'points': return (p.size === 8 ? H.dtr : H.tr) + H.picot;
    case 'fringe': case 'crab': return H.sc;
    default: return H.dc;
  }
}

function weighted<T>(r: () => number, xs: [T, number][]): T {
  const tot = xs.reduce((s, [, w]) => s + w, 0);
  let x = r() * tot;
  for (const [v, w] of xs) { x -= w; if (x < 0) return v; }
  return xs[xs.length - 1][0];
}
const pickOf = <T,>(r: () => number, xs: T[]): T => xs[Math.floor(r() * xs.length)];

function layerOf(r: () => number, kind: LayerKind): Layer {
  const opts = LAYERS[kind].options({});
  return { kind, params: pickOf(r, opts) };
}

export function randomEdging(seed: number): EdgingSpec {
  const r = rng(seed);
  for (let tries = 0; ; tries++) {
    const kind = r() < 0.65 ? 'edging' as const : 'insertion' as const;
    const heading = weighted<HeadingKind>(r, [['sc', 3], ['dc', 2], ['mesh', 2]]);
    const n = weighted(r, [[1, 3], [2, 4], [3, 2]]);
    const body: Layer[] = [];
    let lacy = heading === 'mesh';
    for (let i = 0; i < n; i++) {
      const k = weighted<LayerKind>(r, BODY_ORDER_V1.map((b) => [b, b === 'solid' ? (lacy ? 4 : 1.5) : b === 'filet' ? (kind === 'insertion' ? 2 : 0.6) : lacy && b === 'mesh' ? 0.6 : 1.2] as [LayerKind, number]));
      body.push(layerOf(r, k));
      lacy = k !== 'solid' && k !== 'popcorn';
    }
    const spec: EdgingSpec = {
      v: 1, kind, heading, body, seed,
      length: { mode: 'repeats', repeats: 4 + Math.floor(r() * 9) },
      ...(kind === 'edging' ? { edge: layerOf(r, weighted(r, EDGE_ORDER_V1.map((e) => [e, e === 'crab' || e === 'fringe' ? 0.7 : 1.2] as [LayerKind, number]))) } : {}),
    };
    const layers = [...body, ...(spec.edge ? [spec.edge] : [])];
    const solved = solveRepeat(heading, layers);
    const deep = spec.edge ? edgeHeight(spec.edge) > DEPTH_MAX * (HEAD_H[heading] + body.reduce((s, l) => s + bodyHeight(l), 0)) : false;
    if ((solved.width <= MAX_WIDTH && !solved.clashes && !deep) || tries >= 40) {
      // let the solver choose widths where the draw made the repeat too wide
      if (tries >= 40) for (const l of layers) l.params = l.kind === 'filet' ? { motif: l.params?.motif } : l.kind === 'clusters' ? { cluster: l.params?.cluster } : {};
      return spec;
    }
  }
}
