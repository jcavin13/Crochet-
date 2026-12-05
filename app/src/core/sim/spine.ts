/**
 * Spines: chains with stitches worked back along them (lab/SPEC_NOTES.md N5, P7). A line-by-line
 * port of `lab/src/crolab/spine.py` — see its docstring for the exact definitions and layout.
 *
 * A snowflake arm (`ch 16, sl st in 4th ch from hook, sl st in next 3 ch, picot, picot, …`) is a
 * doubled cord: a stem of chains, a tip loop (the chains skipped at the hook end), return stitches
 * lying on the stem chains and picots sticking out at ±50° (±60° straight after the tip). Each spine
 * is laid out flat in its own frame (s outward along the stem from its base stitch, t sideways); the
 * network takes the rest length of every spring between two nodes of one spine from that layout.
 */
import type { Graph } from '../graph';
import { dcos, dsin } from './detmath';

export const BRANCH_ANGLE = (50 * Math.PI) / 180;
export const TIP_PICOT_ANGLE = (60 * Math.PI) / 180;

export interface Spine {
  base: number;
  stem: number[];
  tip: number[];
  ret: number[];
  picots: number[];
  /** node → [s, t] reference position in the spine frame (base at the origin). */
  pos: Map<number, [number, number]>;
  /** Spine nodes in increasing id. */
  nodes: number[];
  /** a leaf's point (N17): the return stitch r on the last stem chain and the stitches on that chain's
   *  other side lean in round the point, their normals turned towards +s by φ (sin φ, cos φ) */
  lean?: { r: number; sin: number; cos: number };
}

export function findSpines(g: Graph, w: ArrayLike<number>, h: ArrayLike<number>, wCh: number): Spine[] {
  const n = g.nodes.length;
  const inSpace = new Set<number>();
  for (const s of g.spaces) for (const c of s.chains) inSpace.add(c);
  const free = (i: number) => {
    const nd = g.nodes[i];
    return nd.type === 'ch' && nd.role !== 'tch' && !nd.countsAs && !inSpace.has(i);
  };
  const recv = new Map<number, number[]>();
  for (const nd of g.nodes) {
    const i = nd.id;
    for (const a of nd.into) {
      if (!('node' in a)) continue;
      const c = a.node;
      if (c >= i || !free(c) || g.nodes[c].round !== nd.round) continue;
      const lst = recv.get(c) ?? [];
      if (!lst.includes(i)) lst.push(i);
      recv.set(c, lst);
    }
  }
  const Lc = (a: number, b: number) => 0.5 * (w[a] + w[b]);
  const out: Spine[] = [];
  let i = 0;
  while (i < n) {
    if (!free(i)) { i++; continue; }
    let j = i;
    while (j + 1 < n && free(j + 1) && g.nodes[j + 1].round === g.nodes[i].round) j++;
    const got: number[] = [];
    for (let c = i; c <= j; c++) if (recv.has(c)) got.push(c);
    if (got.length && i >= 1) {
      const q = got[got.length - 1];
      const stem: number[] = [], tip: number[] = [];
      for (let c = i; c <= q; c++) stem.push(c);
      for (let c = q + 1; c <= j; c++) tip.push(c);
      const rs = new Set<number>();
      for (const c of stem) for (const r of recv.get(c) ?? []) rs.add(r);
      const sp: Spine = { base: i - 1, stem, tip, ret: [...rs].sort((a, b) => a - b), picots: [], pos: new Map(), nodes: [] };
      layout(g, sp, h, wCh, Lc);
      leanTip(g, sp, w, h, Lc);
      sp.nodes = [...sp.pos.keys()].sort((a, b) => a - b);
      out.push(sp);
    }
    i = j + 1;
  }
  return out;
}

/**
 * Branches (SPEC_NOTES N21): a spine whose base is a node of an earlier spine (a return stitch or
 * chain of an arm, or the last stitch of the branch before it at the same junction), and after which
 * that spine's tree goes on (its root has a return stitch later than the spine's last node: the work
 * comes back to the arm), is a *branch* of that spine; spines linked this way form a tree whose root is a spine with no such parent. Every
 * spine of a tree is laid out in its root's frame: a branch leaves its base at ±BRANCH_ANGLE from its
 * parent's stem direction, towards the parent's tip — the j-th branch of the tree (in working order)
 * on side (−1)^j, as the snowflake template draws it — its own layout (N5) turned by that angle about
 * its base. The angle is off the spine of the tree that the work comes back to after the branch (an
 * arm; not the branch before it at the same junction, whose last stitch the next branch starts from). `rootOf[k]`: the root of spine k; `pos[r]`: root r's tree, node → [s, t] in r's frame
 * (an arm alone: its own layout, unchanged).
 */
