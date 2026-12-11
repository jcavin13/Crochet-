/**
 * How many targets of the previous round a list of items consumes (stitch targets, space
 * targets), read off the AST — used to re-balance a repeat count after an edit. `null` when it
 * depends on the previous round ("… around", "each st", hook-addressed chains).
 */
import type { Item, Place, StitchItem } from '../notation';

export interface Use { st: number; sp: number }

const add = (a: Use, b: Use, k = 1): Use => ({ st: a.st + b.st * k, sp: a.sp + b.sp * k });
const ZERO: Use = { st: 0, sp: 0 };

function placeUse(it: Place): Use | null {
  switch (it.kind) {
    case 'next': {
      const n = it.n ?? 1;
      if (it.unit.kind === 'space') return { st: 0, sp: n };
      // knots (notation.md 3.15) are entries of their own, neither stitches nor spaces
      if (it.unit.kind === 'ch' || it.unit.kind === 'ring' || it.unit.kind === 'knot') return null;
      return { st: n, sp: 0 };
    }
    case 'same': case 'first': case 'topOf': case 'ring': return ZERO;
    case 'each': case 'fromHook': case 'nth': case 'last': case 'picotOf': return null;
    // "between 3rd and 4th sts" uses up the first three (notation.md 3.13)
    case 'between': return { st: it.n, sp: 0 };
  }
}

function stitchUse(it: StitchItem, inPlace: boolean): Use | null {
  const times = it.times ?? 1;
  if (it.target) {
    const u = placeUse(it.target.place);
    if (!u) return null;
    // "dc in next 3 sts" = one per target; "3 dc in next st" = all into one
    return { st: u.st * times, sp: u.sp * times };
  }
  if (inPlace) return ZERO;
  const count = it.count ?? 1;
  const s = it.spec;
  let per = 1;
  if (s.kind === 'tog') per = s.n;
  else if (s.kind === 'picot' || s.kind === 'knot' || s.kind === 'clones') per = 0; // a knot is made in the air (3.15, 3.17)
  else if (s.kind === 'basic' && s.type === 'slst') per = 1;
  return { st: per * count * times, sp: 0 };
}

export function consumption(items: Item[], inPlace = false): Use | null {
  let total: Use = ZERO;
  for (const it of items) {
    let u: Use | null = ZERO;
    switch (it.kind) {
      case 'stitch': u = stitchUse(it, inPlace); break;
      case 'skip':
        if (it.unit.kind === 'space') u = { st: 0, sp: it.n };
        else if (it.unit.kind === 'ch' || it.unit.kind === 'ring' || it.unit.kind === 'knot') u = null;

        else u = { st: it.n, sp: 0 };
        break;
      case 'group': {
        const times = it.times?.kind === 'n' ? it.times.n : it.times ? NaN : 1;
        if (Number.isNaN(times)) return null;
        if (it.target) {
          const p = placeUse(it.target.place);
          if (!p) return null;
          const inner = consumption(it.items, true);
          if (!inner) return null;
          u = add(p, inner);
          u = { st: u.st * times, sp: u.sp * times };
        } else {
          const inner = consumption(it.items, inPlace);
          if (!inner) return null;
          u = { st: inner.st * times, sp: inner.sp * times };
        }
        break;
      }
      case 'repeat': {
        if (it.times.kind !== 'n') return null;
        const inner = consumption(it.items, inPlace);
        if (!inner) return null;
        u = { st: inner.st * it.times.n, sp: inner.sp * it.times.n };
        break;
      }
      default: u = ZERO;
    }
    if (!u) return null;
    total = add(total, u);
  }
  return total;
}

/**
 * In notation 2 a round that opens with a hook use (`sc in same st`, `2 sc in same st`) after a
 * join stands on the join stitch and works it (spec/notation.md 3.3.1): the join stitch is one
 * more target of the round below that `consumption` does not see. True for such a round.
 */
export function leadsOnJoin(items: Item[], version?: 2): boolean {
  if (version !== 2) return false;
  const first = items.find((x) => ((x.kind === 'stitch' || x.kind === 'group') && x.target) || x.kind === 'skip' || x.kind === 'repeat');
  return !!first && (first.kind === 'stitch' || first.kind === 'group') && first.target?.place.kind === 'same' && first.target.place.unit.kind === 'st';
}

/** What a whole round consumes, the join stitch of a notation-2 round included. */
export function roundConsumption(items: Item[], version?: 2): Use | null {
  const u = consumption(items);
  return u && leadsOnJoin(items, version) ? { st: u.st + 1, sp: u.sp } : u;
}
