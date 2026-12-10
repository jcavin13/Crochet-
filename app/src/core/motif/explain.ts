/**
 * Automatic sizing made visible, for the layer builder:
 *
 *   explainLayer(spec, P, i)     → per parameter of round i: the chosen value and the alternatives
 *                                  with their predicted excess against the rule that judges the
 *                                  round ("(2 dc, ch 2, 2 dc) → −3 % ✓ · (3 dc, ch 2, 3 dc) → +18 %")
 *   fixesFor(spec, P, i)          → one-tap changes that make round i flat again
 *   roundWords(round)             → "(2 dc, ch 2, 2 dc) corners · 7 dc per side — chosen to lie flat"
 *   suggestNextLayer(spec, P)     → ranked rounds to add, each solved on top of the motif, with reasons
 *                                  ("squares it off", "adds 2.1 cm", "keeps a joinable edge")
 *   suggestNextRounds(spec, P)    → three-round continuations (granny / solid / lacy)
 *
 * Everything uses the same predictor as the solver, so the numbers agree with the flatness check of
 * the compiled motif.
 */
import type { ParamSet } from '../params';
import { ALTERNATE_WORDS } from './layers';
import { LAYERS, LAYER_ORDER, cornerLabel, type LayerInfo } from './layers';
import { planMotif, scoreLayer, type MotifPlan, type PlannedRound, type Scored } from './design';
import type { LayerKind, LayerParams, MotifLayer, MotifSpec, ParamValue } from './spec';
import { SIDES_OF } from './types';

export interface ParamAlt {
  value: ParamValue;
  label: string;
  e: number;
  cls: 'flat' | 'cup' | 'ruffle';
  loose: boolean;
  chosen: boolean;
}
export interface ParamExplain {
  key: string;
  label: string;
  auto: boolean;
  chosen?: ParamValue;
  chosenLabel?: string;
  alts: ParamAlt[];
}
export interface LayerExplain {
  round: number;
  params: ParamExplain[];
  sentence: string;
  /** "judged as a square" / "judged as a circle" */
  rule: string;
}
export interface Fix { key: string; value: ParamValue | 'auto'; text: string; e: number }

const fmt = (info: LayerInfo, key: string, v: ParamValue) => {
  const d = info.params.find((p) => p.key === key);
  return d?.format ? d.format(v) : String(v);
};

function scoredAt(spec: MotifSpec, P: ParamSet, plan: MotifPlan, i: number, fixed: LayerParams): Scored[] {
  const r = plan.rounds[i];
  const ctx = { prev: r.prev, n: LAYERS[r.kind].stage === 'centre' ? 0 : plan.n, m: plan.m, P, heights: spec.heights?.length ? spec.heights : ['sc', 'hdc', 'dc', 'tr'] as const, lacy: spec.lacy ?? 0.5, index: i };
  return scoreLayer(r.kind, fixed, { ctx: { ...ctx, heights: [...ctx.heights] }, track: r.before, poly: r.poly ? { n: plan.n, base: r.base } : undefined });
}

const userParams = (spec: MotifSpec, r: PlannedRound): LayerParams => (r.auto || r.source < 0 ? {} : spec.layers[r.source]?.params ?? {});

