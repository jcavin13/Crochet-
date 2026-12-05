/**
 * A narrow edging worked crosswise in short rows (Kerzman's scallop edgings, notation.md 3.4): every
 * pair of rows adds one scallop. A heading row goes out from the straight edge — a chain loop at the
 * hook end, a stitch, a chain loop out to the last scallop — and the scallop row comes back: a fan of
 * stitches round that loop, a few chains, a stitch into the heading loop.
 *
 * The row-by-row layout draws such a piece as a staircase (each row stands on the few stitches it is
 * worked into). Here it is drawn as the piece looks: the heading stitches stacked along the length
 * (up the chart, the hook-end loops beside them), each scallop's chain loop arcing out from its
 * heading stitch to the previous scallop, and the fan standing on the loop.
 */
import type { Graph, Node } from '../graph';
import type { Bounds, ChartLayout, Pt } from './types';

/** Shortest fan taken as a scallop. */
const MIN_FAN = 5;
/** Longest row of an edging (nodes). */
const MAX_ROW = 40;
/** Chain spacing along a loop. */
const CS = 0.62;

interface HeadRow { kind: 'head'; k: number; found: number[]; loop: number[]; hd: number; arc: number[]; at: number }
interface FanRow { kind: 'fan'; k: number; fan: number[]; ret: number[]; hd: number }
export interface EdgingPlan { rows: (HeadRow | FanRow)[] }

const isCh = (n: Node) => n.type === 'ch';

/** The edging's rows (heading and scallop rows alternating, from Row 1), or null when the piece is not one. */
export function planEdging(g: Graph): EdgingPlan | null {
  if (g.pieces?.length) return null;
  const R = g.rounds;
  if (R.length < 4 || R.some((r) => r.kind !== 'row' || r.first < 0 || r.last - r.first + 1 > MAX_ROW)) return null;
  const rows: (HeadRow | FanRow)[] = [];
  const spaceOf = (a: Node['into'][number]) => ('space' in a ? a.space : -1);
  for (let k = 0; k < R.length; k++) {
    const ids: number[] = [];
    for (let id = R[k].first; id <= R[k].last; id++) ids.push(id);
    if (k % 2 === 0) {
      // [chains (foundation +) loop] stitch [chains] stitch
      const sts = ids.filter((id) => !isCh(g.nodes[id]));
      if (sts.length !== 2) return null;
      const [hd, at] = sts;
      const lead = ids.filter((id) => id < hd), arc = ids.filter((id) => id > hd && id < at);
      if (ids[ids.length - 1] !== at || arc.length < 2 || arc.length !== at - hd - 1) return null;
      let found: number[] = [], loop = lead;
      if (k === 0) {
        // the foundation: chains up to the one the heading stitch is worked into; the rest is the hook-end loop
        const a = g.nodes[hd].into;
        if (a.length !== 1 || !('node' in a[0]) || a[0].node < R[0].first || a[0].node >= hd) return null;
        const c = a[0].node;
        found = lead.filter((id) => id <= c);
        loop = lead.filter((id) => id > c);
        const b = g.nodes[at].into;
        if (b.length !== 1 || !('node' in b[0]) || !found.includes(b[0].node)) return null;
      } else {
        const prev = rows[k - 1] as FanRow;
        const b = g.nodes[at].into;
        if (b.length !== 1 || !('node' in b[0]) || !prev.fan.includes(b[0].node)) return null;
      }
      if (loop.length < 2) return null;
      rows.push({ kind: 'head', k, found, loop, hd, arc, at });
    } else {
      // fan (≥ MIN_FAN stitches into the heading row's loop out) [chains] stitch into the hook-end loop
      const head = rows[k - 1] as HeadRow;
      const arcSp = g.spaces.find((s) => s.chains.length && s.chains.every((c) => head.arc.includes(c)));
      const loopSp = g.spaces.find((s) => s.chains.length && s.chains.every((c) => head.loop.includes(c)));
      if (!arcSp || !loopSp) return null;
      let i = 0;
      while (i < ids.length && !isCh(g.nodes[ids[i]]) && g.nodes[ids[i]].into.length === 1 && spaceOf(g.nodes[ids[i]].into[0]) === arcSp.id) i++;
      const fan = ids.slice(0, i);
      if (fan.length < MIN_FAN) return null;
      const hd = ids[ids.length - 1];
      const ret = ids.slice(i, ids.length - 1);
      if (ret.some((id) => !isCh(g.nodes[id])) || isCh(g.nodes[hd])) return null;
      const a = g.nodes[hd].into;
      if (a.length !== 1 || spaceOf(a[0]) !== loopSp.id) return null;
      rows.push({ kind: 'fan', k, fan, ret, hd });
    }
  }
  return { rows };
}

