// Test balls written for this audit, all in no. 10 cotton: a mesh ball from pole to pole (`loops`: chains of every loop round), and its spoilt sisters.
const HEAD = (title: string) => `title: ${title}\nterms: US\nnotation: 2\nyarn: thread-10\nhook: 1.5mm\nparams: thread-10_1.5mm\nsource: original\nlicense: CC0-1.0\n\n`;
/** loops out from a ring of 16 dc and in again to 16 dc and 8 sc, drawn shut */
export function meshBall(title: string, loops: number[], n = 16): string {
  const out = [`Rnd 1: mr, ch 3 (counts as dc), ${n - 1} dc in ring, join. (${n})`, `Rnd 2: ch 1, sc in same st, ch ${loops[0]}, *sc in next st, ch ${loops[0]}* x${n - 1}, join.`];
  loops.slice(1).forEach((k, i) => out.push(`Rnd ${i + 3}: sl st in next ch-${loops[i]} sp, ch 1, sc in same sp, ch ${k}, *sc in next ch-${loops[i]} sp, ch ${k}* x${n - 1}, join.`));
  const last = loops[loops.length - 1], r = loops.length + 2;
  out.push(`Rnd ${r}: sl st in next ch-${last} sp, ch 3 (counts as dc), *dc in next ch-${last} sp* x${n - 1}, join. (${n})`, `Rnd ${r + 1}: ch 1, *sc2tog* x${n / 2}, join, fasten off. (${n / 2})`);
  return HEAD(title) + out.join('\n') + '\n';
}
export const GOOD = [4, 5, 6, 7, 8, 9, 9, 9, 8, 7, 6, 5, 4];
export const MESH = {
  'mesh ball': meshBall('Mesh ball', GOOD),
  // spoilt on purpose
  'too wide at the equator': meshBall('Mesh ball, too wide in the middle', GOOD.map((k, i) => (i > 3 && i < 9 ? k + 7 : k))),
  'too narrow at the equator': meshBall('Mesh ball, too narrow in the middle', GOOD.map((k, i) => (i === 6 ? 4 : k))),
  'too wide near a pole': meshBall('Mesh ball, too wide at the start', GOOD.map((k, i) => (i < 4 ? k + 7 : k))),
  'too narrow near a pole': meshBall('Mesh ball, too narrow near the start', GOOD.map((k, i) => (i > 0 && i < 4 ? 3 : k))),
};
/** increases spread over a round: "dc in next 3 sts, 2 dc in next st" and so on, from `a` stitches to `b` (or decreases) */
function dcRound(a: number, b: number): string {
  if (a === b) return `ch 2, dc in each st around, join. (${b})`;
  const units: string[] = [], plain = (k: number) => (k ? [k === 1 ? 'dc in next st' : `dc in next ${k} sts`] : []);
  if (b > a) { let done = 0; for (let k = 1; k <= b - a; k++) { const at = Math.round((k * a) / (b - a)); units.push(...plain(at - done - 1), '2 dc in next st'); done = at; } } else { let done = 0; for (let k = 1; k <= a - b; k++) { const at = Math.round((k * a) / (a - b)); units.push(...plain(at - done - 2), 'dc2tog'); done = at; } }
  // the turning chain stands before the first stitch and is not one
  return `ch 2, ${units.join(', ')}, join. (${b})`;
}
const disc = (counts: number[]) => counts.map((c, k) => `Rnd ${k + 1}: ${k ? dcRound(counts[k - 1], c) : `mr, ch 2, ${c} dc in ring, join. (${c})`}`);
/** two halves of solid dc rounds and a round of loops, the second joined to the first as it is worked */
export function solidHalves(title: string, counts: number[], word = 'next'): string {
  const n = counts[counts.length - 1], k = counts.length, loops = Math.floor(n / 6), rest = n - 6 * loops, r = disc(counts).join('\n');
  const edge = (join: string) => `Rnd ${k + 1}: ch 1, sc in same st, ${join}, *sk next 5 sts, sc in next st, ${join}* x${loops - 1}${rest ? `, sk next ${rest + 5} sts` : ', sk next 5 sts'}, join, fasten off.`;
  return `${HEAD(title)}piece First half:\n${r}\n${edge('ch 13')}\n\npiece Second half:\n${r}\n${edge(`ch 6, sl st in ${word} ch-13 sp of Rnd ${k + 1} of First half, ch 6`)}\n\nmake First half: First half.\nmake Second half: Second half.\n`;
}
/** stitches of a dc round that lies round a ball: 2 pi R sin(s / R) / width, s the way from the pole */
export const roundTheBall = (R: number, rounds: number, w = 2.4, h = 4.56) => Array.from({ length: rounds }, (_, k) => 3 * Math.round((2 * Math.PI * R * Math.sin(((k + 1) * h) / R)) / w / 3));
export const SOLID = {
  'solid halves': solidHalves('Solid halves, right for a ball', roundTheBall(32, 9)),
  'solid, too full at the edge': solidHalves('Solid halves, too full at the edge', roundTheBall(32, 9).map((c, k) => (k > 5 ? 6 * Math.round((c * (1 + 0.12 * (k - 5))) / 6) : c))),
  'solid, too narrow at the edge': solidHalves('Solid halves, too narrow at the edge', roundTheBall(32, 9).map((c, k) => (k > 5 ? 6 * Math.round((c * (1 - 0.08 * (k - 5))) / 6) : c))),
  'cushion': solidHalves('Two flat discs, joined', Array.from({ length: 9 }, (_, k) => 12 * (k + 1))),
};
