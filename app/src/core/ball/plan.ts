/** A lace ball: the design worked out round by round, its size, its thread, and the written pattern. */
import { compilePattern } from '../notation';
import { paramSetById, type ParamSet } from '../params';
import { estimateYarn } from '../yarn';
import { Build } from './build';
import { drafts } from './ideas';
import type { Stage } from './model';
import { naturalRadius } from './size';
import { ballText, roundText } from './text';
import { BallError, type BallDesign, type BallPlan } from './types';

export const SIZES = { least: 5, most: 12 };

/** The lace settled by the app's springs is taut on a balloon a little larger than the pencil says (measured over the designs of styles.ts). */
export const TAUT_FACTOR = 1;

export function planBall(d: BallDesign): BallPlan {
  const params = paramSetById(d.threadId);
  if (!params) throw new BallError(`There are no stitch sizes for "${d.threadId}".`);
  if (!(d.diameterCm >= SIZES.least && d.diameterCm <= SIZES.most)) throw new BallError(`A ball can be ${SIZES.least} to ${SIZES.most} cm across.`);
  if (!Number.isInteger(d.order) || d.order < 6 || d.order > 12) throw new BallError('A ball has 6 to 12 repeats.');
  const whole = d.construction === 'one-piece', g: Stage = { R: (5 * d.diameterCm) / TAUT_FACTOR, order: d.order, params };
  const good: { b: Build; R: number; cost: number }[] = []; let why = '';
  for (const draft of drafts(d)) {
    const b = new Build(g, whole);
    try { draft.make(b); } catch (e) { if (!(e instanceof BallError) && !/no such place|cannot start/.test(String(e))) throw e; why = e instanceof Error ? e.message : String(e); continue; }
    const R = naturalRadius(g, b.rounds.map((r) => r.ops), whole);
    const off = Math.abs(R / g.R - 1), tight = b.rounds.reduce((s, r) => s + Math.max(0, 1 - r.tier.width / r.tier.arc), 0), full = b.rounds.reduce((s, r) => s + Math.max(0, r.tier.width / r.tier.arc - 1.35) + r.tier.crowd, 0);
    good.push({ b, R, cost: 30 * off + 4 * tight + 6 * full + (draft.cost ?? 0) });
  }
  // the best draft whose written pattern compiles without a word of complaint
  good.sort((x, y) => x.cost - y.cost);
  for (const x of good.slice(0, 12)) { const p = written(d, params, x.b, (2 * x.R * TAUT_FACTOR) / 10); if (p) return p; }
  throw new BallError(`This ball cannot be worked out in this size.${why ? ` ${why}` : ''}`);
}

function written(d: BallDesign, params: ParamSet, b: Build, finishedCm: number): BallPlan | null {
  const rounds = b.rounds.map((r, k) => ({ n: k + 1, zone: r.zone, ops: r.ops, tier: r.tier, ...roundText(r.ops, d.order, k ? b.rounds[k - 1].ops : null) }));
  const p: BallPlan = { design: d, params, rounds, stitches: 0, finishedCm, offPct: 100 * (finishedCm / d.diameterCm - 1), threadM: 0, warnings: [], text: '' };
  const c = compilePattern(ballText(p));
  if (!c.pattern || c.diagnostics.some((x) => x.severity !== 'info')) { if ((globalThis as { __ballDebug?: boolean }).__ballDebug) console.log(ballText(p).split('\n').slice(11, 40).join('\n'), c.diagnostics.map((x) => x.message)); return null; }
  p.stitches = c.pattern.graph.nodes.length;
  p.threadM = estimateYarn(c.pattern, params).total.meters + 0.5; // and the hanging loop
  p.warnings = warningsOf(p);
  p.text = ballText(p);
  return p;
}

function warningsOf(p: BallPlan): string[] {
  const d = p.design, out: string[] = [];
  if (Math.abs(p.offPct) > 5) out.push(`The ball comes out at about ${p.finishedCm.toFixed(1)} cm, not ${d.diameterCm} cm: the rounds do not divide any closer.`);
  if ([7, 9, 11].includes(d.order)) out.push(`${d.order} repeats are unusual: count the first rounds with care.`);
  const tight = p.rounds.filter((r) => r.tier.width / r.tier.arc < 0.85);
  if (tight.length) out.push(`${tight.length === 1 ? 'Round' : 'Rounds'} ${tight.map((r) => r.n).join(', ')} will be pulled tight on the balloon.`);
  return out;
}
