/**
 * A net under the phrase reader: every number that stands in the instructions has to turn up in what
 * was read from them. One that does not is reported, so that no part of a round can fall out unseen.
 */
import type { Item, Unit, Where } from './tree';
import { walkItems } from './tree';
import { isW, type Tok } from './words';

export function unusedNumbers(t: Tok[], items: Item[]): number[] {
  const have = new Map<number, number>();
  const put = (n: number | undefined) => { if (n !== undefined) have.set(n, (have.get(n) ?? 0) + 1); };
  let chainPlace = false;
  const text = (s: string) => { for (const m of s.matchAll(/\d+/g)) put(parseInt(m[0], 10)); for (const w of s.toLowerCase().split(/[^a-z]+/)) { const k = ['two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten', 'eleven', 'twelve'].indexOf(w); if (k >= 0) put(k + 2); } };
  const unit = (u: Unit) => { if (u.u === 'sp') { put(u.len); put(u.nth); } if (u.u === 'both' || u.u === 'special') put(u.len); if (u.u === 'special' && typeof u.part === 'number') put(u.part); };
  const where = (w: Where | undefined) => {
    if (!w) return;
    if (w.p === 'next' && w.ord) put(w.ord);
    if (w.p === 'next' || w.p === 'first' || w.p === 'last') { put(w.n); unit(w.unit); }
    if (w.p === 'each') { unit(w.unit); if (w.ext.last) { put(w.ext.last.n); unit(w.ext.last.unit); } if (w.ext.upto) unit(w.ext.upto); }
    if (w.p === 'hook') put(w.n);
    if (w.p === 'tch') { put(w.ord); chainPlace = true; }
    if (w.p === 'same' || w.p === 'first') chainPlace = true;
    if (w.p === 'between') text(w.name ?? '');
    if ('ref' in w) put(w.ref);
  };
  walkItems(items, (x) => {
    if ('n' in x) put(x.n);
    if ('where' in x) where(x.where);
    if (x.i === 'ch') { put(x.counts?.ch); if (x.counts) chainPlace = true; }
    if (x.i === 'tog') put(x.legs);
    if (x.i === 'special') put(x.legs);
    if (x.i === 'skip') unit(x.unit);
    if (x.i === 'like') { put(x.from); put(x.to); }
    if (x.i === 'note' || x.i === 'unknown') text(x.text);
    if (x.i === 'join') chainPlace = true;
    if (x.i === 'told') { chainPlace = true; put(x.counts.ch); }
    if ((x.i === 'st' || x.i === 'group') && x.skipped) chainPlace = true;
    if (x.i === 'rep') { put(x.times.n); x.nth?.forEach(put); if (x.times.ext?.last) { put(x.times.ext.last.n); unit(x.times.ext.last.unit); } }
  });
  const out: number[] = [];
  const total = t.some((x) => isW(x, 'total'));
  t.forEach((x, i) => {
    const ns = [x.k === 'num' || x.k === 'ord' || x.k === 'tog' ? x.n : undefined, x.k === 'special' ? x.legs : undefined];
    for (const n of ns) {
      if (n === undefined || n < 2 || isW(t[i - 1], 'color', 'yarn')) continue;
      const k = have.get(n) ?? 0;
      if (k > 0) { have.set(n, k - 1); continue; }
      const p = t[i - 1], q = t[i + 1];
      // the 3 of "top of ch 3", of "3rd ch of 3ch", of "(ch 3 counts as dc)"
      if (chainPlace && (isW(p, 'ch', 'tch', 'begch') || isW(q, 'ch') || (isW(p, 'sk', 'skipped') && isW(q, 'ch')) || (isW(q, 'sk', 'skipped') && isW(t[i + 2], 'ch')))) continue;
      if (total) continue;
      out.push(n);
    }
  });
  return out;
}

/** The same for stitch names: the first one nothing was made of, or undefined. */
export function unusedStitch(t: Tok[], items: Item[]): string | undefined {
  const have = new Map<string, number>();
  const put = (v: string | undefined, n = 1) => { if (v) have.set(v, (have.get(v) ?? 0) + n); };
  let slack = 0;
  const unit = (u: Unit) => { if (u.u === 'both') slack++; if (u.u === 'st') put(u.name); if (u.u === 'special') { put(u.name); slack++; } };
  const words = (s: string) => { for (const w of s.toLowerCase().split(/[^a-z]+/)) put(w); slack += 1; };
  walkItems(items, (x) => {
    if (x.i === 'st') { put(x.st); if (x.skipped?.as) put(x.skipped.as); }
    if (x.i === 'tog') put(x.st);
    if (x.i === 'inc') { put(x.dir); put(x.base); }
    if (x.i === 'special') { put(x.name); put(x.base); }
    if (x.i === 'join' || x.i === 'close' || x.i === 'cut') put('slst');
    if (x.i === 'ch' && x.counts?.as) put(x.counts.as);
    if (x.i === 'told' && x.counts.as) put(x.counts.as);
    if (x.i === 'group' && x.skipped?.as) put(x.skipped.as);
    if (x.i === 'note' || x.i === 'unknown') words(x.text);
    if (x.i === 'color' || x.i === 'lastin') slack++;
    if ('where' in x && x.where) { const w = x.where; if ('unit' in w) unit(w.unit); if (w.p === 'each' && w.ext.last) unit(w.ext.last.unit); if (w.p === 'same' || w.p === 'tch' || w.p === 'between' || w.p === 'made') slack++; }
    if (x.i === 'skip') unit(x.unit);
    if (x.i === 'rep' && x.times.ext?.last) unit(x.times.ext.last.unit);
  });
  let first: string | undefined;
  let missing = 0;
  // "(picot made)", "(corner made)"
  if (t.some((x) => isW(x, 'made', 'completed'))) slack++;
  for (const [i, x] of t.entries()) {
    if (x.k !== 'stitch' && x.k !== 'tog' && x.k !== 'inc' && x.k !== 'special') continue;
    // "a shell of 5 dc": the 5 dc are the shell
    if (x.k === 'special' && isW(t[i + 1], 'of')) continue;
    const n = have.get(x.v) ?? 0;
    if (n > 0) have.set(x.v, n - 1); else { missing++; first ??= x.raw; }
  }
  return missing > slack ? first : undefined;
}
