/**
 * Houses worked over a card form: walls in rounds from the ground up, gables in rows on top of them, a roof from the ridge down or a
 * pyramid from its tip, a chimney, a door. What is measured here is the card; the lace is made to fit it.
 */
import { hookLabel } from '../amigurumi';
import { paramSetById, stitchParam } from '../params';
import { same } from '../sim/detmath';
import { VillageError, type CardFace, type HouseDesign, type PieceText, type Plan, type Pose, type V3 } from './types';
import { aroundOf, LEAD, SIDES, spread, WINDOW, wallLines, type Side, type WallSpec, type Window } from './walls';
import { gableLines, gableRise, H, pyramidCounts, pyramidLines, roofLines, steppedLines, tilePitch, tileWidth, W } from './roof';
import { lines, sts, type Line } from './words';
import { cutHouse, type CutSpec } from './cut';
import { sourceOf } from './code';
import { textOf } from './text';

export const KEYS = { wall: 'A', base: 'B', roof: 'C', snow: 'D', door: 'E', green: 'F', tile: 'G' } as const;
/** Rounds of one storey below its windows' lintel, and what one storey more adds. */
const DOOR = 5;
/** How steep a gable is: the share of its rows with a decrease at both ends. */
const STEEP = { cottage: 0.75, town: 0.8, church: 0.6, shop: 1 } as const;
/** The lace stands off the card by this much (mm). */
export const OFF = 1.2;

export interface HouseShape { wide: number; deep: number; walls: number; rise: number; rounds: number; along: 'x' | 'y' }

/** Rounds of the walls: a base, then for every storey a plain round and its windows, and one that closes the last. */
export const wallRounds = (d: Pick<HouseDesign, 'storeys' | 'window'>) => 1 + d.storeys * (1 + WINDOW[d.window].rounds) + 1;

/** Windows of all sides. The front has the door on the ground: a window stands beside it where there is room. */
export function windowsOf(d: HouseDesign): { windows: Window[]; door: number } {
  const out: Window[] = [], kind = d.window, { wide, rounds } = WINDOW[kind], small = d.kind === 'shop' && d.window === 'wide' ? 'panes' as const : kind;
  const put = (side: Side, at: number, storey: number, k = kind) => out.push({ side, at, from: 2 + storey * (1 + rounds), rounds: WINDOW[k].rounds, kind: k });
  const room = d.front - DOOR - 3 >= wide;
  // the front runs from right to left, as seen from outside
  let door = Math.floor((d.front - DOOR) / 2);
  if (d.kind === 'church') door = -1;
  else if (room) { const free = d.front - DOOR - wide, e = Math.floor(free / 3), m = free - 2 * e; door = d.door === 'left' ? d.front - e - DOOR : e; put('front', d.door === 'left' ? e : e + DOOR + m, 0); }
  for (let s = 1; s < d.storeys; s++) for (const at of spread(d.front, WINDOW[small].wide, 3, 1)) put('front', at, s, small);
  for (let s = 0; s < d.storeys; s++) for (const side of ['right', 'left', 'back'] as const) {
    if (side === 'back' && d.kind === 'church' && s === 0) { for (const at of spread(d.front, WINDOW[small].wide, 1)) put(side, at, s, small); continue; }
    for (const at of spread(side === 'back' ? d.front : d.side, WINDOW[small].wide, 4)) put(side, at, s, small);
  }
  return { windows: out, door };
}

/** How high a pyramid stands on a house this wide: town houses have the steeper ones. */
const hipHigh = (kind: HouseDesign['kind'], wide: number) => (kind === 'town' ? 0.95 : kind === 'shop' ? 0.62 : 0.72) * wide;
const TOWER = { front: 9, side: 9 } as const;

