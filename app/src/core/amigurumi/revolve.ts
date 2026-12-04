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
import { distanceToProfile, endStyles, pointAt, sampleProfile, type EndStyle, type Profile, type SampledProfile } from './profile';
import { classifyRounds, roundRange, type ScheduleSection } from './sections';
import { emitPattern, hookLabel, spreadEvenly, compressUnits, type AmiStitch, type EmitRound, type Unit } from './rounds';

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
}

/** Fewest stitches a magic ring (or any round) is allowed: smaller rings will not close neatly. */
export const MIN_RING = 4;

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
  blo?: boolean;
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
  code: 'steep' | 'double' | 'halve' | 'min' | 'end' | 'overhang' | 'short' | 'deviation' | 'corner' | 'start' | 'tip' | 'stuffing';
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
  totalStitches: number;
  /** Rough yarn estimate (mm), ±30%. */
  yarnMm: number;
  dims: { heightMm: number; diameterMm: number };
  targetDims: { heightMm: number; diameterMm: number };
  maxDistance: number;
  warnings: RevolveWarning[];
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
  const sp: SampledProfile = sampleProfile(opts.profile);
  const L = sp.length;
  const warnings: RevolveWarning[] = [];
  const nOf = (r: number) => (TAU * r) / w;
  // optional symmetric repeats: every count a multiple of R (textbook style "*n sc, inc* x6")
  const R = Math.max(1, Math.round(opts.repeat ?? 1));
  const snap = (x: number) => (R > 1 ? Math.max(R, Math.round(x / R) * R) : Math.round(x));
  const cap = R > 1 ? Math.max(R, Math.floor(rateCap / R) * R) : rateCap;

  const p0 = pointAt(sp, 0), pL = pointAt(sp, L);
  const closedStart = nOf(p0.r) < 2.5;
  const closedEnd = nOf(pL.r) < 2.5;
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
  const G = Math.max(1, Math.round(L / h));
  const hs = closedEnd ? L / G : h; // an open end needs no exact landing: keep the true round height
  const K = closedEnd ? Math.max(1, G - 1) : G;
  let positions: number[] = Array.from({ length: K }, (_, i) => (closedEnd ? Math.min((i + 1) * hs, L) : (i + 1) * hs));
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
      positions.push(sp.pts[j].s);
    }
    for (let q = 1; q < sp.pts.length && !overhang; q++) if ((sp.pts[q].z - sp.pts[q - 1].z) * dir < -1e-3) overhang = true;
    if (overhang) warnings.push({ severity: 'warning', code: 'overhang', message: 'The profile turns back on itself in height; equal-height rounds cannot follow it. Step by arc length instead.' });
  }
  if (L < 2 * h) warnings.push({ severity: 'warning', code: 'short', message: `The profile is shorter than two rounds (${(L / 10).toFixed(1)} cm vs. a round height of ${(h / 10).toFixed(2)} cm).` });

  // --- corners for back-loop rounds
  const corners = sp.corners.filter((c) => c.angle >= Math.PI / 4);

  // --- stitch counts
  const rounds: RevolveRound[] = [];
  const history: number[][] = [];
  let prev = 0;
  let startInfo: RevolveResult['start'];
  const counts: { count: number; s: number; target: { r: number; z: number }; exact: number; clamped?: RevolveRound['clamped'] }[] = [];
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
    const n0 = Math.max(3, R, snap(nOf(p0.r)));
    const t = at(positions[0]);
    // the chain sits at the drawn edge (s = 0); round 1, worked into it, has its tops one round
    // height on and may already increase or decrease into the chains (no one-round lag)
    let n1 = snap(nOf(t.r));
    n1 = Math.min(n0 + cap, 2 * n0, Math.max(n0 - cap, Math.ceil(n0 / 2), MIN_RING, n1));
    if (R > 1) n1 = Math.max(R, Math.round(n1 / R) * R);
    counts.push({ count: n1, s: positions[0], target: { r: t.r, z: t.z }, exact: nOf(t.r) });
    startInfo = { kind: 'chain', count: n0 };
  }
  prev = counts[0].count;
  let wasWide = prev > 4;
  const clampBy: Record<string, number[]> = { rate: [], double: [], halve: [], min: [] };
  for (let k = 1; k < positions.length; k++) {
    const t = at(positions[k]);
    const exact = nOf(t.r);
    let n = snap(exact);
    let clamped: RevolveRound['clamped'];
    const last = k === positions.length - 1;
    const floor = last && closedEnd ? Math.min(prev, D) : Math.min(prev, Math.max(MIN_RING, R));
    let quietMin = false;
    if (n < floor) { n = floor; clamped = 'min'; quietMin = (last && closedEnd) || !wasWide; }
    if (n - prev > cap) { n = prev + cap; clamped = 'rate'; }
    if (prev - n > cap) { n = prev - cap; clamped = 'rate'; }
    if (n > 2 * prev) { n = R > 1 ? Math.floor((2 * prev) / R) * R : 2 * prev; clamped = 'double'; }
    if (2 * n < prev) { n = Math.ceil(prev / 2 / R) * R; if (!(last && closedEnd && Math.round(exact) < n)) clamped = 'halve'; }
    if (clamped && !(clamped === 'min' && quietMin)) clampBy[clamped].push(k + 1);
    if (n > 4) wasWide = true;
    counts.push({ count: n, s: positions[k], target: { r: t.r, z: t.z }, exact, clamped });
    prev = n;
  }
  // closed end: keep decreasing (beyond the profile) until it can be drawn closed
  if (closedEnd) {
    let extra = 0;
    while (prev > endMax) {
      const n = Math.max(Math.ceil(prev / 2 / R) * R, prev - cap);
      counts.push({ count: n, s: L, target: { r: pL.r, z: pL.z }, exact: 0 });
      prev = n; extra++;
    }
    const rs = counts.slice(-extra).map((_, i) => counts.length - extra + i + 1);
    if (extra === 1) warnings.push({ severity: 'info', code: 'end', rounds: rs, message: `Rnd ${rs[0]}: one more round of decreases closes the end down to ${prev} stitches.` });
    else if (extra > 1) warnings.push({ severity: 'warning', code: 'end', rounds: rs, message: `The profile closes faster than crochet can decrease; ${extra} extra decrease rounds were added, so the end is a little longer than drawn.` });
  }
  if (clampBy.rate.length) warnings.push({ severity: 'warning', code: 'steep', rounds: clampBy.rate, message: `${ranges(clampBy.rate)}: the profile changes width faster than a flat disc (more than ±${cap} stitches a round would ruffle or pucker). Counts are capped, so the realised shape lags behind the drawing there.` });
  if (clampBy.double.length) warnings.push({ severity: 'warning', code: 'double', rounds: clampBy.double, message: `${ranges(clampBy.double)}: would need more than an increase in every stitch; capped at doubling.` });
  if (clampBy.halve.length) warnings.push({ severity: 'warning', code: 'halve', rounds: clampBy.halve, message: `${ranges(clampBy.halve)}: would need more than a decrease in every pair; capped at halving.` });
  if (clampBy.min.length) warnings.push({ severity: 'info', code: 'min', rounds: clampBy.min, message: `${ranges(clampBy.min)}: the profile is narrower than 4 stitches around; kept at 4 (a closed tube).` });

  // --- units, stagger, direction
  const usedCorners = new Set<number>();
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
    if (crisp && kind === 'even') {
      const cr = corners.find((co) => !usedCorners.has(co.index) && c.s > co.s && c.s - co.s <= 2.5 * h);
      if (cr) { blo = true; usedCorners.add(cr.index); }
    }
    const text = i === 0
      ? startInfo.kind === 'ring' ? `mr, ${c.count} ${stitch} in ring` : compressUnits(units, stitch, { intoChain: true })
      : blo ? `${stitch} blo in each st around` : compressUnits(units, stitch);
    rounds.push({
      n: i + 1, count: c.count, prev, change: i === 0 ? c.count : c.count - prev, kind, s: c.s, target: c.target, exact: c.exact,
      realised: { r: 0, z: 0 }, error: 0, distance: 0, units, text, blo: blo || undefined,
      clamped: c.clamped, offset, dir,
    });
    prev = c.count;
  }
  // --- realised profile: what the counts make
  const realised = realiseCounts({
    counts: rounds.map((r) => r.count), w, h, closedStart, closedEnd,
    startRadius: startInfo.kind === 'chain' ? (startInfo.count * w) / TAU : 0, z0: p0.z,
    dirs: rounds.map((r) => r.dir), folds: rounds.map((r) => !!r.blo),
    endDir: Math.sign(pL.z - prevTargetZ) || dir,
  });
  rounds.forEach((r, i) => {
    r.realised = realised[i + 1];
    r.error = r.realised.r - r.target.r;
    r.distance = distanceToProfile(sp, r.realised);
  });
  if (crisp) {
    const missed = corners.filter((co) => !usedCorners.has(co.index));
    if (missed.length) warnings.push({ severity: 'info', code: 'corner', message: `${missed.length === 1 ? 'A sharp corner falls' : `${missed.length} sharp corners fall`} on rounds that change count, so no back-loop round was added there; the corner will be rounded.` });
    const bl = rounds.filter((r) => r.blo).map((r) => r.n);
    if (bl.length) warnings.push({ severity: 'info', code: 'corner', rounds: bl, message: `${ranges(bl)}: worked in back loops only, which folds the fabric for a crisp corner.` });
  }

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
  const sections = classifyRounds(rounds, rate, startText, Math.max(1, heldStart.length));

  // --- what stuffing will do (closed pieces get stuffed)
  if (closedEnd) {
    const ofKind = (...k: string[]) => sections.filter((x) => k.includes(x.kind));
    for (const f of ofKind('flat')) {
      const dia = (rounds[f.to - 1].count * w) / Math.PI;
      warnings.push({ severity: 'info', code: 'stuffing', rounds: [f.from, f.to], message: `${roundRange(f.from, f.to)} make a flat ${f.from === 2 && closedStart ? 'base' : 'part'}. Stuffing pushes flat fabric out into a shallow dome. To keep it flat, stuff that end lightly or put a stiff disc about ${(dia / 10).toFixed(1)} cm across inside before closing.` });
    }
    const cones = ofKind('cone', 'narrowing').filter((x) => x.to - x.from >= 2);
    if (cones.length) warnings.push({ severity: 'info', code: 'stuffing', rounds: cones.map((x) => x.from), message: `${cones.map((x) => roundRange(x.from, x.to)).join(', ')}: stuffing pushes straight cone sides outward a little (they bulge) and rounds the point. Stuff the tip first, firmly, in small pieces.` });
    if (rounds.some((r) => r.blo)) warnings.push({ severity: 'info', code: 'stuffing', message: 'Stuffing pulls corners round. The back-loop round keeps a visible fold line, but not a sharp edge.' });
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
    ? ['Leave a 20 cm tail, weave it through the front loops of the last round and pull tight to close.']
    : ['Weave in the ends.'];
  const { text, roundLine } = emitPattern({
    header, preamble, rounds: emitRounds, after,
    foundation: startInfo.kind === 'chain' ? `ch ${startInfo.count}, join with sl st in first ch` : undefined,
  });
  rounds.forEach((r, i) => { r.line = roundLine[i]; });

  // --- totals
  const chains = startInfo.kind === 'chain' ? startInfo.count : 0;
  const totalStitches = rounds.reduce((a, r) => a + r.count, 0);
  const ch = stitchParam(params, 'ch');
  const yarnMm = totalStitches * YARN_FACTOR[stitch] * (w + h) + chains * 2.2 * (ch.width + ch.height) + 2 * 200;
  const rb = boundsOf(realised);
  return {
    text, stitch, w, h, flatRate: rate, start: startInfo, closedStart, closedEnd, tips, sections, rounds,
    target: sp.pts.map((p) => ({ r: p.r, z: p.z })), realised, totalStitches, yarnMm,
    dims: { heightMm: rb.height, diameterMm: rb.diameter }, targetDims: { heightMm: tb.height, diameterMm: tb.diameter },
    maxDistance, warnings,
  };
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
  /** Direction of the closing gather after the last round. */
  endDir?: number;
}

