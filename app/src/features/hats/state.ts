/**
 * The hat designer's state: the design, the gauges typed so far, units and what "Surprise me" may not change. Pure.
 * What is stored is read through `cleanHatsState`, so a file from another version, or a broken one, still opens.
 */
import {
  FLAP_DEEP, FLAP_WIDE, HAT_STYLES, HEAD_SIZES, SIZE_IDS, TEXTURE_KINDS, TEXTURE_ROWS, colorGap, hatStyle, hatYarn, planHat, randomHat, tiesAllowed, usualLength,
  type FlapDesign, type HatColor, type HatDesign, type HatKeep, type SizeId, type Stripe, type StyleId, type TextureBand,
} from '@/core/hat';

export const STATE_KEY = 'hats:state';
export type Units = 'cm' | 'in';
export interface GaugeDraft { stitches?: number; rows?: number; hookMm?: number }

export interface HatsState {
  v: 1;
  /** Without gauge, hook and length: those are worked out by `designOf`. */
  design: HatDesign;
  /** Gauges typed so far, one per yarn and stitch: a gauge holds for the stitch it was measured in. */
  gauges: Record<string, GaugeDraft>;
  /** Length as a share of the usual one, so that it grows with the head. */
  long: number;
  units: Units;
  /** Set by the person: a style or "Surprise me" leaves it as it is. */
  mine: { size?: boolean; yarn?: boolean };
  /** The number of the variation, as long as it is shown unchanged. */
  seed?: number;
}

export const MAX_COLORS = 5, MAX_STRIPES = 6, MAX_BANDS = 2;
export const LONG = { min: 0.75, max: 1.35 } as const;

const fresh = (design: HatDesign): HatsState => ({ v: 1, design: structuredClone(design), gauges: {}, long: 1, units: 'cm', mine: {} });
export const initialHatsState = (): HatsState => fresh(hatStyle('beanie').design);

export const gaugeKey = (d: Pick<HatDesign, 'yarnId' | 'stitch'>) => `${d.yarnId} ${d.stitch}`;
export const gaugeDraft = (s: HatsState): GaugeDraft => s.gauges[gaugeKey(s.design)] ?? {};

/** The design to work out: the person's gauge once both numbers are there, and the length for this head. */
export function designOf(s: HatsState): HatDesign {
  const g = gaugeDraft(s), own = !!g.stitches && !!g.rows;
  return {
    ...s.design, title: s.design.title.trim() || 'Hat', colors: s.design.colors.map((c) => ({ ...c, name: c.name.trim() || `Colour ${c.key}` })),
    ...(own ? { gauge: { stitches: g.stitches!, rows: g.rows! }, ...(g.hookMm ? { hookMm: g.hookMm } : {}) } : {}),
    ...(s.long === 1 ? {} : { lengthCm: Math.round(usualLength(s.design) * s.long * 100) / 100 }),
  };
}

/** Another look on the same head and in the same yarn, if the person has chosen those. */
export function withStyle(s: HatsState, id: StyleId): HatsState {
  const from = structuredClone(hatStyle(id).design), d = s.design, baby = (x: HatDesign) => (x.headCm === undefined ? !!HEAD_SIZES.find((h) => h.id === x.size)?.baby : x.headCm < 46.5);
  // a baby cap starts in a baby size, unless a baby size is already chosen
  const size = s.mine.size && (id !== 'baby' || baby(d)) ? { size: d.size, ...(d.headCm === undefined ? {} : { headCm: d.headCm }) } : {};
  return { ...s, design: { ...from, ...size, ...(s.mine.yarn ? { yarnId: d.yarnId } : {}) }, long: 1, seed: undefined };
}

