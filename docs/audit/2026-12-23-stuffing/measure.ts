// Stuffed light and firm: size, roundness, symmetry, self-crossings and time, and the line the designer drew.
import { apart, leftOut, buildNetwork, closedSurface, compile, drawn, f, outline, paramsFor, pieces, selfCrossings, stuffed, STUFFED_STRETCH } from './lib';
const pad = (s: string, n: number) => s.padEnd(n);
console.log(`light = ${100 * STUFFED_STRETCH.light} %, firm = ${100 * STUFFED_STRETCH.firm} % mean stretch (assumed). Sizes in mm, width x height.
off round: distance of the stitches from the surface of revolution through the rounds, root mean square / worst, % of the width.
bend: how far the rounds' middles stray from the axis, % of the width. drawn: the designer's outline.
apart: root mean square distance of the stuffed outline from the drawn one, mm; "sized": after the best change of size.\n`);
for (const p of pieces()) {
  const pat = compile(p.text), net = buildNetwork(pat, paramsFor(pat)), own = closedSurface(net);
  const t = p.target && drawn(p.target), lines: string[] = [];
  for (const [k, e] of Object.entries(STUFFED_STRETCH)) {
    const { j, X, ms } = stuffed(net, e), s = j.surfaces[0], o = outline(s, X), a = t && apart(o.line, t);
    lines.push(`  ${pad(k, 5)} ${pad(`${f(o.width, 0)} x ${f(o.height, 0)}`, 10)} off round ${pad(`${f(100 * o.rough, 1)} / ${f(100 * o.roughMax, 1)}`, 11)} bend ${pad(f(100 * o.bend, 1), 4)} crossings ${selfCrossings(s, X)}  ${a ? pad(`apart ${f(a.asIs, 1)}, sized ${f(a.sized, 1)} (x ${f(1 / a.scale, 2)})`, 34) : pad('', 34)} ${j.converged() ? 'settled' : 'NOT SETTLED'} ${f(ms, 0)} ms`);
  }
  console.log(`${p.name}: ${net.nNodes} stitches, ${own.ok ? 'closed' : `open (${own.stitches} stitches), as if sewn on`}${leftOut(net) ? ', FLAT RING: left out of the view' : ''}${t ? `, drawn ${f(2 * Math.max(...t.map((q) => q.r)), 0)} x ${f(Math.max(...t.map((q) => q.z)), 0)}` : ''}\n${lines.join('\n')}`);
}
