/**
 * Words of a crochet pattern: loose spelling in, one name per thing out ("single crochets", "s.c."
 * and "sc" are all `sc`). The names of stitches stay those of the pattern's own dialect: `dc` is `dc`
 * whether it means the US or the UK stitch.
 */
import type { CleanLine } from './clean';
import type { Place } from './types';

export type TokKind =
  | 'num' | 'ord'
  /** a stitch name: v = sc, hdc, htr, dc, tr, dtr, ttr, qtr, slst, rsc */
  | 'stitch'
  /** v = sc, dc… n = legs: sc2tog */
  | 'tog'
  /** v = inc | dec */
  | 'inc'
  /** cl, puff, pc, bobble, picot, shell, vst (their own meanings can be given in the pattern) */
  | 'special'
  | 'word' | 'p';

export interface Tok extends Place {
  k: TokKind;
  v: string;
  n?: number;
  raw: string;
  /** no space before it in the original */
  tight?: boolean;
  /** `fp` / `bp` written onto the stitch: fpdc */
  post?: 'fp' | 'bp';
  /** a special's own number of legs: 3-dc cl, and its stitch */
  legs?: number;
  base?: string;
  /** named the old British way ("long stitch") */
  old?: true;
}

export const STITCHES = new Set(['sc', 'hdc', 'htr', 'dc', 'tr', 'dtr', 'ttr', 'trtr', 'qtr']);

const NUMBERS: Record<string, number> = {
  one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, eleven: 11, twelve: 12,
  thirteen: 13, fourteen: 14, fifteen: 15, sixteen: 16, seventeen: 17, eighteen: 18, nineteen: 19, twenty: 20, thirty: 30, forty: 40, fifty: 50, sixty: 60, seventy: 70, eighty: 80, ninety: 90,
};
export const ORDINALS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
  eleventh: 11, twelfth: 12, thirteenth: 13, fourteenth: 14, fifteenth: 15, sixteenth: 16, seventeenth: 17,
  eighteenth: 18, nineteenth: 19, twentieth: 20,
};

