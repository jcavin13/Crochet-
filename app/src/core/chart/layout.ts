/**
 * Round-by-round chart layout: stitch graph → positions of every symbol (pure, deterministic).
 *
 * Radial (doily) layout, per round in working order:
 *  1. Course items: every node that occupies room along the round (stitches, joins, chains of
 *     chain spaces, picots; a turning chain is one item). Ring chains, travelling slip stitches
 *     and the centre "hub" are placed separately.
 *  2. Desired angle of each item from what it is worked into: the anchor's angle for a node, the
 *     physics.md §3 chain (c_q) for a chain space, the circular mean for a decrease; round 1 into a
 *     ring is spread evenly by width. Items without anchors are interpolated between neighbours.
 *  3. Radius: the analytic flatness ρ (mm → sc-width units), pushed out where needed for a minimum
 *     gap to the previous round and so the round's symbols fit its circumference.
 *  4. Angles solved by ordered isotonic least squares (solve.ts): order kept, minimum spacing,
 *     closed rounds fit in one turn — fans (inc, shell, V) spread symmetrically round their anchor.
 *  5. Tops = anchor radius + stitch height (+ the round's push-out), so stems point outward and
 *     mixed-height rounds keep their shape; unjoined (spiral) rounds are level rings too, their start marked.
 *  6. Chains of a chain space on a circular arc between the neighbouring symbols, bulging outward
 *     when the chain is longer than the chord; turning chains stacked radially; picots on top of the
 *     previous stitch; joins between the last and first stitch.
 *
 * Pointed rounds (snowflake arms, vintage pointed doilies), detected from the graph alone:
 *  - a spine is a chain run followed straight away by a stitch worked back into one of its chains
 *    ("sl st in 4th ch from hook"); everything worked into its chains (and into chain branches made
 *    on the way back) belongs to the arm. Chains beyond the highest chain worked into are the tip
 *    loop. A long chain loop with a picot at its top (ch ≥ 4, picot, ch ≥ 4, nothing worked into it
 *    in the round) is a pointed loop.
 *  - the whole arm takes one place on the course, at its base; after the course is solved it is laid
 *    straight out along the radius at that angle, one chain length (params) per chain, whatever the
 *    round's radius: stitches worked back sit beside their chain (one side), picots made on the way
 *    down are fronds at ±50° (alternating sides), the tip loop closes at the end, a cluster tip stands
 *    on it, a chain branch worked back along recurses at the branch angle. Chains between arms are
 *    ordinary arcs between the arms' base stitches. The round is flagged `pointed`, with its arms and
 *    a star-shaped outline (radius per angle) instead of the flatness ring; a later round attaches to
 *    the arms' real chain positions.
 *
 * Seam and symmetry (radial): a closed round of an n-fold piece (core/symmetry, cumulative order)
 * is laid out exactly n-fold — each solved position is averaged over its n copies; a counting
 * turning chain takes the room of the stitch it counts as; a loose turning chain and the join take
 * no room (tucked into the seam, the join's dot just before the stitch joined into); a stitch
 * worked into a chain space sits at the continuous c_q position (one sc in a ch-2 sp at the arch's
 * middle). Pointed rounds: valley bridges are drawn pinned out (a V to a pin), the round's
 * outline (`hull`) runs through the arm tips and the bridge pins.
 *
 * Rows (any `Row` round): the same machinery with x for the angle and height for the radius. Every
 * column is one stitch wide; an increase at a row's edge keeps the edge straight (the outermost
 * stitch on its anchor, the others leaning in) and the edge stitches hold, so fans spread inwards.
 *
 * Shapes (frames.ts — `opts.shapes`, default on), each still "a course and a height":
 *  - Border rounds of a body in rows (a `Rnd` after `Row`s, notation.md 3.9): the course runs round
 *    the body's rectangle at a distance (a rounded rectangle per round), so stitches on the top
 *    stand over the last row, row-end stitches beside their row (at its mid-height, pointing out),
 *    stitches in the foundation chain's unused loops below it (pointing down); corner groups (the
 *    compiler's corners, core/graph borderLists) are centred on the corner's bisector and fan round
 *    it. Tops are level per stitch height along a side. Row numbers move to the margin outside the
 *    border; border rounds are numbered R1, R2… at their start.
 *  - A piece worked round both sides of a foundation chain: the chain is a straight line and the
 *    rounds are stadiums round it.
 *  - A polygon worked from the centre (core/flatness/corners.ts, shared with the flatness check: n corner groups, evenly spaced, round after
 *    round, sides between them): from its first cornered round each round is a regular n-gon with
 *    rounded corners (straight sides, corner groups fanned), height = distance from the centre to
 *    the side; the piece is turned so it sits on a side. Everything else stays a circle.
 */
import { anchorKey } from './anchors';
import { plainClones, seatClones } from './clones';
import { analyzeFlatness, type RoundFlatness } from '../flatness';
import { applyC2C, c2cSidePoint, c2cTiles, placeC2C, planC2C, type C2CPlaced } from './c2c';
import { childrenOf, type Anchor, type Graph, type Node } from '../graph';
import { heightOf, stitchParam, type ParamSet } from '../params';
import { analyzeSymmetry } from '../symmetry';
import { borderCornerGroups, detectPolygon, detectStadium, detectStadiumRectangle } from '../flatness/corners';
import { offsetFrame, regularCore, type FrameSpec, type OffsetFrame } from './frames';
import { solveOrdered } from './solve';
import { mergeInlineFoundation, splitInlineFoundation } from './foundation';
import { applyEdging, planEdging } from './edging';
import { applyShawl, planShawlChart } from './shawl';
import { applyClosing, planClosing } from './closing';
import { applySideRows, sideRowsOf } from './sideRows';
import { fanAngles } from './fan';
import { applyWrapRows, wrapRowsOf } from './wrapRows';
import { applyMitre, mitreFrameOf, mitreStacks } from './mitre';
import { applyLobes, planLobes } from './lobes';
import { layoutProject } from './assembly';
import { spikeSymbol, symbolOf } from './symbols';
import type { Bounds, ChartArm, ChartLayout, ChartNode, ChartNodeKind, ChartRound, ChartSpace, LayoutOptions, Pt } from './types';

const TAU = Math.PI * 2;

/** A stitch drawn exactly on an earlier round's in the same place leans aside by this (radians). */
const TWIN_LEAN = 0.55;

/** The flatness rule the app shows (spec/flatness.md): the chart's bands are judged by it, as the list beside the chart is. */
export const SHOWN_RULE = 'v0.4.4' as const;

/** Display constants (chart units = sc widths). */
export const DIM = {
  stHalf: 0.32,
  clusterHalf: 0.42,
  tchHalf: 0.32,
  tchLooseHalf: 0.12,
  chHalf: 0.08,
  picotHalf: 0.14,
  joinHalf: 0.07,
  chainPitch: 0.58,
  chainEndPad: 0.26,
  tchPitch: 0.36,
  magicR: 0.32,
  minChainRingR: 0.5,
  hubR: 0.3,
} as const;

/**
 * How far beyond its natural height a round may be pushed out to give its symbols room, in its
 * stitches' mean height (issue C-push-out, 2026-12-10). Past that the round's symbols are crowded
 * closer along the course instead.
 */
export const ROOM_PUSH = 1;

type ItemKind = 'st' | 'tch' | 'tchLoose' | 'ch' | 'join' | 'picot' | 'arm' | 'leaf' | 'pod';
interface Item { ids: number[]; rep: number; kind: ItemKind; half: number; w: number; t: number }

interface Frame {
  pos(s: number, h: number): [number, number];
  height(x: number, y: number): number;
  course(x: number, y: number): number;
  out(x: number, y: number, s: number): [number, number];
}
/** A ring made on the course: half the angle round it left open at its stem. */
const POD_GAP = 0.75;
/** Corner rounding of a polygon worked from the centre: corner arc radius / inradius at the round's top. */
export const POLY_RC = 0.2;
/**
 * Corner rounding of the first cornered round after round ones (circle to square, a rectangle round
 * a chain after its stadium start): the corners sharpen to POLY_RC over the next rounds, halving
 * the excess each round, so the piece turns from round to square as it is worked, not in one step.
 */
const POLY_RC0 = 0.5;
/**
 * Corner arc radius (chart units) a circle-to-square piece settles at once it has turned square: its
 * corners sharpen towards it, halving the excess each round. As a share of the inradius the arc grew
 * with every round, to about 14 units at a blanket's edge (issue C-square-corners).
 */
const POLY_RC_ABS = 2;
/** rounds past the squaring round before the corner arc's radius sharpens (circle to square) */
const POLY_RC_AFTER = 3;
/** Rows: a column that has grown further off its row this many times… */
const RUNAWAY_ROWS = 3;
/** …and stands this far off it (half a dc) is running away from it (`evenable`)… */
const RUNAWAY_DRIFT = 1;
/** …and so are rows of one stitch count that have together become this much wider. */
const RUNAWAY_WIDTH = 1.5;
const radialFrame: Frame = {
  pos: (s, h) => [h * Math.cos(s), -h * Math.sin(s)],
  height: (x, y) => Math.hypot(x, y),
  course: (x, y) => Math.atan2(-y, x),
  out: (x, y, s) => {
    const r = Math.hypot(x, y);
    return r > 1e-9 ? [x / r, y / r] : [Math.cos(s), -Math.sin(s)];
  },
};
const rowFrame: Frame = {
  pos: (s, h) => [s, -h],
  height: (_x, y) => -y,
  course: (x) => x,
  out: () => [0, -1],
};

const mod = (a: number, m: number) => ((a % m) + m) % m;
/** The analyses the layout reads (flatness, corners) on notation they may not know yet: the chart is still drawn without them. */
function safe<T>(f: () => T, fallback: T): T { try { return f(); } catch { return fallback; } }
/** A stitch drawn as a single crochet's cross (an sc or reverse sc on one leg). */
function isScCross(nd: Node): boolean {
  const sp = symbolOf(nd);
  return (sp.base === 'sc' || sp.base === 'rsc') && sp.legs === 1 && !sp.spike && !sp.tag && !sp.seam;
}

/** Set while the rows layout under an edging is made (layoutChart calls itself once). */
let inEdging = false;

export function layoutChart(graph: Graph, params: ParamSet, opts: LayoutOptions = {}): ChartLayout {
  return layOut(graph, params, opts, false);
}

/**
 * `even`: a piece in rows whose rows, drawn each on the one below, run off their line or their width
 * more and more up the piece is laid out again from the start with that evened out (found as the rows
 * are laid out, below: `evenable`).
 */
