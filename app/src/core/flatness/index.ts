/**
 * Analytic flatness check — implementation of spec/flatness.md.
 * Pure function of (graph, params); no simulation.
 */
import type { Graph, Node } from '../graph';
import { stitchCounting } from '../graph/queries';
import { simConfig, stitchParam, type ParamSet } from '../params';
import { heightOf, knotLength } from './stitch315';
import { cornerGroups, detectPolygon, detectStadiumRectangle, borderCornerGroups, starPolygon, groupSpans, spanIds, type CornerShare, type PolygonInfo } from './corners';
import { polygonCheck, polygonCornerGrowth, edgeFit, fitRowEnds, ruleText, type EdgeClass, type PolygonInput } from './polygon';
import { borderListsCached, nodeCounts, anchorId, type Entry } from '../graph/targets';
import { projectFlatness, type BorderFit, type JoinFit, type PieceFlatness } from './joinfit';
import { closedLoops, midRingCovers, midRingStalks, midRingStitches } from './midring';
import { ovalParts } from './oval';
import { c2cTilesSim } from '../sim/c2c';

export type ShapeClass = 'flat' | 'cup' | 'ruffle';
export type RoundClass = ShapeClass | 'n/a';
/** What the flatness views say of corner-to-corner tiles with a border (`rule.name` 'tiles'). */
export const TILES_NOTE = 'Corner-to-corner tiles — the stitch-count check does not apply to them, nor to a border worked round them. The blocked view of the 3D model shows whether the piece lies flat.';

/**
 * Which rule judged a round: the circle rule; the n-gon rule (a polygon worked from the centre,
 * detected by `detectPolygon`); the border rules (edge fit per side + polygon rule per corner,
 * for rounds worked round rows); or none (rows).
 */
export type RoundShape = 'circle' | 'polygon' | 'border' | 'rows';

export { groupSpans, cornerGroups, detectPolygon, detectStadium, detectStadiumRectangle, borderCornerGroups, shapeVerdict, guidedPolygon, starPolygon, guidedAccepts, CORNER_SHARES } from './corners';
export type { CornerShare, DetectOptions } from './corners';
export type { PolygonInfo, ShapeVerdict, GuidedResult } from './corners';
export * from './polygon';
export { KNOT_LENGTH, knotLength, rollHeight } from './stitch315';
export { closedLoops, midRingCovers, midRingStalks, midRingStitches, type ClosedLoop } from './midring';
export { JOIN_FIT_OK, JOIN_FIT_EASE, fitVerdict, sideLengthMm } from './joinfit';
export type { JoinFit, JoinFitVerdict, PieceFlatness, BorderFit, BorderCornerFit, ProjectFlatness } from './joinfit';

/** A round's corner group, described for a crocheter, and the group the rule asks for. */
export interface CornerEdit {
  /** "(3 dc, ch 2, 3 dc)" / "3 sc" — the corner group the round has now */
  now: string;
  /** the corner group that would put the round within tolerance, or undefined when it already is */
  suggest?: string;
  /** stitches to add (+) / remove (−) per corner group */
  delta: number;
}

/** Detail of a polygon round (shape 'polygon'). Distances in mm. */
export interface PolygonDetail {
  /** corners */
  n: number;
  /** apothem of the round's stitch tops (the polygon's inradius) */
  apothem: number;
  /** perimeter a flat n-gon needs there: 2·n·apothem·tan(π/n) */
  need: number;
  /** signed stitches over (+) / under (−) per corner, at the nominal course length */
  perCorner: number;
  /** stitches added along an average side (increases not in the corners), this round; NaN when unknown */
  sideIncrease: number;
  /** the first polygon round after circle rounds (a circle-to-square's squaring round) */
  transition: boolean;
  /**
   * A plain round: its corners grew by less than half of what this round asks for (an
   * alternate-round scheme, spec/flatness.md "Windows"). Its cup bound is widened by its own
   * requirement — the next round's corners catch up; the running total stays the judge.
   */
  plain?: boolean;
  /**
   * (rule v0.4.4) flat only because its side stitches may be pushed together on the chain they are
   * worked into (R3 on a polygon side): the verdict reads 'flat (packed)', as on a circle round.
   * Up to v0.4.3 the message said so but the label read 'flat' (audit 2026-12-08 §4.1 d).
   */
  packed?: boolean;
  corner?: CornerEdit;
}

export interface BorderSide {
  /** "the top edge", "the first side (row ends)", "side 2"… */
  side: string;
  class: EdgeClass;
  /** stitches placed along the side (corner columns once), the side's length and what they cover (mm) */
  placed: number;
  lengthMm: number;
  coverMm: number;
  /** signed stitches too many (+) / too few (−) */
  off: number;
  rule: string;
  fix?: string;
  message: string;
}
export interface BorderCorner {
  /** node ids of the corner group (working order) */
  nodes: number[];
  /** this round's growth of the corner and what the polygon rule asks for, mm */
  growth: number;
  need: number;
  /** signed stitches over (+) / under (−) this round */
  off: number;
}
/** Detail of a border round (shape 'border'). */
export interface BorderDetail {
  /** the first border round: its sides are judged by the edge fit (later rounds: by the side growth) */
  edge: boolean;
  /** per side, the edge fit (first border round only; [] for later rounds) */
  sides: BorderSide[];
  corners: BorderCorner[];
  /** polygon rule over the border rounds so far: signed stitches per corner, accumulated */
  perCorner: number;
  /** signed stitches per side this round (later rounds; 0 on the edge round) */
  perSide: number;
  cornerClass: ShapeClass;
  cornerMessage: string;
  corner?: CornerEdit;
}

export interface RoundFlatness {
  round: number;            // index into graph.rounds
  label: string;
  class: RoundClass;
  /** Relative excess of course length over 2πρ: bounds from chain compliance, and nominal. */
  eMin: number; eMax: number; e: number;
  /** Signed: stitches over (+) or under (−) flat; 0 when flat or n/a. */
  stitchesOff: number;
  /** Stitch-top radius and radius handed to the next round (params units, mm). */
  rho: number; r: number;
  /** Incremental ratio: are this round's increases right for flat? (−1 tube … 0 flat … >0 ruffling). NaN for round 1. */
  g: number;
  cMin: number; cMax: number; c: number;
  /**
   * Signed stitches over (+) / under (−) flat at the *nominal* course length, for every
   * classified round — also for flat ones ("flat (+3 sts, within tolerance)"). 0 for n/a.
   */
  stitchesNominal: number;
  /**
   * The round is classified flat only thanks to chain compliance: its nominal excess `e` is
   * outside ±tol, but the chain-slack band [eMin, eMax] reaches back inside it. Such a round lies
   * flat only if its loops sag (e > tol: long, floppy loops) or are pulled taut (e < −tol).
   */
  slackOnly: boolean;
  /**
   * A cupping round that is far beyond a "fix a few stitches" correction: its stitch count is
   * decreasing (the shape is closing, as in a ball) or it is more than `closing_e` under flat
   * (a tube, cone or deep bowl). The message then says it is a 3D form instead of quoting an
   * absurd deficit. Numeric fields are unchanged.
   */
  closing: boolean;
  /**
   * v0.4: the round lies flat only after blocking — it is too full by more than tol but at most
   * block_tol (the blocking verdict's firm-pinning range): pinned out a little larger, the
   * fullness goes. `class` is 'flat'; `stitchesOff` says how many stitches over.
   */
  afterBlocking: boolean;
  message: string;
  /** v0.4 circle rule detail (circle rounds only) */
  fit?: CircleFit;
  /**
   * Rings made in this round (mid rings, notation 3.13 N1), two or more: the edge they need side by
   * side (n · (R+2)/π cover-stitch widths, mm) and the edge they have where their centres stand
   * (mm). `crowded`: more than tol over — the round reads as a ruffle.
   */
  rings?: { n: number; need: number; have: number; crowded: boolean };
  /** Which rule judged the round (additive; the numeric fields above are relative to that rule's need). */
  shape: RoundShape;
  /** shape 'polygon': the n-gon rule's detail */
  polygon?: PolygonDetail;
  /** shape 'border': per side and per corner */
  border?: BorderDetail;
}
export interface FlatnessReport {
  rounds: RoundFlatness[];
  /** Class of the last classifiable round ('n/a' if none). */
  final: RoundClass;
  /** The classifiable round furthest from flat, if any round is not flat. */
  worst: RoundFlatness | null;
  /** False when no round can be judged (a piece worked in rows without a border). */
  applicable: boolean;
  /** The polygon the piece was detected as (worked from the centre), if any. */
  polygon: PolygonInfo | null;
  /**
   * Which outline the piece is judged as, and why: a polygon / rectangle the pattern declares
   * (`shape:`, guided detection) or the detector found, or a circle (declared `shape: circle`, or
   * the default). Borders and rows: 'border' / 'rows'.
   */
  rule: { shape: 'polygon' | 'circle' | 'border' | 'rows'; name: string; source: 'declared' | 'detected' | 'default' };
  /**
   * Projects (graph.pieces, spec/project.md 5) — additive. `rounds` then holds every piece's
   * rounds (global round indices, labels "Motif 3, Rnd 5"); per piece reports, join fits and the
   * border's first round here. Absent for a single-piece graph.
   */
  pieces?: PieceFlatness[];
  joinFit?: JoinFit[];
  border?: BorderFit;
}
/**
 * v0.4 detail of a circle round (spec/flatness.md v0.4): the radii and lengths the verdict uses.
 * `rho` / `r` of the round stay the v0.3 drawing radii (the chart's and the sims' reference).
 */
export interface CircleFit {
  /** mean radius of what the round's stitches are worked into (stitch tops, loops, a ring), mm */
  base: number;
  /** stitch-top radius base + h̄ (a round worked into a ring: where its tops can sit), mm */
  rho: number;
  /** course a flat round needs here: 2π·rho, mm */
  need: number;
  /** the most it can take flat: need, or more when its fans scallop the edge, mm */
  needMax: number;
  /** radius handed on to stitches worked into this round's stitch tops (a scalloped edge: its length / 2π), mm */
  top: number;
  /** the round's kind for the rule: a round worked into a ring, a fan round that scallops, a round of points, or plain */
  kind: 'ring' | 'scallop' | 'points' | 'plain';
  /** flat only because its stitches may be packed tight on a chain (pack_min) */
  packed: boolean;
  /**
   * (rule v0.4.4) the course the ruffle test (e_min) compares with: needMax, or for a round in a
   * chain ring the ring at its most favourable size — its full length, or opened by the packed feet
   * up to RING_OPEN_MAX ring lengths — plus 2π·h for the tops. Absent before v0.4.4.
   */
  needLo?: number;
}
export interface FlatnessOptions {
  tol?: number; chainSlackMin?: number; chainNominal?: number;
  /**
   * 'v0.3': the previous rule, unchanged (the designers' solvers predict it; spec/flatness.md v0.3).
   * Default 'v0.4' (the current v0.4.x, now v0.4.3); 'v0.4.1' reads polygons as before v0.4.2 (no
   * packing on polygon sides, an undeclared star judged as its detected polygon), 'v0.4.2' rings and
   * ovals as before v0.4.3 (no crowded-ring opening, no side check on ovals) — for comparison. (The
   * declared-shape threshold, `guidedAccepts`, is detection, the same for every rule: see `corners`.)
   * 'v0.4.4' (opt-in, audit 2026-12-08 §4.1; spec/flatness.md v0.4.4): a crowded chain ring opens
   * only so far (RING_OPEN_MAX), a round of points is judged on the stitches that stay on its course,
   * a corner group split at the start / join seam is one corner, a packed polygon round reads
   * 'flat (packed)'. The default stays v0.4.3 until the app and the designers switch.
   */
  rule?: 'v0.3' | 'v0.4' | 'v0.4.1' | 'v0.4.2' | 'v0.4.4';
  /**
   * The declared-shape threshold (spec/flatness.md "Acceptance", issue M12): 'third' (default — the
   * text alone, hand-written patterns, motif generators 1–2) or 'half' (motif generator 3 and later,
   * passed by the motif designer). Applies to every piece of a project.
   */
  corners?: CornerShare;
  packMin?: number; blockTol?: number;
}

