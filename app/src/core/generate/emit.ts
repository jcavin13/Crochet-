/**
 * Ops → notation text (US or UK), and ops → the interface a sector leaves for the next round.
 *
 * Round-start idioms follow the corpus:
 *   into a space        `sl st in next ch-4 sp, ch 1, sc in same sp, …`
 *   tall first stitch   `ch 3 (counts as dc)`, fused with a following chain: `ch 5 (counts as dc, ch 2)`
 *   short first stitch  `ch 1, sc in same st` / `ch 2, hdc in same sp`
 *   first cluster       `ch 2, 2-dc cl in same sp` (a 3-dc cl whose first leg is the chain)
 *   puff / popcorn      `ch 2, puff in same sp` / `ch 3, pc in same sp`
 * and every round ends `…, join.` with a count annotation.
 */
import type { Entry, HookStitch, Item, Op, Place, Plain, Stitch } from './types';

export type Terms = 'US' | 'UK';

const TCH: Record<Plain, number> = { sc: 1, hdc: 2, dc: 3, tr: 4, dtr: 5, trtr: 6, rsc: 1 };
const UK: Record<string, string> = { sc: 'dc', hdc: 'htr', dc: 'tr', tr: 'dtr', dtr: 'trtr', trtr: 'qtr', rsc: 'rdc' };

export function plainName(t: Plain, terms: Terms): string {
  return terms === 'UK' ? UK[t] : t;
}

export function stitchName(s: Stitch, terms: Terms, legsOverride?: number): string {
  switch (s.t) {
    case 'cl': return `${legsOverride ?? s.legs}-${plainName(s.base, terms)} cl`;
    case 'puff': return 'puff';
    case 'pc': return s.legs === 5 ? 'pc' : `${s.legs}-${plainName('dc', terms)} pc`;
    default: {
      const nm = plainName(s.t, terms);
      if (s.loop === 'fp' || s.loop === 'bp') return `${s.loop}${nm}`;
      return s.loop === 'blo' ? `${nm} blo` : nm;
    }
  }
}

/** Worked around the post of the stitch below (`fpdc around next st`) rather than into it. */
export const isPost = (s: Stitch | HookStitch | undefined) => !!s && 'loop' in s && (s.loop === 'fp' || s.loop === 'bp');

/** A plain tall stitch: started with a counting turning chain. A post or back-loop stitch is not (the
 * chain would count as a plain stitch and break the round's repeat), so its round starts with a
 * chain that does not count and the stitch itself worked into the first stitch. */
const isTall = (s: Stitch): s is { t: 'dc' | 'tr' | 'dtr' | 'trtr' } => (s.t === 'dc' || s.t === 'tr' || s.t === 'dtr' || s.t === 'trtr') && !('loop' in s && s.loop);

