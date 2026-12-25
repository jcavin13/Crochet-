/**
 * A step of the counter in full words: "3 dc in next ch-2 sp" → "3 double crochet in the next
 * chain-2 space", for a glance from the hook and for reading aloud.
 *
 * It reads the canonical step text (the notation printer's, or the graph's own, `counter/text.ts`),
 * so nothing the pattern says is lost on the way: skipped stitches, loops, earlier rounds. The
 * abbreviations are those of `terms`; no abbreviation is left over in any step of any pattern the
 * app holds (`along.test.ts`).
 */
import type { Terms } from '../graph/types';

const US: Record<string, string> = {
  sc: 'single crochet', hdc: 'half double crochet', dc: 'double crochet', tr: 'treble crochet', dtr: 'double treble crochet',
  trtr: 'triple treble crochet', qtr: 'quadruple treble crochet', rsc: 'reverse single crochet',
};
const UK: Record<string, string> = {
  dc: 'double crochet', htr: 'half treble crochet', tr: 'treble crochet', dtr: 'double treble crochet', trtr: 'triple treble crochet',
  qtr: 'quadruple treble crochet', quintr: 'quintuple treble crochet', qutr: 'quintuple treble crochet', rdc: 'reverse double crochet',
};
const FULL: Record<Terms, Record<string, string>> = { US, UK };

/** The full name of a stitch abbreviation in the given terms ("dc" → "double crochet"); itself when unknown. */
export const fullName = (abbr: string, terms: Terms): string => FULL[terms][abbr] ?? abbr;

const an = (w: string) => (/^[aeiou]/i.test(w) ? 'an' : 'a');
const cap = (s: string) => (s ? s[0].toUpperCase() + s.slice(1) : s);

/** Commas outside brackets. */
function clauses(text: string): string[] {
  const out: string[] = [];
  let depth = 0, from = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '(' || c === '[') depth++;
    else if (c === ')' || c === ']') depth--;
    else if (c === ',' && depth === 0) { out.push(text.slice(from, i).trim()); from = i + 1; }
  }
  out.push(text.slice(from).trim());
  return out.filter(Boolean);
}

/** "sk 1 ch-2 sp, sk 1 ch-2 sp" is one thing to do: skip 2. */
function skips(list: string[]): string[] {
  const out: string[] = [];
  for (const c of list) {
    const a = /^(sk|miss) (\d+) (.*?)(s?)$/.exec(out[out.length - 1] ?? ''), b = /^(?:sk|miss) (\d+) (.*?)(s?)$/.exec(c);
    if (a && b && a[3] === b[2] && !/ of /.test(a[3])) out[out.length - 1] = `${a[1]} ${Number(a[2]) + Number(b[1])} ${a[3]}s`;
    else out.push(c);
  }
  return out;
}

/** End of the bracket that opens at 0, or −1. */
function closing(text: string): number {
  let depth = 0;
  for (let i = 0; i < text.length; i++) {
    if (text[i] === '(' || text[i] === '[') depth++;
    else if ((text[i] === ')' || text[i] === ']') && --depth === 0) return i;
  }
  return -1;
}

class Words {
  private names: string;
  constructor(private terms: Terms) {
    this.names = Object.keys(FULL[terms]).sort((a, b) => b.length - a.length).join('|');
  }

  private name(a: string) { return FULL[this.terms][a] ?? a; }

