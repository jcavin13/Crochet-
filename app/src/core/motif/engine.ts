/**
 * Round engine for motifs: one round (or row) worked into the previous round's target list,
 * exactly as the compiler would read it (notation.md 3.3), while writing its notation.
 *
 * Unlike the blanket studio's RoundSim (core/blanket/engine.ts), which it follows, this engine
 * keeps every node it makes — stitch type, what it is worked into, which corner group it belongs
 * to, which chain space a chain is in — so that the motif predictor (predict.ts) can apply the
 * flatness rules of spec/flatness.md (circle and polygon) and mirror the corner detector of
 * core/flatness/corners.ts on a round before anything is compiled. It also knows puffs, popcorns,
 * clusters, picots and back-loop stitches, and writes rows as well as rounds.
 *
 * Text is written with the blanket studio's run writer (`writeSegs`): runs merge ("dc in next 5
 * sts"), short periodic stretches become groups and the longest repeat a star repeat.
 */
import { stitchParam, type ParamSet } from '../params';
import { groupRepeats, intoNext, mergeRuns, writeSegs, type Seg } from '../blanket/write';
import { stitchName } from '../generate/emit';
import type { Entry, Plain, Stitch } from '../generate/types';

/** One target of a list: a stitch or a chain space (doily `Entry`), plus the corner flag. */
export type Tok = Entry & { corner?: boolean };

export type Unit = 'st' | 'sp' | { sp: number } | 'ring';

/** Something made into one place. */
export type MItem =
  | { st: Stitch; n?: number; loop?: 'blo' | 'flo' }
  | { ch: number }
  | { picot: number };

export interface NodeRec {
  kind: 'st' | 'ch' | 'tch' | 'slst' | 'picot';
  /** stitch type for sizes: 'sc' … 'dtr', 'puff', 'popcorn' (a cluster: its base) */
  type?: string;
  cl?: boolean;
  loop?: 'blo' | 'flo';
  /** entry of the list worked into; -1 none; -2 the ring */
  into: number;
  /** a chain of a chain space of this round */
  chain?: boolean;
  /** chain-space id (within the round) for chain nodes */
  sp?: number;
  /** a counting turning chain stands as this stitch */
  countsAs?: string;
  /** index of the corner group (in working order) the node belongs to */
  group?: number;
  /** a decrease over several stitches (its legs go into different places) */
  tog?: boolean;
}

export interface EngineRound {
  text: string;
  count: string;
  nodes: NodeRec[];
  /** the list the next round works into (corners marked) */
  next: Tok[];
  stitches: number;
  spaces: Record<number, number>;
  /** a chain ring was made with this many chains (0 = magic ring); undefined: no ring */
  ring?: number;
}

const TCH: Record<string, number> = { sc: 1, hdc: 2, dc: 3, tr: 4, dtr: 5 };

export const entryType = (s: Stitch): { type: string; cl?: boolean } =>
  s.t === 'cl' ? { type: s.base, cl: true } : s.t === 'puff' ? { type: 'puff' } : s.t === 'pc' ? { type: 'popcorn' } : { type: s.t };

export const itemName = (m: MItem): string => {
  if ('ch' in m) return `ch ${m.ch}`;
  if ('picot' in m) return m.picot === 3 ? 'picot' : `ch-${m.picot} picot`;
  const nm = stitchName(m.st, 'US') + (m.loop ? ` ${m.loop}` : '');
  return m.n && m.n > 1 ? `${m.n} ${nm}` : nm;
};

/** "3 dc", "(2 dc, ch 2, 2 dc)" — what goes before " in <place>". */
export const itemsHead = (ms: MItem[]): string => (ms.length === 1 && !('ch' in ms[0]) && !('picot' in ms[0]) ? itemName(ms[0]) : `(${ms.map(itemName).join(', ')})`);

