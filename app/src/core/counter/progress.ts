/**
 * Counter progress: a pointer into the node array plus bookkeeping. All functions are pure reducers
 * `(progress, …) → progress`; `now` is passed in so they stay deterministic.
 */
import type { Graph, Pattern } from '../graph/types';
import { stepAt, type Granularity, type Step, type StepList } from './steps';

export interface RoundTime { start?: number; end?: number }

export interface CounterProgress {
  /**
   * 1: saved before colour steps (issue M13); 2: a colour change at the start of a step is a step of
   * its own ("Change to B (Sage)"), confirmed with a tap before the stitch. A v1 record is read with
   * `migrateProgress` and written back as v2.
   */
  v: 1 | 2;
  patternId: string;
  /** hash of the notation (or graph) the pointer refers to */
  textHash: string;
  /** pointer = number of nodes completed (0 … nodeCount) */
  nodeIndex: number;
  /** node count of the graph when last saved */
  nodeCount: number;
  granularity: Granularity;
  startedAt: number;
  updatedAt: number;
  /**
   * previous positions, most recent last (undo). A position is a step id: the pointer, plus ½ when
   * the colour step at that node was already confirmed (v2) — so positions keep the working order
   * (n: colour step to do, n + ½: colour done, the stitch at n to do, n + 1: …).
   */
  history: number[];
  /**
   * v2: the node whose colour step (a change of yarn at the start of a step) has been confirmed.
   * Only meaningful while it equals `nodeIndex`; anything else means the colour step there is to do.
   */
  colorDone?: number;
  /** per-round timestamps (pace estimate) */
  roundTimes: Record<number, RoundTime>;
  /** per-round notes */
  notes: Record<number, string>;
  /**
   * where the pointer is, by round + node offset (to survive pattern edits); in a project also by
   * piece name + round within the piece (spec/project.md 5), so an edit that adds or removes pieces
   * before it keeps the place
   */
  anchor: { round: number; offset: number; label: string; piece?: string; pieceRound?: number };
  /** projects: per piece name, when it was started and finished (pieces done) */
  pieceTimes?: Record<string, RoundTime>;
}

export const HISTORY_LIMIT = 200;

/** FNV-1a 32-bit, hex. */
export function hashText(s: string): string {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(16).padStart(8, '0');
}

/** Hash of what the pointer refers to: the notation text, else the graph's node/round shape. */
export function patternHash(pattern: Pattern): string {
  if (pattern.notation) return hashText(pattern.notation);
  const g = pattern.graph;
  return hashText(g.nodes.map((n) => `${n.type}${n.round}`).join(',') + '|' + g.rounds.map((r) => `${r.first}-${r.last}`).join(','));
}

function anchorFor(graph: Graph, nodeIndex: number): CounterProgress['anchor'] {
  const N = graph.nodes.length;
  if (N === 0) return { round: 0, offset: 0, label: '' };
  const id = Math.min(nodeIndex, N - 1);
  const r = graph.nodes[id].round;
  const R = graph.rounds[r];
  const P = graph.pieces?.[R.piece ?? -1];
  if (P) return { round: r, offset: nodeIndex - R.first, label: `${P.name}, ${R.label}`, piece: P.name, pieceRound: r - P.firstRound };
  return { round: r, offset: nodeIndex - R.first, label: R.label };
}

/** Move the pointer to the start of piece `pieceId` (projects). */
export function jumpToPiece(p: CounterProgress, graph: Graph, pieceId: number, now: number): CounterProgress {
  const P = graph.pieces?.[pieceId];
  if (!P || P.firstNode < 0) return p;
  return moveTo(p, graph, P.firstNode, now);
}

/** Projects: done / total stitches of each piece at the pointer. */
export function pieceProgress(graph: Graph, nodeIndex: number): { piece: number; name: string; done: number; total: number; finished: boolean }[] {
  return (graph.pieces ?? []).map((P) => {
    const total = P.firstNode < 0 ? 0 : P.lastNode - P.firstNode + 1;
    const done = P.firstNode < 0 ? 0 : Math.max(0, Math.min(total, nodeIndex - P.firstNode));
    return { piece: P.id, name: P.name, done, total, finished: done >= total };
  });
}