  /** Units, loops and rounds; articles where a place is named. */
  private place(s: string): string {
    const N = this.names;
    return s
      // where in the stitch
      .replace(/\bin flo of\b/g, 'in the front loop only of').replace(/\bin blo of\b/g, 'in the back loop only of')
      .replace(/\bflo\b/g, 'in the front loop only').replace(/\bblo\b/g, 'in the back loop only')
      .replace(/ \(skipped ch form a sp\)/g, ' (the skipped chains make a space)')
      .replace(new RegExp(` \\(skipped ch count as (${N}), ch (\\d+)\\)`, 'g'), (_m, t: string, n: string) => ` (the skipped chains count as ${an(this.name(t))} ${this.name(t)} and chain ${n})`)
      .replace(new RegExp(` \\(skipped ch count as (${N}), sp\\)`, 'g'), (_m, t: string) => ` (the skipped chains count as ${an(this.name(t))} ${this.name(t)} and a space)`)
      .replace(new RegExp(` \\(skipped ch count as (${N})\\)`, 'g'), (_m, t: string) => ` (the skipped chains count as ${an(this.name(t))} ${this.name(t)})`)
      .replace(/\btop of tch\b/g, 'top of the turning chain').replace(/\btop of beg ch-(\d+)\b/g, 'top of the beginning chain $1').replace(/\btop of beg ch\b/g, 'top of the beginning chain')
      .replace(/\bch from hook\b/g, 'chain from the hook')
      .replace(/\brow ends\b/g, 'row ends').replace(/\bof Rnd (\d+)/g, 'of round $1').replace(/\bof Row (\d+)/g, 'of row $1')
      .replace(/\bRnd (\d+)/g, 'round $1').replace(/\bRow (\d+)/g, 'row $1')
      .replace(/(\d+) rnds? below\b/g, (_m, n: string) => `${n === '1' ? '1 round' : `${n} rounds`} below`).replace(/(\d+) rows? below\b/g, (_m, n: string) => `${n === '1' ? '1 row' : `${n} rows`} below`)
      .replace(/\bch-(\d+) picots\b/g, 'picots of $1 chains').replace(/\bch-(\d+) picot\b/g, 'picot of $1 chains')
      .replace(/\bch-(\d+) (sps?|loops?)\b/g, (_m, n: string, u: string) => `chain-${n} ${u === 'sp' ? 'space' : u === 'sps' ? 'spaces' : u}`)
      .replace(/\bsts and sps\b/g, 'stitches and spaces').replace(/\bst and sp\b/g, 'stitch or space')
      .replace(new RegExp(`\\b(\\d+)-(${N}) cl\\b`, 'g'), (_m, n: string, t: string) => `cluster of ${n} ${this.name(t)}`)
      .replace(/\bcl\b/g, 'cluster').replace(/\bpc\b/g, 'popcorn')
      .replace(/\bsts\b/g, 'stitches').replace(/\bst\b/g, 'stitch').replace(/\bsps\b/g, 'spaces').replace(/\bsp\b/g, 'space').replace(/\bchs\b/g, 'chains').replace(/\bch\b/g, 'chain')
      .replace(new RegExp(`\\b(fp|bp)(${N})\\b`, 'g'), (_m, p: string, t: string) => `${p === 'fp' ? 'front' : 'back'} post ${this.name(t)}`)
      .replace(new RegExp(`\\b(${N})(\\d+)tog\\b`, 'g'), (_m, t: string, n: string) => `${this.name(t)} ${n} together`)
      .replace(new RegExp(`\\b(${N})\\b`, 'g'), (_m, t: string) => this.name(t))
      .replace(/\b(?:sl st|sl stitch|ss)\b/g, 'slip stitch')
      // "in next 5 stitches" → "in each of the next 5 stitches"; "in next stitch" → "in the next stitch"
      .replace(/\b(in|around|over) ((?:the (?:front|back) loop only of )?)next (\d+) /g, (_m, p: string, l: string, n: string) => `${p} ${l}each of the next ${n} `)
      .replace(/\bbetween next\b/g, 'between the next')
      .replace(/\b(in|around|over|of|between|and) (next|same|first|last|corner|middle|corresponding|ring|other side|top|\d+(?:st|nd|rd|th))\b/g, '$1 the $2')
      .replace(/\bin the row end\b/g, 'in the end of the row')
      .replace(/\bas join\b/g, 'as the join').replace(/\bas first slip stitch\b/g, 'as the first slip stitch')
      .replace(/\bas the first (sl st|ss)\b/g, 'as the first slip stitch')
      // "in each of next 2 sp" (the printer keeps the unit single)
      .replace(/\b(each of the next \d+ (?:chain-\d+ )?)(stitch|space|chain|loop)$/, (_m, h: string, u: string) => `${h}${u === 'stitch' ? 'stitches' : `${u}s`}`)
      .replace(/\beach of next (\d+)/g, 'each of the next $1')
      .replace(/\bof foundation chain\b/g, 'of the foundation chain');
  }

