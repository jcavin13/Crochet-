/** The heavy work of the page, in a Web Worker (features/ornaments/room.ts): planning a shawl and drawing it quickly, its widths, the nearest that lies flat. */
import { liesFlat, nearestShawl, paramsOf, planShawl, randomShawl, shawlSteps, sheetOf, ShawlError, sketchOf, type ShawlDesign, type ShawlKeep, type ShawlPlan, type ShawlSheet, type Sketch } from '@/core/shawl';
import { roomOf, type RoomOf } from '@/features/ornaments/room';

/** What the page needs of a shawl: plain data. */
export interface Quick { sheet: ShawlSheet; sketch: Sketch }
export type Ask = { kind: 'plan' | 'steps'; design: ShawlDesign } | { kind: 'near'; design: ShawlDesign; /** seconds */ within?: number } | { kind: 'surprise'; seed: number; keep: ShawlKeep };
export type Answer = { ok: true; plan: Quick | null; steps?: number[] } | { ok: false; message: string };

export const quickOf = (p: ShawlPlan): Quick => ({ sheet: sheetOf(p), sketch: sketchOf(p, paramsOf(p.design).stitches.sc.width) });

/** Does what is asked. Pure, so that it runs in a worker, on the page where there is none, and in tests. */
export function answer(a: Ask): Answer {
  try {
    switch (a.kind) {
      case 'plan': return { ok: true, plan: quickOf(planShawl(a.design)) };
      case 'steps': return { ok: true, plan: null, steps: shawlSteps(a.design) };
      case 'near': { const p = nearestShawl(a.design, a.within); return { ok: true, plan: p && liesFlat(p) ? quickOf(p) : null }; }
      case 'surprise': return { ok: true, plan: quickOf(randomShawl(a.seed, a.keep)) };
    }
  } catch (e) { return { ok: false, message: e instanceof ShawlError ? e.message : `Something went wrong: ${e instanceof Error ? e.message : String(e)}` }; }
}

export type Room = RoomOf<Ask, Answer>;
/** (one and the same function: what is drawn ahead hangs on it) */
export const room = (make: () => Worker | null = () => (typeof Worker === 'undefined' ? null : new Worker(new URL('./shawl.worker.ts', import.meta.url), { type: 'module', name: 'lace-shawl' }))): Room =>
  roomOf<Ask, Answer>(make, answer, { ok: false, message: 'This could not be worked out in this browser. Reload the page and try again.' });
