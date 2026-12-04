import { readFileSync } from 'node:fs';
import { compilePattern } from '../src/core/notation/index';
import { buildNetwork } from '../src/core/sim/index';
import { paramsFor, simConfig } from '../src/core/params/index';
import { Lbfgs, springEnergy, type SpringSet } from '../src/core/sim/lbfgs';
import { pinTargets, referenceEmbedding, selectPins } from '../src/core/sim/embedding';
import { courseCrossings, roundStrains, ringRounds } from '../src/core/sim/blockflat';
const root = new URL('../../', import.meta.url).pathname; (globalThis as any).FANBUMP = 1;
const [f, mode] = process.argv[2].split('@');
const path = f.includes('/') ? root + f : root + 'data/corpus/' + f + '.cro';
const pat = path.endsWith('.cro') ? compilePattern(readFileSync(path, 'utf8')).pattern! : JSON.parse(readFileSync(path, 'utf8'));
const net = buildNetwork(pat, paramsFor(pat), simConfig);
const emb = referenceEmbedding(net, undefined, simConfig);
const N = net.nParticles;
const inc = new Uint8Array(N); for (let p = 0; p < N; p++) inc[p] = Number.isNaN(emb.P[2 * p]) ? 0 : 1;
const pins = selectPins(net, emb, (mode as any) ?? 'auto', simConfig);
const T = pinTargets(pins, emb.P, emb.centre); const c = emb.centre;
const pinned = new Uint8Array(N); for (const i of pins.nodes) pinned[i] = 1;
const sel: number[] = []; for (let q = 0; q < net.m; q++) if (inc[net.I[q]] && inc[net.J[q]]) sel.push(q);
const springs: SpringSet = { n: N, m: sel.length, I: Int32Array.from(sel, (q) => net.I[q]), J: Int32Array.from(sel, (q) => net.J[q]), L: Float64Array.from(sel, (q) => net.L[q]), kL: Float64Array.from(sel, (q) => net.k[q] / net.L[q]), slack: Uint8Array.from(sel, (q) => net.slack[q]) };
const free: number[] = []; for (let p = 0; p < N; p++) if (inc[p] && !pinned[p]) free.push(p);
const skip = ringRounds(net);
let prev: Float64Array | null = null, prevS = 1;
const ss = (process.argv[3] ?? '0.85,0.9,0.95,1,1.05,1.1,1.2').split(',').map(Number);
for (const s of ss) {
  const base = new Float64Array(2 * N);
  for (let p = 0; p < N; p++) if (inc[p]) { const src = prev ?? emb.P; const fct = prev ? s / prevS : s; base[2*p] = c[0] + (src[2*p]-c[0])*fct; base[2*p+1] = c[1] + (src[2*p+1]-c[1])*fct; }
  pins.nodes.forEach((i, k) => { base[2*i] = c[0] + (T[2*k]-c[0])*s; base[2*i+1] = c[1] + (T[2*k+1]-c[1])*s; });
  const Y3 = new Float64Array(3*N), G3 = new Float64Array(3*N);
  const fg = (x: Float64Array, g: Float64Array) => { for (let p = 0; p < N; p++) { Y3[3*p] = base[2*p]; Y3[3*p+1] = base[2*p+1]; Y3[3*p+2] = 0; } free.forEach((p, q) => { Y3[3*p] = x[2*q]; Y3[3*p+1] = x[2*q+1]; }); const E = springEnergy(springs, Y3, G3); free.forEach((p, q) => { g[2*q] = G3[3*p]; g[2*q+1] = G3[3*p+1]; }); return E; };
  const x0 = new Float64Array(2*free.length); free.forEach((p, q) => { x0[2*q] = base[2*p]; x0[2*q+1] = base[2*p+1]; });
  const opt = new Lbfgs(fg, x0, { gtol: 1e-5, maxIter: 20000 }); opt.run();
  const Y = Float64Array.from(base); free.forEach((p, q) => { Y[2*p] = opt.x[2*q]; Y[2*p+1] = opt.x[2*q+1]; });
  const g = new Float64Array(2*free.length); const E = fg(opt.x, g);
  // radial pin force: dE/ds = sum over pins G·(T-c)
  let F = 0; pins.nodes.forEach((i, k) => { F += G3[3*i]*(T[2*k]-c[0]) + G3[3*i+1]*(T[2*k+1]-c[1]); });
  const rs = roundStrains(net, Y, inc); let comp = 0, st = 0, cr = '', sr = '';
  for (const [r, v] of rs) { if (skip.has(r) || v.course === null) continue; if (-v.course > comp) { comp = -v.course; cr = net.graph.rounds[r].label; } if (v.course > st) { st = v.course; sr = net.graph.rounds[r].label; } }
  let cx = 0; for (const [, [k, m]] of courseCrossings(net, Y, inc)) if (m) cx = Math.max(cx, k/m);
  console.log(`s ${s.toFixed(3)} E ${E.toExponential(3)} dE/ds ${F.toExponential(3)} comp ${(comp*100).toFixed(1)}% ${cr} stretch ${(st*100).toFixed(1)}% ${sr} cross ${(cx*100).toFixed(1)}% it ${opt.iter}`);
  prev = Y; prevS = s;
}
