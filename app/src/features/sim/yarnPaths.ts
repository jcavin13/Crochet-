// The yarn look, step 2: the path of the yarn through every stitch, as smooth strands.
// Pure (no three.js). Written from how the stitches are made (US names):
//  · every stitch ends in a loop that lies along the course: the V of two strands on top. The next
//    loop comes up through it, so a course reads as a chain of Vs from above;
//  · under it the hook went in below both strands of the V beneath, front to back: the loop pulled
//    through stands on the front as two strands, and the working yarn runs down and up the back;
//  · each yarn-over made before the hook went in lies round the post as one slanting wrap
//    (hdc, dc 1, tr 2, dtr 3 …); sc has none.
// Coordinates are local to the stitch: c along the course, u up the stitch, n out of its right side.
import { DRAW, type YarnFrames } from './yarnFrames';

/** Strands as runs of points: x, y, z, radius per point. */
export class Strands {
  pts = new Float32Array(4 * 4096);
  count = 0;
  /** first point of each strand; the last entry is the total */
  start: number[] = [0];
  node: number[] = [];
  /** 0 yarn, 1 cord, 2 ring (drawn plain, not twisted yarn), 3 a sewing thread */
  stuff: number[] = [];
  get strands() { return this.node.length; }
  put(x: number, y: number, z: number, r: number) {
    if (!Number.isFinite(x + y + z)) return;
    if (4 * this.count + 4 > this.pts.length) { const b = new Float32Array(this.pts.length * 2); b.set(this.pts); this.pts = b; }
    const o = 4 * this.count++;
    this.pts[o] = x; this.pts[o + 1] = y; this.pts[o + 2] = z; this.pts[o + 3] = r;
  }
  /** Close the strand being drawn (dropped when shorter than two points). */
  end(node: number, stuff = 0) {
    const s = this.start[this.start.length - 1];
    if (this.count - s < 2) { this.count = s; return; }
    this.start.push(this.count); this.node.push(node); this.stuff.push(stuff);
  }
}

/** Most points a single stitch may take in the full drawing (a tested bound). */
export const MAX_POINTS = 420;

const TILT = 0.3, CT = Math.cos(TILT), ST = Math.sin(TILT);

/** A cheap repeatable "random" in −1…1 per stitch: hand-made work is never quite even. */
export function wobble(i: number, k: number): number {
  const s = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return 2 * (s - Math.floor(s)) - 1;
}

/** Draws stitches of one placed piece into `out`. */
export class StitchPen {
  // the local axes of the point being drawn
  private B = [0, 0, 0]; private D = [0, 1, 0]; private c = [1, 0, 0]; private nn = [0, 0, 1]; private H = 1;
  private r = 1; private o = 0;
  // the course through a link: before, at, after
  private A = [0, 0, 0]; private M = [0, 0, 0]; private Z = [0, 0, 0]; private F = [0, 0, 0]; private G = [0, 0, 0];
  constructor(private f: YarnFrames, public out: Strands) {}

  /** A point of the stitch's body: c, n in mm; u in mm up from the base. */
  private p(c: number, u: number, n: number, rs = 1) {
    const { B, D, nn } = this, q = this.c;
    this.out.put(B[0] + D[0] * u + q[0] * c + nn[0] * n, B[1] + D[1] * u + q[1] * c + nn[1] * n, B[2] + D[2] * u + q[2] * c + nn[2] * n, this.r * rs);
  }
  /** A point of a link: t along the course (−1 the stitch before, 0 this one, 1 the next), up out of its face, side across it. */
  private l(t: number, up: number, side: number, rs = 1) {
    const { A, M, Z, F, G, r } = this;
    const E = t < 0 ? A : Z, a = Math.abs(t);
    this.out.put(M[0] + (E[0] - M[0]) * a + F[0] * up * r + G[0] * side * r, M[1] + (E[1] - M[1]) * a + F[1] * up * r + G[1] * side * r, M[2] + (E[2] - M[2]) * a + F[2] * up * r + G[2] * side * r, r * rs);
  }

  private setLink(i: number) {
    const { pos, C, U, N, gapPrev, gapNext, model: m } = this.f, o = 3 * i;
    const chain = m.kind[i] === DRAW.chain || m.kind[i] === DRAW.clones || m.kind[i] === DRAW.knot, w = m.width[i];
    const a = m.prev[i], b = m.next[i];
    const onA = a >= 0 && m.runsOn[a] === 1 && this.f.ok[a] === 1, onB = b >= 0 && m.runsOn[i] === 1 && this.f.ok[b] === 1;
    const sa = onA ? Math.min(1, (2.2 * w) / gapPrev[i]) : 0, sb = onB ? Math.min(1, (2.2 * w) / gapNext[i]) : 0;
    const tip = this.f.tip[i] * (this.f.tip[i] > 0 ? 0.9 : 1.1) * this.f.rad[i];
    for (let k = 0; k < 3; k++) {
      const t = pos[o + k];
      this.M[k] = t;
      // at the end of a course the loop has nothing to run on to: it turns back close by
      this.A[k] = sa ? t + (pos[3 * a + k] - t) * sa : t - C[o + k] * 0.75 * w;
      this.Z[k] = sb ? t + (pos[3 * b + k] - t) * sb : t + C[o + k] * 0.45 * w;
      // a chain shows its V on the right side; a stitch's V lies on top, leaning a little to the front
      this.F[k] = chain ? N[o + k] : U[o + k] * CT + N[o + k] * ST;
      this.G[k] = chain ? -U[o + k] : N[o + k] * CT - U[o + k] * ST;
      // pushed out of the way by a stitch hooked round this one's post
      const off = tip * N[o + k];
      this.M[k] += off; this.A[k] += off; this.Z[k] += off;
    }
    this.r = this.f.rad[i];
  }

  /** The top loop, from where it comes up through the loop before to where it goes back down. */
  private link(i: number, full: boolean) {
    const w1 = full ? 0.12 * wobble(i, 1) : 0, w2 = full ? 0.12 * wobble(i, 2) : 0;
    if (!full) {
      this.l(-0.5, -1.1, 0); this.l(0.02, 0.55, 1.2); this.l(0.7, -1, 0); this.l(0.02, 0.55, -1.2); this.l(-0.5, -1.1, 0);
      return;
    }
    this.l(-0.5, -1.15, 0.4);
    this.l(-0.27, 0.25, 0.98);
    this.l(0.12, 0.62 + w1, 1.3 + w2);
    this.l(0.5, 0.1, 1.12);
    this.l(0.73, -1.05, 0.42);
    this.l(0.73, -1.05, -0.42);
    this.l(0.5, 0.1, -1.12);
    this.l(0.12, 0.62 - w1, -1.3 + w2);
    this.l(-0.27, 0.25, -0.98);
    this.l(-0.5, -1.15, -0.4);
  }

