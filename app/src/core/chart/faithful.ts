/**
 * Is the finished layout a faithful chart? (issue C-vine-leaf, 2026-12-09)
 *
 * Some pieces cannot be laid out by the radial / rows layout: a leaf worked in turned rounds on three
 * unequal loops (Riego's vine leaf) is put on a circle, and the stems of a round then run from loops
 * on one side of the centre to tops on the other, across each other. Such a drawing is not a chart
 * of the piece; the Chart view shows a notice instead (features/chart).
 *
 * The test is geometric and reads only the finished layout. In a chart, the stems of one round stand
 * side by side: a stem may touch its neighbours (a fan shares its foot; a crossed pair crosses once)
 * and a few may cross where a round meets its seam, but a stem does not cut through several others.
 * A round fails when at least `MIN_TANGLED` of its stems, and at least `TANGLED_SHARE` of them, each
 * cross `MIN_CROSSINGS` or more other stems of the same round. Only stems that are drawn count, one
 * per leg (leg → top): a plain single crochet is drawn as its cross alone, and spikes, whose legs
 * reach down past the round below by design, are left out.
 *
 * Measured 2026-12-09 over the corpus, the fixtures, every preset and 200 generated designs per
 * designer (docs/issues.md, C-vine-leaf): the vine leaf's round 2 has 60 of 60 drawn stems tangled
 * (598 crossing pairs). The highest share in a correctly drawn chart is 0.09 in the corpus, fixtures
 * and presets, and 0.29 in the generated designs (a random edging whose long stitches cross in X's).
 *
 * Given the stitch graph too, the layout is also checked against it, stitch by stitch (check.ts).
 */
import { chartFaults, type ChartFault } from './check';
import type { Graph } from '../graph';
import type { ChartLayout, ChartNode, Pt } from './types';

/** A stem counts as tangled when it crosses at least this many other stems of its round. */
export const MIN_CROSSINGS = 3;
/** A round fails when at least this share of its stems are tangled… */
export const TANGLED_SHARE = 0.5;
/** …and at least this many. */
export const MIN_TANGLED = 6;

/** A round with at least this share of its stitches drawn wrong is not shown as a chart. */
export const ROUND_WRONG = 0.25;

export interface RoundTangle { round: number; stems: number; tangled: number; pairs: number }

export interface ChartVerdict {
  /** True when no round fails the test and nothing in the drawing is wrong. */
  faithful: boolean;
  /** The worst round by tangled share (absent when no round has a tangled stem). */
  worst?: RoundTangle;
  /** Every failing round. */
  failing: RoundTangle[];
  /** Every other fault found against the stitch graph (check.ts); empty when no graph was given. */
  faults: ChartFault[];
  /**
   * Rounds too wrong to show, in order: tangled, with a stitch missing or nowhere, crowded beyond
   * reading, or with `ROUND_WRONG` or more of the stitches drawn wrong. A round with fewer faults is
   * drawn, with a note.
   */
  unusable: number[];
}

interface Seg { a: Pt; b: Pt; minX: number; maxX: number; minY: number; maxY: number }

const orient = (p: Pt, q: Pt, r: Pt) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
const EPS = 1e-6;
/** Proper crossing: the two segments cut each other at a point inside both (touching or sharing an end does not count). */
function crosses(s: Seg, t: Seg): boolean {
  const d1 = orient(t.a, t.b, s.a), d2 = orient(t.a, t.b, s.b);
  if (!((d1 > EPS && d2 < -EPS) || (d1 < -EPS && d2 > EPS))) return false;
  const d3 = orient(s.a, s.b, t.a), d4 = orient(s.a, s.b, t.b);
  return (d3 > EPS && d4 < -EPS) || (d3 < -EPS && d4 > EPS);
}

/** The tangle of one round's stems. */
export function roundTangle(nodes: ChartNode[], round: number, first: number, last: number): RoundTangle {
  const segs: Seg[] = [];
  for (let id = Math.max(0, first); id <= last && id < nodes.length; id++) {
    const n = nodes[id];
    if (!n || n.round !== round || n.kind !== 'stitch' || n.spike || n.symbol.spike || !n.legs.length) continue;
    // (a plain sc is drawn as its cross at the top only: its leg is not drawn, symbols.ts)
    if ((n.symbol.base === 'sc' || n.symbol.base === 'rsc') && n.symbol.legs === 1 && !n.fan) continue;
    const b = { x: n.x, y: n.y };
    for (const a of n.legs) {
      if (!Number.isFinite(a.x) || !Number.isFinite(a.y) || !Number.isFinite(b.x) || !Number.isFinite(b.y)) continue;
      segs.push({ a, b, minX: Math.min(a.x, b.x), maxX: Math.max(a.x, b.x), minY: Math.min(a.y, b.y), maxY: Math.max(a.y, b.y) });
    }
  }
  const order = segs.map((_, i) => i).sort((i, j) => segs[i].minX - segs[j].minX);
  const count = new Uint32Array(segs.length);
  let pairs = 0;
  for (let p = 0; p < order.length; p++) {
    const s = segs[order[p]];
    for (let q = p + 1; q < order.length; q++) {
      const t = segs[order[q]];
      if (t.minX > s.maxX) break;
      if (t.minY > s.maxY || t.maxY < s.minY) continue;
      if (crosses(s, t)) { count[order[p]]++; count[order[q]]++; pairs++; }
    }
  }
  let tangled = 0;
  for (const c of count) if (c >= MIN_CROSSINGS) tangled++;
  return { round, stems: segs.length, tangled, pairs };
}

/**
 * The verdict beside a layout: whether it is drawn as a faithful chart — of `graph`, when the graph
 * it was laid out from is given. The layout itself is not changed.
 */
export function chartVerdict(layout: ChartLayout, graph?: Graph): ChartVerdict {
  const failing: RoundTangle[] = [];
  let worst: RoundTangle | undefined;
  for (const R of layout.rounds) {
    if (R.first < 0) continue;
    const t = roundTangle(layout.nodes, R.index, R.first, R.last);
    if (!t.stems || !t.tangled) continue;
    if (!worst || t.tangled / t.stems > worst.tangled / worst.stems) worst = t;
    if (t.tangled >= MIN_TANGLED && t.tangled >= TANGLED_SHARE * t.stems) failing.push(t);
  }
  const faults = graph ? chartFaults(layout, graph) : [];
  const unusable = new Set(failing.map((t) => t.round));
  for (const f of faults) if (f.kind === 'missing' || f.kind === 'place' || f.kind === 'crowded' || f.nodes.length >= ROUND_WRONG * f.of) unusable.add(f.round);
  return { faithful: failing.length === 0 && faults.length === 0, worst, failing, faults, unusable: [...unusable].sort((a, b) => a - b) };
}