/** Why the solver chose each parameter of round `i`. */
export function explainLayer(spec: MotifSpec, P: ParamSet, i: number, plan: MotifPlan = planMotif(spec, P)): LayerExplain | null {
  const r = plan.rounds[i];
  if (!r) return null;
  const info = LAYERS[r.kind];
  const pinned = userParams(spec, r);
  const out: ParamExplain[] = [];
  for (const d of info.params) {
    if (!(d.key in r.params)) continue;
    const { [d.key]: _drop, ...others } = r.params;
    // the other numbers stay as chosen; this one varies
    const per = new Map<string, Scored>();
    for (const s of scoredAt(spec, P, plan, i, others)) {
      const k = String(s.cand.params[d.key]);
      if (!per.has(k)) per.set(k, s);
    }
    let alts: ParamAlt[] = [...per.values()].map((s) => ({
      value: s.cand.params[d.key], label: fmt(info, d.key, s.cand.params[d.key]), e: s.pred.e, cls: s.pred.cls, loose: s.pred.loose,
      chosen: String(s.cand.params[d.key]) === String(r.params[d.key]),
    }));
    const order = (v: ParamValue) => { const k = d.values.findIndex((x) => String(x) === String(v)); return k < 0 ? 1e6 : k; };
    alts.sort((a, b) => order(a.value) - order(b.value));
    const at = alts.findIndex((a) => a.chosen);
    if (alts.length > 5) { const lo = Math.max(0, Math.min(alts.length - 5, at - 2)); alts = alts.slice(lo, lo + 5); }
    if (alts.length <= 1 && !(d.key in pinned)) continue;
    out.push({ key: d.key, label: d.label, auto: !(d.key in pinned), chosen: r.params[d.key], chosenLabel: fmt(info, d.key, r.params[d.key]), alts });
  }
  const rule = r.poly ? `judged as a ${shapeWord(plan.n)}` : 'judged as a circle';
  return { round: i, params: out, sentence: roundWords(r, plan), rule };
}

const shapeWord = (n: number) => ({ 3: 'triangle', 4: 'square', 5: 'pentagon', 6: 'hexagon', 8: 'octagon' } as Record<number, string>)[n] ?? `${n}-gon`;

/** Plain words for a round's numbers. */
export function roundWords(r: PlannedRound, plan: MotifPlan): string {
  const p = r.params;
  const per = r.stage === 'centre' || !plan.n ? undefined : perSideOf(r);
  const st = (p.st as string) ?? 'dc';
  const corner = typeof p.corner === 'string' ? cornerLabel(p.corner, r.kind === 'shape-graded' || r.kind === 'shape-pins' ? String(p.cst ?? 'tr') : st) : undefined;
  const flat = r.pred.cls === 'flat' ? (r.pred.loose ? ' — flat only with loose loops' : ' — chosen to lie flat') : ` — ${r.pred.cls === 'cup' ? 'cups' : 'ruffles'} (${pct(r.pred.e)})`;
  const total = r.cand.round.stitches;
  // a plain round of an alternate-round corner scheme (octagons): say so in plain words
  if (r.cand.plainRound && p.corners === 'split') {
    const half = `${Number(p.half) === 1 ? '' : `${p.half} `}${st}`;
    return `${p.size ?? 3}-${st} groups${Number(p.between) ? `, ch ${p.between} between` : ''} · small corners (${half}, ch ${p.corner}, ${half}): one group split round the corner chain, so the corner stays a space${per !== undefined ? ` · ${per} sts per side` : ''}${flat}`;
  }
  if (r.cand.plainRound) {
    return `plain round, no corner increase — ${ALTERNATE_WORDS} on an octagon${per !== undefined ? ` · ${per} sts per side` : ''}${flat}`;
  }
  switch (r.kind) {
    case 'granny': case 'edge-granny': case 'shape-granny': {
      const c = r.kind === 'shape-granny' ? corner : `(${p.size} ${st}, ch ${p.corner}, ${p.size} ${st})`;
      return `${p.size ?? 3}-${st} groups${Number(p.between) ? `, ch ${p.between} between` : ''} · ${c} corners${per !== undefined ? ` · ${per} sts per side` : ''}${flat}`;
    }
    case 'granny-start': return `${p.size} ${st} × ${plan.n} into a ${p.ring === 'chain' ? 'chain ring' : 'magic ring'}, ch ${p.ch} corners${flat}`;
    case 'solid-start': return `${Number(p.per) * plan.n} ${st} into a magic ring${flat}`;
    case 'flower-start': return `${plan.n * Number(p.per ?? 1)} ${({ pc: 'popcorns', cl: 'clusters', puff: 'puffs', bobble: 'bobbles' } as Record<string, string>)[String(p.st)] ?? 'petals'} into a ${p.ring === 'chain' ? 'chain ring' : 'magic ring'}, ch ${p.ch} between${Number(p.per) === 2 ? ' (corners in every other space)' : ''}${flat}`;
    case 'wheel-start': return `${plan.n * Number(p.per ?? 2)} ${st} spokes into a chain ring, ch ${p.ch} between · a corner every ${Number(p.per) === 2 ? 'other' : `${p.per}th`} space${flat}`;
    case 'bridge': return `${p.a} ${st} next to the corners, ${p.b} ${st} mid-side, one in every space · a ch-${p.bar} bar over each corner space${per !== undefined ? ` · ${per} sts per side` : ''}${flat}`;
    case 'block-bar': return `blocks of ${p.block} ${st}, ch ${p.ch} over ${p.skip} skipped · ${corner} corners${flat}`;
    case 'edge-fans': return `${p.size}-${st} fans in the spaces, ch ${p.ch} bars between · ${corner} corners${flat}`;
    case 'cross-start': return `${p.size} ${st} × ${plan.n} into a ch-${p.ringCh} ring, ch ${p.ch} arcs between${flat}`;
    case 'turned': return `turned round, ${st}${p.loop === 'both' ? '' : ' in the back loop'} · ${corner} corners${per !== undefined ? ` · ${per} sts per side` : ''}${flat}`;
    case 'popcorn-row': return `popcorns, ch ${p.ch} between · ${corner} corners${flat}`;
    case 'edge-fringe': return `sc with a ch-${p.ch} loop every ${Number(p.every) === 1 ? 'stitch' : `${p.every} sts`}${flat}`;
    case 'edge-scallop': return `${p.picots}-picot scallops (${p.fill} sc between picots) over every space${flat}`;
    default:
      if (r.stage === 'centre' || !plan.n) return `${total} stitches round, ${plan.m}-fold${p.ch ? ` · ch ${p.ch} ${r.kind === 'loops' ? 'loops' : 'between'}` : ''}${flat}`;
      return `${corner ?? ''} corners${per !== undefined ? ` · ${per} ${r.cand.sideStitch ?? st} per side` : ''}${Number(p.adj) ? ` · ${p.adj} per side` : ''}${flat}`.replace(/^ corners · /, '');
  }
}