const unitWords = (u: Unit): [string, string] => {
  if (u === 'st') return ['st', 'sts'];
  if (u === 'sp') return ['ch-sp', 'ch-sps'];
  if (u === 'ring') return ['ring', 'ring'];
  return [`ch-${u.sp} sp`, `ch-${u.sp} sps`];
};

function matches(t: Tok, u: Unit): boolean {
  if (u === 'st') return t.kind === 'st';
  if (u === 'sp') return t.kind === 'sp';
  if (u === 'ring') return false;
  return t.kind === 'sp' && t.len === u.sp;
}

export class MotifRound {
  cur = 0;
  nodes: NodeRec[] = [];
  private segs: Seg[] = [];
  private made = false;
  private lastUsed = -1;
  private spId = -1;
  private inChain = false;
  private groupId = -1;
  private ringChains?: number;
  /** segment indices where a chunk (corner + side) starts, for the star repeat over sides */
  private marks: number[] = [];

  constructor(public list: Tok[], public P: ParamSet) {}

  private push(n: NodeRec) {
    if (n.kind === 'ch' && n.chain) {
      if (!this.inChain) { this.spId++; this.inChain = true; }
      n.sp = this.spId;
    } else if (n.kind !== 'tch') this.inChain = false;
    if (this.groupId >= 0 && (n.kind === 'st' || (n.kind === 'tch' && n.countsAs) || n.kind === 'ch' || n.kind === 'picot')) n.group = this.groupId;
    this.nodes.push(n);
  }

  private find(u: Unit): number {
    for (let k = this.cur; k < this.list.length; k++) if (matches(this.list[k], u)) return k;
    throw new Error(`motif engine: no ${JSON.stringify(u)} left (cursor ${this.cur} of ${this.list.length})`);
  }
  /** Targets of `u` left after the cursor. */
  remaining(u: Unit): number {
    let n = 0;
    for (let k = this.cur; k < this.list.length; k++) if (matches(this.list[k], u)) n++;
    return n;
  }

  private seg(key: string, phrase: (n: number) => string, fixed = false) {
    this.segs.push({ key, n: 1, phrase, fixed });
  }
  text(t: string) { this.seg(`txt:${t}`, () => t, true); }

  private makeInto(ms: MItem[], into: number) {
    for (const m of ms) {
      if ('ch' in m) { for (let i = 0; i < m.ch; i++) this.push({ kind: 'ch', into: -1, chain: this.made }); continue; }
      if ('picot' in m) { this.push({ kind: 'picot', into: -1 }); continue; }
      this.made = true;
      const { type, cl } = entryType(m.st);
      for (let i = 0; i < (m.n ?? 1); i++) this.push({ kind: 'st', type, cl, loop: m.loop, into });
    }
  }

  /** Start a new chunk of text (one corner and its side): identical chunks become a star repeat. */
  mark() { this.marks.push(this.segs.length); }

  /** Corner groups: everything made between begin and end belongs to one group. */
  beginCorner() { this.groupId = Math.max(this.groupId, ...this.nodes.map((n) => n.group ?? -1)) + 1; }
  endCorner() { this.groupId = -1; }

  /** `mr` or `ch N, join to form ring`. */
  ring(chains: number) {
    this.ringChains = chains;
    this.text(chains ? `ch ${chains}, join to form ring` : 'mr');
  }

  /** Non-counting turning chain for a round of `type`. */
  tch(type: string) {
    const n = TCH[type] ?? 3;
    for (let i = 0; i < n; i++) this.push({ kind: 'tch', into: -1 });
    this.text(n === 1 ? 'ch 1' : `ch ${n} (does not count as st)`);
  }

  /** Counting turning chain: stands on the last target used (or the next stitch, or the ring). */
  tchCounts(type: Plain, extraCh = 0) {
    const n = TCH[type];
    let base = this.lastUsed;
    if (base === -1) {
      if (this.ringChains !== undefined) { base = -2; this.lastUsed = -2; }
      else { base = this.find('st'); this.cur = base + 1; this.lastUsed = base; }
    }
    for (let i = 0; i < n - 1; i++) this.push({ kind: 'tch', into: -1 });
    this.made = true;
    this.push({ kind: 'tch', into: base, countsAs: type });
    this.inChain = false;
    for (let i = 0; i < extraCh; i++) this.push({ kind: 'ch', into: -1, chain: true });
    this.text(`ch ${n + extraCh} (counts as ${type}${extraCh ? `, ch ${extraCh}` : ''})`);
  }

