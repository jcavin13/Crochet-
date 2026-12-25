/** What stands round the houses: trees, a snowman, a street lamp, a fence, a pond, and the snow under it all. */
import { hookLabel } from '../amigurumi';
import { paramSetById, stitchParam, type ParamSet } from '../params';
import { H, pyramidCounts, pyramidLines, W } from './roof';
import { textOf } from './text';
import { VillageError, type FenceDesign, type GroundDesign, type Ink, type LampDesign, type PieceText, type Plan, type PondDesign, type Pose, type SnowmanDesign, type TreeDesign } from './types';
import { lines, sts, type Line } from './words';

const TAU = 2 * Math.PI;
const paramsOf = (id: string): ParamSet => { const p = paramSetById(id); if (!p) throw new VillageError('Choose a yarn first.'); return p; };
const cm = (mm: number) => String(+(mm / 10).toFixed(1));
const gauge = (p: ParamSet) => `an estimate: check your gauge, ${+(100 / W(p)).toFixed(1)} sts x ${+(100 / H(p, 'sc')).toFixed(1)} rounds = 10 cm in sc; hook ${hookLabel(p.hook_mm)}`;
const NOT_FOR_BABIES = '# Not a toy for children under 3: small parts can come off.';
const palette = (inks: Record<string, Ink>): { key: string; ink: Ink }[] => Object.values(inks).map((ink, k) => ({ key: 'ABCDEFG'[k], ink }));

/** From one count to the next in words, the increases spread evenly. */
function grow(from: number, to: number, loop = ''): string {
  const st = `sc${loop}`;
  if (to === from) return `${st} in each st around`;
  if (to === 2 * from) return `2 ${st} in each st around`;
  const up = to - from, each = from / up;
  if (up > 0) return Number.isInteger(each) ? `*${st} in next ${sts(each - 1)}, 2 ${st} in next st* x${up}` : `2 ${st} in next st, ${st} in each st around`;
  const less = from - to, m = from / less;
  return m === 2 ? `${st}2tog x${less}`.replace(`${st}2tog`, 'sc2tog') : `*sc in next ${sts(m - 2)}, sc2tog* x${less}`;
}

/* ------------------------------------------------------------------ trees */

