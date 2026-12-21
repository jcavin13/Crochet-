/**
 * Chart symbols, generated structurally (see SYMBOLS.md):
 *   stem(s) from the anchor point(s) to the top, a bar on top for hdc and taller, one hatch per
 *   yarn-over (dc 1, tr 2, dtr 3, trtr 4, qtr 5 — from the stitch height in stitches.json), legs joined at the top
 *   for decreases and clusters, a fan closed by a cap for popcorns, a lens for puffs, ovals for
 *   chains, a dot for slip stitches, a loop for picots, arcs / hooks under the stem for FLO / BLO /
 *   FP / BP. Output is SVG path data in chart units (one stroke path + one fill path per symbol).
 */
import type { Node, StitchType, Terms } from '../graph';
import { nameOf, tchHeight } from '../notation/vocab';
import type { CordRun } from './cords';
import type { ChartLayout, ChartNode, Pt, SymbolSpec } from './types';

export type SymbolSet = 'cyc' | 'jis';
export type ScGlyph = 'x' | 'plus';
export interface SymbolOptions {
  /** 'cyc' (Craft Yarn Council, default) or 'jis' (Japanese chart conventions; see SYMBOLS.md). */
  set?: SymbolSet;
  /** Single crochet as '×' (default) or '+'. */
  sc?: ScGlyph;
  /**
   * Size of the symbols' marks (chain ovals, dots, crosses, bars, hatches, picots) relative to
   * the chart's spacing; stems keep their ends. Default 1. A view raises it when the chart is
   * shown small (never past `symbolRoom`, so marks do not collide).
   */
  scale?: number;
  /**
   * Where a stem standing on a single crochet starts: given a leg's anchor point (the top of the
   * stitch it is worked into), the top of that sc's cross, or undefined for any other anchor.
   * Built for a layout with `scFeet`; without it stems start at their anchor points.
   */
  feet?: (p: Pt) => Pt | undefined;
}
export interface Glyph {
  stroke: string;
  fill: string;
  /** Legend samples of stitches worked over a cord or ring: the line under them (cords.ts), drawn in its own style. */
  cord?: CordRun;
}

const BASES = new Set<StitchType>(['sc', 'hdc', 'dc', 'tr', 'dtr', 'trtr', 'qtr']);

/** Yarn-overs drawn as hatches: one per yarn-over for dc and taller (hdc is the plain T). */
export function hatchesOf(type: StitchType): number {
  if (!BASES.has(type) || type === 'sc' || type === 'hdc') return 0;
  return Math.max(0, tchHeight(type) - 2);
}

export function symbolOf(n: Node): SymbolSpec {
  // (notation.md 3.15: a knot stitch, a drop-loop join, a roll stitch — each its own glyph and legend entry)
  if (n.type === 'ch' && n.tag === 'knot') return { key: n.length ? `knot:${n.length}` : 'knot', base: 'ch', legs: 1, cluster: false, hatches: 0, tag: 'knot', ...(n.length ? { size: n.length } : {}) };
  if (n.type === 'ch' && n.tag === 'clones') return { key: n.wraps ? `clones:${n.wraps}` : 'clones', base: 'ch', legs: 1, cluster: false, hatches: 0, tag: 'clones', ...(n.wraps ? { size: n.wraps } : {}) };
  if (n.type === 'ch') return { key: 'ch', base: 'ch', legs: 1, cluster: false, hatches: 0 };
  if (n.type === 'slst' && n.tag === 'drop') return { key: 'slst:drop', base: 'slst', legs: 1, cluster: false, hatches: 0, tag: 'drop' };
  if (n.type === 'slst') return { key: 'slst', base: 'slst', legs: 1, cluster: false, hatches: 0 };
  if (n.type === 'hdc' && n.tag === 'roll') {
    return { key: n.wraps ? `roll${n.wraps}` : 'roll', base: 'hdc', legs: Math.max(1, n.into.length), cluster: false, hatches: 0, tag: 'roll', ...(n.wraps ? { size: n.wraps } : {}) };
  }
  if (n.type === 'picot') {
    const c = n.chains ?? 3;
    return { key: c === 3 ? 'picot' : `picot${c}`, base: 'picot', legs: 1, cluster: false, hatches: 0, size: c };
  }
  if (n.type === 'puff') {
    const l = n.loops ?? 3;
    return { key: `puff${l}`, base: 'puff', legs: 1, cluster: false, hatches: 0, size: l };
  }
  if (n.type === 'popcorn') {
    const l = n.legs ?? 5;
    return { key: `pc${l}`, base: 'popcorn', legs: l, cluster: false, hatches: 0 };
  }
  const legs = Math.max(1, n.into.length);
  const cluster = n.tag === 'cluster';
  let key = cluster ? `${n.type}${legs}cl` : legs >= 2 ? `${n.type}${legs}tog` : n.type;
  const loop = n.loop;
  if (loop === 'fp' || loop === 'bp') key = `${loop}${key}`;
  else if (loop) key = `${key}:${loop}`;
  const spec: SymbolSpec = { key, base: n.type, legs, cluster, hatches: hatchesOf(n.type) };
  if (loop) spec.loop = loop;
  return spec;
}

/** The symbol of a spike (notation.md 3.13): the stitch's own, elongated, with its own legend entry. */
export function spikeSymbol(spec: SymbolSpec, held = false): SymbolSpec {
  // (a stitch into one a short row left, notation.md 3.15: drawn the same, named apart)
  return held ? { ...spec, key: `${spec.key}:held`, spike: true, held: true } : { ...spec, key: `${spec.key}:spike`, spike: true };
}

/* ------------------------------------------------------------------ path helpers */

