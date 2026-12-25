// The yarn look, step 1: a local frame for every stitch, from the simulated positions.
// Pure (no three.js). The simulator says where the top of each stitch is and what it is worked
// into; this adds what a drawing of yarn needs: which way the round runs there (C), which way the
// stitch stands (U) and which side is the right side (N), and how thick the strand is.
import { yarnPrev } from '@/core/project';
import type { Network } from '@/core/sim';
import { categoryKey, diameterFor } from '@/core/yarn';

/** How each node is drawn. */
export const DRAW = {
  chain: 0, slst: 1, post: 2, cluster: 3, puff: 4, popcorn: 5, picot: 6, crab: 7, roll: 8, knot: 9, clones: 10, sewn: 11, drop: 12,
} as const;
export type DrawKind = (typeof DRAW)[keyof typeof DRAW];

/** Yarn-overs before the hook goes in: the number of diagonal wraps on the post. */
export const WRAPS: Record<string, number> = { sc: 0, hdc: 1, dc: 1, tr: 2, dtr: 3, trtr: 4, qtr: 5 };

export interface YarnModel {
  n: number;
  /** strand radius, mm */
  r: number;
  kind: Uint8Array;
  /** neighbours along the yarn, picots skipped; -1: none */
  prev: Int32Array;
  next: Int32Array;
  /** 1: `next` lies on the same course, so the top loop runs on to it */
  runsOn: Uint8Array;
  round: Int32Array;
  wraps: Uint8Array;
  /** rest size, mm */
  width: Float32Array;
  height: Float32Array;
  /** legs in working order: particle, and the sideways place among the stitches sharing that particle (−0.5…0.5) */
  legStart: Int32Array;
  legAt: Int32Array;
  legSlot: Float32Array;
  legShare: Uint8Array;
  /** 0 both loops, 1 front loop, 2 back loop, 3 front post, 4 back post */
  loop: Uint8Array;
  /** which side a bulge stands out on: 1 the side facing the worker, −1 the other */
  face: Int8Array;
  /** 1: a stitch that crosses over another one of its course (a cable), −1: the one beneath */
  cross: Int8Array;
  /** the stitch worked round this one's post, and which way: 1 from the front, −1 from the back, seen by its worker; 0 none */
  held: Int32Array;
  /** legs drawn in one place (cluster, popcorn), loops (puff), chains (picot), turns (roll, Clones knot) */
  count: Uint8Array;
  /** a chain that stands on its own as part of a turning chain */
  tch: Uint8Array;
  /** per particle: 1 = a magic ring's centre */
  ring: Uint8Array;
  /** … what is held in it: 0 only its own yarn, 1 a padding cord, 2 a hard ring */
  ringPadded: Uint8Array;
  nParticles: number;
  /** 1: worked between two stitches, one leg standing midway */
  between: Uint8Array;
  /** nodes worked over a cord or a ring, in runs */
  over: { kind: 'cord' | 'ring'; nodes: number[]; closed: boolean }[];
}

/** Thickness the drawing gives the strand: yarn in a fabric is squeezed a little below its loose diameter. */
export const SQUEEZE = 0.94;

