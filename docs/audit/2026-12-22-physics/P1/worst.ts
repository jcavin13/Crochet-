// Q1/Q2: which springs are far from their rest length in the relaxed piece, and are they shorter or longer?
import { file, paramsFor, buildNetwork, simulate, networkMetric, f } from './lib';
import { KIND_NAMES, springStrain, referenceEmbedding } from '../../../../app/src/core/sim/index';
for (const p of process.argv.slice(2)) { const pat = file(p), net = buildNetwork(pat, paramsFor(pat)); const r = simulate(pat, paramsFor(pat), { network: net, gtolRound: 1e-4, gtolFinal: 1e-5 }); const st = springStrain(net, r.positions); const m = networkMetric(net, r.positions);
  const emb = referenceEmbedding(net, net.graph.rounds.length - 1); 
  console.log(`${p}: ${net.nNodes} sts, ${m.class} A ${f(m.A)} W ${f(m.W)}, E ${f(r.energy, 3)}`); const o = [...st.keys()].filter((s) => !(net.slack[s] && st[s] < 0)).sort((a, b) => Math.abs(st[b]) - Math.abs(st[a])).slice(0, 7);
  const nm = (i: number) => i < net.nNodes ? `${net.graph.nodes[i].type}#${i}/r${net.graph.nodes[i].round + 1}` : 'ring'; 
  for (const s of o) { const i = net.I[s], j = net.J[s]; const d = Math.hypot(emb.P[2 * i] - emb.P[2 * j], emb.P[2 * i + 1] - emb.P[2 * j + 1]); console.log(`   ${KIND_NAMES[net.kind[s]]} ${nm(i)} - ${nm(j)}: rest ${f(net.L[s])} mm, strain ${f(100 * st[s], 0)} %, on the reference layout ${f(d)} mm`); } }
