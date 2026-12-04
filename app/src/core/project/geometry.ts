/**
 * Blocked geometry of a piece (spec/project.md 3, "Assembly sugar"): the side length, apothem and
 * circumradius of its last round as the flatness module reports them (the polygon's apothem track,
 * spec/flatness.md) — the same radii the chart and the simulators lay the piece out with, so the
 * places the `assembly:` sugar writes put joined sides where they meet.
 */
import type { Graph } from '../graph/types';
import { analyzeFlatness } from '../flatness';
import type { ParamSet } from '../params';

export interface BlockedGeometry {
  /** polygon corners */
  n: number;
  /** side length, mm: 2·apothem·tan(π/n) */
  side: number;
  /** inradius, mm (half the centre distance of two pieces joined side to side) */
  apothem: number;
  /** circumradius, mm: apothem / cos(π/n) */
  circumradius: number;
}

/** Blocked geometry of a single-piece graph whose last round is an n-gon (undefined when it is not one). */
export function blockedGeometry(g: Graph, params: ParamSet, n: number): BlockedGeometry | undefined {
  if (n < 3) return undefined;
  let rep;
  try { rep = analyzeFlatness(g, params); } catch { return undefined; }
  const last = rep.rounds[rep.rounds.length - 1];
  const a = last?.polygon?.apothem;
  if (!a || !Number.isFinite(a) || a <= 0) return undefined;
  return { n, apothem: a, side: 2 * a * Math.tan(Math.PI / n), circumradius: a / Math.cos(Math.PI / n) };
}