  /** Where the yarn leaves stitch i (it goes on behind the loop to the next stitch). */
  private tail(i: number) {
    this.setLink(i);
    this.l(-0.5, -1.15, -0.4);
    const chain = this.f.model.kind[i] === DRAW.chain;
    this.l(0.05, -2.1, chain ? 0 : -1.1);
  }

  private lead(i: number) {
    const m = this.f.model;
    const a = m.prev[i];
    if (a >= 0 && this.f.ok[a] && this.f.gapPrev[i] < 4 * Math.max(m.width[i], m.width[a])) this.tail(a);
  }

  /** The base of leg q of stitch i (what it is worked into), and the axes of its body. false: not placed. */
  private setBody(i: number, q: number): boolean {
    const { pos, C, U, N, model: m, ringR } = this.f, o = 3 * i;
    this.r = this.f.rad[i]; this.o = o;
    const B = this.B;
    let known = false;
    if (q >= 0 && q < m.legStart[i + 1]) {
      const p = m.legAt[q];
      if (Number.isFinite(pos[3 * p])) {
        known = true;
        B[0] = pos[3 * p]; B[1] = pos[3 * p + 1]; B[2] = pos[3 * p + 2];
        if (m.between[i]) {
          let k = 0; B[0] = B[1] = B[2] = 0;
          for (let j = m.legStart[i]; j < m.legStart[i + 1]; j++) { const a = m.legAt[j]; if (!Number.isFinite(pos[3 * a])) continue; for (let d = 0; d < 3; d++) B[d] += pos[3 * a + d]; k++; }
          for (let d = 0; d < 3; d++) B[d] /= k;
        } else if (m.ring[p]) {
          const x = pos[o] - B[0], y = pos[o + 1] - B[1], z = pos[o + 2] - B[2], d = Math.hypot(x, y, z);
          if (d > 1e-6) { const s = ringR[p] / d; B[0] += x * s; B[1] += y * s; B[2] += z * s; }
        } else if (m.loop[i] >= 3 && p < m.n) {
          // front / back post: hooked round the post of the stitch below, half way down it
          let k = 0, x = 0, y = 0, z = 0;
          for (let j = m.legStart[p]; j < m.legStart[p + 1]; j++) { const a = m.legAt[j]; if (!Number.isFinite(pos[3 * a])) continue; x += pos[3 * a]; y += pos[3 * a + 1]; z += pos[3 * a + 2]; k++; }
          if (k) { B[0] += 0.55 * (x / k - B[0]); B[1] += 0.55 * (y / k - B[1]); B[2] += 0.55 * (z / k - B[2]); }
          else for (let d = 0; d < 3; d++) B[d] -= U[3 * p + d] * 0.5 * m.height[p];
        } else if (m.legShare[q] > 1 && !m.ring[p]) {
          const share = m.legShare[q], room = Math.min(1.75 * this.r * (share - 1), 0.75 * (p < m.n ? m.width[p] : m.width[i]) + 0.35 * this.r * share);
          const s = m.legSlot[q] * room * (share / Math.max(1, share - 1));
          B[0] += C[o] * s; B[1] += C[o + 1] * s; B[2] += C[o + 2] * s;
        }
      }
    }
    if (!known) for (let d = 0; d < 3; d++) B[d] = pos[o + d] - U[o + d] * m.height[i];
    const D = this.D;
    let h = 0;
    for (let d = 0; d < 3; d++) { D[d] = pos[o + d] - B[d]; h += D[d] * D[d]; }
    h = Math.sqrt(h);
    if (h > 0.6 * this.r) for (let d = 0; d < 3; d++) D[d] /= h; else for (let d = 0; d < 3; d++) D[d] = U[o + d];
    this.H = h;
    for (let d = 0; d < 3; d++) { this.c[d] = C[o + d]; this.nn[d] = N[o + d]; }
    // the sideways axis square to a leaning body
    const dot = D[0] * this.c[0] + D[1] * this.c[1] + D[2] * this.c[2];
    if (Math.abs(dot) < 0.8) { let k = 0; for (let d = 0; d < 3; d++) { this.c[d] -= dot * D[d]; k += this.c[d] ** 2; } k = Math.sqrt(k); for (let d = 0; d < 3; d++) this.c[d] /= k; }
    return known;
  }

