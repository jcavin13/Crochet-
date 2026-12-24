// How the pull on the lace grows with the balloon, round the suggested size: is that size well defined? tsx pull.ts
import { backwards, compiled, f, netOf, simConfig, SPIRAL, TEXT, yarnThickness } from './lib';
import { MESH } from './balls';
import { setupBall } from '../../../app/src/core/sim/onBall';
const h = compiled(TEXT);
for (const [n, c] of [['star ball', { ...h, graph: backwards(h.graph) }], ['mesh ball', compiled(MESH['mesh ball'])], ['one spiral', compiled(SPIRAL)]] as const) {
  const net = netOf(c.graph, c.params), thread = yarnThickness(c.params), j = setupBall(net, simConfig, { thread }); j.run();
  const D = j.report()!.diameter + thread, at = (k: number) => { const q = setupBall(net, simConfig, { thread, diameter: k * D - thread }); q.run(); return q.report()!.pull.net; };
  console.log(`${n}, ${f(D - thread)} mm: ${[0.85, 0.95, 0.98, 1, 1.02, 1.05, 1.1].map((k) => `${k}: ${f(100 * at(k), 2)} %`).join('  ')}`);
}