const TAU = 2 * Math.PI;
/**
 * |e| beyond this (as a fraction): on a cupping round, a 3D form rather than a fixable flat piece;
 * on a round flat only by chain slack, "long, floppy loops" rather than loops that sag a little.
 */
export const CLOSING_E = 0.5;
/**
 * (rule v0.4.4) The most a crowded chain ring opens: its stitches' packed width up to this many
 * times the ring's own length. A corpus-fitted PLACEHOLDER, not a measurement (spec/flatness.md
 * v0.4.4 item 1): set just above 2.57 (24 sc in a ch-8 ring, the white fringe wheel; Beeton's
 * wheel-24 and two more), yet two flat printed rings carry more (Orr 1915 star doily 4.29,
 * Corticelli 1919 wedge wheel 4.11) and still read flat, because with the 2π·h of the tops a ring
 * round ruffles only at 4.5–8.3 ring lengths. To be replaced by feet crowding on the ring radius
 * r0 with tops at r0 + h, placed by audit-2 §6.2 swatch #2 (ch-6 rings, 12–40 sc, 12–36 tr).
 * Not retuned until swatches exist (owner decision 2026-12-08).
 */
export const RING_OPEN_MAX = 2.6;
const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : 0);

/**
 * A round's flatness message in the words the app shows (issue A5): "at nominal loop length" reads
 * "with the loops at their usual length". Display only — the message itself is part of the chart
 * layout and its SVG export (`chartToSvg` titles), whose hashes stay as they are.
 */
export function plainFlatness(message: string): string {
  // (E7, 2026-12-10) "(−1 sts, within tolerance)" reads "(1 st short, close enough to lie flat)"
  const off = (sign: string, n: string, unit: string) => `${n}${unit} ${sign === '+' ? 'over' : 'short'}, close enough to lie flat`;
  return message
    .replace(/ at nominal loop length/g, ' with the loops at their usual length')
    .replace(/([+−-])(\d+) sts?, within tolerance/g, (_m, s: string, n: string) => off(s, n, n === '1' ? ' st' : ' sts'))
    .replace(/([+−-])([\d.]+) st per corner, within tolerance/g, (_m, s: string, n: string) => off(s, n, ' st per corner'))
    .replace(/([+−-])(\d+), within tolerance/g, (_m, s: string, n: string) => off(s, n, ''));
}

