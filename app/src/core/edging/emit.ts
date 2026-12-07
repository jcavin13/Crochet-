/**
 * Writing one row: a layer's operations (by working column of the row below) are walked over the
 * row below's entries (stitches and chain spaces, in this row's working order). A column inside a
 * chain space is worked "in next ch-2 sp"; stitches and spaces passed over are skipped explicitly
 * ("sk next 2 sts", "sk next ch-2 sp"); operations landing in the same place are grouped
 * ("(dc, ch 1, dc) in next st", "2 dc in next ch-2 sp"). Runs of one stitch per stitch become
 * "dc in next 3 sts" / "dc in each st across", and a row of identical blocks is written as a
 * starred repeat ("*…* x6") — the smallest period of blocks whose text repeats exactly.
 */
import type { Terms } from '../graph';
import type { Entry, Height, Item, Op, StitchWord } from './types';
import { tchChains } from './layers';

const UK: Record<string, string> = { sc: 'dc', hdc: 'htr', dc: 'tr', tr: 'dtr', dtr: 'trtr', rsc: 'rdc' };
/** A stitch word in the pattern's terms. */
export function word(w: StitchWord | Height, terms: Terms): string {
  if (w === 'cl') return terms === 'UK' ? '3-tr cl' : '3-dc cl';
  return terms === 'UK' ? UK[w] ?? w : w;
}
/** US abbreviations in a sentence (explanations, summaries) in the pattern's terms. */
export function inTerms(text: string, terms: Terms): string {
  if (terms !== 'UK') return text;
  return text
    .replace(/\b(sc|hdc|dc|tr|dtr|rsc)\b/g, (m) => UK[m] ?? m)
    .replace(/\bsk\b/g, 'miss').replace(/\bskip\b/g, 'miss');
}
export const skipWord = (terms: Terms) => (terms === 'UK' ? 'miss' : 'sk');

export function itemText(it: Item, terms: Terms): string {
  if ('st' in it && it.st === 'roll') return (it.n ?? 1) > 1 ? `${it.n} roll sts (${it.wraps ?? 10} wraps)` : `roll st (${it.wraps ?? 10} wraps)`;
  if ('st' in it) return (it.n ?? 1) > 1 ? `${it.n} ${word(it.st, terms)}` : word(it.st, terms);
  if ('knot' in it) return (it.n ?? 1) > 1 ? `${it.n} knot sts (${it.knot} mm)` : `knot st (${it.knot} mm)`;
  if ('ch' in it) return `ch ${it.ch}`;
  if ('ring' in it) {
    const { stem, size, cover } = it.ring;
    const c = cover.length === 1 && 'st' in cover[0] ? itemText(cover[0], terms) : `(${cover.map((x) => itemText(x, terms)).join(', ')})`;
    return `ch ${stem + size}, ${terms === 'UK' ? 'ss' : 'sl st'} in ${ordinal(size)} ch from hook to form ring, ${c} in ring, ch ${stem}`;
  }
  return `ch-${it.picot} picot`;
}

export function ordinal(n: number): string {
  const t = n % 100;
  const suf = t >= 11 && t <= 13 ? 'th' : n % 10 === 1 ? 'st' : n % 10 === 2 ? 'nd' : n % 10 === 3 ? 'rd' : 'th';
  return `${n}${suf}`;
}

type Atom =
  | { kind: 'tch'; text: string; block: number | 'start' }
  | { kind: 'skip'; entries: number[]; block: number | 'start' | 'end' }
  | { kind: 'into'; entry: number; items: Item[]; block: number | 'start' }
  | { kind: 'free'; items: Item[]; block: number | 'start' };

export interface WrittenRow {
  /** the row's instructions (without the label and the count) */
  body: string;
  /** what the row leaves for the next one, in this row's working order */
  out: Entry[];
}

/** Columns of a list of entries: entry index per column. */
export function columnsOf(entries: Entry[]): number[] {
  const cols: number[] = [];
  entries.forEach((e, i) => { const w = e.kind === 'st' ? (e.ring ? 0 : 1) : e.len; for (let k = 0; k < w; k++) cols.push(i); });
  return cols;
}