  /**
   * One leg of a stitch: down the back, once round the post for every yarn-over, through the place
   * it is worked into, up the front, over and down again beside itself, and out at the back.
   * ct / cm: sideways offset at the top / half way; nm: how far it bows out half way.
   */
  private leg(i: number, k: number, full: boolean, ct = 0, cm = 0, nm = 0, spread = 0, turns = k) {
    const { r, H } = this, loop = this.f.model.loop[i];
    const post = loop === 3 ? 1 : loop === 4 ? -1 : 0;
    const j1 = full ? 0.12 * wobble(i, 3) : 0, j2 = full ? 0.1 * wobble(i, 4) : 0;
    const f = (u: number) => Math.max(0, Math.min(1, u / Math.max(H, 1e-6)));
    const cross = this.f.model.cross[i], cord = post > 0 ? 1.2 : 1;
    // a post stitch leaves the post it is hooked round, passes in front of (or behind) the loops
    // on top of the round below and comes back to its own top; a crossing one goes over or under
    const high = post > 0 ? (cross > 0 ? 5 : cross < 0 ? 1.2 : 3) : cross ? 2.2 + 1.2 * cross : 2.2;
    const at = (c: number, u: number, n: number, rs = 1) => {
      const g = f(u), bow = Math.sin(Math.PI * g);
      const off = post ? post * r * (0.4 + high * Math.sin(Math.PI * Math.pow(g, cross ? 0.9 : 0.66))) : 0;
      this.p(c + ct * g + cm * bow, u, n + nm * bow + off, rs * cord);
    };
    // how far in front and behind the work it stands where it goes through
    const nf = (loop === 2 ? 0.15 : 2.0) * r, nb = (loop === 1 ? -0.1 : -1.65) * r;
    const top = Math.max(0.35 * H, H - 1.5 * r);
    const wide = spread || (k === 0 ? Math.min(1.9 * r, 0.3 * this.f.model.width[i]) : 0.85 * r);
    const front = k === 0 ? 1.25 * r : 0.5 * r;
    const through = (dir: 1 | -1) => {
      // dir 1: from the back to the front on the −c side; −1: from the front to the back on the +c side
      const s = -dir;
      if (post) {
        const side = [[s * 1.9 * r, 0.1 * r, -0.9 * post * r], [s * 1.55 * r, -0.35 * r, -3.6 * post * r], [s * 0.3 * r, -0.45 * r, -4.1 * post * r]];
        if (dir === 1) side.reverse();
        for (const q of side) at(q[0], q[1], q[2]);
        return;
      }
      if (dir === 1) { at(-0.55 * r, -0.4 * r, nb); at(-0.6 * r, -2.0 * r, 0.1 * (nf + nb)); at(-0.8 * r, -0.5 * r, nf); }
      else { at(0.8 * r, -0.5 * r, nf); at(0.6 * r, -2.0 * r, 0.1 * (nf + nb)); at(0.55 * r, -0.4 * r, nb); }
    };
    if (!full) {
      at(-0.8 * r, -1.6 * r, 0.6 * nf); at(-wide, 0.5 * H, front * 1.1); at(0, Math.max(0.5 * r, H - 0.9 * r), 0.3 * r); at(wide, 0.5 * H, front * 1.1); at(0.8 * r, -1.6 * r, 0.6 * nf);
      this.out.end(i);
      for (let j = 1; j <= turns; j++) {
        const u = this.wrapAt(j, k, H);
        at(0, u + 1.5 * r, -1.5 * r); at(-1.75 * r, u + 0.9 * r, 0); at(0, u, 1.75 * r); at(1.75 * r, u - 0.9 * r, 0); at(0, u - 1.5 * r, -1.5 * r);
        this.out.end(i);
      }
      if (k === 0) { const a = 0.27 * this.f.model.width[i]; at(-a, 0.65 * H, -1.2 * r); at(0, -r, 0.8 * nb); at(a, 0.65 * H, -1.2 * r); } else { at(0, -r, 0.8 * nb); at(0.1 * r, 0.7 * H, -1.25 * r); }
      this.out.end(i);
      return;
    }
    // behind an sc the yarn comes in slanting from the stitch before and leaves slanting to the next
    const aside = 0.27 * this.f.model.width[i];
    if (turns === 0) at(-aside, 0.55 * H, -1.3 * r);
    for (let j = turns; j >= 1; j--) {
      const u = this.wrapAt(j, k, H);
      // slanting across the front from high on the side it came from to low on the other
      const a = 1.5 * r, b = 1.5 * r, s = Math.min(1.75 * r, (0.4 * H) / Math.max(1, k));
      at(0.35 * r, u + 1.1 * s, -b);
      at(-0.75 * a, u + 0.98 * s + j1 * r, -0.6 * b);
      at(-0.98 * a, u + 0.66 * s, 0.6 * b);
      at(0, u + j2 * r, 1.12 * b);
      at(0.98 * a, u - 0.66 * s, 0.6 * b);
      at(0.75 * a, u - 0.98 * s + j1 * r, -0.6 * b);
    }
    through(1);
    if (k === 0) {
      at(-wide, 0.52 * H, front + j1 * r); at(-0.72 * wide, top, 0.55 * r);
      at(0, H - 0.7 * r, 0.2 * r);
      at(0.72 * wide, top, 0.55 * r); at(wide, 0.52 * H, front - j1 * r);
    } else {
      at(-0.8 * r + j1 * r, 0.3 * H, front); at(-0.7 * r, 0.62 * H, front); at(-1.0 * r, top, 0.4 * r);
      at(0, H - 0.6 * r, 0.1 * r);
      at(1.0 * r, top, 0.4 * r); at(0.75 * r, 0.62 * H, front); at(0.8 * r + j1 * r, 0.3 * H, front);
    }
    through(-1);
    at(k === 0 ? aside : 0.15 * r, 0.5 * H, -1.2 * r);
    at(-0.1 * r, top, -1.0 * r);
  }

  /** Height of wrap j of k (1 the lowest). */
  private wrapAt(j: number, k: number, H: number): number {
    const r = this.r, lo = 1.4 * r, hi = H - 2.4 * r;
    if (hi <= lo) return 0.45 * H;
    // hdc and dc have one: the hdc's sits high, because nothing is drawn through above it
    return k === 1 ? lo + (hi - lo) * 0.5 : lo + (hi - lo) * ((j - 0.5) / k) * 0.94;
  }

  /** The yarn a stitch has to spare when it is drawn shorter than it is: how far it bows out. */
  private spare(i: number): number {
    const h = this.f.model.height[i], d = Math.min(this.H, h);
    return Math.sqrt(Math.max(0, (3 * d * (h - d)) / 8));
  }

  draw(i: number, full: boolean) {
    const f = this.f, m = f.model;
    if (i < 0 || i >= m.n || !f.ok[i]) return;
    const k = m.kind[i], out = this.out, q0 = m.legStart[i], legs = m.legStart[i + 1] - q0;
    const finish = () => { this.setLink(i); this.link(i, full); out.end(i); };
    switch (k) {
      case DRAW.chain: {
        if (full) this.lead(i);
        finish();
        return;
      }
      case DRAW.drop:
      case DRAW.slst: {
        if (full) this.lead(i);
        const known = legs > 0 && this.setBody(i, q0);
        if (known) {
          const r = this.r;
          if (full) this.p(-0.3 * r, 0.2 * r, -1.6 * r);
          this.p(-0.3 * r, -1.9 * r, 0); this.p(0, -0.2 * r, 1.9 * r);
          if (this.H > 2.5 * r) this.p(0.1 * r, 0.6 * this.H, 0.9 * r);
          if (!full) out.end(i);
        }
        if (k === DRAW.drop) { this.p(0, this.H, 0); out.end(i); return; }
        finish();
        return;
      }
      case DRAW.picot: this.picot(i, full); return;
      case DRAW.sewn: this.sewn(i); return;
      case DRAW.knot: this.knot(i, full); return;
      case DRAW.clones: this.clones(i, full); return;
      default:
    }
    if (full) { this.lead(i); if (k === DRAW.popcorn || k === DRAW.puff || (k === DRAW.cluster && this.isBobble(i))) out.end(i); }
    const wraps = m.wraps[i];
    if (k === DRAW.puff) { this.setBody(i, q0); this.puff(i, full); finish(); return; }
    if (k === DRAW.roll) { this.setBody(i, q0); this.roll(i, full); if (!full) out.end(i); finish(); return; }
    if (k === DRAW.popcorn) { this.setBody(i, q0); this.popcorn(i, full); finish(); return; }
    if (k === DRAW.cluster) {
      const c = m.count[i];
      if (this.isBobble(i)) { this.setBody(i, q0); this.bobble(i, full); finish(); return; }
      for (let j = 0; j < c; j++) {
        // legs of a cluster worked in several places keep their own; in one place they fan out
        this.setBody(i, q0 + (legs > 1 ? Math.min(legs - 1, Math.floor((j * legs) / c)) : 0));
        const r = this.r, t = c > 1 ? (2 * j) / (c - 1) - 1 : 0;
        // flat: a small swell only, the middle legs a little in front of the outer ones
        const amp = Math.min(0.16 * m.height[i], this.spare(i)) + 0.7 * r * (1 - Math.abs(t));
        this.leg(i, Math.max(1, wraps), full, t * Math.min(0.12 * m.width[i], 0.5 * r), t * 0.5 * c * r, m.face[i] * amp);
        if (full) out.end(i);
      }
      this.setBody(i, q0);
      if (full) this.collar(i, m.face[i], 1.7);
      finish();
      return;
    }
    if (k === DRAW.crab) { this.setBody(i, q0); this.crab(i, full); return; }
    const own = m.between[i] ? 1 : Math.max(1, legs);
    // a bulge beside it pushes it aside
    const push = 1.4 * this.f.rad[i] * ((m.prev[i] >= 0 && m.runsOn[m.prev[i]] && this.bulges(m.prev[i]) ? 1 : 0) - (m.next[i] >= 0 && m.runsOn[i] && this.bulges(m.next[i]) ? 1 : 0));
    for (let j = 0; j < own; j++) {
      this.setBody(i, legs ? q0 + j : -1);
      const t = own > 1 ? (2 * j) / (own - 1) - 1 : 0;
      const bow = this.H < 0.8 * m.height[i] ? Math.min(0.22 * m.height[i], this.spare(i)) : 0;
      this.leg(i, wraps, full, t * 0.75 * this.r * Math.min(3, own - 1), push, bow, own > 1 && !wraps ? 0.8 * this.r : 0);
    }
    finish();
  }

