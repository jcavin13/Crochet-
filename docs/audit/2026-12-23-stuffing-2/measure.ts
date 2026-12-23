// Every number of this audit's tables: the round pieces (flat rings last), the parts worked into a body, the ovals.
// "before": the even filling of the first Stuffed view. Sizes are of the mean outline; the app states the full extent, 1 to 4 mm more. tsx measure.ts > measure.txt
import { all, apart, buildNetwork, compile, drawn, f, formOf, FRILL, outline, paramsFor, RING_NAMES, ringLie, ringOf, selfCrossings, simConfig, SKIRTS, stuffed, type P2 } from './lib';
import { axisOf } from '../../../app/src/core/sim/closedSurface';
import { hungPart } from '../../../app/src/core/sim/skirt';
import { inside, stripsOf } from './worn';
import { OVALS } from './ovals';
const netOf = (text: string) => { const pat = compile(text); return buildNetwork(pat, paramsFor(pat)); };
const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;
/** furthest a round's middle line moves, the two outlines slid along the axis onto each other */
const moved = (a: P2[], b: P2[]) => { const dz = mean(a.slice(1, -1).map((p, k) => p.z - b[k + 1].z)); return Math.max(...a.slice(1, -1).map((p, k) => Math.hypot(p.r - b[k + 1].r, p.z - dz - b[k + 1].z))); };
const sizes: string[] = [];
console.log('ROUND PIECES. width x height, mm; "off" = mean distance of the outline from the drawn one; "underside" = how far a flat ring\'s outer edge stands off its inner one, drawn 0 to 6');
for (const p of all()) {
  const net = netOf(p.text), F = formOf(net, simConfig)!, t = p.target && drawn(p.target);
  console.log(`${p.name}: ${net.nNodes} stitches${t ? `, drawn ${f(2 * Math.max(...t.map((q) => q.r)), 0)} x ${f(Math.max(...t.map((q) => q.z)), 0)}` : ''}`);
  for (const [firm, e] of [['light', 0.03], ['firm', 0.08]] as const) {
    const [b, n, o] = [stuffed(net, e, { mu: 0 }), stuffed(net, e), stuffed(net, e, { mu: 3 })].map(({ j, X, ms }) => ({ o: outline(j.surfaces[0], X), x: selfCrossings(j.surfaces[0], X), ok: j.converged(), ms, s: j.surfaces[0] }));
    const ring = RING_NAMES.includes(p.name) ? ringOf(F.R, F.Z, n.s.end === 'gathered') : null, say = (q: typeof b) => `${f(q.o.width, 0)} x ${f(q.o.height, 0)}${t ? `, off ${f(apart(q.o.line, t).asIs, 1)}` : ''}${ring ? `, underside ${f(ringLie(q.o.line, ring).rise, 0)}` : ''}${q.x ? `, ${q.x} CROSSINGS` : ''}${q.ok ? '' : ', NOT SETTLED'}`;
    console.log(`  ${firm.padEnd(5)} before ${say(b)} | now ${say(n)}, ${f(n.ms, 0)} ms${ring ? '' : ` | if every piece held its form: ${say(o)}, outline moved ${f(moved(o.o.line, b.o.line), 1)}`}`);
  }
}
console.log('\nPARTS WORKED INTO A BODY. "hem": how far below the join the last round lies, and how evenly; "inside": stitches inside the body\'s surface; "nearest": least distance to it');
for (const p of [...SKIRTS, FRILL]) for (const [firm, e] of [['light', 0.03], ['firm', 0.08]] as const) {
  const net = netOf(p.text), { j, X, ms } = stuffed(net, e), r = j.report(), s = j.surfaces[0], ax = axisOf(s, X), z = (i: number) => ax.reduce((t, v, d) => t + v * X[3 * i + d], 0);
  const parts = net.graph.pieces!.slice(1).map((P) => { const h = hungPart(net, P.id)!, w = stripsOf(net).find((q) => q.name === P.name)!, c = inside(s, X, w.nodes), join = mean(h.rounds[0].flatMap((i) => net.anchors[i]).map(z)), hem = h.rounds.at(-1)!.map((i) => join - z(i)), m = mean(hem); return `${P.name.toLowerCase()} ${h.rounds.length} rounds, hem ${f(m, 0)} ± ${f(Math.sqrt(mean(hem.map((v) => (v - m) ** 2))), 0)}, inside ${c.n} of ${c.of}, nearest ${f(c.least, 1)}${r.bunched.includes(P.name) ? ', BUNCHED UP' : ''}`; });
  console.log(`${p.name.padEnd(28)} ${firm.padEnd(5)} ${f(r.width, 0)} x ${f(r.height, 0)} | ${parts.join(' | ')}${j.converged() ? '' : ' | NOT SETTLED'} | ${f(ms, 0)} ms`);
}
console.log('\nROUND BOTH SIDES OF A CHAIN');
for (const p of OVALS) for (const [firm, e] of [['light', 0.03], ['firm', 0.08]] as const) { const { j, ms } = stuffed(netOf(p.text), e), r = j.report(); console.log(`${p.name.padEnd(24)} ${firm.padEnd(5)} ${f(r.width, 0)} x ${f(r.height, 0)}, ${r.crossings} crossings${j.converged() ? '' : ', NOT SETTLED'}, ${f(ms, 0)} ms`); }
