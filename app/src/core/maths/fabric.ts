/**
 * The surface a pattern's stitches make, read from the stitch graph alone: which corners, edges and faces it has, and so how many sides and
 * edges, whether it closes, and its Euler characteristic. No position goes into it, only what is worked into what.
 *
 * Corners are the tops of the stitches (and the centre of a magic ring). Two stitches made one after the other are joined by an edge, and so are
 * a stitch and what it is worked into. Between two neighbours on the yarn and the places they stand on lies one face. A chain bridge over stitches
 * that are left out has nothing under it: a slit stays open. A stitch with two legs in places that are not neighbours closes a seam: a face on
 * either side of it.
 *
 * Unlike core/sim/closedSurface.ts (one ball-like piece in rounds), this takes bands, rings, tubes closed on themselves and one-sided pieces.
 */
import type { Graph } from '../graph';
import { selfCrossings, type ClosedSurface } from '../sim/closedSurface';
import type { Network } from '../sim/network';

export type EdgeKind = 'course' | 'wale';
export interface FabricEdge { a: number; b: number; kind: EdgeKind }
export interface Fabric {
  /** particles, as the network numbers them */
  n: number;
  /** corners that belong to the surface */
  used: Uint8Array;
  edges: FabricEdge[];
  /** faces, each a ring of corners */
  faces: number[][];
  /** the faces cut into triangles, turned alike where neighbours allow it */
  tri: Int32Array;
  /** corners that lie straight on through a stitch: along the round, and up the stitches */
  through: { a: number; mid: number; b: number; kind: EdgeKind }[];
  /** the two crossing pairs of every four-cornered face */
  crossed: [number, number][];
  /** what each stitch stands on (particles), all legs */
  legs: number[][];
  /** the stitches in working order */
  course: number[];
}
export interface Topology {
  corners: number; edges: number; faces: number;
  /** V − E + F */
  euler: number;
  /** closed lines that are the edge of the fabric */
  rims: number[][];
  pieces: number;
  /** false: it has one side only */
  twoSided: boolean;
  /** an edge met by more than two faces, or a corner where the fabric does not lie flat: 0 for every sound piece */
  faults: number;
  /** handles (two-sided) or crosscaps (one-sided) after the rims are closed */
  genus: number;
}

const key = (a: number, b: number) => (a < b ? `${a} ${b}` : `${b} ${a}`);

