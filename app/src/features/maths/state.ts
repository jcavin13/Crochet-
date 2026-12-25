/** The page's state: the piece, the choices for it, units and terms. What is stored is read with care. Pure. */
import { COLOUR_SETS, CORAL_FORMS, mathDesign, PIECES, settled, type MathDesign, type PieceId } from '@/core/maths';

export const STATE_KEY = 'maths:state';
export type Units = 'cm' | 'in';
export interface MathsState { v: 1; view: 'start' | 'make'; begun: boolean; design: MathDesign; units: Units; terms: 'US' | 'UK' }
export const initialMaths = (): MathsState => ({ v: 1, view: 'start', begun: false, design: mathDesign('mobius'), units: 'cm', terms: 'US' });

/** Another piece as it comes; the yarn stays, and so do colours that were chosen. */
export function pick(s: MathsState, piece: PieceId): MathsState {
  const own = mathDesign(piece), same = s.begun && s.design.colours !== mathDesign(s.design.piece).colours;
  return { ...s, view: 'make', begun: true, design: settled({ ...own, yarnId: s.design.yarnId, ...(same ? { colours: s.design.colours } : {}) }) };
}
export const change = (s: MathsState, patch: Partial<MathDesign>): MathsState => ({ ...s, design: settled({ ...s.design, ...patch }) });
export const cleanTitle = (t: string) => t.replace(/[\r\n#]+/g, ' ').slice(0, 60);

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
export function cleanDesign(r: unknown): MathDesign | null {
  if (!isObj(r) || !PIECES.includes(r.piece as PieceId)) return null;
  const own = mathDesign(r.piece as PieceId), num = (k: 'size' | 'every' | 'curl' | 'seed') => (typeof r[k] === 'number' ? (r[k] as number) : own[k]);
  return settled({
    piece: own.piece, size: num('size'), every: num('every'), curl: num('curl'), seed: num('seed'), form: CORAL_FORMS.includes(r.form as never) ? (r.form as MathDesign['form']) : own.form,
    yarnId: typeof r.yarnId === 'string' ? r.yarnId : own.yarnId, colours: COLOUR_SETS.some((c) => c.id === r.colours) ? (r.colours as string) : own.colours, ...(typeof r.title === 'string' && r.title.trim() ? { title: cleanTitle(r.title) } : {}),
  });
}
export function cleanMaths(raw: unknown): MathsState {
  const base = initialMaths(), d = isObj(raw) && raw.v === 1 ? cleanDesign(raw.design) : null;
  if (!isObj(raw) || !d) return base;
  return { v: 1, view: raw.view === 'make' ? 'make' : 'start', begun: raw.begun === true, design: d, units: raw.units === 'in' ? 'in' : 'cm', terms: raw.terms === 'UK' ? 'UK' : 'US' };
}
export function savedMaths(saved: { generator: string; input: unknown } | undefined, now: MathsState): MathsState | null {
  if (saved?.generator !== 'maths' || !isObj(saved.input)) return null;
  const d = cleanDesign(saved.input.design); return d && { ...now, view: 'make', begun: true, design: d, terms: saved.input.terms === 'UK' ? 'UK' : 'US' };
}
export const length = (mm: number, u: Units): string => (u === 'cm' ? `${(mm / 10).toFixed(mm < 100 ? 1 : 0).replace(/\.0$/, '')}` : `${(mm / 25.4).toFixed(1).replace(/\.0$/, '')}`);
/** '11 × 10 × 4 cm' */
export const sizeWords = (s: readonly number[], u: Units): string => `${s.map((v) => length(v, u)).join(' × ')} ${u}`;
export const newSeed = () => 1 + Math.floor(Math.random() * 9999);
