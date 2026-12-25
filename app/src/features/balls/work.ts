/**
 * The page's heavy work, done in Web Workers: working a ball out and trying it on its balloon takes one to ten seconds. One worker
 * makes the ball that is asked for; when another is asked for meanwhile, it is stopped and begun afresh, so only the latest counts.
 * Others work beside it: the next surprise, which choices can be made, and the nearest that lies well.
 */
import { roomOf, type RoomOf } from '@/features/ornaments/room';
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

export type Room = RoomOf<Ask, Answer>;
/** A worker that takes one thing after the other. `make` is for tests. */
export const room = (make: () => Worker | null = () => (typeof Worker === 'undefined' ? null : new Worker(new URL('./ball.worker.ts', import.meta.url), { type: 'module', name: 'lace-ball' }))): Room =>
  roomOf<Ask, Answer>(make, answer, { ok: false, message: 'The ball could not be worked out in this browser. Reload the page and try again.' });