/** Half-angle θ of a circular arc of length L on a chord c (L / c = θ / sin θ), capped a little beyond a half circle. */
function arcAngle(L: number, c: number): number {
  const q = L / Math.max(c, 1e-6);
  let lo = 1e-3, hi = Math.PI * 0.55;
  if (hi / Math.sin(hi) <= q) return hi;
  for (let i = 0; i < 40; i++) {
    const m = (lo + hi) / 2;
    if (m / Math.sin(m) < q) lo = m; else hi = m;
  }
  return (lo + hi) / 2;
}

/** A path from P to Q about L long: straight when it is long enough, else a circular arc bowed up (y-up). */
function bowed(P: Pt, Q: Pt, L: number): (t: number) => Pt {
  const c = Math.hypot(Q.x - P.x, Q.y - P.y);
  if (L <= c * 1.05 || c < 1e-6) return (t) => ({ x: P.x + (Q.x - P.x) * t, y: P.y + (Q.y - P.y) * t });
  const th = arcAngle(L, c);
  const ux = (Q.x - P.x) / c, uy = (Q.y - P.y) / c;
  let nx = -uy, ny = ux;
  if (ny < 0) { nx = -nx; ny = -ny; }
  const rho = c / (2 * Math.sin(th));
  const C = { x: (P.x + Q.x) / 2 - nx * rho * Math.cos(th), y: (P.y + Q.y) / 2 - ny * rho * Math.cos(th) };
  const a0 = Math.atan2(P.y - C.y, P.x - C.x);
  // the way round through the bulge (the side of n): 2θ one way or the other
  const am = Math.atan2(ny, nx);
  let sw = 2 * th;
  const mid = a0 + th;
  if (Math.cos(mid - am) < Math.cos(a0 - th - am)) sw = -sw;
  return (t) => ({ x: C.x + rho * Math.cos(a0 + sw * t), y: C.y + rho * Math.sin(a0 + sw * t) });
}

/**
 * Lays the edging out over a finished rows layout (same nodes, rounds and spaces): positions,
 * stems, the spaces' arcs, row labels and bounds. Coordinates are worked in y-up and flipped.
 */