const f = (v: number) => {
  const r = Math.round(v * 1000) / 1000;
  return Object.is(r, -0) ? '0' : String(r);
};
const P = (p: Pt) => `${f(p.x)} ${f(p.y)}`;
const add = (a: Pt, b: Pt, s = 1): Pt => ({ x: a.x + b.x * s, y: a.y + b.y * s });
const sub = (a: Pt, b: Pt): Pt => ({ x: a.x - b.x, y: a.y - b.y });
const len = (a: Pt) => Math.hypot(a.x, a.y);
const norm = (a: Pt): Pt => { const l = len(a) || 1; return { x: a.x / l, y: a.y / l }; };
const perpOf = (d: Pt): Pt => ({ x: -d.y, y: d.x });
const line = (a: Pt, b: Pt) => `M${P(a)}L${P(b)}`;
const circle = (c: Pt, r: number) => `M${f(c.x - r)} ${f(c.y)}a${f(r)} ${f(r)} 0 1 0 ${f(2 * r)} 0a${f(r)} ${f(r)} 0 1 0 ${f(-2 * r)} 0Z`;
function ellipse(c: Pt, rx: number, ry: number, rot: number): string {
  const u = { x: Math.cos(rot), y: Math.sin(rot) };
  const p1 = add(c, u, -rx), p2 = add(c, u, rx);
  const deg = f((rot * 180) / Math.PI);
  return `M${P(p1)}A${f(rx)} ${f(ry)} ${deg} 1 0 ${P(p2)}A${f(rx)} ${f(ry)} ${deg} 1 0 ${P(p1)}Z`;
}
const quadAt = (a: Pt, c: Pt, b: Pt, t: number): Pt => ({
  x: (1 - t) * (1 - t) * a.x + 2 * (1 - t) * t * c.x + t * t * b.x,
  y: (1 - t) * (1 - t) * a.y + 2 * (1 - t) * t * c.y + t * t * b.y,
});
const quadTan = (a: Pt, c: Pt, b: Pt, t: number): Pt => norm({
  x: 2 * (1 - t) * (c.x - a.x) + 2 * t * (b.x - c.x),
  y: 2 * (1 - t) * (c.y - a.y) + 2 * t * (b.y - c.y),
});

export const SYM = {
  stroke: 0.065,
  gap: 0.1,
  bar: 0.28,
  hatch: 0.17,
  hatchPitch: 0.17,
  chRx: 0.25,
  chRy: 0.12,
  dot: 0.085,
  /** a Clones knot's ball: far bigger than a sl st's dot */
  ball: 0.3,
} as const;

/** How far a spike's leg reaches below the top of the stitch it is worked into (into its symbol). */
const SPIKE_DIP = 0.28;

/** Hatches across a leg: `k` slashes centred at fraction ~0.5 of the leg. */
function hatches(k: number, at: (t: number) => { p: Pt; d: Pt }, legLen: number, K = 1): string {
  if (k <= 0) return '';
  let s = '';
  const H = SYM.hatch * Math.min(K, 1.4);
  const pitch = Math.min(SYM.hatchPitch * Math.min(K, 1.4), (legLen * 0.6) / Math.max(1, k));
  const mid = 0.5;
  for (let i = 0; i < k; i++) {
    const off = (i - (k - 1) / 2) * pitch;
    const t = Math.min(0.85, Math.max(0.15, mid + off / Math.max(legLen, 1e-6)));
    const { p, d } = at(t);
    const q = perpOf(d);
    // slanted slash: from lower-left to upper-right of the stem
    const a = add(add(p, q, -H * 0.85), d, -H * 0.45);
    const b = add(add(p, q, H * 0.85), d, H * 0.45);
    s += line(a, b);
  }
  return s;
}

/** Glyph of one laid-out node. */
export function glyph(n: ChartNode, o: SymbolOptions = {}): Glyph {
  const set = o.set ?? 'cyc';
  const K = o.scale ?? 1;
  const T: Pt = { x: n.x, y: n.y };
  if (n.symbol.seam) return seamGlyph(n, o, K);
  if (n.symbol.tag === 'knot') return knotGlyph(n, K);
  // a Clones knot (notation.md 3.17): a filled ball on its chain; its closing sl st is part of the ball
  if (n.symbol.tag === 'clones') return { stroke: '', fill: n.kind === 'slst' ? '' : circle(T, SYM.ball * Math.min(K, 1.4)) };
  if (n.symbol.tag === 'drop' && n.kind === 'slst') return dropGlyph(n, K);
  if (n.symbol.tag === 'roll' && n.kind === 'stitch') return rollGlyph(n, K, o.feet);
  switch (n.kind) {
    case 'chain':
    case 'tch':
    case 'ringch': {
      // (chains packed closer than their length — a long valley bridge — are drawn smaller)
      const k = Math.min(1, n.scale ?? 1);
      return { stroke: ellipse(T, SYM.chRx * k * K, SYM.chRy * Math.max(0.8, k) * K, n.rot), fill: '' };
    }
    case 'slst': {
      const J = n.joinMark ? 1.5 : 1;
      return set === 'jis'
        ? { stroke: '', fill: ellipse(T, 0.13 * K * J, 0.072 * K * J, n.rot) }
        : { stroke: '', fill: circle(T, SYM.dot * K * J) };
    }
    case 'picot': {
      const out = { x: Math.cos(n.rot), y: Math.sin(n.rot) };
      const chains = n.symbol.size ?? 3;
      const rl = 0.15 * Math.sqrt(chains / 3) * (n.scale ?? 1) * Math.min(K, 1.25);
      const c = add(T, out, rl + 0.02);
      if (set === 'jis') {
        // a ring of small chain ovals closed by a dot (unverified; SYMBOLS.md)
        let s = '';
        const base = Math.atan2(-out.y, -out.x);
        for (let i = 0; i < chains; i++) {
          const a = base + ((i + 0.5) / chains) * Math.PI * 2;
          const p = { x: c.x + Math.cos(a) * rl * 1.15, y: c.y + Math.sin(a) * rl * 1.15 };
          s += ellipse(p, Math.min(0.11, (rl * 2.6) / chains), 0.055, a + Math.PI / 2);
        }
        return { stroke: s, fill: circle(T, 0.05) };
      }
      if ((n.scale ?? 1) > 1) {
        // a picot on an arm: a pointed loop standing out from the spine, like the frond it blocks to
        const q = perpOf(out);
        const L = rl * 2.9, w = rl * 0.8;
        const tipP = add(T, out, L);
        const c1 = add(add(T, out, L * 0.15), q, w * 1.25), c2 = add(add(T, out, L * 0.85), q, w * 0.75);
        const c3 = add(add(T, out, L * 0.85), q, -w * 0.75), c4 = add(add(T, out, L * 0.15), q, -w * 1.25);
        return { stroke: `M${P(T)}C${P(c1)} ${P(c2)} ${P(tipP)}C${P(c3)} ${P(c4)} ${P(T)}Z`, fill: circle(T, 0.055 * K) };
      }
      return { stroke: circle(c, rl), fill: circle(T, 0.055 * K) };
    }
    default:
      return stitchGlyph(n, o, K);
  }
}

