/**
 * The finished chart checked against the pattern it is a chart of (issue C5, audit 2026-12-22).
 *
 * `layoutChart` decides where everything stands; this asks, from the stitch graph alone and without
 * reusing the layout's own working, whether the result is a chart of that graph:
 *  - `missing`   every stitch of the graph is there, once, and in its own round;
 *  - `place`     every coordinate is a number;
 *  - `symbol`    every stitch is drawn as what it is (its type, its symbol);
 *  - `round`     the stitches of a plain round stand on that round, and point away from the centre
 *                (up, in rows); a row's stitches stand in the row;
 *  - `foot`      every stem starts at the stitch, space or gap it is worked into;
 *  - `overlap`   no two stitches are drawn one on the other;
 *  - `crowded`   the symbols do not lie across others they have nothing to do with: every stitch may
 *                be in its place and the drawing still not be readable (the outer rounds of a round
 *                worked along the sides of leaves that nearly touch).
 *
 * What is drawn schematically on purpose, and says so on the chart, is not a fault: the closing
 * rounds of a stuffed piece (closing.ts), a piece worked onto another piece of a project. A decrease
 * whose stitches stand far apart for its height is drawn at its own width in the middle of them
 * (layout.ts): its feet are then checked as a group.
 *
 * Measured 2026-12-22 over the corpus, the fixtures and every preset (444 charts, 340 000 stems):
 * a foot is within 0.02 of a plain stitch, or within the tolerances below where the symbol is drawn
 * beside what it is worked into (a counting chain's top, a picot's loop). The next stitch along is
 * 0.64 or more away.
 */
import { symbolOf } from './symbols';
import { anchorNodes } from './anchors';
import type { Anchor, Graph } from '../graph';
import type { ChartLayout, ChartNode, ChartRound, Pt } from './types';

export type ChartFaultKind = 'missing' | 'place' | 'symbol' | 'round' | 'foot' | 'overlap' | 'crowded';
export interface ChartFault {
  kind: ChartFaultKind;
  /** Index of the round the fault is in (the later one, when two are involved). */
  round: number;
  /** The stitches at fault (node ids). */
  nodes: number[];
  /** How many stitches of the round were checked for it. */
  of: number;
}

/** A stem starts within this of the stitch it is worked into… */
export const FOOT_TOL = 0.35;
/** …of a chain, a space, a gap, a chain's other side, or a stitch under a border round (whose stems are cut short beside a corner)… */
export const FOOT_TOL_LOOSE = 0.6;
/** …of the top of a counting turning chain (whose node stands at the middle of its last chain). */
export const FOOT_TOL_TCH = 1.1;
/** …and of the edge stitch whose row end it is worked into: the row's side, at any height of it. */
export const FOOT_TOL_SIDE = 1.9;
/** A border's stem beside a corner is cut short on purpose, pointing at its stitch (layout.ts): up to this far short of it, on the line to it. */
export const BORDER_SHORT = 1.3;
/** The tops of a row's stitches stand within this of the row's middle one: shells, rings and scallops reach 5.6; a row whose edge has drifted off it, 20 and more. */
export const ROW_TOL = 8;
/** A decrease drawn narrower than its stitches: the middle of its feet within this of the middle of its stitches. */
export const TOG_TOL = 1.2;
/** Crosses this close (half a cross) are drawn one on the other… */
export const OVERLAP = 0.2;
/** …and stitches with a stem, tops and feet this close: two lines' width apart, side by side, they can still be told apart… */
export const OVERLAP_STEM = 0.13;
/** …and tops this close read as one stitch (a decrease) wherever the feet are. */
export const OVERLAP_TOP = 0.05;
/** A symbol lies across another when their lines come within this. */
export const TOUCH = 0.1;
/**
 * …that it has nothing to do with: not worked into, nor within this many stitches of what it is worked
 * into (a dc beside a ring that stands up off the row below crosses the ring's stitches, and is read
 * without trouble).
 */
export const NEARBY = 8;
/** A drawing is unreadable when at least this share of its symbols lie across symbols they have nothing to do with… */
export const CROWDED_SHARE = 0.3;
/** …(the rounds named are those of which this share does)… */
export const CROWDED_ROUND = 0.4;
/** …and there are at least this many symbols. Measured: the two leaf doilies 0.34 and 0.41, every other chart under 0.2. */
export const CROWDED_MIN = 60;

