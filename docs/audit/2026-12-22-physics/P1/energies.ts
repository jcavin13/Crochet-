// free-solve energy, class and longest wale (in stitch heights) of the pieces named (used before / after a trial edit)
import { file, paramsFor, buildNetwork, simulate, networkMetric, f } from './lib';
import { blockFlat, countsAsStitch } from '../../../../app/src/core/sim/index';
for (const p of process.argv.slice(2)) { const pat = file(p), net = buildNetwork(pat, paramsFor(pat)); const r = simulate(pat, paramsFor(pat), { network: net, gtolRound: 1e-4, gtolFinal: 1e-5 }), m = networkMetric(net, r.positions); let mx = 0; for (let s = 0; s < net.m; s++) if (net.kind[s] === 1) { const i = Math.max(net.I[s], net.J[s]); if (i < net.nNodes && countsAsStitch(net.graph.nodes[i])) mx = Math.max(mx, net.L[s] / net.height[i]); }
  let b = ''; try { const q = blockFlat(net); b = `${q.verdict} ${f(100 * q.needed, 1)} %`; } catch (e) { b = String(e).slice(0, 60); }
  console.log(`${p.split('/').pop()}: E ${f(r.energy, 3)}, ${m.class} A ${f(m.A)} W ${f(m.W)}, longest wale ${f(mx, 1)} x its height; blocked: ${b}`); }
