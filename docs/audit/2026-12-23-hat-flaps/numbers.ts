// Every flap against its stitch counts and against the wall it goes on from, then from other starts. Wide: first stitch to last, from middle to middle. tsx numbers.ts [name,name]
import { edgeOf, f, filled, flapLie, flapsOf, EXAMPLES, HATS } from './lib';
import { Flap } from '../../../app/src/core/sim/flap';
const pick = process.argv[2]?.split(',');
for (const h of [...EXAMPLES(), ...HATS().map((h) => ({ ...h, name: `by hand: ${h.name}` }))].filter((q) => !pick || pick.includes(q.name))) {
  const { j, X, r, ms } = filled(h.net), E = edgeOf(j, X), parts = flapsOf(h.net);
  console.log(`${h.name}: ${h.net.nNodes} stitches, edge ${f(E.R / 5)} cm across, ${j.converged() ? 'settled' : 'NOT SETTLED'}, ${r.crossings} crossings, ${f(ms, 0)} ms; shown ${r.flaps.join(', ')}${r.leftOut.length ? `; LEFT OUT ${r.leftOut.join(', ')}` : ''}`);
  for (const p of parts) { const q = flapLie(h.net, p, E, X); console.log(`  ${p.name.padEnd(11)} wide ${f(q.wide / 10)} of ${f(q.wideWant / 10)} cm, long ${f(q.long / 10)} of ${f(q.longWant / 10)} cm, no row more than ${f(100 * q.rowOff)} % off its count; off the wall by ${f(q.out)} mm out, ${f(q.in)} mm in; tip ${f((q.side * 180) / Math.PI)} degrees round from the middle`); }
  const t = Math.PI / 9, starts: [string, ((x: number, z: number, R: number) => [number, number, number]) | undefined][] = [
    ['as the app', undefined], ['shaken 3 mm', (x, z, R) => [(x + 3 * Math.sin(3.7 * x + z)) / R, R + 3 * Math.sin(5.1 * x + 2 * z), z + 3 * Math.sin(2.3 * x + 3 * z)]],
    ['leaning out 20 degrees', (x, z, R) => [x / R, R + z * Math.sin(t), z * Math.cos(t)]], ['leaning in 20 degrees', (x, z, R) => [x / R, R - z * Math.sin(t), z * Math.cos(t)]],
    ['a flat board', (x, z, R) => [Math.atan2(x, R), Math.hypot(x, R), z]], ['sides curled in', (x, z, R) => { const q = 0.5 * R, a = R - q + q * Math.cos(x / q), b = q * Math.sin(x / q); return [Math.atan2(b, a), Math.hypot(a, b), z]; }],
  ];
  for (const [n, move] of starts) { const Y = Float64Array.from(X), t0 = performance.now(), F = new Flap(h.net, Y, parts[0], E.band, E.up, move); F.run(); const took = performance.now() - t0; const q = flapLie(h.net, parts[0], E, Y); console.log(`    ${n.padEnd(23)} wide ${f(q.wide / 10)}, long ${f(q.long / 10)} cm, ${f(q.out)} mm out, ${f(q.in)} mm in, energy ${F.energy.toExponential(1)}, ${F.iterations} steps, ${f(took, 0)} ms${F.converged ? '' : ', NOT SETTLED'}`); }
}
