/**
 * Surface of revolution → crochet pattern (amigurumi). Pure; no DOM.
 *
 * Rounds lie along the surface: the profile is walked by ARC LENGTH in steps of one round height
 * h, so round k sits at s_k = k·h and wants N_k = round(2π·r(s_k) / w) stitches. That is the
 * AmiGo / Igarashi idea (rounds = level sets of distance from the start, constant stitch width
 * along each) reduced to a surface of revolution. Arc-length stepping makes flat parts (a base),
 * steep parts and even overhangs (a mushroom's underside) all work: |dr/ds| ≤ 1, so a round never
 * needs more than the flat-disc rate 2πh/w extra stitches.
 *
 * Crochetability limits per round: at most doubling (every stitch an inc), at most halving (every
 * stitch a dec), and at most ≈1.2 × the flat rate (more than that ruffles). Where a limit binds the
 * round is clamped and a warning names it. Increases/decreases are spread evenly and staggered
 * (see rounds.ts → spreadEvenly).
 */
import type { ParamSet } from '../params';
import { paramSetById, stitchParam } from '../params';
import { AXIS_MM, distanceToProfile, endStyles, pointAt, sampleProfile, type EndStyle, type Profile, type SampledProfile } from './profile';
import { classifyRounds, roundRange, type ScheduleSection } from './sections';
import { emitPattern, hookLabel, spreadEvenly, compressUnits, type AmiStitch, type EmitRound, type Unit } from './rounds';
import { anchorLoopMarks, loopOnly, markedRounds, resolveLoopMarks, roundAtS, type LoopChoice, type LoopMark, type LoopUse, type PartSpec } from './loops';
import { generatePart, NARROW, partPieceName, tightest, type PartResult } from './parts';

const TAU = 2 * Math.PI;

export interface RevolveOptions {
  profile: Profile;
  params: ParamSet;
  stitch?: AmiStitch;
  title?: string;
  /** Stagger increases between rounds (default true). False stacks them (textbook, hexagonal). */
  stagger?: boolean;
  /** Work the first even round after a sharp corner (≥ 45°) in back loops only (default true). */
  crispCorners?: boolean;
  /** Turning angle (degrees) from which a corner is sharp enough for a back-loop round (default 45). */
  cornerDeg?: number;
  /** Rounds marked to be worked in one loop: folds, ridges for attached parts, texture bands (loops.ts). */
  loops?: LoopMark[];
  /**
   * Height of a one-loop round you marked, as a multiple of the round height h. NOMINAL: the default
   * 1 is no adjustment; there is no measured figure. Only rounds in `loops` are adjusted.
   */
  loopHeight?: number;
  /** Magic-ring stitch count (closed start). Default: from the profile, snapped to the flat-disc start. */
  startCount?: number;
  /** 'arc' (default, correct) or 'height': rounds at equal heights — shown for comparison; fails on flat/overhanging parts. */
  stepping?: 'arc' | 'height';
  /** Keep every round a multiple of this (e.g. 6 for symmetric textbook repeats). Default 1: free. */
  repeat?: number;
  /** Closed end: keep decreasing until at most this many stitches remain (default 8). */
  endMax?: number;
  /** Write a `#` comment line before each section of the schedule (default true). */
  sectionComments?: boolean;
  /**
   * How sc decreases are written: 'dec' (default, as before) or 'invdec' (an invisible decrease:
   * through the front loops of the next two stitches). The notation has `invdec` for sc only, so
   * hdc/dc patterns are unchanged (with a note); one-loop rounds keep `dec blo` / `dec flo`.
   */
  decrease?: 'dec' | 'invdec';
}

/** Fewest stitches a magic ring (or any round) is allowed: smaller rings will not close neatly. */
export const MIN_RING = 4;
/**
 * An end narrower than this many stitches around is CLOSED: it starts with a magic ring or ends with
 * a gather. A stitch question (it depends on the gauge), unlike "on the axis" (AXIS_MM, geometry):
 * an end on the axis is always closed; an end a stitch or two off it is closed too.
 */
export const CLOSED_BELOW_STITCHES = 2.5;

export type RoundKind = 'start' | 'inc' | 'dec' | 'even';

export interface RevolveRound {
  /** 1-based round number. */
  n: number;
  count: number;
  prev: number;
  change: number;
  kind: RoundKind;
  /** Arc length of the round's stitch tops along the target profile (mm). */
  s: number;
  target: { r: number; z: number };
  /** 2π r / w before rounding. */
  exact: number;
  /** What the stitch count actually makes. */
  realised: { r: number; z: number };
  /** realised.r − target.r (mm). */
  error: number;
  /** Distance of the realised point from the target curve (mm). */
  distance: number;
  units: Unit[];
  text: string;
  /** Worked in back loops only (a corner round, or a round marked `blo`). */
  blo?: boolean;
  /** The loop this round is worked through, if only one (marked or automatic corner round). */
  loop?: LoopChoice;
  /** Why: an automatic corner round, or the use of a mark. */
  loopUse?: LoopUse | 'corner';
  /** A deliberate fold (corner or `fold` mark): a crease, not smoothed across in the realised profile. */
  fold?: boolean;
  /** Ridges: the part to be worked into the free loops of the round below. */
  ridgeFor?: string;
  /** Round height as a multiple of h (only when a nominal loop height other than 1 applies). */
  heightFactor?: number;
  clamped?: 'double' | 'halve' | 'rate' | 'min';
  /** Rotation used to stagger this round's increases/decreases (0 = textbook start). */
  offset: number;
  /** Which way the round climbs along the axis (+1 up, −1 down: an overhang turning back). */
  dir: number;
  /** Line of this round in the generated text (1-based). */
  line?: number;
}

export interface RevolveWarning {
  severity: 'warning' | 'info';
  code: 'steep' | 'double' | 'halve' | 'min' | 'end' | 'overhang' | 'short' | 'deviation' | 'corner' | 'start' | 'tip' | 'stuffing' | 'loops' | 'repeat' | 'decrease' | 'narrow';
  message: string;
  rounds?: number[];
}

export interface RevolveResult {
  text: string;
  stitch: AmiStitch;
  /** Stitch width and round height used (mm), and the flat-disc rate 2πh/w (stitches per round). */
  w: number; h: number; flatRate: number;
  start: { kind: 'ring'; count: number } | { kind: 'chain'; count: number };
  closedStart: boolean;
  closedEnd: boolean;
  /** Tip style of each end where it lies on the axis (null where the end is open). */
  tips: { start: EndStyle | null; end: EndStyle | null };
  /** The schedule in plain words: consecutive rounds grouped by meridian behaviour. */
  sections: ScheduleSection[];
  rounds: RevolveRound[];
  /** Dense target curve. */
  target: { r: number; z: number }[];
  /** Realised profile: start point + one point per round. */
  realised: { r: number; z: number }[];
  /** Stitches of the body and of every generated part. */
  totalStitches: number;
  /** Rough yarn estimate (mm), ±30%, body and parts (each part's two yarn tails included). */
  yarnMm: number;
  /** Size of what the counts make, body and parts together. */
  dims: { heightMm: number; diameterMm: number };
  /** Size of the drawing, body and parts' lines together. */
  targetDims: { heightMm: number; diameterMm: number };
  maxDistance: number;
  warnings: RevolveWarning[];
  /**
   * Sharp corners of the outline with no fold yet: an offer, never applied by itself. `round` is
   * the round a fold there would be worked on (its bottom edge nearest the corner), `point` the
   * profile point of the corner (anchor a fold to it with `{ at: { point } }`).
   */
  loopProposals: { round: number; angleDeg: number; change: number; point?: number }[];
  /** Free loops left for attached parts: on round `of` (the round below the ridge round). */
  ridges: { round: number; of: number; loop: LoopChoice; loops: number; for: string; part?: PartSpec }[];
  /** Where each entry of `loops` landed for this outline and gauge (null: ignored). */
  loopRounds: ({ from: number; to: number } | null)[];
  /** Parts generated into ridges' free loops (skirts), each its own piece of the pattern. */
  parts: PartResult[];
}