export function planHouse(d: HouseDesign): Plan<HouseDesign> {
  const params = paramSetById(d.yarnId);
  if (!params) throw new VillageError('Choose a yarn first.');
  if (d.front % 2 === 0 || d.front < 9 || d.front > 31) throw new VillageError('The front takes an odd number of stitches from 9 to 31.');
  if (d.side < 7 || d.side > 41 || (d.roof === 'side' && d.side % 2 === 0)) throw new VillageError('A side takes from 7 to 41 stitches, an odd number where it carries a gable.');
  if (!(d.storeys >= 1 && d.storeys <= 4)) throw new VillageError('Choose one to four storeys.');
  const w = W(params), hd = H(params, 'dc'), hs = H(params, 'sc'), wide = (d.front + 1) * w, deep = (d.side + 1) * w, K = KEYS;
  const gables = d.roof === 'side' ? (['right', 'left'] as const) : d.roof === 'hip' ? [] : (['back', 'front'] as const), start: Side = d.roof === 'side' ? 'back' : 'left';
  const { windows, door } = windowsOf(d), rounds = wallRounds(d), walls = rounds * hd;
  const spec: WallSpec = { count: { back: d.front, right: d.side, front: d.front, left: d.side }, start, rounds, windows, colour: (r) => (r === 0 ? K.base : K.wall) };
  const pieces: PieceText[] = [], poses: Record<string, Pose> = {}, card: CardFace[] = [];
  const perimeter = 2 * (wide + deep), corner = (s: Side) => [0, wide, wide + deep, 2 * wide + deep][SIDES.indexOf(s)];
  pieces.push({ name: 'Walls', before: [
    'From the ground up, in joined rounds, the right side outside. The front post stitches make the four corners.',
    `The round begins on the ${start === 'left' ? 'left side, close to the back' : 'back, close to the right'} corner, where the join hardly shows.`,
    ...(windows.length ? ['The chains leave the windows open. Pull them out square when you stiffen the walls.'] : [])],
    lines: [`Foundation (${K.base}): ch ${aroundOf(spec)}, join with sl st in first ch.`, ...lines(wallLines(spec).map((l) => ({ ...l, colour: l.colour })))] });
  poses.Walls = { on: 'box', at: [0, 0, 0], wide: wide + 2 * OFF, deep: deep + 2 * OFF, card: { wide, deep }, start: corner(start === 'left' ? 'back' : 'right') - LEAD * w };

  /* gables */
  const span = d.roof === 'side' ? d.side : d.front, half = ((span + 1) * w) / 2;
  let rise = 0;
  const place = { back: { at: [0, deep / 2 + OFF, walls], u: [1, 0, 0] }, front: { at: [0, -deep / 2 - OFF, walls], u: [1, 0, 0] }, right: { at: [wide / 2 + OFF, 0, walls], u: [0, 1, 0] }, left: { at: [-wide / 2 - OFF, 0, walls], u: [0, 1, 0] } } as const;
  gables.forEach((s, k) => {
    // stitches of the last round before the first corner of this side
    const order = [1, 2, 3, 4].map((j) => SIDES[(SIDES.indexOf(start) + j) % 4]);
    let before = LEAD;
    for (const q of order) { if (q === s) break; before += 1 + spec.count[q]; }
    before++;
    const n = span, first = `sk next ${before} sts of Rnd ${rounds} of Walls, sc in next ${n} sts of Rnd ${rounds} of Walls`;
    const g = d.roof === 'stepped' ? steppedLines(n, first, K.wall) : gableLines(n, STEEP[d.kind], first, K.wall, s === 'front' && d.kind !== 'church');
    rise = gableRise(n, STEEP[d.kind], hs);
    const name = `${s[0].toUpperCase()}${s.slice(1)} gable`;
    pieces.push({ name, before: [k ? `The gable ${s === 'front' ? 'over the front' : 'on the other side'}, made in the same way.` : `Hold the walls with the right side facing you and the last round up. The gable stands on the ${s === 'back' ? 'back' : 'right side'}, between its corners: count from the start of the round.`],
      lines: lines(g.lines) });
    const q = place[s];
    poses[name] = { on: 'plane', at: [...q.at] as V3, u: [...q.u] as V3, v: [0, 0, 1], grown: true };
  });
  if (d.roof === 'stepped') {
    // the roof lies behind the steps and touches their inner corners
    rise = (half - 0.5 * w) * (hs / w);
  }

  /* the roof */
  let roofLong = 0;
  const alongY = d.roof !== 'side', long = alongY ? deep : wide;
  if (d.roof === 'hip') hip(d, pieces, poses, card, { at: [0, 0, walls], wide, deep, end: 0 }, 'Roof');
  else {
    const down = Math.hypot(half, rise), pitch = tilePitch(d.tiles, params), over = d.roof === 'stepped' ? 2 : 7;
    const n = tileWidth(d.tiles, d.roof === 'stepped' ? Math.floor((long - 2) / w) : Math.round(long / w) + 2), rows = Math.max(3, Math.round((down + over - hs) / pitch));
    const r = roofLines(d.tiles, n, rows, d.snow, K.roof, K.tile, K.snow);
    pieces.push({ name: 'Roof', before: ['From the ridge down to the eaves, first one slope, then the other.'], lines: lines(r.lines) });
    const c = half / down, s = rise / down, lift = 6.2 / c;
    poses.Roof = { on: 'slopes', at: [0, 0, walls + rise + lift], along: alongY ? [0, 1, 0] : [1, 0, 0], a: alongY ? [c, 0, -s] : [0, -c, -s], b: alongY ? [-c, 0, -s] : [0, c, -s], second: r.second };
    roofLong = n * w - 3; const e = roofLong / 2, reach = (down + 3) / down, X = half * reach, top = walls + rise + 4.7 / c, Z = top - rise * reach;
    for (const g of [1, -1]) card.push({ paper: 'roof', at: alongY ? [[0, -e, top], [g * X, -e, Z], [g * X, e, Z], [0, e, top]] : [[-e, 0, top], [-e, g * X, Z], [e, g * X, Z], [e, 0, top]] });
    if (d.chimney) chimney(d, pieces, poses, { x: 0.42 * down, down, half, rise, top, alongY, long, params: { w, hs } });
  }

  /* the card walls with their gables, and the lit windows */
  const g0 = d.roof === 'hip' ? 0 : rise, tip = (s: Side): V3[] => (gables as readonly Side[]).includes(s) ? [s === 'front' || s === 'back' ? [0, s === 'front' ? -deep / 2 : deep / 2, walls + g0 - 1] : [s === 'right' ? wide / 2 : -wide / 2, 0, walls + g0 - 1]] : [];
  const a = wide / 2, b = deep / 2;
  card.push({ paper: 'wall', at: [[-a, -b, 1.5], [a, -b, 1.5], [a, -b, walls], ...tip('front'), [-a, -b, walls]] }, { paper: 'wall', at: [[a, b, 1.5], [-a, b, 1.5], [-a, b, walls], ...tip('back'), [a, b, walls]] },
    { paper: 'wall', at: [[a, -b, 1.5], [a, b, 1.5], [a, b, walls], ...tip('right'), [a, -b, walls]] }, { paper: 'wall', at: [[-a, b, 1.5], [-a, -b, 1.5], [-a, -b, walls], ...tip('left'), [-a, b, walls]] });

  /* the door */
  if (door >= 0) {
    const x = wide / 2 - (door + 1 + (DOOR - 1) / 2) * w;
    putDoor(pieces, poses, [x, -b - OFF - 1.6, 0], params, 3.3 * hd, `Sew the door to the front, its foot at the ground, over stitches ${door + 1} to ${door + DOOR} of the front, counted from its right corner.`);
    if (d.wreath) putWreath(pieces, poses, [x, -b - OFF - 4.2, 2.35 * hd], w, hs, 'Sew the wreath to the door.');
  }
  let front = -b, spire: CutSpec['tower'] = null;
  if (d.kind === 'church') { const t = tower(d, pieces, poses, card, -b); front = t.front; spire = t.cut; }
  if (d.awning && door >= 0) awning(d, pieces, poses, wide, b, 4.7 * hd, w, hs);

  const size: V3 = [wide + (d.roof === 'side' ? 0 : 14), b - front + 14, Math.max(...Object.values(poses).map(topOf), walls + rise)];
  const knob = poses.Door as { at: V3 } | undefined, knots = knob ? [{ at: [knob.at[0] + 1.5 * w, knob.at[1] - 2.6, (d.wreath && d.kind !== 'church' ? 0.8 : 1.5) * hd] as V3, mm: 4.2, hex: '#E0B04A' }] : [];
  const plan: Plan<HouseDesign> = { design: d, params, text: '', poses, card, size, knots, light: [[0, 0, 0.35 * walls]] };
  plan.cut = cutHouse(d, { wide, deep, walls, rise, half, gables, windows, roof: roofLong, tower: spire, hip: hipHigh(d.kind, wide), w, hd });
  const cm = (mm: number) => String(+(mm / 10).toFixed(1));
  plan.text = textOf({ title: d.title, params, source: sourceOf(d), colours: (Object.keys(K) as (keyof typeof K)[]).map((k) => ({ key: K[k], ink: d.colours[k] })), pieces,
    notes: `A house over a form of card. About ${cm(wide)} x ${cm(b - front)} cm on the ground and ${cm(size[2])} cm tall (an estimate: check your gauge, ${+(100 / w).toFixed(1)} sts x ${+(100 / hs).toFixed(1)} rows = 10 cm in sc). Hook ${hookLabel(params.hook_mm)}. Cut the card after you have measured your walls.`,
    before: ['# Light: only an LED tea light, never a candle. Yarn, card and stiffener burn.', '# Not a toy for children under 3: small parts can come off.'],
    after: after(d) });
  return plan;
}

