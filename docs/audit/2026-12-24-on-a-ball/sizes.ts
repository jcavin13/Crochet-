// Every test ball: the balloon that fits, the range, the pull round by round, and the time. tsx sizes.ts [part of a name]
import { backwards, compiled, crossings, f, netOf, outside, simConfig, SPIRAL, TEXT } from './lib';
import { MESH, SOLID } from './balls';
import { ballOf, setupBall } from '../../../app/src/core/sim/onBall';
import { yarnThickness } from './lib';
const pick = process.argv[2], halves = compiled(TEXT);
const all: [string, () => { graph: typeof halves.graph; params: typeof halves.params }][] = [['star ball, "next"', () => halves], ['star ball, "corresponding"', () => ({ ...halves, graph: backwards(halves.graph) })], ['one spiral', () => compiled(SPIRAL)],
  ...Object.entries(MESH).map(([n, t]): [string, () => typeof halves] => [n, () => compiled(t)]), ...Object.entries(SOLID).map(([n, t]): [string, () => typeof halves] => [n, () => { const c = compiled(t); return { ...c, graph: backwards(c.graph) }; }])];
for (const [n, make] of all.filter(([n]) => !pick || n.includes(pick))) {
  const { graph, params } = make(), net = netOf(graph, params), t = performance.now(), b = ballOf(net);
  if (!b.ok) { console.log(n, 'no ball:', b.reason); continue; }
  const j = setupBall(net, simConfig, { thread: yarnThickness(params) }); j.run(); const r = j.report()!, ms = performance.now() - t, w = net.graph.nodes[r.pull.worst.node];
  console.log(`${n}: ${graph.nodes.length} stitches, balloon ${f(r.diameter / 10)} cm (${f(r.from / 10)} to ${r.to === null ? '-' : f(r.to / 10)}), pull ${f(100 * r.pull.net)} %, most stretched link ${f(100 * r.pull.worst.stretch)} % (${w.type}, round ${w.round + 1})${r.insideOut ? ', ONE HALF INSIDE OUT' : ''}${r.narrow.length ? `, TOO NARROW in rounds ${r.narrow.map((v) => v + 1).join(', ')}` : ''}${r.full.length ? `, TOO FULL in rounds ${r.full.map((v) => v + 1).join(', ')}` : ''}${j.converged() ? '' : ', NOT SETTLED'}; ${f(ms, 0)} ms, ${r.solves} solves`);
  const X = j.positions(), c = crossings(net, X); console.log(`   right side outside: ${outside(graph, net, X).map((v) => `${f(100 * v, 0)} %`).join(', ')} of the stitches; crossing links ${c[0]} within the parts, ${c[1]} between the halves`);
  console.log('   ' + r.pull.rounds.map((q) => `${f(q.from, 0)}:${f(100 * q.stretch)}${q.along === undefined ? '' : `(${f(100 * q.along)})`}`).join(' '));
}