/** What "Surprise me" keeps: the head and the yarn the person has chosen, and the stitch if its gauge is theirs. */
export function keepOf(s: HatsState): HatKeep {
  const d = designOf(s);
  return {
    ...(s.mine.size ? { size: d.size, ...(d.headCm === undefined ? {} : { headCm: d.headCm }) } : {}),
    ...(s.mine.yarn || d.gauge ? { yarnId: d.yarnId } : {}),
    ...(d.gauge ? { gauge: d.gauge, stitch: d.stitch, ...(d.hookMm ? { hookMm: d.hookMm } : {}) } : {}),
  };
}
export function surprise(s: HatsState, seed: number): HatsState {
  const { gauge: _g, hookMm: _h, ...design } = randomHat(seed, keepOf(s));
  return { ...s, design, long: 1, seed };
}

/** The design this hat still is, whatever its name: with the person's size and yarn, but nothing else changed. */
export function styleShown(s: HatsState): StyleId | undefined {
  if (s.seed !== undefined || s.long !== 1) return undefined;
  const mark = (d: HatDesign) => JSON.stringify(Object.entries({ ...d, title: '' }).filter(([, v]) => v !== undefined).sort(([a], [b]) => (a < b ? -1 : 1)));
  return HAT_STYLES.find((x) => mark(withStyle(s, x.id).design) === mark(s.design))?.id;
}

/** What the person has chosen is given up again: "Surprise me" and a design may change it. */
export function letGo(s: HatsState, what: keyof HatsState['mine']): HatsState {
  const { [what]: _, ...mine } = s.mine;
  return { ...s, mine };
}

/** An edit: the design is no longer the variation it came from. A smaller head loses its ties for good. */
export const edit = (s: HatsState, patch: Partial<HatDesign>): HatsState => ({ ...s, design: safe(prune({ ...s.design, ...patch })), seed: undefined });

function safe(d: HatDesign): HatDesign {
  if (!d.flaps?.ties || tiesAllowed(d)) return d;
  const { ties: _t, ...flaps } = d.flaps;
  return { ...d, flaps };
}
/** The flaps with this changed; what is as usual is not written down. */
export const flapsWith = (f: FlapDesign, patch: Partial<FlapDesign>): FlapDesign => {
  const n = { ...f, ...patch };
  return { ...(n.width && n.width !== 1 ? { width: n.width } : {}), ...(n.depth && n.depth !== 1 ? { depth: n.depth } : {}), ...(n.color ? { color: n.color } : {}), ...(n.ties ? { ties: true } : {}) };
};

/** Without the keys that are not set, so that equal designs are equal. */
function prune(d: HatDesign): HatDesign {
  return Object.fromEntries(Object.entries(d).filter(([, v]) => v !== undefined)) as unknown as HatDesign;
}

