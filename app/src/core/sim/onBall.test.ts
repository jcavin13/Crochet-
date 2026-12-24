// Lace on a ball (onBall.ts; physics.md §7.6).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { planBall } from '../ball';
import type { Graph } from '../graph';
import { compilePattern } from '../notation';
import { paramsFor, simConfig } from '../params';
import { ballOf, ballStart, BallSettle, pullOf, setupBall, spiralSteps } from './onBall';
import { buildNetwork, type Network } from './network';
import { createSim, PROJECT_MAX_NODES } from './sim';

const HEAD = 'yarn: thread-10\nhook: 1.5mm\nparams: thread-10_1.5mm\nnotation: 2\n\n';
/** a mesh of loops from pole to pole: 12 dc in a ring, loops of so many chains, 12 dc in the last loops, 6 stitches drawn shut */
const mesh = (loops: number[], end = true) => {
  const out = ['Rnd 1: mr, ch 3 (counts as dc), 11 dc in ring, join. (12)', `Rnd 2: ch 1, sc in same st, ch ${loops[0]}, *sc in next st, ch ${loops[0]}* x11, join.`];
  loops.slice(1).forEach((k, i) => out.push(`Rnd ${i + 3}: sl st in next ch-${loops[i]} sp, ch 1, sc in same sp, ch ${k}, *sc in next ch-${loops[i]} sp, ch ${k}* x11, join.`));
  const last = loops[loops.length - 1], r = loops.length + 2;
  if (end) out.push(`Rnd ${r}: sl st in next ch-${last} sp, ch 3 (counts as dc), *dc in next ch-${last} sp* x11, join. (12)`, `Rnd ${r + 1}: ch 1, *sc2tog* x6, join. (6)`);
  return out.join('\n') + '\n';
};
const BALL = [4, 6, 8, 9, 9, 8, 6, 4];
const solid = (n: number[]) => ['Rnd 1: mr, ch 2, 12 dc in ring, join. (12)', 'Rnd 2: ch 2, 2 dc in each st around, join. (24)',
  ...n.map((c, k) => { const a = k ? n[k - 1] : 24, u = 6, each = a / u, more = (c - a) / u; return `Rnd ${k + 3}: ch 2, ${more > 0 ? `*dc in next ${each - more} sts, 2 dc in each of next ${more} sts* x${u}` : more < 0 ? `*dc in next ${each + 2 * more} sts, dc2tog${more < -1 ? ' x' + -more : ''}* x${u}` : 'dc in each st around'}, join. (${c})`; })].join('\n');
/** two halves with a mesh or a solid middle and 8 loops at the edge, joined as the second is worked */
const halves = (body: (k: 'A' | 'B') => string, rounds: number, sts: number) => {
  const n = sts / 6, edge = (loop: string) => `Rnd ${rounds + 1}: ch 1, sc in same st, ${loop}, *sk next 5 sts, sc in next st, ${loop}* x${n - 1}, sk next 5 sts, join, fasten off.\n`;
  return `${HEAD}piece First half:\n${body('A')}\n${edge('ch 11')}\npiece Second half:\n${body('B')}\n${edge(`ch 5, sl st in next ch-11 sp of Rnd ${rounds + 1} of First half, ch 5`)}\nmake First half: First half.\nmake Second half: Second half.\n`;
};
const ROUND = [30, 36, 42], FULL = [42, 66, 84];
const graphOf = (text: string) => { const c = compilePattern(text); if (!c.pattern || c.diagnostics.some((d) => d.severity === 'error')) throw new Error(c.diagnostics.map((d) => d.message).join('; ')); return { graph: c.pattern.graph, params: paramsFor(c.pattern) }; };
const netOf = (text: string, change: (g: Graph) => Graph = (g) => g) => { const { graph, params } = graphOf(text); return buildNetwork(change(graph), params, simConfig); };
/** the second half's joins the other way round the first one ("corresponding" for "next", notation.md 3.13) */
function backwards(graph: Graph): Graph {
  const g = structuredClone(graph), [A, B] = g.pieces!, joins = g.nodes.map((_, i) => i).filter((i) => i >= B.firstNode && g.nodes[i].into.some((a) => ('node' in a ? a.node <= A.lastNode : g.spaces[a.space].round <= A.lastRound))), at = joins.map((i) => g.nodes[i].into);
  joins.forEach((i, k) => { g.nodes[i].into = at[(joins.length - k) % joins.length]; });
  return g;
}
const solve = (net: Network, o = {}) => { const j = setupBall(net, simConfig, o); expect(j.run()).toBe('done'); return { j, X: j.positions(), r: j.report()! }; };
/** a part's rounds seen from outside the ball: 1 anticlockwise (its right side outside), −1 clockwise */
function way(net: Network, X: ArrayLike<number>, from: number, to: number, pole: 1 | -1): number {
  let s = 0;
  for (let r = from; r <= to; r++) { const ids = net.graph.nodes.map((_, i) => i).filter((i) => net.graph.nodes[i].round === r && ['sc', 'dc'].includes(net.graph.nodes[i].type)); ids.forEach((i, k) => { const j = ids[(k + 1) % ids.length]; s += X[3 * i] * X[3 * j + 1] - X[3 * i + 1] * X[3 * j]; }); }
  return Math.sign(s) * pole;
}

