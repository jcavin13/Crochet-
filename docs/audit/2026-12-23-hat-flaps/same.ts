// Exact positions of everything the filled-out view drew before flaps: amigurumi presets, the test pieces of the stuffing audits, and hats of every
// style (brims hung as the Hats page asks). Run in a copy of the code before the change (put) and here (cmp). Also lists every pattern of
// the library whose picture changes, because it has a part in rows on an open edge. tsx same.ts put|cmp <file.json>
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { all, buildNetwork, compile, FRILL, paramsFor, simConfig, SKIRTS } from '../2026-12-23-stuffing-2/lib';
import { OVALS } from '../2026-12-23-stuffing-2/ovals';
import { closedParts, setupStuffing } from '../../../app/src/core/sim/stuff';
import { brimRound, HAT_STYLES, planHat } from '../../../app/src/core/hat';
import { compilePattern } from '../../../app/src/core/notation';
const [how, file] = process.argv.slice(2), root = `${__dirname}/../../..`, dir = `${root}/data/presets/amigurumi`, out: Record<string, string> = {};
const go = (name: string, net: ReturnType<typeof buildNetwork>, brim?: number) => { for (const stretch of [0.03, 0.08]) { if (!closedParts(net, true, simConfig, brim).ok) { out[name] = 'does not close'; return; } const j = setupStuffing(net, simConfig, { stretch, sewn: true, brim }); j.run(Infinity); out[`${name} ${stretch}`] = createHash('sha256').update(new Uint8Array(j.positions().buffer)).digest('hex').slice(0, 16); } };
for (const f of readdirSync(dir).filter((n) => n.endsWith('.cro')).sort()) { const p = compile(readFileSync(`${dir}/${f}`, 'utf8')); go(`preset ${f}`, buildNetwork(p, paramsFor(p))); }
for (const p of [...all(), ...SKIRTS, FRILL, ...OVALS]) { const q = compile(p.text); go(p.name, buildNetwork(q, paramsFor(q))); }
for (const s of HAT_STYLES) { const p = planHat({ ...s.design, size: 'toddler' }); go(`hat ${s.id}`, buildNetwork(compile(p.text), p.params), brimRound(p)); }
if (how === 'put') writeFileSync(file, JSON.stringify(out));
else {
  const old = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>, names = Object.keys(old), other = names.filter((n) => old[n] !== out[n]);
  console.log(`${names.length} states compared, ${names.length - other.length} identical to the last bit${other.length ? `, different: ${other.join(', ')}` : ''}`);
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { flapPart } = require('../../../app/src/core/sim/flap') as typeof import('../../../app/src/core/sim/flap');
  const walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = `${d}/${n}`; return statSync(p).isDirectory() ? walk(p) : p.endsWith('.cro') ? [p] : []; });
  const files = ['data/presets', 'data/corpus', 'spec/fixtures'].flatMap((d) => walk(`${root}/${d}`)), hit: string[] = [];
  let projects = 0;
  for (const f of files) { let p; try { p = compilePattern(readFileSync(f, 'utf8')).pattern; } catch { continue; } if (!p?.graph.pieces?.some((q) => q.worksInto?.length)) continue; projects++; const net = buildNetwork(p, paramsFor(p)); for (const q of p.graph.pieces!) if (flapPart(net, q.id)) hit.push(`${f.slice(root.length + 1)}: ${q.name}`); }
  console.log(`${files.length} patterns in the library and the fixtures, ${projects} with a piece worked into another; with a flap: ${hit.join(', ') || 'none'}`);
}
