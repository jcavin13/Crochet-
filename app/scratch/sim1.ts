import { readFileSync } from 'node:fs';
import { compilePattern } from '../src/core/notation';
import { surveyPattern } from '../src/core/sim';
import { designBlanket, DEFAULT_SPEC } from '../src/core/blanket';
const base = JSON.parse(readFileSync('/tmp/claude-0/-home-user-Crochet-/415fd54c-32d7-5681-9fe8-235d84244e1c/scratchpad/baseline.json', 'utf8'));
const run = (name: string, text: string) => { const c = compilePattern(text); if (!c.pattern) { console.log(name, 'no compile', c.diagnostics.slice(0,2)); return; } const r = surveyPattern(c.pattern); console.log(name, r.analytic, r.sim, 'A', r.A.toFixed(2), 'W', r.W.toFixed(2), r.converged, (r.ms/1000).toFixed(1)+'s', 'nodes', r.nodes); };
for (const style of process.argv.slice(2)) {
  const old = base.find((x: any) => x.id === `blanketsw/${style}/${style === 'mitred-square' ? 'sc' : 'dc'}`);
  run(`${style} swatch OLD`, old.text);
  const d = designBlanket({ ...DEFAULT_SPEC, construction: 'round', size: { preset: 'baby', widthCm: 76, heightCm: 102 }, round: { style: style as any, textures: [style === 'mitred-square' ? 'sc' : 'dc'], corner: 'auto' }, stripes: { kind: 'even', rows: 2, colors: ['A', 'B', 'C'] } });
  run(`${style} swatch NEW`, d.swatchText);
}
