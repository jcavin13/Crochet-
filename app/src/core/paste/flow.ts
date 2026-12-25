/**
 * How many stitches of the round below some words use up, and how many they make: plain arithmetic on the
 * loose tree, before anything is written. It tells where one round ends when nothing else does, as in a
 * list of lines without numbers. `undefined`: chains, spaces or places that only the writer can work out.
 */
import type { Item } from './tree';

export interface Flow {
  uses: number;
  makes: number;
  /** it says "around", "to end": whatever is there */
  all: boolean;
  /** only as many stitches as are used, one in each */
  plain: boolean;
}

export function flow(items: Item[], below: number): Flow | undefined {
  let uses = 0, makes = 0, all = false, plain = true;
  const room = (last = 0) => Math.max(0, below - uses - last);
  for (const [k, x] of items.entries()) {
    if (['note', 'join', 'turn', 'fo', 'stay', 'color', 'loops', 'told'].includes(x.i)) continue;
    if (x.i === 'ch') { if (items.slice(0, k).some((y) => y.i === 'st' || y.i === 'inc' || y.i === 'rep' || y.i === 'tog') && !items.slice(k + 1).every((y) => ['turn', 'note', 'stay'].includes(y.i))) return undefined; continue; }
    if (x.i === 'skip') { if (x.unit.u === 'sp') return undefined; uses += x.n; plain = false; continue; }
    if (x.i === 'rep') {
      const one = flow(x.items, below - uses);
      if (!one || one.all) return undefined;
      const said = x.times.n !== undefined ? x.times.n + (x.times.more ? 1 : 0) : undefined;
      if (said === undefined && one.uses < 1) return undefined;
      const n = said ?? Math.floor(room(x.times.ext?.last?.n) / one.uses);
      if (said === undefined) all = !x.times.ext?.last;
      uses += one.uses * n; makes += one.makes * n; plain &&= one.plain;
      continue;
    }
    if (x.i !== 'st' && x.i !== 'inc' && x.i !== 'tog') return undefined;
    if (x.i === 'st' && x.st === 'slst' && !x.where) continue;
    const w = x.where, legs = x.i === 'tog' ? x.legs : x.i === 'inc' && x.dir === 'dec' ? 2 : 1, out = x.i === 'inc' && x.dir === 'inc' ? 2 : 1;
    if (x.i !== 'st') plain = false;
    if (!w) { const n = x.n ?? 1; uses += legs * n; makes += out * n; continue; }
    if (w.p === 'same') { makes += out * (x.n ?? 1); plain = false; continue; }
    if (w.p === 'each' && (w.unit.u === 'st' || w.unit.u === 'any') && !w.ext.upto) {
      const n = Math.floor(room(w.ext.last?.n) / legs);
      if (!w.ext.last) all = true;
      uses += legs * n; makes += out * n * (x.n ?? 1); if ((x.n ?? 1) > 1) plain = false; continue;
    }
    if ((w.p === 'next' || w.p === 'first' || w.p === 'last') && (w.unit.u === 'st' || w.unit.u === 'any')) {
      uses += legs * w.n; makes += out * w.n * (x.n ?? 1); if ((x.n ?? 1) > 1) plain = false; continue;
    }
    return undefined;
  }
  return { uses, makes, all, plain };
}

/** The stitches made into a ring: "magic ring, 6 sc". */
export function inRing(items: Item[]): number | undefined {
  const k = items.findIndex((x) => x.i === 'mr' || x.i === 'close');
  const rest = items.slice(k + 1).filter((x) => !['note', 'join', 'turn', 'fo', 'color', 'told'].includes(x.i));
  let n = 0;
  for (const x of rest) { if (x.i === 'ch' && !n) { if (x.n > 1) return undefined; continue; } if (x.i !== 'st' || (x.where && x.where.p !== 'ring')) return undefined; if (x.st !== 'slst') n += x.n ?? 1; }
  return n || undefined;
}
