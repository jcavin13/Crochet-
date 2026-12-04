import { readFileSync } from 'node:fs';
import { compilePattern } from '../../src/core/notation/index';
const base = readFileSync('../spec/fixtures/extra/projects/project_granny_2x2_jayg.cro', 'utf8');
const gran5 = readFileSync('../data/corpus/granny-square-motif.cro', 'utf8').split('\n').filter((l) => l.startsWith('Rnd')).join('\n');
const mk = (c: number, r: number, five: boolean) => base.replace(/piece Square:[\s\S]*?\n\n/, `piece Square:\nshape: square\n${five ? gran5 : base.match(/Rnd 1[\s\S]*?Fasten off\. \(36 dc, 4 ch-2 sps, 8 ch-1 sps\)/)![0]}\n\n`).replace('grid 2 x 2', `grid ${c} x ${r}`);
for (const [c, r, five] of [[3, 4, false], [3, 4, true], [8, 10, false], [8, 10, true], [3, 4, true]] as const) {
  const t = mk(c, r, five);
  compilePattern(t);
  const t0 = performance.now();
  const res = compilePattern(t);
  const dt = performance.now() - t0;
  console.log(`${c}x${r} ${five ? '5-rnd' : '3-rnd'}: ${dt.toFixed(1)} ms, ${res.pattern?.graph.nodes.length} nodes`, res.diagnostics.filter((d) => d.severity === 'error').slice(0, 2).map((d) => d.message));
}