  /** A cluster of four or more legs, all in one place: too many to lie flat. */
  private isBobble(i: number): boolean {
    const m = this.f.model;
    if (m.kind[i] !== DRAW.cluster || m.count[i] < 4) return false;
    for (let q = m.legStart[i] + 1; q < m.legStart[i + 1]; q++) if (m.legAt[q] !== m.legAt[m.legStart[i]]) return false;
    return true;
  }
  private bulges(i: number): boolean {
    const k = this.f.model.kind[i];
    return k === DRAW.popcorn || k === DRAW.puff || this.isBobble(i);
  }

  /**
   * One post of a bulge as two strands with their wraps, running up the outside of a dome.
   * a: the way it faces (0 straight out, ± to the sides); at(t): its distance along c and n and its
   * height there; dir: the side the dome stands out on.
   */
  private rib(i: number, a: number, dir: number, full: boolean, thick: number, half: number, wraps: number, at: (t: number) => readonly [number, number, number], steps: number) {
    const r = this.r, co = Math.cos(a), sn = Math.sin(a);
    // e: across the leg, o: off the dome
    const put = (t: number, e: number, o: number, rs: number) => { const [c, n, u] = at(t); this.p(c + e * co + o * sn, u, dir * (n - e * sn + o * co), rs); };
    if (!full) { for (let j = 0; j <= steps; j++) put(j / steps, 0, 0, Math.min(1.25, thick * 1.45)); this.out.end(i); return; }
    // the two strands lean over each other as they go up
    for (let j = 0; j <= steps; j++) { const t = j / steps; put(t, -half * (1 - 0.35 * t), 0.25 * r * t, thick); }
    for (let j = steps; j >= 0; j--) { const t = j / steps; put(t, half * (1 - 0.35 * t), 0.25 * r * (1 - t), thick); }
    this.out.end(i);
    for (let w = 0; w < wraps; w++) {
      const t = 0.36 + (0.34 * (w + 0.5)) / wraps + 0.05 * wobble(i, 40 + w + 7 * Math.round(a * 9)), d = 0.09;
      put(t + d, -1.6 * half, -0.5 * r, thick); put(t + 0.6 * d, -1.3 * half, 0.9 * r, 1.12 * thick); put(t, 0, 1.5 * r, 1.12 * thick);
      put(t - 0.6 * d, 1.15 * half, 0.9 * r, 1.12 * thick); put(t - d, 1.5 * half, -0.7 * r, thick);
      this.out.end(i);
    }
  }

  /** Distance from the middle of a bulge to the next one on either side, a few stitches away at most; else Infinity. */
  private room(i: number): number {
    const { pos, model: m } = this.f, mid = (j: number, k: number) => { const a = m.legAt[m.legStart[j]], v = m.legStart[j] < m.legStart[j + 1] ? pos[3 * a + k] : NaN; return Number.isFinite(v) ? 0.65 * pos[3 * j + k] + 0.35 * v : pos[3 * j + k]; };
    let best = Infinity;
    for (const way of [m.prev, m.next]) {
      let j = way[i];
      for (let e = 0; e < 4 && j >= 0 && this.f.ok[j] && m.round[j] === m.round[i]; e++, j = way[j]) if (this.bulges(j)) { best = Math.min(best, Math.hypot(mid(j, 0) - mid(i, 0), mid(j, 1) - mid(i, 1), mid(j, 2) - mid(i, 2))); break; }
    }
    return best;
  }

  /** The ball a bulge fills: half its width, half its height and how far it stands out, and its middle up the stitch. */
  private ball(i: number, plump: number): { wide: number; tall: number; out: number; mid: number } {
    const m = this.f.model, r = this.r, H = this.H, h = m.height[i];
    // taller than the row it stands in, it swells over the edges of the rows above and below
    const tall = Math.max(2 * r, Math.min(Math.max(0.5 * H + 0.7 * r, 0.45 * h), 0.5 * H + 1.6 * r));
    // two side by side press each other narrow
    const gap = this.room(i);
    const wide = Math.max(1.5 * r, Math.min(0.92 * plump * tall, 0.62 * m.width[i] + 2.2 * r, 0.5 * gap - 0.55 * r));
    return { wide, tall, out: Math.max(1.3 * wide, 0.5 * this.spare(i) + 1.15 * wide), mid: 0.5 * H };
  }

  /**
   * A bobble: unfinished tall stitches in one place, drawn together by one loop. They fan out from
   * a narrow foot, swell towards the viewer, lie unevenly over each other and close in a small neck.
   */
  private bobble(i: number, full: boolean) {
    const m = this.f.model, r = this.r, dir = m.face[i], c = Math.min(12, m.count[i]), { wide, tall, out, mid } = this.ball(i, 1);
    const half = Math.max(0.4 * r, Math.min(0.75 * r, (0.86 * wide) / c)), thick = Math.min(1, Math.max(0.5, half / r + 0.1));
    for (let j = 0; j < c; j++) {
      // every other leg lies further out, over its neighbours' edges
      const w = full ? wobble(i, 11 + j) : 0, v = full ? wobble(i, 23 + j) : 0;
      const a = (c > 1 ? (j / (c - 1) - 0.5) * 2.5 : 0) + 0.12 * w, over = (j % 2 ? 0.75 : 0) * r, fat = 1 + 0.08 * v;
      const sn = Math.sin(a), co = Math.cos(a), lean = 0.4 * r * v;
      this.rib(i, a, dir, full, thick, half, 1, (t) => {
        const p = (t - 0.5) * 3.3, g = Math.max(0.14, Math.cos(p)) * fat;
        return [sn * wide * g + lean * Math.cos(p), co * (out * g + over * Math.cos(p)) + 0.4 * r, mid + tall * Math.sin(p)];
      }, full ? 5 : 4);
    }
    this.behind(i, dir);
    if (full) this.collar(i, dir, 1.5);
  }