export function spineTrees(spines: Spine[]): { rootOf: Int32Array; pos: Map<number, Map<number, [number, number]>> } {
  const rootOf = new Int32Array(spines.length);
  const ang = new Float64Array(spines.length);
  const pos = new Map<number, Map<number, [number, number]>>();
  const count = new Map<number, number>();
  spines.forEach((sp, k) => {
    let a = -1;
    for (let q = k - 1; q >= 0; q--) if (spines[q].pos.has(sp.base)) { a = q; break; }
    // a branch returns to its tree: the root's return row goes on after it
    const last = sp.nodes[sp.nodes.length - 1];
    if (a >= 0 && !spines[rootOf[a]].ret.some((x) => x > last)) a = -1;
    if (a < 0) { rootOf[k] = k; ang[k] = 0; pos.set(k, new Map(sp.pos)); return; }
    const r = rootOf[a];
    const tree = pos.get(r)!;
    const o = tree.get(sp.base)!;
    const j = count.get(r) ?? 0;
    count.set(r, j + 1);
    // the angle is off the spine the work comes back to (an arm, not the branch before at the junction)
    let par = r;
    for (let q = k - 1; q >= 0; q--) if (rootOf[q] === r && spines[q].ret.some((x) => x > last)) { par = q; break; }
    const phi = ang[par] + (j % 2 === 0 ? 1 : -1) * BRANCH_ANGLE;
    const c = dcos(phi), sn = dsin(phi);
    rootOf[k] = r; ang[k] = phi;
    for (const x of sp.nodes) {
      if (tree.has(x)) continue;
      const [s_, t_] = sp.pos.get(x)!;
      tree.set(x, [o[0] + s_ * c - t_ * sn, o[1] + s_ * sn + t_ * c]);
    }
  });
  return { rootOf, pos };
}

/**
 * The point of a leaf (N17 tip rule): a spine whose chains a later round works into on their other
 * side, whose tip loop closes on the first return stitch r (worked into the last stem chain q), with no
 * picots and nothing worked into its tip chains. The two sides meet round the point with only the tip
 * chains (total width W) between their tops, so r — and the stitches on q's other side — lean in:
 * their tops stand h out from q at φ from the midrib's normal, cos φ = min(1, W / 2h), and the tip
 * chains lie on the segment from q to r's top, spaced by their rest lengths.
 */
function leanTip(g: Graph, sp: Spine, w: ArrayLike<number>, h: ArrayLike<number>, Lc: (a: number, b: number) => number) {
  if (!sp.tip.length || sp.picots.length) return;
  const q = sp.stem[sp.stem.length - 1];
  const r = sp.tip[sp.tip.length - 1] + 1;
  if (!sp.ret.includes(r) || !(h[r] > 0) || !g.nodes[r].into.some((a) => 'node' in a && a.node === q)) return;
  const own = new Set<number>([...sp.stem, ...sp.tip]);
  const tipSet = new Set(sp.tip);
  let leaf = false;
  for (const nd of g.nodes) {
    for (const a of nd.into) {
      if (!('node' in a)) continue;
      if (tipSet.has(a.node) && nd.id !== r) return;   // something worked into the point: no lean
      if (a.part === 'base' && own.has(a.node) && nd.round > g.nodes[a.node].round) leaf = true;
    }
  }
  if (!leaf) return;
  let W = 0;
  for (const c of sp.tip) W += w[c];
  const cos = Math.min(1, W / (2 * h[r]));
  const sin = Math.sqrt(1 - cos * cos);
  const [sq] = sp.pos.get(q)!;
  const top: [number, number] = [sq + h[r] * sin, h[r] * cos];
  const path = [q, ...sp.tip, r];
  let tot = 0;
  for (let k = 0; k + 1 < path.length; k++) tot += Lc(path[k], path[k + 1]);
  let x = 0;
  for (let k = 1; k < path.length - 1; k++) {
    x += Lc(path[k - 1], path[k]);
    const f = x / tot;
    sp.pos.set(path[k], [sq + f * (top[0] - sq), f * top[1]]);
  }
  sp.pos.set(r, top);
  sp.lean = { r, sin, cos };
}

