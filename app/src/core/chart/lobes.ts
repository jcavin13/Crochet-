/**
 * Lobes (issue C-vine-leaf): a piece whose first round is a few long chain loops thrown out from the
 * centre ring and whose next round covers each loop on both sides, one loop after the other, the
 * round left open — Riego's vine leaf, "(ch 11, dc in ring) 3 times, turn; (2 dc, 10 tr, ch 4, 5 tr,
 * 3 dc) in next ch-11 sp, …". Such a piece is not a ring about its centre: each loop becomes a lobe,
 * and the stitches of the covering round stand on the loop, not on a circle round the centre. Laid
 * out as rounds (layout.ts) they were spread round a circle on long stems converging on the loops.
 *
 * The class, from the stitch graph alone (`planLobes`):
 *  1. a single piece in rounds (no rows, no pieces) started on a ring (the first space is a ring);
 *  2. the loop round (the first round) holds only the ring's chains and its closing slip stitch,
 *     stitches worked into the ring, and m ≥ 2 runs of chains, each run one chain space of at least
 *     LOBE_MIN_CHAINS chains closed by a stitch worked into the ring: a loop whose two ends are at the
 *     centre (a lobe), not an arch between neighbouring stitches of a round;
 *  3. the covering round (the next) is worked into the loops and the ring only: each loop is covered
 *     by one unbroken run of at least max(n + 2, 1.5·n) stitches (n = its chains: more than the loop
 *     holds side by side — both its sides), with nothing between them but chains made at the lobe's
 *     tip (worked over by a later round, or left as a loop);
 *  4. neither round is joined: the lobes are worked one after the other and the work does not close
 *     round the centre (a flower of joined petal loops is a ring about its centre, and stays one);
 *  5. every later round is worked only into the round just before it (its stitches, chains or chain
 *     spaces), so it follows the outline the lobes make.
 *
 * The layout (`applyLobes`, after the rounds layout, which it replaces from the loop round on; the
 * centre ring stays):
 *  - the lobes fan out from the ring in the loop round's working order, centred on 12 o'clock, a
 *    quarter turn apart for three (2π/(m+1)), wider when their stitches would meet; the stitches of
 *    the loop round stand on the ring between them, at the lobes' feet;
 *  - each loop is drawn as long as the stitches covering it need (their bases side by side) and is
 *    made of two arcs that meet at the lobe's tip, half way along it: the covering round turns there
 *    (the chains it makes at the tip arch over it); a side with more stitches than the other has
 *    them closer together (a lobe bent by its counts bowed into its neighbour);
 *  - the covering round's stitches are seated along their loop in working order (the "seat along the
 *    loop" rule of the rounds layout: each at its own place on the loop, standing square to it on its
 *    outer side, its own height); in the notch between two lobes they lean towards their lobe's tip
 *    so they do not reach into the neighbouring lobe; the chains at the tip arch over it;
 *  - each later round stands on what it is worked into: a stitch on the top of its anchor, in the
 *    direction that stitch stands; a stitch in a chain space at its place along the chain's arch;
 *    chains arch outwards between the stitches either side.
 * Rounds laid out so are `lobed`: they have no flatness band (the circle rule does not describe a
 * leaf) and are drawn by their symbols alone.
 */
import type { Graph, Node } from '../graph';
import { roundTangle } from './faithful';
import type { ChartLayout, ChartNode, Pt } from './types';

/** Fewest chains in a loop that makes a lobe. */
export const LOBE_MIN_CHAINS = 6;

export interface LobeLoop {
  /** The loop's chain space and its chains (in the loop round's working order, foot A → foot B). */
  space: number;
  chains: number[];
  /** The node before the loop's first chain and the stitch after its last (worked into the ring). */
  before: number;
  after: number;
  /** The stitches of the covering round worked into this loop, in working order. */
  cover: number[];
  /** Chains of the covering round made between two of `cover` (the lobe's tip), in working order. */
  tip: number[];
}

export interface LobePlan {
  /** The centre ring's space. */
  ring: number;
  loopRound: number;
  coverRound: number;
  /** The loops in the loop round's working order. */
  loops: LobeLoop[];
  /** Rounds after the covering round (each worked into the one before). */
  outer: number[];
}

const isStitch = (n: Node) => n.type !== 'ch' && n.type !== 'slst' && n.type !== 'picot';
const inSpace = (n: Node, sp: number) => n.into.length === 1 && 'space' in n.into[0] && n.into[0].space === sp;

