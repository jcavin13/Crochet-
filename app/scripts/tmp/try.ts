import { readFileSync } from 'node:fs';
import { compilePattern, formatDiagnostic } from '../../src/core/notation/index';
import { validateGraph } from '../../src/core/graph/validate';
const f = process.argv[2];
const t0 = performance.now();
const r = compilePattern(readFileSync(f, 'utf8'));
const dt = performance.now() - t0;
for (const d of r.diagnostics) console.log(formatDiagnostic(d));
if (r.pattern) {
  const g = r.pattern.graph;
  console.log(`nodes ${g.nodes.length} rounds ${g.rounds.length} ${dt.toFixed(1)}ms`);
  for (const p of g.pieces ?? []) console.log(JSON.stringify(p));
  console.log(validateGraph(g).slice(0, 10));
}
