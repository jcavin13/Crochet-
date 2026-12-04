/**
 * Which design and which colourway goes in each slot. Block rules spread several designs over a
 * slot kind; placement rules spread a design's colourways over its slots. "No two adjacent
 * alike" is a graph-colouring problem: randomised DSatur (exact on bipartite graphs such as a
 * square grid) with seeded retries; when it cannot succeed the result says so and how many
 * colourways the layout needs. Everything is deterministic for a seed.
 */
import { prng } from '../../generate/random';
import type { BlockRule, KindAssign, PlacementRule } from './spec';

export interface PlaceSlot {
  id: number;
  key: string;
  kind: string;
  /** kind whose design the slot uses (= kind unless it is a part) */
  base: string;
  cx: number; cy: number;
  row: number; col: number;
  /** rings from the centre */
  ring: number;
}

export function hashStr(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

/** Proper colouring of `nodes` (only edges inside the set count) with at most k colours, randomised DSatur. */
export function dsatur(nodes: number[], nbrs: number[][], k: number, rnd: () => number, balance = true): { color: Map<number, number>; conflicts: number; used: number } {
  const inSet = new Set(nodes);
  const color = new Map<number, number>();
  const satCols = new Map<number, Set<number>>(nodes.map((n) => [n, new Set<number>()]));
  const deg = new Map<number, number>(nodes.map((n) => [n, nbrs[n].filter((m) => inSet.has(m)).length]));
  const tie = new Map<number, number>(nodes.map((n) => [n, rnd()]));
  const usage = new Array<number>(Math.max(1, Math.min(k, 4096))).fill(0);
  const left = new Set(nodes);
  let conflicts = 0, used = 0;
  while (left.size) {
    let best = -1, bs = -1, bd = -1, bt = -1;
    for (const n of left) {
      const s = satCols.get(n)!.size, d = deg.get(n)!, t = tie.get(n)!;
      if (s > bs || (s === bs && (d > bd || (d === bd && t > bt)))) { best = n; bs = s; bd = d; bt = t; }
    }
    left.delete(best);
    const taken = satCols.get(best)!;
    let pick = -1;
    const K = Math.min(k, usage.length);
    if (balance) {
      let bu = Infinity, br = -1;
      for (let c = 0; c < K; c++) {
        if (taken.has(c)) continue;
        const r = rnd();
        if (usage[c] < bu || (usage[c] === bu && r > br)) { bu = usage[c]; br = r; pick = c; }
      }
    } else {
      for (let c = 0; c < K; c++) if (!taken.has(c)) { pick = c; break; }
    }
    if (pick < 0) {
      // nothing allowed: the colour least used among the neighbours
      const cnt = new Array<number>(K).fill(0);
      for (const m of nbrs[best]) { const c = color.get(m); if (c !== undefined && c < K) cnt[c]++; }
      pick = cnt.indexOf(Math.min(...cnt));
      conflicts += cnt[pick];
    }
    color.set(best, pick);
    usage[pick]++;
    used = Math.max(used, pick + 1);
    for (const m of nbrs[best]) if (inSet.has(m) && left.has(m)) satCols.get(m)!.add(pick);
  }
  return { color, conflicts, used };
}

/** Smallest number of colours DSatur needs for these nodes (an upper bound on the chromatic number). */
export function colorsNeeded(nodes: number[], nbrs: number[][]): number {
  if (!nodes.length) return 0;
  return dsatur(nodes, nbrs, 4096, () => 0.5, false).used;
}

function weightedPick<T>(items: { v: T; w: number }[], r: number): T {
  let ws = items.map((i) => Math.max(0, i.w));
  let tot = ws.reduce((a, b) => a + b, 0);
  if (tot <= 0) { ws = items.map(() => 1); tot = items.length; }
  let x = r * tot;
  for (let i = 0; i < items.length; i++) { x -= ws[i]; if (x < 0) return items[i].v; }
  return items[items.length - 1].v;
}

/** Index 0..n-1 per slot for a "pattern" rule over a group of slots. */
function patternIndex(rule: PlacementRule | BlockRule, group: PlaceSlot[], nbrs: number[][], n: number, rnd: () => number, pitch: number, dither: boolean): Map<number, number> {
  const out = new Map<number, number>();
  if (!group.length) return out;
  const ids = group.map((s) => s.id);
  const xs = group.map((s) => s.cx), ys = group.map((s) => s.cy);
  const x0 = Math.min(...xs), x1 = Math.max(...xs), y0 = Math.min(...ys), y1 = Math.max(...ys);
  const mx = (x0 + x1) / 2, my = (y0 + y1) / 2;
  const jitter = () => (dither ? (rnd() - 0.5) * (0.9 / n) : 0);
  switch (rule) {
    case 'checkerboard': {
      const { color } = dsatur(ids, nbrs, 4096, () => 0.5, false);
      for (const s of group) out.set(s.id, color.get(s.id)! % n);
      break;
    }
    case 'alternate':
      group.forEach((s, i) => out.set(s.id, i % n));
      break;
    case 'diagonal':
      for (const s of group) out.set(s.id, ((Math.round((s.cx - x0 + s.cy - y0) / pitch) % n) + n) % n);
      break;
    case 'rows':
      for (const s of group) out.set(s.id, ((s.row % n) + n) % n);
      break;
    case 'columns':
      for (const s of group) out.set(s.id, ((s.col % n) + n) % n);
      break;
    case 'rings':
      for (const s of group) out.set(s.id, s.ring % n);
      break;
    case 'gradient-lr':
      for (const s of group) { const t = x1 > x0 ? (s.cx - x0) / (x1 - x0) : 0; out.set(s.id, clampI(Math.floor((t + jitter()) * n), n)); }
      break;
    case 'gradient-centre': {
      const dmax = Math.max(1e-9, ...group.map((s) => Math.hypot(s.cx - mx, s.cy - my)));
      for (const s of group) { const t = Math.hypot(s.cx - mx, s.cy - my) / dmax; out.set(s.id, clampI(Math.floor((t + jitter()) * n), n)); }
      break;
    }
    case 'mirror': {
      const at = new Map<string, number>();
      const k = (x: number, y: number) => `${Math.round(x / 2)},${Math.round(y / 2)}`;
      for (const s of group) at.set(k(s.cx, s.cy), s.id);
      for (const s of group) if (s.cx <= mx + 1) out.set(s.id, Math.floor(rnd() * n));
      for (const s of group) {
        if (out.has(s.id)) continue;
        const twin = at.get(k(2 * mx - s.cx, s.cy));
        out.set(s.id, twin !== undefined && out.has(twin) ? out.get(twin)! : Math.floor(rnd() * n));
      }
      break;
    }
    default:
      for (const s of group) out.set(s.id, Math.floor(rnd() * n));
  }
  return out;
}

const clampI = (i: number, n: number) => Math.max(0, Math.min(n - 1, i));

/** Design id per slot (undefined: the kind has no design). */
export function assignDesigns(slots: PlaceSlot[], nbrs: number[][], kinds: Record<string, KindAssign | undefined>, seed: number, pitch: number): Map<number, string | undefined> {
  const out = new Map<number, string | undefined>();
  const byBase = new Map<string, PlaceSlot[]>();
  for (const s of slots) { const l = byBase.get(s.base); if (l) l.push(s); else byBase.set(s.base, [s]); }
  for (const [base, group] of byBase) {
    const a = kinds[base];
    const ds = a?.designs.filter((d) => d.id) ?? [];
    if (!ds.length) { for (const s of group) out.set(s.id, undefined); continue; }
    if (ds.length === 1) { for (const s of group) out.set(s.id, ds[0].id); continue; }
    const rnd = prng(seed * 31 + hashStr(base));
    // blocks are decided on the full slots; parts follow by position (a part has the same rule inputs)
    if (a!.blocks === 'random') {
      for (const s of group) out.set(s.id, weightedPick(ds.map((d) => ({ v: d.id, w: d.weight })), rnd()));
      continue;
    }
    if (a!.blocks === 'medallion') {
      const m = Math.max(0, a!.medallion ?? 1);
      for (const s of group) out.set(s.id, s.ring <= m - 1 ? ds[0].id : ds[1 + ((s.ring - m) % (ds.length - 1))].id);
      continue;
    }
    const idx = patternIndex(a!.blocks, group, nbrs, ds.length, rnd, pitch, false);
    for (const s of group) out.set(s.id, ds[idx.get(s.id) ?? 0].id);
  }
  return out;
}

export interface ColorwayResult {
  cw: Map<number, string | undefined>;
  /** adjacent equal pairs left (no-adjacent rule) */
  conflicts: number;
  /** per design: colourways needed for no-adjacent, when fewer were given */
  short: { design: string; have: number; need: number }[];
}

/** Colourway id per slot. Groups = slots of one design; neighbours outside the group do not count. */
export function assignColorways(slots: PlaceSlot[], nbrs: number[][], designOf: Map<number, string | undefined>, colorwaysOf: (design: string) => string[], rule: PlacementRule, seed: number, pitch: number, dither = true): ColorwayResult {
  const cw = new Map<number, string | undefined>();
  const groups = new Map<string, PlaceSlot[]>();
  for (const s of slots) {
    const d = designOf.get(s.id);
    if (!d) { cw.set(s.id, undefined); continue; }
    const l = groups.get(d);
    if (l) l.push(s); else groups.set(d, [s]);
  }
  let conflicts = 0;
  const short: ColorwayResult['short'] = [];
  for (const [d, group] of groups) {
    const ids = colorwaysOf(d);
    if (ids.length <= 1) { for (const s of group) cw.set(s.id, ids[0]); continue; }
    const n = ids.length;
    const base = seed * 1009 + hashStr(d);
    if (rule === 'no-adjacent') {
      const nodes = group.map((s) => s.id);
      let best: ReturnType<typeof dsatur> | undefined;
      for (let t = 0; t < 24; t++) {
        const r = dsatur(nodes, nbrs, n, prng(base + t * 7777));
        if (!best || r.conflicts < best.conflicts) best = r;
        if (best.conflicts === 0) break;
      }
      for (const s of group) cw.set(s.id, ids[best!.color.get(s.id)!]);
      if (best!.conflicts > 0) {
        conflicts += best!.conflicts;
        short.push({ design: d, have: n, need: colorsNeeded(nodes, nbrs) });
      }
      continue;
    }
    const idx = patternIndex(rule, group, nbrs, n, prng(base), pitch, dither);
    for (const s of group) cw.set(s.id, ids[idx.get(s.id) ?? 0]);
  }
  return { cw, conflicts, short };
}

/** Adjacent pairs with the same design and colourway. */
export function alikePairs(nbrs: number[][], designOf: Map<number, string | undefined>, cwOf: Map<number, string | undefined>): [number, number][] {
  const out: [number, number][] = [];
  nbrs.forEach((list, a) => {
    for (const b of list) {
      if (b <= a) continue;
      const da = designOf.get(a), db = designOf.get(b);
      if (da && da === db && cwOf.get(a) !== undefined && cwOf.get(a) === cwOf.get(b)) out.push([a, b]);
    }
  });
  return out;
}
