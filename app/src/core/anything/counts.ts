/** The stitches of every round of a turned part, so that it comes out as long and as thick as asked once it is stuffed. */
import { revolve } from '../amigurumi';
import { GROWS } from '../animal/shape';
import { stitchParam, type ParamSet } from '../params';
import { same } from '../sim/detmath';
import type { Form } from './cut';

export interface CountOptions {
  /** fewer stitches to begin with, for a point */
  pointed?: boolean;
  /** how a part of these counts comes out: with it, length and thickness are corrected twice */
  out?: (counts: readonly number[]) => { r: number; z: number }[];
}
export function countsOf(f: Form, params: ParamSet, o: CountOptions = {}): number[] {
  const { width: w, height: h } = stitchParam(params, 'sc'), wide = Math.max(...f.pts.map((p) => p.r)), open = f.pts[f.pts.length - 1].r > 0;
  // (a little is lost where a part is closed or sewn on)
  const goal = f.long * 1.025;
  let kz = 1, kr = 1, best: number[] = [], off = Infinity;
  for (let t = 0; t < (o.out ? 4 : 1); t++) {
    const around = (2 * Math.PI * wide * kr) / GROWS / w, ring = around < 5.5 ? Math.max(4, Math.round(around)) : o.pointed ? 4 : 6, repeat = around >= 32 ? 6 : around >= 15 && !o.pointed ? 3 : around >= 8 ? 2 : 1;
    const counts = around < 5.5 ? Array<number>(Math.max(2, Math.round((f.long * kz) / GROWS / h))).fill(ring)
      : revolve({ profile: { points: f.pts.map((p) => ({ r: same((p.r * kr) / GROWS), z: same((p.z * kz) / GROWS) })) }, params, repeat, startCount: ring, crispCorners: false, sectionComments: false, endMax: 6 }).rounds.map((r) => r.count);
    if (!o.out) return counts;
    const got = o.out(counts), long = got[got.length - 1].z + (open ? 0 : 0.3 * h), thick = Math.max(...got.map((p) => p.r)), e = same(Math.abs(long / goal - 1) + Math.abs(thick / wide - 1));
    if (e < off - 1e-6) { off = e; best = counts; }
    const step = (want: number, is: number) => Math.max(0.85, Math.min(1.18, want / is));
    kz = same(kz * step(goal, long)); kr = same(kr * step(wide, thick));
  }
  return best;
}
