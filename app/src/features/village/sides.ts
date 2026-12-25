/**
 * What of a solid piece cannot be seen from where one stands: the far walls of a house, the back of a tree. The stitches are put together by
 * the way they face, eight ways round; a group whose stitches all look away from the viewer is not drawn. It saves about a third of the
 * drawing and changes nothing one can see, for behind every stitch of such a piece is card or stuffing. Pure.
 */
import type { Graph } from '@/core/graph';
import type { YarnFrames } from '@/features/sim/yarnFrames';

export interface Way { /** seen from everywhere */ always: boolean; /** a few of its stitches: place and the way out (6 numbers each) */ some: Float32Array }
/** How far a stitch may look away and still count as seen: its strands stand out beyond its own plane. */
const SPARE = 0.3, WAYS = 8, SOME = 28, LEAST = 90;

/** The stitches in groups by the way they face; `open`: pieces one can look into. */
export function bySide(f: YarnFrames, g: Pick<Graph, 'pieces' | 'rounds'>, open: (name: string) => boolean, /** a cone: everything on it faces away from its axis */ round = false): { groups: number[][]; ways: Way[] } {
  const n = f.model.n, pieces = g.pieces?.length ? g.pieces : [{ name: '', firstNode: 0, lastNode: n - 1 }], groups: number[][] = Array.from({ length: WAYS + 1 }, () => []), out = new Float32Array(3 * n);
  const middle = (from: number, to: number) => { const lo = [Infinity, Infinity, Infinity], hi = [-Infinity, -Infinity, -Infinity]; for (let i = from; i <= to; i++) if (f.ok[i]) for (let d = 0; d < 3; d++) { lo[d] = Math.min(lo[d], f.pos[3 * i + d]); hi[d] = Math.max(hi[d], f.pos[3 * i + d]); } return { at: [0, 1, 2].map((d) => (lo[d] + hi[d]) / 2), thin: Math.min(...[0, 1, 2].map((d) => hi[d] - lo[d])) }; };
  const whole = middle(0, n - 1).at, done = new Uint8Array(n);
  for (const p of pieces) {
    const own = middle(p.firstNode, p.lastNode);
    for (let i = p.firstNode; i <= p.lastNode && i < n; i++) {
      if (!f.ok[i]) continue;
      done[i] = 1; const o = 3 * i, w = f.model.width[i], along = (c: number[]) => (f.pos[o] - c[0]) * f.N[o] + (f.pos[o + 1] - c[1]) * f.N[o + 1] + (f.pos[o + 2] - c[2]) * f.N[o + 2];
      if (round) { const x = f.pos[o] - whole[0], z = f.pos[o + 2] - whole[2], l = Math.hypot(x, z); if (l < 2 * w || open(p.name)) { groups[WAYS].push(i); continue; } out[o] = x / l; out[o + 2] = z / l; groups[(Math.round((Math.atan2(z, x) / (2 * Math.PI)) * WAYS) + WAYS) % WAYS].push(i); continue; }
      // out is away from the middle of its own piece; a flat piece lies on the whole and faces away from that
      let a = own.thin < 2.5 * w ? 0 : along(own.at); if (Math.abs(a) < 1.2 * w) a = along(whole);
      if (open(p.name) || Math.abs(a) < 1.2 * w) { groups[WAYS].push(i); continue; }
      const s = Math.sign(a), x = s * f.N[o], y = s * f.N[o + 1], z = s * f.N[o + 2]; out[o] = x; out[o + 1] = y; out[o + 2] = z;
      if (Math.hypot(x, z) < 0.2) groups[WAYS].push(i); else groups[(Math.round((Math.atan2(z, x) / (2 * Math.PI)) * WAYS) + WAYS) % WAYS].push(i);
    }
  }
  for (let i = 0; i < n; i++) if (f.ok[i] && !done[i]) groups[WAYS].push(i);
  // a handful of stitches is not worth a group of its own
  for (let k = 0; k < WAYS; k++) if (groups[k].length < LEAST) { groups[WAYS].push(...groups[k]); groups[k] = []; }
  const kept = groups.map((ids, k) => ({ ids: ids.sort((a, b) => a - b), always: k === WAYS })).filter((x) => x.ids.length);
  return { groups: kept.map((x) => x.ids), ways: kept.map(({ ids, always }): Way => { const step = Math.max(1, Math.floor(ids.length / SOME)), some: number[] = []; if (!always) for (let q = 0; q < ids.length; q += step) { const o = 3 * ids[q]; some.push(f.pos[o], f.pos[o + 1], f.pos[o + 2], out[o], out[o + 1], out[o + 2]); } return { always, some: Float32Array.from(some) }; }) };
}
/** Whether anything of a group can be seen from here (all in the piece's own space). */
export function seen(w: Way, ex: number, ey: number, ez: number): boolean {
  if (w.always) return true;
  const S = w.some;
  for (let q = 0; q < S.length; q += 6) { const x = ex - S[q], y = ey - S[q + 1], z = ez - S[q + 2]; if (x * S[q + 3] + y * S[q + 4] + z * S[q + 5] > -SPARE * Math.sqrt(x * x + y * y + z * z)) return true; }
  return false;
}