/** One word → its name. Anything not here keeps its own lower-case spelling. */
const WORD: Record<string, string> = {
  chs: 'ch', chain: 'ch', chains: 'ch', chn: 'ch', cha: 'ch', chained: 'ch', chaining: 'ch',
  stitch: 'st', stitches: 'st', sts: 'st', stiches: 'st', stich: 'st', stitchs: 'st', "st's": 'st', "sts'": 'st', loops: 'lp',
  space: 'sp', spaces: 'sp', sps: 'sp', spc: 'sp', spcs: 'sp', hole: 'sp', holes: 'sp', gap: 'sp', gaps: 'sp', 'spa': 'sp',
  tbl: 'blo', ttbl: 'blo', tfl: 'flo', ttfl: 'flo',
  loop: 'lp', lps: 'lp', lpc: 'lp', arch: 'lp', arches: 'lp', arc: 'lp',
  skip: 'sk', skp: 'sk', miss: 'sk', skipping: 'sk', missing: 'sk', omitting: 'omit', omit: 'omit',
  repeat: 'rep', rpt: 'rep', repeating: 'rep', repeats: 'rep', reps: 'rep', repeated: 'rep',
  round: 'rnd', rounds: 'rnd', rnds: 'rnd', rounds2: 'rnd', rd: 'rnd', rds: 'rnd', rows: 'row', rw: 'row',
  beginning: 'beg', begin: 'beg', begins: 'beg', starting: 'beg', start: 'beg', initial: 'beg', opening: 'beg', begining: 'beg', commence: 'beg', commencing: 'beg', commences: 'beg',
  previous: 'prev', preceding: 'prev', prior: 'prev',
  nxt: 'next', following: 'next', foll: 'next', fol: 'next', subsequent: 'next',
  remaining: 'rem', remain: 'rem', remains: 'rem', rest: 'rem',
  every: 'each', ea: 'each', ech: 'each', all: 'all',
  together: 'tog', tog: 'tog', tgthr: 'tog',
  into: 'in', inside: 'in', onto: 'in', 'in-to': 'in', "in2": 'in', through: 'in', thru: 'in', within: 'in',
  increase: 'inc', increases: 'inc', incs: 'inc', increasing: 'inc', incr: 'inc',
  decrease: 'dec', decreases: 'dec', decs: 'dec', decreasing: 'dec', decr: 'dec', invdec: 'dec', 'idec': 'dec', invisdec: 'dec',
  turning: 'turning', corners: 'corner', centre: 'center', middle: 'center', mid: 'center',
  joining: 'join', joined: 'join', joins: 'join', close: 'close', closing: 'close',
  times: 'times', time: 'times', tms: 'times', x: 'x', '×': 'x',
  colour: 'color', colours: 'color', colors: 'color', col: 'color', yarn: 'yarn',
  slipstitch: 'slst', slst: 'slst', slsts: 'slst', ss: 'slst', slipstitches: 'slst', slip: 'sl', slipped: 'sl', sls: 'sl',
  tch: 'tch', turnch: 'tch', hk: 'hook',
  mr: 'mr', mc: 'mc', blo: 'blo', flo: 'flo', bl: 'bl', fl: 'fl', back: 'back', front: 'front', bpo: 'blo', bploop: 'blo',
  picots: 'picot', pic: 'picot', shells: 'shell', sh: 'shell', fans: 'fan', petals: 'petal',
  clusters: 'cl', cluster: 'cl', cls: 'cl', clus: 'cl', clst: 'cl', clstr: 'cl', bobbles: 'bobble', bob: 'bobble', bbl: 'bobble',
  popcorns: 'pc', popcorn: 'pc', pcs: 'pc', pop: 'pc', puffs: 'puff', puffst: 'puff', ps: 'puff',
  vst: 'vst', vsts: 'vst', 'v-st': 'vst',
  tightly: 'loosely', loosely: 'loosely', w: 'with', and: 'and', '&': 'and', '+': 'and',
  don: 'do', "don't": "don't", dont: "don't",
  fo: 'fo',
  across: 'across', around: 'around', round2: 'around', arnd: 'around', accross: 'across', acrs: 'across', rnd2: 'rnd',
  magical: 'magic', adjustable: 'magic', sliding: 'magic',
  between: 'between', btw: 'between', btwn: 'between', betw: 'between', bet: 'between',
};

const STITCH_WORD: Record<string, string> = {
  sc: 'sc', scs: 'sc', "sc's": 'sc', hdc: 'hdc', hdcs: 'hdc', "hdc's": 'hdc', dc: 'dc', dcs: 'dc', "dc's": 'dc', tr: 'tr', trs: 'tr', "tr's": 'tr', trc: 'tr', tc: 'tr',
  dtr: 'dtr', dtrs: 'dtr', ddc: 'dtr', htr: 'htr', htrs: 'htr', "htr's": 'htr', trtr: 'trtr', ttr: 'ttr', qtr: 'qtr', treble: 'tr', trebles: 'tr', rsc: 'rsc', rdc: 'rsc',
};
const SPECIAL = new Set(['cl', 'puff', 'pc', 'bobble', 'picot', 'shell', 'vst']);
const SPLIT_PREFIX = /^(ch|sc|dc|hdc|tr|htr|dtr|x|sk|inc|dec|rnd|r|row|ss|slst|sl|miss|skip|next|st|chain|round)(\d+)(.*)$/;