  /** "2 dc", "inc", "5-dc shell", "dc3tog", "fpdc", "ch-3 picot"… at the start of a clause: words, and what is left. */
  private stitch(s: string): { words: string; rest: string } | undefined {
    const N = this.names;
    let m: RegExpExecArray | null;
    const times = (n: string | undefined) => (n ? `${n} ` : '');
    if ((m = new RegExp(`^(?:(\\d+) )?inc \\(2 (${N}) in next st\\)`).exec(s))) return { words: `increase: 2 ${this.name(m[2])} in the next stitch${m[1] ? `, ${m[1]} times` : ''}`, rest: s.slice(m[0].length) };
    if ((m = new RegExp(`^(?:(\\d+) )?(?:(${N}) )?inc\\b`).exec(s))) return { words: `${m[1] ? `${m[1]} increases` : 'increase'} (2 ${this.name(m[2] ?? (this.terms === 'US' ? 'sc' : 'dc'))}${m[1] ? ' each' : ''})`, rest: s.slice(m[0].length) };
    if ((m = /^(?:(\d+) )?(invdec|dec|sc2tog)\b/.exec(s)) && m[2] !== 'sc2tog') {
      const b = this.name(this.terms === 'US' ? 'sc' : 'dc'), inv = m[2] === 'invdec' ? 'invisible decrease' : 'decrease';
      return { words: m[1] ? `${m[1]} ${inv}s (${b} 2 stitches together each time)` : `${inv}: ${b} the next 2 stitches together`, rest: s.slice(m[0].length) };
    }
    if ((m = new RegExp(`^(?:(\\d+) )?(fp|bp)?(${N})(\\d+)tog\\b`).exec(s))) {
      const nm = `${m[2] ? `${m[2] === 'fp' ? 'front' : 'back'} post ` : ''}${this.name(m[3])}`, rest = s.slice(m[0].length);
      // "tr5tog in next 5 sts", "tr3tog over 3 sts": one stitch over all of them
      const over = new RegExp(`^ (?:in|over) (?:next )?${m[4]} (\\S+(?: \\S+)?)$`).exec(rest);
      if (over && !m[1]) return { words: `${nm} the next ${m[4]} ${this.place(over[1])} together`, rest: '' };
      // with a place of its own the legs say where; without one they go over the next stitches
      return { words: rest.trim() || m[1] ? `${times(m[1])}${nm} ${m[4]} together` : `${nm} the next ${m[4]} stitches together`, rest };
    }
    if ((m = new RegExp(`^(?:(\\d+) )?(\\d+)-(${N}) (cl|pc|shell)\\b`).exec(s))) {
      const k = m[4] === 'cl' ? 'cluster' : m[4] === 'pc' ? 'popcorn' : 'shell';
      return { words: `${m[1] ? `${m[1]} ${k}s` : k} of ${m[2]} ${this.name(m[3])}`, rest: s.slice(m[0].length) };
    }
    if ((m = /^(?:(\d+) )?(\d+)-loop puff\b/.exec(s))) return { words: `${m[1] ? `${m[1]} puff stitches` : 'puff stitch'} of ${m[2]} loops`, rest: s.slice(m[0].length) };
    if ((m = /^(?:(\d+) )?(\d+)-wrap (?:roll|bullion) st\b/.exec(s))) return { words: `${m[1] ? `${m[1]} roll stitches` : 'roll stitch'} of ${m[2]} wraps`, rest: s.slice(m[0].length) };
    if ((m = /^(?:(\d+) )?ch-(\d+) picot\b/.exec(s))) return { words: `${m[1] ? `${m[1]} picots` : 'picot'} of ${m[2]} chains`, rest: s.slice(m[0].length) };
    const plain: [RegExp, string, string][] = [
      [/^(?:(\d+) )?cl\b/, 'cluster of 3', 'clusters of 3'], [/^(?:(\d+) )?bobble\b/, 'bobble', 'bobbles'], [/^(?:(\d+) )?puff\b/, 'puff stitch', 'puff stitches'],
      [/^(?:(\d+) )?pc\b/, 'popcorn', 'popcorns'], [/^(?:(\d+) )?picot\b/, 'picot', 'picots'], [/^(?:(\d+) )?shell\b/, 'shell of 5', 'shells of 5'],
      [/^(?:(\d+) )?v-st\b/, 'V-stitch', 'V-stitches'], [/^(?:(\d+) )?crab (?:st|stitch)\b/, 'crab stitch', 'crab stitches'],
      [/^(?:(\d+) )?(?:roll|bullion) st\b/, 'roll stitch', 'roll stitches'], [/^(?:(\d+) )?knot (?:st|stitch)\b/, 'knot stitch', 'knot stitches'],
      [/^(?:(\d+) )?clones knot\b/, 'Clones knot', 'Clones knots'], [/^(?:(\d+) )?(?:sl st|ss)\b/, 'slip stitch', 'slip stitches'],
    ];
    for (const [re, one, many] of plain) if ((m = re.exec(s))) {
      const tail = /of [35]$/.test(one) ? ` ${this.name(this.terms === 'US' ? 'dc' : 'tr')}` : '';
      return { words: (m[1] && m[1] !== '1' ? `${m[1]} ${many}` : one) + tail, rest: s.slice(m[0].length) };
    }
    if ((m = new RegExp(`^(?:(\\d+) )?(reverse |fp|bp)?(${N})\\b`).exec(s))) {
      const pre = m[2] === 'fp' ? 'front post ' : m[2] === 'bp' ? 'back post ' : m[2] ?? '';
      return { words: `${times(m[1])}${pre}${this.name(m[3])}`, rest: s.slice(m[0].length) };
    }
    return undefined;
  }

