/**
 * "Surprise me": a hat from a seed. Same seed and same choices kept (size, yarn, gauge, stitch) → the same hat, and
 * the same text, for as long as HAT_GENERATOR_VERSION is the same (golden hashes in generate.test.ts). A draft is a
 * style, a palette and one idea for the sides; drafts with a fault (see `hatFaults`) are thrown away and drawn again
 * from the same stream. Pure; no DOM.
 *
 * Version 2 (2026-12-23): the hats of version 1, some of them with earflaps. `randomHat(seed, keep, 1)` still gives the
 * hats of version 1.
 */
import { prng } from '../generate/random';
import { flapsBarred } from './flaps';
import { planHat } from './plan';
import { headSize } from './sizes';
import { HatError, type BrimKind, type CrownKind, type HatColor, type HatDesign, type HatPlan, type FlapDesign, type HatStitch, type Stripe, type TextureBand } from './types';

export const HAT_GENERATOR_VERSION = 2;
export type HatGeneratorVersion = 1 | 2;

/** What the person has settled; everything else is drawn. */
export type HatKeep = Partial<Pick<HatDesign, 'size' | 'headCm' | 'yarnId' | 'hookMm' | 'gauge' | 'stitch'>>;

interface Palette { words: readonly string[]; /** The first two may be the main colour. */ colors: readonly (readonly [name: string, hex: string])[] }

/** Colours chosen to go together; any two that follow one another are far enough apart to be told from a distance. */
export const HAT_PALETTES: readonly Palette[] = [
  { words: ['Harbour', 'Lighthouse', 'Jetty'], colors: [['Navy', '#2f4460'], ['Oat', '#e8dcc3'], ['Signal red', '#b5443a']] },
  { words: ['Moorland', 'Heather', 'Thistle'], colors: [['Heather', '#8c7a9c'], ['Moss', '#5f6f4a'], ['Cream', '#f1e9d8']] },
  { words: ['Orchard', 'Windfall', 'Bramley'], colors: [['Leaf', '#7a9457'], ['Cream', '#f3ead6'], ['Apple', '#b9473c']] },
  { words: ['Ember', 'Bonfire', 'Hearth'], colors: [['Charcoal', '#46454a'], ['Rust', '#b85c38'], ['Honey', '#e0aa4e']] },
  { words: ['Tidal', 'Saltwater', 'Cove'], colors: [['Teal', '#3f7f84'], ['Sand', '#e2d2b0'], ['Deep sea', '#24485a']] },
  { words: ['Meadow', 'Hayfield', 'Barley'], colors: [['Straw', '#dcc58e'], ['Cornflower', '#5674a6'], ['Poppy', '#c2573f']] },
  { words: ['Frost', 'Snowdrift', 'Icicle'], colors: [['Ice blue', '#8fabc0'], ['Snow', '#f3efe6'], ['Slate', '#4d5f70']] },
  { words: ['Bramble', 'Hedgerow', 'Damson'], colors: [['Plum', '#6d3f5b'], ['Rose', '#d8a3a0'], ['Moss', '#66734b']] },
  { words: ['Woodland', 'Fernbank', 'Bracken'], colors: [['Forest', '#3c5a47'], ['Bark', '#a07a56'], ['Lichen', '#cdd0a6']] },
  { words: ['Apricot', 'Sunrise', 'Marigold'], colors: [['Apricot', '#e59a68'], ['Ivory', '#f4ead8'], ['Terracotta', '#a9523a']] },
  { words: ['Pebble', 'Shingle', 'Slate'], colors: [['Pebble', '#a5a29a'], ['Coal', '#3e4045'], ['Mustard', '#d3a02f']] },
  { words: ['Rosehip', 'Foxglove', 'Peony'], colors: [['Dusty pink', '#cf9a9d'], ['Wine', '#7c2f41'], ['Milk', '#f6efe4']] },
  { words: ['Lagoon', 'Kingfisher', 'Millpond'], colors: [['Petrol', '#1f5563'], ['Aqua', '#8cc4bd'], ['Coral', '#e27d60']] },
  { words: ['Biscuit', 'Hazelnut', 'Toffee'], colors: [['Camel', '#bd9365'], ['Coffee', '#5b4334'], ['Vanilla', '#f2e6c9']] },
  { words: ['Lavender', 'Twilight', 'Dusk'], colors: [['Lavender', '#a79cc4'], ['Midnight', '#33365c'], ['Pearl', '#ece8ea']] },
  { words: ['Lemon', 'Primrose', 'Buttercup'], colors: [['Butter', '#eccf78'], ['White', '#f8f4ea'], ['Denim', '#4f6c94']] },
  { words: ['Berry', 'Cranberry', 'Holly'], colors: [['Berry', '#93384c'], ['Snow', '#f3efe6'], ['Pine', '#2f5245']] },
  { words: ['Sage', 'Eucalyptus', 'Willow'], colors: [['Sage', '#97a98b'], ['Linen', '#ede3cf'], ['Clay', '#b5674b']] },
];

