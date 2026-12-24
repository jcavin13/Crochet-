/**
 * Typographic junk out, positions kept: every character of the cleaned line knows which character of
 * the pasted line it came from. Nothing here knows about crochet.
 */

export interface CleanLine {
  /** 1-based */
  line: number;
  raw: string;
  text: string;
  /** for every character of `text`: its index in `raw`; one more entry at the end (raw.length) */
  map: number[];
}

const ENTITIES: Record<string, string> = {
  nbsp: ' ', amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", times: '×', ndash: '–', mdash: '–',
  hellip: '.', bull: '•', deg: '', copy: '©', rsquo: "'", lsquo: "'", rdquo: '"', ldquo: '"', shy: '',
};

const ONE: Record<string, string> = {
  '‘': "'", '’': "'", '‚': "'", '‛': "'", '′': "'", '´': "'", '`': "'",
  '“': '"', '”': '"', '„': '"', '″': '"', '«': '"', '»': '"',
  '‐': '-', '‑': '-', '⁃': '-', '‒': '–', '–': '–', '—': '–', '―': '–', '−': '–', '~': '~',
  '…': '.', '×': '×', '✕': '×', '✖': '×', '⨯': '×', '✗': '×',
  '＊': '*', '∗': '*', '⁎': '*', '✱': '*', '✻': '*', '✽': '*', '﹡': '*', '★': '*', '☆': '*',
  '（': '(', '）': ')', '［': '[', '］': ']', '〈': '[', '〉': ']', '⟨': '[', '⟩': ']', '《': '[', '》': ']', '{': '[', '}': ']', '【': '[', '】': ']',
  '，': ',', '；': ';', '：': ':', '。': '.', '·': '•', '∙': '•', '●': '•', '◦': '•', '▪': '•', '■': '•', '‣': '•', '►': '•', '➤': '•', '✓': '•', '✔': '•', '○': '•', '□': '•', '☐': '•', '♥': '•', '♡': '•',
  '→': '–', '⇒': '–', '➔': '–', '➜': '–', '➡': '–',
  'ﬁ': 'fi', 'ﬂ': 'fl', 'ﬀ': 'ff', 'ﬃ': 'ffi', 'ﬄ': 'ffl',
  '¼': '1/4', '½': '1/2', '¾': '3/4', '¹': '', '²': '', '³': '', '™': '', '®': '',
};

const DROP = /[\u00ad\u200b-\u200f\u2028-\u202f\u2060-\u2064\ufe00-\ufe0f\ufeff]/u;
const SPACE = /[\s\u00a0\u1680\u2000-\u200a\u202f\u205f\u3000]/u;
const PICTURE = /[\p{Extended_Pictographic}\u{1f1e6}-\u{1f1ff}\u{e0020}-\u{e007f}\u20e3]/u;

/** One pasted line, cleaned. */
export function cleanLine(raw: string, line: number): CleanLine {
  let text = '';
  const map: number[] = [];
  const put = (s: string, at: number) => { for (const c of s) { text += c; for (let k = 0; k < c.length; k++) map.push(at); } };
  for (let i = 0; i < raw.length;) {
    const ch = String.fromCodePoint(raw.codePointAt(i)!);
    const len = ch.length;
    if (ch === '&') {
      const m = /^&(#x[0-9a-f]+|#\d+|[a-z]+);/i.exec(raw.slice(i, i + 12));
      if (m) {
        const e = m[1].toLowerCase();
        let v = ENTITIES[e];
        if (v === undefined && e[0] === '#') {
          const code = e[1] === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
          const c = code > 0 && code < 0x110000 ? String.fromCodePoint(code) : ' ';
          v = SPACE.test(c) ? ' ' : DROP.test(c) ? '' : ONE[c] ?? c;
        }
        if (v !== undefined) { put(ONE[v] ?? v, i); i += m[0].length; continue; }
      }
      put(ch, i); i += len; continue;
    }
    if (ch === '<') {
      const m = /^<\/?[a-z][a-z0-9]*(?:\s[^<>]*)?\/?>/i.exec(raw.slice(i));
      if (m) { put(' ', i); i += m[0].length; continue; }
      put('[', i); i += len; continue;
    }
    if (ch === '>') { put(']', i); i += len; continue; }
    if (DROP.test(ch) && !SPACE.test(ch)) { i += len; continue; }
    // the long dash of a typewriter
    if (ch === '-' && raw[i + 1] === '-') { let n = 2; while (raw[i + n] === '-') n++; put('–', i); i += n; continue; }
    // _italic_ in plain text
    if (ch === '_' && raw[i + 1] !== '_' && raw[i - 1] !== '_' && (/^[\s.,;:)]?$/.test(raw[i + 1] ?? '') || /^[\s(]?$/.test(raw[i - 1] ?? '')) && !/^\s*_(?:rnds?|rounds?|rows?|r)\b/i.test(raw)) { i += len; continue; }
    if (ch === '\t') { put(' | ', i); i += len; continue; }
    if (SPACE.test(ch)) { put(' ', i); i += len; continue; }
    if (ch in ONE) { put(ONE[ch], i); i += len; continue; }
    if (PICTURE.test(ch) && !/[0-9#*©]/.test(ch)) { put(' ', i); i += len; continue; }
    put(ch, i); i += len;
  }
  map.push(raw.length);
  // a bullet at the start of the line, and the spaces round it
  const lead = /^\s*(?:(?:[•|]|[-–](?=\s+(?!\d)))\s*)*/.exec(text)![0].length;
  let end = text.length;
  while (end > lead && /[\s•|]/.test(text[end - 1])) end--;
  return { line, raw, text: text.slice(lead, end), map: [...map.slice(lead, end), map[end] ?? raw.length] };
}

/** `**Rnd 1:** 6 sc **(6)**`: bold marks round a label, a heading or a count, not repeats. */
function unbold(l: CleanLine): CleanLine {
  const gone = new Set<number>();
  // "*Rnd 1*: 6 sc", "_Row 2_ ch 1"
  const slim = /^\s*([*_])(?:rnds?|rounds?|rows?|r)\.?\s*\d+(?:\s*[-–]\s*\d+)?\s*[:.]?\s*\1(?!\1)/i.exec(l.text);
  if (slim) { gone.add(l.text.indexOf(slim[1])); gone.add(slim[0].length - 1); }
  if (!slim && !/(\*\*|__)(?=\S)/.test(l.text)) return l;
  for (const m of l.text.matchAll(/(\*\*|__)([^*_]+?)\1/g)) {
    const inner = m[2].trim();
    if (!/[:.]$/.test(inner) && !/^[([]?\s*\d+[^,]*[)\]]?$/.test(inner) && !/^(?:rnds?|rounds?|rows?|r)\s*\d+/i.test(inner) && m[0].length !== l.text.trim().length) continue;
    const a = m.index, b = a + m[0].length;
    gone.add(a); gone.add(a + 1); gone.add(b - 1); gone.add(b - 2);
  }
  if (!gone.size) return l;
  let text = '';
  const map: number[] = [];
  for (let i = 0; i < l.text.length; i++) if (!gone.has(i)) { text += l.text[i]; map.push(l.map[i]); }
  map.push(l.map[l.text.length]);
  return { ...l, text, map };
}

export function cleanText(raw: string): CleanLine[] {
  return raw.replace(/\r\n?|\u2028|\u2029/g, '\n').split('\n').map((l, i) => unbold(cleanLine(l, i + 1)));
}
