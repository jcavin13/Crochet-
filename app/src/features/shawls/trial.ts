/**
 * The trial on the blocking board: the app's own Blocked view, solved in its worker (features/sim/sim.worker.ts), once. The page takes the
 * verdict and the size from it, and the 3D picture is drawn from the same result, so nothing is worked out twice. While it runs nothing is
 * drawn: only how far it has got is asked for, a few times a second.
 */
import type { Graph } from '@/core/graph';
import { simConfig, type ParamSet } from '@/core/params';
import { createDriver } from '@/features/sim/driver';
import type { FromWorker, SimFrame, ToWorker } from '@/features/sim/protocol';

export interface Trial { onProgress: (share: number) => void; onDone: (f: SimFrame) => void; onError: (message: string) => void }
const ASK_MS = 300;

/** Starts one; the answer stops it. */
export function startTrial(graph: Graph, params: ParamSet, t: Trial, workers = typeof Worker !== 'undefined'): () => void {
  const job = 1, init: ToWorker = { type: 'init', job, graph, params, config: simConfig, uptoRound: graph.rounds.length - 1, blocked: true, table: false, start: 'form' };
  let on = true, timer: ReturnType<typeof setTimeout> | undefined, send: (m: ToWorker) => void = () => {}, end = () => {};
  const hear = (m: FromWorker) => {
    if (!on) return;
    if (m.type === 'error') { stop(); t.onError(m.message); return; }
    const { type: _t, ...f } = m;
    if (f.step.done) { stop(); t.onDone(f); return; }
    t.onProgress(f.step.progress ?? 0);
    timer = setTimeout(() => send({ type: 'ack', job }), ASK_MS);
  };
  const stop = () => { on = false; clearTimeout(timer); end(); };
  const here = () => {
    const d = createDriver({ budget: 8, backpressure: true, schedule: (fn) => { setTimeout(() => { if (on) fn(); }, 4); }, emit: (f) => hear({ type: 'frame', ...f }), error: (j, message) => hear({ type: 'error', job: j, message }) });
    send = (m) => d.handle(m); end = () => d.handle({ type: 'dispose', job }); send(init);
  };
  if (!workers) { here(); return stop; }
  try {
    const w = new Worker(new URL('../sim/sim.worker.ts', import.meta.url), { type: 'module', name: 'spring-sim' });
    w.onmessage = (e: MessageEvent<FromWorker>) => hear(e.data);
    // a worker that does not start: the same work on the page, in small slices
    w.onerror = (e) => { e.preventDefault?.(); w.terminate(); if (on) here(); };
    send = (m) => w.postMessage(m); end = () => w.terminate(); send(init);
  } catch { here(); }
  return stop;
}