function perSideOf(r: PlannedRound): number | undefined {
  const list = r.cand.round.next;
  const corners = list.map((t, i) => (t.corner ? i : -1)).filter((i) => i >= 0);
  if (!corners.length) return undefined;
  const a = corners[0], b = corners[1] ?? corners[0] + list.length;
  let c = 0;
  for (let x = a + 1; x < b; x++) if (list[x % list.length].kind === 'st') c++;
  return c;
}

const pct = (x: number) => `${x >= 0 ? '+' : '−'}${Math.round(Math.abs(x) * 100)}%`;

/** One-tap fixes for round `i` (when it is not flat, or flat only with loose loops). */
export function fixesFor(spec: MotifSpec, P: ParamSet, i: number, plan: MotifPlan = planMotif(spec, P)): Fix[] {
  const r = plan.rounds[i];
  if (!r || (r.pred.cls === 'flat' && !r.pred.loose)) return [];
  const info = LAYERS[r.kind];
  const pinned = userParams(spec, r);
  const fixes: (Fix & { score: number })[] = [];
  for (const d of info.params) {
    const { [d.key]: _drop, ...pins } = pinned;
    const seen = new Set<string>();
    for (const s of scoredAt(spec, P, plan, i, pins)) {
      const v = s.cand.params[d.key];
      if (v === undefined || String(v) === String(r.params[d.key]) || seen.has(String(v))) continue;
      seen.add(String(v));
      if (s.pred.cls !== 'flat' || s.pred.loose) continue;
      fixes.push({ key: d.key, value: v, text: `Use ${d.label.toLowerCase()} ${fmt(info, d.key, v)} (${pct(s.pred.e)})`, e: s.pred.e, score: s.score + (d.key in pinned ? 0 : 0.2) });
    }
  }
  if (Object.keys(pinned).length) {
    const sp: MotifSpec = { ...spec, layers: spec.layers.map((l, j) => (j === r.source ? { ...l, params: {} } : l)) };
    const alt = planMotif(sp, P).rounds.find((q) => q.source === r.source && !q.auto);
    if (alt && alt.pred.cls === 'flat' && !alt.pred.loose) fixes.push({ key: '*', value: 'auto', text: 'Put every number of this round back on auto', e: alt.pred.e, score: 50 });
  }
  fixes.sort((a, b) => a.score - b.score);
  const seenKey = new Set<string>();
  return fixes.filter((f) => (seenKey.has(f.key) ? false : (seenKey.add(f.key), true))).slice(0, 3).map(({ score: _s, ...f }) => f);
}