export function buildYarnModel(net: Network): YarnModel {
  const g = net.graph, n = net.nNodes, P = net.nParticles;
  const r = 0.5 * SQUEEZE * diameterFor(categoryKey(net.params.yarn_weight));
  const kind = new Uint8Array(n), wraps = new Uint8Array(n), loop = new Uint8Array(n), count = new Uint8Array(n), tch = new Uint8Array(n), between = new Uint8Array(n);
  const width = Float32Array.from(net.width), height = Float32Array.from(net.height), round = new Int32Array(n);
  const prev = new Int32Array(n).fill(-1), next = new Int32Array(n).fill(-1), runsOn = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    const nd = g.nodes[i], t = nd.countsAs && !nd.role ? nd.countsAs : nd.type;
    round[i] = nd.round;
    tch[i] = nd.role === 'tch' ? 1 : 0;
    wraps[i] = WRAPS[t] ?? 0;
    loop[i] = nd.loop === 'flo' ? 1 : nd.loop === 'blo' ? 2 : nd.loop === 'fp' ? 3 : nd.loop === 'bp' ? 4 : 0;
    const legs = nd.into.length;
    if (nd.into.some((a) => 'node' in a && a.between !== undefined)) between[i] = 1;
    kind[i] = nd.tag === 'sewn' ? DRAW.sewn : nd.tag === 'drop' ? DRAW.drop : nd.tag === 'knot' ? DRAW.knot : nd.tag === 'clones' ? DRAW.clones
      : nd.tag === 'roll' ? DRAW.roll : t === 'ch' ? DRAW.chain : t === 'slst' ? DRAW.slst : t === 'picot' ? DRAW.picot : t === 'puff' ? DRAW.puff
        : t === 'popcorn' ? DRAW.popcorn : t === 'rsc' ? DRAW.crab : legs > 1 && !between[i] && (nd.tag === 'cluster' || net.anchors[i].length < legs) ? DRAW.cluster : DRAW.post;
    count[i] = Math.min(40, kind[i] === DRAW.cluster ? legs : kind[i] === DRAW.popcorn ? nd.legs ?? 5 : kind[i] === DRAW.puff ? nd.loops ?? 3
      : kind[i] === DRAW.picot ? Math.max(2, nd.chains ?? 3) : kind[i] === DRAW.roll ? nd.wraps ?? 7 : kind[i] === DRAW.clones ? nd.wraps ?? 12 : 1);
    if (kind[i] !== DRAW.picot) {
      let q = yarnPrev(g, i) ?? -1;
      while (q >= 0 && g.nodes[q].type === 'picot') q = yarnPrev(g, q) ?? -1;
      prev[i] = q;
      if (q >= 0) {
        next[q] = i;
        const a = g.nodes[q], rd = g.rounds[nd.round];
        runsOn[q] = a.round === nd.round || (rd?.kind === 'round' && !rd.turned && !g.rounds[a.round]?.joined) ? 1 : 0;
      }
    } else {
      let q = yarnPrev(g, i) ?? -1;
      while (q >= 0 && g.nodes[q].type === 'picot') q = yarnPrev(g, q) ?? -1;
      prev[i] = q;
    }
  }
  // legs, and how the stitches that share one place stand beside each other in it
  const legStart = new Int32Array(n + 1);
  let L = 0;
  for (let i = 0; i < n; i++) { legStart[i] = L; L += net.anchors[i].length; }
  legStart[n] = L;
  const legAt = new Int32Array(L), legSlot = new Float32Array(L), legShare = new Uint8Array(L);
  const uses = new Map<number, number[]>();
  for (let i = 0; i < n; i++) net.anchors[i].forEach((p, k) => {
    const q = legStart[i] + k;
    legAt[q] = p;
    const l = uses.get(p);
    if (l) l.push(q); else uses.set(p, [q]);
  });
  for (const l of uses.values()) l.forEach((q, k) => { legSlot[q] = (k + 0.5) / l.length - 0.5; legShare[q] = Math.min(255, l.length); });
  // where a stitch stands along its course by the place it is worked into, against where its top stands
  const cross = new Int8Array(n), held = new Int32Array(n).fill(-1);
  const isPost = (i: number) => loop[i] >= 3 && net.anchors[i].length === 1 && net.anchors[i][0] < n;
  for (let i = 0; i < n; i++) {
    if (!isPost(i)) continue;
    held[net.anchors[i][0]] = i;
    for (let j = i + 1; j < Math.min(n, i + 9) && round[j] === round[i]; j++) {
      if (!isPost(j)) continue;
      const a = net.anchors[i][0], b = net.anchors[j][0], turned = g.rounds[round[i]]?.kind === 'row' || !!g.rounds[round[i]]?.turned;
      // crossed when the later stitch goes back past the earlier one; it is made in front of it
      if (round[a] === round[b] && Math.abs(a - b) < 12 && (turned ? b > a : b < a)) { cross[i] = -1; cross[j] = 1; }
    }
  }
  // the side a bulge is pushed out to: a bobble pops away from the worker of a turned row, a
  // popcorn is folded towards the worker; in unturned rounds both stand on the side worked on.
  // All of them end up on one side of the piece, the one most of them take of themselves.
  const face = new Int8Array(n).fill(1), side = new Int8Array(g.rounds.length).fill(1);
  let turnedAny = false, vote = 0;
  for (let k = 1; k < side.length; k++) { const t = g.rounds[k].kind === 'row' || !!g.rounds[k].turned; if (t) turnedAny = true; side[k] = (t ? -side[k - 1] : side[k - 1]) as 1 | -1; }
  if (turnedAny) {
    const bulge = (i: number) => kind[i] === DRAW.popcorn || kind[i] === DRAW.puff || kind[i] === DRAW.cluster;
    for (let i = 0; i < n; i++) if (bulge(i)) vote += side[round[i]] * (kind[i] === DRAW.popcorn ? 1 : -1);
    for (let i = 0; i < n; i++) face[i] = ((vote >= 0 ? 1 : -1) * side[round[i]]) as 1 | -1;
  }
  const ring = new Uint8Array(P), ringPadded = new Uint8Array(P);
  for (const [p, s] of net.virtualSpace) { ring[p] = 1; if (g.spaces[s]?.padding) ringPadded[p] = 1; }
  for (let i = 0; i < n; i++) { const k = g.nodes[i].over; if (k) for (const p of net.anchors[i]) if (ring[p]) ringPadded[p] = k === 'ring' ? 2 : 1; }
  // cords and rings held along the round
  const over: YarnModel['over'] = [];
  for (let i = 0; i < n; i++) {
    const k = g.nodes[i].over;
    if (!k) continue;
    const last = over[over.length - 1];
    if (last && last.kind === k && g.nodes[last.nodes[last.nodes.length - 1]].round === g.nodes[i].round && i - last.nodes[last.nodes.length - 1] < 12) last.nodes.push(i);
    else over.push({ kind: k, nodes: [i], closed: false });
  }
  for (const o of over) {
    const rd = g.rounds[g.nodes[o.nodes[0]].round];
    o.closed = rd?.kind === 'round' && o.nodes.length > 5 && o.nodes.length > 0.6 * (rd.last - rd.first + 1);
  }
  return { n, r, kind, prev, next, runsOn, round, wraps, width, height, legStart, legAt, legSlot, legShare, loop, count, face, cross, held, tch, ring, ringPadded, nParticles: P, between, over };
}