export function planTree(d: TreeDesign): Plan<TreeDesign> {
  const p = paramsOf(d.yarnId), w = W(p), h = H(p, 'sc'), high = d.highCm * 10;
  if (!(high >= 40 && high <= 300)) throw new VillageError('A tree may be 4 to 30 cm tall.');
  const trunk = Math.max(8, 0.1 * high), tall = high - trunk, wide = (d.kind === 'slim' ? 0.24 : 0.36) * tall, L = Math.sqrt(tall ** 2 + wide ** 2), rounds = Math.max(8, Math.round(L / h));
  // four increases at a time, in as many rounds as the cone asks for
  const c: number[] = [4];
  for (let k = 1; k < rounds; k++) { const want = 4 * Math.max(1, Math.round((TAU * wide * ((k + 1) / rounds)) / w / 4)), last = c[k - 1]; c.push(Math.min(want, last + 4)); }
  const frills: number[] = [], step = 4;
  if (d.kind !== 'slim') for (let k = 4; k < rounds - 1; k += step) frills.push(k);
  const list: Line[] = c.map((n, k): Line => {
    if (!k) return { word: 'Rnd', text: 'mr, 4 sc in ring', count: 4, colour: 'A' };
    const bob = d.kind === 'slim' && k > 3 && k % 5 === 4 && c[k - 1] === n;
    return { word: 'Rnd', text: bob ? `*bobble in next st, sc in next st* x${n / 2}` : grow(c[k - 1], n, frills.includes(k) ? ' blo' : ''), count: n, colour: bob ? 'B' : 'A' };
  });
  list[list.length - 1].text += ', join, fasten off';
  const pieces: PieceText[] = [{ name: 'Tree', before: ['From the tip down, in a spiral: do not join, and mark the first stitch of every round.', ...(frills.length ? ['The rounds in the back loops leave the front loops free for the frills.'] : ['Push the bobbles out to the right side.'])], lines: lines(list) }];
  const poses: Record<string, Pose> = { Tree: { on: 'cone', tip: [0, 0, high], high: tall, r: wide } };
  frills.forEach((k, j) => {
    const n = c[k - 1], name = `Frill ${j + 1}`, last = k + step >= rounds - 1;
    pieces.push({ name, ...(j ? {} : { before: ['The frills, from the top one down. Hold the tree with its tip towards you and join the yarn in a free front loop.'] }),
      lines: [`Rnd 1 (${d.kind === 'snowy' ? 'B' : j % 2 ? 'B' : 'A'}): *3 dc flo in next st of Rnd ${k} of Tree, sl st flo in next st of Rnd ${k} of Tree* x${n / 2}, join, fasten off. (${(3 * n) / 2})`] });
    void last;
    poses[name] = { on: 'frill', of: 'Tree', off: 34 };
  });
  const foot = Math.max(1, Math.round(trunk / h)) + 1;
  pieces.push({ name: 'Trunk', before: ['The bottom first, then up. Put a coin or a pebble in so that the tree stands, and glue or sew it under the tree.'], lines: lines([
    { word: 'Rnd', text: 'mr, 6 sc in ring', count: 6, colour: 'C' }, { word: 'Rnd', text: '2 sc in each st around', count: 12 }, { word: 'Rnd', text: 'sc blo in each st around', count: 12 }, ...Array.from({ length: foot - 1 }, (): Line => ({ word: 'Rnd', text: 'sc in each st around', count: 12 })) ]).map((l, k, a) => (k === a.length - 1 ? l.replace(/\. \((\d+)\)$/, ', join, fasten off. ($1)') : l)) });
  poses.Trunk = { on: 'tube', at: [0, 0, 1], r: (12 * w) / TAU, flat: 2 };
  if (foot > 2) splitLast(pieces[pieces.length - 1]);
  const text = textOf({ title: d.title, params: p, source: `generated (tiny village: tree ${d.kind})`, colours: palette(d.colours), pieces, before: [NOT_FOR_BABIES], notes: `A tree about ${cm(high)} cm tall and ${cm(2 * wide + (frills.length ? 14 : 0))} cm wide (${gauge(p)}). Stuff the cone lightly, or set it over a cone of card.` });
  const r = wide + (frills.length ? 8 : 0);
  return { design: d, params: p, text, poses, card: coneCard(high, tall, wide), size: [2 * r, 2 * r, high] };
}
/** The last of several equal rounds stands by itself when it ends with words of its own. */
function splitLast(p: PieceText) {
  const k = p.lines.length - 1, m = /^Rnds (\d+)-(\d+)(.*?): (.*), join, fasten off\. (\(\d+\))$/.exec(p.lines[k]);
  if (!m) return;
  const [, a, b, ink, body, n] = m, last = +b - 1;
  p.lines.splice(k, 1, `${last > +a ? `Rnds ${a}-${last}` : `Rnd ${a}`}${ink}: ${body}. ${n}`, `Rnd ${b}: ${body}, join, fasten off. ${n}`);
}
const coneCard = (high: number, tall: number, r: number): Plan['card'] => Array.from({ length: 20 }, (_, k) => { const a = (TAU * k) / 20, b = (TAU * (k + 1)) / 20, q = r - 1.6; return { paper: 'tree', at: [[0, 0, high - 2.5], [q * Math.cos(a), q * Math.sin(a), high - tall], [q * Math.cos(b), q * Math.sin(b), high - tall]] }; });

/* ------------------------------------------------------------------ the snowman */

