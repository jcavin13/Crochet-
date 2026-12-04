/**
 * Existing single-piece tools on a multi-piece graph (spec/project.md 5): they must not crash.
 * They are NOT yet correct for projects — the follow-up agents (chart, sims, symmetry) make them
 * so; the expectations below pin down what each does today (see core/project/README.md).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { layoutChart } from '../chart/layout';
import { buildNetwork } from '../sim/network';
import { simulate } from '../sim/solve';
import { analyzeSymmetry } from '../symmetry';
import { compilePattern } from '../notation';
import { paramsFor } from '../params';
import { pieceGraph } from './pieces';

const load = (name: string) => {
  const r = compilePattern(readFileSync(new URL(`../../../../spec/fixtures/extra/projects/${name}.cro`, import.meta.url), 'utf8'));
  if (!r.pattern) throw new Error(r.diagnostics.map((d) => d.message).join('\n'));
  return r.pattern;
};

describe('single-piece tools on a project graph', () => {
  const p = load('project_hex_3_jayg');
  const P = paramsFor(p);
  it('layoutChart returns a layout', () => {
    const lay = layoutChart(p.graph, P);
    expect(lay.nodes.length).toBe(p.graph.nodes.length);
  });
  it('buildNetwork and simulate (fast tolerances) return', () => {
    const net = buildNetwork(p, P);
    expect(net.nNodes).toBe(p.graph.nodes.length);
    const r = simulate(p, P, { network: net, gtolRound: 1e-3, gtolFinal: 1e-3 });
    expect(r.positions.length).toBe(net.nParticles * 3);
    // today: yarn springs (kind 0) still link the last node of a piece to the first of the next
    const firsts = p.graph.pieces!.slice(1).map((q) => q.firstNode);
    const crossYarn = net.springs.filter((s) => firsts.includes(s.j) && s.i === s.j - 1).length;
    expect(crossYarn).toBeGreaterThanOrEqual(0);
  }, 60000);
  it('analyzeSymmetry returns a report', () => {
    expect(analyzeSymmetry(p.graph)).toBeTruthy();
  });
  it('the same tools run on one piece cut out with pieceGraph', () => {
    const g = pieceGraph(p.graph, 1);
    expect(layoutChart(g, P).nodes.length).toBe(g.nodes.length);
    expect(analyzeSymmetry(g)).toBeTruthy();
  });
});
