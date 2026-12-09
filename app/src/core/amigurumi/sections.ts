/**
 * Explain a round schedule in plain words: split consecutive rounds into sections by how the
 * meridian behaves, read from the per-round change Δn alone. Pure; no DOM.
 *
 * Geometry. A round of height h whose count changes by Δn widens its radius by Δρ = Δn·w/2π, so the
 * fabric leaves the axis at the half-angle α with sin α = Δρ/h = Δn / (2π·h/w) = Δn / flatRate:
 *   - Δn ≈ 0 every round            → a straight tube (α = 0);
 *   - Δn ≈ constant c               → a cone of half-angle asin(c / flatRate)
 *                                     (c = flatRate is a flat disc, α = 90°);
 *   - |Δn| shrinking round by round → a dome (the sides turn towards the axis direction);
 *   - |Δn| growing                  → a flare (increases) or a closing dome (decreases).
 *
 * Segmentation. Δn is the difference of two rounded counts, so even an exact cone shows rounding
 * noise (+1, +2, +1, +2 for 1.5 a round). The sequence is split by dynamic programming into pieces
 * each fitted by a straight line Δn ≈ a + b·k, cost = squared residual + a fixed penalty per piece,
 * with two hard rules: a piece may not contain both increases and decreases unless every change is
 * ±1 (noise around a tube), and a back-loops-only round is a piece of its own (a deliberate fold).
 */

export type SectionKind = 'start' | 'flat' | 'cone' | 'dome' | 'flare' | 'tube' | 'narrowing' | 'closing' | 'easing' | 'corner' | 'step';

export interface ScheduleSection {
  /** First and last round (1-based, inclusive). */
  from: number;
  to: number;
  kind: SectionKind;
  /** Short name, e.g. "cone, about 30°", "dome", "straight tube". */
  title: string;
  /** The rule a crocheter can check, e.g. "+3 every round", "increases taper 6, 5, 5, 3, 1". */
  rule: string;
  /** Per-round changes in this section (rounds from..to). */
  changes: number[];
  /** Cone half-angle from the axis (degrees) for cone/flat sections, from the mean change. */
  angleDeg?: number;
  /** One line: "Rnds 2–15: cone, about 30° — +3 every round". */
  text: string;
  /** One-loop rounds inside the section that are not folds: "Rnd 7: back loops only (texture)". */
  loops?: string[];
}

/**
 * `blo`: a deliberate fold (a piece of its own). `loop`: the loop a fold is worked in (default back),
 * and for other one-loop rounds `loopNote` says what they are for (listed on their section).
 */
export interface ScheduleRound {
  n: number; count: number; change: number; blo?: boolean; loop?: 'blo' | 'flo'; loopNote?: string;
  /** Height of the round as a multiple of h (a one-loop round given a nominal height); default 1. */
  heightFactor?: number;
}

const PENALTY = 3;

/** Least-squares line through (k, d_k) for k in [a, b]: squared residual and slope. */
function lineFit(d: number[], a: number, b: number): { sse: number; slope: number; mean: number } {
  const n = b - a + 1;
  let sx = 0, sy = 0, sxx = 0, sxy = 0, syy = 0;
  for (let i = a; i <= b; i++) { const x = i - a, y = d[i]; sx += x; sy += y; sxx += x * x; sxy += x * y; syy += y * y; }
  const mean = sy / n;
  if (n <= 2) return { sse: 0, slope: n === 2 ? d[b] - d[a] : 0, mean };
  const vx = sxx - (sx * sx) / n;
  const cxy = sxy - (sx * sy) / n;
  const slope = vx > 0 ? cxy / vx : 0;
  const sse = Math.max(0, syy - (sy * sy) / n - slope * cxy);
  return { sse, slope, mean };
}

const sgn = (x: number) => (x > 0 ? '+' : x < 0 ? '−' : '±');
const fmtD = (x: number) => (x === 0 ? '0' : `${sgn(x)}${Math.abs(x)}`);
export const roundRange = (a: number, b: number) => (a === b ? `Rnd ${a}` : `Rnds ${a}–${b}`);

