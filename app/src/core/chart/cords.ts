/**
 * The cord or ring that stitches are worked over (notation.md 3.17, node field `over`), drawn as a
 * line along the base of those stitches. Worked out from the laid-out nodes, so it follows whatever
 * the layout did with them (polygons, ripples, pieces placed on a page, the one-repeat view).
 *
 * A cord is an open strand: its two ends show, also when it goes the whole way round. A ring under a
 * whole round is closed.
 */
import type { ChartLayout, ChartNode, Pt } from './types';

export interface CordRun {
  kind: 'cord' | 'ring';
  round: number;
  /** The run lies in a layer worked behind. */
  behind: boolean;
  /** SVG path of the line. */
  d: string;
}

/** Stroke width of the line (chart units), and the cord's dashes (the ring's line is unbroken). */
export const CORD_WIDTH = { cord: 0.15, ring: 0.1 } as const;
export const CORD_DASH = '0.2 0.1';

/** How far up the stem the line lies: clear of the tops of the round below. */
const LIFT = 0.2;
/** How far an open end runs on past its last stitch. */
const TAIL = 0.35;

const f = (v: number) => { const r = Math.round(v * 1000) / 1000; return Object.is(r, -0) ? '0' : String(r); };
const P = (p: Pt) => `${f(p.x)} ${f(p.y)}`;
const unit = (x: number, y: number): Pt => { const l = Math.hypot(x, y) || 1; return { x: x / l, y: y / l }; };

interface Run { kind: 'cord' | 'ring'; behind: boolean; pts: Pt[]; up: Pt }

/** Where the line passes a stitch: a little up its stem; undefined for marks without a stem (sl sts). */
function baseOf(n: ChartNode): { p: Pt; up: Pt } | undefined {
  if (!n.legs.length || n.kind === 'slst') return undefined;
  const m = n.legs.reduce((a, q) => ({ x: a.x + q.x / n.legs.length, y: a.y + q.y / n.legs.length }), { x: 0, y: 0 });
  const l = Math.hypot(n.x - m.x, n.y - m.y);
  const up = l > 1e-6 ? unit(n.x - m.x, n.y - m.y) : { x: Math.cos(n.rot), y: Math.sin(n.rot) };
  const k = Math.min(LIFT, l * 0.25);
  return { p: { x: m.x + up.x * k, y: m.y + up.y * k }, up };
}

/** A smooth line through the points (cubic pieces whose handles follow the spacing: no overshoot between close pairs). */
function smooth(pts: Pt[], closed: boolean, side: Pt): string {
  const n = pts.length;
  if (n === 1) return `M${P({ x: pts[0].x - side.x * TAIL, y: pts[0].y - side.y * TAIL })}L${P({ x: pts[0].x + side.x * TAIL, y: pts[0].y + side.y * TAIL })}`;
  const at = (i: number) => pts[(i + n) % n];
  const seg = (i: number) => { const a = at(i), b = at(i + 1); return { u: unit(b.x - a.x, b.y - a.y), l: Math.hypot(b.x - a.x, b.y - a.y) }; };
  const inner = (i: number) => { const a = seg(i - 1), b = seg(i); return unit(a.u.x * b.l + b.u.x * a.l, a.u.y * b.l + b.u.y * a.l); };
  const T: Pt[] = pts.map((_, i) => (closed || (i > 0 && i < n - 1) ? inner(i) : { x: 0, y: 0 }));
  if (!closed) {
    // (an open end: the tangent that bends its piece as much as the other end does)
    const s0 = seg(0).u, s1 = seg(n - 2).u;
    T[0] = n > 2 ? unit(2 * s0.x - T[1].x, 2 * s0.y - T[1].y) : s0;
    T[n - 1] = n > 2 ? unit(2 * s1.x - T[n - 2].x, 2 * s1.y - T[n - 2].y) : s1;
  }
  let d = '';
  if (closed) d = `M${P(pts[0])}`;
  else d = `M${P({ x: pts[0].x - T[0].x * TAIL, y: pts[0].y - T[0].y * TAIL })}L${P(pts[0])}`;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = at(i), b = at(i + 1), l = seg(i).l / 3, ta = T[i], tb = T[(i + 1) % n];
    d += `C${P({ x: a.x + ta.x * l, y: a.y + ta.y * l })} ${P({ x: b.x - tb.x * l, y: b.y - tb.y * l })} ${P(b)}`;
  }
  return closed ? `${d}Z` : `${d}L${P({ x: pts[n - 1].x + T[n - 1].x * TAIL, y: pts[n - 1].y + T[n - 1].y * TAIL })}`;
}

/**
 * The cord and ring lines of rounds 0..`upto`, one per unbroken run of stitches worked over it.
 * Chains, picots and slip stitches between them do not break a run (the cord passes under them).
 * `keep`: only the stitches it accepts (a view that shows part of the piece); a run ends where it says no.
 */
export function cordRuns(layout: ChartLayout, upto = Infinity, keep?: (n: ChartNode) => boolean): CordRun[] {
  const out: CordRun[] = [];
  if (!layout.nodes.some((n) => n.over)) return out;
  for (const R of layout.rounds) {
    if (R.first < 0 || R.index > upto) continue;
    let run: Run | null = null;
    let broken = false;
    const runs: Run[] = [];
    for (let id = R.first; id <= R.last; id++) {
      const n = layout.nodes[id];
      if (!n || n.round !== R.index) continue;
      const b = baseOf(n);
      if (!n.over || (keep && !keep(n))) {
        if (b && n.kind === 'stitch') { run = null; broken = true; }
        continue;
      }
      if (!b) continue;
      if (!run || run.kind !== n.over || run.behind !== !!n.behind) {
        run = { kind: n.over, behind: !!n.behind, pts: [], up: b.up };
        runs.push(run);
      }
      const q = run.pts[run.pts.length - 1];
      if (!q || Math.hypot(q.x - b.p.x, q.y - b.p.y) > 0.05) run.pts.push(b.p);
    }
    for (const r of runs) {
      const closed = r.kind === 'ring' && R.kind === 'round' && !broken && runs.length === 1 && r.pts.length > 2;
      out.push({ kind: r.kind, round: R.index, behind: r.behind, d: smooth(r.pts, closed, { x: -r.up.y, y: r.up.x }) });
    }
  }
  return out;
}

/** The lines as SVG for the exports, in the given colour; '' when there are none. */
export function cordSvg(runs: CordRun[], color: string, scale = 1): string {
  return runs.map((r) => `<path data-over="${r.kind}" d="${r.d}" fill="none" stroke="${color}" stroke-width="${f(CORD_WIDTH[r.kind] / scale)}" stroke-linejoin="round"${r.kind === 'cord' ? ` stroke-dasharray="${CORD_DASH}"` : ''}${r.behind ? ' opacity="0.5"' : ''}/>`).join('');
}