/** Rough yarn per stitch as a multiple of (w + h): a loop count heuristic, not measured. */
const YARN_FACTOR: Record<AmiStitch, number> = { sc: 2.6, hdc: 3.0, dc: 3.2 };

export function flatRate(params: ParamSet, stitch: AmiStitch = 'sc'): number {
  const { width, height } = stitchParam(params, stitch);
  return (TAU * height) / width;
}
/** Magic-ring count of a flat circle: 6 sc / 8 hdc / 12 dc for the nominal sets. */
export function startCountFor(params: ParamSet, stitch: AmiStitch = 'sc'): number {
  return Math.max(3, Math.round(flatRate(params, stitch)));
}

function ranges(ns: number[]): string {
  const out: string[] = [];
  for (let i = 0; i < ns.length;) {
    let j = i;
    while (j + 1 < ns.length && ns[j + 1] === ns[j] + 1) j++;
    out.push(j > i ? `${ns[i]}–${ns[j]}` : `${ns[i]}`);
    i = j + 1;
  }
  return (ns.length > 1 ? 'Rnds ' : 'Rnd ') + out.join(', ');
}

export function revolve(opts: RevolveOptions): RevolveResult {
  const stitch = opts.stitch ?? 'sc';
  const params = opts.params;
  const { width: w, height: h } = stitchParam(params, stitch);
  const rate = (TAU * h) / w;
  const D = startCountFor(params, stitch);
  const rateCap = Math.max(1, Math.round(rate * 1.2));
  const stagger = opts.stagger ?? true;
  const crisp = opts.crispCorners ?? true;
  const endMax = opts.endMax ?? 8;
  // invisible decreases: the notation has them for sc only (spec/notation.md 3.1: `invdec` = sc2tog)
  const invdec = opts.decrease === 'invdec' && stitch === 'sc';
  const sp: SampledProfile = sampleProfile(opts.profile);
  const L = sp.length;
  const warnings: RevolveWarning[] = [];
  const nOf = (r: number) => (TAU * r) / w;
  // optional symmetric repeats: every count a multiple of R (textbook style "*n sc, inc* x6")
  const R = Math.max(1, Math.round(opts.repeat ?? 1));
  // A width under 3/4 of a repeat (x < 0.75 R) has no multiple of R near it: R would be more than
  // 4/3 of it (6 dc around → 12: doubled), worse than the worst rounding to a multiple anywhere else
  // (at 1.5 R, one or two repeats: 4/3). Rounding up would balloon a narrow neck or tube, so such a
  // round gets the count it would have without repeats (at least MIN_RING), and the pattern says
  // that it leaves the repeats.
  // Near a magic ring of R stitches (a cone's tip) the round stays at R as before: the ring itself
  // is the narrowest the piece starts at, and dropping below it only to widen again would be silly.
  // So a round counts as narrow only once the piece has been wider than R (a neck, a closing end),
  // or from an open start (a narrow tube).
  let widerThanR = false;
  const narrow = (x: number) => R > 1 && x < 0.75 * R && widerThanR;
  const snap = (x: number) => (R > 1 ? (narrow(x) ? Math.max(MIN_RING, Math.round(x)) : Math.round(x / R) * R) : Math.round(x));
  const cap = R > 1 ? Math.max(R, Math.floor(rateCap / R) * R) : rateCap;
  /** The rate cap of a round f × h tall (a taller round can widen more before it ruffles). */
  const capFor = (f: number) => {
    if (f === 1) return cap;
    const c = Math.max(1, Math.round(rate * f * 1.2));
    return R > 1 ? Math.max(R, Math.floor(c / R) * R) : c;
  };

  const p0 = pointAt(sp, 0), pL = pointAt(sp, L);
  const closedStart = p0.r <= AXIS_MM || nOf(p0.r) < CLOSED_BELOW_STITCHES;
  const closedEnd = pL.r <= AXIS_MM || nOf(pL.r) < CLOSED_BELOW_STITCHES;
  const styles = endStyles(opts.profile);
  const tips = { start: closedStart ? styles.start : null, end: closedEnd ? styles.end : null };

  // --- arc-length positions of the rounds.
  // G = round(L / h) round heights fit the profile. For a closed end the spacing is stretched to
  // h' = L / G (by at most half a round over the whole piece) so the last round lands one h' before
  // the pole: like the magic ring at the start, the gather closes the last h' (and a sphere comes
  // out symmetric). An open end keeps the true h (a flat disc then gets exactly the flat rate) and
  // ends within h/2 of the drawn length: when the last round falls past the end of the drawing it
  // follows the end tangent (extrapolated), rather than squeezing a short step into a full round —
  // a squeezed last round asks for too few stitches and cups the edge of a flat disc.
  // marked one-loop rounds may be given a nominal height other than h (default: no adjustment).
  // Then the rounds are counted by adding up their real heights (h, or h × loopHeight for a marked
  // round) until the drawn length is reached — as many rounds as come nearest to it.
  const loopH = opts.loopHeight ?? 1;
  const G0 = Math.max(1, Math.round(L / h));
  // loop rounds placed on the outline get their round numbers here, from the plain round spacing
  const K0 = closedEnd ? Math.max(1, G0 - 1) : G0, hs0 = closedEnd ? L / G0 : h;
  let anchored = anchorLoopMarks(opts.loops, Array.from({ length: K0 }, (_, i) => (closedEnd ? Math.min((i + 1) * hs0, L) : (i + 1) * hs0)), sp);
  let marked = markedRounds(anchored.marks);
  const adjust = Number.isFinite(loopH) && loopH > 0 && loopH !== 1 && marked.size > 0;
  /** Height of round n as a multiple of h. */
  const fOf = (n: number) => (adjust && marked.has(n) ? loopH : 1);
  /** Rounds placed by their cumulative heights (loop rounds × loopH): see above. */
  const placeAdjusted = () => {
    // cumulative heights; a closed end also needs one plain round height for the gather
    const tail = closedEnd ? h : 0;
    const cum: number[] = [];
    let best = 1, bestErr = Infinity;
    for (let k = 1, sum = 0; k <= 100000; k++) {
      sum += h * fOf(k);
      cum.push(sum);
      const err = Math.abs(sum + tail - L);
      if (err < bestErr - 1e-9) { bestErr = err; best = k; }
      if (sum + tail > L + 2 * h * Math.max(1, loopH)) break;
    }
    // a closed end lands exactly: the spacing is stretched (or squeezed) by the same factor everywhere
    const scale = closedEnd ? L / (cum[best - 1] + tail) : 1;
    return cum.slice(0, best).map((x) => (closedEnd ? Math.min(x * scale, L) : x));
  };
  let positions: number[];
  if (!adjust) {
    const K = closedEnd ? Math.max(1, G0 - 1) : G0;
    const hs = closedEnd ? L / G0 : h; // an open end needs no exact landing: keep the true round height
    positions = Array.from({ length: K }, (_, i) => (closedEnd ? Math.min((i + 1) * hs, L) : (i + 1) * hs));
  } else {
    positions = placeAdjusted();
    // Taller loop rounds move every round above them, so a mark placed on the outline (75 % up) is
    // anchored again on the rounds as placed, until its round stays put (audit 2: anchored once on
    // the plain spacing, a band of ×1.3 rounds pushed a ridge at 75 % up to 87 %). A few passes settle
    // it; if two placements keep swapping, the last one is kept.
    for (let pass = 0; pass < 8; pass++) {
      const again = anchorLoopMarks(opts.loops, positions, sp);
      const same = JSON.stringify(again.marks) === JSON.stringify(anchored.marks);
      anchored = again;
      if (same) break;
      marked = markedRounds(anchored.marks);
      positions = placeAdjusted();
    }
  }
  const loopMarks = anchored.marks;
  const at = (s: number) => {
    if (s <= L) return pointAt(sp, s);
    const e = pointAt(sp, L);
    return { ...e, r: Math.max(0, e.r + e.tr * (s - L)), z: e.z + e.tz * (s - L) };
  };
  if (opts.stepping === 'height') {
    const z0 = p0.z, zL = pL.z, dir = Math.sign(zL - z0) || 1;
    const KH = Math.max(1, Math.round(Math.abs(zL - z0) / h) - (closedEnd ? 1 : 0));
    const dzs = Math.abs(zL - z0) / (KH + (closedEnd ? 1 : 0));
    positions = [];
    let overhang = false, j = 0;
    for (let k = 1; k <= KH; k++) {
      const zk = z0 + dir * k * dzs;
      while (j < sp.pts.length - 1 && (sp.pts[j].z - zk) * dir < 0) {
        if ((sp.pts[j + 1].z - sp.pts[j].z) * dir < -1e-6) overhang = true;
        j++;
      }
      // between the sample points either side of the height zk (a polyline has only its corners)
      const b = sp.pts[j], a = sp.pts[Math.max(0, j - 1)];
      const dzab = b.z - a.z;
      positions.push(j > 0 && Math.abs(dzab) > 1e-12 && (b.z - zk) * dir >= 0 ? a.s + ((zk - a.z) / dzab) * (b.s - a.s) : b.s);
    }
    for (let q = 1; q < sp.pts.length && !overhang; q++) if ((sp.pts[q].z - sp.pts[q - 1].z) * dir < -1e-3) overhang = true;
    if (overhang) warnings.push({ severity: 'warning', code: 'overhang', message: 'The profile turns back on itself in height; equal-height rounds cannot follow it. Step by arc length instead.' });
  }
  if (L < 2 * h) warnings.push({ severity: 'warning', code: 'short', message: `The profile is shorter than two rounds (${(L / 10).toFixed(1)} cm vs. a round height of ${(h / 10).toFixed(2)} cm).` });

  // --- corners for back-loop rounds
  const cornerMin = opts.cornerDeg === undefined ? Math.PI / 4 : (opts.cornerDeg * Math.PI) / 180;
  const corners = sp.corners.filter((c) => c.angle >= cornerMin);

  // --- stitch counts
  const rounds: RevolveRound[] = [];
  const history: number[][] = [];
  let prev = 0;
  let startInfo: RevolveResult['start'];
  const counts: { count: number; s: number; target: { r: number; z: number }; exact: number; clamped?: RevolveRound['clamped'] }[] = [];
  /** Rounds that could not stay a multiple of R (the step would be more than doubling or halving). */
  const offRepeat: { n: number; count: number; narrow?: boolean }[] = [];
  /** At most doubling, at most halving: what any round can do, whatever the repeats say. */
  const legalise = (n: number, from: number, rn: number) => {
    if (n <= 2 * from && 2 * n >= from) return n;
    const m = Math.min(2 * from, Math.max(Math.ceil(from / 2), n));
    if (R > 1) offRepeat.push({ n: rn, count: m });
    return m;
  };
  if (closedStart) {
    const t = at(positions[0]);
    const exact = nOf(t.r);
    const raw = Math.round(exact);
    // a rounded start within ±1 of the flat-disc count is the flat-disc start (a pole is locally flat);
    // a pointed tip gets its own count, never fewer than MIN_RING
    let n1 = opts.startCount ?? (R > 1 ? R : tips.start === 'rounded' && Math.abs(raw - D) <= 1 ? D : Math.min(2 * D, Math.max(MIN_RING, raw)));
    n1 = Math.max(3, Math.round(n1));
    counts.push({ count: n1, s: positions[0], target: { r: t.r, z: t.z }, exact });
    startInfo = { kind: 'ring', count: n1 };
    if (n1 !== D) warnings.push({ severity: 'info', code: 'start', message: `Starts with ${n1} ${stitch} in the magic ring (a flat start would be ${D}) because the profile begins ${n1 < D ? (tips.start === 'pointed' ? 'as a cone tip' : 'pointed') : 'blunt'}.` });
  } else {
    widerThanR = true; // an open start: its chain is as narrow as the drawing says
    const n0 = Math.max(3, narrow(nOf(p0.r)) ? 0 : R, snap(nOf(p0.r)));
    const t = at(positions[0]);
    // the chain sits at the drawn edge (s = 0); round 1, worked into it, has its tops one round
    // height on and may already increase or decrease into the chains (no one-round lag)
    let n1 = snap(nOf(t.r));
    n1 = Math.min(n0 + cap, 2 * n0, Math.max(n0 - cap, Math.ceil(n0 / 2), MIN_RING, n1));
    if (R > 1 && !narrow(n1)) n1 = Math.round(n1 / R) * R;
    n1 = legalise(n1, n0, 1);
    if (R > 1 && n1 % R) offRepeat.push({ n: 1, count: n1, narrow: true });
    counts.push({ count: n1, s: positions[0], target: { r: t.r, z: t.z }, exact: nOf(t.r) });
    startInfo = { kind: 'chain', count: n0 };
  }
  prev = counts[0].count;
  if (prev > R) widerThanR = true;
  let wasWide = prev > 4;
  const clampBy: Record<string, number[]> = { rate: [], double: [], halve: [], min: [] };
  for (let k = 1; k < positions.length; k++) {
    const t = at(positions[k]);
    const exact = nOf(t.r);
    let n = snap(exact);
    let clamped: RevolveRound['clamped'];
    const last = k === positions.length - 1;
    const floor = last && closedEnd ? Math.min(prev, D) : Math.min(prev, Math.max(MIN_RING, narrow(exact) ? 0 : R));
    const capK = capFor(fOf(k + 1));
    let quietMin = false;
    if (n < floor) { n = floor; clamped = 'min'; quietMin = (last && closedEnd) || !wasWide; }
    if (n - prev > capK) { n = prev + capK; clamped = 'rate'; }
    if (prev - n > capK) { n = prev - capK; clamped = 'rate'; }
    // (else if: a doubling round whose multiple of R rounds down to 0 is still a doubling round;
    // it asks for R and legalise() below caps it at 2 × prev, off the repeats)
    if (n > 2 * prev) { n = R > 1 ? Math.max(R, Math.floor((2 * prev) / R) * R) : 2 * prev; clamped = 'double'; }
    else if (2 * n < prev) { n = R > 1 && !narrow(prev / 2) ? Math.ceil(prev / 2 / R) * R : Math.ceil(prev / 2); if (!(last && closedEnd && Math.round(exact) < n)) clamped = 'halve'; }
    // with repeats of R a small round (a ring of 3 with R = 12) has no legal multiple of R next
    n = legalise(n, prev, k + 1);
    if (R > 1 && n % R && !offRepeat.some((x) => x.n === k + 1)) offRepeat.push({ n: k + 1, count: n, narrow: true });
    if (clamped && !(clamped === 'min' && quietMin)) clampBy[clamped].push(k + 1);
    if (n > 4) wasWide = true;
    if (n > R) widerThanR = true;
    counts.push({ count: n, s: positions[k], target: { r: t.r, z: t.z }, exact, clamped });
    prev = n;
  }
  // closed end: keep decreasing (beyond the profile) until it can be drawn closed
  /** Set when the closing gather is left larger than endMax (only for endMax < 1: the closing rounds can always halve down to one stitch): its size in stitches. */
  let openEnd: number | null = null;
  if (closedEnd) {
    let extra = 0;
    const leftRepeat: { n: number; from: number; to: number }[] = [];
    while (prev > endMax) {
      const capK = capFor(fOf(counts.length + 1));
      let n = Math.max(Math.ceil(prev / 2 / R) * R, prev - capK);
      // with symmetric repeats of R > endMax (dc: 12) no multiple of R is smaller: the closing round
      // leaves the repeats and halves (12 → 6: a decrease in every pair, still evenly spaced)
      if (n >= prev && R > 1) {
        n = Math.max(Math.ceil(prev / 2), prev - capK);
        if (n < prev) leftRepeat.push({ n: counts.length + 1, from: prev, to: n });
      }
      if (n >= prev) break; // a single stitch cannot be decreased further
      counts.push({ count: n, s: L, target: { r: pL.r, z: pL.z }, exact: 0 });
      prev = n; extra++;
    }
    if (prev > endMax) openEnd = prev;
    const rs = counts.slice(-extra).map((_, i) => counts.length - extra + i + 1);
    if (extra === 1) warnings.push({ severity: 'info', code: 'end', rounds: rs, message: `Rnd ${rs[0]}: one more round of decreases closes the end down to ${prev} stitches.` });
    else if (extra > 1) warnings.push({ severity: 'warning', code: 'end', rounds: rs, message: `The profile closes faster than crochet can decrease; ${extra} extra decrease rounds were added, so the end is a little longer than drawn.` });
    for (const x of leftRepeat) warnings.push({ severity: 'info', code: 'end', rounds: [x.n], message: `Rnd ${x.n}: ${x.to} sts is not a multiple of ${R}. No multiple of ${R} is smaller than ${x.from}, so the closing round leaves the symmetric repeats and decreases in every pair (${x.from} → ${x.to}) to close the end neatly.` });
  }
  const steps = offRepeat.filter((x) => !x.narrow), narrows = offRepeat.filter((x) => x.narrow);
  if (steps.length) {
    const rs = steps.map((x) => x.n);
    warnings.push({ severity: 'warning', code: 'repeat', rounds: rs, message: `${ranges(rs)}: cannot stay a multiple of ${R} (the next multiple would be more than doubling or halving the round below), so ${rs.length > 1 ? 'they are' : 'it is'} worked as ${steps.map((x) => x.count).join(', ')} sts.` });
  }
  if (narrows.length) {
    const rs = narrows.map((x) => x.n);
    warnings.push({ severity: 'warning', code: 'repeat', rounds: rs, message: `${ranges(rs)}: the piece is narrower there than 3/4 of a repeat (${0.75 * R} stitches around), so ${rs.length > 1 ? 'they leave' : 'it leaves'} the repeats of ${R} and ${rs.length > 1 ? 'are' : 'is'} worked as ${narrows.map((x) => x.count).join(', ')} sts, as without repeats.` });
  }
  if (clampBy.rate.length) warnings.push({ severity: 'warning', code: 'steep', rounds: clampBy.rate, message: `${ranges(clampBy.rate)}: the profile changes width faster than a flat disc (more than ±${cap} stitches a round would ruffle or pucker). Counts are capped, so the realised shape lags behind the drawing there.` });
  if (clampBy.double.length) warnings.push({ severity: 'warning', code: 'double', rounds: clampBy.double, message: `${ranges(clampBy.double)}: would need more than an increase in every stitch; capped at doubling.` });
  if (clampBy.halve.length) warnings.push({ severity: 'warning', code: 'halve', rounds: clampBy.halve, message: `${ranges(clampBy.halve)}: would need more than a decrease in every pair; capped at halving.` });
  if (clampBy.min.length) warnings.push({ severity: 'info', code: 'min', rounds: clampBy.min, message: `${ranges(clampBy.min)}: the profile is narrower than 4 stitches around; kept at 4 (a closed tube).` });

  // --- units, stagger, direction
  const marks = resolveLoopMarks(loopMarks, counts.length);
  marks.ignored.unshift(...anchored.ignored);
  const usedCorners = new Set<number>();
  const proposals: (RevolveResult['loopProposals'][number] & { corner: number })[] = [];
  prev = startInfo.kind === 'chain' ? startInfo.count : 0;
  let prevTargetZ = p0.z;
  let dir = Math.sign(pL.z - p0.z) || 1;
  for (let i = 0; i < counts.length; i++) {
    const c = counts[i];
    let units: Unit[];
    let offset = 0;
    let kind: RoundKind;
    if (i === 0) {
      units = startInfo.kind === 'chain' ? spreadEvenly(startInfo.count, c.count).units : Array(c.count).fill('st');
      kind = 'start';
    }
    else {
      const res = spreadEvenly(prev, c.count, { stagger, history });
      units = res.units; offset = res.offset;
      if (res.angles.length) history.unshift(res.angles);
      kind = c.count > prev ? 'inc' : c.count < prev ? 'dec' : 'even';
    }
    const dzTarget = c.target.z - prevTargetZ;
    if (Math.abs(dzTarget) > 1e-9) dir = Math.sign(dzTarget);
    prevTargetZ = c.target.z;
    let blo = false;
    const mark = marks.byRound.get(i + 1);
    if (mark) {
      // a fold placed near a corner is that corner's fold: no second automatic one. A ridge or a
      // texture round there is not a fold, so the corner still gets (or is offered) its own.
      if (mark.use === 'fold') {
        const cr = corners.find((co) => !usedCorners.has(co.index) && c.s > co.s && c.s - co.s <= 2.5 * h);
        if (cr) usedCorners.add(cr.index);
      }
    } else if (crisp && kind === 'even') {
      const cr = corners.find((co) => !usedCorners.has(co.index) && c.s > co.s && c.s - co.s <= 2.5 * h);
      if (cr) { blo = true; usedCorners.add(cr.index); }
    }
    const loop: LoopChoice | undefined = mark?.loop ?? (blo ? 'blo' : undefined);
    const text = i === 0
      ? startInfo.kind === 'ring' ? `mr, ${c.count} ${stitch} in ring` : compressUnits(units, stitch, { intoChain: true })
      : blo ? `${stitch} blo in each st around` : compressUnits(units, stitch, mark ? { loop: mark.loop } : invdec ? { dec: 'invdec' } : {});
    const extra: Partial<RevolveRound> = {};
    if (mark) {
      extra.loop = mark.loop; extra.loopUse = mark.use;
      if (mark.loop === 'blo') extra.blo = true;
      if (mark.use === 'fold') extra.fold = true;
      if (mark.use === 'ridge') extra.ridgeFor = mark.for;
      if (adjust && marked.has(i + 1)) extra.heightFactor = loopH;
    } else if (blo) { extra.loop = loop; extra.loopUse = 'corner'; extra.fold = true; }
    rounds.push({
      n: i + 1, count: c.count, prev, change: i === 0 ? c.count : c.count - prev, kind, s: c.s, target: c.target, exact: c.exact,
      realised: { r: 0, z: 0 }, error: 0, distance: 0, units, text, blo: blo || undefined,
      clamped: c.clamped, offset, dir, ...extra,
    });
    prev = c.count;
  }
  // --- realised profile: what the counts make
  const realised = realiseCounts({
    counts: rounds.map((r) => r.count), w, h, closedStart, closedEnd,
    startRadius: startInfo.kind === 'chain' ? (startInfo.count * w) / TAU : 0, z0: p0.z,
    dirs: rounds.map((r) => r.dir), folds: rounds.map((r) => !!r.fold),
    ...(adjust ? { heights: rounds.map((r) => r.heightFactor ?? 1) } : {}),
  });
  rounds.forEach((r, i) => {
    r.realised = realised[i + 1];
    r.error = r.realised.r - r.target.r;
    r.distance = distanceToProfile(sp, r.realised);
  });
  // offers: every sharp corner without a fold, on the round whose bottom edge is nearest it
  const tops = rounds.map((r) => r.s);
  for (const co of corners) {
    if (usedCorners.has(co.index)) continue;
    const rn = roundAtS(co.s, tops);
    if (rn === null) continue;
    proposals.push({ round: rn, angleDeg: Math.round((co.angle * 180) / Math.PI), change: rounds[rn - 1].change, corner: co.index, ...(co.point !== undefined ? { point: co.point } : {}) });
  }
  if (crisp) {
    const missed = corners.filter((co) => !usedCorners.has(co.index));
    if (missed.length) warnings.push({ severity: 'info', code: 'corner', message: `${missed.length === 1 ? 'A sharp corner falls' : `${missed.length} sharp corners fall`} on rounds that change count, so no back-loop round was added there; the corner will be rounded.` });
    const bl = rounds.filter((r) => r.loopUse === 'corner').map((r) => r.n);
    if (bl.length) warnings.push({ severity: 'info', code: 'corner', rounds: bl, message: `${ranges(bl)}: worked in back loops only, which folds the fabric for a crisp corner.` });
  }

  if (opts.decrease === 'invdec' && stitch !== 'sc' && rounds.some((r) => r.units.includes('dec'))) {
    warnings.push({ severity: 'info', code: 'decrease', message: `Decreases are written ${stitch}2tog: the pattern notation has an invisible decrease (invdec) for sc only. Work them as invisible decreases if you like (through the front loops of the next two stitches).` });
  }
  // --- marked one-loop rounds, in plain words
  for (const m of marks.ignored) warnings.push({ severity: 'info', code: 'loops', message: m });
  const ridges: RevolveResult['ridges'] = [];
  const marked1 = rounds.filter((r) => r.loopUse && r.loopUse !== 'corner');
  const groups: RevolveRound[][] = [];
  for (const r of marked1) {
    const g = groups[groups.length - 1];
    const q = g?.[g.length - 1];
    if (q && q.n + 1 === r.n && q.loop === r.loop && q.loopUse === r.loopUse && q.ridgeFor === r.ridgeFor) g.push(r); else groups.push([r]);
  }
  for (const g of groups) {
    const r0 = g[0], rs = g.map((r) => r.n);
    const where = r0.loop === 'flo' ? 'back loops' : 'front loops', side = r0.loop === 'flo' ? 'inside' : 'outside';
    if (r0.loopUse === 'ridge') {
      let withPart = false;
      for (const r of g) {
        const part = marks.byRound.get(r.n)?.part;
        if (part) withPart = true;
        ridges.push({ round: r.n, of: r.n - 1, loop: r.loop!, loops: r.prev, for: r.ridgeFor ?? 'a later part', ...(part ? { part } : {}) });
      }
      warnings.push({ severity: 'info', code: 'loops', rounds: rs, message: `${ranges(rs)}: ${loopOnly(r0.loop!)}, so the ${where} of ${g.map((r) => `Rnd ${r.n - 1} (${r.prev})`).join(', ')} stay free on the ${side} — a ridge to crochet ${r0.ridgeFor} into later. ${withPart ? 'The part is written as its own piece after the body.' : 'Only the ridge is written; the attached part is not generated.'}` });
    } else if (r0.loopUse === 'texture') {
      warnings.push({ severity: 'info', code: 'loops', rounds: rs, message: `${ranges(rs)}: ${loopOnly(r0.loop!)} for texture — a line of free ${where} on the ${side} at every round.` });
    } else {
      warnings.push({ severity: 'info', code: 'loops', rounds: rs, message: `${ranges(rs)}: ${loopOnly(r0.loop!)}, which folds the fabric ${r0.loop === 'flo' ? 'towards you' : 'away from you'} along that round (an edge you marked).` });
    }
  }
  if (adjust && marked1.length) warnings.push({ severity: 'info', code: 'loops', message: `Marked one-loop rounds are taken as ${loopH.toFixed(2)} × the round height. That figure is nominal (your setting), not measured.` });

  // --- honest tips: rounds held at the minimum ring where the drawing is narrower
  const tipNote = (held: RevolveRound[], where: 'start' | 'end') => {
    if (!held.length) return;
    const n = held[0].count;
    const dia = (n * w) / Math.PI;
    const drawnMin = Math.min(...held.map((r) => 2 * r.target.r));
    const off = Math.max(...held.map((r) => r.distance));
    const rs = held.map((r) => r.n);
    warnings.push({
      severity: 'info', code: 'tip', rounds: rs,
      message: `${ranges(rs)}: ${n} sts is the fewest a round can have here, so the ${where === 'start' ? 'tip' : 'closing point'} is blunter than drawn — `
        + `about ${(dia / 10).toFixed(1)} cm across where the drawing is ${drawnMin < 1 ? 'a point' : `${(drawnMin / 10).toFixed(1)} cm`}`
        + `${off >= 0.5 ? `, up to ${(off / 10).toFixed(1)} cm off the drawing` : ''}. Stuffing rounds it further; for a sharper point, stuff the tip very firmly.`,
    });
  };
  const heldStart: RevolveRound[] = [];
  if (closedStart && tips.start === 'pointed') {
    for (const r of rounds) { if (r.count - r.exact > 0.5 && r.count <= Math.max(MIN_RING, R)) heldStart.push(r); else break; }
    tipNote(heldStart, 'start');
  }
  if (closedEnd && tips.end === 'pointed') {
    const held: RevolveRound[] = [];
    for (let i = rounds.length - 1; i > 0; i--) {
      const r = rounds[i];
      if (r.exact === 0) continue; // closing rounds beyond the profile
      if (r.count - r.exact > 0.5 && r.count <= Math.max(MIN_RING, R)) held.unshift(r); else break;
    }
    tipNote(held, 'end');
  }

  // --- the schedule in plain words
  const startText = startInfo.kind === 'chain'
    ? `open start — chain ring of ${startInfo.count}${rounds[0].count !== startInfo.count ? `, ${rounds[0].count} sts in Rnd 1` : ''}`
    : tips.start === 'pointed' && startInfo.count < D - 0.5
      ? `pointed tip — magic ring of ${startInfo.count}${heldStart.length > 1 ? `, held at ${startInfo.count} (the fewest a round takes)` : heldStart.length ? ' (the fewest a ring takes)' : ''}`
      : `${tips.start === 'pointed' ? 'flat start' : 'rounded start'} — magic ring of ${startInfo.count}${startInfo.count === D ? ', like a flat circle' : ''}`;
  const sections = classifyRounds(rounds.map((r) => ({
    n: r.n, count: r.count, change: r.change, blo: r.fold,
    ...(r.loop ? { loop: r.loop, loopNote: loopNoteOf(r) } : {}),
    ...(r.heightFactor !== undefined ? { heightFactor: r.heightFactor } : {}),
  })), rate, startText, Math.max(1, heldStart.length));

  // --- what stuffing will do (closed pieces get stuffed)
  if (closedEnd) {
    const ofKind = (...k: string[]) => sections.filter((x) => k.includes(x.kind));
    for (const f of ofKind('flat')) {
      const dia = (rounds[f.to - 1].count * w) / Math.PI;
      warnings.push({ severity: 'info', code: 'stuffing', rounds: [f.from, f.to], message: `${roundRange(f.from, f.to)} make a flat ${f.from === 2 && closedStart ? 'base' : 'part'}. Stuffing pushes flat fabric out into a shallow dome. To keep it flat, stuff that end lightly or put a stiff disc about ${(dia / 10).toFixed(1)} cm across inside before closing.` });
    }
    const cones = ofKind('cone', 'narrowing').filter((x) => x.to - x.from >= 2);
    if (cones.length) warnings.push({ severity: 'info', code: 'stuffing', rounds: cones.map((x) => x.from), message: `${cones.map((x) => roundRange(x.from, x.to)).join(', ')}: stuffing pushes straight cone sides outward a little (they bulge) and rounds the point. Stuff the tip first, firmly, in small pieces.` });
    if (rounds.some((r) => r.fold)) warnings.push({ severity: 'info', code: 'stuffing', message: 'Stuffing pulls corners round. The back-loop round keeps a visible fold line, but not a sharp edge.' });
  }

  // --- deviation
  const maxDistance = Math.max(0, ...rounds.map((r) => r.distance));
  const tb = boundsOf(sp.pts);
  const size = Math.max(tb.height, tb.diameter);
  if (maxDistance > Math.max(1.5 * h, 0.08 * size)) {
    const worst = rounds.reduce((a, b) => (b.distance > a.distance ? b : a));
    warnings.push({ severity: 'warning', code: 'deviation', rounds: [worst.n], message: `The realised shape departs from the drawing by up to ${(maxDistance / 10).toFixed(1)} cm (Rnd ${worst.n}). Features smaller than a few rounds cannot be resolved at this gauge.` });
  }

  // --- text
  const emitRounds: EmitRound[] = rounds.map((r) => ({ count: r.count, text: r.text }));
  if (opts.sectionComments ?? true) for (const sec of sections) emitRounds[sec.from - 1].before = [sec.text];
  for (const rd of ridges) {
    emitRounds[rd.round - 1].before = [...(emitRounds[rd.round - 1].before ?? []),
      `Ridge: worked in ${loopOnly(rd.loop)}; the ${rd.loops} ${rd.loop === 'flo' ? 'back' : 'front'} loops of Rnd ${rd.of} stay free for ${rd.for}.`];
  }
  if (closedEnd && rounds.length > 2) {
    let t = rounds.length - 1;
    while (t > 0 && rounds[t - 1].count > rounds[t].count) t--; // start of the final decreasing tail
    let at = t;
    while (at < rounds.length - 1 && rounds[at].count > 3 * D) at++;
    at = Math.min(at, rounds.length - 1);
    emitRounds[at].before = [...(emitRounds[at].before ?? []), 'Stuff firmly now, while the opening is still wide enough; top up as you go.'];
  }
  emitRounds[emitRounds.length - 1].trailing = 'fasten off';
  const header: [string, string][] = [
    ['title', opts.title ?? 'Amigurumi shape'],
    ['terms', 'US'],
    ['yarn', params.yarn_weight],
    ['hook', hookLabel(params.hook_mm)],
  ];
  if (paramSetById(params.id)) header.push(['params', params.id]);
  header.push(['source', 'generated (surface of revolution)'], ['license', 'CC0-1.0']);
  header.push(['notes', `Continuous spiral rounds; mark the first stitch of each round. Gauge: ${stitch} ${w.toFixed(1)} mm wide x ${h.toFixed(1)} mm tall.`]);
  const preamble = [
    `Rounds follow the profile by arc length (one ${stitch} height apart); ${stagger ? 'increases and decreases are staggered between rounds so they do not stack into corners' : 'increases are stacked (textbook, gives a slightly polygonal shape)'}.`,
  ];
  const after = closedEnd
    ? [openEnd === null
      ? 'Leave a 20 cm tail, weave it through the front loops of the last round and pull tight to close.'
      : `Leave a 20 cm tail, weave it through the front loops of the last round (${openEnd} stitch${openEnd === 1 ? '' : 'es'}, an opening about ${((openEnd * w) / Math.PI / 10).toFixed(1)} cm across) and pull tight; it will not close fully, so stitch it shut.`]
    : ['Weave in the ends.'];
  // --- parts worked into the ridges' free loops, each its own piece
  const parts: PartResult[] = [];
  for (const rd of ridges) {
    if (!rd.part) continue;
    const name = partPieceName(rd.for, ['Body', ...parts.map((x) => x.name)]);
    const part = generatePart({
      spec: rd.part, name, of: rd.of, ridge: rd.round, loop: rd.loop, loops: rd.loops,
      attach: realised[rd.of] ?? realised[realised.length - 1], w, h, stitch, stagger, body: 'Body',
      back: rd.part.down === (realised[realised.length - 1].z > realised[0].z),
    });
    parts.push(part);
    for (const n of part.notes) warnings.push({ severity: 'info', code: 'loops', message: n });
    const t = rd.loop === 'blo' ? tightest(part.realised, realised) : null;
    if (t && t.ratio >= NARROW) warnings.push({ severity: 'warning', code: 'narrow', message: `The ${name.toLowerCase()} is narrower than the body beside it: about ${((TAU * t.part) / 10).toFixed(1)} cm around, where the body is ${((TAU * t.body) / 10).toFixed(1)} cm. It may bunch up at the join instead of hanging. Flare it more, make it shorter, or start it where the body is wider.` });
  }
  for (const rd of ridges) {
    const lp = rd.loop === 'flo' ? 'back' : 'front';
    const made = parts.find((x) => x.ridge === rd.round);
    if (made) { after.push(`${made.name}: see piece ${made.name} below, worked into the free ${lp} loops of Rnd ${rd.of}.`); continue; }
    after.push(`${rd.for.charAt(0).toUpperCase()}${rd.for.slice(1)}: join yarn in any free ${lp} loop of Rnd ${rd.of} and work into its ${rd.loops} free ${lp} loops (for example, sc in each free loop around), then continue in rounds as that part needs. Not generated here.`);
  }
  const { text, roundLine } = emitPattern({
    header, preamble, rounds: emitRounds, after,
    foundation: startInfo.kind === 'chain' ? `ch ${startInfo.count}, join with sl st in first ch` : undefined,
    ...(parts.length ? { bodyName: 'Body', pieces: parts.map((x) => ({ name: x.name, before: x.before, rounds: x.emit })) } : {}),
  });
  rounds.forEach((r, i) => { r.line = roundLine[i]; });

  // --- totals
  // the parts are worked too: their stitches, their yarn (each joins new yarn: two more 20 cm
  // tails) and their size count with the body's (audit 2: they were left out)
  const chains = startInfo.kind === 'chain' ? startInfo.count : 0;
  const partSts = parts.map((p) => p.rounds.reduce((a, r) => a + r.count, 0));
  const totalStitches = rounds.reduce((a, r) => a + r.count, 0) + partSts.reduce((a, b) => a + b, 0);
  const ch = stitchParam(params, 'ch'), sc = stitchParam(params, 'sc');
  const rscSts = parts.reduce((a, p) => a + (p.spec.edge === 'rsc' ? p.rounds[p.rounds.length - 1].count : 0), 0);
  const yarnMm = (totalStitches - rscSts) * YARN_FACTOR[stitch] * (w + h) + rscSts * YARN_FACTOR.sc * (sc.width + sc.height)
    + chains * 2.2 * (ch.width + ch.height) + 2 * 200 * (1 + parts.length);
  const rb = boundsOf([...realised, ...parts.flatMap((p) => p.realised)]);
  const tbAll = parts.length ? boundsOf([...sp.pts, ...parts.flatMap((p) => p.target)]) : tb;
  return {
    text, stitch, w, h, flatRate: rate, start: startInfo, closedStart, closedEnd, tips, sections, rounds,
    target: sp.pts.map((p) => ({ r: p.r, z: p.z })), realised, totalStitches, yarnMm,
    dims: { heightMm: rb.height, diameterMm: rb.diameter }, targetDims: { heightMm: tbAll.height, diameterMm: tbAll.diameter },
    maxDistance, warnings,
    loopProposals: proposals.filter((p) => !usedCorners.has(p.corner)).map(({ corner: _c, ...p }) => p),
    ridges,
    loopRounds: (loopMarks ?? []).map((m) => {
      if (m.from === undefined) return null;
      const a = Math.max(2, Math.round(Math.min(m.from, m.to ?? m.from))), b = Math.min(rounds.length, Math.round(Math.max(m.from, m.to ?? m.from)));
      return a <= b ? { from: a, to: b } : null;
    }),
    parts,
  };
}

