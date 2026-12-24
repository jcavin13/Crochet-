/**
 * The state of the other lace shapes (#/ornaments/…): for each shape its design, what the person has settled, and the form's colour in the
 * picture. The lace balls keep a state of their own (features/balls/state.ts). Pure. What is stored is read through `cleanOrnaments`, so a
 * file from another version, or a broken one, still opens.
 */
import type { BallColor } from '@/core/ball/types';
import {
  EDGES, FORM_IDEAS, FORM_STYLES, formThreads, leastIn, MEASURES, SHAPES, sizeFor, takesSecond, withForm,
  type Edge, type FormDesign, type FormIdea, type FormKeep, type FormStyle, type Shape,
} from '@/core/form';
import { contrast, secondFor, unlike } from '@/features/balls/words';
import { paintFor, paintOf } from './words';

export const ORNAMENTS_KEY = 'ornaments:state';
export type Units = 'cm' | 'in';
export type Terms = 'US' | 'UK';
/** What can be settled: "Surprise me" leaves it as it is. */
export type Settled = 'size' | 'idea' | 'order' | 'edge' | 'threadId' | 'color' | 'second';
export const SETTLED: readonly Settled[] = ['size', 'idea', 'order', 'edge', 'threadId', 'color', 'second'];

/** One shape as it stands on the page. */
export interface ShapeState {
  design: FormDesign;
  /** The form's colour in the picture. */
  paint: string;
  mine: Partial<Record<Settled, true>>;
  /** The number of the variation, as long as it is shown unchanged. */
  seed?: number;
}
export interface OrnamentsState { v: 1; units: Units; terms: Terms; of: Partial<Record<Shape, ShapeState>> }
export const initialOrnaments = (): OrnamentsState => ({ v: 1, units: 'cm', terms: 'US', of: {} });

export const stylesOf = (shape: Shape): readonly FormStyle[] => FORM_STYLES.filter((s) => s.design.shape === shape);
export const styleState = (s: FormStyle): ShapeState => ({ design: structuredClone(s.design), paint: paintOf(s), mine: {} });
export const initialShape = (shape: Shape): ShapeState => styleState(stylesOf(shape)[0]);
export const shapeOf = (s: OrnamentsState, shape: Shape): ShapeState => s.of[shape] ?? initialShape(shape);

/** The colours that a design has a use for. */
export const secondShown = (d: FormDesign): BallColor | undefined => (takesSecond(d) ? d.second : undefined);
/** Two colours that can be told apart: where they cannot, the one the person has not chosen gives way. (An angel's halo may be as light as the angel.) */
function told(d: FormDesign, mine: ShapeState['mine'], among: readonly (BallColor | undefined)[] = []): FormDesign {
  if (!d.second || d.shape === 'angel' || unlike(d.color.hex, d.second.hex) || (mine.color && mine.second)) return d;
  const stays = mine.second ? d.second : d.color, other = among.find((c) => c && unlike(c.hex, stays.hex)) ?? secondFor(stays.hex);
  return mine.second ? { ...d, color: other } : { ...d, second: other };
}
export const seen = (paint: string, thread: string): boolean => contrast(paint, thread) >= 1.7;
/** The form's colour as it is, unless a thread cannot be seen on it. */
const stands = (paint: string, d: FormDesign): string => (seen(paint, d.color.hex) && (!secondShown(d) || d.shape === 'angel' || unlike(paint, d.second!.hex)) ? paint : paintFor(d));