  private chain(s: string): string | undefined {
    const N = this.names;
    const m = /^ch(?: (\d+))?(?: \((.*)\))?$/.exec(s);
    if (!m) return undefined;
    const base = m[1] ? `chain ${m[1]}` : 'chain 1';
    const note = m[2];
    if (!note) return base;
    let k: RegExpExecArray | null;
    if ((k = new RegExp(`^counts as (first )?(${N})(?:, ch (\\d+))?(, sp|, ch-\\d+ sp)?$`).exec(note))) {
      const t = this.name(k[2]);
      return `${base} (counts as ${k[1] ? 'the first' : an(t)} ${t}${k[3] ? ` and chain ${k[3]}` : ''}${k[4] ? ' and a space' : ''})`;
    }
    if (note === 'does not count as st') return `${base} (does not count as a stitch)`;
    if (note === 'counts as leg') return `${base} (counts as the first leg)`;
    if (note === 'loop') return `${base} (a loop)`;
    // one chain of a run, stitch by stitch: "ch (2 of 4, ch-4 sp)", "ch (turning ch, 2 of 3)"
    if ((k = /^(turning ch, )?(\d+) of (\d+)(?:, (.+))?$/.exec(note))) {
      const of = k[4] === 'ring' ? ' for the ring' : '';
      if (k[3] === '1') return `chain 1${k[1] ? ' at the start' : ''}${of}`;
      return `chain: ${k[2]} of ${k[3]}${k[1] ? ' at the start' : ''}${of}`;
    }
    return `${base} (${this.place(note)})`;
  }

