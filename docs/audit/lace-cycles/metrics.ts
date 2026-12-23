// What the audit reads off a blocked piece. Everything here is measured on the drawn state (the positions the app shows)
// against the flat layout it started from and the stitch table, never against the solver's own springs: those can be fitted
// to a wrong layout and then report no strain.
import { countsAsStitch, travelNodes, roundLayers, ringsUnder, boundaryNodes, pinRound, repeatStructure, sinuosityOf, seenAngle, turns, divisors, uneven, analyzeFlatness, segCross } from './engine';

export type At = { v: number; at: string };
export interface Metrics {
  offset: { mm: number; share: number; at: string; layoutMm: number } | null;
  uneven: { repeats: number; p90: number; max: number } | null;
  /** petals: not counted, they lie in layers (petals over petals, rows over rings) */
  crossings: { n: number; per100: number; layout: number; at: string; petals: number };
  overlaps: { n: number; per100: number; layout: number; at: string; petals: number };
  long: { n: number; worst: number; at: string; layoutWorst: number };
  squashed: { n: number; worst: number; at: string };
  chains: { worst: number; at: string };
  pins: { n: number; inside: number; insideAt: string; gapMm: number; gapRatio: number; points: number; bare: number; bareAt: string };
  wave: { edge: number | null; any: number; at: string };
  count: { worst: number; class: string; at: string };
  /** nodes to mark in the picture, per measure */
  marks: Record<string, number[]>;
}
type XY = ArrayLike<number>;
const LONG = 1.75, SHORT = 0.4, CLOSE = 0.35, SPACING = 25;   // which single stitches are counted (the flags in flags.ts judge the counts)

const med = (v: number[]) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[s.length >> 1] : 0; };
function hull(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]); if (p.length < 3) return p;
  const half = (q: [number, number][]) => { const h: [number, number][] = []; for (const c of q) { while (h.length > 1 && (h[h.length - 1][0] - h[h.length - 2][0]) * (c[1] - h[h.length - 2][1]) - (h[h.length - 1][1] - h[h.length - 2][1]) * (c[0] - h[h.length - 2][0]) <= 0) h.pop(); h.push(c); } h.pop(); return h; };
  return [...half(p), ...half(p.reverse())];
}
/** centre of the area inside the hull (indifferent to how the stitches are spread round the round) and its mean radius */
function centreOf(pts: [number, number][]) {
  const h = hull(pts); if (h.length < 3) return null; let A = 0, x = 0, y = 0;
  h.forEach((a, i) => { const b = h[(i + 1) % h.length], c = a[0] * b[1] - b[0] * a[1]; A += c; x += (a[0] + b[0]) * c; y += (a[1] + b[1]) * c; });
  if (Math.abs(A) < 1e-9) return null; const c: [number, number] = [x / (3 * A), y / (3 * A)];
  return { c, r: Math.sqrt(Math.abs(A) / 2 / Math.PI) };
}
/** pairs of segments that cross, by a grid; segs are node pairs */
function crossing(segs: [number, number][], X: XY, same: (p: number, q: number) => boolean): Set<number> {
  const out = new Set<number>(), len = segs.map(([a, b]) => Math.hypot(X[2 * a] - X[2 * b], X[2 * a + 1] - X[2 * b + 1])), cell = Math.max(1e-6, 1.5 * med(len)), grid = new Map<string, number[]>(), M = segs.length;
  segs.forEach(([a, b], k) => { for (let x = Math.floor(Math.min(X[2 * a], X[2 * b]) / cell); x <= Math.floor(Math.max(X[2 * a], X[2 * b]) / cell); x++) for (let y = Math.floor(Math.min(X[2 * a + 1], X[2 * b + 1]) / cell); y <= Math.floor(Math.max(X[2 * a + 1], X[2 * b + 1]) / cell); y++) { const c = `${x},${y}`; (grid.get(c) ?? grid.set(c, []).get(c)!).push(k); } });
  for (const v of grid.values()) for (let i = 0; i < v.length; i++) for (let j = i + 1; j < v.length; j++) {
    const p = v[i], q = v[j], key = p * M + q; if (out.has(key)) continue; const [a, b] = segs[p], [c, d] = segs[q];
    if (a === c || a === d || b === c || b === d || !same(p, q)) continue;
    if (!segCross(X[2 * a], X[2 * a + 1], X[2 * b], X[2 * b + 1], X[2 * c], X[2 * c + 1], X[2 * d], X[2 * d + 1])) continue;
    // a touch at a foot or a top is not a crossing: it must lie at least a tenth of each link inside its ends
    const ux = X[2 * b] - X[2 * a], uy = X[2 * b + 1] - X[2 * a + 1], vx = X[2 * d] - X[2 * c], vy = X[2 * d + 1] - X[2 * c + 1], wx = X[2 * c] - X[2 * a], wy = X[2 * c + 1] - X[2 * a + 1], D = ux * vy - uy * vx; if (!D) continue;
    const t1 = (wx * vy - wy * vx) / D, t2 = (wx * uy - wy * ux) / D; if (Math.min(t1, 1 - t1, t2, 1 - t2) >= 0.1) out.add(key);
  }
  return out;
}
/** pairs of stitch tops closer than CLOSE of their mean width */
function tooClose(ids: number[], w: XY, X: XY, tier: (i: number) => number): Set<string> {
  const cell = Math.max(1e-6, med(ids.map((i) => w[i]))), grid = new Map<string, number[]>(), out = new Set<string>();
  for (const i of ids) { const c = `${Math.floor(X[2 * i] / cell)},${Math.floor(X[2 * i + 1] / cell)}`; (grid.get(c) ?? grid.set(c, []).get(c)!).push(i); }
  for (const i of ids) { const cx = Math.floor(X[2 * i] / cell), cy = Math.floor(X[2 * i + 1] / cell); for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) for (const j of grid.get(`${cx + a},${cy + b}`) ?? []) if (j > i && tier(i) === tier(j) && Math.hypot(X[2 * i] - X[2 * j], X[2 * i + 1] - X[2 * j + 1]) < CLOSE * 0.5 * (w[i] + w[j])) out.add(`${i},${j}`); }
  return out;
}

