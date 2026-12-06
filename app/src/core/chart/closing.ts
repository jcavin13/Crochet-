/**
 * Closed 3-D pieces worked in the round (a stuffed ball, an amigurumi sphere): after the widest round
 * the rounds decrease and close the piece. A flat chart can only show that schematically — drawn as
 * rings outside the widest one, the decrease rounds would read as an ever larger flat circle.
 *
 * The convention of amigurumi charts is used: the opening half is the usual disc; the closing half
 * is a second disc beside it, seen from the closing end — the widest round as its outer, dashed
 * reference ring and each decrease round inside the one before, down to the last. The stitches keep
 * their angles (a stitch of the closing half lies at the same clock position as the stitches it is
 * worked into), their stems pointing inwards. A piece that closes and widens again (a head and a
 * body) gets the note that it is not flat and the chart is schematic, and a side view beside the
 * chart: a bar per round as wide as its stitch count, the silhouette of the stuffed piece.
 */
import type { Graph } from '../graph';
import type { Bounds, ChartLayout, Pt } from './types';

const TAU = Math.PI * 2;
/** A round this much narrower than the widest before it closes the piece. */
const CLOSE_FRAC = 0.6;

export interface ClosingPlan {
  /** The widest round (last one at the widest count); rounds after it close the piece. */
  widest: number;
  /** Whether the closing half is drawn as its own disc (the counts never grow again). */
  disc: boolean;
  counts: number[];
}

const countOf = (g: Graph, k: number): number => {
  const R = g.rounds[k];
  if (R.first < 0) return 0;
  let n = 0;
  for (let id = R.first; id <= R.last; id++) {
    const nd = g.nodes[id];
    if (nd.type !== 'ch' && nd.type !== 'slst' && nd.type !== 'picot') n++;
  }
  return n;
};

/** Solid round: no chains but turning chains (a decrease round of a stuffed piece, not a lace round of loops). */
const solid = (g: Graph, k: number): boolean => {
  const R = g.rounds[k];
  for (let id = R.first; id <= R.last; id++) {
    const nd = g.nodes[id];
    if ((nd.type === 'ch' && nd.role !== 'tch') || nd.type === 'picot') return false;
  }
  return true;
};

/** A closed 3-D piece in the round, or null (a flat piece, rows, several pieces). */
export function planClosing(g: Graph): ClosingPlan | null {
  if (g.pieces?.length) return null;
  const R = g.rounds;
  if (R.length < 3 || R.some((r) => r.kind !== 'round' || r.first < 0)) return null;
  const counts = R.map((_, k) => countOf(g, k));
  // the first round that closes: much narrower than the widest before it, solid like every round after the widest
  let max = 0, at = -1, drop = -1;
  for (let k = 0; k < R.length; k++) {
    if (counts[k] >= max) { max = counts[k]; at = k; }
    else if (counts[k] <= CLOSE_FRAC * max) { drop = k; break; }
  }
  if (drop < 0 || max < 8) return null;
  for (let k = at + 1; k < R.length; k++) if (!solid(g, k)) return null;
  // (its widest round: the last one at that count before the decreases)
  const widest = at;
  let disc = true;
  for (let k = widest + 1; k < R.length; k++) if (counts[k] > counts[k - 1]) disc = false;
  if (disc && counts[R.length - 1] > CLOSE_FRAC * max) disc = false;
  return { widest, disc, counts };
}

/** Chart units per character of the note (the legend's 0.42 font). */
const CH_W = 0.21;
/** The note broken into lines that fit `width` chart units. */
export function noteLines(note: string, width: number): string[] {
  const per = Math.max(24, Math.floor(width / CH_W));
  const lines: string[] = [];
  let cur = '';
  for (const w of note.split(' ')) { if ((cur + ' ' + w).trim().length > per && cur) { lines.push(cur); cur = w; } else cur = (cur + ' ' + w).trim(); }
  if (cur) lines.push(cur);
  return lines;
}
/** Line spacing of the note. */
export const NOTE_LH = 0.55;

