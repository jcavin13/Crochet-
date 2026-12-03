/**
 * A border round the assembled piece — an estimate in words and counts. The joined piece is not
 * one stitch graph (joins are not expressible), so nothing here is compiled: the first round's
 * count comes from the free sides of the boundary motifs (their stitches per side, or the length
 * of a cut edge), plus one stitch in each motif corner either side of a seam; corners of the
 * outline follow the polygon rule — a corner that turns by θ gains 2·h·tan(θ/2) of edge per round
 * of height h, so it needs that many stitch widths more (convex) or fewer (concave).
 */
import { stitchParam, type ParamSet } from '../../params';
import { estimateYarnFromCounts } from '../../yarn';
import type { MotifDesign } from '../types';
import { boundsOf, DEG, outlineLoops, type FreeSeg, type OutlineLoop } from './geometry';
import type { Slot } from './model';
import type { BorderRoundKind } from './spec';

export const BORDER_ROUNDS: { kind: BorderRoundKind; name: string; st: 'sc' | 'hdc' | 'dc'; blurb: string; multiple?: string }[] = [
  { kind: 'sc', name: 'Single crochet', st: 'sc', blurb: 'A firm, neat edge; always the first round.' },
  { kind: 'hdc', name: 'Half double crochet', st: 'hdc', blurb: 'A little taller, still firm.' },
  { kind: 'dc', name: 'Double crochet', st: 'dc', blurb: 'Quick height; frames the motifs.' },
  { kind: 'shell', name: 'Shells', st: 'dc', blurb: '(sc, skip 2, 5 dc in next, skip 2) repeats: a scalloped edge.', multiple: 'a multiple of 6' },
  { kind: 'picot', name: 'Picot', st: 'sc', blurb: '(sc in next 3 sts, ch 3, sl st in 3rd ch from hook) repeats: a dainty finish; work it last.', multiple: 'a multiple of 3' },
];
export const BORDER_BY_KIND = Object.fromEntries(BORDER_ROUNDS.map((b) => [b.kind, b])) as Record<BorderRoundKind, (typeof BORDER_ROUNDS)[number]>;

export interface CornerGroup {
  /** turn angle, degrees (positive: outer corner, negative: inner corner) */
  turn: number;
  count: number;
  /** stitches gained (lost) at each such corner in each round */
  perRound: number[];
}

export interface BorderRoundPlan {
  n: number;
  kind: BorderRoundKind;
  color: string;
  stitches: number;
  keys: Record<string, number>;
  heightMm: number;
  text: string;
}

export interface BorderPlan {
  enabled: boolean;
  /** outline length of the assembled piece (all loops), mm */
  perimeterMm: number;
  loops: number;
  /** stitches along free motif sides (before corners and seams) */
  sideStitches: number;
  /** seam points on the outline */
  seams: number;
  corners: CornerGroup[];
  rounds: BorderRoundPlan[];
  /** added to each side of the finished size, mm */
  widthMm: number;
  meters: number;
  /** meters per colour key */
  byColor: Record<string, number>;
  stitches: number;
  text: string[];
  notes: string[];
}

const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;

function cornerName(t: number): string {
  const a = Math.round(Math.abs(t));
  return t > 0 ? `${a}° outer corner` : `${a}° inner corner`;
}

function roundKeys(kind: BorderRoundKind, n: number): Record<string, number> {
  switch (kind) {
    case 'shell': { const r = Math.max(1, Math.round(n / 6)); return { dc: 5 * r, sc: r, 'sl st': 1 }; }
    case 'picot': { const r = Math.max(1, Math.floor(n / 3)); return { sc: n, ch: 3 * r, 'sl st': r + 1 }; }
    default: return { [BORDER_BY_KIND[kind].st]: n, 'sl st': 1, 'turning ch': kind === 'sc' ? 1 : kind === 'hdc' ? 2 : 3 };
  }
}

/**
 * Plan the border. `free`: the free outline segments of the active slots; circle layouts pass
 * none and get a hull-based estimate.
 */
