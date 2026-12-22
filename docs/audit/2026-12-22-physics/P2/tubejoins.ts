// Join words of given project files (free state). npx tsx tubejoins.ts <file.cro>...
import { buildNetwork, loadFile, paramsFor } from './lib';
import { projectReport, simulate } from '../../../../app/src/core/sim/index';
for (const f of process.argv.slice(2)) { try { const pat: any = loadFile(f), p = paramsFor(pat); if (pat.graph.nodes.length > 2500) continue; const net = buildNetwork(pat, p), X = simulate(pat, p, { gtolRound: 1e-3, gtolFinal: 1e-4 } as any).positions, r = projectReport(net, X)!;
  for (const j of r.joins) console.log(f.split('/').pop(), '|', j.message, j.strain.toFixed(3)); } catch (e: any) { console.log(f, 'error', e.message); } }