/* ------------------------------------------------------------------ suggestions */

export interface LayerSuggestion {
  id: string;
  label: string;
  /** Layers to add (inserted before the edge when the motif has one, else appended). */
  add: MotifLayer[];
  /** Index in spec.layers where they go. */
  at: number;
  reason: string;
  flat: boolean;
  growthMm: number;
  acrossMm: number;
  plan: MotifPlan;
  score: number;
}

const across = (plan: MotifPlan) => {
  const last = plan.rounds[plan.rounds.length - 1];
  return last ? 2 * (last.pred.apothem ?? last.pred.rho) : 0;
};

/** Ranked rounds to add next. */
export function suggestNextLayer(spec: MotifSpec, P: ParamSet, opts: { targetAcrossMm?: number; limit?: number } = {}): LayerSuggestion[] {
  const base = planMotif(spec, P);
  const n = SIDES_OF[spec.shape] ?? 0;
  const lastLayer = spec.layers[spec.layers.length - 1];
  const hasEdge = !!lastLayer && LAYERS[lastLayer.kind]?.stage === 'edge';
  const at = hasEdge ? spec.layers.length - 1 : spec.layers.length;
  const cornered = n > 0 && spec.layers.some((l) => LAYERS[l.kind] && LAYERS[l.kind].stage !== 'centre');
  const kinds = LAYER_ORDER.filter((k) => {
    const info = LAYERS[k];
    if (n === 0) return info.circle && (info.stage === 'centre' || (!hasEdge && info.stage === 'edge')) && k !== 'ring';
    if (!info.polygon) return false;
    if (info.sides && !info.sides.includes(n)) return false;
    if (!cornered) return info.stage === 'centre' ? k !== 'ring' : info.stage === 'shape' ? !k.endsWith('-start') || !spec.layers.length : !hasEdge || info.stage !== 'edge';
    return info.stage === 'body' || (!hasEdge && info.stage === 'edge');
  });
  const out: LayerSuggestion[] = [];
  const a0 = across(base);
  for (const k of kinds) {
    const add: MotifLayer[] = [{ kind: k }];
    const sp: MotifSpec = { ...spec, layers: [...spec.layers.slice(0, at), ...add, ...spec.layers.slice(at)] };
    const plan = planMotif(sp, P);
    const added = plan.rounds.filter((r) => r.source === at && !r.auto);
    if (!added.length) continue;
    const flat = plan.rounds.every((r) => r.pred.cls === 'flat');
    const loose = plan.rounds.some((r) => r.pred.loose);
    const ac = across(plan);
    const info = LAYERS[k];
    const reasons: string[] = [];
    if (n && !cornered && info.stage === 'shape') reasons.push('squares it off');
    else if (n && !cornered && info.stage !== 'centre') reasons.push('starts the corners');
    reasons.push(`adds ${((ac - a0) / 10).toFixed(1)} cm`);
    if (info.stage === 'edge') reasons.push(info.joinable ? 'keeps a joinable edge' : 'decorative edge, awkward to join');
    else if (hasEdge) reasons.push('keeps your edge last');
    if (!flat) reasons.push('will not lie flat here');
    else if (loose) reasons.push('flat with loose loops');
    const over = opts.targetAcrossMm && ac > opts.targetAcrossMm * 1.05 ? 3 + (ac - opts.targetAcrossMm) / 10 : 0;
    const score = (flat ? 0 : 10) + (loose ? 1 : 0) + over + (info.stage === 'edge' ? 0.4 : 0) + (spec.layers.slice(-2).every((l) => l.kind === k) ? 0.6 : 0)
      + (k === lastLayer?.kind ? -0.2 : 0) + LAYER_ORDER.indexOf(k) * 0.005;
    out.push({ id: `add-${k}`, label: info.label, add, at, reason: reasons.join('; '), flat, growthMm: ac - a0, acrossMm: ac, plan, score });
  }
  out.sort((x, y) => x.score - y.score || x.id.localeCompare(y.id));
  return out.slice(0, opts.limit ?? 8);
}

