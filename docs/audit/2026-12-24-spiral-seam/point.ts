// How far the first stitch of round 1 stands off its neighbours, and the size, light and firm. tsx point.ts
import { look } from './gap';
for (const n of ['hat', 'sphere', 'pear', 'egg', 'cone', 'headbody', 'bowl']) for (const e of n === 'hat' ? [0.03] : [0.03, 0.08]) {
  const { s, at, D, j } = look(n, e), one = [...s.rounds[0]].sort((a, b) => a - b), z = one.map((i) => at(i).z), up = Math.sign(at(s.rounds.at(-1)![0]).z - z[0]) || 1, rest = z.slice(1).reduce((a, b) => a + b, 0) / (z.length - 1);
  let gap = 0, side = 0, k = 0; for (let r = 2; r + 2 < s.rounds.length; r++) { const o = [...s.rounds[r]].sort((a, b) => a - b), q = [...s.rounds[r + 1]].sort((a, b) => a - b); gap += D(o.at(-1)!, q[0]); side += D(o[2], o[3]); k++; }
  const R = j.report(); console.log(`${n.padEnd(9)} ${e}: ${R.width.toFixed(1)} x ${R.height.toFixed(1)} mm; first stitch ${(up * (rest - z[0])).toFixed(1)} mm below the others of round 1; step across the seam ${(gap / k).toFixed(1)}, elsewhere ${(side / k).toFixed(1)} mm; crossings ${R.crossings}, settled ${j.converged()}`);
}