export function writeRow(input: Entry[], ops: Op[], terms: Terms, opts: { uniform?: boolean; across?: boolean } = {}): WrittenRow {
  // the stitches covering a ring made mid-row are passed over by the next row (notation 3.4)
  input = input.filter((e) => !(e.kind === 'st' && e.ring));
  const cols = columnsOf(input);
  const atoms: Atom[] = [];
  let cursor = 0;
  const blk = (op: Op) => (op.block === undefined ? 'start' as const : op.block);
  for (const op of ops) {
    if (op.kind === 'tch') {
      const n = tchChains(op.st);
      atoms.push({ kind: 'tch', text: op.counts ? `ch ${n} (counts as ${word(op.st, terms)})` : `ch ${n}`, block: 'start' });
      if (op.counts) {
        if (input[0]?.kind !== 'st') throw new Error('a counting turning chain needs a stitch at the start of the row below');
        cursor = 1;
      }
      continue;
    }
    if (op.kind === 'free') {
      atoms.push({ kind: 'free', items: op.items, block: blk(op) });
      continue;
    }
    const e = cols[op.col];
    if (e === undefined) throw new Error(`column ${op.col} is past the end of the row below (${cols.length} columns)`);
    const last = atoms[atoms.length - 1];
    if (last?.kind === 'into' && last.entry === e) { last.items = mergeItems([...last.items, ...op.items]); continue; }
    // the same place after free chains: one group, "(dc, ch 1, dc) in next sp"
    let k = atoms.length - 1;
    while (k >= 0 && atoms[k].kind === 'free') k--;
    const prev = atoms[k];
    if (k < atoms.length - 1 && prev?.kind === 'into' && prev.entry === e) {
      const chains = atoms.splice(k + 1).flatMap((a) => (a.kind === 'free' ? a.items : []));
      prev.items = mergeItems([...prev.items, ...chains, ...op.items]);
      continue;
    }
    if (e < cursor) throw new Error(`column ${op.col} is behind the work (entry ${e} < ${cursor})`);
    if (e > cursor) atoms.push({ kind: 'skip', entries: range(cursor, e), block: blk(op) });
    atoms.push({ kind: 'into', entry: e, items: op.items, block: blk(op) });
    cursor = e + 1;
  }
  if (cursor < input.length) atoms.push({ kind: 'skip', entries: range(cursor, input.length), block: 'end' });

  // what the row leaves
  const out: Entry[] = [];
  // a picot or a ring between two chains parts them: two spaces, not one (as the compiler counts)
  const cuts = new Set<number>();
  const emit = (items: Item[]) => {
    for (const it of items) {
      if ('st' in it) for (let i = 0; i < (it.n ?? 1); i++) out.push({ kind: 'st', st: it.st });
      else if ('ch' in it) out.push({ kind: 'sp', len: it.ch, ...(it.loop ? { loop: true } : {}) });
      else if ('picot' in it || 'knot' in it) cuts.add(out.length);
      else {
        // a ring on a stem: the stem, the stitches covering the ring (they count), the way back
        out.push({ kind: 'sp', len: it.ring.stem });
        for (const c of it.ring.cover) if ('st' in c) for (let i = 0; i < (c.n ?? 1); i++) out.push({ kind: 'st', st: c.st, ring: true });
        out.push({ kind: 'sp', len: it.ring.stem });
        cuts.add(out.length);
      }
    }
  };
  for (const a of atoms) {
    if (a.kind === 'tch' && /counts as/.test(a.text)) {
      const op = ops.find((o) => o.kind === 'tch') as Extract<Op, { kind: 'tch' }>;
      out.push({ kind: 'st', st: op.st });
    } else if (a.kind === 'into' || a.kind === 'free') emit(a.items);
  }
  // adjacent spaces (a free chain after a group ending in chains) are one space
  for (let i = out.length - 1; i > 0; i--) {
    const a = out[i - 1], b = out[i];
    if (a.kind === 'sp' && b.kind === 'sp' && !a.loop && !b.loop && !cuts.has(i)) { a.len += b.len; out.splice(i, 1); }
  }

  // phrases, by block
  type Ph = { text: string; block: number | 'start' | 'end'; run?: { st: StitchWord; n: number } };
  const phrases: Ph[] = [];
  const sk = skipWord(terms);
  for (const a of atoms) {
    if (a.kind === 'tch') phrases.push({ text: a.text, block: a.block });
    else if (a.kind === 'free') phrases.push({ text: a.items.map((it) => itemText(it, terms)).join(', '), block: a.block });
    else if (a.kind === 'skip') {
      let i = 0;
      while (i < a.entries.length) {
        const en = input[a.entries[i]];
        if (en.kind === 'sp') { phrases.push({ text: `${sk} next ch-${en.len} sp`, block: a.block }); i++; continue; }
        let j = i;
        while (j < a.entries.length && input[a.entries[j]].kind === 'st') j++;
        const n = j - i;
        phrases.push({ text: `${sk} next ${n === 1 ? 'st' : `${n} sts`}`, block: a.block });
        i = j;
      }
    } else {
      const en = input[a.entry];
      const tgt = en.kind === 'st' ? 'st' : `ch-${en.len} sp`;
      const one = a.items.length === 1 && 'st' in a.items[0] ? a.items[0] : undefined;
      if (one && (one.n ?? 1) === 1 && en.kind === 'st' && one.st !== 'roll') phrases.push({ text: `${word(one.st, terms)} in next st`, block: a.block, run: { st: one.st, n: 1 } });
      else if (one) phrases.push({ text: `${itemText(one, terms)} in next ${tgt}`, block: a.block });
      else phrases.push({ text: `(${a.items.map((it) => itemText(it, terms)).join(', ')}) in next ${tgt}`, block: a.block });
    }
  }

  /** "dc in next st" × n → "dc in next n sts" */
  const runs = (ps: Ph[]): string[] => {
    const res: string[] = [];
    for (let i = 0; i < ps.length;) {
      const r = ps[i].run;
      if (!r) { res.push(ps[i].text); i++; continue; }
      let j = i + 1;
      while (j < ps.length && ps[j].run?.st === r.st) j++;
      const n = j - i;
      res.push(n === 1 ? ps[i].text : `${word(r.st, terms)} in next ${n} sts`);
      i = j;
    }
    return res;
  };

  const startPh = phrases.filter((p) => p.block === 'start');
  const endPh = phrases.filter((p) => p.block === 'end');
  const mid = phrases.filter((p) => typeof p.block === 'number');
  let parts: string[];
  if (opts.uniform) {
    // a stitch in every stitch: one run to the end is "in each st across"
    const body = [...startPh, ...mid].filter((p) => !/^ch \d/.test(p.text) || p.run);
    const lead = startPh.filter((p) => /^ch \d/.test(p.text) && !p.run).map((p) => p.text);
    const all = runs(body);
    const everyStitch = opts.across !== false && body.length > 1 && body.every((p) => p.run && p.run.st === body[0].run!.st) && input.every((e) => e.kind === 'st') && !endPh.length;
    parts = [...lead, ...(everyStitch ? [`${word(body[0].run!.st, terms)} in each st across`] : compressSeq(all)), ...endPh.map((p) => p.text)];
  } else {
    const nb = mid.reduce((m, p) => Math.max(m, (p.block as number) + 1), 0);
    const per: string[][] = Array.from({ length: nb }, (_, b) => runs(mid.filter((p) => p.block === b)));
    parts = [...runs(startPh), ...starred(per), ...endPh.map((p) => p.text)];
  }
  return { body: parts.join(', '), out };
}