/** The lobes of a piece (the class above), or null. Reads the graph only. */
export function planLobes(graph: Graph): LobePlan | null {
  if (graph.pieces?.length) return null;
  if (graph.rounds.some((r) => r.kind !== 'round')) return null;
  const R0 = graph.rounds[0], R1 = graph.rounds[1];
  if (!R0 || !R1 || R0.first < 0 || R1.first < 0) return null;
  // 4. not joined
  if (R0.joined || R1.joined) return null;
  const ring = graph.spaces.find((s) => s.kind === 'ring' && !s.mid);
  if (!ring || ring.round !== 0) return null;
  const ringCh = new Set(ring.chains);
  // 2. the loop round
  const loops: LobeLoop[] = [];
  let id = R0.first;
  while (id <= R0.last && ringCh.has(id)) id++;
  // (the ring's closing slip stitch)
  if (ring.chains.length && id <= R0.last && graph.nodes[id].type === 'slst' && graph.nodes[id].into.every((a) => 'node' in a && ringCh.has(a.node))) id++;
  let prev = id - 1;
  while (id <= R0.last) {
    const n = graph.nodes[id];
    if (n.type === 'ch') {
      if (n.into.length || n.role === 'tch' || n.tag) return null;
      const run: number[] = [];
      while (id <= R0.last && graph.nodes[id].type === 'ch' && !graph.nodes[id].into.length && !graph.nodes[id].tag) run.push(id++);
      const sp = graph.spaces.find((s) => s.kind === 'chsp' && s.round === 0 && s.chains.length === run.length && s.chains.every((c, i) => c === run[i]));
      if (!sp || run.length < LOBE_MIN_CHAINS) return null;
      const after = graph.nodes[id];
      if (!after || !isStitch(after) || !inSpace(after, ring.id)) return null;
      loops.push({ space: sp.id, chains: run, before: prev, after: after.id, cover: [], tip: [] });
      continue;
    }
    if (!isStitch(n) || !inSpace(n, ring.id)) return null;
    prev = id;
    id++;
  }
  if (loops.length < 2) return null;
  // 3. the covering round
  const loopOf = new Map(loops.map((l, i) => [l.space, i] as [number, number]));
  let cur = -1;
  const done = new Set<number>();
  let pendingCh: number[] = [];
  for (let q = R1.first; q <= R1.last; q++) {
    const n = graph.nodes[q];
    if (n.type === 'ch') {
      if (n.into.length || n.tag || n.role === 'tch' || cur < 0) return null;
      pendingCh.push(q);
      continue;
    }
    if (!isStitch(n) || n.into.length !== 1 || !('space' in n.into[0])) return null;
    const sp = n.into[0].space;
    if (sp === ring.id) {
      if (pendingCh.length) return null;
      if (cur >= 0) done.add(cur);
      cur = -1;
      continue;
    }
    const li = loopOf.get(sp);
    if (li === undefined) return null;
    if (li !== cur) {
      if (pendingCh.length || done.has(li)) return null;
      if (cur >= 0) done.add(cur);
      cur = li;
    } else if (pendingCh.length) { loops[li].tip.push(...pendingCh); }
    pendingCh = [];
    loops[li].cover.push(q);
  }
  if (pendingCh.length) return null;
  for (const l of loops) {
    const n = l.chains.length;
    if (l.cover.length < Math.max(n + 2, Math.ceil(1.5 * n))) return null;
  }
  // 5. later rounds: worked into the round before only
  const outer: number[] = [];
  for (let k = 2; k < graph.rounds.length; k++) {
    const R = graph.rounds[k];
    if (R.first < 0) continue;
    const before = outer.length ? outer[outer.length - 1] : 1;
    for (let q = R.first; q <= R.last; q++) {
      const n = graph.nodes[q];
      if (n.type === 'ch') { if (n.into.length || n.tag) return null; continue; }
      if (n.type === 'picot' || !n.into.length) return null;
      for (const a of n.into) {
        if ('space' in a) { const sp = graph.spaces[a.space]; if (!sp || sp.kind !== 'chsp' || sp.round !== before) return null; }
        else if (a.part || a.between !== undefined || !graph.nodes[a.node] || graph.nodes[a.node].round !== before) return null;
      }
    }
    outer.push(k);
  }
  return { ring: ring.id, loopRound: 0, coverRound: 1, loops, outer };
}

/* ------------------------------------------------------------------ geometry */

const TAU = Math.PI * 2;
const add = (a: Pt, b: Pt, s = 1): Pt => ({ x: a.x + b.x * s, y: a.y + b.y * s });
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const dot = (a: Pt, b: Pt) => a.x * b.x + a.y * b.y;
const len = (a: Pt) => Math.hypot(a.x, a.y);
const unit = (a: Pt): Pt => { const l = len(a); return l > 1e-12 ? { x: a.x / l, y: a.y / l } : { x: 1, y: 0 }; };
const perp = (a: Pt): Pt => ({ x: -a.y, y: a.x });
/** Screen direction (y down) of the math angle φ (counter-clockwise from 3 o'clock). */
const dirOf = (phi: number): Pt => ({ x: Math.cos(phi), y: -Math.sin(phi) });

/** A point on a curve with its unit tangent (the way the curve runs) and its outward unit normal. */
interface Station { p: Pt; t: Pt; n: Pt }

/**
 * A circular arc from P to Q of length L (at least the chord), bowing towards `o`: a straight line
 * when L is the chord. `at(u)`, u ∈ [0, L] from P.
 */