function layOut(graph: Graph, params: ParamSet, opts: LayoutOptions, even: boolean): ChartLayout {
  // a multi-piece pattern: each piece laid out on its own and placed (assembly.ts)
  if (graph.pieces && graph.pieces.length) return layoutProject(graph, params, opts);
  // a narrow edging worked crosswise in short rows: the rows layout redrawn as the piece looks (edging.ts)
  if (opts.mode !== 'radial' && opts.shapes !== false && !inEdging) {
    const plan = safe(() => planEdging(graph), null);
    if (plan) {
      inEdging = true;
      let out: ChartLayout;
      try { out = layoutChart(graph, params, opts); } finally { inEdging = false; }
      const unit = stitchParam(params, 'sc').width || 1;
      applyEdging(out, graph, plan, (n) => heightOf(params, n) / unit);
      return out;
    }
  }
  // a shawl in turned rows: the rows layout redrawn as it lies pinned out (shawl.ts)
  if (opts.mode !== 'radial' && opts.shapes !== false && !inEdging && graph.rounds[0]?.kind === 'row') {
    const plan = safe(() => planShawlChart(graph, params), null);
    if (plan) {
      inEdging = true;
      let out: ChartLayout;
      try { out = layoutChart(graph, params, opts); } finally { inEdging = false; }
      applyShawl(out, graph, plan, stitchParam(params, 'sc').width || 1);
      return out;
    }
  }
  // a foundation chain written at the start of Row 1: laid out as its own line under the row (foundation.ts)
  if (opts.mode !== 'radial' && graph.rounds[0]?.kind === 'row') {
    const sp = safe(() => (c2cTiles(graph) ? null : splitInlineFoundation(graph)), null);
    if (sp) return mergeInlineFoundation(layoutChart(sp.graph, params, opts), graph);
  }
  // Clones knots (notation.md 3.17): laid out as chains of their loop, then seated as balls (clones.ts);
  // the flatness below is that of the graph as made
  const asMade = graph;
  graph = plainClones(graph);
  const N = graph.nodes.length;
  const mode = opts.mode ?? (graph.rounds.some((r) => r.kind === 'row') ? 'rows' : 'radial');
  const radial = mode === 'radial';
  const baseF = radial ? radialFrame : rowFrame;
  // the frame of the round being laid out (offset / polygon rounds get their own)
  let F: Frame = baseF;
  // Shape of the piece beyond circles and rows (frames.ts):
  //  - border rounds of a piece worked in rows: round the body's rectangle;
  //  - a piece worked round both sides of a foundation chain: a stadium round the chain;
  //  - a polygon worked from the centre (corners unambiguous, core/flatness/corners.ts): concentric polygons.
  const shapes = opts.shapes !== false;
  const borderStart = !radial && shapes ? graph.rounds.findIndex((r, k) => k > 0 && r.kind === 'round' && graph.rounds[k - 1].kind === 'row') : -1;
  const stadium = radial && shapes && safe(() => detectStadium(graph), false);
  const poly = radial && shapes && !stadium && opts.symmetric !== false ? safe(() => trustedCorners(graph, detectPolygon(graph)), null) : null;
  // a rectangle worked round a foundation chain (corners growing every round): from its first
  // cornered round on, rounded rectangles round the chain instead of stadiums
  const stadRect = stadium ? safe(() => detectStadiumRectangle(graph), null) : null;
  // first cornered round after round ones (the corners blend in: POLY_RC0 → POLY_RC)
  // (only when cornered rounds follow it: a medallion squared off in its last round keeps its corners)
  const lastK = graph.rounds.length - 1;
  const blendFrom = poly && poly.from >= 2 && poly.from < lastK ? poly.from : stadRect && stadRect.from < lastK ? stadRect.from : -1;
  const rcOf = (k: number) => (blendFrom >= 0 && k >= blendFrom ? POLY_RC + (POLY_RC0 - POLY_RC) * 0.5 ** (k - blendFrom) : POLY_RC);
  /** circle to square: the corner arc radius of the last polygon round (chart units) */
  let rcAbs = NaN;
  const cornerOfNode = new Map<number, number[]>(); // node id -> its corner group (border / polygon rounds)
  if (borderStart > 0) for (const groups of safe(() => borderCornerGroups(graph), new Map<number, number[][]>()).values()) for (const gr of groups) for (const id of gr) cornerOfNode.set(id, gr);
  if (poly) for (const groups of poly.groups.values()) for (const gr of groups) for (const id of gr) cornerOfNode.set(id, gr);
  if (stadRect) for (const groups of stadRect.groups.values()) for (const gr of groups) for (const id of gr) cornerOfNode.set(id, gr);
  let rect: FrameSpec | undefined; // the body's rectangle (border) / the chain (stadium)
  // corner-to-corner tiles (c2c.ts): the body is drawn as a grid of tiles (placed before a border round it)
  const c2cPlan = !radial && shapes ? safe(() => { const t = c2cTiles(graph); return t ? planC2C(t) : null; }, null) : null;
  /** a mitred frame worked lengthwise (mitre.ts): its corners' and ends' increases are opened out round the mitre afterwards */
  const mitred = !radial && shapes && !!safe(() => mitreStacks(graph), null);
  let c2cPlaced: C2CPlaced | null = null;
  let polyPhase = NaN;
  const minGap = opts.minRoundGap ?? 0.8;
  const fill = opts.fill ?? 0.96;
  const start = opts.startAngle ?? Math.PI / 2;
  const unit = stitchParam(params, 'sc').width || 1;
  const hOf = (n: Node) => heightOf(params, n) / unit;
  /** A knot stitch's drawn-out loop in chart units ("knot st (10 mm)"; two chains' length when not given). */
  /** A piece grown from a ring (rounds, or rows of a half motif): no fan-row compression. */
  const hasRing = graph.spaces.some((sp) => sp.kind === 'ring');
  const knotLen = (n: Node) => Math.min(6, n.length ? n.length / unit : 2 * DIM.chainPitch);
  const wRel = (n: Node) => stitchParam(params, n.type).width / unit;
  // (a body in rows with a border: the border rounds are judged by the edge fit and the corner rule)
  const flat = radial || borderStart > 0 ? safe(() => analyzeFlatness(asMade, params, { rule: SHOWN_RULE }), undefined) : undefined;
  // Rotational order of the piece up to each round (core/symmetry): a closed round of an n-fold
  // piece is laid out exactly n-fold (its seam — turning chain, join — tucked in without
  // displacing its neighbours).
  const symOrder = new Map<number, number>();
  if (radial && opts.symmetric !== false) {
    try {
      const rep = analyzeSymmetry(graph);
      if (rep.applicable) for (const r of rep.rounds) symOrder.set(r.round, r.cumulative ?? 1);
    } catch { /* no symmetry: lay out as solved */ }
  }

  // per-node state
  const X = new Float64Array(N), Y = new Float64Array(N); // reference point
  const TX = new Float64Array(N), TY = new Float64Array(N); // where the next round attaches
  const S = new Float64Array(N), H = new Float64Array(N);
  const ROT = new Float64Array(N);
  const placed = new Uint8Array(N);
  const fan = new Uint8Array(N);
  const course = new Uint8Array(N);
  const kind: ChartNodeKind[] = new Array(N).fill('stitch');
  const role: (ChartNode['role'] | undefined)[] = new Array(N);
  const legs: Pt[][] = Array.from({ length: N }, () => []);
  const armRole: ChartNode['arm'][] = new Array(N);
  const gScale = new Float64Array(N).fill(1);
  /** a picot drawn on top of the stitch it closes into: that stitch (−1: on the course) */
  const topOf = new Int32Array(N).fill(-1);
  // worked into an earlier round (notation.md 3.13): a spike stitch / a node of a round worked behind
  const spikeOf = new Uint8Array(N), behindOf = new Uint8Array(N);
  /** stitches of a fan in a row drawn closer than their width (their tops on an arc over the stitch) */
  const fanRow = new Uint8Array(N);
  /** single crochets of a row that grows by increases: their crosses drawn straight under their tops (ChartNode `incRow`) */
  const incRow = new Uint8Array(N);
  /** rows: the stitches (and counting turning chains) along row k */
  const stsOf = (k: number) => {
    const R = graph.rounds[k], out: number[] = [];
    if (R?.kind === 'row' && R.first >= 0) for (let id = R.first; id <= R.last; id++) if (isStitchNode(id)) out.push(id);
    return out;
  };
  /** a row worked over the whole of a row of as many stitches */
  const rowAlike = (k: number) => evenable && k > 0 && stsOf(k).length > 1 && stsOf(k).length === stsOf(k - 1).length;
  /** the last round with nodes before the one being laid out (−1 before the first) */
  let lastWorked = -1;
  /** radial: the furthest round so far that is not a layer behind (a band starts there after one) */
  let frontTop = 0;
  /** radial: the furthest anything of those rounds reaches (a layer behind's loops pass out beyond it) */
  let frontOuter = 0;
  /** radial: layers behind drawn so far whose loops carry petals (an Irish rose's tiers) */
  let petalTiers = 0;
  /** radial: the spine arms laid out so far, angle and radial span (stacked tiers are moved apart) */
  const tierTips: { a: number; r0: number; r1: number }[] = [];
  /** some round so far has arms (points, leaves): a round worked round them follows their outline */
  let armsSeen = false;
  /** rounds with arms moved off an earlier tier's spoke */
  const stackedRounds = new Set<number>();
  // chain length along an arm (spines are laid out at their real length, not on the round's circle)
  const pitch = Math.min(0.9, Math.max(0.55, stitchParam(params, 'ch').width / unit || DIM.chainPitch));

  // Leaves (notation.md 3.13: a chain spine worked up its other side in a later round, "sc in
  // other side of next 9 ch"): the arm's frame is kept, so the other side stands mirrored on the
  // spine, the tip fans round its chain and later rounds follow the leaf's outline.
  const leaves: { s: number; u: Pt; v: Pt; behind: boolean }[] = [];
  /** leaf of a node (the arm's nodes and everything worked onto them later), −1 if none */
  const leafOf = new Int32Array(N).fill(-1);
  /** outward normal of a chain lying along an outline (a leaf's side, a petal's loop): NaN if none */
  const NX = new Float64Array(N).fill(NaN), NY = new Float64Array(N).fill(NaN);
  /** the way the outline runs on at a stitch worked round a leaf (the loops either side of it part there) */
  const TRX = new Float64Array(N).fill(NaN), TRY = new Float64Array(N).fill(NaN);
  /** rows: how far a chain's drawn bow lifts it off the row's top (a chain space's stitches stand on the top) */
  const LX = new Float64Array(N), LY = new Float64Array(N);
  // Rows that would run away up the piece, each drawn on the one below:
  //  - off their line: a stitch taller or shorter than the rest of its row at the same place on every
  //    row — a bobble among single crochets, always over the last bobble; the dc up the side of a
  //    V-stitch piece, whose Vs stand on the raised chains of the Vs below — stood further off the
  //    row each time, 63 units up a blanket of 130 rows;
  //  - off their width: a row whose symbols need more room than the row below gives (bobbles) took a
  //    little more on either side each time.
  // In the fabric the rows even both out. A piece whose rows do so again and again (RUNAWAY_ROWS and
  // RUNAWAY_DRIFT, or RUNAWAY_WIDTH) is laid out with them evened: what a column is already off its
  // row is not passed on where it would grow, and a row keeps the width of the one below. A few
  // uneven rows — a shell edging, a ripple — are drawn as they stand, each stitch its own height on
  // what it is worked into.
  // (not rows worked part of the way across, which raise one side of the piece on purpose)
  const evenable = !radial && !inEdging && !c2cPlan && !hasRing && !graph.rounds.some((r) => r.short);
  /** how far off its row's mean foot a stitch's foot is (what is evened taken off) */
  const DRIFT = new Float64Array(N);
  /** how many times a stitch's column has grown further off its row */
  const GREW = new Uint16Array(N);
  /** how much wider than the row below the rows of one stitch count have become, all told */
  let crept = 0;
  let runaway = false;
  /** a chain worked into from its other side (its unused bottom loop) */
  const baseKid = new Uint8Array(N);
  for (const nd of graph.nodes) for (const a of nd.into) if ('node' in a && a.part === 'base' && a.node >= 0 && a.node < N) baseKid[a.node] = 1;

  const place = (id: number, x: number, y: number, rot: number, tx = x, ty = y) => {
    X[id] = x; Y[id] = y; TX[id] = tx; TY[id] = ty; ROT[id] = rot; placed[id] = 1;
    H[id] = F.height(tx, ty);
  };

  // spaces
  const chainSpace = new Int32Array(N).fill(-1);
  for (const s of graph.spaces) for (const c of s.chains) if (c >= 0 && c < N) chainSpace[c] = s.id;
  const kids = childrenOf(graph);
  // physics.md §3 attachment, counting the stitches worked into a space; slip stitches that only
  // travel through it are counted separately so they do not shift the stitches.
  const isSl = (id: number) => graph.nodes[id].type === 'slst';
  const spaceSt = kids.spaces.map((ids) => ids.filter((id) => !isSl(id)));
  const spaceSl = kids.spaces.map((ids) => ids.filter(isSl));
  /** a fan into a chain space: more stitches of one kind than the space has chains ("5 dc in next
   *  ch-3 sp", "7 dc in ch-5 loop") — not a graduated scallop (sc, hdc, 3 dc, hdc, sc) */
  const fanSpace = kids.spaces.map((_, sp) => {
    const st = spaceSt[sp].filter((id) => graph.nodes[id].type !== 'picot' && graph.nodes[id].type !== 'ch');
    if (st.length < 3) return false;
    // (a loop made at the end of a row for the next row to fill — a crosswise edging's point,
    // "(sc, hdc, 3 dc, hdc, sc) in next ch-5 sp" — is a fan whatever its stitches)
    const ch = graph.spaces[sp].chains, R = graph.rounds[graph.spaces[sp].round];
    if (ch.length && R && R.kind === 'row') {
      let endLoop = true;
      for (let q = ch[ch.length - 1] + 1; q <= R.last; q++) if (graph.nodes[q].type !== 'ch' && graph.nodes[q].type !== 'slst') { endLoop = false; break; }
      if (endLoop) return true;
    }
    if (st.length <= graph.spaces[sp].chains.length + 1) return false;
    return st.every((id) => graph.nodes[id].type === graph.nodes[st[0]].type);
  });
  const posInSpace: Map<number, number>[] = kids.spaces.map((_, s) => new Map([
    ...spaceSt[s].map((id, j) => [id, j + 1] as [number, number]),
    ...spaceSl[s].map((id, j) => [id, j + 1] as [number, number]),
  ]));
  const ringR = new Float64Array(graph.spaces.length);
  for (const s of graph.spaces) {
    if (s.kind !== 'ring') continue;
    ringR[s.id] = s.chains.length ? Math.max(DIM.minChainRingR, (s.chains.length * DIM.chainPitch) / TAU) : DIM.magicR;
  }
  // Stitches worked into a space one after another (a shell written out, "3 dc in sp") or as one
  // compound (shell, V, inc) fan from one chain: the mean of their physics.md c_q positions.
  // A round worked entirely over the loops below — only stitches, no chains or picots of its own,
  // "*9 dc in next ch-5 sp* x8" — covers those loops: its stitches sit side by side along each loop
  // (chart review 2026-12-08, over-full rounds option i-b). Drawn as fans from each loop's middle,
  // such a round had to be pushed far out to give its tops room: a pinwheel of long converging legs.
  const coverMemo = new Map<number, boolean>();
  const coversLoops = (k: number): boolean => {
    let v = coverMemo.get(k);
    if (v !== undefined) return v;
    const R = graph.rounds[k];
    v = !!R && R.kind === 'round' && R.first >= 0;
    if (v) for (let id = R.first; id <= R.last; id++) {
      const t = graph.nodes[id];
      if ((t.type === 'ch' && !t.countsAs) || t.type === 'picot') { v = false; break; }
    }
    coverMemo.set(k, v);
    return v;
  };
  const fanJ = new Map<number, number>(); // node id -> effective j
  /** radial: rounds with a run of stitches seated along a chain loop (not fanned from its middle) */
  const seatedRounds = new Set<number>();
  spaceSt.forEach((list, sid) => {
    let cluster: number[] = [];
    const flush = () => {
      if (!cluster.length) return;
      // (clearly fewer stitches than a long loop has chains — "15 dc in next ch-17 sp", "6 sc in next
      // ch-8 sp" — cover the loop: each at its own place along it, not fanned from its middle)
      const nCh = graph.spaces[sid]?.chains.length ?? 0;
      if (nCh >= 8 && cluster.length <= nCh - 2) { if (radial) seatedRounds.add(graph.nodes[cluster[0]].round); cluster = []; return; }
      // (a round covering the loops below, each of 5 chains or more: seated along the loop — but only
      // a run of one stitch type, "9 dc"; a graduated petal, "(sc, hdc, 3 dc, hdc, sc)", stays a fan:
      // owner decision (b), chart review 2026-12-08)
      // (and, in any round, a run of one stitch type too wide to open as a fan over its own height —
      // "20 dc in next ch-17 sp" (UK dc): side by side its stitches need more room than a half disc of
      // their height gives, m × width > π × height, so a fan from one point stood them on legs many
      // times their height; a graduated petal stays a fan, decision (b) above)
      // (a turning chain that counts as a stitch, "ch 3 (counts as dc)", is of that stitch's type)
      const kind = (id: number) => { const n = graph.nodes[id]; return n.type === 'ch' && n.countsAs ? n.countsAs : n.type; };
      if (radial && nCh >= 5 && cluster.every((id) => kind(id) === kind(cluster[0]))) {
        const n0 = graph.nodes[cluster.find((id) => graph.nodes[id].type !== 'ch') ?? cluster[0]];
        if (coversLoops(n0.round) || cluster.length * 2 * DIM.stHalf * Math.max(1, wRel(n0)) > Math.PI * hOf(n0)) { seatedRounds.add(n0.round); cluster = []; return; }
      }
      const mj = cluster.reduce((a, id) => a + (posInSpace[sid].get(id) ?? 1), 0) / cluster.length;
      for (const id of cluster) fanJ.set(id * 0x10000 + sid, mj);
      cluster = [];
    };
    for (const id of list) {
      const prev = cluster[cluster.length - 1];
      const g = graph.nodes[id].group, pg = prev !== undefined ? graph.nodes[prev].group : undefined;
      const together = prev !== undefined && (id === prev + 1 || (g && pg && g.kind === pg.kind && g.id === pg.id));
      if (!together) flush();
      cluster.push(id);
    }
    flush();
  });
  const firstRing = graph.spaces.find((s) => s.kind === 'ring' && !s.mid);
  const ringSpaces = graph.spaces.filter((s) => s.kind === 'ring');
  // Rings made in the middle of a round or row (notation.md 3.13, `space.mid`): each a small closed
  // loop of its own on the course, at the end of its stem chains, the stitches worked into it
  // standing round it (in the round that makes it or a later one) — not centre rings.
  const midSp = new Uint8Array(graph.spaces.length);
  for (const sp of ringSpaces) if (sp.mid && sp.chains.length) midSp[sp.id] = 1;
  // (and a chain loop slipped back into where the stitch before it was worked — "sc in same st, ch 7,
  // sl st in same st, (5 sc, picot, 4 sc) in last ch-7 sp", a tatted ring imitated — stands on that
  // stitch as such a ring: `loopCloser` maps its closing sl st to it)
  const loopCloser = new Map<number, number>();
  for (const sp of graph.spaces) {
    if (sp.kind !== 'chsp' || sp.chains.length < 3) continue;
    const c1 = sp.chains[0], cn = sp.chains[sp.chains.length - 1];
    if (cn - c1 !== sp.chains.length - 1) continue;
    const A = graph.nodes[c1 - 1], J = graph.nodes[cn + 1];
    if (!A || !J || J.type !== 'slst' || A.round !== sp.round || J.round !== sp.round || A.type === 'ch' || A.type === 'slst' || A.type === 'picot' || A.into.length !== 1 || J.into.length !== 1) continue;
    const ja = J.into[0];
    if (!(('node' in ja && ja.node === A.id && !ja.part && ja.between === undefined) || anchorKey(ja) === anchorKey(A.into[0]))) continue;
    const R = graph.rounds[sp.round];
    let covered = false;
    for (let id = cn + 2; id <= R.last && !covered; id++) covered = graph.nodes[id].into.some((b) => 'space' in b && b.space === sp.id);
    if (!covered) continue;
    midSp[sp.id] = 1; loopCloser.set(J.id, sp.id);
    ringR[sp.id] = Math.max(DIM.minChainRingR, (sp.chains.length * DIM.chainPitch) / TAU);
  }
  // Chain loops slipped back into an earlier stitch of their own round and covered there ("ch 7,
  // sl st in 4th last sc, (2 sc, picot, 2 sc) in last ch-7 sp"): the loop arches back over those
  // stitches and what covers it stands on it, off the course (not strung out along the round).
  const archSp = new Int32Array(graph.spaces.length).fill(-1); // → the stitch slipped into
  for (const sp of graph.spaces) {
    if (sp.kind !== 'chsp' || sp.chains.length < 3 || midSp[sp.id]) continue;
    const c1 = sp.chains[0], cn = sp.chains[sp.chains.length - 1];
    const J = graph.nodes[cn + 1], a = J?.type === 'slst' ? J.into[0] : undefined;
    if (!a || !('node' in a)) continue;
    const T = graph.nodes[a.node];
    if (!T || T.round !== sp.round || a.node >= c1 || T.type === 'ch' || T.type === 'picot' || T.type === 'slst') continue;
    const R = graph.rounds[sp.round];
    let covered = false;
    for (let id = cn + 2; id <= R.last && !covered; id++) covered = graph.nodes[id].into.some((b) => 'space' in b && b.space === sp.id);
    if (covered) archSp[sp.id] = a.node;
  }
  /** the mid ring (or covered arch) a node is worked into (every leg in it), −1 if none */
  const coverOf = (n: Node): number => {
    if (n.type === 'ch' || n.type === 'slst' || n.type === 'picot' || !n.into.length) return -1;
    const a = n.into[0];
    if (!('space' in a) || (!midSp[a.space] && !(archSp[a.space] >= 0 && graph.spaces[a.space].round === n.round))) return -1;
    return n.into.every((b) => 'space' in b && b.space === a.space) ? a.space : -1;
  };
  /** per mid ring: tallest stitch worked into it, whether picots edge it, where it lies once placed */
  const pod = new Map<number, { hc: number; picots: boolean; c?: Pt; d?: Pt; t?: Pt; s?: number; k?: number; scale?: number; arch?: Pt[]; gap?: number }>();
  if (midSp.some((v) => v) || archSp.some((v) => v >= 0)) {
    for (const sp of graph.spaces) if (midSp[sp.id]) pod.set(sp.id, { hc: 0, picots: false });
    for (const sp of graph.spaces) if (archSp[sp.id] >= 0) pod.set(sp.id, { hc: 0, picots: false });
    for (const n of graph.nodes) {
      const sp = coverOf(n);
      if (sp < 0) continue;
      const P = pod.get(sp)!;
      P.hc = Math.max(P.hc, hOf(n));
      const nx = graph.nodes[n.id + 1];
      if (nx && nx.type === 'picot') P.picots = true;
    }
  }
  /** Room a mid ring takes: its radius, the stitches round it, their picots. */
  const podR = (sp: number) => { const P = pod.get(sp)!; return ringR[sp] + P.hc + (P.picots ? 0.45 : P.hc ? 0.15 : 0.1); };
  /** Point of a mid ring at angle φ from its stem side, turning the way of the work (φ = π/2: the side the work came from). */
  const podAt = (sp: number, phi: number, r: number): Pt => {
    const P = pod.get(sp)!;
    const v = { x: P.d!.x * Math.cos(phi) - P.t!.x * Math.sin(phi), y: P.d!.y * Math.cos(phi) - P.t!.y * Math.sin(phi) };
    return { x: P.c!.x + v.x * r, y: P.c!.y + v.y * r };
  };
  const placedScan = { upto: 0, any: false };
  const hub = new Uint8Array(N);

  const isStitchNode = (id: number) => { const n = graph.nodes[id]; return n.type === 'ch' ? !!n.countsAs : n.type !== 'picot' && n.type !== 'slst'; };
  // Anchor point of leg `leg` of node n; `atS` = course coordinate for ring / hub legs.
  type LegPt = { x: number; y: number; resolved: boolean } | null;
  const legPoint = (n: Node, leg: number, atS: number | undefined): LegPt => {
    const a = n.into[leg];
    if (!a) return null;
    if ('node' in a) {
      const t = a.node;
      if (t < 0 || t >= N) return null;
      if (hub[t]) {
        if (atS === undefined) return null;
        const [x, y] = F.pos(atS, DIM.hubR);
        return { x, y, resolved: false };
      }
      if (!placed[t]) return null;
      if (a.between !== undefined) {
        // worked between two stitches (notation.md 3.13): half-way between the two (the last and the
        // first of the round for the gap at its join), at their mean height
        const u = a.between;
        if (u >= 0 && u < N && placed[u] && u !== t) {
          // (stitches on a leaf's outline: the middle of the edge between them)
          if (leafOf[t] >= 0) return { x: (TX[t] + TX[u]) / 2, y: (TY[t] + TY[u]) / 2, resolved: true };
          const hm = (F.height(TX[t], TY[t]) + F.height(TX[u], TY[u])) / 2;
          const mx = (TX[t] + TX[u]) / 2, my = (TY[t] + TY[u]) / 2;
          const [x, y] = radial && Math.hypot(mx, my) > 1e-6 ? F.pos(F.course(mx, my), hm) : [mx, my];
          return { x, y, resolved: true };
        }
        return { x: TX[t], y: TY[t], resolved: true };
      }
      if (graph.nodes[t].type === 'picot') {
        // worked into a picot (notation.md 3.13): on the picot's loop, at its far end (symbols.ts
        // draws an arm's picot as a pointed loop 2.9 radii long, an ordinary one as a ring)
        const rl = picotRadius(graph.nodes[t]) * gScale[t];
        const e = gScale[t] > 1 ? rl * 2.9 * 0.85 : rl * 2;
        return { x: X[t] + Math.cos(ROT[t]) * e, y: Y[t] + Math.sin(ROT[t]) * e, resolved: true };
      }
      if (rect) {
        // a row end: beside the row, at its mid-height, on the body's edge; the unused loop of a
        // foundation chain: just under the chain (so it belongs to the bottom side)
        if (a.part === 'side') { const p = (c2cPlaced && c2cSidePoint(graph, c2cPlaced, n.id, t)) || rowEndPoint(t); return { x: p.x, y: p.y, resolved: true }; }
        if (graph.nodes[t].type === 'ch' && graph.nodes[t].round === 0 && stadium) {
          // the chains at the ends of the core: round the end (the corner's bisector); else the top
          // loops above the chain, the unused loops below it
          const c = rect.core;
          if (Math.abs(TX[t] - c[0].x) < 1e-6) return { x: TX[t] - 0.02, y: TY[t], resolved: true };
          if (Math.abs(TX[t] - c[1].x) < 1e-6) return { x: TX[t] + 0.02, y: TY[t], resolved: true };
          return { x: TX[t], y: TY[t] + (a.part === 'base' ? 0.02 : -0.02), resolved: true };
        }
        if (a.part === 'base') return { x: TX[t], y: TY[t] + 0.02, resolved: true };
      }
      return { x: TX[t], y: TY[t], resolved: true };
    }
    const sp = graph.spaces[a.space];
    if (!sp) return null;
    if (sp.kind === 'ring') {
      // (a ring made in the round: on its loop, at the stem side, once it is placed)
      if (midSp[sp.id]) { const P = pod.get(sp.id)!; if (!P.c) return null; const q = podAt(sp.id, 0, ringR[sp.id]); return { x: q.x, y: q.y, resolved: true }; }
      if (atS === undefined) return null;
      const [x, y] = F.pos(atS, ringR[sp.id]);
      return { x, y, resolved: false };
    }
    const nCh = sp.chains.length;
    if (!nCh) return null;
    const m = (n.type === 'slst' ? spaceSl : spaceSt)[sp.id].length;
    const j = fanJ.get(n.id * 0x10000 + sp.id) ?? posInSpace[sp.id].get(n.id) ?? 1;
    // physics.md §3 attachment c_q, drawn at its continuous position: one stitch in a ch-2 space sits
    // at the middle of the arch, not on its second chain (which would skew an n-fold round)
    const qf = Math.min(nCh, Math.max(1, (j * (nCh + 1)) / (m + 1)));
    const q0 = Math.floor(qf), q1 = Math.min(nCh, q0 + 1), f = qf - q0;
    const c0 = sp.chains[q0 - 1], c1 = sp.chains[q1 - 1];
    if (!placed[c0] || !placed[c1]) return null;
    const x0 = X[c0] - LX[c0], y0 = Y[c0] - LY[c0], x1 = X[c1] - LX[c1], y1 = Y[c1] - LY[c1];
    return { x: x0 + (x1 - x0) * f, y: y0 + (y1 - y0) * f, resolved: true };
  };

  /** Row end of the row whose edge stitch is t (border rounds): on the body's edge, at the row's mid-height. */
  const rowEndPoint = (t: number): Pt => {
    const c2cSide = c2cPlaced?.side.get(t);
    if (c2cSide) return c2cSide;
    const R = roundsOut[graph.nodes[t].round];
    const core = rect!.core;
    const xL = Math.min(...core.map((p) => p.x)), xR = Math.max(...core.map((p) => p.x));
    const x = X[t] < (xL + xR) / 2 ? xL : xR;
    const y = R ? -(R.r0 + R.r) / 2 : Y[t];
    return { x, y };
  };
  const spacesOut: ChartSpace[] = [];
  const roundsOut: ChartRound[] = [];
  let prevTop = firstRing ? ringR[firstRing.id] : 0;
  let prevDir: 1 | -1 = 1;
  const ringPlaced = new Set<number>();

  // Flatness ρ without the loop rise of the previous round: the drawn arcs model that rise.
  const flatTarget = (k: number) => {
    const fl = flat?.rounds[k];
    if (!fl || fl.class === 'n/a' || fl.shape === 'border') return 0;
    const pr = k > 0 ? flat!.rounds[k - 1] : undefined;
    const rise = pr && pr.class !== 'n/a' ? Math.max(0, pr.r - pr.rho) : 0;
    return fl.rho - rise;
  };
  // Radial: how far the round just laid out stands below its flatness radius because it is seated
  // along chain loops drawn lying on the round below, not raised as the flatness model raises them
  // (chart units). The model keeps that rise for every later round; the chart takes it off the
  // seated round (`flatTarget`) and, from it, off the rounds worked on it in turn, each into the
  // round before: taken off one round only, the next round was pushed back up to the model's
  // radius, on stems four times its height (issue C-seated-height, mandala seed 6 round 9).
  let flatLag = 0;
  /** Every stitch of round k worked into round k − 1 only (its stitches or its spaces). */
  const onRoundBefore = (k: number): boolean => {
    const R = graph.rounds[k];
    if (!R || R.first < 0 || k < 1) return false;
    let any = false;
    for (let id = R.first; id <= R.last; id++) {
      const nd = graph.nodes[id];
      if (nd.type === 'ch' || nd.type === 'picot') continue;
      for (const a of nd.into) {
        const r = 'node' in a ? graph.nodes[a.node]?.round : graph.spaces[a.space]?.round;
        if (r !== k - 1) { if (nd.type === 'slst') continue; return false; }
        if (nd.type !== 'slst') any = true;
      }
    }
    return any;
  };

  /** Outer outline of a pointed round: per angle, the furthest symbol, falling off sideways (a star hull). */
  const outlineOf = (ids: number[], rBase: number): number[] => {
    const pts: [number, number][] = [];
    for (const id of ids) {
      if (!placed[id]) continue;
      let x = X[id], y = Y[id];
      if (kind[id] === 'picot') { const e = (gScale[id] > 1 ? 2.5 : 2) * picotRadius(graph.nodes[id]) * gScale[id]; x += Math.cos(ROT[id]) * e; y += Math.sin(ROT[id]) * e; }
      pts.push([Math.atan2(-y, x), Math.hypot(x, y) + 0.35]);
    }
    const out: number[] = [];
    for (let i = 0; i < OUTLINE_N; i++) {
      const th = (TAU * i) / OUTLINE_N;
      let r = rBase + 0.35;
      for (const [a, rr] of pts) {
        const d = Math.abs(mod(th - a + Math.PI, TAU) - Math.PI);
        r = Math.max(r, rr - OUTLINE_SLOPE * rr * d);
      }
      out.push(Math.round(r * 1000) / 1000);
    }
    return out;
  };

  /** a filet row's first mesh: its counting chain's column stands one chain beyond the base chain
   *  it is worked into (the foundation's last base chain, drawn along the base) */
  const filetFoot = new Set<number>();
  for (const R of graph.rounds) {
    const k = R.index;
    const fl: RoundFlatness | undefined = flat?.rounds[k];
    const first = R.first, last = R.last;
    const emptyBounds: Bounds = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    if (first < 0) {
      roundsOut.push({
        index: k, label: R.label, short: shortLabel(R.label), kind: R.kind, r: prevTop, r0: prevTop, rOuter: prevTop,
        dir: prevDir, joined: !!R.joined, labelAt: { x: 0, y: 0 }, first, last, bounds: emptyBounds, flat: fl, s0: start,
      });
      continue;
    }
    const ids: number[] = [];
    for (let i = first; i <= last; i++) ids.push(i);

    // --- the round's frame
    const isBorder = borderStart > 0 && k >= borderStart && R.kind === 'round';
    const isStad = stadium && k >= 1;
    const isPoly = !!poly && k >= poly.from;
    /** a rounded rectangle round the foundation chain (rectangle in the round) */
    const isRect = !!stadRect && isStad && k >= stadRect.from;
    /** the squaring round: the first polygon round on a round centre (its tops on the polygon, its bases on the circle) */
    const squaring = isPoly && k === blendFrom;
    let rcK = rcOf(k);
    // (circle to square: once the blend has played out (three rounds past the squaring round) the
    // corner arc's radius itself sharpens, not its share of the round; a medallion squared off in
    // its last round or two keeps the blend)
    if (poly && blendFrom >= 0 && k >= blendFrom + POLY_RC_AFTER && Number.isFinite(rcAbs) && prevTop > 0) {
      rcK = Math.min(rcK, (POLY_RC_ABS + (rcAbs - POLY_RC_ABS) * 0.5) / prevTop);
    }
    /** Rectangle core round the chain, `a` out from it on every side (ends included). */
    const rectCore = (a: number): FrameSpec => {
      const c = rect!.core, x0 = Math.min(c[0].x, c[1].x), x1 = Math.max(c[0].x, c[1].x);
      return { kind: 'offset', core: [{ x: x0 - a, y: a }, { x: x1 + a, y: a }, { x: x1 + a, y: -a }, { x: x0 - a, y: -a }], a };
    };
    /** closed round on a course (circle, polygon, rounded rectangle, stadium) */
    const closed = radial || isBorder;
    /** centre-based round (rings, hubs, arms, symmetry, spirals, the flatness radius) */
    const circular = radial && !isStad;
    let OF: OffsetFrame | null = null;
    if (stadium && k === 0) {
      // the foundation chain of a piece worked round both its sides: a straight line, one stitch
      // width per chain, the hook end on the right
      const m = ids.length;
      ids.forEach((id, j) => {
        const x = j - (m - 1) / 2;
        place(id, x, 0, 0); kind[id] = 'chain'; S[id] = x; course[id] = 1;
      });
      // the core runs between the end chains round 1 works into (not a skipped chain at the hook end)
      let lo = Infinity, hi = -Infinity;
      const R1 = graph.rounds[1];
      for (let id = R1.first; id >= 0 && id <= R1.last; id++) for (const an of graph.nodes[id].into) if ('node' in an && an.node >= first && an.node <= last) { lo = Math.min(lo, an.node); hi = Math.max(hi, an.node); }
      if (!(hi > lo)) { lo = first; hi = last; }
      const x0 = X[lo], x1 = X[hi];
      rect = { kind: 'offset', core: [{ x: x0, y: 0 }, { x: x1, y: 0 }], a: 0 };
      const b = emptyB();
      for (const id of ids) growPt(b, X[id], Y[id], 0.45);
      roundsOut.push({
        index: k, label: R.label, short: shortLabel(R.label), kind: R.kind, r: 0, r0: 0, rOuter: 0.2,
        dir: 1, joined: !!R.joined, labelAt: { x: x0 - 0.9, y: 0 }, first, last, bounds: b, flat: fl, s0: start, frame: rect,
      });
      prevTop = 0; prevDir = 1; lastWorked = k;
      continue;
    }
    if (isBorder && !rect && c2cPlan) {
      // a C2C body: its tiles on their grid, the border round the grid
      c2cPlaced = placeC2C(graph, c2cPlan);
      const P = c2cPlaced;
      for (let id = 0; id < first; id++) {
        if (!P.done[id]) continue;
        X[id] = TX[id] = P.x[id]; Y[id] = TY[id] = P.y[id]; ROT[id] = P.rot[id]; placed[id] = 1; H[id] = 0;
        legs[id] = P.legs[id];
        if (P.kind[id]) kind[id] = P.kind[id]!;
      }
      rect = { kind: 'offset', core: [{ x: 0, y: 0 }, { x: P.w, y: 0 }, { x: P.w, y: -P.h }, { x: 0, y: -P.h }], a: 0 };
      prevTop = 0;
    }
    if (isBorder && !rect) {
      // the body's rectangle: everything worked so far
      let xL = Infinity, xR = -Infinity, yT = Infinity, yB = -Infinity;
      for (let id = 0; id < first; id++) {
        if (!placed[id]) continue;
        for (const [x, y] of [[X[id], Y[id]], [TX[id], TY[id]]]) { xL = Math.min(xL, x); xR = Math.max(xR, x); yT = Math.min(yT, y); yB = Math.max(yB, y); }
      }
      if (!Number.isFinite(xL)) { xL = 0; xR = 1; yT = -1; yB = 0; }
      rect = { kind: 'offset', core: [{ x: xL, y: yB }, { x: xR, y: yB }, { x: xR, y: yT }, { x: xL, y: yT }], a: 0 };
      prevTop = 0;
    }
    if (isRect) {
      const a0 = Math.max(0.05, prevTop * (1 - rcK));
      OF = offsetFrame(rectCore(a0), Math.max(0.05, prevTop * rcK));
      F = OF;
    } else if (isBorder || isStad) {
      OF = offsetFrame(rect!, prevTop + 0.5);
      F = OF;
    } else if (isPoly) {
      if (Number.isNaN(polyPhase)) {
        // the corners stand over the anchors of this round's corner groups
        const n = poly!.n;
        let cx = 0, cy = 0;
        let groups = poly!.groups.get(k) ?? [];
        if (!groups.length) {
          // no corner groups in this round (a squaring round of plain fans: its corners are where the
          // next round turns them): the corners stand under the next round's corner groups — over
          // the stitches of this round they are worked into (or the stitches beside its loops)
          let k2 = -1;
          for (const kk of poly!.groups.keys()) if (kk > k && (k2 < 0 || kk < k2)) k2 = kk;
          const under: number[][] = [];
          for (const gr of k2 > k ? poly!.groups.get(k2) ?? [] : []) {
            const ids: number[] = [];
            for (const a of graph.nodes[gr[Math.floor(gr.length / 2)]]?.into ?? []) {
              const cand = 'node' in a ? [a.node] : graph.spaces[a.space]?.chains ?? [];
              for (const c of cand) {
                if (graph.nodes[c]?.round !== k) continue;
                // a chain: the nearest stitch of the round either side of it
                let lo = c, hi = c;
                while (lo > first && !graph.nodes[lo].into.length) lo--;
                while (hi < last && !graph.nodes[hi].into.length) hi++;
                for (const u of graph.nodes[c].into.length ? [c] : [lo, hi]) if (graph.nodes[u].into.length) ids.push(u);
              }
            }
            if (ids.length) under.push(ids);
          }
          if (under.length >= poly!.n) groups = under;
        }
        for (const gr of groups) {
          const nd = graph.nodes[gr[Math.floor(gr.length / 2)]];
          let p = legPoint(nd, 0, undefined);
          // (a corner group worked into one chain space — "(3 dc, ch 2, 3 dc) in next ch-3 sp" — whose
          // legs spread along the space: over the space's middle, not its middle stitch's end of it)
          const a0g = nd.into[0];
          const inOneSp = !!a0g && 'space' in a0g && gr.every((u) => { const b = graph.nodes[u].into[0]; return !graph.nodes[u].into.length || (!!b && 'space' in b && b.space === a0g.space); });
          if (p && gr.length > 1 && (inOneSp || !(poly!.groups.get(k) ?? []).length)) {
            // (the stitches under a corner: their mean direction)
            let sx = 0, sy = 0;
            for (const u of gr) { const q = legPoint(graph.nodes[u], 0, undefined); if (q) { const l = Math.hypot(q.x, q.y) || 1; sx += q.x / l; sy += q.y / l; } }
            if (sx || sy) p = { ...p, x: sx, y: sy };
          }
          if (!p && nd.type === 'ch' && !nd.countsAs) {
            // an arc corner (a bare chain arc, corners.ts `guidedArcs`): over the middle of the
            // anchors of the stitches either side of it
            let lo = gr[0] - 1, hi = gr[gr.length - 1] + 1;
            while (lo >= first && !graph.nodes[lo].into.length) lo--;
            while (hi <= last && !graph.nodes[hi].into.length) hi++;
            const pa = lo >= first ? legPoint(graph.nodes[lo], 0, undefined) : null;
            const pb = hi <= last ? legPoint(graph.nodes[hi], 0, undefined) : null;
            if (pa && pb) {
              const la = Math.hypot(pa.x, pa.y) || 1, lb = Math.hypot(pb.x, pb.y) || 1;
              p = { ...pa, x: pa.x / la + pb.x / lb, y: pa.y / la + pb.y / lb };
            }
          }
          if (!p) continue;
          const a = Math.atan2(-p.y, p.x) * n;
          cx += Math.cos(a); cy += Math.sin(a);
        }
        polyPhase = cx || cy ? Math.atan2(cy, cx) / n : start;
        // a polygon sits on a side (a square's sides level, a hexagon flat at the bottom): turn the
        // whole piece by starting round 1 elsewhere (everything after follows its anchors) — known
        // here, at the first polygon round, so the layout starts again now rather than after
        // laying out the whole piece once for nothing
        if (opts.startAngle === undefined) {
          const step = TAU / n;
          const d = mod(-Math.PI / 2 + Math.PI / n - polyPhase + step / 2, step) - step / 2;
          if (Math.abs(d) > 1e-9) return layOut(asMade, params, { ...opts, startAngle: start + d }, even);
        }
      }
      const a0 = Math.max(0.05, prevTop * (1 - rcK));
      OF = offsetFrame({ kind: 'offset', core: regularCore(poly!.n, a0, polyPhase), a: a0 }, Math.max(0.05, prevTop * rcK));
      F = OF;
    } else F = baseF;
    /** Course length (in s units) of a length d along the round at height r. */
    const lenC = (d: number, r: number) => (OF ? (TAU * d) / OF.circ(r) : d / r);

    // --- ring chains of rings made in this round
    for (const sp of ringSpaces) {
      if (sp.kind !== 'ring' || sp.round !== k || ringPlaced.has(sp.id) || !sp.chains.length) continue;
      ringPlaced.add(sp.id);
      // (a ring made on the course: placed with the round, where its first chain comes)
      if (midSp[sp.id]) { for (const c of sp.chains) kind[c] = 'ringch'; continue; }
      const n = sp.chains.length;
      const r0 = ringR[sp.id];
      sp.chains.forEach((c, j) => {
        const s = start + (TAU * (j + 0.5)) / n;
        const [x, y] = F.pos(s, r0);
        place(c, x, y, tangentRot(F, x, y, s, closed));
        S[c] = s; kind[c] = 'ringch';
      });
      const ring = { x: 0, y: 0 };
      spacesOut.push({ id: sp.id, round: k, kind: 'ring', d: circlePath(ring.x, ring.y, r0), apex: r0 });
    }
    for (const sp of ringSpaces) {
      if (sp.kind === 'ring' && sp.round === k && !sp.chains.length && !ringPlaced.has(sp.id)) {
        ringPlaced.add(sp.id);
        spacesOut.push({ id: sp.id, round: k, kind: 'ring', d: circlePath(0, 0, ringR[sp.id]), apex: ringR[sp.id] });
      }
    }

    for (const sp of loopCloser.values()) if (graph.spaces[sp].round === k) for (const c of graph.spaces[sp].chains) kind[c] = 'ringch';

    // --- hub chains (centre of "ch 2, 6 sc in 2nd ch from hook")
    let anyPlacedBefore = false;
    if (first > 0) {
      // (placed nodes before this round, ring chains aside: scanned from where the last scan stopped)
      if (placedScan.any) anyPlacedBefore = true;
      else {
        for (let i = placedScan.upto; i < first; i++) if (placed[i] && kind[i] !== 'ringch') { placedScan.any = true; break; }
        placedScan.upto = first;
        anyPlacedBefore = placedScan.any;
      }
    }
    if (!anyPlacedBefore) {
      for (const id of ids) {
        const n = graph.nodes[id];
        if (n.type !== 'ch' || n.role === 'tch' || chainSpace[id] >= 0) continue;
        if (kids.nodes[id].some((c) => graph.nodes[c].round === k && graph.nodes[c].type !== 'slst')) {
          hub[id] = 1; kind[id] = 'chain';
        }
      }
      const hubs = ids.filter((id) => hub[id]);
      hubs.forEach((id, j) => {
        const s = start + (TAU * j) / Math.max(1, hubs.length);
        const [x, y] = hubs.length > 1 ? F.pos(s, 0.15) : [0, 0];
        place(id, x, y, 0); S[id] = s;
      });
    }

    // a round worked onto the arms of a pointed round (into the picots at their tips): it joins the
    // tips, so it is judged by blocking too (no flatness radius, no band)
    const afterPointed = circular && !!roundsOut.length && !!roundsOut[roundsOut.length - 1].pointed;
    // --- arms: chain spines worked back along, long chain loops with a picot at the top
    const arms: ArmInfo[] = circular && anyPlacedBefore ? detectArms(graph, k, first, last, kids.nodes, hub) : [];
    const armAt = new Int32Array(last - first + 1).fill(-1);
    const armItem: number[] = arms.map(() => -1);
    arms.forEach((a, i) => { for (let id = a.first; id <= a.last; id++) armAt[id - first] = i; });
    // --- work onto a leaf of an earlier round (up its other side, round its tip chain, down the
    // stitches of its first side): each run on one leaf is a group, laid out on the leaf, taking one
    // place on the course at the leaf's angle (the chains and picots between its stitches with it)
    const groups: { leaf: number; first: number; last: number }[] = [];
    const grpAt = new Int32Array(last - first + 1).fill(-1);
    if (circular && leaves.length) {
      const attached = (id: number): number => {
        const nd = graph.nodes[id];
        if (nd.type === 'ch' || nd.type === 'picot' || !nd.into.length) return -1;
        let lf = -1;
        for (const a of nd.into) {
          if (!('node' in a)) {
            // a loop worked round the leaf in an earlier round (the chain at a leaf's tip), joined
            // into (a fan worked in it stands on the loop instead, below)
            const sp = graph.spaces[a.space];
            if (!sp || sp.kind === 'ring' || sp.round >= k || !sp.chains.length || kids.spaces[a.space].length > 2) return -1;
            const l0 = leafOf[sp.chains[0]];
            if (l0 < 0 || (lf >= 0 && l0 !== lf) || !sp.chains.every((c) => leafOf[c] === l0 && Number.isFinite(NX[c]))) return -1;
            lf = l0;
            continue;
          }
          if (a.node < 0 || a.node >= first || leafOf[a.node] < 0) return -1;
          const t = graph.nodes[a.node];
          // a chain from its other side (a spine or tip chain), a stitch on its top
          if (t.type === 'ch' ? a.part !== 'base' || (armRole[a.node] !== 'spine' && armRole[a.node] !== 'tip') : !!a.part || t.type === 'picot') return -1;
          if (lf >= 0 && leafOf[a.node] !== lf) return -1;
          lf = leafOf[a.node];
        }
        return lf;
      };
      let cur = -1;
      for (let id = first; id <= last; id++) {
        if (armAt[id - first] >= 0) { cur = -1; continue; }
        const lf = attached(id);
        if (lf >= 0) {
          if (cur >= 0 && groups[cur].leaf === lf) {
            for (let x = groups[cur].last + 1; x <= id; x++) grpAt[x - first] = cur;
            groups[cur].last = id;
          } else {
            groups.push({ leaf: lf, first: id, last: id });
            cur = groups.length - 1;
            grpAt[id - first] = cur;
          }
          continue;
        }
        const nd = graph.nodes[id];
        // (chains and picots may lie between two stitches of the group)
        if ((nd.type === 'ch' && nd.role !== 'tch') || nd.type === 'picot') continue;
        cur = -1;
      }
    }
    const grpItem: number[] = groups.map(() => -1);

    /** a pointed round: an arm before its first anchored stitch is placed across the seam */
    const seamArm = circular && arms.length > 0;
    // --- classify + build items
    const items: Item[] = [];
    const itemOf = new Int32Array(last - first + 1).fill(-1);
    const travel: number[] = [];
    const ringJoins: number[] = [];
    let run: number[] | null = null;
    const flushRun = (counting: boolean) => {
      if (!run) return;
      const rep = run[run.length - 1];
      const ca = graph.nodes[rep].countsAs;
      // a counting turning chain stands in for its stitch: it takes that stitch's room
      // (rows: every column is one stitch wide, as charts draw them — a dc row is as wide as the
      // chain it is worked on)
      const cHalf = ca ? DIM.stHalf * (closed ? Math.max(1, stitchParam(params, ca).width / unit) : 1) : DIM.tchHalf;
      items.push({
        ids: run, rep, kind: counting ? 'tch' : 'tchLoose',
        half: counting ? cHalf : DIM.tchLooseHalf, w: counting ? 1 : 0.05, t: NaN,
      });
      for (const id of run) itemOf[id - first] = items.length - 1;
      run = null;
    };
    // Stitches that travel along the round below before the round proper starts ("4 sc in next ch-7
    // sp, *ch 9, sc in next ch-7 sp* x7, ch 9, sl st in 8th last sc"): the closing join goes into a
    // later stitch of the round, so the ones before it lie under the last loop — drawn along the
    // space they are worked into, off the round's course, not on it under that loop.
    const travelSt = new Set<number>();
    if (closed && last > first) {
      const J = graph.nodes[last];
      const a = J.type === 'slst' ? J.into[0] : undefined;
      const T = a && 'node' in a ? a.node : -1;
      if (T > first && T < last && graph.nodes[T].round === k && graph.nodes[T].type !== 'ch') {
        let ok = true;
        for (let q = first; q < T && ok; q++) {
          const nq = graph.nodes[q];
          ok = nq.type !== 'ch' && nq.type !== 'slst' && nq.type !== 'picot' && nq.into.length === 1 && 'space' in nq.into[0];
        }
        if (ok) for (let q = first; q < T; q++) travelSt.add(q);
      }
    }
    const travelStitches: number[] = [];
    const shellPicot = new Set<number>();
    // what is worked into a ring made in the round (or an earlier one) stands round that ring, off the
    // course: from its first stitch to its last, with the chains, picots and joins between them and
    // the picots straight after
    const podOf = new Int32Array(last - first + 1).fill(-1);
    const podMembers = new Map<number, number[]>();
    if (pod.size) {
      const span = new Map<number, [number, number]>();
      for (let id = first; id <= last; id++) {
        const sp = coverOf(graph.nodes[id]);
        if (sp < 0 || !pod.get(sp)!.c && graph.spaces[sp].round !== k) continue;
        const sv = span.get(sp);
        if (sv) sv[1] = id; else span.set(sp, [id, id]);
      }
      for (const [sp, [a, b0]] of span) {
        let b = b0;
        while (b + 1 <= last && graph.nodes[b + 1].type === 'picot') b++;
        const mem: number[] = [];
        for (let id = a; id <= b; id++) {
          const nd = graph.nodes[id];
          if (podOf[id - first] >= 0) continue;
          if (coverOf(nd) === sp || nd.type === 'picot' || nd.type === 'slst' || (nd.type === 'ch' && nd.role !== 'tch')) { podOf[id - first] = sp; mem.push(id); }
        }
        podMembers.set(sp, mem);
      }
    }
    /** rings made in the round: their first chain, and the stitch they stand on (a ring with no stem), or −1 */
    const podItems: { c1: number; on: number }[] = [];
    for (const id of ids) {
      const n = graph.nodes[id];
      const gi = grpAt[id - first];
      if (gi >= 0) {
        flushRun(false);
        // a group on a leaf: one place on the course, at the leaf's angle
        if (grpItem[gi] < 0) {
          items.push({ ids: [id], rep: id, kind: 'leaf', half: 0.34, w: 1, t: leaves[groups[gi].leaf].s });
          grpItem[gi] = items.length - 1;
        }
        itemOf[id - first] = grpItem[gi];
        continue;
      }
      if (n.type === 'ch' && n.role === 'tch' && !(armAt[id - first] >= 0 && arms[armAt[id - first]].tipCh?.includes(id))) {
        kind[id] = 'tch';
        (run ??= []).push(id);
        if (n.countsAs) flushRun(true);
        continue;
      }
      flushRun(false);
      const ai = armAt[id - first];
      if (ai >= 0) {
        // the whole arm takes one place on the course, at its base
        if (armItem[ai] < 0) {
          items.push({ ids: [id], rep: id, kind: 'arm', half: arms[ai].kind === 'loop' ? 0.42 : 0.34, w: 0.03, t: NaN });
          armItem[ai] = items.length - 1;
        }
        itemOf[id - first] = armItem[ai];
        continue;
      }
      if (podOf[id - first] >= 0) {
        const t = n.type;
        kind[id] = t === 'ch' ? 'chain' : t === 'picot' ? 'picot' : t === 'slst' ? 'slst' : 'stitch';
        if (t === 'slst') role[id] = 'travel';
        continue;
      }
      if (n.type === 'ch' && chainSpace[id] >= 0 && archSp[chainSpace[id]] >= 0) {
        // (a covered loop slipped back: laid out with what covers it)
        kind[id] = 'chain';
        continue;
      }
      if (n.type === 'slst' && id > first && chainSpace[id - 1] >= 0 && archSp[chainSpace[id - 1]] >= 0 && graph.spaces[chainSpace[id - 1]].chains.at(-1) === id - 1) {
        kind[id] = 'slst'; role[id] = 'travel';
        continue;
      }
      if (kind[id] === 'ringch' && chainSpace[id] >= 0 && midSp[chainSpace[id]] && graph.spaces[chainSpace[id]].chains[0] === id) {
        // the ring takes one place on the course, where its first chain comes
        const sp = chainSpace[id];
        // (it stands beyond the round's top on its stem: on the course it takes a stitch's room; rings
        // that come close are kept apart by shortening what stands round them)
        // (round a circle the rings stand side by side, as many as the round has: room for them at
        // their most shortened — they stand beyond the course, where the round is wider — so a round
        // crowded with rings widens only as far as it must)
        const P0 = pod.get(sp)!;
        const room = closed ? Math.max(DIM.stHalf, 0.75 * (ringR[sp] + 0.45 * P0.hc + (P0.picots ? 0.45 : 0.35))) : DIM.stHalf;
        // (a ring with no stem, slipped back into where the stitch before it was worked, stands on that
        // stitch: the room is that stitch's)
        const ia = id - 1 >= first ? itemOf[id - 1 - first] : -1;
        // (likewise a ring made straight after a stitch, with no stem: "sc in next st, ch 8, sl st in 8th
        // ch from hook to form ring")
        if (ia >= 0 && items[ia].kind === 'st' && items[ia].rep === id - 1) {
          items[ia].half = Math.max(items[ia].half, room);
          podItems.push({ c1: id, on: id - 1 });
          continue;
        }
        items.push({ ids: [id], rep: id, kind: 'pod', half: room, w: 0.03, t: NaN });
        itemOf[id - first] = items.length - 1;
        podItems.push({ c1: id, on: -1 });
        continue;
      }
      if (kind[id] === 'ringch' || hub[id]) continue;
      const push = (it: Omit<Item, 'ids' | 'rep' | 't'>) => {
        items.push({ ids: [id], rep: id, t: NaN, ...it });
        itemOf[id - first] = items.length - 1;
      };
      // (a knot stitch, its loop drawn out long, takes its length along the course)
      // (in rows a run of knots between two stitches arches over what it skips (below): it takes no
      // more of the row than a chain)
      if (n.type === 'ch') { kind[id] = 'chain'; push({ kind: 'ch', half: n.tag === 'knot' && radial ? Math.max(DIM.chHalf, 0.45 * knotLen(n)) : DIM.chHalf, w: 0.03 }); continue; }
      if (n.type === 'picot') {
        kind[id] = 'picot';
        // a picot made straight after a stitch closes into that stitch's top: drawn on top of it
        // (chart convention), taking no room on the course; consecutive picots share the stitch
        const pv = id - 1;
        const pvi = pv >= first ? itemOf[pv - first] : -1;
        // (unless it stands in a shell between stitches worked into one place — "(4 sc, picot, 4 sc) in
        // next ch-5 sp": a picot of the shell's edge, between those stitches' tops)
        let nx = id + 1;
        while (nx <= last && graph.nodes[nx].type === 'picot') nx++;
        const keyAt = (q: number) => { const a = graph.nodes[q]?.into[0]; return a ? anchorKey(a) : ''; };
        const inShell = topOf[pv] < 0 && pv >= first && nx <= last && graph.nodes[pv].type !== 'ch' && graph.nodes[nx].type !== 'ch'
          && graph.nodes[pv].into.length === 1 && graph.nodes[nx].into.length === 1 && keyAt(pv) !== '' && keyAt(pv) === keyAt(nx);
        if (inShell) shellPicot.add(id);
        if (!inShell && pv >= first && (topOf[pv] >= 0 || (pvi >= 0 && items[pvi].kind === 'st' && items[pvi].rep === pv))) {
          topOf[id] = topOf[pv] >= 0 ? topOf[pv] : pv;
          continue;
        }
        push({ kind: 'picot', half: DIM.picotHalf * Math.sqrt((n.chains ?? 3) / 3), w: 0.03 });
        continue;
      }
      if (n.type === 'slst') {
        kind[id] = 'slst';
        if (loopCloser.has(id)) { role[id] = 'ringjoin'; ringJoins.push(id); continue; }
        const a = n.into[0];
        if (a && 'node' in a && graph.nodes[a.node]) {
          const t = graph.nodes[a.node];
          if (kind[a.node] === 'ringch') { role[id] = 'ringjoin'; ringJoins.push(id); continue; }
          // (a sl st into a picot of this round on the way — joining a petal to the one before — sits
          // on that picot, like a surface sl st; the round's own join closes it)
          if (t.round === k && !(t.type === 'picot' && id !== last)) { role[id] = 'join'; push({ kind: 'join', half: DIM.joinHalf, w: 0.2 }); continue; }
        }
        role[id] = 'travel'; travel.push(id);
        continue;
      }
      kind[id] = 'stitch';
      if (travelSt.has(id)) { role[id] = 'travel'; travelStitches.push(id); continue; }
      const legsN = n.into.length;
      const half = n.tag === 'cluster' || n.type === 'popcorn' || n.type === 'puff'
        ? Math.max(DIM.clusterHalf, DIM.stHalf * wRel(n)) : DIM.stHalf * (closed ? Math.max(1, wRel(n)) : 1) * (legsN > 2 ? 1.1 : 1);
      push({ kind: 'st', half, w: 1 });
    }
    flushRun(false);

    // --- stitches sharing an anchor (fans)
    {
      const cnt = new Map<string, number>();
      const keyOf = (id: number) => { const a = graph.nodes[id].into[0]; return a ? anchorKey(a) : ''; };
      for (const it of items) if (it.kind === 'st') { const kk = keyOf(it.rep); if (kk) cnt.set(kk, (cnt.get(kk) ?? 0) + 1); }
      for (const it of items) if (it.kind === 'st' && (cnt.get(keyOf(it.rep)) ?? 0) >= 2) fan[it.rep] = 1;
    }

    // --- direction
    // (a round of reverse sc — crab stitch, notation.md 3.14 — walks the round below backwards
    // without turning: its stitches run the other way, as a turned round's do)
    const reversed = !!(R as { reversed?: boolean }).reversed;
    let dir: 1 | -1 = radial ? (k === 0 || roundsOut.length === 0 ? 1 : (R.turned || reversed ? (-prevDir as 1 | -1) : prevDir)) : 1;

    // --- desired positions from anchors
    const rawLegCourse = (n: Node): number[] => {
      const out: number[] = [];
      for (let l = 0; l < n.into.length; l++) {
        const p = legPoint(n, l, undefined);
        if (p && p.resolved) {
          // the first border round's top: stitches of the last row are on the top edge, however low
          // they stand below the row's tallest (a sc beside a bobble)
          // (and so are its chain spaces — a granny stripe's or a moss stitch's ch-1 spaces, drawn a
          // little below its tallest tops: projected as they stand, those near a corner fell on the
          // side beside it, a step back that turned the whole border round the body once more)
          const a = n.into[l];
          const lastRow = 'node' in a ? !a.part && graph.nodes[a.node]?.round === k - 1 : graph.spaces[a.space]?.kind === 'chsp' && graph.spaces[a.space].round === k - 1;
          if (isBorder && k === borderStart && !c2cPlaced && lastRow) {
            const yTop = Math.min(...rect!.core.map((q) => q.y));
            out.push(F.course(p.x, Math.min(p.y, yTop - 1e-3)));
          } else out.push(F.course(p.x, p.y));
        } else {
          const a = n.into[l];
          if ('node' in a && graph.nodes[a.node]?.round === k) {
            const ii = itemOf[a.node - first];
            if (ii >= 0 && Number.isFinite(items[ii].t)) out.push(items[ii].t);
          }
        }
      }
      return out;
    };
    let resolvedLegs = 0;
    /** a foundation chain's skipped chains counting as a stitch: stand beyond its last chain */
    const beyondTch = new Set<number>();
    /** a shell fanned out beyond the row's edge (crosswise short rows) */
    const shellOut = new Set<number>();
    /** the next row is worked into the row ends (a crosswise edging's heading row) */
    const sideNext = (kk: number) => {
      const R = graph.rounds[kk + 1];
      // (an empty next row — "Row 3: fasten off." — has no nodes: first = last = -1)
      if (!R || R.kind !== 'row' || R.first < 0) return false;
      let any = false;
      for (let q = R.first; q <= R.last; q++) for (const a of graph.nodes[q].into) { if ('part' in a && (a as any).part === 'side') any = true; }
      return any;
    };
    for (const it of items) {
      if (it.kind !== 'st' && it.kind !== 'tch') continue;
      const n = graph.nodes[it.rep];
      for (let l = 0; l < n.into.length; l++) { const p = legPoint(n, l, undefined); if (p?.resolved) resolvedLegs++; }
    }
    const central = resolvedLegs === 0 && !groups.length;

    // a round of chains only (foundation chain): chains are the base of the next row, space them like stitches
    if (!items.some((it) => it.kind !== 'ch' && it.kind !== 'tchLoose')) {
      for (const it of items) if (it.kind === 'ch') it.half = DIM.stHalf;
      // (the first mesh of a filet row, "dc in 8th ch from hook (skipped ch count as dc, ch 2)": its
      // counting chain stands on the last base chain — the chains it turns from rise beside it — so
      // the base under the first mesh is the last base chain and the one before: both drawn along
      // the base, as many as under the others, and the column one chain beyond, the square square)
      const chIdx = new Map<number, number>();
      items.forEach((it, i) => { if (it.kind === 'ch') chIdx.set(it.rep, i); });
      for (const nd of graph.nodes) {
        if (nd.role !== 'tch' || !nd.countsAs || nd.into.length !== 1 || !('node' in nd.into[0])) continue;
        const t = nd.into[0].node;
        if (!chIdx.has(t)) continue;
        let q = nd.id + 1, c = 0;
        while (graph.nodes[q] && graph.nodes[q].type === 'ch' && !graph.nodes[q].into.length && graph.nodes[q].role !== 'tch') { c++; q++; }
        const s1 = graph.nodes[q];
        if (!c || !s1 || s1.type === 'ch' || s1.into.length !== 1 || !('node' in s1.into[0])) continue;
        const d = s1.into[0].node;
        q++;
        let c2 = 0;
        while (graph.nodes[q] && graph.nodes[q].type === 'ch' && !graph.nodes[q].into.length) { c2++; q++; }
        const s2 = graph.nodes[q];
        if (c2 !== c || !s2 || s2.type === 'ch' || s2.into.length !== 1 || !('node' in s2.into[0])) continue;
        const d2 = s2.into[0].node, sg = Math.sign(t - d);
        if (!sg || Math.sign(d - d2) !== sg || Math.abs(d - d2) !== c + 1 || Math.abs(t - d) !== c || !chIdx.has(d)) continue;
        if (c < 2) continue;
        filetFoot.add(nd.id);
      }
    }
    const lin = (it: Item) => 2 * it.half;
    const totalLin = items.reduce((a, it) => a + lin(it), 0);
    // natural radii (before the round's push-out) of the stitches, needed for ρ
    const stItems = items.filter((it) => it.kind === 'st' || it.kind === 'tch');
    const legH = (n: Node): { h: number; maxH: number } => {
      let sh = 0, cnt = 0, maxH = 0;
      for (let l = 0; l < n.into.length; l++) {
        const p = legPoint(n, l, start);
        if (!p) continue;
        const h = F.height(p.x, p.y);
        sh += h; cnt++; maxH = Math.max(maxH, h);
      }
      if (!cnt) return { h: prevTop, maxH: prevTop };
      return { h: sh / cnt, maxH };
    };
    // Stitches worked into an earlier round than the one just finished (notation.md 3.13): a round
    // worked only so (behind petals, into the free loops of a FLO round) is a layer of its own — at
    // the height it is worked to, drawn behind; a spike among ordinary stitches stands as tall as its
    // neighbours, its stem reaching down to the earlier round.
    const deep = new Set<number>();
    if (!isBorder && !isStad && lastWorked >= 1) {
      for (const it of stItems) {
        const nd = graph.nodes[it.rep];
        if (nd.into.length && nd.into.every((a) => deepAnchor(graph, a, lastWorked))) deep.add(it.rep);
      }
    }
    // (a tier of leaves worked behind the last, into an earlier round — its arms on stitches worked
    // only so — is a layer behind too; so is a round that completes leaves of a layer behind)
    const leafArm = (A: ArmInfo) => A.kind === 'spine' && [...A.spine, ...A.tip].some((c) => baseKid[c]);
    const allDeep = deep.size > 0 && stItems.every((it) => deep.has(it.rep) || !graph.nodes[it.rep].into.length);
    const behindLeaves = groups.length > 0 && !arms.length && ids.every((id) => {
      const nd = graph.nodes[id];
      if (nd.type === 'ch' || nd.type === 'picot' || !nd.into.length) return true;
      const gi = grpAt[id - first];
      if (gi >= 0) return leaves[groups[gi].leaf].behind;
      return nd.into.every((a) => 'node' in a && a.node >= 0 && a.node < first && !!behindOf[a.node]);
    });
    const behind = circular && ((allDeep && (!arms.length || arms.every(leafArm))) || behindLeaves);
    let natSum = 0, anchorSum = 0;
    for (const it of stItems) {
      const n = graph.nodes[it.rep]; const b = legH(n);
      anchorSum += b.h;
      natSum += (deep.has(it.rep) && !behind ? prevTop : b.h) + hOf(n);
    }
    const meanNat = stItems.length ? natSum / stItems.length : prevTop + 0.5;
    /** a layer behind: the mean height of what it is worked into */
    const anchorTop = stItems.length ? anchorSum / stItems.length : prevTop;
    // The round's radius: at least its stitches' natural height (`base`: standing on what they are
    // worked into, a gap above the round before, the flatness radius) and at least the radius whose
    // course gives every item its room (`room`).
    let base: number, room = 0;
    if (isPoly) {
      // a polygon of inradius h has a course κ·2πh long
      const n = poly!.n;
      const kap = (2 * n * (1 - rcK) * Math.tan(Math.PI / n)) / TAU + rcK;
      room = totalLin / (TAU * fill * kap);
      if (squaring) {
        // the squaring round: its shortest stitches (mid-side) stand their own height above the
        // circle, the taller ones reach out to the corners
        let minH = Infinity;
        for (const it of stItems) minH = Math.min(minH, hOf(graph.nodes[it.rep]));
        base = prevTop + Math.max(minGap, Number.isFinite(minH) ? minH : 0);
      } else base = Math.max(meanNat, prevTop + minGap, arms.length ? 0 : flatTarget(k) / unit / kap);
    } else if (isRect) {
      // course at height h round the rectangle: 2 × the chain + 8(1 − rc)h + 2π·rc·h
      const c = rect!.core, len = Math.abs(c[1].x - c[0].x);
      base = Math.max(meanNat, prevTop + minGap);
      room = (totalLin / fill - 2 * len) / (8 * (1 - rcK) + TAU * rcK);
    } else if (OF) {
      // round a rectangle / a chain: the core's perimeter plus the corner arcs
      base = Math.max(meanNat, prevTop + minGap);
      room = (totalLin / fill - OF.circ(0)) / TAU;
    } else if (radial) {
      // a pointed round's arms stand off the circle: its flatness radius (which counts every chain of
      // the arms as circumference) does not apply
      base = behind ? meanNat : Math.max(meanNat, prevTop + minGap, arms.length || afterPointed || podItems.length ? 0 : flatTarget(k) / unit - (flatLag > 0 && onRoundBefore(k) ? flatLag : 0));
      room = totalLin / (TAU * fill);
    } else {
      base = Math.max(meanNat, prevTop + minGap);
    }
    const hMean = stItems.length ? stItems.reduce((a, it) => a + hOf(graph.nodes[it.rep]), 0) / stItems.length : 1;
    // (an over-full round — more stitches than its course has room for side by side, "(2 sc, picot,
    // 2 sc) in each ch-3 sp", "(hdc, 3 dc, hdc) in next ch-1 sp" all round — is drawn at its own
    // height, its symbols crowded closer along the course, as a crocheter draws a ruffled edge: pushed
    // out until its tops had room, it floated many times its stitches' height off the round it is
    // worked into, on long thin stems. It may stand off by at most one stitch height for room.)
    // (rings made on the course are not symbols to crowd: each is a loop of its own size, side by side)
    const rho = Math.max(base, podItems.length ? room : Math.min(room, base + ROOM_PUSH * Math.max(0.3, hMean)));
    // the round's final frame: corner arcs measured at its top
    if (isPoly) {
      const a0 = rho * (1 - rcK);
      OF = offsetFrame({ kind: 'offset', core: regularCore(poly!.n, a0, polyPhase), a: a0 }, rho * rcK);
      if (blendFrom >= 0 && k >= blendFrom) rcAbs = Math.max(POLY_RC_ABS, rho * rcK);
      F = OF;
    } else if (isRect) {
      OF = offsetFrame(rectCore(rho * (1 - rcK)), rho * rcK);
      F = OF;
    } else if (OF) {
      OF = offsetFrame(rect!, rho);
      F = OF;
    }
    // Push-out beyond the natural radius, shared in proportion to stitch height (a sc in a valley
    // stays short while the tall stitches of the round reach the round's radius).
    const kappa = 1 + Math.max(0, rho - meanNat) / Math.max(0.3, hMean);
    // A solid round (a stitch in each stitch, no chains, no fans) over an uneven top — the scallops
    // of a round of shells — evens it out by half: the stitches over the shells' tall middles are
    // drawn shorter, those over the low ends taller, as the fabric does (a wave of the round's own
    // stitch heights is kept: only the unevenness it is worked over is halved). Drawn each its own height
    // above its anchor, the scallop was copied round after round, and the next shells stacked theirs
    // on it, a ragged, overlapping outer edge.
    let level = NaN;
    if (circular && !isPoly && !isRect && !OF && !behind && !arms.length && !groups.length && !podItems.length && stItems.length >= 6
      && ids.every((id) => { const t = graph.nodes[id].type; return (t !== 'ch' && t !== 'picot') || graph.nodes[id].role === 'tch'; })) {
      const per = new Map<string, number>();
      let ok = true;
      const bs: number[] = [];
      for (const it of stItems) {
        const n = graph.nodes[it.rep];
        if (n.into.length !== 1 || deep.has(it.rep)) { ok = false; break; }
        const a = n.into[0], key = anchorKey(a);
        per.set(key, (per.get(key) ?? 0) + 1);
        const b = legH(n);
        bs.push(b.h);
      }
      if (ok && [...per.values()].every((c) => c <= 2)) {
        const m = bs.reduce((x, y) => x + y, 0) / bs.length;
        const sd = Math.sqrt(bs.reduce((x, y) => x + (y - m) * (y - m), 0) / bs.length);
        if (sd > 0.2 * hMean) level = m;
      }
    }

    if (central) {
      // spread evenly by width: round 1 into a ring, foundation chain
      let cum = 0;
      const tot = items.reduce((a, it) => a + (it.kind === 'join' || it.kind === 'tchLoose' ? 0 : lin(it)), 0);
      for (const it of items) {
        const half = it.kind === 'join' || it.kind === 'tchLoose' ? 0 : it.half;
        const c = cum + half;
        it.t = closed ? start + (dir * TAU * c) / Math.max(tot, 1e-9) : c;
        it.w = 1;
        cum += 2 * half;
      }
    } else {
      for (const it of items) {
        if (it.kind === 'st' || it.kind === 'tch') {
          const a = rawLegCourse(graph.nodes[it.rep]);
          if (a.length) it.t = closed ? circMean(a) : a.reduce((x, y) => x + y, 0) / a.length;
        }
      }
      if (!closed) {
        // direction of a row from its anchors
        const fin = items.filter((it) => Number.isFinite(it.t));
        if (fin.length >= 2 && Math.abs(fin[fin.length - 1].t - fin[0].t) > 1e-6) dir = fin[fin.length - 1].t > fin[0].t ? 1 : -1;
        else dir = (-prevDir) as 1 | -1;
        // Stitches worked into the first (last) stitch of a row ("ch 3, dc in same st", "2 dc in
        // last st"): the edge stays straight — the outermost stands on its anchor, the others lean
        // in, as charts draw an edge increase (a fan centred on the anchor would push the edge out
        // half a stitch every row).
        const keyOf = (id: number) => { const a = graph.nodes[id].into[0]; return a ? anchorKey(a) : ''; };
        const stIdx = items.map((it, i) => ((it.kind === 'st' || it.kind === 'tch') && Number.isFinite(it.t) ? i : -1)).filter((i) => i >= 0);
        const straighten = (list: number[], sign: number) => {
          if (list.length < 3) return;
          const k0 = keyOf(items[list[0]].rep);
          if (!k0) return;
          // (not a fan into a loop at the row's end — a crosswise edging's fan stands over its loop)
          const a0 = graph.nodes[items[list[0]].rep].into[0];
          if (a0 && 'space' in a0 && fanSpace[a0.space]) return;
          let m = 1;
          while (m < list.length && keyOf(items[list[m]].rep) === k0) m++;
          if (m < 2 || m === list.length) return;
          if (beyondTch.has(items[list[0]].rep)) return;
          // (a shell worked into the row's edge stitch that the next, short row leaves unworked — a
          // crosswise edging's "ch 3, 7 dc in next st, dc in next 4 sts": the band goes on from its
          // last stitch, upright on the anchor, and the shell fans out beyond the band's edge)
          if (m >= 3 && items[list[0]].kind === 'st' && (graph.rounds[k + 1]?.short || sideNext(k))) {
            const t0 = items[list[0]].t;
            let o2 = 0;
            items[list[m - 1]].t = t0;
            // (a quarter fan: the tops on an arc round the stitch they are worked into, from upright
            // over it out to 70 degrees beyond the edge, not a broom of long legs to the row's top)
            const L0 = hOf(graph.nodes[items[list[0]].rep]);
            for (let j = m - 2; j >= 0; j--) { o2 = L0 * Math.sin((m - 1 - j) / (m - 1) * 70 * Math.PI / 180); items[list[j]].t = t0 - sign * dir * o2; }
            for (let j = 0; j < m; j++) { shellOut.add(items[list[j]].rep); fanRow[items[list[j]].rep] = 1; }
            return;
          }
          let off = 0;
          for (let j = 1; j < m; j++) { off += items[list[j - 1]].half + items[list[j]].half; items[list[j]].t = items[list[0]].t + sign * dir * off; }
        };
        // The skipped chains of a foundation chain counting as a stitch, with the first dc worked into
        // the same chain ("dc in 4th ch from hook (skipped ch count as dc)"): the chains rise straight
        // from that chain just beyond the dc, the dc upright on it — not the dc pushed in beside
        // them, which leaned the whole row
        for (const i of stIdx) {
          const it = items[i], a = graph.nodes[it.rep].into[0];
          if (it.kind !== 'tch' || !a || !('node' in a) || a.node !== it.ids[0] - 1) continue;
          const an = graph.nodes[a.node];
          if (an.type !== 'ch' || an.round === graph.nodes[it.rep].round) continue;
          const sg = i === stIdx[0] ? 1 : i === stIdx[stIdx.length - 1] ? -1 : 0;
          if (!sg || stIdx.length < 2) continue;
          const nb = items[stIdx[sg > 0 ? 1 : stIdx.length - 2]], b = graph.nodes[nb.rep].into[0];
          if (filetFoot.has(it.rep)) { it.t -= sg * dir * 2 * DIM.stHalf; continue; }
          if (!b || !('node' in b) || b.node !== a.node) continue;
          it.t -= sg * dir * 0.32;
          // (no room of its own along the row: it stands in the dc's)
          it.half = Math.max(0, 0.32 - nb.half);
          beyondTch.add(it.rep);
        }
        straighten(stIdx, 1);
        straighten([...stIdx].reverse(), -1);
        // and the edges hold: what the row adds inside (fans) spreads inwards, not off the edge
        const fanEnd = (i: number) => { const a = graph.nodes[items[i].rep].into[0]; return !!a && 'space' in a && fanSpace[a.space]; };
        // (an edge stitch worked into the edge stitch of the row below — "dc in top of tch", a turning
        // chain over the last dc — firmly: the piece's side is straight. Held as the others, it gave
        // way a little to a fan beside it every row — a granny stripe's "ch 3, 2 dc in next ch-1 sp" —
        // and the rows drifted outwards, more and more up the piece, issue C-rows-bow)
        const Rp = graph.rounds[k - 1];
        let eLo = Infinity, eHi = -Infinity;
        if (Rp && Rp.kind === 'row' && Rp.first >= 0) for (let id = Rp.first; id <= Rp.last; id++) if (placed[id] && course[id] && isStitchNode(id)) { eLo = Math.min(eLo, X[id]); eHi = Math.max(eHi, X[id]); }
        const onEdge = (i: number) => {
          const nd = graph.nodes[items[i].rep], a = nd.into[0];
          if (nd.into.length !== 1 || !a || !('node' in a) || a.part || a.between !== undefined || graph.nodes[a.node]?.round !== k - 1 || !placed[a.node] || !isStitchNode(a.node)) return false;
          return Math.abs(X[a.node] - eLo) < 1e-6 || Math.abs(X[a.node] - eHi) < 1e-6;
        };
        if (stIdx.length >= 3) for (const i of [stIdx[0], stIdx[stIdx.length - 1]]) if (!fanEnd(i) && !shellOut.has(items[i].rep)) items[i].w = onEdge(i) ? 1000 : 25;
      }
      const cornerPinned = new Set<Item>();
      if (OF && OF.corners >= 3) {
        // corner groups fan round their corner: centred on the corner's bisector
        for (const it of items) {
          if (it.kind !== 'st' || !cornerOfNode.has(it.rep)) continue;
          const p = legPoint(graph.nodes[it.rep], 0, undefined);
          if (!p) continue;
          const c = OF.nearestCorner(p.x, p.y);
          // (a C2C border: the compiler's corners are the ends of the first and last tiles, notation.md
          // 3.9 — only a group by the piece's own corner turns it)
          if (c2cPlaced && c.d > prevTop + 0.6) continue;
          it.t = OF.cornerS(c.j);
          cornerPinned.add(it);
        }
      }
      if (OF && !isPoly) {
        // round a rectangle / a chain: the working direction from the anchors
        let sum = 0, prev = NaN;
        for (const it of items) {
          if (!Number.isFinite(it.t)) continue;
          if (Number.isFinite(prev)) sum += mod(it.t - prev + Math.PI, TAU) - Math.PI;
          prev = it.t;
        }
        dir = sum < 0 ? -1 : 1;
      }
      // unwrap (radial) and joins
      const nSt = Math.max(1, stItems.length);
      // (round a C2C grid, a corner group's anchors and the stitches beside them can fall a little
      // either side of the corner: a step back that small is not a turn)
      const eps = c2cPlaced && isBorder ? Math.PI / 4 : Math.min(Math.PI / 3, (0.4 * TAU) / nSt);
      // (a corner group's place is its corner's, not its anchor's: it can fall a little behind the
      // stitch before it, or the stitch after it a little behind the corner — up to half a side, as
      // the corner is the one nearest its anchor. A step back that small next to a corner is not a
      // turn: taken as one, every corner added a turn and the round swirled round the piece.)
      const epsCorner = OF && OF.corners >= 3 ? Math.max(eps, Math.PI / OF.corners) : eps;
      const stCount = items.filter((q) => q.kind === 'st' || q.kind === 'tch').length;
      let ref = NaN, refPinned = false;
      for (const [i, it] of items.entries()) {
        if (it.kind === 'join') {
          const n = graph.nodes[it.rep];
          const a = n.into[0];
          const ti = a && 'node' in a ? itemOf[a.node - first] : -1;
          // (a turn only for the join that closes the round: a sl st into the top of the stitch just
          // made — "dc, ch 4, sl st in top of last dc", a loop closed back onto its stitch on the way —
          // stays where that stitch is. Taken as the round's join, each such loop added a turn and the
          // round's stitches stood far round the circle from their anchors.)
          const onTheWay = ti >= 0 && stCount > 1
            && items.slice(ti + 1, i).every((q) => q.kind !== 'st' && q.kind !== 'tch');
          if (ti >= 0 && Number.isFinite(items[ti].t)) it.t = items[ti].t + (closed && !onTheWay ? dir * TAU : 0);
          if (Number.isFinite(it.t)) { ref = it.t; refPinned = false; }
          continue;
        }
        if (!Number.isFinite(it.t)) continue;
        const pinned = cornerPinned.has(it);
        if (closed && Number.isFinite(ref)) {
          const back = mod(dir * (ref - it.t), TAU);
          it.t = ref + dir * (mod(dir * (it.t - ref) + eps, TAU) - eps);
          if ((pinned || refPinned) && back > eps && back <= epsCorner) it.t -= dir * TAU;
        }
        ref = it.t; refPinned = pinned;
      }
      // interpolate the rest by width
      const cum: number[] = [];
      let c = 0;
      for (const it of items) { cum.push(c + it.half); c += lin(it); }
      const fins = items.map((it, i) => (Number.isFinite(it.t) ? i : -1)).filter((i) => i >= 0);
      const toC = (d: number) => (closed ? lenC(d, rho) : d);
      if (fins.length === 0) {
        items.forEach((it, i) => { it.t = (closed ? start : 0) + dir * toC(cum[i]); });
      } else {
        const f0 = fins[0], fL = fins[fins.length - 1];
        for (let i = 0; i < f0; i++) items[i].t = items[f0].t - dir * toC(cum[f0] - cum[i]);
        // (a pointed round that opens with an arm — a petal worked on its own chain first: the arm
        // between the round's last stitch and its first, across the seam, like its siblings)
        if (closed && seamArm && f0 > 0 && fL > f0 && items.slice(0, f0).some((it) => it.kind === 'arm')) {
          const tA = items[fL].t - dir * TAU, cA = cum[fL] - c;
          for (let i = 0; i < f0; i++) {
            const f = (cum[i] - cA) / Math.max(1e-9, cum[f0] - cA);
            items[i].t = tA + (items[f0].t - tA) * f;
          }
        }
        for (let q = 0; q + 1 < fins.length; q++) {
          const a = fins[q], b = fins[q + 1];
          for (let i = a + 1; i < b; i++) {
            const f = (cum[i] - cum[a]) / Math.max(1e-9, cum[b] - cum[a]);
            items[i].t = items[a].t + (items[b].t - items[a].t) * f;
          }
        }
        if (fL < items.length - 1) {
          if (closed) {
            const tEnd = items[f0].t + dir * TAU;
            const cEnd = c + cum[f0];
            for (let i = fL + 1; i < items.length; i++) {
              const f = (cum[i] - cum[fL]) / Math.max(1e-9, cEnd - cum[fL]);
              items[i].t = items[fL].t + (tEnd - items[fL].t) * f;
            }
          } else {
            for (let i = fL + 1; i < items.length; i++) items[i].t = items[fL].t + dir * (cum[i] - cum[fL]);
          }
        }
      }
    }

    // --- solve the course (joins take no room: they sit between the last and the first stitch)
    // (radial: a loose turning chain takes no room either; it is tucked into the seam afterwards)
    const solveItems = items.filter((it) => it.kind !== 'join' && !(closed && it.kind === 'tchLoose'));
    const n = solveItems.length;
    const target = new Float64Array(n), weight = new Float64Array(n), gap = new Float64Array(Math.max(0, n - 1));
    for (let i = 0; i < n; i++) { target[i] = dir * solveItems[i].t; weight[i] = solveItems[i].w; }
    const toCourse = (d: number) => (closed ? lenC(d, rho) : d);
    for (let i = 0; i + 1 < n; i++) gap[i] = toCourse(solveItems[i].half + solveItems[i + 1].half);
    if (isBorder) {
      // a border's corner group (3 sc in the corner st) turns the corner: its stitches spaced wider
      // than along a side, so the outer ones stand on the two sides and the group reads as a turn,
      // not as a short diagonal on the tight corner arc
      for (let i = 0; i + 1 < n; i++) {
        const ga = cornerOfNode.get(solveItems[i].rep);
        if (!ga || ga.length > 3 || ga !== cornerOfNode.get(solveItems[i + 1].rep)) continue;
        // (short stitches only: a shell or fan in the corner already fans round it)
        if (ga.every((id) => hOf(graph.nodes[id]) <= 1.3)) gap[i] *= 2;
      }
    }
    // (stitches worked round a fan of the row below, "(dc, ch 1) in each st across" over its tops:
    // drawn wrapped round the fan afterwards (wrapRows.ts), they take no room from the rest of the row)
    if (!radial && !closed) {
      const onFan = solveItems.map((it) => {
        if (it.kind === 'ch') return 0;
        const a = graph.nodes[it.rep].into;
        if (!(it.kind === 'st' && a.length === 1 && 'node' in a[0] && !a[0].part && fanRow[a[0].node] && graph.nodes[a[0].node].round === k - 1)) return -1;
        // (a fan of five or more: not a ripple's "3 sc in next st")
        const b = graph.nodes[a[0].node].into[0];
        const m = !b ? 0 : 'space' in b ? spaceSt[b.space].length : kids.nodes[b.node].filter((c) => !isSl(c) && graph.nodes[c].round === k - 1).length;
        return m >= 5 ? 1 : -1;
      });
      for (let i = 0; i + 1 < n; i++) {
        let a = i, b = i + 1;
        while (a > 0 && onFan[a] === 0) a--;
        while (b < n - 1 && onFan[b] === 0) b++;
        if (onFan[a] === 1 && onFan[b] === 1) gap[i] = Math.min(gap[i], 0.15);
      }
    }
    let wrapGap = n > 1 ? toCourse(solveItems[n - 1].half + solveItems[0].half) : 0;
    // (not round 1 into a ring, already spread evenly by width — sharing there left the slack at the
    // seam; not a pointed round: its stitches sit on their anchors and the chains between the arms
    // are drawn as arcs between them, whatever their place on the circle)
    // (nor a round worked behind: its stitches stand on what they are worked into — spread, a layered
    // rose's layers would turn a little more each layer — and its loops are arcs between them)
    if (circular && n > 2 && !arms.length && !central && !behind) {
      // Spread a closed round round its circle: share most of the free circumference among the
      // gaps (less between stitches worked into the same place, so fans stay fans); the anchors
      // decide the rest.
      const span = dir * (solveItems[n - 1].t - solveItems[0].t);
      let used = wrapGap;
      for (let i = 0; i + 1 < n; i++) used += gap[i];
      const free = TAU - used;
      if (span > 0.75 * TAU && free > 0) {
        const key = (it: Item) => {
          if (it.kind !== 'st' && it.kind !== 'tch') return '';
          const a = graph.nodes[it.rep].into[0];
          return a ? anchorKey(a) : '';
        };
        // key of the stitch at or before / after each gap (gaps inside a group share the group's key)
        const before: string[] = new Array(n), after: string[] = new Array(n);
        let cur = '';
        for (let i = 0; i < n; i++) { const kk = key(solveItems[i]); if (kk || solveItems[i].kind === 'st' || solveItems[i].kind === 'tch') cur = kk; before[i] = cur; }
        cur = '';
        for (let i = n - 1; i >= 0; i--) { const kk = key(solveItems[i]); if (kk || solveItems[i].kind === 'st' || solveItems[i].kind === 'tch') cur = kk; after[i] = cur; }
        const share = new Float64Array(n);
        let tot = 0;
        for (let i = 0; i < n; i++) {
          const a = solveItems[i], b = solveItems[(i + 1) % n];
          const ka = before[i], kb = after[(i + 1) % n];
          share[i] = a.kind === 'tchLoose' || b.kind === 'tchLoose' ? 0 : ka && ka === kb ? 0.3 : 1;
          tot += share[i];
        }
        const give = (0.8 * free) / tot;
        // (chains between two stitches take no more of it than leaves those stitches over what they
        // are worked into: a chain arc is drawn between its ends, whatever room it has on the course —
        // spread wider it pushed the stitches either side off their anchors, so a wedge narrowed on
        // one side, "dc3tog, dc in next 4 sts, ch 6, …", stood straight instead of leaning)
        const add = new Float64Array(n);
        for (let i = 0; i < n; i++) add[i] = share[i] * give;
        // (only in a round that narrows by decreases worked over stitches — "dc3tog, dc in next 4 sts" —
        // where where each column stands is the point of the drawing)
        // (worked over stitches side by side — not a tr6tog skipping stitches between its legs, a petal
        // closed over a fan with chains standing round it as they did)
        const contiguous = (nd: Node) => {
          const ids = [...new Set(nd.into.map((a) => ('node' in a ? a.node : NaN)))];
          return ids.every(Number.isFinite) && Math.max(...ids) - Math.min(...ids) + 1 === ids.length;
        };
        const decs = solveItems.some((it) => it.kind === 'st' && graph.nodes[it.rep].into.length >= 2 && graph.nodes[it.rep].into.every((a) => 'node' in a) && contiguous(graph.nodes[it.rep]));
        if (decs) {
          const isSt = (it: Item) => (it.kind === 'st' || it.kind === 'tch') && Number.isFinite(it.t);
          for (let a = 0; a < n; a++) {
            if (!isSt(solveItems[a])) continue;
            let b = a + 1, chains = 0;
            while (b < n && !isSt(solveItems[b])) { if (solveItems[b].kind === 'ch') chains++; b++; }
            if (b >= n || !chains) continue;
            let base = 0, extra = 0;
            for (let i = a; i < b; i++) { base += gap[i]; extra += add[i]; }
            const room = Math.max(0, dir * (solveItems[b].t - solveItems[a].t) - base);
            if (extra > room) for (let i = a; i < b; i++) add[i] *= room / extra;
          }
        }
        for (let i = 0; i + 1 < n; i++) gap[i] += add[i];
        wrapGap += add[n - 1];
      }
    }
    // A row that grows by fans — "sk 2 sts, 7 dc in next st, sk 2 sts, sc in next st" across an
    // edging's strip: its stitches side by side need more room than the row below gives, and the
    // solver slid the whole row off its anchors (the fans a fan's width away from their stitch, the
    // row overhanging both ends). The stitches of a fan stand closer, their tops fanning over the
    // stitch they are worked into, so the row keeps over the one below.
    // (rows worked along a strip from a foundation chain — an edging, an insertion: not a piece in
    // rows grown from a ring, a half hexagon, whose rows widen at their fans as they should)
    if (!radial && !closed && n > 2 && !hasRing) {
      const fin = solveItems.map((it) => it.t).filter(Number.isFinite);
      const span = fin.length ? Math.max(...fin) - Math.min(...fin) : 0;
      let used = 0;
      for (let i = 0; i + 1 < n; i++) used += gap[i];
      const keyOf = (it: Item) => {
        if (it.kind !== 'st') return '';
        const nd = graph.nodes[it.rep], a = nd.into[0];
        // (a fan into a chain space — "5 dc in next ch-3 sp", "7 dc in next ch-5 sp" — is a group too:
        // more stitches than the space has chains, so they stand closer and fan over it)
        if (nd.into.length !== 1 || !a) return '';
        if ('node' in a) return anchorKey(a);
        return fanSpace[a.space] ? 's' + a.space : '';
      };
      // (a loop of chains between two stitches worked into the same stitch — the fringe's "(sc, ch 8,
      // sc) in next st" — belongs to that group: it stands up off the row, not along it)
      const keys = solveItems.map(keyOf);
      for (let i = 0; i < n; i++) {
        if (solveItems[i].kind !== 'ch') continue;
        let a = i - 1, b = i + 1;
        while (a >= 0 && solveItems[a].kind === 'ch') a--;
        while (b < n && solveItems[b].kind === 'ch') b++;
        if (a >= 0 && b < n && keys[a] && keys[a] === keys[b]) keys[i] = keys[a];
      }
      // An increase — several stitches in one stitch with no stitches skipped either side, "sc in next
      // 4 sts, 3 sc in next st, sc in next 5 sts" — is not crowded: the row grows by its stitches, so
      // it is drawn wider, the group fanned from its stitch with its tops at the row's pitch, as
      // printed charts draw it. Crowded over its stitch to keep the row over the one below, a "3 sc
      // in next st" stood at 0.4 of a stitch's width, its crosses one blob (issue C6). A fan with
      // room skipped beside it (a shell, "sk 2 sts, 7 dc in next st, sk 2 sts") still fans over it.
      const isSt = (q: number) => (solveItems[q].kind === 'st' || solveItems[q].kind === 'tch') && Number.isFinite(solveItems[q].t);
      const sumGap = (a: number, b: number) => { let s = 0; for (let q = a; q < b; q++) s += gap[q]; return s; };
      const roomBeside = (i: number, j: number, tA: number, side: -1 | 1): number => {
        let p = side < 0 ? i - 1 : j + 1;
        while (p >= 0 && p < n && !isSt(p)) p += side;
        if (p < 0 || p >= n) return 0;
        // (the same stitch's group beyond a picot — "(2 dc, ch-3 picot, 2 dc) in next st": parted, a shape of its own)
        if (keys[p] && keys[p] === keys[i]) return Infinity;
        // (how much further off its neighbour's place the group's stitch is than one step: stitches skipped)
        return Math.abs(tA - solveItems[p].t) - (side < 0 ? sumGap(p, i) : sumGap(j, p));
      };
      const inner: number[] = [];
      /** the gaps inside increases: kept at the row's pitch (their stitches lean, they need the room) */
      const incGap = new Set<number>();
      let grown = 0;
      for (let i = 0; i + 1 < n;) {
        const kk = keys[i];
        let j = i;
        while (kk && j + 1 < n && keys[j + 1] === kk) j++;
        if (j > i) {
          // (stitches only: a group parted by chains or picots — a V, a mitre's corner "(2 dc, ch 1,
          // 2 dc) in next st", a fringe's loop, a picot shell — is a shape of its own, drawn as before)
          // (nor a mitred frame's: its corner and end fans are opened out round the mitre, mitre.ts)
          // (nor stitches worked into a row end, a chain's other side or a gap: "2 sc in each row end
          // across" runs along the piece's side, drawn by sideRows.ts)
          const a0 = graph.nodes[solveItems[i].rep].into[0];
          let inc = !mitred && kk.startsWith('n') && !!a0 && 'node' in a0 && !a0.part;
          for (let q = i; q <= j && inc; q++) if (solveItems[q].kind === 'ch') inc = false;
          if (inc) {
            const ts: number[] = [];
            for (let q = i; q <= j; q++) if (isSt(q)) ts.push(solveItems[q].t);
            const tA = ts.length ? ts.reduce((a, b) => a + b, 0) / ts.length : NaN;
            inc = Number.isFinite(tA) && roomBeside(i, j, tA, -1) < DIM.stHalf && roomBeside(i, j, tA, 1) < DIM.stHalf;
          }
          if (inc) { grown += sumGap(i, j); for (let q = i; q < j; q++) incGap.add(q); }
          else for (let q = i; q < j; q++) inner.push(q);
        }
        i = j + 1;
      }
      // (a little wider than the row below, as it needs — unless every row of the piece would be)
      const straight = even && !grown && rowAlike(k) && solveItems[0].kind !== 'ch' && solveItems[n - 1].kind !== 'ch';
      let over = used - span - 0.5 - grown;
      if (inner.length && over > 0) {
        const tot = inner.reduce((a, q) => a + gap[q], 0);
        const f = Math.max(0.4, 1 - over / tot);
        for (const q of inner) { gap[q] *= f; fanRow[solveItems[q].rep] = 1; fanRow[solveItems[q + 1].rep] = 1; }
        over -= tot * (1 - f);
      }
      // (and if the fans alone do not make room — graduated points, "(tr, picot, tr) in next st" once
      // a repeat — every stitch a little narrower, down to 0.6 of its width)
      // (between stitches only: a row of chain loops, "dc in next ch, ch 2, ch-5 picot, ch 2", keeps
      // its chains apart)
      // (a row that grows by increases: its other stitches a little narrower too, so those either side
      // of an increase lean only a little, but no narrower than 0.85 of their width — the rest of the
      // growth widens the row; the increases' own stitches keep the row's pitch)
      if (grown > 0) over += grown;
      // (its single crochets' crosses drawn straight under their tops, at the row's pitch: down
      // their lean, towards their stitches, an increase's crosses and those beside it nearly touched,
      // issue C-inc-touch)
      if (grown > 0) for (const it of solveItems) for (const id of it.ids) if (it.kind === 'st' && isScCross(graph.nodes[id])) incRow[id] = 1;
      // (evened rows: exactly the width of the row below, from edge stitch to edge stitch)
      let e0 = 0, e1 = n - 1;
      if (straight) {
        while (e0 < e1 && !isSt(e0)) e0++;
        while (e1 > e0 && !isSt(e1)) e1--;
        over = sumGap(e0, e1) - Math.abs(solveItems[e1].t - solveItems[e0].t);
      }
      if (over > 0) {
        const stG = (i: number) => i >= e0 && i < e1 && solveItems[i].kind !== 'ch' && solveItems[i + 1].kind !== 'ch' && !incGap.has(i);
        let pool = 0;
        for (let i = 0; i + 1 < n; i++) if (stG(i)) pool += gap[i];
        const f = Math.max(grown > 0 ? 0.85 : 0.6, 1 - over / Math.max(1e-9, pool));
        for (let i = 0; i + 1 < n; i++) if (stG(i)) gap[i] *= f;
      }
    }
    // (a fan into a row's end loop, parted by picots — "(2 dc, ch-3 picot, 3 dc, ch-3 picot, 2 dc)
    // in next ch-5 sp" — whose legs were spread over the loop the way it was made, not the way this
    // row works along it: its targets turned round, so the fan does not cross the band's stitches)
    if (!radial && !closed) {
      for (let i = 0; i < n;) {
        const sp = (q: number) => { const it = solveItems[q]; if (it.kind !== 'st') return -1; const a = graph.nodes[it.rep].into[0]; return a && 'space' in a && fanSpace[a.space] ? a.space : -1; };
        const s0 = sp(i);
        if (s0 < 0) { i++; continue; }
        let j = i;
        while (j + 1 < n && (sp(j + 1) === s0 || (solveItems[j + 1].kind !== 'st' && solveItems[j + 1].kind !== 'tch' && j + 2 < n && sp(j + 2) === s0))) j++;
        if (j > i && target[i] > target[j] + 1e-6) {
          const ts = Array.from(target.slice(i, j + 1)).reverse();
          for (let q = i; q <= j; q++) target[q] = ts[q - i];
        }
        // (and the band's stitch beside it holds its place: the fan spreads away from the band)
        // (a loop at the row's end — a crosswise edging's "ch 5" the fan comes back into — firmly:
        // the band's edge stitch pulled a little towards its fan on every such row leans the band)
        const endLoop = (() => { const S = graph.spaces[s0], Rs = S && graph.rounds[S.round]; return !!Rs && S.chains.length > 0 && S.chains[S.chains.length - 1] === Rs.last; })();
        if (j - i >= 2) for (const q of [i - 1, j + 1]) if (q >= 0 && q < n && solveItems[q].kind === 'st' && sp(q) < 0) {
          weight[q] = Math.max(weight[q], endLoop ? 1000 : 10);
          // (its stitch beside the band no wider apart than their tops need)
          gap[Math.min(q, q === i - 1 ? i - 1 : j)] = Math.min(gap[Math.min(q, q === i - 1 ? i - 1 : j)], 0.4);
        }
        i = j + 1;
      }
    }
    // (a shell fanned beyond the row's edge keeps the spacing its arc gives it)
    for (let i = 0; i + 1 < n; i++) if (shellOut.has(solveItems[i].rep) && shellOut.has(solveItems[i + 1].rep)) gap[i] = Math.abs(solveItems[i].t - solveItems[i + 1].t);
    // (slip stitches travelling along the round below between two items of a closed round — "ss in
    // next 2 sts, sk next 4 sts, ss in next 2 sts" down into the notch between a leaf's lobes — take
    // no room of their own but stand on their stitches: the items either side keep that stretch of
    // the course open, so the round does not run back over it, a chain loop doubling back past the
    // stitch it ends on)
    if (closed && radial) {
      for (let i = 0; i + 1 < n; i++) {
        let c0 = NaN, c1 = NaN;
        for (let id = Math.max(...solveItems[i].ids) + 1; id < Math.min(...solveItems[i + 1].ids); id++) {
          const nd = graph.nodes[id], a = nd.into[0];
          if (nd.type !== 'slst' || role[id] !== 'travel' || nd.into.length !== 1 || !a || !('node' in a) || graph.nodes[a.node]?.round !== k - 1) continue;
          const c = rawLegCourse(nd);
          if (c.length !== 1) continue;
          if (!Number.isFinite(c0)) c0 = c[0];
          c1 = c[0];
        }
        if (!Number.isFinite(c0)) continue;
        const span = mod(dir * (c1 - c0) + 1e-9, TAU);
        if (span < Math.PI) gap[i] = Math.max(gap[i], span + toCourse(solveItems[i].half + solveItems[i + 1].half));
      }
    }
    const sol = solveOrdered({
      target, weight, gap,
      maxSpan: closed && n > 1 ? TAU - wrapGap : undefined,
    });
    // exactly n-fold: average each position over its n copies (constraints are preserved: every
    // gap becomes the mean of n gaps that each met it)
    // (a round worked on without a join — a spiral, "do not join" — is drawn as printed charts draw
    // it: a level ring like a joined round, n-fold like one; only its start is marked, ChartRound
    // `continuous`. A ramp rising a whole round over the turn drew a wheel's dtr half as long at the
    // start as at the end, with a step at the seam, and every round off its symmetry.)
    // (the start is marked when the round is part of a spiral — the round before or after it unjoined
    // too; one worked alone after a joined round, ending where it began, closes on itself: no mark)
    const unjoined = (q: number) => { const Rq = graph.rounds[q]; return !!Rq && Rq.kind === 'round' && !Rq.joined; };
    // (an oval worked in a spiral round its foundation chain — a stadium — too: amigurumi ovals)
    const continuous = (circular || isStad) && R.kind === 'round' && !R.joined && (k === 0 || unjoined(k - 1) || unjoined(k + 1));
    const nSym = circular ? symOrder.get(k) ?? 1 : 1;
    if (nSym > 1 && n >= nSym && n % nSym === 0) symmetrize(solveItems, sol, nSym);
    for (let i = 0; i < n; i++) for (const id of solveItems[i].ids) { S[id] = dir * sol[i]; course[id] = 1; }
    // loose turning chains: in the seam, just before the stitch they stand beside
    if (closed) {
      items.forEach((it, i) => {
        if (it.kind !== 'tchLoose') return;
        let a = -1, b = -1;
        for (let j = 1; j <= items.length && (a < 0 || b < 0); j++) {
          const pa = items[(i - j + items.length) % items.length], pb = items[(i + j) % items.length];
          if (a < 0 && pa.kind !== 'join' && pa.kind !== 'tchLoose') a = (i - j + items.length) % items.length;
          if (b < 0 && pb.kind !== 'join' && pb.kind !== 'tchLoose') b = (i + j) % items.length;
        }
        if (a < 0 || b < 0) { for (const id of it.ids) { S[id] = dir * (n ? sol[0] : 0); course[id] = 1; } return; }
        const sb = dir * S[items[b].rep] + (b < i ? TAU : 0);
        const sa = dir * S[items[a].rep] - (a > i ? TAU : 0);
        const gapC = Math.max(0, sb - sa);
        const v = sb - Math.min(0.5 * gapC, lenC(0.34, Math.max(rho, 0.5)));
        for (const id of it.ids) { S[id] = dir * v; course[id] = 1; }
      });
    }
    items.forEach((it, i) => {
      if (it.kind !== 'join') return;
      let a = -1, b = -1;
      for (let j = i - 1; j >= 0; j--) if (items[j].kind !== 'join') { a = j; break; }
      for (let j = i + 1; j < items.length; j++) if (items[j].kind !== 'join') { b = j; break; }
      const sa = a >= 0 ? S[items[a].rep] : NaN;
      const a0 = graph.nodes[it.rep].into[0];
      // (joined into a stitch of an arm — a petal worked on its own chain at the round's start —
      // the arm's place on the course: its nodes are laid out along it later)
      const inArm = a0 && 'node' in a0 && a0.node >= first && a0.node <= last ? armAt[a0.node - first] : -1;
      const tgt = a0 && 'node' in a0 && graph.nodes[a0.node]?.round === k ? S[inArm >= 0 ? items[armItem[inArm]].rep : a0.node] : NaN;
      const sb = b >= 0 ? S[items[b].rep] : Number.isFinite(tgt) ? tgt + (closed ? dir * TAU : 0) : solveItems.length ? S[solveItems[0].rep] + (closed ? dir * TAU : dir * 0.6) : NaN;
      let v = Number.isFinite(sa) && Number.isFinite(sb) ? (sa + sb) / 2 : Number.isFinite(sa) ? sa + dir * 0.3 : Number.isFinite(sb) ? sb - dir * 0.3 : it.t;
      // radial: the join's dot sits just before the top of the stitch it joins into (the seam), not
      // half-way across the gap
      if (closed && b < 0 && Number.isFinite(tgt) && Number.isFinite(sa)) {
        const end = tgt + dir * TAU;
        const gapC = Math.max(0, dir * (end - sa));
        v = end - dir * Math.min(lenC(0.24, Math.max(rho, 0.5)), 0.45 * gapC);
      }
      // (a loop closed back onto the stitch just made, "ch 4, sl st in top of last dc": the sl st on
      // that stitch's top, where the loop closes — not half-way to the next stitch)
      const ti = a0 && 'node' in a0 && a0.node >= first && a0.node <= last ? itemOf[a0.node - first] : -1;
      if (closed && b >= 0 && ti >= 0 && ti < i && Number.isFinite(tgt) && inArm < 0
        && (items[ti].kind === 'st' || items[ti].kind === 'tch') && items.slice(ti + 1, i).every((q) => q.kind !== 'st' && q.kind !== 'tch')) v = tgt;
      for (const id of it.ids) { S[id] = v; course[id] = 1; }
    });

    // --- radii and positions of stitches and counting turning chains
    const s0 = n ? S[items[0].rep] : start;
    let baseLevel = NaN;
    if (OF) {
      let sb = 0, cb = 0;
      for (const it of items) {
        if (it.kind !== 'st' && it.kind !== 'tch') continue;
        const nd = graph.nodes[it.rep];
        let sh = 0, c = 0;
        for (let l = 0; l < nd.into.length; l++) { const p = legPoint(nd, l, S[it.rep]); if (p) { sh += F.height(p.x, p.y); c++; } }
        if (c) { sb += sh / c; cb++; }
      }
      if (cb) baseLevel = sb / cb;
    }
    const onSts = ids.some((id) => { const q = graph.nodes[id]; return q.type !== 'ch' && q.type !== 'slst' && q.into.length === 1 && 'node' in q.into[0] && graph.nodes[q.into[0].node]?.round === k - 1 && graph.nodes[q.into[0].node].type !== 'ch'; });
    /** The space of a stitch worked into a loop that lies along an outline (a leaf's side, a petal's loop), or −1. */
    const outlineSp = (nd: Node): number => {
      const a = nd.into[0];
      if (nd.into.length !== 1 || !a || 'node' in a) return -1;
      const sp = graph.spaces[a.space];
      if (!sp || sp.kind === 'ring' || !sp.chains.length) return -1;
      if (!sp.chains.every((c) => placed[c])) return -1;
      if (sp.chains.every((c) => Number.isFinite(NX[c]))) return sp.id;
      // (a short stitch worked into a loop that lies well inside the round — the sc covering a tier's
      // ch-8 loops, "6 sc in next ch-8 sp, sc in next 4 sts": they follow the loop's outline, standing
      // on it, instead of reaching out to the round on long legs that cross the round below)
      if (!circular || sp.chains.length < 6 || sp.round !== k - 1) return -1;
      if (spaceSt[sp.id].length < 3 || !spaceSt[sp.id].every((q) => hOf(graph.nodes[q]) <= 1.05)) return -1;
      // (and only beside stitches worked into stitches of the round below — "sc in next 4 sts": a
      // round of loops alone, a net's "sc in next ch-5 sp, ch 5", or a ring's first loops, keep to the round)
      if (!onSts) return -1;
      // (nor a loop covered with picots between its stitches: the picots stood on the stitches)
      { const m0 = Math.min(...spaceSt[sp.id]), m1 = Math.max(...spaceSt[sp.id]);
        for (let q = m0; q <= m1; q++) if (graph.nodes[q].type === 'picot') return -1; }
      const hs = sp.chains.map((c) => F.height(X[c], Y[c]));
      if (hs.reduce((x, y) => x + y, 0) / hs.length > rho - 1.2) return -1;
      const ch = sp.chains, m = ch.length;
      for (let q = 0; q < m; q++) {
        const a = ch[Math.max(0, q - 1)], b = ch[Math.min(m - 1, q + 1)];
        let tx = X[b] - X[a], ty = Y[b] - Y[a];
        const tl = Math.hypot(tx, ty) || 1; tx /= tl; ty /= tl;
        let nx = -ty, ny = tx;
        if (nx * X[ch[q]] + ny * Y[ch[q]] < 0) { nx = -nx; ny = -ny; }
        NX[ch[q]] = nx; NY[ch[q]] = ny;
      }
      return sp.id;
    };
    /** rows evened out: the drift taken out of a stitch (see `evenable`) */
    const carried = new Map<number, number>();
    // (not a row worked into the row ends: it runs along the rows' side, sideRows.ts)
    if (evenable && !closed && stItems.length && !stItems.some((it) => graph.nodes[it.rep].into.some((a) => 'node' in a && a.part === 'side'))) {
      const m = stItems.length;
      const foot = stItems.map((it) => legH(graph.nodes[it.rep]).h), h = stItems.map((it) => hOf(graph.nodes[it.rep]) * kappa);
      const footMean = foot.reduce((a, b) => a + b, 0) / m, hBar = h.reduce((a, b) => a + b, 0) / m;
      stItems.forEach((it, i) => {
        const under = graph.nodes[it.rep].into.flatMap((a) => ('node' in a ? [a.node] : graph.spaces[a.space]?.chains ?? [])).filter((t) => t >= 0 && placed[t]);
        const was = under.length ? under.reduce((a, t) => a + DRIFT[t], 0) / under.length : 0;
        let grew = under.reduce((a, t) => Math.max(a, GREW[t]), 0);
        let d = foot[i] - footMean;
        // (off the row the same way as the stitch below it, and further off after this row)
        if (d * was > 0 && Math.min(Math.abs(d), Math.abs(was)) > 0.01 && Math.abs(d + h[i] - hBar) > Math.abs(was) + 0.01) {
          if (++grew >= RUNAWAY_ROWS && Math.abs(d) > RUNAWAY_DRIFT) runaway = true;
          if (even) { const c = Math.sign(d) * Math.min(Math.abs(d), Math.abs(was)); carried.set(it.rep, c); d -= c; }
        }
        for (const id of it.ids) { DRIFT[id] = d; GREW[id] = grew; }
      });
      if (rowAlike(k)) {
        const width = (l: number[]) => { const c = l.filter((id) => course[id]).map((id) => S[id]); return Math.max(...c) - Math.min(...c); };
        crept += Math.max(0, width(stsOf(k)) - width(stsOf(k - 1)));
        if (crept > RUNAWAY_WIDTH) runaway = true;
      }
      // (the chains between two stitches: as those stitches)
      for (let i = 0; i < items.length; i++) {
        if (items[i].kind !== 'ch') continue;
        let a = i, b = i;
        while (a >= 0 && items[a].kind === 'ch') a--;
        while (b < items.length && items[b].kind === 'ch') b++;
        const at = [a, b].filter((q) => q >= 0 && q < items.length).map((q) => items[q].rep);
        if (!at.length) continue;
        for (const id of items[i].ids) { DRIFT[id] = at.reduce((x, q) => x + DRIFT[q], 0) / at.length; GREW[id] = Math.max(...at.map((q) => GREW[q])); }
      }
    }
    if (runaway && !even) return layOut(asMade, params, opts, true);
    let outlined = false;
    /** the round's last stitch when it is worked into the round's first stitch (or counting turning chain) */
    const seamCloser = ((): Item | undefined => {
      const sts = items.filter((it) => it.kind === 'st' || it.kind === 'tch');
      const lastIt = sts[sts.length - 1], firstIt = sts[0];
      if (!lastIt || lastIt === firstIt || lastIt.kind !== 'st') return undefined;
      const nd = graph.nodes[lastIt.rep];
      if (nd.into.length !== 1) return undefined;
      const a = nd.into[0];
      return 'node' in a && !a.part && a.between === undefined && a.node === firstIt.rep ? lastIt : undefined;
    })();
    /** An earlier round's stitch worked into the same place as `id` that stands at (x, y) already. */
    const twinBelow = (id: number, x: number, y: number): boolean => {
      const a = graph.nodes[id].into[0];
      if (!a) return false; // (hangs on another piece)
      const key = anchorKey(a);
      const sibs = 'node' in a ? kids.nodes[a.node] : kids.spaces[a.space];
      return (sibs ?? []).some((q) => q < first && placed[q] && kind[q] === 'stitch' && graph.nodes[q].into.length === 1
        && anchorKey(graph.nodes[q].into[0]) === key && Math.hypot(TX[q] - x, TY[q] - y) < 0.2);
    };
    /** stitches of this round laid out off its course (on an outline) */
    const offC = new Uint8Array(last - first + 1);
    for (const it of items) {
      if (it.kind !== 'st' && it.kind !== 'tch') continue;
      const nd = graph.nodes[it.rep];
      const osp = it.kind === 'st' && circular ? outlineSp(nd) : -1;
      if (osp >= 0) {
        // on a loop along an outline: at its own place on the loop (a fan in it spreads along it, as
        // a scallop), standing square to the loop on its outer side, its own height
        const sp = graph.spaces[osp], nCh = sp.chains.length;
        const m = spaceSt[osp].length, j = posInSpace[osp].get(it.rep) ?? 1;
        // (over the middle of the loop: the scallops of neighbouring loops keep apart)
        const qm = (nCh + 1) / 2;
        const qf = Math.min(nCh, Math.max(1, qm + ((j * (nCh + 1)) / (m + 1) - qm) * 0.75));
        const q0 = Math.floor(qf), q1 = Math.min(nCh, q0 + 1), f = qf - q0;
        const c0 = sp.chains[q0 - 1], c1 = sp.chains[q1 - 1];
        const leg = { x: X[c0] + (X[c1] - X[c0]) * f, y: Y[c0] + (Y[c1] - Y[c0]) * f };
        let nx = NX[c0] + (NX[c1] - NX[c0]) * f, ny = NY[c0] + (NY[c1] - NY[c0]) * f;
        const nl = Math.hypot(nx, ny) || 1;
        nx /= nl; ny /= nl;
        const h = Math.max(0.6, hOf(nd));
        legs[it.rep] = [leg];
        offC[it.rep - first] = 1;
        place(it.rep, leg.x + nx * h, leg.y + ny * h, Math.atan2(ny, nx));
        outlined = true;
        continue;
      }
      const s = S[it.rep];
      const pts: Pt[] = [];
      let sh = 0, maxH = 0;
      for (let l = 0; l < nd.into.length; l++) {
        const p = legPoint(nd, l, s);
        if (!p) continue;
        pts.push({ x: p.x, y: p.y });
        const h = F.height(p.x, p.y);
        sh += h; maxH = Math.max(maxH, h);
      }
      if ((beyondTch.has(it.rep) || filetFoot.has(it.rep)) && pts.length) { const [bx, by] = F.pos(s, F.height(pts[0].x, pts[0].y)); pts[0] = { x: bx, y: by }; }
      // (rows: stitches worked together into a chain space — filet's "2 dc in next ch-2 sp" — stand
      // upright, each over its own place in the space, evenly across it: a solid mesh reads as a
      // filled square, not as a V from the space's middle)
      const a0 = nd.into[0];
      // (worked side by side, one after the other — not a V-stitch "(dc, ch 1, dc) in next sp", whose
      // chain between keeps it a V)
      const sideBySide = (sp: number) => { const m = spaceSt[sp]; return m.length >= 2 && Math.max(...m) - Math.min(...m) === m.length - 1; };
      if (!radial && !OF && nd.into.length === 1 && pts.length === 1 && a0 && 'space' in a0 && spaceSt[a0.space].length >= 2) {
        const xs = graph.spaces[a0.space].chains.filter((c) => placed[c] && graph.nodes[c].round < k).map((c) => X[c]);
        if (xs.length >= 2) {
          // (a V-stitch: from the middle of the space, its legs together — spread along the space
          // they crossed over, an X)
          const mid = xs.reduce((x, y) => x + y, 0) / xs.length, sx = F.pos(s, 0)[0];
          // (a fan — more stitches than the space has chains — gathers its legs in the space's middle
          // and spreads its tops over it)
          const fanSp = fanSpace[a0.space];
          pts[0].x = !sideBySide(a0.space) ? mid
            : fanSp ? Math.min(Math.max(...xs), Math.max(Math.min(...xs), mid + (sx - mid) * 0.35))
            : Math.min(Math.max(...xs) + 0.35, Math.max(Math.min(...xs) - 0.35, sx));
        }
      }
      const base = pts.length ? sh / pts.length : prevTop;
      // (a polygon / border / stadium round: tops level — one line per stitch height along a side,
      // as charts draw them; the legs reach down to wherever they are worked)
      // (a spike: as tall as its neighbours, from the round just finished; a stitch worked into a
      // picot: on the picot, its own height above it)
      const spike = deep.has(it.rep) && !behind;
      const onPicot = nd.into.some((a) => 'node' in a && graph.nodes[a.node]?.type === 'picot');
      // (a cluster closing three or more stitches of the round below — "dc5tog" over a fan — stands
      // its own height above them: stretched to the round's radius it was pushed out beyond the round's
      // other stitches, a spike on long splayed legs)
      const cluster = nd.into.length >= 3 && nd.into.every((a) => 'node' in a && graph.nodes[a.node]?.round === k - 1);
      let top = squaring ? rho : (OF && Number.isFinite(baseLevel) ? baseLevel : spike ? prevTop : base) + hOf(nd) * (onPicot || cluster ? 1 : kappa);
      // (stretched no further than half its height beyond the round's radius: a stitch on a point
      // already at the round's top — the straightening round of a star, its valleys deep — was
      // stretched with the valleys' stitches, standing far out beyond the point on a long leg)
      if (!squaring && !spike && !(OF && Number.isFinite(baseLevel)) && kappa > 1 && pts.length) {
        const nat = base + hOf(nd);
        top = Math.min(top, Math.max(nat, rho + 0.5 * hOf(nd)));
      }
      // (a fan of a row drawn closer than side by side: each stitch its own length from the stitch it
      // is worked into, the tops on an arc over it — not a broom of long legs to a level top)
      if (fanRow[it.rep] && pts.length === 1 && !OF) {
        const [ax] = F.pos(S[it.rep], 0);
        const dx = Math.abs(ax - pts[0].x), L0 = hOf(nd) * kappa;
        top = Math.min(top, base + Math.sqrt(Math.max(L0 * L0 - dx * dx, (shellOut.has(it.rep) ? 0.1 : 0.3) * L0 * L0)));
      }
      if (Number.isFinite(level) && it.kind === 'st' && !spike && pts.length) top -= 0.5 * (base - level);
      top -= carried.get(it.rep) ?? 0;
      top = Math.max(top, (pts.length ? maxH : prevTop) + 0.45);
      // a closed round's last stitch worked into the round's own first one ("ch 1, dc in first st" —
      // a join that forms the last loop): it lies along the round's top from that stitch, closing the
      // seam, not standing on it a round higher
      if (closed && it === seamCloser) top = Math.max(0.3, maxH);
      if (spike) spikeOf[it.rep] = 1;
      let [tx, ty] = F.pos(s, top);
      // (radial: a wide shell in a narrow space — a pineapple's "(2 dc, ch 1, 2 dc) in next ch-1 sp,
      // ch 1, (2 dc, ch 1, 2 dc) in same sp" — its outer stitches reach sideways from the one place:
      // each no longer than a little over its own length, the tops on an arc, a fan — not a broom of
      // long legs to the round's line)
      if (radial && !squaring && !poly && it.kind === 'st' && pts.length === 1 && a0 && 'space' in a0 && graph.spaces[a0.space].kind === 'chsp' && graph.spaces[a0.space].chains.length >= 1 && graph.spaces[a0.space].chains.length <= 2 && spaceSt[a0.space].length >= 4) {
        const L = Math.hypot(tx - pts[0].x, ty - pts[0].y), Lm = 1.3 * hOf(nd) * Math.max(1, kappa);
        if (L > Lm) { tx = pts[0].x + (tx - pts[0].x) * Lm / L; ty = pts[0].y + (ty - pts[0].y) * Lm / L; }
      }
      if (!pts.length) { const [bx, by] = F.pos(s, prevTop); pts.push({ x: bx, y: by }); }
      const mx = pts.reduce((a, p) => a + p.x, 0) / pts.length, my = pts.reduce((a, p) => a + p.y, 0) / pts.length;
      const rot = Math.atan2(ty - my, tx - mx);
      if (it.kind === 'st') {
        if (pts.length >= 2) {
          // a decrease whose anchors stand far apart for its height (the closing rounds of a sphere,
          // drawn outward on ever larger circles): its legs drawn as a tog symbol of its own size,
          // pointing at their anchors, not stretched across the round
          let spread = 0;
          for (let a = 0; a < pts.length; a++) for (let b2 = a + 1; b2 < pts.length; b2++) spread = Math.max(spread, Math.hypot(pts[a].x - pts[b2].x, pts[a].y - pts[b2].y));
          const stem = Math.hypot(tx - mx, ty - my);
          const cap = Math.max(0.9, 1.5 * stem);
          if (spread > cap) {
            // standing straight out from its top, legs side by side in their anchors' order
            const [ox, oy] = F.out(tx, ty, s);
            const L = Math.max(0.7, Math.min(stem, hOf(nd) * kappa));
            const w = Math.min(cap, Math.max(0.6, 0.55 * L * (pts.length - 1)));
            const order = pts.map((p, j) => ({ j, t: (p.x - mx) * -oy + (p.y - my) * ox })).sort((a, b) => a.t - b.t);
            const bx = tx - ox * L, by = ty - oy * L;
            order.forEach((o, q) => {
              const f = pts.length > 1 ? q / (pts.length - 1) - 0.5 : 0;
              pts[o.j] = { x: bx - oy * w * f, y: by + ox * w * f };
            });
            legs[it.rep] = pts;
            place(it.rep, tx, ty, Math.atan2(oy, ox));
            continue;
          }
        }
        legs[it.rep] = pts;
        // (two rounds worked into one place — a tier into the front loops and the next into the back
        // loops of the same stitch, "dc in next st of Rnd 1" again: the later one leans aside, not
        // drawn exactly on the earlier)
        if (pts.length === 1 && twinBelow(it.rep, tx, ty)) {
          const b = dir * TWIN_LEAN, dx = tx - pts[0].x, dy = ty - pts[0].y;
          tx = pts[0].x + dx * Math.cos(b) - dy * Math.sin(b); ty = pts[0].y + dx * Math.sin(b) + dy * Math.cos(b);
          place(it.rep, tx, ty, rot + b);
        } else place(it.rep, tx, ty, rot);
      } else {
        // counting turning chain: chains stacked from the base to the top
        const m = it.ids.length;
        it.ids.forEach((id, j) => {
          const f = (j + 0.5) / m;
          const cxs = mx + (tx - mx) * f, cys = my + (ty - my) * f;
          if (id === it.rep) place(id, cxs, cys, rot + Math.PI / 2, tx, ty);
          else place(id, cxs, cys, rot + Math.PI / 2);
        });
        // the top chain is where the next round attaches
        legs[it.rep] = pts;
      }
    }
    // --- rings made on the course: beyond the round's top at the end of their stem chains
    // rings joined on the way to a picot of a ring before them: ring → the ring it joins
    const joinTo = new Map<number, number>();
    /** picot → the ring joined to it */
    const joinedAt = new Map<number, number>();
    if (podItems.length) {
      for (let j = first + 1; j <= last; j++) {
        const nd = graph.nodes[j], a = nd.into[0];
        if (nd.type !== 'slst' || nd.into.length !== 1 || !a || !('node' in a) || graph.nodes[a.node].type !== 'picot') continue;
        const B = coverOf(graph.nodes[j - 1]);
        let q = a.node - 1;
        while (q >= 0 && graph.nodes[q].type === 'picot') q--;
        const A = q >= 0 ? coverOf(graph.nodes[q]) : -1;
        if (A >= 0 && B >= 0 && A !== B && midSp[A] && midSp[B] && !joinTo.has(B)) { joinTo.set(B, A); joinedAt.set(a.node, B); }
      }
    }
    for (const it of podItems) {
      const c1 = it.c1, sp = chainSpace[c1], P = pod.get(sp)!;
      const rr = ringR[sp], s = it.on >= 0 ? S[it.on] : S[c1];
      let nStem = 0;
      for (let q = c1 - 1; q >= first && graph.nodes[q].type === 'ch' && graph.nodes[q].role !== 'tch'; q--) nStem++;
      // (clear of the round's top: the stitches round it reach back down beside the stem)
      const own = (podMembers.get(sp) ?? []).length > 0;
      // (a ring with no stem stands on its stitch: what covers it leaves more open at its foot, where
      // the chains coming into that stitch and leaving the ring before run along the course)
      P.gap = nStem ? POD_GAP : 1.8;
      const reach = own ? (rr + P.hc) * Math.cos(P.gap) - rr + 0.3 : 0.15;
      // (a ring on its stitch stands a little clear of it: the chains coming into that stitch along the
      // course pass under the ring's foot, not through it)
      const lift = Math.max(reach, Math.min(3, 0.35 + nStem * pitch * 0.75)) + (it.on >= 0 ? 0.3 : 0);
      const hc = (it.on >= 0 && placed[it.on] ? H[it.on] : rho) + lift + rr;
      const [cx, cy] = F.pos(s, hc);
      const [ox, oy] = F.out(cx, cy, s);
      const e = closed ? lenC(0.05, hc) : 0.05;
      const [ax, ay] = F.pos(s + dir * e, hc);
      const tl = Math.hypot(ax - cx, ay - cy) || 1;
      P.c = { x: cx, y: cy }; P.d = { x: -ox, y: -oy }; P.t = { x: (ax - cx) / tl, y: (ay - cy) / tl }; P.s = s; P.k = k;
      // (a ring joined to the ring before it leans over to it from its foot, so the two meet at the join)
      const A = joinTo.has(sp) ? pod.get(joinTo.get(sp)!)! : undefined;
      if (A?.c && A.k === k) {
        const foot = podAt(sp, 0, rr), c0 = { ...P.c }, d0 = { ...P.d }, t0 = { ...P.t };
        const rot = (v: Pt, al: number): Pt => ({ x: v.x * Math.cos(al) - v.y * Math.sin(al), y: v.x * Math.sin(al) + v.y * Math.cos(al) });
        const at = (al: number) => { const v = rot({ x: c0.x - foot.x, y: c0.y - foot.y }, al); return { x: foot.x + v.x, y: foot.y + v.y }; };
        const want = rr + P.hc + ringR[joinTo.get(sp)!] + A.hc + 0.15;
        const dA = (al: number) => { const q = at(al); return Math.hypot(q.x - A.c!.x, q.y - A.c!.y); };
        // (turning towards the ring before: the sign that brings the centre nearer it)
        const sg = dA(0.05) < dA(-0.05) ? 1 : -1;
        let al = 0;
        if (dA(0) > want) {
          let lo = 0, hi = 0.6;
          if (dA(sg * hi) > want) lo = hi;
          for (let i = 0; i < 20 && lo < hi; i++) { const mid = (lo + hi) / 2; if (dA(sg * mid) > want) lo = mid; else hi = mid; }
          al = sg * lo;
        }
        if (al) { P.c = at(al); P.d = rot(d0, al); P.t = rot(t0, al); }
      }
      const ch = graph.spaces[sp].chains, m = ch.length;
      ch.forEach((c, j) => {
        const phi = (TAU * (j + 0.5)) / m;
        const q = podAt(sp, phi, rr), q2 = podAt(sp, phi + 0.01, rr);
        place(c, q.x, q.y, Math.atan2(q2.y - q.y, q2.x - q.x));
        S[c] = s; course[c] = c === c1 && it.on < 0 ? 1 : 0;
      });
      spacesOut.push({ id: sp, round: k, kind: 'ring', d: circlePath(P.c.x, P.c.y, rr), apex: F.height(P.c.x, P.c.y) + rr });
    }
    // rings of the round closer than the room they take: what stands round them shortened to fit
    for (let a = 0; a < podItems.length; a++) {
      for (let b = a + 1; b < podItems.length; b++) {
        const sa = chainSpace[podItems[a].c1], sb = chainSpace[podItems[b].c1];
        const A = pod.get(sa)!, B = pod.get(sb)!;
        const dd = Math.hypot(A.c!.x - B.c!.x, A.c!.y - B.c!.y);
        const fit = (P: typeof A, sp: number, room: number) => {
          if (P.hc <= 0) return;
          const pad = P.picots ? 0.45 : 0.35;
          P.scale = Math.min(P.scale ?? 1, Math.max(0.45, (room - ringR[sp] - pad) / P.hc));
        };
        const need = podR(sa) + podR(sb);
        if (dd < need) { fit(A, sa, (dd * podR(sa)) / need); fit(B, sb, (dd * podR(sb)) / need); }
      }
    }
    // what is worked into those rings: standing round them, from the side the work came from over
    // the top to the other side, the stem side left open
    for (const [sp] of podMembers) {
      const T = archSp[sp];
      if (T < 0) continue;
      // a covered loop slipped back: arching from the stitch before it back to the stitch slipped into
      const ch = graph.spaces[sp].chains, A = ch[0] - 1, J = ch[ch.length - 1] + 1;
      if (!placed[A] || !placed[T]) continue;
      const Pa = { x: TX[A], y: TY[A] }, Qt = { x: TX[T], y: TY[T] };
      const arc = chainArc(F, closed, Pa, Qt, ch.length, S[A], dir);
      ch.forEach((c, q) => { const p0 = arc.pts[q]; place(c, p0.x, p0.y, p0.rot); S[c] = S[A]; course[c] = 0; });
      place(J, Qt.x, Qt.y, 0); legs[J] = [{ ...Qt }]; S[J] = S[T];
      spacesOut.push({ id: sp, round: k, kind: 'chsp', d: arc.d, apex: arc.apex });
      const P = pod.get(sp)!;
      // (worked from the end slipped into back along the loop)
      P.arch = [...ch].reverse().map((c) => ({ x: X[c], y: Y[c] }));
      const [ox, oy] = F.out((Pa.x + Qt.x) / 2, (Pa.y + Qt.y) / 2, S[A]);
      const chord = Math.hypot(Pa.x - Qt.x, Pa.y - Qt.y);
      P.c = { x: (Pa.x + Qt.x) / 2 - ox * 0.3 * chord, y: (Pa.y + Qt.y) / 2 - oy * 0.3 * chord };
      P.s = S[A]; P.k = k;
    }
    for (const [sp, mem] of podMembers) {
      const P = pod.get(sp)!;
      if (!P.c || !mem.length) continue;
      const rr = ringR[sp];
      /** where the member at angle φ (ring) or at u ∈ (0,1) along the loop (arch) stands, and its outward direction */
      const frameAt = (phi: number, u: number): { leg: Pt; nx: number; ny: number } => {
        if (!P.arch) { const leg = podAt(sp, phi, rr); const l = Math.hypot(leg.x - P.c!.x, leg.y - P.c!.y) || 1; return { leg, nx: (leg.x - P.c!.x) / l, ny: (leg.y - P.c!.y) / l }; }
        const pts = P.arch, f = u * (pts.length - 1), i0 = Math.min(pts.length - 2, Math.floor(f)), ff = f - i0;
        const leg = { x: pts[i0].x + (pts[i0 + 1].x - pts[i0].x) * ff, y: pts[i0].y + (pts[i0 + 1].y - pts[i0].y) * ff };
        const l = Math.hypot(leg.x - P.c!.x, leg.y - P.c!.y) || 1;
        return { leg, nx: (leg.x - P.c!.x) / l, ny: (leg.y - P.c!.y) / l };
      };
      const wOf = (id: number) => { const t = graph.nodes[id].type; return t === 'slst' ? 0 : t === 'picot' ? 0.45 : t === 'ch' ? 0.5 : 1; };
      const tot = mem.reduce((a, id) => a + wOf(id), 0) || 1;
      const sc = P.scale ?? 1;
      const gp = P.gap ?? POD_GAP;
      // (rings joined picot to picot — "4 sc in ring just made, sl st in last picot of 2nd last ring,
      // (3 sc, picot, 3 sc) in ring just made": the first ring's covering turns so that picot faces
      // the ring joined to it, the second's so the join faces the picot; the stitches before and after
      // shared out either side, as evenly as the turn allows)
      const span = TAU - 2 * gp;
      let ua = -1, pha = 0, s0 = gp, e0 = TAU - gp;
      if (!P.arch) {
        let c0 = 0;
        for (const id of mem) {
          const nd = graph.nodes[id], a = nd.into[0];
          let to: Pt | undefined;
          if (nd.type === 'slst' && a && 'node' in a && placed[a.node] && graph.nodes[a.node].type === 'picot' && podOf[a.node - first] !== sp) to = { x: TX[a.node], y: TY[a.node] };
          else if (nd.type === 'picot' && joinedAt.has(id)) to = pod.get(joinedAt.get(id)!)?.c;
          if (to) {
            const wx = to.x - P.c.x, wy = to.y - P.c.y, l = Math.hypot(wx, wy) || 1;
            let f = Math.atan2(-(wx * P.t!.x + wy * P.t!.y) / l, (wx * P.d!.x + wy * P.d!.y) / l);
            if (f < 0) f += TAU;
            ua = (c0 + wOf(id) / 2) / tot;
            pha = Math.min(TAU - 0.6 - 0.6 * (1 - ua) * span, Math.max(0.6 + 0.6 * ua * span, f));
            s0 = Math.max(0.6, Math.min(gp, pha - ua * span));
            e0 = Math.min(TAU - 0.6, Math.max(TAU - gp, pha + (1 - ua) * span));
            break;
          }
          c0 += wOf(id);
        }
      }
      let cum = 0, lastH = P.hc * sc;
      for (const id of mem) {
        const w = wOf(id), nd = graph.nodes[id];
        const u = (cum + w / 2) / tot;
        const phi = ua <= 0 || ua >= 1 ? gp + span * u
          : u <= ua ? pha - ((ua - u) / ua) * (pha - s0) : pha + ((u - ua) / (1 - ua)) * (e0 - pha);
        cum += w;
        const { leg, nx, ny } = frameAt(phi, u);
        const rot = Math.atan2(ny, nx);
        const at = (h: number): Pt => ({ x: leg.x + nx * h, y: leg.y + ny * h });
        S[id] = P.s!; course[id] = 0;
        if (nd.type === 'slst') {
          // a join on the way (into a stitch round the ring before): on that stitch's top
          const a = nd.into[0];
          const t = a && 'node' in a && placed[a.node] ? a.node : -1;
          const q = t >= 0 ? { x: TX[t], y: TY[t] } : at(lastH);
          place(id, q.x, q.y, rot);
          legs[id] = [{ x: q.x, y: q.y }];
          continue;
        }
        if (nd.type === 'picot') { const q = at(lastH + 0.05); place(id, q.x, q.y, rot); continue; }
        if (nd.type === 'ch') {
          const q = at(lastH + 0.2);
          place(id, q.x, q.y, rot + Math.PI / 2);
          continue;
        }
        lastH = Math.max(0.5, hOf(nd) * sc);
        const top = at(lastH);
        legs[id] = [leg];
        place(id, top.x, top.y, rot);
      }
    }

    // --- arms, straight out along the radius at their base angle
    const armsOut: ChartArm[] = [];
    /** Direction of a leaf's stitch on the side `w` of its spine (along `u`): leaning towards the tip. */
    const leanOut = (u: Pt, w: Pt): Pt => ({ x: w.x * Math.cos(LEAF_LEAN) + u.x * Math.sin(LEAF_LEAN), y: w.y * Math.cos(LEAF_LEAN) + u.y * Math.sin(LEAF_LEAN) });
    /** Length of a stitch worked back along a spine (beside its chain, square to it). */
    const legLen = (nd: Node) => Math.min(1.3, Math.max(0.62, 0.62 + 0.4 * (hOf(nd) - 1)));
    /**
     * A graduated point (Beeton's "dc in 2nd ch from hook, tr in next ch, dtr in next ch, trtr in next
     * ch"): stitches worked back down a spine, each taller than the one before. Their lengths are not
     * capped, so the point's slope shows (dc to trtr would all reach the cap).
     */
    const graduated = (from: number, to: number): boolean => {
      const hs: number[] = [];
      for (let id = from; id <= to; id++) {
        const nd = graph.nodes[id];
        if (nd.type === 'ch' || nd.type === 'slst' || nd.type === 'picot') continue;
        const a = nd.into[0];
        if (!a || !('node' in a) || a.part === 'base') return false;
        hs.push(hOf(nd));
      }
      return hs.length >= 3 && hs.every((h, i) => i === 0 || h > hs[i - 1] + 1e-6) && hs[hs.length - 1] > 2.7;
    };
    const gradLen = (nd: Node) => Math.max(0.62, 0.62 + 0.4 * (hOf(nd) - 1));
    const rotV = (p: Pt, a: number): Pt => ({ x: p.x * Math.cos(a) - p.y * Math.sin(a), y: p.x * Math.sin(a) + p.y * Math.cos(a) });
    const angOf = (p: Pt) => Math.atan2(p.y, p.x);
    const addV = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + b.x * t, y: a.y + b.y * t });
    /** Chains on a small closed loop leaving `base` in direction `w` (side `wv`), from the −wv side round to the +wv side. */
    const loopChains = (ids: number[], base: Pt, w: Pt, wv: Pt, s: number, role: ChartNode['arm']) => {
      // the loop opens at `base` (a gap of ±LOOP_GAP round its bottom), chains spaced round the rest
      const rl = Math.max(0.26, (ids.length * pitch * 0.95) / (TAU - 2 * LOOP_GAP));
      const C = addV(base, w, rl * Math.cos(LOOP_GAP));
      ids.forEach((c, i) => {
        const ph = Math.PI + LOOP_GAP + ((i + 0.5) / ids.length) * (TAU - 2 * LOOP_GAP);
        const p = addV(addV(C, w, rl * Math.cos(ph)), wv, rl * Math.sin(ph));
        const t = { x: -w.x * Math.sin(ph) + wv.x * Math.cos(ph), y: -w.y * Math.sin(ph) + wv.y * Math.cos(ph) };
        place(c, p.x, p.y, angOf(t)); kind[c] = 'chain'; S[c] = s; armRole[c] = role;
      });
      return rl * (1 + Math.cos(LOOP_GAP));
    };
    /**
     * A chain spine from `O` along `u` (returning stitches on the `v` side): chains of the spine
     * base → tip, the tip loop, then the nodes `from..to` worked back down it — sl st / sc beside
     * their chain, picots as side branches at ±50° (alternating sides), a chain branch worked back
     * along as a nested spine.
     */
    const placeSpine = (chains: number[], tip: number[], from: number, to: number, O: Pt, u: Pt, v: Pt, s: number, g0: number, tipCh: number[] = [], tipPic: number[] = [], branch = false, leaf = false) => {
      const sv = -u.y * v.x + u.x * v.y >= 0 ? 1 : -1; // rotating u by +sv·a turns it towards v
      const lenOf = !branch && !leaf && graduated(from, to) ? gradLen : legLen;
      const P = chains.map((_, j) => addV(O, u, g0 + (j + 0.5) * pitch));
      const E = addV(O, u, g0 + chains.length * pitch);
      const jOf = new Map(chains.map((c, j) => [c, j] as [number, number]));
      /** The direction of stitch `id` of the arm: `d`, or its place in the fan of the stitches worked into the same chain ("(sc, ch 2, sc) in next ch"). */
      const apart = (id: number, d: Pt): Pt => {
        const kk = (q: number) => { const n = graph.nodes[q], a = n.into[0]; return a && n.into.length === 1 && n.type !== 'slst' ? anchorKey(a) + ('part' in a ? a.part ?? '' : '') : ''; };
        const mem: number[] = [];
        for (let q = from; q <= to; q++) if (kk(q) && kk(q) === kk(id)) mem.push(q);
        return mem.length < 2 ? d : rotV(d, sv * fanAngles(mem)[mem.indexOf(id)]);
      };
      chains.forEach((c, j) => { place(c, P[j].x, P[j].y, angOf(u)); kind[c] = 'chain'; S[c] = s; armRole[c] = 'spine'; });
      let jCur = chains.length - 1, side = 0, tipLoop = false, id = from;
      const b0 = from <= to ? graph.nodes[from] : undefined;
      if (tipPic.length || tipCh.length) {
        // closed by a picot at the tip (notation.md 3.13): the chains beyond the last one worked
        // back into go on along the spine, the picot stands on its end pointing out along the arm
        // (drawn as the plain round picot loop: a pointed frond in line with the spine reads as a chain)
        const ext = [...tip, ...tipCh];
        ext.forEach((c, j) => {
          const p = addV(O, u, g0 + (chains.length + j + 0.5) * pitch);
          place(c, p.x, p.y, angOf(u)); kind[c] = 'chain'; S[c] = s; armRole[c] = 'tip';
        });
        const T0 = addV(O, u, g0 + (chains.length + ext.length) * pitch + 0.02);
        tipPic.forEach((pc, i) => {
          const w = rotV(u, (i - (tipPic.length - 1) / 2) * 0.6);
          place(pc, T0.x, T0.y, angOf(w)); kind[pc] = 'picot'; S[pc] = s; armRole[pc] = 'tip';
        });
      } else if (tip.length && b0) {
        if ((branch && tip.length === 1 && b0.type === 'sc') || leaf) {
          // a branch's chain skipped at the hook ("ch 4, sc in 2nd ch from hook"): charted in line,
          // at the end of the branch, not as a loop; so are a leaf's (its other side is worked up to
          // it and round it)
          tip.forEach((c, i) => {
            const p = addV(E, u, pitch * (i + 0.5));
            place(c, p.x, p.y, angOf(u)); kind[c] = 'chain'; S[c] = s; armRole[c] = 'tip';
          });
        } else if (b0.type === 'slst' || b0.type === 'sc') {
          loopChains(tip, E, u, v, s, 'tip');
          tipLoop = true;
        } else {
          // a tall stitch (cluster, bobble) at the hook end, charted as a cluster with its turning
          // chain: it stands on the spine's last chain pointing out along the arm, the skipped chains
          // stacked beside it in line with the spine, base to top
          const h = Math.max(1.1, hOf(b0));
          const off = 0.24;
          const B = addV(E, v, off * 0.9), T = addV(B, u, h);
          legs[b0.id] = b0.into.map(() => ({ x: B.x, y: B.y }));
          place(b0.id, T.x, T.y, angOf(u)); kind[b0.id] = 'stitch'; S[b0.id] = s; armRole[b0.id] = 'tip';
          const st = (h - 0.1) / Math.max(1, tip.length);
          tip.forEach((c, i) => {
            const p = addV(addV(E, u, 0.08 + (i + 0.5) * st), v, -off);
            place(c, p.x, p.y, angOf(u) + Math.PI / 2); kind[c] = 'chain'; S[c] = s; armRole[c] = 'tip';
          });
          id = from + 1;
        }
      } else if (tip.length) {
        loopChains(tip, E, u, v, s, 'tip');
      }
      // Pre-pass: where each frond (picot made on the way down) roots and on which side, so the
      // returning sl sts can keep to the other side. Single fronds alternate sides; a pair made
      // together ("picot, picot") is one frond each side, symmetric about the spine.
      const frond = new Map<number, { j: number; sg: number; pair: boolean }>();
      const frondSides: Set<number>[] = chains.map(() => new Set());
      {
        let jj = jCur, sd = side, x = id;
        while (x <= to) {
          const nd = graph.nodes[x];
          if (nd.type === 'ch' && nd.role !== 'tch') {
            let e = x;
            while (e + 1 <= to && graph.nodes[e + 1].type === 'ch' && graph.nodes[e + 1].role !== 'tch') e++;
            sd++;
            const a0 = e + 1 <= to ? graph.nodes[e + 1].into[0] : undefined;
            x = a0 && 'node' in a0 && a0.node >= x && a0.node <= e ? armEnd(graph, kids.nodes, k, x, e, to) + 1 : e + 1;
            continue;
          }
          if (nd.type === 'picot') {
            let e = x;
            while (e + 1 <= to && graph.nodes[e + 1].type === 'picot') e++;
            if (e > x) {
              // pairs (and larger groups): spread symmetrically, −side first
              const m = e - x + 1;
              for (let q = 0; q < m; q++) {
                const sg = m === 2 ? (q === 0 ? -1 : 1) : q - (m - 1) / 2;
                frond.set(x + q, { j: jj, sg, pair: true });
                if (jj >= 0) frondSides[jj].add(Math.sign(sg));
              }
            } else {
              const sg = sd++ % 2 === 0 ? -1 : 1;
              frond.set(x, { j: jj, sg, pair: false });
              if (jj >= 0) frondSides[jj].add(sg);
            }
            x = e + 1;
            continue;
          }
          const a = nd.into[0];
          const j = a && 'node' in a ? jOf.get(a.node) : undefined;
          if (j !== undefined) jj = j;
          x++;
        }
      }
      /** Side of the spine for a returning sl st at chain j: away from a single frond rooted there or just below. */
      const slSide = (j: number): number => {
        const near = new Set<number>([...(frondSides[j] ?? []), ...(frondSides[j - 1] ?? [])]);
        if (near.size === 1) return -[...near][0];
        return 1;
      };
      const nextSide = () => (side++ % 2 === 0 ? -1 : 1);
      while (id <= to) {
        const nd = graph.nodes[id];
        const base = jCur >= 0 ? P[jCur] : O;
        if (nd.type === 'ch' && nd.role !== 'tch') {
          let e = id;
          while (e + 1 <= to && graph.nodes[e + 1].type === 'ch' && graph.nodes[e + 1].role !== 'tch') e++;
          const run: number[] = [];
          for (let c = id; c <= e; c++) run.push(c);
          const sg = nextSide();
          const w = rotV(u, sg * sv * BRANCH), wv = rotV(v, sg * sv * BRANCH);
          const a0 = e + 1 <= to ? graph.nodes[e + 1].into[0] : undefined;
          if (a0 && 'node' in a0 && a0.node >= id && a0.node <= e) {
            // a chain branch worked back along: a spine of its own at the branch angle
            const end = armEnd(graph, kids.nodes, k, id, e, to);
            const jm = workedMax(graph, id, e, e + 1, end);
            // (rooted a little out along the branch: the stitches worked back along it end clear of
            // the spine's chains, not on them)
            placeSpine(run.slice(0, jm + 1), run.slice(jm + 1), e + 1, end, addV(addV(base, v, sg * 0.12), w, 0.22), w, wv, s, 0.12, [], [], true);
            for (let c = id; c <= end; c++) if (armRole[c] === 'spine') armRole[c] = 'branch';
            id = end + 1;
          } else {
            loopChains(run, addV(addV(base, v, sg * 0.14), w, 0.1), w, wv, s, 'branch');
            id = e + 1;
          }
          continue;
        }
        if (nd.type === 'picot') {
          const fr = frond.get(id) ?? { j: jCur, sg: nextSide(), pair: false };
          const atTip = tipLoop && fr.j === chains.length - 1;
          const ang = fr.pair && Math.abs(fr.sg) !== 1 ? Math.sign(fr.sg) * Math.min(1, Math.abs(fr.sg)) : Math.sign(fr.sg) || 1;
          const w = rotV(u, ang * sv * (atTip ? TIP_BRANCH : BRANCH));
          const side1 = Math.sign(fr.sg) || 1;
          const Pj = fr.j >= 0 ? P[fr.j] : O;
          // root beside the spine at the returning stitch's place (a pair: both from one point
          // just below it, mirror images); at the tip, beside the tip loop
          const b = atTip
            ? addV(addV(E, u, -0.1), v, side1 * 0.2)
            : addV(addV(Pj, u, -pitch / 2), v, side1 * (fr.pair ? 0.07 : 0.09));
          place(id, b.x, b.y, angOf(w)); kind[id] = 'picot'; S[id] = s; armRole[id] = 'branch'; gScale[id] = ARM_PICOT;
          id++;
          continue;
        }
        const a = nd.into[0];
        const j = a && 'node' in a ? jOf.get(a.node) : undefined;
        if (j !== undefined) jCur = j;
        const Pj = jCur >= 0 ? P[jCur] : O;
        if (j !== undefined && a && 'node' in a && a.part === 'base') {
          // up the other side of the spine in the same round: mirrored, on the −v side
          if (nd.type === 'slst') {
            const q = addV(Pj, v, -0.2);
            place(id, q.x, q.y, angOf(u)); kind[id] = 'slst';
          } else {
            const w = apart(id, leanOut(u, { x: -v.x, y: -v.y }));
            const q = addV(Pj, w, legLen(nd));
            legs[id] = nd.into.map(() => ({ x: Pj.x, y: Pj.y }));
            place(id, q.x, q.y, angOf(w)); kind[id] = 'stitch';
          }
          S[id] = s; armRole[id] = 'side';
          id++;
          continue;
        }
        if (nd.type === 'slst') {
          // beside its chain, on the side away from the frond at that place
          const sd = jCur >= 0 ? slSide(jCur) : 1;
          const pairHere = jCur >= 0 && frondSides[jCur].size > 1;
          const q = addV(addV(Pj, v, sd * 0.2), u, pairHere ? 0.06 : 0);
          place(id, q.x, q.y, angOf(u)); kind[id] = 'slst';
        } else {
          // (a leaf's stitches lean towards its tip, as a leaf is drawn)
          const w = apart(id, leaf ? leanOut(u, v) : v);
          const q = addV(Pj, w, lenOf(nd));
          legs[id] = nd.into.map(() => ({ x: Pj.x, y: Pj.y }));
          place(id, q.x, q.y, angOf(w)); kind[id] = 'stitch';
        }
        S[id] = s; armRole[id] = 'back';
        id++;
      }
    };
    const roundTips: { a: number; r0: number; r1: number }[] = [];
    // base of each arm: the tops of the stitches either side of it (the group's opening and closing sc)
    const armBase = arms.map((_, ai) => {
      const ii = armItem[ai];
      let rb = 0, nb = 0;
      for (let j = ii - 1; j >= 0; j--) if (items[j].kind === 'st' || items[j].kind === 'tch') { rb += H[items[j].rep]; nb++; break; }
      for (let j = ii + 1; j < items.length; j++) if (items[j].kind === 'st' || items[j].kind === 'tch') { rb += H[items[j].rep]; nb++; break; }
      if (nb) return rb / nb;
      // (no stitch on the course beside it — "sl st in 3rd ch of next ch-5 sp, ch 6, sc in 2nd ch from
      // hook, …" round after round: the point rises from where its sl st is worked, not from the
      // round's radius, so it does not float clear of the edge)
      const J = graph.nodes[arms[ai].first - 1], a = J?.type === 'slst' ? J.into[0] : undefined;
      if (a && 'node' in a && placed[a.node] && graph.nodes[a.node].round < k) return Math.min(rho, F.height(X[a.node], Y[a.node]));
      return rho;
    });
    // Stacked tiers (petals worked on the loops of a layer behind, D'Oyley No. 5 No. 2): a round
    // whose arms stand on the spokes of the arms of an earlier tier that they overlap is moved a
    // little round (all its arms alike), to the side with more room; it lies behind the tier in
    // front and is drawn as a layer behind
    let shift = 0;
    if (tierTips.length && arms.length) {
      const spacing = TAU / arms.length, step = 0.24 * spacing;
      const span = (ai: number) => {
        const A = arms[ai];
        return { r0: armBase[ai], r1: armBase[ai] + 0.14 + (A.spine.length + A.tip.length + 0.5) * pitch };
      };
      const dist = (ai: number, a: number) => {
        const sp = span(ai);
        return tierTips.reduce((m, p) => (p.r1 > sp.r0 && p.r0 < sp.r1 ? Math.min(m, Math.abs(mod(p.a - a + Math.PI, TAU) - Math.PI)) : m), Infinity);
      };
      const spines = arms.map((A, ai) => (A.kind === 'spine' ? ai : -1)).filter((ai) => ai >= 0);
      const score = (d: number) => spines.reduce((m, ai) => Math.min(m, dist(ai, S[items[armItem[ai]].rep] + d)), Infinity);
      const stackedN = spines.filter((ai) => dist(ai, S[items[armItem[ai]].rep]) < 0.25 * spacing).length;
      if (spines.length && stackedN * 2 >= spines.length) {
        let best = -1;
        for (const b of [1, -1, 2, -2]) {
          const sc = score(dir * b * step);
          if (sc > best + 1e-9) { best = sc; shift = dir * b * step; }
        }
        stackedRounds.add(k);
      }
    }
    // (arms that rise each from a sl st into the round below — "sl st in 3rd ch of next ch-5 sp, ch 6,
    // sc in 2nd ch from hook, …" — and nothing else on the course: each stands where its sl st is
    // worked; spaced evenly round the course they came out a turn's fraction away from them)
    const slAt = arms.map((A) => {
      const J = graph.nodes[A.first - 1], a = J?.type === 'slst' && J.into.length === 1 ? J.into[0] : undefined;
      return a && 'node' in a && placed[a.node] && graph.nodes[a.node].round < k ? F.course(X[a.node], Y[a.node]) : NaN;
    });
    const bySl = circular && arms.length >= 3 && slAt.every(Number.isFinite) && !items.some((it) => it.kind === 'st' || it.kind === 'tch');
    arms.forEach((A, ai) => {
      const ii = armItem[ai];
      const r0 = armBase[ai];
      const stacked = shift !== 0 && A.kind === 'spine';
      const s0 = S[items[ii].rep], s = (bySl ? s0 + Math.atan2(Math.sin(slAt[ai] - s0), Math.cos(slAt[ai] - s0)) : s0) + (stacked ? shift : 0);
      const u = { x: Math.cos(s), y: -Math.sin(s) };
      const v = { x: -dir * Math.sin(s), y: -dir * Math.cos(s) };
      if (A.kind === 'spine') {
        const O = { x: u.x * r0, y: u.y * r0 };
        roundTips.push({ a: s, r0, r1: r0 + 0.14 + (A.spine.length + A.tip.length + 0.5) * pitch });
        const isLeaf = leafArm(A) && !A.tipCh?.length && !A.tipPicots?.length;
        placeSpine(A.spine, A.tip, A.first + A.spine.length + A.tip.length + (A.tipCh?.length ?? 0) + (A.tipPicots?.length ?? 0), A.last, O, u, v, s, 0.14, A.tipCh, A.tipPicots, false, isLeaf);
        if (stacked) for (let id = A.first; id <= A.last; id++) behindOf[id] = 1;
        if (isLeaf) {
          leaves.push({ s, u, v, behind: behind || stacked });
          for (let id = A.first; id <= A.last; id++) leafOf[id] = leaves.length - 1;
        }
      } else {
        const P0 = endpoint(A.a[0] - 1, first, last, true);
        const Q0 = endpoint(A.b[A.b.length - 1] + 1, first, last, false);
        const rB = (Math.hypot(P0.x, P0.y) + Math.hypot(Q0.x, Q0.y)) / 2;
        const h = Math.min(A.a.length, A.b.length) * pitch * 0.9;
        const apex = addV({ x: 0, y: 0 }, u, rB + h);
        const line = (ids: number[], p: Pt, q: Pt) => {
          const dx = q.x - p.x, dy = q.y - p.y, L = Math.hypot(dx, dy) || 1e-9;
          const pad = Math.min(DIM.chainEndPad, L * 0.12), st = (L - 2 * pad) / ids.length;
          ids.forEach((c, i) => {
            const f = (pad + (i + 0.5) * st) / L;
            place(c, p.x + dx * f, p.y + dy * f, Math.atan2(dy, dx)); kind[c] = 'chain'; S[c] = s; armRole[c] = 'loop';
          });
          const sp = chainSpace[ids[0]];
          if (sp >= 0) spacesOut.push({ id: sp, round: k, kind: 'chsp', d: `M${r3(p.x)} ${r3(p.y)}L${r3(q.x)} ${r3(q.y)}`, apex: rB + h });
        };
        line(A.a, P0, addV(apex, v, -0.24));
        line(A.b, addV(apex, v, 0.24), Q0);
        A.picots.forEach((pc, i) => {
          const w = rotV(u, (i - (A.picots.length - 1) / 2) * 0.6);
          place(pc, apex.x - u.x * 0.12, apex.y - u.y * 0.12, angOf(w)); kind[pc] = 'picot'; S[pc] = s; armRole[pc] = 'tip'; gScale[pc] = ARM_PICOT;
        });
      }
      let r1 = r0;
      for (let id = A.first; id <= A.last; id++) if (placed[id]) r1 = Math.max(r1, H[id]);
      armsOut.push({
        kind: A.kind, first: A.first, last: A.last, s, r0, r1,
        spine: A.kind === 'spine' ? A.spine : [...A.a, ...A.b], tip: A.kind === 'spine' ? A.tip : A.picots,
      });
    });

    // --- groups worked onto a leaf: on its outline (other side mirrored, tip fanned, the first
    // side's stitches carried on outward), the chains between them as loops along it
    const dirOf = (id: number): Pt => ({ x: Math.cos(ROT[id]), y: Math.sin(ROT[id]) });
    /** A loop's end at a stitch worked round a leaf: a little along the outline (sg +1: the loop after it, −1: before). */
    const partAt = (id: number, p: Pt, sg: number): Pt => (id >= 0 && id < N && Number.isFinite(TRX[id]) ? { x: p.x + sg * LOOP_PART * TRX[id], y: p.y + sg * LOOP_PART * TRY[id] } : p);
    groups.forEach((G) => {
      const lf = leaves[G.leaf];
      const { u, v } = lf;
      // (a single stitch on a leaf — a joining round taking the leaf's tip — is not part of its
      // outline: what is worked on it later follows its own round)
      let nSt = 0;
      for (let x = G.first; x <= G.last; x++) if (graph.nodes[x].type !== 'ch' && graph.nodes[x].type !== 'picot') nSt++;
      const own = nSt > 1 ? G.leaf : -1;
      /** the turn from −v round the tip to +v (the way a leaf's outline is worked) */
      const turn = (d: Pt): Pt => {
        const du = d.x * u.x + d.y * u.y, dv = d.x * v.x + d.y * v.y;
        return { x: du * v.x - dv * u.x, y: du * v.y - dv * u.y };
      };
      let i = G.first;
      while (i <= G.last) {
        const nd = graph.nodes[i];
        if (nd.type === 'ch' || nd.type === 'picot') { i++; continue; }
        // stitches worked into the same place fan round it
        const a0 = nd.into[0];
        // (with chains or a picot between them too: both arms of a V, "(dc, ch 2, dc) in next st",
        // stand on one stitch; read apart, each was drawn straight up from it, one exactly on the other)
        const mem = [i];
        for (let q = i + 1; q <= G.last; q++) {
          const nq = graph.nodes[q];
          if (nq.type === 'ch' || nq.type === 'picot') continue;
          if (anchorKey(nq.into[0]) !== anchorKey(a0)) break;
          mem.push(q);
        }
        const e = mem[mem.length - 1];
        const t = 'node' in a0 ? a0.node : -1, tn = t >= 0 ? graph.nodes[t] : undefined;
        const tip = tn?.type === 'ch' && armRole[t] === 'tip';
        let d: Pt;
        if (!tn) {
          // a loop round the leaf: square to it, outward
          const ch = graph.spaces[(a0 as { space: number }).space].chains;
          let nx = 0, ny = 0;
          for (const c of ch) { nx += NX[c]; ny += NY[c]; }
          const l = Math.hypot(nx, ny) || 1;
          d = { x: nx / l, y: ny / l };
        } else if (tn.type === 'ch') d = tip ? u : leanOut(u, { x: -v.x, y: -v.y });
        else {
          d = dirOf(t);
          if ('node' in a0 && a0.between !== undefined && placed[a0.between]) {
            // (between two stitches of the leaf: out between the two)
            const d2 = dirOf(a0.between), l = Math.hypot(d.x + d2.x, d.y + d2.y);
            if (l > 1e-6) d = { x: (d.x + d2.x) / l, y: (d.y + d2.y) / l };
          }
        }
        const w = turn(d);
        const m = mem.length, turns = fanAngles(mem, tip ? Math.min(0.7, 2 / m) : 0.45);
        for (let q = 0; q < m; q++) {
          const id = mem[q], n2 = graph.nodes[id];
          const b = turns[q];
          const dq = { x: d.x * Math.cos(b) + w.x * Math.sin(b), y: d.y * Math.cos(b) + w.y * Math.sin(b) };
          // (a decrease over two places: its legs on both)
          const pts = n2.into.map((a, l): Pt => {
            if (!('node' in a)) { const p = legPoint(n2, l, undefined); return p ? { x: p.x, y: p.y } : { x: 0, y: 0 }; }
            const tt = a.node;
            if (a.between !== undefined) { const p = legPoint(n2, l, undefined); if (p) return { x: p.x, y: p.y }; }
            return graph.nodes[tt].type === 'ch' ? { x: X[tt], y: Y[tt] } : { x: TX[tt], y: TY[tt] };
          });
          const mx = pts.reduce((acc, p) => acc + p.x, 0) / pts.length, my = pts.reduce((acc, p) => acc + p.y, 0) / pts.length;
          if (n2.type === 'slst') {
            const q2 = addV({ x: mx, y: my }, dq, tip ? 0.16 : 0.2);
            place(id, q2.x, q2.y, angOf(dq)); kind[id] = 'slst';
          } else {
            const q2 = addV({ x: mx, y: my }, dq, legLen(n2));
            legs[id] = pts;
            place(id, q2.x, q2.y, angOf(dq)); kind[id] = 'stitch';
          }
          S[id] = lf.s; armRole[id] = tn?.type === 'ch' && !tip ? 'side' : 'edge'; leafOf[id] = own;
          const tq = turn(dq), tl = Math.hypot(tq.x, tq.y) || 1;
          TRX[id] = tq.x / tl; TRY[id] = tq.y / tl;
        }
        i = e + 1;
      }
      // chains between them: loops along the leaf, bulging outward (picots on the stitch before)
      i = G.first;
      while (i <= G.last) {
        const nd = graph.nodes[i];
        if (nd.type === 'picot') {
          let p = i - 1;
          while (p > G.first && graph.nodes[p].type === 'ch') p--;
          const d = dirOf(p);
          place(i, TX[p], TY[p], angOf(d)); kind[i] = 'picot'; S[i] = lf.s; armRole[i] = 'edge'; leafOf[i] = own;
          i++;
          continue;
        }
        if (nd.type !== 'ch') { i++; continue; }
        let e = i;
        while (e + 1 <= G.last && graph.nodes[e + 1].type === 'ch') e++;
        const run: number[] = [];
        for (let c = i; c <= e; c++) run.push(c);
        const P = partAt(i - 1, endpoint(i - 1, first, last, true), 1), Q = partAt(e + 1, endpoint(e + 1, first, last, false), -1);
        const dp = dirOf(i - 1), dq = dirOf(e + 1);
        let ox = dp.x + dq.x, oy = dp.y + dq.y;
        const ol = Math.hypot(ox, oy);
        if (ol < 1e-6) { ox = u.x; oy = u.y; } else { ox /= ol; oy /= ol; }
        const arc = chainArc(F, closed, P, Q, run.length, lf.s, dir, undefined, { x: ox, y: oy });
        run.forEach((c, q) => {
          const p = arc.pts[q];
          place(c, p.x, p.y, p.rot); kind[c] = 'chain'; S[c] = lf.s; armRole[c] = 'edge'; leafOf[c] = own;
          // its outward normal (the side the loop bulges to): stitches worked into the loop stand on it
          let nx = -Math.sin(p.rot), ny = Math.cos(p.rot);
          if (nx * ox + ny * oy < 0) { nx = -nx; ny = -ny; }
          NX[c] = nx; NY[c] = ny;
        });
        const sp = chainSpace[i];
        if (sp >= 0) spacesOut.push({ id: sp, round: k, kind: 'chsp', d: arc.d, apex: arc.apex });
        i = e + 1;
      }
    });

    tierTips.push(...roundTips);
    if (armsOut.length) armsSeen = true;
    // base height for loose turning chains: the anchor of the next stitch
    const nextStBase = (i: number): number => {
      for (let j = i + 1; j < items.length; j++) {
        const it = items[j];
        if (it.kind === 'st' || it.kind === 'tch') {
          const L = legs[it.rep];
          if (L.length) return L.reduce((a, p) => a + F.height(p.x, p.y), 0) / L.length;
        }
      }
      return prevTop;
    };
    items.forEach((it, i) => {
      if (it.kind === 'tchLoose') {
        const s = S[it.rep];
        const b = nextStBase(i);
        // (a long one beside a tall stitch — "ch 4 (does not count as st), tr5tog" — reaches up
        // beside that stitch instead of stopping half-way in the air)
        let pitch: number = DIM.tchPitch;
        const nt = items.slice(i + 1).find((q) => q.kind === 'st' || q.kind === 'tch');
        if (nt && placed[nt.rep] && it.ids.length >= 3) {
          const reach = H[nt.rep] - b - 0.12;
          if (reach - it.ids.length * pitch > 0.9) pitch = Math.min(1.0, reach / it.ids.length);
        }
        it.ids.forEach((id, j) => {
          const [x, y] = F.pos(s, b + 0.12 + (j + 0.5) * pitch);
          place(id, x, y, tangentRot(F, x, y, s, closed));
        });
      } else if (it.kind === 'join') {
        const nd = graph.nodes[it.rep];
        const a = nd.into[0];
        const t = a && 'node' in a ? a.node : -1;
        const arm = t >= first && t <= last && armAt[t - first] >= 0 ? armsOut.find((A) => t >= A.first && t <= A.last) : undefined;
        const h = arm ? arm.r0 : t >= 0 && placed[t] ? H[t] : rho;
        const s = S[it.rep];
        const [x, y] = F.pos(s, h - (closed ? 0.04 : 0.1));
        place(it.rep, x, y, tangentRot(F, x, y, s, closed));
      }
    });
    // travelling / surface slip stitches sit on their anchor (placed when first needed: a sl st
    // joining a petal to the picot before is where the next loop starts)
    const placeTravel = (id: number) => {
      if (placed[id]) return;
      const nd = graph.nodes[id];
      const nextS = (() => { for (const it of items) if (it.rep > id) return S[it.rep]; return s0; })();
      const p = legPoint(nd, 0, nextS);
      let x: number, y: number, s: number;
      if (p) {
        const [ox, oy] = F.out(p.x, p.y, nextS);
        x = p.x + ox * 0.14; y = p.y + oy * 0.14; s = F.course(p.x, p.y);
        legs[id] = [{ x: p.x, y: p.y }];
      } else {
        [x, y] = F.pos(nextS, prevTop + 0.1); s = nextS;
      }
      place(id, x, y, tangentRot(F, x, y, s, closed));
      S[id] = s;
    };
    const isTravel = (id: number) => id >= first && id <= last && role[id] === 'travel';
    // picots (in working order)
    for (let id = first; id <= last; id++) {
      if (topOf[id] >= 0) {
        // on top of the stitch it closes into, in line with its stem (several fan out: a trefoil)
        const st = topOf[id];
        let g0 = id, g1 = id;
        while (g0 - 1 >= first && topOf[g0 - 1] === st) g0--;
        while (g1 + 1 <= last && topOf[g1 + 1] === st) g1++;
        const m = g1 - g0 + 1;
        const a = ROT[st] + (id - g0 - (m - 1) / 2) * PICOT_FAN;
        // (three or more: each a little out from the top along its own direction, so the loops of the
        // trefoil part at their feet instead of sitting on one another)
        const lift = m >= 3 ? 0.12 : 0;
        place(id, TX[st] + Math.cos(a) * lift, TY[st] + Math.sin(a) * lift, a);
        // (several: drawn as pointed loops, a trefoil, not a clump of rings)
        if (m > 1) gScale[id] = PICOT_GROUP;
        S[id] = S[st];
        continue;
      }
      const ii = itemOf[id - first];
      if (ii < 0 || items[ii].kind !== 'picot' || items[ii].rep !== id) continue;
      const s = S[id];
      // between two chain runs of the round ("ch 3, picot, ch 3"): at the point of the loop they make,
      // where the two runs meet when drawn (nearly) taut — not on the course beside its neighbours
      let g0 = id, g1 = id;
      while (g0 - 1 >= first && graph.nodes[g0 - 1].type === 'picot' && itemOf[g0 - 1 - first] >= 0 && items[itemOf[g0 - 1 - first]].kind === 'picot') g0--;
      while (g1 + 1 <= last && graph.nodes[g1 + 1].type === 'picot' && itemOf[g1 + 1 - first] >= 0 && items[itemOf[g1 + 1 - first]].kind === 'picot') g1++;
      const plain = (x: number) => x >= first && x <= last && graph.nodes[x].type === 'ch' && graph.nodes[x].role !== 'tch' && itemOf[x - first] >= 0 && items[itemOf[x - first]].kind === 'ch';
      // (a sl st on the way joining the loop to a picot elsewhere — "ch 2, sl st in last picot, ch 1,
      // picot" — is passed over: the loop's point is its own, the sl st sits on the picot it joins)
      const joinSl = (x: number) => isTravel(x) && graph.nodes[x].type === 'slst' && (() => { const a = graph.nodes[x].into[0]; return !!a && 'node' in a && graph.nodes[a.node]?.type === 'picot'; })();
      let a0 = g0 - 1, b1 = g1 + 1, na = 0, nb = 0;
      for (;;) { if (plain(a0)) { a0--; na++; } else if (joinSl(a0) && plain(a0 - 1)) a0--; else break; }
      for (;;) { if (plain(b1)) { b1++; nb++; } else if (joinSl(b1) && plain(b1 + 1)) b1++; else break; }
      let apex: { x: number; y: number; rot: number } | null = null;
      if (na > 0 && nb > 0 && a0 >= first && b1 <= last) {
        if (isTravel(a0)) placeTravel(a0);
        if (isTravel(b1)) placeTravel(b1);
        if (placed[a0] && placed[b1]) {
          const P = endpoint(a0, first, last, true), Q = endpoint(b1, first, last, false);
          apex = loopApex(F, P, Q, (na * DIM.chainPitch + DIM.chainEndPad) * 0.9, (nb * DIM.chainPitch + DIM.chainEndPad) * 0.9, s);
        }
      }
      if (apex) {
        place(id, apex.x, apex.y, apex.rot + (id - g0 - (g1 - g0) / 2) * PICOT_FAN);
        if (g1 > g0) gScale[id] = PICOT_GROUP;
        continue;
      }
      let h = rho;
      for (let p = id - 1; p >= first; p--) {
        if (placed[p] && kind[p] !== 'chain') { h = H[p]; break; }
        if (kind[p] === 'stitch' || kind[p] === 'tch') break;
      }
      // (a shell's picot: on the edge the stitches' symbols make, level with their crosses)
      if (shellPicot.has(id)) h -= 0.3;
      const [x, y] = F.pos(s, h);
      const [ox, oy] = F.out(x, y, s);
      place(id, x, y, Math.atan2(oy, ox));
    }
    for (const id of travel) placeTravel(id);
    // stitches travelling along a space before the round starts: on that space's chains, before the
    // first stitch of the round worked into it, standing out from them
    for (const id of travelStitches) {
      const nd = graph.nodes[id];
      const a = nd.into[0] as { space: number };
      const run = travelStitches.filter((q) => (graph.nodes[q].into[0] as { space?: number }).space === a.space);
      const i = run.indexOf(id);
      let next = -1;
      for (let q = id + 1; q <= last && next < 0; q++) if (!travelSt.has(q) && itemOf[q - first] >= 0 && items[itemOf[q - first]].kind === 'st') next = q;
      const sT = next >= 0 ? dir * S[next] : Infinity;
      const ch = graph.spaces[a.space].chains.filter((c) => placed[c]);
      const cs = (c: number) => { const v = F.course(X[c], Y[c]); return dir * v; };
      // (course positions unwrapped next to the stitch after them)
      const unwrap = (v: number) => (Number.isFinite(sT) ? v - TAU * Math.round((v - sT) / TAU) : v);
      const before = ch.map((c) => ({ c, v: unwrap(cs(c)) })).filter((q) => q.v < sT - 0.02).sort((p, q) => p.v - q.v);
      const pool = before.length >= run.length ? before : ch.map((c) => ({ c, v: unwrap(cs(c)) })).sort((p, q) => p.v - q.v);
      if (!pool.length) { placeTravel(id); continue; }
      const pick = pool[Math.min(pool.length - 1, Math.floor(((i + 0.5) / run.length) * pool.length))];
      const b = { x: X[pick.c], y: Y[pick.c] };
      const sv = F.course(b.x, b.y);
      const [ox, oy] = F.out(b.x, b.y, sv);
      const h = Math.min(0.9, hOf(nd) * 0.75);
      place(id, b.x + ox * h, b.y + oy * h, Math.atan2(oy, ox));
      legs[id] = [b];
      S[id] = sv;
    }
    // ring joins: on the ring circle between its last and first chain
    for (const id of ringJoins) {
      const nd = graph.nodes[id];
      const a = nd.into[0] as { node: number };
      const sp = loopCloser.has(id) ? graph.spaces[loopCloser.get(id)!] : graph.spaces[chainSpace[a.node]];
      if (sp && midSp[sp.id] && pod.get(sp.id)!.c) {
        // (a ring made on the course: closed at its stem)
        const q = podAt(sp.id, 0, ringR[sp.id]), q2 = podAt(sp.id, 0.01, ringR[sp.id]);
        place(id, q.x, q.y, Math.atan2(q2.y - q.y, q2.x - q.x));
        S[id] = pod.get(sp.id)!.s!;
        continue;
      }
      const r0 = sp ? ringR[sp.id] : DIM.minChainRingR;
      const s = start;
      const [x, y] = F.pos(s, r0);
      place(id, x, y, tangentRot(F, x, y, s, closed));
      S[id] = s;
    }

    // --- chains: arcs between their neighbours
    /** Item `i` (searching in direction `step` past seam items) is a stitch next to an arm. */
    const isArmBase = (i: number, step: 1 | -1): boolean => {
      const at = (j: number) => items[((j % items.length) + items.length) % items.length];
      let j = i;
      while (at(j).kind === 'tchLoose' || at(j).kind === 'join') j += step;
      if (at(j).kind !== 'st') return at(j).kind === 'arm';
      return at(j + step).kind === 'arm' || at(j - step).kind === 'arm';
    };
    const bridges: { ids: number[]; anchored: boolean; pin: Pt }[] = [];
    // (a layer behind whose loops carry petals, or lie free at the edge: drawn as petal loops)
    const loopsOf = items.filter((it) => it.kind === 'ch' && chainSpace[it.rep] >= 0).map((it) => chainSpace[it.rep]);
    const petalRound = behind && circular && loopsOf.length > 0
      && (loopsOf.some((sp) => spaceSt[sp].length >= 3) || (petalTiers > 0 && loopsOf.every((sp) => !kids.spaces[sp].length)));
    if (petalRound) petalTiers++;
    const pureChain = !items.some((it) => it.kind === 'st' || it.kind === 'tch' || it.kind === 'tchLoose' || it.kind === 'leaf' || it.kind === 'pod');
    let i = 0;
    while (i < items.length) {
      if (items[i].kind !== 'ch') { i++; continue; }
      const sp0 = chainSpace[items[i].rep];
      let j = i;
      while (j + 1 < items.length && items[j + 1].kind === 'ch' && chainSpace[items[j + 1].rep] === sp0 && items[j + 1].rep === items[j].rep + 1) j++;
      const runIds = items.slice(i, j + 1).map((it) => it.rep);
      if (pureChain || (central && sp0 < 0)) {
        for (const id of runIds) {
          const [x, y] = F.pos(S[id], prevTop);
          place(id, x, y, tangentRot(F, x, y, S[id], closed));
        }
      } else {
        const P = partAt(runIds[0] - 1, endpoint(runIds[0] - 1, first, last, true), 1);
        const Q = partAt(runIds[runIds.length - 1] + 1, endpoint(runIds[runIds.length - 1] + 1, first, last, false), -1);
        // a pointed round's chains between the arms are valley bridges: drawn pinned out (a V to a pin), not a scallop
        let arc: { pts: { x: number; y: number; rot: number }[]; d: string; apex: number; step?: number; lift?: Pt[] };
        let petal = false;
        let corner = false;
        const grp = cornerOfNode.get(runIds[0]);
        if (isPoly && grp && grp.length === runIds.length && grp[0] === runIds[0] && graph.nodes[grp[0]].type === 'ch' && !graph.nodes[grp[0]].countsAs) {
          // an arc corner of a polygon round (a bare chain arc that turns the corner, corners.ts
          // `guidedArcs`): drawn turning the corner, pinned at the polygon's vertex at the round's top
          const nP = poly!.n, mx = (P.x + Q.x) / 2, my = (P.y + Q.y) / 2;
          const am = Math.atan2(-my, mx);
          const j = Math.round(mod(am - polyPhase, TAU) / (TAU / nP)) % nP;
          const t = polyPhase + (TAU * j) / nP, R = rho / Math.cos(Math.PI / nP);
          const V = { x: R * Math.cos(t), y: -R * Math.sin(t) };
          arc = bridgeArc(P, Q, runIds.length, Infinity, V);
          corner = true;
        } else if (arms.length && circular) {
          // from arm base to arm base: a V to its pin; to / from a valley anchor stitch: a shallow arc
          const anchored = !isArmBase(i - 1, -1) || !isArmBase(j + 1, 1);
          arc = bridgeArc(P, Q, runIds.length, anchored ? 0.12 : 0.4);
          bridges.push({ ids: runIds, anchored, pin: (arc as ReturnType<typeof bridgeArc>).pin });
        } else if (behind && circular && sp0 >= 0 && (spaceSt[sp0].length >= 3 || !kids.spaces[sp0].length) && petalRound && graph.spaces[sp0].chains.length === runIds.length) {
          // a loop of a layer behind that a later round fills with a petal (a fan, a shell, a tier
          // of an Irish rose): it rises behind the front layer and runs round just outside it,
          // concentric, so the petal worked on it stands as a scallop beyond the petals in front
          arc = petalArc(P, Q, runIds.length, frontOuter + 0.3, dir);
          petal = true;
        } else if (!radial && j === items.length - 1 && sp0 >= 0 && spaceSt[sp0].length >= 3 && graph.spaces[sp0].chains.length === runIds.length) {
          // a loop of chains made at the end of a row for the next row to fill — a crosswise edging's
          // "dc in next 4 sts, ch 5" carrying the fan of the row after: it runs on beyond the row's end,
          // along the row, so the fan stands off the side of the band instead of on top of it
          const pitch = DIM.chainPitch, n = runIds.length;
          const pts = runIds.map((_, q) => ({ x: P.x + dir * (q + 1.5) * pitch, y: P.y + 0.15, rot: 0 }));
          const e = pts[n - 1];
          arc = { pts, d: `M${P.x.toFixed(3)} ${(P.y + 0.15).toFixed(3)}L${(e.x + dir * 0.3).toFixed(3)} ${e.y.toFixed(3)}`, apex: F.height(P.x, P.y), step: pitch };
        } else {
          arc = chainArc(F, closed, P, Q, runIds.length, S[runIds[0]], dir, behind && circular ? frontTop + 0.5 : undefined);
          // (between rings made on the course: a ring joined to the one before leans over the chain
          // between them — that chain dips the other way, under the join, clear of the ring's covering)
          if (podItems.length && circular && !behind) {
            const near: Pt[] = [];
            for (const mem of podMembers.values()) for (const q of mem) if (placed[q] && q !== runIds[0] - 1 && q !== runIds[runIds.length - 1] + 1) near.push({ x: X[q], y: Y[q] });
            const clear = (pts: Pt[]) => pts.reduce((m, p) => Math.min(m, ...near.map((q) => Math.hypot(p.x - q.x, p.y - q.y))), Infinity);
            const c0 = clear(arc.pts);
            if (c0 < 0.35) {
              const mx = (P.x + Q.x) / 2, my = (P.y + Q.y) / 2, [ox, oy] = F.out(mx, my, S[runIds[0]]);
              let best = c0;
              for (const bow of [0, 0.4, 0.7, 1, 1.4]) {
                const alt = chainArc(F, closed, P, Q, runIds.length, S[runIds[0]], dir, undefined, { x: -ox, y: -oy }, bow);
                const cl = clear(alt.pts);
                if (cl > best + 0.05) { arc = alt; best = cl; }
                if (best >= 0.35) break;
              }
            }
          }
        }
        // chains closer than their length: smaller ovals, so they do not overlap
        let shrink = arc.step !== undefined ? Math.max(0.6, Math.min(1, arc.step / (2 * SYM_CH_RX + 0.06))) : 1;
        // (a corner arc turns at the vertex: the ovals either side of it point at each other, tip to
        // tip, closer than the step along the arc — a granny's corner ch-2 drawn touching)
        if (corner || (isPoly && turnsSharply(arc.pts))) shrink = Math.min(shrink, ovalsGap(arc.pts));
        // (rows: the gentle bow of a chain no longer than its gap is drawing only — the chain lies
        // along the row's top, and what is worked into it stands there, issue C-rows-bow)
        const lifted = !radial && !OF && arc.lift ? arc.lift : null;
        runIds.forEach((id, q) => {
          const c = arc.pts[q];
          place(id, c.x, c.y, c.rot); if (shrink < 1) gScale[id] = shrink;
          if (lifted) { LX[id] = lifted[q].x; LY[id] = lifted[q].y; }
          // (a petal's loop: the petal stands on it, square to it, outward)
          if (petal) { const l = Math.hypot(c.x, c.y) || 1; NX[id] = c.x / l; NY[id] = c.y / l; }
        });
        if (sp0 >= 0) spacesOut.push({ id: sp0, round: k, kind: 'chsp', d: arc.d, apex: arc.apex });
      }
      i = j + 1;
    }
    // a join into a stitch laid out off the course (on a leaf, on an outline): between that stitch
    // and the last thing worked before the join
    for (const it of items) {
      if (it.kind !== 'join') continue;
      const a0 = graph.nodes[it.rep].into[0];
      const t = a0 && 'node' in a0 ? a0.node : -1;
      const p = it.rep - 1;
      // (into a picot of what covers a ring or loop made in the round: on that picot, as a travelling sl st)
      if (t >= first && t <= last && podOf[t - first] >= 0 && placed[t]) {
        const q = legPoint(graph.nodes[it.rep], 0, S[it.rep]);
        if (q) { place(it.rep, q.x, q.y, tangentRot(F, q.x, q.y, S[it.rep], closed)); continue; }
      }
      if (t < first || t > last || !(grpAt[t - first] >= 0 || offC[t - first]) || p < first || !placed[p] || p === t) continue;
      const x = (X[p] + X[t]) / 2, y = (Y[p] + Y[t]) / 2;
      place(it.rep, x, y, tangentRot(F, x, y, S[it.rep], closed));
    }

    function endpoint(id: number, a: number, b: number, before: boolean): Pt {
      if (id >= a && id <= b && placed[id]) {
        const nd = graph.nodes[id];
        // (chains made after covering a ring on its stitch leave from the ring's foot, where the
        // covering ends, not from the top of its last stitch)
        const pq = podOf[id - a];
        if (before && pq >= 0 && pod.get(pq)?.c && !pod.get(pq)!.arch && graph.spaces[pq].chains[0] - 1 >= a && podItems.some((it) => it.on >= 0 && chainSpace[it.c1] === pq)) {
          return podAt(pq, TAU - (pod.get(pq)!.gap ?? POD_GAP), ringR[pq]);
        }
        // a join sits between the last and first stitch: the arc runs on to the stitch joined into
        if (role[id] === 'join' && !before) {
          const a0 = nd.into[0];
          if (a0 && 'node' in a0 && placed[a0.node]) return { x: TX[a0.node], y: TY[a0.node] };
        }
        if (nd.type === 'picot') return { x: X[id], y: Y[id] };
        return { x: TX[id], y: TY[id] };
      }
      // a round that opens with a chain loop and is joined at the loop's base (notation.md 3.5):
      // the first loop runs from the round's last course symbol across the seam, as its siblings
      // run from the stitch before them (the end of the round wraps to its start, as below)
      if (before && id === a - 1) {
        const j = graph.nodes[b], a0 = j?.type === 'slst' ? j.into[0] : undefined;
        if (a0 && 'node' in a0 && a0.node === id) {
          // (the round ends with a loop of its own into that join, "ch 4, sl st in next st": both
          // loops meet at the join's sl st, where the round started)
          if (b - 1 >= a && graph.nodes[b - 1].type === 'ch' && placed[b]) return { x: TX[b], y: TY[b] };
          for (let q = items.length - 1; q >= 0; q--) {
            const it = items[q];
            if (placed[it.rep] && it.kind !== 'ch' && it.kind !== 'join' && it.kind !== 'tchLoose') return { x: TX[it.rep], y: TY[it.rep] };
          }
        }
      }
      if (!before && closed) {
        // end of the round: wrap to the round's first course symbol
        // (not a row: a row that ends with chains ends there, it does not run back to its start)
        for (const it of items) if (placed[it.rep] && it.kind !== 'ch') return { x: TX[it.rep], y: TY[it.rep] };
      }
      const s = before ? S[a] : S[b];
      const [x, y] = F.pos(s, rho);
      return { x, y };
    }

    // --- round summary
    let rs = 0, rc = 0, rOuter = 0;
    for (const it of items) if (it.kind === 'st' || it.kind === 'tch') { rs += H[it.rep]; rc++; }
    for (const id of ids) if (placed[id]) rOuter = Math.max(rOuter, H[id] + (kind[id] === 'picot' ? 0.5 * gScale[id] * (gScale[id] > 1 ? 1.4 : 1) : 0.2));
    for (const sp of spacesOut) if (sp.round === k) rOuter = Math.max(rOuter, sp.apex);
    let rMean = rc ? rs / rc : (ids.filter((id) => placed[id]).reduce((a, id) => a + H[id], 0) / Math.max(1, ids.filter((id) => placed[id]).length)) || rho;
    // (rings made on the course stand beyond it: the round reaches to their tops)
    if (podItems.length) {
      let pt = 0;
      for (const it of podItems) {
        const sp = chainSpace[it.c1], P = pod.get(sp)!;
        const cov = (podMembers.get(sp) ?? []).length ? P.hc * (P.scale ?? 1) : 0;
        pt += F.height(P.c!.x, P.c!.y) + ringR[sp] + cov;
      }
      rMean = Math.max(rMean, pt / podItems.length);
    }
    // (a layer behind has no band of its own; the round after it starts where the front layer ends)
    const prevOut = roundsOut.length ? roundsOut[roundsOut.length - 1] : undefined;
    const r0band = isBorder && k === borderStart ? 0 : afterPointed || behind ? rMean : prevOut?.behind ? Math.max(frontTop, prevOut.r) : prevOut ? prevOut.r : 0;
    if (behind) for (const id of ids) behindOf[id] = 1;
    // label just before the first course symbol, half-way up the round
    let labelAt: Pt;
    if (closed) {
      const mid = Math.max(0.45, ((behind ? anchorTop : prevTop) + rMean) / 2);
      const [x, y] = F.pos(s0 - dir * lenC(0.62, Math.max(mid, 0.5)), mid);
      labelAt = { x, y };
    } else {
      const [x, y] = F.pos(s0 - dir * 0.9, (prevTop + rMean) / 2);
      labelAt = { x, y };
    }
    const b = emptyB();
    for (const id of ids) if (placed[id]) { growPt(b, X[id], Y[id], 0.45); growPt(b, TX[id], TY[id], 0.45); if (kind[id] === 'picot') { const [ox, oy] = [Math.cos(ROT[id]), Math.sin(ROT[id])]; const e = 0.5 * gScale[id] * (gScale[id] > 1 ? 1.4 : 1); growPt(b, X[id] + ox * e, Y[id] + oy * e, 0.2); } }
    growPt(b, labelAt.x, labelAt.y, 0.4);
    roundsOut.push({
      index: k, label: R.label, short: shortLabel(R.label), kind: R.kind, r: rMean, r0: r0band, rOuter: Math.max(rOuter, rMean),
      dir, joined: !!R.joined, labelAt, first, last, bounds: b, flat: fl, s0,
      ...(continuous ? { continuous: true } : {}),
      ...(OF ? { frame: OF.spec } : {}),
      ...(isBorder ? { border: true } : {}),
      ...(armsOut.length ? { pointed: true, outline: outlineOf(ids, rMean), arms: armsOut, hull: hullOf(armsOut, bridges, dir) } : {}),
      // (worked round the leaves of a pointed round, or on its outline: its band is that outline)
      // (worked round leaves or points: judged by blocking with them; a tier of petals on loops behind
      // keeps its band and flatness check)
      ...(!armsOut.length && (groups.length || (outlined && armsSeen)) ? { pointed: true, outline: outlineOf(ids, rMean) } : {}),
      ...(behind ? { behind: true } : {}),
    });
    // (started by a round seated on loops the model raises; carried on while each round is worked
    // into the one before; a round that is not a plain circle round, or has no flatness radius, ends it)
    {
      const fl = flat?.rounds[k], pr = k > 0 ? flat?.rounds[k - 1] : undefined;
      const rise = pr && pr.class !== 'n/a' ? Math.max(0, pr.r - pr.rho) : 0;
      const plain = radial && !behind && !isPoly && !isRect && !OF && !arms.length && !afterPointed && !podItems.length && !!fl && fl.class !== 'n/a' && fl.shape !== 'border';
      const starts = seatedRounds.has(k) && rise > 0;
      const goesOn = flatLag > 0 && onRoundBefore(k);
      flatLag = plain && (starts || goesOn) ? Math.max(0, fl!.rho / unit - rMean) : 0;
    }
    prevTop = rMean;
    // (the work was not turned for a reversed round: the round after it goes on the way the work faces)
    prevDir = reversed && !R.turned ? (-dir as 1 | -1) : dir;
    lastWorked = k;
    if (!behind) { frontTop = Math.max(frontTop, rMean); frontOuter = Math.max(frontOuter, rOuter, rMean); }
  }

  // a body in rows with a border: the row numbers go in the margin outside the border (left / right
  // as the rows start), border rounds are numbered "R1", "R2"… at their start
  if (borderStart > 0 && rect) {
    const xs = rect.core.map((p) => p.x);
    const xL = Math.min(...xs), xR = Math.max(...xs);
    let out = 0;
    for (const r of roundsOut) if (r.border && r.first >= 0) out = Math.max(out, r.rOuter);
    // border rounds: their numbers in a line across the bands, square to the side the first border
    // round starts on, on the straight part of the side (not fanned into the corner)
    const yT = Math.min(...rect.core.map((p) => p.y)), yB = Math.max(...rect.core.map((p) => p.y));
    const B1 = roundsOut.find((r) => r.border && r.first >= 0);
    if (B1) {
      const c0 = graph.rounds[B1.index];
      const cs: number[] = [];
      for (let id = c0.first; id <= c0.last && cs.length < 2; id++) if (course[id] && kind[id] === 'stitch') cs.push(id);
      if (cs.length) {
        const p = { x: TX[cs[0]], y: TY[cs[0]] };
        const q = cs[1] !== undefined ? { x: TX[cs[1]], y: TY[cs[1]] } : p;
        // the side it stands on: the one it is furthest out from
        const out4 = [yT - p.y, p.x - xR, p.y - yB, xL - p.x]; // top, right, bottom, left
        const side = out4.indexOf(Math.max(...out4));
        const vertical = side === 1 || side === 3;
        const lo = vertical ? yT : xL, hi = vertical ? yB : xR;
        const along = vertical ? p.y : p.x;
        const step = vertical ? q.y - p.y : q.x - p.x;
        const t = Math.min(hi - 1.1, Math.max(lo + 1.1, along - Math.sign(step || 1) * 0.65));
        const nx = side === 1 ? 1 : side === 3 ? -1 : 0, ny = side === 0 ? -1 : side === 2 ? 1 : 0;
        const bx = side === 1 ? xR : side === 3 ? xL : t, by = side === 0 ? yT : side === 2 ? yB : t;
        if (hi - lo > 2.2) {
          for (const r of roundsOut) {
            if (!r.border || r.first < 0) continue;
            const h = (Math.max(0, r.r0) + r.r) / 2;
            r.labelAt = { x: bx + nx * h, y: by + ny * h };
            growPt(r.bounds, r.labelAt.x, r.labelAt.y, 0.4);
          }
        }
      }
    }
    for (const r of roundsOut) {
      if (r.first < 0) continue;
      if (r.border) { r.short = `R${r.short}`; continue; }
      const left = r.labelAt.x < (xL + xR) / 2;
      r.labelAt = { x: left ? xL - out - 0.8 : xR + out + 0.8, y: r.labelAt.y };
      growPt(r.bounds, r.labelAt.x, r.labelAt.y, 0.4);
    }
  }

  // stacked tiers: only the outermost pointed round is pinned out to its outline (the tiers behind
  // it are moved off their spokes; their outlines would only cross it)
  if (stackedRounds.size) {
    let lastPointed = -1;
    for (const r of roundsOut) if (r.pointed && r.arms) lastPointed = r.index;
    for (const k of stackedRounds) if (k !== lastPointed && roundsOut[k]?.hull) roundsOut[k].hull = [];
  }

  // unplaced nodes (should not happen for valid graphs): park them at the centre
  for (let id = 0; id < N; id++) if (!placed[id]) place(id, 0, 0, 0);

  // a border round's stitches next to its corners reach back to row ends spread for the turn: their
  // legs drawn no longer than 1.15 × the round's usual length for that stitch (pointing at the anchor)
  for (const R of roundsOut) {
    if (!R.border || R.first < 0) continue;
    const byType = new Map<string, number[]>();
    for (let id = R.first; id <= R.last; id++) {
      if (kind[id] !== 'stitch' || legs[id].length !== 1) continue;
      const t = graph.nodes[id].type;
      const l = Math.hypot(X[id] - legs[id][0].x, Y[id] - legs[id][0].y);
      const a = byType.get(t); if (a) a.push(l); else byType.set(t, [l]);
    }
    const medOf = new Map<string, number>();
    for (const [t, a] of byType) if (a.length >= 6) medOf.set(t, a.sort((u, v) => u - v)[a.length >> 1]);
    for (let id = R.first; id <= R.last; id++) {
      if (kind[id] !== 'stitch' || legs[id].length !== 1) continue;
      const med = medOf.get(graph.nodes[id].type);
      if (med === undefined) continue;
      const p = legs[id][0], l = Math.hypot(X[id] - p.x, Y[id] - p.y), cap = 1.15 * med;
      if (l > cap && l > 1e-9) legs[id] = [{ x: X[id] + ((p.x - X[id]) * cap) / l, y: Y[id] + ((p.y - Y[id]) * cap) / l }];
    }
  }

  /** A stitch worked into one a short row left (notation.md 3.15): two rows down, but not a spike. */
  const heldSt = (nd: Node) => nd.into.length > 0 && nd.into.every((a) => 'node' in a && graph.rounds[nd.round]?.kind === 'row'
    && graph.nodes[a.node].round < nd.round - 1 && graph.rounds[graph.nodes[a.node].round + 1]?.short === true);
  const nodes: ChartNode[] = graph.nodes.map((nd, id) => {
    const k = kind[id];
    let cx = X[id], cy = Y[id];
    if (k === 'stitch') {
      const L = legs[id];
      const mx = L.length ? L.reduce((a, p) => a + p.x, 0) / L.length : X[id];
      const my = L.length ? L.reduce((a, p) => a + p.y, 0) / L.length : Y[id];
      const len = Math.hypot(X[id] - mx, Y[id] - my);
      const back = Math.min(0.4, len / 2);
      cx = X[id] - Math.cos(ROT[id]) * back; cy = Y[id] - Math.sin(ROT[id]) * back;
    } else if (k === 'picot') {
      const rl = picotRadius(nd) * gScale[id] * (gScale[id] > 1 ? 1.25 : 1);
      cx = X[id] + Math.cos(ROT[id]) * rl; cy = Y[id] + Math.sin(ROT[id]) * rl;
    }
    const out: ChartNode = {
      id, round: nd.round, kind: k, type: nd.type, symbol: spikeOf[id] ? spikeSymbol(symbolOf(nd), heldSt(nd)) : symbolOf(asMade.nodes[id]), x: X[id], y: Y[id], rot: ROT[id],
      legs: k === 'stitch' || (k === 'tch' && nd.countsAs) ? legs[id] : [], cx, cy, s: S[id], course: !!course[id], r: H[id],
    };
    if (role[id]) out.role = role[id];
    if (fan[id]) out.fan = true;
    if (incRow[id]) out.incRow = true;
    if (spikeOf[id]) out.spike = true;
    if (behindOf[id]) out.behind = true;
    if (nd.over) out.over = nd.over;
    if (armRole[id]) out.arm = armRole[id];
    if (gScale[id] !== 1) out.scale = gScale[id];
    // (a knot stitch: its loop drawn out to its length — "knot st (10 mm)" — or two chains' length)
    if (nd.tag === 'knot') out.len = knotLen(nd);
    return out;
  });

  // (rows: a run of knot stitches between two stitches — "sc, 2 knot sts, sk 3 sts, sc" — is drawn
  // as an arch from the one to the other, each knot its own length along it: the loops stand up
  // off the row as worked, not laid end to end, which pushed the row out far beyond the one below)
  const arched = new Set<number>();
  if (!radial) {
    for (let id = 0; id < nodes.length; id++) {
      if (nodes[id]?.len === undefined || nodes[id - 1]?.len !== undefined) continue;
      let e = id;
      while (nodes[e + 1]?.len !== undefined && nodes[e + 1].round === nodes[id].round) e++;
      const A = nodes[id - 1], B = nodes[e + 1];
      if (!A || !B || A.round !== nodes[id].round || B.round !== nodes[id].round) continue;
      const run = nodes.slice(id, e + 1);
      const cx = B.x - A.x, cy = B.y - A.y, c = Math.hypot(cx, cy);
      if (c < 1e-6) continue;
      // (no more than a half circle: the arches side by side, not overlapping — longer loops drawn
      // shorter to fit)
      let S = run.reduce((a, n) => a + n.len!, 0) + 0.3;
      if (S <= 1.05 * c) continue;
      const Smax = (Math.PI / 2) * c * 0.98;
      if (S > Smax) { const f = (Smax - 0.3) / (S - 0.3); for (const n of run) n.len = Math.max(0.5, n.len! * f); S = run.reduce((a, n) => a + n.len!, 0) + 0.3; }
      if (S <= 1.05 * c) continue;
      // the arc: S = 2Rθ, c = 2R sin θ
      let lo = 1e-4, hi = Math.PI - 1e-4;
      for (let it = 0; it < 60; it++) { const m = (lo + hi) / 2; if (Math.sin(m) / m > c / S) lo = m; else hi = m; }
      const th = (lo + hi) / 2, R = c / (2 * Math.sin(th));
      // (bulging up, away from the row below)
      let nx = -cy / c, ny = cx / c;
      if (ny > 0) { nx = -nx; ny = -ny; }
      const mx = (A.x + B.x) / 2, my = (A.y + B.y) / 2, off = R * Math.cos(th);
      const ox = mx - nx * off, oy = my - ny * off;
      const a0 = Math.atan2(A.y - oy, A.x - ox), a1 = Math.atan2(B.y - oy, B.x - ox);
      let da = a1 - a0;
      // (the way round through the bulge)
      const am = Math.atan2(my + ny * (R - off) - oy, mx + nx * (R - off) - ox);
      const between = (a: number) => { let d = a - a0; while (d < -Math.PI) d += TAU; while (d > Math.PI) d -= TAU; return d; };
      const dm = between(am);
      if (Math.sign(dm) !== Math.sign(da) || Math.abs(da) < Math.abs(dm)) da = da > 0 ? da - TAU : da + TAU;
      let acc = 0.15;
      const P = (f: number) => { const a = a0 + da * f; return { x: ox + R * Math.cos(a), y: oy + R * Math.sin(a) }; };
      for (const n of run) {
        // (each loop the chord of its stretch of the arch: end to end, the arch a polygon)
        const p0 = P(acc / S), p1 = P((acc + n.len!) / S);
        acc += n.len!;
        n.x = n.cx = (p0.x + p1.x) / 2; n.y = n.cy = (p0.y + p1.y) / 2;
        n.rot = Math.atan2(p1.y - p0.y, p1.x - p0.x);
        n.len = Math.max(0.5, Math.hypot(p1.x - p0.x, p1.y - p0.y));
        arched.add(n.id);
      }
    }
  }
  // (a knot's loop no longer than the room to the stitches beside it: two knots side by side, as
  // long as they were drawn out, end to end rather than one over the other)
  for (const n of nodes) {
    if (n.len === undefined || arched.has(n.id)) continue;
    let room = Infinity;
    for (const j of [n.id - 1, n.id + 1]) {
      const q = nodes[j];
      if (!q || q.round !== n.round) continue;
      const d = Math.hypot(q.x - n.x, q.y - n.y);
      // (another chain or knot shares the room; a stitch's top keeps its symbol's half width; a sl st's dot next to nothing)
      room = Math.min(room, q.kind === 'chain' ? d : 2 * (d - (q.kind === 'slst' ? 0.08 : 0.25)));
    }
    if (Number.isFinite(room)) n.len = Math.max(0.5, Math.min(n.len, 0.95 * room));
  }
  const bounds = emptyB();
  for (const r of roundsOut) if (r.first >= 0) unionB(bounds, r.bounds);
  if (firstRing) growPt(bounds, 0, 0, ringR[firstRing.id] + 0.3);
  if (!Number.isFinite(bounds.minX)) Object.assign(bounds, { minX: -1, minY: -1, maxX: 1, maxY: 1 });

  const shape: ChartLayout['shape'] = poly ? { kind: 'polygon', n: poly.n, from: poly.from }
    : stadium ? { kind: 'stadium', from: 1 }
    : borderStart > 0 && rect ? { kind: 'border', from: borderStart, rect: rect.core } : undefined;
  const out: ChartLayout = {
    mode, unit, nodes, spaces: spacesOut, rounds: roundsOut,
    ...(shape ? { shape } : {}),
    ring: firstRing ? {
      kind: firstRing.chains.length ? 'chain' : firstRing.padding ? 'padding' : 'magic', r: ringR[firstRing.id], space: firstRing.id,
      ...(firstRing.padding && firstRing.wraps ? { wraps: firstRing.wraps } : {}),
    } : undefined,
    bounds,
  };
  // rows with increases and decreases stacked in the same columns (ripple / chevron): the rows
  // are drawn as the zigzags they make
  if (!radial && shapes) {
    // corner-to-corner tiles: a grid of tiles on the diagonal (c2c.ts)
    if (c2cPlan) { applyC2C(out, graph, c2cPlan, c2cPlaced ?? undefined); return out; }
    const w = rowWave(graph, out, borderStart > 0 ? borderStart : graph.rounds.length);
    if (w) applyWave(out, w);
    // a row worked round a fan's stitches: wrapped round the fan (wrapRows.ts)
    const wr = safe(() => wrapRowsOf(graph, out), []);
    if (wr.length) applyWrapRows(out, graph, wr, hOf);
    const side = sideRowsOf(graph);
    if (side.length) applySideRows(out, graph, side, hOf);
    // a mitred frame worked lengthwise: turned round its rectangle, the corners opened out
    else { const M = safe(() => mitreFrameOf(graph, out), null); if (M) applyMitre(out, M, graph); }
  }
  // a piece of lobes (chain loops from the ring, each covered on both sides): each loop drawn as a
  // lobe, later rounds along their outline (lobes.ts; issue C-vine-leaf)
  if (radial && shapes) {
    const lp = safe(() => planLobes(graph), null);
    if (lp) safe(() => applyLobes(out, graph, lp, hOf, pitch), undefined);
  }
  // a closed 3-D piece (a stuffed ball): its closing half seen from the closing end (closing.ts)
  if (radial && shapes) {
    const cp = safe(() => planClosing(graph), null);
    if (cp) applyClosing(out, graph, cp);
  }
  seatClones(out.nodes, asMade);
  return out;
}

