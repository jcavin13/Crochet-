// (c): resting height against the weight, loaded slowly (each weight starts from the state at the weight before), both ways up,
// and unloaded again from the present weight. Then the same with the present bend springs made stiffer (a trial, nothing is changed).
import { PIECES, load, freeState, stand, rest, buildNetwork, paramsFor, cfg } from './lib';
const W = [0.001, 0.003, 0.01, 0.03, 0.05, 0.1, 0.2, 0.3, 0.5, 1];
const cell = (r: any) => `${r.h.toFixed(0)}${r.ok === 'converged' ? '' : '!'}`.padStart(6);
console.log('weight x'.padEnd(34) + W.map((w) => String(w).padStart(6)).join('') + '   height mm at each weight');
for (const [name, src] of PIECES.filter((p) => !process.argv[2] || p[0].includes(process.argv[2]))) {
  const p = load(src), F = freeState(p);
  for (const [k, up] of [['opening up', 1], ['opening down', -1]] as [string, 1 | -1][]) {
    let X = stand(F.net, F.X, F.m.axis, up); const row: string[] = []; for (const w of W) { const r = rest(F.net, X, w, { gtol: Math.min(1e-5, 5e-3 * w * 0.002 * 10) }); X = r.X; row.push(cell(r)); }
    console.log(`${name}, ${k}`.padEnd(34) + row.join(''));
    const back: string[] = []; for (const w of [...W].reverse()) { const r = rest(F.net, X, w, { gtol: Math.min(1e-5, 1e-4 * w) }); X = r.X; back.unshift(cell(r)); } console.log('   unloaded again'.padEnd(34) + back.join(''));
  }
  if (process.argv[3]) for (const b of [4, 20]) { const net = buildNetwork(p, paramsFor(p), { ...cfg, k_bend: cfg.k_bend * b }); let X = stand(net, F.X, F.m.axis, 1); const row: string[] = []; for (const w of W) { const r = rest(net, X, w); X = r.X; row.push(cell(r)); } console.log(`   bend springs x${b}, opening up`.padEnd(34) + row.join('')); }
}
