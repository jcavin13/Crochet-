/**
 * Lexer for `.cro` text.
 *
 * Two levels:
 *  1. `splitLines` classifies physical lines (blank / header / round label / continuation) after
 *     stripping `#` comments. Round text runs from after the label's colon to the next label,
 *     header or end of file (notation.md section 1).
 *  2. `tokenize` turns a stretch of round text into tokens with exact 1-based positions
 *     (columns in UTF-16 code units, end exclusive).
 *
 * Word normalisation done here, so the parser never has to care:
 *  - `x6` / `×6` → `x` `6`; `5sc` → `5` `sc`; `2nd`, `third` → ORDINAL;
 *  - en/em dashes → `-`;
 *  - articles (`the`, `a`, `an`) are dropped (notation.md section 2).
 */

export type TokKind = 'word' | 'int' | 'ordinal' | 'punct' | 'bad';

export interface Token {
  kind: TokKind;
  /** text as written */
  text: string;
  /** lower-cased text (punctuation: the normalised character) */
  low: string;
  /** numeric value for int / ordinal */
  value?: number;
  line: number;
  col: number;
  endLine: number;
  endCol: number;
}

const ORDINAL_WORDS: Record<string, number> = {
  first: 1, second: 2, third: 3, fourth: 4, fifth: 5, sixth: 6, seventh: 7, eighth: 8, ninth: 9, tenth: 10,
};
/** "first" stays a word (it is also the place `first st`); the parser handles `first ch from hook`. */
const ARTICLES = new Set(['the', 'a', 'an']);
const PUNCT = new Set([',', ';', '.', '(', ')', '[', ']', '*', '-', '+', ':']);

function isWordChar(ch: string): boolean {
  return /[\p{L}\p{N}_']/u.test(ch);
}

/**
 * Tokenize `text`, which starts at (line, col) of the source (col is 1-based).
 * Tokens never span lines; callers tokenize line by line and concatenate.
 */
export function tokenize(text: string, line: number, col: number, opts: { keepArticles?: boolean } = {}): Token[] {
  const out: Token[] = [];
  let i = 0;
  const mk = (kind: TokKind, t: string, low: string, start: number, end: number, value?: number): Token => ({
    kind, text: t, low, value, line, col: col + start, endLine: line, endCol: col + end,
  });
  while (i < text.length) {
    const ch = text[i];
    if (/\s/.test(ch)) { i++; continue; }
    if (ch === '×') { out.push(mk('word', ch, 'x', i, i + 1)); i++; continue; }
    if (ch === '–' || ch === '—') { out.push(mk('punct', ch, '-', i, i + 1)); i++; continue; }
    if (PUNCT.has(ch)) { out.push(mk('punct', ch, ch, i, i + 1)); i++; continue; }
    if (isWordChar(ch)) {
      let j = i;
      while (j < text.length && isWordChar(text[j])) j++;
      const w = text.slice(i, j);
      // an article never ends a phrase: "a" / "A" right before a separator, a closer or the end of
      // the text is a word — a colour key ("change to a.") or a piece ("along side 1 of A,")
      let k = j;
      while (k < text.length && (text[k] === ' ' || text[k] === '\t')) k++;
      const atEnd = k >= text.length || ',;.)]*'.includes(text[k]);
      pushWord(out, w, i, mk, !!opts.keepArticles || (atEnd && /^a$/i.test(w) && out.length > 0 && out[out.length - 1].kind === 'word'));
      i = j;
      continue;
    }
    out.push(mk('bad', ch, ch, i, i + 1));
    i++;
  }
  return out;
}

function pushWord(
  out: Token[],
  w: string,
  start: number,
  mk: (kind: TokKind, t: string, low: string, s: number, e: number, v?: number) => Token,
  keepArticles = false,
): void {
  const low = w.toLowerCase();
  let m: RegExpExecArray | null;
  if (/^\d+$/.test(low)) { out.push(mk('int', w, low, start, start + w.length, parseInt(low, 10))); return; }
  if ((m = /^(\d+)(st|nd|rd|th)$/.exec(low))) {
    out.push(mk('ordinal', w, low, start, start + w.length, parseInt(m[1], 10)));
    return;
  }
  if ((m = /^x(\d+)$/.exec(low))) {
    out.push(mk('word', w[0], 'x', start, start + 1));
    out.push(mk('int', m[1], m[1], start + 1, start + w.length, parseInt(m[1], 10)));
    return;
  }
  if ((m = /^(\d+)([a-z].*)$/.exec(low))) {
    const n = m[1].length;
    out.push(mk('int', w.slice(0, n), m[1], start, start + n, parseInt(m[1], 10)));
    pushWord(out, w.slice(n), start + n, mk, keepArticles);
    return;
  }
  if (low in ORDINAL_WORDS && low !== 'first') {
    out.push(mk('ordinal', w, low, start, start + w.length, ORDINAL_WORDS[low]));
    return;
  }
  // "change to A", "with A", "join A", "colour A": the colour key A, not the article (notation.md 3.10)
  if (ARTICLES.has(low) && !keepArticles) {
    const prev = out[out.length - 1];
    if (w === 'A' && prev && prev.kind === 'word' && ['to', 'with', 'colour', 'color', 'join'].includes(prev.low)) out.push(mk('word', w, low, start, start + w.length));
    return;
  }
  out.push(mk('word', w, low, start, start + w.length));
}

// ---------------------------------------------------------------------------------------------
// Line classification
// ---------------------------------------------------------------------------------------------

export interface LabelMatch {
  kind: 'round' | 'row' | 'foundation';
  word: string;
  from: number;
  to: number;
  range: boolean;
  /** 0-based index in the line where the label starts / where the text after ':' starts */
  start: number;
  end: number;
  /** 0-based index just after the label (before the colon) */
  labelEnd: number;
  /** "Rows 2-120 (even):" — only the rows of that parity in the range (notation.md 1) */
  parity?: 'odd' | 'even';
  /** "Rnd 3 (B):" / "Rnd 3 in B:" — the round is worked in colour B (notation.md 3.10); 0-based index of the key */
  color?: { key: string; start: number; end: number };
  /**
   * "Rnd 5 (over cord):" / "Rnd 12 (over ring):" — every stitch of the round is worked over a padding
   * cord or a ring as well (notation.md 3.17); 0-based index of the word after "over".
   */
  over?: { what: 'cord' | 'ring'; word: 'cord' | 'padding cord' | 'ring'; start: number; end: number };
}

const LABEL_RE = /^(\s*)(rnds?|rounds?|r|rows?)\s*(\d+)(?:\s*(?:-|–|—|to)\s*(\d+)(?:\s*\(\s*(odd|even)\s*\))?)?(?:(\s*\(\s*)(?!(?:odd|even)\s*\))([A-Za-z][A-Za-z0-9]*)\s*\)|(\s+in\s+)([A-Za-z][A-Za-z0-9]*))?(\s*\(\s*over\s+)?(?:(padding\s+cord|cord|ring)\s*\))?\s*:/i;
const FOUNDATION_RE = /^(\s*)(foundation|start|setup)(?:(\s*\(\s*)([A-Za-z][A-Za-z0-9]*)\s*\)|(\s+in\s+)([A-Za-z][A-Za-z0-9]*))?\s*:/i;
const HEADER_RE = /^(\s*)([A-Za-z][\w-]*)\s*:(.*)$/;