/** What a one-loop round is for, as a short note for the schedule ("" for folds: they are their own section). */
function loopNoteOf(r: RevolveRound): string {
  if (!r.loop || r.fold) return '';
  const lp = r.loop === 'flo' ? 'back' : 'front';
  if (r.loopUse === 'ridge') return `${loopOnly(r.loop)}, ${lp} loops of Rnd ${r.n - 1} left free for ${r.ridgeFor ?? 'a later part'}`;
  return `${loopOnly(r.loop)} (texture)`;
}

export interface RealiseInput {
  /** Stitch count of every round, from round 1. */
  counts: number[];
  w: number;
  h: number;
  closedStart: boolean;
  closedEnd: boolean;
  /** Radius of the start edge (0 for a magic ring; the chain ring's radius for an open start). */
  startRadius: number;
  z0: number;
  /** Per round: +1 if it climbs up the axis, −1 if down (an overhang). */
  dirs: number[];
  /** Per round: a deliberate fold (back loops only) just below it — not smoothed across. */
  folds?: boolean[];
  /** Per round: height as a multiple of h (nominal one-loop height); default 1 everywhere. */
  heights?: number[];
}

/**
 * The meridian the stitch counts make, if every round is a band h_k tall (h, or h × its nominal
 * one-loop height) and its stitches w wide. The count fixes the length of round k's stitch tops, so
 * the round wants the radius ρ_k = N_k·w/2π; consecutive rounds are one band apart along the fabric.
 *
 * A small elastic fit (replacing, in 2026-12, a rule of neighbour averaging plus a 1 % "flat slack"
 * that drew every band steeper than 81.9° as flat and took 16 % off the rise of a 75° band):
 *
 *   minimise  Σ_k (r_k − ρ_k)²  +  Σ_k λ_k·h̄²·(σ_k − 2σ_{k−1} + σ_{k−2})²,     σ_k = (r_k − r_{k−1}) / h_k,
 *
 * over the radii r_1..r_K (r_0 is the ring's centre or the chain ring). The first term keeps each
 * round at the radius its count makes; the second is a bending penalty on the change of CURVATURE
 * (the second difference of the slope σ = sin α along three neighbouring bands): a steady curve
 * (a cone, a dome, a bead's rim) costs nothing, a zig-zag of rounding costs a lot. Each band then rises Δz_k = ±√(h_k² − Δr_k²), so the drawn
 * curve has total arc length Σ h_k: the bands keep their length. A band asked to widen by more than
 * its height cannot (it would ruffle) and is drawn flat. There is no flat slack and no dead zone.
 *
 * The bending weight is robust (iteratively reweighted, Huber): a change of up to about one stitch
 * (the rounding of counts: +1, +2, +1, +2 for 1.5 a round) is penalised fully (λ = 0.25) and smoothed
 * away; a larger one (a real kink) is penalised only linearly and mostly survives. No penalty across a deliberate fold, an overhang turning back, or out of
 * a magic ring (round 1's stitches radiate from the centre). The weights are a modelling choice,
 * not a measurement. The fit is constrained: r_k ≥ 0, and |r_k − r_{k−1}| ≤ h_k (a band cannot widen
 * by more than its own length), held by an active set, not clipped afterwards.
 *
 * The closing gather draws the last round's tops shut: a flat disc of radius ρ_K, no height.
 *
 * How this squares with revolve(), which places the rounds (audit 2, §7.2): revolve() stretches the
 * spacing of a closed end to h' = L/G so that the last round lands one h' before the pole, keeping
 * that last arc for the gather. Here every band is drawn h long, the true round height, because the
 * counts are worked at the true gauge: the stretch (|h − h'| ≤ h/(2G) a round, at most h/2 over
 * the piece) is a placement error of revolve(), and the drawing shows it rather than hiding it.
 * The arc kept for the gather is h' along the drawing; the flat gather drawn here is ρ_K across.
 * For sc the two agree (6 sc: ρ ≈ 6.2 mm, h ≈ 6.2 mm in worsted); for hdc and dc, whose rounds
 * are taller than the gather is wide, the drawn end sits up to h − ρ_K short of the pole.
 *
 * Only the drawing comes from this: the stitch counts never depend on it.
 */