export interface YarnFrames {
  model: YarnModel;
  /** view-space particle positions (NaN: not made yet); post stitches are lifted off the work a little */
  pos: Float32Array;
  /** per node: which way its top loop is tipped by the stitch round its post, along N: −1, 0, 1 */
  tip: Float32Array;
  /** per node: along the course, up the stitch, out of the right side; unit vectors, right-handed as N = U × C */
  C: Float32Array; U: Float32Array; N: Float32Array;
  /** per node: strand radius (thinner where the simulation packs the stitches closer than the yarn is thick) */
  rad: Float32Array;
  /** per node: distance to its neighbours on the course */
  gapPrev: Float32Array; gapNext: Float32Array;
  /** 1: placed (finite) */
  ok: Uint8Array;
  /** per particle that is a magic ring: its drawn radius */
  ringR: Float32Array;
  /** magic rings that lie on the tip of a form: the way up from it (unit vector). Their stitches begin on the ring and go down from it. */
  onTip: ReadonlyMap<number, readonly [number, number, number]>;
}

const len3 = (a: Float32Array, o: number) => Math.hypot(a[o], a[o + 1], a[o + 2]);
function unit(a: Float32Array, o: number): boolean {
  const m = len3(a, o);
  if (!(m > 1e-9)) return false;
  a[o] /= m; a[o + 1] /= m; a[o + 2] /= m;
  return true;
}

