// "On a table", hollow pieces (spec/physics.md §7.4, standing.ts): which pieces the 3D view shows standing in their
// free shape, which way up, and that the shape is only turned and set down, not changed.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { buildNetwork, createSim, mayStand, setDown, standsFree, wayUp, type Network } from './index';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const compile = (text: string) => { const c = compilePattern(text); if (!c.pattern) throw new Error(c.diagnostics.map((d) => d.message).join('; ')); return c.pattern; };
const read = (f: string) => compile(readFileSync(root + f, 'utf8'));
function free(p: ReturnType<typeof compile>) {
  const s = createSim(p, paramsFor(p), { start: 'form' });
  while (!s.step(1000).done);
  return { net: s.network, X: s.positions, m: s.metric()! };
}
const heights = (net: Network, X: ArrayLike<number>, r?: number) => Array.from({ length: net.nNodes }, (_, i) => i).filter((i) => r === undefined || net.particleRound[i] === r).map((i) => X[3 * i + 2]);
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

describe('which pieces stand on the table', () => {
  // a height the table solve does not reach (52, 11, 52 and 51 mm free; 18, 5, 18 and 11 resting), and the round that is down
  it.each([
    ['data/presets/amigurumi/bowl.cro', 1, 45], ['data/presets/doily/bowl.cro', 1, 9], ['data/corpus/teaching-cup-basket.cro', 1, 45],
    ['data/presets/amigurumi/mushroom.cro', -1, 45], ['data/presets/amigurumi/cone.cro', -1, 85], ['data/presets/amigurumi/sphere.cro', -1, 55],
  ] as [string, 1 | -1, number][])('%s stands, set down on it, unchanged', (f, way, tall) => {
    const { net, X, m } = free(read(f));
    expect(mayStand(net)).toBe(true);
    expect(m.class).toBe('cup');
    expect(standsFree(m)).toBe(true);
    expect(wayUp(net, X, m.axis)).toBe(way);
    const Y = setDown(net, X, way);
    // nothing below the table, something on it
    let lo = Infinity; for (let p = 0; p < net.nParticles; p++) lo = Math.min(lo, Y[3 * p + 2]);
    expect(lo).toBe(0);
    expect(Math.max(...heights(net, Y))).toBeGreaterThan(tall);
    const last = net.graph.rounds.length - 1;
    expect(way * (mean(heights(net, Y, last)) - mean(heights(net, Y, 0)))).toBeGreaterThan(0);
    // turned and moved only (no mirror image): every spring as long as before, and the same handedness
    const d = (Z: ArrayLike<number>, a: number, b: number) => Math.hypot(Z[3 * a] - Z[3 * b], Z[3 * a + 1] - Z[3 * b + 1], Z[3 * a + 2] - Z[3 * b + 2]);
    for (let q = 0; q < net.m; q++) expect(Math.abs(d(Y, net.I[q], net.J[q]) - d(X, net.I[q], net.J[q]))).toBeLessThan(1e-3);
    const vol = (Z: ArrayLike<number>) => { const n = net.nNodes, v = [Math.floor(n / 3), Math.floor(n / 2), n - 1].map((i) => [0, 1, 2].map((k) => Z[3 * i + k] - Z[k])); return v[0][0] * (v[1][1] * v[2][2] - v[1][2] * v[2][1]) - v[0][1] * (v[1][0] * v[2][2] - v[1][2] * v[2][0]) + v[0][2] * (v[1][0] * v[2][1] - v[1][1] * v[2][0]); };
    expect(vol(Y) / vol(X)).toBeCloseTo(1, 3);
  }, 60_000);

  it.each([
    ['a flat disc', 'spec/fixtures/flat_sc_circle.cro'], ['a ruffle', 'spec/fixtures/hyperbolic_plane.cro'], ['lace', 'spec/fixtures/simple_doily.cro'],
    ['lace that cups', 'data/presets/doily/after-vintage-clark-popcorn-belt.cro'], ['a dished mat', 'data/corpus/popcorn-ridge-mat-8.cro'], ['rows', 'data/presets/edging/scallop.cro'],
    ['an oval', 'data/presets/doily/oval-mat-sc.cro'], ['a polygon', 'data/presets/motif/solid-hexagon.cro'], ['a project', 'spec/fixtures/extra/projects/project_granny_2x2_border.cro'],
  ])('%s keeps the table solve', (_n, f) => {
    const p = read(f);
    expect(mayStand(buildNetwork(p, paramsFor(p), simConfig))).toBe(false);
  });

  it('a hollow form whose rounds wave does not stand', () => {
    const { net, m } = free(read('data/presets/doily/after-vintage-priscilla-tatting-ball.cro'));
    expect(mayStand(net)).toBe(true);
    expect(standsFree(m)).toBe(false);   // W 0.43
  });
});
