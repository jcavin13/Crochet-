// The solved shape of the finished piece, worked out once (in a worker) and used for every step of
// the counting. It is kept on the device, so the piece is there at once when one comes back to it.
import { useEffect, useState } from 'react';
import type { Pattern } from '@/core/graph';
import { analyzeFlatness } from '@/core/flatness';
import { simConfig, type ParamSet } from '@/core/params';
import { ballOf, buildNetwork, closedParts, formParts, type Network, type ShownDetail } from '@/core/sim';
import { hashText, patternHash } from '@/core/counter';
import { flatIntended, SIM_AUTO_MAX_NODES } from '@/features/sim/explain';
import { HAT_FILLED, hatView } from '@/features/sim/hat';
import { ballOptions } from '@/features/sim/onBall';
import { formOptions } from '@/features/sim/onForm';
import { createDriver } from '@/features/sim/driver';
import type { FromWorker, SimFrame, ToWorker } from '@/features/sim/protocol';
import { STUFF0, stuffOptions } from '@/features/sim/stuffed';
import { solvedBefore } from '@/features/sim/useSimulation';
import { idbKV, memoryKV, type KV } from '@/store/kv';
import { laidOut } from '@/core/village';
import { mathsOf } from '@/features/maths/known';
import { workshop } from '@/features/maths/useMaths';
import { seenFrom } from '@/features/maths/words';

/** What the finished piece is shown as: pinned flat, filled, on its balloon, on the form it names, a hat filled out, or as it falls. */
export type ShapeKind = 'flat' | 'stuffed' | 'ball' | 'form' | 'hat' | 'free';
interface Stored { v: 1; kind: ShapeKind; axis: [number, number, number]; positions: Float32Array; at: number; /** the eyes and embroidery of an animal (kept since the time-lapse) */ details?: ShownDetail[] }

export interface Shape { network: Network; kind: ShapeKind; axis: [number, number, number]; positions: Float32Array; details?: ShownDetail[]; /** from where the finished piece is best seen, where that is known: how high and how far round (degrees) */ seen?: [number, number] }
export type ShapeState = { state: 'solving'; part?: number } | { state: 'held'; stitches: number; run: () => void } | { state: 'error' } | ({ state: 'ready' } & Shape);

let shelf: KV | null = null;
const store = () => (shelf ??= typeof indexedDB === 'undefined' ? memoryKV() : idbKV('crochet-along'));
/** Shapes kept on the device; the oldest go first. */
const KEEP = 12;
const asked = new WeakSet<object>();
const solved = new WeakMap<object, Shape>();

export const shapeKey = (pattern: Pattern, params: ParamSet) => `shape:${patternHash(pattern)}:${pattern.graph.nodes.length}:${hashText(JSON.stringify(params))}`;

export function kindOf(pattern: Pattern, params: ParamSet, net: Network): ShapeKind {
  const forms = formOptions(pattern, params);
  if (forms && formParts(net, forms.forms).ok) return 'form';
  if (hatView(pattern, params)) return 'hat';
  if (ballOf(net).ok) return 'ball';
  let flat = false;
  try { flat = flatIntended(pattern.graph, analyzeFlatness(pattern.graph, params, { rule: 'v0.4.4' }), params.id); } catch { /* not judged: as it falls */ }
  if (flat) return 'flat';
  return closedParts(net, false, simConfig).ok ? 'stuffed' : 'free';
}

async function keep(key: string, s: Stored) {
  try {
    const all = await store().entries<Stored>();
    for (const [k] of all.sort((a, b) => (b[1]?.at ?? 0) - (a[1]?.at ?? 0)).slice(KEEP - 1)) await store().del(k);
    await store().set(key, s);
  } catch { /* no room or no storage: it is worked out again next time */ }
}

/** What the solver is told besides the piece itself. */
const optionsOf = (pattern: Pattern, params: ParamSet, kind: ShapeKind) => ({
  ...(kind === 'stuffed' ? { stuff: stuffOptions(STUFF0, pattern.meta.source) } : {}), ...(kind === 'hat' ? { stuff: { ...stuffOptions(HAT_FILLED), brim: hatView(pattern, params)?.brim } } : {}), ...(kind === 'ball' ? { ball: ballOptions(params) } : {}), ...(kind === 'form' ? { form: { ...formOptions(pattern, params)!, quick: true } } : {}),
});

/** Solve the whole piece once, away from the page where the browser can; returns how to stop it. */
function solve(pattern: Pattern, params: ParamSet, kind: ShapeKind, on: (f: SimFrame) => void, fail: () => void): () => void {
  const init: ToWorker = {
    type: 'init', job: 1, graph: pattern.graph, params, config: simConfig, uptoRound: pattern.graph.rounds.length - 1, blocked: kind === 'flat', start: 'form',
    ...optionsOf(pattern, params, kind),
  };
  let stopped = false, stop = () => {};
  const got = (m: FromWorker) => { if (stopped) return; if (m.type === 'error') fail(); else on(m); };
  const here = () => {
    let alive = true;
    const d = createDriver({ budget: 8, schedule: (fn) => setTimeout(() => { if (alive) fn(); }, 0), emit: (f) => got({ type: 'frame', ...f }), error: (job, message) => got({ type: 'error', job, message }) });
    stop = () => { alive = false; };
    d.handle(init);
  };
  try {
    const w = new Worker(new URL('../../sim/sim.worker.ts', import.meta.url), { type: 'module', name: 'spring-sim' });
    w.onmessage = (e: MessageEvent<FromWorker>) => { if (e.data.type === 'frame' && !e.data.step.done) w.postMessage({ type: 'ack', job: 1 } satisfies ToWorker); got(e.data); };
    w.onerror = (e) => { e.preventDefault?.(); w.terminate(); if (!stopped) here(); };
    stop = () => w.terminate();
    w.postMessage(init);
  } catch { here(); }
  return () => { stopped = true; stop(); };
}