/* ------------------------------------------------------------------ ripple rows (wave) */

/** z(x) of a wave (piecewise linear, constant beyond its ends): how far the rows rise at x. */
export function waveZ(w: { x: number[]; z: number[] }, x: number): number {
  const X = w.x, Z = w.z, m = X.length;
  if (!m) return 0;
  if (x <= X[0]) return Z[0];
  if (x >= X[m - 1]) return Z[m - 1];
  let lo = 0, hi = m - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (X[mid] <= x) lo = mid; else hi = mid; }
  const t = (x - X[lo]) / (X[hi] - X[lo] || 1);
  return Z[lo] + (Z[hi] - Z[lo]) * t;
}
function waveSlope(w: { x: number[]; z: number[] }, x: number): number {
  const X = w.x, Z = w.z, m = X.length;
  if (m < 2 || x <= X[0] || x >= X[m - 1]) return 0;
  let lo = 0, hi = m - 1;
  while (hi - lo > 1) { const mid = (lo + hi) >> 1; if (X[mid] <= x) lo = mid; else hi = mid; }
  return (Z[hi] - Z[lo]) / (X[hi] - X[lo] || 1);
}

/**
 * The wave of a ripple (chevron) body worked in rows: increases (several stitches in one place) and
 * decreases (a stitch whose legs go into several places) in the same columns row after row, away
 * from the row ends. Peaks stand over the increases, valleys under the decreases; the slope is the
 * one at which a row's top edge round a peak is longer than its base by the stitches the increase
 * adds (2·h·tan θ = extra stitches × column width). Null when the rows are not a ripple.
 */