export function fabricOf(net: Network): Fabric {
  const g: Graph = net.graph, n = net.nParticles, near: number[][] = Array.from({ length: n }, () => []), edges: FabricEdge[] = [], seen = new Set<string>(), used = new Uint8Array(n);
  const link = (a: number, b: number, kind: EdgeKind) => { const k = key(a, b); if (a === b || seen.has(k)) return; seen.add(k); edges.push({ a, b, kind }); near[a].push(b); near[b].push(a); used[a] = used[b] = 1; };
  const faces: number[][] = [], through: Fabric['through'] = [], legs: number[][] = Array.from({ length: n }, () => []), course: number[] = [];
  // the chains of a ring, closed by their join
  const chainOf = new Set<number>();
  for (const s of g.spaces) if (s.kind === 'ring' && s.chains.length) { s.chains.forEach((c, k) => { chainOf.add(c); link(c, s.chains[(k + 1) % s.chains.length], 'course'); }); ringThrough(s.chains, through); }
  for (const r of g.rounds) if (r.kind === 'foundation' && !g.spaces.some((s) => s.kind === 'ring' && s.chains.length && s.round === r.index)) for (let i = r.first; i <= r.last; i++) { chainOf.add(i); if (i > r.first) link(i - 1, i, 'course'); if (i > r.first + 1) through.push({ a: i - 2, mid: i - 1, b: i, kind: 'course' }); }
  /** the shortest way between two corners over what is made already, not through the two stitches themselves */
  const way = (from: number, to: number, not: number[]): number[] | null => {
    if (from === to) return [from];
    const back = new Map<number, number>([[from, -1]]);
    let edge = [from];
    for (let d = 0; d < 6 && edge.length; d++) {
      const next: number[] = [];
      for (const p of edge) for (const q of near[p]) {
        if (back.has(q) || (not.includes(q) && q !== to)) continue;
        back.set(q, p);
        if (q === to) { const out = [q]; for (let v = p; v !== -1; v = back.get(v)!) out.push(v); return out.reverse(); }
        next.push(q);
      }
      edge = next;
    }
    return null;
  };
  const face = (i: number, j: number, p: number, q: number) => {
    const w = way(p, q, [i, j]);
    if (!w) return;
    const f = [i, ...w, j].filter((v, k, a) => v !== a[(k + a.length - 1) % a.length]);
    if (new Set(f).size === f.length && f.length > 2) faces.push(f);
  };
  let before = -1, first = -1;
  const stand = net.anchors.map((l) => l.slice()), steps = (a: number | undefined, b: number | undefined) => (a === undefined || b === undefined ? 0 : way(a, b, [])?.length ?? 9);
  /**
   * Stitches worked side by side into one chain loop share out its chains (physics.md 3). Which way along it they go is not said there: round the
   * second lip of a slit the work comes back along it. They run the way that goes on from the stitch before and to the one after.
   */
  const alongLoop = (i: number) => {
    const nd = g.nodes[i], leg = nd.into.findIndex((a) => 'space' in a), a = nd.into[leg]; if (!a || !('space' in a) || g.spaces[a.space].kind !== 'chsp') return;
    const same = (j: number) => { const m = g.nodes[j]; return !!m && m.round === nd.round && m.into[leg] !== undefined && 'space' in m.into[leg] && (m.into[leg] as { space: number }).space === a.space; };
    if (same(i - 1)) return;
    let e = i; while (same(e + 1)) e++;
    if (e === i) return;
    const run = Array.from({ length: e - i + 1 }, (_, k) => stand[i + k][leg]), side = (j: number) => { const m = g.nodes[j]; return m && m.round === nd.round ? stand[j][leg] : undefined; }, from = side(i - 1), to = side(e + 1);
    if (steps(from, run[run.length - 1]) + steps(run[0], to) < steps(from, run[0]) + steps(run[run.length - 1], to)) run.reverse().forEach((p, k) => { stand[i + k][leg] = p; });
  };
  const closes = (i: number) => legs[i].length === 2 && !near[legs[i][0]].includes(legs[i][1]);
  for (const nd of g.nodes) {
    const i = nd.id, r = g.rounds[nd.round];
    if (chainOf.has(i)) continue;
    // the slip stitch that joins a ring, and chains that only lift the hook, make no fabric
    if (nd.type === 'slst' || nd.role === 'tch' || nd.type === 'picot') continue;
    const start = g.pieces?.some((p) => p.firstNode <= i && i <= p.lastNode && !(before >= p.firstNode && before <= p.lastNode));
    if (start) { before = -1; first = -1; }
    alongLoop(i); legs[i] = stand[i]; course.push(i);
    const l = legs[i], shut = closes(i);
    // a round that is closed by hand (rows, or the first of a piece in rounds with a join) starts anew
    if (before >= 0) {
      link(before, i, 'course');
      const b = legs[before];
      if (shut && closes(before)) { face(before, i, b[0], l[0]); face(before, i, b[1], l[1]); }
      else if (b.length && l.length && !(r.kind === 'row' && l[0] === before)) face(before, i, b[shut || !closes(before) ? b.length - 1 : 0], l[0]);
      const pp = course[course.length - 3];
      if (pp !== undefined && g.nodes[pp].round >= nd.round - 1 && near[pp].includes(before)) through.push({ a: pp, mid: before, b: i, kind: 'course' });
    }
    if (shut && first < 0) first = i;
    if (!shut) for (let k = 0; k + 1 < l.length; k++) faces.push([i, l[k], l[k + 1]]);
    for (const p of l) link(i, p, 'wale');
    if (shut) through.push({ a: l[0], mid: i, b: l[1], kind: 'wale' });
    // the end of a seam all round: its last stitch beside its first
    if (shut && first >= 0 && r.kind === 'round' && (i === g.nodes.length - 1 || g.nodes[i + 1].round !== nd.round)) { l.forEach((p, k) => { if (near[p].includes(first)) faces.push([i, p, first]); else face(i, first, p, legs[first][k]); }); link(i, first, 'course'); }
    before = i;
  }
  // a last round of six stitches or fewer is drawn shut with the end of the yarn
  const shutRounds = new Set((g.pieces?.length ? g.pieces.map((p) => p.lastRound) : [g.rounds.length - 1]).filter((r) => g.rounds[r]?.kind === 'round' && course.filter((i) => g.nodes[i].round === r).length <= 6 && r > 0 && course.filter((i) => g.nodes[i].round === r - 1).length > 6));
  if (shutRounds.size) for (const rim of topologyOf({ faces } as Fabric).rims) if (rim.length <= 8 && rim.some((i) => shutRounds.has(g.nodes[i]?.round))) faces.push(rim);
  // straight on up the stitches
  const over: number[][] = Array.from({ length: n }, () => []);
  for (const i of course) for (const p of legs[i]) over[p].push(i);
  for (const p of course) if (legs[p].length === 1) for (const i of over[p]) if (legs[p][0] !== i) through.push({ a: legs[p][0], mid: p, b: i, kind: 'wale' });
  for (const p of chainOf) if (over[p].length === 2) through.push({ a: over[p][0], mid: p, b: over[p][1], kind: 'wale' });
  const crossed: [number, number][] = [];
  for (const f of faces) if (f.length === 4) crossed.push([f[0], f[2]], [f[1], f[3]]);
  return { n, used, edges, faces: faces, tri: triangles(faces), through, crossed, legs, course };
}
function ringThrough(c: number[], out: Fabric['through']) { if (c.length > 4) c.forEach((b, k) => out.push({ a: c[(k + c.length - 1) % c.length], mid: b, b: c[(k + 1) % c.length], kind: 'course' })); }

