/** A whole village: which pieces there are, and where each stands on the snow. Whole millimetres and whole degrees only. */
import { prng } from '../generate';
import { SPECIES, type Species } from '../animal';
import { fence, ground, house, HOUSE_RANGE, HOUSE_SETS, inYarn, lamp, pond, scaleOf, snowman, SNOWMAN_COLOURS, tidy, tree, TREE_COLOURS, villager, VILLAGE_YARN } from './sets';
import { SNOWS, TILES, type HouseDesign, type HouseKind, type PieceDesign } from './types';

/** A piece on the snow: `piece` is its place in the list of designs; x to the right, z to the front (mm), turned against the clock from above. */
export interface Stand { id: string; piece: number; x: number; z: number; turn: number }
export interface Village { title: string; pieces: PieceDesign[]; stands: Stand[]; /** the number it was drawn from */ seed?: number }

/** Released 2026-12-25: a number gives the same house and the same village for good (release.test.ts). */
export const VILLAGE_GENERATOR_VERSION = 1;

type Put = [d: PieceDesign, x: number, z: number, turn?: number];
/** Builds a village from what stands where; equal designs become one piece made several times. The snow lies in the middle. */
export function villageOf(title: string, puts: Put[], seed?: number): Village {
  const pieces: PieceDesign[] = [], key: string[] = [], stands: Stand[] = [];
  puts.forEach(([d, x, z, turn = 0], k) => { const j = JSON.stringify({ ...d, title: '' }); let p = key.indexOf(j); if (p < 0) { p = pieces.length; pieces.push(d); key.push(j); } stands.push({ id: `s${k + 1}`, piece: p, x: Math.round(x), z: Math.round(z), turn: Math.round(turn) }); });
  return { title, pieces, stands, ...(seed === undefined ? {} : { seed }) };
}

/** The villages to start from. */
export const READY: readonly { id: string; label: string; say: string; make: () => Village }[] = [
  { id: 'first', label: 'First snow', say: 'A cottage, two firs and a snowman', make: () => villageOf('First snow', [[ground(26, 26), 0, 0], [house('cottage', 'cream'), -26, -26, 12], [tree('frilled', 12), 70, -48], [tree('snowy', 8), 92, 22], [snowman(24), 40, 74, -14]]) },
  { id: 'green', label: 'Round the pond', say: 'Three houses, a pond and a cat', make: () => villageOf('Round the pond', [[ground(38, 50), 0, 0], [house('cottage', 'pine', { roof: 'side', front: 19, side: 13, tiles: 'loops', window: 'curtain' }), -140, -48, 32], [house('cottage', 'cream'), 8, -88, 0], [house('cottage', 'sky', { front: 15, tiles: 'snow', door: 'right' }), 146, -42, -34], [pond(10), 10, 62], [lamp(), 78, 22], [tree('snowy', 13), -84, -132], [tree('frilled', 9), 96, -124], [snowman(24), -76, 62, 24], [villager('cat', 6), 96, 84, -20]]) },
  { id: 'church', label: 'Christmas Eve', say: 'A church, a shop, town houses and lamps', make: () => villageOf('Christmas Eve', [[ground(42, 62), 0, 0], [house('church', 'cream'), 0, -96, 0], [house('town', 'falu'), -124, -92, 8], [house('town', 'sky', { front: 11, storeys: 2 }), -208, -62, 26], [house('shop', 'pine'), 148, -76, -14], [lamp(), -64, 38], [lamp(), 74, 38], [tree('snowy', 16), 216, 10], [tree('frilled', 11), -226, 34], [snowman(30), 128, 74, -18], [fence(8), -132, 92, 6], [villager('bear', 6), -26, 104, 8]]) },
  { id: 'sweets', label: 'Gingerbread lane', say: 'Sweet houses in a row', make: () => villageOf('Gingerbread lane', [[ground(32, 62), 0, 0], [house('cottage', 'ginger'), -186, -34, 12], [house('town', 'mint', { storeys: 2, tiles: 'scales' }), -80, -48, 3], [house('shop', 'ginger', { tiles: 'loops' }), 46, -46, -2], [house('cottage', 'lilac', { front: 15, tiles: 'snow' }), 184, -36, -14], [tree('slim', 12, 'berry'), -134, -112], [tree('slim', 10, 'berry'), 122, -108], [fence(10), -96, 74, 4], [lamp(), 10, 62], [snowman(24, 'pink'), 88, 72, -8], [villager('bunny', 6), 150, 80, -16]]) },
  { id: 'forest', label: 'Deep in the woods', say: 'One small house and many firs', make: () => villageOf('Deep in the woods', [[ground(42, 50), 0, 0], [house('cottage', 'falu', { tiles: 'ribs', snow: 'both' }), -8, -28, 8], [tree('snowy', 16), -130, -58], [tree('frilled', 13), -72, -146], [tree('snowy', 12), 62, -140], [tree('frilled', 16), 140, -60], [tree('frilled', 9), -150, 50], [tree('snowy', 9), 130, 52], [villager('fox', 6), 58, 76, -24], [villager('bear', 7), -62, 80, 20]]) },
];