const dist = (a: Pt, b: Pt) => Math.hypot(a.x - b.x, a.y - b.y);
const mean = (ps: Pt[]): Pt => ({ x: ps.reduce((s, p) => s + p.x, 0) / ps.length, y: ps.reduce((s, p) => s + p.y, 0) / ps.length });
const finite = (p: Pt) => Number.isFinite(p.x) && Number.isFinite(p.y);
/** Distance of p from the segment a–b. */
function toSeg(p: Pt, a: Pt, b: Pt): number {
  const vx = b.x - a.x, vy = b.y - a.y, l = vx * vx + vy * vy;
  const t = l ? Math.max(0, Math.min(1, ((p.x - a.x) * vx + (p.y - a.y) * vy) / l)) : 0;
  return Math.hypot(a.x + vx * t - p.x, a.y + vy * t - p.y);
}
/** Drawn as its cross alone, with no stem (a plain sc: symbols.ts). */
const crossOnly = (n: ChartNode) => (n.symbol.base === 'sc' || n.symbol.base === 'rsc') && n.symbol.legs === 1;

/** How far (in tolerances: over 1 is a fault) a stem's start `q` is from what the leg is worked into; undefined when that is not to be said. */
function footOff(L: ChartLayout, g: Graph, n: ChartNode, a: Anchor, q: Pt): number | undefined {
  const N = L.nodes;
  if ('space' in a) {
    const sp = g.spaces[a.space];
    if (!sp) return Infinity;
    const cs = sp.chains.map((c) => N[c]).filter(Boolean);
    // (a magic ring has no chains: its circle about the centre)
    if (!cs.length) return L.ring && L.ring.space === sp.id && !L.project ? Math.abs(Math.hypot(q.x, q.y) - L.ring.r) / FOOT_TOL : undefined;
    // anywhere on the loop, from the stitch it leaves to the one it ends at, or inside it
    const c0 = sp.chains[0], c1 = sp.chains[sp.chains.length - 1];
    const loop: Pt[] = sp.kind === 'ring' ? cs : [N[c0 - 1], ...cs, N[c1 + 1]].filter((c) => c && c.round === sp.round);
    let d = Math.min(...cs.map((c) => dist(c, q)), dist(mean(cs), q));
    for (let i = 1; i < loop.length; i++) d = Math.min(d, toSeg(q, loop[i - 1], loop[i]));
    if (sp.kind === 'ring' && cs.length > 2) d = Math.min(d, toSeg(q, cs[0], cs[cs.length - 1]));
    return d / FOOT_TOL_LOOSE;
  }
  const at = anchorNodes(a).map((t) => N[t]);
  if (at.some((t) => !t)) return Infinity;
  const d = dist(q, mean(at)), t = at[0];
  if (L.rounds[n.round]?.border && n.legs.length === 1 && d <= BORDER_SHORT && toSeg(q, n, mean(at)) < 0.1 && dist(n, mean(at)) > d) return 0;
  if (at.length === 2) {
    // (between the two, not at one of them: the middle half of the way across, at any height of it)
    const [p, u] = at, wx = u.x - p.x, wy = u.y - p.y, f = ((q.x - p.x) * wx + (q.y - p.y) * wy) / Math.max(1e-9, wx * wx + wy * wy);
    if (f < 0.25 || f > 0.75) return Infinity;
  }
  // (a corner-to-corner piece: what is worked into a tile's edge is spread along that edge)
  if (a.part === 'side' || (a.part === 'base' && L.c2c)) return d / FOOT_TOL_SIDE;
  if (t.kind === 'tch') return d / FOOT_TOL_TCH;
  return d / (t.kind !== 'stitch' || at.length > 1 || a.part || L.rounds[n.round]?.border ? FOOT_TOL_LOOSE : FOOT_TOL);
}

/** Rounds drawn schematically, away from what they are worked into (closing.ts says so on the chart). */
function schematicFrom(L: ChartLayout): number {
  if (!L.closed) return Infinity;
  if (L.closed.disc) return L.closed.disc.from;
  // a piece that closes and widens again: its decreasing rounds are rings round the rounds before
  // them — from the first round with fewer stitches than the one before
  const rows = L.closed.profile?.rows ?? [];
  for (let i = 1; i < rows.length; i++) if (rows[i].count < rows[i - 1].count) return rows[i].round;
  return 0;
}

