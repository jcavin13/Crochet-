// (2026-12-11) The blocked solve with helpers (flatPool.ts) over a message-passing port, as the sim
// worker runs it: the same result, bit for bit, as without, and the helpers' solves are used.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '@/core/notation';
import { paramsFor, simConfig } from '@/core/params';
import { blockFlat, buildNetwork, setupFlatBlock } from '@/core/sim';
import { createFlatHelper, createFlatPool, type FromHelper, type HelperPort, type ToHelper } from './flatPool';

const CORPUS = new URL('../../../../data/corpus/', import.meta.url).pathname;

/** A helper in this thread, its messages delivered asynchronously and structured-cloned as postMessage does. */
function localPort(): HelperPort {
  let alive = true;
  const port: HelperPort = {
    post: (m: ToHelper) => { const c = structuredClone(m); setTimeout(() => { if (alive) helper.handle(c); }, 0); },
    onmessage: null, onfail: null,
    terminate: () => { alive = false; },
  };
  const helper = createFlatHelper((m: FromHelper) => { const c = structuredClone(m); setTimeout(() => { if (alive) port.onmessage?.(c); }, 0); }, (fn) => setTimeout(fn, 0), 5);
  return port;
}

describe('blocked solve with helper workers', () => {
  it('bobble-flower-coaster-6: identical result, solves taken from the helpers', async () => {
    const p = compilePattern(readFileSync(CORPUS + 'bobble-flower-coaster-6.cro', 'utf8')).pattern!;
    const alone = blockFlat(buildNetwork(p, paramsFor(p), simConfig), { config: simConfig });
    const net = buildNetwork(p.graph, paramsFor(p), simConfig);
    const pool = createFlatPool({ size: 2, spawn: localPort, minMs: 0, init: { graph: p.graph, params: paramsFor(p), config: simConfig, uptoRound: p.graph.rounds.length - 1, pinMode: 'auto' } })!;
    let taken = 0;
    const job = setupFlatBlock(net, {
      config: simConfig, uptoRound: p.graph.rounds.length - 1, mode: 'auto',
      pool: { want: (r, need) => pool.want(r, need), take: (k) => { const r = pool.take(k); if (r && r !== 'busy') taken++; return r; } },
    });
    // in slices, yielding so that the helpers' messages come in (as the worker's driver does)
    while (job.run(performance.now() + 5) === 'running') await new Promise((res) => setTimeout(res, 0));
    pool.dispose();
    const b = job.result()!;
    expect(b.verdict).toBe(alone.verdict);
    expect(b.needed).toBe(alone.needed);
    expect(b.solves.map((s) => [s.s, s.iters, s.gnorm, s.pull, s.status])).toEqual(alone.solves.map((s) => [s.s, s.iters, s.gnorm, s.pull, s.status]));
    expect(Buffer.from(b.positions.buffer).equals(Buffer.from(alone.positions.buffer))).toBe(true);
    expect(taken).toBeGreaterThan(0);
  }, 120_000);
});