function arcPQ(P: Pt, Q: Pt, L: number, o: Pt): { L: number; at(u: number): Station } {
  const ch = sub(Q, P), c = len(ch);
  const e = unit(ch);
  let q = perp(e);
  if (dot(q, o) < 0) q = { x: -q.x, y: -q.y };
  if (c < 1e-9) return { L: 0, at: () => ({ p: P, t: e, n: q }) };
  if (L <= c * 1.0005) return { L: c, at: (u) => ({ p: add(P, e, Math.min(c, Math.max(0, u))), t: e, n: q }) };
  // sin θ / θ = c / L, θ ∈ (0, π): half the angle the arc subtends
  let lo = 1e-6, hi = Math.PI - 1e-6;
  for (let i = 0; i < 64; i++) { const m = (lo + hi) / 2; if (Math.sin(m) / m > c / L) lo = m; else hi = m; }
  const th = (lo + hi) / 2, R = c / (2 * Math.sin(th));
  const M = add(P, ch, 0.5);
  const O = add(M, q, -R * Math.cos(th));
  const a0 = Math.atan2(P.y - O.y, P.x - O.x);
  // the way round that passes through the bow (M + q·R(1 − cos θ))
  const B = add(M, q, R * (1 - Math.cos(th)));
  const aB = Math.atan2(B.y - O.y, B.x - O.x);
  const wrap = (a: number) => { let d = a; while (d <= -Math.PI) d += TAU; while (d > Math.PI) d -= TAU; return d; };
  const sg = Math.sign(wrap(aB - a0)) || 1;
  return {
    L,
    at: (u) => {
      const a = a0 + sg * (2 * th) * (Math.min(L, Math.max(0, u)) / L);
      const r = { x: Math.cos(a), y: Math.sin(a) };
      return { p: add(O, r, R), t: { x: -r.y * sg, y: r.x * sg }, n: r };
    },
  };
}

/** n chains on an arc from P to Q bowing towards o: centres and tangent angles (SVG radians). */
function chainsOn(P: Pt, Q: Pt, n: number, o: Pt, pitch: number): { p: Pt; rot: number; nrm: Pt }[] {
  const pad = 0.26;
  const c = len(sub(Q, P));
  const L = Math.max(c * 1.04, n * pitch + 2 * pad);
  const A = arcPQ(P, Q, L, o);
  const out: { p: Pt; rot: number; nrm: Pt }[] = [];
  const step = (A.L - 2 * pad) / n;
  for (let i = 0; i < n; i++) {
    const s = A.at(pad + (i + 0.5) * step);
    out.push({ p: s.p, rot: Math.atan2(s.t.y, s.t.x), nrm: s.n });
  }
  return out;
}

/** Distance from p along unit d to the first crossing with a polyline (Infinity if none). */
function rayHit(p: Pt, d: Pt, poly: Pt[]): number {
  let best = Infinity;
  for (let i = 0; i + 1 < poly.length; i++) {
    const a = poly[i], b = poly[i + 1];
    const s = sub(b, a);
    const den = d.x * s.y - d.y * s.x;
    if (Math.abs(den) < 1e-12) continue;
    const w = sub(a, p);
    const t = (w.x * s.y - w.y * s.x) / den;
    const v = (w.x * d.y - w.y * d.x) / den;
    if (t > 1e-6 && v >= 0 && v <= 1) best = Math.min(best, t);
  }
  return best;
}

/** The open side of the fan (between the last lobe and the first) is this much wider than a notch. */
const SINUS = (30 * Math.PI) / 180;
/** Length of a lobe's side over its chord (a little rounder than straight). */
const LOBE_BOW = 1.12;
/** Room a stitch base takes along its loop (chart units): its symbol and a little air. */
const SEAT = 0.76;
/** The closest two stitch bases may stand along a loop. */
const SEAT_MIN = 0.64;
/** From a foot of the loop to the first stitch seated on it. */
const FOOT = 0.4;
/** From a foot shared by two lobes (a notch) to the first stitch seated on either. */
const FOOT_SHARED = 0.85;
/** Extra room at the tip, where the round turns. */
const TIP_GAP = 0.5;
/** The covering round's stitches lean towards their lobe's tip at most this much (radians). */
const MAX_LEAN = (68 * Math.PI) / 180;
/** Air kept between the reach of two stitches facing each other across a notch. */
const NOTCH_AIR = 0.35;
/** Half the angle a lobe's side subtends at the bow LOBE_BOW (θ / sin θ = LOBE_BOW). */
const BOW_HALF = (() => { let lo = 1e-6, hi = Math.PI - 1e-6; for (let i = 0; i < 64; i++) { const md = (lo + hi) / 2; if (md / Math.sin(md) < LOBE_BOW) lo = md; else hi = md; } return (lo + hi) / 2; })();
/** A side leaving a notch keeps this angle (radians) from the notch's middle line. */
const NOTCH_EPS = (14 * Math.PI) / 180;
/** A covering stitch leans at most this much where the notch's middle line demands it. */
const NOTCH_LEAN = (86 * Math.PI) / 180;

interface Seat { id: number; u: number; h: number }

