// Q1: shapes with a known answer. A cone of N increases a round from a flat (metric) network must have
// sin(half-angle) = dC/dr / 2 pi, C = N w; excess (dC/dr > 2 pi) must ruffle; a tube has radius C / 2 pi.
import { compile, counts, simulate, paramsFor, networkMetric, rounds, residual, f } from './lib';
const h = 6.175, w = 6.5;
const run = (name: string, cs: number[], lo: number, hi: number) => {
  const pat = compile(counts(cs)); const t0 = Date.now(); const r = simulate(pat, paramsFor(pat)); const net = r.network, m = networkMetric(net, r.positions);
  // axis by rounds
  const R = rounds(net, r.positions, m.axis, m.centroid);
  const hgt = R[hi].z - R[lo].z, dr = R[hi].r - R[lo].r, slant = Math.hypot(hgt, dr);
  const s = residual(net, r.positions);
  return { name, m, R, hgt, dr, slant, half: Math.atan2(dr, Math.abs(hgt)) * 180 / Math.PI, conv: r.converged, g: s.gmax, E: s.E, ms: Date.now() - t0 };
};
console.log('sc cones, 12 rounds; half-angle measured between Rnd 5 and Rnd 11');
for (const N of [2, 3, 4, 5, 5.5, 6]) {
  const cs = Array.from({ length: 12 }, (_, r) => Math.max(4, Math.round(N * (r + 1))));
  const o = run(`${N}/rnd`, cs, 4, 10); const sn = (N * w) / (2 * Math.PI * h); const want = Math.asin(Math.min(1, sn)) * 180 / Math.PI;
  console.log(`  ${N} per round: expected ${f(want, 1)} deg, got ${f(o.half, 1)}; slant length ${f(o.slant, 1)} against ${f(6 * h, 1)}; class ${o.m.class} A ${f(o.m.A)} W ${f(o.m.W)}; conv ${o.conv} |g| ${o.g.toExponential(1)} E ${f(o.E, 3)} ${o.ms} ms`);
}
console.log('excess sc discs, 10 rounds');
for (const N of [6, 6.5, 7, 8, 10, 12]) {
  const cs = Array.from({ length: 10 }, (_, r) => Math.round(N * (r + 1))); const o = run('', cs, 3, 9);
  console.log(`  ${N} per round: class ${o.m.class} A ${f(o.m.A)} W ${f(o.m.W)}; conv ${o.conv} |g| ${o.g.toExponential(1)} E/N ${(o.E / o.R.reduce((a, b) => a + b.n, 0)).toExponential(1)} ${o.ms} ms`);
}
console.log('tubes: 6/round to N, then 14 rounds straight; radius at the middle');
for (const N of [6, 12, 18, 30, 42]) {
  const cs: number[] = []; for (let c = 6; c <= N; c += 6) cs.push(c); const up = cs.length; for (let k = 0; k < 14; k++) cs.push(N);
  const o = run('', cs, up + 1, up + 11); const mid = o.R[up + 6];
  console.log(`  ${N} sts: radius expected ${f((N * w) / (2 * Math.PI), 1)} got ${f(mid.r, 1)} (${f(mid.rmin, 1)}..${f(mid.rmax, 1)}); 10 rounds tall expected ${f(10 * h, 1)} got ${f(Math.abs(o.hgt), 1)}; conv ${o.conv} |g| ${o.g.toExponential(1)} ${o.ms} ms`);
}
