// Contact sheet generator (temporary; run with: npx tsx scratch-sheet.ts <outdir>)
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { compilePattern } from './src/core/notation/index';
import { paramsFor, paramSetById } from './src/core/params/index';
import { layoutChart, chartToSvg, assemblyToSvg } from './src/core/chart/index';
import { DEFAULT_SPEC, designBlanket, type BlanketSpec } from './src/core/blanket/index';
import { generateSnowflake, SNOWFLAKE_PRESETS } from './src/core/generate/snowflake/index';
import { generateMandala, MANDALA_PRESETS } from './src/core/generate/mandala/index';
import type { Graph } from './src/core/graph/index';
import type { ParamSet } from './src/core/params/index';

const out = process.argv[2];
const only = process.argv[3];
mkdirSync(out, { recursive: true });
const root = '../';
type Case = { name: string; graph: Graph; params: ParamSet };
const cases: (() => Case)[] = [];
const cro = (name: string, path: string) => cases.push(() => {
  const r = compilePattern(readFileSync(root + path, 'utf8'));
  return { name, graph: r.pattern!.graph, params: paramsFor(r.pattern!) };
});
const blanket = (name: string, spec: BlanketSpec) => cases.push(() => {
  const d = designBlanket(spec, undefined, { fullLimit: 0 });
  return { name, graph: d.swatch!.graph, params: d.params };
});
cro('simple_doily', 'spec/fixtures/simple_doily.cro');
cro('spiderweb-10', 'data/corpus/spiderweb-doily-10.cro');
cro('star-16', 'data/corpus/vintage-beeton-doyley-star-16.cro');
cro('irish-16', 'data/corpus/vintage-priscilla-irish-doily-16.cro');
blanket('rect-moss-border', { ...DEFAULT_SPEC, size: { widthCm: 40, heightCm: 30 } });
blanket('ripple-border', { ...DEFAULT_SPEC, size: { widthCm: 50, heightCm: 30 }, body: { pattern: 'ripple' }, border: { ...DEFAULT_SPEC.border, layers: [{ kind: 'sc', color: 'E' }] } });
blanket('ripple-noborder', { ...DEFAULT_SPEC, size: { widthCm: 50, heightCm: 30 }, body: { pattern: 'ripple' }, border: { ...DEFAULT_SPEC.border, enabled: false } });
const round = (style: string, tex: string[]): BlanketSpec => ({ ...DEFAULT_SPEC, construction: 'round', size: { widthCm: 50, heightCm: 70 }, round: { style: style as never, textures: tex as never, corner: 'auto' } });
cases.push(() => {
  const d = designBlanket(round('circle-to-square', ['dc']), undefined, { fullLimit: 0 });
  const text = d.text.split('\n').filter((l) => !/^Rnd (1[3-9]|2\d)/.test(l)).join('\n');
  const r = compilePattern(text);
  return { name: 'circle-to-square', graph: r.pattern!.graph, params: d.params };
});
blanket('rect-round', round('rect-round', ['sc']));
blanket('granny-square', round('granny-square', ['granny']));
cro('granny-3x3-jayg', 'data/corpus/projects/granny-blanket-3x3-jayg.cro');
cro('honeycomb', 'data/corpus/projects/hexagon-honeycomb-cushion.cro');
cases.push(() => {
  const P = paramSetById('thread-10_1.5mm')!;
  const base = SNOWFLAKE_PRESETS.find((p) => p.id === 'trefoil')!.spec;
  const r = generateSnowflake({ ...base, points: 5 }, P);
  return { name: 'snowflake-5-valley', graph: r.pattern!.graph, params: P };
});
cases.push(() => {
  const P = paramSetById('thread-10_1.5mm')!;
  const base = SNOWFLAKE_PRESETS.find((p) => p.id === 'fern')!.spec;
  const r = generateSnowflake(base, P);
  return { name: 'snowflake-fern', graph: r.pattern!.graph, params: P };
});
cases.push(() => {
  const P = paramSetById('thread-10_1.5mm')!;
  const base = SNOWFLAKE_PRESETS.find((p) => p.id === 'trefoil')!.spec;
  const r = generateSnowflake(base, P);
  return { name: 'snowflake-6-trefoil', graph: r.pattern!.graph, params: P };
});
cro('sc_sphere', 'spec/fixtures/sc_sphere.cro');
cases.push(() => {
  const pr = MANDALA_PRESETS[0];
  const P = paramSetById(pr.paramsId)!;
  const r = generateMandala(pr.spec, P);
  return { name: 'mandala-' + pr.id, graph: r.pattern!.graph, params: P };
});

const names: string[] = [];
for (const mk of cases) {
  let c: Case;
  try { c = mk(); } catch (e) { console.error('fail', e); continue; }
  if (only && !c.name.includes(only)) continue;
  const t0 = performance.now();
  const L = layoutChart(c.graph, c.params);
  const ms = performance.now() - t0;
  const svg = L.project ? assemblyToSvg(L, { legend: false, title: c.name }) : chartToSvg(L, { legend: false, title: c.name });
  writeFileSync(`${out}/${c.name}.svg`, svg);
  names.push(c.name);
  console.log(c.name, c.graph.nodes.length, 'nodes', ms.toFixed(1), 'ms');
}
writeFileSync(`${out}/index.json`, JSON.stringify(names));
