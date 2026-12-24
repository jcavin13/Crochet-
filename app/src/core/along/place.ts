/**
 * Where the work is: which stitches of the graph are being made now, which are done, which come
 * next, and what the current ones are worked into. The counter's pointer (`nodeIndex`, the number of
 * nodes completed) says it all; this reads it against the step list (`core/counter`).
 *
 * A long run ("sc in next 24 sts", "2 dc in each st around") is one item of the pattern but many
 * stitches: it counts down unit by unit and can be taken in one go.
 */
import { stitchKey } from '../graph/queries';
import type { Anchor, Graph } from '../graph/types';
import { colorStepAt, doneTo, HISTORY_LIMIT, stepIdOf, undo, moveTo, type CounterProgress } from '../counter/progress';
import { stepAt, type Step, type StepList } from '../counter/steps';

export interface Range { first: number; last: number }

/** The same small thing many times over, each in a place of its own. */
export interface Run extends Range {
  /** nodes of one unit ("2 dc in each st": 2) */
  unit: number;
  /** units in the run */
  count: number;
}

/** From this many on, an item counts down. Fewer are easily counted in the head. */
export const RUN_MIN = 8;
/** Chains are counted down from this many on (a foundation chain, not the loops of a lace). */
export const CHAIN_RUN_MIN = 20;

const keyOf = (a: Anchor | undefined) => (!a ? '' : 'space' in a ? `s${a.space}` : `n${a.node}${a.part ?? ''}${a.between ?? ''}`);

/** A step that is a run by itself: units of equal stitches, each unit in a place of its own. */
function ownRun(graph: Graph, st: Step): Run | undefined {
  const n = st.last - st.first + 1;
  if (n < RUN_MIN || st.join) return undefined;
  const nodes = graph.nodes;
  if (nodes[st.first].type === 'ch') {
    for (let i = st.first; i <= st.last; i++) if (nodes[i].type !== 'ch' || nodes[i].group || nodes[i].tag) return undefined;
    return n >= CHAIN_RUN_MIN ? { first: st.first, last: st.last, unit: 1, count: n } : undefined;
  }
  let unit = 0, at = st.first;
  const what = (i: number) => `${stitchKey(nodes[i]) ?? ''}/${nodes[i].loop ?? ''}`;
  const kind = what(st.first);
  for (let i = st.first; i <= st.last + 1; i++) {
    if (i <= st.last) {
      if (!nodes[i].into.length || what(i) !== kind) return undefined;
      if (i === at || keyOf(nodes[i].into[0]) === keyOf(nodes[i - 1].into[0])) continue;
    }
    if (!unit) unit = i - at; else if (i - at !== unit) return undefined;
    at = i;
  }
  const count = n / unit;
  return count >= RUN_MIN ? { first: st.first, last: st.last, unit, count } : undefined;
}

const runsOf = new WeakMap<StepList, (Run | undefined)[]>();

/** The run each step belongs to (several steps of one item, "dc in each st around", share theirs). */
function runs(list: StepList, graph: Graph): (Run | undefined)[] {
  const hit = runsOf.get(list);
  if (hit) return hit;
  const out: (Run | undefined)[] = new Array(list.steps.length).fill(undefined);
  if (list.granularity === 'group') {
    const S = list.steps, size = (s: Step) => s.last - s.first;
    for (let a = 0; a < S.length;) {
      const s = S[a];
      const own = ownRun(graph, s);
      if (own) { out[a++] = own; continue; }
      let b = a;
      while (b + 1 < S.length && S[b + 1].round === s.round && S[b + 1].text === s.text && size(S[b + 1]) === size(s) && !S[b + 1].join && !S[b + 1].colorChange
        && !!s.src && S[b + 1].src?.line === s.src.line && S[b + 1].src?.col === s.src.col) b++;
      if (b - a + 1 >= RUN_MIN && !s.join) {
        const run: Run = { first: s.first, last: S[b].last, unit: size(s) + 1, count: b - a + 1 };
        for (let k = a; k <= b; k++) out[k] = run;
      }
      a = b + 1;
    }
  }
  runsOf.set(list, out);
  return out;
}

/** The run the pointer is in, if any. */
export function runAt(list: StepList, graph: Graph, nodeIndex: number): Run | undefined {
  return runs(list, graph)[stepAt(list, nodeIndex)];
}

