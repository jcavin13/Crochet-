/**
 * The state of the lace shawl designer: the design, and what the person has settled. Pure. What is stored is read through `cleanShawls`, so
 * a file from another version, or a broken one, still opens.
 */
import { BORDERS, FORMS, IDEAS, LEAST_CM, MOST_COLORS, MOST_CM, SHAPES, SIZES, STYLES, YARNS, type Border, type Idea, type Shape, type ShawlColor, type ShawlDesign, type ShawlKeep, type Size, type YarnId } from '@/core/shawl';

export const SHAWLS_KEY = 'shawls:state';
export type Units = 'cm' | 'in';
export type Terms = 'US' | 'UK';
/** What can be settled: "Surprise me" leaves it as it is. */
export type Settled = 'shape' | 'idea' | 'border' | 'size' | 'yarn' | 'colors';
export const SETTLED: readonly Settled[] = ['shape', 'idea', 'border', 'size', 'yarn', 'colors'];

export interface ShawlsState {
  v: 1; units: Units; terms: Terms;
  /** All colours the person has chosen, also those the idea has no use for now. */
  design: ShawlDesign;
  mine: Partial<Record<Settled, true>>;
  /** The number of the surprise, as long as it is shown unchanged. */
  seed?: number;
}
export const styleOf = (id: string): ShawlDesign | undefined => STYLES.find((s) => s.id === id);
const plain = ({ id: _i, seed: _s, ...d }: ShawlDesign): ShawlDesign => structuredClone(d);
export const initialShawls = (): ShawlsState => ({ v: 1, units: 'cm', terms: 'US', design: plain(STYLES[0]), mine: {} });

/** Puts what cannot go together right: an idea the shape does not have gives way, and so does a variant. */
function fitting(d: ShawlDesign): ShawlDesign {
  const idea = FORMS[d.idea][d.shape] ? d.idea : (STYLES.find((s) => s.shape === d.shape && s.idea === 'diamonds') ?? STYLES.find((s) => s.shape === d.shape)!).idea;
  return { ...d, idea, form: Math.min(d.form, FORMS[idea][d.shape]! - 1) };
}
/** A change by the person: what was changed is settled, and the shawl is no longer the surprise it came from. */
export function change(s: ShawlsState, patch: Partial<ShawlDesign>): ShawlsState {
  const { seed: _s, ...rest } = s, mine = { ...s.mine }, { cm: _c, ...now } = s.design, sized = 'size' in patch || 'cm' in patch;
  const design = fitting({ ...(sized ? now : s.design), ...patch });
  for (const k of SETTLED) if (k in patch) mine[k] = true;
  if (sized) mine.size = true;
  // what had to give way is not settled any longer
  if (!('idea' in patch) && design.idea !== s.design.idea) delete mine.idea;
  if (design.cm === undefined) delete design.cm;
  return { ...rest, design, mine };
}
export const settle = (s: ShawlsState, k: Settled, on: boolean): ShawlsState => { const mine = { ...s.mine }; if (on) mine[k] = true; else delete mine[k]; return { ...s, mine }; };

/** A design to start from: size, yarn and colours the person has chosen stay, the rest is the design's. */
export function withStyle(s: ShawlsState, style: ShawlDesign): ShawlsState {
  const { shape: _a, idea: _b, border: _c, ...mine } = s.mine, d = s.design, { seed: _s, ...rest } = s, from = plain(style);
  return { ...rest, mine, design: { ...from, ...(mine.size ? { size: d.size, ...(d.cm ? { cm: d.cm } : {}) } : {}), ...(mine.yarn ? { yarn: d.yarn } : {}), ...(mine.colors ? { colors: d.colors } : {}) } };
}
/** Which of the designs is shown, unchanged but for size, yarn and colours. */
export const styleShown = (d: ShawlDesign): string | undefined => STYLES.find((s) => s.shape === d.shape && s.idea === d.idea && s.form === d.form && s.border === d.border && d.title === s.title)?.id;

/** What "Surprise me" keeps. */
export function keepOf(s: ShawlsState): ShawlKeep {
  const d = s.design, m = s.mine;
  return { ...(m.shape ? { shape: d.shape } : {}), ...(m.idea ? { idea: d.idea } : {}), ...(m.border ? { border: d.border } : {}), ...(m.yarn ? { yarn: d.yarn } : {}), ...(m.size ? { size: d.size, ...(d.cm ? { cm: d.cm } : {}) } : {}), ...(m.colors ? { colors: d.colors } : {}) };
}
/** The surprise with this number, drawn already. */
export const surprised = (s: ShawlsState, seed: number, drawn: ShawlDesign): ShawlsState => ({ ...s, design: { ...plain(drawn), ...(s.mine.colors ? { colors: s.design.colors } : {}) }, seed });