/* ------------------------------------------------------------------ how much room things take */

/** Radius of the round place a piece takes on the ground (mm), from its choices alone. */
export function footprint(d: PieceDesign): number {
  const w = 5 * (d.what === 'animal' || d.what === 'text' || d.what === 'ground' ? 1 : scaleOf(d.yarnId));
  switch (d.what) {
    case 'house': { const a = (d.front + 1) * w + 8, b = (d.side + 1) * w + 8 + (d.kind === 'church' ? 10 * w : 0); return Math.round(0.5 * Math.sqrt(a * a + b * b)); }
    case 'tree': return Math.round(d.highCm * 10 * (d.kind === 'slim' ? 0.24 : 0.41));
    case 'snowman': return Math.round((d.round * w) / 5.8);
    case 'lamp': return 15; case 'fence': return Math.round((2 * d.posts + 1) * w * 0.5);
    case 'pond': return Math.round(d.wideCm * 5); case 'ground': return 0;
    case 'animal': return Math.round(d.animal.sizeCm * 3.6); case 'text': return 42;
  }
}

/* ------------------------------------------------------------------ surprises */

export type Rand = () => number;
/** A generator of its own for every number, so that near numbers give villages that have nothing in common. */
export const drawnFrom = (seed: number, salt: number): Rand => prng((Math.imul(seed >>> 0, 0x9e3779b1) ^ salt) >>> 0);
const pick = <T>(r: Rand, of: readonly T[]): T => of[Math.min(of.length - 1, Math.floor(r() * of.length))];
const between = (r: Rand, a: number, b: number) => a + Math.floor(r() * (b - a + 1));

export interface HouseKeep { kind?: HouseKind; colours?: HouseDesign['colours']; yarnId?: string }
export function randomHouse(seed: number, keep: HouseKeep = {}): HouseDesign { return { ...drawHouse(drawnFrom(seed, 0x40), keep), seed }; }
function drawHouse(r: Rand, keep: HouseKeep = {}): HouseDesign {
  const kind = keep.kind ?? pick(r, ['cottage', 'cottage', 'cottage', 'town', 'town', 'shop', 'church'] as const), z = HOUSE_RANGE[kind], s = pick(r, HOUSE_SETS);
  const d = tidy(house(kind, s.id, { front: pick(r, z.front), side: pick(r, z.side), storeys: pick(r, z.storeys), window: pick(r, z.windows), roof: r() < 0.2 && z.roofs.includes('hip') ? 'hip' : pick(r, z.roofs.filter((x) => x !== 'hip')), tiles: pick(r, TILES), snow: pick(r, [...SNOWS, 'both', 'both']), door: pick(r, ['left', 'right'] as const), chimney: r() < 0.75, wreath: r() < 0.7, awning: r() < 0.8 }, keep.yarnId ?? VILLAGE_YARN));
  return keep.colours ? { ...d, colours: keep.colours } : d;
}

const NAMES_A = ['Bramble', 'Thimble', 'Robin', 'Button', 'Candle', 'Holly', 'Mitten', 'Nutmeg', 'Clover', 'Bobbin', 'Juniper', 'Sleigh', 'Acorn', 'Skein', 'Lantern', 'Puddle', 'Chestnut', 'Wool'] as const, NAMES_B = ['Hollow', 'Green', 'Corner', 'Hill', 'End', 'Bottom', 'Lane', 'Wick', 'Bridge', 'Nook', 'Common', 'Dale'] as const;
const FRIENDS: readonly Species[] = SPECIES.filter((s) => !['octopus', 'whale', 'elephant', 'turtle'].includes(s));

