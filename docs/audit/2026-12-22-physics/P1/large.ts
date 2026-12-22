// Cost of the option on large solid pieces (tubes of N stitches a round). large.ts
import { compile, counts, paramsFor, buildNetwork, createSim, networkMetric, residual } from './lib';
for (const [n, h] of [[60, 25], [84, 30], [108, 40]]) {
  const c: number[] = []; for (let k = 6; k <= n; k += 6) c.push(k); for (let k = 0; k < h; k++) c.push(n);
  const pat = compile(counts(c)), par = paramsFor(pat), net = buildNetwork(pat, par);
  for (const start of ['grown', 'form'] as const) { const s = createSim(pat, par, { network: net, start }); const t = Date.now(); let steps = 0, worst = 0; for (;;) { const a = Date.now(); const d = s.step(12).done; worst = Math.max(worst, Date.now() - a); steps++; if (d) break; }
    const X = Float64Array.from(s.positions), m = networkMetric(net, X); console.log(n, net.nNodes, start, Date.now() - t, 'ms, steps', steps, 'longest step', worst, 'E', residual(net, X).E.toFixed(4), 'W', m.W.toFixed(3), s.converged()); }
}
