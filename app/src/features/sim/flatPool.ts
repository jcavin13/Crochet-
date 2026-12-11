// (2026-12-11) Helper workers for the blocked solve (core/sim/blockflat.ts FlatSolvePool): while the
// sim worker solves the size its search needs, each helper solves a size the search would need next
// if that solve decides the way that keeps its warm start. A solve depends only on its size, start
// and start size, and every helper runs the same code on the same network, so a helper's solve is
// the one the sim worker would have made, bit for bit. Speed only.
import { buildNetwork, setupFlatBlock, type FlatServeJob, type FlatSolvePool, type FlatSolveRaw, type FlatSolveRequest, type PinMode } from '@/core/sim';
import type { Graph } from '@/core/graph';
import type { ParamSet, SimConfig } from '@/core/params';

/** What a helper needs to build the same blocked job as the sim worker. */
export interface HelperInit { graph: Graph; params: ParamSet; config?: SimConfig; uptoRound: number; pinMode: PinMode }

export type ToHelper =
  | ({ type: 'init' } & HelperInit)
  | { type: 'solve'; key: string; s: number; start: Float64Array | null; sStart: number }
  | { type: 'cancel'; key: string };

export type FromHelper =
  | { type: 'done'; key: string; raw: FlatSolveRaw }
  | { type: 'error'; key: string; message: string };

/** A helper as the pool sees it (a Worker, or anything that passes messages the same way). */
export interface HelperPort {
  post(m: ToHelper, transfer?: Transferable[]): void;
  onmessage: ((m: FromHelper) => void) | null;
  /** the helper failed (a worker's error event): what it was solving is solved by the job itself */
  onfail: (() => void) | null;
  terminate(): void;
}

export interface FlatPoolOptions {
  /** helpers to start (0: no pool) */
  size: number;
  spawn: () => HelperPort | null;
  init: HelperInit;
  /**
   * Start helpers only once the job has been running this long (ms): small pieces finish before a
   * helper would be ready. Default 400.
   */
  minMs?: number;
  now?: () => number;
}

export type FlatPool = FlatSolvePool & { dispose(): void };

export function createFlatPool(o: FlatPoolOptions): FlatPool | null {
  if (o.size <= 0) return null;
  const now = o.now ?? (() => performance.now());
  const t0 = now();
  const minMs = o.minMs ?? 400;
  const helpers: { port: HelperPort; key: string | null }[] = [];
  const results = new Map<string, FlatSolveRaw>();
  let wanted: FlatSolveRequest[] = [];
  let dead = false;

  const spawnAll = () => {
    for (let k = helpers.length; k < o.size; k++) {
      let port: HelperPort | null = null;
      try { port = o.spawn(); } catch { port = null; }
      if (!port) break;
      const h = { port, key: null as string | null };
      port.onmessage = (m) => {
        if (dead) return;
        if (m.key === h.key) h.key = null;
        if (m.type === 'done') results.set(m.key, m.raw);
        assign();
      };
      port.onfail = () => {
        h.key = null;
        const i = helpers.indexOf(h);
        if (i >= 0) helpers.splice(i, 1);
        port.terminate();
      };
      port.post({ type: 'init', ...o.init });
      helpers.push(h);
    }
  };
  const assign = () => {
    for (const h of helpers) {
      if (h.key !== null) continue;
      const r = wanted.find((w) => !results.has(w.key) && !helpers.some((x) => x.key === w.key));
      if (!r) return;
      h.key = r.key;
      // a copy of the start: the job keeps its own
      const start = r.start ? Float64Array.from(r.start) : null;
      h.port.post({ type: 'solve', key: r.key, s: r.s, start, sStart: r.sStart }, start ? [start.buffer] : []);
    }
  };

  return {
    want(reqs, need) {
      if (dead) return;
      wanted = reqs.slice();
      const keep = new Set(wanted.map((r) => r.key));
      keep.add(need);
      // drop guesses no longer on the list
      for (const h of helpers) if (h.key !== null && !keep.has(h.key)) { h.port.post({ type: 'cancel', key: h.key }); h.key = null; }
      for (const k of [...results.keys()]) if (!keep.has(k)) results.delete(k);
      if (!helpers.length && wanted.length && now() - t0 >= minMs) spawnAll();
      assign();
    },
    take(key) {
      const r = results.get(key);
      if (r) { results.delete(key); return r; }
      return helpers.some((h) => h.key === key) ? 'busy' : undefined;
    },
    dispose() {
      dead = true;
      for (const h of helpers) h.port.terminate();
      helpers.length = 0;
      results.clear();
    },
  };
}

/**
 * The helper's side: build the blocked job once, then solve what it is sent, in slices so that a
 * cancel is heard. `schedule` runs the next slice (a timer in a worker).
 */
export function createFlatHelper(reply: (m: FromHelper, transfer?: Transferable[]) => void, schedule: (fn: () => void) => void, budget = 50) {
  let job: ReturnType<typeof setupFlatBlock> | null = null;
  let cur: { key: string; run: FlatServeJob } | null = null;
  let scheduled = false;
  const kick = () => { if (!scheduled) { scheduled = true; schedule(() => { scheduled = false; pump(); }); } };
  const pump = () => {
    if (!cur) return;
    const c = cur;
    let raw: FlatSolveRaw | null;
    try {
      raw = c.run.run(performance.now() + budget);
    } catch (e) {
      cur = null;
      reply({ type: 'error', key: c.key, message: e instanceof Error ? e.message : String(e) });
      return;
    }
    if (raw) { cur = null; reply({ type: 'done', key: c.key, raw }, [raw.Y.buffer]); return; }
    kick();
  };
  return {
    handle(m: ToHelper) {
      if (m.type === 'init') {
        const net = buildNetwork(m.graph, m.params, m.config);
        job = setupFlatBlock(net, { uptoRound: m.uptoRound, mode: m.pinMode, config: m.config, serve: true });
        return;
      }
      if (m.type === 'cancel') { if (cur?.key === m.key) cur = null; return; }
      if (!job) { reply({ type: 'error', key: m.key, message: 'helper not set up' }); return; }
      cur = { key: m.key, run: job.solve(m.s, m.start, m.sStart) };
      kick();
    },
  };
}
