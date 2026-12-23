// Shared helpers of the second stuffing audit (flat rings, parts worked into a body). Run any script here with:
//   cd app && npx tsx ../docs/audit/2026-12-23-stuffing-2/<script>.ts
import { pieces, designed, revolve, presetProfile, worsted, compile, buildNetwork, paramsFor, simConfig, outline, apart, drawn, selfCrossings, f, formOf, type Network, type Piece, type P2, type ClosedSurface } from '../2026-12-23-stuffing/lib';
import { flatRing, setupStuffing } from '../../../app/src/core/sim/stuff';
export { compile, buildNetwork, paramsFor, simConfig, outline, apart, drawn, selfCrossings, f, formOf, pieces, designed, revolve, presetProfile, worsted, flatRing, setupStuffing };
export type { Network, Piece, P2, ClosedSurface };
const prof = (points: [number, number][], extra: object = {}) => ({ points: points.map(([r, z]) => ({ r, z })), ...extra });
/** pieces with a wide flat ring, drawn for this audit, and a bell whose flat base is a closed end */
export const RINGS: [string, object][] = [
  ['flat cap', prof([[0, 0], [10, 0], [10, 30], [48, 30], [46, 44], [25, 58], [0, 62]], { smooth: false })],
  ['saucer', prof([[0, 0], [20, 0], [55, 14], [55, 20], [20, 30], [14, 46], [0, 50]], { smooth: false })],
  ['spool', prof([[0, 0], [35, 0], [35, 14], [14, 14], [14, 60], [35, 60], [35, 74], [0, 74]], { smooth: false })],
  ['bell', prof([[0, 0], [45, 0], [40, 12], [24, 40], [20, 60], [10, 72], [0, 75]])],
];
export const RING_NAMES = ['mushroom', 'toadstool', 'flat cap', 'saucer', 'spool'];
export function all(): Piece[] {
  const P = pieces();
  for (const [name, p] of RINGS) { const r = designed(p); P.push({ name, text: r.text, target: r.target }); }
  return [...P.filter((p) => !RING_NAMES.includes(p.name)), ...P.filter((p) => RING_NAMES.includes(p.name))];
}
/** The widest flat ring of a form: its first and last round (indices), or null. */
export function ringOf(R: number[], Z: number[], closedEnd: boolean): [number, number] | null {
  let best: [number, number] | null = null, w = 0;
  const flat = (r: number) => r + 1 < R.length && Math.abs(R[r + 1] - R[r]) > 2 * Math.abs(Z[r + 1] - Z[r]);
  for (let r = 0; r + 1 < R.length;) { if (!flat(r)) { r++; continue; } const out = R[r + 1] > R[r]; let e = r + 1; while (flat(e) && R[e + 1] > R[e] === out) e++; if (!(out ? r === 0 : closedEnd && e === R.length - 1) && Math.abs(R[e] - R[r]) > w) { w = Math.abs(R[e] - R[r]); best = [r, e]; } r = e; }
  return best;
}
/** How a ring lies in a stuffed piece: how far its outer edge stands off its inner one along the axis, and how far it bulges off the straight line between them (mm). */
export function ringLie(line: P2[], [a, b]: [number, number]): { rise: number; bulge: number } {
  const p = line[a + 1], q = line[b + 1], l = Math.hypot(q.r - p.r, q.z - p.z);
  let bulge = 0;
  for (let k = a + 2; k < b + 1; k++) bulge = Math.max(bulge, Math.abs((line[k].r - p.r) * (q.z - p.z) - (line[k].z - p.z) * (q.r - p.r)) / l);
  return { rise: Math.abs(q.z - p.z), bulge };
}
export const stuffed = (net: Network, stretch: number, extra: object = {}) => { const t0 = performance.now(), j = setupStuffing(net, simConfig, { stretch, sewn: true, ...extra }); j.run(Infinity); return { j, X: j.positions(), ms: performance.now() - t0 }; };
/** Bodies with parts worked into them, through the designer's own generator. */
const part = (t: number, lengthMm: number, flareDeg: number, name = 'skirt', extra: object = {}) => ({ at: { t }, loop: 'blo', use: 'ridge', for: name, part: { kind: 'skirt', lengthMm, flareDeg, down: true, edge: 'plain', ...extra } });
const worn = (name: string, profile: object, ...loops: object[]) => ({ name, text: revolve({ profile, params: worsted, loops } as never).text });
const HEADBODY = prof([[0, 0], [38, 30], [30, 60], [16, 72], [34, 105], [0, 140]]);
/** a ballerina-like body: long legs in one, hips, a waist, chest, neck and head */
const DANCER = prof([[0, 0], [16, 4], [18, 50], [30, 66], [30, 78], [20, 94], [25, 112], [12, 126], [30, 150], [28, 168], [0, 184]]);
export const SKIRTS = [
  worn('pear, flare 30', presetProfile('pear'), part(0.6, 30, 30)),
  worn('pear, flare 60', presetProfile('pear'), part(0.6, 30, 60)),
  worn('dancer, tutu', DANCER, part(0.44, 32, 80, 'tutu')),
  worn('dancer, long skirt', DANCER, part(0.44, 60, 25)),
  worn('head with a brim', presetProfile('sphere'), part(0.62, 24, 90, 'brim')),
  worn('head and body, two skirts', HEADBODY, part(0.2, 24, 45, 'under'), part(0.36, 30, 45, 'over')),
  worn('skirt at the neck, flare 10', HEADBODY, part(0.5, 40, 10, 'cape')),
  worn('skirt at the neck, flare 60', HEADBODY, part(0.5, 40, 60, 'cape')),
];
/** A pleated frill: twice as many stitches as lie flat. */
export const FRILL = { name: 'ball with a frill', text: `yarn: medium-4\nhook: 5.0mm\nnotation: 2\n\npiece Body:\nRnd 1: mr, 6 sc in ring. (6)\nRnd 2: inc x6. (12)\nRnd 3: *sc, inc* x6. (18)\nRnd 4: *2 sc, inc* x6. (24)\nRnd 5: *3 sc, inc* x6. (30)\nRnd 6: sc in each st around. (30)\nRnd 7: sc in each st around. (30)\nRnd 8: sc in each st around. (30)\nRnd 9: sc in blo of each st around. (30)\nRnd 10: sc in each st around. (30)\nRnd 11: *3 sc, dec* x6. (24)\nRnd 12: *2 sc, dec* x6. (18)\nRnd 13: *sc, dec* x6. (12)\nRnd 14: dec x6, fasten off. (6)\n\npiece Frill:\nRnd 1: 2 sc in flo of each st of Rnd 8 of Body. (60)\nRnd 2: inc x60. (120)\nRnd 3: sc in each st around, fasten off. (120)\n\nmake Body: Body.\nmake Frill: Frill.\n` };