describe('which lace is a ball', () => {
  const why = (text: string) => { const r = ballOf(netOf(text)); return r.ok ? r.ball.kind : r.reason; };
  it('one piece that closes again, or two halves joined all round in their last rounds', () => {
    expect(why(HEAD + mesh(BALL))).toBe('whole');
    const r = ballOf(netOf(halves(() => solid(ROUND), 5, 42)));
    if (!r.ok) throw new Error(r.reason);
    expect(r.ball.parts.map((p) => p.south)).toEqual([false, true]); expect(r.ball.joins).toHaveLength(7);
  });
  it('and why anything else is not', () => {
    expect(why(HEAD + mesh(BALL.slice(0, 5), false))).toBe('open');
    expect(why(`${HEAD}Row 1: ch 11, sc in 2nd ch from hook, sc in next 9 chs, turn. (10)\nRow 2: ch 1, sc in each st across. (10)\n`)).toBe('rows');
    expect(why(`${HEAD}${solid(ROUND)}\n`)).toBe('solid');
    // joined at four loops side by side only
    const text = halves(() => solid(ROUND), 5, 42);
    expect(why(text.replace(/\*sk next 5 sts, sc in next st, ch 5, sl st in next ch-11 sp of Rnd 6 of First half, ch 5\* x6/, '*sk next 5 sts, sc in next st, ch 5, sl st in next ch-11 sp of Rnd 6 of First half, ch 5* x3, *sk next 5 sts, sc in next st, ch 11* x3'))).toBe('apart');
    // a third piece
    expect(why(`${text.split('make First')[0]}piece Tail:\n${mesh(BALL.slice(0, 3), false)}\nmake First${text.split('make First')[1]}make Tail: Tail.\n`)).toBe('pieces');
    expect(() => setupBall(netOf(HEAD + mesh(BALL.slice(0, 5), false)), simConfig)).toThrow('do not make a ball');
  });
  it('flat lace whose last round is short, or whose middle is long with leaves and picots, is not taken for one', () => {
    for (const f of ['data/corpus/vintage-caulfeild-wool-aster-12', 'data/presets/doily/annulus', 'spec/fixtures/extra/earlier/branched_snowflake', 'spec/fixtures/extra/n9/tatring_round_travel']) {
      const r = ballOf(netOf(readFileSync(fileURLToPath(new URL(`../../../../${f}.cro`, import.meta.url)), 'utf8')));
      expect(r.ok, f).toBe(false); if (!r.ok) expect(r.open, f).toBeGreaterThan(0.3);
    }
  });
});