export function newProgress(patternId: string, pattern: Pattern, now: number, granularity: Granularity = 'group'): CounterProgress {
  return {
    v: 2, patternId, textHash: patternHash(pattern), nodeIndex: 0, nodeCount: pattern.graph.nodes.length,
    granularity, startedAt: now, updatedAt: now, history: [], roundTimes: {}, notes: {},
    anchor: anchorFor(pattern.graph, 0),
  };
}

/** Move the pointer. `record` pushes the old pointer on the undo history. */
export function moveTo(p: CounterProgress, graph: Graph, nodeIndex: number, now: number, record = true): CounterProgress {
  const N = graph.nodes.length;
  const to = Math.max(0, Math.min(N, Math.round(nodeIndex)));
  if (to === p.nodeIndex) return p;
  const history = record ? [...p.history, stepIdOf(p)].slice(-HISTORY_LIMIT) : p.history;
  const { colorDone: _c, ...rest } = p;
  return { ...rest, nodeIndex: to, nodeCount: N, history, updatedAt: now, anchor: anchorFor(graph, to) };
}

/** The step id of the pointer: the node index, + ½ once the colour step there is confirmed. */
export const stepIdOf = (p: CounterProgress): number => p.nodeIndex + (p.colorDone === p.nodeIndex ? 0.5 : 0);

/**
 * The colour step at the pointer, if one is to do (v2, issue M13): the yarn changes at the first
 * node of the step the pointer is at the start of, and that change is not confirmed yet. The
 * piece's first colour (node 0) is no change. A change inside a step (a round step) stays a note on
 * that step.
 */
export function colorStepAt(p: CounterProgress, list: StepList): NonNullable<Step['colorChange']> | undefined {
  if (p.v !== 2 || p.nodeIndex === 0 || p.colorDone === p.nodeIndex) return undefined;
  const step = list.steps[stepAt(list, p.nodeIndex)];
  const c = step?.colorChange;
  return c && step.first === p.nodeIndex && c.at === p.nodeIndex ? c : undefined;
}

/**
 * Read a saved record of any version as v2. v1 kept a node pointer (not a step index), so the
 * pointer maps unchanged: the colour steps sit between nodes and every node keeps its place. A v1
 * pointer at a colour change lands on the colour step (to do); before or after one, on the same
 * stitch as before. History entries of v1 are node pointers, which are valid v2 positions.
 * Returns null for a record it cannot read (the caller starts afresh).
 */
export function migrateProgress(p: unknown): CounterProgress | null {
  const r = p as Partial<CounterProgress> | null;
  if (!r || typeof r !== 'object' || typeof r.nodeIndex !== 'number' || !Number.isFinite(r.nodeIndex) || !Array.isArray(r.history)) return null;
  if (r.v === 2) return r as CounterProgress;
  if (r.v !== 1) return null;
  const { colorDone: _c, ...rest } = r as CounterProgress;
  return { ...rest, v: 2, history: rest.history.filter((h) => Number.isFinite(h)).map((h) => Math.round(h)) };
}

/** Complete the current step. Records round start/end times when the pointer crosses rounds. */
export function next(p: CounterProgress, list: StepList, graph: Graph, now: number): CounterProgress {
  // a colour step to do (v2): confirming it is a step of its own; the pointer stays on the node
  if (colorStepAt(p, list)) return { ...p, colorDone: p.nodeIndex, history: [...p.history, stepIdOf(p)].slice(-HISTORY_LIMIT), updatedAt: now };
  const step = list.steps[stepAt(list, p.nodeIndex)];
  return step ? doneTo(p, graph, step.last + 1, now) : p;
}