/**
 * Knot stitch (Solomon's knot, notation.md 3.15): a loop drawn out long along the course — a long
 * narrow oval, as long as the knot's length — locked at its end by a small sc cross.
 */
function knotGlyph(n: ChartNode, K: number): Glyph {
  const T: Pt = { x: n.x, y: n.y };
  const u = { x: Math.cos(n.rot), y: Math.sin(n.rot) };
  const L = Math.max(0.5, n.len ?? 1.2);
  const rx = L / 2 - 0.06, ry = SYM.chRy * 0.85 * K;
  const end = add(T, u, rx);
  const k = 0.09 * K;
  return { stroke: ellipse(T, rx, ry, n.rot) + line({ x: end.x - k, y: end.y - k }, { x: end.x + k, y: end.y + k }) + line({ x: end.x - k, y: end.y + k }, { x: end.x + k, y: end.y - k }), fill: '' };
}

/**
 * Drop-loop join (notation.md 3.15): the hook out of the loop and the dropped loop pulled through
 * the place named — it joins like a sl st but adds nothing: a short connector across the join, a
 * small open loop at the place it is pulled through, not a sl st's dot.
 */
function dropGlyph(n: ChartNode, K: number): Glyph {
  const T: Pt = { x: n.x, y: n.y };
  const u = { x: Math.cos(n.rot), y: Math.sin(n.rot) };
  const r = 0.075 * K;
  const a = add(T, u, -0.22 * K), b = add(T, u, 0.22 * K);
  return { stroke: line(a, add(T, u, -r)) + circle(T, r) + line(add(T, u, r), b), fill: '' };
}

/**
 * Roll (bullion) stitch (notation.md 3.15): the hdc's stem and bar with the wraps coiled round it —
 * a long oval round the stem, one crossing line per wrap (up to 12), longer the more wraps.
 */
function rollGlyph(n: ChartNode, K: number, feet?: SymbolOptions['feet']): Glyph {
  const T: Pt = { x: n.x, y: n.y };
  // (standing on a single crochet: from the top of its cross, like any stem)
  const legs = n.legs.length ? n.legs.map((p) => feet?.(p) ?? p) : [add(T, { x: Math.cos(n.rot), y: Math.sin(n.rot) }, -1)];
  const m = legs.reduce((a, p) => ({ x: a.x + p.x / legs.length, y: a.y + p.y / legs.length }), { x: 0, y: 0 });
  const d = norm(sub(T, m)), q = perpOf(d);
  const A = add(m, d, SYM.gap);
  const L = Math.max(0.3, len(sub(T, A)));
  let stroke = '';
  for (const p of legs) stroke += line(add(p, norm(sub(T, p)), SYM.gap), T);
  stroke += line(add(T, q, -SYM.bar * K), add(T, q, SYM.bar * K));
  const w = Math.max(1, n.symbol.size ?? 7);
  const cl = L * Math.min(0.8, 0.3 + 0.05 * w), c = add(A, d, (L - cl) / 2 + cl / 2 - 0.04);
  const ry = 0.13 * Math.min(K, 1.3);
  stroke += ellipse(c, cl / 2, ry, Math.atan2(d.y, d.x));
  const nW = Math.min(12, w);
  for (let i = 0; i < nW; i++) {
    const t = (i + 0.5) / nW - 0.5, p = add(c, d, t * cl * 0.86);
    const e = ry * Math.sqrt(Math.max(0, 1 - (2 * t * 0.86) ** 2));
    stroke += line(add(add(p, q, -e), d, -0.03), add(add(p, q, e), d, 0.03));
  }
  return { stroke, fill: '' };
}

/** Padding ring (notation.md 3.15): thread wound round a finger, used as a ring — a thick ring of wound turns. */
export function paddingRingGlyph(r: number, wraps = 10): Glyph {
  const k = Math.max(2, Math.min(5, Math.round(wraps / 4)));
  let stroke = '';
  for (let i = 0; i < k; i++) stroke += circle({ x: 0, y: 0 }, r + (i - (k - 1) / 2) * 0.045);
  return { stroke, fill: '' };
}