function rowWave(g: Graph, L: ChartLayout, endRow: number): { x: number[]; z: number[] } | null {
  type Ext = { x: number; sign: 1 | -1; extra: number };
  const perRow: Ext[][] = [];
  const steps: number[] = [];
  const pitches: number[] = [];
  let xMin = Infinity, xMax = -Infinity;
  for (let k = 1; k < endRow; k++) {
    const R = g.rounds[k], CR = L.rounds[k];
    if (!R || R.kind !== 'row' || R.first < 0 || !CR) continue;
    const prev = L.rounds[k - 1];
    if (prev && prev.first >= 0) steps.push(CR.r - prev.r);
    const byAnchor = new Map<string, number[]>();
    const sts: number[] = [];
    for (let id = R.first; id <= R.last; id++) {
      const n = g.nodes[id], m = L.nodes[id];
      if (m.kind !== 'stitch' || !n.into.length) continue;
      sts.push(id);
      xMin = Math.min(xMin, m.x); xMax = Math.max(xMax, m.x);
      const a = n.into[0];
      const key = anchorKey(a);
      if (n.into.length === 1) { let l = byAnchor.get(key); if (!l) byAnchor.set(key, (l = [])); l.push(id); }
    }
    if (sts.length < 8) return null;
    sts.sort((a, b) => L.nodes[a].x - L.nodes[b].x);
    for (let i = 1; i < sts.length; i++) pitches.push(L.nodes[sts[i]].x - L.nodes[sts[i - 1]].x);
    const x0 = L.nodes[sts[0]].x, x1 = L.nodes[sts[sts.length - 1]].x;
    const ext: Ext[] = [];
    const inside = (x: number) => x > x0 + 1.2 && x < x1 - 1.2;
    for (const ids of byAnchor.values()) {
      if (ids.length < 2) continue;
      const x = ids.reduce((a, id) => a + L.nodes[id].x, 0) / ids.length;
      if (inside(x)) ext.push({ x, sign: 1, extra: ids.length - 1 });
    }
    for (const id of sts) {
      const n = g.nodes[id];
      if (n.into.length < 2) continue;
      const keys = new Set(n.into.map(anchorKey));
      if (keys.size < 2) continue;
      if (inside(L.nodes[id].x)) ext.push({ x: L.nodes[id].x, sign: -1, extra: keys.size - 1 });
    }
    perRow.push(ext.sort((a, b) => a.x - b.x));
  }
  if (perRow.length < 2 || !steps.length) return null;
  const ref = perRow.find((e) => e.length >= 2);
  if (!ref) return null;
  // the same peaks and valleys, alternating, in every row (a column apart at most)
  const tol = 0.9;
  for (const e of perRow) {
    if (e.length !== ref.length) return null;
    for (let i = 0; i < e.length; i++) if (e[i].sign !== ref[i].sign || Math.abs(e[i].x - ref[i].x) > tol) return null;
  }
  for (let i = 1; i < ref.length; i++) if (ref[i].sign === ref[i - 1].sign) return null;
  const xs = ref.map((_, i) => perRow.reduce((a, e) => a + e[i].x, 0) / perRow.length);
  const extra = ref.reduce((a, e) => a + e.extra, 0) / ref.length;
  pitches.sort((a, b) => a - b);
  const pitch = pitches[pitches.length >> 1];
  steps.sort((a, b) => a - b);
  const h = Math.max(0.5, steps[steps.length >> 1]);
  const slope = Math.min(1, (extra * pitch) / (2 * h));
  // z along the extrema, on to the row ends at the same slope (a half peak / valley at each end);
  // level beyond the end columns (row ends, turning chains, a border's sides)
  const X = [xMin, ...xs, xMax];
  const sg = [-ref[0].sign, ...ref.map((e) => e.sign), -ref[ref.length - 1].sign];
  const Z = [0];
  for (let i = 1; i < X.length; i++) Z.push(Z[i - 1] + (sg[i] > 0 ? 1 : -1) * slope * (X[i] - X[i - 1]));
  const zMid = (Math.max(...Z) + Math.min(...Z)) / 2;
  return { x: X.map(r3n), z: Z.map((z) => r3n(z - zMid)) };
}
const r3n = (v: number) => Math.round(v * 1000) / 1000;

