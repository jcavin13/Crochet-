/** The heavy work of the page, in Web Workers (room.ts): a design is worked out and tried on its form in one to ten seconds. */
import { cannot, nearestForm, planForm, randomForm, sketchForm, type FormDesign, type FormKeep, type FormPlan } from '@/core/form';
import { roomOf, type RoomOf } from './room';

export type Ask = { kind: 'sketch' | 'plan' | 'can'; design: FormDesign } | { kind: 'near'; design: FormDesign; /** seconds */ within?: number } | { kind: 'surprise'; seed: number; keep: FormKeep };
export type Answer = { ok: true; plan: FormPlan | null; can?: boolean } | { ok: false; message: string };

/** Does what is asked. Pure, so that it runs in a worker, on the page where there is none, and in tests. */
export function answer(a: Ask): Answer {
  try {
    switch (a.kind) {
      case 'sketch': return { ok: true, plan: sketchForm(a.design) };
      case 'plan': return { ok: true, plan: planForm(a.design) };
      case 'near': return { ok: true, plan: nearestForm(a.design, a.within) };
      case 'surprise': return { ok: true, plan: randomForm(a.seed, a.keep) };
      case 'can': try { sketchForm(a.design); return { ok: true, plan: null, can: true }; } catch (e) { if (cannot(e)) return { ok: true, plan: null, can: false }; throw e; }
    }
  } catch (e) { return { ok: false, message: cannot(e) ? e.message : `Something went wrong: ${e instanceof Error ? e.message : String(e)}` }; }
}

export type Room = RoomOf<Ask, Answer>;
/** (one and the same function: what is drawn ahead hangs on it) */
export const room = (make: () => Worker | null = () => (typeof Worker === 'undefined' ? null : new Worker(new URL('./form.worker.ts', import.meta.url), { type: 'module', name: 'lace-form' }))): Room =>
  roomOf<Ask, Answer>(make, answer, { ok: false, message: 'This could not be worked out in this browser. Reload the page and try again.' });
