/**
 * Built-in sample motifs as MotifDesigns, made with the blanket studio's round engine
 * (core/blanket/round.ts) — granny / solid squares, hexagon, octagon, circle — plus a granny
 * triangle written here. They let the layout planner work before (and alongside) the motif
 * generator, and serve as test fixtures. Geometry follows the engine: across = flat-to-flat from
 * the last round's perimeter; yarn per round from its stitch counts (core/yarn).
 */
import { buildRounds, blanketParams, type Line, type RoundStyleId } from '../../blanket';
import { generatedNotation2 } from '../../notation';
import { stitchParam, type ParamSet } from '../../params';
import { estimateYarnFromCounts } from '../../yarn';
import { designMotif, solveTarget } from '../design';
import { partialMotif } from '../family';
import { MOTIF_PRESETS } from '../presets';
import type { MotifSpec } from '../spec';
import { SIDES_OF, type MotifBand, type MotifColor, type MotifDesign, type MotifShapeKind } from '../types';

export const SAMPLE_PREFIX = 'sample:';

const COLORS: MotifColor[] = [
  { key: 'A', name: 'Mustard', hex: '#e0b448' },
  { key: 'B', name: 'Coral', hex: '#e07a5f' },
  { key: 'C', name: 'Teal', hex: '#3d8f8a' },
  { key: 'D', name: 'Blush', hex: '#f2c6c2' },
  { key: 'E', name: 'Cream', hex: '#f4efe4' },
  { key: 'F', name: 'Navy', hex: '#2b3a55' },
];

/** Colour key of round i of r rounds: centre colours, the last round in the joining colour (E). */
const keyOf = (i: number, r: number) => (i === r - 1 ? 'E' : 'ABCD'[i % 4]);

function nodesOf(keys: Record<string, number>) { return Object.values(keys).reduce((a, b) => a + b, 0); }

function finish(o: {
  id: string; title: string; shape: MotifShapeKind; lines: Line[]; P: ParamSet; across: number; texture: MotifBand['texture'];
  stitchesPerSide: number; cornerKind: MotifDesign['edge']['cornerKind']; cornerChains?: number; stitch: string; note?: string;
}): MotifDesign {
  const n = SIDES_OF[o.shape];
  const R = o.lines.length;
  const apothem = o.across / 2;
  const total = o.lines.reduce((a, l) => a + l.height, 0) || 1;
  const k = apothem / total;
  let acc = 0;
  const bands: MotifBand[] = o.lines.map((l, i) => {
    const rInner = acc * k;
    acc += l.height;
    return {
      round: i, label: `Rnd ${i + 1}`, colorKey: keyOf(i, R), rInner, rOuter: acc * k,
      outline: n === 0 ? 'circle' : 'polygon',
      texture: i === 0 && o.texture === 'cluster' ? 'cluster' : i === R - 1 && o.texture !== 'cluster' ? 'ridge' : o.texture,
    };
  });
  const yarnByColor: Record<string, number> = {};
  o.lines.forEach((l, i) => {
    const m = estimateYarnFromCounts(l.keys, o.P).net.meters;
    const c = keyOf(i, R);
    yarnByColor[c] = (yarnByColor[c] ?? 0) + m;
  });
  const used = new Set(bands.map((b) => b.colorKey));
  const colors = COLORS.filter((c) => used.has(c.key));
  const text = generatedNotation2([
    `title: ${o.title}`,
    `colors: ${colors.map((c) => `${c.key} = ${c.name}`).join(', ')}`,
    '',
    ...o.lines.flatMap((l, i) => [`# Rnd ${i + 1}: colour ${keyOf(i, R)}`, `Rnd ${i + 1}: ${l.text}. ${l.count}`]),
    '',
    '# Fasten off and weave in the ends.',
  ].join('\n')).text; // notation 2 (notation.md 3.3): the same stitches
  const sideMm = n === 0 ? Math.PI * o.across : o.across * Math.tan(Math.PI / n);
  return {
    id: o.id, title: o.title, shape: o.shape, text,
    edge: {
      sides: n, stitchesPerSide: o.stitchesPerSide, cornerKind: o.cornerKind, cornerChains: o.cornerChains, stitch: o.stitch,
      sideMm, apothemMm: apothem, circumradiusMm: n === 0 ? apothem : apothem / Math.cos(Math.PI / n),
    },
    bands, colors, yarnByColor,
    stitches: o.lines.reduce((a, l) => a + nodesOf(l.keys), 0),
    flat: true, warnings: o.note ? [o.note] : [], paramsId: o.P.id, seed: 0,
    spec: { sample: o.id },
  };
}

