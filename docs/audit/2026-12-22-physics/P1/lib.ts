// Shared helpers for the P1 engine audit. Run any script here with:
//   cd app && npx tsx ../docs/audit/2026-12-22-physics/P1/<script>.ts
import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { compilePattern } from '../../../../app/src/core/notation/index';
import { paramsFor, simConfig, type ParamSet } from '../../../../app/src/core/params/index';
import { buildNetwork, networkMetric, simulate, springEnergy, createSim, type Network } from '../../../../app/src/core/sim/index';
import { gather, subProblem } from '../../../../app/src/core/sim/solve';
export { paramsFor, simConfig, buildNetwork, networkMetric, simulate, createSim, springEnergy, gather, subProblem };
export type { Network, ParamSet };
export const root = fileURLToPath(new URL('../../../../', import.meta.url));
export const HEAD = 'title: t\nterms: US\nyarn: worsted-4\nhook: 5.0mm\nnotation: 2\n\n';
export function compile(text: string) {
  const c = compilePattern(text.includes('notation:') ? text : HEAD + text);
  if (!c.pattern) throw new Error('does not compile: ' + JSON.stringify((c as any).diagnostics ?? (c as any).errors ?? c).slice(0, 600));
  return c.pattern;
}
export const file = (p: string) => compile(readFileSync(root + p, 'utf8'));
export const list = (d: string) => readdirSync(root + d).filter((f) => f.endsWith('.cro')).sort().map((f) => d + f);
/** largest gradient component of the free spring energy at X (force units: k_course x strain) */
export function residual(net: Network, X: Float64Array) {
  const m = new Uint8Array(net.nParticles); for (let p = 0; p < m.length; p++) m[p] = Number.isNaN(X[3 * p]) ? 0 : 1;
  const s = subProblem(net, m), x = gather(X, s.idx), g = new Float64Array(x.length);
  const E = springEnergy(s.springs, x, g); let q = 0; for (const v of g) q = Math.max(q, Math.abs(v));
  return { E, gmax: q, n: s.idx.length };
}
/** per round: mean distance from the axis (through the round's own centroid), centroid, mean height along `ax` */
export function rounds(net: Network, X: Float64Array, ax: number[], c0: number[]) {
  const R = net.graph.rounds.length, out: { r: number; z: number; n: number; rmin: number; rmax: number }[] = [];
  for (let r = 0; r < R; r++) {
    const ids: number[] = []; for (let i = 0; i < net.nNodes; i++) if (net.particleRound[i] === r && net.graph.nodes[i].type !== 'slst') ids.push(i);
    const c = [0, 1, 2].map((d) => ids.reduce((s, i) => s + X[3 * i + d], 0) / ids.length);
    let s = 0, lo = Infinity, hi = 0;
    for (const i of ids) { const v = [0, 1, 2].map((d) => X[3 * i + d] - c[d]); const t = v[0] * ax[0] + v[1] * ax[1] + v[2] * ax[2]; const q = Math.sqrt(Math.max(0, v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - t * t)); s += q; lo = Math.min(lo, q); hi = Math.max(hi, q); }
    out.push({ r: s / ids.length, z: [0, 1, 2].reduce((a, d) => a + (c[d] - c0[d]) * ax[d], 0), n: ids.length, rmin: lo, rmax: hi });
  }
  return out;
}
export const f = (x: number, d = 2) => (Number.isFinite(x) ? x.toFixed(d) : String(x));
/** a solid sc piece in rounds from the given counts, increases spread evenly */
export function counts(cs: number[], st = 'sc'): string {
  const L = [`Rnd 1: mr, ${cs[0]} ${st} in ring. (${cs[0]})`];
  for (let r = 1; r < cs.length; r++) {
    const a = cs[r - 1], b = cs[r]; const parts: string[] = [];
    if (b === a) { L.push(`Rnd ${r + 1}: ${st} in each st around. (${b})`); continue; }
    if (b > a) { let used = 0; for (let k = 0; k < a; k++) { const m = Math.floor(((k + 1) * b) / a) - used; used += m; parts.push(m === 1 ? `${st} in next st` : `${m} ${st} in next st`); } }
    else { let got = 0; const d = a - b; let k = 0; while (k < a) { const want = Math.floor(((got + 1) * d) / b) - Math.floor((got * d) / b); if (want) { parts.push(`${st}2tog`); k += 2; } else { parts.push(`${st} in next st`); k++; } got++; } }
    L.push(`Rnd ${r + 1}: ${parts.join(', ')}. (${b})`);
  }
  return L.join('\n') + '\n';
}
