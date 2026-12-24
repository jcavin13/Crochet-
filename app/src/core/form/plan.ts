/** Lace on a form: the design worked out round by round, put on the form it is asked for, and written down. */
import { BallError } from '../ball/types';
import type { Memory } from '../ball/build';
import { each, inRing, inSt, st, tog } from '../ball/weave';
import { roundText } from '../ball/text';
import { compilePattern } from '../notation';
import type { Tier } from '../ball/model';
import type { Op } from '../generate/types';
import { paramSetById, simConfig, type ParamSet } from '../params';
import { buildNetwork } from '../sim/network';
import { setupForm } from '../sim/onForm';
import { categoryKey, diameterFor, estimateYarn } from '../yarn';
import { FormBuild, profileOf, roundKey } from './build';
import { archOf, finish, SHELLS, VEES, WIDER } from './edges';
import { draftsOn, fromBalls } from './ideas';
import { formText, neckOf, type FormSpec } from './shape';
import { formPatternText, headOf, lettered } from './text';
import { FormError, type FormDesign, type FormPiece, type FormPlan, type FormRound } from './types';

interface Candidate { b: FormBuild; foot: number; cost: number }
/** A link stretched by more than this stands out, as on a ball. */
const STRAINED = 0.4;

const loopsIn = (t: Tier | undefined): number => (t?.spots ?? []).filter((x) => x.e.kind === 'sp').length;
/** Everything the design could be on this form, best first by the pencil. `more`: how much further than the pencil says the rounds reach, mm; `like`: loops of a repeat in the last round of the half before. */
function candidates(d: FormDesign, spec: FormSpec, params: ParamSet, over: number, more: number, avoid: ReadonlySet<string> = new Set(), like?: number): Candidate[] {
  const on = profileOf(spec), memory: Memory = new Map(), list: Candidate[] = [], seen = new Set<string>(), sleeve = spec.kind === 'jar', /** (an angel's second colour is that of its halo) */ idea: FormDesign = d.shape === 'angel' ? { ...d, second: undefined } : d, over_ = sleeve || spec.kind === 'doll'; let why = '';
  const first = new FormBuild(on, d.order, params, over);
  const half = spec.kind === 'egg', sc = params.stitches.sc;
  // (loops of an egg's half over four stitches or over three: the lower ones leave more room for the lace)
  for (const [draft, gap] of draftsOn(idea, { sleeve: over_, design: idea }, first.end).flatMap((x) => (half && !fromBalls(d.idea) ? [[x, 4], [x, 3]] as const : [[x, 4]] as const))) {
    const b = new FormBuild(on, d.order, params, over, memory); let own = 0, foot = 0;
    b.avoid = avoid;
    if (sleeve) b.past = -more;
    // (before the loops of an egg's half the lace lies tauter than the pencil says)
    if (half && !fromBalls(d.idea)) { b.spare = sc.height + (gap === 4 ? 1.45 : 1.05) * sc.width; b.hem = 1.065; }
    try {
      // a sleeve begins with a close round of sc in a ring of chains, just as long as the jar is round
      if (sleeve) b.put([inRing(st('sc', Math.max(4, Math.round((b.arc(3) * over) / params.stitches.sc.width))))]);
      if (spec.kind === 'doll') { head(b, neckOf(spec) / over); b.top = b.s; }
      own = draft.make(b) || 0; foot = b.rounds.length; finish(b, d.edge, d.flare ?? 0, gap);
      // (the loops of an egg's half reach to the line where the other half begins, not over it)
      if (spec.kind === 'egg') foot = b.rounds.length;
    } catch (e) { if (!(e instanceof BallError) && !/no such place|cannot start/.test(String(e))) throw e; why = e instanceof Error ? e.message : String(e); continue; }
    if (seen.has(b.id)) continue;
    seen.add(b.id);
    const rs = b.rounds.slice(sleeve ? 1 : b.top ? b.rounds.findIndex((r) => r.tier.s > b.top + 0.1) : 0, foot), wide = rs.map((r) => r.tier.width / r.tier.arc), off = Math.abs(b.rounds[foot - 1].tier.s + (half ? archOf(b) : 0) + (sleeve ? 0 : more) - b.end);
    const tight = wide.reduce((s, x) => s + Math.max(0, 1 - x), 0), full = rs.reduce((s, r, k) => s + Math.max(0, wide[k] - 1.35) + r.tier.crowd, 0), long = rs.reduce((s, r) => s + Math.max(0, ...r.tier.spots.map((x) => (x.e.kind === 'sp' ? x.e.len - 7 : 0))), 0);
    // (round a jar the close round at the foot, which all but rows of fans have, is to be as wide as it to within two or three hundredths: which stitch it is made of tells)
    // (the same for the close round that the loops of an egg's half hang on)
    const egg = spec.kind === 'egg' && !fromBalls(d.idea), last = wide[wide.length - (egg ? 2 : 1)], hemmed = egg ? 8 * Math.max(0, 1.03 - last, last - 1.1) : sleeve && d.idea !== 'boughs' ? 8 * Math.max(0, 1.027 - last, last - 1.055) : 0;
    // (the ribbon goes to and fro through the loops of an egg's two halves: easier, and neater, where there are as many)
    const uneven = like !== undefined && loopsIn(b.tier) !== like ? 3 : 0;
    list.push({ b, foot, cost: uneven + hemmed + (sleeve ? 0.3 : 1) * Math.max(0, off - 0.4) + 4 * tight + 6 * full + 0.12 * long + (draft.cost ?? 0) + own });
  }
  if (!list.length) throw new FormError(`This cannot be worked out in this size.${why ? ` ${why}` : ''}`);
  const rank = (x: Candidate) => Math.round(1e7 * x.cost);
  return list.sort((x, y) => rank(x) - rank(y));
}

