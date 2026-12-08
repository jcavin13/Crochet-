/**
 * E2o (round 12, spec/physics.md §7.1): an oval worked round both sides of a foundation chain
 * (flatness `ovalParts`: notation 3.9 "working along the other side of the chain", not a rectangle in
 * the round) has a stadium for its reference, not E2's disc. The disc pulled the chain across its
 * middle: the circle reference (N1) put the chain on a circle of its own length, so a round-1 stitch's
 * wale to its chain read as long as the disc's diameter (88 mm in the Oval mat preset).
 *
 * The foundation chain lies straight; its two end chains (those taking three or more stitches of
 * round 1, the turns) are the centres of the half-circle ends. The straight sides are as long as round
 * 1's stitches along them (the mean of the two sides), the chain between the end chains drawn out to
 * that length (as N8 gives a row piece's foundation span its first row's length; never shorter than
 * the chain itself). Round k's nodes with a course contribution (N1 c > 0) lie on the stadium at
 * distance d_k (the summed mean stitch heights of rounds 1..k) from that segment, perimeter
 * 2L + 2πd_k, spread by their course coordinate u all the way round; the round's start and direction
 * are fitted (circular mean) to the stitches below — each stitch's anchor projected onto its stadium
 * (a side keeps its x, an end its angle; round 1's two sides told apart by the anchor's `part: base`).
 * Nodes with no course contribution (picots, joining slip stitches) get no position.
 *
 * Used twice: `buildNetwork` takes the wale, shear and wale-bend rest lengths, the foundation chain's
 * course rest lengths (and the course bends' chord) from it, and `referenceEmbedding` places the nodes at it. Port: `crolab.stadium`.
 */
import type { Graph } from '../graph';
import { ovalParts } from '../flatness/oval';
import type { CourseGroups } from './network';

export interface Stadium {
  qx: Float64Array;
  qy: Float64Array;
  has: Uint8Array;
  /** arc length on its round's stadium (NaN: none) */
  S: Float64Array;
  /** per round: its stadium's perimeter (0: none) */
  per: Float64Array;
}

const mean = (xs: number[]) => { let s = 0; for (const x of xs) s += x; return s / xs.length; };

export function isOval(g: Graph): boolean {
  return ovalParts(g) !== null;
}

