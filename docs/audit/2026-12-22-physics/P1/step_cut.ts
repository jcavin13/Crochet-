// Which springs hold a doily off centre? Weaken groups of yarn steps to nothing (k x 1e-6), block again, and see whether the
// middle comes back:  step_cut.ts <file.cro,...> <mode;mode...>
//   mode 0: nothing cut; A: the course and course-bend springs from one round to the next; B: the same inside a round, after a
//   slip stitch; AB: both; A:7,8 only the steps into rounds 7 and 8. Prints each round's distance from the last round's middle, mm.
import { file, paramsFor, buildNetwork } from './lib';
import { blockFlat } from '../../../../app/src/core/sim/index';
const [files, modes] = process.argv.slice(2);
for (const p of files.split(',')) for (const mode of modes.split(';')) {
  const pat = file(p), net: any = buildNetwork(pat, paramsFor(pat)), g = net.graph, N = g.nodes, n = net.nNodes;
  const [m, arg] = mode.split(':'), only = arg ? arg.split(',').map(Number) : null;
  let cut = 0;
  for (let e = 0; e < net.m; e++) {
    const a = Math.min(net.I[e], net.J[e]), b = Math.max(net.I[e], net.J[e]);
    if (b >= n || (net.kind[e] !== 0 && net.kind[e] !== 3) || (only && !only.includes(N[b].round + 1))) continue;
    const cross = N[a].round !== N[b].round;
    let sl = false; for (let q = a; q < b; q++) if (N[q].type === 'slst') sl = true;
    if ((m.includes('A') && cross) || (m.includes('B') && !cross && sl)) { net.k[e] *= 1e-6; cut++; }
  }
  const b: any = blockFlat(net), X = b.positions;
  const mid = (r: number) => { let x = 0, y = 0, k = 0; for (let i = 0; i < n; i++) if (N[i].round === r && !Number.isNaN(X[3 * i])) { x += X[3 * i]; y += X[3 * i + 1]; k++; } return [x / k, y / k]; };
  const c = mid(g.rounds.length - 1);
  console.log(p.split('/').pop(), mode, 'cut', cut, b.verdict, (100 * (b.needed ?? NaN)).toFixed(1) + ' %', '|', g.rounds.map((_: unknown, r: number) => { const q = mid(r); return Math.hypot(q[0] - c[0], q[1] - c[1]).toFixed(1); }).join(' '));
}
