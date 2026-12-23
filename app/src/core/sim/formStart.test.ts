// The Free view's other start (createSim start: 'form', formStart.ts; docs/audit/2026-12-22-physics/P1_engine.md
// E1, E2): the shapes it is for, never a higher energy, and the default path unchanged to the last bit.
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import type { Pattern } from '../graph';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { presetProfile, revolve } from '../amigurumi';
import { createDriver } from '../../features/sim/driver';
import type { SimFrame } from '../../features/sim/protocol';
import { buildNetwork, countsAsStitch, type Network } from './network';
import { networkEnergy } from './solve';
import { startFor, wrongSideOut } from './formStart';
import { closedSurface, volume } from './closedSurface';
import { createSim, type CreateSimOptions } from './sim';

const root = fileURLToPath(new URL('../../../../', import.meta.url));
const text = (t: string): Pattern => {
  const r = compilePattern(t);
  if (!r.pattern) throw new Error(JSON.stringify(r.diagnostics.slice(0, 2)));
  return r.pattern;
};
const file = (p: string) => text(readFileSync(root + p, 'utf8'));
const SPHERE = 'spec/fixtures/sc_sphere.cro', OVAL = 'spec/fixtures/extra/blocking/oval_mat.cro';
const PROJECT = 'spec/fixtures/extra/projects/project_granny_2x2_jayg.cro', LACE = 'spec/fixtures/simple_doily.cro';

function run(pat: Pattern, opts: CreateSimOptions = {}, round?: number) {
  const net = buildNetwork(pat, paramsFor(pat));
  const s = createSim(pat, paramsFor(pat), { network: net, uptoRound: round, ...opts });
  while (!s.step(1000).done);
  return { s, net, X: Float64Array.from(s.positions) };
}
const energy = (net: Network, X: Float64Array) => networkEnergy(net, X);

/** Worst (max − min)/mean distance from the piece's axis among the stitches of a round (rounds of 12 or more). */
function outOfRound(net: Network, X: Float64Array, axis: readonly number[], upTo = Infinity): number {
  let worst = 0;
  for (const rd of net.graph.rounds.slice(0, upTo)) {
    const ids: number[] = [];
    for (let i = rd.first; i <= rd.last; i++) if (countsAsStitch(net.graph.nodes[i])) ids.push(i);
    if (ids.length < 12) continue;
    const c = [0, 1, 2].map((d) => ids.reduce((a, i) => a + X[3 * i + d], 0) / ids.length);
    const q = ids.map((i) => {
      const v = c.map((cd, d) => X[3 * i + d] - cd), z = v[0] * axis[0] + v[1] * axis[1] + v[2] * axis[2];
      return Math.sqrt(Math.max(0, v[0] * v[0] + v[1] * v[1] + v[2] * v[2] - z * z));
    });
    worst = Math.max(worst, (Math.max(...q) - Math.min(...q)) / (q.reduce((a, b) => a + b, 0) / q.length));
  }
  return worst;
}

const inc = (n: number) => (n === 6 ? 'Rnd 1: mr, 6 sc in ring. (6)' : `Rnd ${n / 6}: *${n > 12 ? `sc in next ${n / 6 - 2} sts, ` : ''}inc* x6. (${n})`);
const basket = () => text([6, 12, 18, 24, 30, 36, 42].map(inc).concat(Array.from({ length: 10 }, (_, k) => `Rnd ${8 + k}: sc in each st around. (42)`)).join('\n') + '\n');
const ami = (id: string) => () => text(revolve({ profile: presetProfile(id as never), params: paramsFor(file(SPHERE)) }).text);

