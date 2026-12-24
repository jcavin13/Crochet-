// The solver's fast loop (WebAssembly) gives the numbers of the plain one, bit for bit; without it the plain one is used.
import { afterEach, describe, expect, it, vi } from 'vitest';
import { vectors } from './fastpass';
import { Lbfgs, springEnergy, type SpringSet } from './lbfgs';

const same = (a: ArrayLike<number>, b: ArrayLike<number>) => a.length === b.length && Array.from(a).every((x, i) => Object.is(x, b[i]));
/** Numbers of all sizes, both signs, some of them 0. */
const some = (n: number, seed: number) => { let x = seed; return Float64Array.from({ length: n }, (_, i) => { x = (x * 48271) % 2147483647; return i % 11 === 3 ? (i % 2 ? 0 : -0) : (x / 2147483647 - 0.5) * 10 ** ((x % 13) - 6); }); };
/** A ring of springs with some across, pulled out of shape: a few hundred steps to settle. */
function ring(n: number): { S: SpringSet; x: Float64Array } {
  const I: number[] = [], J: number[] = [], L: number[] = []; for (let i = 0; i < n; i++) for (const [d, l] of [[1, 2], [7, 9]] as const) { const j = (i + d) % n; I.push(Math.min(i, j)); J.push(Math.max(i, j)); L.push(l + 0.1 * (i % 5)); }
  return { S: { n, m: I.length, I: Int32Array.from(I), J: Int32Array.from(J), L: Float64Array.from(L), kL: Float64Array.from(L, (l, q) => (1 + (q % 3)) / l), slack: Uint8Array.from(L, (_, q) => (q % 4 ? 0 : 1)) }, x: Float64Array.from({ length: 3 * n }, (_, i) => Math.round(1000 * Math.sin(i * 1.7)) / 90) };
}

describe('the fast loop', () => {
  afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });
  it('is there, and does what the plain one does, for even and odd lengths, after longer lists have been in its place', () => {
    for (const n of [301, 1, 2, 7, 64, 5]) {
      const V = vectors(n, 3)!; expect(V, `${n}`).not.toBeNull(); const a = some(n, 3), b = some(n, 5), c = some(n, 8), d = V.make(), u = V.make(), w = V.make(); expect([d, u, w].every((x) => x.length === n && x.every((v) => Object.is(v, 0)))).toBe(true);
      d.set(a); u.set(b); w.set(c); let sum = 0; for (let i = 0; i < n; i++) { const v = a[i] - 0.37 * b[i]; a[i] = v; sum += c[i] * v; }
      expect(Object.is(V.pass(d, u, w, -0.37), sum), `${n}`).toBe(true); expect(same(d, a), `${n}`).toBe(true); expect(() => V.make()).toThrow(/No room/); V.free();
    }
  });
  it('one solver at a time: whoever comes meanwhile gets the plain loop', () => { const a = vectors(10, 3); expect(vectors(10, 3)).toBeNull(); a!.free(); const b = vectors(10, 3); expect(b).not.toBeNull(); b!.free(); });
  it('a solver comes to the same shape by the same steps', () => {
    for (const n of [120, 121]) {
      const { S, x } = ring(n), fg = (y: Float64Array, g: Float64Array) => springEnergy(S, y, g), V = vectors(3 * n, 43)!, plain = new Lbfgs(fg, x, { gtol: 1e-7 }), fast = new Lbfgs(fg, x, { gtol: 1e-7, vectors: V });
      expect(fast.run()).toBe(plain.run()); V.free(); expect(plain.iter).toBeGreaterThan(60); expect([fast.iter, fast.evals]).toEqual([plain.iter, plain.evals]); expect(Object.is(fast.f, plain.f)).toBe(true); expect(same(fast.x, plain.x)).toBe(true);
    }
  });
  it('without WebAssembly, or without its SIMD, there is none', async () => {
    vi.stubGlobal('WebAssembly', undefined); vi.resetModules(); expect((await import('./fastpass')).vectors(10, 3)).toBeNull();
    vi.stubGlobal('WebAssembly', { validate: () => false }); vi.resetModules(); expect((await import('./fastpass')).vectors(10, 3)).toBeNull();
  });
});