/** A doll's head in rounds of sc, round its ball and in to the neck. */
function head(b: FormBuild, neck: number) {
  const h = b.g.params.stitches.sc.height, w = b.g.params.stitches.sc.width;
  b.put([inRing(st('sc', 1))]);
  for (let k = 0; k < 40 && b.s + 0.6 * h < neck; k++) {
    const n = b.tier.spots.length, want = Math.round(b.arc(b.s + h) / w / 1.02), m = Math.max(3, Math.min(n + 1, Math.max(n - 1, want)));
    // (what is added or taken together moves on by a stitch or two from round to round, so that no corners show)
    const at = Math.min(n - 1, 1 + ((2 * k) % Math.max(1, n - 1)));
    b.put(m > n ? (n === 1 ? [inSt(st('sc', 2))] : [...(at ? [each('sc', at)] : []), inSt(st('sc', 2)), ...(n - at - 1 ? [each('sc', n - at - 1)] : [])]) : m < n ? [each('sc', Math.min(at, n - 2) || 1), tog('sc', 2), ...(n - 2 - (Math.min(at, n - 2) || 1) > 0 ? [each('sc', n - 2 - (Math.min(at, n - 2) || 1))] : [])] : [each('sc', n)]);
  }
}
/** A round of a flounce: the stitches the thread goes over at its start are left at its end. */
const shellText = (ops: Op[], order: number, below: Op[]) => { const t = roundText(ops, order, below); return { ...t, text: t.text.replace(/, join$/, ', sk next st, join') }; };
/** The rounds as they are written. */
export function roundsOf(b: FormBuild, order: number, foot: number, sleeve: boolean, second = false): FormRound[] {
  const own = b.rounds.map((r, k): FormRound => {
    const below = k ? b.rounds[k - 1].ops : null, t = r.ops[0] === SHELLS[0] || r.ops[0] === WIDER[0] ? shellText(r.ops, order, below!) : roundText(r.ops, order, below), n = t.count;
    return { n: k + 1, ops: r.ops, tier: r.tier, ...t, ...(sleeve && !k ? { text: `ch ${n}, join to form ring, ch 1, sc in each ch of ring, join`, counted: `(${n})`, before: ['The chain goes round the jar: work it loosely, or with a hook half a size larger, and do not twist it when you close it.'] } : {}), ...(r.ink ? { ink: r.ink } : {}), ...(k >= foot ? { edge: true } : {}) };
  });
  // the round after a close one with a flounce goes into the back loops; the flounce comes at the end, into the front loops left free
  for (const t of b.tiers) own[t].text = own[t].text.replace(/ in (next|same)( \d+)? (sts?)\b/g, ' in blo of $1$2 $3').replace(/\bsk blo of /g, 'sk ');
  if (b.tiers.length) own[b.tiers[0]].before = [`${b.tiers.length === 1 ? 'This round goes' : `Rnds ${b.tiers.map((t) => t + 1).join(', ')} go`} into the back loops (blo) of the one before; the front loops stay free for a flounce. Close the round before into the back loop too.`];
  b.tiers.forEach((t, k) => {
    const n = own[t - 1].count, m = n / 3;
    own.push({ n: own.length + 1, ops: VEES, text: `*(dc, ch 2, dc) in flo of next st of Rnd ${t}, sk next 2 sts of Rnd ${t}* x${m}, join`, counted: `(${2 * m} dc, ${m} ch-2 sps)`, count: 2 * m, edge: true, flounce: true, before: [`${k ? 'The next flounce' : 'The flounces, from the top down. Cut the thread each time and join it again'}: into the front loops of Rnd ${t}, which are still free. Right side facing you, the tip away from you; begin with a standing dc or with ch 3 in place of the first one.`] });
    own.push({ n: own.length + 1, ops: WIDER, ...shellText(WIDER, m, VEES), edge: true });
    own.push({ n: own.length + 1, ops: SHELLS, ...shellText(SHELLS, m, WIDER), edge: true, ...(second ? { ink: 'B' as const } : {}) });
  });
  return own;
}
/** Told of every draft that has been put on its form: a sign of life for whoever waits. */
let tell: () => void = () => {};
export const onTriedForm = (f: () => void): void => { tell = f; };
/** The latest ones, by their rounds and their form: another pass comes to the same drafts again, and so does a design next to this one. */
const fittings = new Map<string, FormPiece | null>(), KEEP = 24;
/** A piece put on its form: what the 3D view shows of it. Null: its text does not compile without a message. */
export function tryOn(d: FormDesign, spec: FormSpec, params: ParamSet, rounds: FormRound[]): FormPiece | null {
  const key = [params.id, formText([spec]), ...rounds.map((r) => `${r.text} ${r.counted}`)].join('\n');
  let p = fittings.get(key);
  if (p === undefined) { p = tried(d, spec, params, rounds); tell(); while (fittings.size >= KEEP) fittings.delete(fittings.keys().next().value!); } else fittings.delete(key);
  fittings.set(key, p);
  // (the same stitches, in whatever colours they are wanted now)
  return p && { ...p, rounds };
}
function tried(d: FormDesign, spec: FormSpec, params: ParamSet, rounds: FormRound[]): FormPiece | null {
  const { piece: name, ...alone } = spec, read = (rs: FormRound[]) => compilePattern([...headOf(d, params), `form: ${formText([alone])}`, '', ...lettered(rs)].join('\n'));
  let c = read(rounds);
  if (!c.pattern || c.diagnostics.some((x) => x.severity !== 'info')) return null;
  // flounces hang from the form and do not change what fits: they are left out while the size is looked for
  if (rounds.some((r) => r.flounce)) c = read(rounds.slice(0, rounds.findIndex((r) => r.flounce)));
  if (!c.pattern) return null;
  const job = setupForm(buildNetwork(c.pattern.graph, params, simConfig), simConfig, { forms: [alone], thread: diameterFor(categoryKey(params.yarn_weight)), quick: true });
  job.run();
  if (!job.converged()) return null;
  const r = job.report()!.parts[0], own = (xs: number[]) => xs.map((k) => k + 1);
  return { ...(name ? { name } : {}), spec, rounds, size: r.size, tug: r.tall === undefined ? ((r.rounds[(spec.to ?? rounds.length) - 1]?.stretch ?? 0) - r.pull) * 4.5 : (spec.high! - r.tall) / 0.8, ...(r.tall === undefined ? {} : { tall: r.tall }), narrow: own(r.narrow), full: own(r.full), ...(r.atLimit?.length ? { atLimit: own(r.atLimit) } : {}), worst: r.worst.stretch, ...(r.flare === undefined ? {} : { flare: r.flare }) };
}