  /** `ms` into the next target matching `u`. */
  into(u: Unit, ms: MItem[]) {
    let k: number;
    if (u === 'ring') k = -2;
    else { k = this.find(u); this.cur = k + 1; }
    this.lastUsed = k;
    this.makeInto(ms, k);
    const [one, many] = unitWords(u);
    const head = itemsHead(ms);
    // consecutive identical places merge ("dc in each of next 2 ch-1 sps"): a counted "next N" takes
    // the next N targets of that unit in order (notation.md 3.3), exactly as the separate items would
    const key = `into:${JSON.stringify(u)}:${JSON.stringify(ms)}`;
    if (u === 'ring') { this.seg(key, () => `${head} in ring`, true); return; }
    const single = ms.length === 1 && 'st' in ms[0] && ms[0].st.t !== 'cl' && ms[0].st.t !== 'puff' && ms[0].st.t !== 'pc' ? ms[0] : undefined;
    this.seg(key, (n) => (single
      ? intoNext(stitchName(single.st, 'US') + (single.loop ? ` ${single.loop}` : ''), single.n ?? 1, one, many, n)
      : n === 1 ? `${head} in next ${one}` : `${head} in each of next ${n} ${many}`));
  }

  /** `ms` into the place used last ("in same st / sp / ring"). */
  same(ms: MItem[]) {
    if (this.lastUsed === -1) throw new Error('motif engine: same before any target');
    this.makeInto(ms, this.lastUsed);
    const where = this.lastUsed === -2 ? 'ring' : this.list[this.lastUsed].kind === 'sp' ? 'same sp' : 'same st';
    this.text(`${itemsHead(ms)} in ${where}`);
  }

  /** Skip the next target matching u ("sk next st"). */
  skip(u: Unit = 'st') {
    const k = this.find(u);
    this.cur = k + 1;
    const [one, many] = unitWords(u);
    this.seg(`sk:${JSON.stringify(u)}`, (n) => (n === 1 ? `sk next ${one}` : `sk next ${n} ${many}`));
  }

  /** Decrease over the next n stitches. */
  tog(type: Plain, n: number) {
    let last = -1;
    for (let i = 0; i < n; i++) { last = this.find('st'); this.cur = last + 1; }
    this.lastUsed = last;
    this.made = true;
    this.push({ kind: 'st', type, into: last, tog: true });
    this.seg(`tog:${type}${n}`, () => `${type}${n}tog`, true);
  }

  /** Slip stitch into the next target matching u (travel). */
  slst(u: Unit = 'st') {
    const k = this.find(u);
    this.cur = k + 1;
    this.lastUsed = k;
    this.push({ kind: 'slst', into: k });
    const [one, many] = unitWords(u);
    this.seg(`sl:${JSON.stringify(u)}`, (n) => (n === 1 ? `sl st in next ${one}` : `sl st in next ${n} ${many}`));
  }

  chain(n: number) {
    if (n <= 0) return;
    for (let i = 0; i < n; i++) this.push({ kind: this.made ? 'ch' : 'tch', into: -1, chain: this.made });
    this.seg(`ch:${n}`, (r) => `ch ${n * r}`);
  }

  picot(n = 3) {
    this.push({ kind: 'picot', into: -1 });
    this.seg(`picot:${n}`, () => (n === 3 ? 'picot' : `ch-${n} picot`), true);
  }

  join() {
    this.push({ kind: 'slst', into: -1 });
    this.text('join');
  }