export function planSnowman(d: SnowmanDesign): Plan<SnowmanDesign> {
  const p = paramsOf(d.yarnId), w = W(p), n = d.round, m = n - 6;
  if (![24, 30, 36, 42].includes(n)) throw new VillageError('The body of a snowman takes 24, 30, 36 or 42 stitches round.');
  const ball = (top: number, end: number, plain: number, ink: string): Line[] => {
    const out: Line[] = [{ word: 'Rnd', text: 'mr, 6 sc in ring', count: 6, colour: ink }];
    for (let q = 12; q <= top; q += 6) out.push({ word: 'Rnd', text: grow(q - 6, q), count: q });
    for (let k = 0; k < plain; k++) out.push({ word: 'Rnd', text: 'sc in each st around', count: top });
    for (let q = top - 6; q >= end; q -= 6) out.push({ word: 'Rnd', text: grow(q + 6, q), count: q });
    return out;
  };
  const off = (l: Line[]): Line[] => { const z = l[l.length - 1]; z.text += ', fasten off'; return l; };
  const neck = Math.max(12, 6 * Math.round((0.52 * n) / 6)), up = n / 6, body = ball(n, neck, Math.max(2, up - 1), 'A'), head = ball(m, neck, m < 24 ? 4 : m / 6 - 1, 'A');
  // the scarf is the last round of the body and of the head: worked in, so it cannot be lost
  body[body.length - 1].colour = 'C'; head[head.length - 1].colour = 'C';
  const hu = m / 6, brim = m + 3, cap: Line[] = ball(m, m, 0, 'B'); cap.push({ word: 'Rnd', text: `*sc in next ${sts(m / 3 - 1)}, 2 sc in next st* x3`, count: brim, colour: 'B' }, { word: 'Rnd', text: 'sc in each st around', count: brim, colour: 'A' });
  if (m >= 24) cap.push({ word: 'Rnd', text: 'sc in each st around', count: brim, colour: 'A', before: 'The white edge of the cap.' });
  const small = m < 24, pom: Line[] = small ? [{ word: 'Rnd', text: 'mr, 6 sc in ring', count: 6, colour: 'A' }, { word: 'Rnd', text: 'sc in each st around', count: 6 }] : [{ word: 'Rnd', text: 'mr, 6 sc in ring', count: 6, colour: 'A' }, { word: 'Rnd', text: '2 sc in each st around', count: 12 }, { word: 'Rnd', text: 'sc in each st around', count: 12 }, { word: 'Rnd', text: 'sc2tog x6', count: 6 }];
  const nose: Line[] = [{ word: 'Rnd', text: 'mr, 4 sc in ring', count: 4, colour: 'D' }, { word: 'Rnd', text: 'sc in each st around', count: 4 }, ...(small ? [] : [{ word: 'Rnd' as const, text: '*sc in next st, 2 sc in next st* x2', count: 6 }])];
  const end: Line[] = [{ word: 'Rnd', text: `mr, ${small ? 6 : 8} sc in ring`, count: small ? 6 : 8, colour: 'C' }, ...Array.from({ length: Math.max(3, up) }, (): Line => ({ word: 'Rnd', text: 'sc in each st around', count: small ? 6 : 8 }))];
  // which rounds of the head are where: the cap ends a little above the middle, the nose sits in it
  const capAt = small ? hu : hu + 1, faceRow = capAt + (small ? 2 : 1), eyes = small ? 1 : 2, b0 = up + 1;
  const pieces: PieceText[] = [
    { name: 'Body', before: ['From the ground up, in a spiral. Put a few dried peas in the bottom so that it stands, then stuff it firmly.'], lines: lines(off(body)) },
    { name: 'Head', before: ['From the top down. Stuff it firmly.'], lines: lines(off(head)) },
    { name: 'Cap', lines: lines(off(cap)) }, { name: 'Pompom', lines: lines(off(pom)) }, { name: 'Nose', lines: lines(off(nose)) },
    { name: 'Scarf end', before: ['Do not stuff. Press it flat.'], lines: lines(off(end)) },
  ];
  const last = body.length, bn = body.map((l) => l.count!), hn = head.map((l) => l.count!), side = (q: number, share: number) => Math.max(1, Math.round(q * share)), e = side(bn[last - 1], 0.62), flatW = small ? 2 : 3;
  const at = (q: number, r: number) => (q % 2 ? `st ${(q + 1) / 2} of Rnd ${r}` : `between sts ${q / 2} and ${q / 2 + 1} of Rnd ${r}`);
  const sew = [
    'hold Body: Rnd 1 at the bottom.', 'sew Head to Body: edge to edge.', `sew Cap to Head: all round Rnd ${capAt}.`, 'sew Pompom to Cap: over Rnds 1-2, centred on st 1 of Rnd 1.',
    `sew Nose to Head: over Rnds ${faceRow}-${faceRow + 1}, centred ${hn[faceRow - 1] % 2 ? 'on ' : ''}${at(hn[faceRow - 1], faceRow)}.`,
    `sew Scarf end to Body: flat, from st ${e} of Rnd ${last} to st ${e + flatW} of Rnd ${last}, pointing down.`,
    `eyes on Head: ${small ? 4 : 6} mm, between Rnds ${faceRow - 1} and ${faceRow}, either side of sts ${hn[faceRow - 1] / 2 + 1 - eyes}-${hn[faceRow - 1] / 2 + eyes}.`,
    ...[0, 1].map((k) => `eye on Body: ${small ? 4 : 5} mm, at st ${bn[b0 - 1 + 2 * k] / 2} of Rnd ${b0 + 2 * k}.`),
  ];
  const text = textOf({ title: d.title, params: p, source: 'generated (tiny village: snowman)', colours: palette(d.colours), pieces, before: ['# Safety eyes are not for children under 3: they can come off and be swallowed. Embroider the eyes and buttons for them.'],
    notes: `A snowman about ${cm(tallOf(n, m, p))} cm tall with its cap (${gauge(p)}). Work tightly.`, after: ['# Sewing up. The rounds begin at the back. The eyes and the buttons are black beads or safety eyes.', ...sew] });
  const r = (n * w * 1.08) / TAU;
  return { design: d, params: p, text, card: [], size: [2 * r, 2 * r, tallOf(n, m, p)] };
}
const tallOf = (n: number, m: number, p: ParamSet) => 0.86 * ((n + m) * W(p) * 1.08) / Math.PI + 14;

