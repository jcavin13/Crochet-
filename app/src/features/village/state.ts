/** The village page's state, and how what was stored is read: with care, so that a file from another version, or a broken one, still opens. Pure. */
import { fence, ground, house, HOUSES, lamp, moved, pond, ROOFS, scaleOf, SMALLEST, SNOWS, snowman, swept, tidy, TILES, tree, TREES, villager, VILLAGE_YARN, VILLAGE_YARNS, WINDOWS, type Ink, type PieceDesign, type Stand, type Village } from '@/core/village';
import { cleanDesign } from '@/features/animals/state';

export const VILLAGE_KEY = 'village:state', MINE_KEY = 'village:mine';
export interface VillageState { v: 1; view: 'start' | 'make'; begun: boolean; village: Village; evening: boolean; snowing: boolean; terms: 'US' | 'UK' }
export interface MyVillage { id: string; at: number; village: Village }
/** More than this on one ground is more than a phone can draw. */
export const MOST = 40;

type Obj = Record<string, unknown>;
const isObj = (x: unknown): x is Obj => !!x && typeof x === 'object' && !Array.isArray(x);
const num = (x: unknown, lo: number, hi: number, or: number): number => (typeof x === 'number' && Number.isFinite(x) ? Math.max(lo, Math.min(hi, x)) : or);
const one = <T extends string>(x: unknown, of: readonly T[], or: T): T => (of.includes(x as T) ? (x as T) : or);
const HEX = /^#[0-9a-f]{6}$/i;
export const cleanWords = (t: string, n = 60) => t.replace(/[\r\n#;]+/g, ' ').slice(0, n);
export const cleanInk = (x: unknown, or: Ink): Ink => (isObj(x) && typeof x.hex === 'string' && HEX.test(x.hex) ? { name: (typeof x.name === 'string' ? x.name : '').replace(/[^\p{L}\p{N} '’-]/gu, '').trim().slice(0, 24) || 'My colour', hex: x.hex.toLowerCase() } : or);
const inks = <T extends object>(x: unknown, or: T): T => Object.fromEntries((Object.entries(or) as [string, Ink][]).map(([k, c]) => [k, cleanInk(isObj(x) ? x[k] : undefined, c)])) as unknown as T;

export function cleanPiece(x: unknown): PieceDesign | null {
  if (!isObj(x)) return null;
  const yarnId = one(x.yarnId, VILLAGE_YARNS, VILLAGE_YARN), f = scaleOf(yarnId), named = <D extends PieceDesign>(d: D): D => ({ ...d, title: typeof x.title === 'string' && x.title.trim() ? cleanWords(x.title).trim() : d.title }), seed = typeof x.seed === 'number' && Number.isFinite(x.seed) ? { seed: Math.floor(num(x.seed, 0, 0xffffffff, 0)) } : {};
  switch (x.what) {
    case 'house': { const kind = one(x.kind, HOUSES, 'cottage'), o = house(kind, 'cream', {}, yarnId); return named({ ...tidy({ ...o, front: num(x.front, 9, 31, o.front), side: num(x.side, 7, 41, o.side), storeys: num(x.storeys, 1, 4, o.storeys), window: one(x.window, WINDOWS, o.window), roof: one(x.roof, ROOFS, o.roof), tiles: one(x.tiles, TILES, o.tiles), snow: one(x.snow, SNOWS, o.snow), door: one(x.door, ['left', 'right'] as const, 'left'), chimney: x.chimney === true, wreath: x.wreath === true, awning: x.awning === true, colours: inks(x.colours, o.colours) }), ...seed }); }
    case 'tree': { const o = tree(one(x.kind, TREES, 'frilled'), 11, undefined, yarnId); return named({ ...o, highCm: num(x.highCm, 5 * f, 22 * f, o.highCm), colours: inks(x.colours, o.colours) }); }
    case 'snowman': { const o = snowman(24, 'red', yarnId); return named({ ...o, round: [24, 30, 36, 42].includes(x.round as number) ? (x.round as number) : 24, colours: inks(x.colours, o.colours) }); }
    case 'lamp': { const o = lamp(9, yarnId); return named({ ...o, highCm: num(x.highCm, 7 * f, 15 * f, o.highCm), colours: inks(x.colours, o.colours) }); }
    case 'fence': { const o = fence(8, yarnId); return named({ ...o, posts: Math.round(num(x.posts, 3, 24, 8)), colours: inks(x.colours, o.colours) }); }
    case 'pond': { const o = pond(9, yarnId); return named({ ...o, wideCm: num(x.wideCm, 5 * f, 20 * f, o.wideCm), colours: inks(x.colours, o.colours) }); }
    case 'ground': { const o = ground(), y = one(x.yarnId, VILLAGE_YARNS, 'worsted-4_5.0mm'); return named({ ...o, yarnId: y, wideCm: num(x.wideCm, 8, 90, o.wideCm), longCm: num(x.longCm, 8, 130, o.longCm), bobbles: x.bobbles !== false, colours: inks(x.colours, o.colours) }); }
    case 'animal': { const raw = isObj(x.animal) ? x.animal : null, a = cleanDesign(raw); if (!a) return null; const o = villager(a.species), cm = num(raw!.sizeCm, SMALLEST, 40, SMALLEST + 1); return named({ ...o, yarnId: a.yarnId, animal: { ...a, sizeCm: cm } }); }
    case 'text': return typeof x.text === 'string' && x.text.length < 60000 ? named({ what: 'text', title: 'Pattern', text: x.text, from: typeof x.from === 'string' ? cleanWords(x.from) : 'From My patterns', yarnId: '' }) : null;
    default: return null;
  }
}
export function cleanVillage(x: unknown): Village | null {
  if (!isObj(x) || !Array.isArray(x.pieces) || !Array.isArray(x.stands)) return null;
  const pieces = x.pieces.slice(0, 200).map(cleanPiece), to = pieces.map((_, k) => pieces.slice(0, k).filter(Boolean).length), seen = new Set<string>(), stands: Stand[] = [];
  for (const s of x.stands.slice(0, MOST)) {
    if (!isObj(s) || typeof s.piece !== 'number' || !pieces[s.piece]) continue;
    let id = typeof s.id === 'string' && /^s\d+$/.test(s.id) ? s.id : 's1'; for (let k = 1; seen.has(id); k++) id = `s${k}`;
    seen.add(id); stands.push({ id, piece: to[s.piece], x: Math.round(num(s.x, -900, 900, 0)), z: Math.round(num(s.z, -900, 900, 0)), turn: Math.round(num(s.turn, -3600, 3600, 0)) });
  }
  if (!stands.length) return null;
  return swept({ title: cleanWords(typeof x.title === 'string' ? x.title : '').trim() || 'My village', pieces: pieces.filter((p): p is PieceDesign => !!p), stands, ...(typeof x.seed === 'number' ? { seed: Math.floor(num(x.seed, 0, 0xffffffff, 0)) } : {}) });
}
export const initialVillage = (village: Village): VillageState => ({ v: 1, view: 'start', begun: false, village, evening: true, snowing: true, terms: 'US' });
export function cleanState(x: unknown, or: VillageState): VillageState {
  if (!isObj(x) || x.v !== 1) return or;
  const village = cleanVillage(x.village); if (!village) return or;
  return { v: 1, view: x.view === 'make' ? 'make' : 'start', begun: x.begun === true, village, evening: x.evening !== false, snowing: x.snowing !== false, terms: x.terms === 'UK' ? 'UK' : 'US' };
}
export const cleanMine = (x: unknown): MyVillage[] => (Array.isArray(x) ? x.flatMap((m): MyVillage[] => { const village = isObj(m) ? cleanVillage(m.village) : null; return village && isObj(m) && typeof m.id === 'string' ? [{ id: m.id, at: num(m.at, 0, 1e15, 0), village }] : []; }).slice(0, 60) : []);

/** Turned by a step; kept between 0 and 359. */
export const turnedBy = (v: Village, id: string, by: number): Village => { const s = v.stands.find((x) => x.id === id); return s ? moved(v, id, { turn: (((s.turn + by) % 360) + 360) % 360 }) : v; };