/** Sequences of names that are one thing. Longest first; tried at every position. */
const MERGE: [string[], Partial<Tok> & { k: TokKind; v: string }][] = [
  [['half', 'dc'], { k: 'stitch', v: 'hdc' }],
  [['half', 'double', 'crochet'], { k: 'stitch', v: 'hdc' }],
  [['half', 'tr', 'crochet'], { k: 'stitch', v: 'htr' }],
  [['half', 'tr'], { k: 'stitch', v: 'htr' }],
  [['double', 'tr', 'crochet'], { k: 'stitch', v: 'dtr' }],
  [['double', 'tr'], { k: 'stitch', v: 'dtr' }],
  [['triple', 'tr', 'crochet'], { k: 'stitch', v: 'trtr' }],
  [['triple', 'tr'], { k: 'stitch', v: 'trtr' }],
  [['reverse', 'single', 'crochet'], { k: 'stitch', v: 'rsc' }],
  [['reverse', 'sc'], { k: 'stitch', v: 'rsc' }],
  [['rev', 'sc'], { k: 'stitch', v: 'rsc' }],
  [['reverse', 'dc'], { k: 'stitch', v: 'rsc' }],
  [['reverse', 'double', 'crochet'], { k: 'stitch', v: 'rsc' }],
  [['crab', 'st'], { k: 'stitch', v: 'rsc' }],
  [['single', 'crochet'], { k: 'stitch', v: 'sc' }],
  [['single', 'crochets'], { k: 'stitch', v: 'sc' }],
  [['double', 'crochet'], { k: 'stitch', v: 'dc' }],
  [['double', 'crochets'], { k: 'stitch', v: 'dc' }],
  [['half', 'double', 'crochets'], { k: 'stitch', v: 'hdc' }],
  [['triple', 'crochet'], { k: 'stitch', v: 'tr' }],
  [['tr', 'crochet'], { k: 'stitch', v: 'tr' }],
  [['tr', 'crochets'], { k: 'stitch', v: 'tr' }],
  [['tr', 'tr'], { k: 'stitch', v: 'trtr' }],
  [['sl', 'st'], { k: 'stitch', v: 'slst' }],
  [['ch', 'st'], { k: 'word', v: 'ch' }],
  [['magic', 'ring'], { k: 'word', v: 'mr' }],
  [['magic', 'circle'], { k: 'word', v: 'mr' }],
  [['magic', 'lp'], { k: 'word', v: 'mr' }],
  [['back', 'lp', 'only'], { k: 'word', v: 'blo' }],
  [['back', 'lp'], { k: 'word', v: 'blo' }],
  [['bl', 'only'], { k: 'word', v: 'blo' }],
  [['blo', 'only'], { k: 'word', v: 'blo' }],
  [['front', 'lp', 'only'], { k: 'word', v: 'flo' }],
  [['front', 'lp'], { k: 'word', v: 'flo' }],
  [['fl', 'only'], { k: 'word', v: 'flo' }],
  [['flo', 'only'], { k: 'word', v: 'flo' }],
  [['turning', 'ch'], { k: 'word', v: 'tch' }],
  [['t', 'ch'], { k: 'word', v: 'tch' }],
  [['beg', 'ch'], { k: 'word', v: 'begch' }],
  [['fasten', 'off'], { k: 'word', v: 'fo' }],
  [['fastened', 'off'], { k: 'word', v: 'fo' }],
  [['finish', 'off'], { k: 'word', v: 'fo' }],
  [['end', 'off'], { k: 'word', v: 'fo' }],
  [['bind', 'off'], { k: 'word', v: 'fo' }],
  [['tie', 'off'], { k: 'word', v: 'fo' }],
  [['break', 'off'], { k: 'word', v: 'fo' }],
  [['cut', 'off'], { k: 'word', v: 'fo' }],
  [['f', 'o'], { k: 'word', v: 'fo' }],
  [['cut', 'yarn'], { k: 'word', v: 'fo' }],
  [['cut', 'the', 'yarn'], { k: 'word', v: 'fo' }],
  [['break', 'yarn'], { k: 'word', v: 'fo' }],
  [['break', 'the', 'yarn'], { k: 'word', v: 'fo' }],
  [['cut', 'thread'], { k: 'word', v: 'fo' }],
  [['invisible', 'dec'], { k: 'inc', v: 'dec' }],
  [['inv', 'dec'], { k: 'inc', v: 'dec' }],
  [['inv', 'sc', 'dec'], { k: 'inc', v: 'dec' }],
  [['v', 'st'], { k: 'special', v: 'vst' }],
  [['puff', 'st'], { k: 'special', v: 'puff' }],
  [['pc', 'st'], { k: 'special', v: 'pc' }],
  [['cl', 'st'], { k: 'special', v: 'cl' }],
  [['shell', 'st'], { k: 'special', v: 'shell' }],
  [['bobble', 'st'], { k: 'special', v: 'bobble' }],
  [['picot', 'st'], { k: 'special', v: 'picot' }],
  [['do', 'not'], { k: 'word', v: "don't" }],
  [['does', 'not'], { k: 'word', v: "don't" }],
  [["doesn't"], { k: 'word', v: "don't" }],
];
MERGE.sort((a, b) => b[0].length - a[0].length);