const sts = (keys: Record<string, number>) => Object.entries(keys).filter(([k]) => k !== 'ch' && k !== 'sl st').reduce((a, [, v]) => a + v, 0);

/** A motif in one of the round engine's styles, `rounds` rounds. */
export function sampleFromRounds(style: Extract<RoundStyleId, 'granny-square' | 'solid-square' | 'mitred-square' | 'hexagon' | 'octagon' | 'circle'>, rounds: number, P: ParamSet, id?: string, title?: string): MotifDesign {
  const b = buildRounds({ style, textures: [], corner: 'auto', widthMm: 1e9, heightMm: 1e9, P, color: () => 'A', maxRounds: rounds });
  const last = b.lines[b.lines.length - 1];
  const shape: MotifShapeKind = style === 'hexagon' ? 'hexagon' : style === 'octagon' ? 'octagon' : style === 'circle' ? 'circle' : 'square';
  const n = SIDES_OF[shape];
  // the round's stitch count, as written: "(60 sts, …)" / "(64)"
  const total = Number(/\d+/.exec(last.count)?.[0] ?? sts(last.keys));
  const granny = style === 'granny-square' || b.lines.length === 1;
  const name = { 'granny-square': 'Granny square', 'solid-square': 'Solid square', 'mitred-square': 'Mitred square', hexagon: 'Hexagon', octagon: 'Octagon', circle: 'Circle' }[style];
  return finish({
    id: id ?? `${SAMPLE_PREFIX}${style}-${rounds}`, title: title ?? `${name}, ${rounds} rounds (sample)`, shape, lines: b.lines, P, across: b.widthMm,
    texture: style === 'granny-square' ? 'cluster' : 'solid',
    stitchesPerSide: n === 0 ? total : granny ? Math.round(total / n) : Math.round((total - n) / n),
    cornerKind: n === 0 ? 'none' : granny ? 'ch-sp' : 'stitch', cornerChains: n && granny ? 2 : undefined,
    stitch: style === 'mitred-square' ? 'sc' : 'dc',
  });
}

/** Granny triangle: (3 dc, ch 3, 3 dc) corners, 3-dc groups in the ch-1 spaces. */
export function sampleTriangle(rounds: number, P: ParamSet, id?: string): MotifDesign {
  const lines: Line[] = [];
  const h = stitchParam(P, 'dc').height;
  for (let k = 1; k <= rounds; k++) {
    if (k === 1) {
      lines.push({ label: 'Rnd', n: 1, text: 'ch 4, join to form ring, ch 3 (counts as dc), 2 dc in ring, ch 3, *3 dc in ring, ch 3* x2, join', count: '(9 dc, 3 ch-3 sps)', keys: { ch: 13, 'sl st': 2, 'turning ch': 3, dc: 8 }, color: 'A', section: 'rounds', height: h });
      continue;
    }
    const mid = k - 2;
    const side = mid > 0 ? `(ch 1, 3 dc in next ch-1 sp) x${mid}, ` : '';
    lines.push({
      label: 'Rnd', n: k, color: 'A', section: 'rounds', height: h,
      text: `sl st in next 2 sts, sl st in next ch-3 sp, ch 3 (counts as dc), (2 dc, ch 3, 3 dc) in same sp, *${side}ch 1, (3 dc, ch 3, 3 dc) in next ch-3 sp* x2, ${side}ch 1, join`,
      count: `(${9 * k} dc, ${3 * (k - 1)} ch-1 sps, 3 ch-3 sps)`,
      keys: { 'sl st': 5, 'turning ch': 3, dc: 9 * k - 1, ch: 9 + 3 * (k - 1) },
    });
  }
  const per = 3 * rounds;
  const sideMm = per * stitchParam(P, 'dc').width + 3 * stitchParam(P, 'ch').width;
  const across = sideMm / Math.tan(Math.PI / 3); // 2 × apothem
  return finish({
    id: id ?? `${SAMPLE_PREFIX}triangle-${rounds}`, title: `Granny triangle, ${rounds} rounds (sample)`, shape: 'triangle', lines, P, across,
    texture: 'cluster', stitchesPerSide: per, cornerKind: 'ch-sp', cornerChains: 3, stitch: 'dc',
  });
}

/** Rounds of `style` whose side comes closest to `sideMm`. */
export function sampleMatching(style: 'solid-square' | 'granny-square' | 'mitred-square' | 'hexagon' | 'octagon' | 'triangle', sideMm: number, P: ParamSet, id?: string): MotifDesign {
  let best: MotifDesign | undefined;
  for (let r = 1; r <= 14; r++) {
    const d = style === 'triangle' ? sampleTriangle(r, P) : sampleFromRounds(style, r, P);
    if (!best || Math.abs(d.edge.sideMm - sideMm) < Math.abs(best.edge.sideMm - sideMm)) best = d;
    if (d.edge.sideMm > sideMm * 1.4) break;
  }
  return id ? { ...best!, id } : best!;
}

