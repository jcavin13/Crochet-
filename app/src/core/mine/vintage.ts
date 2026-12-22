/**
 * Vintage style: a seeded sampler whose openings, layer-to-layer transitions, endings, symmetry
 * orders and "character" parameters are the counts mined from the vintage reconstructions
 * (catalogue.ts `LayerPriors`). With 20-odd pieces these are priors, not a learned model: a
 * transition seen once is as likely as the alternatives seen once.
 *
 *   vintageSpec(seed, priors, { params, title })  → DoilySpec   (deterministic per seed)
 *   moreLike(spec, seed, priors, { params })      → DoilySpec   (a vintage piece's layers, varied)
 */
import { planDoily } from '../generate/generate';
import { prng } from '../generate/random';
import { MOTIFS } from '../generate/motifs';
import type { DoilySpec, MotifId, ParamValue, RoundParams, RoundSpec } from '../generate/types';
import type { ParamSet } from '../params';
import type { LayerPriors } from './catalogue';

/** Parameters that change a layer's shape (pinned), and those that are its character (preferred). */
const STRUCTURAL = new Set(['rounds', 'crest', 'pairs', 'form', 'style', 'gap']);
const CHARACTER = new Set(['ch', 'st', 'picot', 'picots', 'width', 'size', 'base', 'legs', 'tall', 'ends', 'point', 'bar', 'every', 'grow', 'mid']);

function pickWeighted<T extends string>(rnd: () => number, w: Record<T, number>, exclude: string[] = []): T | undefined {
  const entries = (Object.entries(w) as [T, number][]).filter(([k, v]) => v > 0 && !exclude.includes(k)).sort((a, b) => (a[0] < b[0] ? -1 : 1));
  const total = entries.reduce((a, [, v]) => a + v, 0);
  if (!total) return undefined;
  let x = rnd() * total;
  for (const [k, v] of entries) { x -= v; if (x <= 0) return k; }
  return entries[entries.length - 1][0];
}
const pickOne = <T>(rnd: () => number, xs: T[]): T => xs[Math.floor(rnd() * xs.length) % xs.length];

function layerFor(rnd: () => number, motif: MotifId, priors: LayerPriors, first: boolean): RoundSpec {
  const seen = priors.params[motif] ?? {};
  const params: RoundParams = {}, prefer: RoundParams = {};
  for (const [k, vs] of Object.entries(seen).sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    if (!vs.length) continue;
    const v = pickOne(rnd, vs) as ParamValue;
    if (STRUCTURAL.has(k)) params[k] = v;
    else if (CHARACTER.has(k)) prefer[k] = v;
  }
  if (first && motif === 'centre' && !params.style) params.style = 'solid';
  const out: RoundSpec = { motif };
  if (Object.keys(params).length) out.params = params;
  if (Object.keys(prefer).length) out.prefer = prefer;
  return out;
}

const spanOf = (rs: RoundSpec) => Math.max(1, MOTIFS[rs.motif].span?.(rs.params ?? {}) ?? 1);

function sampleOnce(rnd: () => number, priors: LayerPriors, minRounds: number, maxRounds: number): { n: number; rounds: RoundSpec[] } {
  const n = Math.min(24, Math.max(3, Number(pickWeighted(rnd, priors.symmetry) ?? 8)));
  const first = (pickWeighted(rnd, priors.openings) ?? 'centre') as MotifId;
  const rounds: RoundSpec[] = [layerFor(rnd, first, priors, true)];
  let total = spanOf(rounds[0]);
  for (let guard = 0; guard < 24 && total < maxRounds; guard++) {
    const cur = rounds[rounds.length - 1].motif;
    const w = { ...(priors.next[cur] ?? {}) };
    const recent = rounds.slice(-2).map((r) => r.motif);
    const exclude: string[] = recent.length === 2 && recent[0] === recent[1] ? [recent[0]] : [];
    if (total < minRounds) exclude.push('$end');
    exclude.push('centre');
    let nx = pickWeighted(rnd, w, exclude);
    if (!nx) {
      if (total >= minRounds) break;
      // a dead end before the piece is big enough: continue from what follows anything
      const any: Record<string, number> = {};
      for (const row of Object.values(priors.next)) for (const [k, v] of Object.entries(row)) if (k !== '$end' && k !== 'centre') any[k] = (any[k] ?? 0) + v;
      nx = pickWeighted(rnd, any, exclude);
      if (!nx) break;
    }
    if (nx === '$end') break;
    const rs = layerFor(rnd, nx as MotifId, priors, false);
    if (total + spanOf(rs) > maxRounds + 1) break;
    rounds.push(rs);
    total += spanOf(rs);
  }
  return { n, rounds };
}