/** A page that has worked the piece out itself hands the result over here, and nothing is solved again. */
export function haveShape(pattern: Pattern, shape: Shape): void { solved.set(pattern.graph, shape); }

export function useShape(pattern: Pattern, params: ParamSet): ShapeState {
  const [s, setS] = useState<ShapeState>({ state: 'solving' });
  const [run, setRun] = useState(0);
  useEffect(() => {
    let off = false, stop = () => {};
    const had = solved.get(pattern.graph);
    if (had && (had.network.params === params || JSON.stringify(had.network.params) === JSON.stringify(params))) { setS({ state: 'ready', ...had }); return; }
    setS({ state: 'solving' });
    const ready = (shape: Shape) => { solved.set(pattern.graph, shape); if (!off) setS({ state: 'ready', ...shape }); };
    // after the words are on the screen
    const t = setTimeout(async () => {
      // (a piece of the tiny village lies on its card form: known from the pattern, nothing to solve)
      const laid = laidOut(pattern); if (laid) { if (!off) ready({ network: laid.network, kind: 'form', axis: [0, 0, 1], positions: laid.positions, seen: [20, 24] }); return; }
      // (a mathematical piece closes, twists or is knotted in ways the views here do not know: its own page's worker shapes it)
      const maths = mathsOf(pattern);
      if (maths) {
        const shop = workshop(); stop = () => shop.close();
        shop.ask(maths, (r) => {
          if (off || !r.answer) return;
          const shape = r.answer.ok ? r.answer.made.shape : null; shop.close();
          if (shape) ready({ network: shape.network, kind: 'free', axis: shape.up, positions: shape.positions, seen: seenFrom(maths.piece) }); else setS({ state: 'error' });
        });
        return;
      }
      const key = shapeKey(pattern, params);
      let old: Stored | undefined;
      try { old = await store().get<Stored>(key); } catch { /* none */ }
      if (off) return;
      const n = pattern.graph.nodes.length;
      // (a form is solved here without the search for its size: either will do)
      const seen = (k: ShapeKind) => { const o = optionsOf(pattern, params, k); return solvedBefore(pattern.graph, params, k === 'flat', o) ?? (o.form ? solvedBefore(pattern.graph, params, false, { form: formOptions(pattern, params)! }) : undefined); };
      const mayKnow = solvedBefore(pattern.graph, params, true) ?? solvedBefore(pattern.graph, params, false);
      if (!old && !mayKnow && n > SIM_AUTO_MAX_NODES && !asked.has(pattern.graph)) { setS({ state: 'held', stitches: n, run: () => { asked.add(pattern.graph); setRun((k) => k + 1); } }); return; }
      let network: Network, kind: ShapeKind;
      try {
        network = buildNetwork(pattern.graph, params, simConfig);
        kind = kindOf(pattern, params, network);
        // (one kept from before in another view is worked out again)
        if (old?.v === 1 && old.kind === kind && old.positions.length === 3 * network.nParticles && (kind !== 'stuffed' || !pattern.graph.sewing?.details.length || old.details)) { ready({ network, kind: old.kind, axis: old.axis, positions: old.positions, details: old.details }); return; }
      } catch { setS({ state: 'error' }); return; }
      const take = (f: SimFrame) => {
        const axis: [number, number, number] = kind === 'flat' ? [0, 0, 1] : f.stuffed?.axis ?? f.metric?.axis ?? [0, 0, 1];
        const details = f.stuffed?.toy?.details ?? (pattern.graph.sewing ? [] : undefined);
        void keep(key, { v: 1, kind, axis, positions: f.positions, at: Date.now(), ...(details ? { details } : {}) });
        ready({ network, kind, axis, positions: f.positions, details });
      };
      const known = seen(kind);
      if (known && !!known.block === (kind === 'flat') && known.positions.length === 3 * network.nParticles) { take(known); return; }
      const rounds = Math.max(1, pattern.graph.rounds.length);
      stop = solve(pattern, params, kind, (f) => {
        if (off) return;
        if (!f.step.done) { setS({ state: 'solving', part: Math.min(0.99, f.step.progress ?? f.step.roundsGrown / rounds) }); return; }
        stop();
        take(f);
      }, () => { if (!off) setS({ state: 'error' }); });
    }, 30);
    return () => { off = true; clearTimeout(t); stop(); };
  }, [pattern, params, run]);
  return s;
}
