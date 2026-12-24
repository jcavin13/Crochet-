// The seam of a spiral, where one round ends and the next begins, against the rest of the fabric. tsx gap.ts
import { readFileSync } from 'node:fs';
import { compilePattern } from '../../../app/src/core/notation';
import { paramsFor, simConfig } from '../../../app/src/core/params';
import { buildNetwork } from '../../../app/src/core/sim/network';
import { setupStuffing } from '../../../app/src/core/sim/stuff';
import { hatStyle, planHat } from '../../../app/src/core/hat';
export const text = (n: string) => (n === 'hat' ? planHat({ ...hatStyle('beanie').design, stitch: 'sc', stripes: [], colors: [{ key: 'A', name: 'Moss', hex: '#5f7a45' }] }).text : readFileSync(new URL(`../../../data/presets/amigurumi/${n}.cro`, import.meta.url), 'utf8'));
export function look(n: string, stretch = 0.03) {
  const pat = compilePattern(text(n)).pattern!, w = buildNetwork(pat, paramsFor(pat)), j = setupStuffing(w, simConfig, { stretch, sewn: true }); j.run(Infinity);
  const X = j.positions(), s = j.surfaces[0], ax = j.report().axis, all = s.rounds.flat(), c = [0, 1, 2].map((d) => all.reduce((t, i) => t + X[3 * i + d], 0) / all.length);
  const at = (i: number) => { const v = [0, 1, 2].map((d) => X[3 * i + d] - c[d]), z = v[0] * ax[0] + v[1] * ax[1] + v[2] * ax[2]; return { r: Math.sqrt(Math.max(0, v[0] ** 2 + v[1] ** 2 + v[2] ** 2 - z * z)), z }; };
  const D = (a: number, b: number) => Math.hypot(X[3 * a] - X[3 * b], X[3 * a + 1] - X[3 * b + 1], X[3 * a + 2] - X[3 * b + 2]);
  return { w, X, s, at, D, j };
}
if (process.argv[1]?.endsWith('gap.ts')) for (const n of ['hat', 'sphere', 'pear']) {
  const { w, s, at, D } = look(n), f = (x: number) => x.toFixed(1);
  console.log(`${n}: spiral ${s.spiral.filter(Boolean).length} of ${s.rounds.length} rounds`);
  s.rounds.forEach((ids, r) => {
    if (r % Math.ceil(s.rounds.length / 8) || r + 1 >= s.rounds.length) return;
    const o = [...ids].sort((a, b) => a - b), a = o[0], e = o[o.length - 1], nx = [...s.rounds[r + 1]].sort((p, q) => p - q)[0], side = o.slice(1).map((i, k) => D(o[k], i)), mid = side.reduce((x, y) => x + y, 0) / side.length;
    const spring = (p: number, q: number) => { for (let m = 0; m < w.m; m++) if ((w.I[m] === Math.min(p, q)) && w.J[m] === Math.max(p, q)) return `${w.kind[m]}:${f(w.L[m])}`; return '-'; };
    console.log(`  round ${r + 1} (${o.length}): side by side ${f(mid)}; last to own first ${f(D(e, a))} [${spring(e, a)}]; last to next first ${f(D(e, nx))} [${spring(e, nx)}]; radius first ${f(at(a).r)}, middle ${f(at(o[o.length >> 1]).r)}, last ${f(at(e).r)}; height first ${f(at(a).z)}, middle ${f(at(o[o.length >> 1]).z)}, last ${f(at(e).z)}, next first ${f(at(nx).z)}`);
  });
}
