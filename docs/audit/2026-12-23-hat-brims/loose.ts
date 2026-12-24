// Would a brim ripple? Every brim stitch let go from the app's even shape, shaken 0.5 mm, on the app's settled hat (contact with
// the hat left out). Then with one suspected cause taken away at a time. tsx loose.ts [name,name] [picture.png]
import { asked, brimOf, f, grid, hatOf, simConfig, type Hat } from './lib';
import { hatStyle } from '../../../app/src/core/hat';
import { Brim } from '../../../app/src/core/sim/brim';
import { axisOf, closedSurface } from '../../../app/src/core/sim/closedSurface';
import { formOf } from '../../../app/src/core/sim/formStart';
import { Lbfgs, springEnergy } from '../../../app/src/core/sim/lbfgs';
import { BEND_COURSE, BEND_WALE, COURSE, WALE } from '../../../app/src/core/sim/network';
import { setupStuffing } from '../../../app/src/core/sim/stuff';
import { draw, label, png } from '../2026-12-23-stuffing-2/draw';
interface Change { name: string; /** no spring across the fold at the front loops */ fold?: boolean; bend?: number; /** bending in proportion to the angle, as strong as the springs at a right angle */ angle?: boolean; /** hung on a band as wide as its counts, not stretched by the filling */ own?: boolean }
const CHANGES: Change[] = [{ name: 'springs as they are' }, { name: 'band of its own size', own: true }, { name: 'fold at the front loops free', fold: true }, { name: 'both', own: true, fold: true }, { name: 'both, bending x 0.2', own: true, fold: true, bend: 0.2 }, { name: 'both, bending x 20', own: true, fold: true, bend: 20 }, { name: 'both, bending by the angle', own: true, fold: true, angle: true }];
/** the brim of a settled hat let go; energy, and the energy of the even shape under the same springs */
function loose(h: Hat, X0: Float64Array, c: Change) {
  const net = h.net, b = h.brim!, R = net.particleRound, moves = Uint8Array.from(R, (r, p) => (r >= b && p < net.nNodes ? 1 : 0)), sel: number[] = [], T: number[] = [], B: number[] = [];
  const near: number[][] = Array.from({ length: net.nParticles }, () => []);
  for (let q = 0; q < net.m; q++) if (net.kind[q] === COURSE || net.kind[q] === WALE) { near[net.I[q]].push(net.J[q]); near[net.J[q]].push(net.I[q]); }
  for (let q = 0; q < net.m; q++) {
    const i = net.I[q], j = net.J[q], bend = net.kind[q] === BEND_COURSE || net.kind[q] === BEND_WALE;
    if ((!moves[i] && !moves[j]) || (c.fold && net.kind[q] === BEND_WALE && Math.min(R[i], R[j]) < b - 1)) continue;
    if (!bend || !c.angle) { sel.push(q); continue; }
    const mid = near[i].find((a) => near[j].includes(a));
    if (mid !== undefined) { T.push(i, mid, j); B.push(0.0858 * net.k[q] * net.L[q]); }
  }
  const mul = (q: number) => (net.kind[q] === BEND_COURSE || net.kind[q] === BEND_WALE ? c.bend ?? 1 : 1);
  const S = { n: net.nParticles, m: sel.length, I: Int32Array.from(sel, (q) => net.I[q]), J: Int32Array.from(sel, (q) => net.J[q]), L: Float64Array.from(sel, (q) => net.L[q]), kL: Float64Array.from(sel, (q) => (net.k[q] * mul(q)) / net.L[q]), slack: Uint8Array.from(sel, (q) => net.slack[q]) };
  // B (1 − cos t) at every bend
  const E = (x: Float64Array, g: Float64Array) => {
    let e = springEnergy(S, x, g);
    for (let t = 0; t < B.length; t++) {
      const [i, j, k] = [3 * T[3 * t], 3 * T[3 * t + 1], 3 * T[3 * t + 2]], a = [0, 1, 2].map((d) => x[j + d] - x[i + d]), u = [0, 1, 2].map((d) => x[k + d] - x[j + d]), la = Math.hypot(...a) || 1e-9, lu = Math.hypot(...u) || 1e-9, co = (a[0] * u[0] + a[1] * u[1] + a[2] * u[2]) / (la * lu);
      e += B[t] * (1 - co);
      for (let d = 0; d < 3; d++) { const ga = (-B[t] * (u[d] / lu - (co * a[d]) / la)) / la, gu = (-B[t] * (a[d] / la - (co * u[d]) / lu)) / lu; g[i + d] -= ga; g[j + d] += ga - gu; g[k + d] += gu; }
    }
    for (let p = 0; p < net.nParticles; p++) if (!moves[p]) g.fill(0, 3 * p, 3 * p + 3);
    return e;
  };
  const x0 = Float64Array.from(X0, (v, i) => v + (moves[(i / 3) | 0] ? 0.5 * Math.sin(12.9898 * i + 78.233 * Math.sin(i)) : 0)), o = new Lbfgs(E, x0, { gtol: 1e-5, maxIter: 20000 }), st = o.run(Infinity);
  return { X: Float64Array.from(o.x), E: o.f, even: E(X0, new Float64Array(X0.length)), n: moves.reduce((s, v) => s + v, 0), ok: st === 'converged' };
}
const names = (process.argv[2] ?? 'bucket sc preemie,sun sc preemie,sun hdc preemie,sun dc preemie').split(','), sun = hatStyle('sun').design;
const even: [string, typeof sun][] = [['EVEN COUNTS sun dc, 48.5 cm head', { ...sun, stitch: 'dc', headCm: 48.5 }], ['EVEN COUNTS sun hdc, 40 cm head', { ...sun, stitch: 'hdc', headCm: 40 }], ['EVEN COUNTS bucket dc, 48.5 cm head', { ...hatStyle('bucket').design, stitch: 'dc', headCm: 48.5 }]];
let svg = '';
for (const [n, d] of [...grid().filter(([n]) => names.includes(n)), ...(process.argv[3] ? [] : even)]) {
  const h = hatOf(n, d), j = setupStuffing(h.net, simConfig, { stretch: 0.03, brim: h.brim }); j.run(Infinity);
  const X1 = j.positions(), s = j.surfaces[0], up1 = axisOf(s, X1), F = formOf(h.net, simConfig)!, X2 = Float64Array.from(F.X), up2 = [0, 0, 1];
  { const B = new Brim(h.net, X2, F, h.brim!, s.rounds[s.rounds.length - 1], up2); B.run(); }
  const want = asked(h.plan), e = want.length - 1;
  console.log(`${n}: stitches ${h.plan.rounds.slice(h.brim! - 1).map((r) => r.count).join(' ')}; a flat circle adds ${f(h.plan.flatRate, 2)}`);
  for (const c of process.argv[3] ? CHANGES.slice(0, 1) : CHANGES) {
    const [X, up] = c.own ? [X2, up2] : [X1, up1], L = loose(h, X, c), g = brimOf(h, L.X, up)[e], ids = h.net.graph.nodes.map((_, i) => i).filter((i) => h.net.particleRound[i] === h.net.graph.rounds.length - 1), z = ids.map((i) => up.reduce((t, u, q) => t + u * L.X[3 * i + q], 0));
    console.log(`   ${c.name.padEnd(30)} edge ${f(100 * (g.r / want[e].r - 1))} %, its heights ${f(Math.max(...z) - Math.min(...z), 0)} mm apart; saves ${f((1e4 * (L.even - L.E)) / L.n, 1)} e-4 a stitch${L.ok ? '' : ' (not settled)'}`);
    if (process.argv[3]) { const all = closedSurface(h.net, { sewn: true }); if (all.ok) { svg += [X, L.X].flatMap((Y, k) => [draw({ ...all.surface, lids: [] }, Y, 190 + 360 * k, 215, 1, -12, [], true), label(190 + 360 * k, 238, k ? 'every stitch let go' : 'every round kept round, as shown')]).join(''); } }
  }
}

if (process.argv[3]) png(svg, 740, 250, process.argv[3]);
