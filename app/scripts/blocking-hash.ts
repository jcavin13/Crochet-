/**
 * npx tsx scripts/blocking-hash.ts [names…]
 *
 * Bitwise fingerprint of the blocked solve and the free grower (docs/blocking_solver_convergence_2026-12-10.md
 * §5): for each fixture or blocking reference named (default: a small set), the blocked verdict,
 * every solve's iterations and a hash of the exact bits of the shown positions; and for the free
 * simulation of a few fixtures, the hash of its positions. A change meant to make the solver cheaper
 * without changing its result must leave every line identical.
 */
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { blockFlat, buildNetwork, simulate } from '../src/core/sim/index';
import { paramsFor } from '../src/core/params/index';
import type { Pattern } from '../src/core/graph/types';

const root = fileURLToPath(new URL('../../', import.meta.url));
const find = (n: string) => [`spec/fixtures/${n}.graph.json`, `spec/fixtures/extra/${n}.graph.json`, `spec/fixtures/extra/blocking/${n}.graph.json`].map((p) => root + p).find(existsSync);
const hash = (a: Float64Array | Float32Array) => createHash('sha256').update(Buffer.from(a.buffer, a.byteOffset, a.byteLength)).digest('hex').slice(0, 16);
const names = process.argv.slice(2).length ? process.argv.slice(2) : ['flat_sc_circle', 'hyperbolic_plane', 'simple_doily', 'vintage_rosette_8', 'vintage_star_16', 'vintage_petal_rosette_6', 'vintage_kerzman_8'];
for (const n of names) {
  const p = find(n);
  if (!p) { console.log(`${n}: no graph`); continue; }
  const pat = JSON.parse(readFileSync(p, 'utf8')) as Pattern;
  const net = buildNetwork(pat, paramsFor(pat));
  const b = blockFlat(net);
  console.log(`${n} blocked: ${b.verdict} needed ${b.needed} iters ${b.solves.map((s) => s.iters).join(',')} positions ${hash(b.positions)}`);
}
for (const n of ['flat_sc_circle', 'sc_cone', 'hyperbolic_plane']) {
  const pat = JSON.parse(readFileSync(find(n)!, 'utf8')) as Pattern;
  const r = simulate(pat, paramsFor(pat));
  console.log(`${n} free: positions ${hash(r.positions)}`);
}