const topOf = (p: Pose): number => (p.on === 'pyramid' ? p.tip[2] : p.on === 'box' && p.down ? p.at[2] : 0);

function after(d: HouseDesign): string[] {
  return [
    '# Putting it together',
    '# 1. Stiffen the pieces: fabric stiffener, or sugar water (2 parts sugar, 1 part water). Pat them flat and let the roof dry over the folded roof of card.',
    `# 2. Cut the form from card and cut the windows out; tracing paper behind them spreads the light. Leave the bottom open for the light.`,
    `# 3. Pull the walls over the form with a post stitch on every corner, and hold ${d.roof === 'hip' ? 'them' : 'walls and gables'} with a few drops of glue.`,
    `# 4. ${d.roof === 'hip' ? 'Set the roof on top and sew or glue it to the last round of the walls.' : 'Lay the roof over the fold and sew or glue it on along the gables. The scalloped edges are the eaves.'}`.replace('The scalloped edges are the eaves.', d.tiles === 'scales' ? 'The scalloped edges are the eaves.' : 'The last rows are the eaves.'),
  ];
}

function hip(d: HouseDesign, pieces: PieceText[], poses: Record<string, Pose>, card: CardFace[], o: { at: V3; wide: number; deep: number; end: number; tall?: number }, name: string) {
  const params = paramSetById(d.yarnId)!, w = W(params), hs = H(params, 'sc'), K = KEYS;
  const over = 6, a = o.wide / 2 + over, tall = o.tall ?? hipHigh(d.kind, o.wide), down = Math.hypot(a, tall), rounds = Math.round(down / hs) - 1;
  const c = pyramidCounts(Math.round((2 * a) / w), rounds), top = d.snow === 'ridge' || d.snow === 'both' ? Math.max(2, Math.round(rounds * 0.25)) : 0, low = d.snow === 'eaves' || d.snow === 'both';
  pieces.push({ name, before: ['A pyramid from its tip down, in a spiral: do not join. Every increase lies on one of the four ridges, which run a little round the roof; pull them to the corners of the card.'],
    lines: lines(pyramidLines(c, (k) => (k < top || (low && k >= rounds - 1) ? K.snow : Math.floor(k / 2) % 2 ? K.tile : K.roof), true)) });
  // (clear of the last round of the walls, which stands a little outside the card)
  const z = o.at[2] + tall - ((over - 3) * tall) / a + OFF + 2.5, foot = z - tall;
  poses[name] = { on: 'pyramid', tip: [o.at[0], o.at[1], z], wide: 2 * a, deep: 2 * a * (o.deep / o.wide), high: tall };
  const A = a - 1.5, B = A * (o.deep / o.wide), zz = foot - OFF + 1, T: V3 = [o.at[0], o.at[1], z - OFF];
  const q: V3[] = [[-A, -B, zz], [A, -B, zz], [A, B, zz], [-A, B, zz]].map(([x, y, h]) => [x + o.at[0], y + o.at[1], h] as V3);
  q.forEach((p, i) => card.push({ paper: 'roof', at: [p, q[(i + 1) % 4], T] }));
}