  clause(s: string): string {
    const T = this.terms;
    const fixed: Record<string, string> = {
      'magic ring': 'make a magic ring', mr: 'make a magic ring', 'join to form ring': 'slip stitch in the first chain to form a ring',
      join: 'slip stitch to join the round', 'sl st to join': 'slip stitch to join the round', 'ss to join': 'slip stitch to join the round',
      'fasten off': 'fasten off',  turn: 'turn your work', 'do not turn': 'do not turn', "don't turn": 'do not turn', 'without turning': 'do not turn',
      'working along the other side of the chain': 'now work along the other side of the chain', 'padding ring': 'wind a padding ring', pr: 'wind a padding ring',
    };
    if (fixed[s]) return fixed[s];
    let m: RegExpExecArray | null;
    if ((m = /^(?:padding ring|pr) \((\d+) wraps\)$/.exec(s))) return `wind a padding ring, ${m[1]} times round`;
    if ((m = /^(?:sk|miss) (corresponding |other side of )?(.*)$/.exec(s))) {
      return `skip ${m[1] === 'corresponding ' ? 'the corresponding ' : m[1] ? 'the other side of ' : ''}${this.place(m[2])}`;
    }
    if ((m = /^(leave|leaving) (rem|remaining|\d+) (.*) unworked$/.exec(s))) return `leave ${/^\d/.test(m[2]) ? m[2] : 'the remaining'} ${this.place(m[3])} unworked`;
    if ((m = /^(change to|join|with|using|in) ([A-Za-z][\w-]*)$/.exec(s)) && !new RegExp(`^(${this.names})$`).test(m[2])) return m[1] === 'join' ? `join yarn ${m[2]}` : `change to yarn ${m[2]}`;
    if ((m = /^working over (cord|ring|.*)$/.exec(s))) return `work over the ${this.place(m[1])}`;
    if ((m = /^drop (cord|ring|.*)$/.exec(s)) && !s.startsWith('drop loop')) return `let go of the ${m[1]}`;
    if ((m = /^drop loop (.*)$/.exec(s))) return `take the loop off the hook and pull it through ${this.place(m[1]).replace(/^in /, '')}`;
    if ((m = /^join with drop loop(.*)$/.exec(s))) return `join: take the loop off the hook and pull it through${this.place(m[1]).replace(/^ in /, ' ')}`;
    if ((m = /^join with (?:sl st|ss) (.*)$/.exec(s))) return `join with a slip stitch ${this.place(m[1])}`;
    if ((m = /^along (point|side) (\d+) of (.*)$/.exec(s))) return `along ${m[1]} ${m[2]} of ${m[3]}`;
    if ((m = /^(?:sl st|ss) in (\d+(?:st|nd|rd|th)) ch from hook to form ring$/.exec(s))) return `slip stitch in the ${m[1]} chain from the hook to form a ring`;
    if ((m = /^(?:sl st|ss) in first ch \(join to form ring\)$/.exec(s))) return 'slip stitch in the first chain to form a ring';
    // reverse sc (crab stitch): which way to work
    const back = / \(reverse (?:sc|dc) — work left to right\)$/.exec(s);
    if (back) return `${this.clause(s.slice(0, back.index))}, working backwards, left to right`;
    if (s.startsWith('(') || s.startsWith('[')) {
      const end = closing(s);
      if (end > 0) {
        const inner = this.text(s.slice(1, end)), tail = s.slice(end + 1).trim();
        const x = / ?x(\d+)$/.exec(tail);
        const where = (x ? tail.slice(0, x.index) : tail).trim();
        const all = where ? `, all ${this.where(where)}` : '';
        return `${inner}${all}${x ? `, ${x[1]} times` : ''}`;
      }
    }
    const ch = this.chain(s);
    if (ch) return ch;
    const st = this.stitch(s);
    if (st) {
      let rest = st.rest.trim();
      // the legs of a decrease: "(in same st, in next st)"
      const legs = /^(.*?)\((?=(?:\d+ legs? )?(?:in|between|around|sk|miss) )(.*)\)$/.exec(rest);
      if (legs) rest = `${legs[1].trim()}`;
      const legWords = legs ? `, ${clauses(legs[2]).map((l) => (/^(?:sk|miss) /.test(l) ? this.clause(l) : `${/^\d+ legs? /.test(l) ? '' : 'one '}${this.where(l)}`)).join(', ')}` : '';
      // "(inc 1/2)", "(shell 2/5)": one stitch of several in one place, stitch by stitch
      const of = / ?\((inc|shell|V-st) (\d+)\/(\d+)\)( \(join\))?$/.exec(rest);
      if (of) rest = rest.slice(0, of.index);
      const ofWords = of ? ` (${of[2]} of ${of[3]} ${of[1] === 'inc' ? 'in the same place' : of[1] === 'shell' ? 'of the shell' : 'of the V-stitch'})` : '';
      const join = / ?\(join\)$/.exec(rest);
      if (join) rest = rest.slice(0, join.index);
      const x = / ?x(\d+)$/.exec(rest);
      if (x) rest = rest.slice(0, x.index);
      return `${st.words}${rest ? ` ${this.where(rest.trim())}` : ''}${legWords}${ofWords}${join ? ', to join' : ''}${x ? `, ${x[1]} times` : ''}`;
    }
    void T;
    return this.place(s);
  }

