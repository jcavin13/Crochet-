/**
 * The pieces of a pattern laid on their card forms, stitch by stitch. The lace is stiffened over card, so the card says where a round lies;
 * the graph says which stitch stands on which. Every stitch stands on the one it is worked into, as high as it is by itself; stitches worked
 * into one place fan out; chains hang between their neighbours, in a bow where they are longer than the way. No solver: the form is given.
 * Pure. Positions in mm, z up, the front at −y, one per particle of the network.
 */
import type { Graph } from '../graph';
import type { Network } from '../sim';
import { arch } from './roof';
import type { Pose, V3 } from './types';

const add = (a: V3, b: V3, k = 1): V3 => [a[0] + k * b[0], a[1] + k * b[1], a[2] + k * b[2]];
const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const unit = (a: V3): V3 => { const l = Math.sqrt(dot(a, a)) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const TAU = 2 * Math.PI;

interface UV { u: number; v: number }
/** What a stitch adds to its height when it is worked into a loop of chains: it sits over the chain. */
const OVER = 0.8;

/** Lays the rounds first … last (numbers of the graph) out in (u, v). `base`: places of stitches of other pieces they stand on. */
function flow(net: Network, rounds: number[], o: { base?: (particle: number) => UV | null; centred?: boolean; /** stitch k of n of a round, where the round goes round by numbers */ ring?: (k: number, n: number) => number; first?: number; restart?: number }): Map<number, UV> {
  const g: Graph = net.graph, at = new Map<number, UV>();
  const width = (i: number) => net.width[i], high = (i: number) => net.height[i];
  const find = (p: number): UV | null => at.get(p) ?? o.base?.(p) ?? null;
  for (const r of rounds) {
    const rd = g.rounds[r], ids: number[] = [];
    for (let i = rd.first; i <= rd.last; i++) ids.push(i);
    const solid = ids.filter((i) => net.anchors[i].length > 0 && g.nodes[i].type !== 'slst' && g.nodes[i].type !== 'ch');
    /* a chain worked back along: spread evenly, its places are those of the stitches worked into it */
    const own = new Set(ids), start = ids.filter((i) => g.nodes[i].type === 'ch' && !net.anchors[i].length);
    const into = solid.filter((i) => own.has(net.anchors[i][0]) && g.nodes[net.anchors[i][0]].type === 'ch');
    if (!o.ring && into.length && into.length === solid.length && !solid.some((i) => find(net.anchors[i][0]))) {
      const w = width(into[0]), lead = start.filter((i) => !into.some((s) => net.anchors[s][0] === i));
      const n = into.length;
      into.forEach((s, k) => { const u = -(k - (n - 1) / 2) * w * (r === rounds[0] ? 1 : 1); at.set(net.anchors[s][0], { u, v: 0 }); at.set(s, { u, v: high(s) }); });
      lead.forEach((c, k) => at.set(c, { u: ((n - 1) / 2 + 0.6) * w, v: (0.5 + 0.4 * k) * high(into[0]) }));
      continue;
    }
    if (rd.kind === 'foundation' || !solid.length) continue;    // placed by the round worked into it
    if (o.ring) {
      // round by numbers: every stitch of the round has its place
      solid.forEach((i, k) => {
        const u = o.ring!(k, solid.length), b = net.anchors[i].map(find).filter((q): q is UV => !!q), v0 = b.length ? b.reduce((s, q) => s + q.v, 0) / b.length : 0;
        for (const p of net.anchors[i]) if (!find(p) && p < net.nNodes) at.set(p, { u, v: 0 });
        at.set(i, { u, v: v0 + high(i) });
      });
      const top = Math.max(...solid.map((i) => at.get(i)!.v)); for (const i of solid) at.get(i)!.v = top;
    } else {
      // stitches that share a place, in runs
      for (let a = 0; a < solid.length;) {
        const key = net.anchors[solid[a]].join(); let b = a + 1;
        while (b < solid.length && net.anchors[solid[b]].join() === key) b++;
        const run = solid.slice(a, b), ps = net.anchors[run[0]].map(find).filter((q): q is UV => !!q), i0 = run[0];
        a = b;
        if (!ps.length) continue;
        let u = ps.reduce((s, q) => s + q.u, 0) / ps.length, v = ps.reduce((s, q) => s + q.v, 0) / ps.length;
        const space = g.nodes[i0].into[0] && 'space' in g.nodes[i0].into[0];
        const k = run.length, w = width(i0), dir = rowSign(at, solid, find, net);
        if (space && k === 1) v -= (1 - OVER) * high(i0);
        if (k < 3 || space) { run.forEach((i, j) => at.set(i, { u: u + dir * (j - (k - 1) / 2) * w * 0.98, v: v + high(i) })); continue; }
        // a shell: a fan over its place, a half one at an end of the row
        const left = solid[0] === i0, right = solid[solid.length - 1] === run[k - 1], turn = 0.42;
        run.forEach((i, j) => {
          const t = left ? j * turn * 1.05 : right ? -(k - 1 - j) * turn * 1.05 : (j - (k - 1) / 2) * turn;
          at.set(i, { u: u + dir * Math.sin(t) * high(i), v: v + Math.cos(t) * high(i) });
        });
        u = 0; v = 0;
      }
    }
    /* what is between: chains, joins, picots */
    const place = (i: number) => at.get(i);
    for (let a = 0; a < ids.length; a++) {
      const i = ids[a], nd = g.nodes[i];
      if (place(i)) continue;
      if (nd.type === 'picot') { const q = place(ids[a - 1]), p = q && net.anchors[ids[a - 1]]?.length ? find(net.anchors[ids[a - 1]][0]) : null; if (q) { const du = p ? q.u - p.u : 0, dv = p ? q.v - p.v : 1, l = Math.hypot(du, dv) || 1; at.set(i, { u: q.u + (du / l) * 1.6, v: q.v + (dv / l) * 1.6 }); } continue; }
      if (nd.type === 'slst') { const q = net.anchors[i].map(find).find((x) => x), b = place(ids[a - 1]); if (rd.kind === 'row' && q) at.set(i, { u: q.u, v: q.v + high(i) }); else if (q ?? b) { const z = q ?? b!; at.set(i, { u: z.u, v: z.v + 0.2 }); } continue; }
      if (nd.type !== 'ch') continue;
      let b = a; while (b + 1 < ids.length && g.nodes[ids[b + 1]].type === 'ch' && !place(ids[b + 1]) && g.nodes[ids[b + 1]].role === nd.role) b++;
      const run = ids.slice(a, b + 1), A = a > 0 ? place(ids[a - 1]) : undefined, B = place(ids[b + 1]);
      if (nd.role === 'tch' || !A || !B) {
        // a turning chain, up beside the first stitch; one that counts is a stitch
        const last = run.find((c) => g.nodes[c].countsAs) ?? run[run.length - 1], counts = g.nodes[last].countsAs, foot = net.anchors[last].map(find).find((x) => x), next = B ?? A;
        if (counts && foot) { const up = net.height[last], tall = run.indexOf(last) + 1, pole = run.slice(0, tall), rest = run.slice(tall);
          pole.forEach((c, k) => at.set(c, { u: foot.u, v: foot.v + (up * (k + 1)) / pole.length })); rest.forEach((c, k) => { const q = { u: foot.u, v: foot.v + up }; at.set(c, B ? { u: q.u + ((B.u - q.u) * (k + 1)) / (rest.length + 1), v: q.v + 0.5 } : q); }); }
        else if (next) { const base = B ? stand(net, ids[b + 1], find) : null, v0 = base ? base.v : next.v - high(ids[b + 1] ?? i), u0 = base ? base.u : next.u, side = -rowSign(at, solid, find, net) * 0.4 * width(ids[b + 1] ?? i); run.forEach((c, k) => at.set(c, { u: u0 + side, v: v0 + ((next.v - v0) * (k + 0.8)) / (run.length + 0.4) })); }
        a = b; continue;
      }
      let du = B.u - A.u; if (o.ring && o.restart) { if (du > o.restart / 2) du -= o.restart; if (du < -o.restart / 2) du += o.restart; }
      const gap = Math.hypot(du, B.v - A.v), long = (run.length + 0.5) * net.width[run[0]], bow = Math.min(arch(gap, long), 0.45 * long);
      run.forEach((c, k) => { const t = (k + 1) / (run.length + 1); at.set(c, { u: A.u + du * t, v: A.v + (B.v - A.v) * t + 4 * bow * t * (1 - t) }); });
      a = b;
    }
  }
  return at;
}
const stand = (net: Network, i: number, find: (p: number) => UV | null) => net.anchors[i].map(find).find((x) => x) ?? null;
/** Which way a row runs along u: +1 or −1, from the places its stitches are worked into. */
function rowSign(at: Map<number, UV>, solid: number[], find: (p: number) => UV | null, net: Network): number {
  void at;
  const a = stand(net, solid[0], find), b = stand(net, solid[solid.length - 1], find);
  return a && b && b.u < a.u ? -1 : 1;
}

/** The place of (u, v) on a form. */
function onForm(pose: Pose): (q: UV, i: number) => V3 {
  switch (pose.on) {
    case 'box': {
      const { wide: W, deep: D, at, down, turn = 0 } = pose, a = pose.card?.wide ?? W, b = pose.card?.deep ?? D, P = 2 * (a + b), p = W / a, q = D / b;
      return ({ u, v }) => {
        let s = (((u + pose.start) % P) + P) % P, x: number, y: number;
        if (!down) { if (s < a) { x = -W / 2 + p * s; y = D / 2; } else if ((s -= a) < b) { x = W / 2; y = D / 2 - q * s; } else if ((s -= b) < a) { x = W / 2 - p * s; y = -D / 2; } else { s -= a; x = -W / 2; y = -D / 2 + q * s; } }
        else if (s < b) { x = -W / 2; y = D / 2 - q * s; } else if ((s -= b) < a) { x = -W / 2 + p * s; y = -D / 2; } else if ((s -= a) < b) { x = W / 2; y = -D / 2 + q * s; } else { s -= b; x = W / 2 - p * s; y = D / 2; }
        // round the corners off a little, as yarn does
        const R = Math.min(3, W / 5), ex = Math.abs(x) - (W / 2 - R), ey = Math.abs(y) - (D / 2 - R);
        if (ex > 0 && ey > 0) { const l = Math.sqrt(ex * ex + ey * ey); x = Math.sign(x) * (W / 2 - R + (ex * R) / l); y = Math.sign(y) * (D / 2 - R + (ey * R) / l); }
        for (let k = 0; k < turn; k++) [x, y] = [-y, x];
        return [at[0] + x, at[1] + y, at[2] + (down ? -v : v)];
      };
    }
    case 'pyramid': {
      const { tip, wide, deep, high } = pose, down = Math.sqrt((wide / 2) ** 2 + high ** 2);
      return ({ u, v }) => {
        // u: 0 … 4, the corners at whole numbers; against the clock from above
        const t = Math.max(0.02, v / down), s = ((u % 4) + 4) % 4, k = Math.floor(s), f = s - k, a = (wide / 2) * t, b = (deep / 2) * t;
        const c: [number, number][] = [[-a, -b], [a, -b], [a, b], [-a, b]], p = c[k % 4], q = c[(k + 1) % 4];
        return [tip[0] + p[0] + f * (q[0] - p[0]), tip[1] + p[1] + f * (q[1] - p[1]), tip[2] - t * high];
      };
    }
    case 'plane': return ({ u, v }) => add(add(pose.at, pose.u, u), pose.v, v);
    case 'tube': return ({ u, v }) => {
      const a = pose.down ? -u : u, foot = pose.flat ? pose.r : 0, z = pose.down ? -(v - foot) : v - foot;
      if (v < foot) return [pose.at[0] + v * Math.cos(a), pose.at[1] + v * Math.sin(a), pose.at[2]];
      return [pose.at[0] + pose.r * Math.cos(a), pose.at[1] + pose.r * Math.sin(a), pose.at[2] + z]; };
    case 'cone': { // right side out, worked from the tip down: against the clock from above
       const L = Math.sqrt(pose.high ** 2 + pose.r ** 2), s = pose.r / L, c = pose.high / L; return ({ u, v }) => [pose.tip[0] + v * s * Math.cos(u), pose.tip[1] + v * s * Math.sin(u), pose.tip[2] - v * c]; }
    case 'disc': return ({ u, v }) => {
      const L = pose.long ?? 0;
      if (!L) return [pose.at[0] + v * Math.cos(u), pose.at[1] + v * Math.sin(u), pose.at[2]];
      // once round: round the left end, along the front, round the right end, back
      const P = 2 * L + TAU * v; let s = ((((u / TAU) * P - Math.PI * v) % P) + P) % P;
      if (s < L) return [pose.at[0] - L / 2 + s, pose.at[1] - v, pose.at[2]];
      if ((s -= L) < Math.PI * v) { const a = s / v - Math.PI / 2; return [pose.at[0] + L / 2 + v * Math.cos(a), pose.at[1] + v * Math.sin(a), pose.at[2]]; }
      if ((s -= Math.PI * v) < L) return [pose.at[0] + L / 2 - s, pose.at[1] + v, pose.at[2]];
      const a = (s - L) / v + Math.PI / 2; return [pose.at[0] - L / 2 + v * Math.cos(a), pose.at[1] + v * Math.sin(a), pose.at[2]];
    };
    case 'ring': { const n = unit(pose.n), x = unit(Math.abs(n[2]) > 0.9 ? [1, 0, 0] : cross([0, 0, 1], n)), y = cross(n, x); return ({ u, v }) => add(add(pose.at, x, (pose.r + v) * Math.cos(u)), y, (pose.r + v) * Math.sin(u)); }
    default: throw new Error('a form of two sheets is laid in parts');
  }
}

/** Every piece on its form. Pieces without a form are left out (their stitches are not numbers). */
export function raise(net: Network, poses: Record<string, Pose>): Float64Array {
  const g = net.graph, X = new Float64Array(3 * net.nParticles).fill(NaN);
  const put = (i: number, p: V3) => { X[3 * i] = p[0]; X[3 * i + 1] = p[1]; X[3 * i + 2] = p[2]; };
  const there = (i: number): V3 | null => (Number.isFinite(X[3 * i]) ? [X[3 * i], X[3 * i + 1], X[3 * i + 2]] : null);
  const pieces = g.pieces?.length ? g.pieces : [{ name: '', firstRound: 0, lastRound: g.rounds.length - 1 }];
  const spaces = [...net.virtualSpace], known = new Map<number, UV>();
  for (const piece of pieces) {
    const pose = poses[piece.name] ?? poses[piece.name.replace(/ \d+$/, '')];
    if (!pose) continue;
    const rounds = Array.from({ length: piece.lastRound - piece.firstRound + 1 }, (_, k) => piece.firstRound + k), first = g.rounds[rounds[0]].first, last = g.rounds[rounds[rounds.length - 1]].last;
    const lay = (at: Map<number, UV>, place: (q: UV, i: number) => V3) => { for (const [i, q] of at) if (i < net.nNodes ? i >= first && i <= last : true) { put(i, place(q, i)); known.set(i, q); } };
    if (pose.on === 'slopes') {
      const a = rounds.slice(0, pose.second), b = rounds.slice(pose.second), plane = (v: V3) => onForm({ on: 'plane', at: pose.at, u: pose.along, v });
      const A = flow(net, a, {}); lay(A, plane(pose.a));
      const chain = (p: number): UV | null => { const q = A.get(p); return q && g.nodes[p]?.type === 'ch' ? { u: q.u, v: 0 } : null; };
      lay(flow(net, b, { base: chain }), plane(pose.b));
      // the chain of the ridge lies on top
      continue;
    }
    if (pose.on === 'frill') {
      const cone = poses[pose.of]; if (!cone || cone.on !== 'cone') continue;
      // every stitch stands on the front loop of one of the cone's, and leans away from the slope
      const foot = net.anchors[first][0], R0 = there(foot)!, r = Math.hypot(R0[0] - cone.tip[0], R0[1] - cone.tip[1]), z = R0[2], L = Math.sqrt(cone.high ** 2 + cone.r ** 2), t = (pose.off * Math.PI) / 180;
      const s = cone.r / L, c = cone.high / L, out = s * Math.cos(t) + c * Math.sin(t), down = c * Math.cos(t) - s * Math.sin(t);
      const at = flow(net, rounds, { base: (p) => { const q = known.get(p); return q && p < first ? { u: q.u * r, v: 0 } : null; } });
      lay(at, ({ u, v }) => { const a = u / r, w = r + 1.4 + v * out; return [cone.tip[0] + w * Math.cos(a), cone.tip[1] + w * Math.sin(a), z - v * down]; });
      continue;
    }
    const place = onForm(pose);
    if (pose.on === 'plane') {
      lay(flow(net, rounds, pose.grown ? { base: (p) => { const q = there(p); if (!q || p >= first) return null; return { u: dot(add(q, pose.at, -1), pose.u), v: 0 }; } } : {}), place);
      continue;
    }
    if (pose.on === 'box' && pose.grown) { const at = flow(net, rounds, { base: (p) => known.get(p) ?? null }); lay(at, place); continue; }
    if (pose.on === 'box') {
      // the first round has its places by number, all others stand on it
      const P = 2 * ((pose.card?.wide ?? pose.wide) + (pose.card?.deep ?? pose.deep)), r1 = rounds.find((r) => g.rounds[r].kind === 'round')!, head = flow(net, rounds.slice(0, rounds.indexOf(r1) + 1), { ring: (k, n) => (k * P) / n, restart: P });
      const foot = new Map([...head].map(([i, q]) => [i, q] as const));
      const rest = flow(net, rounds.slice(rounds.indexOf(r1) + 1), { base: (p) => foot.get(p) ?? null });
      lay(foot, place); lay(rest, place);
      continue;
    }
    /* round and round: by numbers */
    const turn = pose.on === 'pyramid' ? 4 : TAU, ring = pose.on === 'pyramid' ? (k: number, n: number) => (4 * (k + 1)) / n : (k: number, n: number) => (TAU * k) / n;
    const at = flow(net, rounds, { ring, restart: turn });
    lay(at, place);
    for (const [p] of spaces) { const users = [...at.keys()].filter((i) => i < net.nNodes && net.anchors[i].includes(p)); if (users.length) put(p, pose.on === 'ring' ? pose.at : place({ u: 0, v: 0 }, p)); }
  }
  return X;
}

/** The openings that light shines through: under every chain between two stitches of a wall or a gable. Four corners each, on the card. */
export function openings(net: Network, poses: Record<string, Pose>, X: ArrayLike<number>, inset = 0.7): V3[][] {
  const g = net.graph, out: V3[][] = [], at = (i: number): V3 => [X[3 * i], X[3 * i + 1], X[3 * i + 2]];
  for (const piece of g.pieces ?? []) {
    const pose = poses[piece.name];
    if (!pose || (pose.on !== 'box' && !(pose.on === 'plane' && pose.grown))) continue;
    for (let r = piece.firstRound; r <= piece.lastRound; r++) for (let i = g.rounds[r].first; i <= g.rounds[r].last; i++) {
      if (g.nodes[i].type !== 'ch' || g.nodes[i].role === 'tch' || g.rounds[r].kind === 'foundation' || g.nodes[i - 1]?.type === 'ch') continue;
      let b = i; while (g.nodes[b + 1]?.type === 'ch') b++;
      const A = i - 1, B = b + 1;
      if (B > g.rounds[r].last || !net.anchors[A]?.length || !net.anchors[B]?.length) continue;
      const q = [at(A), at(B), at(net.anchors[B][0]), at(net.anchors[A][0])];
      if (q.some((p) => !p.every(Number.isFinite))) continue;
      // back onto the card: away from the outside, which is where the stitches face
      const n = pose.on === 'box' ? (() => { const m: V3 = [(q[0][0] + q[1][0]) / 2 - pose.at[0], (q[0][1] + q[1][1]) / 2 - pose.at[1], 0]; return Math.abs(m[0]) / pose.wide > Math.abs(m[1]) / pose.deep ? [Math.sign(m[0]), 0, 0] as V3 : [0, Math.sign(m[1]), 0] as V3; })() : unit([pose.at[0] && !pose.at[1] ? Math.sign(pose.at[0]) : 0, Math.sign(pose.at[1]), 0]);
      out.push(q.map((p) => add(p, n, -inset)));
    }
  }
  return out;
}