/** A village drawn from a number: houses in a bow at the back, trees behind and at the ends, the small things in front. */
export function randomVillage(seed: number, yarnId: string = VILLAGE_YARN): Village {
  const r = drawnFrom(seed, 0x71), n = pick(r, [2, 3, 3, 4, 4, 5]), kinds: HouseKind[] = ['cottage'], f = scaleOf(yarnId);
  // at most one church and one shop, and always a cottage
  while (kinds.length < n) { const k = pick(r, ['cottage', 'cottage', 'town', 'town', 'shop', 'church'] as const); if ((k === 'church' || k === 'shop') && kinds.includes(k)) continue; kinds.splice(Math.floor(r() * (kinds.length + 1)), 0, k); }
  const houses: HouseDesign[] = [], used = new Set<string>();
  for (const kind of kinds) { let d = drawHouse(r, { kind }); for (let t = 0; t < 6 && used.has(d.colours.wall.hex); t++) d = drawHouse(r, { kind }); used.add(d.colours.wall.hex); houses.push(d); }
  const puts: Put[] = [], taken: { x: number; z: number; r: number }[] = [], gap = 8;
  const free = (x: number, z: number, q: number) => taken.every((t) => (t.x - x) * (t.x - x) + (t.z - z) * (t.z - z) >= (t.r + q + gap) * (t.r + q + gap));
  const put = (d: PieceDesign, x: number, z: number, turn: number, q = footprint(d)) => { puts.push([d, x, z, turn]); taken.push({ x, z, r: q }); };
  // the houses side by side, the outer ones further forward and turned to the middle
  const wide = houses.map((d) => 2 * 0.8 * footprint(d)), all = wide.reduce((s, q) => s + q, 0) + 12 * (n - 1); let at = -all / 2;
  houses.forEach((d, k) => { const x = at + wide[k] / 2, u = x / Math.max(1, all / 2); at += wide[k] + 12; put(d, x, -70 + 46 * u * u + (d.kind === 'church' ? -20 : 0), Math.round(-24 * u) + between(r, -4, 4), 0.8 * footprint(d)); });
  const half = all / 2, some = (d: PieceDesign, x0: number, x1: number, z0: number, z1: number, turn = 0) => {
    const q = footprint(d);
    for (let t = 0; t < 40; t++) { const x = between(r, Math.round(x0), Math.round(x1)), z = between(r, Math.round(z0), Math.round(z1)); if (free(x, z, q)) { put(d, x, z, turn || Math.round(-0.12 * x)); return; } }
  };
  const treeSet = pick(r, TREE_COLOURS).id, kindsOfTree = pick(r, [['frilled', 'snowy'], ['snowy', 'slim'], ['frilled', 'slim'], ['snowy', 'snowy']] as const);
  if (r() < 0.45) some(pond(pick(r, [8, 9, 10, 11])), -40, 40, 50, 80);
  for (let k = 0, m = between(r, 3, 5); k < m; k++) { const d = tree(kindsOfTree[k % 2], pick(r, [8, 10, 12, 15]), kindsOfTree[k % 2] === 'snowy' && treeSet === 'fir' ? 'snow' : treeSet), left = k % 2 === 0; some(d, left ? -half - 30 : half - 30, left ? -half + 30 : half + 30, k < 2 ? -70 : -20, k < 2 ? 0 : 90); }
  for (let k = 0, m = between(r, 1, 2); k < m; k++) some(lamp(pick(r, [8, 9, 10])), -half * 0.7, half * 0.7, 20, 60, 0);
  some(snowman(pick(r, [24, 24, 30]), pick(r, SNOWMAN_COLOURS).id), -half * 0.8, half * 0.8, 60, 105);
  if (r() < 0.5) some(fence(pick(r, [6, 8, 10])), -half * 0.6, half * 0.6, 80, 115, between(r, 1, 8));
  for (let k = 0, m = between(r, 1, 2), last = ''; k < m; k++) { const of = FRIENDS.filter((s) => s !== last), who = pick(r, of); last = who; some(villager(who, pick(r, [6, 7, 7, 8])), -half * 0.9, half * 0.9, 55, 115); }
  // snow under it all, a little wider than what stands on it
  let X = 0, Z = 0; for (const t of taken) { X = Math.max(X, Math.abs(t.x) + t.r); Z = Math.max(Z, Math.abs(t.z) + t.r); }
  const across = Math.round((2 * Z + 24) / 10), along = Math.max(across, Math.round((2 * X + 40) / 10));
  const v = villageOf(`${pick(r, NAMES_A)} ${pick(r, NAMES_B)}`, [[ground(across, along), 0, 0], ...puts], seed);
  return yarnId === VILLAGE_YARN ? v : yarned(v, yarnId, f);
}