export function realiseCounts(i: RealiseInput): { r: number; z: number }[] {
  const { counts, w, h } = i;
  const K = counts.length;
  const rho = counts.map((n) => (n * w) / TAU);
  const start = { r: i.closedStart ? 0 : i.startRadius, z: i.z0 };
  const hk = counts.map((_, k) => (i.heights && i.heights[k] !== undefined && i.heights[k] > 0 ? h * i.heights[k] : h));
  const folds = i.folds ?? [];
  // may band k's slope be tied to band k−1's?
  const tied = counts.map((_, k) => k > 0 && !folds[k] && (i.dirs[k] || 1) === (i.dirs[k - 1] || 1) && !(k === 1 && i.closedStart));
  const r = fitRadii(rho, start.r, hk, tied, w / TAU);
  const out = [start];
  let z = start.z, prev = start.r;
  for (let k = 0; k < K; k++) {
    const d = r[k] - prev;
    z += (i.dirs[k] || 1) * Math.sqrt(Math.max(0, hk[k] * hk[k] - d * d));
    out.push({ r: r[k], z });
    prev = r[k];
  }
  if (i.closedEnd) out.push({ r: 0, z });
  return out;
}

/** Weight of the bending term, and the change of curvature (stitches of radius per band²) up to which it applies fully. */
const BEND = 0.25, BEND_STITCHES = 1;
/** Half-bandwidth of the normal equations (a second difference of slopes spans four radii). */
const BW = 3;