/**
 * Redraw the piece as lobes (the module comment). `hOf` = a node's height in chart units, `pitch` =
 * a chain's length. The rounds layout is replaced from the loop round on; nothing is changed when
 * the plan cannot be drawn (a non-finite point).
 */
export function applyLobes(out: ChartLayout, graph: Graph, plan: LobePlan, hOf: (n: Node) => number, pitch: number): void {
  const ringR = out.ring?.r ?? 0.5;
  const m = plan.loops.length;
  const k0 = plan.loopRound, k1 = plan.coverRound;
  const dir0 = out.rounds[k0]?.dir ?? 1;
  const N = out.nodes.length;
  // new placement, committed at the end
  const P = new Map<number, Partial<ChartNode>>();
  /** the way each placed node faces outwards (a stitch: its stem; a chain: its arch's normal) */
  const OUT = new Map<number, Pt>();
  const H = (id: number) => Math.max(0.55, hOf(graph.nodes[id]));
  const setStitch = (id: number, base: Pt, d: Pt, h = H(id)) => {
    const top = add(base, d, h);
    const back = Math.min(0.4, h / 2);
    P.set(id, { x: top.x, y: top.y, rot: Math.atan2(d.y, d.x), legs: [base], cx: top.x - d.x * back, cy: top.y - d.y * back });
    OUT.set(id, d);
  };
  const setDot = (id: number, p: Pt, d: Pt) => { P.set(id, { x: p.x, y: p.y, rot: Math.atan2(d.y, d.x), legs: [], cx: p.x, cy: p.y }); OUT.set(id, d); };
  const setChain = (id: number, p: Pt, rot: number, nrm: Pt) => { P.set(id, { x: p.x, y: p.y, rot, legs: [], cx: p.x, cy: p.y, scale: undefined }); OUT.set(id, nrm); };
  const topOf = (id: number): Pt => { const q = P.get(id); return q ? { x: q.x!, y: q.y! } : { x: out.nodes[id].x, y: out.nodes[id].y }; };

  // --- seats of the covering round along each loop (u from foot A)
  const k1Order = plan.loops.map((l) => l.cover[0]);
  // the covering round works the loops in the loop round's order or the other way (turned)
  const reversed = m >= 2 && k1Order[0] > k1Order[m - 1];
  // (the lobe is drawn symmetric, its tip at the middle of the loop: the side with more stitches has
  // them closer together — a lobe drawn bent by its counts bowed into the next lobe)
  const seatsOf = plan.loops.map((l, i) => {
    const tipAfter = l.tip.length ? l.cover.findIndex((c) => c > l.tip[0]) : -1;
    const k = tipAfter > 0 ? tipAfter : Math.ceil(l.cover.length / 2);
    const sides = [l.cover.slice(0, k), l.cover.slice(k)];
    const gapT = tipAfter > 0 ? TIP_GAP : 0;
    // (a foot shared with the next lobe — the notch between them — is kept further clear)
    const footA = i > 0 ? FOOT_SHARED : FOOT, footB = i < m - 1 ? FOOT_SHARED : FOOT;
    const [f0, f1] = reversed ? [footB, footA] : [footA, footB];
    // (as long as the mean side needs, the longer side's stitches closer, down to SEAT_MIN apart)
    const mean = l.cover.length / 2;
    const half = Math.max(Math.max(f0, f1) + mean * SEAT + gapT / 2, f0 + sides[0].length * SEAT_MIN + gapT / 2,
      f1 + sides[1].length * SEAT_MIN + gapT / 2, (l.chains.length * pitch + 0.4) / 2);
    const L = 2 * half;
    const seats: Seat[] = [];
    // each side's stitches evenly along it, from the foot to the tip (working order; v from the
    // foot the round starts the loop at)
    { const span = half - f0 - gapT / 2; sides[0].forEach((id, j) => seats.push({ id, u: f0 + ((j + 0.5) * span) / sides[0].length, h: H(id) })); }
    { const span = half - f1 - gapT / 2; sides[1].forEach((id, j) => seats.push({ id, u: half + gapT / 2 + ((j + 0.5) * span) / sides[1].length, h: H(id) })); }
    // in loop order (A → B): the covering round runs B → A when it works the loops the other way
    if (reversed) for (const s of seats) s.u = L - s.u;
    return { seats, L, uTip: half };
  });

  // --- the fan of lobes, and the loop round's stitches at their feet
  const feetR = (id: number) => ringR + H(id);
  const lay = (gap: number) => {
    const phi = plan.loops.map((_, i) => Math.PI / 2 + dir0 * (i - (m - 1) / 2) * gap);
    const footAng = (i: number) => (i < m ? phi[i] - (dir0 * gap) / 2 : phi[m - 1] + (dir0 * gap) / 2);
    const curves = plan.loops.map((l, i) => {
      const fa = graph.nodes[l.before] && isStitch(graph.nodes[l.before]) ? add({ x: 0, y: 0 }, dirOf(footAng(i)), feetR(l.before)) : add({ x: 0, y: 0 }, dirOf(footAng(i)), ringR);
      const fb = add({ x: 0, y: 0 }, dirOf(footAng(i + 1)), feetR(l.after));
      const { L, uTip } = seatsOf[i];
      const a = uTip, b = L - uTip;
      const M = add(fa, sub(fb, fa), 0.5);
      // the tip on the lobe's axis, the nearest that gives each side at most the bow LOBE_BOW; a side
      // leaving a notch (a foot shared with the next lobe) bows less, so that it leaves the foot on
      // its own side of the notch's middle line, NOTCH_EPS clear of it (bowing as much, two lobes'
      // sides met in a narrow notch)
      const ax = dirOf(phi[i]);
      const T = (D: number) => add(M, ax, D);
      const bisA = i > 0 ? dirOf(footAng(i)) : null, bisB = i < m - 1 ? dirOf(footAng(i + 1)) : null;
      const bowMax = (foot: Pt, tipP: Pt, bis: Pt | null) => {
        if (!bis) return LOBE_BOW;
        const c = unit(sub(tipP, foot));
        const g = Math.acos(Math.max(-1, Math.min(1, dot(c, bis))));
        const th = Math.min(BOW_HALF, g - NOTCH_EPS);
        return th <= 1e-3 ? 1 : th / Math.sin(th);
      };
      const fits = (D: number) => {
        const t = T(D);
        return a / len(sub(t, fa)) <= bowMax(fa, t, bisA) && b / len(sub(t, fb)) <= bowMax(fb, t, bisB);
      };
      let lo = 0.1, hi = 2 * L + 4;
      if (fits(lo)) hi = lo;
      for (let it = 0; it < 60; it++) { const md = (lo + hi) / 2; if (fits(md)) hi = md; else lo = md; }
      const tip = T(hi);
      // each side bows away from the other
      const sideA = arcPQ(fa, tip, a, sub(fa, fb));
      const sideB = arcPQ(tip, fb, b, sub(fb, fa));
      const at = (u: number): Station => (u <= a ? sideA.at(u) : sideB.at(u - a));
      const poly: Pt[] = [];
      for (let s = 0; s <= 48; s++) poly.push(at((L * s) / 48).p);
      // the notches' middle lines (through the centre), each with the sign of this lobe's side of it
      const notches = [bisA, bisB].filter((q): q is Pt => !!q).map((q) => ({ q, sg: Math.sign(q.x * tip.y - q.y * tip.x) || 1 }));
      return { fa, fb, tip, L, a, at, poly, ax, notches };
    });
    return { phi, footAng, curves };
  };

  /** Lean, base and stem of every covering stitch for a fan `gap` apart; the worst lean needed. */
  const seatAll = (G: ReturnType<typeof lay>) => {
    const res: { id: number; base: Pt; d: Pt; lean: number }[][] = [];
    let worst = 0, over = 0;
    plan.loops.forEach((l, i) => {
      const C = G.curves[i];
      const others = G.curves.filter((_, j) => j !== i).map((c) => c.poly);
      const list = seatsOf[i].seats.map((s) => {
        const st = C.at(s.u);
        // towards the tip along the loop
        const toTip = s.u <= C.a ? st.t : { x: -st.t.x, y: -st.t.y };
        // fanned round the tip: the normal turns from one side's to the other's
        const w = 0.9;
        let nrm = st.n;
        if (Math.abs(s.u - C.a) < w) {
          const nA = C.at(C.a - 1e-6).n, nB = C.at(C.a + 1e-6).n;
          const f = (s.u - (C.a - w)) / (2 * w);
          nrm = unit(add({ x: nA.x * (1 - f), y: nA.y * (1 - f) }, nB, f));
        }
        let room = Infinity;
        for (const poly of others) room = Math.min(room, rayHit(st.p, nrm, poly));
        const avail = room / 2 - NOTCH_AIR / 2;
        let lean = avail >= s.h ? 0 : Math.min(MAX_LEAN, Math.acos(Math.max(0, avail) / s.h));
        // (in a notch, the stitch's top stays on its own lobe's side of the notch's middle line: the
        // stitch facing it from the other lobe does the same, so their stems do not cross)
        const dAt = (lm: number) => unit(add({ x: nrm.x * Math.cos(lm), y: nrm.y * Math.cos(lm) }, toTip, Math.sin(lm)));
        const clear = (lm: number) => C.notches.every(({ q, sg }) => {
          const tp = add(st.p, dAt(lm), s.h);
          return dot(tp, q) <= 0 || sg * (q.x * tp.y - q.y * tp.x) >= NOTCH_AIR / 2;
        });
        while (lean < NOTCH_LEAN && !clear(lean)) lean = Math.min(NOTCH_LEAN, lean + Math.PI / 360);
        return { id: s.id, base: st.p, nrm, toTip, lean, u: s.u, avail, h: s.h };
      });
      // the lean only grows towards a foot (from the tip outwards on each side): no stem crosses the next
      const ordA = list.filter((s) => s.u <= C.a).sort((p, q) => q.u - p.u);
      const ordB = list.filter((s) => s.u > C.a).sort((p, q) => p.u - q.u);
      for (const side of [ordA, ordB]) for (let j = 1; j < side.length; j++) side[j].lean = Math.max(side[j].lean, side[j - 1].lean);
      res.push(list.map((s) => {
        worst = Math.max(worst, s.lean);
        // (what still reaches into the neighbouring lobe, leaning as far as allowed)
        // (a tall stitch reaching over counts most: its stem would cross the other lobe's; a short
        // one at a foot only touches)
        over += Math.max(0, s.h * Math.cos(s.lean) - s.avail) * (s.h > 1.2 ? 1 : 0.2);
        const d = unit(add({ x: s.nrm.x * Math.cos(s.lean), y: s.nrm.y * Math.cos(s.lean) }, s.toTip, Math.sin(s.lean)));
        return { id: s.id, base: s.base, d, lean: s.lean };
      }));
    });
    return { res, worst, score: 10 * over + worst };
  };

  // a stitch in the ring: between two lobes, at their shared foot; before the first lobe or after
  // the last, on the open side, spread across it
  const R1 = graph.rounds[k1];
  const loopAt = (id: number) => plan.loops.findIndex((l) => l.cover.includes(id));
  const open: number[] = [], shared: [number, number][] = [];
  for (let id = R1.first; id <= R1.last; id++) {
    const n = graph.nodes[id];
    if (!isStitch(n) || !inSpace(n, plan.ring)) continue;
    let pl = -1, nl = -1;
    for (let q = id - 1; q >= R1.first && pl < 0; q--) pl = loopAt(q);
    for (let q = id + 1; q <= R1.last && nl < 0; q++) nl = loopAt(q);
    if (pl >= 0 && nl >= 0 && Math.abs(pl - nl) === 1) shared.push([id, Math.max(pl, nl)]);
    else open.push(id);
  }
  // the fan: lobes from a quarter turn apart (three) to an even spread round the ring, whichever
  // needs the least lean in its notches (the open side between the last lobe and the first is a
  // notch too); the narrower of equals
  let gap = TAU / (m + 1), G = lay(gap), S = seatAll(G);
  // (the open side keeps at least an inner notch and SINUS more: it holds the round's ends and the
  // stitches worked into the ring)
  const gMax = (TAU - Math.max(SINUS, ((open.length + 1) * SEAT) / (ringR + 0.9))) / m;
  for (let g = TAU / (m + 1) + TAU / 144; g <= gMax + 1e-9; g += TAU / 144) {
    const G2 = lay(g), S2 = seatAll(G2);
    if (S2.score < S.score - 1e-3) { gap = g; G = G2; S = S2; }
  }

  // loop round: the ring's closing slip stitch at the start foot; stitches in the ring at the feet;
  // the loops' chains along their curves
  const R0 = graph.rounds[k0];
  {
    let footI = 0;
    for (let id = R0.first; id <= R0.last; id++) {
      const n = graph.nodes[id];
      if (n.type === 'slst' && !P.has(id) && id < plan.loops[0].chains[0]) {
        const p = add({ x: 0, y: 0 }, dirOf(G.footAng(0)), ringR);
        setDot(id, p, dirOf(G.footAng(0)));
        continue;
      }
      if (isStitch(n)) {
        // the foot it stands at: after the loops made before it
        while (footI < m && plan.loops[footI].after <= id && plan.loops[footI].after !== id) footI++;
        const li = plan.loops.findIndex((l) => l.after === id);
        const ang = li >= 0 ? G.footAng(li + 1) : G.footAng(footI);
        setStitch(id, add({ x: 0, y: 0 }, dirOf(ang), ringR), dirOf(ang));
      }
    }
  }
  plan.loops.forEach((l, i) => {
    const C = G.curves[i], n = l.chains.length;
    l.chains.forEach((c, q) => {
      const st = C.at(((q + 0.5) * C.L) / n);
      setChain(c, st.p, Math.atan2(st.t.y, st.t.x), st.n);
    });
  });
  // covering round: the stitches seated, the tip chains arched over the tip, stitches in the ring
  plan.loops.forEach((l, i) => {
    for (const s of S.res[i]) setStitch(s.id, s.base, s.d);
    if (l.tip.length) {
      const a = l.tip[0] - 1, b = l.tip[l.tip.length - 1] + 1;
      const pa = topOf(a), pb = topOf(b);
      const o = unit(add(OUT.get(a) ?? G.curves[i].ax, OUT.get(b) ?? G.curves[i].ax));
      chainsOn(pa, pb, l.tip.length, o, pitch).forEach((c, q) => setChain(l.tip[q], c.p, c.rot, c.nrm));
    }
  });
  {
    for (const [id, f] of shared) { const ang = G.footAng(f); setStitch(id, add({ x: 0, y: 0 }, dirOf(ang), ringR), dirOf(ang)); }
    const openW = TAU - m * gap;
    open.forEach((id, j) => {
      const ang = G.footAng(m) + dir0 * openW * ((j + 1) / (open.length + 1));
      setStitch(id, add({ x: 0, y: 0 }, dirOf(ang), ringR), dirOf(ang));
    });
  }

  // later rounds: each on what it is worked into
  const chainSpaceAt = (sp: number, j: number, mm: number): { p: Pt; n: Pt } | null => {
    const chs = graph.spaces[sp].chains;
    const n = chs.length;
    if (!n || !chs.every((c) => P.has(c))) return null;
    const qf = Math.min(n, Math.max(1, (j * (n + 1)) / (mm + 1)));
    const q0 = Math.floor(qf), q1 = Math.min(n, q0 + 1), f = qf - q0;
    const a = topOf(chs[q0 - 1]), b = topOf(chs[q1 - 1]);
    const na = OUT.get(chs[q0 - 1])!, nb = OUT.get(chs[q1 - 1])!;
    return { p: add(a, sub(b, a), f), n: unit(add({ x: na.x * (1 - f), y: na.y * (1 - f) }, nb, f)) };
  };
  for (const k of plan.outer) {
    const R = graph.rounds[k];
    // stitches (and slip stitches) first, by their anchors
    const posInSp = new Map<string, number>();
    const cntInSp = new Map<number, number>();
    for (let id = R.first; id <= R.last; id++) {
      const n = graph.nodes[id];
      if (n.type === 'ch') continue;
      for (const a of n.into) if ('space' in a) cntInSp.set(a.space, (cntInSp.get(a.space) ?? 0) + 1);
    }
    for (let id = R.first; id <= R.last; id++) {
      const n = graph.nodes[id];
      if (n.type === 'ch') continue;
      const bases: Pt[] = [];
      let o = { x: 0, y: 0 };
      for (const a of n.into) {
        if ('space' in a) {
          const j = (posInSp.get(`${a.space}`) ?? 0) + 1;
          posInSp.set(`${a.space}`, j);
          const at = chainSpaceAt(a.space, j, cntInSp.get(a.space) ?? 1);
          if (!at) return;
          bases.push(at.p); o = add(o, at.n);
        } else {
          bases.push(topOf(a.node)); o = add(o, OUT.get(a.node) ?? unit(topOf(a.node)));
        }
      }
      const base = { x: bases.reduce((s, p) => s + p.x, 0) / bases.length, y: bases.reduce((s, p) => s + p.y, 0) / bases.length };
      const d = unit(o);
      if (n.type === 'slst') { setDot(id, add(base, d, 0.22), d); continue; }
      const h = H(id), top = add(base, d, h), back = Math.min(0.4, h / 2);
      P.set(id, { x: top.x, y: top.y, rot: Math.atan2(d.y, d.x), legs: bases, cx: top.x - d.x * back, cy: top.y - d.y * back });
      OUT.set(id, d);
    }
    // chains: arched between the stitches either side
    for (let id = R.first; id <= R.last; id++) {
      if (graph.nodes[id].type !== 'ch') continue;
      const run: number[] = [];
      while (id <= R.last && graph.nodes[id].type === 'ch') run.push(id++);
      id--;
      const a = run[0] - 1, b = run[run.length - 1] + 1;
      const hasA = a >= R.first && P.has(a), hasB = b <= R.last && P.has(b);
      if (!hasA && !hasB) return;
      if (hasA && hasB) {
        const o = unit(add(OUT.get(a)!, OUT.get(b)!));
        // (each arch starts a little to its own side of the stitch it leaves: two arches meeting at
        // a stitch rise from it in a V, not up the same line)
        const pa = topOf(a), pb = topOf(b), e = unit(sub(pb, pa)), dl = Math.min(0.25, len(sub(pb, pa)) / 4);
        chainsOn(add(pa, e, dl), add(pb, e, -dl), run.length, o, pitch).forEach((c, q) => setChain(run[q], c.p, c.rot, c.nrm));
      } else {
        // (chains at an end of the round: stacked straight out from the stitch beside them)
        const s = hasA ? a : b, d = OUT.get(s)!, p0 = topOf(s);
        run.forEach((c, q) => setChain(c, add(p0, d, 0.35 + (hasA ? q : run.length - 1 - q) * pitch), Math.atan2(d.y, d.x), perp(d)));
      }
    }
  }

  // every node from the loop round on placed, every point finite: commit
  const lastId = graph.rounds[plan.outer.length ? plan.outer[plan.outer.length - 1] : k1].last;
  for (let id = R0.first; id <= lastId; id++) {
    const n = graph.nodes[id];
    if (n.round === k0 && (out.nodes[id].kind === 'ringch' || (n.type === 'ch' && !plan.loops.some((l) => l.chains.includes(id))))) continue;
    const q = P.get(id);
    if (!q) return;
    for (const v of [q.x, q.y, q.rot, q.cx, q.cy, ...(q.legs ?? []).flatMap((p) => [p.x, p.y])]) if (!Number.isFinite(v as number)) return;
  }
  // drawn only if it is clean: no stem of a lobed round crosses another, no loop crosses another
  // (else the rounds layout stays, and the chart's verdict judges that)
  {
    const tmp = out.nodes.map((n, id) => (P.has(id) ? { ...n, ...P.get(id) } as ChartNode : n));
    for (const k of [k0, k1, ...plan.outer]) if (roundTangle(tmp, k, graph.rounds[k].first, graph.rounds[k].last).pairs) return;
    const lines = plan.loops.map((l) => [l.before, ...l.chains, l.after].map((id) => ({ x: tmp[id].cx, y: tmp[id].cy })));
    const o = (p: Pt, q: Pt, r: Pt) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
    const cut = (a: Pt, b: Pt, c: Pt, d: Pt) => o(a, b, c) * o(a, b, d) < 0 && o(c, d, a) * o(c, d, b) < 0;
    for (let i = 0; i < m; i++) for (let j = i + 1; j < m; j++) {
      const A = lines[i], B = lines[j];
      for (let s = 0; s + 1 < A.length; s++) for (let t = 0; t + 1 < B.length; t++) if (cut(A[s], A[s + 1], B[t], B[t + 1])) return;
    }
  }
  for (let id = 0; id < N; id++) {
    const q = P.get(id);
    if (!q) continue;
    const n = out.nodes[id];
    Object.assign(n, q);
    if (q.scale === undefined) delete n.scale;
    delete n.fan;
    n.r = Math.hypot(n.x, n.y);
  }
  // course coordinate: how far along its round a node is (in working order, the round's way), one
  // turn for the whole round — the outline is no circle, so not an angle round the centre
  for (const k of [k0, k1, ...plan.outer]) {
    const R = graph.rounds[k], dir = out.rounds[k].dir;
    const ids: number[] = [];
    for (let id = R.first; id <= R.last; id++) if (P.has(id)) ids.push(id);
    if (!ids.length) continue;
    const acc = [0];
    for (let j = 1; j < ids.length; j++) { const a = out.nodes[ids[j - 1]], b = out.nodes[ids[j]]; acc.push(acc[j - 1] + Math.hypot(b.x - a.x, b.y - a.y)); }
    const tot = acc[acc.length - 1] || 1;
    const a0 = Math.atan2(-out.nodes[ids[0]].y, out.nodes[ids[0]].x);
    ids.forEach((id, j) => { out.nodes[id].s = a0 + dir * TAU * 0.98 * (acc[j] / tot); });
  }
  // the spaces' arcs (loops and chain spaces): through their chains
  for (const sp of out.spaces) {
    const chs = graph.spaces[sp.id]?.chains ?? [];
    if (sp.kind !== 'chsp' || !chs.length || !chs.every((c) => P.has(c))) continue;
    sp.d = 'M' + chs.map((c) => `${out.nodes[c].x.toFixed(3)} ${out.nodes[c].y.toFixed(3)}`).join('L');
    sp.apex = Math.max(...chs.map((c) => Math.hypot(out.nodes[c].x, out.nodes[c].y)));
  }
  // rounds: no band; label beside the round's first stitch; bounds of what is drawn
  let prevR = ringR;
  const rounds = [k0, k1, ...plan.outer];
  for (const k of rounds) {
    const CR = out.rounds[k], R = graph.rounds[k];
    const b = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    const grow = (p: Pt, pad: number) => { b.minX = Math.min(b.minX, p.x - pad); b.maxX = Math.max(b.maxX, p.x + pad); b.minY = Math.min(b.minY, p.y - pad); b.maxY = Math.max(b.maxY, p.y + pad); };
    let rs = 0, rc = 0, ro = 0, first: ChartNode | undefined;
    for (let id = R.first; id <= R.last; id++) {
      const n = out.nodes[id];
      grow(n, 0.5); for (const l of n.legs) grow(l, 0.3);
      ro = Math.max(ro, Math.hypot(n.x, n.y) + 0.35);
      if (n.kind === 'stitch') { rs += Math.hypot(n.x, n.y); rc++; if (!first && n.kind === 'stitch' && graph.nodes[id].type !== 'slst') first = n; }
    }
    const r = rc ? rs / rc : prevR;
    CR.lobed = true;
    delete CR.flat;
    CR.r = r; CR.r0 = prevR; CR.rOuter = ro;
    if (first) {
      const d = { x: Math.cos(first.rot), y: Math.sin(first.rot) };
      const side = perp(d);
      CR.labelAt = add(add({ x: first.x, y: first.y }, d, 0.45), side, -dir0 * 0.55);
      CR.s0 = first.s;
    }
    grow(CR.labelAt, 0.4);
    CR.bounds = b;
    prevR = r;
  }
  const B = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  for (const r of out.rounds) if (r.first >= 0) { B.minX = Math.min(B.minX, r.bounds.minX); B.minY = Math.min(B.minY, r.bounds.minY); B.maxX = Math.max(B.maxX, r.bounds.maxX); B.maxY = Math.max(B.maxY, r.bounds.maxY); }
  B.minX = Math.min(B.minX, -ringR - 0.3); B.maxX = Math.max(B.maxX, ringR + 0.3); B.minY = Math.min(B.minY, -ringR - 0.3); B.maxY = Math.max(B.maxY, ringR + 0.3);
  out.bounds = B;
}
