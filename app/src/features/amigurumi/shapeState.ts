// Saved state of the Shape tab ('amigurumi:shape') and how it becomes revolve() options.
// Fields added later are optional, so a design saved before them loads unchanged and generates the
// same text (shapeState.test.ts).
import {
  amigurumiGauge, presetById, presetProfile, profileBounds, sampleProfile, startCountFor,
  type AmiGaugeSpec, type AmiStitch, type LoopMark, type OutlineAnchor, type Profile, type ProfilePoint, type RevolveOptions,
} from '@/core/amigurumi';
import { paramSetById, type ParamSet } from '@/core/params';
import type { GeneratorCall } from '@/app/frozen/key';

export type GaugeMode = 'nominal' | 'sample' | 'checks';
export interface GaugeInputs {
  mode: GaugeMode; sts5: number; rnds5: number; flat: number; tubeSts: number; tubeCm: number; band: boolean;
  /**
   * Which numbers the user typed, and for which stitch and yarn (`gaugeKey`). A number counts as
   * measured only if it was typed for the current stitch and yarn; prefilled nominal values never
   * do. Unset in designs saved before 2026-12-08: their numbers are trusted as before.
   */
  entered?: { key: string; fields: GaugeField[] };
  /** The hook the sample or checks were worked with (mm); unset = not given. */
  hookMm?: number;
}
export type GaugeField = 'sts5' | 'rnds5' | 'flat' | 'tubeSts' | 'tubeCm';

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
  /** Write sc decreases as invisible decreases (`invdec`). Unset = `dec`, as before. */
  decrease?: 'invdec';
}

export const DEFAULT_CORNER_DEG = 45;

export const GAUGE0: GaugeInputs = { mode: 'nominal', sts5: 0, rnds5: 0, flat: 0, tubeSts: 0, tubeCm: 0, band: false };
export const specOf = (g: GaugeInputs): AmiGaugeSpec => {
  const hook = g.hookMm !== undefined && g.hookMm > 0 ? { hookMm: g.hookMm } : {};
  return g.mode === 'sample'
    ? { mode: 'sample', stitchesPer5cm: g.sts5, roundsPer5cm: g.rnds5, ...hook }
    : g.mode === 'checks' ? { mode: 'checks', flatPerRound: g.flat, tubeStitches: g.tubeSts, tubeCm: g.tubeCm, ...hook } : { mode: 'nominal' };
};

/** The stitch and yarn a gauge was measured for. */
export const gaugeKey = (stitch: AmiStitch, paramsId: string) => `${stitch}|${paramsId}`;
/** The numbers each way of measuring needs. */
export const GAUGE_FIELDS: Record<Exclude<GaugeMode, 'nominal'>, GaugeField[]> = { sample: ['sts5', 'rnds5'], checks: ['flat', 'tubeSts', 'tubeCm'] };

export type GaugeStatus =
  | { kind: 'nominal' }
  /** All numbers typed for this stitch and yarn (or a design saved before this was tracked). */
  | { kind: 'measured' }
  /** Still the nominal values the card filled in. */
  | { kind: 'prefilled' }
  /** Typed for another stitch or yarn (`key` says which). */
  | { kind: 'stale'; key: string }
  /** Some typed, some still prefilled. */
  | { kind: 'partial'; missing: GaugeField[] };

/**
 * What the gauge card's numbers may be used for: the spec to generate with, and why. Only numbers
 * the user typed for the current stitch and yarn are a measurement; anything else generates with
 * the nominal gauge (and the card says why).
 */
export function gaugeSpecFor(g: GaugeInputs, key: string): { spec: AmiGaugeSpec; status: GaugeStatus } {
  if (g.mode === 'nominal') return { spec: { mode: 'nominal' }, status: { kind: 'nominal' } };
  if (!g.entered) return { spec: specOf(g), status: { kind: 'measured' } }; // saved before 2026-12-08
  if (g.entered.fields.length && g.entered.key !== key) return { spec: { mode: 'nominal' }, status: { kind: 'stale', key: g.entered.key } };
  const need = GAUGE_FIELDS[g.mode];
  const missing = need.filter((f) => !g.entered!.fields.includes(f));
  if (!missing.length) return { spec: specOf(g), status: { kind: 'measured' } };
  return { spec: { mode: 'nominal' }, status: missing.length === need.length ? { kind: 'prefilled' } : { kind: 'partial', missing } };
}

/** The state after the user typed `field` (for the stitch and yarn `key`). */
export function typeGaugeField(g: GaugeInputs, key: string, field: GaugeField, value: number): GaugeInputs {
  const prior = g.entered
    ? (g.entered.key === key ? g.entered.fields : [])
    : g.mode === 'nominal' ? [] : GAUGE_FIELDS[g.mode]; // a design saved before: its numbers stand
  return { ...g, [field]: value, entered: { key, fields: [...new Set([...prior, field])] } };
}

/**
 * Add a loop round chosen by round number. Round-number entries it overlaps give up only the
 * overlapping rounds: a ridge added inside a texture band splits the band around it, instead of
 * deleting the whole band (audit 2026-12-08). Entries placed on the outline are kept.
 */
export function insertRoundMark(marks: LoopMark[], m: LoopMark): LoopMark[] {
  const from = m.from!, to = m.to ?? m.from!;
  const out: LoopMark[] = [];
  for (const x of marks) {
    if (x.from === undefined || x.at) { out.push(x); continue; }
    const a = x.from, b = x.to ?? x.from;
    if (b < from || a > to) { out.push(x); continue; }
    const piece = (p: number, q: number): LoopMark => {
      const y: LoopMark = { ...x, from: p };
      if (q !== p) y.to = q; else delete y.to;
      return y;
    };
    if (a < from) out.push(piece(a, from - 1));
    if (b > to) out.push(piece(to + 1, b));
  }
  return [...out, m];
}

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
  if (st.decrease === 'invdec') o.decrease = 'invdec';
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