/** Shear a rows layout by its wave: every point moves up by z(x); directions follow (the rows' zigzags). */
function applyWave(L: ChartLayout, w: { x: number[]; z: number[] }) {
  const Y = (x: number, y: number) => y - waveZ(w, x);
  for (const m of L.nodes) {
    const k = waveSlope(w, m.x);
    m.rot = Math.atan2(Math.sin(m.rot) - k * Math.cos(m.rot), Math.cos(m.rot));
    m.y = Y(m.x, m.y); m.cy = Y(m.cx, m.cy);
    m.legs = m.legs.map((p) => ({ x: p.x, y: Y(p.x, p.y) }));
  }
  for (const sp of L.spaces) sp.d = mapPathPoints(sp.d, (x, y) => ({ x, y: r3n(Y(x, y)) }));
  const zMax = Math.max(...w.z), zMin = Math.min(...w.z);
  const grow = (b: Bounds) => { b.minY -= zMax; b.maxY -= zMin; };
  for (const r of L.rounds) {
    r.labelAt = { x: r.labelAt.x, y: Y(r.labelAt.x, r.labelAt.y) };
    if (r.first >= 0) grow(r.bounds);
    if (r.frame) r.frame = { ...r.frame, wave: w };
  }
  grow(L.bounds);
  L.wave = w;
}