/** Plain-words rate: "+3 every round", "+1 or +2 a round (about +1.5)". */
function rateText(ch: number[]): string {
  const distinct = [...new Set(ch)].sort((x, y) => Math.abs(x) - Math.abs(y));
  const mean = ch.reduce((a, b) => a + b, 0) / ch.length;
  if (distinct.length === 1) return ch.length === 1 ? `${fmtD(distinct[0])}` : `${fmtD(distinct[0])} every round`;
  const parts = distinct.map(fmtD);
  const list = parts.length === 2 ? `${parts[0]} or ${parts[1]}` : `${parts.slice(0, -1).join(', ')} or ${parts[parts.length - 1]}`;
  return `${list} a round (about ${sgn(mean)}${Math.abs(mean).toFixed(1)})`;
}

const listChanges = (ch: number[]) => {
  const a = ch.map((x) => Math.abs(x));
  return a.length <= 8 ? a.join(', ') : `${a[0]}, ${a[1]} … ${a[a.length - 2]}, ${a[a.length - 1]}`;
};

/**
 * Sections of a schedule. `rate` is the flat-disc rate 2π·h/w. Round 1 is described as the start
 * (`startText`), the rest by their changes.
 */
/** One-loop rounds that are not folds, rounds a..b of `rs`, grouped: "Rnds 3–5: front loops only (texture)". */
function loopNotes(rs: ScheduleRound[], a: number, b: number): string[] {
  const loops: string[] = [];
  for (let i = a; i <= b;) {
    const note = rs[i].loopNote;
    if (!note) { i++; continue; }
    let j = i;
    while (j + 1 <= b && rs[j + 1].loopNote === note) j++;
    loops.push(`${roundRange(rs[i].n, rs[j].n)}: ${note}`);
    i = j + 1;
  }
  return loops;
}

