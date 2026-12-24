/**
 * The lace ball page's state: the design, the balloon's colour, units, terms, and what the person has settled. Pure.
 * What is stored is read through `cleanBallsState`, so a file from another version, or a broken one, still opens.
 */
import {
  BALL_STYLES, ballThreads, CONSTRUCTIONS, IDEAS, leastOf, mostOf, SIZES, withChoice,
  type BallColor, type BallDesign, type BallKeep, type BallStyle, type Construction, type Idea,
} from '@/core/ball';
import { eachColor, takes, THREADS, type ColorKey } from './threads';
import { balloonFor, balloonOf, contrast, secondFor, unlike } from './words';

export const STATE_KEY = 'balls:state';
export type Units = 'cm' | 'in';
/** What can be settled: "Surprise me" leaves it as it is. */
export type Settled = 'diameterCm' | 'construction' | 'idea' | 'order' | 'threadId' | ColorKey;
export const SETTLED: readonly Settled[] = ['diameterCm', 'construction', 'idea', 'order', 'threadId', ...THREADS.map((t) => t.key)];

export interface BallsState {
  v: 1;
  design: BallDesign;
  /** The balloon's colour in the picture. */
  balloon: string;
  units: Units;
  terms: 'US' | 'UK';
  mine: Partial<Record<Settled, true>>;
  /** The number of the variation, as long as it is shown unchanged. */
  seed?: number;
}

const START: BallStyle = BALL_STYLES[0];
export const initialBallsState = (): BallsState => ({ v: 1, design: structuredClone(START.design), balloon: balloonOf(START), units: 'cm', terms: 'US', mine: {} });

/** A design to start from. Size, thread and colours the person has chosen stay; the rest is the design's. A second colour goes only to a design that has one. */
export function withStyle(s: BallsState, style: BallStyle): BallsState {
  const d = s.design, from = structuredClone(style.design), { construction: _c, idea: _i, order: _o, ...mine } = s.mine;
  if (mine.second && !from.second) delete mine.second;
  let design = withChoice({ ...from, ...(mine.threadId ? { threadId: d.threadId } : {}), ...(mine.color ? { color: d.color } : {}), ...(mine.second && d.second ? { second: d.second } : {}) }, mine.diameterCm ? { diameterCm: d.diameterCm } : {});
  // (its own size need not be a quarter of a centimetre)
  if (!mine.diameterCm) design.diameterCm = from.diameterCm;
  design = told(design, mine, [from.color, from.second]);
  return { ...s, design, balloon: mine.color || mine.second ? balloonFor(design.color.hex, 0, design.second?.hex) : balloonOf(style), mine, seed: undefined };
}
/** Two colours that can be told apart: where they cannot, the one the person has not chosen gives way, to one of `among` or a plain one. */
function told(d: BallDesign, mine: BallsState['mine'], among: readonly (BallColor | undefined)[] = []): BallDesign {
  if (!d.second || unlike(d.color.hex, d.second.hex) || (mine.color && mine.second)) return d;
  const stays = mine.second ? d.second : d.color, other = among.find((c) => c && unlike(c.hex, stays.hex)) ?? secondFor(stays.hex);
  return mine.second ? { ...d, color: other } : { ...d, second: other };
}
/** One of the designs as it is, with its own size, thread, colour and balloon, whatever was settled before; null when there is none of that name. */
export function openDesign(id: string, now: BallsState): BallsState | null {
  const s = BALL_STYLES.find((x) => x.id === id);
  return s ? { ...initialBallsState(), units: now.units, terms: now.terms, design: structuredClone(s.design), balloon: balloonOf(s) } : null;
}
/** Which of the designs is shown, unchanged but for size, thread and colour. */
export const styleShown = (d: BallDesign): string | undefined => BALL_STYLES.find((s) => s.design.idea === d.idea && s.design.construction === d.construction && s.design.order === d.order && (s.design.form ?? 0) === (d.form ?? 0) && !s.design.picots === !d.picots)?.id;

/** A change by the person: the design is no longer the variation it came from, and what was changed is settled. */
export function change(s: BallsState, patch: Partial<BallDesign>): BallsState {
  let design = withChoice(s.design, patch); const mine = { ...s.mine };
  for (const k of SETTLED) if (k in patch) mine[k] = true;
  for (const t of THREADS) if (t.key in patch && !patch[t.key]) { delete mine[t.key]; if (t.key !== 'color') delete design[t.key]; }
  // stripes are there for two colours
  if (patch.idea === 'stripes' && !design.second) design.second = secondFor(design.color.hex);
  design = told(design, mine, [s.design.color, s.design.second]);
  // what had to give way is not settled any longer
  for (const k of ['construction', 'idea', 'order'] as const) if (!(k in patch) && design[k] !== s.design[k]) delete mine[k];
  const { seed: _s, ...plain } = design;
  const hue = plain.color.hex !== s.design.color.hex ? !s.mine.color : shownSecond(plain) !== shownSecond(s.design) && !s.mine.second;
  return { ...s, design: plain, mine, seed: undefined, ...(hue ? { balloon: stands(s.balloon, plain.color.hex, shownSecond(plain)) } : {}) };
}
const shownSecond = (d: BallDesign) => (THREADS.some((t) => t.key === 'second' && takes(t, d.idea)) ? d.second?.hex : undefined);
/** The balloon as it is, unless a new thread cannot be seen on it. */
const stands = (balloon: string, thread: string, second?: string) => (seen(balloon, thread) && (!second || unlike(balloon, second)) ? balloon : balloonFor(thread, 0, second));
export const seen = (balloon: string, thread: string): boolean => contrast(balloon, thread) >= 1.8;

