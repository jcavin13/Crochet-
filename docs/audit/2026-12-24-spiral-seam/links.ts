// Rest lengths of the links across the seam of a spiral, against the same links in the middle of the round. tsx links.ts
import { look } from './gap';
const KIND = ['course', 'wale', 'shear', 'bend course', 'bend wale'];
for (const n of ['hat', 'sphere']) {
  const { w, s } = look(n), by = new Map<string, number[]>();
  for (let r = 4; r + 1 < s.rounds.length - 1; r++) {
    const o = [...s.rounds[r]].sort((a, b) => a - b), q = [...s.rounds[r + 1]].sort((a, b) => a - b), e = o.at(-1)!, f = q[0];
    for (let m = 0; m < w.m; m++) { const [a, b] = [w.I[m], w.J[m]]; const near = (x: number) => x >= e - 1 && x <= f + 1; if (near(a) && near(b)) { const k = `${KIND[w.kind[m]]} ${a - e} to ${b - e}`; by.set(k, [...(by.get(k) ?? []), w.L[m] * (w.slack[m] ? -1 : 1)]); } }
    const c = o[o.length >> 1]; for (let m = 0; m < w.m; m++) if (w.I[m] === c && (w.J[m] === c + 1 || w.J[m] === c + 2)) { const k = `middle: ${KIND[w.kind[m]]} 0 to ${w.J[m] - c}`; by.set(k, [...(by.get(k) ?? []), w.L[m]]); }
  }
  console.log(n); for (const [k, v] of [...by].sort()) console.log(`  ${k}: ${Math.min(...v).toFixed(1)} to ${Math.max(...v).toFixed(1)} mm (${v.length})`);
}