export function analyzeFlatness(graph: Graph, params: ParamSet, opts: FlatnessOptions = {}): FlatnessReport {
  if (graph.pieces?.length) return projectFlatness(graph, params, opts, analyzeFlatness);
  const tol = opts.tol ?? simConfig.flatness.tol;
  const slack = opts.chainSlackMin ?? simConfig.flatness.chain_slack_min;
  const nominal = opts.chainNominal ?? simConfig.flatness.chain_nominal;
  const wch = stitchParam(params, 'ch').width;

  // chain id -> its chsp (only chsp chains are course elements); ring start radius
  const chspOf = new Map<number, number>();
  for (const s of graph.spaces) if (s.kind === 'chsp') for (const c of s.chains) chspOf.set(c, s.id);
  // (a ring made in the middle of a round or row, notation 3.13 N1, is not the piece's start)
  const firstRing = graph.spaces.find((s) => s.kind === 'ring' && !s.mid);
  // stitches worked into such a ring stand off the course with it, as a point's do (R5): the ring
  // sits where its first chain is made, out on its stem; they are not on the round's circle
  const offCourse = midRingStitches(graph);
  const covers = midRingCovers(graph);
  // … and so do the chains it stands on (its stem, and the chains back down after its cover)
  const stalk = new Set(midRingStalks(graph));
  // (notation 3.15) a chain loop closed with a drop-loop join on a stitch of its own round and covered
  // there (`ch 6, drop loop and pull through last sc, 8 sc in last ch-6 sp`) is a petal standing out
  // from that stitch: its chains and the stitches covering it are off the round's course
  for (const lp of closedLoops(graph).values()) {
    if (graph.nodes[lp.cover[0]]?.tag !== 'drop') continue;
    const sp = graph.spaces[lp.space];
    const on = lp.cover.filter((i) => stitchCounting(graph.nodes[i]) && graph.nodes[i].into.some((a) => 'space' in a && a.space === sp.id));
    if (!on.length) continue;
    for (const i of on) offCourse.add(i);
    for (const c of sp.chains) stalk.add(c);
  }
  const inRound = graph.rounds.some((r) => r.kind === 'round') && !graph.rounds.some((r) => r.kind === 'row');
  // polygons worked from the centre (spec/flatness.md, "Polygons"); borders round rows ("Borders")
  /** v0.4.2 polygon additions (F5): packing on polygon sides, stars judged as circles */
  const v042 = opts.rule !== 'v0.3' && opts.rule !== 'v0.4.1';
  /** v0.4.3 (V2): a chain ring opens to the stitches packed on it */
  const v043 = v042 && opts.rule !== 'v0.4.2';
  /** v0.4.4 (audit 2026-12-08 §4.1): ring opening capped, points judged, seam-split corners, packed polygon label */
  const v044 = v043 && opts.rule === 'v0.4.4';
  // (v0.4.2, F5: an undeclared star — points joined through valleys — is judged as a circle; not for rule 'v0.3')
  const det = inRound ? detectPolygon(graph, { corners: opts.corners, seam: v044 }) : null;
  const poly = inRound ? (det && !(v042 && starPolygon(graph, det, v044)) ? det : null) ?? detectStadiumRectangle(graph, { corners: opts.corners, seam: v044 }) : null;
  // a border round corner-to-corner tiles is not judged ("Borders"): its rows are diagonals, so the round is
  // worked over the tiles' free sides, not along a first row, a last row and two columns of row ends
  const tiled = !inRound && graph.rounds.some((r) => r.kind === 'round') && !!c2cTilesSim(graph);
  const borders = inRound || tiled ? new Map<number, RoundFlatness>() : borderRounds(graph, params, nominal, v044);
  /** (v0.4.3, F3) an oval worked round a foundation chain: side / end label per stitch */
  const oval = inRound && v043 && !poly ? ovalParts(graph) : null;

  const legacy = opts.rule === 'v0.3';
  /** v0.4.2 polygon rounds: width factor of stitches pressed together on a chain (R3), and of the stitches standing on them */
  const squeeze = new Map<number, number>();
  const pack = opts.packMin ?? simConfig.flatness.pack_min;
  const tolB = Math.max(tol, opts.blockTol ?? simConfig.flatness.block_tol);
  // v0.4 track (circle rounds): per round the outline of its stitch tops (a circle, or a circle
  // with scallops) and the radius of its loops; per chain space the top radius of its round, its
  // chain length and the gap it spans
  const outl = new Map<number, Outline>(), loop4 = new Map<number, number>();
  /** per round, the radius of its stitch tops (v0.4 rho; a polygon round: its v0.3 rho) */
  const top4 = new Map<number, number>();
  const spInfo = new Map<number, { top: number; L: number; d: number }>();
  /** rounds whose stitch tops are packed tighter than their width (R3) */
  const packedTops = new Set<number>();

  const spaceOfChain = new Map<number, number>();
  for (const s of graph.spaces) if (s.kind === 'chsp') for (const c of s.chains) spaceOfChain.set(c, s.id);
  /** chain node -> the chain ring it belongs to (a stitch "in 3rd ch of ring" is on the ring) */
  const ringOfChain = new Map<number, number>();
  for (const s of graph.spaces) if (s.kind === 'ring') for (const c of s.chains) ringOfChain.set(c, s.id);
  const W = (n: Node) => stitchParam(params, n.countsAs ?? n.type).width;
  /**
   * R5 points (v0.4.1): a point is a chain worked back along in its own round. Per node of a point
   * — its chains, and the stitches that stand radially on it (worked back along the chain, along
   * its other side, or on those stitches' tops) — the point it belongs to (its chain run's first
   * chain) and how far out along it the node sits (the point's base radius plus the chains to it).
   */
  const pointOf = new Map<number, number>(), pointR = new Map<number, number>();
  /** a chain worked from the hook (not a chain space, ring or turning chain): a point's spine */
  const plainChain = (t: Node) => t.type === 'ch' && !chspOf.has(t.id) && !ringOfChain.has(t.id) && !t.countsAs && t.role !== 'tch';
  /**
   * R4 scallops followed: per scalloped round, the fan (index) each of its stitch tops inside a
   * fan belongs to (not a fan's first or last stitch: those are its valleys)
   */
  const fanTops = new Map<number, Map<number, number>>();
  /** R5 (v0.4.1) a chain space made on a point (the ch-1 round a leaf's tip): where it sits */
  const spAtPoint = new Map<number, number>();

  /** v0.4 circle rule for one round (spec/flatness.md v0.4, "The circle rule, recalibrated"). */
  function circleFit(ri: number, st: Node[], magicStart: boolean) {
    // R5 points: stitches worked back along a chain of their own round stand radially, off the course
    // (a chain of a ring is the ring, R2; a counting turning chain is a stitch)
    const radial = new Set<number>();
    if (!magicStart) {
      for (const n of st) {
        const a = n.into[0];
        if (a && 'node' in a) { const t = graph.nodes[a.node]; if (t && t.round === ri && plainChain(t)) radial.add(n.id); }
      }
    }
    // R5 (v0.4.1) a point finished in a later round: stitches worked along the other side of an
    // earlier round's point chain, or on the tops of a point's stitches, stand radially too — when the
    // round puts two or more stitches on that point (it works along it). One stitch on a point joins
    // it: it is on the course, out at the place of the point it is worked into (a leaf's tip).
    const onPoint = new Map<number, number>(), perPoint = new Map<number, number>();
    for (const n of st) {
      if (radial.has(n.id)) continue;
      const a = n.into[0];
      if (!a || !('node' in a)) continue;
      const t = graph.nodes[a.node];
      if (!t || t.round === ri || !pointOf.has(t.id)) continue;
      if (t.type === 'ch' ? a.part !== 'base' : !!a.part) continue;
      // a stitch between two stitches is on the point only when both are on it
      if (a.between !== undefined && pointOf.get(a.between) !== pointOf.get(t.id)) continue;
      onPoint.set(n.id, t.id);
      perPoint.set(pointOf.get(t.id)!, (perPoint.get(pointOf.get(t.id)!) ?? 0) + 1);
    }
    for (const [id, t] of onPoint) if ((perPoint.get(pointOf.get(t)!) ?? 0) >= 2) radial.add(id);
    const st4 = st.filter((n) => !radial.has(n.id));
    const sumW = st4.reduce((a, n) => a + W(n), 0);
    const h = mean(st4.map((n) => heightOf(params, n)));
    // R3 stitches worked into a chain space or a ring sit on the chain, not on stitch tops: they
    // can be pushed together along it, down to pack_min of their width
    // — and so can stitches worked one into each of such packed stitches (not increases: two
    // stitches in one packed stitch have to spread)
    const perPlace = new Map<string, number>();
    for (const n of st) { const a = n.into[0]; if (a) perPlace.set(anchorId(a), (perPlace.get(anchorId(a)) ?? 0) + 1); }
    const spaceLeg = (n: Node) => {
      const a = n.into[0];
      if (!a) return false;
      if ('space' in a) return true;
      // (v0.4.1) a stitch worked into one chain of a chain space or ring sits on that chain too
      if (!a.part && (spaceOfChain.has(a.node) || ringOfChain.has(a.node))) return true;
      const t = graph.nodes[a.node];
      return !!t && t.round !== ri && packedTops.has(t.round) && stitchCounting(t) && perPlace.get(anchorId(a)) === 1;
    };
    const packW = st4.filter(spaceLeg).reduce((a, n) => a + W(n), 0);
    // the round's own chain spaces
    const own = graph.spaces.filter((s) => s.kind === 'chsp' && s.round === ri && s.chains.length && !s.chains.every((c) => stalk.has(c)));
    const onCourse = (s: { chains: number[] }) => s.chains.filter((c) => !stalk.has(c)).length;
    const Ls = own.map((s) => onCourse(s) * wch);
    const nCh4 = own.reduce((a, s) => a + onCourse(s), 0);
    // (notation 3.15) knot stitches: loops drawn out their length along the course, slack as a chain's
    let knotL = 0;
    const Rk = graph.rounds[ri];
    if (Rk && Rk.first >= 0) for (let id = Rk.first; id <= Rk.last; id++) if (graph.nodes[id]?.tag === 'knot') knotL += knotLength(graph.nodes[id]);
    // stitches of this round in each chain space of the rounds below (several share one loop)
    const mIn = new Map<number, number>();
    const spOfLeg = (n: Node): number | undefined => {
      const a = n.into[0];
      if (!a) return undefined;
      if ('space' in a) return graph.spaces[a.space]?.kind === 'chsp' ? a.space : undefined;
      return spaceOfChain.get(a.node);
    };
    for (const n of st4) { const s = spOfLeg(n); if (s !== undefined) mIn.set(s, (mIn.get(s) ?? 0) + 1); }
    /** the chain ring a stitch is worked into (the ring, or one of its chains), if any */
    const ringOf = (n: Node): number | undefined => {
      const a = n.into[0];
      if (!a) return undefined;
      if ('space' in a) return graph.spaces[a.space]?.kind === 'ring' ? a.space : undefined;
      return a.part ? undefined : ringOfChain.get(a.node);
    };
    const ring = st4.length > 0 && st4.every((n) => ringOf(n) !== undefined);
    let rho: number, base: number, need: number, kind: CircleFit['kind'] = 'plain', needOpen = 0;
    /** the scalloped round whose stitch tops most of this round is worked into, and the share */
    const onTops = new Map<number, number>();
    /** per scalloped round worked on: the fans whose tops (inside the fan) this round works into */
    const followed = new Map<number, Set<number>>();
    if (magicStart || ring) {
      // R2 a round worked into a ring (or the first round of a piece): the stitches sit on the ring
      // and lean or fan out — a magic ring opens to any size; a chain ring can be pulled closed to
      // chain_slack_min of its length but not opened beyond it
      const sp = ring ? graph.spaces[ringOf(st4[0])!] : undefined;
      const r0 = sp ? (sp.chains.length * wch) / TAU : 0;
      const magic = !sp || sp.chains.length === 0;
      const lo = magic ? h : slack * r0 + h, hi = magic ? Infinity : r0 + h;
      // the course it would like (stitches and chain spokes at nominal), as far as the ring allows
      rho = Math.min(hi, Math.max(lo, (sumW + (nCh4 * wch + knotL) * nominal) / TAU));
      base = rho - h;
      need = TAU * rho;
      kind = 'ring';
      // (v0.4.3, V2) crowded — a ruffle at the ring's own size — the stitches open a chain ring
      // until their feet fit on it pushed together to pack_min (R3): judged so for the ruffle test
      // only (e_min); the round's place and what it hands on stay at the ring's own size (a ch-8
      // ring takes 24 sc)
      if (v044 && !magic) {
        // (v0.4.4, audit 2 §7) for the ruffle test the ring takes the size most favourable to lying
        // flat, for every count: its own length L, or opened by the feet packed to pack_min up to
        // RING_OPEN_MAX·L — clamp(pack·Σw, L, RING_OPEN_MAX·L) + 2π·h. Continuous and never falling
        // as stitches are added (v0.4.3 switched to the opened ring only past +tol, a cliff).
        const L = sp!.chains.length * wch;
        needOpen = Math.min(Math.max(pack * sumW, L), RING_OPEN_MAX * L) + TAU * h;
      } else if (v043 && !magic && (pack * sumW) / TAU > r0) {
        // (v0.4.3) opened without limit once the packed feet outgrow the ring, so no count of
        // stitches in a chain ring could ruffle (kept as is: the default rule).
        needOpen = TAU * ((pack * sumW) / TAU + h);
      }
    } else {
      // R1 what each stitch is worked into: a stitch top of round j sits on that round's outline,
      // a chain loop at its loop radius for the number of stitches sharing it, a ring at its radius
      const bases: number[] = [];
      for (const n of st4) {
        const a = n.into[0];
        if (!a) continue;
        const s = spOfLeg(n);
        if (s !== undefined) { const b = loopRadius(s, mIn.get(s) ?? 1); if (Number.isFinite(b)) { bases.push(b); continue; } }
        if ('space' in a) { const sp = graph.spaces[a.space]; const b = sp?.kind === 'ring' ? (sp.chains.length * wch) / TAU : loop4.get(sp?.round ?? -1); if (b !== undefined) bases.push(b); continue; }
        const t = graph.nodes[a.node];
        if (!t || t.round === ri) continue;
        // a stitch joining a point sits where it is worked into the point (R5, v0.4.1)
        if (onPoint.has(n.id)) { bases.push(a.between !== undefined ? (pointR.get(t.id)! + pointR.get(a.between)!) / 2 : pointR.get(t.id)!); continue; }
        if (ringOfChain.has(t.id) && !a.part) { bases.push((graph.spaces[ringOfChain.get(t.id)!].chains.length * wch) / TAU); continue; }
        // (v0.4.1) a picot is a small loop closed at the top of its round's stitches: a stitch worked
        // through it sits there, not out on the round's chain loops
        if (t.type === 'picot') { const b = top4.get(t.round) ?? loop4.get(t.round); if (b !== undefined) bases.push(b); continue; }
        if (t.type === 'ch') { const b = loop4.get(t.round); if (b !== undefined) bases.push(b); continue; }
        const o = outl.get(t.round);
        if (o) {
          bases.push(o.Rc); onTops.set(t.round, (onTops.get(t.round) ?? 0) + 1);
          // a stitch between two stitches follows a fan when either of them is inside it
          const ft = fanTops.get(t.round);
          const f = ft?.get(t.id) ?? (a.between !== undefined ? ft?.get(a.between) : undefined);
          if (f !== undefined) { let fs = followed.get(t.round); if (!fs) followed.set(t.round, (fs = new Set())); fs.add(f); }
        }
      }
      base = bases.length ? mean(bases) : loopPrev4;
      rho = base + h;
      // R4 worked on top of a scalloped edge: the round needs that edge grown by its height
      need = TAU * rho;
      for (const [j, cnt] of onTops) {
        const o = outl.get(j)!;
        // (v0.4.1) only the scallops the round follows — works into tops inside them; a chain that
        // passes over a whole scallop spans its chord, not its arc
        const ft = fanTops.get(j);
        const share = ft?.size ? (followed.get(j)?.size ?? 0) / o.n : 1;
        if (o.n) need += (cnt / st4.length) * share * (grownLength(o, h) - TAU * (o.Rc + h));
      }
    }
    // R3 chain loops: between chain_slack_min (sagging) and their length (taut); a loop longer than
    // the gap it spans stands out as an arc, so it never has to give the course more than that gap
    const d = own.length ? Math.max(0, need - sumW) / own.length : 0;
    const cMax = sumW + nCh4 * wch + knotL, c = sumW + (nCh4 * wch + knotL) * nominal;
    const cMinLoops = Ls.reduce((a, L) => a + Math.min(slack * L, Math.max(d, 0)), 0) + slack * knotL;
    const cMinNoPack = sumW + cMinLoops;
    const cMin = cMinNoPack - (1 - pack) * packW;
    // R4 scallops: a round whose stitches are mostly in fans (3 or more into one place) can bulge
    // each fan into an arc over its share of the circle (at most a half circle, at most a stitch
    // high) — or, a fan worked over a chain loop, round the loop's own arc
    let needMax = need, scallop: Outline | undefined;
    if (!ring && !magicStart && st4.length) {
      const groups = new Map<string, Node[]>();
      for (const n of st4) { const a = n.into[0]; if (!a) continue; const key = anchorId(a); const l = groups.get(key) ?? []; l.push(n); groups.set(key, l); }
      const fans = [...groups.values()].filter((g) => g.length >= 3);
      const inFans = fans.reduce((a, g) => a + g.length, 0);
      if (fans.length >= 2 && inFans * 3 >= 2 * st4.length) {
        let G = 0;
        for (const g of fans) {
          G += g.reduce((a, n) => a + W(n), 0);
          // (v0.4.4 a fan split at the seam: its chains round the join, not the whole round's)
          const ids = v044 ? spanIds(groupSpans(graph, g.map((n) => n.id), true)) : [];
          if (v044) { for (const id of ids) if (graph.nodes[id].type === 'ch' && chspOf.has(id)) G += wch * nominal; }
          else for (let id = g[0].id; id <= g[g.length - 1].id; id++) if (graph.nodes[id].type === 'ch' && chspOf.has(id)) G += wch * nominal;
        }
        const other = c - G;
        const chord = Math.max(0, need - other) / fans.length;
        let cap = 0;
        for (const g of fans) {
          const hF = mean(g.map((n) => heightOf(params, n)));
          let capG = arcLength(chord, Math.min(chord / 2, hF));
          const s = spOfLeg(g[0]), info = s !== undefined ? spInfo.get(s) : undefined;
          if (info && info.L > info.d) capG = Math.max(capG, info.L + hF * loopTurn(info.L, info.d));
          cap += capG;
        }
        needMax = Math.max(need, other + cap);
        if (needMax > need * (1 + 1e-9) && chord > 0) {
          kind = 'scallop';
          const tops = new Map<number, number>();
          // (v0.4.4) in working order: a fan split at the seam runs round the join (audit 2 §7)
          fans.forEach((g, f) => {
            const order = v044 ? spanIds(groupSpans(graph, g.map((n) => n.id), true)).filter((id) => g.some((n) => n.id === id)) : g.map((n) => n.id);
            for (let q = 1; q + 1 < order.length; q++) tops.set(order[q], f);
          });
          fanTops.set(ri, tops);
          const T = Math.min(Math.max(c, need), needMax);
          scallop = { Rc: rho, n: fans.length, chord, ell: (T - other) / fans.length, other };
        }
      }
    }
    if (radial.size) kind = 'points';
    // (v0.4.3) the ring opens only when crowded: when the round would ruffle on it at its own size
    const needLo = v044 ? Math.max(needMax, needOpen) : needOpen > needMax && cMin / needMax - 1 > tol ? needOpen : needMax;
    const eMax = cMax / need - 1, eMin = cMin / needLo - 1;
    const e = c < need ? c / need - 1 : c > needMax ? c / needMax - 1 : 0;
    const packed = cMin / needLo - 1 <= tol && cMinNoPack / needMax - 1 > tol;
    // handed on: the outline of the stitch tops — scallops of its own; or, when (nearly) all of it
    // is worked on the tops of a scalloped round, that round's scallops grown by its height; else a
    // circle of the length it needs
    let o: Outline = { Rc: need / TAU, n: 0, chord: 0, ell: 0, other: need };
    if (scallop) o = scallop;
    else if (kind !== 'ring' && kind !== 'points' && onTops.size === 1) {
      const [j, cnt] = [...onTops][0];
      const p = outl.get(j)!;
      if (p.n && cnt >= 0.8 * st4.length) {
        o = grow(p, h);
        // the grown scallops are this round's: its stitches on a fan's inside tops carry that fan
        const pt = fanTops.get(j);
        if (pt?.size) {
          const tops = new Map<number, number>();
          for (const n of st4) { const a = n.into[0]; if (a && 'node' in a && !a.part && pt.has(a.node)) tops.set(n.id, pt.get(a.node)!); }
          fanTops.set(ri, tops);
        }
      }
    }
    outl.set(ri, o);
    // R5 (v0.4.1) the points this round makes or finishes: each chain run worked back along gets its
    // chains' places (from the run's first chain, at this round's stitch tops), and every radial
    // stitch the place of what it stands on
    if (radial.size) {
      const R = graph.rounds[ri];
      let runStart = -1;
      const runs: number[][] = [];
      for (let id = R.first; id >= 0 && id <= R.last; id++) {
        const m = graph.nodes[id];
        if (plainChain(m)) { if (runStart < 0) { runStart = id; runs.push([]); } runs[runs.length - 1].push(id); } else runStart = -1;
      }
      const anchored = new Set<number>();
      for (const id of radial) { const a = graph.nodes[id].into[0]; if (a && 'node' in a && graph.nodes[a.node].round === ri) anchored.add(a.node); }
      for (const run of runs) {
        if (!run.some((c) => anchored.has(c))) continue;
        run.forEach((c, i) => { pointOf.set(c, run[0]); pointR.set(c, rho + (i + 0.5) * wch); });
      }
      for (const id of [...radial].sort((x, y) => x - y)) {
        const a = graph.nodes[id].into[0] as { node: number };
        if (pointOf.has(a.node)) { pointOf.set(id, pointOf.get(a.node)!); pointR.set(id, pointR.get(a.node)!); }
      }
    }
    // R5 (v0.4.1) a slip stitch worked onto a point (into one of its chains, either side, or on one of
    // its stitches) takes the place of what it is worked into: a later stitch worked into it ("sc in
    // the sl st at the point of the leaf") is out on the point
    {
      const R = graph.rounds[ri];
      for (let id = R.first; id >= 0 && id <= R.last; id++) {
        const m = graph.nodes[id];
        const a = m.type === 'slst' ? m.into[0] : undefined;
        if (!a || !('node' in a) || a.between !== undefined || !pointOf.has(a.node)) continue;
        if (graph.nodes[a.node].type === 'ch' ? a.part && a.part !== 'base' : !!a.part) continue;
        pointOf.set(id, pointOf.get(a.node)!); pointR.set(id, pointR.get(a.node)!);
      }
      // a chain space made on a point — its chains between two nodes of this round on one point (the
      // ch 1 round a leaf's tip) — is out there: a later stitch worked into it sits at their mean place
      for (const s of own) {
        const b = s.chains[0] - 1, f = s.chains[s.chains.length - 1] + 1;
        if (b < R.first || f > R.last || !pointOf.has(b) || pointOf.get(b) !== pointOf.get(f)) continue;
        spAtPoint.set(s.id, (pointR.get(b)! + pointR.get(f)!) / 2);
      }
    }
    // (notation 3.13 N1) a ring made in this round stands off it on its stem (the chains made just
    // before it): its centre that far out from the stitch tops, plus its radius; its cover is round
    // it, and a later round worked into the cover (`sc in 2nd picot of next ring`) sits out there
    for (const s of graph.spaces) {
      if (s.kind !== 'ring' || !s.mid || s.round !== ri || !s.chains.length) continue;
      let stem = 0;
      for (let id = s.chains[0] - 1; stalk.has(id); id--) stem++;
      const rr = (s.chains.length * wch) / TAU;
      const at = rho + stem * wch + rr;
      for (const id of covers.get(s.id) ?? []) { pointOf.set(id, s.chains[0]); pointR.set(id, at + rr + heightOf(params, graph.nodes[id])); }
    }
    if (packW > 0 && c > needMax * (1 + tol) && cMin / needMax - 1 <= tolB) packedTops.add(ri);
    const top = o.Rc;
    const L = own.length ? mean(Ls) : 0;
    const loop = rho + (L > d ? 0.5 * Math.sqrt(L * L - d * d) : 0);
    for (const s of own) spInfo.set(s.id, { top: rho, L: onCourse(s) * wch, d });
    const wBar = st4.length ? sumW / st4.length : wch;
    return { eMin, eMax, e, c, cMin, cMax, wBar, loop, fit: { base, rho, need, needMax, top, kind, packed, ...(v044 ? { needLo } : {}) } as CircleFit };
  }
  /** where the stitches worked into chain space `s` sit: m of them spread along the loop (spec v0.4 R1) */
  function loopRadius(s: number, m: number): number {
    const at = spAtPoint.get(s);
    if (at !== undefined) return at;
    const info = spInfo.get(s);
    if (!info) return loop4.get(graph.spaces[s]?.round ?? -1) ?? NaN;
    return info.top + loopRise(info.L, info.d, m);
  }

  const out: RoundFlatness[] = [];
  let rPrev = firstRing ? (firstRing.chains.length * wch) / TAU : 0;
  let loopPrev4 = rPrev;
  let rhoPrev = rPrev, cPrev = 0, k = 0, countPrev = -1;
  // the polygon's own track: apothem handed on, and the previous round's stitch-top apothem
  let aPrev = NaN, aTopPrev = NaN, needPrev = NaN;

  /**
   * Rings made mid-round standing on round ri, whose stitch tops are at radius `top`: each ring of R
   * chains, covered, is about (R+2)/π cover-stitch widths across; its centre stands at top + its
   * stem + half that. n rings fit side by side when the n-gon through their centres has sides at
   * least that long. Null for fewer than two rings.
   */
  function ringCrowding(ri: number, top: number) {
    const rings = graph.spaces.filter((s) => s.kind === 'ring' && s.mid && s.chains.length && s.round === ri);
    if (rings.length < 2) return null;
    const sc = stitchParam(params, 'sc').width;
    let D = 0, rc = 0, wSum = 0;
    for (const s of rings) {
      const cov = (covers.get(s.id) ?? []).map((i) => graph.nodes[i]).filter((n) => stitchCounting(n));
      const w = cov.length ? mean(cov.map(W)) : sc;
      const d = ((s.chains.length + 2) / Math.PI) * w;
      let stem = 0;
      for (let id = s.chains[0] - 1; id >= 0 && stalk.has(id); id--) stem++;
      D += d; rc += top + stem * wch + d / 2; wSum += w;
    }
    const n = rings.length;
    D /= n; rc /= n;
    const need = n * D, have = n * 2 * rc * Math.sin(Math.PI / n);
    return { n, need, have, ratio: need / have, w: wSum / n };
  }

  for (const round of graph.rounds) {
    const b = borders.get(round.index);
    if (b) { out.push(b); continue; }
    const nodes: Node[] = round.first < 0 ? [] : graph.nodes.slice(round.first, round.last + 1);
    const st = nodes.filter((n) => stitchCounting(n) && !offCourse.has(n.id));
    // A turning chain that counts as X occupies the course like an X (flatness.md).
    const sumW = st.reduce((a, n) => a + stitchParam(params, n.countsAs ?? n.type).width, 0);
    const spaceIds = new Set<number>();
    let nCh = 0;
    for (const n of nodes) if (n.type === 'ch' && chspOf.has(n.id) && !stalk.has(n.id)) { nCh++; spaceIds.add(chspOf.get(n.id)!); }
    const base: RoundFlatness = {
      round: round.index, label: round.label, class: 'n/a', eMin: 0, eMax: 0, e: 0, stitchesOff: 0,
      rho: rhoPrev, r: rPrev, g: NaN, cMin: 0, cMax: 0, c: 0, stitchesNominal: 0, slackOnly: false, closing: false, afterBlocking: false, message: tiled && round.kind === 'round' ? `${round.label}: a border round corner-to-corner tiles — the stitch-count check does not apply.` : `${round.label}: not worked in the round — flatness does not apply.`,
      shape: round.kind === 'round' ? 'circle' : 'rows',
    };
    if (!inRound || round.kind !== 'round' || (st.length === 0 && nCh === 0)) { out.push(base); continue; }
    k++;
    const hBar = mean(st.map((n) => heightOf(params, n)));
    // (notation 3.15) a knot stitch is a loop drawn out its length along the course, slack as a chain's
    let knots = 0;
    for (const n of nodes) if (n.tag === 'knot') knots += knotLength(n);
    const cMax = sumW + nCh * wch + knots, cMin = sumW + (nCh * wch + knots) * slack, c = sumW + (nCh * wch + knots) * nominal;
    const magicStart = k === 1 && rPrev === 0;
    const rho = magicStart ? Math.max(hBar, c / TAU) : rPrev + hBar;
    const riseFor = (need: number) => {
      if (spaceIds.size === 0) return 0;
      const d = Math.max(0, need - sumW) / spaceIds.size;
      const L = (nCh / spaceIds.size) * wch;
      return L > d ? 0.5 * Math.sqrt(L * L - d * d) : 0;
    };
    const rise = riseFor(TAU * rho);
    const wBar = st.length ? sumW / st.length : wch;
    // closing: fewer stitches than the round before. Not for a lace round whose count drops because
    // it is mostly chain bars (its chains at least as long as its stitches: `sc in picot, ch 9` x6
    // over 84 sts, clusters joined by ch 4): it is judged by its length like any other round
    const lace = nCh * wch * nominal >= sumW;
    const decreasing = countPrev >= 0 && round.stitchCount < countPrev && !lace;

    // ---- which rule: the n-gon rule from the polygon's first cornered round on (not for a
    // round 1 worked into a magic ring, which is flat by construction)
    // A polygon's base round — round 1 into a chain ring with n chain spaces, as a granny
    // square's "(3 dc, ch 2) x4 in ring": its spaces are the corners the next round works into —
    // is judged against the n-gon from the centre too.
    const baseRound = !!poly && round.index === poly.from - 1 && k === 1 && !magicStart && spaceIds.size === poly.n;
    const isPoly = !!poly && (round.index >= poly.from || baseRound) && !magicStart;
    let need = TAU * rho, tolK = tol, top = rho, polygon: PolygonDetail | undefined;
    let sideInc = NaN, cornerNow: { ids: number[] } | null = null;
    let polyRise = 0, ownPerCorner = 0, polyCorner = new Set<number>();
    if (isPoly) {
      const nP = poly!.n, T = Math.tan(Math.PI / nP);
      const first = !Number.isFinite(aPrev);
      const gs = poly!.groups.get(round.index) ?? cornerGroups(graph, round.index, v044);
      const groups = gs.length === nP ? gs : [];
      const inCorner = new Set(groups.flat());
      polyCorner = inCorner;
      const side = st.filter((n) => !inCorner.has(n.id));
      const sideH = groups.length && side.length ? side.map((n) => heightOf(params, n)) : [hBar];
      // a squaring round after two or more circle rounds (circle-to-square): judged against the
      // polygon it makes — apothem at the middle of a side, where its shortest stitches are
      const transition = first && k > 2;
      let a: number;
      if (baseRound) {
        a = rho;
        need = 2 * nP * a * T;
      } else if (transition) {
        a = rPrev + Math.min(...sideH);
        need = 2 * nP * a * T;
      } else {
        // the polygon rule, accumulated: each round adds 2·n·Δa·tan(π/n) to the perimeter the
        // round below needed. The first polygon round grows from the round below's own course and
        // from its stitch tops: that round's chain loops are where the corners are made (a granny
        // square's ch-2 corners), not a rise of the whole edge.
        a = (first ? rhoPrev : aPrev) + mean(sideH);
        need = (first ? cPrev : needPrev) + 2 * nP * T * (a - (first ? rhoPrev : aTopPrev));
      }
      if (first) aTopPrev = rhoPrev;
      // ±1 stitch per corner, or ±tol, whichever is larger (the polygon rule's tolerance)
      tolK = Math.max(tol, (nP * wBar) / need);
      top = a;
      // loops along the sides stand out and push the next round out; the corner groups' chain
      // spaces are the corners themselves (they make the polygon's points, not a rise of its edge)
      {
        // (v0.4.4 a group split at the seam spans the join, `groupSpans`, not the whole round)
        const lo = v044 ? groups.flatMap((gr) => groupSpans(graph, gr, true)) : groups.map((gr) => [gr[0], gr[gr.length - 1]] as [number, number]);
        // (inclusive: an arc corner's group is its own chains — corners.ts `guidedArcs`; a stitch
        // group never starts or ends with a chain of a space)
        const inCornerSpan = (id: number) => { for (const [a, b] of lo) if (id >= a && id <= b) return true; return false; };
        const sideSp = new Set<number>();
        let sideCh = 0, cornerCh = 0;
        for (const n of nodes) {
          if (n.type !== 'ch' || !chspOf.has(n.id)) continue;
          if (inCornerSpan(n.id)) cornerCh++; else { sideCh++; sideSp.add(chspOf.get(n.id)!); }
        }
        if (sideSp.size) {
          const d = Math.max(0, need - sumW - cornerCh * wch * nominal) / sideSp.size;
          const L = (sideCh / sideSp.size) * wch;
          polyRise = L > d ? 0.5 * Math.sqrt(L * L - d * d) : 0;
        }
      }
      // this round's own growth against its own requirement, per corner (for the corner edit)
      ownPerCorner = (transition || baseRound ? c - need : (c - cPrev) - (need - (first ? cPrev : needPrev))) / nP / wBar;
      if (groups.length) {
        // increases along the sides (not in the corners): side stitches minus the stitches of the round below they use
        const anchors = new Set<string>();
        let nS = 0;
        for (const n of side) {
          if (!n.into.length || !n.into.every((x) => 'node' in x && !x.part && graph.nodes[x.node]?.round === round.index - 1)) continue;
          nS++;
          for (const x of n.into) anchors.add(anchorId(x));
        }
        sideInc = (nS - anchors.size) / nP;
        cornerNow = { ids: typicalGroup(graph, groups) };
      }
      polygon = { n: nP, apothem: a, need, perCorner: 0, sideIncrease: sideInc, transition };
    }

    let eMax = cMax / need - 1, eMin = cMin / need - 1, e = c / need - 1;
    // v0.4.2 (F5) R3 on a polygon round: side stitches worked one into a chain of a chain space or
    // ring ("sc in each ch of next ch-9 sp") stand as far apart as the chains are long, and can be
    // pushed together along the chain, down to pack_min of their width, as on a circle round. Not
    // stitches worked into the space as a whole (they fan out over it), nor the corner groups: the
    // corners are what the polygon rule measures ("one dc more per corner" still ruffles). A round flat only
    // that way is flat (packed): its stitches are pressed to the polygon's length. They stay pressed
    // in the rounds worked on them: a stitch worked alone into a pressed stitch is as narrow as the
    // column it stands on (the polygon grows from that round's true length; its columns carry).
    let polyPacked = false, carry = 0, packCut = 0;
    if (polygon && v042) {
      const perPlace = new Map<string, number>();
      for (const n of st) { const a = n.into[0]; if (a) perPlace.set(anchorId(a), (perPlace.get(anchorId(a)) ?? 0) + 1); }
      let packW = 0;
      const packable: Node[] = [], carried: [Node, number][] = [];
      for (const n of st) {
        const a = n.into[0];
        if (!a || 'space' in a || polyCorner.has(n.id)) continue;
        if (!a.part && (spaceOfChain.has(a.node) || ringOfChain.has(a.node))) { packW += W(n); packable.push(n); continue; }
        const f = squeeze.get(a.node);
        if (f !== undefined && perPlace.get(anchorId(a)) === 1) { carry += (1 - f) * W(n); carried.push([n, f]); }
      }
      // (as on a circle round, R3: the stitches *may* be pushed together — the least course, not the nominal one)
      const eMin0 = eMin;
      if (carry > 0) eMin = (cMin - carry) / need - 1;
      for (const [n, f] of carried) squeeze.set(n.id, f);
      if (eMin > tolK && packW > 0 && (cMin - carry - (1 - pack) * packW) / need - 1 <= tolK) {
        packCut = (1 - pack) * packW;
        eMin = (cMin - carry - packCut) / need - 1;
        // pressed to the length it needs (at most to pack_min)
        const q = Math.min(1, Math.max(pack, 1 - Math.max(0, cMin - carry - need) / packW));
        for (const n of packable) squeeze.set(n.id, q);
      }
      polyPacked = eMin0 > tolK && eMin <= tolK;
      if (v044 && polyPacked) polygon.packed = true;
    }
    // a plain round of an alternate-round scheme (no corner groups that stand out, and the round
    // grew by less than half of its own requirement): it may lag by that requirement — the next
    // round's corners catch up
    // (only where that decides the verdict, so every other round reads exactly as before)
    let cupTol = tolK;
    // declared polygons only (guided detection): an undeclared piece is judged exactly as before
    const noCornerInc = !!poly?.declared && (!poly.groups.has(round.index) || !!poly.plain?.includes(round.index));
    if (polygon && noCornerInc && !polygon.transition && !baseRound && Number.isFinite(needPrev) && polygon.need > needPrev && eMax < -tolK) {
      const own = polygon.need - needPrev;
      if (c - cPrev < 0.5 * own && eMax >= -(tolK + own / polygon.need)) { polygon.plain = true; cupTol = tolK + own / polygon.need; }
    }
    // ---- v0.4 circle rule (spec/flatness.md v0.4): what the round is worked into, rings, packed
    // stitches, scallops, points and the blocking band. Polygon rounds and rule 'v0.3' read as before.
    const fit = !legacy && !polygon ? circleFit(round.index, st, magicStart) : undefined;
    let cls: ShapeClass = 'flat', off = 0, afterBlocking = false;
    let nominalOff = (c - need) / wBar;
    if (fit) {
      ({ eMin, eMax, e } = fit);
      // (v0.4.4, audit 2026-12-08 §4.1 b) a round of points is judged one-sided: its course without
      // the points' bases is a lower bound of its length (each base takes some course, how much is
      // not measured), so it ruffles when the stitches on the course alone ruffle, and is never
      // called a cup. Up to v0.4.3 it was flat by construction, whatever its count.
      // R6: cup beyond ±tol (unchanged); too full by tol … block_tol lies flat after blocking (pinned
      // out a little larger — the blocking verdict's firm-pinning range), beyond it ruffles
      const points = fit.fit.kind === 'points';
      if (points && v044) { eMax = Math.max(eMax, 0); e = Math.max(e, 0); }
      if (points && !v044) { eMin = eMax = e = 0; /* flat by construction: the points stand off the edge (up to v0.4.3) */ }
      else if (eMax < -tol) { cls = 'cup'; off = (fit.cMax - fit.fit.need) / fit.wBar; }
      // (v0.4.4, audit 2 §7) stitches over the course the ruffle test used (the opened ring)
      else if (eMin > tolB) { cls = 'ruffle'; off = (fit.cMin - (fit.fit.needLo ?? fit.fit.needMax)) / fit.wBar; }
      else if (eMin > tol) { afterBlocking = true; off = (fit.cMin - (fit.fit.needLo ?? fit.fit.needMax)) / fit.wBar; }
      nominalOff = points && (!v044 || fit.c < fit.fit.need) ? 0 : fit.c < fit.fit.need ? (fit.c - fit.fit.need) / fit.wBar : fit.c > fit.fit.needMax ? (fit.c - fit.fit.needMax) / fit.wBar : 0;
    } else if (eMax < -cupTol) { cls = 'cup'; off = (cMax - need) / wBar; }
    else if (eMin > tolK) { cls = 'ruffle'; off = (cMin - carry - packCut - need) / wBar; }
    // rings made mid-round standing side by side on the round: each takes about its covered
    // diameter (R+2)/π stitch widths (R its chains); too many to stand side by side crowd and ruffle
    const crowd = ringCrowding(round.index, fit ? fit.fit.rho : rho);
    if (crowd && crowd.ratio > 1 + tol) {
      cls = 'ruffle'; afterBlocking = false;
      off = (crowd.need - crowd.have) / crowd.w;
      eMin = Math.max(eMin, crowd.ratio - 1); eMax = Math.max(eMax, eMin);
    }
    // (v0.4.3, F3) an oval's straight sides only move outward: the stitches standing over them must
    // match the side stitches of the round below (±1 per side or tol); the rest of the growth is the ends'
    let ovalNote = '';
    if (oval && fit && cls === 'flat' && (fit.fit.kind === 'plain' || fit.fit.kind === 'scallop') && !nCh) {
      const side = (k: number) => {
        const R = graph.rounds[k];
        let w = 0, m = 0;
        for (let id = R.first; id >= 0 && id <= R.last; id++) if (oval.get(id) === 'side') { w += stitchParam(params, graph.nodes[id].countsAs ?? graph.nodes[id].type).width; m++; }
        return { w, m };
      };
      const now = side(round.index), below = round.index >= 2 ? side(round.index - 1) : { w: 0, m: 0 };
      if (below.m >= 4 && now.m) {
        const wS = now.w / now.m, eS = now.w / below.w - 1, tolS = Math.max(tol, (2 * wS) / below.w);
        const extra = Math.round((now.w - below.w) / wS / 2);
        if (eS > tolS) {
          cls = 'ruffle'; afterBlocking = false; off = (now.w - below.w) / wS; eMin = Math.max(eMin, eS); eMax = Math.max(eMax, eMin);
          ovalNote = `${round.label}: the straight sides will wave — about ${extra === 1 ? '1 stitch' : `${extra} stitches`} per side over the round below (${'+' + Math.round(eS * 100)}%) while the ends fall short; work one stitch in each stitch along the sides and put the increases at the two ends (oval).`;
        } else if (eS < -tolS) {
          cls = 'cup'; afterBlocking = false; off = (now.w - below.w) / wS; eMax = Math.min(eMax, eS); eMin = Math.min(eMin, eMax);
          ovalNote = `${round.label}: the straight sides will pull in — about ${-extra === 1 ? '1 stitch' : `${-extra} stitches`} per side short of the round below (−${Math.round(-eS * 100)}%); work one stitch in each stitch along the sides and put the increases at the two ends (oval).`;
        }
      }
    }
    let g: number;
    if (isPoly) {
      const nP = poly!.n;
      g = k === 1 || top === aTopPrev ? NaN : (c - cPrev) / (2 * nP * Math.tan(Math.PI / nP) * (top - aTopPrev)) - 1;
    } else g = k === 1 || rho === rhoPrev ? NaN : (c - cPrev) / (TAU * (rho - rhoPrev)) - 1;
    // R3: stitches pushed together on the chain they are worked into is ordinary crochet (rings and
    // covered loops always bunch), so a round flat only that way is flat, not "loose"
    const packedFlat = cls === 'flat' && !afterBlocking && (!!fit?.fit.packed || polyPacked) && e > tolK;
    const slackOnly = cls === 'flat' && !afterBlocking && !packedFlat && fit?.fit.kind !== 'points' && (e > tolK || e < -cupTol);
    const closing = cls === 'cup' && (decreasing || eMax < -CLOSING_E);
    let message: string;
    if (cls === 'flat') {
      const n = Math.round(nominalOff);
      const shapeNote = polygon ? `${polygon.transition ? 'squaring round, judged against the ' : ''}${poly!.stadium ? 'rectangle' : shapeName(polygon.n)}${polygon.plain ? '; a plain round — the corners catch up next round' : ''}` : '';
      // (v0.4.4) a round of points flat after blocking or packed says so, as its label does
      if (fit?.fit.kind === 'points' && !(v044 && (afterBlocking || packedFlat))) {
        message = `${round.label} makes points that stand off the edge — they are shaped when the piece is blocked, not by this count.`;
      } else if (afterBlocking) {
        const q = sts(Math.max(1, Math.round(Math.abs(off))));
        message = `${round.label} lies flat after blocking: about ${q} over flat (${pct(eMin)}) — pin it out a little larger to take up the fullness.`;
      } else if (packedFlat) {
        message = `${round.label} lies flat with its stitches pushed together on the chain (${pct(e)} at full stitch width).`;
      } else if (slackOnly && e > CLOSING_E) {
        message = `${round.label} lies flat only if its chain loops take up the slack (${pct(e)} at nominal loop length) — expect long, floppy loops.`;
      } else if (slackOnly && e > 0) {
        message = `${round.label} lies flat only if its chain loops sag a little (${pct(e)} at nominal loop length).`;
      } else if (slackOnly) {
        message = `${round.label} lies flat only if its chain loops are pulled taut (${pct(e)} at nominal loop length) — expect tight, strained loops.`;
      } else if (polygon) {
        message = n === 0 ? `${round.label} lies flat (${shapeNote}).` : `${round.label} lies flat (${shapeNote}; ${n > 0 ? '+' : '−'}${Math.abs(n)} sts, within tolerance).`;
      } else if (fit?.fit.kind === 'scallop' && fit.c > fit.fit.need * (1 + tol)) {
        message = `${round.label} lies flat: its fans scallop the edge (${pct(fit.c / fit.fit.need - 1)} over a smooth circle).`;
      } else {
        message = n === 0 ? `${round.label} lies flat.` : `${round.label} lies flat (${n > 0 ? '+' : '−'}${Math.abs(n)} sts, within tolerance).`;
      }
    } else if (closing) {
      message = decreasing
        ? `${round.label} closes the shape (far under flat) — this is a 3D form, not a flat piece.`
        : `${round.label} is far under flat (${pct(eMax)}) — this is a 3D form (tube, cone or deep bowl), not a flat piece.`;
    } else if (crowd && crowd.ratio > 1 + tol) {
      message = `${round.label} will ruffle: its ${crowd.n} rings are crowded — side by side they need about ${sts(Math.round(crowd.need / crowd.w))} of edge where they stand, the round has about ${Math.round(crowd.have / crowd.w)} (${pct(crowd.ratio - 1)}); make fewer rings or space them further apart.`;
    } else if (polygon) {
      const nP = polygon.n;
      const q = Math.max(1, Math.round(Math.abs(off) / nP));
      // the corner edit fixes this round's own share (earlier rounds have their own edits)
      const own = Math.sign(ownPerCorner) === (cls === 'cup' ? -1 : 1) && Math.abs(ownPerCorner) >= 0.5 ? Math.round(Math.abs(ownPerCorner)) : q;
      const delta = cls === 'cup' ? own : -own;
      const ce = cornerNow ? cornerEdit(graph, params, cornerNow.ids, delta, v044) : undefined;
      polygon.corner = ce;
      const use = ce?.suggest ? `; use ${ce.suggest} in each corner (now ${ce.now})` : cls === 'cup' ? '; use a bigger corner group' : '; use a smaller corner group';
      if (cls === 'ruffle' && !polygon.transition && sideInc >= 1) {
        const sI = Math.round(sideInc);
        message = `${round.label}: the sides will wave — about ${sts(sI)} per side over flat (${pct(eMin)}); work one stitch in each stitch along the sides and keep the increases in the corners.`;
      } else if (cls === 'cup') {
        message = `${round.label}: corners are about ${sts(q)} short — the corners will cup (${pct(eMax)})${use}.`;
      } else {
        message = `${round.label}: corners are about ${sts(q)} over — the corners will ruffle (${pct(eMin)})${use}.`;
      }
    } else if (cls === 'cup') {
      message = `${round.label} will cup: about ${sts(Math.max(1, Math.round(Math.abs(off))))} under flat (${pct(eMax)}).`;
    } else {
      message = `${round.label} will ruffle: about ${sts(Math.max(1, Math.round(Math.abs(off))))} over flat (${pct(eMin)}).`;
    }
    if (ovalNote) message = ovalNote;
    if (polygon) {
      polygon.perCorner = nominalOff / polygon.n;
      // flat only with loose loops: the corner group that takes the slack out
      const loose = slackOnly && Math.abs(nominalOff / polygon.n) >= 0.5 ? -Math.sign(nominalOff) * Math.max(1, Math.round(Math.abs(nominalOff / polygon.n))) : 0;
      if (!polygon.corner && cornerNow) polygon.corner = cornerEdit(graph, params, cornerNow.ids, loose, v044);
    }
    out.push({
      round: round.index, label: round.label, class: cls, eMin, eMax, e, stitchesOff: off, rho, r: rho + rise, g, cMin, cMax, c,
      stitchesNominal: nominalOff, slackOnly, closing, afterBlocking, message, shape: polygon ? 'polygon' : 'circle', ...(polygon ? { polygon } : {}),
      ...(fit ? { fit: fit.fit } : {}),
      ...(crowd ? { rings: { n: crowd.n, need: crowd.need, have: crowd.have, crowded: crowd.ratio > 1 + tol } } : {}),
    });
    // the v0.4 track: a polygon round hands on the v0.3 radii (polygons do not return to circles)
    if (!fit) outl.set(round.index, { Rc: rho, n: 0, chord: 0, ell: 0, other: TAU * rho });
    loop4.set(round.index, fit ? fit.loop : rho + rise);
    top4.set(round.index, fit ? fit.fit.rho : rho);
    loopPrev4 = fit ? fit.loop : rho + rise;
    countPrev = round.stitchCount;
    // rho / r stay the circle rule's (the chart's radii and the sim read them); a polygon keeps its own apothem track
    rPrev = rho + rise; rhoPrev = rho; cPrev = c;
    // after a squaring round the polygon grows from what that round actually made (as the blanket studio does)
    if (polygon) { aTopPrev = polygon.apothem; aPrev = polygon.apothem + (baseRound ? 0 : polyRise); needPrev = polygon.transition || baseRound ? c : need; }
  }
  const real = out.filter((r) => r.class !== 'n/a');
  const dev = (r: RoundFlatness) => (r.class === 'cup' ? -r.eMax : r.class === 'ruffle' ? r.eMin : 0);
  const bad = real.filter((r) => r.class !== 'flat').sort((a, b) => dev(b) - dev(a));
  const rule: FlatnessReport['rule'] = poly
    ? { shape: 'polygon', name: poly.stadium ? 'rectangle' : shapeName(poly.n), source: poly.declared ? 'declared' : 'detected' }
    : borders.size ? { shape: 'border', name: 'border', source: 'detected' }
      : !inRound ? { shape: 'rows', name: tiled ? 'tiles' : 'rows', source: 'default' }
        : { shape: 'circle', name: 'circle', source: graph.shape?.n === 0 ? 'declared' : 'default' };
  return { rounds: out, final: real.length ? real[real.length - 1].class : 'n/a', worst: bad[0] ?? null, applicable: real.length > 0, polygon: poly, rule };
}