type Style = 'beanie' | 'cap' | 'slouchy' | 'bucket' | 'sun' | 'winter' | 'baby';
const NOUN: Readonly<Record<Style, readonly string[]>> = {
  beanie: ['beanie', 'hat'], cap: ['cap', 'watch cap'], slouchy: ['slouchy hat'], bucket: ['bucket hat'], sun: ['sun hat'], winter: ['winter hat', 'hat'], baby: ['baby cap', 'baby hat'],
};

type Rand = () => number;
function weighted<T>(r: Rand, xs: readonly (readonly [T, number])[]): T {
  let x = r() * xs.reduce((s, [, w]) => s + w, 0);
  for (const [v, w] of xs) { x -= w; if (x < 0) return v; }
  return xs[xs.length - 1][0];
}
const pick = <T,>(r: Rand, xs: readonly T[]): T => xs[Math.min(xs.length - 1, Math.floor(r() * xs.length))];

/** The usual look of each style: stitch, crown, brim. */
function shape(r: Rand, style: Style): Pick<HatDesign, 'stitch' | 'crown' | 'brim' | 'fit' | 'rib' | 'brimDepth'> {
  const stitch = weighted<HatStitch>(r, style === 'bucket' || style === 'sun' ? [['sc', 5], ['hdc', 1]] : style === 'slouchy' ? [['dc', 3], ['hdc', 3]] : style === 'winter' ? [['hdc', 4], ['sc', 1]] : [['hdc', 4], ['sc', 2], ['dc', 2]]);
  const crown = weighted<CrownKind>(r, style === 'bucket' || style === 'sun' ? [['round', 1]] : [['round', 3], ['star', 2], ['spiral', 2]]);
  const brim: BrimKind = style === 'cap' ? 'folded' : style === 'slouchy' ? 'rib' : style === 'winter' ? weighted<BrimKind>(r, [['rib', 3], ['folded', 2]]) : style === 'bucket' || style === 'sun' ? style
    : style === 'baby' ? weighted<BrimKind>(r, [['rolled', 3], ['folded', 2], ['rib', 1]]) : weighted<BrimKind>(r, [['plain', 3.5], ['rib', 1.5], ...(stitch === 'dc' ? [] : [['rolled', 2.5] as const])]);
  const rib = weighted<1 | 2>(r, [[1, 3], [2, 2]]);
  return {
    stitch, crown, brim, fit: style === 'slouchy' ? 'slouchy' : weighted(r, [['regular', 4], ['snug', 1]]),
    ...(brim === 'rib' || brim === 'folded' ? { rib } : {}), ...(style === 'winter' ? { brimDepth: brim === 'rib' ? 0.6 : 0.8 } : {}),
  };
}

