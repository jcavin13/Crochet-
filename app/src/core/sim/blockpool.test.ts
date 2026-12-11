// (2026-12-11) Helpers that solve ahead (FlatBlockOptions.pool) change who solves, never what: the
// blocked result with a pool is the result without one, bit for bit.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import type { Pattern } from '../graph';
import { buildNetwork, type Network } from './network';
import { blockFlat, setupFlatBlock, type FlatBlockResult, type FlatSolvePool, type FlatSolveRaw, type FlatSolveRequest } from './blockflat';

const SPEC = new URL('../../../../spec/fixtures/', import.meta.url).pathname;
const CORPUS = new URL('../../../../data/corpus/', import.meta.url).pathname;

/** A pool that solves every wanted request at once, on a helper job of its own (as a worker would, in turn). */
function eagerPool(net: Network) {
  const helper = setupFlatBlock(net, { config: simConfig, serve: true });
  const done = new Map<string, FlatSolveRaw>();
  const stats = { wanted: 0, taken: 0 };
  const pool: FlatSolvePool = {
    want(reqs: FlatSolveRequest[], _need: string) {
      for (const r of reqs) {
        if (done.has(r.key)) continue;
        stats.wanted++;
        // a copy of the start, as a worker receives it
        done.set(r.key, helper.solve(r.s, r.start && Float64Array.from(r.start), r.sStart).run()!);
      }
    },
    take(key: string) {
      const r = done.get(key);
      if (r) stats.taken++;
      return r;
    },
  };
  return { pool, stats };
}

/** Everything a blocked result says, with the exact bits of its positions and of every solve. */
const fingerprint = (b: FlatBlockResult) => ({
  verdict: b.verdict, reason: b.reason, message: b.message, s: b.s, shownS: b.shownS, natural: b.natural, needed: b.needed,
  solves: b.solves.map((x) => ({ ...x, ms: 0 })), convergence: b.convergence,
  positions: Buffer.from(b.positions.buffer).toString('base64'),
});

describe('blocked solve with helpers solving ahead', () => {
  const cases: [string, () => Pattern][] = [
    ['bobble-flower-coaster-6 (the natural size below the reference)', () => compilePattern(readFileSync(CORPUS + 'bobble-flower-coaster-6.cro', 'utf8')).pattern!],
    ['hyperbolic_plane (will not block flat)', () => JSON.parse(readFileSync(SPEC + 'hyperbolic_plane.graph.json', 'utf8'))],
    ['flat_sc_circle (natural size above the reference)', () => JSON.parse(readFileSync(SPEC + 'flat_sc_circle.graph.json', 'utf8'))],
  ];
  for (const [name, pat] of cases) {
    it(`${name}: the same result, bit for bit, with solves taken from the helpers`, () => {
      const p = pat();
      const alone = blockFlat(buildNetwork(p, paramsFor(p), simConfig), { config: simConfig });
      const net = buildNetwork(p, paramsFor(p), simConfig);
      const { pool, stats } = eagerPool(net);
      const job = setupFlatBlock(net, { config: simConfig, pool });
      // in slices, as the viewer runs it
      while (job.run(performance.now() + 5) === 'running');
      const helped = job.result()!;
      expect(fingerprint(helped)).toEqual(fingerprint(alone));
      expect(stats.wanted).toBeGreaterThan(0);
      if (name.startsWith('bobble')) expect(stats.taken).toBeGreaterThan(0);
    }, 120_000);
  }
});