/** Every way the finished layout is not a chart of the graph. Empty for a correct chart. */
export function chartFaults(layout: ChartLayout, graph: Graph): ChartFault[] {
  const N = layout.nodes, out: ChartFault[] = [];
  const bad = new Map<string, ChartFault>();
  const seen = new Map<string, number>();
  const kinds: ChartFaultKind[] = ['missing', 'place', 'symbol', 'round', 'foot', 'overlap', 'crowded'];
  const count = (kind: ChartFaultKind, round: number) => { const k = `${kind}:${round}`; seen.set(k, (seen.get(k) ?? 0) + 1); };
  const fail = (kind: ChartFaultKind, round: number, ...ids: number[]) => {
    const k = `${kind}:${round}`;
    let f = bad.get(k);
    if (!f) bad.set(k, (f = { kind, round, nodes: [], of: 0 }));
    for (const id of ids) if (!f.nodes.includes(id)) f.nodes.push(id);
  };
  const pieceOf = (round: number) => graph.rounds[round]?.piece ?? -1;
  const schematicWhole = schematicFrom(layout);
  // (parts that are sewn together: each closes by itself)
  const parts = graph.sewing && layout.project?.pieces.map((P) => (P.local ? P.firstRound + schematicFrom(P.local) : Infinity));
  const schematicAt = (k: number) => (parts ? parts[pieceOf(k)] ?? Infinity : schematicWhole);
  /** nodes that are where they can be drawn at all */
  const ok = new Uint8Array(graph.nodes.length);
  const inward = new Map<number, number[]>();

  for (const nd of graph.nodes) {
    const n = N[nd.id], k = nd.round;
    count('missing', k);
    if (!n || n.id !== nd.id || n.round !== k) { fail('missing', k, nd.id); continue; }
    count('place', k);
    if (![n.x, n.y, n.cx, n.cy, n.rot].every(Number.isFinite) || !n.legs.every(finite)) { fail('place', k, nd.id); continue; }
    ok[nd.id] = 1;
    count('symbol', k);
    // (a seam stitch has its own symbol, and a picot joined to a neighbour is drawn whole: assembly.ts)
    const want = symbolOf(nd), bare = (key: string) => key.replace(/:(spike|held)$/, '');
    const own = !!n.symbol.seam || n.kind === 'picot';
    if (n.type !== nd.type || n.symbol.base !== want.base || (!own && bare(n.symbol.key) !== bare(want.key)) || (n.kind === 'slst' && nd.type !== 'slst' && nd.type !== 'ch')) fail('symbol', k, nd.id);
  }

  const plainRound = (R: ChartRound) => layout.mode === 'radial' && !layout.project && !layout.closed && !layout.c2c && !R.frame && !R.pointed && !R.lobed && !R.behind && !R.center;
  for (const nd of graph.nodes) {
    const n = N[nd.id], k = nd.round, R = layout.rounds[k];
    if (!ok[nd.id] || !R || n.kind !== 'stitch') continue;
    const o = layout.mode === 'radial' ? { x: 0, y: 0 } : null;
    if (o && plainRound(R) && !n.arm) {
      count('round', k);
      if (Math.abs(dist(n, o) - n.r) > 0.6) fail('round', k, nd.id);
    }
    if (k >= schematicAt(k) || !nd.into.length) continue;
    // (worked onto another piece of the project: tied to it, not standing on it)
    if (nd.into.some((a) => pieceOf('node' in a ? graph.nodes[a.node]?.round : graph.spaces[a.space]?.round) !== pieceOf(k))) continue;
    count('foot', k);
    if (n.legs.length !== nd.into.length) { fail('foot', k, nd.id); continue; }
    if (nd.into.some((a) => ('node' in a ? anchorNodes(a) : graph.spaces[a.space]?.chains ?? []).some((t) => !ok[t]))) continue;
    const off = nd.into.map((a, i) => footOff(layout, graph, n, a, n.legs[i]));
    if (off.some((d) => d !== undefined && d > 1)) {
      // a decrease drawn at its own width: its feet about the middle of its stitches, inside them
      const at = nd.into.map((a) => mean(('node' in a ? anchorNodes(a) : graph.spaces[a.space].chains).map((t) => N[t])));
      const m = mean(at), mq = mean(n.legs);
      const span = Math.max(...at.map((p) => dist(p, m)));
      if (nd.into.length < 2 || dist(m, mq) > TOG_TOL || Math.max(...n.legs.map((q) => dist(q, mq))) > span + FOOT_TOL) fail('foot', k, nd.id);
    }
    // pointing out from the centre / up from the row (a round, not a single stitch: some lean); the rows of a shawl (`lobed`) bend
    // round the place it begins at, and point away from there
    const upright = layout.mode === 'radial' ? plainRound(R) && !n.arm
      : !layout.project && !layout.edging && !layout.mitre && !layout.c2c && R.kind === 'row' && !R.side && !R.frame;
    if (upright && !n.spike && !n.behind) {
      const q = mean(n.legs);
      if (!inward.has(k)) inward.set(k, []);
      inward.get(k)!.push(layout.mode === 'radial' || R.lobed ? (Math.hypot(n.x, n.y) < Math.hypot(q.x, q.y) - 0.1 ? nd.id : -1) : (n.y > q.y + 0.1 ? nd.id : -1));
    }
  }
  for (const [k, l] of inward) { const w = l.filter((id) => id >= 0); if (w.length * 2 > l.length) fail('round', k, ...w); }

  // --- a row's stitches in the row
  if (layout.mode !== 'radial' && !layout.project && !layout.edging && !layout.mitre && !layout.c2c) {
    for (const R of layout.rounds) {
      if (R.kind !== 'row' || R.first < 0 || R.border || R.side || R.frame || R.lobed) continue;
      const ns = N.slice(R.first, R.last + 1).filter((n) => n && ok[n.id] && n.kind === 'stitch');
      if (ns.length < 3) continue;
      const mid = ns.map((n) => n.y).sort((a, b) => a - b)[ns.length >> 1];
      for (const n of ns) { count('round', R.index); if (Math.abs(n.y - mid) > ROW_TOL) fail('round', R.index, n.id); }
    }
  }

  // --- one stitch drawn on another
  const sts = N.filter((n, id) => n && ok[id] && n.kind === 'stitch').sort((a, b) => a.x - b.x);
  const footOf = (n: ChartNode) => (n.legs.length ? mean(n.legs) : n);
  for (const n of sts) count('overlap', n.round);
  for (let i = 0; i < sts.length; i++) {
    const a = sts[i];
    for (let j = i + 1; j < sts.length && sts[j].x - a.x < OVERLAP; j++) {
      const b = sts[j], d = dist(a, b);
      if (d >= OVERLAP) continue;
      const same = crossOnly(a) && crossOnly(b) ? dist({ x: a.cx, y: a.cy }, { x: b.cx, y: b.cy }) < OVERLAP / 2
        : d < OVERLAP_STEM && dist(footOf(a), footOf(b)) < OVERLAP_STEM && crossOnly(a) === crossOnly(b);
      if (same || d < OVERLAP_TOP) fail('overlap', Math.max(a.round, b.round), a.round > b.round ? a.id : b.id);
    }
  }

  for (const f of crowding(layout, graph, ok)) { bad.set(`crowded:${f.round}`, f); }
  for (const f of bad.values()) { if (f.kind !== 'crowded') f.of = seen.get(`${f.kind}:${f.round}`) ?? f.nodes.length; out.push(f); }
  return out.sort((a, b) => a.round - b.round || kinds.indexOf(a.kind) - kinds.indexOf(b.kind));
}