/* ------------------------------------------------------------------ lamp, fence */

export function planLamp(d: LampDesign): Plan<LampDesign> {
  const p = paramsOf(d.yarnId), w = W(p), h = H(p, 'sc'), high = d.highCm * 10;
  if (!(high >= 45 && high <= 250)) throw new VillageError('A lamp may be 4.5 to 25 cm tall.');
  const side = 4 * w, roof = 0.8 * side, room = stitchParam(p, 'tr').height + 2 * h, post = Math.max(3, Math.round((high - roof - room) / h)), z = post * h, r = (6 * w) / TAU;
  const c = pyramidCounts(5, Math.max(3, Math.round(Math.hypot(side / 2 + 2, roof) / h)));
  const pieces: PieceText[] = [
    { name: 'Foot', before: ['A small round plate. Glue a coin under it.'], lines: ['Rnd 1 (A): mr, 6 sc in ring. (6)', 'Rnd 2: 2 sc in each st around. (12)', 'Rnd 3: *sc in next st, 2 sc in next st* x6, join, fasten off. (18)'] },
    { name: 'Post', before: ['A tube to pull over a drinking straw or a pencil.'], lines: ['Foundation (A): ch 6, join with sl st in first ch.', 'Rnd 1: sc in each ch around. (6)', `Rnds 2-${post - 1}: sc in each st around. (6)`, `Rnd ${post}: sc in each st around, join, fasten off. (6)`] },
    { name: 'Lantern', before: ['Open on all four sides, over a small box of yellow paper or tracing paper. Only an LED light goes in, never a flame.'], lines: ['Foundation (A): ch 16, join with sl st in first ch.', 'Rnd 1: ch 1, sc in each ch around, join. (16)', 'Rnd 2: ch 3 (does not count as st), tr in same st, ch 1, sk next st, *tr in next st, ch 1, sk next st* x7, join. (8)', 'Rnd 3: ch 1, sc in same st, sc in next ch-1 sp, *sc in next tr, sc in next ch-1 sp* x7, join, fasten off. (16)'] },
    { name: 'Lamp roof', before: ['From its tip down, in a spiral.'], lines: lines(pyramidLines(c, () => 'B', false)) },
  ];
  const poses: Record<string, Pose> = { Foot: { on: 'disc', at: [0, 0, 1.5] }, Post: { on: 'tube', at: [0, 0, 2], r }, Lantern: { on: 'box', at: [0, 0, z], wide: side, deep: side, start: 0 }, 'Lamp roof': { on: 'pyramid', tip: [0, 0, z + room + roof], wide: side + 7, deep: side + 7, high: roof } };
  const q = side / 2 - 1.2, a = z + 0.5, b = z + room;
  const box: [number, number][] = [[-q, -q], [q, -q], [q, q], [-q, q]];
  const text = textOf({ title: d.title, params: p, source: 'generated (tiny village: lamp)', colours: palette(d.colours), pieces, before: ['# Light: only a small LED, never a candle.', NOT_FOR_BABIES], notes: `A street lamp about ${cm(high)} cm tall (${gauge(p)}). Stiffen the lantern.`,
    after: ['# Putting it together: the post stands on the foot, the lantern on the post, the roof on the lantern. Sew or glue them.'] });
  return { design: d, params: p, text, poses, size: [6 * h, 6 * h, z + room + roof], light: [[0, 0, z + room / 2]],
    card: [...box.map(([x, y], k) => { const [u, v] = box[(k + 1) % 4]; return { paper: 'light', at: [[x, y, a], [u, v, a], [u, v, b], [x, y, b]] } as Plan['card'][number]; })] };
}

