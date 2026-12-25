/**
 * A Web Worker that takes one piece of work after the other, for the lace balls and the other shapes. When something else is asked for
 * meanwhile, the worker is stopped and begun afresh, so only the latest counts. Where there are no workers the work is done on the page.
 */
export interface RoomOf<Q, R> {
  /** The answer, or nothing at all when the work was dropped before it was done. */
  ask(a: Q): Promise<R>;
  /** Forgets everything asked so far; a worker in the middle of something is stopped. */
  drop(): void;
  close(): void;
  /** Called for every draft that has been tried on in this room. */
  tried?: () => void;
}

/** `make`: starts the worker, or null; `answer`: the same work done here; `sorry`: the answer when a worker does not start at all. */
export function roomOf<Q, R>(make: () => Worker | null, answer: (a: Q) => R, sorry: R): RoomOf<Q, R> {
  let worker: Worker | null = null, next = 0, waiting = new Map<number, (a: R) => void>(), timers = new Set<ReturnType<typeof setTimeout>>();
  const stop = () => { worker?.terminate(); worker = null; waiting = new Map(); for (const t of timers) clearTimeout(t); timers = new Set(); };
  const here = (a: Q, done: (x: R) => void) => { const t = setTimeout(() => { timers.delete(t); done(answer(a)); }, 0); timers.add(t); };
  const start = (): Worker | null => {
    let w: Worker | null = null; try { w = make(); } catch { /* no workers here */ }
    if (w) {
      w.onmessage = (e: MessageEvent<{ id: number; a: R } | { tried: true }>) => { if ('tried' in e.data) { it.tried?.(); return; } const f = waiting.get(e.data.id); waiting.delete(e.data.id); f?.(e.data.a); };
      // a worker that does not start at all: say so, rather than wait for ever
      w.onerror = (e) => { e.preventDefault?.(); const all = [...waiting.values()]; worker = null; waiting = new Map(); for (const f of all) f(sorry); };
    }
    return w;
  };
  const it: RoomOf<Q, R> = {
    ask: (a) => new Promise((done) => { worker ??= start(); if (!worker) { here(a, done); return; } const id = next++; waiting.set(id, done); worker.postMessage({ id, a }); }),
    drop: () => { if (waiting.size || timers.size) stop(); },
    close: stop,
  };
  return it;
}
