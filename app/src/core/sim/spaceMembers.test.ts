// (A1, 2026-12-10) The network of a big piece is built in one pass over its spaces' members: the same
// lists as nodesInSpace per space, without the quadratic scan that held a 49k-stitch throw's page for
// about 25 s before anything showed.
import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { compilePattern } from '../notation';
import { DEFAULT_SPEC, blanketParams, designBlanket } from '../blanket';
import { paramsFor, simConfig } from '../params';
import { buildNetwork, nodesInSpace, spaceMembers } from './network';

const CORPUS = new URL('../../../../data/corpus/', import.meta.url).pathname;
const PRESETS = new URL('../../../../data/presets/', import.meta.url).pathname;

describe('spaceMembers (one pass) = nodesInSpace (per space)', () => {
  it('on every corpus piece and the doily, mandala and blanket presets', () => {
    const files = [
      ...readdirSync(CORPUS).filter((f) => f.endsWith('.cro')).map((f) => CORPUS + f),
      ...['doily', 'mandala', 'blanket'].flatMap((d) => readdirSync(PRESETS + d).filter((f) => f.endsWith('.cro')).map((f) => `${PRESETS}${d}/${f}`)),
    ];
    let spaces = 0;
    for (const f of files) {
      const p = compilePattern(readFileSync(f, 'utf8')).pattern;
      if (!p || p.graph.nodes.length > 20000) continue;   // the 49k throw is checked below
      const all = spaceMembers(p.graph);
      for (const s of p.graph.spaces) { expect(all[s.id], `${f} space ${s.id}`).toEqual(nodesInSpace(p.graph, s.id)); spaces++; }
    }
    expect(spaces).toBeGreaterThan(1000);
  }, 120_000);

  it('the default throw (49,349 stitches) builds its network in seconds, not half a minute', () => {
    const d = designBlanket(DEFAULT_SPEC, blanketParams(DEFAULT_SPEC.paramsId!));
    const p = compilePattern(d.text).pattern!;
    expect(p.graph.nodes.length).toBe(49349);
    const all = spaceMembers(p.graph);
    // spot check against the per-space scan (every 97th space: the full scan is the quadratic one)
    for (let s = 0; s < p.graph.spaces.length; s += 97) expect(all[s]).toEqual(nodesInSpace(p.graph, s));
    const t0 = performance.now();
    const net = buildNetwork(p.graph, paramsFor(p), simConfig);
    const ms = performance.now() - t0;
    expect(net.nNodes).toBe(49349);
    // 0.7 s on a desktop CPU (25–30 s before); a wide bound for a loaded test machine
    expect(ms).toBeLessThan(10_000);
  }, 120_000);
});
