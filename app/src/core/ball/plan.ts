/** A lace ball: the design worked out round by round, its size, its thread, and the written pattern. */
import type { Pattern } from '../graph';
import { compilePattern } from '../notation';
import { paramSetById, simConfig, type ParamSet } from '../params';
import { buildNetwork } from '../sim/network';
import { ballOf, setupBall, type BallFit, type BallReport } from '../sim/onBall';
import { categoryKey, diameterFor, estimateYarn } from '../yarn';
import { Build, type Memory } from './build';
import { drafts } from './ideas';
import type { Stage } from './model';
import { naturalRadius } from './size';
import { LOOPS_IN_TURN, spirals } from './spiral';
import { ballText, roundText, turnText } from './text';
import { BallError, SECOND_SET, STRAINED, WAYS, type BallDesign, type BallPlan, type Idea } from './types';

export const SIZES = { least: 5, most: 12 };

/**
 * The rounds just reach on the ball the pencil finds; blown up until the lace is taut (2 % stretch on average) it is a little
 * larger. A first guess, measured over the designs; `planBall` then puts the lace on the balloon and takes the size from there.
 */
const TAUT: Readonly<Partial<Record<Idea, number>>> = { scales: 1.07, fans: 1.08, pineapple: 1.09, net: 1.06, ribbon: 1.06,
  web: 1.05, lotus: 1.04, argyle: 1.045, chequers: 1.042, firs: 1.055, drops: 1.035, stripes: 1.022, berries: 1.055, ropes: 0.985 };
export const tautOver = (idea: Idea): number => TAUT[idea] ?? 1.04;

interface Candidate { b: Build; R: number; cost: number; /** its pattern, compiled once: only the notes above the rounds change after that */ made?: Pattern | null }

type Drafts = { params: ParamSet; list: Candidate[] };
/** The drafts asked for last: a design is sketched first and then tried on, beginning with the same ones. */
let latest: { key: string; drafts: Drafts } | undefined;
/** Everything the design could be, best first by the pencil. `over`: how much larger the taut ball is than the one the rounds just cover. */
function candidates(d: BallDesign, over: number): Drafts {
  const key = JSON.stringify([d, over]);
  if (latest?.key !== key) latest = { key, drafts: draftsOf(d, over) };
  return latest.drafts;
}
function draftsOf(d: BallDesign, over: number): Drafts {
  const params = paramSetById(d.threadId);
  if (!params) throw new BallError(`There are no stitch sizes for "${d.threadId}".`);
  if (!(d.diameterCm >= SIZES.least && d.diameterCm <= SIZES.most)) throw new BallError(`A ball can be ${SIZES.least} to ${SIZES.most} cm across.`);
  const spiral = d.construction === 'spiral', whole = d.construction !== 'halves';
  if (!WAYS[d.idea].includes(d.construction)) throw new BallError('This idea is not made that way.');
  if (!Number.isInteger(d.order) || d.order < (spiral ? LOOPS_IN_TURN.least : 6) || d.order > (spiral ? LOOPS_IN_TURN.most : 12)) throw new BallError(spiral ? `A turn has ${LOOPS_IN_TURN.least} to ${LOOPS_IN_TURN.most} loops.` : 'A ball has 6 to 12 repeats.');
  // (a spiral does not repeat within a turn: its turns are worked out whole)
  const g: Stage = { R: (5 * d.diameterCm) / over, order: spiral ? 1 : d.order, params }, list: Candidate[] = [], memory: Memory = new Map(), seen = new Set<string>();
  // where a whole ball closes there is hardly any room, and any stitch is too much for it: the last two rounds say nothing (the first set of ideas was tuned with them, and stays as it is)
  const judged = (b: Build) => (whole && SECOND_SET.includes(d.idea) ? b.rounds.length - 2 : b.rounds.length);
  let why = '';
  for (const draft of spiral ? spirals(d) : drafts(d)) {
    const b = new Build(g, whole, d.picots, memory);
    let own = 0;
    try { own = draft.make(b) || 0; } catch (e) { if (!(e instanceof BallError) && !/no such place|cannot start/.test(String(e))) throw e; why = e instanceof Error ? e.message : String(e); continue; }
    if (seen.has(b.id)) continue;
    seen.add(b.id);
    const R = naturalRadius(g, b.rounds.map((r) => r.ops), whole), wide = b.rounds.map((r) => r.tier.width / r.tier.arc);
    const tight = wide.reduce((s, x) => s + Math.max(0, 1.02 - x), 0), full = b.rounds.reduce((s, r, k) => s + (k < judged(b) ? Math.max(0, wide[k] - 1.35) : 0) + r.tier.crowd, 0);
    // loops of more than seven chains look bare and catch on things
    const long = spiral ? 0 : b.rounds.reduce((s, r) => s + Math.max(0, ...r.tier.spots.map((x) => (x.e.kind === 'sp' ? x.e.len - 7 : 0))), 0);
    // (more than nine may not be shown at all, generate.ts)
    const bare = SECOND_SET.includes(d.idea) && b.rounds.some((r) => r.tier.spots.some((x) => x.e.kind === 'sp' && x.e.len > 9)) ? 3 : 0;
    list.push({ b, R, cost: bare + 30 * Math.abs(R / g.R - 1) + 4 * tight + 6 * full + 0.12 * long + (draft.cost ?? 0) + own });
  }
  if (!list.length) throw new BallError(`This ball cannot be worked out in this size.${why ? ` ${why}` : ''}`);
  // (drafts that cost the same stay in their order: the last digits, which are not the same in every browser, do not decide)
  const rank = (x: Candidate) => Math.round(1e7 * x.cost);
  return { params, list: list.sort((x, y) => rank(x) - rank(y)) };
}

