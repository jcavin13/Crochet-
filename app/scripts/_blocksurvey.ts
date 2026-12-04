import { readdirSync, readFileSync } from 'node:fs';
import { compilePattern } from '../src/core/notation/index';
import { blockFlat, buildNetwork, referenceUsable } from '../src/core/sim/index';
import { paramsFor, simConfig } from '../src/core/params/index';
const root = new URL('../../', import.meta.url).pathname;
const only = process.argv[2]; (globalThis as any).FANBUMP = !!process.env.BUMP; (globalThis as any).NORAY = !!process.env.NORAY;
const files: string[] = [];
for (const f of readdirSync(root + 'data/corpus').sort()) if (f.endsWith('.cro')) files.push('data/corpus/' + f);
for (const f of readdirSync(root + 'data/corpus/projects').sort()) if (f.endsWith('.cro')) files.push('data/corpus/projects/' + f);
for (const n of ['hyperbolic_plane', 'sc_cone', 'sc_sphere', 'simple_doily', 'chain_space_motif', 'flat_sc_circle', 'flat_dc_circle']) files.push(`spec/fixtures/${n}.graph.json`);
for (const f of files) {
  if (only && !f.includes(only)) continue;
  const pat = f.endsWith('.cro') ? compilePattern(readFileSync(root + f, 'utf8')).pattern : JSON.parse(readFileSync(root + f, 'utf8'));
  if (!pat) { console.log(f, 'no compile'); continue; }
  const net = buildNetwork(pat, paramsFor(pat), simConfig);
  let k = 0; if (net.project) for (let i = 0; i < net.nNodes; i++) if (net.project.hasQ[i] || net.outline?.has[i]) k++;
  const usable = referenceUsable(net);
  const t0 = Date.now();
  const b = blockFlat(net, { config: process.env.SMIN ? { ...simConfig, blocking: { ...(simConfig as any).blocking, s_min: +process.env.SMIN } } as any : simConfig });
  let cx = 0, cr = '';
  for (const [r, [a, m]] of b.crossings) if (m && a / m > cx) { cx = a / m; cr = net.graph.rounds[r].label; }
  const name = f.split('/').pop()!.replace(/\.(cro|graph\.json)$/, '');
  console.log(`${name.padEnd(40)} ${b.verdict.padEnd(20)} need ${(b.needed*100).toFixed(0).padStart(3)}% s ${b.s === null ? ' -- ' : b.s.toFixed(3)} pins ${String(b.pins.length).padStart(3)} rep ${b.repeats} val ${b.valleys?1:0} cross ${(cx*100).toFixed(1)}% ${cr} ${net.project ? `proj ref ${(k/net.nNodes*100).toFixed(0)}% usable ${usable}` : ''} ${Date.now()-t0}ms`);
}
