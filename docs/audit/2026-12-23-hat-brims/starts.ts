// Does a brim's shape depend on where the solve starts, on the band's stretch, or on the fold at the front loops? tsx starts.ts [part of a name]
import { brimOf, f, grid, hatOf, simConfig, surprises } from './lib';
import { Brim } from '../../../app/src/core/sim/brim';
import { axisOf } from '../../../app/src/core/sim/closedSurface';
import { formOf } from '../../../app/src/core/sim/formStart';
import { setupStuffing } from '../../../app/src/core/sim/stuff';
import { BEND_WALE } from '../../../app/src/core/sim/network';
const pick = process.argv[2] ?? 'preemie,toddler';
for (const [n, d] of [...grid(), ...surprises()].filter(([n]) => pick.split(',').some((p) => n.includes(p)))) {
  const h = hatOf(n, d), b = h.brim!, net = h.net, j = setupStuffing(net, simConfig, { stretch: 0.03, brim: b }); j.run(Infinity);
  const X0 = j.positions(), s = j.surfaces[0], band = s.rounds[s.rounds.length - 1], up = axisOf(s, X0), F = formOf(net, simConfig)!, R = net.particleRound;
  const nr = F.R.length - b, wide = brimOf(h, X0, up)[0].r - F.R[b - 1], hs = net.height[band[3]], res: { t: string; E: number; z: number; r: number }[] = [];
  const go = (t: string, at?: (k: number) => [number, number], w = net) => { const X = Float64Array.from(X0), B = new Brim(w, X, F, b, band, up, at && Array.from({ length: nr }, (_, k) => at(k)).flat()); B.run(); const g = brimOf(h, X, up), e = g.length - 1; res.push({ t: t + (B.converged ? '' : ' NOT SETTLED'), E: B.energy, z: g[e].z, r: g[e].r }); };
  const r = (k: number) => F.R[b + k] + wide, z = (k: number) => F.Z[b + k] - F.Z[b - 1], zE = z(nr - 1);
  go('as the app'); go('staircase of the counts', (k) => [r(k), z(k)]); go('flat', (k) => [r(k), 0.01 * k]); go('straight down', (k) => [F.R[b - 1] + wide, (k + 1) * hs]); go('shaken 4 mm', (k) => [r(k) + 3 * Math.sin(3.1 * k), z(k) + 4 * Math.sin(7.3 * k)]); go('turned up', (k) => [r(k), (-(k + 1) * zE) / nr]);
  const hinge = { ...net, k: Float64Array.from(net.k) } as typeof net; for (let q = 0; q < net.m; q++) if (net.kind[q] === BEND_WALE && Math.min(R[net.I[q]], R[net.J[q]]) < b - 1 && Math.max(R[net.I[q]], R[net.J[q]]) >= b) hinge.k[q] = 0;
  go('free fold at the front loops', undefined, hinge);
  console.log(n.padEnd(34) + res.map((q) => `${q.t}: ${f(q.r / 5)} cm, ${f(q.z)} mm, E ${f(q.E, 2)}`).join(' | '));
}
