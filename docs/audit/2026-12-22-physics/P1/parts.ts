// Projects and amigurumi with parts (skirts, brims): which start they get. parts.ts
import { compile, file, paramsFor, buildNetwork, createSim, networkMetric, residual, simConfig, root } from './lib';
import { startFor } from '../../../../app/src/core/sim/index';
import { revolve, presetProfile } from '../../../../app/src/core/amigurumi/index';
import { readdirSync } from 'node:fs';
const P = paramsFor(compile('Rnd 1: mr, 6 sc in ring. (6)\n'));
const part = (id: string, flareDeg: number, t: number) => compile(revolve({ profile: presetProfile(id as any), params: P, loops: [{ at: { t }, loop: 'blo', use: 'ridge', for: 'skirt', part: { flareDeg, lengthMm: 30, down: true, edge: 'none' } }] as any }).text);
const all: [string, any][] = [['cylinder + skirt', part('cylinder', 30, 0.6)], ['cylinder + brim', part('cylinder', 90, 0.6)], ['head and body + skirt', part('headbody', 30, 0.4)], ['mushroom + skirt', part('mushroom', 0, 0.5)]];
for (const d of ['spec/fixtures/extra/projects/', 'data/corpus/projects/']) for (const f of readdirSync(root + d)) if (f.endsWith('.cro')) all.push([f, file(d + f)]);
for (const [n, pat] of all) { const par = paramsFor(pat), net = buildNetwork(pat, par); const s = startFor(net, simConfig); if (/skirt|brim/.test(n)) { const X = [undefined, 'form'].map((start: any) => { const h = createSim(pat, par, { network: net, start }); while (!h.step(100).done); return Float64Array.from(h.positions); }); const E = X.map((x) => residual(net, x).E); console.log(n, net.nNodes, 'project', !!net.project, 'start', s?.kind ?? 'today', 'E', E.map((e) => e.toFixed(4)).join(' '), 'same', X[0].every((v, i) => v === X[1][i]), 'W', networkMetric(net, X[0]).W.toFixed(3)); } else console.log(n, net.nNodes, 'start', s?.kind ?? 'today'); }