/** What a stitch goes into, once each: a node (stitch or chain) or a space. */
export interface Into { anchor: Anchor; /** the current stitches that go into it */ by: number[] }

export interface Place {
  finished: boolean;
  step?: Step;
  run?: Run & { /** units done */ done: number };
  /** the nodes the next tap completes (from the pointer on) */
  now?: Range;
  /** the whole step or run the pointer is in, from its start */
  whole?: Range;
  /** the nodes after `whole`: what comes next */
  next?: Range;
  nextStep?: Step;
  /** nodes [0, done) are made */
  done: number;
  into: Into[];
}

export function placeAt(list: StepList, graph: Graph, nodeIndex: number): Place {
  const N = list.nodeCount;
  const done = Math.max(0, Math.min(N, nodeIndex));
  const si = stepAt(list, done), step = list.steps[si];
  if (!step || done >= N) return { finished: true, done: N, into: [] };
  const run = runs(list, graph)[si];
  let now: Range = { first: done, last: step.last }, whole: Range = { first: step.first, last: step.last };
  let units = 0;
  if (run) {
    units = Math.floor((done - run.first) / run.unit);
    whole = { first: run.first, last: run.last };
    now = { first: done, last: Math.min(run.last, run.first + (units + 1) * run.unit - 1) };
  }
  const nextStep = whole.last + 1 < N ? list.steps[list.stepOfNode[whole.last + 1]] : undefined;
  return {
    finished: false, step, now, whole, done, into: intoOf(graph, now),
    ...(run ? { run: { ...run, done: units } } : {}),
    ...(nextStep ? { nextStep, next: { first: nextStep.first, last: nextStep.last } } : {}),
  };
}

/** What the nodes of a range are worked into, each place once; places inside the range itself (a loop's own chains) left out. */
export function intoOf(graph: Graph, r: Range): Into[] {
  const out: Into[] = [], seen = new Map<string, Into>();
  for (let i = r.first; i <= r.last; i++) for (const a of graph.nodes[i].into) {
    if ('node' in a && a.node >= r.first && a.node <= r.last) continue;
    const k = keyOf(a), e = seen.get(k);
    if (e) { if (!e.by.includes(i)) e.by.push(i); continue; }
    const made: Into = { anchor: a, by: [i] };
    seen.set(k, made);
    out.push(made);
  }
  return out;
}

/**
 * "Done, next": the step (in a run: one unit; `all`: the rest of the run). A change of yarn at the
 * pointer is a step of its own (`colorStepAt`), as everywhere in the counter.
 */
export function advance(p: CounterProgress, list: StepList, graph: Graph, now: number, all = false): CounterProgress {
  if (colorStepAt(p, list)) return { ...p, colorDone: p.nodeIndex, history: [...p.history, stepIdOf(p)].slice(-HISTORY_LIMIT), updatedAt: now };
  const at = placeAt(list, graph, p.nodeIndex);
  if (!at.now) return p;
  return doneTo(p, graph, (all && at.run ? at.run.last : at.now.last) + 1, now);
}

/**
 * "Back": undoes the last tap when that is what brought the pointer here, else goes to the start of
 * the unit or step before.
 */
export function back(p: CounterProgress, list: StepList, graph: Graph, now: number): CounterProgress {
  const here = stepIdOf(p);
  if (here <= 0) return p;
  // a confirmed change of yarn: that is to do again
  const at = placeAt(list, graph, p.nodeIndex);
  const last = p.history[p.history.length - 1];
  const before = placeAt(list, graph, p.nodeIndex - 1);
  const from = p.colorDone === p.nodeIndex ? p.nodeIndex : before.whole?.first ?? 0;
  if (last !== undefined && last < here && last >= from) return undo(p, graph, now);
  if (p.colorDone === p.nodeIndex && at.step?.colorChange?.at === p.nodeIndex) {
    const { colorDone: _c, ...rest } = p;
    return { ...rest, updatedAt: now };
  }
  if (!before.now) return p;
  const run = before.run;
  const to = run ? run.first + run.done * run.unit : before.step!.first;
  const moved = moveTo(p, graph, to, now);
  // a step begun after its change of yarn: that colour is already in hand
  return before.step?.colorChange?.at === to && to > 0 ? { ...moved, colorDone: to } : moved;
}
