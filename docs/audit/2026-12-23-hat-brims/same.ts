// Exact positions of stuffed pieces that have no brim: presets, last audit's test pieces, hats of the other styles.
// Run once in a copy of the code before the change (put) and once here (cmp). tsx same.ts put|cmp <file.json>
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { all, buildNetwork, compile, FRILL, paramsFor, simConfig, SKIRTS } from '../2026-12-23-stuffing-2/lib';
import { OVALS } from '../2026-12-23-stuffing-2/ovals';
import { closedParts, setupStuffing } from '../../../app/src/core/sim/stuff';
import { HAT_STYLES, planHat } from '../../../app/src/core/hat';
const [how, file] = process.argv.slice(2), dir = `${__dirname}/../../../data/presets/amigurumi`, out: Record<string, string> = {};
const go = (name: string, net: ReturnType<typeof buildNetwork>) => { for (const stretch of [0.03, 0.08]) { if (!closedParts(net, true).ok) { out[name] = 'does not close'; return; } const j = setupStuffing(net, simConfig, { stretch, sewn: true }); j.run(Infinity); out[`${name} ${stretch}`] = createHash('sha256').update(new Uint8Array(j.positions().buffer)).digest('hex').slice(0, 16); } };
for (const f of readdirSync(dir).filter((n) => n.endsWith('.cro')).sort()) { const p = compile(readFileSync(`${dir}/${f}`, 'utf8')); go(`preset ${f}`, buildNetwork(p, paramsFor(p))); }
for (const p of [...all(), ...SKIRTS, FRILL, ...OVALS]) { const q = compile(p.text); go(p.name, buildNetwork(q, paramsFor(q))); }
for (const s of HAT_STYLES.filter((s) => s.id !== 'bucket' && s.id !== 'sun')) { const p = planHat(s.design); go(`hat ${s.id}`, buildNetwork(compile(p.text), p.params)); }
if (how === 'put') writeFileSync(file, JSON.stringify(out));
else { const old = JSON.parse(readFileSync(file, 'utf8')) as Record<string, string>, names = Object.keys(old), other = names.filter((n) => old[n] !== out[n]); console.log(`${names.length} states compared, ${names.length - other.length} identical to the last bit${other.length ? `, different: ${other.join(', ')}` : ''}`); }