/**
 * The meridian the stitch counts make, if every round is h tall and its stitches w wide: round k
 * sits at radius ρ_k = N_k·w/2π (exact — that is what the count fixes), one round height of fabric
 * above the round below, so it rises Δz = √(h² − Δρ²) where Δρ is the change in radius.
 *
 * Rounding noise. Counts are rounded, so an exact cone that wants +1.5 a round is worked +1, +2,
 * +1, +2. Taken one round at a time that is a zig-zag of flatter and steeper bands, and because √
 * is concave it also comes out too short (near flat, a step of +6 on a 5.97 flat rate gives
 * Δz = 0, a step of +5 a full 3.4 mm). Real fabric is continuous and spreads the rounding over
 * neighbouring rounds, so a round's Δρ is averaged with the round below and above it — but only
 * with neighbours whose change differs from its own by at most one stitch (rounding), never across
 * real curvature (a bead's rim going +3, 0, −3 is left as it is), never across a back-loop fold (a
 * deliberate crease) or a change of direction (an overhang), and not for the first round out of a
 * magic ring (its stitches radiate from the centre). A step whose Δρ exceeds h is drawn flat
 * (Δz = 0): the real fabric would ruffle there.
 *
 * Near flat the rigid band model is hypersensitive: a flat rate of 5.03 worked as +5 is 0.6 %
 * short, and √(h² − Δρ²) turns that into a 0.4 mm rise every round — a 12 cm disc that the counts
 * say is flat would be drawn as a 6 mm deep bowl. Fabric absorbs a mismatch that small by
 * stretching, so the rise uses |Δρ| + FLAT_SLACK·h: a band within 1 % of flat lies flat, and a cone
 * moves by well under a degree (30° → 30.7°). The 1 % is an assumption in the spirit of the
 * flatness checker's compliance band, not a measured value.
 */