/**
 * Move every point of an SVG path by `map`, command by command: relative commands are made
 * absolute first, H / V become L (a moved point need not keep its x or y), and an arc keeps its
 * radii, rotation and flags — only its end point moves. (A pattern matching every pair of numbers
 * took an arc's radii and flags for points, and missed exponents such as 1e+21.)
 */
export function mapPathPoints(d: string, map: (x: number, y: number) => Pt): string {
  const tok = d.match(/[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?/g) ?? [];
  const ARGS: Record<string, number> = { M: 2, L: 2, H: 1, V: 1, C: 6, S: 4, Q: 4, T: 2, A: 7, Z: 0 };
  const fmt = (v: number) => String(Math.round(v * 1000) / 1000);
  const pt = (x: number, y: number) => { const p = map(x, y); return `${fmt(p.x)} ${fmt(p.y)}`; };
  let out = '', i = 0, cmd = '', cx = 0, cy = 0, sx = 0, sy = 0;
  while (i < tok.length) {
    if (/^[A-Za-z]$/.test(tok[i])) cmd = tok[i++];
    else if (!cmd) { i++; continue; }
    const C = cmd.toUpperCase(), rel = cmd !== C;
    if (C === 'Z') { out += 'Z'; cx = sx; cy = sy; continue; }
    const n = ARGS[C];
    if (n === undefined || i + n > tok.length) break;
    const a = tok.slice(i, i + n).map(Number);
    i += n;
    const ox = rel ? cx : 0, oy = rel ? cy : 0;
    if (C === 'H' || C === 'V') {
      const x = C === 'H' ? a[0] + ox : cx, y = C === 'V' ? a[0] + oy : cy;
      out += `L${pt(x, y)}`; cx = x; cy = y;
    } else if (C === 'A') {
      const x = a[5] + ox, y = a[6] + oy;
      out += `A${fmt(a[0])} ${fmt(a[1])} ${fmt(a[2])} ${a[3] ? 1 : 0} ${a[4] ? 1 : 0} ${pt(x, y)}`; cx = x; cy = y;
    } else {
      const ps: string[] = [];
      for (let j = 0; j < n; j += 2) ps.push(pt(a[j] + ox, a[j + 1] + oy));
      out += `${C}${ps.join(' ')}`;
      cx = a[n - 2] + ox; cy = a[n - 1] + oy;
      if (C === 'M') { sx = cx; sy = cy; cmd = rel ? 'l' : 'L'; }
    }
  }
  return out;
}

export function picotRadius(n: Node): number {
  return 0.15 * Math.sqrt((n.chains ?? 3) / 3);
}

function tangentRot(F: Frame, x: number, y: number, s: number, radial: boolean): number {
  if (!radial) return 0;
  const [ox, oy] = F.out(x, y, s);
  return Math.atan2(oy, ox) + Math.PI / 2;
}

/** Make solved course positions exactly n-fold: each position becomes the mean of its n copies (one turn / n apart). */
function symmetrize(items: Item[], sol: Float64Array, n: number) {
  const m = items.length, P = m / n;
  const sig = (it: Item) => (it.kind === 'tch' ? 'st' : it.kind);
  for (let i = 0; i < m - P; i++) if (sig(items[i]) !== sig(items[i + P])) return;
  const step = TAU / n;
  // only when the round already is nearly n-fold (a pure seam effect)
  for (let j = 0; j < P; j++) {
    let mean = 0;
    for (let q = 0; q < n; q++) mean += sol[j + q * P] - q * step;
    mean /= n;
    for (let q = 0; q < n; q++) if (Math.abs(sol[j + q * P] - q * step - mean) > step / 2) return;
  }
  for (let j = 0; j < P; j++) {
    let mean = 0;
    for (let q = 0; q < n; q++) mean += sol[j + q * P] - q * step;
    mean /= n;
    for (let q = 0; q < n; q++) sol[j + q * P] = mean + q * step;
  }
}

function circMean(a: number[]): number {
  if (a.length === 1) return a[0];
  // mean around the first angle (legs of one stitch are close together)
  const ref = a[0];
  let s = 0;
  for (const x of a) s += ref + (mod(x - ref + Math.PI, TAU) - Math.PI);
  return s / a.length;
}

function shortLabel(label: string): string {
  const m = /(\d+)\s*$/.exec(label);
  if (m) return m[1];
  if (/^found/i.test(label)) return 'F';
  return label.slice(0, 3);
}

/**
 * Arc from P to Q holding `n` chains: a cubic Bézier that bulges outward (away from the centre /
 * upward) at the chord's midpoint until it is long enough for the chains (L = n·pitch + 2·pad).
 * Bulging along the outward direction rather than the chord normal keeps the two loops on either
 * side of a stitch sitting in a valley from crossing. Returns chain centres + tangent angles.
 */
function chainArc(F: Frame, radial: boolean, P: Pt, Q: Pt, n: number, sHint: number, _dir: number, reach?: number, outDir?: Pt, minBow = 0) {
  const L = n * DIM.chainPitch + 2 * DIM.chainEndPad;
  const dx = Q.x - P.x, dy = Q.y - P.y;
  const c = Math.hypot(dx, dy);
  const mx = (P.x + Q.x) / 2, my = (P.y + Q.y) / 2;
  // (a loop along an outline, a leaf's side: bulging the way given)
  const [ox, oy] = outDir ? [outDir.x, outDir.y] : radial ? F.out(mx, my, sHint) : [0, -1];
  const ux = c > 1e-9 ? dx / c : -oy, uy = c > 1e-9 ? dy / c : ox;
  const arm = Math.max(c / 3, 0.18);
  const ctrl = (h: number) => ({
    c1: { x: P.x + ux * arm + ox * h, y: P.y + uy * arm + oy * h },
    c2: { x: Q.x - ux * arm + ox * h, y: Q.y - uy * arm + oy * h },
  });
  const at = (t: number, c1: Pt, c2: Pt): Pt => {
    const u = 1 - t;
    return {
      x: u * u * u * P.x + 3 * u * u * t * c1.x + 3 * u * t * t * c2.x + t * t * t * Q.x,
      y: u * u * u * P.y + 3 * u * u * t * c1.y + 3 * u * t * t * c2.y + t * t * t * Q.y,
    };
  };
  const M = 40;
  const lengthOf = (h: number) => {
    const { c1, c2 } = ctrl(h);
    let len = 0, px = P.x, py = P.y;
    for (let i = 1; i <= 16; i++) { const q = at(i / 16, c1, c2); len += Math.hypot(q.x - px, q.y - py); px = q.x; py = q.y; }
    return len;
  };
  const sample = (h: number) => {
    const { c1, c2 } = ctrl(h);
    const pts: Pt[] = [];
    const cum: number[] = [0];
    for (let i = 0; i <= M; i++) pts.push(at(i / M, c1, c2));
    for (let i = 1; i <= M; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
    return { pts, cum, c1, c2 };
  };
  // gentle sag-free bow when the chord is long enough; otherwise solve the bulge for the length
  const gentle = Math.min(0.25, c * 0.08);
  let h = Math.max(minBow, gentle);
  let sm = sample(h);
  if (sm.cum[M] < L) {
    let lo = h, hi = Math.max(1, L);
    while (lengthOf(hi) < L && hi < 1e4) hi *= 2;
    for (let it = 0; it < 20; it++) { const mid = (lo + hi) / 2; if (lengthOf(mid) < L) lo = mid; else hi = mid; }
    h = hi; sm = sample(h);
  }
  if (reach !== undefined) {
    // a chain loop of a round worked behind (notation.md 3.13): drawn passing behind the front
    // layer and out beyond it, where the next round is worked into it
    const apexOf = (q: { pts: Pt[] }) => q.pts.reduce((a, p) => Math.max(a, F.height(p.x, p.y)), 0);
    if (apexOf(sm) < reach) {
      let lo = h, hi = Math.max(2 * h, 1);
      while (apexOf(sample(hi)) < reach && hi < 1e4) hi *= 2;
      for (let it = 0; it < 24; it++) { const mid = (lo + hi) / 2; if (apexOf(sample(mid)) < reach) lo = mid; else hi = mid; }
      h = hi; sm = sample(h);
    }
  }
  const total = sm.cum[M];
  const pad = Math.min(DIM.chainEndPad, total * 0.18);
  const pitch = (total - 2 * pad) / n;
  const pts: { x: number; y: number; rot: number }[] = [];
  // (how far the gentle bow alone lifts each chain off the line the arc would take without it: the
  // control points both move by h along the bulge, so a point at parameter t moves by 3t(1 − t)·h)
  const lift: Pt[] = [];
  const hG = Math.min(gentle, h);
  let j = 1;
  for (let q = 0; q < n; q++) {
    const target = pad + (q + 0.5) * pitch;
    while (j < M && sm.cum[j] < target) j++;
    const a = sm.pts[j - 1], b = sm.pts[j];
    const seg = sm.cum[j] - sm.cum[j - 1] || 1;
    const f = (target - sm.cum[j - 1]) / seg;
    pts.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, rot: Math.atan2(b.y - a.y, b.x - a.x) });
    const t = (j - 1 + f) / M, w = 3 * t * (1 - t) * hG;
    lift.push({ x: ox * w, y: oy * w });
  }
  let apex = 0;
  for (const p of sm.pts) apex = Math.max(apex, F.height(p.x, p.y));
  const f3 = (v: number) => (Math.round(v * 1000) / 1000).toString();
  const d = `M${f3(P.x)} ${f3(P.y)}C${f3(sm.c1.x)} ${f3(sm.c1.y)} ${f3(sm.c2.x)} ${f3(sm.c2.y)} ${f3(Q.x)} ${f3(Q.y)}`;
  return { pts, d, apex, lift };
}