describe("createSim start: 'form'", () => {
  // [piece, energy before at least, energy after at most, out of round before at least, after at most, rounds looked at]
  // The basket's open rim stays soft and oval whatever the start (0.9 at the last round, 1.6 before: nothing in
  // the model holds a rim round), so its base and the lower wall are what is checked.
  it.each<[string, () => Pattern, number, number, number, number, number]>([
    ['squat sphere', () => file(SPHERE), 1.1, 0.3, 1, 0.12, 99],
    ['basket', basket, 0.4, 0.2, 1, 0.3, 10],
    ['egg', ami('egg'), 0.25, 0.03, 0.8, 0.06, 99],
    ['head and body', ami('headbody'), 0.9, 0.1, 1, 0.12, 99],
  ])('%s: round, at a lower energy', (_n, make, e0, e1, o0, o1, upTo) => {
    const pat = make();
    const a = run(pat), b = run(pat, { start: 'form' });
    expect(energy(a.net, a.X)).toBeGreaterThan(e0);
    expect(energy(b.net, b.X)).toBeLessThan(e1);
    expect(outOfRound(a.net, a.X, a.s.metric()!.axis, upTo)).toBeGreaterThan(o0);
    expect(outOfRound(b.net, b.X, b.s.metric()!.axis, upTo)).toBeLessThan(o1);
    expect(b.s.converged()).toBe(true);
    expect(b.s.metric()!.class).toBe('cup');
  }, 120000);

  // V > 0: the surface of the finished piece, turned the way its stitches face, encloses its inside (closedSurface.ts)
  it.each<[string, () => Pattern]>([
    ['squat sphere', () => file(SPHERE)], ['basket', basket], ['egg', ami('egg')], ['cone', ami('cone')], ['doily bowl', () => file('data/presets/doily/bowl.cro')],
  ])('%s: the right side of round 1 is outside, in every round shown', (_n, make) => {
    const pat = make(), { s, net, X } = run(pat, { start: 'form' }), c = closedSurface(net, { sewn: true });
    if (!c.ok) throw new Error(c.reason);
    expect(volume(c.surface, X)).toBeGreaterThan(0);
    const inside = wrongSideOut(net, simConfig)!;
    expect(inside(X, pat.graph.rounds.length - 1)).toBe(false);
    for (let r = 2; r < pat.graph.rounds.length - 1; r += 3) {
      s.setUptoRound(r);
      while (!s.step(1000).done);
      expect(inside(s.positions, r), `round ${r + 1}`).toBe(false);
    }
    // the mirror image is the same shape to the springs, and is told apart
    const M = X.map((v, k) => (k % 3 === 2 ? -v : v));
    expect(energy(net, M)).toBe(energy(net, X));
    expect(inside(M, pat.graph.rounds.length - 1)).toBe(true);
    expect(volume(c.surface, M)).toBeLessThan(0);
  }, 60000);

  it('rounds worked with a turn are read the way they run', () => {
    const wall = Array.from({ length: 6 }, (_, k) => `Rnd ${4 + k}: ch 1, turn, sc in each st around, join. (18)`).join('\n');
    const pat = text(`Rnd 1: mr, 6 sc in ring, join. (6)\nRnd 2: ch 1, 2 sc in each st around, join. (12)\nRnd 3: ch 1, *sc in next st, 2 sc in next st* x6, join. (18)\n${wall}\n`);
    const { net, X } = run(pat, { start: 'form' }), c = closedSurface(net, { sewn: true });
    if (!c.ok) throw new Error(c.reason);
    expect(volume(c.surface, X)).toBeGreaterThan(0);
  }, 60000);

  it('oval mat: opens out flat instead of its halves lying in each other', () => {
    const pat = file(OVAL);
    const a = run(pat), b = run(pat, { start: 'form' });
    const across = (X: Float64Array) => { let m = 0; for (let i = 0; i < a.net.nNodes; i++) m = Math.max(m, Math.abs(X[3 * i + 1])); return m; };
    expect(across(a.X)).toBeLessThan(1e-6);
    expect(across(b.X)).toBeGreaterThan(30);
    expect(energy(a.net, a.X)).toBeGreaterThan(15);
    expect(energy(b.net, b.X)).toBeLessThan(0.06);
    expect(b.s.metric()!.class).toBe('flat');
    expect(b.s.converged()).toBe(true);
  }, 120000);

  it('no round of the slider ends at a higher energy, and it repeats exactly in any slices', () => {
    for (const pat of [file(SPHERE), file('data/presets/doily/bowl.cro'), file('spec/fixtures/extra/n8/roll_wheel.cro')]) {
      const a = run(pat), b = run(pat, { start: 'form' }), c = createSim(pat, paramsFor(pat), { start: 'form' });
      while (!c.step(3).done);
      expect(Array.from(c.positions)).toEqual(Array.from(b.X));
      for (let r = pat.graph.rounds.length - 1; r >= 0; r--) {
        for (const s of [a.s, b.s]) { s.setUptoRound(r); while (!s.step(1000).done); }
        const Ea = energy(a.net, Float64Array.from(a.s.positions)), Eb = energy(b.net, Float64Array.from(b.s.positions));
        expect(Eb, `round ${r + 1}`).toBeLessThanOrEqual(Ea + 1e-12);
      }
    }
  }, 120000);

  it('grows round by round and stops at the round asked for', () => {
    const pat = file(SPHERE), s = createSim(pat, paramsFor(pat), { start: 'form', uptoRound: 4 });
    let last = 0, st = s.step(1);
    for (; !st.done; st = s.step(1)) { expect(st.roundsGrown).toBeGreaterThanOrEqual(last); last = st.roundsGrown; }
    expect(st.shownRound).toBe(4);
    const after = pat.graph.rounds[5].first;
    expect(Number.isNaN(s.positions[3 * after])).toBe(true);
    expect(Number.isNaN(s.positions[3 * after - 3])).toBe(false);
    expect(s.converged()).toBe(true);
  });

  it('leaves flat discs, squares, rows, projects and flat lace to the ordinary growth', () => {
    const disc = text([6, 12, 18, 24, 30, 36].map(inc).join('\n') + '\n');
    const rows = text('Foundation: ch 11.\nRow 1: sc in 2nd ch from hook and in each ch across. (10)\nRow 2: ch 1, turn, sc in each st across. (10)\n');
    for (const pat of [disc, rows, file(LACE), file(PROJECT)]) {
      const net = buildNetwork(pat, paramsFor(pat));
      expect(startFor(net, simConfig)).toBeNull();
    }
    const pat = file(PROJECT);
    expect(Array.from(run(pat, { start: 'form' }).X)).toEqual(Array.from(run(pat).X));
  }, 120000);

  it('the viewer passes it on', () => {
    const pat = file(SPHERE), net = buildNetwork(pat, paramsFor(pat));
    const queue: (() => void)[] = [], got: SimFrame[] = [];
    const d = createDriver({ budget: 50, schedule: (f) => queue.push(f), emit: (f) => got.push(f), error: (_j, m) => { throw new Error(m); } });
    d.handle({ type: 'init', job: 1, graph: pat.graph, params: paramsFor(pat), config: simConfig, uptoRound: 999, blocked: false, start: 'form' });
    while (queue.length) queue.shift()!();
    const f = got[got.length - 1];
    expect(f.step.done && f.converged).toBe(true);
    expect(energy(net, Float64Array.from(f.positions))).toBeLessThan(0.3);
  });
});

