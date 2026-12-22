/**
 * Size as a running radius budget (generators v7, docs/generators_v7_plan.md (ii)).
 *
 * A random design is a long draft of blocks (zones, held-count bands) cut at a block boundary, then
 * finished with a tail (the late re-cut and its net) and an edge. The samplers before v7 cut at a
 * layer count (doily) or where the planned body reached the size less a fixed edging allowance
 * (mandala), so the finished piece landed wherever the tail and edge took it ("≈ 33.1 cm of 30 cm").
 * Here the draft is planned once (extended on top of itself while it is too small), the radius at
 * every block end is read off that plan, and the tail and edge are planned on top of the nearest
 * cuts (the planner's `prefix`: only the new rounds are planned). The cut whose finished radius lands
 * closest to the target wins.
 *
 * Every radius here is the plan's (the closed-form predictor's `r`), not the compiled check's; the
 * sampler judges the finished pattern by the real one and may move the cut by a block (randomSpec,
 * randomMandala, version 7 / 5).
 */
import type { ParamSet } from '../params';
import { planDoily, type Plan } from './generate';
import type { DoilySpec, RoundSpec } from './types';

/** Index (into plan.planned) of the last planned round made for a layer below `layers`, or −1. */
export function lastOfLayers(plan: Plan, layers: number): number {
  let k = -1;
  plan.planned.forEach((p, i) => { if (p.source < layers) k = i; });
  return k;
}
/** Planned finished radius (mm) of a plan, or of its rounds up to index `k`. */
export const radiusOf = (plan: Plan, k = plan.planned.length - 1): number => plan.planned[k]?.pred.r ?? 0;

export interface SizedCut {
  rounds: RoundSpec[];
  /** layers of the draft kept (the cut) */
  cut: number;
  /** the planned finished radius of the cut design, mm */
  r: number;
  /** the other block ends, nearest first, with their planned finished radius (for a move by a block) */
  others: { cut: number; rounds: RoundSpec[]; r: number }[];
}

/**
 * The draft cut at the block end whose finished radius (with `after`: tail and edge) lands closest to
 * `targetR` (mm). `blocks` must start with the hub; at least `minLayers` layers are kept. The draft
 * is extended by further blocks (never re-planned from the start) until it reaches the target.
 */
export function cutToSize(base: Omit<DoilySpec, 'rounds'>, blocks: RoundSpec[][], after: RoundSpec[], targetR: number, params: ParamSet, minLayers = 3): SizedCut {
  const ends: number[] = [];
  const draft: RoundSpec[] = [];
  let plan: Plan | undefined;
  let b = 0;
  // plan the draft in steps: the first few blocks, then more on top while the body is too small
  while (b < blocks.length) {
    const before = draft.length;
    let added = 0;
    for (; b < blocks.length && (added < 4 || before === 0 && added < 6); b++, added++) { draft.push(...blocks[b]); ends.push(draft.length); }
    const spec: DoilySpec = { ...base, rounds: [...draft] };
    plan = plan && before > 0 ? planDoily(spec, params, { backtrack: false, prefix: { plan, layers: before } }) : planDoily(spec, params, { backtrack: false });
    if (radiusOf(plan) >= targetR) break;
  }
  const p = plan!;
  const rAt = (e: number) => radiusOf(p, lastOfLayers(p, e));
  // the finished radius at a cut: the tail and edge planned on top of the draft's rounds
  const memo = new Map<number, { rounds: RoundSpec[]; r: number }>();
  const finish = (e: number) => {
    const hit = memo.get(e);
    if (hit) return hit;
    const rounds = [...draft.slice(0, e), ...after];
    const fp = planDoily({ ...base, rounds }, params, { backtrack: false, prefix: { plan: p, layers: e } });
    const out = { rounds, r: radiusOf(fp) };
    memo.set(e, out);
    return out;
  };
  const ok = ends.filter((e) => e >= minLayers);
  if (!ok.length) ok.push(ends[ends.length - 1] ?? draft.length);
  // first guess: what the tail and edge add on top of the cut nearest the target
  const guessAt = ok.reduce((x, e) => (Math.abs(rAt(e) - targetR) < Math.abs(rAt(x) - targetR) ? e : x), ok[0]);
  const delta = finish(guessAt).r - rAt(guessAt);
  const order = [...ok].sort((x, y) => Math.abs(rAt(x) + delta - targetR) - Math.abs(rAt(y) + delta - targetR));
  // the best guesses, measured exactly
  const exact = order.slice(0, 3).map((e) => ({ cut: e, ...finish(e) }));
  exact.sort((x, y) => Math.abs(x.r - targetR) - Math.abs(y.r - targetR));
  const [best, ...others] = exact;
  return { rounds: best.rounds, cut: best.cut, r: best.r, others };
}

/**
 * A draft cut so that the finished design has the number of rounds asked for (doily version 9): the
 * rounds the planner adds (a straightening or opening round) and every round of a multi-round layer
 * are counted, as the maker counts them. The draft is planned once; every layer boundary is a possible
 * cut, a block end preferred; `afters` are the endings to try in order (tail and edge, then the edge
 * alone): a later one only when no cut before an earlier one lands in the range, so vintage growth keeps
 * its late re-cut. The likeliest cuts are planned to the end and counted; the one nearest `want`
 * inside `range` wins, else the nearest to the range.
 */
export function cutToRounds(base: Omit<DoilySpec, 'rounds'>, blocks: RoundSpec[][], afters: RoundSpec[][], want: number, range: [number, number], params: ParamSet): { rounds: RoundSpec[]; n: number } {
  const draft: RoundSpec[] = [];
  const blockEnds = new Set<number>();
  let plan: Plan | undefined;
  for (let b = 0; b < blocks.length;) {
    const before = draft.length;
    let added = 0;
    for (; b < blocks.length && added < 3; b++, added++) { draft.push(...blocks[b]); blockEnds.add(draft.length); }
    const spec: DoilySpec = { ...base, rounds: [...draft] };
    plan = plan && before > 0 ? planDoily(spec, params, { backtrack: false, prefix: { plan, layers: before } }) : planDoily(spec, params, { backtrack: false });
    if (plan.planned.length >= range[1]) break;
  }
  const p = plan!;
  const [lo, hi] = range;
  const outside = (n: number) => (n < lo ? lo - n : n > hi ? n - hi : 0);
  const score = (n: number, cut: number, a: number) => 100 * outside(n) + Math.abs(n - want) + (blockEnds.has(cut) ? 0 : 0.6) + 20 * a;
  const guesses: { cut: number; a: number; s: number }[] = [];
  for (let cut = 1; cut <= draft.length; cut++) {
    const body = lastOfLayers(p, cut) + 1;
    afters.forEach((after, a) => guesses.push({ cut, a, s: score(body + after.length, cut, a) }));
  }
  guesses.sort((x, y) => x.s - y.s || x.cut - y.cut || x.a - y.a);
  let best: { rounds: RoundSpec[]; n: number; s: number } | null = null;
  for (const g of guesses.slice(0, 8)) {
    // (a finished cut can only be as good as its score says at best)
    if (best && best.s <= g.s) break;
    const rounds = [...draft.slice(0, g.cut), ...afters[g.a]];
    const n = planDoily({ ...base, rounds }, params, { backtrack: false, prefix: { plan: p, layers: g.cut } }).planned.length;
    const s = score(n, g.cut, g.a);
    if (!best || s < best.s) best = { rounds, n, s };
  }
  return { rounds: best!.rounds, n: best!.n };
}