/**
 * The least-squares radii of realiseCounts: a banded linear solve, reweighted a few times.
 * The bending term is on the SECOND difference of the slopes (a change of curvature): a zig-zag of
 * rounding (+1, +2, +1, +2) is all curvature changes and is smoothed away, while a steady dome or a
 * bead's rim (slopes falling evenly, 6, 5, 3, 0, −3…) costs nothing and is drawn as the counts make it.
 */
function fitRadii(rho: number[], r0: number, hk: number[], tied: boolean[], oneStitch: number): number[] {
  const K = rho.length;
  if (K === 0) return [];
  const hbar = hk.reduce((a, b) => a + b, 0) / K;
  // terms k = 2..K−1: σ_k − 2σ_{k−1} + σ_{k−2}, where bands k−2, k−1, k are tied together
  const terms: number[] = [];
  for (let k = 2; k < K; k++) if (tied[k] && tied[k - 1]) terms.push(k);
  const lam = new Map<number, number>(terms.map((k) => [k, BEND]));
  // rounding noise of one stitch (+1, +2, +1 …) changes the slope by ±oneStitch/h̄ every band, so its
  // SECOND difference σ_k − 2σ_{k−1} + σ_{k−2} is ±2·oneStitch/h̄: that is the size still treated
  // as noise (audit 2 found the threshold one factor of 2 too small: plain rounding counted as a kink)
  const tau = (2 * BEND_STITCHES * oneStitch) / hbar;
  /** r-coefficients and the constant of σ_j (r_{−1} = r0). */
  const sigma = (j: number, f: number, c: Map<number, number>): number => {
    c.set(j, (c.get(j) ?? 0) + f / hk[j]);
    if (j - 1 >= 0) { c.set(j - 1, (c.get(j - 1) ?? 0) - f / hk[j]); return 0; }
    return (-f * r0) / hk[j];
  };
  const termOf = (k: number) => {
    const c = new Map<number, number>();
    const konst = sigma(k, 1, c) + sigma(k - 1, -2, c) + sigma(k - 2, 1, c);
    return { c: [...c.entries()], konst };
  };
  const built = terms.map(termOf);
  // Inequality constraints, by an active set held with a stiff penalty: r_k ≥ 0 (a radius) and
  // |r_k − r_{k−1}| ≤ h_k (a band cannot widen by more than its own length). A constraint the
  // unconstrained fit breaks is made active (r_k = 0, or Δr_k = ±h_k) and the fit is solved again.
  const STIFF = 1e8;
  const atZero = new Set<number>();
  const atStep = new Map<number, number>(); // k → ±1: Δr_k = ±h_k
  let r = rho.slice();
  for (let it = 0; it < 24; it++) {
    const A = Array.from({ length: K }, () => new Float64Array(2 * BW + 1)); // A[i][BW + j − i]
    const b = rho.slice();
    for (let k = 0; k < K; k++) A[k][BW] += 1;
    terms.forEach((k, t) => {
      const wgt = lam.get(k)! * hbar * hbar;
      const { c, konst } = built[t];
      for (const [p, cp] of c) {
        for (const [q, cq] of c) A[p][BW + q - p] += wgt * cp * cq;
        b[p] -= wgt * cp * konst;
      }
    });
    for (const k of atZero) A[k][BW] += STIFF;
    for (const [k, sg] of atStep) {
      // STIFF·(r_k − r_{k−1} − sg·h_k)², with r_{−1} = r0
      A[k][BW] += STIFF; b[k] += STIFF * sg * hk[k];
      if (k > 0) { A[k - 1][BW] += STIFF; A[k][BW - 1] -= STIFF; A[k - 1][BW + 1] -= STIFF; b[k - 1] -= STIFF * sg * hk[k]; }
      else b[k] += STIFF * r0;
    }
    const next = solveBand(A, b);
    // Huber reweighting: a change of curvature beyond tau (more than rounding) is penalised linearly
    let changed = false;
    terms.forEach((k, t) => {
      const { c, konst } = built[t];
      const d = Math.abs(c.reduce((a, [p, cp]) => a + cp * next[p], konst));
      const l = d <= tau ? BEND : (BEND * tau) / d;
      if (Math.abs(l - lam.get(k)!) > 1e-3 * BEND) changed = true;
      lam.set(k, l);
    });
    for (let k = 0; k < K; k++) {
      if (next[k] < -1e-9 && !atZero.has(k)) { atZero.add(k); changed = true; }
      const d = next[k] - (k ? next[k - 1] : r0);
      if (Math.abs(d) > hk[k] + 1e-9 && !atStep.has(k)) { atStep.set(k, Math.sign(d)); changed = true; }
    }
    r = next;
    if (!changed) break;
  }
  // the penalty holds an active constraint to within about 1e-7 mm; put it exactly on its bound
  for (let k = 0; k < K; k++) {
    const p = k ? r[k - 1] : r0;
    r[k] = Math.max(0, p - hk[k], Math.min(p + hk[k], r[k]));
  }
  return r;
}