/** A door in rows from the ground up, round at the top. */
function putDoor(pieces: PieceText[], poses: Record<string, Pose>, at: V3, params: Plan['params'], high: number, say: string) {
  const rows = Math.max(4, Math.round(high / H(params, 'sc'))), list: Line[] = [{ word: 'Row', text: `ch ${DOOR + 1}, sc in 2nd ch from hook and each ch across, turn`, count: DOOR, colour: KEYS.door }];
  for (let k = 1; k < rows - 1; k++) list.push({ word: 'Row', text: 'ch 1, sc in each st across, turn', count: DOOR });
  list.push({ word: 'Row', text: 'ch 1, sc2tog, sc in next st, sc2tog, fasten off', count: 3 });
  pieces.push({ name: 'Door', before: [say, 'A knot of yellow yarn makes the handle.'], lines: lines(list) });
  poses.Door = { on: 'plane', at, u: [1, 0, 0], v: [0, 0, 1] };
}
function putWreath(pieces: PieceText[], poses: Record<string, Pose>, at: V3, w: number, hs: number, say: string) {
  pieces.push({ name: 'Wreath', before: [say], lines: [`Rnd 1 (${KEYS.green}): ch 8, join to form ring, ch 1, 14 sc in ring, join, fasten off. (14)`] });
  poses.Wreath = { on: 'ring', at, r: 1.25 * w, n: [0, -1, 0] };
  void hs;
}

