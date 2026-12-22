// Q2: where the join strain of a loops-only join comes from; and what other reference distances give.
import { loadFile, buildNetwork, paramsFor, load, ROOT } from './lib';
import { simulate, joinReport, referenceEmbedding } from '../../../../app/src/core/sim/index';
import { readFileSync } from 'node:fs';
export function detail(name: string, pat: any) {
  const net = buildNetwork(pat, paramsFor(pat)); const pr = net.project!;
  const X = simulate(pat, paramsFor(pat), { gtolRound: 1e-4, gtolFinal: 1e-6 } as any).positions;
  const d = (i: number, j: number) => Math.hypot(X[3 * i] - X[3 * j], X[3 * i + 1] - X[3 * j + 1], X[3 * i + 2] - X[3 * j + 2]);
  // each piece's own flat layout (what E6b already uses when a piece has no outline)
  const emb = pr.nets.map((pn) => pn && referenceEmbedding(pn.net));
  for (const J of pr.joins) {
    const r = joinReport(net, X, J);
    console.log(`\n${name} ${r.message} | strain ${r.strain.toFixed(3)} mismatch ${r.mismatch.toFixed(3)} gap ${r.gap.toFixed(3)} wave ${r.wave.toFixed(3)}; pieces have outline/corners: ${[J.a, J.b].map((p) => `${!!pr.nets[p]?.net.outline}/${pr.nets[p]?.corners?.length ?? 0}`)} sides ${J.sideA},${J.sideB}`);
    const own: number[] = [];
    for (const e of [J.edgeA, J.edgeB]) {
      const P = pr.pieceOf[e[0]], pn = pr.nets[P]!, E = emb[P]!;
      let meas = 0, wid = 0, ref = 0, yarn = 0;
      for (let k = 1; k < e.length; k++) {
        const a = e[k - 1], b = e[k], la = pn.view.local.get(a)!, lb = pn.view.local.get(b)!;
        meas += d(a, b); wid += 0.5 * (net.width[a] + net.width[b]);
        ref += la === undefined || lb === undefined ? NaN : Math.hypot(E.P[2 * la] - E.P[2 * lb], E.P[2 * la + 1] - E.P[2 * lb + 1]);
        for (let i = Math.min(a, b); i < Math.max(a, b); i++) { let L = Infinity; for (let q = 0; q < net.m; q++) if (net.kind[q] === 0 && net.I[q] === i && net.J[q] === i + 1) L = net.L[q]; yarn += L; }
      }
      own.push(meas / ref - 1);
      console.log(`  piece ${P}: join points ${e.map((i) => `${i}:${net.graph.nodes[i].type}`)}  measured ${meas.toFixed(2)} mm; app's reference (stitch widths) ${wid.toFixed(2)}; own flat layout ${ref.toFixed(2)}; yarn between ${yarn.toFixed(2)}`);
    }
    console.log(`  strain with own-layout distance: ${Math.abs(own[0] - own[1]).toFixed(4)}`);
  }
}
if (process.argv[1]?.endsWith('joins.ts')) for (const f of ['project_picot_squares', 'project_picot_flowers', 'project_granny_2x2_jayg', 'project_hex_3_jayg', 'project_granny_2x2_sc_seam', 'project_granny_pair_explicit', 'project_hex_halves']) { try { detail(f, loadFile(`spec/fixtures/extra/projects/${f}.cro`)); } catch (e: any) { console.log(f, e.message); } }