/**
 * Level-of-detail glyph, for a crowded chart shown small (a big mandala on a phone): stems without
 * hatches or caps (a tog's legs still meet at its top), chains as short strokes along the course,
 * sl sts as small dots — the rounds' structure reads; the symbols come back when zoomed in.
 */
export function lodGlyph(n: ChartNode, o: SymbolOptions = {}): Glyph {
  if (n.symbol.seam || n.symbol.tag === 'clones') return glyph(n, o);
  const T: Pt = { x: n.x, y: n.y };
  const u = { x: Math.cos(n.rot), y: Math.sin(n.rot) };
  switch (n.kind) {
    case 'chain':
    case 'tch':
    case 'ringch': {
      const k = n.symbol.tag === 'knot' ? Math.max(0.25, (n.len ?? 1.2) / 2 - 0.06) : 0.22 * Math.min(1, n.scale ?? 1);
      return { stroke: line(add(T, u, -k), add(T, u, k)), fill: '' };
    }
    case 'slst':
      return { stroke: '', fill: circle(T, SYM.dot * (n.joinMark ? 1.2 : 0.8)) };
    case 'picot':
      return { stroke: circle(add(T, u, 0.13 * (n.scale ?? 1)), 0.1 * (n.scale ?? 1)), fill: '' };
    default: {
      const legs = n.legs.length ? n.legs : [add(T, u, -0.6)];
      if ((n.symbol.base === 'sc' || n.symbol.base === 'rsc') && n.symbol.legs === 1) {
        const d = norm(sub(T, legs[0]));
        // (reverse sc: its stroke hooked back at the top, so a crab edge reads apart from sc here too)
        const hook = n.symbol.base === 'rsc' ? line(T, add(add(T, perpOf(d), -0.18), d, -0.14)) : '';
        return { stroke: line(n.symbol.spike ? add(legs[0], d, -SPIKE_DIP) : add(T, d, -0.32), T) + hook, fill: '' };
      }
      let stroke = '';
      for (const p of legs) stroke += line(add(p, norm(sub(T, p)), SYM.gap * 1.5), T);
      // the top bar: the round's tops read as a ring
      const m = legs.reduce((a, p) => ({ x: a.x + p.x / legs.length, y: a.y + p.y / legs.length }), { x: 0, y: 0 });
      const q = perpOf(norm(sub(T, m)));
      stroke += line(add(T, q, -0.16), add(T, q, 0.16));
      return { stroke, fill: '' };
    }
  }
}