/** A plan of which all that decides about it is known; `whole` adds how small and how large its balloon may be, and writes the pattern out with it. */
interface Found { plan: BallPlan; whole(): BallPlan }
/**
 * Where the rounds do not divide at the size asked for, the nearest size at which they do, up to a twelfth away. The plan says what
 * it comes out at (`offPct`), and warns when that is much.
 */
function nearestSize(d: BallDesign, make: (d: BallDesign) => Found): Found {
  let first: BallError | undefined;
  for (const k of [1, 1.02, 0.98, 1.04, 0.96, 1.06, 0.94, 1.08, 0.92]) {
    const cm = Math.min(SIZES.most, Math.max(SIZES.least, d.diameterCm * k));
    try {
      const f = make(k === 1 ? d : { ...d, diameterCm: cm });
      if (k === 1) return f;
      const at = (p: BallPlan): BallPlan => { const q: BallPlan = { ...p, design: d, offPct: 100 * (p.finishedCm / d.diameterCm - 1) }; return { ...q, warnings: warningsOf(q) }; }, plan = at(f.plan);
      // (a ball a tenth larger or smaller is another ball, not this one)
      if (Math.abs(plan.offPct) < 10) return { plan, whole: () => at(f.whole()) };
    } catch (e) { if (!(e instanceof BallError)) throw e; first ??= e; }
  }
  throw first ?? new BallError('This ball cannot be worked out in this size.');
}

/** The ball worked out with the pencil only: quick, its size good to about 5 %. The best draft whose written pattern compiles without a word of complaint. */
export const sketchBall = (d: BallDesign): BallPlan => nearestSize(d, (x) => { const plan = sketched(x); return { plan, whole: () => plan }; }).plan;
function sketched(d: BallDesign): BallPlan {
  const over = tautOver(d.idea), { params, list } = candidates(d, over);
  for (const x of list.slice(0, 12)) { const p = written(d, params, x, (2 * x.R * over) / 10); if (p) return p; }
  throw new BallError('This ball cannot be worked out in this size.');
}