/** The pattern's title: the preset and its height, or "Custom shape (…)" once edited by hand. */
export function shapeTitle(st: Pick<ShapeState, 'preset' | 'custom'>, points: ProfilePoint[]): string {
  const preset = presetById(st.preset);
  const b = profileBounds(points);
  return st.custom ? `Custom shape (${preset?.label.toLowerCase() ?? 'shape'})` : `${preset?.label ?? 'Shape'} ${((b.zMax - b.zMin) / 10).toFixed(1)} cm`;
}

/** The yarn and hook the tab uses (its own choice, else the app's), and the gauge they give. */
export function shapeGauge(st: ShapeState, appParams: ParamSet) {
  const baseParams = (st.paramsId && paramSetById(st.paramsId)) || appParams;
  const gStatus = gaugeSpecFor(st.gauge ?? GAUGE0, gaugeKey(st.stitch, baseParams.id));
  return { baseParams, gStatus, gauge: amigurumiGauge(baseParams, st.stitch, gStatus.spec) };
}

/** The generator call of the tab's pattern (what a frozen preset is looked up by, and a saved design keeps). */
export const shapeCall = (options: RevolveOptions): GeneratorCall => ({ generator: 'amigurumi', input: { options } });

const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const fin = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const okPoint = (p: unknown): p is ProfilePoint => isObj(p) && fin(p.r) && fin(p.z) && p.r >= 0 && (p.corner === undefined || typeof p.corner === 'boolean');
const STITCHES: AmiStitch[] = ['sc', 'hdc', 'dc'];
const MODES: GaugeMode[] = ['nominal', 'sample', 'checks'];
const ENDS = ['pointed', 'rounded'];

/**
 * A saved Shape-tab state as it can be used (issue A6, D11): a value that is not one — a damaged
 * or hand-edited `amigurumi:shape`, `{ points: 7 }` — crashed the designer. Each field is checked;
 * a bad optional field is dropped, a bad required one takes its default, and an unusable outline
 * starts from the default shape. `repaired` says something was replaced, for a notice. A valid
 * state comes back as the same object (so a design saved earlier generates the same text).
 */
export function sanitizeShapeState(raw: unknown): { state: ShapeState; repaired: boolean } {
  if (!isObj(raw)) return { state: INITIAL, repaired: raw !== undefined && raw !== null };
  const pointsOk = Array.isArray(raw.points) && raw.points.length >= 2 && raw.points.every(okPoint);
  if (!pointsOk) return { state: INITIAL, repaired: true };
  let repaired = false;
  const pick = <T,>(ok: boolean, v: unknown, d: T): T => { if (ok) return v as T; repaired = true; return d; };
  const out: ShapeState = {
    preset: pick(typeof raw.preset === 'string', raw.preset, INITIAL.preset),
    custom: pick(typeof raw.custom === 'boolean', raw.custom, true),
    points: raw.points as ProfilePoint[],
    smooth: pick(typeof raw.smooth === 'boolean', raw.smooth, INITIAL.smooth),
    stitch: pick(STITCHES.includes(raw.stitch as AmiStitch), raw.stitch, INITIAL.stitch),
    paramsId: pick(typeof raw.paramsId === 'string', raw.paramsId, INITIAL.paramsId),
    stagger: pick(typeof raw.stagger === 'boolean', raw.stagger, INITIAL.stagger),
    repeat: pick(typeof raw.repeat === 'boolean', raw.repeat, INITIAL.repeat),
    crisp: pick(typeof raw.crisp === 'boolean', raw.crisp, INITIAL.crisp),
    snap: pick(typeof raw.snap === 'boolean', raw.snap, INITIAL.snap),
  };
  const opt = <K extends keyof ShapeState>(k: K, ok: (v: unknown) => boolean) => {
    if (!(k in raw) || raw[k] === undefined) return;
    if (ok(raw[k])) out[k] = raw[k] as ShapeState[K]; else repaired = true;
  };
  opt('ends', (v) => isObj(v) && Object.values(v).every((e) => e === undefined || ENDS.includes(e as string)));
  opt('gauge', (v) => isObj(v) && MODES.includes(v.mode as GaugeMode) && ['sts5', 'rnds5', 'flat', 'tubeSts', 'tubeCm'].every((f) => fin(v[f])) && typeof v.band === 'boolean'
    && (v.entered === undefined || (isObj(v.entered) && typeof v.entered.key === 'string' && Array.isArray(v.entered.fields)))
    && (v.hookMm === undefined || fin(v.hookMm)));
  opt('loops', (v) => Array.isArray(v) && v.every((m) => isObj(m) && typeof m.loop === 'string' && typeof m.use === 'string'
    && (m.from === undefined || fin(m.from)) && (m.to === undefined || fin(m.to))));
  opt('loopHeight', fin);
  opt('cornerDeg', fin);
  opt('decrease', (v) => v === 'invdec');
  // keep any other key the state may carry today, untouched
  for (const k of Object.keys(raw)) if (!(k in out) && !['ends', 'gauge', 'loops', 'loopHeight', 'cornerDeg', 'decrease'].includes(k)) (out as unknown as Record<string, unknown>)[k] = raw[k];
  return { state: repaired ? out : (raw as unknown as ShapeState), repaired };
}

/** The notice shown once when a saved state had to be repaired. */
export const REPAIRED_NOTICE = 'Your saved amigurumi design could not be read in full, so the parts that could not be read were reset to the defaults.';