export function planFence(d: FenceDesign): Plan<FenceDesign> {
  const p = paramsOf(d.yarnId), w = W(p), h = H(p, 'sc'), hd = H(p, 'dc'), n = 2 * d.posts + 1;
  if (!(d.posts >= 3 && d.posts <= 40)) throw new VillageError('A fence may have 3 to 40 gaps.');
  const list: Line[] = [
    { word: 'Row', text: `ch ${n + 1}, sc in 2nd ch from hook and each ch across, turn`, count: n, colour: 'A' },
    { word: 'Row', text: `ch 4 (counts as dc, ch 1), sk next st, dc in next st, *ch 1, sk next st, dc in next st* x${d.posts - 1}, turn`, count: d.posts + 1 },
    { word: 'Row', text: `ch 1, sc in next st, *sc in next ch-1 sp, sc in next st* x${d.posts}, turn`, count: n },
    { word: 'Row', text: `ch 1, sc in next st, picot, *sc in next 2 sts, picot* x${d.posts}, fasten off`, count: n, colour: 'B' },
  ];
  const text = textOf({ title: d.title, params: p, source: 'generated (tiny village: fence)', colours: palette(d.colours), pieces: [{ name: 'Fence', before: ['Stiffen it, or draw a thin wire through the first row, so that it stands.'], lines: lines(list) }], before: [NOT_FOR_BABIES], notes: `A fence about ${cm(n * w)} cm long and ${cm(3 * h + hd + 4)} cm high (${gauge(p)}).` });
  return { design: d, params: p, text, poses: { Fence: { on: 'plane', at: [0, 0, 1], u: [1, 0, 0], v: [0, 0, 1] } }, card: [], size: [n * w, 8, 3 * h + hd + 4] };
}

/* ------------------------------------------------------------------ the snow, a pond */