/** A piece of lace on the balloon it fits (core/sim/onBall, what the "On a ball" view shows); null when it does not close round one. */
interface Fitting { fit: BallFit; /** rounds of a half, or of the whole ball */ per: number; /** the round of the hardest pulled place, if it is pulled much harder than the rest */ strained?: number; report(): BallReport }
/** The latest ones, by their rounds: other sizes and other passes come to the same drafts again. */
const fittings = new Map<string, Fitting | null>(), KEEP = 12;
function fitting(p: BallPlan, pattern: Pattern): Fitting | null {
  const key = [p.params.id, ...p.text.split('\n').filter((l) => /^(Rnd|piece|make) /.test(l))].join('\n');
  let f = fittings.get(key);
  if (f === undefined) { f = settled(p, pattern); while (fittings.size >= KEEP) fittings.delete(fittings.keys().next().value!); } else fittings.delete(key);
  fittings.set(key, f);
  return f;
}
/** Told of every draft that has been put on its balloon: a sign of life for whoever waits. */
let tell: () => void = () => {};
export const onTried = (f: () => void): void => { tell = f; };
function settled(p: BallPlan, pattern: Pattern): Fitting | null {
  const net = buildNetwork(pattern.graph, p.params, simConfig);
  if (!ballOf(net).ok) return null;
  const job = setupBall(net, simConfig, { thread: diameterFor(categoryKey(p.params.yarn_weight)), fast: true }), per = pattern.graph.rounds.length / (p.design.construction === 'halves' ? 2 : 1);
  job.run(Infinity, 'fit'); tell();
  const fit = job.fit()!, { worst } = fit.pull;
  return { fit, per, ...(worst.stretch > STRAINED ? { strained: (pattern.graph.nodes[worst.node].round % per) + 1 } : {}), report: () => { job.run(); return job.report()!; } };
}
/** What the balloon says of the plan. The text is left as it is; `whole(true)` writes it out again with what was found. */
function worn(p: BallPlan, pattern: Pattern): { plan: BallPlan; whole(write: boolean): BallPlan } | null {
  const f = fitting(p, pattern);
  if (!f) return null;
  const { fit, per } = f, own = (xs: number[]) => [...new Set(xs.map((k) => (k % per) + 1))], finishedCm = fit.diameter / 10, offPct = 10 * fit.diameter / p.design.diameterCm - 100;
  const says = (fromCm: number, toCm: number | null): BallPlan => {
    const q: BallPlan = { ...p, finishedCm, offPct, balloon: { fromCm, toCm, worst: fit.pull.worst.stretch, ...(f.strained ? { strained: f.strained } : {}), narrow: own(fit.narrow), full: own(fit.full), ...(fit.atLimit?.length ? { atLimit: own(fit.atLimit) } : {}), stretch: fit.pull.rounds.slice(0, per).map((x) => x.stretch) } };
    return { ...q, warnings: warningsOf(q) };
  };
  return { plan: says(finishedCm, null), whole: (write) => { const r = f.report(), q = says(r.from / 10, r.to === null ? null : r.to / 10); return write ? { ...q, text: ballText(q) } : q; } };
}

/**
 * The plan of a ball whose pattern is written already: a design's frozen text (data/presets/ball). The text is the pattern, whatever
 * this version of the designer would make; its size, thread and warnings are read off it. The rounds are only for the quick drawing.
 */
export function planOfText(d: BallDesign, text: string): BallPlan {
  const params = paramSetById(d.threadId), c = compilePattern(text);
  if (!params || !c.pattern) throw new BallError('This pattern could not be read.');
  const p = worn({ design: d, params, rounds: [], stitches: c.pattern.graph.nodes.length, finishedCm: d.diameterCm, offPct: 0, ...threadOf(c.pattern, params), warnings: [], text }, c.pattern);
  if (!p) throw new BallError('This pattern does not close round a ball.');
  return { ...p.whole(false), rounds: roundsLike(d, text) };
}
/** The rounds as the designer has them in mind: of the draft that comes to this text; if none does any longer, of the one it would sketch. */
function roundsLike(d: BallDesign, text: string): BallPlan['rounds'] {
  const has = new Set(text.split('\n').map((l) => l.replace(/^(Rnd \d+) \([AB]\):/, '$1:'))), same = (rounds: BallPlan['rounds']) => rounds.slice(0, -1).every((r) => has.has(`Rnd ${r.n}: ${r.text}. ${r.counted}`));
  try {
    // (the size correction of `planned` goes in thousandths: a few on either side, the nearest first; no more, as each takes a moment)
    const usual = tautOver(d.idea), overs = [usual, ...Array.from({ length: 11 }, (_, k) => (Math.round(1000 * usual) + k - 5) / 1000).sort((a, b) => Math.abs(a - usual) - Math.abs(b - usual))];
    for (const over of overs) for (const x of candidates(d, over).list.slice(0, 20)) { const r = roundsOf(d, x.b); if (same(r)) return r; }
  } catch (e) { if (!(e instanceof BallError)) throw e; }
  try { return sketchBall(d).rounds; } catch { return []; }
}
/** Thread for the whole ball and the hanging loop, and what of it is the second colour's. */
function threadOf(pattern: Pattern, params: ParamSet): Pick<BallPlan, 'threadM' | 'secondM'> {
  const yarn = estimateYarn(pattern, params), b = yarn.byColor?.B;
  return { threadM: yarn.total.meters + 0.5, ...(b ? { secondM: (yarn.total.meters * b.meters) / yarn.net.meters } : {}) };
}

/**
 * The ball, worked out and tried on: of the drafts that look best the first that comes out at the size asked with no round too
 * narrow or too full; else the one that comes nearest. `tries`: how many are put on the balloon (about half a second each).
 */