/** Place the frames. `positions` are the simulator's, `R` the view's row-major rotation; `tip`: the piece lies on a form whose tip is this wide from its middle. */
export function placeFrames(m: YarnModel, positions: ArrayLike<number>, R: number[], tipR = 0): YarnFrames {
  const { n, nParticles: P } = m;
  const pos = new Float32Array(3 * P);
  for (let p = 0; p < P; p++) {
    const x = positions[3 * p], y = positions[3 * p + 1], z = positions[3 * p + 2];
    pos[3 * p] = R[0] * x + R[1] * y + R[2] * z; pos[3 * p + 1] = R[3] * x + R[4] * y + R[5] * z; pos[3 * p + 2] = R[6] * x + R[7] * y + R[8] * z;
  }
  const C = new Float32Array(3 * n), U = new Float32Array(3 * n), N = new Float32Array(3 * n);
  const rad = new Float32Array(n), gapPrev = new Float32Array(n), gapNext = new Float32Array(n), ok = new Uint8Array(n);
  const has = (p: number) => p >= 0 && Number.isFinite(pos[3 * p]) && Number.isFinite(pos[3 * p + 1]) && Number.isFinite(pos[3 * p + 2]);
  for (let i = 0; i < n; i++) ok[i] = has(i) ? 1 : 0;
  const placed = (i: number) => i >= 0 && ok[i] === 1;
  for (let i = 0; i < n; i++) {
    if (!ok[i]) continue;
    const o = 3 * i;
    const a = m.prev[i], b = m.next[i];
    const useA = placed(a), useB = placed(b);
    const onA = useA && m.runsOn[a] === 1, onB = useB && m.runsOn[i] === 1;
    const dA = useA ? Math.hypot(pos[o] - pos[3 * a], pos[o + 1] - pos[3 * a + 1], pos[o + 2] - pos[3 * a + 2]) : 0;
    const dB = useB ? Math.hypot(pos[o] - pos[3 * b], pos[o + 1] - pos[3 * b + 1], pos[o + 2] - pos[3 * b + 2]) : 0;
    gapPrev[i] = onA && dA > 0 ? dA : m.width[i];
    gapNext[i] = onB && dB > 0 ? dB : m.width[i];
    const add = (from: number, to: number, d: number) => {
      if (!(d > 1e-9)) return;
      for (let k = 0; k < 3; k++) C[o + k] += (pos[3 * to + k] - pos[3 * from + k]) / d;
    };
    if (onA) add(a, i, dA);
    if (onB) add(i, b, dB);
    if (!onA && !onB) { if (useA) add(a, i, dA); if (useB) add(i, b, dB); }
    if (!unit(C, o)) { if (onA || useA) { C[o] = C[o + 1] = C[o + 2] = 0; add(a, i, dA); } if (!unit(C, o)) { C[o] = 1; C[o + 1] = 0; C[o + 2] = 0; } }
    const tight = Math.min(gapPrev[i], gapNext[i]);
    rad[i] = Math.max(0.55 * m.r, Math.min(m.r, (m.kind[i] === DRAW.chain ? 0.34 : 0.3) * Math.max(tight, 0.4 * m.width[i])));
    // up: from the middle of what it is worked into
    let k = 0, x = 0, y = 0, z = 0;
    for (let q = m.legStart[i]; q < m.legStart[i + 1]; q++) {
      const p = m.legAt[q];
      if (!has(p)) continue;
      x += pos[3 * p]; y += pos[3 * p + 1]; z += pos[3 * p + 2]; k++;
    }
    if (k) {
      U[o] = pos[o] - x / k; U[o + 1] = pos[o + 1] - y / k; U[o + 2] = pos[o + 2] - z / k;
      const h = len3(U, o);
      const dot = U[o] * C[o] + U[o + 1] * C[o + 1] + U[o + 2] * C[o + 2];
      // the plane of the fabric needs a stitch that stands off its course
      if (h > 0.12 * m.height[i]) {
        const px = U[o] - dot * C[o], py = U[o + 1] - dot * C[o + 1], pz = U[o + 2] - dot * C[o + 2];
        if (Math.hypot(px, py, pz) > 0.25 * h) {
          N[o] = py * C[o + 2] - pz * C[o + 1]; N[o + 1] = pz * C[o] - px * C[o + 2]; N[o + 2] = px * C[o + 1] - py * C[o];
          if (!unit(N, o)) N[o] = N[o + 1] = N[o + 2] = 0;
        }
      }
    }
  }
  // the overall right side, for a piece whose stitches do not say (a bare chain)
  let gx = 0, gy = 0, gz = 0;
  for (let i = 0; i < n; i++) { gx += N[3 * i]; gy += N[3 * i + 1]; gz += N[3 * i + 2]; }
  const gm = Math.hypot(gx, gy, gz);
  if (gm > 1e-6) { gx /= gm; gy /= gm; gz /= gm; } else { gx = 0; gy = 1; gz = 0; }
  // chains and slip stitches take the side of the stitches before and after them on the yarn
  const fwd = new Float32Array(3 * n), bwd = new Float32Array(3 * n);
  const sweep = (out: Float32Array, from: number, to: number, step: number) => {
    let x = 0, y = 0, z = 0, w = 0, rd = -1;
    for (let i = from; i !== to; i += step) {
      const o = 3 * i;
      if (rd >= 0 && m.round[i] !== rd) w *= 0.5;
      rd = m.round[i];
      if (N[o] || N[o + 1] || N[o + 2]) { x = N[o]; y = N[o + 1]; z = N[o + 2]; w = 1; }
      out[o] = x * w; out[o + 1] = y * w; out[o + 2] = z * w;
      w *= 0.8;
    }
  };
  sweep(fwd, 0, n, 1); sweep(bwd, n - 1, -1, -1);
  for (let i = 0; i < n; i++) {
    const o = 3 * i;
    if (!ok[i] || N[o] || N[o + 1] || N[o + 2]) continue;
    N[o] = fwd[o] + bwd[o] + 0.02 * gx; N[o + 1] = fwd[o + 1] + bwd[o + 1] + 0.02 * gy; N[o + 2] = fwd[o + 2] + bwd[o + 2] + 0.02 * gz;
    if (!unit(N, o)) { N[o] = gx; N[o + 1] = gy; N[o + 2] = gz; }
  }
  // calm the sides: neighbours on a course share them (a crossed pair or a crowded shell would flip)
  const S = new Float32Array(3 * n);
  for (let pass = 0; pass < 2; pass++) {
    S.set(N);
    for (let i = 0; i < n; i++) {
      if (!ok[i]) continue;
      const o = 3 * i;
      for (const j of [m.prev[i], m.next[i], m.prev[i] >= 0 ? m.prev[m.prev[i]] : -1, m.next[i] >= 0 ? m.next[m.next[i]] : -1]) {
        if (!placed(j) || m.round[j] !== m.round[i]) continue;
        S[o] += N[3 * j]; S[o + 1] += N[3 * j + 1]; S[o + 2] += N[3 * j + 2];
      }
    }
    for (let i = 0; i < n; i++) if (ok[i]) { const o = 3 * i; if (len3(S, o) > 0.2 && unit(S, o)) { N[o] = S[o]; N[o + 1] = S[o + 1]; N[o + 2] = S[o + 2]; } }
  }
  // finish: N ⟂ C, U = C × N … so that (C, U, N) is square and N = U × C
  for (let i = 0; i < n; i++) {
    if (!ok[i]) continue;
    const o = 3 * i;
    const d = N[o] * C[o] + N[o + 1] * C[o + 1] + N[o + 2] * C[o + 2];
    N[o] -= d * C[o]; N[o + 1] -= d * C[o + 1]; N[o + 2] -= d * C[o + 2];
    if (!unit(N, o)) {   // the course runs straight out of the plane: any square frame will do
      if (Math.abs(C[o + 1]) < 0.9) { N[o] = -C[o] * C[o + 1]; N[o + 1] = 1 - C[o + 1] * C[o + 1]; N[o + 2] = -C[o + 2] * C[o + 1]; } else { N[o] = 1 - C[o] * C[o]; N[o + 1] = -C[o] * C[o + 1]; N[o + 2] = -C[o] * C[o + 2]; }
      unit(N, o);
    }
    U[o] = C[o + 1] * N[o + 2] - C[o + 2] * N[o + 1]; U[o + 1] = C[o + 2] * N[o] - C[o] * N[o + 2]; U[o + 2] = C[o] * N[o + 1] - C[o + 1] * N[o];
  }
  // relief: a front post stitch stands proud of the work and a back post stitch lies behind it
  // (their worker's front: worked on the back of the piece it is the other way round). The loop
  // on top of a stitch held by its post is pushed to the other side, out of the way.
  const lift = new Float32Array(n);
  for (let i = 0; i < n; i++) if (ok[i]) {
    if (m.loop[i] >= 3) lift[i] = m.loop[i] === 3 ? 1.25 * rad[i] : -1.25 * rad[i];
  }
  const tip = new Float32Array(n);
  for (let i = 0; i < n; i++) {
    const j = m.held[i], o = 3 * i;
    if (j >= 0 && ok[i] && ok[j]) tip[i] = -(m.loop[j] === 3 ? 1 : -1) * Math.sign(N[o] * N[3 * j] + N[o + 1] * N[3 * j + 1] + N[o + 2] * N[3 * j + 2] || 1);
    if (lift[i]) for (let k = 0; k < 3; k++) pos[o + k] += N[o + k] * lift[i];
  }
  // magic rings: drawn up as far as the stitches in them allow
  const ringR = new Float32Array(P);
  for (let q = 0; q < m.legAt.length; q++) { const p = m.legAt[q]; if (m.ring[p]) ringR[p]++; }
  const reach = new Float32Array(P).fill(Infinity);
  for (let i = 0; i < n; i++) for (let q = m.legStart[i]; q < m.legStart[i + 1]; q++) {
    const p = m.legAt[q];
    if (!m.ring[p] || !ok[i] || !has(p) || m.kind[i] === DRAW.slst) continue;
    const d = Math.hypot(pos[3 * i] - pos[3 * p], pos[3 * i + 1] - pos[3 * p + 1], pos[3 * i + 2] - pos[3 * p + 2]);
    reach[p] = Math.min(reach[p], Math.max(0.42 * d, d - m.height[i]));
  }
  for (let p = 0; p < P; p++) if (m.ring[p]) {
    const want = Math.max(1.5 * m.r, (ringR[p] * 2.7 * m.r) / (2 * Math.PI));
    ringR[p] = Number.isFinite(reach[p]) ? Math.max(0.8 * m.r, Math.min(m.ringPadded[p] ? reach[p] : Math.max(want, reach[p] > want * 1.4 ? reach[p] : 0), reach[p])) : want;
  }
  // on a tip the ring is as wide as that, and does not float over stitches that go down all round it
  const onTip = new Map<number, readonly [number, number, number]>();
  if (tipR > 0) for (let p = 0; p < P; p++) if (m.ring[p] && has(p)) {
    let x = 0, y = 0, z = 0, k = 0;
    for (let i = 0; i < n; i++) for (let q = m.legStart[i]; q < m.legStart[i + 1]; q++) if (m.legAt[q] === p && ok[i]) {
      const u = pos[3 * i] - pos[3 * p], v = pos[3 * i + 1] - pos[3 * p + 1], w = pos[3 * i + 2] - pos[3 * p + 2], d = Math.hypot(u, v, w) || 1;
      x -= u / d; y -= v / d; z -= w / d; k++;
    }
    const all = Math.hypot(x, y, z);
    if (k > 2 && all > 0.5 * k) { onTip.set(p, [x / all, y / all, z / all]); ringR[p] = tipR + 0.4 * m.r; }
  }
  return { model: m, pos, tip, C, U, N, rad, gapPrev, gapNext, ok, ringR, onTip };
}