export function planGround(d: GroundDesign): Plan<GroundDesign> {
  const p = paramsOf(d.yarnId), w = stitchParam(p, 'dc').width, h = H(p, 'dc'), wide = d.wideCm * 10, long = Math.max(wide, d.longCm * 10);
  if (!(wide >= 60 && wide <= 900 && long <= 1400)) throw new VillageError('The snow may be 6 to 90 cm across.');
  const rounds = Math.max(2, Math.round((wide / 2 - H(p, 'sc')) / h)), S = long - wide >= 4 * w ? 2 * Math.round((long - wide) / w / 2) : 0, list: Line[] = [];
  for (let k = 1; k <= rounds; k++) {
    const each = k - 1, lump = d.bobbles && k > 2 && k % 3 === 0, inc = lump ? '(dc, bobble) in next st' : '2 dc in next st';
    if (!S) list.push({ word: 'Rnd', text: k === 1 ? 'mr, ch 2 (does not count as st), 12 dc in ring, join' : k === 2 ? 'ch 2 (does not count as st), 2 dc in same st, 2 dc in each st around, join' : `ch 2 (does not count as st), dc in same st, ${each - 2 > 0 ? `dc in next ${sts(each - 2)}, ` : ''}${inc}, *dc in next ${sts(each - 1)}, ${inc}* x11, join`, count: 12 * k, colour: 'A' });
    else if (k === 1) list.push({ word: 'Rnd', text: `ch ${S + 3}, 6 dc in 4th ch from hook, dc in next ${S - 2} chs, 6 dc in next ch, working along the other side of the chain, dc in next ${S - 2} chs, join`, count: 2 * (S - 2) + 12, colour: 'A' });
    else { const end = (first: boolean) => (first ? `${each === 1 ? `2 dc in same st, 2 dc in each of next 5 sts` : `dc in same st, ${each - 2 > 0 ? `dc in next ${sts(each - 2)}, ` : ''}${inc}, *dc in next ${sts(each - 1)}, ${inc}* x5`}` : each === 1 ? '2 dc in each of next 6 sts' : `*dc in next ${sts(each - 1)}, ${inc}* x6`); list.push({ word: 'Rnd', text: `ch 2 (does not count as st), ${end(true)}, dc in next ${S - 2} sts, ${end(false)}, dc in next ${S - 2} sts, join`, count: 2 * (S - 2) + 12 * k, colour: 'A' }); }
  }
  const n = list[list.length - 1].count!;
  list.push({ word: 'Rnd', text: `ch 1, sc in same st, sc in next st, picot, *sc in next 2 sts, picot* x${n / 2 - 1}, join, fasten off`, count: n });
  const L = S ? (S - 2) * w : 0, R = rounds * h + H(p, 'sc'), text = textOf({ title: d.title, params: p, source: 'generated (tiny village: snow)', colours: palette(d.colours), pieces: [{ name: 'Snow', before: ['Worked flat, in joined rounds.', ...(d.bobbles ? ['A bobble is 5 dc closed together in one stitch. Push them all to the same side: they are lumps in the snow.'] : [])], lines: lines(list) }], notes: `Snow to stand the village on, about ${cm(L + 2 * R)} x ${cm(2 * R)} cm (${gauge(p)}). Block it flat.` });
  return { design: d, params: p, text, poses: { Snow: { on: 'disc', at: [0, 0, 0], ...(L ? { long: L } : {}) } }, card: [], size: [L + 2 * R, 2 * R, 3] };
}

export function planPond(d: PondDesign): Plan<PondDesign> {
  const p = paramsOf(d.yarnId), h = H(p, 'sc'), rounds = Math.round((d.wideCm * 5) / h) - 1;
  if (!(rounds >= 3 && rounds <= 40)) throw new VillageError('A pond may be 4 to 35 cm across.');
  const list: Line[] = [];
  for (let k = 1; k <= rounds; k++) list.push({ word: 'Rnd', text: k === 1 ? 'mr, 6 sc in ring' : grow(6 * (k - 1), 6 * k), count: 6 * k, colour: 'A' });
  list.push({ word: 'Rnd', text: `*sc in next st, bobble in next st* x${3 * rounds}, join, fasten off`, count: 6 * rounds, colour: 'B' });
  const R = (rounds + 1) * h, text = textOf({ title: d.title, params: p, source: 'generated (tiny village: pond)', colours: palette(d.colours), pieces: [{ name: 'Pond', before: ['Worked flat, in a spiral. Bobbles of snow lie round the ice.'], lines: lines(list) }], notes: `A frozen pond about ${cm(2 * R)} cm across (${gauge(p)}).` });
  return { design: d, params: p, text, poses: { Pond: { on: 'disc', at: [0, 0, 0.5] } }, card: [], size: [2 * R, 2 * R, 5] };
}