/** What happens on the sides. `main`, `second` and `third` are colour keys; `rows` the rounds there are to fill. */
function idea(r: Rand, style: Style, stitch: HatStitch, rows: number, [main, second, third]: readonly string[]): Pick<HatDesign, 'stripes' | 'repeat' | 'textures' | 'brimColor'> {
  const set = style === 'bucket' || style === 'sun', thin = stitch === 'sc' ? 2 : 1;
  /** A stripe `n` rounds deep, its last round `up` rounds above the end of the sides. */
  const stripe = (color: string, n: number, up: number): Stripe => ({ color, rounds: n, at: Math.max(0, Math.min(1, (rows - up - n / 2) / rows)) });
  const other = () => (r() < 0.65 ? second : third);
  const kind = weighted(r, set
    ? [['band', 4], ['pair', 2], ['trim', 2], ['repeat', style === 'bucket' ? 1.5 : 0], ['dots', style === 'bucket' ? 2 : 0]]
    : style === 'winter' ? [['two', 5], ['dots', 2.5], ['weave', 2.5]]
      : style === 'cap' ? [['trim', 2], ['band', 2], ['thirds', 1.5], ['dots', 2], ['weave', 1.5], ['ribs', 1]]
        : style === 'baby' ? [['trim', 3], ['repeat', 2], ['dots', 2], ['pair', 1.5]]
          : [['pair', 2.5], ['steps', 2], ['block', 1.5], ['thirds', 2], ['repeat', 3], ['band', 1.5], ['dots', 2.5], ['weave', 1.5], ['ribs', 1.5]]);
  const edge = () => 1 + Math.floor(r() * 2) * thin;
  const dots = (at: number, color?: string): TextureBand => {
    const close = r() < 0.4, few = close ? 1 : 2;
    return { kind: r() < 0.5 ? 'bobbles' : 'puffs', at, rows: few + Math.floor(r() * 2), ...(close ? { close: true } : {}), ...(color ? { color } : {}) };
  };
  switch (kind) {
    case 'band': {
      // a wide stripe, now and then with an edge of the third colour on either side
      const n = Math.max(2, Math.round(rows * (0.16 + 0.12 * r()))), up = edge(), a = other(), b = a === second ? third : second;
      return r() < 0.45 ? { stripes: [stripe(b, n + 2 * thin, up), stripe(a, n, up + thin)] } : { stripes: [stripe(a, n, up)] };
    }
    case 'pair': {
      const a = other(), gap = thin * (2 + Math.floor(r() * 2)), up = edge() + thin, n = 2 + Math.floor(r() * 2);
      return { stripes: Array.from({ length: n }, (_, k) => stripe(k === 1 && n === 3 && r() < 0.5 ? third : a, thin, up + k * (gap + thin))) };
    }
    case 'steps': {
      // stripes that get thinner towards the crown
      const a = other(), out: Stripe[] = [];
      for (let n = 3, up = edge(); n > 0; n--) { out.push(stripe(a, n * thin, up)); up += n * thin + (thin === 2 ? 2 : 2); }
      return { stripes: out };
    }
    case 'block': {
      // the lower part of the hat in another colour, down to the edge
      const n = Math.round(rows * (0.4 + 0.2 * r())), a = other(), b = a === second ? third : second;
      return { brimColor: a, stripes: [stripe(a, n, 0), ...(r() < 0.5 ? [stripe(b, thin, n)] : [])] };
    }
    case 'thirds': {
      // the crown, the sides and the edge each in their own colour
      const [a, b] = r() < 0.5 ? [second, third] : [third, second], low = Math.round(rows * (0.2 + 0.15 * r())), mid = Math.round(rows * (0.4 + 0.15 * r()));
      return { brimColor: b, stripes: [stripe(a, mid, low), stripe(b, low, 0)] };
    }
    case 'repeat': {
      const from = r() < 0.4 ? 'crown' as const : 'sides' as const, three = r() < 0.45;
      const deep = weighted(r, [[[2, 1], 3], [[1, 1], 1], [[3, 1], 2], [[2, 2], 2]]).map((n) => n * thin);
      return three ? { repeat: { colors: [main, second, third], rounds: [deep[0], deep[1], deep[1]], from } } : { repeat: { colors: [main, other()], rounds: deep, from } };
    }
    case 'dots': {
      const c = r() < 0.75 ? other() : undefined;
      return { textures: [dots(0.35 + 0.4 * r(), c)], ...(c && !set && r() < 0.35 ? { brimColor: c } : {}) };
    }
    case 'weave': return { textures: [{ kind: 'basket', at: 0.5 + 0.3 * r(), rows: r() < 0.75 ? 2 : 3 }], ...(r() < 0.5 ? { brimColor: other() } : { stripes: [stripe(other(), thin, 0)] }) };
    case 'ribs': return { textures: [{ kind: r() < 0.5 ? 'ribs' : 'lines', at: 0.4 + 0.3 * r(), rows: 4 + Math.floor(r() * 4), ...(r() < 0.6 ? { color: other() } : {}) }], ...(r() < 0.4 ? { brimColor: other() } : {}) };
    case 'two': {
      const c = other(), kind = weighted(r, [['lines', 3], ['ribs', 2], ['basket', 1.5]] as const);
      const raised: TextureBand = { kind, at: 0.3, rows: kind === 'basket' ? 2 : 3 + Math.floor(r() * 2) };
      return { textures: r() < 0.5 ? [raised, dots(0.8, c)] : [dots(0.25, c), { ...raised, at: 0.8 }], ...(r() < 0.3 ? { brimColor: c } : {}) };
    }
    default: {
      // only the brim in another colour, with or without a line above it
      const c = other();
      return { brimColor: c, ...(r() < 0.5 ? { stripes: [stripe(c === second ? third : second, thin, thin)] } : {}) };
    }
  }
}