/**
 * A valley bridge of a pointed round from P to Q holding `n` chains, drawn the way it blocks (the
 * designer's Preview): pinned out into a V — from P out to a pin on the bisector and back to Q,
 * the pin as far out as the chains reach (rise = ½·√(L² − d²)), the V's apex softened (a quadratic
 * through the pin). Chains evenly spaced along it, clear of the stitches at both ends.
 */
function bridgeArc(P: Pt, Q: Pt, n: number, maxRise: number, at0?: Pt) {
  const pad = 0.36;
  const L = n * DIM.chainPitch + 2 * pad;
  const mx = (P.x + Q.x) / 2, my = (P.y + Q.y) / 2;
  const rm = Math.hypot(mx, my);
  const ox = rm > 1e-9 ? mx / rm : 0, oy = rm > 1e-9 ? my / rm : -1; // outward
  const c = Math.hypot(Q.x - P.x, Q.y - P.y);
  // the pin: the apex of a V of total length L over the chord (a taut bridge still bows a little)
  // (capped: a long bridge is drawn as a compact V with its chains closer together — the chart
  // shows the count, the Preview and the template the length)
  const rise = Math.min(maxRise * c, Math.max(0.1 * c, 0.5 * Math.sqrt(Math.max(0, L * L - c * c))));
  // (`at0`: a given pin — an arc corner of a polygon round pinned at the polygon's vertex)
  const pin = at0 ? { x: at0.x, y: at0.y } : { x: mx + ox * rise, y: my + oy * rise };
  const C = { x: 2 * pin.x - mx, y: 2 * pin.y - my };
  const at = (t: number): Pt => {
    const u = 1 - t;
    return { x: u * u * P.x + 2 * u * t * C.x + t * t * Q.x, y: u * u * P.y + 2 * u * t * C.y + t * t * Q.y };
  };
  const M = 48;
  const pts: Pt[] = [], cum = [0];
  for (let i = 0; i <= M; i++) pts.push(at(i / M));
  for (let i = 1; i <= M; i++) cum.push(cum[i - 1] + Math.hypot(pts[i].x - pts[i - 1].x, pts[i].y - pts[i - 1].y));
  const total = cum[M];
  const pd = Math.min(pad, total * 0.2);
  const step = (total - 2 * pd) / n;
  const out: { x: number; y: number; rot: number }[] = [];
  let j = 1;
  for (let q = 0; q < n; q++) {
    const target = pd + (q + 0.5) * step;
    while (j < M && cum[j] < target) j++;
    const a = pts[j - 1], b = pts[j];
    const f = (target - cum[j - 1]) / (cum[j] - cum[j - 1] || 1);
    out.push({ x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, rot: Math.atan2(b.y - a.y, b.x - a.x) });
  }
  let apex = 0;
  for (const p of pts) apex = Math.max(apex, Math.hypot(p.x, p.y));
  const d = `M${r3(P.x)} ${r3(P.y)}Q${r3(C.x)} ${r3(C.y)} ${r3(Q.x)} ${r3(Q.y)}`;
  return { pts: out, d, apex, pin: { x: pin.x, y: pin.y }, step };
}