export function planBorder(rounds: { kind: BorderRoundKind; color: string }[], enabled: boolean, slots: Slot[], free: FreeSeg[], designOf: (slot: number) => MotifDesign | undefined, P: ParamSet, circles: boolean): BorderPlan {
  const w = stitchParam(P, 'sc').width;
  const empty: BorderPlan = { enabled: false, perimeterMm: 0, loops: 0, sideStitches: 0, seams: 0, corners: [], rounds: [], widthMm: 0, meters: 0, byColor: {}, stitches: 0, text: [], notes: [] };
  const list = rounds.length ? rounds : [{ kind: 'sc' as const, color: 'A' }];
  const notes: string[] = ['Estimate only: the assembled piece is not one stitch graph (the joins cannot be written in the notation), so the border is counted from the motif edges, not compiled.'];
  let perimeter = 0, side = 0, seams = 0, loopsN = 0;
  const groups = new Map<number, number>();
  let loops: OutlineLoop[] = [];
  if (circles) {
    // hull of the circles: the border bridges the scallops with chain loops
    const pts: [number, number][] = [];
    for (const s of slots) if (!s.off && s.shape === 'circle') for (let k = 0; k < 24; k++) pts.push([s.cx + s.size * Math.cos((k * 15) * DEG), s.cy + s.size * Math.sin((k * 15) * DEG)]);
    const hull = convexHull(pts);
    for (let i = 0; i < hull.length; i++) perimeter += Math.hypot(hull[(i + 1) % hull.length][0] - hull[i][0], hull[(i + 1) % hull.length][1] - hull[i][1]);
    side = Math.round(perimeter / w);
    loopsN = hull.length ? 1 : 0;
    notes.push('Circles: the first round bridges the scallops between circles with chain loops (about the hull of the piece); the count is from that outline, not from the circles\' stitches.');
  } else {
    loops = outlineLoops(free);
    loopsN = loops.length;
    for (const L of loops) {
      perimeter += L.length;
      for (const s of L.segs) {
        const d = designOf(s.slot);
        const spp = d?.edge.stitchesPerSide ?? Math.round(s.length / w);
        const sideMm = d?.edge.sideMm ?? s.length;
        side += Math.round((s.length / Math.max(1, sideMm)) * spp);
      }
      for (const v of L.vertices) {
        if (v.kind === 'seam') seams++;
        else if (v.kind === 'convex' || v.kind === 'concave') {
          const t = Math.round(v.turn / 5) * 5;
          groups.set(t, (groups.get(t) ?? 0) + 1);
        }
      }
    }
  }
  const corners: CornerGroup[] = [...groups.entries()].sort((a, b) => b[0] - a[0]).map(([turn, count]) => ({ turn, count, perRound: [] }));
  const roundPlans: BorderRoundPlan[] = [];
  let prev = 0, width = 0;
  // round 1: sides + one stitch in each motif corner at a seam + the corners themselves
  list.forEach((r, i) => {
    const def = BORDER_BY_KIND[r.kind] ?? BORDER_BY_KIND.sc;
    const h = stitchParam(P, def.st).height;
    let delta = 0;
    for (const g of corners) {
      const t = Math.abs(g.turn) * DEG;
      const raw = (2 * h * Math.tan(Math.min(t, 170 * DEG) / 2)) / w;
      const d = g.turn > 0 ? Math.round(raw) : -Math.min(Math.round(raw), i === 0 ? 1 : 2);
      g.perRound.push(d);
      delta += d * g.count;
    }
    let n: number;
    if (i === 0) n = side + 2 * seams + corners.reduce((a, g) => a + g.count * (g.turn > 0 ? 1 : 2), 0) + delta;
    else n = prev + delta;
    if (r.kind === 'shell') n = Math.max(6, Math.round(n / 6) * 6);
    if (r.kind === 'picot') n = Math.max(3, Math.round(n / 3) * 3);
    const keys = roundKeys(r.kind, n);
    const cornerWords = corners.map((g, k) => {
      const d = g.perRound[i];
      const what = d > 0 ? (r.kind === 'shell' || r.kind === 'picot' ? `work ${d} extra st${d > 1 ? 's' : ''} into the corner` : `${d + 1} ${def.st} in the corner st`) : d < 0 ? (d === -1 ? `${def.st}2tog across the corner` : `${def.st}3tog across the corner`) : `1 ${def.st} in the corner`;
      void k;
      return `at each of the ${plural(g.count, cornerName(g.turn))}: ${what}`;
    });
    let text: string;
    if (i === 0) {
      text = circles
        ? `Rnd 1 (${def.name.toLowerCase()}, colour ${r.color}): join at any circle; sc round the outer arc of each circle and ch across each gap to the next, about ${n} sts in all. Join.`
        : `Rnd 1 (${def.name.toLowerCase()}, colour ${r.color}): join in any corner. Work 1 sc in each stitch along every free motif side (${side} in all${loopsN > 1 ? `, on ${loopsN} edges` : ''}), 1 sc in each motif corner on either side of the ${plural(seams, 'seam')}${corners.length ? '; ' + cornerWords.join('; ') : ''}. Join: ${n} sts.`;
    } else {
      const base = r.kind === 'shell' ? `*sc in next st, skip 2 sts, 5 dc in next st, skip 2 sts* round` : r.kind === 'picot' ? `*sc in next 3 sts, ch 3, sl st in 3rd ch from hook* round` : `${def.st} in each st round`;
      text = `Rnd ${i + 1} (${def.name.toLowerCase()}, colour ${r.color}): ${base}${corners.length ? '; ' + cornerWords.join('; ') : ''}. ${def.multiple ? `Adjust to ${def.multiple} by skipping or doubling a stitch in the middle of a long side. ` : ''}Join: ${n} sts.`;
    }
    roundPlans.push({ n: i + 1, kind: r.kind, color: r.color, stitches: n, keys, heightMm: h, text });
    prev = n;
    width += h;
  });
  if (!enabled) return { ...empty, perimeterMm: perimeter, sideStitches: side, seams, corners, loops: loopsN, notes };
  const byColor: Record<string, number> = {};
  let meters = 0, stitches = 0;
  for (const r of roundPlans) {
    const m = estimateYarnFromCounts(r.keys, P).net.meters;
    byColor[r.color] = (byColor[r.color] ?? 0) + m;
    meters += m;
    stitches += Object.values(r.keys).reduce((a, b) => a + b, 0);
  }
  if (corners.some((g) => g.turn < 0)) notes.push('Inner (concave) corners: decrease there (sc2tog / dc2tog) so the border does not ruffle; outer corners increase. A honeycomb or zig-zag edge has both.');
  if (loopsN > 1 && !circles) notes.push(`${loopsN} separate edges (holes from switched-off slots, or separate pieces): each gets its own border.`);
  return {
    enabled: true, perimeterMm: perimeter, loops: loopsN, sideStitches: side, seams, corners, rounds: roundPlans, widthMm: width, meters, byColor, stitches,
    text: roundPlans.map((r) => r.text), notes,
  };
}

function convexHull(pts: [number, number][]): [number, number][] {
  if (pts.length < 3) return pts;
  const p = pts.slice().sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: number[], a: number[], b: number[]) => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [], upper: [number, number][] = [];
  for (const q of p) { while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop(); lower.push(q); }
  for (let i = p.length - 1; i >= 0; i--) { const q = p[i]; while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop(); upper.push(q); }
  return lower.slice(0, -1).concat(upper.slice(0, -1));
}

export { boundsOf };