const rgb = (hex: string) => [1, 3, 5].map((k) => parseInt(hex.slice(k, k + 2), 16));
/** How far apart two colours look, 0 to about 765; dark and light count more than the hue. */
export function colorGap(a: string, b: string): number {
  const [r1, g1, b1] = rgb(a), [r2, g2, b2] = rgb(b), m = (r1 + r2) / 2;
  return Math.sqrt((2 + m / 256) * (r1 - r2) ** 2 + 4 * (g1 - g2) ** 2 + (2 + (255 - m) / 256) * (b1 - b2) ** 2);
}

/** How light a colour is, 0 to 255. */
const light = (hex: string) => { const [r, g, b] = rgb(hex); return 0.3 * r + 0.59 * g + 0.11 * b; };

/** What is wrong with a generated hat, in words for tests; empty: it may be shown. */
export function hatFaults(p: HatPlan): string[] {
  const out: string[] = [], d = p.design, rs = p.rounds, hex = new Map(d.colors.map((c) => [c.key, c.hex]));
  if (p.warnings.length) out.push('warnings');
  if (Math.abs(p.off.circumferencePct) > 3 || Math.abs(p.off.lengthPct) > 3) out.push('size');
  const used = new Set(rs.map((r) => r.color)), textured = rs.filter((r) => r.part === 'sides' && /puff|bobble|[fb]p/.test(r.text));
  // dull: one colour, and nothing else to see
  const seen = used.size - 1 + (d.textures?.length ?? 0) + (d.crown === 'round' ? 0 : 0.5) + (d.brim === 'plain' ? 0 : 0.5);
  if (seen < 1.5) out.push('dull');
  if (used.size < 2 && (d.textures?.length ?? 0) < 2) out.push('one colour');
  // colours that meet have to be told apart
  let changes = 0;
  for (let k = 1; k < rs.length; k++) if (rs[k].color !== rs[k - 1].color) { changes++; if (colorGap(hex.get(rs[k].color!)!, hex.get(rs[k - 1].color!)!) < 130) out.push('colours too alike'); }
  const own = p.flaps?.color, edge = rs[rs.length - 1].color;
  if (own && edge && own !== edge && colorGap(hex.get(own)!, hex.get(edge)!) < 130) out.push('colours too alike');
  if (changes < 2 && d.crown === 'round' && !d.textures?.length) out.push('dull');
  if (changes > 16) out.push('too many ends');
  // a texture keeps one colour, and leaves some of the hat plain
  for (let k = 1; k < rs.length; k++) if (textured.includes(rs[k]) && textured.includes(rs[k - 1]) && rs[k].color !== rs[k - 1].color) out.push('a texture in two colours');
  // shadows make basket weave and raised lines, so they are lost in dark yarn (looked at in the yarn view)
  if (d.textures?.some((t) => (t.kind === 'basket' || t.kind === 'lines') && light(hex.get(t.color ?? d.colors[0].key)!) < 90)) out.push('a texture too dark to see');
  // posts are worked round the stitches below them and hide a single round of another colour
  const post = /\b[fb]p/;
  if (rs.some((r, k) => k > 1 && post.test(r.text) && rs[k - 1].color !== r.color && rs[k - 1].color !== rs[k - 2].color)) out.push('a line hidden by posts');
  const sides = rs.filter((r) => r.part === 'sides');
  if (textured.length > 0.72 * sides.length) out.push('too much texture');
  // one lonely round of another colour right under the crown or a stripe cut by the brim reads as a mistake
  const runs: { color?: string; n: number }[] = [];
  for (const r of rs) { const last = runs[runs.length - 1]; if (last && last.color === r.color) last.n++; else runs.push({ color: r.color, n: 1 }); }
  if (d.stitch === 'sc' && !d.textures?.length && runs.some((x, k) => k > 0 && k < runs.length - 1 && x.n < 2)) out.push('a thin line');
  return out;
}

const stream = (seed: number, n: number): Rand => prng((Math.imul(seed >>> 0, 0x9e3779b1) ^ (0x4a7 + 977 * n)) >>> 0);

/** A design from a seed. `keep`: what the person has settled (another size or yarn: the same idea again). */
export function randomHat(seed: number, keep: HatKeep = {}, version: HatGeneratorVersion = HAT_GENERATOR_VERSION): HatDesign {
  const d = drawOne(seed, keep);
  return version === 1 ? d : withFlaps(d, stream(seed, 2));
}

