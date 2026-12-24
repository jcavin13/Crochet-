// Which patterns of the library and the fixtures the "On a ball" view would take, and why the others are not taken. tsx library.ts
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { compilePattern } from '../../../app/src/core/notation';
import { paramsFor, simConfig } from '../../../app/src/core/params';
import { buildNetwork } from '../../../app/src/core/sim/network';
import { ballOf } from '../../../app/src/core/sim/onBall';
const root = `${__dirname}/../../..`, walk = (d: string): string[] => readdirSync(d).flatMap((n) => { const p = `${d}/${n}`; return statSync(p).isDirectory() ? walk(p) : p.endsWith('.cro') ? [p] : []; });
const why: Record<string, number> = {}, yes: string[] = [], near: [number, string][] = [], took: [number, string, number][] = [];
const files = ['data/presets', 'data/corpus', 'spec/fixtures'].flatMap((d) => walk(`${root}/${d}`));
for (const f of files) {
  let p; try { p = compilePattern(readFileSync(f, 'utf8')).pattern; } catch { /* a pattern with errors on purpose */ }
  if (!p || p.graph.nodes.length > 12000) { why['no pattern, or very large'] = (why['no pattern, or very large'] ?? 0) + 1; continue; }
  let net; try { net = buildNetwork(p, paramsFor(p), simConfig); } catch { why['no network'] = (why['no network'] ?? 0) + 1; continue; }
  const t = performance.now(), b = ballOf(net), name = f.slice(root.length + 1); took.push([performance.now() - t, name, p.graph.nodes.length]);
  if (b.ok) yes.push(`${name} (${b.ball.kind}, ${p.graph.nodes.length} stitches)`); else { why[b.reason] = (why[b.reason] ?? 0) + 1; if (b.open !== undefined) near.push([b.open, name]); }
}
console.log(`${files.length} patterns; taken: ${yes.length}\n${yes.join('\n')}\nnot taken: ${JSON.stringify(why)}`);
near.sort((a, b) => a[0] - b[0]);
console.log('lace in one piece, last round against a flat circle at its distance, the smallest first:'); for (const [v, n] of near.slice(0, 14)) console.log('  ', v.toFixed(2), n);
took.sort((a, b) => b[0] - a[0]);
console.log('asking takes at most:'); for (const [v, n, k] of took.slice(0, 5)) console.log(`   ${v.toFixed(0)} ms ${n} (${k} stitches)`);