/**
 * A filler solved by the motif generator (core/motif) to meet `to` stitch for stitch: the same
 * stitches per side and the side length as close as the rounds allow (the hexagon's triangle and
 * square for 3.6.3.6 / 3.4.6.4 layouts).
 */
export function sampleFitted(shape: 'triangle' | 'square', to: MotifDesign, P: ParamSet, id: string, title: string): MotifDesign {
  const spec: MotifSpec = {
    v: 1, shape, title, colorPlan: { kind: 'centre-rings-edge' }, palette: COLORS.slice(0, 5),
    layers: [{ kind: 'solid-start', params: shape === 'triangle' ? { per: 3 } : { per: 2 } }, { kind: 'solid' }, { kind: 'edge', params: { st: to.edge.stitch === 'sc' || to.edge.stitch === 'hdc' ? to.edge.stitch : 'dc' } }],
    target: { stitchesPerSide: to.edge.stitchesPerSide, sideMm: to.edge.sideMm },
  };
  const d = solveTarget(spec, P);
  const { extras: _e, target: _t, pattern: _p, ...plain } = d as typeof d & { pattern?: unknown };
  return { ...plain, id, title: `${title} (sample)` };
}

/**
 * A granny hexagon from the motif generator and its half (worked in rows from a ring), so a
 * honeycomb can be straightened with real half motifs that compile and join.
 */
function grannyHexagonPair(P: ParamSet): MotifDesign[] {
  try {
    const preset = MOTIF_PRESETS.find((p) => p.id === 'granny-hexagon');
    if (!preset) return [];
    const whole = designMotif(preset.spec, P);
    const half = partialMotif(whole, 'half', P);
    const strip = (d: MotifDesign, id: string, title: string, extra: Partial<MotifDesign> = {}): MotifDesign => {
      const { pattern: _p, ...rest } = d as MotifDesign & { extras?: unknown; target?: unknown };
      delete (rest as { extras?: unknown }).extras;
      delete (rest as { target?: unknown }).target;
      return { ...rest, id, title, ...extra };
    };
    const out = [strip(whole, `${SAMPLE_PREFIX}granny-hexagon`, 'Granny hexagon (sample)')];
    if (half) out.push(strip(half, `${SAMPLE_PREFIX}granny-hexagon-half`, 'Half granny hexagon (sample)', { part: 'half', parentTitle: `${SAMPLE_PREFIX}granny-hexagon` }));
    return out;
  } catch { return []; }
}

let cache: { key: string; list: MotifDesign[] } | undefined;

/** The built-in samples for a param set (default: worsted). Stable ids. */
export function sampleMotifs(paramsId = 'worsted-4_5.0mm'): MotifDesign[] {
  if (cache?.key === paramsId) return cache.list;
  const P = blanketParams(paramsId);
  const oct = sampleFromRounds('octagon', 7, P, `${SAMPLE_PREFIX}octagon`, 'Octagon (sample)');
  const hex = sampleFromRounds('hexagon', 4, P, `${SAMPLE_PREFIX}hexagon`, 'Hexagon (sample)');
  const list = [
    sampleFromRounds('granny-square', 5, P, `${SAMPLE_PREFIX}granny`, 'Granny square (sample)'),
    sampleFromRounds('solid-square', 4, P, `${SAMPLE_PREFIX}solid`, 'Solid square (sample)'),
    hex,
    oct,
    { ...sampleMatching('mitred-square', oct.edge.sideMm, P, `${SAMPLE_PREFIX}small-square`), title: 'Small square to fit the octagon (sample)' },
    sampleTriangle(4, P, `${SAMPLE_PREFIX}triangle`),
    sampleFitted('triangle', hex, P, `${SAMPLE_PREFIX}triangle-small`, 'Triangle to fit the hexagon'),
    sampleFitted('square', hex, P, `${SAMPLE_PREFIX}square-hex`, 'Square to fit the hexagon'),
    sampleFromRounds('circle', 4, P, `${SAMPLE_PREFIX}circle`, 'Circle (sample)'),
    ...grannyHexagonPair(P),
  ];
  cache = { key: paramsId, list };
  return list;
}

export const isSample = (d: Pick<MotifDesign, 'id'>) => !!d.id?.startsWith(SAMPLE_PREFIX);