/**
 * The outline of a round's stitch tops (v0.4): a circle of radius Rc whose course is `other` plus
 * n scallops, each an arc of length `ell` over a chord `chord` (n = 0: a plain circle).
 */
interface Outline { Rc: number; n: number; chord: number; ell: number; other: number }

/**
 * The same outline grown outward by h (the next round's stitches on its tops): the circle part
 * scales with the radius; each scallop keeps any length beyond a half circle (a petal's sides) and
 * its tip flattens — an arc over the grown chord with its radius grown by h (neighbouring
 * scallops meet at their cusps).
 */
function grow(o: Outline, h: number): Outline {
  if (!o.n || o.Rc <= 0) return { Rc: o.Rc + h, n: 0, chord: 0, ell: 0, other: TAU * (o.Rc + h) };
  const f = (o.Rc + h) / o.Rc, c2 = o.chord * f;
  const semi = (Math.PI * o.chord) / 2;
  let ell2: number;
  if (o.ell >= semi) ell2 = o.ell - semi + arcOfRadius(c2, o.chord / 2 + h);
  else {
    // the scallop's radius from its chord and length (a minor arc)
    let lo = 1e-9, hi = Math.PI;
    for (let i = 0; i < 60; i++) { const m = 0.5 * (lo + hi); if ((m / 2) / Math.sin(m / 2) < o.ell / o.chord) lo = m; else hi = m; }
    const R = o.ell / (0.5 * (lo + hi));
    ell2 = arcOfRadius(c2, R + h);
  }
  return { Rc: o.Rc + h, n: o.n, chord: c2, ell: Math.max(c2, ell2), other: o.other * f };
}
const grownLength = (o: Outline, h: number) => { const g = grow(o, h); return g.other + g.n * g.ell; };
/** the minor arc of radius R over chord c */
function arcOfRadius(c: number, R: number): number {
  if (R <= c / 2) return (Math.PI * c) / 2;
  return 2 * R * Math.asin(c / (2 * R));
}

