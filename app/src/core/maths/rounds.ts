/** A piece worked in a spiral, built up round by round, and the words of its rounds. Counts and texts only: whole numbers, the same everywhere. */
import { compressUnits, spreadEvenly, type AmiStitch, type Unit } from '../amigurumi';

export interface Rnd { text: string; count: number; /** said before the round */ before?: string[] | undefined }

export class Rounds {
  readonly list: Rnd[] = [];
  private seen: number[][] = [];
  /** plain stitches worked since the last increase, when the rule runs on from round to round */
  private since = 0;
  private words: string[] = [];
  constructor(readonly stitch: AmiStitch = 'sc') {}
  get count(): number { return this.list[this.list.length - 1]?.count ?? 0; }
  get rounds(): number { return this.list.length; }
  /** a note for the maker before the next round */
  say(...lines: string[]): this { this.words.push(...lines); return this; }
  add(text: string, count: number): this { this.list.push({ text, count, ...(this.words.length ? { before: this.words } : {}) }); this.words = []; return this; }
  ring(n: number): this { return this.add(`mr, ${n} ${this.stitch} in ring`, n); }
  chain(n: number): this { return this.add(`ch ${n}, join to form ring, ${this.stitch} in each ch of ring`, n); }
  even(k = 1): this { const n = this.count; for (let i = 0; i < k; i++) this.add(`${this.stitch} in each st around`, n); return this; }
  private units(u: Unit[]): this { return this.add(compressUnits(u, this.stitch), u.reduce((s, v) => s + (v === 'inc' ? 2 : 1), 0)); }
  /** to a count, its increases or decreases spread evenly and set between those of the round before */
  to(n: number): this {
    const from = this.count;
    if (n === from) return this.even();
    const s = spreadEvenly(from, Math.max(Math.ceil(from / 2), Math.min(2 * from, n)), { stagger: true, history: this.seen });
    this.seen = [s.angles, ...this.seen].slice(0, 2);
    return this.units(s.units);
  }
  /** the rule begins half way to its first increase */
  half(every: number): this { this.since = every >> 1; return this; }
  /** `every` stitches, then an increase, on and on round the spiral, for so many rounds */
  rule(every: number, rounds = 1): this {
    for (let r = 0; r < rounds; r++) {
      const u: Unit[] = [];
      for (let i = 0; i < this.count; i++) if (this.since >= every) { u.push('inc'); this.since = 0; } else { u.push('st'); this.since++; }
      this.units(u);
    }
    this.seen = [];
    return this;
  }
}

/** Lines of the pattern; equal rounds one after the other are said once. */
export function roundLines(rounds: readonly Rnd[], colour?: string, last = 'fasten off'): string[] {
  const out: string[] = [];
  for (let i = 0; i < rounds.length;) {
    let j = i;
    while (j + 1 < rounds.length - (last ? 1 : 0) && rounds[j + 1].text === rounds[i].text && rounds[j + 1].count === rounds[i].count && !rounds[j + 1].before) j++;
    for (const b of rounds[i].before ?? []) out.push(`# ${b}`);
    out.push(`${j > i ? `Rnds ${i + 1}-${j + 1}` : `Rnd ${i + 1}`}${i === 0 && colour ? ` (${colour})` : ''}: ${rounds[i].text}${j === rounds.length - 1 && last ? `, ${last}` : ''}. (${rounds[i].count})`);
    i = j + 1;
  }
  return out;
}