export const planBall = (d: BallDesign, tries = 8): BallPlan => findBall(d, tries).whole();
/** The same, but for the range of its balloon, which takes about as long again: for a draw that may be turned down. */
export const findBall = (d: BallDesign, tries = 8): Found => nearestSize(d, (x) => planned(x, tries));
function planned(d: BallDesign, tries: number): Found {
  let over = tautOver(d.idea), best: Found | undefined, least = Infinity, left = tries;
  for (let pass = 0; pass < 3 && left > 0; pass++) {
    const { params, list } = candidates(d, over), grown: number[] = [];
    // (in every pass some; the size found corrects the next)
    for (const x of list.slice(0, 12)) {
      if (left <= 0 || grown.length >= Math.ceil(tries / 2)) break;
      const s = written(d, params, x, (2 * x.R * over) / 10), w = s && worn(s, x.made!);
      if (!w) continue;
      const p = w.plan, found: Found = { plan: p, whole: () => w.whole(true) };
      left--; grown.push((5 * p.finishedCm) / x.R);
      const faults = p.balloon!.narrow.length + p.balloon!.full.length + (p.balloon!.strained ? 1 : 0) + (p.balloon!.atLimit?.length ?? 0), off = Math.abs(p.offPct);
      if (!faults && off < 2.5) return found;
      const bad = faults + 0.5 * Math.max(0, off - 2) + 0.1 * (x.cost - list[0].cost);
      if (bad < least) { least = bad; best = found; }
      if (grown.length >= 2 && Math.abs(grown[grown.length - 1] / over - 1) > 0.03 && Math.abs(grown[0] / over - 1) > 0.03) break; // all of another size: correct that first
    }
    if (!grown.length) break;
    // (to a thousandth: it is not known any better, and drafts that are as good as each other are then told apart by their order alone)
    over = Math.round(1000 * grown.sort((a, b) => a - b)[Math.floor(grown.length / 2)]) / 1000;
  }
  if (!best) throw new BallError('This ball cannot be worked out in this size.');
  return best;
}

const roundsOf = (d: BallDesign, b: Build): BallPlan['rounds'] => b.rounds.map((r, k) => ({ n: k + 1, zone: r.zone, ops: r.ops, tier: r.tier, ...(r.ink ? { ink: r.ink } : {}), ...(d.construction === 'spiral' ? turnText(r.ops) : roundText(r.ops, d.order, k ? b.rounds[k - 1].ops : null)) }));
function written(d: BallDesign, params: ParamSet, x: Candidate, finishedCm: number): BallPlan | null {
  const rounds = roundsOf(d, x.b);
  const p: BallPlan = { design: d, params, rounds, stitches: 0, finishedCm, offPct: 100 * (finishedCm / d.diameterCm - 1), threadM: 0, warnings: [], text: '' };
  if (x.made === undefined) { const c = compilePattern(ballText(p)); x.made = c.diagnostics.some((q) => q.severity !== 'info') ? null : c.pattern ?? null; }
  if (!x.made) return null;
  p.stitches = x.made.graph.nodes.length;
  Object.assign(p, threadOf(x.made, params));
  p.warnings = warningsOf(p);
  p.text = ballText(p);
  return p;
}

function warningsOf(p: BallPlan): string[] {
  const d = p.design, out: string[] = [];
  if (Math.abs(p.offPct) > 5) out.push(`The ball comes out at about ${p.finishedCm.toFixed(1)} cm, not ${d.diameterCm} cm: the rounds do not divide any closer.`);
  if (d.construction !== 'spiral' && [7, 9, 11].includes(d.order)) out.push(`${d.order} repeats are unusual: count the first rounds with care.`);
  // (the last round of a whole ball is drawn together, however wide it is)
  const tight = p.balloon ? p.balloon.narrow : p.rounds.filter((r, k) => r.tier.width / r.tier.arc < 0.85 && !(d.construction !== 'halves' && k === p.rounds.length - 1)).map((r) => r.n), full = p.balloon?.full ?? [];
  if (tight.length) out.push(`${tight.length === 1 ? 'Round' : 'Rounds'} ${tight.join(', ')} will be pulled tight on the balloon.`);
  if (full.length) out.push(`${full.length === 1 ? 'Round' : 'Rounds'} ${full.join(', ')} will lie a little full on the balloon.`);
  if (p.balloon?.strained) out.push(`In round ${p.balloon.strained} one place will be pulled much harder than the rest.`);
  return out;
}
