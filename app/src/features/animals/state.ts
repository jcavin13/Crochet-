/**
 * The animal page's state: the design, the gauges typed so far, units, terms, and what "Surprise me" keeps. Pure.
 * What is stored is read through `cleanAnimalsState`, so a file from another version, or a broken one, still opens.
 */
import {
  animal, ARMS, choose, coloursOf, EARS, EXTRAS, LEGS, LOOKS, MUZZLES, PARTS, POSTURES, randomAnimal, ROLES, settled, setsOf, SPECIES, TAILS,
  type AnimalDesign, type AnimalKeep, type Colour, type Cross, type Extra, type Proportions, type Role, type Species,
} from '@/core/animal';
import { hatYarn } from '@/core/hat';

export const STATE_KEY = 'animals:state';
export type Units = 'cm' | 'in';
export interface GaugeDraft { stitches?: number; rows?: number; hookMm?: number }
/** What "Surprise me" can leave as it is. */
export const KEEPS = ['animal', 'size', 'colours'] as const;
export type Keep = (typeof KEEPS)[number];

export interface AnimalsState {
  v: 1;
  /** The page has one view now, with the sixteen in a row. This is still kept as it was, for a copy of the app from before that: 'start' was the sixteen alone, 'make' the animal chosen. */
  view: 'start' | 'make';
  /** an animal has been chosen or changed before, so there is one to go back to */
  begun: boolean;
  /** Without gauge and hook: those are worked out by `designOf`. */
  design: AnimalDesign;
  /** Gauges typed so far, one per yarn. */
  gauges: Record<string, GaugeDraft>;
  units: Units;
  terms: 'US' | 'UK';
  keep: Partial<Record<Keep, true>>;
  /** The number of the surprise, as long as it is shown unchanged. */
  seed?: number;
}
export const initialAnimalsState = (): AnimalsState => ({ v: 1, view: 'start', begun: false, design: animal('bear'), gauges: {}, units: 'cm', terms: 'US', keep: {} });

/** Heights an animal can have (cm): small enough to hold in a hand, large enough for a child's arms. */
export const heightsOf = (s: Species): { min: number; max: number } => { const h = LOOKS[s].size; return { min: Math.max(6, Math.round(h * 0.5)), max: Math.round(h * 2.25) }; };
/** How far each part can be changed. */
export const PART = { min: 0.7, max: 1.4, step: 0.05 } as const;

export const gaugeDraft = (s: AnimalsState): GaugeDraft => s.gauges[s.design.yarnId] ?? {};
/** The design to work out: the person's gauge once both numbers are there, and plain names where none are written. */
export function designOf(s: AnimalsState): AnimalDesign {
  const d = s.design, g = gaugeDraft(s), own = !!g.stitches && !!g.rows;
  return {
    ...d, title: d.title.trim() || LOOKS[d.species].title, colours: Object.fromEntries(ROLES.map((r) => [r, { ...d.colours[r], name: d.colours[r].name.trim() || 'My colour' }])) as Record<Role, Colour>,
    ...(own ? { gauge: { stitches: g.stitches!, rows: g.rows! }, ...(g.hookMm ? { hookMm: g.hookMm } : {}) } : {}),
  };
}

/** Another animal, as it comes. Yarn, gauge and the kind of eyes stay; size and colours only when they are kept. */
export function pick(s: AnimalsState, species: Species): AnimalsState {
  const d = s.design, { min, max } = heightsOf(species), next = animal(species, { yarnId: d.yarnId, eyes: d.eyes, ...(s.keep.size ? { sizeCm: Math.max(min, Math.min(max, d.sizeCm)) } : {}), ...(s.keep.colours ? { colours: d.colours } : {}) });
  return { ...s, view: 'make', begun: true, design: next, seed: undefined };
}
/** A change by the person: the design is no longer the surprise it came from; a size or a colour chosen is kept from then on. */
export function change(s: AnimalsState, patch: Partial<AnimalDesign>): AnimalsState {
  const keep = { ...s.keep, ...('sizeCm' in patch || 'yarnId' in patch ? { size: true as const } : {}), ...('colours' in patch ? { colours: true as const } : {}) };
  return { ...s, design: choose(s.design, patch), keep, seed: undefined };
}
export const resize = (s: AnimalsState, part: keyof Proportions, v: number): AnimalsState => change(s, { proportions: { ...s.design.proportions, [part]: Math.round(v * 100) / 100 } });
export const gauged = (s: AnimalsState, patch: GaugeDraft): AnimalsState => {
  const g = Object.fromEntries(Object.entries({ ...gaugeDraft(s), ...patch }).filter(([, v]) => v)) as GaugeDraft;
  return { ...s, gauges: { ...s.gauges, [s.design.yarnId]: g }, keep: { ...s.keep, size: true }, seed: undefined };
};
export const keeping = (s: AnimalsState, k: Keep, on: boolean): AnimalsState => { const keep = { ...s.keep }; if (on) keep[k] = true; else delete keep[k]; return { ...s, keep }; };