/** Everything up to node `to` (exclusive) is made: moves the pointer and records when rounds and pieces were begun and finished. */
export function doneTo(p: CounterProgress, graph: Graph, to: number, now: number): CounterProgress {
  const from = p.nodeIndex;
  const moved = moveTo(p, graph, to, now);
  if (moved === p || moved.nodeIndex <= from) return moved;
  const r = graph.nodes[from].round, R = graph.rounds[r];
  const roundTimes = { ...p.roundTimes };
  if (roundTimes[r]?.start === undefined) roundTimes[r] = { ...roundTimes[r], start: now };
  if (moved.nodeIndex > R.last) {
    roundTimes[r] = { ...roundTimes[r], end: now };
    const nr = moved.nodeIndex < graph.nodes.length ? graph.nodes[moved.nodeIndex].round : undefined;
    if (nr !== undefined && roundTimes[nr]?.start === undefined) roundTimes[nr] = { ...roundTimes[nr], start: now };
  }
  // projects: piece started / finished
  const P = graph.pieces?.[R.piece ?? -1];
  if (!P) return { ...moved, roundTimes };
  const pieceTimes = { ...(p.pieceTimes ?? {}) };
  if (pieceTimes[P.name]?.start === undefined) pieceTimes[P.name] = { ...pieceTimes[P.name], start: now };
  if (moved.nodeIndex > P.lastNode) pieceTimes[P.name] = { ...pieceTimes[P.name], end: now };
  return { ...moved, roundTimes, pieceTimes };
}

/** Back one step (to the start of the current step if the pointer is mid-step). */
export function prev(p: CounterProgress, list: StepList, graph: Graph, now: number): CounterProgress {
  const s = stepAt(list, p.nodeIndex);
  const cur = list.steps[s];
  if (cur && p.nodeIndex > cur.first) return moveTo(p, graph, cur.first, now);
  // back over a confirmed colour step (v2): the colour step is to do again
  if (p.v === 2 && p.colorDone === p.nodeIndex && cur?.colorChange?.at === p.nodeIndex) {
    const { colorDone: _c, ...rest } = p;
    return { ...rest, history: [...p.history, stepIdOf(p)].slice(-HISTORY_LIMIT), updatedAt: now };
  }
  const before = list.steps[s - 1];
  if (!before) return p;
  const moved = moveTo(p, graph, before.first, now);
  // the step before was worked after its colour step: that colour is already in hand
  return p.v === 2 && before.colorChange?.at === before.first ? { ...moved, colorDone: before.first } : moved;
}

export function jumpToRound(p: CounterProgress, graph: Graph, r: number, now: number): CounterProgress {
  for (let k = r; k < graph.rounds.length; k++) {
    if (graph.rounds[k].first >= 0) return moveTo(p, graph, graph.rounds[k].first, now);
  }
  return moveTo(p, graph, graph.nodes.length, now);
}

/** Make node `id` the next stitch to work. */
export function jumpToNode(p: CounterProgress, graph: Graph, id: number, now: number): CounterProgress {
  return moveTo(p, graph, id, now);
}

/** Change granularity; the pointer is preserved (it may then sit mid-step). */
export function setGranularity(p: CounterProgress, g: Granularity, now: number): CounterProgress {
  if (p.granularity === g) return p;
  return { ...p, granularity: g, updatedAt: now };
}

/** Back to the beginning (undoable); round times are cleared, notes kept. */
export function reset(p: CounterProgress, graph: Graph, now: number): CounterProgress {
  const moved = moveTo(p, graph, 0, now);
  return { ...moved, roundTimes: {}, startedAt: now, updatedAt: now };
}

export function undo(p: CounterProgress, graph: Graph, now: number): CounterProgress {
  if (!p.history.length) return p;
  const history = p.history.slice(0, -1);
  const h = p.history[p.history.length - 1];
  const node = Math.floor(h), done = h - node >= 0.25;
  const moved = moveTo({ ...p, history }, graph, node, now, false);
  const base = moved === p ? { ...p, history } : moved;
  const { colorDone: _c, ...rest } = base;
  return done ? { ...rest, colorDone: node, updatedAt: now } : { ...rest, updatedAt: now };
}