/** The rounds with the pencil only: the best draft whose text compiles without a word of complaint, as if it fitted exactly. */
function sketchPiece(d: FormDesign, spec: FormSpec, like?: number): FormPiece {
  const params = paramSetById(d.threadId)!, usual = spec.kind === 'jar' ? 1.06 : 1.04;
  for (const x of candidates(d, spec, params, usual, 0, undefined, like).slice(0, 12)) {
    const to = { ...spec, to: x.foot }, rounds = roundsOf(x.b, d.order, x.foot, spec.kind === 'jar', !!d.second && d.idea === 'tiers'), { piece: name, ...alone } = to;
    const c = compilePattern([...headOf(d, params), `form: ${formText([alone])}`, '', ...lettered(rounds)].join('\n'));
    if (c.pattern && !c.diagnostics.some((q) => q.severity !== 'info')) return { ...(name ? { name } : {}), spec: to, rounds, size: 1, ...(spec.kind === 'jar' ? { tall: spec.high! } : {}), narrow: [], full: [], worst: 0 };
  }
  throw new FormError('This cannot be worked out in this size.');
}

/** Of the drafts that look best the first that fits the form asked for with no round too narrow or too full; else the one that comes nearest. */
export function planPiece(d: FormDesign, spec: FormSpec, tries = 10, patience = Infinity, late: () => boolean = () => false, like?: number): FormPiece {
  const params = paramSetById(d.threadId);
  if (!params) throw new FormError(`There are no stitch sizes for "${d.threadId}".`);
  let over = 1.03, more = 0, best: FormPiece | undefined, least = Infinity, left = tries;
  // rounds of fans that lay badly are not made again: the next pass looks for others in their place
  const avoid = new Set<string>(), learns = d.idea === 'boughs';
  for (let pass = 0; pass < (learns ? 6 : 4) && left > 0; pass++) {
    const tugs: number[] = [], list = candidates(d, spec, params, over, more, avoid, like), found: number[] = [];
    for (const x of list.slice(0, 14)) {
      if (left <= 0 || found.length >= Math.ceil(tries / 2)) break;
      const p = tryOn(d, { ...spec, to: x.foot }, params, roundsOf(x.b, d.order, x.foot, spec.kind === 'jar', !!d.second && d.idea === 'tiers'));
      if (!p) continue;
      left--; found.push(p.size); tugs.push(p.tug ?? 0);
      const faults = p.narrow.length + p.full.length + 0.4 * (p.atLimit?.length ?? 0) + (p.worst > STRAINED ? 1 : 0), off = 100 * Math.abs(p.size - 1), short = p.tall === undefined ? 0 : 100 * Math.abs(p.tall / spec.high! - 1);
      if (!faults && off < 2.5 && short < 5) return p;
      if (tries - left >= patience || late()) throw new FormError('Not at once.');
      for (const n of [...p.narrow, ...p.full]) avoid.add(roundKey(n - 1, x.b.rounds[n - 1].ops));
      const bad = faults + 0.6 * Math.max(0, off - 2) + 0.2 * Math.max(0, short - 4) + 0.1 * (x.cost - list[0].cost);
      if (bad < least) { least = bad; best = p; }
      if (found.length >= 2 && (learns || found.every((q) => Math.abs(q - 1) > 0.03))) break;
    }
    if (!found.length) break;
    // (to a thousandth: drafts as good as each other are then told apart by their order alone)
    more -= 0.8 * [...tugs].sort((a, b) => a - b)[Math.floor(tugs.length / 2)];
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

/** The forms of a design, one for each of its pieces. */
export function formsOf(d: FormDesign): FormSpec[] {
  const z = d.size;
  switch (d.shape) {
    case 'tree': return [{ kind: 'cone', wide: z.wide, high: z.high, tip: z.tip ?? 3 }];
    case 'icicle': return [{ kind: 'cone', wide: z.wide, high: z.high, tip: z.tip ?? 3, down: true }];
    case 'bell': return [{ kind: 'bell', ball: z.ball, wide: z.wide, high: z.high }];
    case 'angel': return [{ kind: 'doll', ball: z.ball, wide: z.wide, high: z.high, piece: 'Body' }];
    case 'egg': return (['blunt', 'pointed'] as const).map((end) => ({ kind: 'egg', wide: z.wide, high: z.high, end, piece: end === 'blunt' ? 'Blunt half' : 'Pointed half' }));
    default: return [{ kind: 'jar', around: z.around, high: z.high }];
  }
}

/** Wings in rows from a ring, like half a fan; and a ring for a halo. */
const WINGS: readonly string[][] = [
  ['Row 1 (A): mr, ch 3 (counts as dc), 4 dc in ring, turn. (5)', ...[1, 2, 3, 4, 5].map((c) => `Row ${c + 1}: ch ${c + 3} (counts as dc, ch ${c}), dc in next st, *ch ${c}, dc in next st* x3, turn. (5 dc, 4 ch-${c} sps)`), 'Row 7: ch 1, *(sc, hdc, 2 dc, picot, 2 dc, hdc, sc) in next ch-5 sp* x4, sl st in next st, fasten off. (32 sts, 4 picot)'],
  ['Row 1 (A): mr, ch 3 (counts as dc), 4 dc in ring, turn. (5)', 'Row 2: ch 4 (counts as dc, ch 1), dc in next st, *ch 1, dc in next st* x3, turn. (5 dc, 4 ch-1 sps)', 'Row 3: ch 3 (counts as dc), *dc in next ch-1 sp, dc in next st* x4, turn. (9)', 'Row 4: ch 4 (counts as dc, ch 1), dc in next st, *ch 1, dc in next st* x7, turn. (9 dc, 8 ch-1 sps)', 'Row 5: ch 5 (counts as dc, ch 2), dc in next st, *ch 2, dc in next st* x7, turn. (9 dc, 8 ch-2 sps)', 'Row 6: ch 6 (counts as dc, ch 3), dc in next st, *ch 3, dc in next st* x7, turn. (9 dc, 8 ch-3 sps)', 'Row 7: ch 1, *(sc, hdc, dc, picot, dc, hdc, sc) in next ch-3 sp* x8, sl st in next st, fasten off. (48 sts, 8 picot)'],
];

/** The design worked out and written down. */
export const planForm = (d: FormDesign, tries = 10): FormPlan => whole(d, (f, like) => planPiece(d, f, tries, Infinity, undefined, like));
/**
 * The same plan, but only if one of the first few drafts of each piece is good; else it gives up. For looking through many designs: most of the
 * time goes into those that never come out well. `late`: there is no time for another draft.
 */
export const planIfGood = (d: FormDesign, patience = 4, late?: () => boolean): FormPlan => whole(d, (f, like) => planPiece(d, f, 10, patience, late, like));
/** The same with the pencil only: quick, its size good to a few per cent, nothing tried on. */
export const sketchForm = (d: FormDesign): FormPlan => whole(d, (f, like) => sketchPiece(d, f, like));
function whole(d: FormDesign, piece: (f: FormSpec, like?: number) => FormPiece): FormPlan {
  const params = paramSetById(d.threadId);
  if (!params) throw new FormError(`There are no stitch sizes for "${d.threadId}".`);
  const pieces: FormPiece[] = [];
  for (const f of formsOf(d)) { const before = d.shape === 'egg' ? pieces[0]?.rounds : undefined; pieces.push(piece(f, before && loopsIn(before[before.length - 1].tier))); }
  const extra = d.shape === 'angel' ? ['', '# Two wings, alike, worked in rows: turn after every row.', 'piece Wing:', ...WINGS[(d.form ?? 0) % WINGS.length], '', 'piece Halo:', `Rnd 1 (${d.second ? 'B' : 'A'}): ch 24, join to form ring, ch 1, 34 sc in ring, join, fasten off. (34)`, '', 'make Body: Body.', 'make Left wing: Wing.', 'make Right wing: Wing.', 'make Halo: Halo.'] : [];
  const p: FormPlan = { design: d, params, pieces, stitches: 0, threadM: 0, warnings: [], text: '' };
  if (d.shape === 'angel') p.pieces = p.pieces.map((x) => ({ ...x, name: 'Body', rounds: x.rounds.map((r) => (r.n === headClosed(x) ? { ...r, before: ['Put the ball into the head now, before it closes round it.'] } : r)) }));
  Object.assign(p, threadOf(formPatternText(p, extra), params));
  p.warnings = warningsOf(p);
  p.text = formPatternText(p, extra);
  return p;
}
/** The round of an angel before which its head takes the ball: the first one that gets narrower. */
const headClosed = (p: FormPiece): number => p.rounds.find((r, k) => k > 0 && r.count < p.rounds[k - 1].count)?.n ?? 0;

function warningsOf(p: FormPlan): string[] {
  const out: string[] = [];
  for (const x of p.pieces) {
    const off = 100 * (x.size - 1), names = (v: number[]) => `${v.length === 1 ? 'Round' : 'Rounds'} ${v.join(', ')}`, say = (t: string) => out.push(x.name && p.pieces.length > 1 ? `${x.name}: ${t[0].toLowerCase()}${t.slice(1)}` : t);
    if (Math.abs(off) > 3) say(`It fits a form ${Math.abs(off).toFixed(1)} % ${off > 0 ? 'larger' : 'smaller'} than asked for; the rounds do not divide any closer.`);
    if (x.narrow.length) say(`${names(x.narrow)} will be pulled tight on the form.`);
    if (x.full.length) say(`${names(x.full)} will lie a little full on the form.`);
    if (x.worst > STRAINED) say('One place will be pulled much harder than the rest.');
  }
  return out;
}
