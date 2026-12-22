// The skirt join's waviness against solver tolerance. npx tsx skirtwave.ts
import { buildNetwork, loadFile, paramsFor } from './lib';
import { projectReport, simulate, createSim } from '../../../../app/src/core/sim/index';
const pat: any = loadFile('spec/fixtures/extra/n10/skirt_free_loops.cro'), p = paramsFor(pat), net = buildNetwork(pat, p);
for (const [a, b] of [[1e-3, 1e-4], [1e-4, 1e-5], [1e-6, 1e-8]]) { const j = projectReport(net, simulate(pat, p, { network: net, gtolRound: a, gtolFinal: b } as any).positions)!.joins[0]; console.log(a, b, j.verdict, 'wave', j.wave.toFixed(3), 'strain', j.strain.toFixed(3), 'gap', j.gap.toFixed(3), j.message, 'edges', j.edgeA.length, j.edgeB.length); }