/** FNV-1a over the bytes of the positions. */
function hash(X: Float64Array): string {
  let h = 0x811c9dc5;
  for (const b of new Uint8Array(X.buffer, X.byteOffset, X.byteLength)) h = Math.imul(h ^ b, 0x01000193) >>> 0;
  return h.toString(16);
}

describe('without the option nothing moves', () => {
  // hashes taken from the code before the option existed (commit 3d16082); the legacy way flattens along
  // the shape metric's axis, so its hash was taken again when that became the fabric's normal (2026-12-22, E5),
  // and those of the lace and the project when the step from a join to the next round was lengthened (N31)
  // and again, with the lace's blocked one, when loops were let hang free of the join (N34)
  const cases: [string, string, CreateSimOptions, string][] = [
    ['free', SPHERE, {}, '204a7882'],
    ['free, oval', OVAL, {}, 'c37c5372'],
    ['free, lace', LACE, {}, '8852f4a9'],
    ['free, project', PROJECT, {}, '6d8b40fd'],
    ['blocked', LACE, { blocked: true }, 'ad56685a'],
    ['on a table', SPHERE, { table: true }, 'ac14f07d'],
    ['blocked the legacy way', SPHERE, { blocked: true, fromReference: false }, 'fcd81fb3'],
  ];
  it.each(cases)('%s (%s)', (_n, p, opts, want) => {
    expect(hash(run(file(p), opts).X)).toBe(want);
    // blocked and on a table: the same with the option on
    if (opts.blocked || opts.table) expect(hash(run(file(p), { ...opts, start: 'form' }).X)).toBe(want);
  }, 120000);
});