/** What "Surprise me" is told to keep. The yarn is always the person's, for the pattern has to fit what is in the basket. */
export function keepOf(s: AnimalsState): AnimalKeep {
  const d = s.design;
  return { yarn: { yarnId: d.yarnId }, eyes: d.eyes, ...(s.keep.animal ? { species: d.species } : {}), ...(s.keep.size ? { sizeCm: d.sizeCm } : {}), ...(s.keep.colours ? { colours: d.colours } : {}) };
}
export const surprised = (s: AnimalsState, seed: number, design = randomAnimal(seed, keepOf(s))): AnimalsState => {
  const { gauge: _g, hookMm: _h, ...d } = design, { min, max } = heightsOf(d.species);
  return { ...s, view: 'make', begun: true, design: { ...d, sizeCm: Math.max(min, Math.min(max, d.sizeCm)) }, seed };
};

/** Which of an animal's colour sets is on, if any. */
export const setShown = (d: AnimalDesign): string | undefined => setsOf(d.species).find((x) => ROLES.every((r) => x.colours[r].hex === d.colours[r].hex))?.id;

/** A name that the header line of a pattern can carry. */
export const cleanName = (name: string) => name.replace(/[^\p{L}\p{N} '’-]/gu, '').replace(/\s+/g, ' ').slice(0, 24);
export const cleanTitle = (t: string) => t.replace(/[\r\n#]+/g, ' ').slice(0, 60);

/* reading what was stored */
type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const num = (x: unknown, lo: number, hi: number): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : undefined);
const one = <T extends string>(x: unknown, of: readonly T[], or: T): T => (of.includes(x as T) ? (x as T) : or);
const HEX = /^#[0-9a-f]{6}$/i;

/** Whose each part of a baby of two kinds is (page Breeding), or undefined. */
function cleanCross(r: unknown): Cross | undefined {
  if (!isObj(r) || !isObj(r.parts)) return undefined;
  const p = r.parts; if (!PARTS.every((k) => SPECIES.includes(p[k] as Species))) return undefined;
  const second = Array.isArray(r.second) ? PARTS.filter((k) => (r.second as unknown[]).includes(k)) : [];
  return { parts: Object.fromEntries(PARTS.map((k) => [k, p[k]])) as Cross['parts'], ...(second.length ? { second } : {}) };
}
/** A design from a file, or null when it is none. Choices this version does not know become the animal's own; numbers are brought into range. */
export function cleanDesign(r: unknown): AnimalDesign | null {
  if (!isObj(r) || !SPECIES.includes(r.species as Species)) return null;
  const species = r.species as Species, own = animal(species), { min, max } = heightsOf(species), given = isObj(r.colours) ? r.colours : {}, base = coloursOf(species), p = isObj(r.proportions) ? r.proportions : {};
  const low = own.posture === 'low' || own.posture === 'arms', cross = cleanCross(r.cross), allExtras: readonly Extra[] = cross ? [...EXTRAS, 'shell'] : EXTRAS;
  const d: AnimalDesign = {
    title: cleanTitle(typeof r.title === 'string' ? r.title : '').trim() || own.title, species, ...(cross ? { cross } : {}), sizeCm: num(r.sizeCm, min, max) ?? own.sizeCm, yarnId: typeof r.yarnId === 'string' && hatYarn(r.yarnId) ? r.yarnId : own.yarnId,
    posture: low ? own.posture : one(r.posture, POSTURES.filter((x) => x !== 'low' && x !== 'arms'), own.posture), ...(r.onePiece === true ? { onePiece: true } : {}),
    ears: one(r.ears, EARS, own.ears), muzzle: one(r.muzzle, MUZZLES, own.muzzle), arms: one(r.arms, ARMS, own.arms), legs: cross && r.legs === 'eight' ? 'eight' : one(r.legs, LEGS, own.legs), ...(r.feet === 'round' || r.feet === 'flat' ? { feet: r.feet } : {}), tail: one(r.tail, TAILS, own.tail),
    extras: Array.isArray(r.extras) ? [...new Set((r.extras as unknown[]).filter((x): x is Extra => allExtras.includes(x as Extra)))] : own.extras, ...(r.wingSize === 'small' || r.wingSize === 'large' ? { wingSize: r.wingSize } : {}),
    proportions: Object.fromEntries((Object.keys(own.proportions) as (keyof Proportions)[]).map((k) => [k, num(p[k], PART.min, PART.max) ?? 1])) as unknown as Proportions, eyes: one(r.eyes, ['safety', 'stitched'] as const, 'safety'),
    colours: Object.fromEntries(ROLES.map((k) => { const c = given[k]; return [k, isObj(c) && typeof c.hex === 'string' && HEX.test(c.hex) ? { name: cleanName(typeof c.name === 'string' ? c.name : '').trim() || 'My colour', hex: c.hex.toLowerCase() } : base[k]]; })) as Record<Role, Colour>,
  };
  // (what one choice leaves out of another stays in the design; an animal that cannot be made at all does not)
  try { settled(d); } catch { return null; }
  return d;
}
export function cleanAnimalsState(raw: unknown): AnimalsState {
  const base = initialAnimalsState();
  if (!isObj(raw) || raw.v !== 1) return base;
  const design = cleanDesign(raw.design);
  if (!design) return base;
  const gauges: Record<string, GaugeDraft> = {};
  if (isObj(raw.gauges)) for (const [k, g] of Object.entries(raw.gauges).slice(0, 40)) {
    if (!isObj(g) || !hatYarn(k)) continue;
    const stitches = num(g.stitches, 4, 80), rows = num(g.rows, 4, 90), hookMm = num(g.hookMm, 0.6, 25);
    gauges[k] = { ...(stitches ? { stitches } : {}), ...(rows ? { rows } : {}), ...(hookMm ? { hookMm } : {}) };
  }
  const k = isObj(raw.keep) ? raw.keep : {}, seed = num(raw.seed, 0, 0xffffffff);
  return {
    v: 1, view: raw.view === 'make' ? 'make' : 'start', begun: raw.begun === true, design, gauges, units: raw.units === 'in' ? 'in' : 'cm', terms: raw.terms === 'UK' ? 'UK' : 'US',
    keep: Object.fromEntries(KEEPS.filter((x) => k[x] === true).map((x) => [x, true])), ...(seed === undefined ? {} : { seed: Math.floor(seed) }),
  };
}

/** The page as it was for a pattern saved from it, or null for any other pattern. The saved text is never changed by this. */
export function savedAnimal(saved: { generator: string; input: unknown } | undefined, now: AnimalsState): AnimalsState | null {
  if (saved?.generator !== 'animal' || !isObj(saved.input)) return null;
  const i = saved.input, design = cleanDesign(i.design);
  if (!design) return null;
  const g = isObj(i.design) && isObj((i.design as Obj).gauge) ? ((i.design as Obj).gauge as Obj) : null, hook = isObj(i.design) ? num((i.design as Obj).hookMm, 0.6, 25) : undefined;
  return cleanAnimalsState({ v: 1, view: 'make', begun: true, design, units: now.units, terms: i.terms, gauges: { ...now.gauges, [design.yarnId]: g ? { stitches: g.stitches, rows: g.rows, hookMm: hook } : {} }, keep: {} });
}

/* words */
export const toUnits = (cm: number, u: Units) => (u === 'cm' ? Math.round(cm * 10) / 10 : Math.round((cm / 2.54) * 10) / 10);
export const length = (cm: number, u: Units) => `${toUnits(cm, u).toFixed(1).replace(/\.0$/, '')} ${u}`;
