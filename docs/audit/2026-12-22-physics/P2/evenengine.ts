// The patched solve on every round piece against the cached (unpatched) states: verdict, sizes and positions must be the same; how many are drawn evenly, and the added time.
// npx tsx evenengine.ts k/n
import { existsSync, readFileSync } from 'node:fs'; import { CACHE, sources } from './cache'; import { blockFlat, buildNetwork, paramsFor } from './lib';
const [k, m] = process.argv[2].split('/').map(Number); let z = 0;
for (const s of sources()) { const f = `${CACHE}/${s.name}.json`; if (!existsSync(f) || s.set === 'project') continue; const d = JSON.parse(readFileSync(f, 'utf8')); if (d.error || !d.X || d.kind !== 'circle' || !(d.repeats >= 2)) continue; if (z++ % m !== k - 1) continue;
  const pat = s.load(), net = buildNetwork(pat, paramsFor(pat)), t = performance.now(), b: any = blockFlat(net), ms = performance.now() - t; let off = 0; for (let i = 0; i < d.X.length; i++) if (d.X[i] !== null) off = Math.max(off, Math.abs(d.X[i] - b.positions[i]));
  console.log(JSON.stringify({ name: s.name, same: b.verdict === d.verdict && b.message === d.message && b.s === d.s && b.needed === d.needed, off, drawn: !!b.drawn, verdict: b.verdict, ms, solve: b.solves.reduce((q: number, r: any) => q + r.ms, 0) })); }