/** A design to start from. Size, thread and colours the person has chosen stay; the rest is the design's. */
export function withStyle(s: ShapeState, style: FormStyle): ShapeState {
  const d = s.design, { idea: _i, order: _o, edge: _e, ...mine } = s.mine, from = structuredClone(style.design);
  if (mine.second && !takesSecond(from)) delete mine.second;
  let design: FormDesign = { ...from, ...(mine.threadId ? { threadId: d.threadId } : {}), ...(mine.color ? { color: d.color } : {}), ...(mine.second && d.second ? { second: d.second } : {}) };
  design = told(withForm(design, mine.size ? { size: measuresOf(d) } : {}), mine, [from.color, from.second]);
  return { design, paint: mine.color || mine.second ? stands(paintOf(style), design) : paintOf(style), mine };
}
/** Only what is asked for of a size; the rest follows from it. */
export const measuresOf = (d: FormDesign): FormDesign['size'] => Object.fromEntries(MEASURES[d.shape].map((m) => [m.key, d.size[m.key]]));
/** Which of the designs is shown, unchanged but for size, thread and colours. */
export const styleShown = (d: FormDesign): string | undefined => stylesOf(d.shape).find(({ design: s }) => s.idea === d.idea && s.order === d.order && (s.form ?? 0) === (d.form ?? 0) && s.edge === d.edge && (s.flare ?? 0) === (d.flare ?? 0))?.id;

/** A change by the person: the design is no longer the variation it came from, and what was changed is settled. */
export function change(s: ShapeState, patch: Partial<FormDesign>): ShapeState {
  const mine = { ...s.mine }, both = { ...patch };
  // a second colour asked for on a web is for puffs on it: there is nothing else to work in it
  if (patch.second && s.design.idea === 'web' && s.design.shape !== 'angel') both.form = 1;
  let design = withForm(s.design, both);
  for (const k of SETTLED) if (k in patch) mine[k] = true;
  if ('second' in patch && !patch.second) { delete mine.second; delete design.second; }
  design = told(design, mine, [s.design.color, s.design.second]);
  // what had to give way is not settled any longer
  for (const k of ['idea', 'order', 'edge'] as const) if (!(k in patch) && design[k] !== s.design[k]) delete mine[k];
  const { seed: _s, ...plain } = design;
  return { design: plain, mine, paint: stands(s.paint, plain) };
}
export const settle = (s: ShapeState, k: Settled, on: boolean): ShapeState => { const mine = { ...s.mine }; if (on) mine[k] = true; else delete mine[k]; return { ...s, mine }; };
/** What "Surprise me" keeps. */
export function keepOf(s: ShapeState): FormKeep {
  const d = s.design, m = s.mine;
  return {
    shape: d.shape, ...(m.size ? { size: d.size } : {}), ...(m.idea ? { idea: d.idea } : {}), ...(m.order ? { order: d.order } : {}), ...(m.edge ? { edge: d.edge } : {}), ...(m.threadId ? { threadId: d.threadId } : {}),
    ...(m.color ? { color: d.color } : {}), ...(m.second && d.second ? { second: d.second } : {}),
  };
}
/** The variation with this number, drawn already. */
export function surprised(s: ShapeState, seed: number, drawn: FormDesign): ShapeState {
  const { seed: _s, ...design } = drawn;
  return { design, mine: s.mine, seed, paint: paintFor(design, seed) };
}

export const cleanTitle = (t: string) => t.replace(/[\r\n#]+/g, ' ').slice(0, 60);
/** The design to work out: names that are left empty get a plain one, and a colour the idea has no use for is left out. */
export function designOf(s: ShapeState): FormDesign {
  const d = { ...s.design, title: s.design.title.trim() || 'Lace ornament', color: { ...s.design.color, name: s.design.color.name.trim() || 'Colour A' }, ...(s.seed === undefined ? {} : { seed: s.seed }) };
  if (!takesSecond(d) || !d.second) delete d.second; else d.second = { ...d.second, name: d.second.name.trim() || 'Colour B' };
  return d;
}
/** What decides the stitches: not the name, the number of the variation or which colours, but how many there are. */
export const keyOf = (d: FormDesign): string => JSON.stringify([d.shape, Object.entries(d.size).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)), d.idea, d.form ?? 0, d.order, d.edge, d.flare ?? 0, d.threadId, d.hookMm ?? 0, !!d.second && takesSecond(d)]);