/** A chimney from its top down; the low side ends in a few shorter rows, so that it stands on the slope. */
function chimney(d: HouseDesign, pieces: PieceText[], poses: Record<string, Pose>, o: { x: number; down: number; half: number; rise: number; top: number; alongY: boolean; long: number; params: { w: number; hs: number } }) {
  const { w, hs } = o.params, K = KEYS, side = 3 * w, tan = o.rise / o.half, foot = Math.max(1, Math.round((side * tan) / hs)), c = [9];
  for (let k = 1; k <= foot; k++) c.push(Math.max(3, 9 - 2 * Math.round((3 * k) / foot)));
  const c0 = o.x * (o.half / o.down), z0 = o.top - o.x * (o.rise / o.down), high = z0 + (side / 2) * tan, rounds = Math.max(3, Math.round((o.top + 4 - high) / hs)), top = high + rounds * hs;
  const list: Line[] = [{ word: 'Rnd', text: 'sc in each ch around', count: 12, colour: d.snow === 'none' ? K.base : K.snow }];
  for (let k = 1; k < rounds; k++) list.push({ word: 'Rnd', text: 'sc in each st around', count: 12, colour: K.base });
  const low: Line[] = [{ word: 'Row', text: `sc in next 9 sts of Rnd ${rounds} of Chimney, turn`, count: 9, colour: K.base }];
  for (let k = 1; k <= foot; k++) { const m = c[k - 1], less = (m - c[k]) / 2, end = k === foot ? 'fasten off' : 'turn'; low.push({ word: 'Row', text: less === 0 ? `ch 1, sc in each st across, ${end}` : less === 1 ? `ch 1, sc2tog, sc in next ${sts(m - 4)}, sc2tog, ${end}` : `ch 1, sc3tog, sc in next ${sts(m - 6)}, sc3tog, ${end}`, count: c[k] }); }
  pieces.push({ name: 'Chimney', before: ['From its top down, in a spiral. Sew it to the roof near the ridge, over a small block of card or a cork.'], lines: [`Foundation (${d.snow === 'none' ? K.base : K.snow}): ch 12, join with sl st in first ch.`, ...lines(list)] },
    { name: 'Chimney foot', before: ['Three sides of the chimney go on, for the side that looks down the roof.'], lines: lines(low) });
  const y = 0.24 * o.long, box = { on: 'box', at: o.alongY ? [c0, y, top] : [y, -c0, top], wide: side, deep: side, start: 0.5 * w, down: true, turn: o.alongY ? 1 : 0 } as const;
  poses.Chimney = { ...box, at: [...box.at] as V3 };
  poses['Chimney foot'] = { ...box, at: [...box.at] as V3, on: 'box', grown: true };
}