export function closingNote(L: ChartLayout, plan: ClosingPlan): string {
  const R = L.rounds;
  const short = (k: number) => R[k].short;
  if (plan.disc) {
    const a = plan.widest + 1, b = R.length - 1;
    const which = a === b ? `Rnd ${short(a)} closes` : `Rnds ${short(a)}–${short(b)} close`;
    return `Not flat: a closed 3-D piece. ${which} it, drawn on the right from the closing end, inside Rnd ${short(plan.widest)} (dashed).`;
  }
  return 'Not flat: a closed 3-D piece (it closes and widens again); the chart is schematic — decrease rounds are drawn as rings round the rounds before them. Its shape: the side view on the right.';
}

/** Redraws the closing half as its own disc (when the plan says so) and adds the note. */
export function applyClosing(out: ChartLayout, g: Graph, plan: ClosingPlan): void {
  const R = out.rounds;
  const W = plan.widest, L = R.length - 1;
  if (!plan.disc) {
    const b = { ...out.bounds };
    // the side view: one bar per round as wide as its stitch count, beside the chart
    const maxC = Math.max(...plan.counts);
    const n0 = R.length, chartH = b.maxY - b.minY;
    const h = Math.max(0.3, Math.min(0.62, (chartH - 1.2) / n0));
    const halfMax = Math.max(1.6, Math.min(3, chartH * 0.22));
    const cx = b.maxX + 1.4 + halfMax;
    const y0 = b.minY + Math.max(1.0, (chartH - n0 * h) / 2);
    const rows = R.map((r, k) => ({ round: k, label: r.short, count: plan.counts[k], y: y0 + k * h, half: Math.max(0.12, (halfMax * plan.counts[k]) / maxC) }));
    const title = 'Side view: stitches per round';
    const titleAt = { x: cx - halfMax, y: y0 - 0.5 };
    // (the round numbers and counts on the right of the bars)
    b.maxX = cx + halfMax + 2.2;
    const note = closingNote(out, plan);
    const nl = noteLines(note, b.maxX - b.minX).length;
    out.closed = { note, noteAt: { x: b.minX, y: b.minY - 0.3 - (nl - 1) * NOTE_LH }, profile: { title, titleAt, cx, h, rows } };
    out.bounds = { ...b, minY: Math.min(b.minY - 1.3 - (nl - 1) * NOTE_LH, titleAt.y - 0.6), maxY: Math.max(b.maxY, y0 + n0 * h + 0.4) };
    return;
  }
  const oldTop = R.map((r) => r.r);
  // the closing disc: each round one band inside the one before, the last one wide enough for its stitches
  let gap = 0;
  for (let k = W + 1; k <= L; k++) gap += Math.max(0, oldTop[k] - oldTop[k - 1]);
  gap = Math.min(1.6, Math.max(0.95, gap / (L - W)));
  const newTop: number[] = new Array(R.length).fill(NaN);
  const need = (k: number) => (plan.counts[k] * 0.8) / TAU;
  newTop[L] = Math.max(0.8, need(L));
  for (let k = L - 1; k > W; k--) newTop[k] = Math.max(newTop[k + 1] + gap, need(k));
  newTop[W] = newTop[W + 1] + gap;
  const rOut = newTop[W];
  /** old radius → new radius (decreasing): bands of the closing rounds, the widest round's top to the outer ring */
  const map = (r: number): number => {
    if (r <= oldTop[W]) return rOut + (oldTop[W] - r);
    for (let k = W + 1; k <= L; k++) {
      if (r <= oldTop[k]) {
        const t = (r - oldTop[k - 1]) / Math.max(1e-9, oldTop[k] - oldTop[k - 1]);
        return newTop[k - 1] + (newTop[k] - newTop[k - 1]) * t;
      }
    }
    return Math.max(0.2, newTop[L] - (r - oldTop[L]));
  };
  // beside the opening disc
  let reach = 0;
  for (let k = 0; k <= W; k++) reach = Math.max(reach, R[k].rOuter, -R[k].bounds.minX, R[k].bounds.maxX);
  const C: Pt = { x: reach + rOut + 2.2, y: 0 };
  const mv = (p: Pt): Pt => {
    const r = Math.hypot(p.x, p.y), a = Math.atan2(p.y, p.x), q = map(r);
    return { x: C.x + q * Math.cos(a), y: C.y + q * Math.sin(a) };
  };
  const first = R[W + 1].first, last = R[L].last;
  for (let id = first; id <= last; id++) {
    const m = out.nodes[id];
    const t = mv(m);
    const c = mv({ x: m.cx, y: m.cy });
    m.legs = m.legs.map(mv);
    m.x = t.x; m.y = t.y; m.cx = c.x; m.cy = c.y;
    m.r = Math.hypot(t.x - C.x, t.y - C.y);
    if (m.legs.length) {
      const lx = m.legs.reduce((s, p) => s + p.x, 0) / m.legs.length, ly = m.legs.reduce((s, p) => s + p.y, 0) / m.legs.length;
      if (Math.hypot(m.x - lx, m.y - ly) > 1e-6) m.rot = Math.atan2(m.y - ly, m.x - lx);
    } else if (m.kind === 'picot') {
      // (standing on the edge, pointing out of it: now inwards)
      m.rot = Math.atan2(C.y - m.y, C.x - m.x);
    }
  }
  for (const sp of out.spaces) {
    if (sp.round <= W) continue;
    const ch = g.spaces[sp.id]?.chains ?? [];
    if (ch.length) sp.d = `M${ch.map((c) => `${out.nodes[c].x.toFixed(3)} ${out.nodes[c].y.toFixed(3)}`).join('L')}`;
    sp.apex = map(sp.apex);
  }
  const all: Bounds = { ...out.bounds };
  const grow = (b: Bounds, x: number, y: number, r: number) => { b.minX = Math.min(b.minX, x - r); b.minY = Math.min(b.minY, y - r); b.maxX = Math.max(b.maxX, x + r); b.maxY = Math.max(b.maxY, y + r); };
  // the opening disc's own bounds
  const A: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (let k = 0; k <= W; k++) { const b = R[k].bounds; grow(A, b.minX, b.minY, 0); grow(A, b.maxX, b.maxY, 0); }
  if (out.ring) grow(A, 0, 0, out.ring.r + 0.3);
  Object.assign(all, A);
  for (let k = W + 1; k <= L; k++) {
    const r = R[k];
    r.center = C;
    r.r = newTop[k]; r.r0 = newTop[k - 1]; r.rOuter = newTop[k - 1];
    r.spiral = 0;
    r.labelAt = mv(r.labelAt);
    const b: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    for (let id = r.first; id <= r.last; id++) { const m = out.nodes[id]; for (const p of [m, ...m.legs]) grow(b, p.x, p.y, 0.4); }
    grow(b, r.labelAt.x, r.labelAt.y, 0.4);
    grow(b, C.x, C.y, rOut + 0.8);
    r.bounds = b;
    grow(all, b.minX, b.minY, 0); grow(all, b.maxX, b.maxY, 0);
  }
  const note = closingNote(out, plan);
  const n = noteLines(note, all.maxX - all.minX).length;
  const top = Math.min(A.minY, C.y - rOut - 0.8);
  const noteAt = { x: all.minX, y: top - 0.3 - (n - 1) * NOTE_LH };
  out.closed = { note, noteAt, disc: { from: W + 1, widest: W, center: C, r: rOut } };
  all.minY = Math.min(all.minY, noteAt.y - 1.0);
  out.bounds = all;
}
