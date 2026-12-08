/**
 * The row check of a strip worked lengthwise (docs/edging_designer.md, "Flatness is the wrong
 * check"): the round rule does not apply to rows (core/flatness reports them n/a), so a strip is
 * judged row by row against its own length, measured on the compiled graph:
 *
 *   course of a row = Σ stitch widths (counting stitches; picots stand off the edge and do not
 *                     count) + one stitch width per chain of a chain space that bridges the row
 *                     below (the convention every row pattern relies on: filet's "ch 2, sk 2",
 *                     the V-stitch's and the cluster stitch's "ch 1, sk 1"). A chain loop made
 *                     and closed in one place (a fringe loop) hangs off the edge: not counted.
 *   e = course / course of Row 1 − 1.
 *
 * A row within ±tol (sim_config flatness.tol, 10 %) keeps the strip's length. Longer, it waves
 * (ruffle); shorter, it pulls the strip in (cup). The free edge of an edging made of fans or points
 * may be up to SCALLOP_MAX longer — its fullness goes into the scallops (a fan over a chord is at
 * most a half circle, π/2 ≈ 1.57 × the chord) — but no shorter.
 *
 * Scallop depth: an edge row deeper than DEPTH_MAX × the height of the rows below it (the heading)
 * flops over; for a lace edging the heading should carry its edge.
 */
import type { Graph, Node, Pattern } from '../graph';
import { anchorId } from '../graph/targets';
import { stitchCounting } from '../graph/queries';
import { heightOf, simConfig, stitchParam, type ParamSet } from '../params';
import { analyzeFlatness, midRingCovers, midRingStalks, midRingStitches } from '../flatness';
import type { RowClass } from './types';

export const SCALLOP_MAX = 0.6;

/**
 * A roll (bullion) stitch's width along the row, in sc widths: max(1, wraps / ROLL_WRAPS_PER_SC), so
 * 2 at the default 10 wraps. NOMINAL, not measured: an inference from the proportions of the 1915
 * roll-stitch border (docs/round_catalogue.md #11). The roll-fan layer sizes its fans with it
 * (layers.ts) and the row check measures them with it. The blocked view assumes otherwise: the
 * compiler makes a roll an hdc node (graph/compile.ts), and the network gives it an hdc's width and
 * only its height grows with the wraps (sim/network.ts, flatness rollHeight) — so it reads a roll-fan
 * edge as about half as long as this does. Neither side has a measurement; changing this changes the
 * roll-fan rows of every design that has them.
 */
export const ROLL_WRAPS_PER_SC = 5;
export const rollWidthSc = (wraps = 10): number => Math.max(1, wraps / ROLL_WRAPS_PER_SC);
export const DEPTH_MAX = 1.5;

export interface RowMeasure {
  row: number;
  label: string;
  /** course in stitch widths */
  course: number;
  e: number;
  heightMm: number;
  /** a picot (or a hanging ring) stands above the row's tallest stitch: how far */
  picotMm: number;
}

const counted = (n: Node) => stitchCounting(n) && n.type !== 'picot';

export function measureRows(g: Graph, P: ParamSet): RowMeasure[] {
  const w0 = stitchParam(P, 'sc').width;
  const out: RowMeasure[] = [];
  // a ring hung mid-row (ring trims) stands off the edge: its cover and the chains of its stem are
  // not on the course; only each stem's foot is (it bridges the stitches skipped under the ring)
  const ringSts = midRingStitches(g), stalks = midRingStalks(g);
  let base = 0;
  g.rounds.forEach((r, ri) => {
    if (r.first < 0) return;
    const nodes = g.nodes.slice(r.first, r.last + 1);
    let course = 0, h = 0, picot = 0;
    for (const n of nodes) {
      if (n.type === 'picot') { picot = Math.max(picot, stitchParam(P, 'picot').height); continue; }
      if (ringSts.has(n.id)) continue;
      // a knot stitch lies along the course as long as it is drawn out
      if (n.tag === 'knot') { course += (n.length ?? 6) / w0; continue; }
      if (!counted(n)) continue;
      // a roll stitch lies on its side: rollWidthSc (nominal, see above)
      course += n.tag === 'roll' ? rollWidthSc(n.wraps ?? 10) : stitchParam(P, n.countsAs ?? n.type).width / w0;
      h = Math.max(h, heightOf(P, n));
    }
    for (const s of g.spaces) {
      if (s.kind !== 'chsp' || s.round !== ri || !s.chains.length) continue;
      if (isLoop(g, s.chains, P)) continue;
      course += s.chains.filter((c) => !stalks.has(c)).length;
    }
    // a ring hangs below the edge: its stem, the ring and the stitches round it
    for (const s of g.spaces) {
      if (s.kind !== 'ring' || !s.mid || s.round !== ri) continue;
      const cover = (midRingCovers(g).get(s.id) ?? []).map((id) => g.nodes[id]).filter((n) => n && stitchCounting(n) && n.type !== 'picot');
      const ch = stitchParam(P, 'ch').width;
      const stem = [...stalks].filter((id) => g.nodes[id]?.round === ri).length / Math.max(1, ringsIn(g, ri)) / 2 + 1;
      const tall = cover.reduce((m, n) => Math.max(m, heightOf(P, n)), 0);
      picot = Math.max(picot, stem * ch + (s.chains.length * ch) / Math.PI + 2 * tall - h);
    }
    if (!out.length) base = course || 1;
    out.push({ row: ri, label: r.label, course, e: course / base - 1, heightMm: h, picotMm: picot });
  });
  return out;
}

function ringsIn(g: Graph, ri: number): number {
  return g.spaces.filter((s) => s.kind === 'ring' && s.mid && s.round === ri).length;
}

/**
 * A chain loop hanging off the edge: made between two stitches worked into the same place and
 * longer than those stitches can open (2 × the taller one's height) — a fringe loop (sc, ch 8, sc).
 * The chain of a V or a shell, (dc, ch 1, dc), is on the course: the V opens across it.
 */
function isLoop(g: Graph, chains: number[], P: ParamSet): boolean {
  const a = g.nodes[chains[0] - 1], b = g.nodes[chains[chains.length - 1] + 1];
  if (!a || !b || a.round !== g.nodes[chains[0]].round || b.round !== a.round) return false;
  const x = a.into[0], y = b.into[0];
  if (!x || !y || anchorId(x) !== anchorId(y)) return false;
  return chains.length * stitchParam(P, 'ch').width > 2 * Math.max(heightOf(P, a), heightOf(P, b));
}

export function classify(e: number, scallopEdge: boolean, tol = simConfig.flatness.tol): RowClass {
  const eps = 1e-9;
  if (e < -tol - eps) return 'cup';
  if (e > (scallopEdge ? SCALLOP_MAX : tol) + eps) return 'ruffle';
  return 'flat';
}

/** core/flatness on the strip: rows are not judged by the round rule (all n/a). True when it says so. */
export function roundRuleSilent(p: Pattern, P: ParamSet): boolean {
  const f = analyzeFlatness(p.graph, P, { rule: 'v0.4.4' });
  return f.rule.shape === 'rows' && f.rounds.every((r) => r.class === 'n/a');
}