/** Faces turned alike as far as that goes (breadth first), then cut from their first corner. */
function triangles(faces: number[][]): Int32Array {
  const turned = orient(faces).faces, T: number[] = [];
  for (const f of turned) for (let k = 1; k + 1 < f.length; k++) T.push(f[0], f[k], f[k + 1]);
  return Int32Array.from(T);
}
function orient(faces: number[][]): { faces: number[][]; twoSided: boolean; pieces: number; faults: number; rims: Map<string, [number, number]> } {
  const at = new Map<string, number[]>();
  faces.forEach((f, k) => f.forEach((a, i) => { const e = key(a, f[(i + 1) % f.length]), l = at.get(e); if (l) l.push(k); else at.set(e, [k]); }));
  const out = faces.map((f) => f.slice()), done = new Uint8Array(faces.length), rims = new Map<string, [number, number]>();
  let twoSided = true, pieces = 0, faults = 0;
  const has = (f: number[], a: number, b: number) => f.some((v, i) => v === a && f[(i + 1) % f.length] === b);
  for (let s = 0; s < faces.length; s++) {
    if (done[s]) continue;
    pieces++; done[s] = 1;
    const line = [s];
    for (let h = 0; h < line.length; h++) {
      const f = out[line[h]];
      f.forEach((a, i) => {
        const b = f[(i + 1) % f.length], l = at.get(key(a, b))!;
        for (const o of l) if (o !== line[h]) {
          if (!done[o]) { if (has(out[o], a, b)) out[o].reverse(); done[o] = 1; line.push(o); }
          else if (has(out[o], a, b)) twoSided = false;
        }
      });
    }
  }
  for (const [e, l] of at) { if (l.length > 2) faults++; if (l.length === 1) { const [a, b] = e.split(' ').map(Number); rims.set(e, [a, b]); } }
  return { faces: out, twoSided, pieces, faults, rims };
}

/** Counts, sides and edges of a fabric. */
export function topologyOf(f: Fabric): Topology {
  const o = orient(f.faces), corners = new Set(f.faces.flat()), sides = new Set<string>();
  f.faces.forEach((c) => c.forEach((a, i) => sides.add(key(a, c[(i + 1) % c.length]))));
  const next = new Map<number, number[]>();
  for (const [a, b] of o.rims.values()) for (const [p, q] of [[a, b], [b, a]]) { const l = next.get(p); if (l) l.push(q); else next.set(p, [q]); }
  let faults = o.faults;
  const rims: number[][] = [], seen = new Set<number>();
  for (const [a, l] of next) {
    if (l.length !== 2) { faults++; continue; }
    if (seen.has(a)) continue;
    const rim = [a]; seen.add(a);
    for (let from = a, v = l[0]; v !== a && rim.length <= next.size;) { rim.push(v); seen.add(v); const m = next.get(v) ?? []; if (m.length !== 2) { faults++; break; } const w = m[0] === from ? m[1] : m[0]; from = v; v = w; }
    rims.push(rim);
  }
  const V = corners.size, E = sides.size, F = f.faces.length, euler = V - E + F;
  return { corners: V, edges: E, faces: F, euler, rims, pieces: o.pieces, twoSided: o.twoSided, faults, genus: o.twoSided ? (2 * o.pieces - euler - rims.length) / 2 : 2 * o.pieces - euler - rims.length };
}

/** Pairs of triangles of the finished fabric that go through each other without sharing a corner: 0 when nothing passes through anything. */
export const cutsOf = (f: Pick<Fabric, 'tri'>, x: ArrayLike<number>): number => selfCrossings({ tri: f.tri, lids: [], rounds: [], spiral: [], end: 'sewn' } satisfies ClosedSurface, x);