  /** The back of a bulge, flat against the work. */
  private behind(i: number, dir: number, wide = 1, rs = 1) {
    const r = this.r, H = this.H;
    for (const s of [-1, 1]) { this.p(s * 0.5 * r, -1.6 * r, 0); this.p(s * wide * r, 0.5 * H, -dir * 0.5 * r, rs); this.p(s * 0.5 * r, H - r, 0); this.out.end(i); }
  }

  /**
   * A popcorn: complete stitches in one place, the first and the last caught together. They stand
   * in a cup that opens upwards, with the Vs of their own tops along its rim.
   */
  private popcorn(i: number, full: boolean) {
    const m = this.f.model, r = this.r, dir = m.face[i], c = Math.min(12, m.count[i]), { wide, tall, out, mid } = this.ball(i, 1.08);
    const half = Math.max(0.5 * r, Math.min(0.8 * r, (1.2 * wide) / c)), thick = Math.min(1, Math.max(0.58, (1.2 * half) / r));
    const span = 2.8, foot = -1.65, edge = 0.5;   // how far round the ball the posts reach: from under it to its shoulder
    for (let j = 0; j < c; j++) {
      const w = full ? wobble(i, 11 + j) : 0, a = (c > 1 ? (j / (c - 1) - 0.5) * span : 0) + 0.06 * w, sn = Math.sin(a), co = Math.cos(a);
      this.rib(i, a, dir, full, thick, half, 1, (t) => {
        const p = foot + (edge - foot) * t, g = Math.max(0.16, Math.cos(p));
        return [sn * wide * g, co * out * g + 0.3 * r, mid + tall * Math.sin(p)];
      }, full ? 4 : 3);
    }
    // the rim: one leaning loop on top of every stitch, each running into the next, as on any edge
    const lip = Math.cos(edge), at = (a: number, q: number, up: number, rs: number) => this.p(Math.sin(a) * wide * lip * q, mid + tall * Math.sin(edge) + up * r, dir * (Math.cos(a) * out * lip * q + 0.3 * r), rs);
    if (full) for (const s of [-1, 1]) {
      for (let e = 0; e <= 3 * c; e++) {
        const k = e % 3 === 0;   // where one loop goes down into the next
        at((e / (3 * c) - 0.5) * (span + 0.6), 1 + s * (k ? 0.35 : 0.95) * (r / wide), (k ? 0 : 0.75) - (s > 0 ? 0.55 : 0), 0.9);
      }
      this.out.end(i);
    } else { for (let e = 0; e <= 5; e++) at((e / 5 - 0.5) * span, 1, 0.5, 1.25); this.out.end(i); }
    // the loop that pulls the first and the last stitch together, behind the cup
    this.p(-0.8 * wide, mid + 0.6 * tall, dir * 0.3 * r); this.p(0, this.H - 0.4 * r, dir * 0.9 * r); this.p(0.8 * wide, mid + 0.6 * tall, dir * 0.3 * r);
    this.out.end(i);
    this.behind(i, dir, 1.15, 1.28);
  }

  /** The loop that closes a cluster: once round its neck, under its top. */
  private collar(i: number, dir: number, wide: number) {
    const r = this.r, u = this.H - 0.9 * r, a = wide * r;
    for (let j = 0; j <= 6; j++) { const t = ((j - 0.5) / 5) * Math.PI; this.p(-a * Math.cos(t), u + 0.35 * r * Math.cos(t), dir * (0.4 * r + 1.35 * r * Math.sin(t)), 0.9); }
    this.out.end(i);
  }

  /** A puff: long loops drawn up side by side and closed at the top; plump and smooth, no wraps. */
  private puff(i: number, full: boolean) {
    const m = this.f.model, r = this.r, dir = m.face[i], s = 2 * Math.min(12, m.count[i]), { wide, tall, out, mid } = this.ball(i, 0.72), steps = full ? 6 : 3;
    const thick = Math.min(1.25, Math.max(0.7, (2.5 * wide) / (s * r)));
    for (let j = 0; j < s; j++) {
      const a = ((j + 0.5) / s - 0.5) * 3 + (full ? 0.07 * wobble(i, 11 + j) : 0), sn = Math.sin(a), co = Math.cos(a), fat = full ? 1 + 0.06 * wobble(i, 31 + j) : 1;
      for (let e = 0; e <= steps; e++) {
        const t = (j % 2 ? steps - e : e) / steps, p = (t - 0.5) * 3.1, g = Math.max(0.24, Math.cos(p)) * fat;
        this.p(sn * wide * g + 0.5 * r * (t - 0.5), mid + tall * Math.sin(p), dir * (co * out * g + 0.3 * r), thick * (0.8 + 0.22 * g));
      }
      if (j % 2) this.out.end(i);
    }
    if (full) this.collar(i, dir, 1.45);
  }

  /** A roll (bullion): turn upon turn of yarn round its own core. */
  private roll(i: number, full: boolean) {
    const m = this.f.model, r = this.r, H = this.H;
    const turns = Math.max(3, Math.min(m.count[i], Math.floor((H - r) / (1.55 * r)), 16));
    const per = full ? 7 : 4, bow = this.spare(i);
    this.p(0, -1.8 * r, 0);
    for (let j = 0; j <= turns * per; j++) {
      const t = j / (turns * per), a = (2 * Math.PI * j) / per, g = 0.25 * r + t * (H - 1.6 * r);
      this.p(1.75 * r * Math.sin(a), g, 1.75 * r * Math.cos(a) + bow * Math.sin(Math.PI * t));
    }
  }

  /** Crab stitch: a short post and a top twisted over itself, a corded knob to each stitch. */
  private crab(i: number, full: boolean) {
    const r = this.r;
    this.p(-0.4 * r, -0.3 * r, -1.7 * r); this.p(-0.3 * r, -2 * r, 0); this.p(-0.3 * r, 0, 1.9 * r); this.p(-0.6 * r, 0.7 * this.H, 1.4 * r);
    if (!full) this.out.end(i);
    this.setLink(i);
    const steps = full ? 14 : 6;
    for (let j = 0; j <= steps; j++) {
      const t = j / steps, a = t * 2 * Math.PI * 1.5;
      this.l(-0.55 + 1.15 * t, 1.25 * Math.cos(a) - 0.2, 1.35 * Math.sin(a));
    }
    this.out.end(i);
    this.l(-0.6, -0.3, 0.2); this.l(0, 0.1, -0.2); this.l(0.6, -0.3, 0.2);
    this.out.end(i);
  }