/** Three-round continuations: granny, solid, lacy (only those that stay flat are offered first). */
export function suggestNextRounds(spec: MotifSpec, P: ParamSet): LayerSuggestion[] {
  const n = SIDES_OF[spec.shape] ?? 0;
  const lastLayer = spec.layers[spec.layers.length - 1];
  const hasEdge = !!lastLayer && LAYERS[lastLayer.kind]?.stage === 'edge';
  const at = hasEdge ? spec.layers.length - 1 : spec.layers.length;
  const base = planMotif(spec, P);
  const a0 = across(base);
  const fit = (k: LayerKind) => !n || !LAYERS[k].sides || LAYERS[k].sides!.includes(n);
  const options: { id: string; label: string; kinds: LayerKind[]; why: string }[] = n
    ? [
      { id: 'granny', label: 'Granny rounds', kinds: fit('granny') ? ['granny', 'granny', hasEdge ? 'granny' : 'edge'] : ['solid', 'solid', hasEdge ? 'solid' : 'edge'], why: 'classic groups in the spaces' },
      { id: 'solid', label: 'Solid rounds', kinds: ['solid', 'ridge', hasEdge ? 'solid' : 'edge'], why: 'dense, with a back-loop ridge' },
      { id: 'lacy', label: 'Lacy rounds', kinds: fit('lace') ? ['lace', 'granny', hasEdge ? 'moss' : 'edge'] : ['mesh', 'solid', hasEdge ? 'solid' : 'edge'], why: 'open arches, then filled in' },
    ]
    : [
      { id: 'solid', label: 'Solid rounds', kinds: ['band', 'band', hasEdge ? 'band' : 'edge'], why: 'a bigger flat circle' },
      { id: 'lacy', label: 'Lacy rounds', kinds: ['loops', 'clusters', hasEdge ? 'band' : 'edge'], why: 'loops and clusters' },
      { id: 'texture', label: 'Textured rounds', kinds: ['band', 'popcorns', hasEdge ? 'band' : 'edge'], why: 'popcorns set into solid rounds' },
    ];
  const out: LayerSuggestion[] = [];
  for (const o of options) {
    const add: MotifLayer[] = o.kinds.map((kind) => ({ kind }));
    const sp: MotifSpec = { ...spec, layers: [...spec.layers.slice(0, at), ...add, ...spec.layers.slice(at)] };
    const plan = planMotif(sp, P);
    const flat = plan.rounds.every((r) => r.pred.cls === 'flat');
    const ac = across(plan);
    out.push({ id: `next3-${o.id}`, label: o.label, add, at, reason: `${o.why}; adds ${((ac - a0) / 10).toFixed(1)} cm${flat ? '' : '; will not all lie flat'}`, flat, growthMm: ac - a0, acrossMm: ac, plan, score: flat ? 0 : 10 });
  }
  return out.sort((a, b) => a.score - b.score);
}
