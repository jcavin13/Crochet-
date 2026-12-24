// Drives a core SimHandle in slices and reports frames. Used inside the worker and, as a fallback,
// on the main thread. No React, no DOM beyond timers.
import { createSim, type SimHandle } from '@/core/sim';
import type { MetricSummary, SimFrame, ToWorker } from './protocol';
import type { FlatPool, HelperInit } from './flatPool';

export interface DriverOptions {
  /** ms of work per slice. */
  budget: number;
  /** schedule the next slice (setTimeout in a worker, requestAnimationFrame on the main thread). */
  schedule: (fn: () => void) => void;
  emit: (f: SimFrame) => void;
  error: (job: number, message: string) => void;
  /**
   * (A1, 2026-12-10) Send the next in-between frame only once the last one has been acknowledged
   * (`ack`, after the page painted it). Without it a big piece's frames (49k stitches) queued up
   * faster than the page could draw them and the page stopped answering. Finished states are always
   * sent. Display only: the solve is the same.
   */
  backpressure?: boolean;
  /**
   * (2026-12-11) schedule the next slice after one that did (almost) no work — the blocked job waiting
   * for a helper's solve — so that waiting does not spin. Default: `schedule`.
   */
  idle?: (fn: () => void) => void;
  /** (2026-12-11) helpers for the blocked solve (flatPool.ts); speed only, the result is the same */
  flatPool?: (init: HelperInit) => FlatPool | null;
}

export function createDriver(o: DriverOptions) {
  let sim: SimHandle | null = null;
  let job = -1;
  let running = false;
  let lastSent = 0;
  let inFlight = false;

  const metricOf = (s: SimHandle): MetricSummary | undefined => {
    const m = s.metric();
    return m && { class: m.class, A: m.A, W: m.W, Rg: m.Rg, outer_radius: m.outer_radius, axis: m.axis, centroid: m.centroid };
  };

  function pump() {
    if (!sim) { running = false; return; }
    const t0 = performance.now();
    let st;
    try {
      st = sim.step(o.budget);
    } catch (e) {
      running = false;
      o.error(job, e instanceof Error ? e.message : String(e));
      return;
    }
    const ms = performance.now() - t0;
    const t = performance.now();
    // throttle intermediate frames to ~30/s; always send the finished state
    if (st.done || (t - lastSent > 30 && !(o.backpressure && inFlight))) {
      lastSent = t;
      if (!st.done) inFlight = true;
      o.emit({
        job, positions: Float32Array.from(sim.positions), step: st, ms, accuracy: sim.accuracy,
        strain: st.done ? sim.strain() : undefined,
        metric: st.done ? metricOf(sim) : undefined,
        block: st.done ? sim.block() : undefined,
        stuffed: st.done ? sim.stuffed() : undefined,
        ball: st.done ? sim.ball() : undefined,
        form: st.done ? sim.form() : undefined,
        regions: st.done ? sim.regions() : undefined,
        project: st.done && !sim.block() ? sim.project() : undefined,
        converged: st.done ? sim.converged() : undefined,
      });
    }
    if (st.done) { running = false; return; }
    if (ms < 1 && o.idle) o.idle(pump); else o.schedule(pump);
  }
  function kick() { if (!running && sim) { running = true; o.schedule(pump); } }

  return {
    handle(msg: ToWorker) {
      if (msg.type === 'init') {
        sim?.dispose();
        job = msg.job;
        inFlight = false;
        try {
          const pool = o.flatPool;
          sim = createSim(msg.graph, msg.params, {
            config: msg.config, uptoRound: msg.uptoRound, blocked: msg.blocked, table: msg.table, pins: msg.pins, pinMode: msg.pinMode, start: msg.start, stuff: msg.stuff, ball: msg.ball, form: msg.form,
            flatPool: pool && ((round) => pool({ graph: msg.graph, params: msg.params, config: msg.config, uptoRound: round, pinMode: msg.pinMode ?? 'auto' })),
          });
        } catch (e) {
          sim = null;
          o.error(job, e instanceof Error ? e.message : String(e));
          return;
        }
        kick();
        return;
      }
      if (msg.job !== job || !sim) return;
      if (msg.type === 'ack') { inFlight = false; return; }
      if (msg.type === 'upto') { sim.setUptoRound(msg.round); kick(); }
      else if (msg.type === 'blocked') { sim.setBlocked(msg.blocked); kick(); }
      else if (msg.type === 'dispose') { sim.dispose(); sim = null; }
    },
  };
}