/**
 * A layered rose's crowded petals: rounds of petals (three or more stitches on each chain loop, nothing worked into them, the
 * next round worked behind them) that need more width than the circle they reach. They cannot lie side by side, so in the
 * piece each lies over its neighbours and over the loops these stand on: that is a layer, not a tangle. Returns, for a link or
 * a stitch pair, whether it is such a lap. A petal crossing itself or its own loop is still counted, and so are petals with room.
 */
export function petalLaps(net: any, X: XY, [cx, cy]: [number, number] = [0, 0]): (p: number[], q: number[]) => boolean {
  const g = net.graph, no = () => false, { behind, count } = roundLayers(g); if (g.pieces?.length || count < 2) return no;
  const chsp = (i: number) => g.nodes[i].into.length === 1 && 'space' in g.nodes[i].into[0] && g.spaces[g.nodes[i].into[0].space].kind === 'chsp' ? g.nodes[i].into[0].space : -1;
  const used = new Set<number>(), petal = new Map<number, number>(), bases = new Map<number, number>(), loops = new Map<number, number[]>();
  for (let i = 0; i < net.nNodes; i++) if (countsAsStitch(g.nodes[i])) for (const a of net.anchors[i]) if (a < net.nNodes && g.nodes[a].round < g.nodes[i].round) used.add(g.nodes[a].round);
  g.rounds.forEach((R: any, r: number) => {
    if (!behind[r + 1] || R.first < 0 || used.has(r)) return;
    const on = new Map<number, number[]>(); let room = 0, need = 0;
    for (let i = R.first; i <= R.last; i++) { if (!countsAsStitch(g.nodes[i])) continue; const s = chsp(i); if (s < 0 || g.spaces[s].round !== r - 1) return; (on.get(s) ?? on.set(s, []).get(s)!).push(i); need += net.width[i]; const d = Math.hypot(X[2 * i] - cx, X[2 * i + 1] - cy); if (d > room) room = d; }
    if (on.size < 3 || [...on.values()].some((v) => v.length < 3) || need <= 2 * Math.PI * room) return;
    bases.set(r - 1, r); for (const [s, v] of on) for (const i of v) petal.set(i, s);
    // the loops a node of the round below belongs to: a chain its own, a stitch between two loops both
    const B = g.rounds[r - 1], own = new Map<number, number>(); for (const s of on.keys()) for (const c of g.spaces[s].chains) own.set(c, s);
    let last = -1; for (let i = B.last; i >= B.first && last < 0; i--) last = own.get(i) ?? -1;
    for (let i = B.first; i <= B.last; i++) { const o = own.get(i); if (o !== undefined) { loops.set(i, [o]); last = o; } else loops.set(i, [last]); }
    let next = -1; for (let i = B.first; i <= B.last && next < 0; i++) next = own.get(i) ?? -1;
    for (let i = B.last; i >= B.first; i--) { const o = own.get(i); if (o !== undefined) next = o; else loops.get(i)!.push(next); }
  });
  if (!petal.size) return no;
  const ids = (v: number[]) => { const r = Math.max(...v.map((i) => g.nodes[i].round)); return { r, of: v.filter((i) => g.nodes[i].round === r).flatMap((i) => (petal.has(i) ? [petal.get(i)!] : loops.get(i) ?? [])), petal: v.some((i) => petal.has(i)) }; };
  return (p, q) => { const a = ids(p), b = ids(q); if (!a.petal && !b.petal) return false; if (a.r !== b.r && bases.get(a.r) !== b.r && bases.get(b.r) !== a.r) return false; return a.of.length > 0 && b.of.length > 0 && !a.of.some((x) => b.of.includes(x)); };
}

