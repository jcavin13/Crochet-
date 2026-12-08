// Saved state of the Shape tab ('amigurumi:shape') and how it becomes revolve() options.
// Fields added later are optional, so a design saved before them loads unchanged and generates the
// same text (shapeState.test.ts).
import {
  presetProfile, sampleProfile, startCountFor,
  type AmiGaugeSpec, type AmiStitch, type LoopMark, type OutlineAnchor, type Profile, type ProfilePoint, type RevolveOptions,
} from '@/core/amigurumi';
import type { ParamSet } from '@/core/params';
import type { GaugeInputs } from './CalibrationCard';

export interface ShapeState {
  preset: string;
  custom: boolean;
  points: ProfilePoint[];
  smooth: boolean;
  /** Tip style of each end on the axis; unset = the default for `smooth`. */
  ends?: Profile['ends'];
  stitch: AmiStitch;
  paramsId: string; // '' = the app setting
  stagger: boolean;
  repeat: boolean;
  crisp: boolean;
  snap: boolean;
  gauge?: GaugeInputs;
  /**
   * Rounds worked in one loop (folds, ridges, texture). Unset = none. New ones are placed on the
   * outline (`at`); designs saved earlier may hold round numbers (`from`/`to`), still honoured.
   */
  loops?: LoopMark[];
  /** Nominal height of a marked one-loop round (× h). Unset = 1, no adjustment. */
  loopHeight?: number;
  /** Corners at least this sharp (degrees) get an automatic back-loop round. Unset = 45. */
  cornerDeg?: number;
}

export const DEFAULT_CORNER_DEG = 45;

export const GAUGE0: GaugeInputs = { mode: 'nominal', sts5: 0, rnds5: 0, flat: 0, tubeSts: 0, tubeCm: 0, band: false };
export const specOf = (g: GaugeInputs): AmiGaugeSpec => g.mode === 'sample'
  ? { mode: 'sample', stitchesPer5cm: g.sts5, roundsPer5cm: g.rnds5 }
  : g.mode === 'checks' ? { mode: 'checks', flatPerRound: g.flat, tubeStitches: g.tubeSts, tubeCm: g.tubeCm } : { mode: 'nominal' };

export const fromPreset = (id: string, height?: number): Pick<ShapeState, 'preset' | 'custom' | 'points' | 'smooth' | 'ends'> => {
  const p = presetProfile(id, height);
  return { preset: id, custom: false, points: p.points, smooth: p.smooth !== false, ends: p.ends };
};
export const INITIAL: ShapeState = { ...fromPreset('sphere'), stitch: 'sc', paramsId: '', stagger: true, repeat: false, crisp: true, snap: true };

/** revolve() options for a saved state. The loop options are passed only when set to something. */
export function revolveOptionsOf(st: ShapeState, params: ParamSet, title: string, points: ProfilePoint[] = st.points): RevolveOptions {
  const o: RevolveOptions = {
    profile: { points, smooth: st.smooth, ends: st.ends }, params, stitch: st.stitch, stagger: st.stagger,
    crispCorners: st.crisp, repeat: st.repeat ? startCountFor(params, st.stitch) : 1, title,
  };
  if (st.loops?.length) o.loops = st.loops;
  if (st.loopHeight !== undefined && st.loopHeight !== 1) o.loopHeight = st.loopHeight;
  if (st.cornerDeg !== undefined && st.cornerDeg !== DEFAULT_CORNER_DEG) o.cornerDeg = st.cornerDeg;
  return o;
}

/**
 * Keep loop rounds placed on control points attached to the same points when the outline gains or
 * loses a point. One point inserted: later indices move up. One point removed: later indices move
 * down, and a mark on the removed point stays where it was, as a fraction of the old outline.
 * Any other change (a point dragged) keeps the indices.
 */
export function remapAnchors(marks: LoopMark[] | undefined, prev: ProfilePoint[], next: ProfilePoint[], smooth: boolean, ends?: Profile['ends']): LoopMark[] | undefined {
  if (!marks?.some((m) => (m.at && 'point' in m.at) || (m.until && 'point' in m.until))) return marks;
  const d = next.length - prev.length;
  if (d !== 1 && d !== -1) return marks;
  const same = (a: ProfilePoint, b: ProfilePoint) => a.r === b.r && a.z === b.z && !!a.corner === !!b.corner;
  let k = 0;
  while (k < Math.min(prev.length, next.length) && same(prev[k], next[k])) k++;
  const old = d === -1 ? sampleProfile({ points: prev, smooth, ends }) : null;
  const fix = (a: OutlineAnchor | undefined): OutlineAnchor | undefined => {
    if (!a || !('point' in a)) return a;
    if (d === 1) return a.point >= k ? { point: a.point + 1 } : a;
    if (a.point === k) {
      const s = old!.pointS?.[k] ?? 0;
      return { t: old!.length > 0 ? s / old!.length : 0 };
    }
    return a.point > k ? { point: a.point - 1 } : a;
  };
  return marks.map((m) => (m.at ? { ...m, at: fix(m.at), ...(m.until ? { until: fix(m.until) } : {}) } : m));
}
