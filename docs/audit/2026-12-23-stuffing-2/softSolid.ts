// Model (a), for comparison only: the filling as a soft solid that has the piece's own form, `over` times larger, pressed into it.
// Chords through the inside (the same ones as in the app's model), each a spring of rest length over · L that can only push;
// their stiffness is adjusted until the fabric's mean stretch is the asked one. No pressure term.
import { setupStuffing, simConfig, type Network } from './lib';
import { meanStretch, type FillPart } from '../../../app/src/core/sim/stuff';
import { Lbfgs, springEnergy, type SpringSet } from '../../../app/src/core/sim/lbfgs';
export function softSolid(net: Network, stretch: number, over: number) {
  const t0 = performance.now(), j = setupStuffing(net, simConfig, { stretch, sewn: true, mu: 1 });
  const { springs, parts } = j.filling as unknown as { springs: SpringSet; parts: FillPart[] }, [p] = parts, c = p.chords!, m = c.L.length;
  let x = j.filling.x.slice(), k = 1e-3, ok = false; const tries: [number, number][] = [];
  for (let step = 0; step < 24; step++) {
    const opt = new Lbfgs((X, g) => {
      let E = springEnergy(springs, X, g);
      for (let q = 0; q < m; q++) {
        const a = 3 * c.I[q], b = 3 * c.J[q], u = [X[a] - X[b], X[a + 1] - X[b + 1], X[a + 2] - X[b + 2]], d = Math.hypot(u[0], u[1], u[2]) || 1e-9, e = d - over * c.L[q];
        if (e >= 0) continue;
        E += (0.5 * k * e * e) / c.L[q];
        for (let i = 0; i < 3; i++) { const v = ((k * e) / c.L[q] / d) * u[i]; g[a + i] += v; g[b + i] -= v; }
      }
      return E;
    }, x, { gtol: ok ? 1e-5 : 1e-4, maxIter: 20000 });
    opt.run(Infinity); x = opt.x;
    const s = meanStretch(springs, x, p.fabric);
    if (ok) break;
    if (Math.abs(s - stretch) < 5e-4) { ok = true; continue; }
    tries.push([Math.log(k), s]); if (tries.length > 2) tries.shift();
    const [u, v] = [tries[tries.length - 1], tries[0]], slope = tries.length > 1 && Math.abs(u[0] - v[0]) > 1e-9 ? (u[1] - v[1]) / (u[0] - v[0]) : 0.05;
    k = Math.exp(u[0] + Math.max(-1.5, Math.min(1.5, (stretch - s) / Math.max(0.005, slope))));
  }
  return { s: j.surfaces[0], X: x, ok, ms: performance.now() - t0, stretch: meanStretch(springs, x, p.fabric), k };
}
