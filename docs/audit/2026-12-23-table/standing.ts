// Which pieces the table view now shows standing (app/src/core/sim/standing.ts), over data/ and spec/fixtures/: the switch, the way up,
// height at rest before and after, how level the foot is, and both solve times. Pieces that pass the first test and fail the second are listed too.
import { readdirSync, statSync } from 'node:fs';
import { file, compile, counts, root, buildNetwork, paramsFor, cfg, freeState, createSim } from './lib';
import { mayStand, setDown, standsFree, wayUp } from '../../../app/src/core/sim/standing';
import { formOf } from '../../../app/src/core/sim/formStart';
const all: string[] = []; const walk = (d: string) => { for (const f of readdirSync(root + d).sort()) { const p = `${d}/${f}`; if (statSync(root + p).isDirectory()) walk(p); else if (f.endsWith('.cro') && !f.startsWith('zz')) all.push(p); } };
walk('data'); walk('spec/fixtures'); let n = 0, stay = 0;
const cups: [string, any][] = ([[3, 10], [4, 10], [5, 10], [5.5, 10], [5.75, 10]] as [number, number][]).map(([k, r]) => [`sc cup ${k} per round x ${r}`, compile(counts(Array.from({ length: r }, (_, q) => Math.round(k * (q + 1)))))]);
for (const [name, get] of [...all.map((f) => [f, () => file(f)]), ...cups.map(([k, p]) => [k, () => p])] as [string, () => any][]) {
  let p: any; try { p = get(); } catch { continue; } n++;
  const net = buildNetwork(p, paramsFor(p), cfg); if (!mayStand(net)) { const F = formOf(net, cfg), r = F ? (Math.max(...F.Z) - Math.min(...F.Z)) / Math.max(...F.R) : 0; if (r >= 0.25) console.log(`stays   ${name}: own form rises ${r.toFixed(2)}, ${net.graph.spaces.filter((s: any) => s.kind === 'chsp').length} chain spaces`); stay++; continue; }
  let t = performance.now(); const F = freeState(p), tf = performance.now() - t; t = performance.now(); const s = createSim(p, paramsFor(p), { table: true }); while (!s.step(1000).done); const tt = performance.now() - t, X0 = s.positions;
  const z = (X: ArrayLike<number>) => { let a = 1e9, b = -1e9; for (let i = 0; i < net.nNodes; i++) { a = Math.min(a, X[3 * i + 2]); b = Math.max(b, X[3 * i + 2]); } return [a, b]; };
  if (!standsFree(F.m)) { stay++; console.log(`stays   ${name}: free ${F.m.class} W ${F.m.W.toFixed(3)}`); continue; }
  const way = wayUp(net, F.X, F.m.axis), Y = setDown(net, F.X, way), foot = [...Array(net.nNodes).keys()].filter((i) => net.particleRound[i] === (way > 0 ? 0 : net.graph.rounds.length - 1)).map((i) => Y[3 * i + 2]);
  console.log(`STANDS  ${name}: ${way > 0 ? 'first' : 'last'} round down, W ${F.m.W.toFixed(3)}, height ${(z(X0)[1] - z(X0)[0]).toFixed(0)} -> ${z(Y)[1].toFixed(0)} mm, class ${s.metric()!.class} -> ${F.m.class}, end round at ${Math.min(...foot).toFixed(1)}..${Math.max(...foot).toFixed(1)} mm, solve ${(tt / 1000).toFixed(2)} -> ${(tf / 1000).toFixed(2)} s`);
}
console.log(`${n} pieces, ${stay} keep the table picture`);