/**
 * Pointed loops (SPEC_NOTES N6): `ch ≥ 4, picot(s), ch ≥ 4` worked off one stitch — the two chain
 * runs are whole chain spaces of the same round (the picot splits them), nothing is worked into
 * either space or into their chains by any node, and the loop closes on the next node of the round
 * (`(sc, ch 10, ch-4 picot, ch 10, sc) in next sp`). `base` is the node before the first run,
 * `close` the node after the second.
 */
export interface PointedLoop {
  base: number;
  close: number;
  a: number[];
  picots: number[];
  b: number[];
  /** node → [s, t] reference position (base at the origin, +t towards `close`); includes base and close. */
  pos: Map<number, [number, number]>;
  /** a, picots, b in increasing id (base and close excluded). */
  nodes: number[];
}

/** Shortest chain run on either side of the picot of a pointed loop (the chart's LOOP_MIN). */
export const POINTED_LOOP_MIN = 4;

export function findPointedLoops(g: Graph, w: ArrayLike<number>): PointedLoop[] {
  const n = g.nodes.length;
  const spaceOf = new Map<number, number>();
  for (const s of g.spaces) if (s.kind === 'chsp') for (const c of s.chains) spaceOf.set(c, s.id);
  const used = new Set<number>();   // chains worked into, and spaces with members
  for (const nd of g.nodes) {
    for (const a of nd.into) {
      if ('node' in a) used.add(a.node);
      else used.add(-1 - a.space);
    }
  }
  const free = (s: number) => {
    const sp = g.spaces[s];
    return !used.has(-1 - s) && sp.chains.every((c) => !used.has(c) && g.nodes[c].role !== 'tch');
  };
  const out: PointedLoop[] = [];
  for (const s1 of g.spaces) {
    if (s1.kind !== 'chsp' || s1.chains.length < POINTED_LOOP_MIN || !free(s1.id)) continue;
    const a = s1.chains;
    const base = a[0] - 1;
    let p = a[a.length - 1] + 1;
    const picots: number[] = [];
    while (p < n && g.nodes[p].type === 'picot' && g.nodes[p].round === s1.round) picots.push(p++);
    if (!picots.length || p >= n || base < 0) continue;
    const s2 = spaceOf.get(p);
    if (s2 === undefined || g.spaces[s2].chains[0] !== p || g.spaces[s2].round !== s1.round) continue;
    const b = g.spaces[s2].chains;
    if (b.length < POINTED_LOOP_MIN || !free(s2)) continue;
    const close = b[b.length - 1] + 1;
    if (close >= n || g.nodes[close].round !== s1.round || g.nodes[base].round !== s1.round || g.nodes[base].type === 'ch' || g.nodes[close].type === 'ch') continue;
    out.push(pointedLoop(base, [...a], picots, [...b], close, w));
  }
  return out;
}

/**
 * N6 layout: the feet `base` (0, 0) and `close` (0, d), d = (w_base + w_close)/2 (two stitches
 * side by side); the path base → a → picots → b → close (course rest lengths, total S) folded into
 * an isosceles triangle with legs S/2: a node at path length l lies on the first leg at l/(S/2) of
 * the way to the apex (H, d/2), H = sqrt((S/2)² − (d/2)²), beyond S/2 on the second leg.
 */
export function pointedLoop(base: number, a: number[], picots: number[], b: number[], close: number, w: ArrayLike<number>): PointedLoop {
  const pl: PointedLoop = { base, close, a, picots, b, pos: new Map(), nodes: [...a, ...picots, ...b] };
  loopLayout(pl, w);
  return pl;
}

function loopLayout(pl: PointedLoop, w: ArrayLike<number>) {
  const path = [pl.base, ...pl.nodes, pl.close];
  const cum = [0];
  for (let k = 1; k < path.length; k++) cum.push(cum[k - 1] + 0.5 * (w[path[k - 1]] + w[path[k]]));
  const S = cum[cum.length - 1];
  const d = 0.5 * (w[pl.base] + w[pl.close]);
  const half = S / 2;
  const H = Math.sqrt(Math.max(0, half * half - 0.25 * d * d));
  path.forEach((v, k) => {
    const l = cum[k];
    if (l <= half) { const f = half > 0 ? l / half : 0; pl.pos.set(v, [f * H, f * 0.5 * d]); }
    else { const f = (S - l) / half; pl.pos.set(v, [f * H, d - f * 0.5 * d]); }
  });
}