type Seg = { id: number; a: Pt; b: Pt; lo: number; hi: number };
const cross3 = (a: Pt, b: Pt, c: Pt) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
function segDist(s: Seg, t: Seg): number {
  if (cross3(s.a, s.b, t.a) * cross3(s.a, s.b, t.b) < 0 && cross3(t.a, t.b, s.a) * cross3(t.a, t.b, s.b) < 0) return 0;
  return Math.min(toSeg(s.a, t.a, t.b), toSeg(s.b, t.a, t.b), toSeg(t.a, s.a, s.b), toSeg(t.b, s.a, s.b));
}

/** Rounds whose symbols lie across the rest of the drawing, when so much of it does that it cannot be read. */
function crowding(L: ChartLayout, g: Graph, ok: Uint8Array): ChartFault[] {
  if (L.closed || L.project || L.c2c) return [];
  const segs: Seg[] = [];
  const seg = (id: number, a: Pt, b: Pt) => segs.push({ id, a, b, lo: Math.min(a.x, b.x), hi: Math.max(a.x, b.x) });
  const drawn: number[] = [];
  for (const n of L.nodes) {
    // (layers behind and spikes pass under or through other rounds by design, and are drawn so)
    if (!n || !ok[n.id] || n.behind || n.spike || n.symbol.spike || n.kind === 'slst' || n.kind === 'tch' || n.kind === 'ringch') continue;
    drawn.push(n.id);
    if (n.kind === 'stitch' && !crossOnly(n)) {
      for (const q of n.legs) seg(n.id, { x: q.x + (n.x - q.x) * 0.15, y: q.y + (n.y - q.y) * 0.15 }, { x: q.x + (n.x - q.x) * 0.95, y: q.y + (n.y - q.y) * 0.95 });
    } else {
      const h = n.kind === 'chain' ? 0.2 : 0.1, r = n.kind === 'chain' ? n.rot : 0;
      seg(n.id, { x: n.cx - Math.cos(r) * h, y: n.cy - Math.sin(r) * h }, { x: n.cx + Math.cos(r) * h, y: n.cy + Math.sin(r) * h });
    }
  }
  if (drawn.length < CROWDED_MIN) return [];
  const bases = new Map<number, Set<number>>();
  /** what a stitch is worked into, and what stands near that along the work */
  const basesOf = (id: number) => {
    let s = bases.get(id);
    if (!s) {
      s = new Set();
      for (const a of g.nodes[id].into) for (const t of 'node' in a ? anchorNodes(a) : g.spaces[a.space]?.chains ?? []) for (let d = -NEARBY; d <= NEARBY; d++) s.add(t + d);
      bases.set(id, s);
    }
    return s;
  };
  const place = (id: number) => JSON.stringify(g.nodes[id].into);
  segs.sort((s, t) => s.lo - t.lo);
  const touching = new Set<number>(), over = new Set<number>();
  for (let i = 0; i < segs.length; i++) {
    const s = segs[i];
    for (let j = i + 1; j < segs.length && segs[j].lo < s.hi + TOUCH; j++) {
      const t = segs[j];
      if (s.id === t.id || (touching.has(s.id) && touching.has(t.id) && over.has(Math.max(s.id, t.id)))) continue;
      if (Math.min(t.a.y, t.b.y) > Math.max(s.a.y, s.b.y) + TOUCH || Math.max(t.a.y, t.b.y) < Math.min(s.a.y, s.b.y) - TOUCH) continue;
      const same = g.nodes[s.id].round === g.nodes[t.id].round;
      if (same && Math.abs(s.id - t.id) < 4) continue;
      if (segDist(s, t) >= TOUCH) continue;
      if (basesOf(s.id).has(t.id) || basesOf(t.id).has(s.id)) continue;
      if (same && place(s.id) === place(t.id)) continue;
      touching.add(s.id); touching.add(t.id); over.add(Math.max(s.id, t.id));
    }
  }
  if (touching.size < CROWDED_SHARE * drawn.length) return [];
  const per = new Map<number, { all: number; over: number[] }>();
  for (const id of drawn) {
    const k = g.nodes[id].round;
    if (!per.has(k)) per.set(k, { all: 0, over: [] });
    const p = per.get(k)!;
    p.all++;
    if (over.has(id)) p.over.push(id);
  }
  const fs = [...per].map(([round, p]) => ({ kind: 'crowded' as const, round, nodes: p.over, of: p.all })).filter((f) => f.nodes.length);
  const bad = fs.filter((f) => f.nodes.length >= CROWDED_ROUND * f.of && f.of >= 6);
  // (spread thinly over the rounds: named at the worst of them)
  return bad.length ? bad : fs.sort((a, b) => b.nodes.length / b.of - a.nodes.length / a.of).slice(0, 1);
}