  /** A picot: its chains as a small ring of links standing on the stitch it is made on. */
  private picot(i: number, full: boolean) {
    const { pos, U, N, C, model: m } = this.f, b = m.prev[i], o = 3 * i;
    if (b < 0 || !this.f.ok[b]) return;
    const q = 3 * b, links = Math.min(12, m.count[i]);
    const per = links * m.width[i] * 1.15 + 2 * m.r;
    let ux = pos[o] - pos[q], uy = pos[o + 1] - pos[q + 1], uz = pos[o + 2] - pos[q + 2], d = Math.hypot(ux, uy, uz);
    if (d < 0.25 * per) { ux = U[q]; uy = U[q + 1]; uz = U[q + 2]; d = 0; } else { ux /= d; uy /= d; uz /= d; }
    let nx = N[q], ny = N[q + 1], nz = N[q + 2];
    let vx = ny * uz - nz * uy, vy = nz * ux - nx * uz, vz = nx * uy - ny * ux;
    let vm = Math.hypot(vx, vy, vz);
    if (vm < 0.2) { vx = C[q]; vy = C[q + 1]; vz = C[q + 2]; const e = vx * ux + vy * uy + vz * uz; vx -= e * ux; vy -= e * uy; vz -= e * uz; vm = Math.hypot(vx, vy, vz) || 1; }
    vx /= vm; vy /= vm; vz /= vm;
    nx = uy * vz - uz * vy; ny = uz * vx - ux * vz; nz = ux * vy - uy * vx;
    const L = Math.max(2.6 * m.r, d > 0 ? Math.min(d, 0.46 * per) : 0.38 * per), W = Math.max(3.4 * m.r, (2 * per) / Math.PI - L);
    const spot = (t: number, to: number[]) => {
      const th = 2 * Math.PI * Math.max(-0.08, Math.min(1.08, t)), s = (L * (1 - Math.cos(th))) / 2, w = (W / 2) * Math.sin(th) * Math.sqrt(Math.max(0.12, (1 - Math.cos(th)) / 2));
      to[0] = pos[q] + ux * s + vx * w; to[1] = pos[q + 1] + uy * s + vy * w; to[2] = pos[q + 2] + uz * s + vz * w;
    };
    this.r = Math.min(m.r, (0.36 * per) / links);
    for (let k = 0; k < links; k++) {
      spot((k - 0.5) / links, this.A); spot((k + 0.5) / links, this.M); spot((k + 1.5) / links, this.Z);
      let tx = this.Z[0] - this.A[0], ty = this.Z[1] - this.A[1], tz = this.Z[2] - this.A[2];
      const tm = Math.hypot(tx, ty, tz) || 1; tx /= tm; ty /= tm; tz /= tm;
      this.F = [nx, ny, nz]; this.G = [ty * nz - tz * ny, tz * nx - tx * nz, tx * ny - ty * nx];
      this.link(i, full);
      if (!full) this.out.end(i);
    }
    if (full) this.out.end(i);
  }

  /** A sewn stitch: the thread over the edge from one piece to the other. */
  private sewn(i: number) {
    const { pos, N, C, model: m } = this.f, q = m.legStart[i], o = 3 * i;
    const a = m.legAt[q], b = m.legAt[Math.min(q + 1, m.legStart[i + 1] - 1)];
    if (a === undefined || b === undefined || !Number.isFinite(pos[3 * a]) || !Number.isFinite(pos[3 * b])) return;
    const r = 0.62 * m.r, R = m.r;
    const at = (p: number, n: number, c: number) => this.out.put(pos[3 * p] + N[o] * n + C[o] * c, pos[3 * p + 1] + N[o + 1] * n + C[o + 1] * c, pos[3 * p + 2] + N[o + 2] * n + C[o + 2] * c, r);
    at(a, -1.4 * R, 0); at(a, 0.6 * R, 0);
    this.out.put((pos[3 * a] + pos[3 * b]) / 2 + N[o] * 2.3 * R, (pos[3 * a + 1] + pos[3 * b + 1]) / 2 + N[o + 1] * 2.3 * R, (pos[3 * a + 2] + pos[3 * b + 2]) / 2 + N[o + 2] * 2.3 * R, r);
    at(b, 0.6 * R, 0.3 * R); at(b, -1.4 * R, 0.4 * R);
    const nx = m.next[i];
    if (nx >= 0 && m.kind[nx] === DRAW.sewn && m.legStart[nx] < m.legStart[nx + 1]) at(m.legAt[m.legStart[nx]], -1.6 * R, 0);
    this.out.end(i, 3);
  }

  /** A knot stitch (Solomon's knot): a long loose loop, its back strand, and a small knot that locks it. */
  private knot(i: number, full: boolean) {
    this.setLink(i);
    const m = this.f.model, a = m.prev[i];
    if (a >= 0 && this.f.ok[a]) {
      const { pos } = this.f;
      for (let k = 0; k < 3; k++) this.A[k] = pos[3 * a + k];
      this.l(-1, 0, 0.3); this.l(-0.7, 0.4, 1.5); this.l(-0.3, 0.4, 1.6); this.l(-0.02, 0.6, 0.6); this.l(-0.04, 0, -0.6);
      this.l(-0.3, 0.3, -1.6); this.l(-0.7, 0.2, -1.4); this.l(-1, -0.4, -0.3); this.l(-0.6, -0.9, 0.1); this.l(-0.25, -0.9, 0.2); this.l(0, -0.8, 0);
      this.out.end(i);
    }
    this.setLink(i);
    const steps = full ? 12 : 6, w = 1.4 * this.r / Math.max(1e-6, this.f.model.width[i]);
    for (let j = 0; j <= steps; j++) { const t = j / steps, a2 = t * 4 * Math.PI; this.l(w * (t * 2 - 1), 1.5 * Math.cos(a2), 1.5 * Math.sin(a2)); }
    this.out.end(i);
  }