  finish(): EngineRound {
    // next list: counting nodes and chain spaces (maximal runs of chain-space chains), in order
    const next: { tok: Tok; node: number }[] = [];
    const spaces: Record<number, number> = {};
    for (let i = 0; i < this.nodes.length; i++) {
      const n = this.nodes[i];
      if (n.kind === 'ch' && n.chain) {
        let j = i;
        while (j + 1 < this.nodes.length && this.nodes[j + 1].kind === 'ch' && this.nodes[j + 1].chain && this.nodes[j + 1].sp === n.sp) j++;
        const len = j - i + 1;
        next.push({ tok: { kind: 'sp', len }, node: i });
        spaces[len] = (spaces[len] ?? 0) + 1;
        i = j;
        continue;
      }
      if (n.kind === 'st') next.push({ tok: { kind: 'st', type: n.type as Plain, ...(n.cl ? { cluster: true } : {}) }, node: i });
      else if (n.kind === 'tch' && n.countsAs) next.push({ tok: { kind: 'st', type: n.countsAs as Plain }, node: i });
    }
    // corners of the next list: per corner group, the chain space inside it or its middle stitch
    const groups = new Map<number, number[]>();
    this.nodes.forEach((n, i) => { if (n.group !== undefined) { const l = groups.get(n.group) ?? []; l.push(i); groups.set(n.group, l); } });
    for (const ids of groups.values()) {
      const counting = ids.filter((i) => this.nodes[i].kind === 'st' || (this.nodes[i].kind === 'tch' && this.nodes[i].countsAs));
      if (!counting.length) continue;
      const lo = counting[0], hi = counting[counting.length - 1];
      const inside = next.filter((x) => x.tok.kind === 'sp' && x.node > lo && x.node < hi);
      const pick = inside.length ? inside[Math.floor((inside.length - 1) / 2)] : next.find((x) => x.node === counting[Math.floor(counting.length / 2)]);
      if (pick) pick.tok.corner = true;
    }
    const stitches = next.filter((x) => x.tok.kind === 'st').length;
    const text = this.marks.length ? chunkText(this.segs, this.marks) : writeSegs(this.segs);
    const sp = Object.entries(spaces).sort((a, b) => Number(a[0]) - Number(b[0])).map(([len, k]) => `${k} ch-${len} sps`);
    const count = `(${sp.length ? `${stitches} sts, ${sp.join(', ')}` : stitches})`;
    return { text, count, nodes: this.nodes, next: next.map((x) => x.tok), stitches, spaces, ring: this.ringChains };
  }
}

/** Width and height of a stitch type in a param set. */
export const sizeOf = (P: ParamSet, type: string) => stitchParam(P, type as Plain);

const segText = (s: Seg) => s.phrase(s.n);

/**
 * Text of a round written as chunks (before the first corner, then one chunk per corner + side,
 * then the join): the longest run of identical chunks becomes `*…* xN`; inside a chunk, runs merge
 * and short periodic stretches become groups (a star repeat cannot hold another star).
 */
function chunkText(segs: Seg[], marks: number[]): string {
  const bounds = [0, ...marks, segs.length];
  const chunks: string[] = [];
  for (let i = 0; i + 1 < bounds.length; i++) {
    const part = segs.slice(bounds[i], bounds[i + 1]);
    chunks.push(part.length ? groupRepeats(mergeRuns(part)).map(segText).join(', ') : '');
  }
  // longest run of identical, non-empty chunks
  let best = { at: -1, len: 1 };
  for (let i = 0; i < chunks.length; i++) {
    if (!chunks[i]) continue;
    let j = i + 1;
    while (j < chunks.length && chunks[j] === chunks[i]) j++;
    if (j - i > best.len) best = { at: i, len: j - i };
  }
  const out: string[] = [];
  chunks.forEach((c, i) => {
    if (best.at >= 0 && i > best.at && i < best.at + best.len) return;
    if (!c) return;
    out.push(best.at === i ? `*${c}* x${best.len}` : c);
  });
  return out.join(', ');
}