  /** "in next ch-2 sp", "blo in next 3 sts", "over 2 sts": the place, with its articles. */
  private where(s: string): string {
    let t = this.place(s);
    // "in the back loop only in each of the next 3 stitches" reads better the other way round
    t = t.replace(/^in the (front|back) loop only (in|around) (?!the |each )(.*)$/, 'in the $1 loop only of the $3').replace(/^in the (front|back) loop only (in|around) (.*)$/, 'in the $1 loop only of $3');
    t = t.replace(/^between (?!the )(.*?) and (?!the )/, 'between the $1 and the ').replace(/^between the (.*?) and (?!the )/, 'between the $1 and the ').replace(/^between (?!the )/, 'between the ');
    // stitch by stitch: "in double crochet of round 1", "in ch-2 space"
    t = t.replace(new RegExp(`^(in|around|over|working over) (?!the |each |a |an |\\d|corner)`), '$1 the ');
    return t.replace(/\bin the each\b/, 'in each').replace(/^working over/, 'worked over');
  }

  /** Inside brackets: the stitches one after the other. */
  text(s: string): string {
    return clauses(s).map((c) => this.clause(c)).join(', ');
  }

  /** A whole step: what is done first, then what is done next. */
  step(s: string): string {
    return skips(clauses(s)).map((c) => this.clause(this.placed(c))).join(', then ');
  }

  /** "sc", "2 sc" on their own mean the next stitch, the next 2 stitches: a sentence says so. */
  private placed(s: string): string {
    const m = new RegExp(`^(?:(\\d+) )?((?:fp|bp)?(?:${this.names})|puff|bobble|pc|cl|shell|v-st|\\d+-(?:${this.names}) (?:cl|pc|shell)|\\d+-loop puff)( flo| blo)?$`).exec(s);
    return m ? `${m[2]}${m[3] ?? ''} in next ${m[1] && m[1] !== '1' ? `${m[1]} sts` : 'st'}` : s;
  }
}

const made: Partial<Record<Terms, Words>> = {};

/** The step text in full words, starting with a capital. */
export function inWords(text: string, terms: Terms): string {
  const w = (made[terms] ??= new Words(terms));
  return cap(w.step(text));
}

/** The same without the capital, for the middle of a sentence. */
export function inWordsLow(text: string, terms: Terms): string {
  return (made[terms] ??= new Words(terms)).step(text);
}

/** Abbreviations that must not be left over in a sentence (tests). */
export function leftOver(words: string, terms: Terms): string | undefined {
  return new RegExp(`\\b(?:${Object.keys(FULL[terms]).join('|')}|ch|chs|st|sts|sp|sps|sk|sl|ss|cl|pc|tch|beg|rnd|rnds|rem|flo|blo|mr|fp\\w+|bp\\w+|\\w+tog|inc|dec|invdec)\\b`, 'i').exec(words)?.[0];
}