/** English ordinal for "4th ch from hook". */
export function ordinal(n: number): string {
  const t = n % 100;
  if (t >= 11 && t <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

export function entryOf(s: Stitch): Entry {
  switch (s.t) {
    case 'cl': return { kind: 'st', type: s.base, cluster: true };
    case 'puff': return { kind: 'st', type: 'puff' };
    case 'pc': return { kind: 'st', type: 'popcorn' };
    default: return s.loop ? { kind: 'st', type: s.t, loop: s.loop } : { kind: 'st', type: s.t };
  }
}

/** The targets one sector leaves for the next round (notation.md 3.3/3.4). */
export function sectorEntries(ops: Op[]): Entry[] {
  const out: Entry[] = [];
  let chainRun = false, picotOnRun = false;
  const pushCh = (n: number) => {
    const last = out[out.length - 1];
    if (chainRun && last?.kind === 'sp') last.len += n;
    else out.push({ kind: 'sp', len: n });
    chainRun = true;
  };
  const pushItems = (items: Item[]) => {
    for (const it of items) {
      if (it.k === 'st') { for (let i = 0; i < it.n; i++) out.push(entryOf(it.s)); chainRun = false; }
      else if (it.k === 'ch') pushCh(it.n);
      else if (it.k === 'hook') {
        // the chains under a picot (`ch 9, ch-3 picot, sl st in 2nd ch from hook`) are hook-addressed too
        if ((chainRun || picotOnRun) && out[out.length - 1]?.kind === 'sp') out.pop();
        chainRun = false; picotOnRun = false;
        if (it.s.t !== 'slst') out.push(entryOf(it.s));
      } else if (it.k === 'along') {
        chainRun = false; picotOnRun = false;
        if (it.s.t !== 'slst') for (let i = 0; i < it.count; i++) out.push(entryOf(it.s as Stitch));
      } else { picotOnRun = picotOnRun || chainRun; chainRun = false; } // picot interrupts a chain run
      if (it.k === 'st' || it.k === 'ch') picotOnRun = false;
    }
  };
  const pushOther = (s: HookStitch, count: number) => {
    chainRun = false;
    if (s.t !== 'slst') for (let i = 0; i < count; i++) out.push(entryOf(s as Stitch));
  };
  for (const op of ops) {
    if (op.k === 'into') pushItems(op.items);
    else if (op.k === 'each') { for (let i = 0; i < op.count; i++) out.push(entryOf(op.s)); chainRun = false; }
    else if (op.k === 'ch') pushCh(op.n);
    else if (op.k === 'picot') chainRun = false;
    else if (op.k === 'hook') {
      // a hook-addressed chain run is plain chains, not a chain space (notation.md 4a)
      if (chainRun && out[out.length - 1]?.kind === 'sp') out.pop();
      chainRun = false;
      if (op.s.t !== 'slst') out.push(entryOf(op.s));
    } else if (op.k === 'along') {
      chainRun = false;
      if (op.s.t !== 'slst') for (let i = 0; i < op.count; i++) out.push(entryOf(op.s as Stitch));
    } else if (op.k === 'tog') {
      out.push({ kind: 'st', type: op.s });
      chainRun = false;
    } else if (op.k === 'other') pushOther(op.s, op.count);
    else if (op.k === 'slip') chainRun = false;
    // a closed ring, covered: its stitches are targets, its chain space is covered (not one)
    else if (op.k === 'ring') { chainRun = false; picotOnRun = false; pushItems(op.items); chainRun = false; }
  }
  return out;
}

/**
 * An op that works somewhere other than the next entry of the round just finished (notation 3.13):
 * an earlier round, a loop part, a spike, a picot, the other side of a chain. A round that starts
 * with one is written without the turning-chain idiom (as the vintage pieces write it).
 */
export function isSpecialOp(o: Op): boolean {
  if (o.k === 'other' || o.k === 'skipOther' || o.k === 'skipPicot') return true;
  if (o.k === 'slip') return o.lp !== undefined || o.chain !== undefined || o.between === true;
  if ((o.k === 'skipSt' || o.k === 'skipSp') && o.rnd !== undefined) return true;
  if (o.k === 'into') {
    const p = o.place;
    if (p.to === 'picot' || p.to === 'chain') return true;
    if (p.to === 'st' && p.between) return true;
    if ((p.to === 'st' || p.to === 'sp') && (p.rnd !== undefined || p.lp !== undefined || (p.to === 'st' && p.below !== undefined))) return true;
  }
  return false;
}
const roundRef = (rnd: number | undefined) => (rnd === undefined ? '' : ` of Rnd ${rnd + 1}`);

/* ------------------------------------------------------------------ text */

class Writer {
  /** Kind of the place most recently worked ('st' | 'sp'), for "same st" / "same sp". */
  lastKind: 'st' | 'sp' | 'ring' | 'picot' = 'st';
  constructor(readonly terms: Terms) {}
  sk() { return this.terms === 'UK' ? 'miss' : 'sk'; }
  slst() { return this.terms === 'UK' ? 'ss' : 'sl st'; }
  name(s: Stitch) { return stitchName(s, this.terms); }
  hookName(s: HookStitch) { return s.t === 'slst' ? this.slst() : stitchName(s, this.terms); }

  place(p: Place): string {
    switch (p.to) {
      case 'st': {
        this.lastKind = 'st';
        if (p.between) return `between next 2 sts${roundRef(p.rnd)}`;
        if (p.rnd === undefined && p.lp === undefined && p.below === undefined) return 'next st';
        return `${p.lp ? `${p.lp} of ` : ''}next st${p.below ? ` ${p.below} rnds below` : ''}${roundRef(p.rnd)}`;
      }
      case 'sp': {
        this.lastKind = 'sp';
        if (p.rnd === undefined && p.lp === undefined) return `next ch-${p.len} sp`;
        return `${p.lp ? `${p.lp} of ` : ''}next ch-${p.len} sp${roundRef(p.rnd)}`;
      }
      case 'chain': this.lastKind = 'sp'; return `${ordinal(p.nth)} ch of ${p.same ? 'same sp' : `next ch-${p.len} sp`}`;
      case 'picot': this.lastKind = 'picot'; return `next ${p.len ? `ch-${p.len} ` : ''}picot${roundRef(p.rnd)}`;
      case 'ring': this.lastKind = 'ring'; return 'ring';
      case 'same': return this.lastKind === 'ring' ? 'ring' : `same ${this.lastKind}`;
    }
  }
  item(it: Item): string {
    if (it.k === 'ch') return `ch ${it.n}`;
    if (it.k === 'picot') return it.n === 3 ? 'picot' : `ch-${it.n} picot`;
    if (it.k === 'hook') return `${this.hookName(it.s)} in ${ordinal(it.nth)} ch from hook`;
    if (it.k === 'along') return it.count === 1 ? `${this.hookName(it.s)} in next ch` : `${this.hookName(it.s)} in next ${it.count} ch`;
    return it.n === 1 ? this.name(it.s) : `${it.n} ${this.name(it.s)}`;
  }
  items(items: Item[], where: string): string {
    // `dc between next 2 sts` (notation 3.13) takes no preposition
    const btw = where.startsWith('between ');
    if (items.length === 1 && items[0].k === 'st') return `${this.item(items[0])} ${btw ? '' : `${isPost(items[0].s) ? 'around' : 'in'} `}${where}`;
    return `(${items.map((i) => this.item(i)).join(', ')}) ${btw ? '' : 'in '}${where}`;
  }
  op(o: Op): string {
    switch (o.k) {
      case 'into': return this.items(o.items, this.place(o.place));
      case 'each': { this.lastKind = 'st'; const pre = isPost(o.s) ? 'around' : 'in'; return o.count === 1 ? `${this.name(o.s)} ${pre} next st` : `${this.name(o.s)} ${pre} next ${o.count} sts`; }
      case 'ch': return `ch ${o.n}`;
      case 'picot': return o.n === 3 ? 'picot' : `ch-${o.n} picot`;
      case 'skipSt': return o.rnd === undefined ? `${this.sk()} ${o.n} st${o.n === 1 ? '' : 's'}` : `${this.sk()} next ${o.n === 1 ? 'st' : `${o.n} sts`}${roundRef(o.rnd)}`;
      case 'skipSp': return (o.n ?? 1) > 1 ? `${this.sk()} next ${o.n} ch-${o.len} sps${roundRef(o.rnd)}` : `${this.sk()} next ch-${o.len} sp${roundRef(o.rnd)}`;
      case 'skipPicot': return `${this.sk()} next ${o.n === 1 ? 'picot' : `${o.n} picots`}${roundRef(o.rnd)}`;
      case 'other': return `${this.hookName(o.s)} in other side of next ${o.count === 1 ? 'ch' : `${o.count} ch`}${roundRef(o.rnd)}`;
      case 'slip':
        if (o.chain) { this.lastKind = 'sp'; return `${this.slst()} in ${ordinal(o.chain.nth)} ch of next ch-${o.chain.len} sp`; }
        if (o.between) { this.lastKind = 'st'; return `${this.slst()} between next 2 sts`; }
        this.lastKind = 'st'; return `${this.slst()} in ${o.lp ? `${o.lp} of ` : ''}next ${o.count === 1 ? 'st' : `${o.count} sts`}`;
      case 'skipOther': return `${this.sk()} other side of next ${o.n === 1 ? 'ch' : `${o.n} ch`}${roundRef(o.rnd)}`;
      case 'hook': return `${this.hookName(o.s)} in ${ordinal(o.nth)} ch from hook`;
      case 'along': return o.count === 1 ? `${this.hookName(o.s)} in next ch` : `${this.hookName(o.s)} in next ${o.count} ch`;
      case 'tog': this.lastKind = 'st'; return `${plainName(o.s, this.terms)}${o.legs}tog`;
      case 'ring': {
        if (o.form === 'hook') {
          // a ring made mid-round (notation 3.4/3.5): closed on its own first chain, then covered;
          // joined: its first picot is a slip stitch into the last picot of the ring before
          const close = `ch ${o.ch}, ${this.slst()} in ${ordinal(o.ch)} ch from hook to form ring`;
          this.lastKind = 'ring';
          const p = o.join ? o.items.findIndex((it) => it.k === 'picot') : -1;
          if (p < 0) return `${close}, ${this.items(o.items, 'ring just made')}`;
          // a joining picot first or last in the ring has nothing on that side of it: no empty `()` group
          const before = o.items.slice(0, p), after = o.items.slice(p + 1);
          return [close, ...(before.length ? [this.items(before, 'ring just made')] : []), `${this.slst()} in last picot of 2nd last ring`,
            ...(after.length ? [this.items(after, 'ring just made')] : [])].join(', ');
        }
        // the tatting ring (notation 3.13 "chain loops made earlier in this round"): closed on the place just used
        const close = `ch ${o.ch}, ${this.slst()} in same ${this.lastKind === 'sp' ? 'sp' : 'st'}`;
        return `${close}, ${this.items(o.items, `last ch-${o.ch} sp`)}`;
      }
    }
  }

  /**
   * The first op of a round, written with its turning-chain idiom. Returns the pieces and how many
   * ops (1 or 2: a following chain fused into `ch 5 (counts as dc, ch 2)`) it used.
   */
  start(ops: Op[], prevLead: number, travel = 0): { pieces: string[]; used: number } {
    const o = ops[0];
    const pieces: string[] = [];
    let where: string;
    if (o.k === 'tog') {
      // a gathered first stitch: a chain that does not count, then the decrease over the next stitches
      this.lastKind = 'st';
      if (travel) pieces.push(travel === 1 ? `${this.slst()} in next st` : `${this.slst()} in next ${travel} sts`);
      pieces.push(`ch ${TCH[o.s]} (does not count as st)`, this.op(o));
      return { pieces, used: 1 };
    }
    if (travel) {
      // skip `travel` stitches at the start: slip-stitch across them and stand the first stitch on
      // the next one (the corpus idiom "sk next st, sl st in next st, ch 3 (counts as dc)")
      pieces.push(`${this.slst()} in next ${travel + 1} sts`);
      this.lastKind = 'st';
      where = 'same st';
    } else if (o.k === 'into' && o.place.to === 'sp') {
      // travel: slip-stitch across the stitches before the first space, as the corpus does
      if (prevLead === 2) pieces.push(`${this.slst()} in next st`);
      else if (prevLead > 2) pieces.push(`${this.slst()} in next ${prevLead - 1} sts`);
      pieces.push(`${this.slst()} in next ch-${o.place.len} sp`);
      this.lastKind = 'sp';
      where = 'same sp';
    } else if (o.k === 'into' && o.place.to === 'ring') {
      this.lastKind = 'ring';
      where = 'ring';
    } else {
      this.lastKind = 'st';
      where = 'same st';
    }
    let items: Item[];
    let eachRest = 0;
    if (o.k === 'each') { items = [{ k: 'st', s: o.s, n: 1 }]; eachRest = o.count - 1; }
    else if (o.k === 'into' && travel && o.place.to === 'st') items = o.items;
    else if (o.k === 'into') items = o.items;
    else throw new Error(`a round cannot start with "${o.k}"`);
    const first = items[0];
    if (first.k !== 'st') throw new Error('the first item of a round must be a stitch');
    const s = first.s;
    let used = 1;
    let remaining: Item[];
    if (isTall(s)) {
      const h = TCH[s.t];
      remaining = first.n > 1 ? [{ k: 'st', s, n: first.n - 1 }, ...items.slice(1)] : items.slice(1);
      const nm = plainName(s.t, this.terms);
      let fuse = 0;
      if (first.n === 1 && remaining[0]?.k === 'ch') { fuse = remaining[0].n; remaining = remaining.slice(1); }
      else if (first.n === 1 && remaining.length === 0 && eachRest === 0 && ops[1]?.k === 'ch') { fuse = (ops[1] as { n: number }).n; used = 2; }
      pieces.push(fuse ? `ch ${h + fuse} (counts as ${nm}, ch ${fuse})` : `ch ${h} (counts as ${nm})`);
    } else if (s.t === 'cl') {
      pieces.push(`ch ${TCH[s.base] - 1}`);
      // the chain stands in for the first leg; a 2-leg cluster is worked whole after the chain
      // (one leg fewer would be a "1-dc cl", which is no cluster: G_CLUSTER)
      pieces.push(`${stitchName(s, this.terms, s.legs - 1 >= 2 ? s.legs - 1 : s.legs)} in ${where}`);
      remaining = first.n > 1 ? [{ k: 'st', s, n: first.n - 1 }, ...items.slice(1)] : items.slice(1);
    } else {
      const lead = s.t === 'sc' ? 1 : s.t === 'hdc' || s.t === 'puff' ? 2 : 3;
      pieces.push(`ch ${lead}`);
      remaining = items;
    }
    // a group with hook-addressed stitches (a snowflake arm) must stay one group, so that its last
    // stitch goes back into the group's place and not into the chain worked last
    if (items.some((it) => it.k === 'hook' || it.k === 'along') || (items.some((it) => it.k === 'picot') && items.some((it) => it.k === 'ch'))) {
      if (remaining.length) pieces.push(this.items(remaining, where));
      if (eachRest) pieces.push(eachRest === 1 ? `${this.name(s)} ${isPost(s) ? 'around' : 'in'} next st` : `${this.name(s)} ${isPost(s) ? 'around' : 'in'} next ${eachRest} sts`);
      return { pieces, used };
    }
    // the rest of the first group, in the same place; chains between its stitches written out
    let run: Item[] = [];
    const flush = () => { if (run.length) pieces.push(this.items(run, where)); run = []; };
    for (const it of remaining) {
      if (it.k === 'ch') { flush(); pieces.push(`ch ${it.n}`); } else run.push(it);
    }
    flush();
    if (eachRest) pieces.push(eachRest === 1 ? `${this.name(s)} ${isPost(s) ? 'around' : 'in'} next st` : `${this.name(s)} ${isPost(s) ? 'around' : 'in'} next ${eachRest} sts`);
    return { pieces, used };
  }
}

/**
 * An op a round can open with through `Writer.start`: a stitch (or stitches) worked into the next
 * place, or a decrease. Any other op there made the writer throw ("a round cannot start with …").
 */
const startable = (o: Op | undefined): boolean => !!o && (o.k === 'each' || o.k === 'tog' || (o.k === 'into' && o.items[0]?.k === 'st'));

/** An op that makes reverse sc (a crab-stitch round, notation 3.14). */
export const isCrab = (o: Op) => (o.k === 'each' && o.s.t === 'rsc') || (o.k === 'into' && o.items.some((it) => it.k === 'st' && it.s.t === 'rsc'));

/** Smallest block that the op list is a whole-number repetition of. */
export function period(ops: Op[]): number {
  const keys = ops.map((o) => JSON.stringify(o));
  for (let u = 1; u < keys.length; u++) {
    if (keys.length % u) continue;
    let ok = true;
    for (let i = u; i < keys.length && ok; i++) ok = keys[i] === keys[i % u];
    if (ok) return u;
  }
  return keys.length;
}

export interface RoundText {
  /** The instruction part after `Rnd N: ` and before the count annotation. */
  body: string;
}

/**
 * Write one round: the first repeat with its starting idiom, then `*…* x(N−1)`, then `join`.
 * `prevLead` = stitches of the previous round before its first chain space (for travel slip
 * stitches). `ring` = how a centre round opens its ring.
 */
export function writeRound(opts: {
  sector: Op[]; repeats: number; terms: Terms; prevLead: number; ring?: { chains: number }; fastenOff?: boolean;
  /** How the round is written (design elements, round three; absent = as before): see `Candidate.round`. */
  turn?: boolean; noJoin?: boolean;
}): string {
  const { sector, repeats, terms } = opts;
  const W = new Writer(terms);
  const u = period(sector);
  const unit = sector.slice(0, u);
  const total = repeats * (sector.length / u);
  const parts: string[] = [];
  if (opts.ring) parts.push(opts.ring.chains ? `ch ${opts.ring.chains}, join to form ring` : 'mr');
  // a turned joined round (notation 3.5): it walks the round below backwards from its last stitch;
  // the sector is already in that order. A turning chain that does not count, every op written out.
  if (opts.turn) {
    const R = new Writer(terms);
    const rep = unit.map((o) => R.op(o)).join(', ');
    const first = unit.find((o): o is Extract<Op, { k: 'each' }> => o.k === 'each') ?? undefined;
    const into = unit.find((o): o is Extract<Op, { k: 'into' }> => o.k === 'into');
    const s = first?.s ?? (into?.items.find((it) => it.k === 'st') as { s: Stitch } | undefined)?.s;
    const h = s && s.t !== 'cl' && s.t !== 'puff' && s.t !== 'pc' ? TCH[s.t] : 1;
    parts.push('turn', `ch ${h}`, total > 1 ? `*${rep}* x${total}` : rep, 'join');
    if (opts.fastenOff) parts.push('fasten off');
    return parts.join(', ');
  }
  // a round that opens with a chain loop (notation 3.4 `ch 5 (loop)`): it stands on the join of the
  // round below, and a plain join closes it there (3.5). Before round three no sector began with a
  // chain (the writer refused it), so no earlier round is written differently.
  if (unit[0]?.k === 'ch') {
    const R = new Writer(terms);
    const ops = unit.map((o) => R.op(o));
    ops[0] = `${ops[0]} (loop)`;
    parts.push(ops.join(', '));
    if (total > 1) {
      const R2 = new Writer(terms);
      parts.push(`*${unit.map((o) => R2.op(o)).join(', ')}* x${total - 1}`);
    }
    if (!opts.noJoin) parts.push('join');
    if (opts.fastenOff) parts.push('fasten off');
    return parts.join(', ');
  }
  // a round of reverse sc (crab stitch, notation 3.14): walks the round below backwards from the
  // stitch next to the join, without turning — `ch 1, do not turn, *…* xN, join` (the sector is
  // already in that order)
  if (unit.some(isCrab)) {
    const R = new Writer(terms);
    const rep = unit.map((o) => R.op(o)).join(', ');
    parts.push('ch 1', 'do not turn', total > 1 ? `*${rep}* x${total}` : rep, 'join');
    if (opts.fastenOff) parts.push('fasten off');
    return parts.join(', ');
  }
  // a round that opens on an earlier round, a picot or the other side of a chain (notation 3.13):
  // written as the vintage pieces write it, the repeat from its first stitch, no turning chain
  const literal = () => {
    const R = new Writer(terms);
    const rep = unit.map((o) => R.op(o)).join(', ');
    parts.push(total > 1 ? `*${rep}* x${total}` : rep);
    if (!opts.noJoin) parts.push('join');
    if (opts.fastenOff) parts.push('fasten off');
    return parts.join(', ');
  };
  {
    let i = 0;
    while (i < unit.length && (unit[i].k === 'skipSt' || unit[i].k === 'skipSp') && !isSpecialOp(unit[i])) i++;
    if (unit.length && (isSpecialOp(unit[Math.min(i, unit.length - 1)]) || unit.slice(0, i).some(isSpecialOp))) return literal();
  }
  // the op each idiom below would open the round with; when it is not a stitch (a space skipped and
  // then a stitch, a chain, a slip stitch, a picot, a ring…) every idiom below threw "a round cannot
  // start with …" (audit 2 §4): write the repeat as it stands instead, from its first op, as the
  // vintage pieces do. A chain made first (or a group that opens with one) is the round's loop,
  // written once as such (notation 3.4 `ch 5 (loop)`), as a round that starts with a chain is above.
  {
    let i = 0;
    while (i < unit.length && (unit[i].k === 'skipSt' || unit[i].k === 'skipSp')) i++;
    const viaMoved = i > 0 && i < unit.length && unit[i].k === 'into' && (unit[i] as { place: Place }).place.to === 'sp';
    const viaSkip = !viaMoved && unit[0]?.k === 'skipSt' && unit.length > 1 && !(unit[1].k === 'into' && unit[1].place.to !== 'st');
    const opener = viaMoved ? unit[i] : viaSkip ? unit[1] : unit[0];
    if (unit.length && !startable(opener)) {
      const head = unit.slice();
      const o = head[i];
      if (o?.k === 'into' && o.items[0]?.k === 'ch' && o.items.some((it) => it.k === 'st')) {
        const k = o.items.findIndex((it) => it.k !== 'ch');
        head.splice(i, 1, ...o.items.slice(0, k).map((it) => ({ k: 'ch', n: (it as { n: number }).n }) as Op), { ...o, items: o.items.slice(k) });
      }
      if (head[i]?.k !== 'ch') return literal();
      const F = new Writer(terms);
      parts.push(head.map((x, j) => (j === i ? `${F.op(x)} (loop)` : F.op(x))).join(', '));
      if (total > 1) {
        const R = new Writer(terms);
        parts.push(`*${unit.map((x) => R.op(x)).join(', ')}* x${total - 1}`);
      }
      if (!opts.noJoin) parts.push('join');
      if (opts.fastenOff) parts.push('fasten off');
      return parts.join(', ');
    }
  }
  // a repeat that skips stitches before a space: start at the space (the round travels to it) and
  // skip at the end of the repeat instead
  // a repeat that skips stitches or spaces before a space: start at that space (the round travels
  // to it) and do the skipping at the end of the repeat instead — but not in the last repeat, whose
  // skips are the travelled stitches and spaces
  let moved = 0;
  const travelSp: string[] = [];
  {
    let i = 0;
    while (i < unit.length && (unit[i].k === 'skipSt' || unit[i].k === 'skipSp')) i++;
    if (i > 0 && i < unit.length && unit[i].k === 'into' && (unit[i] as { place: Place }).place.to === 'sp') {
      const lead = unit.splice(0, i);
      for (const o of lead) if (o.k === 'skipSp') for (let k = 0; k < (o.n ?? 1); k++) travelSp.push(`${terms === 'UK' ? 'ss' : 'sl st'} in next ch-${o.len} sp`);
      unit.push(...lead);
      moved = lead.length;
    }
  }

  // a repeat that starts by skipping stitches (a wedge centred over the one below): travel across
  // them with slip stitches, work the repeat from its first stitch, and leave the skip off the
  // last repeat (it is the travelled stitches)
  if (unit[0]?.k === 'skipSt' && unit.length > 1 && !(unit[1].k === 'into' && unit[1].place.to !== 'st')) {
    const travel = unit[0].n;
    const rot: Op[] = unit.slice(1);
    const tail = rot[rot.length - 1];
    if (tail.k === 'skipSt') rot[rot.length - 1] = { k: 'skipSt', n: tail.n + travel };
    else rot.push({ k: 'skipSt', n: travel });
    const trim = (ops: Op[]): Op[] => {
      const o = ops.slice();
      const l = o[o.length - 1];
      if (l?.k === 'skipSt') { const n = l.n - travel; if (n > 0) o[o.length - 1] = { k: 'skipSt', n }; else o.pop(); }
      return o;
    };
    const first = total === 1 ? trim(rot) : rot;
    const { pieces, used } = W.start(first, 0, travel);
    parts.push(...pieces);
    for (const o of first.slice(used)) parts.push(W.op(o));
    if (total >= 2) {
      const R = new Writer(terms);
      R.lastKind = W.lastKind;
      const rep = rot.map((o) => R.op(o)).join(', ');
      if (total > 2) parts.push(`*${rep}* x${total - 2}`);
      const Lw = new Writer(terms);
      Lw.lastKind = R.lastKind;
      parts.push(...trim(rot).map((o) => Lw.op(o)));
    }
    parts.push('join');
    if (opts.fastenOff) parts.push('fasten off');
    return parts.join(', ');
  }

  // "dc in each st around" / "2 dc in each st around" when the repeat is a single plain stitch op
  const single = unit.length === 1 ? unit[0] : undefined;
  const st = new Writer(terms);
  if (single && single.k === 'each' && single.count === 1) {
    const { pieces } = W.start(unit, opts.prevLead);
    parts.push(...pieces, `${st.name(single.s)} in each st around`);
  } else if (single && single.k === 'into' && single.place.to === 'st' && single.items.length === 1 && single.items[0].k === 'st') {
    const { pieces } = W.start(unit, opts.prevLead);
    parts.push(...pieces, `${st.item(single.items[0])} in each st around`);
  } else if (single && single.k === 'into' && single.place.to === 'ring' && single.items.length === 1 && single.items[0].k === 'st') {
    // centre: all stitches into the ring in one go
    const it = single.items[0];
    const { pieces } = W.start([{ k: 'into', place: { to: 'ring' }, items: [{ k: 'st', s: it.s, n: it.n * total }] }], 0);
    parts.push(...pieces);
  } else if (travelSp.length) {
    // travel: across the stitches before the first space, then through the skipped spaces
    if (opts.prevLead === 2) parts.push(`${W.slst()} in next st`);
    else if (opts.prevLead > 2) parts.push(`${W.slst()} in next ${opts.prevLead - 1} sts`);
    parts.push(...travelSp);
    const { pieces, used } = W.start(unit, 1);
    parts.push(...pieces);
    // a single repeat is also the last: its moved skips are the travelled stitches and spaces
    for (const o of unit.slice(used, total === 1 ? unit.length - moved : unit.length)) parts.push(W.op(o));
    const R = new Writer(terms);
    R.lastKind = W.lastKind;
    const rep = unit.map((o) => R.op(o)).join(', ');
    if (total > 2) parts.push(`*${rep}* x${total - 2}`);
    if (total > 1) {
      const Lw = new Writer(terms);
      Lw.lastKind = R.lastKind;
      parts.push(...unit.slice(0, unit.length - moved).map((o) => Lw.op(o)));
    }
  } else {
    const { pieces, used } = W.start(unit, opts.prevLead);
    parts.push(...pieces);
    for (const o of unit.slice(used, total === 1 && moved ? unit.length - moved : unit.length)) parts.push(W.op(o));
    const R = new Writer(terms);
    R.lastKind = W.lastKind;
    // inside the repeat "same" refers to what the repeat itself worked into
    const rep = unit.map((o) => R.op(o)).join(', ');
    if (moved && total > 1) {
      if (total > 2) parts.push(`*${rep}* x${total - 2}`);
      const last = unit.slice(0, unit.length - moved);
      const Lw = new Writer(terms);
      Lw.lastKind = R.lastKind;
      parts.push(...last.map((o) => Lw.op(o)));
    } else if (total > 1) parts.push(`*${rep}* x${total - 1}`);
  }
  parts.push('join');
  if (opts.fastenOff) parts.push('fasten off');
  return parts.join(', ');
}

/** Count annotation for a round from its sector entries (× repeats). */
export function countAnnotation(entries: Entry[], repeats: number, terms: Terms, picots: number): string {
  const sts = entries.filter((e) => e.kind === 'st') as Extract<Entry, { kind: 'st' }>[];
  const kinds = new Map<string, number>();
  for (const e of sts) {
    const key = e.cluster ? 'cl' : e.type === 'popcorn' ? 'pc' : e.type === 'puff' ? 'puff' : plainName(e.type, terms);
    kinds.set(key, (kinds.get(key) ?? 0) + repeats);
  }
  const spaces = new Map<number, number>();
  for (const e of entries) if (e.kind === 'sp') spaces.set(e.len, (spaces.get(e.len) ?? 0) + repeats);
  const N = sts.length * repeats;
  const parts: string[] = [];
  if (kinds.size === 1 && !spaces.size && !picots) {
    const [k] = [...kinds.keys()];
    return k === 'cl' || k === 'pc' || k === 'puff' ? `(${N} ${k})` : `(${N})`;
  }
  if (kinds.size === 1) parts.push(`${N} ${[...kinds.keys()][0]}`);
  else {
    parts.push(`${N} sts`);
    for (const k of ['cl', 'pc', 'puff']) if (kinds.has(k)) parts.push(`${kinds.get(k)} ${k}`);
  }
  if (picots) parts.push(`${picots * repeats} picot`);
  for (const [len, c] of [...spaces.entries()].sort((a, b) => a[0] - b[0])) parts.push(`${c} ch-${len} sps`);
  return `(${parts.join(', ')})`;
}

/** Picots per sector. */
export function picotCount(ops: Op[]): number {
  let n = 0;
  for (const o of ops) {
    if (o.k === 'picot') n++;
    else if (o.k === 'into' || o.k === 'ring') {
      for (const it of o.items) if (it.k === 'picot') n++;
      // a joined ring's first picot is a slip stitch into the ring before (no picot of its own)
      if (o.k === 'ring' && o.join && o.form === 'hook' && o.items.some((it) => it.k === 'picot')) n--;
    }
  }
  return n;
}