/**
 * A petal loop of a layer behind (from P to Q, both near the centre, holding `n` chains): up from P
 * to radius `R` (at least; further when the chains need the room), round at that radius in the
 * working direction, and back down to Q. The chains lie on the round part, where the petal is
 * worked; the rest of the loop is hidden behind the front layer.
 */
function petalArc(P: Pt, Q: Pt, n: number, R0: number, dir: number) {
  const aP = Math.atan2(-P.y, P.x), aQ = Math.atan2(-Q.y, Q.x);
  let span = mod(dir * (aQ - aP), TAU);
  if (span < 1e-3) span = TAU;
  const pad = 0.12 * span / Math.max(1, n);
  const R = Math.max(R0, Math.hypot(P.x, P.y) + 0.3, Math.hypot(Q.x, Q.y) + 0.3, (n * DIM.chainPitch * 0.9) / Math.max(0.2, span - 2 * pad));
  const at = (a: number): Pt => ({ x: R * Math.cos(a), y: -R * Math.sin(a) });
  const pts: { x: number; y: number; rot: number }[] = [];
  for (let q = 0; q < n; q++) {
    const a = aP + dir * (pad + ((q + 0.5) / n) * (span - 2 * pad));
    const p = at(a);
    pts.push({ x: p.x, y: p.y, rot: Math.atan2(-dir * Math.cos(a), -dir * Math.sin(a)) });
  }
  const A = at(aP), B = at(aP + dir * span);
  const large = span > Math.PI ? 1 : 0, sweep = dir > 0 ? 0 : 1;
  const d = `M${r3(P.x)} ${r3(P.y)}L${r3(A.x)} ${r3(A.y)}A${r3(R)} ${r3(R)} 0 ${large} ${sweep} ${r3(B.x)} ${r3(B.y)}L${r3(Q.x)} ${r3(Q.y)}`;
  return { pts, d, apex: R };
}

function circlePath(cx: number, cy: number, r: number): string {
  const f = (v: number) => (Math.round(v * 1000) / 1000).toString();
  return `M${f(cx - r)} ${f(cy)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
}

function emptyB(): Bounds { return { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity }; }
function growPt(b: Bounds, x: number, y: number, pad: number) {
  if (!Number.isFinite(x) || !Number.isFinite(y)) return;
  b.minX = Math.min(b.minX, x - pad); b.minY = Math.min(b.minY, y - pad);
  b.maxX = Math.max(b.maxX, x + pad); b.maxY = Math.max(b.maxY, y + pad);
}
function unionB(b: Bounds, o: Bounds) {
  b.minX = Math.min(b.minX, o.minX); b.minY = Math.min(b.minY, o.minY);
  b.maxX = Math.max(b.maxX, o.maxX); b.maxY = Math.max(b.maxY, o.maxY);
}

/** Bounds of rounds 0..upto (inclusive), padded. */
export function boundsUpto(layout: ChartLayout, upto?: number, pad = 0.6): Bounds {
  const b = emptyB();
  for (const r of layout.rounds) if (r.first >= 0 && (upto === undefined || r.index <= upto)) unionB(b, r.bounds);
  if (layout.ring) growPt(b, 0, 0, layout.ring.r + 0.3);
  // (a closed 3-D piece: its note above the chart)
  if (layout.closed && Number.isFinite(b.minX)) growPt(b, layout.closed.noteAt.x, layout.closed.noteAt.y - 0.5, 0);
  // (and the side view of one that closes and widens again, beside it)
  const pf = layout.closed?.profile;
  if (pf && Number.isFinite(b.minX)) {
    const hm = Math.max(...pf.rows.map((q) => q.half));
    growPt(b, pf.titleAt.x, pf.titleAt.y - 0.4, 0);
    growPt(b, pf.cx + hm + 2.2, pf.rows[pf.rows.length - 1].y + pf.h, 0);
  }
  if (!Number.isFinite(b.minX)) return { ...layout.bounds };
  return { minX: b.minX - pad, minY: b.minY - pad, maxX: b.maxX + pad, maxY: b.maxY + pad };
}


/* ------------------------------------------------------------------ arms (pointed rounds) */

/** Angle between picots made together on one place (a trefoil of picots on a stitch, at a loop's point). */
const PICOT_FAN = 0.85;
/** Picots made together are drawn as pointed loops (symbols.ts: a picot with scale > 1), this much larger. */
const PICOT_GROUP = 1.15;

/**
 * Point of a chain loop with a picot at its top ("ch 3, picot, ch 3"): where a run of length `ra`
 * from P and one of length `rb` from Q meet, on the outer side (further from the centre / higher);
 * the picot points on along the loop's bisector.
 */
function loopApex(F: Frame, P: Pt, Q: Pt, ra: number, rb: number, s: number): { x: number; y: number; rot: number } | null {
  const dx = Q.x - P.x, dy = Q.y - P.y, c = Math.hypot(dx, dy);
  if (!(c > 1e-6)) return null;
  const ux = dx / c, uy = dy / c;
  let T: Pt;
  if (c >= ra + rb) T = { x: P.x + ux * c * (ra / (ra + rb)), y: P.y + uy * c * (ra / (ra + rb)) };
  else {
    const a = Math.max(-ra, Math.min(ra, (ra * ra - rb * rb + c * c) / (2 * c)));
    const h = Math.sqrt(Math.max(0, ra * ra - a * a));
    const A = { x: P.x + ux * a - uy * h, y: P.y + uy * a + ux * h };
    const B = { x: P.x + ux * a + uy * h, y: P.y + uy * a - ux * h };
    T = F.height(A.x, A.y) >= F.height(B.x, B.y) ? A : B;
  }
  const la = Math.hypot(T.x - P.x, T.y - P.y), lb = Math.hypot(T.x - Q.x, T.y - Q.y);
  let ox = (la > 1e-9 ? (T.x - P.x) / la : 0) + (lb > 1e-9 ? (T.x - Q.x) / lb : 0);
  let oy = (la > 1e-9 ? (T.y - P.y) / la : 0) + (lb > 1e-9 ? (T.y - Q.y) / lb : 0);
  const ol = Math.hypot(ox, oy);
  if (ol < 0.2) [ox, oy] = F.out(T.x, T.y, s); else { ox /= ol; oy /= ol; }
  return { x: T.x, y: T.y, rot: Math.atan2(oy, ox) };
}

/** Branch picots leave the spine at ±50°, side picots of a trefoil tip at ±88° (beside the tip loop). */
const BRANCH = (50 * Math.PI) / 180;
const TIP_BRANCH = (88 * Math.PI) / 180;
/** How far a leaf's stitches lean from square to the spine towards its tip. */
const LEAF_LEAN = 0.3;
/** How far apart the two loops worked either side of a stitch on a leaf's outline leave it. */
const LOOP_PART = 0.15;
/** Half-angle of the opening at the bottom of a tip loop (where it closes on the spine). */
const LOOP_GAP = 0.5;
/** Picots on arms are drawn as larger loops (they are the fronds of the arm). */
const ARM_PICOT = 1.3;
/** Shortest chain runs either side of a picot that make a pointed loop. */
const LOOP_MIN = 4;
const OUTLINE_N = 240;
/** How fast the outline of a pointed round falls off sideways from a symbol (per unit of arc). */
const OUTLINE_SLOPE = 0.9;
const r3 = (v: number) => String(Math.round(v * 1000) / 1000);
/** Half-length of a chain oval (symbols.ts SYM.chRx). */
const SYM_CH_RX = 0.25;
/** Half-width of a chain oval (symbols.ts SYM.chRy). */
const SYM_CH_RY = 0.12;

/**
 * Scale (0.6 … 1) for chain ovals at `pts` (centre, rotation) so that consecutive ones keep a small
 * gap between them, measured along the line between their centres.
 */
/** Consecutive ovals of a chain run meet at an angle (> 35°): a run turning a corner. */
function turnsSharply(pts: { rot: number }[]): boolean {
  for (let q = 1; q < pts.length; q++) {
    const d = Math.abs(Math.atan2(Math.sin(pts[q].rot - pts[q - 1].rot), Math.cos(pts[q].rot - pts[q - 1].rot)));
    if (Math.min(d, Math.PI - d) > 0.61) return true;
  }
  return false;
}

function ovalsGap(pts: { x: number; y: number; rot: number }[]): number {
  let k = 1;
  for (let q = 1; q < pts.length; q++) {
    const a = pts[q - 1], b = pts[q];
    const d = Math.hypot(b.x - a.x, b.y - a.y);
    if (d < 1e-9) continue;
    const t = Math.atan2(b.y - a.y, b.x - a.x);
    const ext = (r: number) => Math.hypot(SYM_CH_RX * Math.cos(r - t), SYM_CH_RY * Math.sin(r - t));
    const e = ext(a.rot) + ext(b.rot);
    if (e > 1e-9) k = Math.min(k, (d - 0.18) / e);
  }
  return Math.max(0.6, Math.min(1, k));
}

interface ArmInfo {
  kind: 'spine' | 'loop';
  first: number;
  last: number;
  /** spine: chains base → highest chain worked back into; tip: chains beyond (the tip loop). */
  spine: number[];
  tip: number[];
  /** loop: chains out, picots at the top, chains back. */
  a: number[];
  picots: number[];
  b: number[];
  /** spine closed by a picot at its tip: the chain(s) skipped at the hook and the tip picot(s) */
  tipCh?: number[];
  tipPicots?: number[];
}

const plainCh = (g: Graph, id: number, hub: Uint8Array) => { const n = g.nodes[id]; return n.type === 'ch' && n.role !== 'tch' && !hub[id]; };

/** Last node of an arm whose chain run is `c0..c1`: everything worked into its chains (or into chains made on the way back) in this round. */
function armEnd(g: Graph, kids: number[][], k: number, c0: number, c1: number, limit: number): number {
  let end = c1 + 1;
  for (let c = c0; c <= end; c++) {
    if (g.nodes[c].type !== 'ch') continue;
    for (const x of kids[c]) {
      if (x <= end || x > limit || g.nodes[x].round !== k) continue;
      // the round's join into a chain at its start is not part of an arm
      if (x === g.rounds[k].last && g.nodes[x].type === 'slst') continue;
      end = x;
    }
  }
  return end;
}

/**
 * An anchor in a round before `prev` (the round just finished): worked into an earlier round
 * (notation.md 3.13). Row ends and the other side of a foundation chain (borders) are not.
 */
function deepAnchor(g: Graph, a: Graph['nodes'][number]['into'][number], prev: number): boolean {
  if ('node' in a) {
    const t = g.nodes[a.node];
    return !!t && !a.part && t.round >= 0 && t.round < prev;
  }
  const sp = g.spaces[a.space];
  return !!sp && sp.kind !== 'ring' && sp.round < prev;
}

/** Highest index (0-based within c0..c1) of the run's chains that nodes from..to are worked into. */
function workedMax(g: Graph, c0: number, c1: number, from: number, to: number): number {
  let jm = -1;
  for (let x = from; x <= to; x++) for (const a of g.nodes[x].into) if ('node' in a && a.node >= c0 && a.node <= c1) jm = Math.max(jm, a.node - c0);
  return jm;
}

/**
 * Arms of round k, from the graph alone:
 *  - spine: a run of chains followed straight away by a stitch worked back into one of them
 *    ("sl st in 4th ch from hook"); the arm runs to the last node worked into its chains. Chains
 *    beyond the highest chain worked into are the tip loop.
 *  - loop: ch ≥ 4, picot(s), ch ≥ 4 with nothing worked into those chains in this round — a long
 *    pointed chain loop with a picot at its top.
 */
function detectArms(g: Graph, k: number, first: number, last: number, kids: number[][], hub: Uint8Array): ArmInfo[] {
  const out: ArmInfo[] = [];
  let id = first;
  while (id <= last) {
    if (!plainCh(g, id, hub)) { id++; continue; }
    let e = id;
    while (e + 1 <= last && plainCh(g, e + 1, hub)) e++;
    const run: number[] = [];
    for (let c = id; c <= e; c++) run.push(c);
    const a0 = e + 1 <= last ? g.nodes[e + 1].into[0] : undefined;
    // (a ring closed on the course — "ch 12, sl st in 8th ch from hook to form ring" — is a ring, not a spine)
    const closesRing = (t: number) => g.nodes[e + 1].type === 'slst' && g.spaces.some((sp) => sp.mid && sp.kind === 'ring' && sp.chains[0] === t);
    if (a0 && 'node' in a0 && a0.node >= id && a0.node <= e && !closesRing(a0.node)) {
      const end = armEnd(g, kids, k, id, e, last);
      const jm = workedMax(g, id, e, e + 1, end);
      out.push({ kind: 'spine', first: id, last: end, spine: run.slice(0, jm + 1), tip: run.slice(jm + 1), a: [], picots: [], b: [] });
      id = end + 1;
      continue;
    }
    {
      // a spine closed by a picot at its tip (notation.md 3.13: "ch 9, ch-3 picot, sl st in 2nd ch
      // from hook"): the chains, the chain skipped at the hook (a turning chain), the tip picot(s),
      // then a stitch worked back into the run; or a petal worked on its own chain at the start of
      // a round ("ch 6, sc in 2nd ch from hook, …"), the chain skipped at the hook a turning chain
      let p = e + 1;
      const tipCh: number[] = [], pics: number[] = [];
      while (p <= last && g.nodes[p].type === 'ch' && g.nodes[p].role === 'tch' && !hub[p]) tipCh.push(p++);
      while (p <= last && g.nodes[p].type === 'picot') pics.push(p++);
      const b0 = p <= last ? g.nodes[p].into[0] : undefined;
      if ((pics.length || tipCh.length) && b0 && 'node' in b0 && b0.node >= id && b0.node <= e) {
        const end = armEnd(g, kids, k, id, p - 1, last);
        const jm = workedMax(g, id, e, p, end);
        out.push({
          kind: 'spine', first: id, last: end, spine: run.slice(0, jm + 1), tip: run.slice(jm + 1), a: [], picots: [], b: [],
          tipCh, tipPicots: pics,
        });
        id = end + 1;
        continue;
      }
    }
    if (run.length >= LOOP_MIN) {
      let p = e + 1;
      const pics: number[] = [];
      while (p <= last && g.nodes[p].type === 'picot') pics.push(p++);
      if (pics.length && p <= last && plainCh(g, p, hub)) {
        let f = p;
        while (f + 1 <= last && plainCh(g, f + 1, hub)) f++;
        const b: number[] = [];
        for (let c = p; c <= f; c++) b.push(c);
        const free = [...run, ...b].every((c) => !kids[c].some((x) => g.nodes[x].round === k));
        if (b.length >= LOOP_MIN && free) {
          out.push({ kind: 'loop', first: id, last: f, spine: [], tip: [], a: run, picots: pics, b });
          id = f + 1;
          continue;
        }
      }
    }
    id = e + 1;
  }
  return out;
}

/**
 * Blocking outline of a pointed round: a polygon through the arm tips and, between neighbouring
 * arms, the pins of the valley bridges (where they are pinned out), in working order.
 */
function hullOf(arms: ChartArm[], bridges: { ids: number[]; pin: Pt }[], dir: number): Pt[] {
  if (arms.length < 2) return [];
  const ang = (p: Pt) => Math.atan2(-p.y, p.x);
  const s0 = arms[0].s;
  const rel = (a: number) => mod(dir * (a - s0), TAU);
  const items: { t: number; p: Pt }[] = [];
  for (const a of arms) {
    const r = a.r1 + 0.2;
    items.push({ t: rel(a.s), p: { x: r * Math.cos(a.s), y: -r * Math.sin(a.s) } });
  }
  for (const b of bridges) items.push({ t: rel(ang(b.pin)), p: b.pin });
  items.sort((a, b) => a.t - b.t);
  return items.map((q) => ({ x: Math.round(q.p.x * 1000) / 1000, y: Math.round(q.p.y * 1000) / 1000 }));
}

/** Outline radius of a pointed round at angle θ (radians, counter-clockwise from 3 o'clock). */
export function outlineRadius(r: ChartRound, theta: number): number {
  const o = r.outline;
  if (!o || !o.length) return r.rOuter;
  const M = o.length;
  const f = (mod(theta, TAU) / TAU) * M;
  const i = Math.floor(f) % M;
  const t = f - Math.floor(f);
  return o[i] * (1 - t) + o[(i + 1) % M] * t;
}

/**
 * The polygon's corner groups as the chart uses them: a round's groups that the next round's corners
 * are not worked over are dropped (the round is then cornered under the next round's corners).
 * (A "bridged" corner — "ch 5, sk next sp" — turned by the round above, while the detector took the
 * round's fans for its corners: drawn as found, every corner of the round above stood mid-side and the
 * squared rounds swirled a quarter turn.)
 */
function trustedCorners(g: Graph, poly: ReturnType<typeof detectPolygon>): ReturnType<typeof detectPolygon> {
  if (!poly) return poly;
  const groups = new Map(poly.groups);
  const ks = [...groups.keys()].sort((a, b) => b - a);
  for (const k of ks) {
    const up = groups.get(k + 1), own = groups.get(k);
    if (!up || !own || up.length !== own.length) continue;
    const near = (id: number) => own.some((gr) => id >= Math.min(...gr) - 1 && id <= Math.max(...gr) + 1);
    // (a corner of the round above that is a bare chain arc, worked into nothing, is no evidence)
    let over = 0, seen = 0;
    for (const gr of up) {
      const ids: number[] = [];
      for (const u of gr) for (const a of g.nodes[u]?.into ?? []) {
        if ('node' in a) ids.push(a.node);
        else ids.push(...(g.spaces[a.space]?.chains ?? []));
      }
      const under = ids.filter((id) => g.nodes[id]?.round === k);
      if (!under.length) continue;
      seen++;
      if (under.some(near)) over++;
    }
    if (seen && over * 2 < seen) groups.delete(k);
  }
  return groups.size === poly.groups.size ? poly : { ...poly, groups };
}