export function setNote(p: CounterProgress, round: number, text: string, now: number): CounterProgress {
  const notes = { ...p.notes };
  if (text.trim()) notes[round] = text;
  else delete notes[round];
  return { ...p, notes, updatedAt: now };
}

export interface Reconciled {
  progress: CounterProgress;
  /** Set when the pattern changed since the progress was saved. */
  message?: string;
  changed: boolean;
}

/**
 * Bring saved progress in line with the current pattern. If the pattern text changed (hash
 * mismatch), keep the pointer by round + offset when that is still valid and say so.
 */
export function reconcile(p: CounterProgress, pattern: Pattern, now: number): Reconciled {
  const graph = pattern.graph;
  const hash = patternHash(pattern);
  const N = graph.nodes.length;
  if (p.textHash === hash && p.nodeCount === N && p.nodeIndex <= N) return { progress: p, changed: false };
  const { offset, label } = p.anchor;
  let round = p.anchor.round;
  // a project: find the round by piece name first
  if (p.anchor.piece && graph.pieces) {
    const P = graph.pieces.find((q) => q.name === p.anchor.piece);
    if (P && p.anchor.pieceRound !== undefined && P.firstRound + p.anchor.pieceRound <= P.lastRound) round = P.firstRound + p.anchor.pieceRound;
  }
  const R = graph.rounds[round];
  let nodeIndex: number;
  let message: string;
  if (R && R.first >= 0 && offset >= 0 && offset <= R.last - R.first + 1) {
    nodeIndex = R.first + offset;
    message = `The pattern changed since you last counted. Your place was kept: ${R.label}, ${offset} ${offset === 1 ? 'stitch' : 'stitches'} in.`;
  } else if (R && R.first >= 0) {
    nodeIndex = R.first;
    message = `The pattern changed since you last counted and ${label || R.label} is shorter now; moved to the start of ${R.label}.`;
  } else {
    nodeIndex = N;
    for (let k = Math.min(round, graph.rounds.length - 1); k >= 0; k--) {
      if (graph.rounds[k].first >= 0) { nodeIndex = graph.rounds[k].first; break; }
    }
    message = `The pattern changed since you last counted and ${label || 'that round'} no longer exists; moved to the last round.`;
  }
  nodeIndex = Math.max(0, Math.min(N, nodeIndex));
  const progress: CounterProgress = {
    ...p, textHash: hash, nodeCount: N, nodeIndex, history: [], updatedAt: now, anchor: anchorFor(graph, nodeIndex), colorDone: undefined,
  };
  delete progress.colorDone;
  return { progress, message, changed: true };
}

export interface Pace {
  /** median ms per node over timed rounds */
  msPerNode?: number;
  /** estimate for the rest of the piece */
  remainingMs?: number;
  /** estimate for the rest of the current round */
  roundRemainingMs?: number;
  roundsTimed: number;
}

/** Simple pace estimate from completed, timed rounds. */
export function pace(p: CounterProgress, graph: Graph): Pace {
  const rates: number[] = [];
  for (const [k, t] of Object.entries(p.roundTimes)) {
    const R = graph.rounds[Number(k)];
    if (!R || R.first < 0 || t.start === undefined || t.end === undefined || t.end <= t.start) continue;
    rates.push((t.end - t.start) / (R.last - R.first + 1));
  }
  if (!rates.length) return { roundsTimed: 0 };
  rates.sort((a, b) => a - b);
  const msPerNode = rates[Math.floor(rates.length / 2)];
  const N = graph.nodes.length;
  const out: Pace = { msPerNode, roundsTimed: rates.length, remainingMs: (N - p.nodeIndex) * msPerNode };
  if (p.nodeIndex < N) {
    const R = graph.rounds[graph.nodes[p.nodeIndex].round];
    out.roundRemainingMs = (R.last + 1 - p.nodeIndex) * msPerNode;
  }
  return out;
}