/* colours */
const KEYS = 'ABCDEFGH';
const MORE: readonly [string, string][] = [['Cream', '#f2e9d5'], ['Rust', '#b85c38'], ['Forest', '#3c5a47'], ['Mustard', '#d3a02f'], ['Navy', '#2f4460'], ['Dusty pink', '#cf9a9d']];
/** One more colour: the one that stands out most from those there are. */
export function addColor(d: HatDesign): Partial<HatDesign> {
  const key = [...KEYS].find((k) => !d.colors.some((c) => c.key === k))!, gap = (hex: string) => Math.min(...d.colors.map((c) => colorGap(c.hex, hex)));
  const [name, hex] = MORE.reduce((a, b) => (gap(b[1]) > gap(a[1]) ? b : a));
  return { colors: [...d.colors, { key, name, hex }] };
}
/** What was worked in that colour takes the first one that is left; stripes in it go. */
export function removeColor(d: HatDesign, key: string): Partial<HatDesign> {
  const colors = d.colors.filter((c) => c.key !== key), first = colors[0].key;
  const repeat = d.repeat?.colors.includes(key) ? d.repeat.colors.map((c, i) => [c, d.repeat!.rounds[i]] as const).filter(([c]) => c !== key) : null;
  return {
    colors, brimColor: d.brimColor === key ? first : d.brimColor, stripes: d.stripes?.filter((s) => s.color !== key),
    textures: d.textures?.map((t) => { if (t.color !== key) return t; const { color: _c, ...rest } = t; return rest; }),
    ...(d.flaps?.color === key ? { flaps: flapsWith(d.flaps, { color: undefined }) } : {}),
    ...(repeat ? { repeat: new Set(repeat.map(([c]) => c)).size > 1 ? { ...d.repeat!, colors: repeat.map(([c]) => c), rounds: repeat.map(([, n]) => n) } : undefined } : {}),
  };
}
/** A name that the header line of a pattern can carry (letters, digits, spaces; no ; or #). */
export const cleanName = (name: string) => name.replace(/[^\p{L}\p{N} '’-]/gu, '').replace(/\s+/g, ' ').slice(0, 24);
export const cleanTitle = (t: string) => t.replace(/[\r\n#]+/g, ' ').slice(0, 60);

/** A stripe where there is room for it: halfway between the last one and the edge. */
export function addStripe(d: HatDesign): Partial<HatDesign> {
  const have = d.stripes ?? [], last = have.length ? Math.max(...have.map((s) => s.at)) : 0.2;
  const color = d.colors.find((c) => c.key !== d.colors[0].key)?.key ?? d.colors[0].key;
  return { stripes: [...have, { color: have[have.length - 1]?.color ?? color, at: Math.round(100 * Math.min(1, last + (1 - last) / 2)) / 100, rounds: d.stitch === 'sc' ? 2 : 1 }], repeat: undefined };
}

/** Why a choice cannot be made as things are, or null when it can. */
export function refusal(d: HatDesign, patch: Partial<HatDesign>): string | null {
  try {
    const p = planHat(prune({ ...d, ...patch }));
    return p.warnings.some((w) => /left out|alone are longer/.test(w)) ? 'There is no room for it in this hat. A longer hat or a narrower brim makes room.' : null;
  } catch (e) { return e instanceof Error ? e.message : 'This does not fit.'; }
}

/* reading what was stored */
type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const num = (x: unknown, lo: number, hi: number): number | undefined => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : undefined);
const one = <T extends string>(x: unknown, of: readonly T[], or: T): T => (of.includes(x as T) ? (x as T) : or);
const list = (x: unknown): Obj[] => (Array.isArray(x) ? x.filter(isObj) : []);
const HEX = /^#[0-9a-f]{6}$/i;

export function cleanHatsState(raw: unknown): HatsState {
  const base = initialHatsState();
  if (!isObj(raw) || raw.v !== 1 || !isObj(raw.design)) return base;
  const r = raw.design, colors: HatColor[] = [];
  for (const c of list(r.colors)) {
    const key = typeof c.key === 'string' && /^[A-H]$/.test(c.key) ? c.key : null;
    if (key && !colors.some((x) => x.key === key) && typeof c.hex === 'string' && HEX.test(c.hex) && colors.length < MAX_COLORS) colors.push({ key, name: cleanName(typeof c.name === 'string' ? c.name : '').trim() || `Colour ${key}`, hex: c.hex.toLowerCase() });
  }
  if (!colors.length) return base;
  const has = (k: unknown): k is string => colors.some((c) => c.key === k);
  const brim = one(r.brim, ['plain', 'rib', 'folded', 'rolled', 'bucket', 'sun'] as const, 'plain');
  const stripes = list(r.stripes).filter((s) => has(s.color)).slice(0, MAX_STRIPES).map((s): Stripe => ({ color: s.color as string, at: num(s.at, 0, 1) ?? 0.5, rounds: Math.round(num(s.rounds, 1, 40) ?? 1) }));
  const textures = list(r.textures).filter((t) => TEXTURE_KINDS.includes(t.kind as TextureBand['kind'])).slice(0, MAX_BANDS).map((t): TextureBand => {
    const kind = t.kind as TextureBand['kind'], [lo, hi] = TEXTURE_ROWS[kind];
    return { kind, at: num(t.at, 0, 1) ?? 0.5, rows: Math.round(num(t.rows, lo, hi) ?? lo), ...(t.close === true ? { close: true } : {}), ...(has(t.color) ? { color: t.color } : {}) };
  });
  const rep = isObj(r.repeat) && Array.isArray(r.repeat.colors) && Array.isArray(r.repeat.rounds) ? r.repeat : null;
  const repColors = rep ? (rep.colors as unknown[]).filter(has).slice(0, 6) : [];
  const flaps = isObj(r.flaps) ? flapsWith({}, { width: num(r.flaps.width, FLAP_WIDE.min, FLAP_WIDE.max), depth: num(r.flaps.depth, FLAP_DEEP.min, FLAP_DEEP.max), color: has(r.flaps.color) ? r.flaps.color : undefined, ties: r.flaps.ties === true }) : undefined;
  const head = num(r.headCm, 15, 80), ease = num(r.easePct, -20, 25), depth = num(r.brimDepth, 0.4, 1.8);
  const design: HatDesign = safe({
    title: cleanTitle(typeof r.title === 'string' ? r.title : '').trim() || base.design.title,
    size: one(r.size, SIZE_IDS as readonly SizeId[], 'adult-m'), ...(head === undefined ? {} : { headCm: head }),
    fit: one(r.fit, ['snug', 'regular', 'slouchy'] as const, 'regular'), ...(ease === undefined ? {} : { easePct: ease }),
    yarnId: typeof r.yarnId === 'string' && hatYarn(r.yarnId) ? r.yarnId : base.design.yarnId,
    stitch: one(r.stitch, ['sc', 'hdc', 'dc'] as const, 'hdc'), crown: one(r.crown, ['round', 'star', 'spiral'] as const, 'round'), brim,
    ...(r.rib === 1 || r.rib === 2 ? { rib: r.rib } : {}), ...(depth === undefined ? {} : { brimDepth: depth }), colors,
    ...(has(r.brimColor) ? { brimColor: r.brimColor } : {}), ...(stripes.length ? { stripes } : {}), ...(textures.length ? { textures } : {}),
    ...(rep && repColors.length > 1 ? { repeat: { colors: repColors, rounds: repColors.map((_, i) => Math.round(num((rep.rounds as unknown[])[i], 1, 12) ?? 1)), from: rep.from === 'crown' ? 'crown' as const : 'sides' as const } } : {}),
    ...(flaps ? { flaps } : {}),
  });
  const gauges: Record<string, GaugeDraft> = {};
  if (isObj(raw.gauges)) for (const [k, g] of Object.entries(raw.gauges).slice(0, 40)) {
    if (!isObj(g) || !hatYarn(k.split(' ')[0]) || !/ (sc|hdc|dc)$/.test(k)) continue;
    const stitches = num(g.stitches, 2, 80), rows = num(g.rows, 1, 90), hookMm = num(g.hookMm, 0.6, 25);
    gauges[k] = { ...(stitches ? { stitches } : {}), ...(rows ? { rows } : {}), ...(hookMm ? { hookMm } : {}) };
  }
  const mine = isObj(raw.mine) ? raw.mine : {};
  const seed = num(raw.seed, 0, 0xffffffff);
  return {
    v: 1, design, gauges, long: num(raw.long, LONG.min, LONG.max) ?? 1, units: raw.units === 'in' ? 'in' : 'cm',
    mine: { ...(mine.size === true ? { size: true } : {}), ...(mine.yarn === true ? { yarn: true } : {}) }, ...(seed === undefined ? {} : { seed: Math.floor(seed) }),
  };
}

/* words */
export const toUnits = (cm: number, u: Units) => (u === 'cm' ? Math.round(cm * 10) / 10 : Math.round((cm / 2.54) * 10) / 10);
export const fromUnits = (v: number, u: Units) => (u === 'cm' ? v : v * 2.54);
export const length = (cm: number, u: Units) => `${toUnits(cm, u).toFixed(1).replace(/\.0$/, '')} ${u}`;
