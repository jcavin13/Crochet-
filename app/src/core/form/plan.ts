/** Lace on a form: the design worked out round by round, put on the form it is asked for, and written down. */
import { BallError } from '../ball/types';
import type { Memory } from '../ball/build';
import { inRing, st } from '../ball/weave';
import { roundText } from '../ball/text';
import { inkOf } from '../ball/ink';
import { compilePattern } from '../notation';
import { paramSetById, simConfig, type ParamSet } from '../params';
import { buildNetwork } from '../sim/network';
import { setupForm } from '../sim/onForm';
import { categoryKey, diameterFor, estimateYarn } from '../yarn';
import { FormBuild, profileOf } from './build';
import { finish } from './edges';
import { draftsOn } from './ideas';
import { formText, type FormSpec } from './shape';
import { FormError, type FormDesign, type FormPiece, type FormPlan, type FormRound } from './types';

interface Candidate { b: FormBuild; foot: number; cost: number }
/** A link stretched by more than this stands out, as on a ball. */
const STRAINED = 0.4;

/** Everything the design could be on this form, best first by the pencil. `more`: how much further than the pencil says the rounds reach, mm. */
function candidates(d: FormDesign, spec: FormSpec, params: ParamSet, over: number, more: number): Candidate[] {
  const on = profileOf(spec), memory: Memory = new Map(), list: Candidate[] = [], seen = new Set<string>(), sleeve = spec.kind === 'jar'; let why = '';
  const first = new FormBuild(on, d.order, params, over);
  for (const draft of draftsOn(d, { sleeve, design: d }, first.end)) {
    const b = new FormBuild(on, d.order, params, over, memory); let own = 0, foot = 0;
    try {
      // a sleeve begins with a close round of sc in a ring of chains
      if (sleeve) b.put([inRing(st('sc', Math.max(4, Math.round((b.arc(3) * 1.012) / params.stitches.sc.width))))]);
      own = draft.make(b) || 0; foot = b.rounds.length; finish(b, d.edge, d.flare ?? 0);
    } catch (e) { if (!(e instanceof BallError) && !/no such place|cannot start/.test(String(e))) throw e; why = e instanceof Error ? e.message : String(e); continue; }
    if (seen.has(b.id)) continue;
    seen.add(b.id);
    const rs = b.rounds.slice(sleeve ? 1 : 0, foot), wide = rs.map((r) => r.tier.width / r.tier.arc), off = Math.abs(b.rounds[foot - 1].tier.s + more - b.end);
    const tight = wide.reduce((s, x) => s + Math.max(0, 1 - x), 0), full = rs.reduce((s, r, k) => s + Math.max(0, wide[k] - 1.35) + r.tier.crowd, 0), long = rs.reduce((s, r) => s + Math.max(0, ...r.tier.spots.map((x) => (x.e.kind === 'sp' ? x.e.len - 7 : 0))), 0);
    list.push({ b, foot, cost: (sleeve ? 0.15 : 1) * Math.max(0, off - 0.4) + 4 * tight + 6 * full + 0.12 * long + (draft.cost ?? 0) + own });
  }
  if (!list.length) throw new FormError(`This cannot be worked out in this size.${why ? ` ${why}` : ''}`);
  const rank = (x: Candidate) => Math.round(1e7 * x.cost);
  return list.sort((x, y) => rank(x) - rank(y));
}

const headOf = (d: FormDesign, params: ParamSet): string[] => [`title: ${d.title}`, 'terms: US', 'notation: 2', `yarn: ${params.yarn_weight}`, `hook: ${d.hookMm ?? params.hook_mm}mm`, `params: ${params.id}`, `colors: A ${d.color.name} ${d.color.hex}${d.second ? `; B ${d.second.name} ${d.second.hex}` : ''}`];

/** The rounds as they are written. */
export function roundsOf(b: FormBuild, order: number, foot: number, sleeve: boolean): FormRound[] {
  return b.rounds.map((r, k): FormRound => {
    const t = roundText(r.ops, order, k ? b.rounds[k - 1].ops : null), n = t.count;
    return { n: k + 1, ops: r.ops, tier: r.tier, ...t, ...(sleeve && !k ? { text: `ch ${n}, join to form ring, ch 1, sc in each ch of ring, join`, counted: `(${n})` } : {}), ...(r.ink ? { ink: r.ink } : {}), ...(k >= foot ? { edge: true } : {}) };
  });
}
/** The letter after a round's number: in the first round, and where the colour in hand is another. */
export function lettered(rs: readonly FormRound[]): string[] {
  const begun = (r: FormRound) => r.ink ?? r.ops.map(inkOf).find((x) => x) ?? 'A', ended = (r: FormRound) => inkOf(r.ops[r.ops.length - 1]) ?? begun(r);
  return rs.map((r, k) => `Rnd ${r.n}${!k || begun(r) !== ended(rs[k - 1]) ? ` (${begun(r)})` : ''}: ${r.text}${k === rs.length - 1 ? ', fasten off' : ''}. ${r.counted}`);
}

