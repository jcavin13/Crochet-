/**
 * The page's heavy work, done in Web Workers: working a ball out and trying it on its balloon takes one to ten seconds. One worker
 * makes the ball that is asked for; when another is asked for meanwhile, it is stopped and begun afresh, so only the latest counts.
 * Others work beside it: the next surprise, which choices can be made, and the nearest that lies well.
 */
import { BallError, dressText, nearestGood, planBall, planOfText, randomPlan, sketchBall, type BallDesign, type BallKeep, type BallPlan } from '@/core/ball';

export type Ask =
  | { kind: 'sketch' | 'plan' | 'near'; design: BallDesign }
  | { kind: 'can'; design: BallDesign }
  | { kind: 'text'; design: BallDesign; text: string }
  | { kind: 'surprise'; seed: number; keep: BallKeep };
export type Answer = { ok: true; plan: BallPlan | null; can?: boolean } | { ok: false; message: string };

/** Does what is asked. Pure, so that it runs in a worker, on the page where there is none, and in tests. */
export function answer(a: Ask): Answer {
  try {
    switch (a.kind) {
      case 'sketch': return { ok: true, plan: sketchBall(a.design) };
      case 'plan': return { ok: true, plan: planBall(a.design) };
      case 'text': return { ok: true, plan: planOfText(a.design, dressText(a.text, a.design)) };
      case 'near': return { ok: true, plan: nearestGood(a.design) };
      case 'surprise': return { ok: true, plan: randomPlan(a.seed, a.keep) };
      case 'can': { try { sketchBall(a.design); return { ok: true, plan: null, can: true }; } catch (e) { if (e instanceof BallError) return { ok: true, plan: null, can: false }; throw e; } }
    }
  } catch (e) { return { ok: false, message: e instanceof BallError ? e.message : `Something went wrong: ${e instanceof Error ? e.message : String(e)}` }; }
}

export interface Room {
  /** The answer, or nothing at all when the work was dropped before it was done. */
  ask(a: Ask): Promise<Answer>;
  /** Forgets everything asked so far; a worker in the middle of something is stopped. */
  drop(): void;
  close(): void;
  /** Called for every draft that has been put on a balloon in this room. */
  tried?: () => void;
}

/** A worker that takes one thing after the other. `make` is for tests. */
export function room(make: () => Worker | null = () => (typeof Worker === 'undefined' ? null : new Worker(new URL('./ball.worker.ts', import.meta.url), { type: 'module', name: 'lace-ball' }))): Room {
  let worker: Worker | null = null, next = 0, waiting = new Map<number, (a: Answer) => void>(), timers = new Set<ReturnType<typeof setTimeout>>();
  const stop = () => { worker?.terminate(); worker = null; waiting = new Map(); for (const t of timers) clearTimeout(t); timers = new Set(); };
  const here = (a: Ask, done: (x: Answer) => void) => { const t = setTimeout(() => { timers.delete(t); done(answer(a)); }, 0); timers.add(t); };
  const start = (): Worker | null => {
    let w: Worker | null = null; try { w = make(); } catch { /* no workers here */ }
    if (w) {
      w.onmessage = (e: MessageEvent<{ id: number; a: Answer } | { tried: true }>) => { if ('tried' in e.data) { it.tried?.(); return; } const f = waiting.get(e.data.id); waiting.delete(e.data.id); f?.(e.data.a); };
      // a worker that does not start at all: say so, rather than wait for ever
      w.onerror = (e) => { e.preventDefault?.(); const all = [...waiting.values()]; worker = null; waiting = new Map(); for (const f of all) f({ ok: false, message: 'The ball could not be worked out in this browser. Reload the page and try again.' }); };
    }
    return w;
  };
  const it: Room = {
    ask: (a) => new Promise((done) => { worker ??= start(); if (!worker) { here(a, done); return; } const id = next++; waiting.set(id, done); worker.postMessage({ id, a }); }),
    drop: () => { if (waiting.size || timers.size) stop(); },
    close: stop,
  };
  return it;
}