function stitchGlyph(n: ChartNode, o: SymbolOptions, K = 1): Glyph {
  const set = o.set ?? 'cyc';
  const sp = n.symbol;
  const T: Pt = { x: n.x, y: n.y };
  const legsRaw = n.legs.length ? n.legs : [add(T, { x: Math.cos(n.rot), y: Math.sin(n.rot) }, -1)];
  const mean = legsRaw.reduce((a, p) => ({ x: a.x + p.x / legsRaw.length, y: a.y + p.y / legsRaw.length }), { x: 0, y: 0 });
  const dir = norm(sub(T, mean));
  const perp = perpOf(dir);
  const L = Math.max(0.2, len(sub(T, add(mean, dir, SYM.gap))));
  // A stem standing on a single crochet starts at the top of its cross (drawn below the sc's top,
  // the point its leg is anchored to), not in the empty space above it (review 2026-12-08).
  const legsAt = n.legs.length && o.feet ? legsRaw.map((p) => o.feet!(p) ?? p) : legsRaw;
  const meanAt = legsAt === legsRaw ? mean : legsAt.reduce((a, p) => ({ x: a.x + p.x / legsAt.length, y: a.y + p.y / legsAt.length }), { x: 0, y: 0 });
  const gapped = legsAt.map((p) => add(p, norm(sub(T, p)), SYM.gap));
  const A = add(meanAt, norm(sub(T, meanAt)), SYM.gap);
  // (a loop mark — FLO / BLO / FP / BP — stays under the stitch's anchor, clear of the cross below)
  const A0 = add(mean, dir, SYM.gap);
  let stroke = '';
  let fill = '';
  const base = sp.base;
  const collapsed = gapped.every((p) => len(sub(p, gapped[0])) < 0.08);

  if ((base === 'sc' || base === 'rsc') && sp.legs === 1) {
    const up = n.incRow && !sp.spike;
    const { C, a } = scCross(T, up ? axisOf(dir) : dir, L, K);
    // worked into the same place as its neighbour (inc): join the fan to the anchor; a spike: its
    // long leg down to the round it is worked into
    // (a spike's leg reaches into the symbol of the stitch it is worked into, below that stitch's top)
    // (a fan's stalk, when drawn, reaches down to the cross of an sc it stands on, like any stem)
    // (an increase in a row, its crosses upright under their tops: every stitch of it with its stalk,
    // from its stitch to the cross's outline — one stalk drawn, the others not, read as a darker stem)
    if (up && n.fan) {
      const u = norm(sub(C, A));
      const end = add(C, u, -crossReach(a, u, o));
      if (len(sub(end, A)) > 0.05) stroke += line(A, end);
    } else if ((n.fan || sp.spike) && L - Math.min(L / 2, 0.42) - a > (sp.spike ? 0.05 : 0.4)) stroke += line(sp.spike ? add(mean, dir, -SPIKE_DIP) : A, add(C, dir, -a * 0.75));
    // The cross itself stays upright on the page (review R23): rotated with the round, a × at
    // 45° reads as a + (and vice versa), so the two conventions would look alike in one chart.
    const k = a * 0.7071;
    if ((o.sc ?? 'x') === 'plus') {
      stroke += line({ x: C.x - a, y: C.y }, { x: C.x + a, y: C.y }) + line({ x: C.x, y: C.y - a }, { x: C.x, y: C.y + a });
    } else {
      stroke += line({ x: C.x - k, y: C.y - k }, { x: C.x + k, y: C.y + k }) + line({ x: C.x - k, y: C.y + k }, { x: C.x + k, y: C.y - k });
    }
    if (base === 'rsc') {
      // reverse sc (crab stitch, notation.md 3.14): the sc cross with a small arc over it, its
      // arrowhead pointing back along the round (no single CYC symbol; SYMBOLS.md)
      // (a half circle round the cross, its arrowhead turned back down beside it: at phone width
      // a small cap over the × read as a plain sc, review 2026-12-06)
      const R = a * 1.5, k2 = R * 0.552;
      const r0 = add(C, perp, R), top = add(C, dir, R), r1 = add(C, perp, -R);
      stroke += `M${P(r0)}C${P(add(r0, dir, k2))} ${P(add(top, perp, k2))} ${P(top)}C${P(add(top, perp, -k2))} ${P(add(r1, dir, k2))} ${P(r1)}`;
      const h = a * 0.85;
      stroke += line(r1, add(add(r1, dir, h), perp, h * 0.8)) + line(r1, add(add(r1, dir, h), perp, -h * 0.8));
    }
  } else if (base === 'puff') {
    const m = Math.max(2, sp.size ?? 3);
    const w = 0.16 + 0.03 * m;
    const curves: string[] = [];
    let lensL = '', lensR = '';
    for (let j = 0; j < m; j++) {
      const off = ((j - (m - 1) / 2) / ((m - 1) / 2)) * w;
      const c = add(add(A, sub(T, A), 0.5), perp, off * 2);
      curves.push(`M${P(A)}Q${P(c)} ${P(T)}`);
      if (j === 0) lensL = P(c);
      if (j === m - 1) lensR = P(c);
    }
    stroke += curves.join('');
    stroke += line(add(T, perp, -0.2), add(T, perp, 0.2));
    if (set === 'jis') fill += `M${P(A)}Q${lensL} ${P(T)}Q${lensR} ${P(A)}Z`;
  } else if (base === 'popcorn') {
    const m = Math.max(2, sp.legs);
    const w = 0.3;
    const tops: Pt[] = [];
    for (let j = 0; j < m; j++) tops.push(add(T, perp, ((j - (m - 1) / 2) / ((m - 1) / 2)) * w));
    for (const t of tops) stroke += line(A, t);
    stroke += `M${P(tops[0])}Q${P(add(T, dir, 0.42))} ${P(tops[m - 1])}`;
    if (set === 'jis') fill += `M${P(tops[0])}Q${P(add(T, dir, 0.42))} ${P(tops[m - 1])}Z`;
  } else {
    // sc decreases and hdc / dc / tr / dtr (single, tog, cluster)
    const k = sp.hatches;
    const m = sp.legs;
    const cross = base === 'sc';
    if (m === 1) {
      stroke += line(A, T);
      // (along the stem as drawn — from the cross of an sc it stands on, `feet` — not the sc's top)
      const dA = norm(sub(T, A));
      stroke += hatches(k, (t) => ({ p: add(A, sub(T, A), t), d: dA }), Math.max(0.2, len(sub(T, A))), K);
    } else if (collapsed || sp.cluster) {
      // legs from one place fan out and rejoin at the top
      const spread = 0.17 + 0.02 * m;
      for (let j = 0; j < m; j++) {
        const off = ((j - (m - 1) / 2) / ((m - 1) / 2)) * spread;
        const a = collapsed ? A : gapped[j];
        const c = add(add(a, sub(T, a), 0.45), perp, off * 2);
        stroke += `M${P(a)}Q${P(c)} ${P(T)}`;
        const legLen = len(sub(T, a));
        stroke += hatches(k, (t) => ({ p: quadAt(a, c, T, t), d: quadTan(a, c, T, t) }), legLen, K);
        if (cross) stroke += smallX(quadAt(a, c, T, 0.5), quadTan(a, c, T, 0.5), K);
      }
    } else {
      for (const a of gapped) {
        stroke += line(a, T);
        const d = norm(sub(T, a));
        const legLen = len(sub(T, a));
        stroke += hatches(k, (t) => ({ p: add(a, sub(T, a), t), d }), legLen, K);
        if (cross) stroke += smallX(add(a, sub(T, a), 0.5), d, K);
      }
    }
    if (!cross) stroke += line(add(T, perp, -SYM.bar * K), add(T, perp, SYM.bar * K));
  }

  // loop modifiers under the stem
  const loop = sp.loop;
  if (loop === 'flo' || loop === 'blo') {
    const c = add(A0, dir, -0.06);
    if (set === 'jis' && loop === 'blo') {
      stroke += line(add(c, perp, -0.19), add(c, perp, 0.19));
    } else {
      // CYC: FLO ⌣ (arc opening outward), BLO ⌢ (arc opening inward)
      const ctrl = add(c, dir, loop === 'flo' ? -0.22 : 0.22);
      const st = add(add(c, perp, -0.19), dir, loop === 'flo' ? 0.05 : -0.05);
      const en = add(add(c, perp, 0.19), dir, loop === 'flo' ? 0.05 : -0.05);
      stroke += `M${P(st)}Q${P(ctrl)} ${P(en)}`;
    }
  } else if (loop === 'fp' || loop === 'bp') {
    const side = loop === 'fp' ? 1 : -1;
    const c1 = add(A0, dir, -0.16);
    const end = add(add(A0, dir, -0.02), perp, side * 0.18);
    stroke += `M${P(A0)}Q${P(add(c1, perp, side * 0.02))} ${P(add(add(A0, dir, -0.12), perp, side * 0.1))}Q${P(add(add(A0, dir, -0.16), perp, side * 0.2))} ${P(end)}`;
  }
  return { stroke, fill };
}