export function stadiumReference(g: Graph, cg: CourseGroups, width: ArrayLike<number>, height: ArrayLike<number>,
  counts: (i: number) => boolean): Stadium | null {
  const n = g.nodes.length, nR = g.rounds.length;
  const out: Stadium = { qx: new Float64Array(n).fill(NaN), qy: new Float64Array(n).fill(NaN), has: new Uint8Array(n), S: new Float64Array(n).fill(NaN), per: new Float64Array(nR) };
  const put = (i: number, x: number, y: number) => { out.qx[i] = x; out.qy[i] = y; out.has[i] = 1; };
  const R0 = g.rounds[0], R1 = g.rounds[1];
  if (!R0 || !R1 || R0.first < 0 || R1.first < 0) return null;
  // the foundation chain along x, at its chain widths
  const x0 = new Map<number, number>();
  let cum = 0;
  for (let i = R0.first; i <= R0.last; i++) { x0.set(i, cum + 0.5 * width[i]); cum += width[i]; }
  const perChain = new Map<number, number>();
  for (let i = R1.first; i <= R1.last; i++) {
    if (!counts(i)) continue;
    const a = g.nodes[i].into[0];
    if (a && 'node' in a && x0.has(a.node)) perChain.set(a.node, (perChain.get(a.node) ?? 0) + 1);
  }
  const anchored = [...perChain.keys()].sort((p, q) => p - q);
  if (!anchored.length) return null;
  const ends = anchored.filter((c) => perChain.get(c)! >= 3);
  const ca = ends.length >= 2 ? ends[0] : anchored[0], cb = ends.length >= 2 ? ends[ends.length - 1] : anchored[anchored.length - 1];
  const xm = 0.5 * (x0.get(ca)! + x0.get(cb)!), a0 = 0.5 * (x0.get(cb)! - x0.get(ca)!);
  // the straight sides as long as round 1's stitches along them need (the mean of its two sides), the
  // chain under them drawn out to it (as N8 gives a row piece's foundation span its first row's
  // length), or the chain's own length when that is longer
  const side = [0, 0];
  for (let i = R1.first; i <= R1.last; i++) {
    const an = g.nodes[i].into[0];
    if (!counts(i) || !an || !('node' in an) || !x0.has(an.node) || (perChain.get(an.node) ?? 0) >= 3) continue;
    const x = x0.get(an.node)!;
    if (x <= x0.get(ca)! || x >= x0.get(cb)!) continue;
    side[an.part === 'base' ? 1 : 0] += cg.c[i];
  }
  const a = Math.max(a0, 0.25 * (side[0] + side[1])), Ls = 2 * a;
  for (const [i, x] of x0) {
    const u = x - xm;
    put(i, Math.abs(u) <= a0 ? (u * a) / Math.max(a0, 1e-12) : Math.sign(u) * (a + Math.abs(u) - a0), 0);
  }
  // the stadium at distance d: s from (−a, −d) anticlockwise (the bottom side, the right end, the top, the left end)
  const at = (s: number, d: number): [number, number] => {
    if (s < Ls) return [-a + s, -d];
    s -= Ls;
    if (s < Math.PI * d) { const t = s / d - 0.5 * Math.PI; return [a + d * Math.cos(t), d * Math.sin(t)]; }
    s -= Math.PI * d;
    if (s < Ls) return [a - s, d];
    s -= Ls;
    const t = s / d + 0.5 * Math.PI;
    return [-a + d * Math.cos(t), d * Math.sin(t)];
  };
  const proj = (x: number, y: number, d: number): number => {
    if (x > a) return Ls + d * (Math.atan2(y, x - a) + 0.5 * Math.PI);
    if (x < -a) { let t = Math.atan2(y, x + a); if (t < 0) t += 2 * Math.PI; return 2 * Ls + Math.PI * d + d * (t - 0.5 * Math.PI); }
    return y < 0 ? x + a : Ls + Math.PI * d + (a - x);
  };
  const stH = (r: number) => {
    let sum = 0, m = 0;
    for (let i = g.rounds[r].first; i >= 0 && i <= g.rounds[r].last; i++) if (counts(i)) { sum += height[i]; m++; }
    return m ? sum / m : 0;
  };
  let d = 0;
  for (let r = 1; r < nR; r++) {
    const R = g.rounds[r];
    if (R.first < 0 || R.kind !== 'round') break;
    d += stH(r);
    if (!(d > 0)) continue;
    const Pk = 2 * Ls + 2 * Math.PI * d;
    const ids: number[] = [];
    for (let i = R.first; i <= R.last; i++) if (cg.group[i] === r && cg.c[i] > 0) ids.push(i);
    if (!ids.length) continue;
    // targets: [u, target s with side A on the bottom, … on the top] (later rounds: the same twice)
    const tg: [number, number, number][] = [];
    for (const i of ids) {
      const an = g.nodes[i].into[0];
      if (!an) continue;
      if (r === 1) {
        if (!('node' in an) || !x0.has(an.node) || an.node === ca || an.node === cb || (perChain.get(an.node) ?? 0) >= 3) continue;
        const x = out.qx[an.node];
        if (Math.abs(x) >= a) continue;
        const bot = x + a, top = Ls + Math.PI * d + (a - x);
        tg.push(an.part === 'base' ? [cg.u[i], top, bot] : [cg.u[i], bot, top]);
        continue;
      }
      let p: [number, number] | null = null;
      if ('node' in an && !an.part && out.has[an.node] && g.nodes[an.node].round === r - 1) p = [out.qx[an.node], out.qy[an.node]];
      else if ('space' in an) {
        const ch = g.spaces[an.space].chains.filter((c) => out.has[c]);
        if (ch.length) p = [mean(ch.map((c) => out.qx[c])), mean(ch.map((c) => out.qy[c]))];
      }
      if (!p) continue;
      const t = proj(p[0], p[1], d);
      tg.push([cg.u[i], t, t]);
    }
    let off = 0, dir = 1, err = Infinity;
    for (const side of [1, 2]) for (const dr of [1, -1]) {
      if (r > 1 && side === 2) continue;
      if (!tg.length) break;
      let cx = 0, cy = 0;
      for (const t of tg) { const ang = (2 * Math.PI * (t[side] - dr * t[0] * Pk)) / Pk; cx += Math.cos(ang); cy += Math.sin(ang); }
      const o = (Math.atan2(cy, cx) * Pk) / (2 * Math.PI);
      let e2 = 0;
      for (const t of tg) { let e = (t[side] - (o + dr * t[0] * Pk)) % Pk; if (e < 0) e += Pk; if (e > 0.5 * Pk) e -= Pk; e2 += e * e; }
      if (e2 < err - 1e-9) { off = o; dir = dr; err = e2; }
    }
    out.per[r] = Pk;
    for (const i of ids) {
      let s = (off + dir * cg.u[i] * Pk) % Pk;
      if (s < 0) s += Pk;
      const [x, y] = at(s, d);
      put(i, x, y);
      out.S[i] = s;
    }
  }
  return out;
}