export function matchLabel(line: string): LabelMatch | undefined {
  let m = LABEL_RE.exec(line);
  if (m) {
    const word = m[2];
    const lw = word.toLowerCase();
    const kind = lw.startsWith('row') ? 'row' : 'round';
    const from = parseInt(m[3], 10);
    const to = m[4] !== undefined ? parseInt(m[4], 10) : from;
    const out: LabelMatch = {
      kind, word, from, to, range: m[4] !== undefined,
      start: m[1].length, end: m[0].length, labelEnd: m[0].replace(/\s*:$/, '').length,
    };
    if (m[5]) out.parity = m[5].toLowerCase() as 'odd' | 'even';
    // "(over cord)" / "(over ring)" (notation.md 3.17): both halves or neither (a lone "(over" stays
    // what it was before: no label)
    if ((m[10] === undefined) !== (m[11] === undefined)) return undefined;
    // the match up to the "(over …)" group, where the colour key is looked for
    const head = m[10] !== undefined ? m[0].slice(0, m[0].length - m[0].slice(m[0].lastIndexOf('(')).length) : m[0];
    if (m[10] !== undefined) {
      const word = m[11].toLowerCase().replace(/\s+/g, ' ') as 'cord' | 'padding cord' | 'ring';
      const start = head.length + m[10].length;
      out.over = { what: word === 'ring' ? 'ring' : 'cord', word, start, end: start + m[11].length };
      out.labelEnd = head.replace(/\s*$/, '').length;
    }
    // "(RS)" / "(WS)" after a label mark the right / wrong side of the work, not a colour.
    const rawKey = m[7] ?? m[9];
    const key = rawKey && /^(RS|WS)$/i.test(rawKey) ? undefined : rawKey;
    if (key) {
      // position of the key: after everything before it in the match
      const pre = head.length - head.slice(head.lastIndexOf(key)).length;
      out.color = { key, start: pre, end: pre + key.length };
      out.labelEnd = head.slice(0, pre).replace(/\s*(\(\s*|\s+in\s+)$/i, '').length;
    }
    return out;
  }
  m = FOUNDATION_RE.exec(line);
  if (m) {
    const out: LabelMatch = {
      kind: 'foundation', word: m[2], from: 0, to: 0, range: false,
      start: m[1].length, end: m[0].length, labelEnd: m[1].length + m[2].length,
    };
    const key = m[4] ?? m[6];
    if (key) {
      const pre = m[0].length - m[0].slice(m[0].lastIndexOf(key)).length;
      out.color = { key, start: pre, end: pre + key.length };
    }
    return out;
  }
  return undefined;
}

export interface HeaderMatch {
  key: string;
  value: string;
  keyStart: number;
  valueStart: number;
}

export function matchHeader(line: string): HeaderMatch | undefined {
  const m = HEADER_RE.exec(line);
  if (!m) return undefined;
  const rest = m[3];
  const lead = rest.length - rest.trimStart().length;
  const valueStart = m[0].length - rest.length + lead;
  return { key: m[2].toLowerCase(), value: rest.trim(), keyStart: m[1].length, valueStart };
}

const COLORS_HEADER_RE = /^\s*colou?rs\s*:/i;
const HEX_AT_RE = /^#(?:[0-9a-f]{6}|[0-9a-f]{3})(?![0-9a-z_])/i;

/**
 * Remove a `#` comment (to end of line). In a `colors:` header line a `#` that starts a hex colour
 * (`#e9dfcc`, `#fff`) is part of the value, not a comment (notation.md 1, 3.10).
 */
export function stripComment(line: string): string {
  let k = line.indexOf('#');
  if (k >= 0 && COLORS_HEADER_RE.test(line)) {
    while (k >= 0 && HEX_AT_RE.test(line.slice(k))) k = line.indexOf('#', k + 1);
  }
  return k < 0 ? line : line.slice(0, k);
}
