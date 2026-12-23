// The solved shapes as shaded stitch surfaces. shapes-rings.png: wide flat rings (and a bell, whose flat base still domes),
// before, now, and their outlines over the drawn one; shapes-parts.png: parts worked into a body, and ovals. tsx sheets.ts
import { all, apart, buildNetwork, compile, drawn, f, FRILL, outline, paramsFor, RING_NAMES, SKIRTS, stuffed } from './lib';
import { draw, label, line, png } from './draw';
import { stripsOf } from './worn';
import { OVALS } from './ovals';
const netOf = (text: string) => { const pat = compile(text); return buildNetwork(pat, paramsFor(pat)); }, K = 1.45;
let svg = '', y = 0, COL = 200;
for (const p of all().filter((q) => RING_NAMES.includes(q.name) || q.name === 'bell').reverse()) {
  const net = netOf(p.text), t = drawn(p.target!), R = [stuffed(net, 0.03, { mu: 0 }), stuffed(net, 0.03), stuffed(net, 0.08)], o = R.map(({ j, X }) => outline(j.surfaces[0], X)), flip = R[0].j.surfaces[0].end === 'sewn', by = (y += K * (Math.max(...o.map((q) => q.height)) + 26) + 34) - 30;
  ['light, before', 'light, now', 'firm, now'].forEach((n, k) => { svg += draw(R[k].j.surfaces[0], R[k].X, COL * (k + 0.5), by, K, p.name === 'mushroom' ? 8 : -10, [], flip) + label(COL * (k + 0.5), by + 18, `${k ? '' : `${p.name}: `}${n} ${f(o[k].width, 0)} x ${f(o[k].height, 0)}`); });
  const at = (q: typeof t) => q.map((v) => ({ r: v.r, z: flip ? Math.max(...q.map((w) => w.z)) - v.z : v.z }));
  svg += line(at(t), COL * 3.5, by, '#1550c0', 2) + line(at(o[0].line), COL * 3.5, by, '#999', 1.2) + line(at(o[1].line), COL * 3.5, by, '#2e8b57', 1.4) + line(at(o[2].line), COL * 3.5, by, '#c0392b', 1.4) + label(COL * 3.5, by + 18, `drawn ${f(2 * Math.max(...t.map((q) => q.r)), 0)} x ${f(Math.max(...t.map((q) => q.z)), 0)}; off by ${o.map((q) => f(apart(q.line, t).asIs, 0)).join(', ')} mm`);
}
svg += label(8, y + 14, 'Outlines: drawn blue, light before grey, light now green, firm now red.', false, 'start');
png(svg, COL * 4, y + 24, `${__dirname}/shapes-rings.png`);
svg = ''; y = 0; COL = 245;
for (const p of [...SKIRTS, FRILL, ...OVALS]) {
  const net = netOf(p.text), R = [0.03, 0.08].map((e) => stuffed(net, e)), more = stripsOf(net).map((m, q) => ({ tri: m.tri, color: (q ? [0.75, 0.9, 0.7] : [0.7, 0.82, 1]) as [number, number, number] })), r = R.map(({ j }) => j.report()), flip = R[0].j.surfaces[0].end === 'sewn', by = (y += K * (r[1].height + 34) + 34) - 30;
  [[0, 12, 'light'], [1, 12, 'firm'], OVALS.includes(p) ? [1, -40, 'firm, from above'] : [1, 40, 'firm, from below']].forEach(([k, tilt, n], c) => { const q = R[k as number]; svg += draw(q.j.surfaces[0], q.X, COL * (c + 0.5), by, K, tilt as number, more, flip) + label(COL * (c + 0.5), by + 18, `${c ? '' : `${p.name.replace(/ \(.*/, '')}: `}${n}${r[k as number].bunched.length ? ' (bunched)' : ''}`); });
}
png(svg, COL * 3, y + 10, `${__dirname}/shapes-parts.png`);