export const FLAT_SLACK = 0.01;
export function realiseCounts(i: RealiseInput): { r: number; z: number }[] {
  const { counts, w, h } = i;
  const K = counts.length;
  const rho = counts.map((n) => (n * w) / TAU);
  const start = { r: i.closedStart ? 0 : i.startRadius, z: i.z0 };
  const dr = rho.map((r, k) => r - (k === 0 ? start.r : rho[k - 1]));
  const one = w / TAU + 1e-6; // one stitch of change, as a radius
  const folds = i.folds ?? [];
  const out = [start];
  let z = start.z;
  for (let k = 0; k < K; k++) {
    let sum = dr[k], n = 1;
    const ringRound = k === 0 && i.closedStart;
    const near = (j: number) => Math.abs(dr[j] - dr[k]) <= one && i.dirs[j] === i.dirs[k];
    if (!ringRound && k > 0 && !folds[k] && !(k === 1 && i.closedStart) && near(k - 1)) { sum += dr[k - 1]; n++; }
    if (!ringRound && k + 1 < K && !folds[k + 1] && near(k + 1)) { sum += dr[k + 1]; n++; }
    const d = Math.abs(sum / n) + FLAT_SLACK * h;
    z += (i.dirs[k] || 1) * Math.sqrt(Math.max(0, h * h - d * d));
    out.push({ r: rho[k], z });
  }
  if (i.closedEnd) {
    const r = rho[K - 1] ?? 0;
    out.push({ r: 0, z: z + (i.endDir ?? i.dirs[K - 1] ?? 1) * Math.sqrt(Math.max(0, h * h - r * r)) });
  }
  return out;
}

/** The realised profile of a result at another stitch size (same counts): what a gauge error does. */
export function realiseAt(res: RevolveResult, w: number, h: number): { r: number; z: number }[] {
  const p0 = res.target[0];
  return realiseCounts({
    counts: res.rounds.map((r) => r.count), w, h, closedStart: res.closedStart, closedEnd: res.closedEnd,
    startRadius: res.start.kind === 'chain' ? (res.start.count * w) / TAU : 0, z0: p0?.z ?? 0,
    dirs: res.rounds.map((r) => r.dir), folds: res.rounds.map((r) => !!r.blo),
    endDir: res.realised.length > 1 ? Math.sign(res.realised[res.realised.length - 1].z - res.realised[res.realised.length - 2].z) || res.rounds[res.rounds.length - 1]?.dir || 1 : 1,
  });
}

function boundsOf(pts: { r: number; z: number }[]) {
  let rMax = 0, zMin = Infinity, zMax = -Infinity;
  for (const p of pts) { rMax = Math.max(rMax, p.r); zMin = Math.min(zMin, p.z); zMax = Math.max(zMax, p.z); }
  return { height: pts.length ? zMax - zMin : 0, diameter: 2 * rMax };
}
