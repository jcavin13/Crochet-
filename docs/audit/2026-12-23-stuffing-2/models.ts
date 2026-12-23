// What the result rests on: the two models of a packed filling beside each other, the assumed stiffness three times either way,
// other starts, a mushroom drawn steeper and steeper or narrower and narrower, a skirt's first weight. tsx models.ts > models.txt
import { all, apart, buildNetwork, compile, designed, drawn, f, flatRing, formOf, outline, paramsFor, RING_NAMES, ringLie, ringOf, simConfig, SKIRTS, stuffed, type ClosedSurface } from './lib';
import { softSolid } from './softSolid';
import { Filling, packedStiffness } from '../../../app/src/core/sim/stuff';
import { Hanging, hungPart } from '../../../app/src/core/sim/skirt';
import { axisOf } from '../../../app/src/core/sim/closedSurface';
const netOf = (text: string) => { const pat = compile(text); return buildNetwork(pat, paramsFor(pat)); };
const rings = all().filter((p) => RING_NAMES.includes(p.name));
console.log('MODELS, light | firm: width x height, mean distance from the drawn outline, underside, mm.\nair = the even filling; b = air that also resists a change of shape, G = 3 x pressure (the app); a = a soft solid of the piece\'s own form, 1.15 to 2.5 times larger, pressed in');
for (const p of [...rings, ...all().filter((q) => ['sphere', 'headbody', 'textbook ball', 'drum'].includes(q.name))]) {
  const net = netOf(p.text), F = formOf(net, simConfig)!, t = p.target && drawn(p.target), say = (s: ClosedSurface, X: ArrayLike<number>) => { const o = outline(s, X), g = RING_NAMES.includes(p.name) ? ringOf(F.R, F.Z, s.end === 'gathered') : null; return `${f(o.width, 0)} x ${f(o.height, 0)}${t ? ` off ${f(apart(o.line, t).asIs, 1)}` : ''}${g ? ` underside ${f(ringLie(o.line, g).rise, 0)}` : ''}`; };
  console.log(p.name);
  for (const [n, run] of [['air', (e: number) => stuffed(net, e, { mu: 0 })], ['b, G 1P', (e: number) => stuffed(net, e, { mu: 1 })], ['b, G 3P', (e: number) => stuffed(net, e, { mu: 3 })], ['b, G 9P', (e: number) => stuffed(net, e, { mu: 9 })]] as const) console.log(`  ${n.padEnd(8)}`, [0.03, 0.08].map((e) => { const { j, X } = run(e); return say(j.surfaces[0], X); }).join(' | '));
  for (const over of [1.15, 1.3, 2.5]) console.log(`  a, ${over}`.padEnd(10), [0.03, 0.08].map((e) => { const r = softSolid(net, e, over); return say(r.s, r.X) + (r.ok ? '' : ' NOT REACHED'); }).join(' | '));
}
console.log('\nOTHER STARTS: rms change of the distances between stitches, mm (light | firm)');
for (const p of rings) { const net = netOf(p.text); console.log(p.name.padEnd(10), [0.03, 0.08].map((e) => {
  const { j, X } = stuffed(net, e), F = formOf(net, simConfig)!.X, ids = j.surfaces[0].rounds.flat().filter((_, k) => k % 5 === 0), D = (x: ArrayLike<number>) => ids.flatMap((a, k) => ids.slice(k + 1).map((b) => Math.hypot(x[3 * a] - x[3 * b], x[3 * a + 1] - x[3 * b + 1], x[3 * a + 2] - x[3 * b + 2]))), want = D(X);
  return [['shaken 6 mm', F.map((v, i) => v + 6 * Math.sin(12.9898 * i + 78.233 * Math.sin(i)))], ['squashed to 30 %', F.map((v, i) => (i % 3 === 2 ? 0.3 * v : v))]].map(([n, x]) => { const y = x as Float64Array, s = j.filling.x; let sg = 0; for (let i = 0; i < 90; i += 3) sg += F[i] * s[i]; const x0 = Float64Array.from(y, (v, i) => (i % 3 === 0 && Math.sign(sg) < 0 ? -v : v)); const r = new Filling(j.filling.springs, j.filling.parts.map((q) => ({ ...q })), x0, e); r.run(); const d = D(r.x).map((v, k) => (v - want[k]) ** 2); return `${n} ${f(Math.sqrt(d.reduce((a, b) => a + b, 0) / d.length), 2)}${r.converged ? '' : ' not settled'}`; }).join(', '); }).join(' | ')); }
console.log('\nNO JUMP: firm height less the height of the piece\'s own form, for an underside drawn steeper (rise over 36 mm out) and a cap drawn wider. ring = flatRing, G = times the pressure');
const go = (name: string, points: number[][]) => { const net = netOf(designed({ points: points.map(([r, z]) => ({ r, z })), smooth: false }).text), F = formOf(net, simConfig)!, h = Math.max(...F.Z), H = (o: object) => { const { j, X } = stuffed(net, 0.08, o); return outline(j.surfaces[0], X).height - h; }, g = flatRing(F.R, F.Z, true); console.log(`  ${name.padEnd(12)} ring ${f(g, 2)} G ${f(packedStiffness(g), 1)} | air +${f(H({ mu: 0 }), 0)} | app +${f(H({}), 0)} | G 3 throughout +${f(H({ mu: 3 }), 0)}`); };
for (let d = 0; d <= 36; d += 3) go(`rise ${d}`, [[0, 0], [10, 0], [10, 40 - d], [46, 40], [44, 52], [25, 64], [0, 68]]);
for (let c = 12; c <= 40; c += 4) go(`cap r ${c}`, [[0, 0], [10, 0], [10, 30], [c, 30], [c, 40], [c / 2, 54], [0, 58]]);
console.log('\nTHE FIRST WEIGHT OF A HUNG PART: how far below its join the hem ends (firm, mm) for 0 to 0.04 per stitch; the app uses 0.01');
for (const p of SKIRTS) { const net = netOf(p.text), { j, X } = stuffed(net, 0.08), s = j.surfaces[0], ax = axisOf(s, X), z = (Y: ArrayLike<number>, i: number) => ax.reduce((t, v, d) => t + v * Y[3 * i + d], 0), mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length, parts = net.graph.pieces!.slice(1).map((P) => hungPart(net, P.id)!);
  console.log(`  ${p.name.padEnd(28)}`, [0, 0.005, 0.01, 0.02, 0.04].map((pull) => { const Y = Float64Array.from(X); new Hanging(net, simConfig, Y, s, parts, 6.5 / 3, pull).run(); return parts.map((h) => f(mean(h.rounds[0].flatMap((i) => net.anchors[i]).map((i) => z(Y, i))) - mean(h.rounds.at(-1)!.map((i) => z(Y, i))), 0)).join('/'); }).join('  ')); }