/** The whole village in another yarn: everything of card and lace grows or shrinks, and moves with it. The animals stay as they are. */
export function yarned(v: Village, yarnId: string, f?: number): Village {
  const now = yarnOf(v), k = f ?? scaleOf(yarnId) / scaleOf(now);
  return { ...v, pieces: v.pieces.map((d) => (d.what === 'ground' ? ground(d.wideCm / scaleOf(now), d.longCm / scaleOf(now), yarnId) : inYarn(d, yarnId))), stands: v.stands.map((s) => ({ ...s, x: Math.round(s.x * k), z: Math.round(s.z * k) })) };
}
/** The yarn most of the village is made in. */
export const yarnOf = (v: Village): string => v.pieces.find((d) => d.what === 'house' || d.what === 'tree' || d.what === 'fence')?.yarnId ?? VILLAGE_YARN;

/* ------------------------------------------------------------------ changes */

const fresh = (v: Village): string => { let k = v.stands.length + 1; while (v.stands.some((s) => s.id === `s${k}`)) k++; return `s${k}`; };
/** Pieces that stand nowhere any more are dropped from the list. */
export function swept(v: Village): Village {
  const used = v.pieces.map((_, k) => v.stands.some((s) => s.piece === k)), to = used.map((_, k) => used.slice(0, k).filter(Boolean).length);
  return used.every(Boolean) ? v : { ...v, pieces: v.pieces.filter((_, k) => used[k]), stands: v.stands.map((s) => ({ ...s, piece: to[s.piece] })) };
}
/** A place near the front where nothing stands yet. */
export function freePlace(v: Village, d: PieceDesign): { x: number; z: number } {
  const q = footprint(d), at = v.stands.map((s) => ({ x: s.x, z: s.z, r: footprint(v.pieces[s.piece]) * 0.9 })), clear = (x: number, z: number) => at.every((t) => !t.r || (t.x - x) ** 2 + (t.z - z) ** 2 >= (t.r + q + 6) ** 2);
  for (let ring = 0; ring < 30; ring++) for (let k = -ring; k <= ring; k++) for (const [x, z] of [[20 * k, 60 + 20 * (ring - Math.abs(k))], [20 * k, 60 - 20 * (ring - Math.abs(k))]]) if (clear(x, z)) return { x, z };
  return { x: 0, z: 200 };
}
export function added(v: Village, d: PieceDesign, at = freePlace(v, d)): { village: Village; id: string } {
  const id = fresh(v), j = JSON.stringify(d); let p = v.pieces.findIndex((q) => JSON.stringify(q) === j); const pieces = p < 0 ? [...v.pieces, d] : v.pieces; if (p < 0) p = pieces.length - 1;
  return { village: { ...v, seed: undefined, pieces, stands: [...v.stands, { id, piece: p, x: d.what === 'ground' ? 0 : at.x, z: d.what === 'ground' ? 0 : at.z, turn: 0 }] }, id };
}
export const removed = (v: Village, id: string): Village => swept({ ...v, seed: undefined, stands: v.stands.filter((s) => s.id !== id) });
export const moved = (v: Village, id: string, to: Partial<Pick<Stand, 'x' | 'z' | 'turn'>>): Village => ({ ...v, stands: v.stands.map((s) => (s.id === id ? { ...s, ...Object.fromEntries(Object.entries(to).map(([k, n]) => [k, Math.round(n!)])) } : s)) });
/** Another design for one piece; `all`: for every one like it. */
export function redesigned(v: Village, id: string, d: PieceDesign, all: boolean): Village {
  const s = v.stands.find((x) => x.id === id); if (!s) return v;
  if (all || v.stands.filter((x) => x.piece === s.piece).length === 1) return { ...v, seed: undefined, pieces: v.pieces.map((q, k) => (k === s.piece ? d : q)) };
  return { ...v, seed: undefined, pieces: [...v.pieces, d], stands: v.stands.map((x) => (x.id === id ? { ...x, piece: v.pieces.length } : x)) };
}