describe('lace on a balloon', () => {
  it('every stitch lies half a thread above the balloon, which stretches the lace by 2 % on average', () => {
    const net = netOf(HEAD + mesh(BALL)), { j, X, r } = solve(net, { thread: 0.8 });
    expect(j.converged()).toBe(true); expect(r).toMatchObject({ kind: 'whole', narrow: [], full: [], insideOut: false });
    for (let i = 0; i < net.nNodes; i++) expect(Math.hypot(X[3 * i], X[3 * i + 1], X[3 * i + 2])).toBeCloseTo(r.diameter / 2 + 0.4, 6);
    expect(r.pull.net).toBeGreaterThan(0.018); expect(r.pull.net).toBeLessThan(0.022);
    // the first pole up, the last down, and the rounds one after the other between them
    const at = r.pull.rounds.map((q) => q.from);
    at.slice(1).forEach((v, k) => expect(v).toBeGreaterThan(at[k])); expect(at[0]).toBeLessThan(25); expect(at[at.length - 1]).toBeGreaterThan(165);
    // the last six stitches are drawn together with the thread's end, not left round a hole 4.6 mm wide
    const end = net.graph.nodes.map((_, i) => i).filter((i) => net.graph.nodes[i].round === at.length - 1 && net.graph.nodes[i].type.startsWith('sc'));
    expect(end).toHaveLength(6); for (const i of end) for (const k of end) expect(Math.hypot(X[3 * i] - X[3 * k], X[3 * i + 1] - X[3 * k + 1])).toBeLessThan(3);
    // smaller balloons first carry nothing, bigger ones stretch some round by more than a tenth
    expect(r.from).toBeLessThan(r.diameter); expect(r.to!).toBeGreaterThan(r.diameter);
    const lace = (d: number) => solve(net, { thread: 0.8, diameter: d }).r;
    expect(lace(0.9 * r.from).pull.net).toBeLessThan(0.002); expect(Math.max(...lace(1.03 * r.to!).pull.rounds.map((q) => q.stretch))).toBeGreaterThan(0.1);
    expect(lace(50).diameter).toBeCloseTo(50, 9);
  });
  it('the push of the balloon is how fast the energy grows with its size', () => {
    const net = netOf(halves(() => solid(ROUND), 5, 42), backwards), { X, r } = solve(net), R = r.diameter / 2, y = X.map((v) => v / R), h = 1e-3;
    const at = (q: number) => { const s = new BallSettle(net, q, y, 1e-6); s.run(); return s; }, E = (q: number) => at(q).opt.f, x = at(R).positions();
    let sum = 0; for (let q = 0; q < net.m; q++) if (net.kind[q] <= 1) sum += net.k[q] * Math.hypot(x[3 * net.I[q]] - x[3 * net.J[q]], x[3 * net.I[q] + 1] - x[3 * net.J[q] + 1], x[3 * net.I[q] + 2] - x[3 * net.J[q] + 2]);
    expect(pullOf(net, x).net * sum).toBeCloseTo((E(R * (1 + h)) - E(R * (1 - h))) / (2 * h), 0);
  });
  it('right side out: joined backwards both halves, joined forwards one of them is inside out, and said to be', () => {
    const text = halves(() => solid(ROUND), 5, 42);
    for (const [net, inside] of [[netOf(text, backwards), false], [netOf(text), true]] as const) {
      const { X, r } = solve(net), [A, B] = net.graph.pieces!;
      expect(r.insideOut).toBe(inside);
      expect(way(net, X, A.firstRound, A.lastRound, 1)).toBe(1); expect(way(net, X, B.firstRound, B.lastRound, -1)).toBe(inside ? -1 : 1);
      // the halves meet at the equator, each join on the loop it is worked into
      const z = (r0: number) => r.pull.rounds[r0].from; expect(z(A.lastRound)).toBeLessThan(90); expect(z(B.lastRound)).toBeGreaterThan(90);
    }
    const { X } = solve(netOf(HEAD + mesh(BALL)));
    expect(way(netOf(HEAD + mesh(BALL)), X, 0, 3, 1)).toBe(1);
  });
  it('one unbroken spiral: each turn runs on into the next without a gap', () => {
    const text = `${HEAD}Rnd 1: mr, 12 sc in ring. (12)\nRnd 2: *sc in next st, ch 4* x12.\n${BALL.slice(1).map((k, i) => `Rnd ${i + 3}: *sc in next ch-${BALL[i]} sp, ch ${k}* x12.`).join('\n')}\nRnd 10: *sc in next ch-4 sp* x12. (12)\n`;
    const net = netOf(text), g = net.graph, { j, X, r } = solve(net), sc = g.nodes.map((_, i) => i).filter((i) => g.nodes[i].type === 'sc'), wide = (k: number) => Math.hypot(X[3 * sc[k]] - X[3 * sc[k + 1]], X[3 * sc[k] + 1] - X[3 * sc[k + 1] + 1], X[3 * sc[k] + 2] - X[3 * sc[k + 1] + 2]);
    expect(ballOf(net).ok).toBe(true); expect(r).toMatchObject({ narrow: [], full: [] });
    const gap = (a: number, b: number) => Math.hypot(X[3 * a] - X[3 * b], X[3 * a + 1] - X[3 * b + 1], X[3 * a + 2] - X[3 * b + 2]);
    for (let t = 2; t < 9; t++) {
      // the thread is unbroken: the last chain of a turn lies beside the first stitch of the next (it lay 4 to 14 mm off)
      expect(gap(sc[12 * t + 12] - 1, sc[12 * t + 12]), `turn ${t + 1}`).toBeLessThan(2.4);
      // and the loop there is about as wide as those before it. (A little wider: round 1 is a closed ring, so turn 2 begins half a loop on, which evens out)
      const k = 12 * t + 11, near = [k - 4, k - 3, k - 2, k - 1].map(wide), ratio = wide(k) / (near.reduce((a, b) => a + b, 0) / 4);
      expect(ratio, `turn ${t + 1}`).toBeGreaterThan(0.9); expect(ratio, `turn ${t + 1}`).toBeLessThan(1.65);
    }
    // the step is as long as any from a chain to a stitch; the network's own lengths are not touched
    const steps = spiralSteps(net), usual = (net.width[sc[30]] + net.width[sc[30] - 1]) / 2;
    expect(steps.filter(([q]) => net.kind[q] === 0)).toHaveLength(8); for (const [q, l] of steps) if (net.kind[q] === 0) expect(l).toBeCloseTo(usual, 9);
    // … and so are the two bends that reach over it, two steps each
    const bends = steps.filter(([q]) => net.kind[q] === 3); expect(bends).toHaveLength(16); for (const [, l] of bends) expect(l).toBeLessThan(2.3 * usual);
    expect(Math.max(...steps.map(([q]) => net.L[q]))).toBeGreaterThan(8); expect(j.lace.L).not.toBe(net.L);
  });
  it('rounds that are joined have no such step', () => {
    expect(spiralSteps(netOf(HEAD + mesh(BALL)))).toEqual([]);
    expect(spiralSteps(netOf(halves(() => solid(ROUND), 5, 42)))).toEqual([]);
  });
  it('names the rounds that do not fit a ball: too narrow, too full', () => {
    const tight = solve(netOf(HEAD + mesh(BALL.map((k, i) => (i === 4 ? 3 : k))))).r;
    expect(tight.narrow).toEqual([5]); expect(tight.to).toBeNull(); expect(tight.pull.rounds[5].stretch).toBeGreaterThan(0.1);
    // (on so small a ball 24 dc in the second round are a little too many as well)
    const full = solve(netOf(halves(() => solid(FULL), 5, 84), backwards)).r, good = solve(netOf(halves(() => solid(ROUND), 5, 42), backwards)).r;
    expect(full.full).toEqual(expect.arrayContaining([3, 9])); for (const r of [2, 3, 8, 9]) expect(good.full).not.toContain(r);
    // squeezed along the round, although its links are stretched on average
    expect(full.pull.rounds[3].along!).toBeLessThan(-0.02); expect(full.pull.rounds[3].along!).toBeLessThan(full.pull.rounds[3].stretch);
  });
  it('comes to rest in one shape from different starts, and can stop and go on', () => {
    const net = netOf(halves(() => solid(ROUND), 5, 42), backwards), { X, r } = solve(net), R = r.diameter / 2, b = ballOf(net); if (!b.ok) throw new Error();
    const Y = ballStart(net, simConfig, b.ball), n = net.nNodes, D = (A: ArrayLike<number>, i: number, j: number) => Math.hypot(A[3 * i] - A[3 * j], A[3 * i + 1] - A[3 * j + 1], A[3 * i + 2] - A[3 * j + 2]);
    for (const y of [Y, Y.map((v, i) => v + 0.05 * Math.sin(12.9898 * i + 78.233 * Math.sin(i))), Y.map((v, i) => (i % 3 === 2 ? v + 0.2 : v))]) {
      const s = new BallSettle(net, R, y, 2e-4); expect(s.run()).toBe('converged'); const Z = s.positions();
      let sum = 0, k = 0; for (let i = 0; i < n; i++) for (let j = 0; j < i; j++) { sum += (D(X, i, j) - D(Z, i, j)) ** 2; k++; }
      expect(Math.sqrt(sum / k)).toBeLessThan(0.5);
    }
    const j = setupBall(net, simConfig); let k = 0;
    while (j.run(performance.now() + 1) === 'running') { k++; expect(Number.isFinite(j.positions()[0])).toBe(true); }
    expect(k).toBeGreaterThan(5); expect(j.positions()).toEqual(X); expect(j.report()).toEqual(r);
  });
  it('through createSim: the report, earlier rounds as they lie on it, and no verdict of another view', () => {
    const { graph, params } = graphOf(HEAD + mesh(BALL)), sim = createSim(graph, params, { ball: { thread: 0.8 } });
    while (!sim.step(1000).done);
    expect(sim.ball()!.diameter).toBeGreaterThan(20); expect(sim.converged()).toBe(true);
    expect(sim.metric()).toBeUndefined(); expect(sim.stuffed()).toBeUndefined(); expect(sim.block()).toBeUndefined();
    sim.setUptoRound(3); expect(sim.step(1000).done).toBe(true);
    graph.nodes.forEach((v, i) => expect(Number.isFinite(sim.positions[3 * i])).toBe(v.round <= 3));
  });
  it('takes two halves with more stitches than a project may have to be assembled: nothing is grown on a balloon', () => {
    const { graph, params } = graphOf(planBall({ title: 'Big', threadId: 'thread-10_1.5mm', diameterCm: 10, order: 7, construction: 'halves', idea: 'puffs', color: { name: 'White', hex: '#f6f3ec' } }).text);
    expect(graph.nodes.length).toBeGreaterThan(PROJECT_MAX_NODES);
    expect(() => createSim(graph, params, {})).toThrow(/assembles up to/);
    const sim = createSim(graph, params, { ball: { thread: 0.8 } });
    while (!sim.step(1000).done);
    expect(sim.ball()!.diameter / 100).toBeGreaterThan(0.95); expect(sim.ball()!.diameter / 100).toBeLessThan(1.05);
  });
});