/**
 * A seam stitch of a multi-piece pattern (spec/project.md 4), on the seam line with a leg into
 * each piece: an sc seam's ×, a sl st seam's dot, both with thin legs to the two stitches they
 * join; a sewn stitch (whip stitch, mattress) as a short oblique tick across the seam line, so a
 * sewn seam reads as a row of slanted ticks.
 */
function seamGlyph(n: ChartNode, o: SymbolOptions, K = 1): Glyph {
  const T: Pt = { x: n.x, y: n.y };
  const a = n.legs[0] ?? add(T, { x: Math.cos(n.rot), y: Math.sin(n.rot) }, -0.45);
  const b = n.legs[1] ?? add(T, { x: Math.cos(n.rot), y: Math.sin(n.rot) }, 0.45);
  const d = norm(sub(b, a));
  const q = perpOf(d);
  const kind = n.symbol.seam;
  if (kind === 'sewn') {
    const h = Math.max(0.28, len(sub(b, a)) / 2 + 0.12);
    return { stroke: line(add(add(T, d, -h), q, -0.2 * Math.min(K, 1.4)), add(add(T, d, h), q, 0.2 * Math.min(K, 1.4))), fill: '' };
  }
  const r = kind === 'sc' ? 0.15 * Math.min(K, 1.4) : SYM.dot * K;
  let stroke = '';
  const la = len(sub(T, a)), lb = len(sub(b, T));
  if (la > r + 0.12) stroke += line(add(a, d, 0.06), add(T, d, -(r + 0.04)));
  if (lb > r + 0.12) stroke += line(add(T, d, r + 0.04), add(b, d, -0.06));
  if (kind === 'sc') {
    const k = r * 0.7071;
    if ((o.sc ?? 'x') === 'plus') stroke += line({ x: T.x - r, y: T.y }, { x: T.x + r, y: T.y }) + line({ x: T.x, y: T.y - r }, { x: T.x, y: T.y + r });
    else stroke += line({ x: T.x - k, y: T.y - k }, { x: T.x + k, y: T.y + k }) + line({ x: T.x - k, y: T.y + k }, { x: T.x + k, y: T.y - k });
    return { stroke, fill: '' };
  }
  return { stroke, fill: circle(T, r) };
}

/** The page axis nearest to a direction (an upright cross's way up). */
function axisOf(d: Pt): Pt {
  return Math.abs(d.x) > Math.abs(d.y) ? { x: Math.sign(d.x), y: 0 } : { x: 0, y: Math.sign(d.y) || -1 };
}

/**
 * How far from its centre a line along u leaves an upright cross of half-size a: a ×'s ends make a
 * square, half-side a/√2; a +'s a diamond, half-diagonal a.
 */
function crossReach(a: number, u: Pt, o: SymbolOptions): number {
  const ax = Math.abs(u.x), ay = Math.abs(u.y);
  return (o.sc ?? 'x') === 'plus' ? a / Math.max(1e-9, ax + ay) : (a * Math.SQRT1_2) / Math.max(1e-9, ax, ay);
}

/** An sc's cross: its centre and half-size, for a stitch topped at T whose stem (A → T) is L long along dir. */
function scCross(T: Pt, dir: Pt, L: number, K: number): { C: Pt; a: number } {
  const C = add(T, dir, -Math.min(L / 2, 0.42));
  const a = Math.min(0.21, Math.max(0.12, L * 0.3)) * Math.min(K, Math.max(1, (L * 0.45) / 0.21));
  return { C, a };
}

/**
 * The tops of a layout's single crochets mapped to the tops of their crosses (`SymbolOptions.feet`):
 * a stem anchored at an sc's top is drawn from the cross, which sits below that point. Spikes, sc
 * decreases and the low-detail glyphs are left out.
 */
export function scFeet(nodes: readonly ChartNode[], o: SymbolOptions = {}): (p: Pt) => Pt | undefined {
  const K = o.scale ?? 1;
  const key = (p: Pt) => `${Math.round(p.x * 1e4)},${Math.round(p.y * 1e4)}`;
  const m = new Map<string, Pt>();
  for (const n of nodes) {
    if (n.kind !== 'stitch' || n.symbol.spike || n.symbol.seam || n.symbol.tag || n.symbol.legs !== 1) continue;
    if (n.symbol.base !== 'sc' && n.symbol.base !== 'rsc') continue;
    const T: Pt = { x: n.x, y: n.y };
    const legs = n.legs.length ? n.legs : [add(T, { x: Math.cos(n.rot), y: Math.sin(n.rot) }, -1)];
    const mean = legs.reduce((a, p) => ({ x: a.x + p.x / legs.length, y: a.y + p.y / legs.length }), { x: 0, y: 0 });
    const dir0 = norm(sub(T, mean));
    const L = Math.max(0.2, len(sub(T, add(mean, dir0, SYM.gap))));
    // (an upright cross, in a row that grows by increases: straight under its top)
    const dir = n.incRow ? axisOf(dir0) : dir0;
    const { C, a } = scCross(T, dir, L, K);
    // (the cross stands upright on the page; the stem meets it where the stem's line leaves the
    // cross's outline: a ×'s ends make a square, half-side a/√2; a +'s a diamond, half-diagonal a.
    // A fixed a·√½ was right only for a × under an upright stem and a + under a diagonal one.)
    m.set(key(T), add(C, dir, crossReach(a, dir, o)));
  }
  return (p) => (m.size ? m.get(key(p)) : undefined);
}

