// Every join of every project: verdict, strain, message (free state). npx tsx joinwords.ts <out.json>
import { writeFileSync } from 'node:fs'; import { sources } from './cache'; import { buildNetwork, paramsFor } from './lib';
import { projectReport, simulate } from '../../../../app/src/core/sim/index';
const out: any = {}; for (const s of sources()) { let pat: any; try { pat = s.load(); } catch { continue; } if (!pat.graph.pieces?.length) continue; if (pat.graph.nodes.length > 9000) { out[s.name] = 'skipped, ' + pat.graph.nodes.length + ' stitches'; continue; }
  const p = paramsFor(pat), net = buildNetwork(pat, p), X = simulate(pat, p, { gtolRound: 1e-3, gtolFinal: 1e-4 } as any).positions, r = projectReport(net, X)!; out[s.name] = { overall: r.overall, joins: r.joins.map((j) => ({ m: j.message, v: j.verdict, strain: +j.strain.toFixed(3), gap: +j.gap.toFixed(3), wave: +j.wave.toFixed(3) })) }; console.log(s.name, r.overall); }
writeFileSync(process.argv[2], JSON.stringify(out, null, 1));