/** Earflaps now and then on a hat that can have them, less often on a slouchy one. Never with ties: those are for the person to choose. */
function withFlaps(d: HatDesign, r: Rand): HatDesign {
  const chance = r(), color = r() < 0.5 ? undefined : pick(r, d.colors).key, depth = weighted(r, [[1, 3], [1.2, 1], [0.85, 1]]), width = weighted(r, [[1, 3], [1.15, 1]]);
  if (chance > (d.fit === 'slouchy' ? 0.2 : 0.45) || flapsBarred(d.brim)) return d;
  const flaps: FlapDesign = { ...(width === 1 ? {} : { width }), ...(depth === 1 ? {} : { depth }), ...(color ? { color } : {}) };
  const next = { ...d, title: `${d.title.split(' ')[0]} earflap hat`, flaps };
  // the hat itself is shorter with flaps: what does not fit any more stays without them
  return hatFaults(planHat(next)).length ? d : next;
}

function drawOne(seed: number, keep: HatKeep): HatDesign {
  const r = stream(seed, 1);
  const size = keep.size ?? weighted(r, [['adult-s', 2], ['adult-m', 4], ['adult-l', 3], ['adult-xl', 1]] as const);
  const baby = keep.headCm === undefined ? !!headSize(size).baby : keep.headCm < 46.5;
  let least: { design: HatDesign; faults: number } | undefined, style: Style = 'beanie';
  for (let tries = 0; tries < 90; tries++) {
    // a style gets a fair number of drafts before another takes its place, so that the easy ones do not crowd out the rest
    if (tries % 30 === 0) style = weighted<Style>(r, baby ? [['baby', 5], ['beanie', 2], ['cap', 2], ['bucket', 1], ['sun', 1]] : [['beanie', 4.5], ['cap', 3], ['slouchy', 3], ['bucket', 2], ['sun', 1.6], ['winter', 3.5]]);
    const palette = pick(r, HAT_PALETTES), turned = r() < 0.3 ? [1, 0, 2] : [0, 1, 2];
    const colors: HatColor[] = turned.map((i, k) => ({ key: 'ABC'[k], name: palette.colors[i][0], hex: palette.colors[i][1] }));
    const yarnId = keep.yarnId ?? weighted(r, [['worsted-4_5.0mm', 5], ['dk-3_4.0mm', 3], ['bulky-5_6.5mm', 1]]);
    const form = shape(r, style), stitch = keep.stitch ?? form.stitch;
    const title = `${pick(r, palette.words)} ${pick(r, NOUN[style])}`;
    const base: HatDesign = { title, size, ...(keep.headCm === undefined ? {} : { headCm: keep.headCm }), yarnId, ...(keep.hookMm ? { hookMm: keep.hookMm } : {}), ...(keep.gauge ? { gauge: keep.gauge } : {}), ...form, stitch, colors };
    try {
      const bare = planHat(base), rows = bare.rounds.filter((x) => x.part === 'sides' || x.part === 'gather').length;
      const design = onlyUsed({ ...base, ...idea(r, style, stitch, rows, colors.map((c) => c.key)) });
      const faults = hatFaults(planHat(design)).length;
      if (!faults) return design;
      if (!least || faults < least.faults) least = { design, faults };
    } catch (e) { if (!(e instanceof HatError)) throw e; }
  }
  if (!least) throw new HatError('No hat could be made with these choices. Try another size, yarn or gauge.');
  return least.design;
}

/** The design with only the colours that it shows, named A, B, C in the order they come. */
export function onlyUsed(d: HatDesign): HatDesign {
  const used = [...new Set(planHat(d).rounds.map((x) => x.color))].filter((k): k is string => !!k);
  const to = new Map(used.map((k, i) => [k, 'ABCDEFGH'[i]])), as = (k?: string) => (k === undefined ? undefined : to.get(k));
  const colors = used.map((k) => ({ ...d.colors.find((c) => c.key === k)!, key: to.get(k)! }));
  return {
    ...d, colors,
    ...(d.brimColor ? { brimColor: as(d.brimColor) } : {}),
    ...(d.stripes ? { stripes: d.stripes.filter((s) => to.has(s.color)).map((s) => ({ ...s, color: as(s.color)! })) } : {}),
    ...(d.repeat ? { repeat: { ...d.repeat, colors: d.repeat.colors.map((c) => as(c) ?? 'A') } } : {}),
    ...(d.textures ? { textures: d.textures.map((t) => (t.color ? { ...t, color: as(t.color) } : t)) } : {}),
  };
}