/* reading what was stored */
type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const num = (x: unknown, lo: number, hi: number): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : undefined);
const HEX = /^#[0-9a-f]{6}$/i;
const color = (x: unknown): BallColor | null => (isObj(x) && typeof x.hex === 'string' && HEX.test(x.hex) ? { name: (typeof x.name === 'string' ? x.name : '').replace(/[^\p{L}\p{N} '’-]/gu, '').slice(0, 24).trim() || 'Colour A', hex: x.hex.toLowerCase() } : null);

/** A design from a file, or null when it is none. Numbers out of range are brought in; an idea or a shape this version does not know is refused. */
export function cleanDesign(r: unknown): FormDesign | null {
  if (!isObj(r) || !SHAPES.includes(r.shape as Shape) || !FORM_IDEAS.includes(r.idea as FormIdea) || !EDGES.includes(r.edge as Edge) || !isObj(r.size)) return null;
  const shape = r.shape as Shape, c = color(r.color), second = color(r.second), z = r.size, threadId = formThreads().some((t) => t.id === r.threadId) ? (r.threadId as string) : 'thread-10_1.5mm', hook = num(r.hookMm, 0.6, 6);
  const measures = Object.fromEntries(MEASURES[shape].map((m) => [m.key, num(z[m.key], leastIn(m, threadId), m.most)]));
  if (!c || Object.values(measures).some((v) => v === undefined)) return null;
  // (a design's own size may have been drawn by hand: it is kept where all of it is there and in reason)
  const whole = sizeFor(shape, measures as FormDesign['size']), own = Object.fromEntries(Object.entries(whole).map(([k, v]) => { const x = num(z[k], 0.9 * v!, 1.1 * v!); return [k, x === z[k] ? x : v]; }));
  return withForm({
    title: cleanTitle(typeof r.title === 'string' ? r.title : '').trim() || 'Lace ornament', shape, size: own, idea: r.idea as FormIdea, ...(typeof r.form === 'number' && Number.isInteger(r.form) && r.form > 0 ? { form: r.form } : {}),
    order: Math.round(num(r.order, 1, 40) ?? 6), edge: r.edge as Edge, ...(r.flare ? { flare: 1 } : {}), threadId, ...(hook === undefined ? {} : { hookMm: hook }), color: c, ...(second ? { second } : {}),
  }, {});
}
function cleanShape(raw: unknown, shape: Shape): ShapeState | null {
  if (!isObj(raw)) return null;
  const design = cleanDesign(raw.design), m = isObj(raw.mine) ? raw.mine : {}, seed = num(raw.seed, 0, 0xffffffff);
  if (design?.shape !== shape) return null;
  return { design, paint: typeof raw.paint === 'string' && HEX.test(raw.paint) ? raw.paint.toLowerCase() : paintFor(design), mine: Object.fromEntries(SETTLED.filter((k) => m[k] === true).map((k) => [k, true])), ...(seed === undefined ? {} : { seed: Math.floor(seed) }) };
}
export function cleanOrnaments(raw: unknown): OrnamentsState {
  const base = initialOrnaments();
  if (!isObj(raw) || raw.v !== 1) return base;
  const of = isObj(raw.of) ? raw.of : {};
  return { v: 1, units: raw.units === 'in' ? 'in' : 'cm', terms: raw.terms === 'UK' ? 'UK' : 'US', of: Object.fromEntries(SHAPES.flatMap((k) => { const s = cleanShape(of[k], k); return s ? [[k, s]] : []; })) };
}

/** What a saved pattern keeps beside its text (`generator`: 'lace-form'). */
export const GENERATOR = 'lace-form';
/** The page as it was for a pattern saved from it, or null for any other pattern. The saved text is never changed by this. */
export function savedShape(saved: { generator: string; input: unknown } | undefined, now: OrnamentsState): { shape: Shape; state: OrnamentsState } | null {
  if (saved?.generator !== GENERATOR || !isObj(saved.input)) return null;
  const i = saved.input, d = cleanDesign(i.design), s = d && cleanShape({ design: i.design, paint: i.paint, mine: {}, seed: isObj(i.design) ? i.design.seed : undefined }, d.shape);
  return s ? { shape: s.design.shape, state: { ...now, terms: i.terms === 'UK' ? 'UK' : 'US', of: { ...now.of, [s.design.shape]: s } } } : null;
}