function smallX(c: Pt, d: Pt, K = 1): string {
  const q = perpOf(d);
  const a = 0.11 * Math.min(K, 1.4);
  const d1 = { x: (d.x + q.x) * a * 0.7071, y: (d.y + q.y) * a * 0.7071 };
  const d2 = { x: (d.x - q.x) * a * 0.7071, y: (d.y - q.y) * a * 0.7071 };
  return line(add(c, d1, -1), add(c, d1)) + line(add(c, d2, -1), add(c, d2));
}

/** Magic-ring symbol (a circle with a tail) — CYC "adjustable ring". */
export function magicRingGlyph(r: number): Glyph {
  const a0 = -Math.PI / 4;
  const p = { x: Math.cos(a0) * r, y: Math.sin(a0) * r };
  const tail = { x: Math.cos(a0) * (r + 0.32), y: Math.sin(a0) * (r + 0.32) + 0.12 };
  return { stroke: circle({ x: 0, y: 0 }, r) + `M${P(p)}Q${f(p.x + 0.22)} ${f(p.y - 0.02)} ${P(tail)}`, fill: '' };
}

/* ------------------------------------------------------------------ legend */

const FULL_US: Record<string, string> = {
  sc: 'single crochet', hdc: 'half double crochet', dc: 'double crochet', tr: 'treble crochet', dtr: 'double treble crochet',
  trtr: 'triple treble crochet', qtr: 'quadruple treble crochet', rsc: 'reverse single crochet (crab stitch)',
};
const FULL_UK: Record<string, string> = {
  sc: 'double crochet', hdc: 'half treble crochet', dc: 'treble crochet', tr: 'double treble crochet', dtr: 'triple treble crochet',
  trtr: 'quadruple treble crochet', qtr: 'quintuple treble crochet', rsc: 'reverse double crochet (crab stitch)',
};

export interface LegendEntry {
  key: string;
  spec: SymbolSpec;
  /** e.g. 'dc', 'dc3tog', '3-dc cl', 'sl st' / UK 'tr', 'tr3tog', '3-tr cl', 'ss' */
  abbr: string;
  name: string;
  count: number;
}

export function legendName(spec: SymbolSpec, terms: Terms): { abbr: string; name: string } {
  const full = terms === 'UK' ? FULL_UK : FULL_US;
  const nm = (t: StitchType) => nameOf(t, terms);
  if (spec.seam === 'sewn') return { abbr: 'sewn seam', name: 'whip stitch / mattress stitch, sewn with a needle (one tick per stitch)' };
  if (spec.seam) return { abbr: `${nm(spec.seam === 'sc' ? 'sc' : 'slst')} seam`, name: `${spec.seam === 'sc' ? full.sc : 'slip stitch'} worked through both pieces (seam)` };
  if (spec.tag === 'knot') return { abbr: spec.size ? `knot st (${spec.size} mm)` : 'knot st', name: `knot stitch (Solomon's knot): a loop drawn out${spec.size ? ` ${spec.size} mm` : ''} and locked with a ${nm('sc')}` };
  if (spec.over) return { abbr: `over ${spec.over}`, name: `stitches worked over a ${spec.over} (${spec.over === 'cord' ? 'dashed' : 'solid'} line at their base)` };
  if (spec.tag === 'clones') return { abbr: 'Clones knot', name: `yarn wrapped${spec.size ? ` ${spec.size} times` : ''} round a long chain, closed with a ${nm('slst')}` };
  if (spec.tag === 'drop') return { abbr: 'drop loop', name: 'drop-loop join: the loop dropped and pulled through (joins, adds no height)' };
  if (spec.tag === 'roll') return { abbr: spec.size ? `${spec.size}-wrap roll st` : 'roll st', name: `roll (bullion) stitch: yarn wrapped${spec.size ? ` ${spec.size} times` : ''} round the hook, drawn through together` };
  switch (spec.base) {
    case 'ch': return { abbr: 'ch', name: 'chain' };
    case 'slst': return { abbr: nm('slst'), name: 'slip stitch' };
    case 'picot': return { abbr: spec.size && spec.size !== 3 ? `ch-${spec.size} picot` : 'picot', name: `picot (${spec.size ?? 3} chains closed with a sl st)` };
    case 'puff': return { abbr: spec.size && spec.size !== 3 ? `${spec.size}-loop puff` : 'puff', name: `puff stitch (${spec.size ?? 3} loops)` };
    case 'popcorn': return { abbr: spec.legs === 5 ? 'pc' : `${spec.legs}-${nm('dc')} pc`, name: `popcorn (${spec.legs} ${nm('dc')} closed together)` };
    default: break;
  }
  const b = spec.base;
  let abbr: string, name: string;
  if (spec.cluster) { abbr = `${spec.legs}-${nm(b)} cl`; name = `${spec.legs}-${full[b] ?? b} cluster`; }
  else if (spec.legs >= 2) { abbr = `${nm(b)}${spec.legs}tog`; name = `${full[b] ?? b} ${spec.legs} together (decrease)`; }
  else { abbr = nm(b); name = full[b] ?? b; }
  if (spec.loop === 'fp' || spec.loop === 'bp') {
    abbr = `${spec.loop}${abbr}`;
    name = `${spec.loop === 'fp' ? 'front' : 'back'} post ${name}`;
  } else if (spec.loop) {
    abbr = `${abbr} ${spec.loop}`;
    name = `${name}, ${spec.loop === 'flo' ? 'front' : 'back'} loop only`;
  }
  if (spec.held) {
    name = `${name}, into a stitch a short row left (two rows below)`;
  } else if (spec.spike) {
    abbr = `spike ${abbr}`;
    name = `spike ${name} (into a row below)`;
  }
  return { abbr, name };
}