/** A piece put on its form: what the 3D view shows of it. Null: its text does not compile without a message. */
export function tryOn(d: FormDesign, spec: FormSpec, params: ParamSet, rounds: FormRound[]): FormPiece | null {
  const { piece: name, ...alone } = spec, c = compilePattern([...headOf(d, params), `form: ${formText([alone])}`, '', ...lettered(rounds)].join('\n'));
  if (!c.pattern || c.diagnostics.some((x) => x.severity !== 'info')) return null;
  const job = setupForm(buildNetwork(c.pattern.graph, params, simConfig), simConfig, { forms: [alone], thread: diameterFor(categoryKey(params.yarn_weight)), quick: true });
  job.run();
  const r = job.report()!.parts[0], own = (xs: number[]) => xs.map((k) => k + 1);
  return { ...(name ? { name } : {}), spec, rounds, size: r.size, tug: ((r.rounds[(spec.to ?? rounds.length) - 1]?.stretch ?? 0) - r.pull) * 4.5, narrow: own(r.narrow), full: own(r.full), worst: r.worst.stretch, ...(r.flare === undefined ? {} : { flare: r.flare }) };
}

/** Of the drafts that look best the first that fits the form asked for with no round too narrow or too full; else the one that comes nearest. */
export function planPiece(d: FormDesign, spec: FormSpec, tries = 10): FormPiece {
  const params = paramSetById(d.threadId);
  if (!params) throw new FormError(`There are no stitch sizes for "${d.threadId}".`);
  let over = 1.03, more = 0, best: FormPiece | undefined, least = Infinity, left = tries;
  for (let pass = 0; pass < 4 && left > 0; pass++) {
    const tugs: number[] = [], list = candidates(d, spec, params, over, more), found: number[] = [];
    for (const x of list.slice(0, 14)) {
      if (left <= 0 || found.length >= Math.ceil(tries / 2)) break;
      const p = tryOn(d, { ...spec, to: x.foot }, params, roundsOf(x.b, d.order, x.foot, spec.kind === 'jar'));
      if (!p) continue;
      left--; found.push(p.size); tugs.push(p.tug ?? 0);
      const faults = p.narrow.length + p.full.length + (p.worst > STRAINED ? 1 : 0), off = 100 * Math.abs(p.size - 1);
      if (!faults && off < 2.5) return p;
      const bad = faults + 0.6 * Math.max(0, off - 2) + 0.1 * (x.cost - list[0].cost);
      if (bad < least) { least = bad; best = p; }
      if (found.length >= 2 && found.every((q) => Math.abs(q - 1) > 0.03)) break;
    }
    if (!found.length) break;
    // (to a thousandth: drafts as good as each other are then told apart by their order alone)
    if (spec.kind !== 'jar') more -= 0.8 * [...tugs].sort((a, b) => a - b)[Math.floor(tugs.length / 2)];
    more = Math.round(100 * more) / 100;
    over = Math.round(1000 * over * [...found].sort((a, b) => a - b)[Math.floor(found.length / 2)]) / 1000;
  }
  if (!best) throw new FormError('This cannot be worked out in this size.');
  return best;
}

/** Thread for a pattern, and what of it is the second colour's. */
export function threadOf(text: string, params: ParamSet): Pick<FormPlan, 'threadM' | 'secondM' | 'stitches'> {
  const c = compilePattern(text), bad = c.diagnostics.filter((x) => x.severity !== 'info');
  if (!c.pattern || bad.length) throw new FormError(`The pattern does not compile: ${bad[0]?.message ?? ''}`);
  const yarn = estimateYarn(c.pattern, params), b = yarn.byColor?.B;
  return { stitches: c.pattern.graph.nodes.length, threadM: yarn.total.meters + 0.5, ...(b ? { secondM: (yarn.total.meters * b.meters) / yarn.net.meters } : {}) };
}
export { headOf };
