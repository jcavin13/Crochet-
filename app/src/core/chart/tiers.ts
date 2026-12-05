/**
 * Tiers of a layered piece (pure): an Irish rose, a star of petals in tiers, leaves in two tiers.
 *
 * A layered piece is worked tier by tier: each tier starts with a round worked behind the one in
 * front (its loops anchored in an earlier round, notation.md 3.13) and goes on with the rounds worked
 * on those loops (the petals). Hand-drawn charts of such pieces draw them a tier at a time; the chart
 * offers the same: tier k drawn in full, the tier in front of it (k − 1) ghosted for orientation, the
 * rest left out.
 */
import type { Bounds, ChartLayout } from './types';

export interface ChartTier {
  /** 1-based tier number */
  index: number;
  /** round indices (layout.rounds) of the tier, in working order */
  rounds: number[];
  /** "Tier 2 (Rnds 3–4)" */
  label: string;
}

/**
 * The tiers of a layout: a new tier starts at every round worked behind (`ChartRound.behind`) that
 * follows a round in front; a trailing round behind with nothing worked on it (closing loops) stays
 * with the tier before. [] when the piece has fewer than two tiers.
 */
export function chartTiers(L: ChartLayout): ChartTier[] {
  if (L.mode !== 'radial' || L.project) return [];
  const groups: number[][] = [];
  let cur: number[] = [];
  let curFront = false;
  for (const r of L.rounds) {
    if (r.first < 0) { cur.push(r.index); continue; }
    if (r.behind && curFront && cur.length) { groups.push(cur); cur = []; curFront = false; }
    cur.push(r.index);
    if (!r.behind) curFront = true;
  }
  if (cur.length) {
    // (loops behind the last tier, with nothing on them: part of that tier)
    if (!curFront && groups.length) groups[groups.length - 1].push(...cur);
    else groups.push(cur);
  }
  if (groups.length < 2) return [];
  return groups.map((rounds, i) => {
    const labs = rounds.map((k) => L.rounds[k]).filter((r) => r.first >= 0).map((r) => r.short);
    const span = labs.length ? (labs.length === 1 ? `Rnd ${labs[0]}` : `Rnds ${labs[0]}–${labs[labs.length - 1]}`) : '';
    return { index: i + 1, rounds, label: `Tier ${i + 1}${span ? ` (${span})` : ''}` };
  });
}

/**
 * Per node: 2 = in tier `k` (1-based), 1 = in the tier in front of it (k − 1, drawn ghosted), 0 =
 * left out. Nodes of rounds after the last tier's are left out.
 */
export function tierLevels(L: ChartLayout, tiers: ChartTier[], k: number): Uint8Array {
  const out = new Uint8Array(L.nodes.length);
  const T = tiers[k - 1], P = tiers[k - 2];
  const mark = (t: ChartTier | undefined, v: number) => {
    if (!t) return;
    for (const ri of t.rounds) {
      const r = L.rounds[ri];
      if (!r || r.first < 0) continue;
      for (let id = r.first; id <= r.last; id++) out[id] = v;
    }
  };
  mark(P, 1);
  mark(T, 2);
  return out;
}

/** The round of a layout's tier containing round index `ri`, or −1. */
export function tierOfRound(tiers: ChartTier[], ri: number): number {
  for (const t of tiers) if (t.rounds.includes(ri)) return t.index;
  return -1;
}

/**
 * Bounds of the nodes with a level > 0 (`level`; and, in a one-repeat view, inside the wedge:
 * `inside`), in the layout's coordinates, padded. Picots reach out along their direction.
 */
export function levelBounds(L: ChartLayout, level: ArrayLike<number>, inside?: ArrayLike<number>, pad = 0.7): Bounds | null {
  const b: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const grow = (x: number, y: number, p: number) => {
    b.minX = Math.min(b.minX, x - p); b.minY = Math.min(b.minY, y - p);
    b.maxX = Math.max(b.maxX, x + p); b.maxY = Math.max(b.maxY, y + p);
  };
  for (const m of L.nodes) {
    if (!level[m.id] || (inside && !inside[m.id])) continue;
    grow(m.x, m.y, 0.4); grow(m.cx, m.cy, 0.4);
    for (const q of m.legs) grow(q.x, q.y, 0.2);
  }
  if (!Number.isFinite(b.minX)) return null;
  grow(0, 0, 0.3);
  return { minX: b.minX - pad, minY: b.minY - pad, maxX: b.maxX + pad, maxY: b.maxY + pad };
}