/**
 * Bases of arms, from the graph alone: the node before a spine's first chain (N5: a run of free
 * chains with a return stitch) and the base of every pointed loop (N6). Used by the seam rule N7.
 */
export function armBases(g: Graph, loops: PointedLoop[]): Set<number> {
  const n = g.nodes.length;
  const inSpace = new Set<number>();
  for (const s of g.spaces) for (const c of s.chains) inSpace.add(c);
  const free = (i: number) => { const nd = g.nodes[i]; return nd.type === 'ch' && nd.role !== 'tch' && !nd.countsAs && !inSpace.has(i); };
  const out = new Set<number>(loops.map((l) => l.base));
  const back = new Set<number>();
  for (const nd of g.nodes) for (const a of nd.into) if ('node' in a && a.node < nd.id && free(a.node) && g.nodes[a.node].round === nd.round) back.add(a.node);
  let i = 0;
  while (i < n) {
    if (!free(i)) { i++; continue; }
    let j = i;
    while (j + 1 < n && free(j + 1) && g.nodes[j + 1].round === g.nodes[i].round) j++;
    let got = false;
    for (let c = i; c <= j; c++) if (back.has(c)) got = true;
    if (got && i >= 1) out.add(i - 1);
    i = j + 1;
  }
  return out;
}

function layout(g: Graph, sp: Spine, h: ArrayLike<number>, wCh: number, Lc: (a: number, b: number) => number) {
  const pos = sp.pos;
  let s = 0;
  let prev = sp.base;
  for (const c of sp.stem) { s += Lc(prev, c); pos.set(c, [s, 0]); prev = c; }
  const q = sp.stem[sp.stem.length - 1];
  const sq = pos.get(q)![0];
  const retset = new Set(sp.ret);
  const r1 = sp.tip.length ? sp.tip[sp.tip.length - 1] + 1 : -1;
  const closes = r1 >= 0 && retset.has(r1) && g.nodes[r1].into.some((a) => 'node' in a && a.node === q);
  if (sp.tip.length && closes) {
    const path = [q, ...sp.tip, r1];
    const seg: number[] = [];
    for (let k = 0; k + 1 < path.length; k++) seg.push(Lc(path[k], path[k + 1]));
    let P = 0;
    for (const x of seg) P += x;
    P += h[r1];
    const R = P / (2 * Math.PI);
    const half = h[r1] / (2 * R);
    const cs = sq + R * dcos(half);
    const ct = R * dsin(half);
    let x = 0;
    path.forEach((node, k) => {
      const ang = half + x / R;
      if (k === 0) pos.set(node, [sq, 0]);
      else pos.set(node, [cs - R * dcos(ang), ct - R * dsin(ang)]);
      if (k < seg.length) x += seg[k];
    });
    pos.set(r1, [sq, 2 * ct]);
  } else {
    let s2 = sq;
    let pv = q;
    for (const c of sp.tip) { s2 += Lc(pv, c); pos.set(c, [s2, 0]); pv = c; }
  }
  const stemSet = new Set(sp.stem);
  for (const r of sp.ret) {
    if (pos.has(r)) continue;
    const ss: number[] = [];
    for (const a of g.nodes[r].into) if ('node' in a && pos.has(a.node) && stemSet.has(a.node)) ss.push(pos.get(a.node)![0]);
    let sum = 0;
    for (const v of ss) sum += v;
    pos.set(r, [sum / ss.length, h[r]]);
  }
  // a counting turning chain among the return stitches (`dc in 4th ch from hook (skipped ch count as
  // dc)`) stands on the same chain as the first stitch: it is the column beside it, one course step
  // further out towards the hook end, not on the same spot
  for (const r of sp.ret) {
    if (!g.nodes[r].countsAs || !pos.has(r)) continue;
    for (const o of sp.ret) {
      if (o !== r && pos.has(o) && Math.abs(pos.get(o)![0] - pos.get(r)![0]) <= 1e-9 && !g.nodes[o].countsAs) {
        pos.set(r, [pos.get(r)![0] + Lc(r, o), pos.get(r)![1]]);
        break;
      }
    }
  }
  const lo = sp.ret[0], hi = sp.ret[sp.ret.length - 1];
  let k = hi + 1;
  while (k < g.nodes.length && g.nodes[k].type === 'picot') k++;
  const picots: number[] = [];
  for (let p = lo + 1; p < k; p++) if (g.nodes[p].type === 'picot' && !pos.has(p)) picots.push(p);
  sp.picots = picots;
  const pset = new Set(picots);
  let run = 0;
  let base = -1;
  for (let p = lo; p < k; p++) {
    const nd = g.nodes[p];
    if (nd.type !== 'picot') {
      if (pos.has(p)) base = p;
      run = 0;
      continue;
    }
    if (base < 0 || !pset.has(p)) continue;
    const a = closes && base === r1 ? TIP_PICOT_ANGLE : BRANCH_ANGLE;
    const sign = run % 2 === 0 ? 1 : -1;
    const reach = ((nd.chains ?? 3) * wCh) / 2;
    const [bs, bt] = pos.get(base)!;
    pos.set(p, [bs + reach * dcos(a), bt + sign * reach * dsin(a)]);
    run++;
  }
}

