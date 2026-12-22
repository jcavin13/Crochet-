// B9 remedy, measured on the cached blocked states: evenness, energy, readings and time of the drawn state against the solved one.
// P2_CACHE=<dir> npx tsx evenall.ts k/n [svgdir name...]   (needs evenrepeats.patch and its __p2 hook)
import { existsSync, readFileSync, mkdirSync } from 'node:fs';
import { CACHE, sources } from './cache'; import { buildNetwork, paramsFor, svg } from './lib';
import { setupFlatBlock } from '../../../../app/src/core/sim/blockflat';
import { countsAsStitch, travelNodes } from '../../../../app/src/core/sim/index';
import { evenRepeats, findTurns } from '../../../../app/src/core/sim/evenrepeats';
const [k, m] = process.argv[2].split('/').map(Number), dir = process.argv[3], only = process.argv.slice(4); if (dir) mkdirSync(dir, { recursive: true });
const q = (v: number[], p: number) => { const s = [...v].sort((a, b) => a - b); return s.length ? s[Math.min(s.length - 1, Math.floor(p * s.length))] : 0; };
let z = 0;
for (const s of sources()) { const f = `${CACHE}/${s.name}.json`; if (!existsSync(f) || s.set === 'project' || (only.length && !only.includes(s.name))) continue; const d = JSON.parse(readFileSync(f, 'utf8')); if (d.error || !d.X || d.kind !== 'circle' || !(d.repeats >= 2)) continue; if (z++ % m !== k - 1) continue;
  const pat = s.load(), net = buildNetwork(pat, paramsFor(pat)); if (net.nNodes !== d.nodes) { console.log('#', s.name, 'compiles differently now'); continue; }
  setupFlatBlock(net); const H = (globalThis as any).__p2, N = net.nParticles, g = net.graph, tr = travelNodes(g);
  const T = findTurns(net, H.emb, d.repeats); if (!T) { console.log(JSON.stringify({ name: s.name, none: 1 })); continue; }
  const Y = new Float64Array(2 * N); for (let i = 0; i < N; i++) if (H.inc[i]) { Y[2 * i] = d.X[3 * i] ?? 0; Y[2 * i + 1] = d.X[3 * i + 1] ?? 0; }
  // independent of the partner map: nearest stitch of the same round after one turn, every counting stitch
  const ev = (A: ArrayLike<number>) => { const v: number[] = [], a = 2 * Math.PI / T.n, [cx, cy] = H.c; for (const R of g.rounds) { const ids: number[] = []; for (let i = Math.max(0, R.first); i <= R.last; i++) if (H.inc[i] && countsAsStitch(g.nodes[i]) && !tr.has(i)) ids.push(i); for (const i of ids) { const x = A[2 * i] - cx, y = A[2 * i + 1] - cy, X = cx + Math.cos(a) * x - Math.sin(a) * y, Z = cy + Math.sin(a) * x + Math.cos(a) * y; let b = Infinity; for (const j of ids) b = Math.min(b, Math.hypot(A[2 * j] - X, A[2 * j + 1] - Z)); v.push(b / net.width[i]); } } return [q(v, 0.5), q(v, 0.9)]; };
  const S = d.shownS, e0 = H.energy(Y, S), t = performance.now(); H.setS(S); const r = evenRepeats(net, H.emb, H.springs, Y, H.inc, H.pinned, d.repeats, H.extra, 1e-5)!; const ms = performance.now() - t, e1 = H.energy(r.Y, S), j0 = H.judge(Y), j1 = H.judge(r.Y); let mv = 0; const w: number[] = []; for (let i = 0; i < net.nNodes; i++) if (H.inc[i]) { const u = Math.hypot(r.Y[2 * i] - Y[2 * i], r.Y[2 * i + 1] - Y[2 * i + 1]) / net.width[i]; w.push(u); mv = Math.max(mv, u); }
  console.log(JSON.stringify({ name: s.name, n: T.n, nodes: net.nNodes, lay: ev(H.emb.P), a: ev(Y), b: ev(r.Y), E0: e0.E, g0: e0.g, E1: e1.E, moved: q(w, 0.9), it: r.iters, ms, c0: j0.c[0], c1: j1.c[0], t0: j0.t[0], t1: j1.t[0], verdict: d.verdict }));
  if (dir) for (const [lab, A] of [['before', Y], ['after', r.Y]] as const) { const P3 = new Float64Array(3 * N).fill(NaN); for (let i = 0; i < N; i++) if (H.inc[i]) { P3[3 * i] = A[2 * i]; P3[3 * i + 1] = A[2 * i + 1]; P3[3 * i + 2] = 0; } svg(net, { positions: P3, pins: d.pins, embedding: H.emb } as any, `${s.name} ${lab}`, `${dir}/${s.name}_${lab}.svg`); }
}