export const cleanTitle = (t: string) => t.replace(/[\r\n#]+/g, ' ').slice(0, 60);
/** The design to work out: only the colours the idea has a use for, and a plain name for what is left empty. */
export function designOf(s: ShawlsState): ShawlDesign {
  const d = s.design;
  return { ...d, title: d.title.trim() || 'Lace shawl', colors: d.colors.slice(0, MOST_COLORS[d.idea]).map((c, k) => ({ ...c, name: c.name.trim() || `Colour ${'ABC'[k]}` })), ...(s.seed === undefined ? {} : { seed: s.seed }) };
}
/** What decides the stitches: not the name, the number of the surprise or which colours, but how many there are. */
export const keyOf = (d: ShawlDesign): string => JSON.stringify([d.shape, d.idea, d.form, d.border, d.yarn, d.cm ?? d.size, Math.min(d.colors.length, MOST_COLORS[d.idea])]);
/** What decides which widths there are: everything but the width. */
export const kindOf = (d: ShawlDesign): string => keyOf({ ...d, cm: 0 });

/* reading what was stored */
type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const one = <T extends string>(all: readonly T[], x: unknown): T | null => (all.includes(x as T) ? (x as T) : null);
const HEX = /^#[0-9a-f]{6}$/i;
const color = (x: unknown): ShawlColor | null => (isObj(x) && typeof x.hex === 'string' && HEX.test(x.hex) ? { name: (typeof x.name === 'string' ? x.name : '').replace(/[^\p{L}\p{N} '’-]/gu, '').slice(0, 24).trim() || 'My colour', hex: x.hex.toLowerCase() } : null);
/** A design from a file, or null when it is none. */
export function cleanDesign(r: unknown): ShawlDesign | null {
  if (!isObj(r)) return null;
  const shape = one<Shape>(SHAPES, r.shape), idea = one<Idea>(IDEAS, r.idea), border = one<Border>(BORDERS, r.border), yarn = one<YarnId>(YARNS.map((y) => y.id), r.yarn), size = one<Size>(SIZES, r.size), colors = (Array.isArray(r.colors) ? r.colors : []).map(color).filter((c): c is ShawlColor => !!c).slice(0, 3);
  if (!shape || !idea || !border || !yarn || !size || !colors.length) return null;
  return fitting({
    title: cleanTitle(typeof r.title === 'string' ? r.title : '').trim() || 'Lace shawl', shape, idea, form: typeof r.form === 'number' && Number.isInteger(r.form) && r.form > 0 ? r.form : 0, border, yarn, size,
    ...(typeof r.cm === 'number' && Number.isFinite(r.cm) ? { cm: Math.max(LEAST_CM, Math.min(MOST_CM, r.cm)) } : {}), colors,
  });
}
export function cleanShawls(raw: unknown): ShawlsState {
  const base = initialShawls(), design = isObj(raw) && raw.v === 1 ? cleanDesign(raw.design) : null;
  if (!isObj(raw) || !design) return base;
  const m = isObj(raw.mine) ? raw.mine : {}, seed = typeof raw.seed === 'number' && Number.isFinite(raw.seed) ? Math.floor(Math.max(0, Math.min(0xffffffff, raw.seed))) : undefined;
  return { v: 1, units: raw.units === 'in' ? 'in' : 'cm', terms: raw.terms === 'UK' ? 'UK' : 'US', design, mine: Object.fromEntries(SETTLED.filter((k) => m[k] === true).map((k) => [k, true])), ...(seed === undefined ? {} : { seed }) };
}

/** What a saved pattern keeps beside its text (`generator`: 'lace-shawl'). */
export const GENERATOR = 'lace-shawl';
/** The page as it was for a pattern saved from it, or null for any other pattern. The saved text is never changed by this. */
export function savedState(saved: { generator: string; input: unknown } | undefined, now: ShawlsState): ShawlsState | null {
  if (saved?.generator !== GENERATOR || !isObj(saved.input)) return null;
  const i = saved.input, design = cleanDesign(i.design), seed = isObj(i.design) && typeof i.design.seed === 'number' ? i.design.seed : undefined;
  return design && cleanShawls({ ...now, design, mine: {}, terms: i.terms, seed });
}
