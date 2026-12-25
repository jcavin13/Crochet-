/**
 * The state of the page "From a drawing or a model": the outline, or which model, and how it is to be made. Pure. What is stored is
 * read through `cleanState`. A model that was opened from a file is not stored: it stays on the device where it was.
 */
import { evenly, modelOf, shapeOf, type Build, type Making, type P2, type Stood } from '@/core/anything';
import type { Colour } from '@/core/animal';
import { hatYarn } from '@/core/hat';

export const STATE_KEY = 'anything:state';
export type Units = 'cm' | 'in';
export interface GaugeDraft { stitches?: number; rows?: number; hookMm?: number }
export interface AnyState {
  v: 1;
  from: 'drawing' | 'model';
  /** the outline on a sheet of 100 × 100, y up; empty before anything is drawn */
  line: P2[];
  /** the start shape it is, as long as it has not been changed */
  shape?: string;
  /** both sides alike: what is drawn on one side is mirrored */
  mirror: boolean;
  build: Build;
  /** one of the models to try; none: a file, or nothing yet */
  model?: string;
  stood: Stood;
  title: string;
  sizeCm: number;
  yarnId: string;
  gauges: Record<string, GaugeDraft>;
  colours: Colour[];
  /** a round of this on every limb */
  icing?: Colour;
  units: Units;
  terms: 'US' | 'UK';
}
export const SIZE = { min: 8, max: 45 } as const, MOST_COLOURS = 4;
export const COLOURS: readonly Colour[] = [{ name: 'Gingerbread', hex: '#a9683a' }, { name: 'Cream', hex: '#efe0c4' }, { name: 'Berry red', hex: '#b8323f' }, { name: 'Fir green', hex: '#3f6b4c' }];

export const ICING: Colour = { name: 'White icing', hex: '#faf7ef' };
/** The colours a shape begins with: a gingerbread man is of one dough, with a little icing. Colours the person has chosen stay. */
function dressedFor(s: AnyState, id?: string): Pick<AnyState, 'colours' | 'icing'> {
  const own = s.colours.some((c, k) => c.name !== COLOURS[k]?.name || c.hex !== COLOURS[k]?.hex), ginger = id === 'gingerbread';
  return { colours: own ? s.colours : COLOURS.slice(0, ginger ? 1 : 2), icing: ginger ? s.icing ?? ICING : undefined };
}

/** A start shape on the sheet of 100 × 100. */
export function onSheet(line: readonly P2[]): P2[] {
  const x = line.map((p) => p[0]), y = line.map((p) => p[1]), a = Math.min(...x), b = Math.max(...x), c = Math.min(...y), d = Math.max(...y), s = 84 / Math.max(b - a, d - c);
  return line.map((p) => [round(50 + (p[0] - (a + b) / 2) * s), round(50 + (p[1] - (c + d) / 2) * s)]);
}
const round = (v: number) => Math.round(v * 100) / 100;
/** What a finger drew, as few enough points at even steps. */
export const tidyLine = (line: readonly P2[], n = 160): P2[] => (line.length < 3 ? [] : evenly(line, Math.min(n, Math.max(24, line.length * 2))).line.map((p) => [round(p[0]), round(p[1])]));
/** One side drawn, from top to bottom or the other way: the outline with its mirror image. */
export const mirrored = (half: readonly P2[]): P2[] => [...half, ...[...half].reverse().map((p): P2 => [round(100 - p[0]), p[1]])];

export const initialState = (): AnyState => ({ v: 1, from: 'drawing', line: onSheet(shapeOf('gingerbread')!.line), shape: 'gingerbread', mirror: true, build: 'auto', stood: { up: 'z', turn: 0 }, title: 'Gingerbread man', sizeCm: 18, yarnId: 'dk-3_4.0mm', gauges: {}, colours: COLOURS.slice(0, 1), icing: ICING, units: 'cm', terms: 'US' });

export const picked = (s: AnyState, id: string): AnyState => { const f = shapeOf(id)!; return { ...s, from: 'drawing', line: onSheet(f.line), shape: id, build: 'auto', title: f.label, sizeCm: f.size, ...dressedFor(s, id) }; };
export const drawn = (s: AnyState, line: P2[]): AnyState => { const { shape, ...rest } = s; return { ...rest, from: 'drawing', line, title: shape && s.title === shapeOf(shape)?.label ? 'My drawing' : s.title }; };
export const tried = (s: AnyState, id: string): AnyState => ({ ...s, from: 'model', model: id, stood: { up: 'z', turn: 0 }, title: modelOf(id)!.label, ...dressedFor(s) });