/** Length of a circular arc over chord c with sagitta s (0 ≤ s ≤ c/2). */
export function arcLength(c: number, s: number): number {
  if (c <= 0) return 0;
  if (s <= 1e-12) return c;
  const R = (c * c / 4 + s * s) / (2 * s);
  return 2 * R * Math.asin(Math.min(1, c / (2 * R)));
}

/**
 * How far the stitches worked into a chain loop stand out beyond the loop's feet (spec v0.4 R1):
 * a loop of chain length L over a gap d. One stitch pulls it into a V (apex ½√(L² − d²), the v0.3
 * rise); m ≥ 2 stitches spread along it hold it as a circular arc, and they sit at their mean height
 * on that arc — lower than the V apex (docs/flatness_radius_note.md: 5 stitches on a ch-7 loop sit
 * a third lower).
 */
/** Turning angle of a chain loop of length L hung as a circular arc over a gap d (0 when taut). */
export function loopTurn(L: number, d: number): number {
  if (L <= d) return 0;
  if (d <= 1e-9) return 2 * Math.PI;
  let lo = 1e-9, hi = 2 * Math.PI - 1e-9;
  for (let i = 0; i < 60; i++) { const mid = 0.5 * (lo + hi); if ((mid / 2) / Math.sin(mid / 2) < L / d) lo = mid; else hi = mid; }
  return 0.5 * (lo + hi);
}