/** Solve a symmetric positive definite banded system (A[i][BW + j − i]); Gaussian elimination without pivoting. */
function solveBand(A: Float64Array[], b: number[]): number[] {
  const K = b.length;
  const M = A.map((row) => Float64Array.from(row));
  const y = b.slice();
  for (let k = 0; k < K; k++) {
    const piv = M[k][BW];
    for (let i = k + 1; i <= Math.min(K - 1, k + BW); i++) {
      const f = M[i][BW + k - i] / piv;
      if (f === 0) continue;
      for (let j = k; j <= Math.min(K - 1, k + BW); j++) M[i][BW + j - i] -= f * M[k][BW + j - k];
      y[i] -= f * y[k];
    }
  }
  const x = new Array<number>(K).fill(0);
  for (let k = K - 1; k >= 0; k--) {
    let s = y[k];
    for (let j = k + 1; j <= Math.min(K - 1, k + BW); j++) s -= M[k][BW + j - k] * x[j];
    x[k] = s / M[k][BW];
  }
  return x;
}

/** The realised profile of a result at another stitch size (same counts): what a gauge error does. */
export function realiseAt(res: RevolveResult, w: number, h: number): { r: number; z: number }[] {
  const p0 = res.target[0];
  return realiseCounts({
    counts: res.rounds.map((r) => r.count), w, h, closedStart: res.closedStart, closedEnd: res.closedEnd,
    startRadius: res.start.kind === 'chain' ? (res.start.count * w) / TAU : 0, z0: p0?.z ?? 0,
    dirs: res.rounds.map((r) => r.dir), folds: res.rounds.map((r) => !!r.fold),
    ...(res.rounds.some((r) => r.heightFactor) ? { heights: res.rounds.map((r) => r.heightFactor ?? 1) } : {}),
  });
}

function boundsOf(pts: { r: number; z: number }[]) {
  let rMax = 0, zMin = Infinity, zMax = -Infinity;
  for (const p of pts) { rMax = Math.max(rMax, p.r); zMin = Math.min(zMin, p.z); zMax = Math.max(zMax, p.z); }
  return { height: pts.length ? zMax - zMin : 0, diameter: 2 * rMax };
}