  /** A Clones knot: many turns round a drawn-out chain, pulled up into a raised ring-shaped knob. */
  private clones(i: number, full: boolean) {
    if (full) { this.lead(i); this.out.end(i); }
    const { pos, C, U, N } = this.f, o = 3 * i, r = this.f.rad[i], turns = Math.max(6, Math.min(18, this.f.model.count[i]));
    const per = full ? 6 : 4, big = 1.9 * r, small = 1.55 * r;
    for (let j = 0; j <= turns * per; j++) {
      const t = j / (turns * per), a = 0.4 + t * 5.5, b = (2 * Math.PI * j) / per;
      const q = big + small * Math.cos(b), c = q * Math.sin(a), u = -q * Math.cos(a), n = small * Math.sin(b) + 0.6 * r;
      this.out.put(pos[o] + C[o] * c + U[o] * u + N[o] * n, pos[o + 1] + C[o + 1] * c + U[o + 1] * u + N[o + 1] * n, pos[o + 2] + C[o + 2] * c + U[o + 2] * u + N[o + 2] * n, r);
    }
    this.out.end(i);
  }
}

/** Magic rings, and cords or rings the stitches are worked over. */
export function drawRings(f: YarnFrames, out: Strands) {
  const m = f.model, { pos, C, N } = f;
  for (let p = m.n; p < m.nParticles; p++) {
    if (!m.ring[p] || !Number.isFinite(pos[3 * p]) || !(f.ringR[p] > 0)) continue;
    // its plane: across the average right side of the stitches in it
    let x = 0, y = 0, z = 0, first = -1;
    const o = 3 * p;
    for (let i = 0; i < m.n; i++) {
      if (!f.ok[i]) continue;
      for (let q = m.legStart[i]; q < m.legStart[i + 1]; q++) if (m.legAt[q] === p) { if (first < 0) first = i; x += N[3 * i]; y += N[3 * i + 1]; z += N[3 * i + 2]; }
    }
    if (first < 0) continue;
    const e = Math.hypot(x, y, z) || 1; x /= e; y /= e; z /= e;
    let ax = pos[3 * first] - pos[o], ay = pos[3 * first + 1] - pos[o + 1], az = pos[3 * first + 2] - pos[o + 2];
    const d = ax * x + ay * y + az * z; ax -= d * x; ay -= d * y; az -= d * z;
    const am = Math.hypot(ax, ay, az);
    if (!(am > 1e-6)) continue;
    ax /= am; ay /= am; az /= am;
    const bx = y * az - z * ay, by = z * ax - x * az, bz = x * ay - y * ax;
    const R = f.ringR[p], pad = m.ringPadded[p] > 0, turns = pad ? 1 : 1.12, S = pad ? 24 : 16;
    for (let j = 0; j <= S; j++) {
      const t = (2 * Math.PI * turns * j) / S, c = Math.cos(t) * R, s = Math.sin(t) * R, lift = pad ? 0 : (j / S - 0.5) * 0.8 * m.r;
      out.put(pos[o] + ax * c + bx * s + x * lift, pos[o + 1] + ay * c + by * s + y * lift, pos[o + 2] + az * c + bz * s + z * lift, pad ? 1.45 * m.r : 0.9 * m.r);
    }
    out.end(first, m.ringPadded[p]);
  }
  for (const v of m.over) {
    const P: number[] = [];
    for (const i of v.nodes) {
      const q = m.legStart[i];
      if (!f.ok[i] || q >= m.legStart[i + 1]) continue;
      const a = 3 * m.legAt[q], o = 3 * i;
      const x = pos[o] - pos[a], y = pos[o + 1] - pos[a + 1], z = pos[o + 2] - pos[a + 2], d = Math.hypot(x, y, z);
      if (!Number.isFinite(d) || d < 1e-6 || m.ring[m.legAt[q]]) continue;
      const s = Math.min(0.45, (1.2 * m.r) / d), last = P.length - 3;
      const X = [pos[a] + x * s, pos[a + 1] + y * s, pos[a + 2] + z * s];
      if (last >= 0 && Math.hypot(X[0] - P[last], X[1] - P[last + 1], X[2] - P[last + 2]) < 1.2 * m.r) continue;
      P.push(...X);
    }
    if (P.length < 6) continue;
    const thick = v.kind === 'cord' ? 1.15 * m.r : 1.3 * m.r;
    const i0 = v.nodes[0], i1 = v.nodes[v.nodes.length - 1];
    if (!v.closed) out.put(P[0] - C[3 * i0] * 2 * m.width[i0], P[1] - C[3 * i0 + 1] * 2 * m.width[i0], P[2] - C[3 * i0 + 2] * 2 * m.width[i0], thick);
    for (let q = 0; q < P.length; q += 3) out.put(P[q], P[q + 1], P[q + 2], thick);
    if (v.closed) out.put(P[0], P[1], P[2], thick);
    else { const e = P.length - 3; out.put(P[e] + C[3 * i1] * 2 * m.width[i1], P[e + 1] + C[3 * i1 + 1] * 2 * m.width[i1], P[e + 2] + C[3 * i1 + 2] * 2 * m.width[i1], thick); }
    out.end(i0, v.kind === 'cord' ? 1 : 2);
  }
}

/** Numbers per point of a finished strand: position, radius; side vector, length so far; tangent, 0. */
export const STRIDE = 12;

export interface Tubes {
  /** STRIDE numbers per point */
  data: Float32Array;
  points: number;
  /** per point: the node it belongs to; the last point of a strand is negative (−1 − node): no segment starts there */
  node: Int32Array;
  stuff: Uint8Array;
}

/**
 * Smooth the strands: a unit tangent at every point and a side vector carried along without
 * twisting, so the tube drawn from them has no pinches and its twist runs on evenly.
 */