const PUNCT = /[,;:.()[\]*/=|"!?•$@%^–-]/;

/** The words of a stretch of one cleaned line. */
export function tokenize(l: CleanLine, from = 0, to = l.text.length): Tok[] {
  const out: Tok[] = [];
  const s = l.text;
  const push = (k: TokKind, v: string, a: number, b: number, extra: Partial<Tok> = {}) => {
    out.push({ k, v, raw: s.slice(a, b), line: l.line, start: l.map[a], end: b > a ? l.map[b - 1] + 1 : l.map[a], tight: a > 0 && a > from && !/\s/.test(s[a - 1]), ...extra });
  };
  const word = (w: string, a: number, b: number): void => {
    const low = w.toLowerCase();
    let m: RegExpExecArray | null;
    if (/^\d+$/.test(low)) { push('num', low, a, b, { n: parseInt(low, 10) }); return; }
    if ((m = /^(\d+)(?:st|nd|rd|th)$/.exec(low)) && !(m[1] !== '1' && !/1$/.test(m[1]) && low.endsWith('st'))) {
      push('ord', low, a, b, { n: parseInt(m[1], 10) }); return;
    }
    if ((m = /^(sc|dc|hdc|tr|htr|dtr|st)(\d+)(?:tog|together)$/.exec(low))) { push('tog', m[1], a, b, { n: parseInt(m[2], 10) }); return; }
    if ((m = /^(\d+)(sc|dc|hdc|tr|htr|dtr)(?:tog|together)$/.exec(low))) { push('tog', m[2], a, b, { n: parseInt(m[1], 10) }); return; }
    if ((m = /^(fp|bp)(sc|dc|hdc|tr|htr|dtr)s?$/.exec(low))) { push('stitch', m[2], a, b, { post: m[1] as 'fp' | 'bp' }); return; }
    if ((m = /^(sc|dc|hdc|tr|htr|dtr)(cl|shell|bobble|puff)$/.exec(low))) { push('special', m[2], a, b, { base: m[1] }); return; }
    if ((m = /^(sc|dc|hdc|tr|htr|dtr)(inc|dec)$/.exec(low))) { push('inc', m[2], a, b, { base: m[1] }); return; }
    if ((m = /^(\d+)([a-z×].*)$/.exec(low))) {
      const n = m[1].length;
      push('num', m[1], a, a + n, { n: parseInt(m[1], 10) });
      word(w.slice(n), a + n, b); return;
    }
    if ((m = SPLIT_PREFIX.exec(low))) {
      const p = m[1].length, d = m[2].length;
      word(w.slice(0, p), a, a + p);
      push('num', m[2], a + p, a + p + d, { n: parseInt(m[2], 10) });
      if (m[3]) word(w.slice(p + d), a + p + d, b);
      return;
    }
    if (low in NUMBERS) { push('num', low, a, b, { n: NUMBERS[low] }); return; }
    if (low in ORDINALS) { push('ord', low, a, b, { n: ORDINALS[low] }); return; }
    if (low in STITCH_WORD) { push('stitch', STITCH_WORD[low], a, b); return; }
    const v = Object.hasOwn(WORD, low) ? WORD[low] : low;
    if (v === 'slst') { push('stitch', 'slst', a, b); return; }
    if (v === 'inc' || v === 'dec') { push('inc', v, a, b); return; }
    if (SPECIAL.has(v)) { push('special', v, a, b); return; }
    push('word', v, a, b);
  };
  let i = from;
  while (i < to) {
    const c = s[i];
    if (/\s/.test(c)) { i++; continue; }
    // s.c.  d.c.  h.d.c.  s.s.  t.c.  (letters each with a dot)
    const dots = /^(?:[a-z]\.\s?){2,3}(?![a-z])/i.exec(s.slice(i, to));
    if (dots && (i === 0 || !/[a-z0-9]/i.test(s[i - 1]))) {
      const w = dots[0].replace(/[.\s]/g, '').toLowerCase();
      if (['sc', 'dc', 'hdc', 'tc', 'ss', 'tr', 'fo', 'mr'].includes(w)) { word(w, i, i + dots[0].trimEnd().length); out[out.length - 1].raw = s.slice(i, i + dots[0].trimEnd().length); i += dots[0].length; continue; }
    }
    if (c === '*') {
      let j = i;
      while (j < to && s[j] === '*') j++;
      push('p', j - i > 1 ? '**' : '*', i, j); i = j; continue;
    }
    if (c === '&' || c === '+') { push('word', c === '&' ? 'and' : 'and', i, i + 1); i++; continue; }
    if (c === '×') { push('word', 'x', i, i + 1); i++; continue; }
    if (c === '#') { i++; continue; }
    if (/[\p{L}\p{N}]/u.test(c)) {
      let j = i;
      if (/^w$/i.test(s.slice(i, i + 1)) && s[i + 1] === '/') { const o = /^w\/o\b/i.test(s.slice(i)); push('word', o ? 'without' : 'with', i, i + (o ? 3 : 2)); i += o ? 3 : 2; continue; }
      while (j < to && (/[\p{L}\p{N}]/u.test(s[j]) || (s[j] === "'" && j + 1 < to && /[\p{L}]/u.test(s[j + 1])))) j++;
      // decimals and fractions stay one number word: 3.5, 1/4
      if (/^\d+$/.test(s.slice(i, j)) && (s[j] === '.' || s[j] === '/') && /\d/.test(s[j + 1] ?? '')) {
        let q = j + 1; while (q < to && /\d/.test(s[q])) q++;
        if (!/[a-z]/i.test(s[q] ?? '') || /^\s?(?:mm|cm|in|oz|g|m|yd)/i.test(s.slice(q))) { push('word', s.slice(i, q), i, q); i = q; continue; }
      }
      word(s.slice(i, j), i, j); i = j; continue;
    }
    if (PUNCT.test(c)) {
      const v = c === '[' ? '[' : c === '•' ? ';' : c === '!' || c === '?' ? '.' : c === '–' ? '–' : c;
      push('p', v, i, i + 1); i++; continue;
    }
    push('word', c, i, i + 1); i++;
  }
  return out;
}

const SHORT = new Set(['ch', 'chs', 'sl', 'st', 'sts', 'sp', 'sps', 'rnd', 'rnds', 'rep', 'beg', 'sk', 'prev', 'rem', 'tog', 'approx', 'lp', 'lps', 'yd', 'yds', 'oz', 'cont', 'alt', 'foll', 'inc', 'dec', 'sc', 'dc', 'hdc', 'tr', 'htr', 'dtr', 'ss']);
const DOTTED = new Set(['sc', 'dc', 'hdc', 'tr', 'htr', 'dtr', 'ch', 'sl', 'st', 'sp', 'rnd', 'rep', 'beg', 'sk', 'prev', 'rem', 'tog', 'approx', 'lp', 'yd', 'yds', 'oz', 'in', 'cont', 'alt', 'foll', 'next', 'inc', 'dec']);

/**
 * Join the words of a round (possibly from several lines) into names: "sl st" → slst, "half double
 * crochet" → hdc, "sc next 2 sts tog" → sc2tog, "ch-3" → ch 3; drop the full stop of "ch. 3".
 */
/** "d. c.", "s c", "h. d. c.", "d. t. r.": letters printed one by one. */
const LETTERS: Record<string, string> = { sc: 'sc', dc: 'dc', hdc: 'hdc', tr: 'tr', tc: 'tr', dtr: 'dtr', dtc: 'dtr', htr: 'htr', htc: 'htr', trc: 'tr' };
function letters(toks: Tok[]): Tok[] {
  if (!toks.some((x, i) => x.k === 'word' && /^[a-z]$/.test(x.raw) && toks[i + 1] && (/^[a-z]$/.test(toks[i + 1].raw) || (toks[i + 1].v === '.' && toks[i + 2] && /^[a-z]$/.test(toks[i + 2].raw))))) return toks;
  const out: Tok[] = [];
  for (let i = 0; i < toks.length;) {
    let hit = 0, name = '';
    let j = i, word = '';
    while (j < toks.length && /^[a-z]$/.test(toks[j].raw) && word.length < 3) {
      word += toks[j].raw; j++;
      if (toks[j]?.k === 'p' && toks[j].v === '.' && toks[j].tight && (/^[a-z(]/.test(toks[j + 1]?.raw ?? '') || toks[j + 1]?.k === 'num' || (toks[j + 1]?.k === 'p' && toks[j + 1].v !== '.'))) j++;
      if (word.length >= 2 && LETTERS[word] && !/^[a-z]$/.test(toks[j]?.raw ?? '')) { hit = j; name = LETTERS[word]; }
    }
    if (hit) { const last = toks[hit - 1]; out.push({ ...toks[i], k: 'stitch', v: name, raw: toks.slice(i, hit).map((x) => x.raw).join(' '), end: last.line === toks[i].line ? last.end : toks[i].end }); i = hit; } else out.push(toks[i++]);
  }
  return out;
}

/** The old British names: "3 long stitches", "24 double long", "5 stitches of double crochet"; a chain that is "united" is a ring. */
function old(t: Tok[]): Tok[] {
  if (!t.some((x) => x.k !== 'p' && /^(?:long|unite|united|double)$/.test(x.v))) return t;
  const out: Tok[] = [];
  for (let i = 0; i < t.length; i++) {
    const a = t[i], b = t[i + 1], prev = out[out.length - 1];
    const put = (n: number, r: Partial<Tok>) => { const last = t[i + n - 1]; out.push({ ...a, ...r, raw: t.slice(i, i + n).map((x) => x.raw).join(' '), end: last.line === a.line ? last.end : a.end } as Tok); i += n - 1; };
    const counted = prev && (prev.k === 'num' || prev.v === 'a' || prev.v === 'each' || prev.v === 'next' || prev.v === 'the');
    if (isW(a, 'double', 'treble') && isW(b, 'long')) { put(isW(t[i + 2], 'st') ? 3 : 2, { k: 'stitch', v: a.v === 'double' ? 'dtr' : 'trtr', old: true }); continue; }
    if (isW(a, 'long') && (isW(b, 'st') || (counted && (!b || b.k === 'p' || isW(b, 'in', 'on', 'and'))))) { put(isW(b, 'st') ? 2 : 1, { k: 'stitch', v: 'tr', old: true }); continue; }
    if (isW(a, 'unite', 'united') ) { out.push({ ...a, v: 'join' }); if (isW(b, 'it', 'them')) i++; continue; }
    out.push(a);
  }
  return out;
}

export function join(toks: Tok[]): Tok[] {
  toks = letters(toks);
  let t: Tok[] = [];
  // a word this text writes with a dot nearly every time ("ch. 3, 1 sl. st."), not one that ends a sentence
  const dotted = (p: Tok): boolean => {
    const low = p.raw.toLowerCase();
    if (!SHORT.has(low) || !DOTTED.has(p.v === 'slst' ? 'sl' : p.v)) return false;
    let all = 0, dots = 0;
    toks.forEach((x, k) => { if (x.raw.toLowerCase() === low && x.k !== 'p') { all++; const n = toks[k + 1]; if (n && n.k === 'p' && n.v === '.' && n.tight) dots++; } });
    return dots * 2 > all;
  };
  // the dot of an abbreviation, a hyphen inside a word
  for (let i = 0; i < toks.length; i++) {
    const a = toks[i], p = t[t.length - 1], b = toks[i + 1];
    // … but "with a sl st. 28 hdc." says how many there are: a sentence of its own
    const tally = b?.k === 'num' && (() => { let k = i + 2; while (k < i + 5 && toks[k] && toks[k].k !== 'p') k++; return !toks[k] || (toks[k].k === 'p' && toks[k].v === '.') || toks[k].line !== b.line; })();
    if (a.k === 'p' && a.v === '.' && a.tight && p && b && !tally && dotted(p) && (b.k === 'num' || /^[a-z]/.test(b.raw))) continue;
    if (a.k === 'p' && a.v === '-' && a.tight && b?.tight && p && !(p.k === 'num' && b.k === 'num')) continue;
    // "thirty-two"
    if (a.k === 'num' && p?.k === 'num' && /^[a-z]+$/i.test(a.raw) && /ty$/i.test(p.raw) && p.n! % 10 === 0 && a.n! < 10) { t[t.length - 1] = { ...p, n: p.n! + a.n!, raw: `${p.raw}-${a.raw}`, end: a.line === p.line ? a.end : p.end }; continue; }
    t.push(a);
  }
  const span = (a: Tok, b: Tok): Partial<Tok> => ({ raw: a.line === b.line ? undefined : undefined, line: a.line, start: a.start, end: a.line === b.line ? b.end : a.end, tight: a.tight });
  const out: Tok[] = [];
  outer: for (let i = 0; i < t.length; i++) {
    for (const [seq, r] of MERGE) {
      if (i + seq.length > t.length) continue;
      if (!seq.every((w, k) => t[i + k].v === w && t[i + k].k !== 'p')) continue;
      if (r.v === 'ch' && t[i + 1].raw.toLowerCase() === 'st' && t[i + 2]?.k === 'num') { /* ch st 5 */ }
      const last = t[i + seq.length - 1];
      out.push({ ...r, ...span(t[i], last), raw: t.slice(i, i + seq.length).map((x) => x.raw).join(' ') } as Tok);
      i += seq.length - 1;
      continue outer;
    }
    out.push(t[i]);
  }
  // "double every st", "double every 2nd st": an increase, not a stitch
  for (let i = 0; i < out.length - 1; i++) if (out[i].k !== 'p' && /^(?:double|doubling)$/i.test(out[i].raw) && isW(out[i + 1], 'each') && (!out[i + 2] || isW(out[i + 2], 'st', 'one', 'other') || out[i + 2].k === 'ord' || out[i + 2].k === 'p')) out[i] = { ...out[i], k: 'inc', v: 'inc' };
  t = old(out);
  // "5 stitches of double crochet"
  t = t.filter((x, i) => !(isW(x, 'st') && t[i - 1]?.k === 'num' && isW(t[i + 1], 'of') && t[i + 2]?.k === 'stitch') && !(isW(x, 'of') && isW(t[i - 1], 'st') && t[i - 2]?.k === 'num' && t[i + 1]?.k === 'stitch'));
  // front post dc, fp dc, dc fp?  ·  3 dc cl, 3-dc cluster  ·  sc dec, dc inc  ·  dc 2 tog
  const o2: Tok[] = [];
  for (let i = 0; i < t.length; i++) {
    const a = t[i], b = t[i + 1], c = t[i + 2], d = t[i + 3], e = t[i + 4];
    const mk = (n: number, r: Partial<Tok> & { k: TokKind; v: string }) => {
      const last = t[i + n - 1];
      o2.push({ ...r, line: a.line, start: a.start, end: a.line === last.line ? last.end : a.end, tight: a.tight, raw: t.slice(i, i + n).map((x) => x.raw).join(' ') } as Tok);
      i += n - 1;
    };
    const post = a.v === 'fp' || (a.v === 'front' && b?.v === 'post') ? 'fp' : a.v === 'bp' || (a.v === 'back' && b?.v === 'post') ? 'bp' : undefined;
    if (post) {
      const at = a.v === 'fp' || a.v === 'bp' ? 1 : 2;
      const s = t[i + at];
      if (s?.k === 'stitch' && STITCHES.has(s.v)) { mk(at + 1, { k: 'stitch', v: s.v, post }); continue; }
    }
    // N-dc cl / N dc cluster (only when the number belongs to the name: hyphen or "N dc cl")
    if (a.k === 'num' && b?.k === 'stitch' && STITCHES.has(b.v) && (c?.k === 'special' && c.v !== 'picot' && c.v !== 'vst')) { mk(3, { k: 'special', v: c.v, legs: a.n, base: b.v }); continue; }
    if (a.k === 'num' && a.n! > 1 && b?.tight && b.k === 'special' && ['puff', 'cl', 'pc', 'bobble'].includes(b.v)) { mk(2, { k: 'special', v: b.v, legs: a.n }); continue; }
    if (a.k === 'num' && isW(b, 'lp') && c?.k === 'special' && c.v === 'puff') { mk(3, { k: 'special', v: 'puff', legs: a.n }); continue; }
    if (a.k === 'word' && a.v === 'ch' && b?.k === 'num' && c?.k === 'special' && c.v === 'picot') { mk(3, { k: 'special', v: 'picot', legs: b.n }); continue; }
    if (a.k === 'num' && b?.k === 'word' && b.v === 'ch' && b.tight && c?.k === 'special' && c.v === 'picot') { mk(3, { k: 'special', v: 'picot', legs: a.n }); continue; }
    if (a.k === 'stitch' && STITCHES.has(a.v) && b?.k === 'inc') { mk(2, { k: 'inc', v: b.v, base: a.v }); continue; }
    if (a.k === 'stitch' && STITCHES.has(a.v) && b?.k === 'special' && ['cl', 'shell', 'bobble', 'puff'].includes(b.v)) { mk(2, { k: 'special', v: b.v, base: a.v }); continue; }
    // dc 2 tog, sc 2 together
    if (a.k === 'stitch' && STITCHES.has(a.v) && b?.k === 'num' && c?.v === 'tog') { mk(3, { k: 'tog', v: a.v, n: b.n }); continue; }
    // sc next 2 sts tog
    if (a.k === 'stitch' && STITCHES.has(a.v)) {
      let j = i + 1;
      while (t[j] && ['in', 'the', 'next', 'over'].includes(t[j].v)) j++;
      if (j > i + 1 && t[j]?.k === 'num' && t[j + 1]?.v === 'tog') { mk(j + 2 - i, { k: 'tog', v: a.v, n: t[j].n }); continue; }
      if (j > i + 1 && t[j]?.k === 'num' && (t[j + 1]?.v === 'st' || t[j + 1]?.k === 'stitch') && t[j + 2]?.v === 'tog') { mk(j + 3 - i, { k: 'tog', v: a.v, n: t[j].n }); continue; }
    }
    void d; void e;
    o2.push(a);
  }
  return o2;
}

export const isP = (t: Tok | undefined, v: string): boolean => !!t && t.k === 'p' && t.v === v;
export const isW = (t: Tok | undefined, ...v: string[]): boolean => !!t && t.k !== 'p' && v.includes(t.v);

/** Does this word name a stitch or the making of one? */
export function stitchy(t: Tok): boolean {
  return t.k === 'stitch' || t.k === 'tog' || t.k === 'inc' || t.k === 'special' || (t.k === 'word' && (t.v === 'ch' || t.v === 'mr' || t.v === 'sk'));
}
