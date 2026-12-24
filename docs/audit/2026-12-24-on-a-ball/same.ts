// Exact positions of the existing views: blocked, on a table and free for library patterns up to 700 stitches (every fourth one), and the filled-out
// pieces of the earlier audits. Run in a copy of the code before the change (put) and here (cmp). tsx same.ts put|cmp <file.json> <part 0 or 1>
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { compilePattern } from '../../../app/src/core/notation';
import { paramsFor, simConfig } from '../../../app/src/core/params';
import { buildNetwork } from '../../../app/src/core/sim/network';
import { createSim } from '../../../app/src/core/sim/sim';
import { closedParts, setupStuffing } from '../../../app/src/core/sim/stuff';
import { brimRound, HAT_STYLES, planHat } from '../../../app/src/core/hat';
const [how, file, part] = process.argv.slice(2), root = `${__dirname}/../../..`, out: Record<string, string> = {}, sum = (X: ArrayBufferView) => createHash('sha256').update(new Uint8Array(X.buffer, X.byteOffset, X.byteLength)).digest('hex').slice(0, 16);
const walk = (d: string): string[] => readdirSync(d).sort().flatMap((n) => { const p = `${d}/${n}`; return statSync(p).isDirectory() ? walk(p) : p.endsWith('.cro') ? [p] : []; });
if (part === '0') {
  walk(`${root}/data/presets`).concat(walk(`${root}/data/corpus`)).filter((_, k) => k % 4 === 0).forEach((f) => {
    const p = compilePattern(readFileSync(f, 'utf8')).pattern; if (!p || p.graph.nodes.length > 700) return;
    for (const [mode, o] of [['blocked', { blocked: true }], ['table', { table: true }], ['free', {}]] as const) { const s = createSim(p.graph, paramsFor(p), { ...o, start: 'form' }); let k = 0; while (!s.step(500).done && k++ < 40); out[`${mode} ${f.slice(root.length + 1)}`] = sum(s.positions); }
  });
} else {
  const go = (name: string, net: ReturnType<typeof buildNetwork>, brim?: number) => { for (const stretch of [0.03, 0.08]) { if (!closedParts(net, true, simConfig, brim).ok) { out[name] = 'does not close'; return; } const j = setupStuffing(net, simConfig, { stretch, sewn: true, brim }); j.run(Infinity); out[`${name} ${stretch}`] = sum(j.positions()); } };
  for (const f of walk(`${root}/data/presets/amigurumi`)) { const p = compilePattern(readFileSync(f, 'utf8')).pattern!; go(f.slice(root.length + 1), buildNetwork(p, paramsFor(p), simConfig)); }
  for (const f of walk(`${root}/docs/audit/2026-12-23-hat-flaps/patterns`)) { const p = compilePattern(readFileSync(f, 'utf8')).pattern!; go(f.slice(root.length + 1), buildNetwork(p, paramsFor(p), simConfig)); }
  for (const s of HAT_STYLES) { const p = planHat({ ...s.design, size: 'toddler' }); go(`hat ${s.id}`, buildNetwork(compilePattern(p.text).pattern!, p.params, simConfig), brimRound(p)); }
}
if (how === 'put') { writeFileSync(file, JSON.stringify(out)); console.log(Object.keys(out).length, 'states kept'); }
else { const old = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>, names = Object.keys(old), other = names.filter((n) => old[n] !== out[n]); console.log(`${names.length} states compared, ${names.length - other.length} identical to the last bit${other.length ? `, different: ${other.join(', ')}` : ''}`); }