/** Blocks' phrase lists → the shortest starred repeat that reproduces them exactly. */
export function starred(per: string[][]): string[] {
  const nb = per.length;
  if (!nb) return [];
  const key = per.map((p) => p.join(', '));
  for (let P = 1; P <= nb; P++) {
    if (nb % P) continue;
    let ok = true;
    for (let b = P; b < nb && ok; b++) if (key[b] !== key[b % P]) ok = false;
    if (!ok) continue;
    const reps = nb / P;
    const group = key.slice(0, P).filter(Boolean).join(', ');
    if (reps === 1) return key.filter(Boolean);
    return [`*${group}* x${reps}`];
  }
  return key.filter(Boolean);
}

/**
 * A phrase list with a repeating middle (a solid row over a mesh: "dc in next st, 2 dc in next
 * ch-2 sp" again and again) → lead, "*…* xr", tail; the longest coverage, then the shortest period.
 */
export function compressSeq(list: string[]): string[] {
  let best: { s: number; P: number; r: number } | null = null;
  for (let s = 0; s <= Math.min(3, list.length - 1); s++) {
    for (let P = 1; P <= 16 && s + 2 * P <= list.length; P++) {
      let r = 1;
      while (s + (r + 1) * P <= list.length && list.slice(s + r * P, s + (r + 1) * P).every((x, i) => x === list[s + i])) r++;
      if (r < 2) continue;
      if (!best || r * P > best.r * best.P) best = { s, P, r };
    }
  }
  if (!best || best.r * best.P < 4) return list;
  const { s, P, r } = best;
  return [...list.slice(0, s), `*${list.slice(s, s + P).join(', ')}* x${r}`, ...list.slice(s + r * P)];
}

/** "(14)" / "(10 dc, 4 ch-2 sps)" style count: stitches, then spaces by length. */
export function countText(out: Entry[]): string {
  const sts = out.filter((e) => e.kind === 'st').length;
  const sps = new Map<number, number>();
  for (const e of out) if (e.kind === 'sp') sps.set(e.len, (sps.get(e.len) ?? 0) + 1);
  const parts = [String(sts), ...[...sps.entries()].sort((a, b) => a[0] - b[0]).map(([len, n]) => `${n} ch-${len} sp${n > 1 ? 's' : ''}`)];
  return `(${parts.join(', ')})`;
}

/** Adjacent items of one stitch merged: (sc, sc) → 2 sc. */
function mergeItems(items: Item[]): Item[] {
  const out: Item[] = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (last && 'st' in last && 'st' in it && last.st === it.st && it.st !== 'cl' && last.wraps === it.wraps) out[out.length - 1] = { st: it.st, n: (last.n ?? 1) + (it.n ?? 1), ...(it.wraps ? { wraps: it.wraps } : {}) };
    else out.push(it);
  }
  return out;
}

function range(a: number, b: number): number[] {
  return Array.from({ length: b - a }, (_, i) => a + i);
}