export const settle = (s: BallsState, k: Settled, on: boolean): BallsState => { const mine = { ...s.mine }; if (on) mine[k] = true; else delete mine[k]; return { ...s, mine }; };
/** What "Surprise me" keeps. */
export function keepOf(s: BallsState): BallKeep {
  const d = s.design, m = s.mine;
  return {
    ...(m.diameterCm ? { diameterCm: d.diameterCm } : {}), ...(m.construction ? { construction: d.construction } : {}), ...(m.idea ? { idea: d.idea } : {}),
    // (repeats count something else in a spiral, so they are kept only together with the way it is made)
    ...(m.order && (m.construction || m.idea) ? { order: d.order } : {}), ...(m.threadId ? { threadId: d.threadId } : {}), ...Object.fromEntries(THREADS.flatMap((t) => (m[t.key] && d[t.key] ? [[t.key, d[t.key]]] : []))),
  };
}
/** The variation with this number, drawn already. */
export function surprised(s: BallsState, seed: number, design: BallDesign): BallsState {
  const { seed: _s, ...d } = design, second = shownSecond(d);
  // (a second colour the person has chosen waits while the idea drawn has no use for it)
  if (s.mine.second && !d.second && s.design.second) d.second = s.design.second;
  return { ...s, design: d, balloon: s.mine.color && (!second || unlike(s.balloon, second)) ? s.balloon : balloonFor(d.color.hex, seed, second), seed };
}

/** A name that the header line of a pattern can carry. */
export const cleanName = (name: string) => name.replace(/[^\p{L}\p{N} '’-]/gu, '').replace(/\s+/g, ' ').slice(0, 24);
export const cleanTitle = (t: string) => t.replace(/[\r\n#]+/g, ' ').slice(0, 60);
/** The design to work out: names that are left empty get a plain one, and a colour the idea has no use for is left out. */
export function designOf(s: BallsState): BallDesign {
  const d: BallDesign = { ...eachColor(s.design, (c, t) => ({ ...c, name: c.name.trim() || `Colour ${t.mark}` })), title: s.design.title.trim() || 'Lace ball', ...(s.seed === undefined ? {} : { seed: s.seed }) };
  for (const t of THREADS) if (t.key !== 'color' && !takes(t, d.idea)) delete d[t.key];
  return d;
}

/* reading what was stored */
type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const num = (x: unknown, lo: number, hi: number): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : undefined);
const HEX = /^#[0-9a-f]{6}$/i;
const color = (x: unknown): BallColor | null => (isObj(x) && typeof x.hex === 'string' && HEX.test(x.hex) ? { name: cleanName(typeof x.name === 'string' ? x.name : '').trim() || 'Colour A', hex: x.hex.toLowerCase() } : null);

/** A design from a file, or null when it is none. Numbers out of range are brought in; an idea this version does not know is refused. */
export function cleanDesign(r: unknown): BallDesign | null {
  if (!isObj(r) || !IDEAS.includes(r.idea as Idea) || !CONSTRUCTIONS.includes(r.construction as Construction)) return null;
  const c = color(r.color), size = num(r.diameterCm, SIZES.least, SIZES.most); if (!c || size === undefined) return null;
  const hook = num(r.hookMm, 0.6, 6), base: BallDesign = {
    title: cleanTitle(typeof r.title === 'string' ? r.title : '').trim() || 'Lace ball', threadId: ballThreads().some((t) => t.id === r.threadId) ? (r.threadId as string) : START.design.threadId, ...(hook === undefined ? {} : { hookMm: hook }),
    diameterCm: size, order: Math.round(num(r.order, 1, 40) ?? 8), construction: r.construction as Construction, idea: r.idea as Idea,
    ...(typeof r.form === 'number' && Number.isInteger(r.form) && r.form > 0 ? { form: r.form } : {}), ...(r.picots === true ? { picots: true } : {}), color: c,
  };
  for (const t of THREADS) if (t.key !== 'color') { const x = color(r[t.key]); if (x) base[t.key] = x; }
  // (a design's own size need not be a quarter of a centimetre)
  const d = withChoice(base, {});
  return { ...d, diameterCm: Math.min(mostOf(d.idea, d.threadId), Math.max(leastOf(d.idea, d.threadId), size)) };
}
export function cleanBallsState(raw: unknown): BallsState {
  const base = initialBallsState();
  if (!isObj(raw) || raw.v !== 1) return base;
  const design = cleanDesign(raw.design);
  if (!design) return base;
  const m = isObj(raw.mine) ? raw.mine : {}, seed = num(raw.seed, 0, 0xffffffff);
  return {
    v: 1, design, balloon: typeof raw.balloon === 'string' && HEX.test(raw.balloon) ? raw.balloon.toLowerCase() : balloonFor(design.color.hex, 0, shownSecond(design)), units: raw.units === 'in' ? 'in' : 'cm', terms: raw.terms === 'UK' ? 'UK' : 'US',
    mine: Object.fromEntries(SETTLED.filter((k) => m[k] === true).map((k) => [k, true])), ...(seed === undefined ? {} : { seed: Math.floor(seed) }),
  };
}

/** The page as it was for a pattern saved from it, or null for any other pattern. The saved text is never changed by this. */
export function savedBall(saved: { generator: string; input: unknown } | undefined, now: BallsState): BallsState | null {
  if (saved?.generator !== 'ball' || !isObj(saved.input)) return null;
  const i = saved.input, s = cleanBallsState({ v: 1, design: i.design, balloon: i.balloon, units: now.units, terms: i.terms, mine: {}, seed: isObj(i.design) ? i.design.seed : undefined });
  return cleanDesign(i.design) ? s : null;
}