/** An awning worked from side to side, so that its stripes run down it. */
function awning(d: HouseDesign, pieces: PieceText[], poses: Record<string, Pose>, wide: number, b: number, z: number, w: number, hs: number) {
  const rows = 2 * Math.round((wide - 4) / hs / 4) * 2 + 2, K = KEYS, list: Line[] = [{ word: 'Row', text: 'ch 5, sc in 2nd ch from hook and each ch across, turn', count: 4, colour: K.roof }];
  for (let k = 1; k < rows; k++) list.push({ word: 'Row', text: `ch 1, sc in each st across${k === rows - 1 ? ', fasten off' : ', turn'}`, count: 4, colour: Math.floor(k / 2) % 2 ? K.snow : K.roof });
  pieces.push({ name: 'Awning', before: ['Worked from side to side. Sew one long edge to the front above the door and the window, and stiffen it so that it stands out.'], lines: lines(list) });
  const c = 0.78, s = Math.sqrt(1 - c * c);
  poses.Awning = { on: 'plane', at: [(-rows * hs) / 2, -b - OFF - 1.5 - 2 * w * c, z - 2 * w * s], u: [0, -c, -s], v: [1, 0, 0] };
}

/** The tower of a church in front of it; returns how far forward it stands. */
function tower(d: HouseDesign, pieces: PieceText[], poses: Record<string, Pose>, card: CardFace[], front: number): { front: number; cut: NonNullable<CutSpec['tower']> } {
  const params = paramSetById(d.yarnId)!, w = W(params), hd = H(params, 'dc'), K = KEYS, wide = (TOWER.front + 1) * w, deep = (TOWER.side + 1) * w, y = front - deep / 2 - 1;
  const rounds = wallRounds(d) + 5, from = rounds - 4, sides = ['front', 'left', 'right'] as const;
  const spec: WallSpec = { count: { back: TOWER.front, front: TOWER.front, left: TOWER.side, right: TOWER.side }, start: 'left', rounds, colour: (r) => (r === 0 ? K.base : r === rounds - 1 && d.snow !== 'none' ? K.snow : K.wall),
    windows: sides.map((side): Window => ({ side, at: 2, from, rounds: 3, kind: 'tall' })) };
  pieces.push({ name: 'Tower', before: ['Like the walls, only narrower and taller. It stands in front of them.'], lines: [`Foundation (${K.base}): ch ${aroundOf(spec)}, join with sl st in first ch.`, ...lines(wallLines(spec))] });
  poses.Tower = { on: 'box', at: [0, y, 0], wide: wide + 2 * OFF, deep: deep + 2 * OFF, card: { wide, deep }, start: -LEAD * w };
  const a = wide / 2, b = deep / 2, z = rounds * hd;
  for (const [p, q] of [[[-a, -b], [a, -b]], [[a, b], [-a, b]], [[a, -b], [a, b]], [[-a, b], [-a, -b]]]) card.push({ paper: 'wall', at: [[p[0], p[1] + y, 1.5], [q[0], q[1] + y, 1.5], [q[0], q[1] + y, z], [p[0], p[1] + y, z]] });
  hip(d, pieces, poses, card, { at: [0, y, z], wide, deep, end: 0, tall: 1.75 * wide }, 'Spire');
  putDoor(pieces, poses, [0, y - b - OFF - 1.6, 0], params, 3.6 * hd, 'Sew the door to the middle of the front of the tower, its foot at the ground.');
  if (d.wreath) putWreath(pieces, poses, [0, y - b - OFF - 1.8, 5.2 * hd], w, H(params, 'sc'), 'Sew the wreath to the tower above the door.');
  return { front: y - b, cut: { wide, deep, walls: z, windows: spec.windows, spire: 1.75 * wide } };
}
export const widthOfHouse = (d: HouseDesign) => same(((d.front + 1) * stitchParam(paramSetById(d.yarnId)!, 'sc').width) / 10);