export interface VintageOptions {
  params: ParamSet;
  /**
   * Finished rounds in the piece [min, max], those the planner adds included. Absent: layers for 5–12
   * rounds, the span of the vintage pieces, with whatever the planner adds.
   */
  rounds?: [number, number];
  title?: string;
  terms?: 'US' | 'UK';
}

const solved = (spec: DoilySpec, params: ParamSet) => {
  const plan = planDoily(spec, params);
  return { bad: plan.planned.filter((p) => p.pred.cls !== 'flat').length + plan.warnings.filter((w) => /skipped|could not/.test(w)).length, n: plan.planned.length };
};
const missed = (spec: DoilySpec, params: ParamSet) => solved(spec, params).bad;

/**
 * A vintage-style design for `seed`: the first of up to 12 draws that solves flat within the rounds
 * asked for, else the best (flat first, then nearest the range, which its notes then own up to). A
 * draw is made of layers and the planner adds rounds between them, so the next one asks for as many
 * layers fewer as the last came out over.
 */
export function vintageSpec(seed: number, priors: LayerPriors, o: VintageOptions): DoilySpec {
  const rnd = prng(seed ^ 0x5eed1870);
  const [lo, hi] = o.rounds ?? [5, 12];
  const outside = (n: number) => (!o.rounds ? 0 : n < lo ? lo - n : n > hi ? n - hi : 0);
  let best: { spec: DoilySpec; bad: number; off: number; n: number } | null = null;
  let shift = 0;
  for (let attempt = 0; attempt < 12; attempt++) {
    const { n, rounds } = sampleOnce(rnd, priors, Math.max(2, lo - shift), Math.max(2, hi - shift));
    const spec: DoilySpec = {
      symmetry: n, rounds, seed, terms: o.terms ?? 'US', target: { shape: 'flat' },
      title: o.title ?? `Vintage-style ${n}-point doily`,
      notes: 'Vintage style: layers, order and character sampled from the 1847–1915 corpus (core/mine).',
    };
    const { bad, n: made } = solved(spec, o.params);
    const off = outside(made);
    if (!best || bad < best.bad || (bad === best.bad && off < best.off)) best = { spec, bad, off, n: made };
    if (bad === 0 && off === 0) break;
    if (off) shift = Math.max(0, shift + (made > hi ? made - hi : made - lo));
  }
  const { spec, off, n } = best!;
  return off ? { ...spec, notes: `${lo === hi ? lo : `${lo} to ${hi}`} rounds were asked for; this one takes ${n}. ${spec.notes}` } : spec;
}

/**
 * "More like this": a vintage piece's layer sequence with its numbers released to the solver and
 * varied — another symmetry order, the character values of other vintage pieces, and now and then
 * one layer swapped for one that follows its neighbour in the corpus.
 */
export function moreLike(base: DoilySpec, seed: number, priors: LayerPriors, o: { params: ParamSet; title?: string }): DoilySpec {
  const rnd = prng(seed ^ 0x11ce);
  let best: { spec: DoilySpec; bad: number } | null = null;
  for (let attempt = 0; attempt < 8; attempt++) {
    const n0 = base.symmetry;
    const orders = [n0, n0, ...[n0 - 2, n0 - 1, n0 + 1, n0 + 2, n0 * 2, Math.round(n0 / 2)].filter((x) => x >= 4 && x <= 16)];
    const n = pickOne(rnd, orders);
    const rounds: RoundSpec[] = base.rounds.map((r, i) => {
      const keep: RoundParams = {};
      for (const [k, v] of Object.entries(r.params ?? {})) if (STRUCTURAL.has(k) || k === 'st') keep[k] = v;
      const fresh = layerFor(rnd, r.motif, priors, i === 0);
      return { motif: r.motif, ...(Object.keys(keep).length ? { params: keep } : {}), ...(fresh.prefer ? { prefer: fresh.prefer } : {}) };
    });
    if (rounds.length > 2 && rnd() < 0.5) {
      const i = 1 + Math.floor(rnd() * (rounds.length - 1));
      const alt = pickWeighted(rnd, priors.next[rounds[i - 1].motif] ?? {}, ['$end', 'centre', rounds[i].motif]);
      if (alt) rounds[i] = layerFor(rnd, alt as MotifId, priors, false);
    }
    const spec: DoilySpec = { ...base, symmetry: n, rounds, seed, title: o.title ?? base.title?.replace(/^After /, 'Like '), notes: `${base.notes ?? ''} Varied: seed ${seed}.`.trim() };
    const bad = missed(spec, o.params);
    if (!best || bad < best.bad) best = { spec, bad };
    if (bad === 0) break;
  }
  return best!.spec;
}