/**
 * Leaves (lab/SPEC_NOTES.md N17; the network side of physics.md §7 E4b). A *leaf* is a spine (N5) a
 * later round works into on the other side of its stem or tip chains (`{node, part: "base"}`,
 * notation.md §3.13). A *leaf stitch* is a node of a later round than the leaf whose legs (at least
 * one, none into a space) all go into that one leaf: into the other side of a stem or tip chain,
 * into a return stitch, or into its base. Each leaf stitch stands its height h out from its anchors in the spine frame,
 * along their outward normals — the other side of a stem chain (0, −1); a tip chain away from the
 * last stem chain ((s − s_q, t)/|·|, (1, 0) when that is 0); a return stitch away from the midrib
 * (0, sgn t); the stitch the leaf stands on (its base, at the origin; a plain leg) beside it on the
 * second side (0, −1) — at the mean over its legs; a run of consecutive nodes of one round worked into the
 * same anchors is fanned: the j-th of m has its normals turned by (j − (m − 1)/2)·Δ,
 * Δ = min(w/h, π/m) (exactly E4b's placement in the leaf frame).
 */
export interface Leaf {
  /** index of the leaf's spine in the spines list */
  spine: number;
  /** the spine's layout plus its leaf stitches, node → [s, t] */
  pos: Map<number, [number, number]>;
  /** leaf stitches in increasing id */
  stitches: number[];
}

export interface Leaves {
  leaves: Leaf[];
  /** per node of a later round: the anchors (node ids) it works into a leaf by (other side of a leaf chain, or a leaf's return stitch) */
  leafLegs: Map<number, Set<number>>;
}