export function applyEdging(out: ChartLayout, g: Graph, plan: EdgingPlan, h: (n: Node) => number): void {
  const N = out.nodes;
  // y-up working positions: stitches by top and base, chains by centre and tangent
  const top: Pt[] = [], base: Pt[] = [];
  const put = (id: number, b: Pt, t: Pt) => { base[id] = b; top[id] = t; };
  const putCh = (id: number, c: Pt, dir: number) => { top[id] = c; base[id] = { x: c.x - Math.cos(dir) * 0.01, y: c.y - Math.sin(dir) * 0.01 }; };
  const along = (ids: number[], pts: (t: number) => Pt) => {
    const n = ids.length;
    ids.forEach((id, i) => {
      const t = (i + 1) / (n + 1);
      const p = pts(t), q = pts(Math.min(1, t + 0.01));
      putCh(id, p, Math.atan2(q.y - p.y, q.x - p.x));
    });
  };
  const anchorPt = new Map<number, Pt>(); // space id -> its middle
  const loopC = new Map<number, Pt>(); // heading row k -> centre of its hook-end loop
  const labels = new Map<number, Pt>();
  // Every scallop is drawn alike: its loop out leaves the heading stitch's top at A_T (upper left of
  // the scallop's centre) and the fan stands on it from A_F (lower right) round to A_T, the tops
  // about a stitch apart. Each pair of rows advances the heading by the two heading stitches, drawn
  // taller when the scallop needs more length than they give.
  const A_T = (150 / 180) * Math.PI, A_F = (-60 / 180) * Math.PI, SWEEP = A_T - A_F;
  const geo = new Map<number, { C: Pt; rho: number; R1: number; a0: number; rAt: (a: number) => number }>(); // heading row k -> its scallop
  let lev = 0;
  for (const row of plan.rows) {
    if (row.kind === 'head') {
      const fanRow = plan.rows[row.k + 1] as FanRow | undefined;
      const fanIds = fanRow?.fan ?? (plan.rows[row.k - 1] as FanRow).fan;
      const fh = Math.max(...fanIds.map((id) => h(g.nodes[id])));
      const R1 = Math.max(1 + fh, (fanIds.length * 0.78) / SWEEP);
      const rho = R1 - fh;
      const h1 = h(g.nodes[row.hd]), h2 = fanRow ? h(g.nodes[fanRow.hd]) : h1;
      const stretch = Math.max(1, (2 * R1 * 0.9) / (h1 + h2));
      const hh = h1 * stretch;
      const T = { x: 0, y: lev + hh };
      const C = { x: T.x - rho * Math.cos(A_T), y: T.y - rho * Math.sin(A_T) };
      // foundation (Row 1): from the heading stitch's chain out across the width, clear below the first scallop
      const nf = row.found.length;
      const yF = Math.min(0, C.y + R1 * Math.sin(A_F + SWEEP / 2 / fanIds.length) - 0.8);
      row.found.forEach((id, i) => putCh(id, { x: (nf - 1 - i) * CS, y: yF }, Math.PI));
      // the hook-end loop: an upright ring of chains on the outer side of the heading stitch (the scallop
      // row's last stitch stands on it)
      const nl = row.loop.length;
      const lc = { x: -1.05, y: lev + hh / 2 }, rx = 0.5, ry = Math.max(0.5, hh * 0.42);
      loopC.set(row.k, { x: lc.x, y: lc.y + ry });
      row.loop.forEach((id, i) => {
        // from the bottom (where the previous row ended) round the outside to the top
        const a = -Math.PI / 2 - ((i + 1) / (nl + 1)) * Math.PI;
        putCh(id, { x: lc.x + rx * Math.cos(a), y: lc.y + ry * Math.sin(a) }, a - Math.PI / 2);
      });
      labels.set(row.k, { x: lc.x - rx - 0.8, y: lev + hh / 2 });
      // the heading stitch, upright on the heading line
      put(row.hd, { x: 0, y: row.found.length ? yF : lev }, T);
      // the stitch the loop out ends on: upright on the foundation's first chain, or standing out of the last scallop
      const ah = h(g.nodes[row.at]);
      const into = g.nodes[row.at].into[0] as { node: number };
      const tb = top[into.node];
      let dirA = Math.PI / 2;
      if (row.k > 0) {
        const bb = base[into.node];
        dirA = Math.atan2(tb.y - bb.y, tb.x - bb.x);
      }
      const A = { x: tb.x + Math.cos(dirA) * ah, y: tb.y + Math.sin(dirA) * ah };
      put(row.at, { x: tb.x, y: tb.y }, A);
      // the loop out: from the heading stitch's top clockwise round the scallop's centre to that stitch's top
      let aA = Math.atan2(A.y - C.y, A.x - C.x);
      while (aA >= A_T) aA -= 2 * Math.PI;
      while (aA < A_T - 2 * Math.PI) aA += 2 * Math.PI;
      const rA = Math.hypot(A.x - C.x, A.y - C.y);
      along(row.arc, (t) => { const a = A_T + (aA - A_T) * t, r = rho + (rA - rho) * t; return { x: C.x + r * Math.cos(a), y: C.y + r * Math.sin(a) }; });
      // (the fan stands on the loop: from its end, or from A_F when the loop reaches round further)
      const a0 = Math.max(A_F, aA);
      const rAt = (a: number) => rho + (rA - rho) * Math.min(1, Math.max(0, (A_T - a) / Math.max(1e-6, A_T - aA)));
      geo.set(row.k, { C, rho, R1, a0, rAt });
      lev += hh;
    } else {
      const head = plan.rows[row.k - 1] as HeadRow;
      const { C, R1, a0, rAt } = geo.get(head.k)!;
      // the fan: standing on the loop out, worked from its far end back round to the heading
      const nfan = row.fan.length;
      const fh = Math.max(...row.fan.map((id) => h(g.nodes[id])));
      // (round towards the heading only as far as the tops stay clear of the heading stitches)
      const aEnd = Math.min(A_T, Math.acos(Math.max(-1, Math.min(1, (0.35 - C.x) / R1))));
      row.fan.forEach((id, i) => {
        const a = a0 + ((aEnd - a0) * (i + 0.5)) / nfan;
        const rb = rAt(a), rt = Math.max(R1, rb + fh * 0.8);
        put(id, { x: C.x + rb * Math.cos(a), y: C.y + rb * Math.sin(a) }, { x: C.x + rt * Math.cos(a), y: C.y + rt * Math.sin(a) });
      });
      const f0 = top[row.fan[0]];
      const d0 = Math.atan2(f0.y - C.y, f0.x - C.x);
      labels.set(row.k, { x: f0.x + Math.cos(d0) * 0.8, y: f0.y + Math.sin(d0) * 0.8 });
      // back to the heading: the chains, then the stitch into the hook-end loop, standing on it
      const h1 = h(g.nodes[head.hd]), h2 = h(g.nodes[row.hd]);
      const hh = h2 * Math.max(1, (2 * R1 * 0.9) / (h1 + h2));
      const lb = loopC.get(head.k)!;
      const T = { x: lb.x, y: lev + hh };
      put(row.hd, lb, T);
      const fl = top[row.fan[nfan - 1]];
      const E = { x: -0.3, y: lev + hh - 0.1 };
      // (on an arc bowed up when the chains need more room than the straight way back gives)
      along(row.ret, bowed(fl, E, (row.ret.length + 1) * CS * 0.9));
      lev += hh;
    }
  }
  // stems of the heading stitches into the scallop rows' return chains: the middle of those chains
  for (const sp of g.spaces) if (sp.chains.length && sp.chains.every((c) => top[c])) {
    const m = sp.chains.map((c) => top[c]);
    anchorPt.set(sp.id, { x: m.reduce((s, p) => s + p.x, 0) / m.length, y: m.reduce((s, p) => s + p.y, 0) / m.length });
  }
  for (const row of plan.rows) {
    if (row.kind !== 'head' || row.k === 0) continue;
    const a = g.nodes[row.hd].into[0];
    const p = 'space' in a ? anchorPt.get(a.space) : 'node' in a ? top[a.node] : undefined;
    if (p) base[row.hd] = p;
  }
  // write back (y flipped)
  const done = new Set<number>();
  for (let id = 0; id < N.length; id++) {
    if (!top[id]) continue;
    done.add(id);
    const m = N[id], t = top[id], b = base[id];
    m.x = t.x; m.y = -t.y;
    if (isCh(g.nodes[id])) {
      m.kind = 'chain';
      m.rot = Math.atan2(-(t.y - b.y), t.x - b.x);
      m.legs = []; m.cx = m.x; m.cy = m.y; m.fan = undefined;
    } else {
      m.rot = Math.atan2(-(t.y - b.y), t.x - b.x);
      m.legs = [{ x: b.x, y: -b.y }];
      const back = Math.min(0.4, Math.hypot(t.x - b.x, t.y - b.y) / 2);
      m.cx = m.x - Math.cos(m.rot) * back; m.cy = m.y - Math.sin(m.rot) * back;
    }
    m.r = t.y;
  }
  for (const sp of out.spaces) {
    const ch = g.spaces[sp.id]?.chains ?? [];
    if (ch.length && ch.every((c) => done.has(c))) sp.d = `M${ch.map((c) => `${N[c].x.toFixed(3)} ${N[c].y.toFixed(3)}`).join('L')}`;
  }
  // rounds: course order, bands, labels at each row's start, bounds
  const all: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
  const grow = (b: Bounds, x: number, y: number, r: number) => { b.minX = Math.min(b.minX, x - r); b.minY = Math.min(b.minY, y - r); b.maxX = Math.max(b.maxX, x + r); b.maxY = Math.max(b.maxY, y + r); };
  for (const R of out.rounds) {
    if (R.first < 0) continue;
    const b: Bounds = { minX: Infinity, minY: Infinity, maxX: -Infinity, maxY: -Infinity };
    let lo = Infinity, hi = -Infinity;
    for (let id = R.first; id <= R.last; id++) {
      const m = N[id];
      m.s = R.dir * (id - R.first);
      for (const p of [m, ...m.legs]) grow(b, p.x, p.y, 0.4);
      lo = Math.min(lo, -m.y); hi = Math.max(hi, -m.y);
    }
    const l = labels.get(R.index);
    if (l) { R.labelAt = { x: l.x, y: -l.y }; grow(b, R.labelAt.x, R.labelAt.y, 0.5); }
    R.r0 = lo; R.r = hi; R.rOuter = hi;
    R.bounds = b;
    grow(all, b.minX, b.minY, 0); grow(all, b.maxX, b.maxY, 0);
  }
  if (Number.isFinite(all.minX)) out.bounds = all;
  out.edging = { units: plan.rows.filter((r) => r.kind === 'fan').length };
}