export function loopRise(L: number, d: number, m: number): number {
  if (L <= d) return 0;
  if (m <= 1) return 0.5 * Math.sqrt(L * L - d * d);
  // arc of length L over chord d: L/d = (θ/2)/sin(θ/2), θ in (0, 2π)
  let theta: number;
  if (d <= 1e-9) theta = 2 * Math.PI - 1e-6;
  else {
    let lo = 1e-9, hi = 2 * Math.PI - 1e-9;
    for (let i = 0; i < 60; i++) { const mid = 0.5 * (lo + hi); if ((mid / 2) / Math.sin(mid / 2) < L / d) lo = mid; else hi = mid; }
    theta = 0.5 * (lo + hi);
  }
  const R = L / theta;
  let sum = 0;
  for (let i = 0; i < m; i++) { const phi = -theta / 2 + (theta * (i + 0.5)) / m; sum += R * (Math.cos(phi) - Math.cos(theta / 2)); }
  return sum / m;
}

const SHAPE_NAMES: Record<number, string> = { 3: 'triangle', 4: 'square', 5: 'pentagon', 6: 'hexagon', 7: 'heptagon', 8: 'octagon' };
const shapeName = (n: number) => SHAPE_NAMES[n] ?? `${n}-gon`;
const sts = (n: number) => `${n} stitch${n === 1 ? '' : 'es'}`;
const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.round(Math.abs(x) * 100)}%`;

/** The corner group most groups look like (a round's first group may hold a beginning cluster or a turning chain). */
function typicalGroup(graph: Graph, groups: number[][]): number[] {
  const sig = (ids: number[]) => ids.map((id) => stName(graph.nodes[id])).join(',');
  const tally = new Map<string, number>();
  for (const gr of groups) tally.set(sig(gr), (tally.get(sig(gr)) ?? 0) + 1);
  let best = groups[0];
  for (const gr of groups) if ((tally.get(sig(gr)) ?? 0) > (tally.get(sig(best)) ?? 0) || ((tally.get(sig(gr)) ?? 0) === (tally.get(sig(best)) ?? 0) && gr.length > best.length)) best = gr;
  return best;
}

/** Name of a stitch-counting node for a corner group: "dc", "3-dc cl", "puff". */
function stName(n: Node): string {
  if (n.tag === 'cluster') return `${n.into.length}-${n.type} cl`;
  return n.countsAs ?? n.type;
}

/**
 * A corner group (`ids`: its stitch-counting nodes, working order) as a crocheter writes it —
 * "(3 dc, ch 2, 3 dc)", "3 sc", "(2 sc, picot, 2 sc)" — and the group with `delta` more (+) or
 * fewer (−) stitches. A cluster corner changes its chain instead (a cluster is one stitch wide).
 */
export function cornerEdit(graph: Graph, params: ParamSet, ids: number[], delta: number, seam = false): CornerEdit | undefined {
  if (!ids.length) return undefined;
  const lo = ids[0], hi = ids[ids.length - 1];
  /** the group's nodes in working order (v0.4.4: a group split at the seam, round the join) */
  const walk: number[] = [];
  if (seam) walk.push(...spanIds(groupSpans(graph, ids, true)));
  else for (let id = lo; id <= hi; id++) walk.push(id);
  const tally = new Map<string, number>();
  for (const id of ids) tally.set(stName(graph.nodes[id]), (tally.get(stName(graph.nodes[id])) ?? 0) + 1);
  if (tally.size !== 1) return undefined; // mixed stitches: no one-line rewrite
  const X = [...tally.keys()][0];
  const cnt = (k: number) => (k === 1 ? X : `${k} ${X}`);
  // what sits inside the group: chains and picots between the two halves
  const inIds = new Set(ids);
  let before = 0, chains = 0, picot = false, seenMid = false;
  for (const id of walk) {
    const n = graph.nodes[id];
    if (inIds.has(id)) { if (!seenMid) before++; continue; }
    // (v0.4.4) a turning chain at the round's start is not the corner's (a group split at the seam)
    if (n.type === 'ch' && !n.countsAs && !(seam && n.role === 'tch')) { chains++; seenMid = true; }
    else if (n.type === 'picot') { picot = true; seenMid = true; }
  }
  const s = ids.length, after = s - before;
  const mid = chains ? `ch ${chains}` : picot ? 'picot' : '';
  const write = (a: number, m: string, b: number) => (m ? `(${[a ? cnt(a) : '', m, b ? cnt(b) : ''].filter(Boolean).join(', ')})` : cnt(a + b));
  const now = write(mid ? before : s, mid, mid ? after : 0);
  if (!delta) return { now, delta: 0 };
  if (X.endsWith(' cl') && chains) {
    const w = stitchParam(params, graph.nodes[ids[0]].type).width, wc = stitchParam(params, 'ch').width;
    const c2 = Math.max(1, chains + Math.round((delta * w) / wc));
    return c2 === chains ? { now, delta } : { now, suggest: write(before, `ch ${c2}`, after), delta };
  }
  const s2 = s + delta;
  if (s2 < 1) return { now, delta };
  if (!mid) return { now, suggest: cnt(s2), delta };
  const a = Math.ceil(s2 / 2);
  return { now, suggest: write(a, mid, s2 - a), delta };
}

/* --------------------------------------------------------------------------------------------
 * Borders: rounds worked round a piece in rows (spec/flatness.md, "Borders"). The first border
 * round's sides are judged by the edge fit, every border round's corners by the polygon rule,
 * accumulated over the border rounds; later rounds' sides by their growth (polygonCheck).
 * ------------------------------------------------------------------------------------------ */

const EDGE_NAMES = ['Top edge', 'First side (row ends)', 'Bottom (foundation chain)', 'Second side (row ends)'];
const UNIT_NAMES = ['stitch', 'row end', 'foundation ch', 'row end'];
const gcd = (a: number, b: number): number => (b ? gcd(b, a % b) : a);

function borderRounds(graph: Graph, params: ParamSet, nominal: number, seam = false): Map<number, RoundFlatness> {
  const out = new Map<number, RoundFlatness>();
  const lists = borderListsCached(graph);
  if (!lists.size) return out;
  const groupsBy = borderCornerGroups(graph);
  const wch = stitchParam(params, 'ch').width;
  const W = (n: Node) => stitchParam(params, n.countsAs ?? n.type).width;
  const nodesOf = (r: number) => { const R = graph.rounds[r]; return R.first < 0 ? [] : graph.nodes.slice(R.first, R.last + 1); };
  const stOf = (r: number) => nodesOf(r).filter(stitchCounting);
  /** a row's height: the mean stitch height, bobbles (clusters, puffs, popcorns) left out — they stand out of the fabric */
  const BOBBLE = (n: Node) => n.tag === 'cluster' || n.type === 'puff' || n.type === 'popcorn';
  const rowH = (r: number) => { const xs = stOf(r); const ys = xs.filter((n) => !BOBBLE(n)); return mean((ys.length ? ys : xs).map((n) => heightOf(params, n))); };
  /** a row's column width: the mean stitch width (a chain of a chain space spans one column) */
  const colW = (r: number) => mean(stOf(r).map(W)) || wch;
  const entryKey = (e: Entry) => (e.kind === 'space' ? `s${e.space}` : e.kind === 'rowEnd' ? `n${e.node}:side` : e.kind === 'base' ? `n${e.node}:base` : `n${e.node}`);
  /** width of each chain space of a border round, mm (see entryW) */
  const spaceW = new Map<number, number>();
  /** course length of each border round, mm */
  const courseOf = new Map<number, number>();
  const inputs: PolygonInput[] = [];
  const nodeSide = new Map<number, string>();
  let firstRow = -1, lastRow = -1;

  for (const r of [...lists.keys()].sort((a, b) => a - b)) {
    const list = lists.get(r)!;
    const R = graph.rounds[r];
    const edge = graph.rounds[r - 1]?.kind === 'row';
    if (edge) { lastRow = r - 1; firstRow = lastRow; while (firstRow - 1 >= 0 && graph.rounds[firstRow - 1].kind === 'row') firstRow--; }
    const nodes = nodesOf(r);
    const st = nodes.filter(stitchCounting);
    if (!st.length || firstRow < 0) continue;
    // width of what a stitch of this round is worked into (one column of the round below)
    const entryW = (e: Entry): number => {
      if (e.kind === 'stitch') return W(graph.nodes[e.node]);
      if (e.kind === 'space') return spaceW.get(e.space) ?? graph.spaces[e.space].chains.length * (edge ? colW(lastRow) : wch);
      if (e.kind === 'base') return colW(firstRow);
      if (e.kind === 'join' || e.kind === 'picot') return 0;
      return rowH(e.row);
    };
    const at = new Map(list.map((e, i) => [entryKey(e), i] as [string, number]));
    const legsAt = (n: Node) => n.into.map((x) => at.get(anchorId(x))).filter((i): i is number => i !== undefined);
    const worked = new Set<number>();
    for (const n of nodes) for (const i of legsAt(n)) worked.add(i);
    // a chain space is pulled to the width of what it bridges — the entries of the round below
    // passed over between the stitches either side of it, less how far those stitches' groups fan
    // out beyond their own base (a 3-dc group in one stitch covers about three) — or is as long as
    // its chains, whichever is more (the blanket studio's engine measures it the same way)
    const R0 = R.first;
    const fan = new Map<number, number>();
    for (const n of st) { const l = legsAt(n); if (l.length === 1) fan.set(l[0], (fan.get(l[0]) ?? 0) + W(n)); }
    const overhang = (i: number) => Math.max(0, ((fan.get(i) ?? 0) - entryW(list[i])) / 2);
    for (const s of graph.spaces) {
      if (s.round !== r || s.kind !== 'chsp' || !s.chains.length) continue;
      let i1: number | undefined, i2: number | undefined;
      for (let id = s.chains[0] - 1; id >= R0 && i1 === undefined; id--) { const n = graph.nodes[id]; const l = stitchCounting(n) ? legsAt(n) : []; if (l.length) i1 = Math.max(...l); }
      for (let id = s.chains[s.chains.length - 1] + 1; id <= R.last && i2 === undefined; id++) { const n = graph.nodes[id]; const l = stitchCounting(n) ? legsAt(n) : []; if (l.length) i2 = Math.min(...l); }
      let bridged = 0;
      if (i1 !== undefined && i2 !== undefined && i2 > i1 + 1) {
        for (let i = i1 + 1; i < i2; i++) if (!worked.has(i)) bridged += entryW(list[i]);
        bridged = Math.max(0, bridged - overhang(i1) - overhang(i2));
      }
      spaceW.set(s.id, Math.max(s.chains.length * wch, bridged));
    }
    const chW = (id: number) => { const sp = graph.spaces.find((s) => s.round === r && s.kind === 'chsp' && s.chains.includes(id)); return sp ? (spaceW.get(sp.id) ?? 0) / sp.chains.length : 0; };
    const course = st.reduce((a, n) => a + W(n), 0) + graph.spaces.reduce((a, s) => a + (s.round === r && s.kind === 'chsp' ? spaceW.get(s.id) ?? 0 : 0), 0);
    courseOf.set(r, course);

    const groups = (groupsBy.get(r) ?? []).map((ids) => ids.filter((id) => nodeCounts(graph.nodes[id]))).filter((x) => x.length);
    const inCorner = new Set(groups.flat());
    const nC = groups.length;
    const h = mean(st.map((n) => heightOf(params, n)));
    const wR = mean(st.map(W));
    // segment (side) of every list entry: the entries between corner j and corner j+1
    const corners = list.map((e, i) => (e.corner ? i : -1)).filter((i) => i >= 0);
    const seg = list.map((_e, i) => {
      let j = -1;
      for (let q = 0; q < corners.length; q++) if (corners[q] < i) j = q;
      return j < 0 ? corners.length - 1 : j;
    });
    // side names: the edge round's from the perimeter; later rounds' from the nodes they work into
    const segName = new Map<number, string>();
    const segKind = new Map<number, number>();
    for (let j = 0; j < corners.length; j++) {
      const ents = list.filter((e, i) => seg[i] === j && !e.corner);
      if (edge) {
        const sides = ents.map((e) => e.side ?? -1).filter((x) => x >= 0);
        const sk = sides.length ? sides[0] : list[corners[(j + 1) % corners.length]]?.side ?? j;
        segKind.set(j, sk);
        segName.set(j, EDGE_NAMES[sk] ?? `Side ${j + 1}`);
      } else {
        const tally = new Map<string, number>();
        for (const e of ents) {
          const ids = e.kind === 'space' ? graph.spaces[e.space].chains : [e.node];
          for (const id of ids) { const nm = nodeSide.get(id); if (nm) tally.set(nm, (tally.get(nm) ?? 0) + 1); }
        }
        const best = [...tally].sort((a, b) => b[1] - a[1])[0];
        segName.set(j, best ? best[0] : `Side ${j + 1}`);
      }
    }
    // nodes per side; every node of the round inherits the side of the last anchored node before it
    const sideNodes = new Map<number, Node[]>();
    const sideCh = new Map<number, number>();
    let cur = -1;
    for (const n of nodes) {
      if (n.into.length) { const i = at.get(anchorId(n.into[0])); if (i !== undefined) cur = list[i].corner ? -1 : seg[i]; }
      if (cur < 0 || inCorner.has(n.id)) continue;
      nodeSide.set(n.id, segName.get(cur)!);
      if (stitchCounting(n)) { const l = sideNodes.get(cur) ?? []; l.push(n); sideNodes.set(cur, l); }
      else if (n.type === 'ch') sideCh.set(cur, (sideCh.get(cur) ?? 0) + chW(n.id));
    }
    for (const gr of groups) for (const id of gr) nodeSide.set(id, 'corner');
    // corners: what each corner group adds to the course, against the polygon rule
    const cornerOut: BorderCorner[] = [];
    let cornerGrowth = 0;
    const need1 = polygonCornerGrowth(Math.max(3, nC), h);
    for (const ids of groups) {
      const lo = ids[0], hi = ids[ids.length - 1];
      let gw = 0;
      // (v0.4.4 a corner split at the border round's seam: its nodes round the join, not the whole round)
      if (seam) for (const id of spanIds(groupSpans(graph, ids, true))) gw += ids.includes(id) ? W(graph.nodes[id]) : graph.nodes[id].type === 'ch' ? chW(id) : 0;
      else for (let id = lo; id <= hi; id++) gw += ids.includes(id) ? W(graph.nodes[id]) : graph.nodes[id].type === 'ch' ? chW(id) : 0;
      const ti = at.get(anchorId(graph.nodes[lo].into[0]));
      const growth = gw - (ti !== undefined ? entryW(list[ti]) : wR);
      cornerGrowth += growth;
      cornerOut.push({ nodes: ids, growth, need: need1, off: (growth - need1) / wR });
    }
    // the edge fit, per side (first border round)
    const sidesOut: BorderSide[] = [];
    if (edge) {
      for (let j = 0; j < corners.length; j++) {
        const sk = segKind.get(j) ?? j;
        const sn = sideNodes.get(j) ?? [];
        const ents = list.filter((e, i) => seg[i] === j && !e.corner);
        const cornerCols = list.filter((e) => e.corner && e.side === sk);
        const lengthMm = sk === 0 ? list.filter((e) => e.side === 0).reduce((a, e) => a + entryW(e), 0)
          : sk === 2 ? list.filter((e) => e.side === 2).length * colW(firstRow)
            : ents.reduce((a, e) => a + (e.kind === 'rowEnd' ? rowH(e.row) : 0), 0);
        const cover = sn.reduce((a, n) => a + W(n), 0) + (sideCh.get(j) ?? 0) + cornerCols.reduce((a, e) => a + entryW(e), 0);
        const placed = sn.length + cornerCols.length;
        if (!placed || lengthMm <= 0) continue;
        const tally = new Map<string, number>();
        for (const n of sn) tally.set(stName(n), (tally.get(stName(n)) ?? 0) + 1);
        const X = [...tally].sort((a, b) => b[1] - a[1])[0]?.[0] ?? 'sc';
        const units = ents.filter((e) => e.kind !== 'space').length;
        const unit = UNIT_NAMES[sk] ?? 'stitch';
        let rule = `${sn.length} ${X}`;
        if (units) {
          const d = gcd(sn.length, units), a = sn.length / d, b = units / d;
          rule = b === 1 ? `${a} ${X} per ${unit}` : b <= 6 ? `${a} ${X} per ${b} ${unit}s` : `${sn.length} ${X} over ${units} ${unit}s`;
        }
        let fix: string | undefined;
        // (sc or crab stitch along the row ends: the same width, the same ratios — issue N2)
        if ((sk === 1 || sk === 3) && (X === 'sc' || X === 'rsc') && units && sn.length) {
          const fr = fitRowEnds(lengthMm / units, W(sn[0]));
          if (Math.abs(fr.num / fr.den - sn.length / units) > 1e-9) fix = ruleText(fr, X);
        }
        sidesOut.push(edgeFit(segName.get(j)!, placed, lengthMm, cover / placed, rule, fix));
      }
    }
    // the polygon rule over the border rounds, accumulated, on the corner groups' growth; a later
    // round's sides by their own growth (polygonCheck's side check: more than tol of their length)
    const before = courseOf.get(r - 1);
    inputs.push({ label: R.label, cornerGrowth, corners: nC, height: h, ...(edge || before === undefined ? {} : { before, after: course }) });
    const pc = polygonCheck(Math.max(3, nC), inputs, wR)[inputs.length - 1];
    const perSide = pc.perSide;
    const sidesCarry = pc.class !== 'flat' && /sides will/.test(pc.message);
    // the round's verdict: the worst of the corners and (edge round) the sides
    const rel: { cls: ShapeClass; rel: number; off: number }[] = [];
    for (const s of sidesOut) if (s.class !== 'ok') rel.push({ cls: s.class === 'wavy' ? 'ruffle' : 'cup', rel: s.coverMm / s.lengthMm - 1, off: s.off });
    if (pc.class !== 'flat') rel.push(sidesCarry
      ? { cls: pc.class, rel: (pc.perSide * wR * Math.max(1, nC)) / Math.max(1e-9, before ?? course), off: pc.perSide * Math.max(1, nC) }
      : { cls: pc.class, rel: (pc.perCorner * wR) / (need1 * Math.max(1, inputs.length)), off: pc.perCorner * Math.max(1, nC) });
    rel.sort((a, b) => Math.abs(b.rel) - Math.abs(a.rel));
    const worst = rel[0];
    const cls: ShapeClass = worst ? worst.cls : 'flat';
    const big = groups.length ? typicalGroup(graph, groups) : [];
    // the corner edit: this round's own shortfall / excess per corner (earlier rounds have their own)
    const own = cornerOut.length ? cornerOut.reduce((a, c) => a + c.off, 0) / cornerOut.length : 0;
    const step = Math.abs(own) >= 0.5 && Math.sign(own) === Math.sign(pc.perCorner) ? Math.round(Math.abs(own)) : Math.max(1, Math.round(Math.abs(pc.perCorner)));
    const delta = pc.class === 'flat' || sidesCarry ? 0 : pc.perCorner < 0 ? step : -step;
    const ce = big.length ? cornerEdit(graph, params, big, delta, seam) : undefined;
    let cornerMessage = pc.message;
    if (ce?.suggest) cornerMessage = cornerMessage.replace(/; use a (bigger|smaller) corner group\.$/, `; use ${ce.suggest} in each corner (now ${ce.now}).`);
    let message: string;
    if (cls === 'flat') {
      const q = Math.round(Math.abs(pc.perCorner) * 10) / 10;
      message = `${R.label} lies flat: ${edge ? 'every side fits its edge and ' : ''}the corners lie flat${q >= 0.5 ? ` (${pc.perCorner > 0 ? '+' : '−'}${q} st per corner, within tolerance)` : ''}.`;
    } else {
      const sides = sidesOut.filter((s) => s.class !== 'ok').map((s) => s.message);
      const parts = sides.length ? [`${R.label} — ${sides.join(' ')}`] : [];
      if (pc.class !== 'flat') parts.push(cornerMessage);
      // corners and sides both off: say so for the sides too
      if (pc.class !== 'flat' && !sidesCarry && before && Math.abs(pc.perSide) >= 1 && Math.abs((pc.perSide * wR * Math.max(1, nC)) / before) > simConfig.flatness.tol) {
        const q = Math.round(Math.abs(pc.perSide) * 10) / 10;
        parts.push(`The sides will ${pc.perSide > 0 ? 'wave' : 'pull in'} too — about ${q} stitches per side ${pc.perSide > 0 ? 'more' : 'fewer'} than they need.`);
      }
      message = parts.join(' ');
    }
    const e = worst ? worst.rel : 0;
    out.set(r, {
      round: r, label: R.label, class: cls, eMin: e, eMax: e, e, stitchesOff: worst ? worst.off : 0, rho: 0, r: 0, g: NaN,
      cMin: course, cMax: course, c: course, stitchesNominal: worst ? worst.off : 0, slackOnly: false, closing: false, afterBlocking: false, message, shape: 'border',
      border: { edge, sides: sidesOut, corners: cornerOut, perCorner: pc.perCorner, perSide, cornerClass: pc.class, cornerMessage, ...(ce ? { corner: ce } : {}) },
    });
  }
  return out;
}

export { roundFeatures, roundTypeOf, type RoundType, type RoundFeatures } from './roundtype';

/**
 * The verdict a person reads for a round (spec/flatness.md v0.4 §"Outcome"): "flat", "flat after
 * blocking", "flat (packed)" (stitches must sit tight on the chain), "flat (loose loops)" (the chain
 * loops must sag), "ruffle", "cup" — or "n/a".
 */
export type VerdictLabel = 'flat' | 'flat after blocking' | 'flat (packed)' | 'flat (loose loops)' | 'ruffle' | 'cup' | 'n/a';
export function verdictLabel(r: Pick<RoundFlatness, 'class' | 'slackOnly' | 'afterBlocking' | 'fit' | 'e'> & Partial<Pick<RoundFlatness, 'polygon'>>): VerdictLabel {
  if (r.class !== 'flat') return r.class;
  if (r.afterBlocking) return 'flat after blocking';
  if (r.slackOnly) return 'flat (loose loops)';
  // (a polygon round marks `packed` under rule v0.4.4 only: earlier reports read as before)
  if (r.polygon?.packed) return 'flat (packed)';
  return r.fit?.packed && r.e > simConfig.flatness.tol ? 'flat (packed)' : 'flat';
}