const ORDER = ['mr', 'ch', 'slst', 'sc', 'rsc', 'hdc', 'dc', 'tr', 'dtr', 'trtr', 'qtr', 'puff', 'popcorn', 'picot'];

/** Symbols used in a layout (rounds 0..upto), in a stable order, with US/UK names. */
export function legendEntries(layout: ChartLayout, terms: Terms = 'US', upto?: number): LegendEntry[] {
  const m = new Map<string, LegendEntry>();
  const over = new Map<'cord' | 'ring', number>();
  for (const n of layout.nodes) {
    if (upto !== undefined && n.round > upto) continue;
    if (n.over) over.set(n.over, (over.get(n.over) ?? 0) + 1);
    // (the sl st closing a Clones knot is not drawn: the knot's own entry names it)
    if (n.symbol.tag === 'clones' && n.symbol.base === 'slst') continue;
    const e = m.get(n.symbol.key);
    if (e) e.count++;
    else m.set(n.symbol.key, { key: n.symbol.key, spec: n.symbol, ...legendName(n.symbol, terms), count: 1 });
  }
  const out = [...m.values()];
  if (layout.ring?.kind === 'padding') {
    out.push({ key: 'pr', spec: { key: 'pr', base: 'ch', legs: 1, cluster: false, hatches: 0, ...(layout.ring.wraps ? { size: layout.ring.wraps } : {}) }, abbr: 'pr', name: `padding ring (thread wound${layout.ring.wraps ? ` ${layout.ring.wraps} times` : ''} round a finger, used as a ring)`, count: 1 });
  }
  if (layout.ring?.kind === 'magic') {
    out.push({ key: 'mr', spec: { key: 'mr', base: 'ch', legs: 1, cluster: false, hatches: 0 }, abbr: 'mr', name: 'magic ring (adjustable ring)', count: 1 });
  }
  for (const [k, count] of over) {
    const spec: SymbolSpec = { key: `over:${k}`, base: 'sc', legs: 1, cluster: false, hatches: 0, over: k };
    out.push({ key: spec.key, spec, ...legendName(spec, terms), count });
  }
  const rank = (e: LegendEntry) => {
    if (e.spec.over) return 9900;
    const i = ORDER.indexOf(e.key === 'mr' || e.key === 'pr' ? 'mr' : e.spec.base);
    return (i < 0 ? 99 : i) * 100 + (e.spec.legs > 1 ? 10 : 0) + (e.spec.cluster ? 5 : 0) + (e.spec.loop ? 2 : 0) + (e.spec.spike ? 1 : 0);
  };
  return out.sort((a, b) => rank(a) - rank(b) || a.key.localeCompare(b.key));
}

/**
 * Glyph of a symbol drawn on its own (for the legend), in a box of about 1.6 × 2.6 units centred
 * on the origin, stem pointing up.
 */
export function sampleGlyph(spec: SymbolSpec, o: SymbolOptions = {}, heightUnits = 1.9): Glyph {
  if (spec.key === 'mr') return magicRingGlyph(0.45);
  if (spec.key === 'pr') return paddingRingGlyph(0.42, spec.size);
  if (spec.seam) {
    return glyph({
      id: 0, round: 0, kind: 'stitch', type: spec.base, symbol: spec, x: 0, y: 0, rot: 0,
      legs: [{ x: -0.6, y: 0 }, { x: 0.6, y: 0 }], cx: 0, cy: 0, s: 0, course: true, r: 0,
    }, o);
  }
  const h = spec.spike ? 2.3 : spec.base === 'sc' || spec.base === 'rsc' ? 0.95 : spec.base === 'hdc' ? 1.3 : spec.base === 'tr' ? 2.2 : spec.base === 'dtr' ? 2.5 : spec.base === 'trtr' ? 2.7 : spec.base === 'qtr' ? 2.9 : heightUnits;
  const top = { x: 0, y: -h / 2 - 0.1 };
  const bottom = h / 2 + 0.1;
  const n: ChartNode = {
    id: 0, round: 0, kind: 'stitch', type: spec.base, symbol: spec, x: top.x, y: top.y, rot: -Math.PI / 2,
    legs: [], cx: 0, cy: 0, s: 0, course: true, r: 0,
  };
  if (spec.over) {
    // two stitches standing on the line
    const { over, ...sc } = spec;
    const at = (x: number) => glyph({ ...n, symbol: sc, x, y: -0.42, legs: [{ x, y: 0.5 }] }, o).stroke;
    return { stroke: at(-0.26) + at(0.26), fill: '', cord: { kind: over, round: 0, behind: false, d: 'M-0.5 0.32H0.5' } };
  }
  if (spec.tag === 'knot') return glyph({ ...n, kind: 'chain', x: 0, y: 0, rot: 0, len: 1.5 }, o);
  if (spec.base === 'ch') return glyph({ ...n, kind: 'chain', x: 0, y: 0, rot: 0 }, o);
  if (spec.base === 'slst') return glyph({ ...n, kind: 'slst', x: 0, y: 0, rot: 0 }, o);
  if (spec.base === 'picot') return glyph({ ...n, kind: 'picot', x: 0, y: 0.3, rot: -Math.PI / 2 }, o);
  if (spec.legs >= 2 && !spec.cluster && spec.base !== 'popcorn') {
    const w = 0.32;
    n.legs = Array.from({ length: spec.legs }, (_, j) => ({ x: ((j - (spec.legs - 1) / 2) / ((spec.legs - 1) / 2)) * w, y: bottom }));
  } else {
    n.legs = [{ x: 0, y: bottom }];
  }
  return glyph(n, o);
}