export function finishStrands(s: Strands): Tubes {
  const n = s.count, data = new Float32Array(STRIDE * n), node = new Int32Array(n), stuff = new Uint8Array(n), P = s.pts;
  for (let k = 0; k < s.strands; k++) {
    const a = s.start[k], b = s.start[k + 1] - 1;
    const closed = b - a > 3 && Math.hypot(P[4 * a] - P[4 * b], P[4 * a + 1] - P[4 * b + 1], P[4 * a + 2] - P[4 * b + 2]) < 1e-6;
    let nx = 0, ny = 0, nz = 0, run = 0;
    for (let q = a; q <= b; q++) {
      const o = STRIDE * q, h = 4 * q;
      const i = q > a ? q - 1 : closed ? b - 1 : q, j = q < b ? q + 1 : closed ? a + 1 : q;
      // tangent weighted by the shorter side, so a short step next to a long one does not overshoot
      const ax = P[h] - P[4 * i], ay = P[h + 1] - P[4 * i + 1], az = P[h + 2] - P[4 * i + 2];
      const bx = P[4 * j] - P[h], by = P[4 * j + 1] - P[h + 1], bz = P[4 * j + 2] - P[h + 2];
      const la = Math.hypot(ax, ay, az), lb = Math.hypot(bx, by, bz);
      const wa = la > 1e-9 ? 1 / la : 0, wb = lb > 1e-9 ? 1 / lb : 0;
      const fa = Math.sqrt(wa), fb = Math.sqrt(wb);
      let tx = ax * wa * fa + bx * wb * fb, ty = ay * wa * fa + by * wb * fb, tz = az * wa * fa + bz * wb * fb;
      let tm = Math.hypot(tx, ty, tz);
      if (!(tm > 1e-9)) { tx = 0; ty = 1; tz = 0; tm = 1; }
      tx /= tm; ty /= tm; tz /= tm;
      if (q === a) { if (Math.abs(ty) < 0.9) { nx = tz; ny = 0; nz = -tx; } else { nx = 0; ny = -tz; nz = ty; } } else run += la;
      const d = nx * tx + ny * ty + nz * tz;
      nx -= d * tx; ny -= d * ty; nz -= d * tz;
      let m = Math.hypot(nx, ny, nz);
      if (!(m > 1e-6)) { if (Math.abs(ty) < 0.9) { nx = tz; ny = 0; nz = -tx; } else { nx = 0; ny = -tz; nz = ty; } m = Math.hypot(nx, ny, nz); }
      nx /= m; ny /= m; nz /= m;
      data[o] = P[h]; data[o + 1] = P[h + 1]; data[o + 2] = P[h + 2]; data[o + 3] = P[h + 3];
      data[o + 4] = nx; data[o + 5] = ny; data[o + 6] = nz; data[o + 7] = run / P[h + 3];
      data[o + 8] = tx; data[o + 9] = ty; data[o + 10] = tz;
      node[q] = q === b ? -1 - s.node[k] : s.node[k];
      stuff[q] = s.stuff[k];
    }
  }
  return { data, points: n, node, stuff };
}

/** Groups of stitches that lie together, about `size` each, for culling and for detail by distance. */
export function groupNodes(f: YarnFrames, size = 420, most = 40): number[][] {
  const all: number[] = [];
  for (let i = 0; i < f.model.n; i++) if (f.ok[i]) all.push(i);
  const parts = Math.max(1, Math.min(most, Math.ceil(all.length / size)));
  const out: number[][] = [];
  const split = (ids: number[], k: number) => {
    if (k <= 1 || ids.length < 2) { if (ids.length) out.push(ids); return; }
    const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity];
    for (const i of ids) for (let d = 0; d < 3; d++) { const v = f.pos[3 * i + d]; if (v < lo[d]) lo[d] = v; if (v > hi[d]) hi[d] = v; }
    let ax = 0;
    for (let d = 1; d < 3; d++) if (hi[d] - lo[d] > hi[ax] - lo[ax]) ax = d;
    ids.sort((a, b) => f.pos[3 * a + ax] - f.pos[3 * b + ax] || a - b);
    const half = Math.floor(k / 2), cut = Math.round((ids.length * half) / k);
    split(ids.slice(0, cut), half); split(ids.slice(cut), k - half);
  };
  split(all, parts);
  return out;
}

/**
 * How closed-in each point is: the summed direction towards nearby yarn, longer the nearer and the
 * more there is. The shader darkens the side of a strand that faces it (ambient occlusion, baked).
 */
export class Neighbours {
  private cell: number; private lo = [0, 0, 0]; private dim = [1, 1, 1]; private head: Int32Array; private order: Int32Array;
  constructor(private t: Tubes, r: number) {
    this.cell = 4.2 * r;
    const hi = [-Infinity, -Infinity, -Infinity], lo = [Infinity, Infinity, Infinity], n = t.points, D = t.data;
    for (let q = 0; q < n; q++) for (let d = 0; d < 3; d++) { const v = D[STRIDE * q + d]; if (v < lo[d]) lo[d] = v; if (v > hi[d]) hi[d] = v; }
    if (!n) { lo.fill(0); hi.fill(0); }
    let cells = 1;
    for (;;) {
      cells = 1;
      for (let d = 0; d < 3; d++) { this.dim[d] = Math.max(1, Math.floor((hi[d] - lo[d]) / this.cell) + 1); cells *= this.dim[d]; }
      if (cells <= 4_000_000) break;
      this.cell *= 1.5;
    }
    this.lo = lo;
    this.head = new Int32Array(cells + 1); this.order = new Int32Array(n);
    const key = new Int32Array(n);
    for (let q = 0; q < n; q++) { key[q] = this.key(D[STRIDE * q], D[STRIDE * q + 1], D[STRIDE * q + 2]); this.head[key[q] + 1]++; }
    for (let c = 0; c < cells; c++) this.head[c + 1] += this.head[c];
    const at = this.head.slice(0, cells);
    for (let q = 0; q < n; q++) this.order[at[key[q]]++] = q;
  }
  private key(x: number, y: number, z: number): number {
    const c = (v: number, d: number) => Math.max(0, Math.min(this.dim[d] - 1, Math.floor((v - this.lo[d]) / this.cell)));
    return (c(z, 2) * this.dim[1] + c(y, 1)) * this.dim[0] + c(x, 0);
  }
  /** Four signed bytes per point of `of`: the direction, scaled so 127 is fully closed in; 0. */
  shade(of: Tubes, r: number): Int8Array {
    const out = new Int8Array(4 * of.points), D = this.t.data, E = of.data, R = this.cell, near = 1.15 * r;
    const [nx, ny] = this.dim;
    for (let q = 0; q < of.points; q++) {
      const x = E[STRIDE * q], y = E[STRIDE * q + 1], z = E[STRIDE * q + 2];
      const k = this.key(x, y, z), cx = k % nx, cy = Math.floor(k / nx) % ny, cz = Math.floor(k / (nx * ny));
      let sx = 0, sy = 0, sz = 0;
      for (let c = Math.max(0, cz - 1); c <= Math.min(this.dim[2] - 1, cz + 1); c++) for (let b = Math.max(0, cy - 1); b <= Math.min(ny - 1, cy + 1); b++) {
        const row = (c * ny + b) * nx;
        for (let e = this.head[row + Math.max(0, cx - 1)], stop = this.head[row + Math.min(nx - 1, cx + 1) + 1]; e < stop; e++) {
          const o = STRIDE * this.order[e];
          const dx = D[o] - x, dy = D[o + 1] - y, dz = D[o + 2] - z, d = Math.sqrt(dx * dx + dy * dy + dz * dz);
          if (d < near || d > R) continue;
          const w = (1 - d / R) / d;
          sx += dx * w; sy += dy * w; sz += dz * w;
        }
      }
      const s = 0.42, m = Math.hypot(sx, sy, sz) * s, g = (127 * s) / Math.max(1, m);
      out[4 * q] = Math.round(sx * g); out[4 * q + 1] = Math.round(sy * g); out[4 * q + 2] = Math.round(sz * g);
    }
    return out;
  }
}