export function findLeaves(g: Graph, spines: Spine[], w: ArrayLike<number>, h: ArrayLike<number>): Leaves {
  const out: Leaves = { leaves: [], leafLegs: new Map() };
  const owner = new Map<number, number>();
  spines.forEach((sp, k) => { for (const c of sp.stem) owner.set(c, k); for (const c of sp.tip) owner.set(c, k); });
  if (!owner.size) return out;
  const isLeaf = new Set<number>();
  for (const nd of g.nodes) {
    for (const a of nd.into) {
      if (!('node' in a) || a.part !== 'base') continue;
      const k = owner.get(a.node);
      if (k !== undefined && nd.round > g.nodes[a.node].round) isLeaf.add(k);
    }
  }
  if (!isLeaf.size) return out;
  const ks = [...isLeaf].sort((a, b) => a - b);
  const chain = new Map<number, number>(), ret = new Map<number, number>(), base = new Map<number, number>();
  for (const k of ks) {
    for (const c of spines[k].stem) chain.set(c, k);
    for (const c of spines[k].tip) chain.set(c, k);
    for (const r of spines[k].ret) ret.set(r, k);
    base.set(spines[k].base, k);
  }
  // a stitch of the leaf's round worked into its base (a spiral round closing on it) stands there too:
  // a later stitch on it stands its height above it (wale h, rectangle shears), off the layout
  const near = new Map<number, number>();
  for (const nd of g.nodes) {
    if (chain.has(nd.id) || ret.has(nd.id) || base.has(nd.id)) continue;
    for (const a of nd.into) {
      const k = 'node' in a && !a.part ? base.get(a.node) : undefined;
      if (k !== undefined && nd.round === g.nodes[spines[k].stem[0]].round) { near.set(nd.id, k); break; }
    }
  }
  const posOf = (k: number, c: number): [number, number] => spines[k].pos.get(c) ?? [0, 0];   // the base: the origin
  const round0 = (k: number) => g.nodes[spines[k].stem[0]].round;
  // per node: its leaf and, per leg, [anchor, s, t, nx, ny] in the spine frame (null: not a leaf stitch)
  const at = new Map<number, { k: number; legs: [number, number, number, number, number][] }>();
  for (const nd of g.nodes) {
    const i = nd.id;
    let k = -1, ok = nd.into.length > 0;
    const legs: [number, number, number, number, number][] = [];
    for (const a of nd.into) {
      if (!('node' in a)) { ok = false; continue; }
      const c = a.node;
      let kk: number | undefined, nx = 0, ny = 0;
      if (a.part === 'base' && (kk = chain.get(c)) !== undefined) {
        const sp = spines[kk];
        if (sp.lean && c === sp.stem[sp.stem.length - 1]) { nx = sp.lean.sin; ny = -sp.lean.cos; }   // leaning in round the point
        else if (sp.stem.includes(c)) { nx = 0; ny = -1; } else {
          const [s, t] = sp.pos.get(c)!;
          const sq = sp.pos.get(sp.stem[sp.stem.length - 1])![0];
          const d = Math.sqrt((s - sq) * (s - sq) + t * t);
          if (d > 1e-9) { nx = (s - sq) / d; ny = t / d; } else { nx = 1; ny = 0; }
        }
      } else if ((kk = ret.get(c)) !== undefined) {
        const ln = spines[kk].lean;
        if (ln && ln.r === c) { nx = ln.sin; ny = ln.cos; } else ny = spines[kk].pos.get(c)![1] < 0 ? -1 : 1;
      } else if (!a.part && (kk = base.get(c)) !== undefined) {
        ny = -1;   // the stitch the leaf stands on: beside it, on the second side
      } else if (!a.part && (kk = near.get(c)) !== undefined) {
        if (nd.round > round0(kk)) {
          const ll = out.leafLegs.get(i) ?? new Set<number>();
          ll.add(c);
          out.leafLegs.set(i, ll);
        }
        ok = false; continue;
      } else { ok = false; continue; }
      if (nd.round <= round0(kk)) { ok = false; continue; }
      const ll = out.leafLegs.get(i) ?? new Set<number>();
      ll.add(c);
      out.leafLegs.set(i, ll);
      if (k >= 0 && kk !== k) ok = false;
      k = kk;
      const [s, t] = posOf(kk, c);
      legs.push([c, s, t, nx, ny]);
    }
    if (ok && k >= 0) at.set(i, { k, legs });
  }
  const byK = new Map<number, Leaf>();
  for (const k of ks) {
    const lf: Leaf = { spine: k, pos: new Map(spines[k].pos), stitches: [] };
    lf.pos.set(spines[k].base, [0, 0]);
    byK.set(k, lf);
    out.leaves.push(lf);
  }
  const sig = (i: number) => at.get(i)!.legs.map((x) => x[0]).join(',');
  const n = g.nodes.length;
  let i = 0;
  while (i < n) {
    const li = at.get(i);
    if (!li) { i++; continue; }
    const run = [i];
    while (i + run.length < n) {
      const j = i + run.length;
      const lj = at.get(j);
      if (!lj || lj.k !== li.k || g.nodes[j].round !== g.nodes[i].round || sig(j) !== sig(i)) break;
      run.push(j);
    }
    const lf = byK.get(li.k)!;
    const m = run.length;
    run.forEach((x, jx) => {
      const hx = h[x];
      const d = m > 1 ? Math.min(hx > 0 ? w[x] / hx : Math.PI / m, Math.PI / m) : 0;
      const ang = (jx - (m - 1) / 2) * d;
      const ca = dcos(ang), sa = dsin(ang);
      let ls = 0, lt = 0;
      for (const [, s, t, nx, ny] of li.legs) {
        ls += s + hx * (ca * nx - sa * ny);
        lt += t + hx * (sa * nx + ca * ny);
      }
      lf.pos.set(x, [ls / li.legs.length, lt / li.legs.length]);
      lf.stitches.push(x);
    });
    i += m;
  }
  return out;
}

/**
 * A node of an arm (N25/N26): a node of the spine's layout, one of its picots, or a node at its tip
 * past the last stem chain and before the first node laid out after it (the chain and picot a
 * `ch 10, picot, sl st in 2nd ch from hook` leaves at the point).
 */
export function onArm(sp: Spine, a: number): boolean {
  if (sp.pos.has(a) || sp.picots.includes(a)) return true;
  const last = sp.stem[sp.stem.length - 1];
  if (last === undefined || a <= last) return false;
  let next = Infinity;
  for (const v of sp.pos.keys()) if (v > last && v < next) next = v;
  return a < next && next < Infinity;
}