/**
 * Rings made mid-row that the next row passes over (`ringsUnder`, SPEC_NOTES N52): each lies behind that row and the rows
 * worked on it. Returns, for a link or a stitch pair, whether it is such a lap: one of them all in one such ring, the other
 * a stitch of the rows over it or the leg it stands on. A ring that crosses itself, another ring or the row it stands on is still counted.
 */
export function ringLaps(net: any): (p: number[], q: number[]) => boolean {
  const ring = new Map<number, number>(), over = new Map<number, number>(), g = net.graph;
  for (const r of ringsUnder(net)) { over.set(r.space, r.over); for (const i of r.nodes) ring.set(i, r.space); }
  const lies = (v: number[], w: number[]) => { const s = ring.get(v[0]); return s !== undefined && v.every((i) => ring.get(i) === s) && w.some((i) => g.nodes[i].round >= over.get(s)!) && !w.some((i) => ring.has(i)); };
  return (p, q) => ring.size > 0 && (lies(p, q) || lies(q, p));
}

export function metrics(net: any, emb: any, X3: XY, f: { pins: { node: number }[]; repeats: number; shownS: number }): Metrics {
  const g = net.graph, n: number = net.nNodes, P: Float64Array = emb.P, X = new Float64Array(2 * net.nParticles);
  for (let p = 0; p < net.nParticles; p++) { X[2 * p] = X3[3 * p]; X[2 * p + 1] = X3[3 * p + 1]; }
  const ok = (p: number) => !Number.isNaN(X[2 * p]) && !Number.isNaN(P[2 * p]);
  const trav: Set<number> = travelNodes(g), lay = roundLayers(g).layer, tier = (i: number) => lay[g.nodes[i].round] ?? 0;
  const st = (i: number) => countsAsStitch(g.nodes[i]) && !trav.has(i) && ok(i);
  const name = (i: number) => { const R = g.rounds[g.nodes[i].round], pc = g.pieces?.length && R.piece !== undefined ? g.pieces[R.piece].name + ' ' : ''; return `${pc}${R.label} st ${i - R.first + 1} (${g.nodes[i].countsAs ?? g.nodes[i].type})`; };
  const stitches: number[] = []; for (let i = 0; i < n; i++) if (st(i)) stitches.push(i);
  const W = med(stitches.map((i) => net.width[i])) || 1, marks: Record<string, number[]> = {};
  const roundIds = (r: number) => { const R = g.rounds[r], o: number[] = []; for (let i = Math.max(0, R.first); i <= R.last; i++) if (ok(i) && !trav.has(i)) o.push(i); return o; };

  // 1. each closed round's centre against the edge's, less what the flat layout already has; in a project, motif by motif
  let offset: Metrics['offset'] = null;
  const groups = g.pieces?.length ? g.pieces.filter((p: any) => p.role === 'piece').map((p: any) => [p.firstRound, p.lastRound]) : [[0, g.rounds.length - 1]];
  for (const [r0, r1] of groups) {
    const closed: number[] = []; for (let r = r0; r <= r1; r++) if (g.rounds[r].kind === 'round' && g.rounds[r].first >= 0) closed.push(r);
    if (closed.length < 2) continue; const edge = g.pieces?.length ? r1 : emb.kind === 'circle' ? pinRound(net, emb) : closed[closed.length - 1];
    const at = (Y: XY, r: number) => centreOf(roundIds(r).map((i) => [Y[2 * i], Y[2 * i + 1]])), eX = at(X, edge), eP = at(P, edge); if (!eX || !eP) continue;
    for (const r of closed) {
      if (r === edge) continue; const a = at(X, r), b = at(P, r); if (!a || !b) continue; const s = f.shownS || 1;
      const lx = (b.c[0] - eP.c[0]) * s, ly = (b.c[1] - eP.c[1]) * s, rigid = !!g.pieces?.length;   // a motif may turn in its project: compare sizes only
      const d = rigid ? Math.max(0, Math.hypot(a.c[0] - eX.c[0], a.c[1] - eX.c[1]) - Math.hypot(lx, ly)) : Math.hypot(a.c[0] - eX.c[0] - lx, a.c[1] - eX.c[1] - ly);
      if (!offset || d / eX.r > offset.share) { offset = { mm: d, share: d / eX.r, at: (g.pieces?.length ? g.pieces[g.rounds[r].piece].name + ' ' : '') + g.rounds[r].label, layoutMm: Math.hypot(lx, ly) }; marks.offset = roundIds(r); }
    }
  }

  // 2. repeats: how far a stitch is from the mean place of its copies in the other repeats, in stitch widths
  let un: Metrics['uneven'] = null;
  if (!g.pieces?.length && g.rounds.every((r: any) => r.kind === 'round') && n < 8000) {
    const last = pinRound(net, emb), poly = emb.kind === 'outline', c = poly ? centreOf(roundIds(last).map((i) => [P[2 * i], P[2 * i + 1]]))?.c ?? emb.centre : emb.centre;
    const rep = poly ? net.outline?.K ?? 0 : f.repeats >= 3 ? f.repeats : repeatStructure(net, emb).n, T = rep >= 3 ? turns(net, { ...emb, centre: c }, divisors(rep)) : null;
    // the layout is pinned out about emb.centre, so a centre c of the layout lies at emb.centre + s (c - emb.centre)
    if (T) { const s = f.shownS || 1, u = uneven(net, T, X, [emb.centre[0] + s * (c[0] - emb.centre[0]), emb.centre[1] + s * (c[1] - emb.centre[1])]); un = { repeats: T.n, p90: u.p90, max: u.max }; }
  }

  // 3. yarn links that cross now and do not in the layout (same tier only: petals may lie over a round behind them)
  const segs: [number, number][] = [], seen = new Set<number>();
  for (let q = 0; q < net.m; q++) { const a = net.I[q], b = net.J[q]; if (net.kind[q] > 1 || a >= n || b >= n || !ok(a) || !ok(b) || trav.has(a) || trav.has(b) || g.nodes[a].type === 'slst' || g.nodes[b].type === 'slst') continue; const k = Math.min(a, b) * n + Math.max(a, b); if (!seen.has(k)) { seen.add(k); segs.push([a, b]); } }
  const sTier = segs.map(([a, b]) => Math.max(tier(a), tier(b))), same = (p: number, q: number) => sTier[p] === sTier[q];
  const cx = crossing(segs, X, same), cp = crossing(segs, P, same), all = [...cx].filter((k) => !cp.has(k)), petal = petalLaps(net, X, emb.centre), rings = ringLaps(net), laps = (p: number[], q: number[]) => petal(p, q) || rings(p, q), fresh = all.filter((k) => !laps(segs[Math.floor(k / segs.length)], segs[k % segs.length]));
  const cr = fresh.map((k) => Math.max(...segs[Math.floor(k / segs.length)])); marks.crossings = cr;
  const busiest = (v: number[]) => { const c = new Map<number, number>(); for (const i of v) c.set(g.nodes[i].round, (c.get(g.nodes[i].round) ?? 0) + 1); const b = [...c].sort((a, b) => b[1] - a[1])[0]; return b ? `${g.pieces?.length ? g.pieces[g.rounds[b[0]].piece]?.name + ' ' : ''}${g.rounds[b[0]].label} (${b[1]})` : ''; };

  // 4. stitch tops lying on each other
  const oX = tooClose(stitches, net.width, X, tier), oP = tooClose(stitches, net.width, P, tier), oAll = [...oX].filter((k) => !oP.has(k)).map((k) => k.split(',').map(Number)), oNew = oAll.filter(([a, b]) => !laps([a], [b])).map((k) => k[1]); marks.overlaps = oNew;

  // 5. stitches against their own height in the stitch table; chain runs against their chains' width
  // (N53: a crocheted seam's stitches stand up out of the plane, so the drawn state's own height counts; the layout has none)
  const ratio = (Y: XY, i: number) => {
    const v: number[] = [], up = (a: number) => (Y === X && !Number.isNaN(X3[3 * i + 2] - X3[3 * a + 2]) ? X3[3 * i + 2] - X3[3 * a + 2] : 0);
    for (const a of net.anchors[i]) { if (!ok(a)) continue; const d = Math.hypot(Y[2 * i] - Y[2 * a], Y[2 * i + 1] - Y[2 * a + 1], up(a)); v.push(d / net.height[i]); }
    return v.length ? v.reduce((s, x) => s + x, 0) / v.length : NaN; };
  // (a stitch in a ring hangs on the ring's centre, one on a row's side on that row's top: neither span is its height)
  const plain = stitches.filter((i) => net.height[i] > 0 && net.anchors[i].length && net.anchors[i].every((a: number) => a < n) && !g.nodes[i].into.some((a: any) => a.part === 'side'));
  let lo: At = { v: Infinity, at: '' }, hi: At = { v: 0, at: '' }, hiP = 0; const longs: number[] = [], shorts: number[] = [];
  for (const i of plain) { const x = ratio(X, i), p = ratio(P, i); if (Number.isNaN(x)) continue; if (x > hi.v) hi = { v: x, at: name(i) }; if (x < lo.v) lo = { v: x, at: name(i) }; hiP = Math.max(hiP, p); if (x > LONG) longs.push(i); if (x < SHORT) shorts.push(i); }
  marks.long = longs; marks.squashed = shorts;
  let ch: At = { v: 0, at: '' };
  for (let i = 1; i < n; i++) { if (g.nodes[i].type !== 'ch' || g.nodes[i - 1].type === 'ch' || trav.has(i) || g.nodes[i].round !== g.nodes[i - 1].round) continue; let j = i, L = 0, d = 0; while (j < n && g.nodes[j].type === 'ch' && g.nodes[j].round === g.nodes[i].round && !trav.has(j)) j++; if (j >= n || g.nodes[j].round !== g.nodes[i].round || g.nodes[j].type === 'slst') continue; let bad = false; for (let k = i; k <= j; k++) { if (!ok(k) || !ok(k - 1)) { bad = true; break; } d += Math.hypot(X[2 * k] - X[2 * k - 2], X[2 * k + 1] - X[2 * k - 1]); L += 0.5 * (net.width[k] + net.width[k - 1]); } if (!bad && L > 0 && d / L > ch.v) ch = { v: d / L, at: name(i) + ` run of ${j - i}` }; }

  // 6. pins: inside the fabric as drawn, the widest gap round the edge, corners and points of the edge with none near
  const pins = f.pins.map((p) => p.node).filter(ok), [ccx, ccy] = emb.centre, ang = (i: number) => Math.atan2(P[2 * i + 1] - ccy, P[2 * i] - ccx), dist = (a: number, b: number) => Math.hypot(X[2 * a] - X[2 * b], X[2 * a + 1] - X[2 * b + 1]);
  const inside = pins.filter((i) => seenAngle(net, X, i) < 30), ord = [...pins].sort((a, b) => ang(a) - ang(b)), gaps = ord.map((p, k) => dist(p, ord[(k + 1) % ord.length])); marks.inside = inside;
  const B: number[] = boundaryNodes(net, emb).filter(ok), points: number[] = [];
  const bareAt = (p: number, q: number, d: number) => { const mx = (X[2 * p] + X[2 * q]) / 2, my = (X[2 * p + 1] + X[2 * q + 1]) / 2; for (let i = 0; i < n; i++) if (ok(i) && Math.hypot(X[2 * i] - mx, X[2 * i + 1] - my) < d / 4) return false; return true; };
  // the mouth between the two ends of an open strip holds no fabric: it is no gap in the pinning
  gaps.forEach((d, k) => { const a = ang(ord[k]), span = B.filter((b) => { const t = (ang(b) - a + 4 * Math.PI) % (2 * Math.PI), e = (ang(ord[(k + 1) % ord.length]) - a + 4 * Math.PI) % (2 * Math.PI); return t <= e; }).sort((p, q) => ((ang(p) - a + 4 * Math.PI) % (2 * Math.PI)) - ((ang(q) - a + 4 * Math.PI) % (2 * Math.PI))); let open = 0; for (let j = 0; j + 1 < span.length; j++) { const d1 = dist(span[j], span[j + 1]); if (d1 > open && d1 > 5 * W && bareAt(span[j], span[j + 1], d1)) open = d1; } if (open) gaps[k] = Math.max(0, d - open); });
  if (B.length > 8) {
    const reach = 3 * W, turnAt = B.map((b, k) => { const go = (s: number) => { for (let j = 1; j < B.length / 2; j++) { const c = B[(((k + s * j) % B.length) + B.length) % B.length]; if (dist(b, c) >= reach) return c; } return -1; }; const p = go(-1), q = go(1); if (p < 0 || q < 0) return 180; const ux = X[2 * p] - X[2 * b], uy = X[2 * p + 1] - X[2 * b + 1], vx = X[2 * q] - X[2 * b], vy = X[2 * q + 1] - X[2 * b + 1], a = Math.acos(Math.max(-1, Math.min(1, (ux * vx + uy * vy) / Math.hypot(ux, uy) / Math.hypot(vx, vy)))) * 180 / Math.PI; const mx = ux + vx, my = uy + vy; return mx * (X[2 * b] - ccx) + my * (X[2 * b + 1] - ccy) < 0 ? a : 360 - a; });
    B.forEach((b, k) => { if (turnAt[k] > 120) return; for (const [j, c] of B.entries()) if (j !== k && dist(b, c) < reach && (turnAt[j] < turnAt[k] || (turnAt[j] === turnAt[k] && j < k))) return; points.push(b); });
  }
  const bare = points.filter((b) => !pins.some((p) => dist(b, p) <= 2.5 * W)); marks.bare = bare;

  // 7. waviness: how much more a course winds than it does in the layout (windows of a sixteenth of it)
  const wind = (ids: number[]) => { if (ids.length < 12) return null; const k = Math.max(3, Math.floor(ids.length / 16)), a = sinuosityOf(ids, X, k, 2), b = sinuosityOf(ids, P, k, 2); return Number.isFinite(a) && Number.isFinite(b) && b > 0 ? a / b - 1 : null; };
  let any: At = { v: 0, at: '' }, edgeWave: number | null = null;
  if (!g.pieces?.length) { g.rounds.forEach((R: any, r: number) => { if (R.kind !== 'round' || R.first < 0) return; const v = wind(roundIds(r).filter(st)); if (v !== null && v > any.v) any = { v, at: R.label }; }); }
  const last = g.rounds.length - 1; edgeWave = !g.pieces?.length && g.rounds[last].kind === 'round' ? wind(roundIds(emb.kind === 'circle' ? pinRound(net, emb) : last).filter(st)) : wind(B);

  // 8. the stitch-count rule
  const fl = analyzeFlatness(g, net.params, { rule: 'v0.4.4' }).rounds.filter((r: any) => r.class !== 'n/a'), w = [...fl].sort((a: any, b: any) => Math.abs(b.e) - Math.abs(a.e))[0] as any;
  const per = (k: number) => (100 * k) / n;
  return {
    offset, uneven: un, crossings: { n: fresh.length, per100: per(fresh.length), layout: cp.size, at: busiest(cr), petals: all.length - fresh.length }, overlaps: { n: oNew.length, per100: per(oNew.length), layout: oP.size, at: busiest(oNew), petals: oAll.length - oNew.length },
    long: { n: longs.length, worst: hi.v, at: hi.at, layoutWorst: hiP }, squashed: { n: shorts.length, worst: Number.isFinite(lo.v) ? lo.v : 1, at: lo.at }, chains: { worst: ch.v, at: ch.at },
    pins: { n: pins.length, inside: inside.length, insideAt: inside.slice(0, 4).map(name).join('; '), gapMm: Math.max(0, ...gaps), gapRatio: gaps.length ? Math.max(...gaps) / Math.max(SPACING, med(gaps)) : 0, points: points.length, bare: bare.length, bareAt: bare.slice(0, 3).map(name).join('; ') },
    wave: { edge: edgeWave, any: any.v, at: any.at }, count: w ? { worst: w.e, class: w.class, at: w.label } : { worst: 0, class: 'n/a', at: '' }, marks,
  };
}
