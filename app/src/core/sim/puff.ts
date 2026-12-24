/**
 * How a part comes out when it is stuffed, quickly: its outline alone, every round a circle. The same springs as the Stuffed
 * view (course and wale) and the same filling, blown up until the stitches are stretched by the same amount (core/sim/stuff.ts),
 * but no stitch by stitch solve: a few milliseconds instead of seconds. The planner sizes an animal and places its parts with it,
 * and the Stuffed view of an animal begins there (toy.ts).
 */
import { simConfig } from '../params';
import type { RoundRing } from '../project/sewing';
import { same } from './detmath';
import { Lbfgs } from './lbfgs';
import { STUFFED_STRETCH } from './stuff';

const TAU = 2 * Math.PI, dist = (a: number, b: number) => Math.sqrt(a * a + b * b);
/** Stiffness of the filling, and of the bend from one round to the next, against the springs: how it is solved, not where it ends. */
const FILL = 0.02, BEND = 0.12;

/** `over`: how much more filling there is than room, which gives the pressure. */
export interface Puffed { rounds: { r: number; z: number }[]; over: number }
/** Radius and height of every round, stuffed (mm); height 0 is the first ring's middle. */
export const puffed = (rings: readonly RoundRing[]): Puffed['rounds'] => puff(rings).rounds;
export function puff(rings: readonly RoundRing[], stretched: number = STUFFED_STRETCH.firm): Puffed {
  const K = rings.length, kc = simConfig.k_course, kw = simConfig.k_wale, x0 = new Float64Array(2 * K + 1);
  // unknowns: radius and height of every round, then the height of the first ring's middle
  let z = 0;
  rings.forEach((R, k) => { const q = rings[k - 1]; z += Math.max(0.35 * R.h, R.z - (q?.z ?? -0.3 * R.h)); x0[k] = R.r; x0[K + k] = z; });
  const N = rings.map((R) => R.count), rest = rings.reduce((s, R) => s + R.count * (R.w + R.h), 0);
  const volume = (x: ArrayLike<number>, g?: Float64Array, f = 0) => {
    let V = 0;
    for (let k = 0; k < K; k++) {
      const a = k ? x[k - 1] : 0, b = x[k], za = k ? x[K + k - 1] : x[2 * K], h = x[K + k] - za, s = (Math.PI / 3) * (a * a + a * b + b * b);
      V += s * h;
      if (!g) continue;
      const t = (Math.PI / 3) * h * f;
      if (k) g[k - 1] += t * (2 * a + b);
      g[k] += t * (2 * b + a); g[K + k] += f * s; g[k ? K + k - 1 : 2 * K] -= f * s;
    }
    return V;
  };
  const stretch = (x: ArrayLike<number>) => { let d = 0; for (let k = 0; k < K; k++) d += TAU * x[k] + N[k] * dist(x[k] - (k ? x[k - 1] : 0), x[K + k] - (k ? x[K + k - 1] : x[2 * K])); return d / rest - 1; };
  let x: Float64Array = x0, V0 = Math.max(1, volume(x0));
  const solve = () => {
    const o = new Lbfgs((y, g) => {
      g.fill(0);
      let E = 0;
      for (let k = 0; k < K; k++) {
        const R = rings[k], n = N[k], e = (TAU * y[k]) / n - R.w, q = (kc * e) / R.w;
        E += 0.5 * n * q * e; g[k] += q * TAU;
        const ia = k ? k - 1 : -1, iz = k ? K + k - 1 : 2 * K, dr = y[k] - (k ? y[k - 1] : 0), dz = y[K + k] - y[iz], l = Math.sqrt(dr * dr + dz * dz) || 1e-9, u = l - R.h, p = (kw * u * n) / R.h;
        E += 0.5 * p * u;
        g[k] += (p * dr) / l; if (ia >= 0) g[ia] -= (p * dr) / l;
        g[K + k] += (p * dz) / l; g[iz] -= (p * dz) / l;
        // a fold from one round to the next costs a little, so that the steps of the counts do not show as creases
        if (k > 0 && k + 1 < K) {
          const b = (BEND * kw * n) / R.h, c = y[k - 1] - 2 * y[k] + y[k + 1], d = y[K + k - 1] - 2 * y[K + k] + y[K + k + 1];
          E += 0.5 * b * (c * c + d * d); g[k - 1] += b * c; g[k] -= 2 * b * c; g[k + 1] += b * c; g[K + k - 1] += b * d; g[K + k] -= 2 * b * d; g[K + k + 1] += b * d;
        }
      }
      const V = volume(y), v = V / V0 - 1;
      volume(y, g, FILL * v);
      return E + 0.5 * FILL * V0 * v * v;
    }, x, { gtol: 1e-3, maxIter: 1500 });
    o.run(Infinity);
    x = o.x;
  };
  for (let k = 0; k < 9; k++) { solve(); const s = stretch(x); if (Math.abs(s - stretched) < 2e-3) break; V0 *= same(Math.exp(Math.max(-0.5, Math.min(0.5, 3 * (stretched - s))))); }
  const base = x[2 * K];
  return { rounds: rings.map((_, k) => ({ r: Math.max(0, x[k]), z: x[K + k] - base })), over: V0 / Math.max(1, volume(x)) };
}
