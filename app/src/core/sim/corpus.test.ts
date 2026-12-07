/**
 * Corpus sim smoke test (review R1/R22): the app sim, with the fast tolerances the browser uses on
 * large pieces, runs on every data/corpus pattern, finishes within a generous time budget and
 * gives finite positions. It asserts nothing about the shape class: the count rule and the sim
 * disagree on a few patterns by design, documented with numbers in docs/sim_corpus_report.md
 * (npm run sim:corpus). Writes nothing.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { surveyPattern } from './survey';
import { buildNetwork, seamSlipStitches } from './network';
import { armBases } from './spine';

const dir = fileURLToPath(new URL('../../../../data/corpus/', import.meta.url));
const files = existsSync(dir) ? readdirSync(dir).filter((f) => f.endsWith('.cro')).sort() : [];
// per pattern: 60 s plus 25 ms per node. The vintage doilies (data/corpus/vintage-*) are the
// largest pieces in the corpus: vintage-priscilla-plate-doily-15 (5768 nodes) takes ~100 s alone,
// most of it in the final pass creeping along a near-isometric ruffle (57k iterations, converged);
// vintage-priscilla-irish-doily-16 (2666 nodes) ~52 s. The budget scales with the piece instead of
// leaving the largest ones out; it still catches a solver that stops converging or hangs. It is
// checked against the solve's CPU time, not the wall clock: on a loaded machine (parallel test files,
// other jobs) the wall time of the same solve grows with the load — vintage-priscilla-star-mesh-doily-5
// (7512 nodes) takes 145 s of CPU, and 148 s wall alone, but ~260 s wall under heavy load — while its
// CPU time stays what the solve costs.
const BUDGET_MS = 60_000;
const budget = (nodes: number) => BUDGET_MS + 25 * nodes;

describe('corpus: the snowflake-only rules leave every doily alone (SPEC_NOTES N6/N7)', () => {
  it('no corpus pattern has a pointed loop or an arm seam, so its network is what it was', () => {
    for (const f of files) {
      const p = compilePattern(readFileSync(dir + f, 'utf8')).pattern!;
      const net = buildNetwork(p, paramsFor(p));
      expect(net.pointedLoops.length, f).toBe(0);
      expect(seamSlipStitches(p.graph, armBases(p.graph, net.pointedLoops)).size, f).toBe(0);
    }
  });
});

describe('corpus sim smoke (fast tolerances)', () => {
  it('there is a corpus', () => expect(files.length).toBeGreaterThanOrEqual(16));
  const rows: string[] = [];
  for (const f of files) {
    it(f, () => {
      const c = compilePattern(readFileSync(dir + f, 'utf8'));
      expect(c.pattern, f).toBeDefined();
      const r = surveyPattern(c.pattern!);
      expect(r.finite).toBe(true);
      expect(r.cpuMs).toBeLessThan(budget(r.nodes));
      expect(Number.isFinite(r.A) && Number.isFinite(r.W)).toBe(true);
      expect(['flat', 'cup', 'ruffle']).toContain(r.sim);
      rows.push(`${f.padEnd(34)} count rule ${String(r.analytic).padEnd(6)} sim ${r.sim.padEnd(6)} A ${r.A.toFixed(2)} W ${r.W.toFixed(2)} ${r.converged ? 'converged' : 'NOT converged'}`);
      if (rows.length === files.length) process.stderr.write(`\ncorpus sim (fast tolerances):\n${rows.join('\n')}\n`);
    }, 2 * budget(8000));
  }
});