export function classifyRounds(rounds: ScheduleRound[], rate: number, startText?: string, startRounds = 1): ScheduleSection[] {
  const out: ScheduleSection[] = [];
  if (rounds.length === 0) return out;
  let k0 = Math.max(1, Math.min(startRounds, rounds.length));
  // a fold inside a held start is a section of its own (the start ends before it)
  for (let i = 1; i < k0; i++) if (rounds[i].blo) { k0 = i; break; }
  const r1 = rounds[0], rk = rounds[k0 - 1];
  const startLoops = loopNotes(rounds, 0, k0 - 1);
  out.push({
    from: r1.n, to: rk.n, kind: 'start', title: startText ?? 'start', rule: `${r1.count} sts`, changes: rounds.slice(1, k0).map((r) => r.change),
    text: `${roundRange(r1.n, rk.n)}: ${startText ?? 'start'}${startLoops.length ? `; ${startLoops.join('; ')}` : ''}`,
    ...(startLoops.length ? { loops: startLoops } : {}),
  });
  const rs = rounds.slice(k0);
  const m = rs.length;
  if (m === 0) return out;
  const d = rs.map((r) => r.change);
  const blo = rs.map((r) => !!r.blo);

  const valid = (a: number, b: number) => {
    if (a !== b && (blo.slice(a, b + 1).some(Boolean))) return false;
    let pos = false, neg = false, big = false;
    for (let i = a; i <= b; i++) { if (d[i] > 0) pos = true; if (d[i] < 0) neg = true; if (Math.abs(d[i]) > 1) big = true; }
    return !(pos && neg && big);
  };
  // DP over end positions
  const best = new Float64Array(m + 1).fill(Infinity);
  const from = new Int32Array(m + 1);
  best[0] = 0;
  for (let e = 1; e <= m; e++) {
    for (let s = e - 1; s >= 0; s--) {
      if (!valid(s, e - 1)) { if (blo[e - 1] || blo[s]) break; continue; }
      const c = best[s] + lineFit(d, s, e - 1).sse + PENALTY;
      if (c < best[e]) { best[e] = c; from[e] = s; }
    }
  }
  const cuts: [number, number][] = [];
  for (let e = m; e > 0; e = from[e]) cuts.unshift([from[e], e - 1]);

  // neighbouring pieces with the same trend (a dome that tapers unevenly) read as one section
  const TREND: SectionKind[] = ['dome', 'flare', 'closing', 'easing'];
  const kindOf = (a: number, b: number): SectionKind | null => {
    const { slope, mean } = lineFit(d, a, b);
    const len = b - a + 1;
    if (len < 2 || Math.abs(slope) * (len - 1) <= 1.6 || Math.max(...d.slice(a, b + 1).map(Math.abs)) <= 1) return null;
    return mean > 0 ? (slope < 0 ? 'dome' : 'flare') : slope < 0 ? 'closing' : 'easing';
  };
  for (let i = 0; i + 1 < cuts.length;) {
    const k1 = kindOf(cuts[i][0], cuts[i][1]), k2 = kindOf(cuts[i + 1][0], cuts[i + 1][1]);
    if (k1 && k1 === k2 && TREND.includes(k1) && kindOf(cuts[i][0], cuts[i + 1][1]) === k1) cuts.splice(i, 2, [cuts[i][0], cuts[i + 1][1]]);
    else i++;
  }

  for (const [a, b] of cuts) {
    const ch = d.slice(a, b + 1);
    const { slope, mean } = lineFit(d, a, b);
    const n0 = rs[a].n, n1 = rs[b].n;
    const len = b - a + 1;
    const maxAbs = Math.max(...ch.map(Math.abs));
    let kind: SectionKind, title: string, rule: string, angleDeg: number | undefined;
    if (len === 1 && blo[a]) {
      kind = 'corner'; title = 'corner';
      rule = `${rs[a].loop === 'flo' ? 'front' : 'back'} loops only, ${ch[0] === 0 ? 'no change' : fmtD(ch[0])} — folds the fabric`;
    } else if (maxAbs <= 1 && Math.abs(mean) < 0.5) {
      const nz = ch.filter((x) => x !== 0).length;
      kind = 'tube'; title = 'straight tube';
      rule = nz === 0 ? 'no increases' : `${nz} single ${ch.some((x) => x > 0) && ch.some((x) => x < 0) ? 'incs/decs' : ch.some((x) => x > 0) ? 'inc' + (nz > 1 ? 's' : '') : 'dec' + (nz > 1 ? 's' : '')} to follow the drawing`;
    } else if (len === 1) {
      kind = 'step'; title = mean > 0 ? 'widening' : 'narrowing'; rule = `${fmtD(ch[0])} in one round`;
    } else if (Math.abs(slope) * (len - 1) <= 1.6) {
      // sin α = Δn / (2π·h_k/w): a taller round (a nominal one-loop height) has a larger flat rate
      const hf = rs.slice(a, b + 1).reduce((x, r) => x + (r.heightFactor ?? 1), 0) / len;
      const s = Math.min(1, Math.abs(mean) / (rate * hf));
      angleDeg = (Math.asin(s) * 180) / Math.PI;
      rule = rateText(ch);
      if (s >= 0.9) { kind = 'flat'; title = mean > 0 ? (n0 === 2 ? 'flat base' : 'flat, widening') : 'flat, narrowing'; }
      else if (mean > 0) { kind = 'cone'; title = `cone, about ${Math.round(angleDeg)}°`; }
      else { kind = 'narrowing'; title = `narrowing cone, about ${Math.round(angleDeg)}°`; }
    } else if (mean > 0) {
      if (slope < 0) { kind = 'dome'; title = 'dome'; rule = `increases taper ${listChanges(ch)}`; }
      else { kind = 'flare'; title = 'flaring out'; rule = `increases grow ${listChanges(ch)}`; }
    } else if (slope < 0) {
      kind = 'closing'; title = 'closing (dome)'; rule = `decreases grow ${listChanges(ch)}`;
    } else {
      kind = 'easing'; title = 'narrowing, then straighter'; rule = `decreases taper ${listChanges(ch)}`;
    }
    // one-loop rounds that do not fold (ridges, texture) ride along with their section
    const loops = loopNotes(rs, a, b);
    const text = `${roundRange(n0, n1)}: ${title} — ${rule}${loops.length ? `; ${loops.join('; ')}` : ''}`;
    out.push({ from: n0, to: n1, kind, title, rule, changes: ch, angleDeg, text, ...(loops.length ? { loops } : {}) });
  }
  return out;
}