export const gaugeDraft = (s: AnyState): GaugeDraft => s.gauges[s.yarnId] ?? {};
export function makingOf(s: AnyState): Making {
  const g = gaugeDraft(s), own = !!g.stitches && !!g.rows;
  return { title: s.title.trim() || 'My shape', sizeCm: s.sizeCm, yarnId: s.yarnId, colours: s.colours.map((c) => ({ ...c, name: c.name.trim() || 'My colour' })), ...(s.icing ? { icing: { ...s.icing, name: s.icing.name.trim() || 'Icing' } } : {}), ...(own ? { gauge: { stitches: g.stitches!, rows: g.rows! }, ...(g.hookMm ? { hookMm: g.hookMm } : {}) } : {}) };
}
export const cleanName = (name: string) => name.replace(/[^\p{L}\p{N} '’-]/gu, '').replace(/\s+/g, ' ').slice(0, 24);
export const cleanTitle = (t: string) => t.replace(/[\r\n#]+/g, ' ').slice(0, 60);

/* what was stored */
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
const num = (x: unknown, lo: number, hi: number): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : undefined);
export function cleanState(raw: unknown): AnyState {
  const base = initialState();
  if (!isObj(raw) || raw.v !== 1) return base;
  const line = Array.isArray(raw.line) ? raw.line.filter((p): p is [number, number] => Array.isArray(p) && num(p[0], -1000, 1000) !== undefined && num(p[1], -1000, 1000) !== undefined).slice(0, 1200).map((p): P2 => [p[0], p[1]]) : [];
  const gauges: Record<string, GaugeDraft> = {};
  if (isObj(raw.gauges)) for (const [k, g] of Object.entries(raw.gauges).slice(0, 40)) { if (!isObj(g) || !hatYarn(k)) continue; const a = num(g.stitches, 4, 80), b = num(g.rows, 4, 90), c = num(g.hookMm, 0.6, 25); gauges[k] = { ...(a ? { stitches: a } : {}), ...(b ? { rows: b } : {}), ...(c ? { hookMm: c } : {}) }; }
  const ink = (c: unknown): Colour[] => (isObj(c) && typeof c.hex === 'string' && /^#[0-9a-f]{6}$/i.test(c.hex) ? [{ name: cleanName(typeof c.name === 'string' ? c.name : ''), hex: c.hex.toLowerCase() }] : []), colours = (Array.isArray(raw.colours) ? raw.colours : []).flatMap(ink).slice(0, MOST_COLOURS), icing = ink(raw.icing)[0], st = isObj(raw.stood) ? raw.stood : {};
  const model = typeof raw.model === 'string' && modelOf(raw.model) ? raw.model : undefined, shape = typeof raw.shape === 'string' && shapeOf(raw.shape) ? raw.shape : undefined;
  return {
    v: 1, from: raw.from === 'model' ? 'model' : 'drawing', line: line.length > 2 ? line : [], ...(shape ? { shape } : {}), mirror: raw.mirror !== false, build: raw.build === 'parts' || raw.build === 'turned' ? raw.build : 'auto', ...(model ? { model } : {}),
    stood: { up: st.up === 'y' || st.up === 'x' ? st.up : 'z', ...(st.flip === true ? { flip: true } : {}), turn: ([0, 1, 2, 3] as const).find((t) => t === st.turn) ?? 0 },
    title: cleanTitle(typeof raw.title === 'string' ? raw.title : base.title), sizeCm: num(raw.sizeCm, SIZE.min, SIZE.max) ?? base.sizeCm, yarnId: typeof raw.yarnId === 'string' && hatYarn(raw.yarnId) ? raw.yarnId : base.yarnId,
    gauges, colours: colours.length ? colours : base.colours, ...(icing ? { icing } : {}), units: raw.units === 'in' ? 'in' : 'cm', terms: raw.terms === 'UK' ? 'UK' : 'US',
  };
}

/* words */
export const toUnits = (cm: number, u: Units) => (u === 'cm' ? Math.round(cm * 10) / 10 : Math.round((cm / 2.54) * 10) / 10);
export const length = (cm: number, u: Units) => `${toUnits(cm, u).toFixed(1).replace(/\.0$/, '')} ${u}`;
/** Another side of the model up: the six sides in turn. */
export const tipped = (s: Stood): Stood => { const all: Stood[] = [{ up: 'z', turn: 0 }, { up: 'y', turn: 0 }, { up: 'x', turn: 0 }, { up: 'z', flip: true, turn: 0 }, { up: 'y', flip: true, turn: 0 }, { up: 'x', flip: true, turn: 0 }], i = all.findIndex((x) => x.up === s.up && !!x.flip === !!s.flip); return all[(i + 1) % 6]; };
export const turnedOnce = (s: Stood): Stood => ({ ...s, turn: ((s.turn + 1) % 4) as Stood['turn'] });
